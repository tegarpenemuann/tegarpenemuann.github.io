---
title: "ConfigMaps and Secrets"
---

# ConfigMaps and Secrets

Configuration should be separated from images. Kubernetes provides **ConfigMaps** for non-sensitive config and **Secrets** for sensitive data like passwords or tokens.

## ConfigMap

A ConfigMap stores key-value pairs or config files.

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
data:
  APP_ENV: production
  APP_PORT: "8080"
```

Use as env:

```yaml
envFrom:
  - configMapRef:
      name: app-config
```

Or as files through a volume mount.


## Secret

A Secret is similar to ConfigMap but intended for sensitive data. Values in YAML are usually base64-encoded (not encrypted).

```bash
kubectl create secret generic db-secret \
  --from-literal=DB_USER=app \
  --from-literal=DB_PASSWORD=secret
```

Use in a Pod:

```yaml
env:
  - name: DB_PASSWORD
    valueFrom:
      secretKeyRef:
        name: db-secret
        key: DB_PASSWORD
```

Don't commit plain sensitive Secrets to public repos. Use Sealed Secrets, External Secrets, or a secret manager as needed.


## Best Practices

- Separate config from images.
- Don't put passwords in ConfigMaps.
- Limit Secret access with RBAC.
- Rotate secrets periodically.
- Use `envFrom` for many keys, `valueFrom` for specific keys.


## Challenges

### Challenge 1: ConfigMap to Env

Create a ConfigMap containing `APP_MODE=debug` and use it in a Pod as an environment variable.

<details>
<summary>Show solution</summary>

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
data:
  APP_MODE: debug
---
apiVersion: v1
kind: Pod
metadata:
  name: app
spec:
  containers:
    - name: app
      image: busybox
      command: ["sh", "-c", "echo $APP_MODE && sleep 3600"]
      envFrom:
        - configMapRef:
            name: app-config
```

```bash
kubectl apply -f app.yaml
kubectl logs app
```

</details>

### Challenge 2: Secret Safety

Why shouldn't you store a database password in a ConfigMap?

<details>
<summary>Show solution</summary>

Because ConfigMaps are designed for non-sensitive data and are often more exposed in normal workflows. Passwords should be stored in Secrets and managed with access controls/RBAC, and ideally integrated with a secret manager. Remember: base64 in Secrets is not encryption.

</details>


## Summary

- ConfigMaps for non-sensitive config, Secrets for sensitive data.
- Both can be used as env vars or volume files.
- Handle Secrets carefully: RBAC, rotation, and avoid committing plain secrets.

Next: [Volumes, PV, and PVC](/en/blog/kubernetes-dasar-06-volume-storage).
