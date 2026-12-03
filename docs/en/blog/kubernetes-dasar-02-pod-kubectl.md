---
title: "Pods and Basic Kubectl"
---

# Pods and Basic Kubectl

A Pod is the smallest deployable unit in Kubernetes. Before moving to Deployments and Services, you need to be comfortable creating, inspecting, and deleting Pods with `kubectl`.

## What Is a Pod?

A Pod is a wrapper for one or more containers that:

- Share the same **IP** and network ports.
- Can share **volumes**.
- Are scheduled together on the same node.

Most cases use one container per Pod. Multi-container Pods are used for special patterns like sidecars.


## Kubectl: The Main Tool

`kubectl` is the CLI for interacting with the API Server. Common pattern:

```bash
kubectl <verb> <resource> [name] [flags]
```

Examples:

```bash
kubectl get pods
kubectl get pods -o wide
kubectl describe pod my-pod
kubectl delete pod my-pod
```


## Creating a Pod

Quick (imperative) way:

```bash
kubectl run nginx --image=nginx:alpine --port=80
```

Declarative YAML way (recommended for real work):

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx-pod
  labels:
    app: nginx
spec:
  containers:
    - name: nginx
      image: nginx:alpine
      ports:
        - containerPort: 80
```

Apply:

```bash
kubectl apply -f pod.yaml
kubectl get pods
```


## Inspect, Logs, and Exec

```bash
kubectl describe pod nginx-pod
kubectl logs nginx-pod
kubectl exec -it nginx-pod -- sh
```

If a Pod has multiple containers, add `-c <container-name>`.

For quick debugging, you can also port-forward:

```bash
kubectl port-forward pod/nginx-pod 8080:80
```


## Challenges

### Challenge 1: Create an Nginx Pod

Create a Pod named `web` using `nginx:alpine`, then check its status until it's `Running`.

<details>
<summary>Show solution</summary>

```bash
kubectl run web --image=nginx:alpine
kubectl get pods -w
```

Or with YAML:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: web
spec:
  containers:
    - name: nginx
      image: nginx:alpine
```

```bash
kubectl apply -f web.yaml
kubectl get pods
```

</details>

### Challenge 2: Debug a Pod

Your Pod fails to start. What commands would you use to see events and logs?

<details>
<summary>Show solution</summary>

```bash
kubectl describe pod <pod-name>
kubectl logs <pod-name>
```

`describe` shows events like image pull errors, scheduling issues, or probe failures. `logs` shows application/container output.

</details>


## Summary

- A Pod is the smallest unit in Kubernetes.
- `kubectl` is used to create/get/describe/logs/exec/delete.
- Declarative YAML is easier to version control than imperative commands.

Next: [Deployments and ReplicaSets](/en/blog/kubernetes-dasar-03-deployment).
