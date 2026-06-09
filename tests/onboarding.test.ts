import { describe, it, expect } from "vitest";
import { buildVirtualKeyOnboarding } from "../src/utils/onboarding.js";

describe("onboarding", () => {
  it("builds Chinese quickstart with curl examples", () => {
    const guide = buildVirtualKeyOnboarding("sk-test-key-abc", ["smart-router"]);
    expect(guide.api_key).toBe("sk-test-key-abc");
    expect(guide.base_url).toContain("/v1");
    expect(guide.quickstart.list_models).toContain("sk-test-key-abc");
    expect(guide.quickstart.chat_completion).toContain("smart-router");
    expect(guide.message_zh).toContain("BASE_URL:");
    expect(guide.message_zh).toContain("API_KEY: sk-test-key-abc");
    expect(guide.message_zh).toContain("curl");
  });
});
