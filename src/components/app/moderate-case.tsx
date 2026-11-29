import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Panel, errorMessage } from "./page";

type CaseStatus = Database["public"]["Enums"]["case_status"];
const OPTIONS: [CaseStatus, string][] = [["under_review", "Under review"], ["evidence_required", "Additional evidence required"], ["substantiated", "Substantiated"], ["unsubstantiated", "Unsubstantiated"], ["inconclusive", "Inconclusive"], ["closed", "Closed"]];

export function ModerateCase({ reportId, current, hasEvidence, onDone }: { reportId: string; current: CaseStatus; hasEvidence: boolean; onDone: () => void }) {
  const [status, setStatus] = useState<CaseStatus>(current === "submitted" ? "under_review" : current);
  const [note, setNote] = useState("");
  const [publish, setPublish] = useState(false);
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("moderate_report", { _report_id: reportId, _status: status, _note: note, _publish_summary: (status === "substantiated" && publish ? summary : null) as string });
    setBusy(false);
    if (error) { toast.error(errorMessage(error)); return; }
    toast.success("Decision recorded"); setNote(""); onDone();
  };
  return (
    <Panel title="Moderator decision" description="Every decision needs a written reason and is recorded in the audit log.">
      <div className="space-y-4">
        <div className="space-y-1.5"><Label htmlFor="m-status">New status</Label>
          <select id="m-status" value={status} onChange={(e) => setStatus(e.target.value as CaseStatus)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
            {OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select></div>
        <div className="space-y-1.5"><Label htmlFor="m-note">Reasoned decision</Label><Textarea id="m-note" value={note} onChange={(e) => setNote(e.target.value)} /></div>
        {status === "substantiated" && (
          <div className="space-y-3 rounded-md border p-3">
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={publish} onCheckedChange={(c) => setPublish(!!c)} disabled={!hasEvidence} />Publish to the fraud registry</label>
            {!hasEvidence && <p className="text-xs text-muted-foreground">Registry entries require at least one evidence file.</p>}
            {publish && <div className="space-y-1.5"><Label htmlFor="m-sum">Public finding summary (no personal data)</Label><Textarea id="m-sum" value={summary} onChange={(e) => setSummary(e.target.value)} /></div>}
          </div>
        )}
        <Button onClick={submit} disabled={busy}>Record decision</Button>
      </div>
    </Panel>
  );
}
