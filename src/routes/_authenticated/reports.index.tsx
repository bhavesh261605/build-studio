import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Flag } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fraudReportSchema, CATEGORY_LABELS, validateUploadFile } from "@/lib/validation";
import { uploadEvidence } from "@/lib/evidence";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader, Panel, ListSkeleton, EmptyState, formatDate, errorMessage } from "@/components/app/page";
import { Pill, caseTone } from "@/components/app/status-badge";

export const Route = createFileRoute("/_authenticated/reports/")({
  validateSearch: (s: Record<string, unknown>): { document?: string } => (typeof s["document"] === "string" ? { document: s["document"] } : {}),
  head: () => ({ meta: [{ title: "Fraud reports — OfferTrust" }, { name: "description", content: "Report recruitment fraud with evidence." }, { property: "og:title", content: "Fraud reports — OfferTrust" }, { property: "og:description", content: "Report recruitment fraud with evidence." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Reports,
});

function Reports() {
  const { me } = Route.useRouteContext();
  const { document } = Route.useSearch();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [f, setF] = useState({ category: document ? "fake_offer" : "", entity_type: document ? "document" : "company", entity_identifier: "", description: "", company: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const companies = useQuery({ queryKey: ["companies-all"], queryFn: async () => (await supabase.from("companies").select("id, name").order("name")).data ?? [] });
  const list = useQuery({ queryKey: ["reports", me?.id], queryFn: async () => (await supabase.from("fraud_reports").select("id, case_id, category, status, entity_identifier, created_at").eq("reporter_id", me!.id).order("created_at", { ascending: false }).limit(50)).data ?? [] });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const p = fraudReportSchema.safeParse(f);
    if (!p.success) { setErr(p.error.issues[0]?.message ?? "Check the form."); return; }
    const file = fileRef.current?.files?.[0];
    if (file) { const v = validateUploadFile(file); if (v) { setErr(v); return; } }
    setBusy(true);
    try {
      const { data, error } = await supabase.from("fraud_reports").insert({ ...p.data, reporter_id: me!.id, related_document_id: document ?? null, related_company_id: f.company || null }).select("id, case_id").single();
      if (error || !data) throw new Error("Could not submit the report.");
      if (file) await uploadEvidence(me!.id, data.id, file);
      toast.success(`Report ${data.case_id} submitted`);
      qc.invalidateQueries({ queryKey: ["reports"] });
      navigate({ to: "/reports/$id", params: { id: data.id } });
    } catch (e2) { setErr(errorMessage(e2)); } finally { setBusy(false); }
  };

  const sel = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
  return (
    <>
      <PageHeader title="Fraud reports" crumbs={[{ label: "Fraud reports" }]} description="Reports are private to you and moderators. Nothing is published unless a moderator substantiates it with evidence." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Panel title="File a report">
          <form onSubmit={submit} className="space-y-4" noValidate>
            <div className="space-y-1.5"><Label htmlFor="cat">Category</Label>
              <select id="cat" className={sel} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
                <option value="">Choose a category</option>
                {Object.entries(CATEGORY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="et">What are you reporting?</Label>
                <select id="et" className={sel} value={f.entity_type} onChange={(e) => setF({ ...f, entity_type: e.target.value })}>
                  {["company", "recruiter", "document", "domain", "email"].map((x) => <option key={x} value={x}>{x}</option>)}
                </select></div>
              <div className="space-y-1.5"><Label htmlFor="ei">Name, email or domain</Label><Input id="ei" value={f.entity_identifier} onChange={(e) => setF({ ...f, entity_identifier: e.target.value })} /></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="rc">Related company on OfferTrust (optional)</Label>
              <select id="rc" className={sel} value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })}>
                <option value="">None</option>
                {(companies.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></div>
            <div className="space-y-1.5"><Label htmlFor="desc">What happened?</Label><Textarea id="desc" rows={5} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="ev">Evidence file (PDF, JPG, PNG)</Label>
              <input id="ev" ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png" className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-secondary file:px-3 file:py-1.5 file:text-sm" /></div>
            {document && <p className="text-xs text-muted-foreground">This report is linked to one of your uploaded offers.</p>}
            <div role="status" aria-live="polite">{err && <p className="rounded-md border border-destructive/30 bg-danger-soft px-3 py-2 text-sm text-destructive"><strong>Error: </strong>{err}</p>}</div>
            <Button type="submit" disabled={busy}>{busy ? "Submitting…" : "Submit report"}</Button>
          </form>
        </Panel>
        <Panel title="Your reports">
          {list.isLoading ? <ListSkeleton /> : !list.data?.length ? <EmptyState icon={Flag} title="No reports filed" body="Reports you file are tracked here with their case ID and status." /> : (
            <ul className="divide-y">
              {list.data.map((r) => (
                <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
                  <div className="min-w-0">
                    <Link to="/reports/$id" params={{ id: r.id }} className="font-mono text-sm font-medium hover:underline">{r.case_id}</Link>
                    <p className="truncate text-xs text-muted-foreground">{CATEGORY_LABELS[r.category]} · {r.entity_identifier} · {formatDate(r.created_at)}</p>
                  </div>
                  <Pill tone={caseTone(r.status)}>{r.status.replace(/_/g, " ")}</Pill>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
