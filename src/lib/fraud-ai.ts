import { z } from "zod";

export const FRAUD_AI_MODEL = "openai/gpt-6-astra" as const;
export const MAX_AI_EVIDENCE_FILES = 6;
export const MAX_AI_EVIDENCE_BYTES = 20 * 1024 * 1024;
export const AI_REVIEW_HOURLY_LIMIT = 5;

const sourceKey = z.string().regex(/^(REPORT|E[1-9]\d*)$/);
const boundedText = (min: number, max: number) => z.string().trim().min(min).max(max);

export const fraudAiResultSchema = z.object({
  summary: boundedText(20, 6000),
  evidence_summaries: z.array(z.object({
    source_key: sourceKey,
    summary: boundedText(1, 2500),
    key_details: z.array(boundedText(1, 400)).max(12),
  }).strict()).min(1).max(MAX_AI_EVIDENCE_FILES),
  inconsistencies: z.array(z.object({
    title: boundedText(1, 160),
    explanation: boundedText(1, 2000),
    severity: z.enum(["low", "medium", "high"]),
    source_keys: z.array(sourceKey).min(1).max(MAX_AI_EVIDENCE_FILES + 1),
  }).strict()).max(20),
  limitations: z.array(boundedText(1, 500)).max(10),
}).strict();

export const fraudEvidenceSnapshotSchema = z.array(z.object({
  source_key: sourceKey,
  evidence_id: z.string().uuid(),
  file_name: boundedText(1, 200),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  mime: z.enum(["application/pdf", "image/jpeg", "image/png"]),
  size_bytes: z.number().int().positive().max(MAX_AI_EVIDENCE_BYTES),
}).strict()).min(1).max(MAX_AI_EVIDENCE_FILES);

export type FraudAiResult = z.infer<typeof fraudAiResultSchema>;
export type FraudEvidenceSnapshot = z.infer<typeof fraudEvidenceSnapshotSchema>;

/** Rejects malformed output, missing files, duplicate summaries and invented citations. */
export function parseFraudAiResult(raw: string, expectedEvidenceKeys: string[]): FraudAiResult {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error("The AI service returned an unreadable review.");
  }
  const parsed = fraudAiResultSchema.safeParse(json);
  if (!parsed.success) throw new Error("The AI service returned an incomplete review.");
  const result = parsed.data;
  const actualKeys = result.evidence_summaries.map((item) => item.source_key);
  const expected = [...expectedEvidenceKeys].sort();
  if (new Set(actualKeys).size !== actualKeys.length || [...actualKeys].sort().join(",") !== expected.join(",")) {
    throw new Error("The AI review did not account for every evidence file.");
  }
  const allowedSources = new Set(["REPORT", ...expectedEvidenceKeys]);
  if (result.inconsistencies.some((item) => item.source_keys.some((key) => !allowedSources.has(key)))) {
    throw new Error("The AI review cited an unavailable source.");
  }
  return result;
}

export function assertEvidenceBudget(sizes: number[]) {
  if (sizes.length < 1) throw new Error("At least one evidence file is required for an AI review.");
  if (sizes.length > MAX_AI_EVIDENCE_FILES) throw new Error(`AI review supports up to ${MAX_AI_EVIDENCE_FILES} evidence files per case.`);
  if (sizes.some((size) => size <= 0)) throw new Error("An evidence file is empty or unreadable.");
  if (sizes.reduce((sum, size) => sum + size, 0) > MAX_AI_EVIDENCE_BYTES) {
    throw new Error("The combined evidence is too large for one AI review (20 MB maximum).");
  }
}

/** Server-side role decisions fail closed on a missing role or a role-check error. */
export async function assertModerator(checkRole: () => Promise<boolean | null>) {
  let allowed = false;
  try {
    allowed = (await checkRole()) === true;
  } catch {
    allowed = false;
  }
  if (!allowed) throw new Error("Only moderators can run AI evidence reviews.");
}
