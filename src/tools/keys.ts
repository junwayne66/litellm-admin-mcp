import { z } from "zod";
import { LiteLLMClient, LiteLLMError } from "../litellm-client.js";
import { buildVirtualKeyOnboarding } from "../utils/onboarding.js";
import { ok, fail } from "../utils/response.js";

const keyListSchema = z.object({
  page: z.number().int().optional(),
  size: z.number().int().optional(),
  user_id: z.string().optional(),
  team_id: z.string().optional(),
  key_alias: z.string().optional(),
  return_full_object: z.boolean().optional().default(true),
});

const keyGenerateSchema = z.object({
  user_id: z.string().optional(),
  team_id: z.string().optional(),
  key_alias: z.string().optional(),
  models: z.array(z.string()).optional(),
  max_budget: z.number().optional(),
  budget_duration: z.string().optional(),
  tpm_limit: z.number().optional(),
  rpm_limit: z.number().optional(),
  duration: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
});

const keyUpdateSchema = z.object({
  key: z.string(),
  key_alias: z.string().optional(),
  models: z.array(z.string()).optional(),
  max_budget: z.number().optional(),
  tpm_limit: z.number().optional(),
  rpm_limit: z.number().optional(),
  metadata: z.record(z.unknown()).optional(),
});

const keyDeleteSchema = z.object({
  keys: z.array(z.string()).min(1),
});

const keyInfoSchema = z
  .object({
    key: z.string().optional(),
    key_alias: z.string().optional(),
  })
  .refine((data) => Boolean(data.key || data.key_alias), {
    message: "key or key_alias is required",
  });

type KeyGenerateResponse = {
  key?: string;
  token?: string;
  key_alias?: string | null;
  key_name?: string;
  [key: string]: unknown;
};

type KeyListItem = string | { token?: string; key_alias?: string | null };

type KeyListResponse = {
  keys?: KeyListItem[];
  [key: string]: unknown;
};

function enrichKeyGenerateResponse(data: KeyGenerateResponse) {
  const virtualKey = data.key ?? "";
  const models = Array.isArray(data.models) ? (data.models as string[]) : [];
  const onboarding = virtualKey ? buildVirtualKeyOnboarding(virtualKey, models) : undefined;

  return {
    ...data,
    virtual_key: data.key,
    lookup_token: data.token,
    onboarding,
    notice:
      "【重要】virtual_key 仅创建时返回一次，请通过 onboarding.message_zh 直接发给员工。后续管理请用 lookup_token 或 key_alias，key_list 不会返回完整 virtual_key。",
  };
}

async function resolveKeyLookup(
  client: LiteLLMClient,
  authorization: string,
  input: { key?: string; key_alias?: string },
): Promise<string> {
  if (input.key) {
    return input.key;
  }
  const list = (await client.get("/key/list", authorization, {
    key_alias: input.key_alias,
    return_full_object: true,
  })) as KeyListResponse;
  const items = list.keys ?? [];
  if (items.length === 0) {
    throw new LiteLLMError(404, `Key not found for alias: ${input.key_alias}`, list);
  }
  const first = items[0];
  if (typeof first === "string") {
    return first;
  }
  if (first.token) {
    return first.token;
  }
  throw new LiteLLMError(404, `Key not found for alias: ${input.key_alias}`, list);
}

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

export async function handleKeyList(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(keyListSchema, (parsed) => client.get("/key/list", authorization, parsed), args);
}

export async function handleKeyGenerate(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(keyGenerateSchema, async (parsed) => {
    const data = (await client.post("/key/generate", authorization, parsed)) as KeyGenerateResponse;
    return enrichKeyGenerateResponse(data);
  }, args);
}

export async function handleKeyUpdate(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(keyUpdateSchema, (parsed) => client.post("/key/update", authorization, parsed), args);
}

export async function handleKeyDelete(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(keyDeleteSchema, (parsed) => client.post("/key/delete", authorization, parsed), args);
}

export async function handleKeyInfo(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(keyInfoSchema, async (parsed) => {
    const lookupKey = await resolveKeyLookup(client, authorization, parsed);
    return client.get("/key/info", authorization, { key: lookupKey });
  }, args);
}

export type KeyToolDefinition = {
  name: string;
  description: string;
  inputSchema: z.ZodType;
  handler: (client: LiteLLMClient, authorization: string, args: unknown) => Promise<ToolResult>;
};

export const keyToolDefinitions: KeyToolDefinition[] = [
  {
    name: "litellm_key_list",
    description:
      "【内网/内部 API Key】查询公司内网 virtual key 列表（含 key_alias、脱敏 key_name、lookup_token）。适用于：管理员查全部 key、员工查自己的 key。关键词：api key列表、密钥列表、内部key",
    inputSchema: keyListSchema,
    handler: handleKeyList,
  },
  {
    name: "litellm_key_generate",
    description:
      "【内网/内部 API Key】为员工创建内网 LLM 访问密钥（飞书 bot 私聊开通场景）。返回 virtual_key（完整 sk-*，仅一次）及 onboarding 快速上手教程（BASE_URL、curl 测模型/推理）。关键词：申请api key、开通密钥、生成key、飞书bot、内网大模型",
    inputSchema: keyGenerateSchema,
    handler: handleKeyGenerate,
  },
  {
    name: "litellm_key_update",
    description:
      "【内网/内部 API Key】更新 virtual key 的模型权限、预算、限流等。关键词：修改api key、调整模型权限、密钥配置",
    inputSchema: keyUpdateSchema,
    handler: handleKeyUpdate,
  },
  {
    name: "litellm_key_delete",
    description:
      "【内网/内部 API Key】删除/吊销 virtual key。关键词：注销api key、删除密钥、停用key",
    inputSchema: keyDeleteSchema,
    handler: handleKeyDelete,
  },
  {
    name: "litellm_key_info",
    description:
      "【内网/内部 API Key】查询 virtual key 详情与 token 用量 spend。支持 lookup_token、key_alias 或完整 sk-*。关键词：查密钥、key用量、api key详情",
    inputSchema: keyInfoSchema,
    handler: handleKeyInfo,
  },
];
