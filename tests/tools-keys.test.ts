import { describe, it, expect, vi } from "vitest";
import {
  handleKeyGenerate,
  handleKeyDelete,
  handleKeyInfo,
} from "../src/tools/keys.js";
import type { LiteLLMClient } from "../src/litellm-client.js";

describe("key tools", () => {
  it("handleKeyGenerate calls client.post with /key/generate", async () => {
    const client = {
      post: vi.fn().mockResolvedValue({ key: "sk-new-key" }),
    } as unknown as LiteLLMClient;
    const result = await handleKeyGenerate(client, "Bearer sk-x", {
      user_id: "u1",
      key_alias: "my-key",
    });
    expect(client.post).toHaveBeenCalledWith("/key/generate", "Bearer sk-x", {
      user_id: "u1",
      key_alias: "my-key",
    });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ key: "sk-new-key" });
  });

  it("handleKeyDelete calls client.post with keys array", async () => {
    const client = {
      post: vi.fn().mockResolvedValue({ deleted: ["k1", "k2"] }),
    } as unknown as LiteLLMClient;
    const result = await handleKeyDelete(client, "Bearer sk-x", { keys: ["k1", "k2"] });
    expect(client.post).toHaveBeenCalledWith("/key/delete", "Bearer sk-x", { keys: ["k1", "k2"] });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ deleted: ["k1", "k2"] });
  });

  it("handleKeyInfo fails zod validation when key is missing", async () => {
    const client = { get: vi.fn() } as unknown as LiteLLMClient;
    const result = await handleKeyInfo(client, "Bearer sk-x", {});
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.status).toBe(400);
    }
    expect(client.get).not.toHaveBeenCalled();
  });
});
