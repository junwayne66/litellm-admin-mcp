import { z } from "zod";
import { LiteLLMClient, LiteLLMError } from "../litellm-client.js";
import { ok, fail } from "../utils/response.js";

const usageSpendLogsSchema = z.object({
  api_key: z.string().optional(),
  user_id: z.string().optional(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  page: z.number().int().optional(),
  page_size: z.number().int().optional(),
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

export async function handleUsageSpendLogs(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(usageSpendLogsSchema, (parsed) => client.get("/spend/logs", authorization, parsed), args);
}

export type UsageToolDefinition = {
  name: string;
  description: string;
  inputSchema: z.ZodType;
  handler: (client: LiteLLMClient, authorization: string, args: unknown) => Promise<ToolResult>;
};

export const usageToolDefinitions: UsageToolDefinition[] = [
  {
    name: "litellm_usage_spend_logs",
    description: "Query LiteLLM spend logs with optional filters and pagination",
    inputSchema: usageSpendLogsSchema,
    handler: handleUsageSpendLogs,
  },
];
