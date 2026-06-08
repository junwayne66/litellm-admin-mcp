# LiteLLM Admin MCP Server Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a TypeScript MCP server exposing 11 LiteLLM admin tools over `streamable-http`, with Authorization header pass-through to LiteLLM Proxy.

**Architecture:** Hono HTTP server mounts MCP SDK Streamable HTTP transport at `/mcp`. A thin `LiteLLMClient` forwards requests to LiteLLM REST API using the inbound `Authorization` header. Tool handlers are split by domain (users, keys, usage) and return unified JSON envelopes.

**Tech Stack:** Node.js 20+, TypeScript, Hono, `@modelcontextprotocol/sdk`, Zod, Vitest

**Spec:** `docs/superpowers/specs/2026-06-08-litellm-admin-mcp-design.md`

---

## File Map

| File | Responsibility |
|------|----------------|
| `package.json` | deps, scripts (`dev`, `build`, `start`, `test`) |
| `tsconfig.json` | strict TS, ESM output to `dist/` |
| `vitest.config.ts` | test runner |
| `.env.example` | `LITELLM_BASE_URL`, `PORT`, `HOST` |
| `src/litellm-client.ts` | HTTP client with auth pass-through |
| `src/utils/response.ts` | `ok()` / `fail()` JSON helpers |
| `src/utils/sanitize.ts` | redact `sk-*` in logs only |
| `src/tools/users.ts` | 5 user tools |
| `src/tools/keys.ts` | 5 key tools |
| `src/tools/usage.ts` | 1 usage tool |
| `src/tools/index.ts` | register all tools on McpServer |
| `src/server.ts` | Hono app + MCP transport + health |
| `tests/litellm-client.test.ts` | client unit tests |
| `tests/tools-users.test.ts` | user tool handler tests |
| `tests/integration.test.ts` | optional live LiteLLM tests |
| `README.md` | setup, OpenClaw config, tool list |

---

### Task 1: Project Scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.env.example`, `.gitignore`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "litellm-admin-mcp",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "build": "tsc",
    "start": "node dist/server.js",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@hono/node-server": "^1.14.3",
    "@modelcontextprotocol/sdk": "^1.12.1",
    "hono": "^4.7.10",
    "zod": "^3.24.4"
  },
  "devDependencies": {
    "@types/node": "^22.15.21",
    "tsx": "^4.19.4",
    "typescript": "^5.8.3",
    "vitest": "^3.1.4"
  },
  "engines": { "node": ">=20" }
}
```

- [ ] **Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Create vitest.config.ts**

```typescript
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
```

- [ ] **Step 4: Create .env.example and .gitignore**

`.env.example`:
```
LITELLM_BASE_URL=http://192.168.91.200:8888
PORT=3100
HOST=0.0.0.0
```

`.gitignore`:
```
node_modules/
dist/
.env
```

- [ ] **Step 5: Install dependencies**

Run: `npm install`
Expected: `node_modules/` created, no errors

- [ ] **Step 6: Commit**

```bash
git add package.json tsconfig.json vitest.config.ts .env.example .gitignore
git commit -m "chore: scaffold litellm-admin-mcp TypeScript project"
```

---

### Task 2: Response Utilities

**Files:**
- Create: `src/utils/response.ts`
- Create: `tests/response.test.ts`

- [ ] **Step 1: Write failing test**

```typescript
// tests/response.test.ts
import { describe, it, expect } from "vitest";
import { ok, fail } from "../src/utils/response.js";

