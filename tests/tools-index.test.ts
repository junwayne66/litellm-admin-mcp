import { describe, it, expect, vi, beforeEach } from "vitest";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createMcpServer } from "../src/tools/index.js";
import { userToolDefinitions } from "../src/tools/users.js";
import { keyToolDefinitions } from "../src/tools/keys.js";
import { modelToolDefinitions } from "../src/tools/models.js";
import { usageToolDefinitions } from "../src/tools/usage.js";
import type { LiteLLMClient } from "../src/litellm-client.js";

const allExpectedNames = [
  ...userToolDefinitions,
  ...keyToolDefinitions,
  ...modelToolDefinitions,
  ...usageToolDefinitions,
].map((tool) => tool.name);

const registerToolMock = vi.fn();

vi.mock("@modelcontextprotocol/sdk/server/mcp.js", () => ({
  McpServer: vi.fn().mockImplementation(() => ({
    registerTool: registerToolMock,
  })),
}));

describe("tools/index", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("createMcpServer registers all 18 tools with correct names", () => {
    expect(allExpectedNames).toHaveLength(18);

    const client = {} as LiteLLMClient;
    createMcpServer(client, "Bearer sk-test");

    expect(McpServer).toHaveBeenCalledWith({
      name: "litellm-admin-mcp",
      version: "0.1.0",
    });
    expect(registerToolMock).toHaveBeenCalledTimes(18);

    const registeredNames = registerToolMock.mock.calls.map((call) => call[0]);
    expect(registeredNames).toEqual(allExpectedNames);
  });
});
