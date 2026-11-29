import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { evaluateOffer, jaccard, type OfferDetails } from "@/lib/verification/rules";
import type { Json } from "@/integrations/supabase/types";

export async function audit(actor: string | null, action: string, resourceType: string, resourceId: string | null, metadata: Record<string, Json> = {}) {
  await supabaseAdmin.rpc("write_audit", { _actor: actor as string, _action: action, _rtype: resourceType, _rid: resourceId as string, _meta: metadata });
}

export async function notify(user: string, title: string, body: string, link: string) {
  await supabaseAdmin.rpc("notify", { _user: user, _title: title, _body: body, _link: link });
}

export async function recentActionCount(actor: string, action: string, minutes: number): Promise<number> {
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const { count } = await supabaseAdmin.from("audit_logs").select("id", { count: "exact", head: true })
    .eq("actor_id", actor).eq("action", action).gte("created_at", since);
  return count ?? 0;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Re-runs every rule for a document using trusted server-side data, and stores the explainable result. */
export async function evaluateAndStore(documentId: string, actor: string | null) {
  const { data: doc, error } = await supabaseAdmin.from("offer_documents").select("*").eq("id", documentId).single();
  if (error || !doc) throw new Error("Document not found");

  const [{ data: details }, { data: fp }, dupes] = await Promise.all([
    supabaseAdmin.from("extracted_offer_details").select("*").eq("document_id", documentId).maybeSingle(),
    supabaseAdmin.from("document_fingerprints").select("text_shingles").eq("document_id", documentId).maybeSingle(),
    supabaseAdmin.from("offer_documents").select("id, candidate_id").eq("sha256", doc.sha256).neq("id", documentId),
  ]);
  const others = dupes.data ?? [];
  const exactOther = new Set(others.filter((o) => o.candidate_id !== doc.candidate_id).map((o) => o.candidate_id)).size;
  const exactSame = others.filter((o) => o.candidate_id === doc.candidate_id).length;

  // Similarity: compare against other candidates' documents naming the same company (bounded).
  let maxSim = 0;
  const myShingles = fp?.text_shingles ?? [];
  if (myShingles.length > 0 && details?.company_name) {
    const { data: peers } = await supabaseAdmin.from("extracted_offer_details")
      .select("document_id, offer_documents!inner(candidate_id)")
      .ilike("company_name", details.company_name).neq("document_id", documentId).limit(200);
    const peerIds = (peers ?? []).filter((p) => p.offer_documents.candidate_id !== doc.candidate_id).map((p) => p.document_id);
    if (peerIds.length) {
      const { data: peerFps } = await supabaseAdmin.from("document_fingerprints").select("text_shingles").in("document_id", peerIds);
      for (const p of peerFps ?? []) maxSim = Math.max(maxSim, jaccard(myShingles, p.text_shingles));
    }
  }

  let company = null as null | { name: string; domain: string; status: "pending" | "verified" | "rejected" | "suspended"; hasOfferRecords: boolean };
  let record = null as null | { candidate_name: string; designation: string; annual_ctc: number; issue_date: string | null };
  if (doc.company_id) {
    const [{ data: c }, { count }] = await Promise.all([
      supabaseAdmin.from("companies").select("name, domain, status").eq("id", doc.company_id).single(),
      supabaseAdmin.from("company_offer_records").select("id", { count: "exact", head: true }).eq("company_id", doc.company_id),
    ]);
    if (c) company = { ...c, hasOfferRecords: (count ?? 0) > 0 };
    if (details?.offer_reference) {
      const { data: r } = await supabaseAdmin.from("company_offer_records").select("candidate_name, designation, annual_ctc, issue_date")
        .eq("company_id", doc.company_id).ilike("offer_reference", details.offer_reference.trim()).maybeSingle();
      if (r) record = { ...r, annual_ctc: Number(r.annual_ctc) };
    }
  }
  const { data: decision } = await supabaseAdmin.from("verification_requests").select("status")
    .eq("document_id", documentId).in("status", ["confirmed", "disputed"]).order("decided_at", { ascending: false }).limit(1).maybeSingle();

  const toNum = (v: number | string | null) => (v === null ? null : Number(v));
  const d: OfferDetails | null = details ? {
    candidate_name: details.candidate_name, company_name: details.company_name, designation: details.designation,
    annual_ctc: toNum(details.annual_ctc), fixed_compensation: toNum(details.fixed_compensation),
    variable_compensation: toNum(details.variable_compensation), joining_bonus: toNum(details.joining_bonus),
    annual_bonus: toNum(details.annual_bonus), joining_date: details.joining_date, issue_date: details.issue_date,
    authorized_signatory: details.authorized_signatory, offer_reference: details.offer_reference, issuer_email: details.issuer_email,
  } : null;

  const result = evaluateOffer({
    details: d, exactDuplicatesOtherUsers: exactOther, exactDuplicatesSameUser: exactSame, maxSimilarityOtherUsers: maxSim,
    company, companyRecord: record, companyDecision: (decision?.status as "confirmed" | "disputed" | undefined) ?? null,
    today: new Date().toISOString().slice(0, 10),
  });

  const { data: res, error: resErr } = await supabaseAdmin.from("verification_results")
    .insert({ document_id: documentId, status: result.status, confidence: result.confidence, summary: result.summary }).select("id").single();
  if (resErr || !res) throw new Error("Could not store verification result");
  if (result.findings.length)
    await supabaseAdmin.from("verification_evidence").insert(result.findings.map((x) => ({ ...x, result_id: res.id })));
  await supabaseAdmin.from("offer_documents").update({ status: result.status, last_evaluated_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", documentId);
  await audit(actor, "verification.evaluated", "offer_document", documentId, { status: result.status, confidence: result.confidence });
  if (result.status !== doc.status && doc.candidate_id !== actor)
    await notify(doc.candidate_id, "Offer status changed", `Your offer is now ${result.status}.`, `/offers/${documentId}`);
  return result;
}
