import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import {
  AI_REVIEW_HOURLY_LIMIT,
  FRAUD_AI_MODEL,
  MAX_AI_EVIDENCE_FILES,
  assertEvidenceBudget,
  assertModerator,
} from "@/lib/fraud-ai";
import { sniffMime } from "@/lib/validation";

export const generateFraudCaseReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ reportId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertModerator(async () => {
      const { data: allowed, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "moderator" });
      return error ? null : allowed;
    });

    const { data: report, error: reportError } = await context.supabase.from("fraud_reports")
      .select("id, case_id, category, entity_type, entity_identifier, description").eq("id", data.reportId).maybeSingle();
    if (reportError || !report) throw new Error("Case not found.");
    const { data: evidence, error: evidenceError } = await context.supabase.from("fraud_evidence")
      .select("id, file_name, storage_path, note, created_at").eq("report_id", report.id).order("created_at").limit(MAX_AI_EVIDENCE_FILES + 1);
    if (evidenceError) throw new Error("Could not load the case evidence.");
    assertEvidenceBudget(evidence?.map(() => 1) ?? []);

    const { audit, recentActionCount, sha256Hex } = await import("@/lib/offers.server");
    if ((await recentActionCount(context.userId, "fraud.ai_review_requested", 60)) >= AI_REVIEW_HOURLY_LIMIT) {
      return { ok: false as const, reason: `AI review limit reached (${AI_REVIEW_HOURLY_LIMIT} per hour).` };
    }
    await audit(context.userId, "fraud.ai_review_requested", "fraud_report", report.id, { evidence_count: evidence?.length ?? 0 });

    const files = [];
    for (const [index, item] of (evidence ?? []).entries()) {
      const { data: blob, error } = await context.supabase.storage.from("fraud-evidence").download(item.storage_path);
      if (error || !blob) return { ok: false as const, reason: `Could not read ${item.file_name}.` };
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const mime = sniffMime(bytes);
      if (!mime) return { ok: false as const, reason: `${item.file_name} is not a valid PDF, JPG or PNG file.` };
      files.push({
        snapshot: {
          source_key: `E${index + 1}`,
          evidence_id: item.id,
          file_name: item.file_name,
          sha256: await sha256Hex(bytes),
          mime,
          size_bytes: bytes.length,
        },
        note: item.note,
        bytes,
        mime,
      });
    }
    try {
      assertEvidenceBudget(files.map((file) => file.snapshot.size_bytes));
    } catch (error) {
      return { ok: false as const, reason: error instanceof Error ? error.message : "Evidence is too large to analyze." };
    }

    const { analyzeFraudEvidence } = await import("@/lib/fraud-ai.server");
    const outcome = await analyzeFraudEvidence({
      caseId: report.case_id,
      category: report.category,
      entityType: report.entity_type,
      entityIdentifier: report.entity_identifier,
      description: report.description,
      evidence: files,
    });
    if (!outcome.ok) return outcome;

    const resultJson: Json = JSON.parse(JSON.stringify(outcome.result));
    const snapshotJson: Json = JSON.parse(JSON.stringify(files.map((file) => file.snapshot)));
    const { data: reviewId, error: storeError } = await context.supabase.rpc("store_fraud_ai_review", {
      _report_id: report.id,
      _model: FRAUD_AI_MODEL,
      _result: resultJson,
      _evidence_snapshot: snapshotJson,
    });
    if (storeError || !reviewId) return { ok: false as const, reason: "The review was generated but could not be saved. Please try again." };
    return { ok: true as const, id: reviewId };
  });
