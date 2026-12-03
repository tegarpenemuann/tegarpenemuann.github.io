---
title: "Images and Containers: Essential Commands"
---

# Images and Containers: Essential Commands

After Docker is installed, the next step is understanding the two most important objects: **images** and **containers**. Most day-to-day Docker workflows revolve around creating, running, inspecting, and cleaning them up.

## Image vs Container

- **Image**: a read-only package. Example: `nginx:alpine`.
- **Container**: a running process created from an image.

One image can be used to create many containers.


## Pulling an Image

Pull an image from a registry:

```bash
docker pull nginx:alpine
docker images
```

`docker images` shows local images, including tags and sizes.


## Running a Container

```bash
docker run --name web -p 8080:80 -d nginx:alpine
```

Option meanings:

- `--name web`: gives the container a name.
- `-p 8080:80`: maps host port 8080 to container port 80.
- `-d`: detached mode (runs in background).

Check containers:

```bash
docker ps
docker ps -a
```

`docker ps` shows running containers; `-a` shows all.


## Logs, Exec, and Inspect

View logs:

```bash
docker logs web
docker logs -f web
```

Enter a container:

```bash
docker exec -it web sh
```

Inspect configuration/runtime details:

```bash
docker inspect web
```


## Stop, Start, Remove

```bash
docker stop web
docker start web
docker rm web
```

Remove an image:

```bash
docker rmi nginx:alpine
```

Note: a container using an image usually must be removed before the image can be removed.


## Cleaning Up Resources

```bash
docker container prune
docker image prune
docker system prune
```

Be careful with `system prune` because it can remove unused resources.


## Challenges

### Challenge 1: Run Nginx

Run an Nginx container in the background named `my-nginx`, mapping host port `8081` to container port `80`. Confirm it's running.

<details>
<summary>Show solution</summary>

```bash
docker run --name my-nginx -p 8081:80 -d nginx:alpine
docker ps
```

Open `http://localhost:8081` to see the default Nginx page. To clean up:

```bash
docker stop my-nginx
docker rm my-nginx
```

</details>

### Challenge 2: View Logs and Enter the Container

For a running container, show its logs and then open a shell inside it.

<details>
<summary>Show solution</summary>

```bash
docker logs my-nginx
docker exec -it my-nginx sh
```

Inside the shell, you can check files, for example:

```sh
ls /usr/share/nginx/html
exit
```

</details>


## Summary

- An image is a template; a container is a running instance.
- Core commands: `pull`, `images`, `run`, `ps`, `logs`, `exec`, `stop`, `rm`.
- Get in the habit of cleaning up unused containers/images.

Next: [Writing Dockerfiles: Build Your Own Image](/en/blog/docker-dasar-03-dockerfile).
