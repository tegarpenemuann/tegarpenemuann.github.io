---
title: "Implementasi Auth: Register, Login, Refresh Token, dan Logout"
---

# Implementasi Auth: Register, Login, Refresh Token, dan Logout

Di bagian ini kita membangun fitur autentikasi lengkap mengikuti Clean Architecture: mulai dari **Repository** (interface + GORM), **Usecase** (register, login, rotasi refresh token, dan logout), **DTO**, hingga **Gin Handler**.

## Repository User dan Refresh Token

Buat `internal/repository/user_repository.go`:

```go
package repository

import (
	"context"
	"errors"

	"github.com/username/go-todo-clean-api/internal/entity"
	"gorm.io/gorm"
)

var ErrNotFound = errors.New("data tidak ditemukan")

type UserRepository interface {
	Create(ctx context.Context, user *entity.User) error
	FindByEmail(ctx context.Context, email string) (*entity.User, error)
	FindByID(ctx context.Context, id uint) (*entity.User, error)
	Update(ctx context.Context, user *entity.User) error
}

type userRepository struct {
	db *gorm.DB
}

func NewUserRepository(db *gorm.DB) UserRepository {
	return &userRepository{db: db}
}

func (r *userRepository) Create(ctx context.Context, user *entity.User) error {
	return r.db.WithContext(ctx).Create(user).Error
}

func (r *userRepository) FindByEmail(ctx context.Context, email string) (*entity.User, error) {
	var user entity.User
	err := r.db.WithContext(ctx).Where("email = ?", email).First(&user).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &user, err
}

func (r *userRepository) FindByID(ctx context.Context, id uint) (*entity.User, error) {
	var user entity.User
	err := r.db.WithContext(ctx).First(&user, id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &user, err
}

func (r *userRepository) Update(ctx context.Context, user *entity.User) error {
	return r.db.WithContext(ctx).Save(user).Error
}
```

Buat `internal/repository/refresh_token_repository.go`:

```go
package repository

import (
	"context"
	"errors"

	"github.com/username/go-todo-clean-api/internal/entity"
	"gorm.io/gorm"
)

type RefreshTokenRepository interface {
	Create(ctx context.Context, token *entity.RefreshToken) error
	FindByHash(ctx context.Context, hash string) (*entity.RefreshToken, error)
	RevokeByHash(ctx context.Context, hash string) error
	RevokeAllByUserID(ctx context.Context, userID uint) error
}

type refreshTokenRepository struct {
	db *gorm.DB
}

func NewRefreshTokenRepository(db *gorm.DB) RefreshTokenRepository {
	return &refreshTokenRepository{db: db}
}

func (r *refreshTokenRepository) Create(ctx context.Context, token *entity.RefreshToken) error {
	return r.db.WithContext(ctx).Create(token).Error
}

func (r *refreshTokenRepository) FindByHash(ctx context.Context, hash string) (*entity.RefreshToken, error) {
	var rt entity.RefreshToken
	err := r.db.WithContext(ctx).Where("token_hash = ?", hash).First(&rt).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &rt, err
}

func (r *refreshTokenRepository) RevokeByHash(ctx context.Context, hash string) error {
	return r.db.WithContext(ctx).
		Model(&entity.RefreshToken{}).
		Where("token_hash = ?", hash).
		Update("revoked", true).Error
}

func (r *refreshTokenRepository) RevokeAllByUserID(ctx context.Context, userID uint) error {
	return r.db.WithContext(ctx).
		Model(&entity.RefreshToken{}).
		Where("user_id = ? AND revoked = FALSE", userID).
		Update("revoked", true).Error
}
```

## Auth Usecase dengan Refresh Token Rotation

Buat `internal/usecase/auth_usecase.go`:

