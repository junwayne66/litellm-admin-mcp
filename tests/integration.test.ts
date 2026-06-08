import { describe, it, expect } from "vitest";
import { LiteLLMClient } from "../src/litellm-client.js";

const RUN = process.env.RUN_INTEGRATION === "1";
const BASE = process.env.LITELLM_BASE_URL ?? "http://192.168.91.200:8888";
const AUTH = `Bearer ${process.env.LITELLM_ADMIN_KEY ?? "sk-1234"}`;

describe.skipIf(!RUN)("integration", () => {
  const client = new LiteLLMClient(BASE);

  it("lists users", async () => {
    const data = await client.get("/user/list", AUTH, { page: 1 });
    expect(data).toHaveProperty("users");
  });

  it("lists keys", async () => {
    const data = await client.get("/key/list", AUTH, { page: 1 });
    expect(data).toHaveProperty("keys");
  });
});
