import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { offerDetailsSchema, MAX_UPLOAD_BYTES, sniffMime } from "@/lib/validation";

const uuid = z.string().uuid();

async function loadOwnedDoc(documentId: string, userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("offer_documents").select("*").eq("id", documentId).maybeSingle();
  if (!data || data.candidate_id !== userId) throw new Error("Document not found");
  return data;
}

/** Called after the browser uploads to the private bucket. Hashes and registers the file server-side. */
export const registerDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ path: z.string().min(10).max(300), fileName: z.string().trim().min(1).max(200), companyId: uuid.nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { audit, sha256Hex, evaluateAndStore, recentActionCount } = await import("@/lib/offers.server");
    const { userId } = context;
    if (!data.path.startsWith(`${userId}/`) || data.path.includes("..")) throw new Error("Invalid upload path");
    if ((await recentActionCount(userId, "document.uploaded", 60)) >= 20) throw new Error("Upload limit reached (20 per hour). Try again later.");

    const { data: blob, error } = await context.supabase.storage.from("offer-documents").download(data.path);
    if (error || !blob) throw new Error("Uploaded file not found");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const mime = sniffMime(bytes);
    if (!mime || bytes.length > MAX_UPLOAD_BYTES) {
      await supabaseAdmin.storage.from("offer-documents").remove([data.path]);
      throw new Error("The file is not a valid PDF, JPG or PNG, or is larger than 10 MB.");
    }
    const sha256 = await sha256Hex(bytes);
    const { data: doc, error: insErr } = await supabaseAdmin.from("offer_documents").insert({
      candidate_id: userId, storage_path: data.path, file_name: data.fileName, mime_type: mime, size_bytes: bytes.length, sha256, company_id: data.companyId,
    }).select("id").single();
    if (insErr || !doc) throw new Error("Could not register the document");
    await supabaseAdmin.from("document_fingerprints").insert({ document_id: doc.id, sha256 });
    await audit(userId, "document.uploaded", "offer_document", doc.id, { size: bytes.length, mime });
    await audit(userId, "document.fingerprinted", "offer_document", doc.id, { sha256_prefix: sha256.slice(0, 12) });
    await evaluateAndStore(doc.id, userId);
    return { id: doc.id, sha256 };
  });

export const extractDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ documentId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { audit, evaluateAndStore, recentActionCount } = await import("@/lib/offers.server");
    const { extractOfferFields } = await import("@/lib/extraction.server");
    const { shingles } = await import("@/lib/verification/rules");
    const doc = await loadOwnedDoc(data.documentId, context.userId);
    if ((await recentActionCount(context.userId, "document.extraction_requested", 60)) >= 10) return { ok: false as const, reason: "Extraction limit reached (10 per hour)." };
    await audit(context.userId, "document.extraction_requested", "offer_document", doc.id);
    await supabaseAdmin.from("offer_documents").update({ extraction_status: "processing" }).eq("id", doc.id);
    const { data: blob } = await supabaseAdmin.storage.from("offer-documents").download(doc.storage_path);
    if (!blob) return { ok: false as const, reason: "File not found." };
    const outcome = await extractOfferFields(new Uint8Array(await blob.arrayBuffer()), doc.mime_type, doc.file_name);
    if (!outcome.ok) {
      await supabaseAdmin.from("offer_documents").update({ extraction_status: "failed" }).eq("id", doc.id);
      return { ok: false as const, reason: outcome.reason };
    }
    const { full_text, ...fields } = outcome.fields;
    const parsed = offerDetailsSchema.safeParse({ ...fields, issuer_email: fields.issuer_email ?? "" });
    const clean = parsed.success ? parsed.data : { ...Object.fromEntries(Object.keys(fields).map((k) => [k, null])) };
    await supabaseAdmin.from("extracted_offer_details").upsert({ document_id: doc.id, ...clean, source: "ocr", raw_text: full_text.slice(0, 20000), updated_at: new Date().toISOString() });
    await supabaseAdmin.from("document_fingerprints").update({ text_shingles: shingles(full_text).slice(0, 2000) }).eq("document_id", doc.id);
    await supabaseAdmin.from("offer_documents").update({ extraction_status: "completed" }).eq("id", doc.id);
    await evaluateAndStore(doc.id, context.userId);
    return { ok: true as const, reason: null };
  });

