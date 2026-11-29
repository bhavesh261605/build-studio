import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo } from "@/components/app/logo";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy — OfferTrust" },
      { name: "description", content: "OfferTrust Privacy policy." },
      { property: "og:title", content: "Privacy policy — OfferTrust" },
      { property: "og:description", content: "OfferTrust Privacy policy." },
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
      <h1 className="mt-10 text-3xl font-semibold">Privacy policy</h1>
      <p className="mt-2 text-sm text-muted-foreground">Draft for the hackathon demo — not legal advice.</p>
      <div className="mt-8 space-y-4 text-sm leading-relaxed text-foreground">
        <p>Offer documents are stored in private storage. Only you can open them; download links expire after 60 seconds.</p>
        <p>Compensation details are shared with HR professionals only for the fields and duration you approve. You can revoke access at any time and see every time it was viewed.</p>
        <p>Fraud reports and evidence are visible only to the reporter and platform moderators. Only substantiated findings are published to the registry, without personal data.</p>
        <p>Key actions are recorded in an audit log that excludes document contents and salary figures. You can correct extracted details or delete an offer from its page at any time; for account deletion, contact us.</p>
      </div>
    </div>
  );
}
