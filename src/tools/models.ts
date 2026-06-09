import { z } from "zod";
import { LiteLLMClient, LiteLLMError } from "../litellm-client.js";
import { ok, fail } from "../utils/response.js";

const modelListSchema = z.object({});

const modelInfoSchema = z.object({
  litellm_model_id: z.string().optional(),
});

const litellmParamsSchema = z.record(z.unknown());

const modelCreateSchema = z.object({
  model_name: z.string(),
  litellm_params: litellmParamsSchema,
  model_info: z.record(z.unknown()).optional(),
});

const modelUpdateSchema = z.object({
  model_name: z.string().optional(),
  litellm_params: litellmParamsSchema.optional(),
  model_info: z.record(z.unknown()).optional(),
});

const modelDeleteSchema = z.object({
  id: z.string(),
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

export async function handleModelList(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(modelListSchema, () => client.get("/model/info", authorization), args);
}

export async function handleModelInfo(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(modelInfoSchema, (parsed) => client.get("/model/info", authorization, parsed), args);
}

export async function handleModelCreate(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(modelCreateSchema, (parsed) => client.post("/model/new", authorization, parsed), args);
}

export async function handleModelUpdate(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(modelUpdateSchema, (parsed) => client.post("/model/update", authorization, parsed), args);
}

export async function handleModelDelete(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(modelDeleteSchema, (parsed) => client.post("/model/delete", authorization, parsed), args);
}

export type ModelToolDefinition = {
  name: string;
  description: string;
  inputSchema: z.ZodType;
  handler: (client: LiteLLMClient, authorization: string, args: unknown) => Promise<ToolResult>;
};

export const modelToolDefinitions: ModelToolDefinition[] = [
  {
    name: "litellm_model_list",
    description:
      "【内网/内部模型】查询公司内网 LiteLLM 代理上已配置的 LLM 模型列表、路由与参数。适用于：查看可用模型、飞书 bot 回答“有哪些模型”、员工选型。关键词：内网模型、模型列表、大模型、smart-router",
    inputSchema: modelListSchema,
    handler: handleModelList,
  },
  {
    name: "litellm_model_info",
    description:
      "【内网/内部模型】查询单个内网模型的详细配置（定价、模式、litellm_model_id）。适用于：模型详情、排查模型不可用。关键词：模型详情、内部模型配置",
    inputSchema: modelInfoSchema,
    handler: handleModelInfo,
  },
  {
    name: "litellm_model_create",
    description:
      "【内网/内部模型】管理员向 LiteLLM 代理新增内网模型路由。适用于：接入新大模型、扩容模型池。关键词：添加模型、内部模型、模型管理（通常需 proxy_admin）",
    inputSchema: modelCreateSchema,
    handler: handleModelCreate,
  },
  {
    name: "litellm_model_update",
    description:
      "【内网/内部模型】管理员更新内网模型参数（api_base、model 映射、预算等）。关键词：修改模型、内部模型配置（通常需 proxy_admin）",
    inputSchema: modelUpdateSchema,
    handler: handleModelUpdate,
  },
  {
    name: "litellm_model_delete",
    description:
      "【内网/内部模型】管理员删除内网模型配置。参数 id 为 model_info.id。关键词：下线模型、删除内部模型（通常需 proxy_admin）",
    inputSchema: modelDeleteSchema,
    handler: handleModelDelete,
  },
];
