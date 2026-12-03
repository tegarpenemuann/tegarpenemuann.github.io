---
title: "Docker Networking: Connecting Containers"
---

# Docker Networking: Connecting Containers

Real applications rarely stand alone. You usually have an app, database, cache, and other services. Docker networking lets containers communicate in a safe and structured way.

## Default Networks

When you run a container, Docker places it on a network. Common built-in networks:

- `bridge`: default for regular containers.
- `host`: shares the host network (specific use cases).
- `none`: no networking.

For multi-container apps, you usually create a **user-defined bridge network**.


## Creating a Network

```bash
docker network create app-net
docker network ls
docker network inspect app-net
```


## Running Containers on the Same Network

```bash
docker run -d --name db --network app-net \
  -e POSTGRES_PASSWORD=secret \
  postgres:16-alpine

docker run -d --name adminer --network app-net \
  -p 8080:8080 \
  adminer
```

On a user-defined network, containers can resolve each other by **container name** as hostname. For example, `adminer` can connect to host `db` on port `5432`.


## Port Mapping vs Container-to-Container

- **Port mapping** (`-p 8080:80`): exposes a container port to the host.
- **Container-to-container**: through Docker network; no need to expose to host.

Example: a database doesn't need `-p 5432:5432` if only accessed by an app container on the same network.


## Joining a Network

```bash
docker network connect app-net existing-container
docker network disconnect app-net existing-container
```


## Challenges

### Challenge 1: App and Database in a Network

Create a `myapp-net` network, run Postgres named `db` on it, then run Adminer on the same network and access it from the browser.

<details>
<summary>Show solution</summary>

```bash
docker network create myapp-net

docker run -d --name db --network myapp-net \
  -e POSTGRES_PASSWORD=secret \
  postgres:16-alpine

docker run -d --name adminer --network myapp-net \
  -p 8080:8080 \
  adminer
```

Open `http://localhost:8080`. In Adminer, use server `db`, user `postgres`, password `secret`.

</details>

### Challenge 2: When Not to Use Port Mapping?

When should a database container not be published with `-p 5432:5432`?

<details>
<summary>Show solution</summary>

When the database only needs to be accessed by other containers on the same Docker network. In that case, other containers can connect via hostname `db:5432` without exposing the port to the host. This reduces external access surface.

</details>


## Summary

- User-defined bridge networks make container communication easy.
- Containers on the same network can resolve each other by container name.
- Publish ports only when access from outside the Docker network is needed.

Next: [Docker Compose: Running Multi-Container Apps](/en/blog/docker-dasar-06-docker-compose).
