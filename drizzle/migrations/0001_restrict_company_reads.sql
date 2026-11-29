drop policy "Signed-in users read companies" on public.companies;
create policy "Read verified, own or moderated companies" on public.companies for select to authenticated
  using (status in ('verified','suspended') or id in (select public.user_company_ids(false)) or (select public.has_role((select auth.uid()), 'moderator')));