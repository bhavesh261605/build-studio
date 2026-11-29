/**
 * Explainable, rules-based offer verification engine.
 * Pure functions only: no I/O, so every rule is unit-tested in src/test/.
 * AI/OCR output is an input here, never the authority.
 */

export type Severity = "low" | "medium" | "high";
export type OfferStatus = "pending" | "verified" | "flagged" | "rejected";

export interface OfferDetails {
  candidate_name: string | null;
  company_name: string | null;
  designation: string | null;
  annual_ctc: number | null;
  fixed_compensation: number | null;
  variable_compensation: number | null;
  joining_bonus: number | null;
  annual_bonus: number | null;
  joining_date: string | null;
  issue_date: string | null;
  authorized_signatory: string | null;
  offer_reference: string | null;
  issuer_email: string | null;
}

export interface CompanyInfo {
  name: string;
  domain: string;
  status: "pending" | "verified" | "rejected" | "suspended";
  hasOfferRecords: boolean;
}

export interface CompanyRecord {
  candidate_name: string;
  designation: string;
  annual_ctc: number;
  issue_date: string | null;
}

export interface EvaluationInput {
  details: OfferDetails | null;
  /** Other candidates who uploaded a byte-identical file. */
  exactDuplicatesOtherUsers: number;
  /** Earlier uploads of the same file by this candidate. */
  exactDuplicatesSameUser: number;
  /** Highest text similarity (0..1) with another candidate's document. */
  maxSimilarityOtherUsers: number;
  company: CompanyInfo | null;
  /** Official record matched by offer reference, if any. */
  companyRecord: CompanyRecord | null;
  /** Latest company decision on a verification request. */
  companyDecision: "confirmed" | "disputed" | null;
  today: string; // YYYY-MM-DD
}

export interface Finding {
  rule_code: string;
  rule_name: string;
  passed: boolean;
  severity: Severity;
  evidence: string;
  recommendation: string;
}

export interface EvaluationResult {
  status: OfferStatus;
  confidence: number;
  summary: string;
  findings: Finding[];
}

export const SIMILARITY_THRESHOLD = 0.85;

const norm = (s: string | null | undefined) =>
  (s ?? "").toLowerCase().replace(/\(demo[^)]*\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export function namesMatch(a: string | null, b: string | null): boolean {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  return x === y || x.includes(y) || y.includes(x);
}

export function emailDomain(email: string | null): string | null {
  if (!email) return null;
  const at = email.lastIndexOf("@");
  if (at < 0) return null;
  return email.slice(at + 1).trim().toLowerCase() || null;
}

export function domainMatches(emailDom: string, companyDomain: string): boolean {
  const c = companyDomain.toLowerCase();
  return emailDom === c || emailDom.endsWith("." + c);
}

/** Word 3-gram shingles for template-tolerant text similarity. */
export function shingles(text: string, size = 3): string[] {
  const words = text.toLowerCase().replace(/[^a-z0-9₹$.,]+/g, " ").split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + size <= words.length; i++) out.add(words.slice(i, i + size).join(" "));
  return [...out];
}

export function jaccard(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setB = new Set(b);
  let inter = 0;
  for (const s of new Set(a)) if (setB.has(s)) inter++;
  return inter / (new Set(a).size + setB.size - inter);
}

const fmt = (n: number) => n.toLocaleString("en-IN");

