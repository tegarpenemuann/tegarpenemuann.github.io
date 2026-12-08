---
title: "Update Profile dan CRUD Image Avatar dengan Gin Multipart"
---

# Update Profile dan CRUD Image Avatar dengan Gin Multipart

Di bagian ini kita membangun fitur **Profile** lengkap dengan **CRUD Image Avatar**: membaca profil (`GET`), memperbarui nama dan upload/ganti foto profil melalui `multipart/form-data` (`PUT`), serta menghapus foto profil (`DELETE`). Kita juga memvalidasi tipe konten gambar asli (MIME sniffing) dan membersihkan file lama agar storage server tidak penuh oleh file yatim.

## Service Penyimpanan Gambar Lokal (`pkg/storage/local_image.go`)

Jangan pernah hanya mempercayai ekstensi file `.jpg`/`.png` dari user karena mudah dipalsukan. Baca 512 byte pertama dengan `http.DetectContentType` untuk memverifikasi tipe MIME sebenarnya, lalu simpan dengan nama acak `UUID`:

```go
package storage

import (
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"

	"github.com/google/uuid"
)

var (
	ErrFileTooLarge    = errors.New("ukuran file melebihi batas maksimal")
	ErrUnsupportedType = errors.New("format gambar harus JPEG, PNG, atau WebP")
)

var allowedMIME = map[string]string{
	"image/jpeg": ".jpg",
	"image/png":  ".png",
	"image/webp": ".webp",
}

type ImageStorage interface {
	Save(fileHeader *multipart.FileHeader, subDir string) (string, error)
	Delete(relativePath string) error
}

type LocalImageStorage struct {
	baseDir  string
	maxBytes int64
}

func NewLocalImageStorage(baseDir string, maxMB int64) *LocalImageStorage {
	return &LocalImageStorage{
		baseDir:  baseDir,
		maxBytes: maxMB * 1024 * 1024,
	}
}

func (s *LocalImageStorage) Save(fh *multipart.FileHeader, subDir string) (string, error) {
	if fh.Size > s.maxBytes {
		return "", ErrFileTooLarge
	}

	src, err := fh.Open()
	if err != nil {
		return "", err
	}
	defer src.Close()

	head := make([]byte, 512)
	n, err := src.Read(head)
	if err != nil && !errors.Is(err, io.EOF) {
		return "", err
	}

	mimeType := http.DetectContentType(head[:n])
	ext, ok := allowedMIME[mimeType]
	if !ok {
		return "", ErrUnsupportedType
	}

	if _, err := src.Seek(0, io.SeekStart); err != nil {
		return "", err
	}

	targetDir := filepath.Join(s.baseDir, subDir)
	if err := os.MkdirAll(targetDir, 0o755); err != nil {
		return "", err
	}

	fileName := uuid.NewString() + ext
	relativePath := filepath.ToSlash(filepath.Join(subDir, fileName))
	fullPath := filepath.Join(s.baseDir, filepath.FromSlash(relativePath))

	dst, err := os.Create(fullPath)
	if err != nil {
		return "", err
	}
	defer dst.Close()

	if _, err := io.Copy(dst, io.LimitReader(src, s.maxBytes+1)); err != nil {
		_ = os.Remove(fullPath)
		return "", fmt.Errorf("gagal menulis file gambar: %w", err)
	}

	return relativePath, nil
}

func (s *LocalImageStorage) Delete(relativePath string) error {
	if relativePath == "" {
		return nil
	}
	cleanRel := filepath.Clean(filepath.FromSlash(relativePath))
	fullPath := filepath.Join(s.baseDir, cleanRel)

	err := os.Remove(fullPath)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	return err
}
```

Karena `ImageStorage` berupa **interface**, suatu saat kamu bisa mengganti penyimpanan lokal menjadi S3 / MinIO / GCS cukup dengan membuat implementasi baru tanpa menyentuh `ProfileUsecase`.

## Profile Usecase (`internal/usecase/profile_usecase.go`)

