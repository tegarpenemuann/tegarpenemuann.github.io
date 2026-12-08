---
title: "Implementasi CRUD Todo Terproteksi per User dengan Gin dan GORM"
---

# Implementasi CRUD Todo Terproteksi per User dengan Gin dan GORM

Di bagian ini kita membangun fitur inti **CRUD Todo** yang terikat penuh dengan user yang sedang login. Setiap query selalu memfilter `user_id = ?` untuk mencegah celah keamanan **IDOR (Insecure Direct Object Reference)**, dilengkapi pagination (`page`, `limit`), filter status `completed`, dan pencarian `q`.

## Todo Repository (`internal/repository/todo_repository.go`)

```go
package repository

import (
	"context"
	"errors"

	"github.com/username/go-todo-clean-api/internal/entity"
	"gorm.io/gorm"
)

type TodoFilter struct {
	UserID    uint
	Completed *bool
	Query     string
	Page      int
	Limit     int
}

type TodoRepository interface {
	Create(ctx context.Context, todo *entity.Todo) error
	FindAll(ctx context.Context, filter TodoFilter) ([]entity.Todo, int64, error)
	FindByIDAndUser(ctx context.Context, id, userID uint) (*entity.Todo, error)
	Update(ctx context.Context, todo *entity.Todo) error
	Delete(ctx context.Context, id, userID uint) error
}

type todoRepository struct {
	db *gorm.DB
}

func NewTodoRepository(db *gorm.DB) TodoRepository {
	return &todoRepository{db: db}
}

func (r *todoRepository) Create(ctx context.Context, todo *entity.Todo) error {
	return r.db.WithContext(ctx).Create(todo).Error
}

func (r *todoRepository) FindAll(ctx context.Context, filter TodoFilter) ([]entity.Todo, int64, error) {
	q := r.db.WithContext(ctx).Model(&entity.Todo{}).Where("user_id = ?", filter.UserID)

	if filter.Completed != nil {
		q = q.Where("completed = ?", *filter.Completed)
	}
	if filter.Query != "" {
		like := "%" + filter.Query + "%"
		q = q.Where("title ILIKE ? OR description ILIKE ?", like, like)
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	offset := (filter.Page - 1) * filter.Limit
	var todos []entity.Todo
	err := q.Order("created_at DESC").Offset(offset).Limit(filter.Limit).Find(&todos).Error
	return todos, total, err
}

func (r *todoRepository) FindByIDAndUser(ctx context.Context, id, userID uint) (*entity.Todo, error) {
	var todo entity.Todo
	err := r.db.WithContext(ctx).
		Where("id = ? AND user_id = ?", id, userID).
		First(&todo).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &todo, err
}

func (r *todoRepository) Update(ctx context.Context, todo *entity.Todo) error {
	return r.db.WithContext(ctx).Save(todo).Error
}

func (r *todoRepository) Delete(ctx context.Context, id, userID uint) error {
	res := r.db.WithContext(ctx).
		Where("id = ? AND user_id = ?", id, userID).
		Delete(&entity.Todo{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}
```

## Todo Usecase (`internal/usecase/todo_usecase.go`)

