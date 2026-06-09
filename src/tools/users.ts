import { z } from "zod";
import { LiteLLMClient, LiteLLMError } from "../litellm-client.js";
import { ok, fail } from "../utils/response.js";

const userListSchema = z.object({
  page: z.number().int().optional(),
  page_size: z.number().int().optional(),
  user_id: z.string().optional(),
  user_email: z.string().optional(),
  role: z.string().optional(),
});

const userCreateSchema = z.object({
  user_id: z.string().optional(),
  user_alias: z.string().optional(),
  user_email: z.string().optional(),
  user_role: z.string().optional(),
  max_budget: z.number().optional(),
  budget_duration: z.string().optional(),
  models: z.array(z.string()).optional(),
  teams: z.array(z.string()).optional(),
  metadata: z.record(z.unknown()).optional(),
});

const userUpdateSchema = z.object({
  user_id: z.string(),
  user_alias: z.string().optional(),
  user_email: z.string().optional(),
  user_role: z.string().optional(),
  max_budget: z.number().optional(),
  budget_duration: z.string().optional(),
  models: z.array(z.string()).optional(),
  metadata: z.record(z.unknown()).optional(),
});

const userDeleteSchema = z.object({
  user_ids: z.array(z.string()).min(1),
});

const userInfoSchema = z
  .object({
    user_id: z.string().optional(),
    user_email: z.string().optional(),
  })
  .refine((data) => data.user_id !== undefined || data.user_email !== undefined, {
    message: "user_id or user_email is required",
  });

type ToolResult = ReturnType<typeof ok> | ReturnType<typeof fail>;

function validationFail(error: z.ZodError): ToolResult {
  return fail(400, error.errors.map((e) => e.message).join("; "), error.flatten());
}

async function runHandler<T>(
  schema: z.ZodType<T>,
  fn: (parsed: T) => Promise<unknown>,
  args: unknown,
): Promise<ToolResult> {
  const parsed = schema.safeParse(args);
  if (!parsed.success) {
    return validationFail(parsed.error);
  }
  try {
    const data = await fn(parsed.data);
    return ok(data);
  } catch (err) {
    if (err instanceof LiteLLMError) {
      return fail(err.status, err.message, err.detail);
    }
    throw err;
  }
}

export async function handleUserList(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(userListSchema, (parsed) => client.get("/user/list", authorization, parsed), args);
}

export async function handleUserCreate(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(userCreateSchema, (parsed) => client.post("/user/new", authorization, parsed), args);
}

export async function handleUserUpdate(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(userUpdateSchema, (parsed) => client.post("/user/update", authorization, parsed), args);
}

export async function handleUserDelete(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(userDeleteSchema, (parsed) => client.post("/user/delete", authorization, parsed), args);
}

export async function handleUserInfo(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(userInfoSchema, (parsed) => client.get("/user/info", authorization, parsed), args);
}

export type UserToolDefinition = {
  name: string;
  description: string;
  inputSchema: z.ZodType;
  handler: (client: LiteLLMClient, authorization: string, args: unknown) => Promise<ToolResult>;
};

export const userToolDefinitions: UserToolDefinition[] = [
  {
    name: "litellm_user_list",
    description:
      "【内网/内部用户】管理员查询公司内网 LiteLLM 内部用户列表（分页、按角色/邮箱过滤）。关键词：员工账号、用户列表、内部用户管理（通常需 proxy_admin）",
    inputSchema: userListSchema,
    handler: handleUserList,
  },
  {
    name: "litellm_user_create",
    description:
      "【内网/内部用户】管理员创建内网 LiteLLM 内部用户并分配角色/预算/模型权限。关键词：开通账号、新增员工、内部用户",
    inputSchema: userCreateSchema,
    handler: handleUserCreate,
  },
  {
    name: "litellm_user_update",
    description:
      "【内网/内部用户】更新内部用户角色、预算、可访问模型。关键词：修改用户权限、调整预算",
    inputSchema: userUpdateSchema,
    handler: handleUserUpdate,
  },
  {
    name: "litellm_user_delete",
    description:
      "【内网/内部用户】删除内网内部用户。关键词：注销账号、删除员工",
    inputSchema: userDeleteSchema,
    handler: handleUserDelete,
  },
  {
    name: "litellm_user_info",
    description:
      "【内网/内部用户】查询内部用户详情、关联 key、累计 token/spend 用量。员工可查自己，管理员可查任意用户。关键词：我的账号、用户用量、内部用户信息",
    inputSchema: userInfoSchema,
    handler: handleUserInfo,
  },
];
