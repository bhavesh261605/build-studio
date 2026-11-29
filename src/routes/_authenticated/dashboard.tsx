import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Upload, Handshake, Flag, Building2, ShieldCheck, FileCheck2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel, Stat, ListSkeleton, EmptyState, formatDate } from "@/components/app/page";
import { OfferStatusBadge } from "@/components/app/status-badge";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — OfferTrust" }, { name: "description", content: "Your OfferTrust overview." }, { property: "og:title", content: "Dashboard — OfferTrust" }, { property: "og:description", content: "Your OfferTrust overview." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Dashboard,
});

const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;

function CandidateSection({ userId }: { userId: string }) {
  const { data } = useQuery({
    queryKey: ["dash", "candidate", userId],
    queryFn: async () => {
      const base = () => supabase.from("offer_documents").select("id", { count: "exact", head: true }).eq("candidate_id", userId);
      const [total, verified, pending, flagged, reqs, active, reports, recent, access] = await Promise.all([
        count(base()), count(base().eq("status", "verified")), count(base().eq("status", "pending")), count(base().in("status", ["flagged", "rejected"])),
        count(supabase.from("consent_requests").select("id", { count: "exact", head: true }).eq("candidate_id", userId).eq("status", "pending")),
        count(supabase.from("consent_requests").select("id", { count: "exact", head: true }).eq("candidate_id", userId).eq("status", "approved")),
        count(supabase.from("fraud_reports").select("id", { count: "exact", head: true }).eq("reporter_id", userId)),
        supabase.from("offer_documents").select("id, file_name, status, updated_at").eq("candidate_id", userId).order("updated_at", { ascending: false }).limit(5),
        supabase.from("compensation_access_logs").select("id, accessed_at, fields").eq("candidate_id", userId).order("accessed_at", { ascending: false }).limit(5),
      ]);
      return { total, verified, pending, flagged, reqs, active, reports, recent: recent.data ?? [], access: access.data ?? [] };
    },
  });
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Uploaded offers" value={data?.total} />
        <Stat label="Verified" value={data?.verified} />
        <Stat label="Pending" value={data?.pending} />
        <Stat label="Flagged or rejected" value={data?.flagged} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild><Link to="/offers"><Upload className="size-4" />Upload offer</Link></Button>
        <Button asChild variant="outline"><Link to="/consents"><Handshake className="size-4" />Manage compensation privacy</Link></Button>
        <Button asChild variant="outline"><Link to="/reports"><Flag className="size-4" />View reports</Link></Button>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Recent verification activity">
          {!data ? <ListSkeleton /> : data.recent.length === 0 ? (
            <EmptyState icon={FileCheck2} title="No offers yet" body="Upload your first offer letter to fingerprint and check it." />
          ) : (
            <ul className="divide-y">
              {data.recent.map((d) => (
                <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5">
                  <Link to="/offers/$id" params={{ id: d.id }} className="min-w-0 truncate text-sm font-medium hover:underline">{d.file_name}</Link>
                  <OfferStatusBadge status={d.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Compensation sharing" description={data ? `${data.reqs} pending request(s) · ${data.active} active permission(s) · ${data.reports} fraud report(s) filed` : undefined}>
          {!data ? <ListSkeleton /> : data.access.length === 0 ? <p className="text-sm text-muted-foreground">No HR has viewed your shared details yet.</p> : (
            <ul className="divide-y text-sm">
              {data.access.map((a) => <li key={a.id} className="py-2">Viewed {a.fields.length} field(s) · <span className="text-muted-foreground">{formatDate(a.accessed_at)}</span></li>)}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function HrSection({ userId }: { userId: string }) {
  const { data } = useQuery({
    queryKey: ["dash", "hr", userId],
    queryFn: async () => {
      const [pending, approved, reports, membership] = await Promise.all([
        count(supabase.from("consent_requests").select("id", { count: "exact", head: true }).eq("hr_user_id", userId).eq("status", "pending")),
        count(supabase.from("consent_requests").select("id", { count: "exact", head: true }).eq("hr_user_id", userId).eq("status", "approved")),
        count(supabase.from("fraud_reports").select("id", { count: "exact", head: true }).eq("reporter_id", userId)),
        supabase.from("company_members").select("companies(name, status)").eq("user_id", userId).limit(1).maybeSingle(),
      ]);
      return { pending, approved, reports, company: membership.data?.companies ?? null };
    },
  });
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Pending candidate consents" value={data?.pending} />
        <Stat label="Authorised candidates" value={data?.approved} />
        <Stat label="Reports filed" value={data?.reports} />
        <Stat label="Company" value={data ? (data.company ? data.company.status : "None") : undefined} hint={data?.company?.name ?? "Ask your company admin to add you"} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild><Link to="/consents"><Handshake className="size-4" />Request compensation access</Link></Button>
        <Button asChild variant="outline"><Link to="/reports"><Flag className="size-4" />Report suspicious offer</Link></Button>
      </div>
    </div>
  );
}

function CompanySection({ userId }: { userId: string }) {
  const { data } = useQuery({
    queryKey: ["dash", "company", userId],
    queryFn: async () => {
      const { data: m } = await supabase.from("company_members").select("company_id, companies(name, status)").eq("user_id", userId).eq("member_role", "admin").limit(1).maybeSingle();
      if (!m) return null;
      const cid = m.company_id;
      const [members, records, pending, confirmed, reports] = await Promise.all([
        count(supabase.from("company_members").select("id", { count: "exact", head: true }).eq("company_id", cid)),
        count(supabase.from("company_offer_records").select("id", { count: "exact", head: true }).eq("company_id", cid)),
        count(supabase.from("verification_requests").select("id", { count: "exact", head: true }).eq("company_id", cid).eq("status", "pending")),
        count(supabase.from("verification_requests").select("id", { count: "exact", head: true }).eq("company_id", cid).eq("status", "confirmed")),
        count(supabase.from("fraud_reports").select("id", { count: "exact", head: true }).eq("related_company_id", cid)),
      ]);
      return { company: m.companies, members, records, pending, confirmed, reports };
    },
  });
  if (data === null) return <EmptyState icon={Building2} title="No company registered" body="Register your company to start confirming offers." action={<Button asChild><Link to="/company">Register company</Link></Button>} />;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Verification status" value={data?.company?.status} />
        <Stat label="Members" value={data?.members} />
        <Stat label="Issued offer records" value={data?.records} />
        <Stat label="Pending confirmations" value={data?.pending} />
        <Stat label="Confirmed offers" value={data?.confirmed} />
        <Stat label="Related reports" value={data?.reports} />
      </div>
      <Button asChild><Link to="/company"><Building2 className="size-4" />Manage company</Link></Button>
    </div>
  );
}

function ModeratorSection() {
  const { data } = useQuery({ queryKey: ["platform-stats"], queryFn: async () => (await supabase.rpc("platform_stats")).data as Record<string, number> | null });
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        <Stat label="Users" value={data?.["users"]} />
        <Stat label="Companies" value={data?.["companies"]} hint={data ? `${data["verified_companies"]} verified` : undefined} />
        <Stat label="Uploaded offers" value={data?.["offers"]} hint={data ? `${data["verified_offers"]} verified` : undefined} />
        <Stat label="Duplicate fingerprints" value={data?.["duplicate_hashes"]} />
        <Stat label="Open investigations" value={data?.["pending_investigations"]} hint={data ? `${data["appeals_pending"]} appeals pending` : undefined} />
      </div>
      <Button asChild><Link to="/admin"><ShieldCheck className="size-4" />Open moderation queue</Link></Button>
    </div>
  );
}

function Dashboard() {
  const { me } = Route.useRouteContext();
  if (!me) return null;
  const roles = me.roles;
  return (
    <>
      <PageHeader title={`Welcome${me.fullName ? `, ${me.fullName.split(" ")[0]}` : ""}`} description="Live figures from your account." />
      <div className="space-y-10">
        {roles.includes("moderator") && <div><h2 className="mb-3 text-sm font-semibold text-muted-foreground">Platform</h2><ModeratorSection /></div>}
        {roles.includes("company_admin") && <div><h2 className="mb-3 text-sm font-semibold text-muted-foreground">Your company</h2><CompanySection userId={me.id} /></div>}
        {roles.includes("hr") && <div><h2 className="mb-3 text-sm font-semibold text-muted-foreground">HR workspace</h2><HrSection userId={me.id} /></div>}
        {roles.includes("candidate") && <CandidateSection userId={me.id} />}
      </div>
    </>
  );
}
