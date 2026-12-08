---
title: "Profile Update and Avatar Image CRUD with Gin Multipart"
---

# Profile Update and Avatar Image CRUD with Gin Multipart

In this part we build the **Profile** feature with full **Avatar Image CRUD**: reading the profile (`GET`), updating the user's name and uploading/replacing the avatar via `multipart/form-data` (`PUT`), and deleting the avatar (`DELETE`). We verify real MIME types (content sniffing) and clean up replaced files so disk storage never leaks orphan images.

## Local Image Storage Service (`pkg/storage/local_image.go`)

Never trust file extensions like `.jpg` or `.png` from client uploads. Sniff the first 512 bytes using `http.DetectContentType` to validate the real content type, then persist the file under a random `UUID` filename:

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
	ErrFileTooLarge    = errors.New("file size exceeds maximum limit")
	ErrUnsupportedType = errors.New("image must be JPEG, PNG, or WebP")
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
		return "", fmt.Errorf("failed to write image file: %w", err)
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

Because `ImageStorage` is an **interface**, you can later swap local disk storage for S3, Cloudflare R2, or MinIO without modifying `ProfileUsecase`.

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
		// Roll back new file if the DB update fails
		if newAvatar != "" {
			_ = u.storage.Delete(newAvatar)
		}
		return nil, err
	}

	// Remove old avatar only after PostgreSQL commits successfully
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

Notice the safe ordering between file I/O and database writes: save the new file first -> update PostgreSQL (deleting the new file if DB fails) -> delete the old file last.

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
// @Summary      Get authenticated user profile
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
		response.Err(c, http.StatusNotFound, "profile not found", nil)
		return
	}

	response.OK(c, http.StatusOK, "profile fetched", toUserResponse(user))
}

// UpdateProfile godoc
// @Summary      Update name and upload or replace profile avatar
// @Tags         Profile
// @Accept       multipart/form-data
// @Produce      json
// @Security     BearerAuth
// @Param        name   formData string false "New display name"
// @Param        avatar formData file   false "Avatar image (JPEG/PNG/WebP, max 2MB)"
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
		response.Err(c, http.StatusBadRequest, "failed to read avatar file", err.Error())
		return
	}

	user, err := h.profileUC.UpdateProfile(c.Request.Context(), userID, name, avatar)
	if err != nil {
		if errors.Is(err, storage.ErrFileTooLarge) || errors.Is(err, storage.ErrUnsupportedType) {
			response.Err(c, http.StatusBadRequest, err.Error(), nil)
			return
		}
		response.Err(c, http.StatusInternalServerError, "failed to update profile", nil)
		return
	}

	response.OK(c, http.StatusOK, "profile updated", toUserResponse(user))
}

// DeleteAvatar godoc
// @Summary      Delete user profile avatar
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
		response.Err(c, http.StatusInternalServerError, "failed to delete avatar", nil)
		return
	}

	response.OK(c, http.StatusOK, "avatar deleted", toUserResponse(user))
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

In `main.go`, register `r.Static("/uploads", cfg.UploadDir)` and `r.MaxMultipartMemory = cfg.MaxUploadMB << 20` so frontends can load uploaded avatars directly from `/uploads/avatars/<uuid>.jpg`.

## Official Documentation

- [Gin Single File Upload (`multipart/form-data`)](https://gin-gonic.com/docs/examples/upload-file/single-file/)
- [Go Standard Library `http.DetectContentType`](https://pkg.go.dev/net/http#DetectContentType)

## Challenges

### Challenge 1: Test Avatar Upload with `curl`

Write a `curl` command calling `PUT /api/v1/profile` with both a `name` form field and an `avatar.jpg` file using a Bearer token.

<details>
<summary>Show solution</summary>

```bash
curl -X PUT http://localhost:8080/api/v1/profile \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -F "name=Tegar Penemuan" \
  -F "avatar=@./avatar.jpg"
```

</details>

### Challenge 2: Reject Empty `UpdateProfile` Requests

Update `UpdateProfile` in the handler to return `400 Bad Request` if neither `name` nor `avatar` is supplied.

<details>
<summary>Show solution</summary>

Add before calling `h.profileUC.UpdateProfile(...)`:

```go
if strings.TrimSpace(name) == "" && avatar == nil {
	response.Err(c, http.StatusBadRequest, "provide at least a new name or an avatar file", nil)
	return
}
```

</details>

## Summary

- `LocalImageStorage` enforces file size caps and real MIME validation via `http.DetectContentType` before saving UUID-named files.
- `ProfileUsecase` keeps disk files and `avatar_path` in sync, safely removing old files when avatars are replaced or deleted.
- `GET /api/v1/profile`, `PUT /api/v1/profile`, and `DELETE /api/v1/profile/avatar` are all protected by JWT middleware.

Next: [Implementing Per-User Protected Todo CRUD with Gin and GORM](/en/blog/golang-clean-api-06-crud-todo).
