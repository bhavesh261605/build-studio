import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ShieldAlert, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { PageHeader, Panel, ListSkeleton, EmptyState, formatDate, errorMessage } from "@/components/app/page";
import { Pill } from "@/components/app/status-badge";

export const Route = createFileRoute("/_authenticated/registry")({
  head: () => ({ meta: [{ title: "Fraud registry — OfferTrust" }, { name: "description", content: "Substantiated, evidence-backed fraud findings." }, { property: "og:title", content: "Fraud registry — OfferTrust" }, { property: "og:description", content: "Substantiated, evidence-backed fraud findings." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Registry,
});

function useDebounced<T>(v: T, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

function Appeal({ registryId }: { registryId: string }) {
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const submit = async () => {
    const { error } = await supabase.rpc("submit_appeal", { _registry_id: registryId, _reason: reason });
    if (error) { toast.error(errorMessage(error)); return; }
    toast.success("Appeal submitted for review"); setOpen(false); setReason(""); qc.invalidateQueries({ queryKey: ["registry"] });
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline">Appeal</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Appeal this finding</DialogTitle><DialogDescription>Explain why the finding is wrong. A moderator will review it and record a decision.</DialogDescription></DialogHeader>
        <label htmlFor="appeal-reason" className="sr-only">Reason</label>
        <Textarea id="appeal-reason" rows={5} value={reason} onChange={(e) => setReason(e.target.value)} />
        <DialogFooter><Button onClick={submit} disabled={reason.trim().length < 20}>Submit appeal</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Registry() {
  const [term, setTerm] = useState("");
  const q = useDebounced(term.trim());
  const list = useQuery({
    queryKey: ["registry", q],
    queryFn: async () => {
      let r = supabase.from("fraud_registry").select("id, case_id, entity_type, entity_identifier, finding_summary, investigation_date, decision_status, appeal_status, updated_at, evidence_refs").order("updated_at", { ascending: false }).limit(50);
      if (q) r = r.ilike("entity_identifier", `%${q.replace(/[%_]/g, "")}%`);
      return (await r).data ?? [];
    },
  });
  return (
    <>
      <PageHeader title="Fraud registry" crumbs={[{ label: "Fraud registry" }]} description="Only findings a moderator substantiated with evidence. Allegations under review are never listed here." />
      <Panel>
        <div className="relative mb-4 max-w-md">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" aria-hidden="true" />
          <Input aria-label="Search by company, domain, email or recruiter" placeholder="Search company, domain, email or recruiter" className="pl-9" value={term} onChange={(e) => setTerm(e.target.value)} />
        </div>
        {list.isLoading ? <ListSkeleton /> : !list.data?.length ? <EmptyState icon={ShieldAlert} title={q ? "No findings match" : "The registry is empty"} body={q ? "No substantiated finding for that search. This does not prove an entity is safe." : "Substantiated findings will appear here."} /> : (
          <ul className="divide-y">
            {list.data.map((r) => (
              <li key={r.id} className="py-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold"><span className="capitalize">{r.entity_type}</span>: <span className="break-all">{r.entity_identifier}</span></p>
                    <p className="mt-1 text-sm">{r.finding_summary}</p>
                    <p className="mt-1 text-xs text-muted-foreground"><span className="font-mono">{r.case_id}</span> · investigated {formatDate(r.investigation_date)} · {r.evidence_refs.length} evidence file(s) · updated {formatDate(r.updated_at)}</p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Pill tone={r.decision_status === "substantiated" ? "danger" : "neutral"}>{r.decision_status}</Pill>
                    {r.appeal_status !== "none" && <Pill tone="warning">appeal {r.appeal_status}</Pill>}
                    {r.appeal_status === "none" && <Appeal registryId={r.id} />}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
