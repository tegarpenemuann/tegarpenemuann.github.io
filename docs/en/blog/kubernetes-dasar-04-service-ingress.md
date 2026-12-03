---
title: "Services and Basic Ingress"
---

# Services and Basic Ingress

Pods have IPs that can change when restarted or rescheduled. A **Service** provides a stable endpoint to access a set of Pods. **Ingress** manages HTTP/HTTPS traffic from outside the cluster to Services.

## Why Services?

Pods are dynamic. Services provide:

- Stable IP/DNS inside the cluster.
- Load balancing to Pods matching a selector.
- Access abstraction between components.


## Service Types

| Type | Use case |
|---|---|
| ClusterIP | Default, internal cluster access only. |
| NodePort | Exposes via a port on every node. |
| LoadBalancer | Requests a load balancer from cloud provider. |
| ExternalName | DNS alias to an external name. |

ClusterIP example:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: web-svc
spec:
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 80
```


## Basic Ingress

Ingress needs an **Ingress Controller** (e.g., NGINX Ingress Controller). Ingress defines HTTP routing rules.

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: web-ingress
spec:
  rules:
    - host: web.local
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: web-svc
                port:
                  number: 80
```

For local testing, add `web.local` to your hosts file and use a Minikube ingress addon/kind setup.


## Challenges

### Challenge 1: Create a Service

Create a ClusterIP Service targeting Pods labeled `app: web` on port 80.

<details>
<summary>Show solution</summary>

```yaml
apiVersion: v1
kind: Service
metadata:
  name: web-svc
spec:
  type: ClusterIP
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 80
```

```bash
kubectl apply -f service.yaml
kubectl get svc
kubectl describe svc web-svc
```

</details>

### Challenge 2: When to Use Ingress?

When would you choose Ingress over directly using NodePort/LoadBalancer per service?

<details>
<summary>Show solution</summary>

Use **Ingress** when you have many HTTP/HTTPS services and want host/path-based routing (e.g., `api.example.com`, `app.example.com/blog`) through one entry point. NodePort/LoadBalancer directly is fine for simple cases or specific non-HTTP services, but Ingress is more flexible for web routing.

</details>


## Summary

- Services provide stable endpoints for Pods.
- ClusterIP for internal, NodePort/LoadBalancer for specific exposure.
- Ingress manages HTTP/HTTPS routing and needs an Ingress Controller.

Next: [ConfigMaps and Secrets](/en/blog/kubernetes-dasar-05-configmap-secret).
