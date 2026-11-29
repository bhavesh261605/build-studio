import { createFileRoute, Outlet, redirect, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Bell, FileCheck2, Gauge, Handshake, Flag, ShieldAlert, Building2, ShieldCheck, History, LogOut, Menu } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { meQuery, ROLE_LABELS, type AppRole } from "@/hooks/use-auth";
import { Logo } from "@/components/app/logo";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { formatDate } from "@/components/app/page";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    const me = await context.queryClient.ensureQueryData(meQuery);
    return { me };
  },
  component: AppLayout,
});

type NavItem = { to: string; label: string; icon: React.ComponentType<{ className?: string }>; roles?: AppRole[] };
const NAV: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: Gauge },
  { to: "/offers", label: "My offers", icon: FileCheck2, roles: ["candidate"] },
  { to: "/consents", label: "Compensation sharing", icon: Handshake, roles: ["candidate", "hr"] },
  { to: "/company", label: "Company", icon: Building2, roles: ["company_admin", "hr"] },
  { to: "/reports", label: "Fraud reports", icon: Flag },
  { to: "/registry", label: "Fraud registry", icon: ShieldAlert },
  { to: "/admin", label: "Moderation", icon: ShieldCheck, roles: ["moderator"] },
  { to: "/activity", label: "Activity log", icon: History },
];

function SideNav({ roles, onNavigate }: { roles: AppRole[]; onNavigate?: () => void }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const items = NAV.filter((n) => !n.roles || n.roles.some((r) => roles.includes(r)));
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5 px-3">
      {items.map((n) => {
        const active = path === n.to || path.startsWith(n.to + "/");
        return (
          <Link key={n.to} to={n.to} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={cn("flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
              active ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground")}>
            <n.icon className="size-4 shrink-0" aria-hidden="true" />
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}

function Notifications({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ["notifications", userId],
    refetchInterval: 60_000,
    queryFn: async () => (await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(15)).data ?? [],
  });
  const unread = data.filter((n) => !n.read_at).length;
  const markAll = async () => {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null).eq("user_id", userId);
    qc.invalidateQueries({ queryKey: ["notifications", userId] });
  };
  return (
    <Popover onOpenChange={(o) => { if (!o && unread) void markAll(); }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative">
          <Bell className="size-5" aria-hidden="true" />
          {unread > 0 && <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-semibold text-destructive-foreground">{unread}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <p className="border-b px-4 py-2.5 text-sm font-semibold">Notifications</p>
        <ul className="max-h-96 overflow-y-auto">
          {data.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">You're all caught up.</li>}
          {data.map((n) => (
            <li key={n.id} className="border-b last:border-0">
              <a href={n.link ?? "#"} className="block px-4 py-3 hover:bg-muted">
                <p className="text-sm font-medium">{!n.read_at && <span className="sr-only">Unread: </span>}{n.title}</p>
                <p className="text-xs text-muted-foreground">{n.body}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{formatDate(n.created_at)}</p>
              </a>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function AppLayout() {
  const { me } = Route.useRouteContext();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };

  const sidebar = (
    <div className="flex h-full flex-col bg-sidebar py-5">
      <div className="px-6 pb-6"><Logo inverted /></div>
      <SideNav roles={me?.roles ?? []} onNavigate={() => setOpen(false)} />
      <div className="mt-auto px-6 pt-6 text-xs text-sidebar-foreground/70">
        Trust every offer. Verify every opportunity.
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-card focus:px-3 focus:py-2">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 hidden w-60 lg:block">{sidebar}</aside>
      <div className="lg:pl-60">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-card/95 px-4 backdrop-blur sm:px-6">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation"><Menu className="size-5" /></Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-64 border-0 p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              {sidebar}
            </SheetContent>
          </Sheet>
          <div className="ml-auto flex items-center gap-2">
            {me && <Notifications userId={me.id} />}
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight">{me?.fullName || me?.email}</p>
              <p className="text-xs text-muted-foreground">{me?.roles.map((r) => ROLE_LABELS[r]).join(" · ")}</p>
            </div>
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out"><LogOut className="size-4" /></Button>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
