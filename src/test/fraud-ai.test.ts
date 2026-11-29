import { describe, expect, it } from "vitest";
import { assertEvidenceBudget, assertModerator, parseFraudAiResult } from "@/lib/fraud-ai";

const validResult = JSON.stringify({
  summary: "The report and attached letter describe the same recruitment approach.",
  evidence_summaries: [{ source_key: "E1", summary: "An offer letter dated 1 October 2026.", key_details: ["Offer reference NWA-2026-0142"] }],
  inconsistencies: [{ title: "Different joining dates", explanation: "The report says 10 October while E1 prints 20 October.", severity: "medium", source_keys: ["REPORT", "E1"] }],
  limitations: ["Only one evidence file was supplied."],
});

describe("moderator AI review authorization", () => {
  it("allows an explicitly confirmed moderator", async () => {
    await expect(assertModerator(async () => true)).resolves.toBeUndefined();
  });

  it("rejects a user without the moderator role", async () => {
    await expect(assertModerator(async () => false)).rejects.toThrow("Only moderators");
  });

  it("fails closed when the role check errors", async () => {
    await expect(assertModerator(async () => { throw new Error("database unavailable"); })).rejects.toThrow("Only moderators");
  });
});

describe("AI evidence review validation", () => {
  it("accepts grounded findings that cite the report and supplied evidence", () => {
    const result = parseFraudAiResult(validResult, ["E1"]);
    expect(result.inconsistencies[0]?.source_keys).toEqual(["REPORT", "E1"]);
  });

  it("rejects an invented evidence citation", () => {
    const invalid = JSON.parse(validResult) as { inconsistencies: Array<{ source_keys: string[] }> };
    invalid.inconsistencies[0]!.source_keys = ["E2"];
    expect(() => parseFraudAiResult(JSON.stringify(invalid), ["E1"])).toThrow("unavailable source");
  });

  it("rejects a review that omits an attached file", () => {
    expect(() => parseFraudAiResult(validResult, ["E1", "E2"])).toThrow("every evidence file");
  });

  it("enforces the six-file and 20 MB evidence limits", () => {
    expect(() => assertEvidenceBudget(Array(7).fill(1))).toThrow("up to 6");
    expect(() => assertEvidenceBudget([10 * 1024 * 1024, 10 * 1024 * 1024, 1])).toThrow("20 MB maximum");
    expect(() => assertEvidenceBudget([10 * 1024 * 1024, 10 * 1024 * 1024])).not.toThrow();
  });
});
