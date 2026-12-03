---
title: "Scaling, Health Checks, and Resource Limits"
---

# Scaling, Health Checks, and Resource Limits

Production apps need to handle load, recover from failures, and not monopolize cluster resources. In Kubernetes, this is handled with scaling, probes, and resource requests/limits.

## Scaling

**Manual scaling**:

```bash
kubectl scale deployment web --replicas=4
```

**Horizontal Pod Autoscaler (HPA)** increases/decreases replicas based on metrics (usually CPU/memory/custom). Concept example:

```bash
kubectl autoscale deployment web --cpu-percent=70 --min=2 --max=10
```

HPA requires a metrics server/metrics pipeline in the cluster.


## Liveness, Readiness, and Startup Probes

- **Liveness probe**: is the container still alive? If it fails, the container is restarted.
- **Readiness probe**: is the Pod ready to receive traffic? If it fails, the Pod is removed from Service endpoints.
- **Startup probe**: gives slow-starting apps time before liveness kicks in.

Example:

```yaml
livenessProbe:
  httpGet:
    path: /healthz
    port: 8080
  initialDelaySeconds: 10
readinessProbe:
  httpGet:
    path: /ready
    port: 8080
  initialDelaySeconds: 5
```


## Resource Requests and Limits

```yaml
resources:
  requests:
    cpu: "100m"
    memory: "128Mi"
  limits:
    cpu: "500m"
    memory: "256Mi"
```

- **Request**: minimum guaranteed for scheduling.
- **Limit**: maximum usage allowed.

Without requests/limits, scheduling is less efficient and one Pod can affect others.


## Challenges

### Challenge 1: Add a Readiness Probe

Add an HTTP readiness probe to `/ready` on port 8080 in a Deployment container.

<details>
<summary>Show solution</summary>

```yaml
containers:
  - name: app
    image: my-app:1.0
    ports:
      - containerPort: 8080
    readinessProbe:
      httpGet:
        path: /ready
        port: 8080
      initialDelaySeconds: 5
      periodSeconds: 10
```

A readiness probe prevents traffic from being sent to Pods that aren't ready.

</details>

### Challenge 2: Request vs Limit

What's the difference between `requests` and `limits`?

<details>
<summary>Show solution</summary>

- **Requests** are the minimum resources used by the scheduler to place a Pod on a node with enough capacity.
- **Limits** are the maximum resources a container can use. Exceeding memory limits can cause OOMKilled; CPU is usually throttled.

</details>


## Summary

- Scaling can be manual or automatic with HPA.
- Liveness/readiness/startup probes improve reliability.
- Requests and limits are important for cluster stability.

Next: [Debugging, Logs, and Basic Deploy Workflow](/en/blog/kubernetes-dasar-08-debugging-deploy).
