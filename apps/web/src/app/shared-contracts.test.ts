import { healthResponseSchema } from "@task-management/contracts";
import { describe, expect, it } from "vitest";

describe("shared contracts", () => {
  it("can validate a health response from the web workspace", () => {
    expect(healthResponseSchema.parse({ status: "ok" })).toEqual({
      status: "ok",
    });
  });
});
