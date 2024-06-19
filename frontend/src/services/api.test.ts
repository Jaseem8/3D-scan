import { describe, expect, it } from "vitest";
import { getDownloadUrl } from "./api";

describe("api helpers", () => {
  it("builds download URL with format query param", () => {
    expect(getDownloadUrl("abc-123", "glb")).toBe("/api/jobs/abc-123/download?format=glb");
  });
});
