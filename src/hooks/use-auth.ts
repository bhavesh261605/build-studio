import { queryOptions, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "candidate" | "hr" | "company_admin" | "moderator";

export interface Me {
  id: string;
  email: string;
  fullName: string;
  roles: AppRole[];
}

export const meQuery = queryOptions({
  queryKey: ["me"],
  staleTime: 60_000,
  queryFn: async (): Promise<Me | null> => {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) return null;
    const [{ data: roles }, { data: profile }] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", user.id),
      supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    ]);
    return { id: user.id, email: user.email ?? "", fullName: profile?.full_name ?? "", roles: (roles ?? []).map((r) => r.role) };
  },
});

export function useMe() {
  return useQuery(meQuery);
}

export const ROLE_LABELS: Record<AppRole, string> = {
  candidate: "Candidate",
  hr: "HR professional",
  company_admin: "Company administrator",
  moderator: "Platform moderator",
};
