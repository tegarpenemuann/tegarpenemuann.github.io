---
title: "Debugging, Logs, Resource Limits, and Deployment Basics"
---

# Debugging, Logs, Resource Limits, and Deployment Basics

Running containers is only half the journey. When there's an error, a restart loop, or weird performance, you need to know how to debug. This part closes the series with essential debugging tools, resource limits, and basic deployment workflow.

## Viewing Logs

```bash
docker logs my-app
docker logs -f --tail 100 my-app
docker compose logs -f app
```

`-f` follows logs live, `--tail 100` shows the last 100 lines.


## Entering a Container

```bash
docker exec -it my-app sh
# or bash if available
docker exec -it my-app bash
```

Use this to check files, env vars, processes, or network connectivity from inside the container.


## Inspect and Status

```bash
docker ps -a
docker inspect my-app
docker stats
```

- `ps -a` shows exited containers too.
- `inspect` shows config, env, mounts, network, state.
- `stats` shows live CPU/memory/network usage.


## Exit Codes and Restart Policies

Check why a container stopped:

```bash
docker ps -a
docker logs my-app
```

Restart policies are useful for services that should stay up:

```bash
docker run -d --restart unless-stopped --name web nginx:alpine
```

Common options: `no`, `on-failure`, `always`, `unless-stopped`. Choose based on need; don't default to `always` blindly.


## Resource Limits

Limit resources so one container doesn't consume the host:

```bash
docker run -d --name app \
  --memory="256m" \
  --cpus="0.5" \
  my-app:1.0
```

In Compose:

```yaml
services:
  app:
    image: my-app:1.0
    deploy:
      resources:
        limits:
          cpus: "0.5"
          memory: 256M
```

Note: `deploy.resources` support depends on context/runtime; in non-Swarm setups you may need other approaches. The goal remains: set reasonable limits.


## Basic Deployment Workflow

A common simple workflow:

1. **Build** an image with version/commit tag.
2. **Test** the image/container.
3. **Push** to a registry.
4. **Pull** on the server.
5. **Run/Compose up** with production env/config.
6. **Monitor** logs, healthchecks, and metrics.

Example tag and push:

```bash
docker build -t ghcr.io/user/my-app:1.0.0 .
docker push ghcr.io/user/my-app:1.0.0
```

On the server:

```bash
docker pull ghcr.io/user/my-app:1.0.0
docker compose up -d
```


## Basic Production Checklist

- Use specific image tags, not `latest`.
- Store secrets in a secret manager/runtime env, not in images.
- Use healthchecks.
- Limit resources.
- Make logs accessible/observable.
- Back up important data volumes.


## Challenges

### Challenge 1: Debug a Failing Container

The `my-app` container exits immediately. Name the first 3 commands you'd run to investigate.

<details>
<summary>Show solution</summary>

```bash
docker ps -a
docker logs my-app
docker inspect my-app
```

- `docker ps -a` shows status and exit code.
- `docker logs my-app` shows application errors.
- `docker inspect my-app` checks env, command, mounts, and config.

If needed, rerun interactively or override the command to debug deeper.

</details>

### Challenge 2: Simple Deploy Workflow

Order these basic deploy steps: push image, build image, pull on server, run container.

<details>
<summary>Show solution</summary>

Correct order:

1. **Build** image
2. **Push** image to registry
3. **Pull** image on server
4. **Run/Compose up** container on server

Make sure the image has a clear version tag, e.g. `my-app:1.0.0`, not `latest`.

</details>


## Summary

- Docker debugging starts with `logs`, `ps -a`, `inspect`, `exec`, and `stats`.
- Restart policies and resource limits improve service stability.
- Basic deploy workflow: build, test, push, pull, run, monitor.
- This series gives you Docker foundations; next steps can be CI/CD, registries, security, or Kubernetes.
