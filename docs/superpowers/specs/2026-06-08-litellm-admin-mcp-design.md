# LiteLLM Admin MCP Server 设计规格

**日期:** 2026-06-08  
**状态:** 已批准  
**目标用户:** OpenClaw Agent（通过 MCP 管理 LiteLLM Proxy）

---

## 1. 背景与目标

将 LiteLLM Proxy 的管理能力封装为 MCP Server，供 OpenClaw Agent 通过 `streamable-http` 调用，实现：

- 内部用户（Internal User）的增删改查与权限管理
- Virtual Key 的增删改查
- 基础 token / spend 用量查询

**不在 MVP 范围：** Team 管理、Budget 管理、活动报表（`/user/daily/activity`、`/global/spend/report`）、Organization、SCIM。

---

## 2. 已确认决策

| 决策项 | 选择 |
|--------|------|
| 传输方式 | `streamable-http` 独立 HTTP 服务 |
| MVP 范围 | 用户 CRUD + Virtual Key CRUD + 基础用量查询 |
| 鉴权模式 | 透传 LiteLLM Admin Key（`sk-*`） |
| Key 传递 | HTTP Header `Authorization: Bearer <admin_key>` |
| 实现语言 | TypeScript（`@modelcontextprotocol/sdk`） |
| Tool 粒度 | 细粒度，一操作一 tool（方案 1） |

---

## 3. 系统架构

```mermaid
flowchart LR
    OC[OpenClaw Agent] -->|"streamable-http\nAuthorization: Bearer sk-*"| MCP[litellm-admin-mcp :3100]
    MCP -->|"Authorization 透传"| LLM["LiteLLM Proxy\n192.168.91.200:8888"]
```

### 3.1 组件职责

| 组件 | 职责 |
|------|------|
| `server.ts` | Hono HTTP 服务 + MCP Streamable HTTP transport 挂载 |
| `litellm-client.ts` | 封装对 LiteLLM REST API 的 HTTP 调用，透传 Authorization |
| `tools/users.ts` | 用户相关 MCP tool 定义与 handler |
| `tools/keys.ts` | Virtual Key 相关 MCP tool 定义与 handler |
| `tools/usage.ts` | 用量查询 MCP tool 定义与 handler |
| `utils/sanitize.ts` | 响应中敏感 key 脱敏 |
| `utils/response.ts` | 统一 success/error JSON 包装 |

### 3.2 环境变量

| 变量 | 必填 | 默认值 | 说明 |
|------|------|--------|------|
| `LITELLM_BASE_URL` | 否 | `http://192.168.91.200:8888` | LiteLLM Proxy 根地址 |
| `PORT` | 否 | `3100` | MCP HTTP 服务监听端口 |
| `HOST` | 否 | `0.0.0.0` | 绑定地址 |

Admin Key **不**通过环境变量配置，由每次 MCP 请求的 `Authorization` header 提供。

---

## 4. 鉴权与安全

1. MCP 服务从入站 HTTP 请求读取 `Authorization` header。
2. 若 header 缺失或格式非 `Bearer sk-*`，返回 `401 Unauthorized`，不调用 LiteLLM。
3. 将 header 原样转发给 LiteLLM API。
4. 响应脱敏规则：
   - `key_list` 返回的 hash 可原样返回（非明文 key）。
   - `key_info` / `user_info` 中的 `key_name` 形如 `sk-...Bfrw` 时保持 LiteLLM 原样。
   - `key_generate` 成功时返回完整新 key（仅此一次，与 LiteLLM 行为一致）。
5. 日志中禁止打印完整 `sk-*` key。

---

## 5. MCP Tools 规格

共 **11 个** tool，命名前缀 `litellm_`。

### 5.1 用户管理

#### `litellm_user_list`

- **LiteLLM API:** `GET /user/list`
- **参数:** `page`, `page_size`, `user_id`, `user_email`, `role`（均可选）
- **返回:** LiteLLM 原始 JSON（users 数组 + 分页信息）

#### `litellm_user_create`

