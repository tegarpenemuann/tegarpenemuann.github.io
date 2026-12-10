---
title: "Introduction to GraphQL: REST vs GraphQL, Over-fetching/Under-fetching, & Schema Definition Language (SDL)"
---

# Introduction to GraphQL: REST vs GraphQL, Over-fetching/Under-fetching, & Schema Definition Language (SDL)

When one backend serves a web dashboard, iOS/Android apps, and embedded screens simultaneously, REST APIs often hit a classic tension: mobile screens only need `id` and `title` while `/api/v1/todos` returns 25 heavy fields (**Over-fetching**); or rendering one dashboard screen requires chaining 4 sequential REST endpoints (**Under-fetching**). **GraphQL** solves both cleanly!

In this **7-part hands-on series**, we master GraphQL from zero to production **Go (Golang) with `gqlgen`**: SDL design, 100% type-safe codegen, Relay Cursor Pagination, eliminating **N+1 Queries with DataLoader**, `HttpOnly` Cookie + `@auth` Directive security, real-time Subscriptions, plus Query Complexity Limits and automated testing.

## 1. What Is GraphQL and How Does It Work?

**GraphQL** is a **query language and runtime specification for APIs** created by Meta and governed by the GraphQL Foundation:
- **Single Endpoint (`POST /query`)**: instead of dozens of resource URLs, clients send a query document to one endpoint requesting **only the exact fields needed**.
- **Strongly Typed Schema (SDL)**: all types, arguments, and relations live in a strict `.graphqls` contract providing automatic validation and self-documenting schemas!
- **Client-Driven Data Fetching**: a mobile app fetches 3 lightweight fields while an admin dashboard requests 15 fields + nested author relations from the exact same schema!

## 2. Objective Comparison: REST vs GraphQL vs gRPC

| Dimension | REST API (JSON) | GraphQL | gRPC (Protobuf) |
|---|---|---|---|
| Endpoints | Multiple resource URLs | Single endpoint (`POST /query`) | Typed RPC methods via `.proto` |
| Response Shape | Server-defined (fixed) | **Client-defined (flexible)** | Strict binary contract |
| Over/Under-fetching | Common on complex UIs | **Solved natively** | Low (tailored per RPC) |
| HTTP Caching (CDN / Browser) | **Trivial** (GET cache) | Harder (needs Persisted Queries / client cache) | Not for browser CDNs |
| Best Fit | Public APIs, standard CRUD, file uploads | **BFF (Backend-for-Frontend), multi-client web/mobile, relational graphs** | **High-speed microservice-to-microservice RPC** |

## 3. Mastering Schema Definition Language (SDL)

Every GraphQL project starts with its **Schema**:

```graphql
# 1. Built-in Scalars: ID, String, Int, Float, Boolean
# '!' marks a field Non-Null (guaranteed never null)

enum Priority {
  LOW
  MEDIUM
  HIGH
}

type User {
  id: ID!
  name: String!
  email: String!
  todos: [Todo!]! # Non-null list of non-null Todo items!
}

type Todo {
  id: ID!
  title: String!
  completed: Boolean!
  priority: Priority!
  author: User!
}

# Input types are dedicated strictly to Mutation/Query arguments
input CreateTodoInput {
  title: String!
  priority: Priority = MEDIUM
}

# 2. The Three Root Operation Types:
type Query {
  me: User
  todo(id: ID!): Todo
  todos(completed: Boolean): [Todo!]!
}

type Mutation {
  createTodo(input: CreateTodoInput!): Todo!
  toggleTodo(id: ID!): Todo!
  deleteTodo(id: ID!): Boolean!
}

type Subscription {
  todoAdded: Todo!
}
```

## 4. Writing Queries, Mutations, Variables, & Fragments

### Queries with Variables (Always Use Variables, Never String Interpolation!)

```graphql
query GetActiveTodos($onlyDone: Boolean) {
  todos(completed: $onlyDone) {
    id
    title
    priority
    author {
      name
    }
  }
}
```

Variables payload sent separately:

```json
{
  "onlyDone": false
}
```

JSON response mirrors the query shape 1:1:

```json
{
  "data": {
    "todos": [
      {
        "id": "101",
        "title": "Learn gqlgen in Golang",
        "priority": "HIGH",
        "author": { "name": "Alya Putri" }
      }
    ]
  }
}
```

### Fragments (DRY Reusable Field Sets)

```graphql
fragment TodoCore on Todo {
  id
  title
  completed
  priority
}

query Dashboard {
  todos {
    ...TodoCore
  }
}
```

## Official Documentation References

- [GraphQL Official Introduction & Learn](https://graphql.org/learn/)
- [GraphQL Schemas and Types (SDL)](https://graphql.org/learn/schema/)

## Challenges

### Challenge 1: Distinguish `[Todo]`, `[Todo!]`, `[Todo]!`, and `[Todo!]!`

Explain all four list nullability combinations and which one is recommended in production APIs.

<details>
<summary>Show solution</summary>

- `[Todo]`: list can be `null`, and items inside can be `null`.
- `[Todo!]`: list can be `null`, but if present every item is non-null.
- `[Todo]!`: list is always non-null, yet items inside may be `null`.
- **`[Todo!]!` (Best Practice!)**: list is never `null` (at minimum `[]`) and every item is guaranteed non-null, eliminating defensive null checks across web/mobile clients!

</details>

### Challenge 2: Why Cannot Output `type` Be Passed Directly as a `Mutation` Argument?

What happens if you declare `createTodo(todo: Todo!): Todo!` in your GraphQL schema?

<details>
<summary>Show solution</summary>

The GraphQL spec forbids output `type` definitions as arguments because output types can contain field arguments, circular graphs (`User -> Todo -> User`), or interfaces/unions that cannot be serialized as client input. Object arguments must always use the **`input`** keyword (`input CreateTodoInput { ... }`).

</details>

## Summary

- GraphQL eliminates **over-fetching** and **under-fetching** using one endpoint and a strongly typed **SDL** schema.
- Three root operations cover every need: **`Query`** (read), **`Mutation`** (write), and **`Subscription`** (real-time stream).

Next: [Setting Up GraphQL in Golang with `gqlgen` (Schema-First, Code Generation, & GraphQL Playground)](/en/blog/graphql-go-02-setup-golang-gqlgen-schema-first).
