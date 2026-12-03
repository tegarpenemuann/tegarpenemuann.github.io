---
title: "Docker Basics: Concepts, Install, and Architecture"
---

# Docker Basics: Concepts, Install, and Architecture

Docker helps you run applications in a consistent environment, from your development laptop to production servers. Instead of installing dependencies one by one on every machine, you package the app and its requirements into a container.

## What Is Docker?

Docker is a platform for building, packaging, and running applications as **containers**. Containers run apps in isolation while remaining lightweight because they share the host kernel.

Classic problems Docker solves:

- "It works on my machine, but not on the server."
- Different runtime, library, or OS configuration versions.
- Slow and error-prone environment setup.


## Key Concepts

| Term | Short explanation |
|---|---|
| Image | A read-only template containing app + dependencies + metadata. |
| Container | A running instance created from an image. |
| Dockerfile | A recipe for building an image. |
| Registry | A place to store images, such as Docker Hub. |
| Volume | Data storage that persists beyond a container's lifecycle. |


## Docker Architecture

At a high level, the flow looks like this:

1. **Docker Client** (`docker`) receives commands from you.
2. The client sends commands to the **Docker Daemon** (`dockerd`).
3. The daemon builds images, runs containers, and manages networks/volumes.
4. Images can be pulled/pushed from a **Registry**.

```text
Docker CLI -> Docker Daemon -> containers/images/volumes/networks
                     |
                     -> Registry (Docker Hub, GHCR, etc.)
```


## Install and Verify

Installation depends on your OS:

- **Windows/macOS**: install Docker Desktop.
- **Linux**: install Docker Engine via your distro package manager.

After installation, verify:

```bash
docker --version
docker compose version
docker run hello-world
```

If `hello-world` works, Docker can pull an image from a registry and run a container.


## Containers vs Virtual Machines

| Aspect | Container | Virtual Machine |
|---|---|---|
| Isolation | Isolated process | Full guest OS |
| Size | Usually smaller | Usually larger |
| Startup | Fast | Slower |
| Overhead | Lighter | Heavier |

Containers are not a replacement for VMs in every case, but they are great for packaging and deploying applications.


## Challenges

### Challenge 1: Verify Installation

Run commands to make sure Docker is installed and can run a test container.

<details>
<summary>Show solution</summary>

```bash
docker --version
docker run hello-world
```

If successful, you'll see a message from the `hello-world` image explaining that Docker pulled the image, created a container, and ran it.

</details>

### Challenge 2: Image vs Container

In your own words, what's the difference between an image and a container? Give a simple analogy.

<details>
<summary>Show solution</summary>

- **Image** is a read-only blueprint/template.
- **Container** is a running (or created) instance of that image.

Analogy: an image is like a cake recipe, a container is like a cake made from that recipe. You can make many cakes from one recipe.

</details>


## Summary

- Docker packages applications in containers for consistent environments.
- Key components: client, daemon, image, container, registry, volume, network.
- `docker run hello-world` is a quick way to verify installation.

Next: [Images and Containers: Essential Commands](/en/blog/docker-dasar-02-image-container).
