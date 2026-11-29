import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo } from "@/components/app/logo";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of use — OfferTrust" },
      { name: "description", content: "OfferTrust Terms of use." },
      { property: "og:title", content: "Terms of use — OfferTrust" },
      { property: "og:description", content: "OfferTrust Terms of use." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <Link to="/"><Logo /></Link>
      <h1 className="mt-10 text-3xl font-semibold">Terms of use</h1>
      <p className="mt-2 text-sm text-muted-foreground">Draft for the hackathon demo — not legal advice.</p>
      <div className="mt-8 space-y-4 text-sm leading-relaxed text-foreground">
        <p>Use OfferTrust only for documents you are entitled to share. Do not upload documents belonging to others.</p>
        <p>Verification results are evidence-based assessments, not legal guarantees of authenticity.</p>
        <p>Reports must be made in good faith with supporting evidence. Unsubstantiated accusations are never published.</p>
        <p>Every registry entry can be appealed; moderators record a reason for each decision.</p>
      </div>
    </div>
  );
}
