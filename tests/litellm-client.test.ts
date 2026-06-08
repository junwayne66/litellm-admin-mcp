import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { LiteLLMClient, LiteLLMError } from "../src/litellm-client.js";

describe("LiteLLMClient", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("forwards Authorization header on GET to correct URL with query params", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ users: [] }),
    });

    const client = new LiteLLMClient("https://litellm.example.com/");
    const result = await client.get("/user/list", "Bearer sk-test", {
      user_id: "u1",
      skip: undefined,
      limit: 10,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith(
      "https://litellm.example.com/user/list?user_id=u1&limit=10",
      {
        method: "GET",
        headers: { Authorization: "Bearer sk-test" },
        body: undefined,
      },
    );
    expect(result).toEqual({ users: [] });
  });

  it("throws LiteLLMError on non-2xx with status and message", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 404,
      statusText: "Not Found",
      json: async () => ({ detail: "User not found" }),
    });

    const client = new LiteLLMClient("https://litellm.example.com");

    await expect(client.get("/user/info", "Bearer sk-test", { user_id: "missing" })).rejects.toMatchObject({
      name: "LiteLLMError",
      status: 404,
      message: "User not found",
    });

    const err = await client.get("/user/info", "Bearer sk-test").catch((e) => e);
    expect(err).toBeInstanceOf(LiteLLMError);
    expect(err.status).toBe(404);
    expect(err.message).toBe("User not found");
    expect(err.detail).toEqual({ detail: "User not found" });
  });
});