```go
package usecase

import (
	"context"
	"strings"

	"github.com/username/go-todo-clean-api/internal/entity"
	"github.com/username/go-todo-clean-api/internal/repository"
)

type TodoListResult struct {
	Items []entity.Todo
	Total int64
	Page  int
	Limit int
}

type TodoUsecase interface {
	Create(ctx context.Context, userID uint, title, description string) (*entity.Todo, error)
	List(ctx context.Context, filter repository.TodoFilter) (*TodoListResult, error)
	GetByID(ctx context.Context, id, userID uint) (*entity.Todo, error)
	Update(ctx context.Context, id, userID uint, title, description string, completed bool) (*entity.Todo, error)
	Delete(ctx context.Context, id, userID uint) error
}

type todoUsecase struct {
	repo repository.TodoRepository
}

func NewTodoUsecase(repo repository.TodoRepository) TodoUsecase {
	return &todoUsecase{repo: repo}
}

func (u *todoUsecase) Create(ctx context.Context, userID uint, title, description string) (*entity.Todo, error) {
	todo := &entity.Todo{
		UserID:      userID,
		Title:       strings.TrimSpace(title),
		Description: strings.TrimSpace(description),
		Completed:   false,
	}
	if err := u.repo.Create(ctx, todo); err != nil {
		return nil, err
	}
	return todo, nil
}

func (u *todoUsecase) List(ctx context.Context, filter repository.TodoFilter) (*TodoListResult, error) {
	if filter.Page < 1 {
		filter.Page = 1
	}
	if filter.Limit < 1 || filter.Limit > 100 {
		filter.Limit = 10
	}
	filter.Query = strings.TrimSpace(filter.Query)

	items, total, err := u.repo.FindAll(ctx, filter)
	if err != nil {
		return nil, err
	}
	return &TodoListResult{
		Items: items,
		Total: total,
		Page:  filter.Page,
		Limit: filter.Limit,
	}, nil
}

func (u *todoUsecase) GetByID(ctx context.Context, id, userID uint) (*entity.Todo, error) {
	return u.repo.FindByIDAndUser(ctx, id, userID)
}

func (u *todoUsecase) Update(
	ctx context.Context,
	id, userID uint,
	title, description string,
	completed bool,
) (*entity.Todo, error) {
	todo, err := u.repo.FindByIDAndUser(ctx, id, userID)
	if err != nil {
		return nil, err
	}

	todo.Title = strings.TrimSpace(title)
	todo.Description = strings.TrimSpace(description)
	todo.Completed = completed

	if err := u.repo.Update(ctx, todo); err != nil {
		return nil, err
	}
	return todo, nil
}

func (u *todoUsecase) Delete(ctx context.Context, id, userID uint) error {
	return u.repo.Delete(ctx, id, userID)
}
```

## DTO dan Gin Todo Handler

Buat `internal/delivery/http/dto/todo_dto.go`:

```go
package dto

import "time"

type CreateTodoRequest struct {
	Title       string `json:"title" binding:"required,min=1,max=150" example:"Belajar Go Clean Architecture"`
	Description string `json:"description" binding:"max=1000" example:"Selesaikan modul CRUD Todo"`
}

type UpdateTodoRequest struct {
	Title       string `json:"title" binding:"required,min=1,max=150" example:"Belajar Go Clean Architecture"`
	Description string `json:"description" binding:"max=1000" example:"Sudah selesai"`
	Completed   bool   `json:"completed" example:"true"`
}

type TodoResponse struct {
	ID          uint      `json:"id"`
	Title       string    `json:"title"`
	Description string    `json:"description"`
	Completed   bool      `json:"completed"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type TodoListResponse struct {
	Items []TodoResponse `json:"items"`
	Total int64          `json:"total"`
	Page  int            `json:"page"`
	Limit int            `json:"limit"`
}
```

Buat `internal/delivery/http/handler/todo_handler.go`:

```go
package handler

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/username/go-todo-clean-api/internal/delivery/http/dto"
	"github.com/username/go-todo-clean-api/internal/delivery/http/middleware"
	"github.com/username/go-todo-clean-api/internal/entity"
	"github.com/username/go-todo-clean-api/internal/repository"
	"github.com/username/go-todo-clean-api/internal/usecase"
	"github.com/username/go-todo-clean-api/pkg/response"
)

type TodoHandler struct {
	todoUC usecase.TodoUsecase
}

func NewTodoHandler(todoUC usecase.TodoUsecase) *TodoHandler {
	return &TodoHandler{todoUC: todoUC}
}

