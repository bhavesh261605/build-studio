import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { History } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ListSkeleton, EmptyState, formatDate } from "./page";

export function AuditTable({ scope }: { scope: "mine" | "all" }) {
  const [page, setPage] = useState(0);
  const PAGE = 25;
  const q = useQuery({
    queryKey: ["audit", scope, page],
    queryFn: async () => {
      let r = supabase.from("audit_logs").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
      if (scope === "mine") { const { data } = await supabase.auth.getUser(); r = r.eq("actor_id", data.user!.id); }
      const { data, count } = await r;
      return { rows: data ?? [], count: count ?? 0 };
    },
  });
  if (q.isLoading) return <ListSkeleton rows={6} />;
  if (!q.data?.rows.length) return <EmptyState icon={History} title="No activity yet" body="Actions such as uploads, consents and decisions are recorded here." />;
  const pages = Math.ceil(q.data.count / PAGE);
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Audit events</caption>
          <thead className="text-xs text-muted-foreground"><tr><th scope="col" className="py-2 pr-4 font-medium">Time</th><th scope="col" className="py-2 pr-4 font-medium">Action</th><th scope="col" className="py-2 pr-4 font-medium">Actor role</th><th scope="col" className="py-2 pr-4 font-medium">Resource</th></tr></thead>
          <tbody className="divide-y">
            {q.data.rows.map((r) => (
              <tr key={r.id}><td className="whitespace-nowrap py-2 pr-4 text-muted-foreground">{formatDate(r.created_at)}</td><td className="py-2 pr-4 font-mono text-xs">{r.action}</td><td className="py-2 pr-4">{r.actor_role}</td><td className="py-2 pr-4 text-xs text-muted-foreground">{r.resource_type} <span className="font-mono">{r.resource_id?.slice(0, 8)}</span></td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && <div className="mt-4 flex items-center justify-between text-sm"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button><span className="text-muted-foreground">Page {page + 1} of {pages}</span><Button size="sm" variant="outline" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</Button></div>}
    </>
  );
}

