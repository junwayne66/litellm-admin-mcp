import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { LiteLLMClient } from "../litellm-client.js";
import { toMcpText } from "../utils/response.js";
import { keyToolDefinitions } from "./keys.js";
import { modelToolDefinitions } from "./models.js";
import { usageToolDefinitions } from "./usage.js";
import { userToolDefinitions } from "./users.js";

export const allToolDefinitions = [
  ...userToolDefinitions,
  ...keyToolDefinitions,
  ...modelToolDefinitions,
  ...usageToolDefinitions,
];

function getRegisterInputSchema(schema: z.ZodType): z.ZodRawShape | z.ZodType {
  if (schema instanceof z.ZodObject) {
    return schema.shape;
  }
  if (schema instanceof z.ZodEffects) {
    return getRegisterInputSchema(schema._def.schema);
  }
  return schema;
}

export function registerTools(
  server: McpServer,
  client: LiteLLMClient,
  getAuth: () => string,
): void {
  for (const tool of allToolDefinitions) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: getRegisterInputSchema(tool.inputSchema),
      },
      async (args: unknown) => toMcpText(await tool.handler(client, getAuth(), args)),
    );
  }
}

export function createMcpServer(client: LiteLLMClient, authorization: string): McpServer {
  const server = new McpServer({
    name: "litellm-admin-mcp",
    version: "0.1.0",
  });
  registerTools(server, client, () => authorization);
  return server;
}
