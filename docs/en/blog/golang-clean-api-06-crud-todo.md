---
title: "Implementing Per-User Protected Todo CRUD with Gin and GORM"
---

# Implementing Per-User Protected Todo CRUD with Gin and GORM

In this part we build the core **Todo CRUD** slice scoped strictly to the authenticated user. Every query filters by `user_id = ?` to prevent **IDOR (Insecure Direct Object Reference)** vulnerabilities, while supporting pagination (`page`, `limit`), `completed` filtering, and search (`q`).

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

## DTOs and Gin Todo Handler

Create `internal/delivery/http/dto/todo_dto.go`:

```go
package dto

import "time"

type CreateTodoRequest struct {
	Title       string `json:"title" binding:"required,min=1,max=150" example:"Learn Go Clean Architecture"`
	Description string `json:"description" binding:"max=1000" example:"Finish Todo CRUD module"`
}

type UpdateTodoRequest struct {
	Title       string `json:"title" binding:"required,min=1,max=150" example:"Learn Go Clean Architecture"`
	Description string `json:"description" binding:"max=1000" example:"Completed"`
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

Create `internal/delivery/http/handler/todo_handler.go`:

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
// @Summary      Create a new todo
// @Tags         Todos
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        request body dto.CreateTodoRequest true "Todo payload"
// @Success      201 {object} response.Envelope{data=dto.TodoResponse}
// @Failure      400 {object} response.Envelope
// @Failure      401 {object} response.Envelope
// @Router       /api/v1/todos [post]
func (h *TodoHandler) Create(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	var req dto.CreateTodoRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Err(c, http.StatusBadRequest, "invalid input", err.Error())
		return
	}

	todo, err := h.todoUC.Create(c.Request.Context(), userID, req.Title, req.Description)
	if err != nil {
		response.Err(c, http.StatusInternalServerError, "failed to create todo", nil)
		return
	}

	response.OK(c, http.StatusCreated, "todo created", toTodoResponse(todo))
}

// List godoc
// @Summary      List authenticated user's todos
// @Tags         Todos
// @Produce      json
// @Security     BearerAuth
// @Param        page      query int    false "Page number" default(1)
// @Param        limit     query int    false "Items per page" default(10)
// @Param        completed query bool   false "Filter by completion status"
// @Param        q         query string false "Search keyword"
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
		response.Err(c, http.StatusInternalServerError, "failed to list todos", nil)
		return
	}

	items := make([]dto.TodoResponse, 0, len(result.Items))
	for i := range result.Items {
		items = append(items, toTodoResponse(&result.Items[i]))
	}

	response.OK(c, http.StatusOK, "todos fetched", dto.TodoListResponse{
		Items: items,
		Total: result.Total,
		Page:  result.Page,
		Limit: result.Limit,
	})
}

// GetByID godoc
// @Summary      Get todo by ID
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
		response.Err(c, http.StatusBadRequest, "invalid id", nil)
		return
	}

	todo, err := h.todoUC.GetByID(c.Request.Context(), id, userID)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			response.Err(c, http.StatusNotFound, "todo not found", nil)
			return
		}
		response.Err(c, http.StatusInternalServerError, "failed to fetch todo", nil)
		return
	}

	response.OK(c, http.StatusOK, "todo fetched", toTodoResponse(todo))
}

// Update godoc
// @Summary      Update todo
// @Tags         Todos
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        id      path int                   true "Todo ID"
// @Param        request body dto.UpdateTodoRequest true "Update payload"
// @Success      200 {object} response.Envelope{data=dto.TodoResponse}
// @Failure      404 {object} response.Envelope
// @Router       /api/v1/todos/{id} [put]
func (h *TodoHandler) Update(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	id, err := parseUintParam(c, "id")
	if err != nil {
		response.Err(c, http.StatusBadRequest, "invalid id", nil)
		return
	}

	var req dto.UpdateTodoRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Err(c, http.StatusBadRequest, "invalid input", err.Error())
		return
	}

	todo, err := h.todoUC.Update(c.Request.Context(), id, userID, req.Title, req.Description, req.Completed)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			response.Err(c, http.StatusNotFound, "todo not found", nil)
			return
		}
		response.Err(c, http.StatusInternalServerError, "failed to update todo", nil)
		return
	}

	response.OK(c, http.StatusOK, "todo updated", toTodoResponse(todo))
}

// Delete godoc
// @Summary      Delete todo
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
		response.Err(c, http.StatusBadRequest, "invalid id", nil)
		return
	}

	if err := h.todoUC.Delete(c.Request.Context(), id, userID); err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			response.Err(c, http.StatusNotFound, "todo not found", nil)
			return
		}
		response.Err(c, http.StatusInternalServerError, "failed to delete todo", nil)
		return
	}

	response.OK(c, http.StatusOK, "todo deleted", nil)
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

## Challenges

### Challenge 1: Add `PATCH /api/v1/todos/:id/toggle`

Add a convenience endpoint that flips `completed` (`true` <-> `false`) for a user's todo without resending `title` and `description`.

<details>
<summary>Show solution</summary>

In `TodoUsecase`:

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

Mount `todos.PATCH("/:id/toggle", todoHandler.Toggle)` in the router.

</details>

### Challenge 2: Why Always Scope Queries by `user_id = ?`?

Explain the vulnerability introduced if `GetByID`, `Update`, or `Delete` only filtered by `WHERE id = ?`.

<details>
<summary>Show solution</summary>

Without `AND user_id = ?`, any authenticated user could guess another user's numeric ID (such as `DELETE /api/v1/todos/42`) and read, edit, or delete someone else's data. This vulnerability is known as **IDOR (Insecure Direct Object Reference)**.

</details>

## Summary

- Every `TodoRepository` query scopes records by `user_id = ?` to prevent IDOR.
- `List` supports pagination (`page`, `limit`), `completed` filtering, and PostgreSQL `ILIKE` search.
- All handler methods include Swaggo annotations ready for OpenAPI generation in the next part.

Next: [API Documentation with Swaggo Swagger and Dependency Wiring in main.go](/en/blog/golang-clean-api-07-swagger-wiring).
