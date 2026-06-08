import { z } from "zod";
import { LiteLLMClient, LiteLLMError } from "../litellm-client.js";
import { ok, fail } from "../utils/response.js";

const keyListSchema = z.object({
  page: z.number().int().optional(),
  size: z.number().int().optional(),
  user_id: z.string().optional(),
  team_id: z.string().optional(),
  key_alias: z.string().optional(),
  return_full_object: z.boolean().optional(),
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

const keyInfoSchema = z.object({
  key: z.string(),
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
  return runHandler(keyGenerateSchema, (parsed) => client.post("/key/generate", authorization, parsed), args);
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
  return runHandler(keyInfoSchema, (parsed) => client.get("/key/info", authorization, parsed), args);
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
    description: "List LiteLLM virtual keys with optional filters and pagination",
    inputSchema: keyListSchema,
    handler: handleKeyList,
  },
  {
    name: "litellm_key_generate",
    description: "Generate a new LiteLLM virtual key",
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
    description: "Get LiteLLM virtual key details by key hash or alias",
    inputSchema: keyInfoSchema,
    handler: handleKeyInfo,
  },
];
