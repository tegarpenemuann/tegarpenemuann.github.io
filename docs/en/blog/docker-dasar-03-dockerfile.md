---
title: "Writing Dockerfiles: Build Your Own Image"
---

# Writing Dockerfiles: Build Your Own Image

So far we've used ready-made images. In real projects, you usually need to build your own. A **Dockerfile** is a recipe that describes how to build that image reproducibly.

## Dockerfile Anatomy

A simple example for a Node.js app:

```dockerfile
# 1. Base image
FROM node:20-alpine

# 2. Working directory inside the container
WORKDIR /app

# 3. Copy dependency files first (for caching)
COPY package*.json ./

# 4. Install dependencies
RUN npm install

# 5. Copy source code
COPY . .

# 6. Document the port
EXPOSE 3000

# 7. Default command when container starts
CMD ["npm", "start"]
```


## Common Instructions

| Instruction | Purpose |
|---|---|
| `FROM` | Starting base image. |
| `WORKDIR` | Working directory for subsequent instructions. |
| `COPY` | Copies files from host into the image. |
| `RUN` | Runs a command during image build. |
| `ENV` | Sets an environment variable. |
| `EXPOSE` | Documents the port used. |
| `CMD` | Default command when the container runs. |


## Build and Run

```bash
docker build -t my-app:1.0 .
docker run --rm -p 3000:3000 my-app:1.0
```

- `-t my-app:1.0` sets the name and tag.
- `.` is the build context (current folder).
- `--rm` removes the container when it stops.


## .dockerignore

Use `.dockerignore` so unnecessary files don't enter the build context:

```txt
node_modules
.git
npm-debug.log
Dockerfile
```

This speeds up builds and reduces context size.


## Layers and Cache

Major instructions usually create layers. Docker can reuse cache if the instruction and involved files haven't changed. That's why `COPY package*.json` and `RUN npm install` often come before `COPY . .`.


## Challenges

### Challenge 1: Dockerfile for a Simple App

Write a Dockerfile for a Node.js app that runs `npm start` on port 3000. Use `node:20-alpine` as the base image.

<details>
<summary>Show solution</summary>

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
```

Build and run:

```bash
docker build -t simple-node:1.0 .
docker run --rm -p 3000:3000 simple-node:1.0
```

</details>

### Challenge 2: Why Is .dockerignore Important?

Give two reasons to use `.dockerignore`.

<details>
<summary>Show solution</summary>

1. **Faster builds**: smaller build context means Docker doesn't send irrelevant files.
2. **Cleaner/safer images**: prevents files like `.git`, local secrets, or host `node_modules` from being copied into the image.

</details>


## Summary

- A Dockerfile is a recipe for building an image.
- Basic instructions: `FROM`, `WORKDIR`, `COPY`, `RUN`, `EXPOSE`, `CMD`.
- `.dockerignore` and instruction order affect build speed and caching.

Next: [Persistent Data: Volumes and Bind Mounts](/en/blog/docker-dasar-04-volume-bind-mount).
