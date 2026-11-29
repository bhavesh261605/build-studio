import { createFileRoute, Link } from "@tanstack/react-router";
import { Fingerprint, Building2, Handshake, ShieldAlert, ScrollText, Lock, CheckCircle2, AlertTriangle, Clock, FileSearch, UserCheck, Briefcase, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/app/logo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "OfferTrust — Trust every offer. Verify every opportunity." },
      { name: "description", content: "Detect fake or duplicate offer letters, share verified compensation only with consent, and report recruitment fraud with evidence." },
      { property: "og:title", content: "OfferTrust — Trust every offer. Verify every opportunity." },
      { property: "og:description", content: "Offer verification, consent-based compensation sharing and an evidence-backed fraud registry." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Section({ id, eyebrow, title, children, muted = false }: { id: string; eyebrow: string; title: string; children: React.ReactNode; muted?: boolean }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={muted ? "border-y bg-card" : ""}>
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-success">{eyebrow}</p>
        <h2 id={`${id}-h`} className="mt-2 max-w-2xl text-3xl font-semibold text-foreground">{title}</h2>
        <div className="mt-10">{children}</div>
      </div>
    </section>
  );
}

function HeroCard() {
  const rows = [
    { icon: CheckCircle2, cls: "text-success", t: "Fingerprint unique", d: "SHA-256 matches no other account" },
    { icon: CheckCircle2, cls: "text-success", t: "Matches issuer record", d: "Reference NWA-2026-0142 · CTC 12,00,000" },
    { icon: CheckCircle2, cls: "text-success", t: "Issuer domain verified", d: "hr@northwind.example" },
    { icon: AlertTriangle, cls: "text-warning", t: "Signatory missing", d: "Low severity · ask recruiter" },
  ];
  return (
    <div className="rounded-xl border bg-card p-5 shadow-(--shadow-card)" aria-label="Example verification report">
      <div className="flex items-center justify-between border-b pb-4">
        <div>
          <p className="text-xs text-muted-foreground">Offer letter · Data Analyst</p>
          <p className="font-display text-lg font-semibold">Northwind Analytics</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md border border-success/30 bg-success-soft px-2 py-1 text-xs font-semibold text-success"><CheckCircle2 className="size-3.5" aria-hidden="true" />Verified · 92%</span>
      </div>
      <ul className="mt-4 space-y-3">
        {rows.map((r) => (
          <li key={r.t} className="flex gap-3">
            <r.icon className={`mt-0.5 size-4 shrink-0 ${r.cls}`} aria-hidden="true" />
            <div><p className="text-sm font-medium">{r.t}</p><p className="text-xs text-muted-foreground">{r.d}</p></div>
          </li>
        ))}
      </ul>
      <p className="mt-4 border-t pt-3 font-mono text-[11px] text-muted-foreground">sha256 9f2c…a71e · evaluated 2 min ago</p>
    </div>
  );
}

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav aria-label="Primary" className="hidden gap-6 text-sm text-muted-foreground md:flex">
            <a href="#how" className="hover:text-foreground">How it works</a>
            <a href="#verification" className="hover:text-foreground">Verification</a>
            <a href="#consent" className="hover:text-foreground">Compensation</a>
            <a href="#fraud" className="hover:text-foreground">Fraud prevention</a>
          </nav>
          <div className="flex gap-2">
            <Button asChild variant="ghost" size="sm"><Link to="/auth">Sign in</Link></Button>
            <Button asChild size="sm"><Link to="/auth">Get started</Link></Button>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:py-28">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground"><ShieldCheck className="size-3.5 text-success" aria-hidden="true" />Recruitment offer verification</p>
            <h1 className="mt-5 text-4xl font-bold leading-[1.1] text-foreground sm:text-5xl">Trust every offer.<br />Verify every opportunity.</h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">OfferTrust checks offer letters against cryptographic fingerprints and the issuing company's own records, lets candidates share salary details only with consent, and keeps a reviewed registry of confirmed fraud.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link to="/auth">Verify an offer</Link></Button>
              <Button asChild size="lg" variant="outline"><a href="#how">See how it works</a></Button>
            </div>
          </div>
          <HeroCard />
        </section>

        <Section id="problem" eyebrow="The problem" title="Fake offers cost candidates money, time and trust" muted>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              ["Fabricated letters", "Professional-looking PDFs are easy to forge. Formatting proves nothing about who issued them."],
              ["Reused documents", "The same letter is edited and resent to many candidates, often with a fee attached."],
              ["Salary misrepresentation", "Inflated or altered compensation figures mislead both candidates and future employers."],
            ].map(([t, d]) => (
              <div key={t}><h3 className="font-semibold">{t}</h3><p className="mt-2 text-sm text-muted-foreground">{d}</p></div>
            ))}
          </div>
        </Section>

        <Section id="how" eyebrow="How it works" title="Four steps from upload to evidence">
          <ol className="grid gap-4 md:grid-cols-4">
            {[
              [FileSearch, "Upload", "The candidate uploads a PDF or image to private storage."],
              [Fingerprint, "Fingerprint", "We compute a SHA-256 hash on the server and compare it with every submission."],
              [ScrollText, "Check", "Explainable rules test names, dates, amounts, domains and references."],
              [Building2, "Confirm", "The verified issuing company confirms or disputes the offer."],
            ].map(([Icon, t, d], i) => {
              const I = Icon as typeof FileSearch;
              return (
                <li key={t as string} className="rounded-lg border bg-card p-5">
                  <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
                  <I className="mt-3 size-5 text-primary" aria-hidden="true" />
                  <h3 className="mt-3 font-semibold">{t as string}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{d as string}</p>
                </li>
              );
            })}
          </ol>
        </Section>

        <Section id="verification" eyebrow="Document verification" title="Clear outcomes, each backed by the rule that produced it" muted>
          <div className="grid gap-4 md:grid-cols-4">
            {[
              [CheckCircle2, "text-success", "Verified", "Matches the verified company's record or was confirmed by them."],
              [Clock, "text-warning", "Pending", "Not enough independent evidence yet."],
              [AlertTriangle, "text-destructive", "Flagged", "Meaningful inconsistencies need investigation."],
              [ShieldAlert, "text-destructive", "Rejected", "The issuer confirmed the offer is invalid."],
            ].map(([Icon, c, t, d]) => {
              const I = Icon as typeof Clock;
              return (
                <div key={t as string} className="rounded-lg border p-5">
                  <I className={`size-5 ${c as string}`} aria-hidden="true" />
                  <h3 className="mt-3 font-semibold">{t as string}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{d as string}</p>
                </div>
              );
            })}
          </div>
          <p className="mt-6 max-w-2xl text-sm text-muted-foreground">AI reads the letter to save typing, and candidates can correct it. It never decides authenticity: similar templates alone are never treated as fraud.</p>
        </Section>

        <Section id="consent" eyebrow="Compensation transparency" title="Candidates own their salary data">
          <div className="grid gap-8 md:grid-cols-2">
            <ul className="space-y-4 text-sm">
              {["HR requests access and states a purpose", "The candidate chooses exactly which fields to share", "Access expires after 1, 7, 30 or 90 days", "Revoking stops access on the very next request", "Every view is logged and visible to the candidate"].map((t) => (
                <li key={t} className="flex gap-3"><CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />{t}</li>
              ))}
            </ul>
            <div className="rounded-lg border bg-card p-5 text-sm">
              <p className="font-semibold">Shared with Contoso Systems · expires in 6 days</p>
              <dl className="mt-4 grid grid-cols-2 gap-3">
                <div><dt className="text-xs text-muted-foreground">Total CTC</dt><dd className="font-medium">18,00,000</dd></div>
                <div><dt className="text-xs text-muted-foreground">Job title</dt><dd className="font-medium">Software Engineer</dd></div>
                <div><dt className="text-xs text-muted-foreground">Fixed</dt><dd className="text-muted-foreground"><Lock className="mr-1 inline size-3" aria-hidden="true" />Not shared</dd></div>
                <div><dt className="text-xs text-muted-foreground">Status</dt><dd className="font-medium text-success">Verified</dd></div>
              </dl>
            </div>
          </div>
        </Section>

        <Section id="fraud" eyebrow="Fraud prevention" title="Reports are reviewed before anything is published" muted>
          <div className="grid gap-6 md:grid-cols-3">
            {[["Report with evidence", "Every case gets an ID, a timeline and private evidence files."], ["Moderator decision", "Cases are marked substantiated, unsubstantiated or inconclusive with a written reason."], ["Registry and appeals", "Only substantiated findings appear in the registry, and every entry can be appealed."]].map(([t, d]) => (
              <div key={t}><h3 className="font-semibold">{t}</h3><p className="mt-2 text-sm text-muted-foreground">{d}</p></div>
            ))}
          </div>
        </Section>

        <Section id="security" eyebrow="Trust & security" title="Access is enforced by the database, not the screen">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[["Private storage", "No public document links; downloads use 60-second signed URLs."], ["Row-level security", "Every sensitive table checks who is asking."], ["Append-only audit", "Key actions are recorded by trusted server code."], ["Least privilege", "Moderator powers are granted, never self-selected."]].map(([t, d]) => (
              <div key={t} className="rounded-lg border bg-card p-5"><Lock className="size-4 text-primary" aria-hidden="true" /><h3 className="mt-3 font-semibold">{t}</h3><p className="mt-1 text-sm text-muted-foreground">{d}</p></div>
            ))}
          </div>
        </Section>

        <Section id="roles" eyebrow="Built for everyone in hiring" title="One ecosystem, four roles" muted>
          <div className="grid gap-6 md:grid-cols-4">
            {[[UserCheck, "Candidates", "Verify offers, control salary sharing, report scams."], [Briefcase, "HR professionals", "See only what candidates approve."], [Building2, "Companies", "Confirm genuine offers and protect your brand."], [ShieldCheck, "Moderators", "Investigate cases and maintain the registry."]].map(([Icon, t, d]) => {
              const I = Icon as typeof Briefcase;
              return <div key={t as string}><I className="size-5 text-primary" aria-hidden="true" /><h3 className="mt-3 font-semibold">{t as string}</h3><p className="mt-1 text-sm text-muted-foreground">{d as string}</p></div>;
            })}
          </div>
        </Section>

        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="flex flex-col items-start gap-6 rounded-xl bg-sidebar p-10 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-2xl font-semibold text-sidebar-primary">Got an offer? Check it before you sign.</h2>
              <p className="mt-2 text-sm text-sidebar-foreground">Free for candidates. Takes under a minute.</p>
            </div>
            <Button asChild size="lg" variant="secondary"><Link to="/auth">Create a free account</Link></Button>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Logo />
          <nav aria-label="Legal" className="flex gap-5">
            <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
            <Link to="/terms" className="hover:text-foreground">Terms</Link>
            <a href="mailto:contact@offertrust.example" className="hover:text-foreground">Contact</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