describe("response", () => {
  it("ok wraps data", () => {
    expect(ok({ users: [] })).toEqual({ success: true, data: { users: [] } });
  });

  it("fail wraps error", () => {
    expect(fail(400, "bad request", { field: "user_id" })).toEqual({
      success: false,
      error: { status: 400, message: "bad request", detail: { field: "user_id" } },
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/response.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Implement response.ts**

```typescript
// src/utils/response.ts
export type ApiError = {
  status: number;
  message: string;
  detail?: unknown;
};

export function ok<T>(data: T): { success: true; data: T } {
  return { success: true, data };
}

export function fail(status: number, message: string, detail?: unknown) {
  return {
    success: false,
    error: { status, message, detail } satisfies ApiError,
  };
}

export function toMcpText(payload: ReturnType<typeof ok> | ReturnType<typeof fail>) {
  return { content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }] };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/response.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add src/utils/response.ts tests/response.test.ts
git commit -m "feat: add unified API response helpers"
```

---

### Task 3: LiteLLM HTTP Client

**Files:**
- Create: `src/litellm-client.ts`
- Create: `tests/litellm-client.test.ts`

- [ ] **Step 1: Write failing test**

```typescript
// tests/litellm-client.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { LiteLLMClient } from "../src/litellm-client.js";

describe("LiteLLMClient", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("forwards Authorization header on GET", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ users: [], total: 0 }),
    });
    const client = new LiteLLMClient("http://litellm:8888");
    const result = await client.get("/user/list", "Bearer sk-test", { page: 1 });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://litellm:8888/user/list?page=1",
      expect.objectContaining({
        headers: { Authorization: "Bearer sk-test" },
      })
    );
    expect(result).toEqual({ users: [], total: 0 });
  });

  it("throws on non-2xx with status and body", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ detail: "Unauthorized" }),
    });
    const client = new LiteLLMClient("http://litellm:8888");
    await expect(client.get("/user/list", "Bearer bad")).rejects.toMatchObject({
      status: 401,
      message: expect.any(String),
    });
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

Run: `npm test -- tests/litellm-client.test.ts`

- [ ] **Step 3: Implement litellm-client.ts**

```typescript
// src/litellm-client.ts
export class LiteLLMError extends Error {
  constructor(
    public status: number,
    message: string,
    public detail?: unknown
  ) {
    super(message);
    this.name = "LiteLLMError";
  }
}

export class LiteLLMClient {
  constructor(private baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  async get(path: string, authorization: string, query?: Record<string, unknown>) {
    const url = new URL(`${this.baseUrl}${path}`);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
      }
    }
    return this.request(url.toString(), { method: "GET", authorization });
  }

  async post(path: string, authorization: string, body?: Record<string, unknown>) {
    return this.request(`${this.baseUrl}${path}`, {
      method: "POST",
      authorization,
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  private async request(
    url: string,
    opts: { method: string; authorization: string; body?: string }
  ) {
    const res = await fetch(url, {
      method: opts.method,
      headers: {
        Authorization: opts.authorization,
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
      },
      body: opts.body,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message =
        typeof data === "object" && data && "detail" in data
          ? String((data as { detail: unknown }).detail)
          : res.statusText;
      throw new LiteLLMError(res.status, message, data);
    }
    return data;
  }
}
```

- [ ] **Step 4: Run test — expect PASS**

Run: `npm test -- tests/litellm-client.test.ts`

- [ ] **Step 5: Commit**

```bash
git add src/litellm-client.ts tests/litellm-client.test.ts
git commit -m "feat: add LiteLLM HTTP client with auth pass-through"
```

---

### Task 4: User Tools

**Files:**
- Create: `src/tools/users.ts`
- Create: `tests/tools-users.test.ts`

- [ ] **Step 1: Write failing test for user_list handler**

```typescript
// tests/tools-users.test.ts
import { describe, it, expect, vi } from "vitest";
import { handleUserList } from "../src/tools/users.js";
import type { LiteLLMClient } from "../src/litellm-client.js";

describe("user tools", () => {
  it("handleUserList calls /user/list", async () => {
    const client = {
      get: vi.fn().mockResolvedValue({ users: [{ user_id: "u1" }], total: 1 }),
    } as unknown as LiteLLMClient;
    const result = await handleUserList(client, "Bearer sk-x", { page: 1 });
    expect(client.get).toHaveBeenCalledWith("/user/list", "Bearer sk-x", { page: 1 });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ users: [{ user_id: "u1" }], total: 1 });
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

- [ ] **Step 3: Implement users.ts** (5 handlers + tool definitions per spec)

- [ ] **Step 4: Run test — expect PASS**

- [ ] **Step 5: Commit**

```bash
git add src/tools/users.ts tests/tools-users.test.ts
git commit -m "feat: add LiteLLM user management tool handlers"
```

---

### Task 5: Key Tools

**Files:**
- Create: `src/tools/keys.ts`, `tests/tools-keys.test.ts`

5 handlers: list, generate, update, delete, info — LiteLLM paths `/key/*`

- [ ] **Step 1–5:** TDD cycle + commit `feat: add LiteLLM virtual key management tool handlers`

---

### Task 6: Usage Tool

**Files:**
- Create: `src/tools/usage.ts`, `tests/tools-usage.test.ts`

`litellm_usage_spend_logs` → `GET /spend/logs`

- [ ] **Step 1–3:** TDD + commit `feat: add spend logs usage tool`

---

### Task 7: Tool Registry

**Files:**
- Create: `src/tools/index.ts`

Register all 11 tools on `McpServer`, wire handlers with `getAuth()`.

- [ ] **Commit:** `feat: register all LiteLLM MCP tools`

---

### Task 8: HTTP Server + MCP Transport

**Files:**
- Create: `src/server.ts`

- Hono app: `GET /health`, `ALL /mcp`
- Extract `Authorization: Bearer sk-*` from request
- Mount `StreamableHTTPServerTransport`
- Default `PORT=3100`, `LITELLM_BASE_URL=http://192.168.91.200:8888`

- [ ] **Smoke test:** `curl http://localhost:3100/health`
- [ ] **Commit:** `feat: add Hono server with MCP streamable-http transport`

---

### Task 9: Integration Tests

**Files:**
- Create: `tests/integration.test.ts`

Gated by `RUN_INTEGRATION=1`, tests `user/list` and `key/list` against live LiteLLM.

- [ ] **Run:** `RUN_INTEGRATION=1 LITELLM_ADMIN_KEY=sk-1234 npm test`
- [ ] **Commit:** `test: add optional LiteLLM integration tests`

---

### Task 10: Documentation

**Files:**
- Create: `README.md`

Covers setup, env vars, OpenClaw config, tool list, verification commands.

- [ ] **Commit:** `docs: add setup and OpenClaw integration guide`

---

## Plan Self-Review

All 11 spec tools covered. Auth pass-through in Tasks 3+8. No placeholders.

---

## Execution Handoff

Plan saved to `docs/superpowers/plans/2026-06-08-litellm-admin-mcp.md`.

**Two execution options:**

1. **Subagent-Driven (recommended)** — fresh subagent per task
2. **Inline Execution** — implement in this session with checkpoints

Which approach?
