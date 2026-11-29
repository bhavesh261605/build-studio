import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { CATEGORY_LABELS } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, Panel, Stat, ListSkeleton, formatDate, errorMessage } from "@/components/app/page";
import { Pill, caseTone } from "@/components/app/status-badge";
import { AuditTable } from "@/components/app/audit-table";

export const Route = createFileRoute("/_authenticated/admin")({
  // UI guard only; every moderator action is re-checked in the database.
  beforeLoad: ({ context }) => { if (!context.me?.roles.includes("moderator")) throw redirect({ to: "/dashboard" }); },
  head: () => ({ meta: [{ title: "Moderation — OfferTrust" }, { name: "description", content: "Moderator workspace." }, { property: "og:title", content: "Moderation — OfferTrust" }, { property: "og:description", content: "Moderator workspace." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Admin,
});

function Admin() {
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const stats = useQuery({ queryKey: ["platform-stats"], queryFn: async () => (await supabase.rpc("platform_stats")).data as Record<string, number> | null });
  const companyReqs = useQuery({ queryKey: ["admin-cvr"], queryFn: async () => (await supabase.from("company_verification_requests").select("*, companies(name, domain, registration_number, status)").order("created_at", { ascending: false }).limit(50)).data ?? [] });
  const companies = useQuery({ queryKey: ["admin-companies"], queryFn: async () => (await supabase.from("companies").select("id, name, domain, status, is_demo").in("status", ["verified", "suspended"]).order("name")).data ?? [] });
  const cases = useQuery({ queryKey: ["admin-cases"], queryFn: async () => (await supabase.from("fraud_reports").select("id, case_id, category, status, entity_identifier, created_at").order("created_at", { ascending: false }).limit(100)).data ?? [] });
  const appeals = useQuery({ queryKey: ["admin-appeals"], queryFn: async () => (await supabase.from("fraud_appeals").select("*, fraud_registry(case_id, entity_identifier, finding_summary)").order("created_at", { ascending: false }).limit(50)).data ?? [] });

  const note = (id: string) => notes[id] ?? "";
  const run = async (p: PromiseLike<{ error: unknown }>, ok: string, keys: string[]) => {
    const { error } = await p;
    if (error) { toast.error(errorMessage(error)); return; }
    toast.success(ok); keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] })); qc.invalidateQueries({ queryKey: ["platform-stats"] });
  };
  const s = stats.data;

  return (
    <>
      <PageHeader title="Moderation" crumbs={[{ label: "Moderation" }]} description="Review companies, investigate cases and decide appeals. Decisions require a written reason." />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6">
        <Stat label="Users" value={s?.["users"]} /><Stat label="Verified companies" value={s?.["verified_companies"]} hint={s ? `of ${s["companies"]}` : undefined} />
        <Stat label="Offers" value={s?.["offers"]} hint={s ? `${s["verified_offers"]} verified · ${s["flagged_offers"]} flagged` : undefined} />
        <Stat label="Duplicate fingerprints" value={s?.["duplicate_hashes"]} /><Stat label="Open cases" value={s?.["pending_investigations"]} hint={s ? `${s["substantiated"]} substantiated` : undefined} />
        <Stat label="Appeals pending" value={s?.["appeals_pending"]} />
      </div>
      <Tabs defaultValue="cases">
        <TabsList className="flex-wrap">
          <TabsTrigger value="cases">Fraud cases</TabsTrigger>
          <TabsTrigger value="companies">Company reviews {s?.["pending_company_reviews"] ? `(${s["pending_company_reviews"]})` : ""}</TabsTrigger>
          <TabsTrigger value="appeals">Appeals</TabsTrigger>
          <TabsTrigger value="audit">Audit log</TabsTrigger>
        </TabsList>

        <TabsContent value="cases" className="mt-4">
          <Panel>
            {cases.isLoading ? <ListSkeleton /> : (
              <ul className="divide-y">
                {(cases.data ?? []).map((c) => (
                  <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
                    <div className="min-w-0"><Link to="/reports/$id" params={{ id: c.id }} className="font-mono text-sm font-medium hover:underline">{c.case_id}</Link><p className="truncate text-xs text-muted-foreground">{CATEGORY_LABELS[c.category]} · {c.entity_identifier} · {formatDate(c.created_at)}</p></div>
                    <Pill tone={caseTone(c.status)}>{c.status.replace(/_/g, " ")}</Pill>
                  </li>
                ))}
                {!cases.data?.length && <li className="py-6 text-center text-sm text-muted-foreground">No cases.</li>}
              </ul>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="companies" className="mt-4 space-y-6">
          <Panel title="Verification requests">
            <ul className="divide-y">
              {(companyReqs.data ?? []).map((r) => (
                <li key={r.id} className="py-4 text-sm">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                    <div className="min-w-0"><p className="font-medium">{r.companies?.name} <span className="text-muted-foreground">· {r.companies?.domain}</span></p><p className="text-muted-foreground">Reg. {r.companies?.registration_number || "—"} · {r.evidence_note}</p><p className="text-xs text-muted-foreground">{formatDate(r.created_at)}</p></div>
                    <Pill tone={r.status === "approved" ? "success" : r.status === "rejected" ? "danger" : "warning"}>{r.status}</Pill>
                  </div>
                  {r.status === "pending" && (
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <Input aria-label="Decision note" placeholder="Decision note (required)" value={note(r.id)} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
                      <Button size="sm" onClick={() => run(supabase.rpc("review_company", { _request_id: r.id, _approve: true, _note: note(r.id) }), "Company verified", ["admin-cvr", "admin-companies"])}>Verify</Button>
                      <Button size="sm" variant="outline" onClick={() => run(supabase.rpc("review_company", { _request_id: r.id, _approve: false, _note: note(r.id) }), "Company rejected", ["admin-cvr"])}>Reject</Button>
                    </div>
                  )}
                  {r.decision_note && <p className="mt-1 text-xs text-muted-foreground">Decision: {r.decision_note}</p>}
                </li>
              ))}
              {!companyReqs.data?.length && <li className="py-6 text-center text-sm text-muted-foreground">No requests.</li>}
            </ul>
          </Panel>
          <Panel title="Suspend or reinstate verified companies">
            <ul className="divide-y text-sm">
              {(companies.data ?? []).map((c) => (
                <li key={c.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                  <span className="min-w-0 flex-1 truncate font-medium">{c.name} <Pill tone={c.status === "verified" ? "success" : "danger"}>{c.status}</Pill></span>
                  <Input aria-label={`Reason for ${c.name}`} placeholder="Reason" className="sm:w-56" value={note(c.id)} onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })} />
                  <Button size="sm" variant="outline" onClick={() => run(supabase.rpc("set_company_suspension", { _company_id: c.id, _suspend: c.status === "verified", _note: note(c.id) }), "Updated", ["admin-companies"])}>{c.status === "verified" ? "Suspend" : "Reinstate"}</Button>
                </li>
              ))}
            </ul>
          </Panel>
        </TabsContent>

        <TabsContent value="appeals" className="mt-4">
          <Panel>
            <ul className="divide-y">
              {(appeals.data ?? []).map((a) => (
                <li key={a.id} className="py-4 text-sm">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                    <div className="min-w-0"><p className="font-medium"><span className="font-mono">{a.fraud_registry?.case_id}</span> · {a.fraud_registry?.entity_identifier}</p><p className="text-muted-foreground">Finding: {a.fraud_registry?.finding_summary}</p><p className="mt-1">Appeal: {a.reason}</p></div>
                    <Pill tone={a.status === "pending" ? "warning" : "neutral"}>{a.status}</Pill>
                  </div>
                  {a.status === "pending" && (
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <Input aria-label="Decision note" placeholder="Decision note (required)" value={note(a.id)} onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })} />
                      <Button size="sm" variant="outline" onClick={() => run(supabase.rpc("decide_appeal", { _appeal_id: a.id, _overturn: false, _note: note(a.id) }), "Finding upheld", ["admin-appeals"])}>Uphold finding</Button>
                      <Button size="sm" onClick={() => run(supabase.rpc("decide_appeal", { _appeal_id: a.id, _overturn: true, _note: note(a.id) }), "Finding withdrawn", ["admin-appeals"])}>Overturn</Button>
                    </div>
                  )}
                </li>
              ))}
              {!appeals.data?.length && <li className="py-6 text-center text-sm text-muted-foreground">No appeals.</li>}
            </ul>
          </Panel>
        </TabsContent>

        <TabsContent value="audit" className="mt-4"><Panel><AuditTable scope="all" /></Panel></TabsContent>
      </Tabs>
    </>
  );
}
