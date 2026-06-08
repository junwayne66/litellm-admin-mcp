import { z } from "zod";
import { LiteLLMClient, LiteLLMError } from "../litellm-client.js";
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
  return {
    ...data,
    virtual_key: data.key,
    lookup_token: data.token,
    notice:
      "Save virtual_key now for end-user API calls (shown once). For later admin operations use lookup_token or key_alias with key_info/key_update/key_delete — key_list does not return full virtual_key.",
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
      "List LiteLLM virtual keys with metadata (alias, masked key_name, lookup token). Defaults to return_full_object=true so created keys remain discoverable.",
    inputSchema: keyListSchema,
    handler: handleKeyList,
  },
  {
    name: "litellm_key_generate",
    description:
      "Generate a new LiteLLM virtual key. Returns virtual_key (full sk-*, one-time) and lookup_token for future admin operations.",
    inputSchema: keyGenerateSchema,
    handler: handleKeyGenerate,
  },
  {
    name: "litellm_key_update",
    description: "Update an existing LiteLLM virtual key",
    inputSchema: keyUpdateSchema,
    handler: handleKeyUpdate,
  },
  {
    name: "litellm_key_delete",
    description: "Delete one or more LiteLLM virtual keys",
    inputSchema: keyDeleteSchema,
    handler: handleKeyDelete,
  },
  {
    name: "litellm_key_info",
    description:
      "Get LiteLLM virtual key details by lookup token, full sk-* key, or key_alias (alias is resolved via key/list)",
    inputSchema: keyInfoSchema,
    handler: handleKeyInfo,
  },
];
