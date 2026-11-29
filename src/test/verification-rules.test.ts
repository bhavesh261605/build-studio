import { describe, it, expect } from "vitest";
import { evaluateOffer, jaccard, shingles, type EvaluationInput, type OfferDetails } from "@/lib/verification/rules";
import { validateUploadFile, sniffMime, offerDetailsSchema } from "@/lib/validation";

const details: OfferDetails = {
  candidate_name: "Asha Verma", company_name: "Northwind Analytics", designation: "Data Analyst", annual_ctc: 1200000,
  fixed_compensation: 1000000, variable_compensation: 150000, joining_bonus: 50000, annual_bonus: 50000,
  joining_date: "2026-11-01", issue_date: "2026-10-01", authorized_signatory: "R. Mehta", offer_reference: "NWA-2026-0142",
  issuer_email: "hr@northwind-demo.example",
};
const company = { name: "Northwind Analytics (Demo)", domain: "northwind-demo.example", status: "verified" as const, hasOfferRecords: true };
const record = { candidate_name: "Asha Verma", designation: "Data Analyst", annual_ctc: 1200000, issue_date: "2026-10-01" };
const base: EvaluationInput = { details, exactDuplicatesOtherUsers: 0, exactDuplicatesSameUser: 0, maxSimilarityOtherUsers: 0, company, companyRecord: record, companyDecision: null, today: "2026-11-29" };
const failed = (r: ReturnType<typeof evaluateOffer>) => r.findings.filter((f) => !f.passed).map((f) => f.rule_code);

describe("offer verification engine", () => {
  it("verifies an offer matching the verified company's record", () => {
    const r = evaluateOffer(base);
    expect(r.status).toBe("verified");
    expect(failed(r)).toEqual([]);
  });
  it("verifies on company confirmation even without a record", () => {
    expect(evaluateOffer({ ...base, companyRecord: null, company: { ...company, hasOfferRecords: false }, companyDecision: "confirmed" }).status).toBe("verified");
  });
  it("stays pending without independent evidence", () => {
    expect(evaluateOffer({ ...base, companyRecord: null, company: { ...company, hasOfferRecords: false } }).status).toBe("pending");
  });
  it("stays pending when no company is selected", () => {
    expect(evaluateOffer({ ...base, company: null, companyRecord: null }).status).toBe("pending");
  });
  it("flags a byte-identical file uploaded by another account", () => {
    const r = evaluateOffer({ ...base, exactDuplicatesOtherUsers: 1 });
    expect(r.status).toBe("flagged");
    expect(failed(r)).toContain("DUP_HASH_CROSS_USER");
  });
  it("does not flag repeated upload by the same candidate", () => {
    const r = evaluateOffer({ ...base, exactDuplicatesSameUser: 2 });
    expect(r.status).toBe("verified");
    expect(failed(r)).toContain("DUP_HASH_SAME_USER");
  });
  it("treats similar templates as a warning, not fraud", () => {
    const r = evaluateOffer({ ...base, companyRecord: null, company: { ...company, hasOfferRecords: false }, maxSimilarityOtherUsers: 0.9 });
    expect(r.status).toBe("pending");
    expect(failed(r)).toContain("TEXT_SIMILARITY");
  });
  it("flags a CTC that differs from the official record", () => {
    const r = evaluateOffer({ ...base, details: { ...details, annual_ctc: 2400000, fixed_compensation: 2200000 } });
    expect(r.status).toBe("flagged");
    expect(failed(r)).toContain("RECORD_MATCH");
  });
  it("flags components that don't add up to the CTC", () => {
    expect(failed(evaluateOffer({ ...base, details: { ...details, fixed_compensation: 1500000 } }))).toContain("COMP_CONSISTENCY");
  });
  it("flags a joining date before the issue date", () => {
    expect(evaluateOffer({ ...base, details: { ...details, joining_date: "2026-09-01" } }).status).toBe("flagged");
  });
  it("flags an issuer email outside the official domain", () => {
    const r = evaluateOffer({ ...base, details: { ...details, issuer_email: "northwind.hr@gmail.com" } });
    expect(failed(r)).toContain("ISSUER_DOMAIN");
    expect(r.status).toBe("flagged");
  });
  it("flags an unknown reference for a company that publishes records", () => {
    const r = evaluateOffer({ ...base, companyRecord: null });
    expect(failed(r)).toContain("REFERENCE_UNKNOWN");
    expect(r.status).toBe("flagged");
  });
  it("rejects when the company disputes the offer", () => {
    const r = evaluateOffer({ ...base, companyDecision: "disputed" });
    expect(r.status).toBe("rejected");
    expect(r.confidence).toBe(0);
  });
  it("reports missing details instead of verifying", () => {
    const r = evaluateOffer({ ...base, details: null, companyRecord: null });
    expect(r.status).toBe("pending");
    expect(failed(r)).toContain("DETAILS_MISSING");
  });
  it("lists missing required fields", () => {
    const r = evaluateOffer({ ...base, details: { ...details, offer_reference: null }, companyRecord: null, company: { ...company, hasOfferRecords: false } });
    expect(r.findings.find((f) => f.rule_code === "REQUIRED_FIELDS")?.evidence).toContain("offer reference");
  });
  it("every failed finding carries evidence and a recommendation", () => {
    for (const f of evaluateOffer({ ...base, exactDuplicatesOtherUsers: 1, details: { ...details, issuer_email: "x@gmail.com" } }).findings.filter((x) => !x.passed)) {
      expect(f.evidence.length).toBeGreaterThan(5);
      expect(f.recommendation.length).toBeGreaterThan(3);
    }
  });
});

describe("text similarity", () => {
  it("scores identical text as 1 and unrelated text near 0", () => {
    const a = shingles("This letter confirms your offer of employment as Data Analyst at Northwind");
    expect(jaccard(a, a)).toBe(1);
    expect(jaccard(a, shingles("Completely different words about the weather in the hills today"))).toBe(0);
  });
});

describe("upload validation", () => {
  it("accepts a PDF under 10 MB", () => expect(validateUploadFile({ name: "a.pdf", type: "application/pdf", size: 1000 })).toBeNull());
  it("rejects other file types", () => expect(validateUploadFile({ name: "a.docx", type: "application/msword", size: 1000 })).toMatch(/Only PDF/));
  it("rejects files over 10 MB", () => expect(validateUploadFile({ name: "a.pdf", type: "application/pdf", size: 11 * 1024 * 1024 })).toMatch(/10 MB/));
  it("detects real file type from bytes", () => {
    expect(sniffMime(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBe("application/pdf");
    expect(sniffMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("image/png");
    expect(sniffMime(new Uint8Array([0x4d, 0x5a, 0, 0]))).toBeNull();
  });
  it("rejects negative compensation", () => {
    const empty = Object.fromEntries(Object.keys(offerDetailsSchema.shape).map((k) => [k, null]));
    expect(offerDetailsSchema.safeParse({ ...empty, annual_ctc: -5 }).success).toBe(false);
  });
});
