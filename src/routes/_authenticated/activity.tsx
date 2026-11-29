import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/app/page";
import { AuditTable } from "@/components/app/audit-table";
export const Route = createFileRoute("/_authenticated/activity")({
  head: () => ({ meta: [{ title: "Activity log — OfferTrust" }, { name: "description", content: "Your audit trail." }, { property: "og:title", content: "Activity log — OfferTrust" }, { property: "og:description", content: "Your audit trail." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Activity,
});

function Activity() {
  return (
    <>
      <PageHeader title="Activity log" crumbs={[{ label: "Activity log" }]} description="Append-only record of your actions. It never contains document contents or salary figures." />
      <Panel><AuditTable scope="mine" /></Panel>
    </>
  );
}