```go
package usecase

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/username/go-todo-clean-api/internal/entity"
	"github.com/username/go-todo-clean-api/internal/repository"
	"github.com/username/go-todo-clean-api/pkg/security"
)

var (
	ErrEmailTaken         = errors.New("email sudah terdaftar")
	ErrInvalidCredentials = errors.New("email atau password salah")
	ErrInvalidRefresh     = errors.New("refresh token tidak valid atau sudah dicabut")
)

type AuthTokens struct {
	AccessToken  string
	RefreshToken string
	User         *entity.User
}

type AuthUsecase interface {
	Register(ctx context.Context, name, email, password string) (*AuthTokens, error)
	Login(ctx context.Context, email, password string) (*AuthTokens, error)
	Refresh(ctx context.Context, rawRefreshToken string) (*AuthTokens, error)
	Logout(ctx context.Context, rawRefreshToken string) error
}

type authUsecase struct {
	userRepo  repository.UserRepository
	tokenRepo repository.RefreshTokenRepository
	jwtMgr    *security.JWTManager
}

func NewAuthUsecase(
	userRepo repository.UserRepository,
	tokenRepo repository.RefreshTokenRepository,
	jwtMgr *security.JWTManager,
) AuthUsecase {
	return &authUsecase{
		userRepo:  userRepo,
		tokenRepo: tokenRepo,
		jwtMgr:    jwtMgr,
	}
}

func (u *authUsecase) Register(ctx context.Context, name, email, password string) (*AuthTokens, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	if _, err := u.userRepo.FindByEmail(ctx, email); err == nil {
		return nil, ErrEmailTaken
	} else if !errors.Is(err, repository.ErrNotFound) {
		return nil, err
	}

	hash, err := security.HashPassword(password)
	if err != nil {
		return nil, err
	}

	user := &entity.User{
		Name:         strings.TrimSpace(name),
		Email:        email,
		PasswordHash: hash,
	}
	if err := u.userRepo.Create(ctx, user); err != nil {
		return nil, err
	}

	return u.issueTokenPair(ctx, user)
}

func (u *authUsecase) Login(ctx context.Context, email, password string) (*AuthTokens, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	user, err := u.userRepo.FindByEmail(ctx, email)
	if err != nil {
		return nil, ErrInvalidCredentials
	}

	if !security.VerifyPassword(user.PasswordHash, password) {
		return nil, ErrInvalidCredentials
	}

	return u.issueTokenPair(ctx, user)
}

func (u *authUsecase) Refresh(ctx context.Context, rawRefreshToken string) (*AuthTokens, error) {
	claims, err := u.jwtMgr.ParseRefreshToken(rawRefreshToken)
	if err != nil {
		return nil, ErrInvalidRefresh
	}

	hash := security.HashToken(rawRefreshToken)
	stored, err := u.tokenRepo.FindByHash(ctx, hash)
	if err != nil {
		return nil, ErrInvalidRefresh
	}

	// Deteksi reuse: jika token yang sudah revoked dipakai lagi, cabut semua sesi user
	if stored.Revoked {
		_ = u.tokenRepo.RevokeAllByUserID(ctx, stored.UserID)
		return nil, ErrInvalidRefresh
	}

	if time.Now().UTC().After(stored.ExpiresAt) {
		return nil, ErrInvalidRefresh
	}

	if err := u.tokenRepo.RevokeByHash(ctx, hash); err != nil {
		return nil, err
	}

	user, err := u.userRepo.FindByID(ctx, claims.UserID)
	if err != nil {
		return nil, ErrInvalidRefresh
	}

	return u.issueTokenPair(ctx, user)
}

func (u *authUsecase) Logout(ctx context.Context, rawRefreshToken string) error {
	if strings.TrimSpace(rawRefreshToken) == "" {
		return nil
	}
	hash := security.HashToken(rawRefreshToken)
	return u.tokenRepo.RevokeByHash(ctx, hash)
}

func (u *authUsecase) issueTokenPair(ctx context.Context, user *entity.User) (*AuthTokens, error) {
	accessToken, _, err := u.jwtMgr.GenerateAccessToken(user.ID, user.Email)
	if err != nil {
		return nil, err
	}

	refreshToken, refreshExp, err := u.jwtMgr.GenerateRefreshToken(user.ID, user.Email)
	if err != nil {
		return nil, err
	}

	record := &entity.RefreshToken{
		UserID:    user.ID,
		TokenHash: security.HashToken(refreshToken),
		ExpiresAt: refreshExp,
	}
	if err := u.tokenRepo.Create(ctx, record); err != nil {
		return nil, err
	}

	return &AuthTokens{
		AccessToken:  accessToken,
		RefreshToken: refreshToken,
		User:         user,
	}, nil
}
```

## DTO dan Gin Auth Handler

Buat `internal/delivery/http/dto/auth_dto.go`:

```go
package dto

type RegisterRequest struct {
	Name     string `json:"name" binding:"required,min=2,max=100" example:"Tegar Penemuan"`
	Email    string `json:"email" binding:"required,email" example:"tegar@example.com"`
	Password string `json:"password" binding:"required,min=8,max=72" example:"rahasia123"`
}

type LoginRequest struct {
	Email    string `json:"email" binding:"required,email" example:"tegar@example.com"`
	Password string `json:"password" binding:"required" example:"rahasia123"`
}

type RefreshRequest struct {
	RefreshToken string `json:"refresh_token"`
}

type UserResponse struct {
	ID        uint   `json:"id"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	AvatarURL string `json:"avatar_url"`
}

