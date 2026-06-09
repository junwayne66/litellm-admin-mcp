import { describe, it, expect, vi } from "vitest";
import {
  handleUsageSpendLogs,
  handleUsageGlobalReport,
  handleUsageUserActivity,
} from "../src/tools/usage.js";
import type { LiteLLMClient } from "../src/litellm-client.js";

describe("usage tools", () => {
  it("handleUsageSpendLogs calls GET /spend/logs", async () => {
    const client = {
      get: vi.fn().mockResolvedValue({ data: [] }),
    } as unknown as LiteLLMClient;
    const result = await handleUsageSpendLogs(client, "Bearer sk-x", { user_id: "u1" });
    expect(client.get).toHaveBeenCalledWith("/spend/logs", "Bearer sk-x", { user_id: "u1" });
    expect(result.success).toBe(true);
  });

  it("handleUsageGlobalReport calls GET /global/spend/report", async () => {
    const client = {
      get: vi.fn().mockResolvedValue({ spend: 1.2 }),
    } as unknown as LiteLLMClient;
    const result = await handleUsageGlobalReport(client, "Bearer sk-x", { start_date: "2026-06-01" });
    expect(client.get).toHaveBeenCalledWith("/global/spend/report", "Bearer sk-x", {
      start_date: "2026-06-01",
    });
    expect(result.success).toBe(true);
  });

  it("handleUsageUserActivity calls GET /user/daily/activity", async () => {
    const client = {
      get: vi.fn().mockResolvedValue({ results: [] }),
    } as unknown as LiteLLMClient;
    const result = await handleUsageUserActivity(client, "Bearer sk-x", { user_id: "u1" });
    expect(client.get).toHaveBeenCalledWith("/user/daily/activity", "Bearer sk-x", { user_id: "u1" });
    expect(result.success).toBe(true);
  });
});
