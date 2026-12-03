---
title: "Volumes, PersistentVolumes, and PVCs"
---

# Volumes, PersistentVolumes, and PVCs

Just like Docker, data in containers can be lost. Kubernetes has storage mechanisms: Pod Volumes, **PersistentVolumes (PV)**, and **PersistentVolumeClaims (PVC)** for more durable storage.

## Pod Volumes

The simplest volume lives as long as the Pod lives. `emptyDir` is useful for temporary data shared between containers in the same Pod.

```yaml
volumes:
  - name: cache
    emptyDir: {}
```

When the Pod is deleted, `emptyDir` data is lost.


## PV and PVC

- **PV (PersistentVolume)**: storage resource in the cluster (provisioned by admin or dynamic provisioning).
- **PVC (PersistentVolumeClaim)**: a storage request by an app/user.

PVC example:

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: app-pvc
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 1Gi
```

Use in a Pod/Deployment:

```yaml
volumes:
  - name: data
    persistentVolumeClaim:
      claimName: app-pvc
containers:
  - name: app
    image: busybox
    volumeMounts:
      - name: data
        mountPath: /data
```


## Access Modes and StorageClass

Common access modes:

- `ReadWriteOnce` (RWO): read/write by one node.
- `ReadOnlyMany` (ROX): read by many nodes.
- `ReadWriteMany` (RWX): read/write by many nodes (depends on storage).

**StorageClass** controls dynamic provisioning. In cloud clusters, PVCs often automatically create PVs through a StorageClass.


## Challenges

### Challenge 1: Create a PVC

Create a PVC named `data-pvc` requesting 500Mi with `ReadWriteOnce` access.

<details>
<summary>Show solution</summary>

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: data-pvc
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 500Mi
```

```bash
kubectl apply -f pvc.yaml
kubectl get pvc
```

The status may be `Pending` if no matching StorageClass/PV is available.

</details>

### Challenge 2: PV vs PVC

Explain the difference between PV and PVC with a simple analogy.

<details>
<summary>Show solution</summary>

- **PV** is the "available storage stock" in the cluster.
- **PVC** is an app's "storage request".

Analogy: a PV is like an empty room in a building, a PVC is like a room request form. If it matches, the claim is bound to that storage.

</details>


## Summary

- `emptyDir` is temporary; data is lost when the Pod is gone.
- PV is a storage resource; PVC is a storage claim/request.
- StorageClass enables dynamic provisioning.

Next: [Scaling, Health Checks, and Resources](/en/blog/kubernetes-dasar-07-scaling-health-resource).