type AuthResponse struct {
	AccessToken  string       `json:"access_token"`
	RefreshToken string       `json:"refresh_token"`
	User         UserResponse `json:"user"`
}
```

Buat `internal/delivery/http/handler/auth_handler.go`. Perhatikan helper `setAuthCookies` dan `clearAuthCookies`: selain mengembalikan JSON (untuk client mobile/Swagger), server menanamkan `access_token` dan `refresh_token` di **HttpOnly Cookie** (`SameSite=Lax`, `Secure` di HTTPS produksi) agar frontend web seperti ReactTS tidak pernah menyimpan JWT di `localStorage`:

```go
package handler

import (
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/username/go-todo-clean-api/internal/delivery/http/dto"
	"github.com/username/go-todo-clean-api/internal/usecase"
	"github.com/username/go-todo-clean-api/pkg/response"
)

type AuthHandler struct {
	authUC usecase.AuthUsecase
	isProd bool
}

func NewAuthHandler(authUC usecase.AuthUsecase, isProd bool) *AuthHandler {
	return &AuthHandler{authUC: authUC, isProd: isProd}
}

// Register godoc
// @Summary      Register akun baru
// @Tags         Auth
// @Accept       json
// @Produce      json
// @Param        request body dto.RegisterRequest true "Payload registrasi"
// @Success      201 {object} response.Envelope{data=dto.AuthResponse}
// @Failure      400 {object} response.Envelope
// @Failure      409 {object} response.Envelope
// @Router       /api/v1/auth/register [post]
func (h *AuthHandler) Register(c *gin.Context) {
	var req dto.RegisterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Err(c, http.StatusBadRequest, "input tidak valid", err.Error())
		return
	}

	tokens, err := h.authUC.Register(c.Request.Context(), req.Name, req.Email, req.Password)
	if err != nil {
		if errors.Is(err, usecase.ErrEmailTaken) {
			response.Err(c, http.StatusConflict, err.Error(), nil)
			return
		}
		response.Err(c, http.StatusInternalServerError, "gagal mendaftarkan akun", nil)
		return
	}

	h.setAuthCookies(c, tokens)
	response.OK(c, http.StatusCreated, "registrasi berhasil", toAuthResponse(tokens))
}

// Login godoc
// @Summary      Login user
// @Tags         Auth
// @Accept       json
// @Produce      json
// @Param        request body dto.LoginRequest true "Payload login"
// @Success      200 {object} response.Envelope{data=dto.AuthResponse}
// @Failure      401 {object} response.Envelope
// @Router       /api/v1/auth/login [post]
func (h *AuthHandler) Login(c *gin.Context) {
	var req dto.LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Err(c, http.StatusBadRequest, "input tidak valid", err.Error())
		return
	}

	tokens, err := h.authUC.Login(c.Request.Context(), req.Email, req.Password)
	if err != nil {
		if errors.Is(err, usecase.ErrInvalidCredentials) {
			response.Err(c, http.StatusUnauthorized, err.Error(), nil)
			return
		}
		response.Err(c, http.StatusInternalServerError, "gagal login", nil)
		return
	}

	h.setAuthCookies(c, tokens)
	response.OK(c, http.StatusOK, "login berhasil", toAuthResponse(tokens))
}

// Refresh godoc
// @Summary      Tukar refresh token untuk token baru
// @Tags         Auth
// @Accept       json
// @Produce      json
// @Param        request body dto.RefreshRequest false "Refresh token (opsional jika memakai HttpOnly cookie)"
// @Success      200 {object} response.Envelope{data=dto.AuthResponse}
// @Failure      401 {object} response.Envelope
// @Router       /api/v1/auth/refresh [post]
func (h *AuthHandler) Refresh(c *gin.Context) {
	rawRefresh := extractRefreshToken(c)
	if rawRefresh == "" {
		response.Err(c, http.StatusUnauthorized, usecase.ErrInvalidRefresh.Error(), nil)
		return
	}

	tokens, err := h.authUC.Refresh(c.Request.Context(), rawRefresh)
	if err != nil {
		h.clearAuthCookies(c)
		response.Err(c, http.StatusUnauthorized, usecase.ErrInvalidRefresh.Error(), nil)
		return
	}

	h.setAuthCookies(c, tokens)
	response.OK(c, http.StatusOK, "token berhasil diperbarui", toAuthResponse(tokens))
}

