import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { FileCheck2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { registerDocument } from "@/lib/offers.functions";
import { validateUploadFile } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PageHeader, Panel, ListSkeleton, EmptyState, formatDate, errorMessage } from "@/components/app/page";
import { OfferStatusBadge } from "@/components/app/status-badge";

export const Route = createFileRoute("/_authenticated/offers/")({
  head: () => ({ meta: [{ title: "My offers — OfferTrust" }, { name: "description", content: "Upload and verify offer letters." }, { property: "og:title", content: "My offers — OfferTrust" }, { property: "og:description", content: "Upload and verify offer letters." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Offers,
});

const PAGE = 10;

function Offers() {
  const { me } = Route.useRouteContext();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const register = useServerFn(registerDocument);
  const fileRef = useRef<HTMLInputElement>(null);
  const [companyId, setCompanyId] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const companies = useQuery({ queryKey: ["companies-verified"], queryFn: async () => (await supabase.from("companies").select("id, name").eq("status", "verified").order("name")).data ?? [] });
  const list = useQuery({
    queryKey: ["offers", me?.id, page],
    queryFn: async () => {
      const { data, count } = await supabase.from("offer_documents").select("id, file_name, status, created_at, sha256, companies(name)", { count: "exact" })
        .eq("candidate_id", me!.id).order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
      return { rows: data ?? [], count: count ?? 0 };
    },
  });

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const file = fileRef.current?.files?.[0];
    if (!file) { setErr("Choose a file to upload."); return; }
    const v = validateUploadFile(file);
    if (v) { setErr(v); return; }
    setBusy(true);
    try {
      const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
      const path = `${me!.id}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("offer-documents").upload(path, file, { contentType: file.type });
      if (error) throw new Error("Upload failed. Please try again.");
      const res = await register({ data: { path, fileName: file.name, companyId: companyId || null } });
      toast.success("Offer uploaded and fingerprinted");
      qc.invalidateQueries({ queryKey: ["offers"] });
      navigate({ to: "/offers/$id", params: { id: res.id } });
    } catch (e2) {
      setErr(errorMessage(e2));
    } finally {
      setBusy(false);
    }
  };

  const pages = Math.max(1, Math.ceil((list.data?.count ?? 0) / PAGE));
  return (
    <>
      <PageHeader title="My offers" description="Upload offer letters to fingerprint them, check for duplicates and request confirmation from the issuer." crumbs={[{ label: "My offers" }]} />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <Panel title="Upload an offer" description="PDF, JPG or PNG up to 10 MB. Stored privately.">
          <form onSubmit={upload} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="file">Offer letter</Label>
              <input id="file" ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png" aria-describedby="file-help"
                className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium" />
              <p id="file-help" className="text-xs text-muted-foreground">We compute its SHA-256 fingerprint on our server.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="company">Issuing company (optional)</Label>
              <select id="company" value={companyId} onChange={(e) => setCompanyId(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Not listed / choose later</option>
                {(companies.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div role="status" aria-live="polite">{err && <p className="rounded-md border border-destructive/30 bg-danger-soft px-3 py-2 text-sm text-destructive"><strong>Error: </strong>{err}</p>}</div>
            <Button type="submit" disabled={busy} className="w-full"><Upload className="size-4" />{busy ? "Uploading and hashing…" : "Upload and check"}</Button>
          </form>
        </Panel>
        <Panel title="Your offers">
          {list.isLoading ? <ListSkeleton rows={4} /> : !list.data?.rows.length ? (
            <EmptyState icon={FileCheck2} title="No offers uploaded" body="Your uploaded offers and their verification status will appear here." />
          ) : (
            <>
              <ul className="divide-y">
                {list.data.rows.map((d) => (
                  <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
                    <div className="min-w-0">
                      <Link to="/offers/$id" params={{ id: d.id }} className="block truncate text-sm font-medium hover:underline">{d.file_name}</Link>
                      <p className="truncate text-xs text-muted-foreground">{d.companies?.name ?? "No company selected"} · {formatDate(d.created_at)} · <span className="font-mono">{d.sha256.slice(0, 10)}…</span></p>
                    </div>
                    <OfferStatusBadge status={d.status} />
                  </li>
                ))}
              </ul>
              {pages > 1 && (
                <div className="mt-4 flex items-center justify-between text-sm">
                  <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
                  <span className="text-muted-foreground">Page {page + 1} of {pages}</span>
                  <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</Button>
                </div>
              )}
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