- **LiteLLM API:** `POST /user/new`
- **参数:** `user_id`, `user_alias`, `user_email`, `user_role`, `max_budget`, `budget_duration`, `models`, `teams`, `metadata`
- **返回:** 含 `user_id`、budget、新生成的 key（若有）

#### `litellm_user_update`

- **LiteLLM API:** `POST /user/update`
- **参数:** `user_id`（必填）, `user_alias`, `user_email`, `user_role`, `max_budget`, `budget_duration`, `models`, `metadata`
- **返回:** 更新后的用户信息

#### `litellm_user_delete`

- **LiteLLM API:** `POST /user/delete`
- **参数:** `user_ids`（必填，string[]）
- **返回:** LiteLLM 删除结果

#### `litellm_user_info`

- **LiteLLM API:** `GET /user/info`
- **参数:** `user_id` 或 `user_email`（至少一个）
- **返回:** 用户详情，含 `spend`、`keys`、budget

### 5.2 Virtual Key 管理

#### `litellm_key_list`

- **LiteLLM API:** `GET /key/list`
- **参数:** `page`, `size`, `user_id`, `team_id`, `key_alias`, `return_full_object`
- **返回:** keys 列表 + 分页

#### `litellm_key_generate`

- **LiteLLM API:** `POST /key/generate`
- **参数:** `user_id`, `team_id`, `key_alias`, `models`, `max_budget`, `budget_duration`, `tpm_limit`, `rpm_limit`, `duration`, `metadata`
- **返回:** 新生成的完整 key（**不脱敏**）

#### `litellm_key_update`

- **LiteLLM API:** `POST /key/update`
- **参数:** `key`（必填）, `key_alias`, `models`, `max_budget`, `tpm_limit`, `rpm_limit`, `metadata`
- **返回:** 更新结果

#### `litellm_key_delete`

- **LiteLLM API:** `POST /key/delete`
- **参数:** `keys`（必填，string[]）
- **返回:** 删除结果

#### `litellm_key_info`

- **LiteLLM API:** `GET /key/info`
- **参数:** `key`（必填，hash 或 alias）
- **返回:** key 详情，含 `spend`、`models`、`limits`

### 5.3 用量查询

#### `litellm_usage_spend_logs`

- **LiteLLM API:** `GET /spend/logs`
- **参数:** `api_key`, `user_id`, `start_date`, `end_date`, `page`, `page_size`
- **返回:** 调用日志列表，含 token 用量与 spend

单用户/单 key spend 汇总分别通过 `litellm_user_info` 和 `litellm_key_info` 获取。

---

## 6. 响应格式

```json
{ "success": true, "data": {} }
```

```json
{ "success": false, "error": { "status": 400, "message": "...", "detail": {} } }
```

---

## 7. OpenClaw 集成配置

```json
{
  "mcp": {
    "servers": {
      "litellm-admin": {
        "url": "http://192.168.91.200:3100/mcp",
        "transport": "streamable-http",
        "headers": {
          "Authorization": "Bearer sk-1234"
        }
      }
    }
  }
}
```

---

## 8. 项目结构

```
litellm-admin-mcp/
├── src/
│   ├── server.ts
│   ├── litellm-client.ts
│   ├── tools/
│   │   ├── index.ts
│   │   ├── users.ts
│   │   ├── keys.ts
│   │   └── usage.ts
│   └── utils/
│       ├── sanitize.ts
│       └── response.ts
├── tests/
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── .env.example
└── README.md
```

---

## 9. 测试策略

- **单元测试:** mock fetch，验证 client 与 tool handler
- **集成测试（只读）:** `user_list`、`key_list`、`key_info`，需 `RUN_INTEGRATION=1`
- **写操作测试:** 使用 `test-mcp-*` 前缀资源，测完清理

---

## 10. 非目标

- MCP 独立鉴权层
- Team / Organization / Budget 管理
- 活动报表端点
- stdio 传输（后续扩展）
- LiteLLM UI / SSO 配置

---

## 11. 验证环境

| 项 | 值 |
|----|-----|
| LiteLLM URL | `http://192.168.91.200:8888` |
| Admin Key | `sk-1234`（仅测试） |
| LiteLLM 版本 | 1.86.2 |
