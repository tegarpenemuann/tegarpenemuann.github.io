---
title: "Deployments and ReplicaSets"
---

# Deployments and ReplicaSets

Pods alone are fragile: if they die, they aren't recreated automatically. A **Deployment** gives you a declarative way to run N Pod replicas, perform rolling updates, and roll back.

## Why Deployments?

A Deployment manages a **ReplicaSet**, and the ReplicaSet ensures the Pod count matches the desired state. You usually interact with Deployments, not ReplicaSets directly.

Benefits:

- Maintain replica count.
- Rolling image/config updates.
- Roll back to previous versions.
- Self-healing when Pods fail.


## Deployment YAML Example

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web-deploy
spec:
  replicas: 3
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: nginx
          image: nginx:1.27-alpine
          ports:
            - containerPort: 80
```

Apply and check:

```bash
kubectl apply -f deployment.yaml
kubectl get deployments
kubectl get pods -l app=web
```


## Scaling and Updates

Scale:

```bash
kubectl scale deployment web-deploy --replicas=5
```

Update image:

```bash
kubectl set image deployment/web-deploy nginx=nginx:1.28-alpine
kubectl rollout status deployment/web-deploy
```

Rollback:

```bash
kubectl rollout undo deployment/web-deploy
```


## Challenges

### Challenge 1: Create a Deployment

Create an `api` Deployment with 2 replicas using `httpd:alpine`. Make sure 2 Pods are running.

<details>
<summary>Show solution</summary>

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
spec:
  replicas: 2
  selector:
    matchLabels:
      app: api
  template:
    metadata:
      labels:
        app: api
    spec:
      containers:
        - name: httpd
          image: httpd:alpine
```

```bash
kubectl apply -f api.yaml
kubectl get deployments
kubectl get pods -l app=api
```

</details>

### Challenge 2: Rolling Update

How do you update a Deployment image and check rollout status?

<details>
<summary>Show solution</summary>

```bash
kubectl set image deployment/api httpd=httpd:2.4-alpine
kubectl rollout status deployment/api
kubectl rollout history deployment/api
```

If there's an issue, roll back:

```bash
kubectl rollout undo deployment/api
```

</details>


## Summary

- Deployments manage ReplicaSets and Pod replicas.
- Use Deployments for scaling, rolling updates, and rollbacks.
- Avoid managing production Pods directly without a controller.

Next: [Services and Basic Ingress](/en/blog/kubernetes-dasar-04-service-ingress).
