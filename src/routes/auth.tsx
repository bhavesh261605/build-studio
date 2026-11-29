import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Logo } from "@/components/app/logo";
import { errorMessage } from "@/components/app/page";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — OfferTrust" },
      { name: "description", content: "Sign in or create an OfferTrust account as a candidate, HR professional or company administrator." },
      { property: "og:title", content: "Sign in — OfferTrust" },
      { property: "og:description", content: "Access your OfferTrust workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters").max(72),
  role: z.enum(["candidate", "hr", "company_admin"]),
});

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden="true"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
);

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [form, setForm] = useState({ fullName: "", email: "", password: "", role: "candidate" as "candidate" | "hr" | "company_admin" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setInfo(null); setBusy(true);
    try {
      if (mode === "signup") {
        const p = signUpSchema.safeParse(form);
        if (!p.success) { setError(p.error.issues[0]?.message ?? "Check the form"); return; }
        const { error } = await supabase.auth.signUp({
          email: p.data.email, password: p.data.password,
          options: { emailRedirectTo: window.location.origin + "/dashboard", data: { full_name: p.data.fullName, requested_role: p.data.role } },
        });
        if (error) throw error;
        setInfo("Check your email to confirm your account, then sign in.");
        setMode("signin");
      } else if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: form.email.trim(), password: form.password });
        if (error) throw new Error("Incorrect email or password, or the email is not confirmed yet.");
        navigate({ to: "/dashboard" });
      } else {
        await supabase.auth.resetPasswordForEmail(form.email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
        setInfo("If an account exists for that email, a reset link is on its way.");
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const social = async (provider: "google" | "lovable") => {
    const r = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
    if (r.error) { toast.error("Sign-in failed. Please try again."); return; }
    if (r.redirected) return;
    navigate({ to: "/dashboard" });
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-sidebar p-10 lg:flex">
        <Link to="/"><Logo inverted /></Link>
        <div className="max-w-md">
          <p className="font-display text-3xl font-semibold leading-tight text-sidebar-primary">Every offer verified against evidence, not appearance.</p>
          <ul className="mt-6 space-y-2 text-sm text-sidebar-foreground">
            <li>• Cryptographic fingerprints catch reused letters</li>
            <li>• Companies confirm offers they actually issued</li>
            <li>• You decide who sees your salary, and for how long</li>
          </ul>
        </div>
        <p className="text-xs text-sidebar-foreground/60">Trust every offer. Verify every opportunity.</p>
      </div>
      <div className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <Link to="/" className="mb-8 inline-block lg:hidden"><Logo /></Link>
          <h1 className="text-2xl font-semibold">{mode === "signup" ? "Create your account" : mode === "forgot" ? "Reset your password" : "Sign in"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "signup" ? "Choose how you'll use OfferTrust." : mode === "forgot" ? "We'll email you a reset link." : "Welcome back."}
          </p>

          <div role="status" aria-live="polite" className="mt-4 space-y-2">
            {error && <p className="rounded-md border border-destructive/30 bg-danger-soft px-3 py-2 text-sm text-destructive"><strong>Error: </strong>{error}</p>}
            {info && <p className="rounded-md border border-success/30 bg-success-soft px-3 py-2 text-sm text-success">{info}</p>}
          </div>

          <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
            {mode === "signup" && (
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Full name</Label>
                <Input id="fullName" autoComplete="name" value={form.fullName} onChange={set("fullName")} required />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="email" value={form.email} onChange={set("email")} required />
            </div>
            {mode !== "forgot" && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  {mode === "signin" && <button type="button" onClick={() => setMode("forgot")} className="text-xs text-muted-foreground underline-offset-2 hover:underline">Forgot password?</button>}
                </div>
                <Input id="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={form.password} onChange={set("password")} required />
              </div>
            )}
            {mode === "signup" && (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">I am a…</legend>
                <RadioGroup value={form.role} onValueChange={(v) => setForm({ ...form, role: v as typeof form.role })}>
                  {([["candidate", "Candidate", "Verify and manage my offers"], ["hr", "HR professional", "Verify candidates with their consent"], ["company_admin", "Company administrator", "Register my company and confirm offers"]] as const).map(([v, l, d]) => (
                    <label key={v} htmlFor={`role-${v}`} className="flex cursor-pointer items-start gap-3 rounded-md border p-3 has-[[data-state=checked]]:border-primary">
                      <RadioGroupItem id={`role-${v}`} value={v} className="mt-0.5" />
                      <span><span className="block text-sm font-medium">{l}</span><span className="block text-xs text-muted-foreground">{d}</span></span>
                    </label>
                  ))}
                </RadioGroup>
              </fieldset>
            )}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "forgot" ? "Send reset link" : "Sign in"}
            </Button>
          </form>

          {mode !== "forgot" && (
            <>
              <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
              <div className="space-y-2">
                <Button type="button" variant="outline" className="w-full border-[#747775] bg-white text-[#1F1F1F] hover:bg-white/90" onClick={() => social("google")}>
                  <GoogleIcon /> Continue with Google
                </Button>
                <Button type="button" variant="outline" className="w-full" onClick={() => social("lovable")}>
                  <LovableMark /> Continue with Lovable
                </Button>
                <p className="text-xs text-muted-foreground">Accounts created with Google or Lovable start as candidate accounts.</p>
              </div>
            </>
          )}

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "signup" ? (<>Already have an account? <button className="font-medium text-foreground underline-offset-2 hover:underline" onClick={() => setMode("signin")}>Sign in</button></>)
              : mode === "forgot" ? (<button className="font-medium text-foreground underline-offset-2 hover:underline" onClick={() => setMode("signin")}>Back to sign in</button>)
              : (<>New to OfferTrust? <button className="font-medium text-foreground underline-offset-2 hover:underline" onClick={() => setMode("signup")}>Create an account</button></>)}
          </p>
        </div>
      </div>
    </div>
  );
}
