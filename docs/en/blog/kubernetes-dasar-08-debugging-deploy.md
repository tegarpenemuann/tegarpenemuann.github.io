---
title: "Debugging, Logs, and Basic Deploy Workflow"
---

# Debugging, Logs, and Basic Deploy Workflow

This final part covers how to debug common Kubernetes issues and a safe basic deploy workflow. You'll often use a combination of `get`, `describe`, `logs`, and `events`.

## Debugging Problem Pods

Start with status:

```bash
kubectl get pods
kubectl describe pod <pod>
kubectl logs <pod>
kubectl logs <pod> --previous
```

`--previous` is useful when a container crashloops and restarts.

Common issues:

- **ImagePullBackOff**: wrong image/tag, registry auth issues.
- **CrashLoopBackOff**: app error, wrong command, missing env/config.
- **Pending**: insufficient resources, PVC not bound, node selector/taint.


## Events and Basic Observability

```bash
kubectl get events --sort-by=.metadata.creationTimestamp
kubectl top pods
kubectl top nodes
```

`top` requires a metrics server. For production, use an observability stack (Prometheus/Grafana, centralized logging, tracing) as needed.


## Basic Deploy Workflow

Simple workflow:

1. Build image and tag with version (`app:1.2.3`).
2. Push to registry.
3. Update Deployment manifest (new image tag).
4. `kubectl apply -f ...`
5. Monitor rollout: `kubectl rollout status deployment/app`.
6. If it fails, `kubectl rollout undo deployment/app`.

Example:

```bash
kubectl apply -f k8s/
kubectl rollout status deployment/web
kubectl get pods,svc
```


## Safety Checklist

- Use specific image tags.
- Set resource requests/limits.
- Add liveness/readiness probes.
- Store config in ConfigMaps/Secrets.
- Use Namespaces for environment/team separation.
- Back up important PVC data.


## Challenges

### Challenge 1: CrashLoopBackOff

A Pod is in `CrashLoopBackOff`. What three commands would you run first?

<details>
<summary>Show solution</summary>

```bash
kubectl describe pod <pod>
kubectl logs <pod>
kubectl logs <pod> --previous
```

`describe` for events, `logs` for current errors, `--previous` for logs before restart.

</details>

### Challenge 2: Rollback

After deploying a new image, the app errors. How do you roll back a Deployment?

<details>
<summary>Show solution</summary>

```bash
kubectl rollout history deployment/<name>
kubectl rollout undo deployment/<name>
kubectl rollout status deployment/<name>
```

Also make sure the root cause is fixed before deploying again.

</details>


## Summary

- K8s debugging: `get`, `describe`, `logs`, `events`, `top`.
- Safe deploys: version tags, apply manifests, monitor rollout, be ready to roll back.
- This series gives Kubernetes basics; next steps: Helm, Ingress Controllers, RBAC, GitOps, observability.
