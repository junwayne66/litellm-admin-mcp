import { describe, it, expect, vi } from "vitest";
import { handleUsageSpendLogs } from "../src/tools/usage.js";
import type { LiteLLMClient } from "../src/litellm-client.js";

describe("usage tools", () => {
  it("handleUsageSpendLogs calls client.get with correct args", async () => {
    const client = {
      get: vi.fn().mockResolvedValue({ logs: [{ spend: 0.01 }], total: 1 }),
    } as unknown as LiteLLMClient;
    const params = { user_id: "u1", page: 1, page_size: 10 };
    const result = await handleUsageSpendLogs(client, "Bearer sk-x", params);
    expect(client.get).toHaveBeenCalledWith("/spend/logs", "Bearer sk-x", params);
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ logs: [{ spend: 0.01 }], total: 1 });
  });
});
