---
title: "Multi-Stage Builds, Image Optimization, and Best Practices"
---

# Multi-Stage Builds, Image Optimization, and Best Practices

Large, messy Docker images make builds slow, deployments heavy, and security surfaces bigger. In this part, we'll cover how to make images smaller, faster, and safer with **multi-stage builds** and best practices.

## Why Image Size Matters

- Faster pull/push in CI/CD.
- Faster deployments.
- Fewer dependencies = smaller attack surface.
- More effective layer caching.


## Multi-Stage Builds

A multi-stage build separates the build stage from the runtime stage. The build output is copied into a smaller final image.

Go app example:

```dockerfile
# Stage 1: build
FROM golang:1.22-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o server .

# Stage 2: runtime
FROM alpine:3.20
WORKDIR /app
COPY --from=builder /app/server ./server
EXPOSE 8080
CMD ["./server"]
```

The final image doesn't need the Go toolchain, only the built binary.


## Dockerfile Best Practices

### 1. Use the Right Base Image

Pick a specific and small image when appropriate (`alpine`, `slim`, or distroless depending on needs). Avoid `latest` for production.

### 2. Leverage Layer Cache

Put rarely changing steps earlier:

```dockerfile
COPY package*.json ./
RUN npm ci
COPY . .
```

### 3. Use .dockerignore

Don't send `.git`, `node_modules`, local build artifacts, or sensitive files into the build context.

### 4. Run as Non-Root

```dockerfile
RUN addgroup -S app && adduser -S app -G app
USER app
```

### 5. Don't Store Secrets in Images

Don't `COPY .env` or hardcode passwords/API keys in Dockerfiles. Use environment variables, secret managers, or runtime mechanisms.


## Inspecting Image Size

```bash
docker images
docker image history my-app:1.0
```

`docker image history` helps you see which layers are large.


## Challenges

### Challenge 1: Simple Multi-Stage

Why can multi-stage builds make images smaller? Explain with a short example.

<details>
<summary>Show solution</summary>

Because build tools don't end up in the final image. Example: the first stage uses `golang:1.22-alpine` to compile, the second stage uses only `alpine` and copies the built binary. The final image doesn't contain the compiler, source code, or build dependencies not needed at runtime.

</details>

### Challenge 2: Fix This Dockerfile

What's wrong with the following Dockerfile?

```dockerfile
FROM node:latest
WORKDIR /app
COPY . .
RUN npm install
CMD ["npm", "start"]
```

<details>
<summary>Show solution</summary>

Several issues:

1. **`node:latest` is not deterministic**: version can change; better pin a specific version.
2. **Suboptimal caching**: `COPY . .` before `npm install` makes install cache invalid often.
3. **No `.dockerignore` mentioned**: `node_modules`, `.git`, etc. may enter build context.
4. **Runs as root** (default): better use a non-root user when possible.

Better version:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
USER node
CMD ["npm", "start"]
```

</details>


## Summary

- Multi-stage builds separate build and runtime to keep final images small.
- Key optimizations: right base image, layer order, `.dockerignore`, non-root, no secrets.
- Use `docker image history` to analyze layer size.

Next: [Debugging, Logs, Resource Limits, and Deployment Basics](/en/blog/docker-dasar-08-debugging-deploy).
