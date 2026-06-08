import { describe, it, expect, vi } from "vitest";
import {
  handleUserList,
  handleUserDelete,
  handleUserInfo,
} from "../src/tools/users.js";
import type { LiteLLMClient } from "../src/litellm-client.js";

describe("user tools", () => {
  it("handleUserList calls client.get with correct args", async () => {
    const client = {
      get: vi.fn().mockResolvedValue({ users: [{ user_id: "u1" }], total: 1 }),
    } as unknown as LiteLLMClient;
    const result = await handleUserList(client, "Bearer sk-x", { page: 1 });
    expect(client.get).toHaveBeenCalledWith("/user/list", "Bearer sk-x", { page: 1 });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ users: [{ user_id: "u1" }], total: 1 });
  });

  it("handleUserDelete calls client.post with user_ids", async () => {
    const client = {
      post: vi.fn().mockResolvedValue({ deleted: ["u1", "u2"] }),
    } as unknown as LiteLLMClient;
    const result = await handleUserDelete(client, "Bearer sk-x", { user_ids: ["u1", "u2"] });
    expect(client.post).toHaveBeenCalledWith("/user/delete", "Bearer sk-x", { user_ids: ["u1", "u2"] });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ deleted: ["u1", "u2"] });
  });

  it("handleUserInfo fails zod validation when neither user_id nor user_email", async () => {
    const client = { get: vi.fn() } as unknown as LiteLLMClient;
    const result = await handleUserInfo(client, "Bearer sk-x", {});
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.status).toBe(400);
    }
    expect(client.get).not.toHaveBeenCalled();
  });
});
