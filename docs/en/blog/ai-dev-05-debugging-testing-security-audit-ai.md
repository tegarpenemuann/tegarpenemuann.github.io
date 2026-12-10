---
title: "Systematic Debugging, Automated Testing (Unit/E2E/k6), & Security Audits with AI"
---

# Systematic Debugging, Automated Testing (Unit/E2E/k6), & Security Audits with AI

This is where AI saves developers the most painful hours: **pinpointing elusive root causes, generating thorough test matrices (unit tests through k6 load tests), and catching security holes before code ever merges to `main`**. The secret is forbidding guesswork and enforcing systematic protocols!

## 1. Systematic Debugging Skill (Ending the *"Still Broken, Try Again"* Loop)

The worst debugging habit is pasting an error message and telling AI *"fix it"*. AI often papers over symptoms (empty `try/catch` blocks or random optional chaining) without fixing the true cause.

Use this **5-Step Debugging Protocol**:

```text
Bug report: after logging out and logging back in, GET /api/v1/todos intermittently returns 401.
Follow systematic debugging strictly:
1. DO NOT edit any code yet.
2. Read authService.ts, api.ts, and useAuthStore.ts first.
3. Formulate 2-3 root-cause hypotheses backed by exact line references.
4. Write a unit test that reproduces the bug (must FAIL first!).
5. Apply the minimal fix and prove every test PASSES.
```

Requiring a **failing reproduction test before editing** guarantees the bug never quietly resurfaces later!

## 2. Generating Complete Test Matrices (Unit, Integration, & k6 Load Tests)

Humans often skip negative and boundary tests. AI excels at them once you hand it a **Test Matrix**:

```text
Write Vitest unit tests for src/stores/useTodoStore.ts covering:
1. Happy path: fetchTodos, addTodo, toggleTodo, removeTodo.
2. Boundary/Edge cases:
   - Empty list response from server
   - Optimistic toggleTodo when server returns 500: verify state rolls back + error toast fires!
   - removeTodo fails on network timeout: verify removed item is restored to the list!
   - Filtering status 'done' sends completed=true and resets page to 1.
Run `npm run test:unit` and report exact results.
```

You can also point AI at your backend routes (`router.go`) and have it scaffold a ready-to-run **Grafana k6** Smoke + Stress script with `p(95) < 250ms` thresholds in seconds!

## 3. Automated Security & Performance Audit on `git diff`

Before opening any Pull Request, run an **AI Self-Audit** against `git diff main...HEAD`:

```text
Audit `git diff main...HEAD` as a Principal Security & Performance Engineer.
Check these 6 specific areas:
1. Auth & Sessions: confirm no sensitive tokens touch localStorage, console.log, or URL query params.
2. Authorization (IDOR): verify every update/delete query checks userID ownership from verified token/cookie, never from request body.
3. Injection & Validation: check SQL injection, XSS (v-html / dangerouslySetInnerHTML), and upload size caps.
4. Concurrency & Race Conditions: check double submits, lost updates, or 401 refresh loops.
5. Performance & Big O: flag O(n^2) nested loops, Array.find inside map, or N+1 DB queries.
6. Resource Leaks & Errors: check uncleaned timers, event listeners, URL.createObjectURL, or DB handles.

Tag each finding as [BLOCKER], [WARNING], or [NICE-TO-HAVE]. If clean, state "LGTM - No critical findings".
```

## Official References & Further Reading

- [OWASP Top 10 Web Application Security Risks](https://owasp.org/www-project-top-ten/)
- [Vitest Testing Framework Documentation](https://vitest.dev/guide/)
- [Grafana k6 Automated Performance Testing](https://grafana.com/docs/k6/latest/testing-guides/automated-performance-testing/)

## Challenges

### Challenge 1: Why Are Empty `try { ... } catch {}` Blocks Suggested by Panicking AI Dangerous?

What production risks arise when AI silences an exception with an empty `catch` block?

<details>
<summary>Show solution</summary>

Swallowing errors (*silent failure*) masks root causes, risks partial data corruption, leaves users with false success feedback, and erases observability logs needed during incident response. Always log structured errors or handle failures explicitly (user-friendly message + rollback).

</details>

### Challenge 2: Spot 2 Critical Security Vulnerabilities an AI Audit Must Flag Here

```go
func DeleteTodo(c *gin.Context) {
    id := c.Param("id")
    db.Exec("DELETE FROM todos WHERE id = " + id)
    c.JSON(200, gin.H{"deleted": id})
}
```

<details>
<summary>Show solution</summary>

1. **SQL Injection (Critical)**: string concatenation `"DELETE FROM todos WHERE id = " + id` lets an attacker pass `1 OR 1=1` and wipe the entire table! Always use parameterized queries (`db.Exec("DELETE FROM todos WHERE id = ? AND user_id = ?", id, userID)`).
2. **IDOR / Broken Access Control (Critical)**: never filters by authenticated `user_id`, letting User A delete User B's todos simply by guessing IDs!

</details>

## Summary

- Enforce **Systematic Debugging** (read -> hypothesize -> failing test -> minimal fix -> verify) instead of trial-and-error loops.
- Provide explicit **Test Matrices** covering rollbacks, edge cases, and k6 performance tests.
- Run an **AI Security & Big O diff audit** before every Pull Request.

Next: [Generating Executive Reports & Technical Docs with AI: Sprint Reports, Release Notes, Benchmark Reports, & RCA Postmortems](/en/blog/ai-dev-06-membuat-report-dokumentasi-postmortem).