export const saveOfferDetails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ documentId: uuid, companyId: uuid.nullable(), details: offerDetailsSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { audit, evaluateAndStore } = await import("@/lib/offers.server");
    const doc = await loadOwnedDoc(data.documentId, context.userId);
    const { data: existing } = await supabaseAdmin.from("extracted_offer_details").select("source").eq("document_id", doc.id).maybeSingle();
    const source = existing && existing.source !== "manual" ? "ocr_corrected" : "manual";
    await supabaseAdmin.from("extracted_offer_details").upsert({ document_id: doc.id, ...data.details, source, updated_at: new Date().toISOString() });
    await supabaseAdmin.from("offer_documents").update({ company_id: data.companyId }).eq("id", doc.id);
    await audit(context.userId, "document.details_updated", "offer_document", doc.id, { source });
    const r = await evaluateAndStore(doc.id, context.userId);
    return { status: r.status };
  });

export const reevaluateDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ documentId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const { evaluateAndStore } = await import("@/lib/offers.server");
    await loadOwnedDoc(data.documentId, context.userId);
    const r = await evaluateAndStore(data.documentId, context.userId);
    return { status: r.status };
  });

export const getDocumentUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ documentId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    // RLS on offer_documents and storage decides access; signed link lives 60 seconds.
    const { data: doc } = await context.supabase.from("offer_documents").select("storage_path").eq("id", data.documentId).maybeSingle();
    if (!doc) throw new Error("Document not found");
    const { data: signed, error } = await context.supabase.storage.from("offer-documents").createSignedUrl(doc.storage_path, 60);
    if (error || !signed) throw new Error("Could not create a download link");
    return { url: signed.signedUrl };
  });

export const requestCompanyVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ documentId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { audit, notify } = await import("@/lib/offers.server");
    const doc = await loadOwnedDoc(data.documentId, context.userId);
    if (!doc.company_id) throw new Error("Select the issuing company first");
    const { data: c } = await supabaseAdmin.from("companies").select("status").eq("id", doc.company_id).single();
    if (c?.status !== "verified") throw new Error("Only verified companies can confirm offers");
    const { data: vr, error } = await supabaseAdmin.from("verification_requests")
      .insert({ document_id: doc.id, company_id: doc.company_id, requested_by: context.userId }).select("id").single();
    if (error || !vr) throw new Error("A request to this company is already pending");
    const { data: admins } = await supabaseAdmin.from("company_members").select("user_id").eq("company_id", doc.company_id);
    await Promise.all((admins ?? []).map((a) => notify(a.user_id, "Offer verification requested", "A candidate asked you to confirm an offer.", "/company")));
    await audit(context.userId, "verification.requested", "verification_request", vr.id, {});
    return { id: vr.id };
  });

/** Company-side view of a verification request: only the fields needed to compare against their own record. */
export const listCompanyVerificationRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: reqs } = await context.supabase.from("verification_requests").select("id, document_id, company_id, status, created_at, decision_note")
      .order("created_at", { ascending: false }).limit(50);
    const { data: mine } = await context.supabase.from("company_members").select("company_id").eq("user_id", context.userId);
    const companyIds = new Set((mine ?? []).map((m) => m.company_id));
    const scoped = (reqs ?? []).filter((r) => companyIds.has(r.company_id));
    if (!scoped.length) return [];
    const { data: details } = await supabaseAdmin.from("extracted_offer_details")
      .select("document_id, candidate_name, designation, annual_ctc, offer_reference, issue_date").in("document_id", scoped.map((r) => r.document_id));
    const map = new Map((details ?? []).map((d) => [d.document_id, d]));
    return scoped.map((r) => ({ ...r, details: map.get(r.document_id) ?? null }));
  });

export const decideVerificationRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ requestId: uuid, confirm: z.boolean(), note: z.string().trim().min(5).max(1000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { audit, evaluateAndStore } = await import("@/lib/offers.server");
    const { data: vr } = await supabaseAdmin.from("verification_requests").select("*").eq("id", data.requestId).maybeSingle();
    if (!vr || vr.status !== "pending") throw new Error("Request not found");
    const { data: member } = await supabaseAdmin.from("company_members").select("id").eq("company_id", vr.company_id).eq("user_id", context.userId).eq("member_role", "admin").maybeSingle();
    if (!member) throw new Error("Only company administrators can confirm offers");
    await supabaseAdmin.from("verification_requests").update({
      status: data.confirm ? "confirmed" : "disputed", decided_by: context.userId, decision_note: data.note, decided_at: new Date().toISOString(),
    }).eq("id", vr.id);
    await audit(context.userId, data.confirm ? "verification.confirmed" : "verification.disputed", "verification_request", vr.id, {});
    const r = await evaluateAndStore(vr.document_id, context.userId);
    return { status: r.status };
  });
