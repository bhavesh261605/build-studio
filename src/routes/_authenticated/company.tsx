import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Building2, UserPlus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { listCompanyVerificationRequests, decideVerificationRequest } from "@/lib/offers.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader, Panel, ListSkeleton, EmptyState, formatDate, formatMoney, errorMessage } from "@/components/app/page";
import { Pill } from "@/components/app/status-badge";

export const Route = createFileRoute("/_authenticated/company")({
  head: () => ({ meta: [{ title: "Company — OfferTrust" }, { name: "description", content: "Manage your company identity, members and issued offers." }, { property: "og:title", content: "Company — OfferTrust" }, { property: "og:description", content: "Manage your company on OfferTrust." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: CompanyPage,
});

function Field({ id, label, ...p }: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label><Input id={id} {...p} /></div>;
}

function CompanyPage() {
  const { me } = Route.useRouteContext();
  const q = useQuery({
    queryKey: ["my-company", me?.id],
    queryFn: async () => (await supabase.from("company_members").select("member_role, companies(*)").eq("user_id", me!.id).limit(1).maybeSingle()).data,
  });
  if (!me) return null;
  return (
    <>
      <PageHeader title="Company" crumbs={[{ label: "Company" }]} description="Company identity must be verified by a moderator before you can confirm offers." />
      {q.isLoading ? <ListSkeleton /> : !q.data?.companies ? (
        me.roles.includes("company_admin") ? <RegisterCompany /> : <EmptyState icon={Building2} title="Not linked to a company" body="Ask your company administrator to add you using your account email." />
      ) : <CompanyWorkspace company={q.data.companies} isAdmin={q.data.member_role === "admin"} />}
    </>
  );
}

function RegisterCompany() {
  const qc = useQueryClient();
  const [f, setF] = useState({ name: "", domain: "", reg: "", evidence: "" });
  const [err, setErr] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: async () => {
      if (f.name.trim().length < 2) throw new Error("Enter the company name.");
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(f.domain.trim())) throw new Error("Enter the official domain, e.g. example.com");
      if (f.evidence.trim().length < 10) throw new Error("Describe your identity evidence (at least 10 characters).");
      const { error } = await supabase.rpc("register_company", { _name: f.name, _domain: f.domain, _reg: f.reg, _evidence: f.evidence });
      if (error) throw error.message.includes("duplicate") ? new Error("A company with this domain is already registered.") : error;
    },
    onSuccess: () => { toast.success("Company submitted for verification"); qc.invalidateQueries({ queryKey: ["my-company"] }); },
    onError: (e) => setErr(errorMessage(e)),
  });
  return (
    <Panel title="Register your company" description="Registration does not mean verified. A moderator reviews your submission.">
      <form className="grid max-w-xl gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <Field id="cn" label="Legal company name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Field id="cd" label="Official email domain" placeholder="example.com" value={f.domain} onChange={(e) => setF({ ...f, domain: e.target.value })} />
        <Field id="cr" label="Registration number" value={f.reg} onChange={(e) => setF({ ...f, reg: e.target.value })} />
        <div className="space-y-1.5"><Label htmlFor="ce">Identity evidence</Label><Textarea id="ce" value={f.evidence} onChange={(e) => setF({ ...f, evidence: e.target.value })} placeholder="e.g. Corporate registry link, your role, how a moderator can confirm you work there" /></div>
        <div role="status" aria-live="polite">{err && <p className="rounded-md border border-destructive/30 bg-danger-soft px-3 py-2 text-sm text-destructive"><strong>Error: </strong>{err}</p>}</div>
        <Button type="submit" disabled={m.isPending} className="w-fit">Submit for verification</Button>
      </form>
    </Panel>
  );
}

type Company = { id: string; name: string; domain: string; status: string; registration_number: string };

function CompanyWorkspace({ company, isAdmin }: { company: Company; isAdmin: boolean }) {
  const qc = useQueryClient();
  const listReqs = useServerFn(listCompanyVerificationRequests);
  const decide = useServerFn(decideVerificationRequest);
  const [email, setEmail] = useState("");
  const [rec, setRec] = useState({ ref: "", name: "", title: "", ctc: "", date: "" });
  const [notes, setNotes] = useState<Record<string, string>>({});

  const members = useQuery({ queryKey: ["members", company.id], queryFn: async () => (await supabase.rpc("list_company_members", { _company_id: company.id })).data ?? [] });
  const records = useQuery({ queryKey: ["records", company.id], queryFn: async () => (await supabase.from("company_offer_records").select("*").eq("company_id", company.id).order("created_at", { ascending: false }).limit(50)).data ?? [] });
  const reqs = useQuery({ queryKey: ["company-vr", company.id], queryFn: () => listReqs() });
  const reports = useQuery({ queryKey: ["company-reports", company.id], queryFn: async () => (await supabase.from("fraud_reports").select("id, case_id, category, status, created_at").eq("related_company_id", company.id).order("created_at", { ascending: false }).limit(20)).data ?? [] });

  const addMember = async () => {
    const { error } = await supabase.rpc("add_company_member", { _company_id: company.id, _email: email });
    if (error) toast.error(errorMessage(error)); else { toast.success("Member added"); setEmail(""); qc.invalidateQueries({ queryKey: ["members"] }); }
  };
  const removeMember = async (id: string) => {
    const { error } = await supabase.rpc("remove_company_member", { _member_id: id });
    if (error) toast.error(errorMessage(error)); else qc.invalidateQueries({ queryKey: ["members"] });
  };
  const addRecord = async () => {
    const ctc = Number(rec.ctc);
    if (rec.ref.trim().length < 3 || !rec.name.trim() || !rec.title.trim() || !(ctc >= 0) || !rec.ctc) { toast.error("Fill in reference, candidate, designation and CTC."); return; }
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("company_offer_records").insert({ company_id: company.id, offer_reference: rec.ref.trim(), candidate_name: rec.name.trim(), designation: rec.title.trim(), annual_ctc: ctc, issue_date: rec.date || null, created_by: u.user!.id });
    if (error) toast.error(error.code === "23505" ? "That reference already exists." : "Could not add the record."); else { toast.success("Offer record added"); setRec({ ref: "", name: "", title: "", ctc: "", date: "" }); qc.invalidateQueries({ queryKey: ["records"] }); }
  };
  const decideM = useMutation({
    mutationFn: (v: { requestId: string; confirm: boolean }) => decide({ data: { ...v, note: notes[v.requestId] ?? "" } }),
    onSuccess: (r) => { toast.success(`Decision recorded. Offer is now ${r.status}.`); qc.invalidateQueries({ queryKey: ["company-vr"] }); },
    onError: (e) => toast.error(errorMessage(e).includes("too_small") ? "Add a short note (at least 5 characters)." : errorMessage(e)),
  });

  const verified = company.status === "verified";
  return (
    <div className="space-y-6">
      <Panel title={company.name}>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Pill tone={verified ? "success" : company.status === "pending" ? "warning" : "danger"}>{company.status}</Pill>
          <span className="text-muted-foreground">Domain {company.domain}</span>
          {company.registration_number && <span className="text-muted-foreground">Reg. {company.registration_number}</span>}
        </div>
        {!verified && <p className="mt-3 text-sm text-muted-foreground">Until a moderator verifies your company, candidates cannot request confirmation and your HR team cannot request compensation access.</p>}
      </Panel>

      {isAdmin && (
        <Panel title="Candidate verification requests" description="Compare with your records, then confirm or dispute.">
          {reqs.isLoading ? <ListSkeleton /> : !reqs.data?.length ? <p className="text-sm text-muted-foreground">No requests yet.</p> : (
            <ul className="divide-y">
              {reqs.data.map((r) => (
                <li key={r.id} className="py-4">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                    <div className="min-w-0 text-sm">
                      <p className="font-medium">{r.details?.candidate_name ?? "Unnamed"} · {r.details?.designation ?? "—"}</p>
                      <p className="text-muted-foreground">Ref {r.details?.offer_reference ?? "—"} · CTC {formatMoney(r.details?.annual_ctc)} · Issued {r.details?.issue_date ?? "—"}</p>
                      <p className="text-xs text-muted-foreground">{formatDate(r.created_at)}</p>
                    </div>
                    <Pill tone={r.status === "confirmed" ? "success" : r.status === "disputed" ? "danger" : "warning"}>{r.status}</Pill>
                  </div>
                  {r.status === "pending" && (
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <Input aria-label="Decision note" placeholder="Decision note (required)" value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
                      <Button size="sm" onClick={() => decideM.mutate({ requestId: r.id, confirm: true })} disabled={decideM.isPending}>Confirm</Button>
                      <Button size="sm" variant="outline" onClick={() => decideM.mutate({ requestId: r.id, confirm: false })} disabled={decideM.isPending}>Dispute</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Issued offer records" description="Official offers you issued. Matching uploads verify automatically.">
          {isAdmin && (
            <form className="mb-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void addRecord(); }}>
              <Field id="r-ref" label="Offer reference" value={rec.ref} onChange={(e) => setRec({ ...rec, ref: e.target.value })} />
              <Field id="r-name" label="Candidate name" value={rec.name} onChange={(e) => setRec({ ...rec, name: e.target.value })} />
              <Field id="r-title" label="Designation" value={rec.title} onChange={(e) => setRec({ ...rec, title: e.target.value })} />
              <Field id="r-ctc" label="Annual CTC" type="number" min={0} value={rec.ctc} onChange={(e) => setRec({ ...rec, ctc: e.target.value })} />
              <Field id="r-date" label="Issue date" type="date" value={rec.date} onChange={(e) => setRec({ ...rec, date: e.target.value })} />
              <Button type="submit" className="self-end">Add record</Button>
            </form>
          )}
          {!records.data?.length ? <p className="text-sm text-muted-foreground">No records yet.</p> : (
            <ul className="divide-y text-sm">
              {records.data.map((r) => (
                <li key={r.id} className="py-2.5">
                  <p className="font-medium">{r.offer_reference} · {r.candidate_name}</p>
                  <p className="text-xs text-muted-foreground">{r.designation} · CTC {formatMoney(r.annual_ctc)} · Code <span className="font-mono">{r.verification_code}</span></p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <div className="space-y-6">
          <Panel title="Members">
            {isAdmin && (
              <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); void addMember(); }}>
                <Input aria-label="HR member email" type="email" placeholder="hr.member@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                <Button type="submit"><UserPlus className="size-4" />Add</Button>
              </form>
            )}
            <ul className="divide-y text-sm">
              {(members.data ?? []).map((m) => (
                <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2">
                  <div className="min-w-0"><p className="truncate font-medium">{m.full_name || m.email}</p><p className="truncate text-xs text-muted-foreground">{m.email} · {m.member_role}</p></div>
                  {isAdmin && m.member_role !== "admin" && <Button variant="ghost" size="icon" aria-label={`Remove ${m.email}`} onClick={() => removeMember(m.id)}><Trash2 className="size-4" /></Button>}
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Company-related reports">
            {!reports.data?.length ? <p className="text-sm text-muted-foreground">No reports involve your company.</p> : (
              <ul className="divide-y text-sm">{reports.data.map((r) => <li key={r.id} className="flex justify-between py-2"><span className="font-mono">{r.case_id}</span><Pill>{r.status.replace(/_/g, " ")}</Pill></li>)}</ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