```go
package usecase

import (
	"context"
	"mime/multipart"
	"strings"

	"github.com/username/go-todo-clean-api/internal/entity"
	"github.com/username/go-todo-clean-api/internal/repository"
	"github.com/username/go-todo-clean-api/pkg/storage"
)

type ProfileUsecase interface {
	GetProfile(ctx context.Context, userID uint) (*entity.User, error)
	UpdateProfile(ctx context.Context, userID uint, name string, avatar *multipart.FileHeader) (*entity.User, error)
	DeleteAvatar(ctx context.Context, userID uint) (*entity.User, error)
}

type profileUsecase struct {
	userRepo repository.UserRepository
	storage  storage.ImageStorage
}

func NewProfileUsecase(userRepo repository.UserRepository, imgStorage storage.ImageStorage) ProfileUsecase {
	return &profileUsecase{
		userRepo: userRepo,
		storage:  imgStorage,
	}
}

func (u *profileUsecase) GetProfile(ctx context.Context, userID uint) (*entity.User, error) {
	return u.userRepo.FindByID(ctx, userID)
}

func (u *profileUsecase) UpdateProfile(
	ctx context.Context,
	userID uint,
	name string,
	avatar *multipart.FileHeader,
) (*entity.User, error) {
	user, err := u.userRepo.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}

	if trimmed := strings.TrimSpace(name); trimmed != "" {
		user.Name = trimmed
	}

	var oldAvatar string
	var newAvatar string
	if avatar != nil {
		savedPath, err := u.storage.Save(avatar, "avatars")
		if err != nil {
			return nil, err
		}
		oldAvatar = user.AvatarPath
		newAvatar = savedPath
		user.AvatarPath = savedPath
	}

	if err := u.userRepo.Update(ctx, user); err != nil {
		// Rollback file baru jika update database gagal
		if newAvatar != "" {
			_ = u.storage.Delete(newAvatar)
		}
		return nil, err
	}

	// Hapus avatar lama setelah database sukses diperbarui
	if oldAvatar != "" {
		_ = u.storage.Delete(oldAvatar)
	}

	return user, nil
}

func (u *profileUsecase) DeleteAvatar(ctx context.Context, userID uint) (*entity.User, error) {
	user, err := u.userRepo.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}

	oldAvatar := user.AvatarPath
	if oldAvatar == "" {
		return user, nil
	}

	user.AvatarPath = ""
	if err := u.userRepo.Update(ctx, user); err != nil {
		return nil, err
	}

	_ = u.storage.Delete(oldAvatar)
	return user, nil
}
```

Perhatikan urutan transaksi file dan database: simpan file baru dulu -> update database (jika gagal, hapus file baru) -> hapus file lama. Urutan ini mencegah kondisi data di DB menunjuk ke file yang sudah terlanjur dihapus.

## Profile Handler (`internal/delivery/http/handler/profile_handler.go`)

