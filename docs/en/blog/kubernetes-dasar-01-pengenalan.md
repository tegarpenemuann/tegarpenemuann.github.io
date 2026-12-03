---
title: "Kubernetes Basics: Concepts, Architecture, and Setup"
---

# Kubernetes Basics: Concepts, Architecture, and Setup

Kubernetes (K8s) is a container orchestration platform for running, scaling, and managing containerized applications automatically. If Docker helps you package apps, Kubernetes helps you run them reliably across many machines.

## Why Kubernetes?

As applications grow, running containers manually is not enough. You need:

- **Scaling**: automatically add/remove app instances.
- **Self-healing**: failed containers are restarted or replaced.
- **Rolling updates**: update apps with minimal downtime.
- **Service discovery & load balancing**: traffic goes to healthy Pods.
- **Declarative config**: you describe the desired state, K8s maintains it.

Kubernetes is not required for every project. For small apps, Docker Compose may be enough. K8s shines when you need scalability, reliability, and multi-service operations.


## Core Concepts

| Term | Short explanation |
|---|---|
| Cluster | A set of machines (nodes) running Kubernetes. |
| Node | A worker machine (VM/physical) where Pods run. |
| Pod | The smallest K8s unit; one or more containers sharing network/storage. |
| Deployment | Manages Pod replicas and rolling updates. |
| Service | A stable endpoint to access Pods. |
| Namespace | Logical separation of resources in a cluster. |


## Kubernetes Architecture

**Control Plane** (cluster brain):

- **API Server**: entry point for all commands (`kubectl` talks here).
- **etcd**: key-value database for cluster state.
- **Scheduler**: decides which node runs a Pod.
- **Controller Manager**: runs control loops to match desired state.

**Worker Node**:

- **kubelet**: agent ensuring Pod containers run.
- **kube-proxy**: handles networking/services.
- **Container runtime**: runs containers (containerd, CRI-O, etc.).

```text
kubectl -> API Server -> etcd/scheduler/controllers
                    -> kubelet on nodes -> Pods
```


## Local Setup

For learning, use a local cluster:

- **Minikube**: simple local cluster.
- **kind**: Kubernetes in Docker, lightweight for testing.
- **Docker Desktop**: includes a built-in Kubernetes option.

Verify after install:

```bash
kubectl version --client
kubectl cluster-info
kubectl get nodes
```

If `kubectl get nodes` shows a `Ready` node, your cluster is ready.


## Challenges

### Challenge 1: Check the Cluster

Run commands to ensure `kubectl` is connected to a cluster and the node is Ready.

<details>
<summary>Show solution</summary>

```bash
kubectl cluster-info
kubectl get nodes
```

The `get nodes` output should show `Ready`. If you don't have a cluster yet, start one with `minikube start` or create a `kind` cluster.

</details>

### Challenge 2: Control Plane vs Worker

Name one control plane component and one worker node component with their functions.

<details>
<summary>Show solution</summary>

- **API Server (control plane)**: receives requests from `kubectl`/clients and is the cluster entry point.
- **kubelet (worker node)**: node agent that ensures containers in Pods run as specified.

Other examples: etcd stores cluster state; kube-proxy handles service networking.

</details>


## Summary

- Kubernetes orchestrates containers across many nodes.
- The control plane manages state; worker nodes run Pods.
- For learning, use Minikube/kind/Docker Desktop and verify with `kubectl`.

Next: [Pods and Basic Kubectl](/en/blog/kubernetes-dasar-02-pod-kubectl).
