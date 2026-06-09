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
  summarize: z.boolean().optional(),
});

const usageGlobalReportSchema = z.object({
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  group_by: z.string().optional(),
  api_key: z.string().optional(),
  internal_user_id: z.string().optional(),
  team_id: z.string().optional(),
  customer_id: z.string().optional(),
});

const usageUserActivitySchema = z.object({
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  model: z.string().optional(),
  api_key: z.string().optional(),
  user_id: z.string().optional(),
  page: z.number().int().optional(),
  page_size: z.number().int().optional(),
  timezone: z.string().optional(),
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

export async function handleUsageGlobalReport(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(
    usageGlobalReportSchema,
    (parsed) => client.get("/global/spend/report", authorization, parsed),
    args,
  );
}

export async function handleUsageUserActivity(
  client: LiteLLMClient,
  authorization: string,
  args: unknown,
): Promise<ToolResult> {
  return runHandler(
    usageUserActivitySchema,
    (parsed) => client.get("/user/daily/activity", authorization, parsed),
    args,
  );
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
    description:
      "【内网/token用量】查询内网 LLM 调用的 token 消耗与 spend 明细日志。适用于：员工查自己的用量、管理员按 user_id/api_key 排查账单。关键词：token用量、消耗、调用记录、spend、用量报表",
    inputSchema: usageSpendLogsSchema,
    handler: handleUsageSpendLogs,
  },
  {
    name: "litellm_usage_global_report",
    description:
      "【内网/token用量】管理员查看全平台 spend 汇总报表（按日期/团队/用户分组）。关键词：全局用量、平台报表、token统计、费用汇总（通常需 proxy_admin）",
    inputSchema: usageGlobalReportSchema,
    handler: handleUsageGlobalReport,
  },
  {
    name: "litellm_usage_user_activity",
    description:
      "【内网/token用量】按天查看用户 token/spend 活动趋势。适用于：用量走势、周报。关键词：每日用量、用户token统计、活动报表",
    inputSchema: usageUserActivitySchema,
    handler: handleUsageUserActivity,
  },
];
