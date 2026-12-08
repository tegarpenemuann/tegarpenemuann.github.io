---
title: "Dockerizing the Go App, Usecase Unit Testing, and Production Checklist"
---

# Dockerizing the Go App, Usecase Unit Testing, and Production Checklist

In the final part of this series, we prove the payoff of Clean Architecture by writing **fast unit tests for usecases using mock repositories**, packaging the Go API + `golang-migrate` + PostgreSQL in **Docker Compose**, and reviewing a practical production security checklist.

## Unit Testing Usecases with a Mock Repository

Because `TodoUsecase` depends only on the `repository.TodoRepository` interface, you can test business logic in milliseconds without a running database.

Create `internal/usecase/todo_usecase_test.go`:

```go
package usecase

import (
	"context"
	"testing"

	"github.com/username/go-todo-clean-api/internal/entity"
	"github.com/username/go-todo-clean-api/internal/repository"
)

type mockTodoRepo struct {
	todos  map[uint]*entity.Todo
	nextID uint
}

func newMockTodoRepo() *mockTodoRepo {
	return &mockTodoRepo{todos: map[uint]*entity.Todo{}, nextID: 1}
}

func (m *mockTodoRepo) Create(_ context.Context, todo *entity.Todo) error {
	todo.ID = m.nextID
	m.nextID++
	cp := *todo
	m.todos[todo.ID] = &cp
	return nil
}

func (m *mockTodoRepo) FindAll(_ context.Context, filter repository.TodoFilter) ([]entity.Todo, int64, error) {
	var list []entity.Todo
	for _, t := range m.todos {
		if t.UserID == filter.UserID {
			list = append(list, *t)
		}
	}
	return list, int64(len(list)), nil
}

func (m *mockTodoRepo) FindByIDAndUser(_ context.Context, id, userID uint) (*entity.Todo, error) {
	t, ok := m.todos[id]
	if !ok || t.UserID != userID {
		return nil, repository.ErrNotFound
	}
	cp := *t
	return &cp, nil
}

func (m *mockTodoRepo) Update(_ context.Context, todo *entity.Todo) error {
	cp := *todo
	m.todos[todo.ID] = &cp
	return nil
}

func (m *mockTodoRepo) Delete(_ context.Context, id, userID uint) error {
	t, ok := m.todos[id]
	if !ok || t.UserID != userID {
		return repository.ErrNotFound
	}
	delete(m.todos, id)
	return nil
}

func TestTodoUsecase_CreateAndIsolateByUser(t *testing.T) {
	repo := newMockTodoRepo()
	uc := NewTodoUsecase(repo)
	ctx := context.Background()

	created, err := uc.Create(ctx, 1, "  Learn Go  ", "Clean Architecture")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if created.Title != "Learn Go" {
		t.Fatalf("expected trimmed title, got %q", created.Title)
	}

	// User 2 must not be able to read User 1's todo
	if _, err := uc.GetByID(ctx, created.ID, 2); err != repository.ErrNotFound {
		t.Fatalf("expected ErrNotFound for another user, got %v", err)
	}
}
```

Run tests with Go's race detector enabled:

```bash
go test -v -race ./...
```

## Multi-Stage `Dockerfile` for the Go API

Create a multi-stage `Dockerfile` producing a lean runtime image (~15-20 MB) running as a non-root user:

```dockerfile
# Stage 1: Build binary
FROM golang:1.23-alpine AS builder
WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /app/api ./cmd/api

# Stage 2: Minimal runtime
FROM alpine:3.20
RUN adduser -D -u 10001 appuser
WORKDIR /app

COPY --from=builder /app/api ./api
RUN mkdir -p /app/uploads && chown -R appuser:appuser /app

USER appuser
EXPOSE 8080
ENTRYPOINT ["./api"]
```

## Complete Docker Compose: PostgreSQL + `golang-migrate` + API

