import { describe, it, expect, vi } from "vitest";
import {
  handleKeyGenerate,
  handleKeyDelete,
  handleKeyInfo,
  handleKeyList,
} from "../src/tools/keys.js";
import type { LiteLLMClient } from "../src/litellm-client.js";

describe("key tools", () => {
  it("handleKeyGenerate returns virtual_key and lookup_token", async () => {
    const client = {
      post: vi.fn().mockResolvedValue({
        key: "sk-new-key",
        token: "hash-token-123",
        key_alias: "my-key",
        models: ["smart-router"],
      }),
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
    if (result.success) {
      expect(result.data).toMatchObject({
        key: "sk-new-key",
        virtual_key: "sk-new-key",
        lookup_token: "hash-token-123",
        key_alias: "my-key",
      });
      expect(result.data).toHaveProperty("notice");
      expect(result.data).toHaveProperty("onboarding");
      if ("onboarding" in result.data && result.data.onboarding) {
        expect(result.data.onboarding.message_zh).toContain("API_KEY: sk-new-key");
      }
    }
  });

  it("handleKeyList defaults return_full_object to true", async () => {
    const client = {
      get: vi.fn().mockResolvedValue({ keys: [{ token: "abc", key_alias: "a1" }] }),
    } as unknown as LiteLLMClient;
    const result = await handleKeyList(client, "Bearer sk-x", { page: 1 });
    expect(client.get).toHaveBeenCalledWith("/key/list", "Bearer sk-x", {
      page: 1,
      return_full_object: true,
    });
    expect(result.success).toBe(true);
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

  it("handleKeyInfo resolves key_alias via key/list before key/info", async () => {
    const client = {
      get: vi
        .fn()
        .mockResolvedValueOnce({
          keys: [{ token: "resolved-token", key_alias: "my-key" }],
        })
        .mockResolvedValueOnce({ info: { key_alias: "my-key", spend: 0 } }),
    } as unknown as LiteLLMClient;
    const result = await handleKeyInfo(client, "Bearer sk-x", { key_alias: "my-key" });
    expect(client.get).toHaveBeenNthCalledWith(1, "/key/list", "Bearer sk-x", {
      key_alias: "my-key",
      return_full_object: true,
    });
    expect(client.get).toHaveBeenNthCalledWith(2, "/key/info", "Bearer sk-x", {
      key: "resolved-token",
    });
    expect(result.success).toBe(true);
  });
});
