import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Sparkles, Send, Trash2, RefreshCw, CheckCircle2, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { extractDocument, saveOfferDetails, getDocumentUrl, requestCompanyVerification, reevaluateDocument } from "@/lib/offers.functions";
import { offerDetailsSchema } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { PageHeader, Panel, ListSkeleton, formatDate, errorMessage } from "@/components/app/page";
import { OfferStatusBadge, Pill } from "@/components/app/status-badge";

export const Route = createFileRoute("/_authenticated/offers/$id")({
  head: () => ({ meta: [{ title: "Offer details — OfferTrust" }, { name: "description", content: "Verification report for an offer letter." }, { property: "og:title", content: "Offer details — OfferTrust" }, { property: "og:description", content: "Verification report for an offer letter." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: OfferDetail,
});

const FIELDS: { key: string; label: string; type: "text" | "number" | "date" | "email" }[] = [
  { key: "candidate_name", label: "Candidate name", type: "text" }, { key: "company_name", label: "Company name", type: "text" },
  { key: "designation", label: "Designation", type: "text" }, { key: "department", label: "Department", type: "text" },
  { key: "location", label: "Location", type: "text" }, { key: "offer_reference", label: "Offer reference", type: "text" },
  { key: "annual_ctc", label: "Annual CTC", type: "number" }, { key: "fixed_compensation", label: "Fixed compensation", type: "number" },
  { key: "variable_compensation", label: "Variable compensation", type: "number" }, { key: "joining_bonus", label: "Joining bonus", type: "number" },
  { key: "annual_bonus", label: "Annual bonus", type: "number" }, { key: "issue_date", label: "Offer issue date", type: "date" },
  { key: "joining_date", label: "Joining date", type: "date" }, { key: "authorized_signatory", label: "Authorised signatory", type: "text" },
  { key: "issuer_email", label: "Issuer email", type: "email" },
];

function OfferDetail() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const extract = useServerFn(extractDocument);
  const save = useServerFn(saveOfferDetails);
  const getUrl = useServerFn(getDocumentUrl);
  const reqVerify = useServerFn(requestCompanyVerification);
  const reeval = useServerFn(reevaluateDocument);

  const q = useQuery({
    queryKey: ["offer", id],
    queryFn: async () => {
      const [doc, details, result, vr, companies] = await Promise.all([
        supabase.from("offer_documents").select("*, companies(name, status, domain)").eq("id", id).maybeSingle(),
        supabase.from("extracted_offer_details").select("*").eq("document_id", id).maybeSingle(),
        supabase.from("verification_results").select("*, verification_evidence(*)").eq("document_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("verification_requests").select("id, status, created_at, decision_note, decided_at").eq("document_id", id).order("created_at", { ascending: false }),
        supabase.from("companies").select("id, name").eq("status", "verified").order("name"),
      ]);
      if (!doc.data) throw new Error("Offer not found");
      return { doc: doc.data, details: details.data, result: result.data, requests: vr.data ?? [], companies: companies.data ?? [] };
    },
  });

  const [form, setForm] = useState<Record<string, string>>({});
  const [companyId, setCompanyId] = useState("");
  const [formErr, setFormErr] = useState<string | null>(null);
  useEffect(() => {
    if (!q.data) return;
    const d = q.data.details as Record<string, unknown> | null;
    setForm(Object.fromEntries(FIELDS.map((f) => [f.key, d?.[f.key] == null ? "" : String(d[f.key])])));
    setCompanyId(q.data.doc.company_id ?? "");
  }, [q.data]);

  const refresh = () => { qc.invalidateQueries({ queryKey: ["offer", id] }); qc.invalidateQueries({ queryKey: ["offers"] }); qc.invalidateQueries({ queryKey: ["dash"] }); };
  const onErr = (e: unknown) => toast.error(errorMessage(e));

  const extractM = useMutation({ mutationFn: () => extract({ data: { documentId: id } }), onSuccess: (r) => { if (r.ok) toast.success("Details extracted — please review them"); else toast.error(r.reason); refresh(); }, onError: onErr });
  const saveM = useMutation({
    mutationFn: () => {
      const raw = Object.fromEntries(FIELDS.map((f) => [f.key, f.type === "number" ? (form[f.key] ? Number(form[f.key]) : null) : f.type === "date" ? (form[f.key] || null) : (form[f.key] ?? "")]));
      const p = offerDetailsSchema.safeParse(raw);
      if (!p.success) { const i = p.error.issues[0]; throw new Error(`${FIELDS.find((f) => f.key === i?.path[0])?.label ?? "Field"}: ${i?.message ?? "invalid"}`); }
      setFormErr(null);
      return save({ data: { documentId: id, companyId: companyId || null, details: p.data } });
    },
    onSuccess: (r) => { toast.success(`Saved. Status: ${r.status}`); refresh(); },
    onError: (e) => setFormErr(errorMessage(e)),
  });
  const verifyM = useMutation({ mutationFn: () => reqVerify({ data: { documentId: id } }), onSuccess: () => { toast.success("Confirmation requested from the company"); refresh(); }, onError: onErr });
  const reevalM = useMutation({ mutationFn: () => reeval({ data: { documentId: id } }), onSuccess: () => { toast.success("Checks re-run"); refresh(); }, onError: onErr });
  const download = async () => { try { const { url } = await getUrl({ data: { documentId: id } }); window.open(url, "_blank", "noopener"); } catch (e) { onErr(e); } };
  const remove = async () => {
    const doc = q.data?.doc; if (!doc) return;
    const { error } = await supabase.from("offer_documents").delete().eq("id", id);
    if (error) { onErr(error); return; }
    await supabase.storage.from("offer-documents").remove([doc.storage_path]);
    toast.success("Offer deleted"); qc.invalidateQueries({ queryKey: ["offers"] }); navigate({ to: "/offers" });
  };

  if (q.isLoading) return <ListSkeleton rows={6} />;
  if (q.error || !q.data) return <p role="alert" className="text-sm text-destructive">This offer could not be found or you don't have access to it.</p>;
  const { doc, details, result, requests, companies } = q.data;
  const findings = [...(result?.verification_evidence ?? [])].sort((a, b) => Number(a.passed) - Number(b.passed));
  const pendingReq = requests.some((r) => r.status === "pending");

  return (
    <>
      <PageHeader title={doc.file_name} crumbs={[{ label: "My offers", to: "/offers" }, { label: "Offer details" }]}
        description={`Uploaded ${formatDate(doc.created_at)} · ${(doc.size_bytes / 1024).toFixed(0)} KB`}
        actions={<>
          <Button variant="outline" size="sm" onClick={download}><Download className="size-4" />Download</Button>
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="outline" size="sm"><Trash2 className="size-4" />Delete</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader><AlertDialogTitle>Delete this offer?</AlertDialogTitle><AlertDialogDescription>The file, its details and its verification history will be removed. Any HR access based on it stops working.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={remove}>Delete offer</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>} />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Panel title="Verification result" actions={<Button variant="ghost" size="sm" onClick={() => reevalM.mutate()} disabled={reevalM.isPending}><RefreshCw className="size-4" />Re-run checks</Button>}>
            <div className="flex flex-wrap items-center gap-3">
              <OfferStatusBadge status={doc.status} className="text-sm" />
              {result && <span className="text-sm text-muted-foreground">Confidence {result.confidence}%</span>}
            </div>
            {result && <p className="mt-3 text-sm">{result.summary}</p>}
            <p className="mt-2 break-all font-mono text-xs text-muted-foreground">SHA-256 {doc.sha256}</p>
            <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Rule checks</h3>
            <ul className="mt-2 divide-y">
              {findings.map((f) => (
                <li key={f.id} className="flex gap-3 py-3">
                  {f.passed ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-label="Passed" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="Failed" />}
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">{f.rule_name} {!f.passed && <Pill tone={f.severity === "high" ? "danger" : f.severity === "medium" ? "warning" : "neutral"}>{f.severity} severity</Pill>}</p>
                    <p className="text-muted-foreground">{f.evidence}</p>
                    {!f.passed && <p className="mt-1 text-xs"><span className="font-medium">Next step:</span> {f.recommendation}</p>}
                    <p className="mt-1 font-mono text-[11px] text-muted-foreground">{f.rule_code} · {formatDate(f.created_at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Offer details" description={details ? `Source: ${details.source === "ocr" ? "read automatically — please review" : details.source === "ocr_corrected" ? "read automatically, corrected by you" : "entered by you"}` : "Not extracted yet"}
            actions={<Button variant="outline" size="sm" onClick={() => extractM.mutate()} disabled={extractM.isPending}><Sparkles className="size-4" />{extractM.isPending ? "Reading…" : "Read from document"}</Button>}>
            <form onSubmit={(e) => { e.preventDefault(); saveM.mutate(); }} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="d-company">Issuing company on OfferTrust</Label>
                <select id="d-company" value={companyId} onChange={(e) => setCompanyId(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="">Not listed</option>
                  {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {FIELDS.map((f) => (
                  <div key={f.key} className="space-y-1.5">
                    <Label htmlFor={`d-${f.key}`}>{f.label}</Label>
                    <Input id={`d-${f.key}`} type={f.type} inputMode={f.type === "number" ? "decimal" : undefined} min={f.type === "number" ? 0 : undefined}
                      value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                  </div>
                ))}
              </div>
              <div role="status" aria-live="polite">{formErr && <p className="rounded-md border border-destructive/30 bg-danger-soft px-3 py-2 text-sm text-destructive"><strong>Error: </strong>{formErr}</p>}</div>
              <Button type="submit" disabled={saveM.isPending}>{saveM.isPending ? "Saving…" : "Save and re-check"}</Button>
            </form>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Company confirmation" description="The strongest evidence: the issuer confirms it sent this offer.">
            {doc.companies ? (
              <p className="text-sm">Issuer: <span className="font-medium">{doc.companies.name}</span> <Pill tone={doc.companies.status === "verified" ? "success" : "warning"}>{doc.companies.status}</Pill></p>
            ) : <p className="text-sm text-muted-foreground">Select the issuing company in the details form first.</p>}
            <Button className="mt-4 w-full" onClick={() => verifyM.mutate()} disabled={!doc.companies || doc.companies.status !== "verified" || pendingReq || verifyM.isPending}>
              <Send className="size-4" />{pendingReq ? "Awaiting company response" : "Request confirmation"}
            </Button>
            {requests.length > 0 && (
              <ul className="mt-4 divide-y text-sm">
                {requests.map((r) => (
                  <li key={r.id} className="py-2">
                    <Pill tone={r.status === "confirmed" ? "success" : r.status === "disputed" ? "danger" : "warning"}>{r.status}</Pill>
                    <span className="ml-2 text-xs text-muted-foreground">{formatDate(r.decided_at ?? r.created_at)}</span>
                    {r.decision_note && <p className="mt-1 text-muted-foreground">“{r.decision_note}”</p>}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Something wrong?">
            <p className="text-sm text-muted-foreground">If you believe this offer is fraudulent, file a report with evidence. Moderators review every case before anything is published.</p>
            <Button asChild variant="outline" className="mt-3 w-full"><a href={`/reports?document=${id}`}>Report this offer</a></Button>
          </Panel>
        </div>
      </div>
    </>
  );
}