```go
package handler

import (
	"errors"
	"mime/multipart"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/username/go-todo-clean-api/internal/delivery/http/dto"
	"github.com/username/go-todo-clean-api/internal/delivery/http/middleware"
	"github.com/username/go-todo-clean-api/internal/entity"
	"github.com/username/go-todo-clean-api/internal/usecase"
	"github.com/username/go-todo-clean-api/pkg/response"
	"github.com/username/go-todo-clean-api/pkg/storage"
)

type ProfileHandler struct {
	profileUC usecase.ProfileUsecase
}

func NewProfileHandler(profileUC usecase.ProfileUsecase) *ProfileHandler {
	return &ProfileHandler{profileUC: profileUC}
}

// GetProfile godoc
// @Summary      Ambil profil user yang sedang login
// @Tags         Profile
// @Produce      json
// @Security     BearerAuth
// @Success      200 {object} response.Envelope{data=dto.UserResponse}
// @Failure      401 {object} response.Envelope
// @Router       /api/v1/profile [get]
func (h *ProfileHandler) GetProfile(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	user, err := h.profileUC.GetProfile(c.Request.Context(), userID)
	if err != nil {
		response.Err(c, http.StatusNotFound, "profil tidak ditemukan", nil)
		return
	}

	response.OK(c, http.StatusOK, "berhasil mengambil profil", toUserResponse(user))
}

// UpdateProfile godoc
// @Summary      Update nama dan upload/ganti foto profil
// @Tags         Profile
// @Accept       multipart/form-data
// @Produce      json
// @Security     BearerAuth
// @Param        name   formData string false "Nama baru"
// @Param        avatar formData file   false "File gambar avatar (JPEG/PNG/WebP, max 2MB)"
// @Success      200 {object} response.Envelope{data=dto.UserResponse}
// @Failure      400 {object} response.Envelope
// @Failure      401 {object} response.Envelope
// @Router       /api/v1/profile [put]
func (h *ProfileHandler) UpdateProfile(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	name := c.PostForm("name")

	var avatar *multipart.FileHeader
	file, err := c.FormFile("avatar")
	if err == nil {
		avatar = file
	} else if !errors.Is(err, http.ErrMissingFile) {
		response.Err(c, http.StatusBadRequest, "gagal membaca file avatar", err.Error())
		return
	}

	user, err := h.profileUC.UpdateProfile(c.Request.Context(), userID, name, avatar)
	if err != nil {
		if errors.Is(err, storage.ErrFileTooLarge) || errors.Is(err, storage.ErrUnsupportedType) {
			response.Err(c, http.StatusBadRequest, err.Error(), nil)
			return
		}
		response.Err(c, http.StatusInternalServerError, "gagal memperbarui profil", nil)
		return
	}

	response.OK(c, http.StatusOK, "profil berhasil diperbarui", toUserResponse(user))
}

// DeleteAvatar godoc
// @Summary      Hapus foto profil user
// @Tags         Profile
// @Produce      json
// @Security     BearerAuth
// @Success      200 {object} response.Envelope{data=dto.UserResponse}
// @Failure      401 {object} response.Envelope
// @Router       /api/v1/profile/avatar [delete]
func (h *ProfileHandler) DeleteAvatar(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	user, err := h.profileUC.DeleteAvatar(c.Request.Context(), userID)
	if err != nil {
		response.Err(c, http.StatusInternalServerError, "gagal menghapus avatar", nil)
		return
	}

	response.OK(c, http.StatusOK, "avatar berhasil dihapus", toUserResponse(user))
}

func toUserResponse(u *entity.User) dto.UserResponse {
	avatarURL := ""
	if u.AvatarPath != "" {
		avatarURL = "/uploads/" + u.AvatarPath
	}
	return dto.UserResponse{
		ID:        u.ID,
		Name:      u.Name,
		Email:     u.Email,
		AvatarURL: avatarURL,
	}
}
```

Di router Gin (`main.go`), daftarkan `r.Static("/uploads", cfg.UploadDir)` dan `r.MaxMultipartMemory = cfg.MaxUploadMB << 20` agar gambar avatar bisa langsung diakses oleh frontend melalui URL `/uploads/avatars/<uuid>.jpg`.

## Referensi Dokumentasi Resmi

- [Gin Upload File (`multipart/form-data`)](https://gin-gonic.com/docs/examples/upload-file/single-file/)
- [Go Standard Library `http.DetectContentType`](https://pkg.go.dev/net/http#DetectContentType)

## Challenge

### Challenge 1: Uji Upload Avatar dengan `curl`

Tulis perintah `curl` untuk menguji `PUT /api/v1/profile` yang mengirim field `name` dan file gambar `avatar.jpg` dengan Bearer token.

<details>
<summary>Lihat solusi</summary>

```bash
curl -X PUT http://localhost:8080/api/v1/profile \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -F "name=Tegar Penemuan" \
  -F "avatar=@./avatar.jpg"
```

</details>

### Challenge 2: Tolak Request `UpdateProfile` Kosong

Perbarui `UpdateProfile` di handler agar mengembalikan status `400 Bad Request` apabila `name` kosong dan tidak ada file `avatar` yang dikirim.

<details>
<summary>Lihat solusi</summary>

Tambahkan pengecekan sebelum memanggil `h.profileUC.UpdateProfile(...)`:

```go
if strings.TrimSpace(name) == "" && avatar == nil {
	response.Err(c, http.StatusBadRequest, "minimal kirim nama baru atau file avatar", nil)
	return
}
```

</details>

## Ringkasan

- `LocalImageStorage` memvalidasi ukuran file dan MIME type sebenarnya menggunakan `http.DetectContentType` sebelum menulis ke disk dengan nama UUID.
- `ProfileUsecase` menjaga konsistensi antara file di disk dan kolom `avatar_path` di PostgreSQL, termasuk menghapus file lama saat ganti atau hapus avatar.
- Endpoint `GET /api/v1/profile`, `PUT /api/v1/profile`, dan `DELETE /api/v1/profile/avatar` seluruhnya diproteksi JWT middleware.

Lanjut ke [Implementasi CRUD Todo Terproteksi per User dengan Gin dan GORM](/blog/golang-clean-api-06-crud-todo).
