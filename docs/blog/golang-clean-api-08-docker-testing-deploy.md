---
title: "Dockerize Aplikasi Go, Unit Testing Usecase, dan Checklist Produksi"
---

# Dockerize Aplikasi Go, Unit Testing Usecase, dan Checklist Produksi

Di bagian penutup seri ini, kita membuktikan langsung manfaat Clean Architecture dengan menulis **unit test usecase memakai mock repository tanpa database**, mengemas API Go + `golang-migrate` + PostgreSQL ke dalam **Docker Compose**, dan meninjau checklist keamanan sebelum masuk produksi.

## Unit Testing Usecase dengan Mock Repository

Karena `TodoUsecase` hanya bergantung pada interface `repository.TodoRepository`, kamu bisa mengujinya dalam milidetik tanpa menyalakan PostgreSQL.

Buat `internal/usecase/todo_usecase_test.go`:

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

	created, err := uc.Create(ctx, 1, "  Belajar Go  ", "Clean Architecture")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if created.Title != "Belajar Go" {
		t.Fatalf("expected trimmed title, got %q", created.Title)
	}

	// User 2 tidak boleh bisa mengambil todo milik User 1
	if _, err := uc.GetByID(ctx, created.ID, 2); err != repository.ErrNotFound {
		t.Fatalf("expected ErrNotFound for another user, got %v", err)
	}
}
```

Jalankan semua test beserta detektor race condition:

```bash
go test -v -race ./...
```

## Multi-Stage `Dockerfile` untuk Aplikasi Go

Buat `Dockerfile` dengan multi-stage build agar image produksi kecil (~15-20 MB) dan berjalan sebagai user non-root:

```dockerfile
# Stage 1: Build binary
FROM golang:1.23-alpine AS builder
WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /app/api ./cmd/api

# Stage 2: Runtime minimal
FROM alpine:3.20
RUN adduser -D -u 10001 appuser
WORKDIR /app

COPY --from=builder /app/api ./api
RUN mkdir -p /app/uploads && chown -R appuser:appuser /app

USER appuser
EXPOSE 8080
ENTRYPOINT ["./api"]
```

## Docker Compose Penuh: PostgreSQL + `golang-migrate` + API

Lengkapi `docker-compose.yml` agar sekali jalankan `docker compose up --build`, PostgreSQL menyala, migrasi `golang-migrate` dieksekusi otomatis, lalu API Go mulai melayani request dengan folder `uploads` yang persisten:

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

Jalankan seluruh stack:

```bash
docker compose up -d --build
docker compose logs -f api
```

## Checklist Keamanan Sebelum Produksi

- **Secret kuat & terpisah**: buat `JWT_ACCESS_SECRET` dan `JWT_REFRESH_SECRET` acak minimal 32 byte lewat `openssl rand -hex 32` dan jangan pernah commit `.env`.
- **CORS ketat**: pasang middleware CORS (`github.com/gin-contrib/cors`) yang hanya mengizinkan domain frontend resmi.
- **Rate limiting**: batasi percobaan login & register per IP untuk mencegah brute force.
- **Object Storage untuk multi-instance**: jika API dijalankan lebih dari satu replica/container, ganti `LocalImageStorage` ke S3 / Cloudflare R2 / MinIO lewat interface `storage.ImageStorage` yang sudah kita siapkan.
- **HTTPS**: selalu terminasi TLS di reverse proxy (Nginx, Caddy, Cloudflare, atau Load Balancer).

## Referensi Dokumentasi Resmi

- [Dokumentasi Testing Go (`testing`)](https://pkg.go.dev/testing)
- [Docker Multi-Stage Builds](https://docs.docker.com/build/building/multi-stage/)
- [Docker Compose `depends_on` Conditions](https://docs.docker.com/compose/how-tos/startup-order/)

## Challenge

### Challenge 1: Tambah Unit Test `Update` dan `Delete` di `todo_usecase_test.go`

Tambahkan test yang memverifikasi `Update` berhasil mengubah `Completed` menjadi `true`, lalu `Delete` menghapus item sehingga `GetByID` mengembalikan `repository.ErrNotFound`.

<details>
<summary>Lihat solusi</summary>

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

### Challenge 2: Jalankan Stack Penuh di Docker dan Cek `/health`

Jalankan `docker compose up -d --build`, lalu pastikan service `migrate` selesai sukses dan `curl http://localhost:8080/health` mengembalikan `{"status":"ok"}`.

<details>
<summary>Lihat solusi</summary>

```bash
docker compose up -d --build
docker compose ps
curl http://localhost:8080/health
```

</details>

## Ringkasan

- Clean Architecture memungkinkan unit test usecase berjalan cepat memakai mock repository tanpa database.
- Multi-stage `Dockerfile` menghasilkan image Go ramping dengan user non-root.
- `docker-compose.yml` mengoordinasikan PostgreSQL healthcheck, migrasi otomatis `golang-migrate`, dan API Go dengan volume persisten untuk `uploads`.
- Langkah lanjut: integrasikan structured logging (`log/slog`), OpenTelemetry tracing, serta penyimpanan gambar ke S3/MinIO untuk skalabilitas horizontal.