// Logout godoc
// @Summary      Logout dan cabut refresh token
// @Tags         Auth
// @Accept       json
// @Produce      json
// @Param        request body dto.RefreshRequest false "Refresh token yang dicabut (opsional jika memakai HttpOnly cookie)"
// @Success      200 {object} response.Envelope
// @Router       /api/v1/auth/logout [post]
func (h *AuthHandler) Logout(c *gin.Context) {
	rawRefresh := extractRefreshToken(c)
	if rawRefresh != "" {
		_ = h.authUC.Logout(c.Request.Context(), rawRefresh)
	}
	h.clearAuthCookies(c)
	response.OK(c, http.StatusOK, "logout berhasil", nil)
}

func extractRefreshToken(c *gin.Context) string {
	if cookieToken, err := c.Cookie("refresh_token"); err == nil && strings.TrimSpace(cookieToken) != "" {
		return strings.TrimSpace(cookieToken)
	}
	var req dto.RefreshRequest
	if err := c.ShouldBindJSON(&req); err == nil {
		return strings.TrimSpace(req.RefreshToken)
	}
	return ""
}

func (h *AuthHandler) setAuthCookies(c *gin.Context, tokens *usecase.AuthTokens) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     "access_token",
		Value:    tokens.AccessToken,
		Path:     "/",
		MaxAge:   15 * 60, // 15 menit
		HttpOnly: true,
		Secure:   h.isProd,
		SameSite: http.SameSiteLaxMode,
	})
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     "refresh_token",
		Value:    tokens.RefreshToken,
		Path:     "/api/v1/auth", // hanya dikirim ke endpoint /refresh dan /logout
		MaxAge:   7 * 24 * 60 * 60, // 7 hari
		HttpOnly: true,
		Secure:   h.isProd,
		SameSite: http.SameSiteLaxMode,
	})
}

func (h *AuthHandler) clearAuthCookies(c *gin.Context) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     "access_token",
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   h.isProd,
		SameSite: http.SameSiteLaxMode,
	})
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     "refresh_token",
		Value:    "",
		Path:     "/api/v1/auth",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   h.isProd,
		SameSite: http.SameSiteLaxMode,
	})
}

func toAuthResponse(tokens *usecase.AuthTokens) dto.AuthResponse {
	avatarURL := ""
	if tokens.User.AvatarPath != "" {
		avatarURL = "/uploads/" + tokens.User.AvatarPath
	}
	return dto.AuthResponse{
		AccessToken:  tokens.AccessToken,
		RefreshToken: tokens.RefreshToken,
		User: dto.UserResponse{
			ID:        tokens.User.ID,
			Name:      tokens.User.Name,
			Email:     tokens.User.Email,
			AvatarURL: avatarURL,
		},
	}
}
```

## Challenge

### Challenge 1: Tambah Endpoint `POST /api/v1/auth/logout-all`

Tambahkan method `LogoutAll(ctx, userID)` di `AuthUsecase` untuk mencabut seluruh refresh token aktif milik user di semua perangkat.

<details>
<summary>Lihat solusi</summary>

Tambahkan di `AuthUsecase`:

```go
func (u *authUsecase) LogoutAll(ctx context.Context, userID uint) error {
	return u.tokenRepo.RevokeAllByUserID(ctx, userID)
}
```

Pasang endpoint `POST /api/v1/auth/logout-all` di bawah `middleware.Auth` agar mengambil `userID` dari `middleware.GetUserID(c)`.

</details>

### Challenge 2: Kenapa Reuse Detection Mencabut Semua Token User?

Jelaskan skenario keamanan di balik pengecekan `if stored.Revoked { _ = u.tokenRepo.RevokeAllByUserID(...) }` pada method `Refresh`.

<details>
<summary>Lihat solusi</summary>

Saat rotasi aktif, setiap refresh token hanya boleh dipakai satu kali. Jika token yang sudah pernah dipakai (revoked) kembali dikirim ke endpoint `/refresh`, besar kemungkinan token tersebut telah dicuri dan dipakai ulang oleh penyerang (atau pengguna sah memakai token lama setelah penyerang merotasinya). Mencabut seluruh sesi memaksa login ulang untuk menghentikan akses tidak sah.

</details>

## Ringkasan

- `UserRepository` dan `RefreshTokenRepository` membungkus seluruh query GORM di balik interface Clean Architecture.
- `AuthUsecase` menangani registrasi, verifikasi login, rotasi refresh token dengan deteksi reuse, dan pencabutan token saat logout.
- Validasi payload input ditangani otomatis oleh Gin melalui tag `binding`.

Lanjut ke [Update Profile dan CRUD Image Avatar dengan Gin Multipart](/blog/golang-clean-api-05-profile-upload-image).
