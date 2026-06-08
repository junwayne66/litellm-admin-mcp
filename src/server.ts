import { serve } from "@hono/node-server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { LiteLLMClient } from "./litellm-client.js";
import { createMcpServer } from "./tools/index.js";

const PORT = Number(process.env.PORT ?? 3100);
const HOST = process.env.HOST ?? "0.0.0.0";
const LITELLM_BASE_URL = process.env.LITELLM_BASE_URL ?? "http://192.168.91.200:8888";

const app = new Hono();

app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "mcp-session-id", "Last-Event-ID", "mcp-protocol-version"],
    exposeHeaders: ["mcp-session-id", "mcp-protocol-version"],
  }),
);

app.get("/health", (c) => c.json({ status: "ok" }));

app.all("/mcp", async (c) => {
  const authHeader = c.req.header("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer sk-")) {
    return c.json({ error: "Missing or invalid Authorization header; expected Bearer sk-*" }, 401);
  }

  const client = new LiteLLMClient(LITELLM_BASE_URL);
  const transport = new WebStandardStreamableHTTPServerTransport();
  const server = createMcpServer(client, authHeader);
  await server.connect(transport);
  return transport.handleRequest(c.req.raw);
});

console.log(`Starting litellm-admin-mcp on ${HOST}:${PORT}`);
console.log(`Health check: http://localhost:${PORT}/health`);
console.log(`MCP endpoint: http://localhost:${PORT}/mcp`);
console.log(`LiteLLM base URL: ${LITELLM_BASE_URL}`);

serve({
  fetch: app.fetch,
  hostname: HOST,
  port: PORT,
});
