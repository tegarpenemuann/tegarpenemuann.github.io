---
title: "Docker Compose: Running Multi-Container Apps"
---

# Docker Compose: Running Multi-Container Apps

Running many containers with long `docker run` commands quickly gets tiring. **Docker Compose** lets you define an entire app stack in one YAML file and run it with a single command.

## What Is Docker Compose?

Compose uses a `compose.yml` (or `docker-compose.yml`) file to describe services, networks, volumes, and other configuration. It's ideal for development and also useful for simple deployments.


## Example compose.yml

```yaml
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgres://postgres:secret@db:5432/app
    depends_on:
      - db

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD: secret
      POSTGRES_DB: app
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
```


## Core Compose Commands

```bash
docker compose up
docker compose up -d
docker compose ps
docker compose logs -f app
docker compose down
docker compose down -v
```

- `up -d` runs in background.
- `down` stops and removes containers/default network.
- `down -v` also removes named volumes (careful: data loss).


## Build, Environment, and Overrides

Build an image from a Dockerfile:

```yaml
services:
  app:
    build:
      context: .
      dockerfile: Dockerfile
```

Environment variables can come from `.env` or `environment:`. For development, you often use `compose.override.yml` or separate compose files.


## Depends On and Service Readiness

`depends_on` controls startup order, but it doesn't always guarantee the service is ready to accept connections. For databases, apps usually need connection retries or healthchecks.

Simple healthcheck example:

```yaml
db:
  image: postgres:16-alpine
  healthcheck:
    test: ["CMD-SHELL", "pg_isready -U postgres"]
    interval: 5s
    timeout: 5s
    retries: 5
```


## Challenges

### Challenge 1: Compose for Web + DB

Create a minimal `compose.yml` with a `db` (Postgres) service and `adminer` accessible from the host.

<details>
<summary>Show solution</summary>

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD: secret
    volumes:
      - pgdata:/var/lib/postgresql/data

  adminer:
    image: adminer
    ports:
      - "8080:8080"
    depends_on:
      - db

volumes:
  pgdata:
```

Run it:

```bash
docker compose up -d
docker compose ps
```

</details>

### Challenge 2: Safe Down

What's the difference between `docker compose down` and `docker compose down -v`? When should you be careful?

<details>
<summary>Show solution</summary>

- `docker compose down` stops and removes containers and networks created by Compose.
- `docker compose down -v` does the same **plus removes named volumes** declared in the compose file.

Be careful with `-v` because persistent data like databases can be lost.

</details>


## Summary

- Docker Compose defines multi-container apps in YAML.
- Core commands: `up`, `ps`, `logs`, `down`.
- `depends_on` controls startup order, not readiness.
- Use volumes for persistent data and be careful with `down -v`.

Next: [Multi-Stage Builds, Image Optimization, and Best Practices](/en/blog/docker-dasar-07-multi-stage-best-practices).
