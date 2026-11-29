import { z } from "zod";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ALLOWED_MIME = ["application/pdf", "image/jpeg", "image/png"] as const;
export type AllowedMime = (typeof ALLOWED_MIME)[number];

export function validateUploadFile(file: { name: string; type: string; size: number }): string | null {
  if (!(ALLOWED_MIME as readonly string[]).includes(file.type)) return "Only PDF, JPG and PNG files are accepted.";
  if (file.size <= 0) return "The file is empty.";
  if (file.size > MAX_UPLOAD_BYTES) return "The file is larger than 10 MB.";
  return null;
}

/** Checks magic bytes so a renamed file cannot pass as a PDF or image. */
export function sniffMime(bytes: Uint8Array): AllowedMime | null {
  const b = (i: number) => bytes[i] ?? -1;
  if (b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46) return "application/pdf";
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "image/jpeg";
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return "image/png";
  return null;
}

export const SHARE_FIELDS = [
  ["total_ctc", "Total CTC"], ["fixed", "Fixed compensation"], ["variable", "Variable compensation"],
  ["joining_bonus", "Joining bonus"], ["annual_bonus", "Annual bonus"], ["job_title", "Job title"],
  ["company", "Company"], ["location", "Employment location"], ["verification_status", "Verification status"],
] as const;
export type ShareField = (typeof SHARE_FIELDS)[number][0];
export const shareFieldEnum = z.enum(SHARE_FIELDS.map((f) => f[0]) as [ShareField, ...ShareField[]]);

const money = z.number().nonnegative().max(1e12).nullable();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();
const text = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v)).nullable();

export const offerDetailsSchema = z.object({
  candidate_name: text(120), company_name: text(160), designation: text(120), department: text(120), location: text(120),
  annual_ctc: money, fixed_compensation: money, variable_compensation: money, joining_bonus: money, annual_bonus: money,
  joining_date: date, issue_date: date, authorized_signatory: text(120), offer_reference: text(80),
  issuer_email: z.string().trim().email().max(200).nullable().or(z.literal("").transform(() => null)),
});
export type OfferDetailsInput = z.infer<typeof offerDetailsSchema>;

export const fraudReportSchema = z.object({
  category: z.enum(["fake_offer", "impersonated_recruiter", "fake_company", "manipulated_salary", "duplicate_document", "fraudulent_communication", "brand_misuse"]),
  entity_type: z.enum(["company", "recruiter", "document", "domain", "email"]),
  entity_identifier: z.string().trim().min(2).max(200),
  description: z.string().trim().min(20, "Describe what happened in at least 20 characters.").max(4000),
});

export const CATEGORY_LABELS: Record<string, string> = {
  fake_offer: "Fake offer letter", impersonated_recruiter: "Impersonated recruiter", fake_company: "Fake company identity",
  manipulated_salary: "Manipulated salary figures", duplicate_document: "Duplicate or reused document",
  fraudulent_communication: "Fraudulent recruitment communication", brand_misuse: "Unauthorised use of company branding",
};
