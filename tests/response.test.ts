import { describe, it, expect } from "vitest";
import { ok, fail } from "../src/utils/response.js";

describe("response", () => {
  it("ok wraps data", () => {
    expect(ok({ users: [] })).toEqual({ success: true, data: { users: [] } });
  });

  it("fail wraps error", () => {
    expect(fail(400, "bad request", { field: "user_id" })).toEqual({
      success: false,
      error: { status: 400, message: "bad request", detail: { field: "user_id" } },
    });
  });
});
