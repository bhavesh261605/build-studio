import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, FileSearch, LoaderCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { generateFraudCaseReview } from "@/lib/fraud-ai.functions";
import { fraudAiResultSchema, fraudEvidenceSnapshotSchema } from "@/lib/fraud-ai";
import { Button } from "@/components/ui/button";
import { Panel, errorMessage, formatDate } from "@/components/app/page";
import { Pill } from "@/components/app/status-badge";

export function EvidenceAiReview({ reportId, evidenceCount }: { reportId: string; evidenceCount: number }) {
  const queryClient = useQueryClient();
  const runReview = useServerFn(generateFraudCaseReview);
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const reviews = useQuery({
    queryKey: ["case-ai-reviews", reportId],
    queryFn: async () => {
      const { data, error } = await supabase.from("fraud_ai_reviews").select("*").eq("report_id", reportId).order("created_at", { ascending: false }).limit(20);
      if (error) throw error;
      return (data ?? []).flatMap((row) => {
        const result = fraudAiResultSchema.safeParse(row.result);
        const snapshot = fraudEvidenceSnapshotSchema.safeParse(row.evidence_snapshot);
        return result.success && snapshot.success ? [{ ...row, parsedResult: result.data, snapshot: snapshot.data }] : [];
      });
    },
  });

  const generate = async () => {
    setBusy(true);
    try {
      const outcome = await runReview({ data: { reportId } });
      if (!outcome.ok) {
        toast.error(outcome.reason);
        return;
      }
      setSelectedId(outcome.id);
      await queryClient.invalidateQueries({ queryKey: ["case-ai-reviews", reportId] });
      toast.success("AI evidence review saved");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const items = reviews.data ?? [];
  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  const fileName = (key: string) => selected?.snapshot.find((item) => item.source_key === key)?.file_name;

  return (
    <Panel
      title="AI evidence review"
      description="Advisory only — verify findings against the originals. This never changes the case status."
      actions={(
        <Button size="sm" onClick={generate} disabled={busy || evidenceCount === 0}>
          {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Sparkles className="size-4" aria-hidden="true" />}
          {busy ? "Reviewing…" : "Run AI review"}
        </Button>
      )}
    >
      <div className="space-y-5" aria-live="polite">
        <p className="text-xs text-muted-foreground">
          The written report and up to 6 attached files (20 MB total) are securely processed by the AI model. Reviews are private to moderators and recorded in the audit log.
        </p>
        {evidenceCount === 0 && <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">At least one evidence file is required before running a review.</p>}
        {reviews.isLoading && <p className="text-sm text-muted-foreground">Loading saved reviews…</p>}
        {reviews.error && <p role="alert" className="text-sm text-destructive">Saved AI reviews could not be loaded.</p>}
        {!reviews.isLoading && !selected && evidenceCount > 0 && (
          <div className="flex items-start gap-3 rounded-md border border-dashed p-4">
            <FileSearch className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">No AI review yet. Run one to summarize each file and identify supported inconsistencies.</p>
          </div>
        )}
        {selected && (
          <>
            <div className="flex flex-col gap-2 border-b pb-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <span>GPT-6 Astra · {formatDate(selected.created_at)} · {selected.snapshot.length} {selected.snapshot.length === 1 ? "file" : "files"}</span>
              {items.length > 1 && (
                <select aria-label="AI review history" value={selected.id} onChange={(event) => setSelectedId(event.target.value)} className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground">
                  {items.map((item, index) => <option key={item.id} value={item.id}>{index === 0 ? "Latest" : `Review ${items.length - index}`} — {formatDate(item.created_at)}</option>)}
                </select>
              )}
            </div>
            <section aria-labelledby="ai-overall-summary">
              <h3 id="ai-overall-summary" className="text-sm font-semibold">Overall summary</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{selected.parsedResult.summary}</p>
            </section>
            <section aria-labelledby="ai-file-summaries">
              <h3 id="ai-file-summaries" className="text-sm font-semibold">Evidence summaries</h3>
              <div className="mt-2 space-y-3">
                {selected.parsedResult.evidence_summaries.map((item) => (
                  <article key={item.source_key} className="rounded-md border p-3">
                    <h4 className="text-xs font-semibold"><span className="font-mono">{item.source_key}</span> · {fileName(item.source_key) ?? "Evidence"}</h4>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6">{item.summary}</p>
                    {item.key_details.length > 0 && (
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                        {item.key_details.map((detail, index) => <li key={`${item.source_key}-${index}`}>{detail}</li>)}
                      </ul>
                    )}
                  </article>
                ))}
              </div>
            </section>
            <section aria-labelledby="ai-inconsistencies">
              <h3 id="ai-inconsistencies" className="text-sm font-semibold">Potential inconsistencies</h3>
              {selected.parsedResult.inconsistencies.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">No supported inconsistency was identified. This is not proof that the evidence is authentic.</p>
              ) : (
                <div className="mt-2 space-y-3">
                  {selected.parsedResult.inconsistencies.map((item, index) => (
                    <article key={`${item.title}-${index}`} className="rounded-md border p-3">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2"><h4 className="text-sm font-medium">{item.title}</h4><Pill tone={item.severity === "high" ? "danger" : item.severity === "medium" ? "warning" : "neutral"}>{item.severity} review priority</Pill></div>
                          <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6">{item.explanation}</p>
                          <p className="mt-2 text-xs text-muted-foreground">Sources: {item.source_keys.map((key) => key === "REPORT" ? "Written report" : `${key}${fileName(key) ? ` (${fileName(key)})` : ""}`).join(", ")}</p>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
            {selected.parsedResult.limitations.length > 0 && (
              <section aria-labelledby="ai-limitations">
                <h3 id="ai-limitations" className="text-sm font-semibold">Limitations</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                  {selected.parsedResult.limitations.map((item, index) => <li key={index}>{item}</li>)}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}
