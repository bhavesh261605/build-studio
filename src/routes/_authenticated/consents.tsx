import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Handshake, Eye } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SHARE_FIELDS } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { PageHeader, Panel, ListSkeleton, EmptyState, formatDate, formatMoney, errorMessage } from "@/components/app/page";
import { Pill } from "@/components/app/status-badge";

export const Route = createFileRoute("/_authenticated/consents")({
  head: () => ({ meta: [{ title: "Compensation sharing — OfferTrust" }, { name: "description", content: "Consent-based compensation sharing." }, { property: "og:title", content: "Compensation sharing — OfferTrust" }, { property: "og:description", content: "Consent-based compensation sharing." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Consents,
});

const label = (f: string) => SHARE_FIELDS.find((x) => x[0] === f)?.[1] ?? f;
const isActive = (p: { expires_at: string; revoked_at: string | null } | null | undefined) => !!p && !p.revoked_at && new Date(p.expires_at) > new Date();

function Consents() {
  const { me } = Route.useRouteContext();
  if (!me) return null;
  return (
    <>
      <PageHeader title="Compensation sharing" crumbs={[{ label: "Compensation sharing" }]}
        description="Salary details are shared only with explicit, field-level, time-limited consent. Every view is logged." />
      <div className="space-y-10">
        {me.roles.includes("hr") && <HrView userId={me.id} />}
        {me.roles.includes("candidate") && <CandidateView userId={me.id} />}
      </div>
    </>
  );
}

function DecideForm({ req, onDone }: { req: { id: string; requested_fields: string[] }; onDone: () => void }) {
  const [fields, setFields] = useState<string[]>(req.requested_fields);
  const [days, setDays] = useState(7);
  const [doc, setDoc] = useState("");
  const docs = useQuery({ queryKey: ["my-docs-min"], queryFn: async () => (await supabase.from("offer_documents").select("id, file_name, status").order("created_at", { ascending: false })).data ?? [] });
  const decide = useMutation({
    mutationFn: async (approve: boolean) => {
      const { error } = await supabase.rpc("decide_consent", { _request_id: req.id, _approve: approve, _fields: fields, _document_id: (doc || null) as string, _days: days });
      if (error) throw error;
      return approve;
    },
    onSuccess: (a) => { toast.success(a ? "Access granted" : "Request declined"); onDone(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <div className="mt-3 space-y-3 rounded-md border bg-muted/40 p-4">
      <fieldset>
        <legend className="text-sm font-medium">Fields to share</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {req.requested_fields.map((f) => (
            <label key={f} className="flex items-center gap-2 text-sm">
              <Checkbox checked={fields.includes(f)} onCheckedChange={(c) => setFields(c ? [...fields, f] : fields.filter((x) => x !== f))} />{label(f)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`doc-${req.id}`}>From which offer</Label>
          <select id={`doc-${req.id}`} value={doc} onChange={(e) => setDoc(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
            <option value="">Choose an offer</option>
            {(docs.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.file_name} ({d.status})</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`days-${req.id}`}>Access duration</Label>
          <select id={`days-${req.id}`} value={days} onChange={(e) => setDays(Number(e.target.value))} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
            {[1, 7, 30, 90].map((d) => <option key={d} value={d}>{d} day{d > 1 ? "s" : ""}</option>)}
          </select>
        </div>
      </div>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => decide.mutate(true)} disabled={decide.isPending || !fields.length || !doc}>Approve selected fields</Button>
        <Button size="sm" variant="outline" onClick={() => decide.mutate(false)} disabled={decide.isPending}>Decline</Button>
      </div>
    </div>
  );
}

function CandidateView({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["consents", "candidate", userId],
    queryFn: async () => {
      const [reqs, logs] = await Promise.all([
        supabase.from("consent_requests").select("*, companies(name, status), consent_permissions(granted_fields, expires_at, revoked_at)").eq("candidate_id", userId).order("created_at", { ascending: false }).limit(50),
        supabase.from("compensation_access_logs").select("*, consent_requests(companies(name))").eq("candidate_id", userId).order("accessed_at", { ascending: false }).limit(25),
      ]);
      return { reqs: reqs.data ?? [], logs: logs.data ?? [] };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["consents"] });
  const revoke = async (id: string) => {
    const { error } = await supabase.rpc("revoke_consent", { _request_id: id });
    if (error) toast.error(errorMessage(error)); else { toast.success("Access revoked"); refresh(); }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
      <Panel title="Requests and permissions">
        {q.isLoading ? <ListSkeleton /> : !q.data?.reqs.length ? <EmptyState icon={Handshake} title="No requests yet" body="When an HR professional asks to see your offer details, it appears here for your decision." /> : (
          <ul className="divide-y">
            {q.data.reqs.map((r) => {
              const p = r.consent_permissions;
              const active = r.status === "approved" && isActive(p);
              const shownStatus = r.status === "approved" && !active ? "expired" : r.status;
              return (
                <li key={r.id} className="py-4">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{r.companies?.name} <span className="text-xs text-muted-foreground">({r.companies?.status} company)</span></p>
                      <p className="text-sm text-muted-foreground">Purpose: {r.purpose}</p>
                      <p className="mt-1 text-xs text-muted-foreground">Requested: {r.requested_fields.map(label).join(", ")} · {formatDate(r.created_at)}</p>
                      {active && p && <p className="mt-1 text-xs">Shared: {p.granted_fields.map(label).join(", ")} · until {formatDate(p.expires_at)}</p>}
                    </div>
                    <Pill tone={active ? "success" : shownStatus === "pending" ? "warning" : "neutral"}>{shownStatus}</Pill>
                  </div>
                  {r.status === "pending" && (open === r.id ? <DecideForm req={r} onDone={() => { setOpen(null); refresh(); }} /> : <Button size="sm" className="mt-3" onClick={() => setOpen(r.id)}>Review request</Button>)}
                  {active && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild><Button size="sm" variant="outline" className="mt-3">Revoke access</Button></AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader><AlertDialogTitle>Revoke access?</AlertDialogTitle><AlertDialogDescription>{r.companies?.name} will no longer be able to view any shared fields, starting immediately.</AlertDialogDescription></AlertDialogHeader>
                        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => revoke(r.id)}>Revoke</AlertDialogAction></AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <Panel title="Who viewed your details" description="Every HR view is recorded.">
        {!q.data?.logs.length ? <p className="text-sm text-muted-foreground">No views yet.</p> : (
          <ul className="divide-y text-sm">
            {q.data.logs.map((l) => (
              <li key={l.id} className="py-2.5"><Eye className="mr-1.5 inline size-3.5 text-muted-foreground" aria-hidden="true" />{l.consent_requests?.companies?.name ?? "HR"} viewed {l.fields.map(label).join(", ")}<p className="text-xs text-muted-foreground">{formatDate(l.accessed_at)}</p></li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function SharedData({ requestId }: { requestId: string }) {
  const q = useQuery({
    queryKey: ["shared", requestId],
    retry: false,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_shared_compensation", { _request_id: requestId });
      if (error) throw error;
      return data as { fields: Record<string, string | number | null>; expires_at: string };
    },
  });
  if (q.isLoading) return <ListSkeleton rows={1} />;
  if (q.error) return <p role="alert" className="text-sm text-destructive">{errorMessage(q.error)}</p>;
  const f = q.data?.fields ?? {};
  return (
    <dl className="mt-3 grid gap-3 rounded-md border bg-muted/40 p-4 sm:grid-cols-3">
      {Object.entries(f).map(([k, v]) => (
        <div key={k}><dt className="text-xs text-muted-foreground">{label(k)}</dt><dd className="text-sm font-medium">{typeof v === "number" || (typeof v === "string" && /^\d+(\.\d+)?$/.test(v)) ? formatMoney(v) : (v ?? "—")}</dd></div>
      ))}
      <p className="text-xs text-muted-foreground sm:col-span-3">Access expires {formatDate(q.data?.expires_at)}. This view was logged.</p>
    </dl>
  );
}

function HrView({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [purpose, setPurpose] = useState("");
  const [fields, setFields] = useState<string[]>(["total_ctc", "job_title", "verification_status"]);
  const [viewing, setViewing] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["consents", "hr", userId],
    queryFn: async () => (await supabase.from("consent_requests").select("id, purpose, status, requested_fields, created_at, consent_permissions(granted_fields, expires_at, revoked_at)").eq("hr_user_id", userId).order("created_at", { ascending: false }).limit(50)).data ?? [],
  });
  const send = useMutation({
    mutationFn: async () => {
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new Error("Enter the candidate's email address.");
      const { error } = await supabase.rpc("request_compensation_access", { _candidate_email: email, _purpose: purpose, _fields: fields });
      if (error) throw error;
    },
    onSuccess: () => { setErr(null); setEmail(""); setPurpose(""); toast.success("If a candidate account exists for that email, they'll receive your request."); qc.invalidateQueries({ queryKey: ["consents"] }); },
    onError: (e) => setErr(errorMessage(e)),
  });
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.5fr]">
      <Panel title="Request compensation access" description="You must belong to a verified company.">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
          <div className="space-y-1.5"><Label htmlFor="c-email">Candidate email</Label><Input id="c-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="c-purpose">Purpose</Label><Textarea id="c-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="e.g. Verifying current compensation for the Senior Analyst role" /></div>
          <fieldset>
            <legend className="text-sm font-medium">Fields requested</legend>
            <div className="mt-2 grid gap-2">
              {SHARE_FIELDS.map(([k, l]) => (
                <label key={k} className="flex items-center gap-2 text-sm"><Checkbox checked={fields.includes(k)} onCheckedChange={(c) => setFields(c ? [...fields, k] : fields.filter((x) => x !== k))} />{l}</label>
              ))}
            </div>
          </fieldset>
          <div role="status" aria-live="polite">{err && <p className="rounded-md border border-destructive/30 bg-danger-soft px-3 py-2 text-sm text-destructive"><strong>Error: </strong>{err}</p>}</div>
          <Button type="submit" disabled={send.isPending || !fields.length}>Send request</Button>
        </form>
      </Panel>
      <Panel title="Your requests">
        {q.isLoading ? <ListSkeleton /> : !q.data?.length ? <EmptyState icon={Handshake} title="No requests sent" body="Requests you send to candidates appear here with their status." /> : (
          <ul className="divide-y">
            {q.data.map((r) => {
              const active = r.status === "approved" && isActive(r.consent_permissions);
              const shown = r.status === "approved" && !active ? "expired or revoked" : r.status;
              return (
                <li key={r.id} className="py-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                    <div className="min-w-0"><p className="truncate text-sm">{r.purpose}</p><p className="text-xs text-muted-foreground">{formatDate(r.created_at)}</p></div>
                    <Pill tone={active ? "success" : shown === "pending" ? "warning" : "neutral"}>{shown}</Pill>
                  </div>
                  {active && (viewing === r.id ? <SharedData requestId={r.id} /> : <Button size="sm" variant="outline" className="mt-2" onClick={() => setViewing(r.id)}><Eye className="size-4" />View shared details</Button>)}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