export function evaluateOffer(input: EvaluationInput): EvaluationResult {
  const f: Finding[] = [];
  const d = input.details;
  const add = (x: Finding) => f.push(x);

  // R1 exact duplicate across candidates
  add(
    input.exactDuplicatesOtherUsers > 0
      ? { rule_code: "DUP_HASH_CROSS_USER", rule_name: "Duplicate fingerprint across accounts", passed: false, severity: "high",
          evidence: `The SHA-256 fingerprint matches ${input.exactDuplicatesOtherUsers} document(s) uploaded by other accounts.`,
          recommendation: "Byte-identical files from different people are a strong sign of reuse. Ask the issuer to confirm the offer." }
      : { rule_code: "DUP_HASH_CROSS_USER", rule_name: "Duplicate fingerprint across accounts", passed: true, severity: "high",
          evidence: "No other account has uploaded a file with this fingerprint.", recommendation: "None." },
  );
  // R2 repeated upload by same user (informational)
  if (input.exactDuplicatesSameUser > 0)
    add({ rule_code: "DUP_HASH_SAME_USER", rule_name: "Repeated upload", passed: false, severity: "low",
      evidence: `You uploaded this exact file ${input.exactDuplicatesSameUser} time(s) before.`,
      recommendation: "Remove the extra copies to keep your records clean." });
  // R3 similarity (template) — medium, not fraud by itself
  if (input.maxSimilarityOtherUsers >= SIMILARITY_THRESHOLD && input.exactDuplicatesOtherUsers === 0)
    add({ rule_code: "TEXT_SIMILARITY", rule_name: "Highly similar text to another candidate's offer", passed: false, severity: "medium",
      evidence: `Text similarity of ${Math.round(input.maxSimilarityOtherUsers * 100)}% with another account's document.`,
      recommendation: "Companies often use templates, so this alone is not fraud. Compare names, amounts and references." });

  if (!d) {
    add({ rule_code: "DETAILS_MISSING", rule_name: "Offer details available", passed: false, severity: "medium",
      evidence: "No offer details have been extracted or entered yet.", recommendation: "Run extraction or enter the details from the letter." });
  } else {
    const required: [keyof OfferDetails, string][] = [
      ["candidate_name", "candidate name"], ["company_name", "company name"], ["designation", "designation"],
      ["annual_ctc", "annual CTC"], ["offer_reference", "offer reference"], ["issue_date", "issue date"],
    ];
    const missing = required.filter(([k]) => d[k] === null || d[k] === "").map(([, l]) => l);
    add({ rule_code: "REQUIRED_FIELDS", rule_name: "Required offer fields present", passed: missing.length === 0, severity: "medium",
      evidence: missing.length ? `Missing: ${missing.join(", ")}.` : "All key fields are present.",
      recommendation: missing.length ? "Review the letter and fill in the missing fields." : "None." });

    add({ rule_code: "SIGNATORY", rule_name: "Authorised signatory named", passed: !!d.authorized_signatory, severity: "low",
      evidence: d.authorized_signatory ? `Signed by ${d.authorized_signatory}.` : "No authorised signatory found on the letter.",
      recommendation: d.authorized_signatory ? "None." : "Genuine offers normally name a signatory. Ask the recruiter who issued it." });

    // Compensation arithmetic
    if (d.annual_ctc !== null && d.fixed_compensation !== null) {
      const parts = d.fixed_compensation + (d.variable_compensation ?? 0) + (d.annual_bonus ?? 0);
      const diff = Math.abs(parts - d.annual_ctc);
      const ok = d.fixed_compensation <= d.annual_ctc && diff <= Math.max(1, d.annual_ctc * 0.02);
      add({ rule_code: "COMP_CONSISTENCY", rule_name: "Compensation figures add up", passed: ok, severity: "high",
        evidence: ok ? `Components total ${fmt(parts)} against a CTC of ${fmt(d.annual_ctc)}.`
          : `Fixed + variable + bonus = ${fmt(parts)}, but the stated CTC is ${fmt(d.annual_ctc)}.`,
        recommendation: ok ? "None." : "Inconsistent salary figures are common in manipulated letters. Confirm the breakdown with the issuer." });
    }

    // Dates
    if (d.issue_date && d.joining_date) {
      const ok = d.joining_date >= d.issue_date;
      add({ rule_code: "DATE_ORDER", rule_name: "Joining date after issue date", passed: ok, severity: "high",
        evidence: ok ? `Issued ${d.issue_date}, joining ${d.joining_date}.` : `Joining date ${d.joining_date} is before the issue date ${d.issue_date}.`,
        recommendation: ok ? "None." : "Dates out of order suggest editing. Ask for a corrected letter." });
    }
    if (d.issue_date && d.issue_date > input.today)
      add({ rule_code: "DATE_FUTURE_ISSUE", rule_name: "Issue date not in the future", passed: false, severity: "medium",
        evidence: `Issue date ${d.issue_date} is after today.`, recommendation: "Check the date on the letter." });

    // Company & domain
    if (input.company) {
      add({ rule_code: "COMPANY_NAME", rule_name: "Company name matches the selected company", passed: namesMatch(d.company_name, input.company.name), severity: "medium",
        evidence: `Letter says "${d.company_name ?? "—"}", selected company is "${input.company.name}".`,
        recommendation: namesMatch(d.company_name, input.company.name) ? "None." : "Make sure you selected the right company." });
      add({ rule_code: "COMPANY_VERIFIED", rule_name: "Issuing company is verified on OfferTrust", passed: input.company.status === "verified", severity: input.company.status === "suspended" ? "high" : "low",
        evidence: `Company status: ${input.company.status}.`,
        recommendation: input.company.status === "verified" ? "None." : "The company's identity has not been confirmed by a moderator." });
      const dom = emailDomain(d.issuer_email);
      if (dom) {
        const ok = domainMatches(dom, input.company.domain);
        add({ rule_code: "ISSUER_DOMAIN", rule_name: "Issuer email uses the company's official domain", passed: ok, severity: "high",
          evidence: ok ? `Issuer domain ${dom} matches ${input.company.domain}.` : `Issuer domain ${dom} does not match the official domain ${input.company.domain}.`,
          recommendation: ok ? "None." : "Recruiters using personal or look-alike domains is a common fraud pattern." });
      }
      if (input.company.status === "verified" && input.company.hasOfferRecords && d.offer_reference && !input.companyRecord)
        add({ rule_code: "REFERENCE_UNKNOWN", rule_name: "Offer reference recognised by the company", passed: false, severity: "high",
          evidence: `Reference "${d.offer_reference}" is not in ${input.company.name}'s issued-offer records.`,
          recommendation: "Request confirmation from the company." });
    }

    // Official record comparison
    if (input.companyRecord) {
      const r = input.companyRecord;
      const mism: string[] = [];
      if (!namesMatch(d.candidate_name, r.candidate_name)) mism.push("candidate name");
      if (!namesMatch(d.designation, r.designation)) mism.push("designation");
      if (d.annual_ctc === null || Math.abs(d.annual_ctc - r.annual_ctc) > 1) mism.push(`CTC (record ${fmt(r.annual_ctc)})`);
      add({ rule_code: "RECORD_MATCH", rule_name: "Matches the company's official record", passed: mism.length === 0, severity: "high",
        evidence: mism.length ? `Differs from the official record in: ${mism.join(", ")}.` : "Name, designation and CTC match the issuer's record.",
        recommendation: mism.length ? "The letter differs from what the company issued. Treat it as suspicious." : "None." });
    }
  }

  if (input.companyDecision)
    add({ rule_code: "COMPANY_CONFIRMATION", rule_name: "Company confirmation", passed: input.companyDecision === "confirmed", severity: "high",
      evidence: input.companyDecision === "confirmed" ? "An authorised company account confirmed this offer." : "An authorised company account disputed this offer.",
      recommendation: input.companyDecision === "confirmed" ? "None." : "The issuer says this offer is not valid." });

  const failedHigh = f.filter((x) => !x.passed && x.severity === "high");
  const failedMed = f.filter((x) => !x.passed && x.severity === "medium");
  const recordOk = f.some((x) => x.rule_code === "RECORD_MATCH" && x.passed);
  const confirmed = input.companyDecision === "confirmed";
  const companyVerified = input.company?.status === "verified";

  let status: OfferStatus;
  let summary: string;
  if (input.companyDecision === "disputed") {
    status = "rejected";
    summary = "The issuing company disputed this offer.";
  } else if (failedHigh.length > 0) {
    status = "flagged";
    summary = `${failedHigh.length} serious inconsistency(ies) need investigation.`;
  } else if (companyVerified && (confirmed || recordOk) && failedMed.length === 0) {
    status = "verified";
    summary = confirmed ? "Confirmed by the verified issuing company." : "Matches the verified company's official record.";
  } else {
    status = "pending";
    summary = "Not enough independent evidence yet. Request confirmation from the issuing company.";
  }

  const passed = f.filter((x) => x.passed).length;
  const base = f.length ? Math.round((passed / f.length) * 100) : 0;
  const confidence = status === "verified" ? Math.max(base, 90) : status === "rejected" ? 0 : status === "flagged" ? Math.min(base, 40) : Math.min(base, 70);
  return { status, confidence, summary, findings: f };
}