// Create godoc
// @Summary      Buat todo baru
// @Tags         Todos
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        request body dto.CreateTodoRequest true "Payload todo"
// @Success      201 {object} response.Envelope{data=dto.TodoResponse}
// @Failure      400 {object} response.Envelope
// @Failure      401 {object} response.Envelope
// @Router       /api/v1/todos [post]
func (h *TodoHandler) Create(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	var req dto.CreateTodoRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Err(c, http.StatusBadRequest, "input tidak valid", err.Error())
		return
	}

	todo, err := h.todoUC.Create(c.Request.Context(), userID, req.Title, req.Description)
	if err != nil {
		response.Err(c, http.StatusInternalServerError, "gagal membuat todo", nil)
		return
	}

	response.OK(c, http.StatusCreated, "todo berhasil dibuat", toTodoResponse(todo))
}

// List godoc
// @Summary      Daftar todo milik user
// @Tags         Todos
// @Produce      json
// @Security     BearerAuth
// @Param        page      query int    false "Nomor halaman" default(1)
// @Param        limit     query int    false "Jumlah per halaman" default(10)
// @Param        completed query bool   false "Filter status selesai"
// @Param        q         query string false "Kata kunci pencarian"
// @Success      200 {object} response.Envelope{data=dto.TodoListResponse}
// @Failure      401 {object} response.Envelope
// @Router       /api/v1/todos [get]
func (h *TodoHandler) List(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))

	var completedPtr *bool
	if raw := c.Query("completed"); raw != "" {
		if parsed, err := strconv.ParseBool(raw); err == nil {
			completedPtr = &parsed
		}
	}

	result, err := h.todoUC.List(c.Request.Context(), repository.TodoFilter{
		UserID:    userID,
		Completed: completedPtr,
		Query:     c.Query("q"),
		Page:      page,
		Limit:     limit,
	})
	if err != nil {
		response.Err(c, http.StatusInternalServerError, "gagal mengambil daftar todo", nil)
		return
	}

	items := make([]dto.TodoResponse, 0, len(result.Items))
	for i := range result.Items {
		items = append(items, toTodoResponse(&result.Items[i]))
	}

	response.OK(c, http.StatusOK, "berhasil mengambil daftar todo", dto.TodoListResponse{
		Items: items,
		Total: result.Total,
		Page:  result.Page,
		Limit: result.Limit,
	})
}

// GetByID godoc
// @Summary      Detail todo berdasarkan ID
// @Tags         Todos
// @Produce      json
// @Security     BearerAuth
// @Param        id path int true "Todo ID"
// @Success      200 {object} response.Envelope{data=dto.TodoResponse}
// @Failure      404 {object} response.Envelope
// @Router       /api/v1/todos/{id} [get]
func (h *TodoHandler) GetByID(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	id, err := parseUintParam(c, "id")
	if err != nil {
		response.Err(c, http.StatusBadRequest, "id tidak valid", nil)
		return
	}

	todo, err := h.todoUC.GetByID(c.Request.Context(), id, userID)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			response.Err(c, http.StatusNotFound, "todo tidak ditemukan", nil)
			return
		}
		response.Err(c, http.StatusInternalServerError, "gagal mengambil todo", nil)
		return
	}

	response.OK(c, http.StatusOK, "berhasil mengambil detail todo", toTodoResponse(todo))
}

// Update godoc
// @Summary      Perbarui todo
// @Tags         Todos
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        id      path int                   true "Todo ID"
// @Param        request body dto.UpdateTodoRequest true "Payload update"
// @Success      200 {object} response.Envelope{data=dto.TodoResponse}
// @Failure      404 {object} response.Envelope
// @Router       /api/v1/todos/{id} [put]
func (h *TodoHandler) Update(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	id, err := parseUintParam(c, "id")
	if err != nil {
		response.Err(c, http.StatusBadRequest, "id tidak valid", nil)
		return
	}

	var req dto.UpdateTodoRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Err(c, http.StatusBadRequest, "input tidak valid", err.Error())
		return
	}

	todo, err := h.todoUC.Update(c.Request.Context(), id, userID, req.Title, req.Description, req.Completed)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			response.Err(c, http.StatusNotFound, "todo tidak ditemukan", nil)
			return
		}
		response.Err(c, http.StatusInternalServerError, "gagal memperbarui todo", nil)
		return
	}

	response.OK(c, http.StatusOK, "todo berhasil diperbarui", toTodoResponse(todo))
}

