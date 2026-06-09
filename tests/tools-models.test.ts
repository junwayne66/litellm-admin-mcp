import { describe, it, expect, vi } from "vitest";
import { handleModelList, handleModelCreate, handleModelDelete } from "../src/tools/models.js";
import type { LiteLLMClient } from "../src/litellm-client.js";

describe("model tools", () => {
  it("handleModelList calls GET /model/info", async () => {
    const client = {
      get: vi.fn().mockResolvedValue({ data: [] }),
    } as unknown as LiteLLMClient;
    const result = await handleModelList(client, "Bearer sk-x", {});
    expect(client.get).toHaveBeenCalledWith("/model/info", "Bearer sk-x");
    expect(result.success).toBe(true);
  });

  it("handleModelCreate posts to /model/new", async () => {
    const client = {
      post: vi.fn().mockResolvedValue({ model_name: "gpt-test" }),
    } as unknown as LiteLLMClient;
    const payload = {
      model_name: "gpt-test",
      litellm_params: { model: "openai/gpt-4o-mini", api_base: "https://api.openai.com/v1" },
    };
    const result = await handleModelCreate(client, "Bearer sk-x", payload);
    expect(client.post).toHaveBeenCalledWith("/model/new", "Bearer sk-x", payload);
    expect(result.success).toBe(true);
  });

  it("handleModelDelete posts id to /model/delete", async () => {
    const client = {
      post: vi.fn().mockResolvedValue({ deleted: true }),
    } as unknown as LiteLLMClient;
    const result = await handleModelDelete(client, "Bearer sk-x", { id: "model-123" });
    expect(client.post).toHaveBeenCalledWith("/model/delete", "Bearer sk-x", { id: "model-123" });
    expect(result.success).toBe(true);
  });
});
