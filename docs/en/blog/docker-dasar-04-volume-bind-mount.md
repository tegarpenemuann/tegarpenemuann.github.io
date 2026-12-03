---
title: "Persistent Data: Volumes and Bind Mounts"
---

# Persistent Data: Volumes and Bind Mounts

Containers are ephemeral: if you remove a container, data in its writable layer is lost. For data that must survive (databases, uploads, development config), we use **volumes** or **bind mounts**.

## The Container Data Problem

Try running a database without a volume, then delete the container. The data is gone. That's normal for stateless containers, but dangerous for important data.


## Volumes

Volumes are managed by Docker. They're great for production data like databases.

```bash
docker volume create app-data
docker volume ls
docker volume inspect app-data
```

Use a volume when running a container:

```bash
docker run -d --name db \
  -e POSTGRES_PASSWORD=secret \
  -v app-data:/var/lib/postgresql/data \
  postgres:16-alpine
```

The format `-v app-data:/var/lib/postgresql/data` means mount the `app-data` volume to that path inside the container.


## Bind Mounts

A bind mount maps a host folder/file directly into the container. It's great for development because code changes on the host are immediately visible in the container.

```bash
docker run --rm -p 3000:3000 \
  -v ${PWD}:/app \
  -w /app \
  node:20-alpine npm run dev
```

On PowerShell, `${PWD}` can be replaced with an absolute path if needed.


## Volume vs Bind Mount

| Aspect | Volume | Bind Mount |
|---|---|---|
| Managed by | Docker | Host path |
| Good for | Databases, production data | Development, local config |
| Portability | High | Depends on host structure |
| Content control | Through Docker | Directly from host filesystem |


## Named Volumes in Compose (Preview)

In Docker Compose, volumes are usually declared in the `volumes:` section. We'll cover this more in the Compose part.


## Challenges

### Challenge 1: Database Persistence

Run a Postgres container with a named volume so data remains even if the container is removed.

<details>
<summary>Show solution</summary>

```bash
docker volume create pgdata
docker run -d --name pg \
  -e POSTGRES_PASSWORD=secret \
  -v pgdata:/var/lib/postgresql/data \
  postgres:16-alpine
```

Test it: create data, then remove the container and create a new one with the same volume.

```bash
docker stop pg
docker rm pg
docker run -d --name pg2 \
  -e POSTGRES_PASSWORD=secret \
  -v pgdata:/var/lib/postgresql/data \
  postgres:16-alpine
```

The data remains because it lives in the `pgdata` volume.

</details>

### Challenge 2: When to Use a Bind Mount?

You're developing a web app and want code changes in your editor to show up immediately in the container. Choose volume or bind mount? Explain.

<details>
<summary>Show solution</summary>

Use a **bind mount**. A bind mount maps the source code folder on the host into the container, so file changes are visible immediately without rebuilding the image. Volumes are better for Docker-managed persistent data, such as database data.

</details>


## Summary

- Data in a container's writable layer is lost when the container is removed.
- **Volumes** are good for persistent/production data.
- **Bind mounts** are good for development workflows.
- Choose based on need: managed persistence vs host file sync.

Next: [Docker Networking: Connecting Containers](/en/blog/docker-dasar-05-networking).