// Delete godoc
// @Summary      Hapus todo
// @Tags         Todos
// @Produce      json
// @Security     BearerAuth
// @Param        id path int true "Todo ID"
// @Success      200 {object} response.Envelope
// @Failure      404 {object} response.Envelope
// @Router       /api/v1/todos/{id} [delete]
func (h *TodoHandler) Delete(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	id, err := parseUintParam(c, "id")
	if err != nil {
		response.Err(c, http.StatusBadRequest, "id tidak valid", nil)
		return
	}

	if err := h.todoUC.Delete(c.Request.Context(), id, userID); err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			response.Err(c, http.StatusNotFound, "todo tidak ditemukan", nil)
			return
		}
		response.Err(c, http.StatusInternalServerError, "gagal menghapus todo", nil)
		return
	}

	response.OK(c, http.StatusOK, "todo berhasil dihapus", nil)
}

func parseUintParam(c *gin.Context, key string) (uint, error) {
	v, err := strconv.ParseUint(c.Param(key), 10, 64)
	return uint(v), err
}

func toTodoResponse(t *entity.Todo) dto.TodoResponse {
	return dto.TodoResponse{
		ID:          t.ID,
		Title:       t.Title,
		Description: t.Description,
		Completed:   t.Completed,
		CreatedAt:   t.CreatedAt,
		UpdatedAt:   t.UpdatedAt,
	}
}
```

## Challenge

### Challenge 1: Tambah Endpoint `PATCH /api/v1/todos/:id/toggle`

Tambahkan endpoint cepat untuk membalik status `completed` (`true` <-> `false`) milik user tanpa harus mengirim ulang `title` dan `description`.

<details>
<summary>Lihat solusi</summary>

Tambahkan di `TodoUsecase`:

```go
func (u *todoUsecase) Toggle(ctx context.Context, id, userID uint) (*entity.Todo, error) {
	todo, err := u.repo.FindByIDAndUser(ctx, id, userID)
	if err != nil {
		return nil, err
	}
	todo.Completed = !todo.Completed
	if err := u.repo.Update(ctx, todo); err != nil {
		return nil, err
	}
	return todo, nil
}
```

Lalu daftarkan `todos.PATCH("/:id/toggle", todoHandler.Toggle)` di router.

</details>

### Challenge 2: Kenapa Filter `user_id = ?` Wajib Ada di Query `GetByID`, `Update`, dan `Delete`?

Jelaskan risiko keamanan yang terjadi jika query hanya memakai `WHERE id = ?`.

<details>
<summary>Lihat solusi</summary>

Tanpa `AND user_id = ?`, user A yang sudah login bisa menebak ID milik user B (misalnya `DELETE /api/v1/todos/42`) dan membaca, mengubah, atau menghapus data milik user B. Celah ini disebut **IDOR (Insecure Direct Object Reference)**.

</details>

## Ringkasan

- Semua operasi `TodoRepository` membatasi data dengan `user_id = ?` untuk mencegah IDOR.
- `List` mendukung pagination (`page`, `limit`), filter `completed`, dan pencarian `ILIKE` di PostgreSQL.
- Setiap endpoint handler sudah siap dilengkapi dokumentasi Swaggo Swagger di bagian berikutnya.

Lanjut ke [Dokumentasi API dengan Swaggo Swagger dan Dependency Injection di main.go](/blog/golang-clean-api-07-swagger-wiring).