Expand `docker-compose.yml` so a single `docker compose up --build` starts PostgreSQL, runs `golang-migrate` automatically once Postgres is healthy, and boots the Go API with persistent `uploads` storage:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: todo_postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${DB_USER:-postgres}
      POSTGRES_PASSWORD: ${DB_PASSWORD:-postgres}
      POSTGRES_DB: ${DB_NAME:-todo_db}
    ports:
      - "${DB_PORT:-5432}:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER:-postgres} -d ${DB_NAME:-todo_db}"]
      interval: 5s
      timeout: 5s
      retries: 10

  migrate:
    image: migrate/migrate:v4.18.1
    depends_on:
      postgres:
        condition: service_healthy
    volumes:
      - ./migrations:/migrations:ro
    command:
      - "-path=/migrations"
      - "-database=postgres://${DB_USER:-postgres}:${DB_PASSWORD:-postgres}@postgres:5432/${DB_NAME:-todo_db}?sslmode=disable"
      - "up"
    restart: "no"

  api:
    build: .
    container_name: todo_api
    depends_on:
      postgres:
        condition: service_healthy
      migrate:
        condition: service_completed_successfully
    environment:
      APP_PORT: 8080
      APP_ENV: ${APP_ENV:-development}
      DB_HOST: postgres
      DB_PORT: 5432
      DB_USER: ${DB_USER:-postgres}
      DB_PASSWORD: ${DB_PASSWORD:-postgres}
      DB_NAME: ${DB_NAME:-todo_db}
      DB_SSLMODE: disable
      JWT_ACCESS_SECRET: ${JWT_ACCESS_SECRET}
      JWT_REFRESH_SECRET: ${JWT_REFRESH_SECRET}
      JWT_ACCESS_TTL_MINUTES: 15
      JWT_REFRESH_TTL_HOURS: 168
      UPLOAD_DIR: /app/uploads
      MAX_UPLOAD_MB: 2
    ports:
      - "8080:8080"
    volumes:
      - uploads_data:/app/uploads
    restart: unless-stopped

volumes:
  pgdata:
  uploads_data:
```

Launch the entire stack:

```bash
docker compose up -d --build
docker compose logs -f api
```

## Production Security Checklist

- **Strong, separate secrets**: generate random 32+ byte `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values with `openssl rand -hex 32` and never commit `.env`.
- **Strict CORS**: configure `github.com/gin-contrib/cors` to allow only trusted frontend origins.
- **Rate limiting**: throttle `/auth/login` and `/auth/register` per IP to defend against brute-force attempts.
- **Object storage for multi-replica scaling**: when running multiple API replicas, swap `LocalImageStorage` for S3, Cloudflare R2, or MinIO via the `storage.ImageStorage` interface.
- **HTTPS**: terminate TLS behind a reverse proxy or load balancer (Nginx, Caddy, Cloudflare).

## Official Documentation

- [Go `testing` Package Docs](https://pkg.go.dev/testing)
- [Docker Multi-Stage Builds](https://docs.docker.com/build/building/multi-stage/)
- [Docker Compose Startup Order](https://docs.docker.com/compose/how-tos/startup-order/)

## Challenges

### Challenge 1: Add `Update` and `Delete` Unit Tests in `todo_usecase_test.go`

Add a test verifying that `Update` sets `Completed` to `true` and `Delete` removes the todo so `GetByID` returns `repository.ErrNotFound`.

<details>
<summary>Show solution</summary>

```go
func TestTodoUsecase_UpdateAndDelete(t *testing.T) {
	repo := newMockTodoRepo()
	uc := NewTodoUsecase(repo)
	ctx := context.Background()

	item, _ := uc.Create(ctx, 1, "Task 1", "Desc")

	updated, err := uc.Update(ctx, item.ID, 1, "Task 1 Updated", "Done", true)
	if err != nil {
		t.Fatalf("unexpected update error: %v", err)
	}
	if !updated.Completed || updated.Title != "Task 1 Updated" {
		t.Fatalf("unexpected updated values: %+v", updated)
	}

	if err := uc.Delete(ctx, item.ID, 1); err != nil {
		t.Fatalf("unexpected delete error: %v", err)
	}
	if _, err := uc.GetByID(ctx, item.ID, 1); err != repository.ErrNotFound {
		t.Fatalf("expected ErrNotFound after delete, got %v", err)
	}
}
```

</details>

### Challenge 2: Launch the Full Docker Stack and Probe `/health`

Run `docker compose up -d --build`, confirm `migrate` completes successfully, and verify `curl http://localhost:8080/health` returns `{"status":"ok"}`.

<details>
<summary>Show solution</summary>

```bash
docker compose up -d --build
docker compose ps
curl http://localhost:8080/health
```

</details>

## Summary

- Clean Architecture makes usecase unit testing fast and database-free via mock repositories.
- Multi-stage Dockerfiles produce lean, non-root Go binaries ready for deployment.
- `docker-compose.yml` coordinates PostgreSQL healthchecks, automatic `golang-migrate` execution, and the Go API with persistent `uploads`.
- Next steps: add structured logging (`log/slog`), OpenTelemetry tracing, and S3/MinIO object storage for horizontal scaling.
