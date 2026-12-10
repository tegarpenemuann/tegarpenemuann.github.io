---
title: "Introduction to gRPC & Protocol Buffers: HTTP/2 Multiplexing, Binary Serialization, & REST/GraphQL Comparison"
---

# Introduction to gRPC & Protocol Buffers: HTTP/2 Multiplexing, Binary Serialization, & REST/GraphQL Comparison

When a single e-commerce checkout hops across 6 internal microservices (`API Gateway -> Auth -> Inventory -> Payment -> Promo -> Notification`), repeated JSON text parsing over HTTP/1.1 burns massive CPU and latency. That is where **gRPC** (Google Remote Procedure Call) shines as the gold standard for ultra-fast inter-service communication!

In this **7-part hands-on series**, we master gRPC from core protocols to production **Go (Golang)**: HTTP/2 & Protobuf (`proto3`), `protoc` codegen, Unary CRUD + Status Codes + Deadlines, all 3 Streaming modes (Server, Client File Upload, Bidirectional), Interceptors (Logging/Recovery/JWT Metadata) + mTLS, `grpc-gateway` (REST + OpenAPI) + Health Check + Reflection Docker, plus in-memory **`bufconn`** tests, **Grafana k6 (`k6/net/grpc`)** load testing, and L7 Load Balancing!

## 1. Why Is gRPC So Much Faster Than JSON REST?

gRPC's typical 5x-10x bandwidth and CPU efficiency comes from 3 core technologies:

1. **Native HTTP/2**:
   - **Multiplexing**: hundreds of concurrent RPCs share **one single TCP socket** with zero HTTP/1.1 head-of-line blocking!
   - **HPACK Header Compression**: repetitive headers like `authorization` compress down to a few bytes.
   - **Full-Duplex Streaming**: native two-way streams built into the transport.
2. **Protocol Buffers (Binary Wire Format)**:
   - JSON repeats text keys on every message (`{"title":"Learn","completed":true}` = 33 bytes).
   - Protobuf encodes compact **numeric field tags + binary values** (~11 bytes!), slashing network traffic and decoding with zero slow reflection!
3. **Contract-First Polyglot Codegen**:
   - Write one `.proto` schema and generate strictly typed clients and servers across **Go, Rust, Python, Java, Node.js, C#, Kotlin, and Dart/Flutter**!

## 2. Objective Comparison: gRPC vs REST vs GraphQL

| Dimension | gRPC | REST (HTTP/1.1 JSON) | GraphQL |
|---|---|---|---|
| Transport & Format | **HTTP/2 + Protobuf (Binary)** | HTTP/1.1 + JSON (Text) | HTTP + JSON (Text) |
| Throughput & Efficiency | **Ultra-high** (tiny payloads, fast parsing) | Moderate | Moderate |
| Schema & Type Safety | Strict via `.proto` (auto-codegen) | Optional (OpenAPI/Swagger) | Strict via `.graphqls` |
| Native Streaming | **4 modes (Unary, Server, Client, Bidi)** | Limited (separate SSE/WS) | Subscriptions (WebSocket) |
| Direct Browser Support | Needs proxy (`gRPC-Web` / `grpc-gateway`) | **100% Native** | **100% Native** |
| Best Fit | **Internal microservices, IoT, low-bandwidth mobile, streaming** | Public APIs, webhooks, simple CRUD | Multi-client web/mobile BFF |

## 3. The 4 gRPC Communication Modes

1. **Unary RPC** (`rpc GetTodo(Req) returns (Res)`): single request -> single response (like a standard function call; most common for CRUD).
2. **Server Streaming RPC** (`rpc WatchTodos(Req) returns (stream Res)`): client sends 1 request -> server pushes a stream of responses (live feeds, log tailing, large exports).
3. **Client Streaming RPC** (`rpc UploadAvatar(stream Chunk) returns (UploadRes)`): client streams many chunks -> server replies with 1 summary (large file uploads, IoT telemetry batches).
4. **Bidirectional Streaming RPC** (`rpc Chat(stream Msg) returns (stream Msg)`): client and server stream messages concurrently and independently!

## Official Documentation References

- [gRPC Official Introduction & Core Concepts](https://grpc.io/docs/what-is-grpc/core-concepts/)
- [Protocol Buffers Overview (`protobuf.dev`)](https://protobuf.dev/overview/)

## Challenges

### Challenge 1: When Should You NOT Expose Raw gRPC Directly?

An engineer proposes replacing a public REST API used by hundreds of third-party partners and browser SPAs with raw gRPC and no gateway. Name two major drawbacks.

<details>
<summary>Show solution</summary>

1. **Browsers cannot speak raw HTTP/2 gRPC natively** because `fetch`/`XHR` do not expose full HTTP/2 trailer control; you need `gRPC-Web` or `grpc-gateway` (REST JSON).
2. **Public debugging friction**: binary Protobuf payloads are not human-readable with plain `curl` unless you carry `.proto` files or `grpcurl`. Top production stacks combine **REST/GraphQL at the public edge** with **gRPC between internal microservices**!

</details>

### Challenge 2: Match Each Use Case to the Ideal gRPC RPC Mode

Choose Unary, Server Streaming, Client Streaming, or Bidirectional Streaming:
1. Uploading a 500 MB video file in 64 KB chunks from a transcoding service to storage.
2. Checking a user's wallet balance (`GetBalance`).
3. Streaming CI/CD build logs line by line to a developer's CLI.

<details>
<summary>Show solution</summary>

1. **Client Streaming RPC** (stream hundreds of 64 KB chunks, receive 1 final file URL).
2. **Unary RPC** (1 account ID request -> 1 balance response).
3. **Server Streaming RPC** (send 1 `build_id`, receive continuous log lines until completion).

</details>

## Summary

- gRPC pairs **HTTP/2 multiplexing**, **binary Protobuf**, and **polyglot codegen** for blistering microservice performance.
- Choose between **Unary**, **Server Streaming**, **Client Streaming**, and **Bidirectional Streaming** to match each workload.

Next: [Mastering Protocol Buffers (`proto3`), Installing `protoc` + Go Plugins, & Code Generation](/en/blog/grpc-go-02-protobuf-v3-setup-protoc-golang).
