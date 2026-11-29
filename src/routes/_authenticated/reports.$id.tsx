import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CATEGORY_LABELS } from "@/lib/validation";
import { uploadEvidence } from "@/lib/evidence";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel, ListSkeleton, formatDate, errorMessage } from "@/components/app/page";
import { Pill, caseTone } from "@/components/app/status-badge";
import { ModerateCase } from "@/components/app/moderate-case";

export const Route = createFileRoute("/_authenticated/reports/$id")({
  head: () => ({ meta: [{ title: "Fraud case — OfferTrust" }, { name: "description", content: "Fraud case details and timeline." }, { property: "og:title", content: "Fraud case — OfferTrust" }, { property: "og:description", content: "Fraud case details and timeline." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: CaseDetail,
});

function CaseDetail() {
  const { id } = Route.useParams();
  const { me } = Route.useRouteContext();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["case", id],
    queryFn: async () => {
      const [r, ev, inv] = await Promise.all([
        supabase.from("fraud_reports").select("*, companies(name)").eq("id", id).maybeSingle(),
        supabase.from("fraud_evidence").select("*").eq("report_id", id).order("created_at"),
        supabase.from("fraud_investigations").select("*").eq("report_id", id).order("created_at"),
      ]);
      if (!r.data) throw new Error("not found");
      return { report: r.data, evidence: ev.data ?? [], timeline: inv.data ?? [] };
    },
  });
  if (q.isLoading) return <ListSkeleton rows={5} />;
  if (!q.data) return <p role="alert" className="text-sm text-destructive">This case could not be found or you don't have access to it.</p>;
  const { report, evidence, timeline } = q.data;
  const isReporter = report.reporter_id === me?.id;
  const isMod = me?.roles.includes("moderator") ?? false;

  const open = async (path: string) => {
    const { data, error } = await supabase.storage.from("fraud-evidence").createSignedUrl(path, 60);
    if (error || !data) toast.error("Could not open evidence."); else window.open(data.signedUrl, "_blank", "noopener");
  };
  const add = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file || !me) return;
    setBusy(true);
    try { await uploadEvidence(me.id, id, file); toast.success("Evidence added"); qc.invalidateQueries({ queryKey: ["case", id] }); if (fileRef.current) fileRef.current.value = ""; }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title={`Case ${report.case_id}`} crumbs={[{ label: isMod && !isReporter ? "Moderation" : "Fraud reports", to: isMod && !isReporter ? "/admin" : "/reports" }, { label: report.case_id }]}
        actions={<Pill tone={caseTone(report.status)}>{report.status.replace(/_/g, " ")}</Pill>} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Panel title="Report">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-muted-foreground">Category</dt><dd>{CATEGORY_LABELS[report.category]}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Reported {report.entity_type}</dt><dd className="break-all">{report.entity_identifier}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Related company</dt><dd>{report.companies?.name ?? "—"}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Submitted</dt><dd>{formatDate(report.created_at)}</dd></div>
            </dl>
            <p className="mt-4 whitespace-pre-wrap text-sm">{report.description}</p>
          </Panel>
          <Panel title="Investigation timeline">
            <ol className="space-y-3 border-l pl-4 text-sm">
              <li><p className="font-medium">Submitted</p><p className="text-xs text-muted-foreground">{formatDate(report.created_at)}</p></li>
              {timeline.map((t) => (
                <li key={t.id}><p className="font-medium capitalize">{t.to_status.replace(/_/g, " ")}</p><p className="text-muted-foreground">{t.note}</p><p className="text-xs text-muted-foreground">{formatDate(t.created_at)}</p></li>
              ))}
            </ol>
          </Panel>
          {isMod && <ModerateCase reportId={id} current={report.status} hasEvidence={evidence.length > 0} onDone={() => qc.invalidateQueries({ queryKey: ["case", id] })} />}
        </div>
        <Panel title="Evidence" description="Private to the reporter and moderators.">
          {!evidence.length ? <p className="text-sm text-muted-foreground">No evidence attached.</p> : (
            <ul className="divide-y text-sm">
              {evidence.map((e) => (
                <li key={e.id} className="py-2"><button className="flex items-center gap-2 text-left hover:underline" onClick={() => open(e.storage_path)}><FileText className="size-4 shrink-0" aria-hidden="true" />{e.file_name}</button><p className="text-xs text-muted-foreground">{formatDate(e.created_at)}</p></li>
              ))}
            </ul>
          )}
          {isReporter && (
            <div className="mt-4 space-y-2 border-t pt-4">
              <label htmlFor="more-ev" className="text-sm font-medium">Add evidence</label>
              <input id="more-ev" ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png" className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-secondary file:px-3 file:py-1.5 file:text-sm" />
              <Button size="sm" onClick={add} disabled={busy}>{busy ? "Uploading…" : "Upload"}</Button>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
