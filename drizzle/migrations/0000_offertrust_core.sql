
-- ENUMS
create type public.app_role as enum ('candidate','hr','company_admin','moderator');
create type public.company_status as enum ('pending','verified','rejected','suspended');
create type public.offer_status as enum ('pending','verified','flagged','rejected');
create type public.request_status as enum ('pending','confirmed','disputed','cancelled');
create type public.consent_status as enum ('pending','approved','rejected','revoked');
create type public.fraud_category as enum ('fake_offer','impersonated_recruiter','fake_company','manipulated_salary','duplicate_document','fraudulent_communication','brand_misuse');
create type public.case_status as enum ('submitted','under_review','evidence_required','substantiated','unsubstantiated','inconclusive','appealed','closed');
create type public.severity as enum ('low','medium','high');

-- PROFILES
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  email text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

-- ROLES
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "Users read own roles" on public.user_roles for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create or replace function public.primary_role(_user_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select role::text from public.user_roles where user_id = _user_id
    order by case role when 'moderator' then 1 when 'company_admin' then 2 when 'hr' then 3 else 4 end limit 1), 'unknown')
$$;
revoke execute on function public.primary_role(uuid) from public, anon;
grant execute on function public.primary_role(uuid) to authenticated, service_role;

-- AUDIT LOG (append-only, written only by definer functions / service role)
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_role text not null default 'system',
  action text not null,
  resource_type text not null,
  resource_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
grant select on public.audit_logs to authenticated;
grant all on public.audit_logs to service_role;
alter table public.audit_logs enable row level security;
create policy "Own or moderator audit read" on public.audit_logs for select to authenticated
  using (actor_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'moderator')));

create or replace function public.write_audit(_actor uuid, _action text, _rtype text, _rid uuid, _meta jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_logs(actor_id, actor_role, action, resource_type, resource_id, metadata)
  values (_actor, case when _actor is null then 'system' else public.primary_role(_actor) end, _action, _rtype, _rid, coalesce(_meta,'{}'::jsonb));
end $$;
revoke execute on function public.write_audit(uuid,text,text,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.write_audit(uuid,text,text,uuid,jsonb) to service_role;

-- NOTIFICATIONS
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text not null,
  body text not null default '',
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
grant select, update on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "Own notifications read" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "Own notifications mark read" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.notify(_user uuid, _title text, _body text, _link text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications(user_id, title, body, link) values (_user, _title, _body, _link)
$$;
revoke execute on function public.notify(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.notify(uuid,text,text,text) to service_role;

-- SIGNUP: profile + self-selectable non-privileged role
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare _r text := new.raw_user_meta_data->>'requested_role';
begin
  insert into public.profiles(id, full_name, email)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', ''), 120), coalesce(new.email,''));
  insert into public.user_roles(user_id, role)
  values (new.id, case when _r in ('hr','company_admin') then _r::public.app_role else 'candidate'::public.app_role end);
  perform public.write_audit(new.id, 'user.registered', 'user', new.id, jsonb_build_object('role', coalesce(_r,'candidate')));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- COMPANIES
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 160),
  domain text not null check (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  registration_number text not null default '',
  status public.company_status not null default 'pending',
  is_demo boolean not null default false,
  created_by uuid,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (domain)
);
create index companies_status_idx on public.companies (status);
create index companies_name_idx on public.companies (lower(name));
grant select on public.companies to authenticated;
grant all on public.companies to service_role;
alter table public.companies enable row level security;
-- company identity (name/domain/status) is non-sensitive and needed for verification
create policy "Signed-in users read companies" on public.companies for select to authenticated using (true);

create table public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null,
  member_role text not null check (member_role in ('admin','hr')),
  created_at timestamptz not null default now(),
  unique (company_id, user_id)
);
create index company_members_user_idx on public.company_members (user_id, company_id);
grant select on public.company_members to authenticated;
grant all on public.company_members to service_role;
alter table public.company_members enable row level security;

create or replace function public.user_company_ids(_admin_only boolean default false)
returns setof uuid language sql stable security definer set search_path = public as $$
  select company_id from public.company_members where user_id = auth.uid() and (not _admin_only or member_role = 'admin')
$$;
revoke execute on function public.user_company_ids(boolean) from public, anon;
grant execute on function public.user_company_ids(boolean) to authenticated, service_role;

create policy "Members read own company members" on public.company_members for select to authenticated
  using (company_id in (select public.user_company_ids(false)) or (select public.has_role((select auth.uid()), 'moderator')));

create table public.company_verification_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  submitted_by uuid not null,
  evidence_note text not null check (char_length(evidence_note) between 10 and 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewer_id uuid,
  decision_note text,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index cvr_company_idx on public.company_verification_requests (company_id, created_at desc);
create index cvr_status_idx on public.company_verification_requests (status);
grant select on public.company_verification_requests to authenticated;
grant all on public.company_verification_requests to service_role;
alter table public.company_verification_requests enable row level security;
create policy "Company admins and moderators read cvr" on public.company_verification_requests for select to authenticated
  using (company_id in (select public.user_company_ids(true)) or (select public.has_role((select auth.uid()), 'moderator')));

-- Official offer records issued by companies
create table public.company_offer_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  offer_reference text not null check (char_length(offer_reference) between 3 and 80),
  verification_code text not null default upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),
  candidate_name text not null,
  designation text not null,
  annual_ctc numeric(14,2) not null check (annual_ctc >= 0),
  issue_date date,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (company_id, offer_reference),
  unique (verification_code)
);
create index cor_ref_idx on public.company_offer_records (offer_reference);
grant select, insert, delete on public.company_offer_records to authenticated;
grant all on public.company_offer_records to service_role;
alter table public.company_offer_records enable row level security;
create policy "Company members read records" on public.company_offer_records for select to authenticated
  using (company_id in (select public.user_company_ids(false)));
create policy "Company admins add records" on public.company_offer_records for insert to authenticated
  with check (company_id in (select public.user_company_ids(true)) and created_by = (select auth.uid()));
create policy "Company admins delete records" on public.company_offer_records for delete to authenticated
  using (company_id in (select public.user_company_ids(true)));

-- OFFER DOCUMENTS (inserted only by trusted server code after hashing)
create table public.offer_documents (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  status public.offer_status not null default 'pending',
  company_id uuid references public.companies(id) on delete set null,
  extraction_status text not null default 'not_started' check (extraction_status in ('not_started','processing','completed','failed','unavailable')),
  last_evaluated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index offer_documents_candidate_idx on public.offer_documents (candidate_id, created_at desc);
create index offer_documents_sha_idx on public.offer_documents (sha256);
create index offer_documents_status_idx on public.offer_documents (status);
create index offer_documents_company_idx on public.offer_documents (company_id);
grant select, delete on public.offer_documents to authenticated;
grant all on public.offer_documents to service_role;
alter table public.offer_documents enable row level security;

create table public.document_fingerprints (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null unique references public.offer_documents(id) on delete cascade,
  sha256 text not null,
  text_shingles text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index document_fingerprints_sha_idx on public.document_fingerprints (sha256);
grant all on public.document_fingerprints to service_role;
alter table public.document_fingerprints enable row level security;
-- no client policies: fingerprints are compared server-side only

create table public.extracted_offer_details (
  document_id uuid primary key references public.offer_documents(id) on delete cascade,
  candidate_name text, company_name text, designation text, department text, location text,
  annual_ctc numeric(14,2), fixed_compensation numeric(14,2), variable_compensation numeric(14,2),
  joining_bonus numeric(14,2), annual_bonus numeric(14,2),
  joining_date date, issue_date date,
  authorized_signatory text, offer_reference text, issuer_email text,
  source text not null default 'manual' check (source in ('manual','ocr','ocr_corrected')),
  raw_text text,
  updated_at timestamptz not null default now()
);
create index eod_ref_idx on public.extracted_offer_details (offer_reference);
grant select on public.extracted_offer_details to authenticated;
grant all on public.extracted_offer_details to service_role;
alter table public.extracted_offer_details enable row level security;

create policy "Candidates read own documents" on public.offer_documents for select to authenticated
  using (candidate_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'moderator')));
create policy "Candidates delete own documents" on public.offer_documents for delete to authenticated
  using (candidate_id = (select auth.uid()));
create policy "Candidates read own details" on public.extracted_offer_details for select to authenticated
  using (document_id in (select id from public.offer_documents where candidate_id = (select auth.uid())) or (select public.has_role((select auth.uid()), 'moderator')));

-- VERIFICATION
create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.offer_documents(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  requested_by uuid not null,
  status public.request_status not null default 'pending',
  decided_by uuid,
  decision_note text,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index vr_company_idx on public.verification_requests (company_id, status);
create index vr_document_idx on public.verification_requests (document_id);
create unique index vr_one_pending on public.verification_requests (document_id, company_id) where status = 'pending';
grant select on public.verification_requests to authenticated;
grant all on public.verification_requests to service_role;
alter table public.verification_requests enable row level security;
create policy "Requester, company or moderator read vr" on public.verification_requests for select to authenticated
  using (requested_by = (select auth.uid()) or company_id in (select public.user_company_ids(false)) or (select public.has_role((select auth.uid()), 'moderator')));

create table public.verification_results (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.offer_documents(id) on delete cascade,
  status public.offer_status not null,
  confidence integer not null check (confidence between 0 and 100),
  summary text not null,
  created_at timestamptz not null default now()
);
create index vres_document_idx on public.verification_results (document_id, created_at desc);
grant select on public.verification_results to authenticated;
grant all on public.verification_results to service_role;
alter table public.verification_results enable row level security;
create policy "Owner or moderator read results" on public.verification_results for select to authenticated
  using (document_id in (select id from public.offer_documents where candidate_id = (select auth.uid())) or (select public.has_role((select auth.uid()), 'moderator')));

create table public.verification_evidence (
  id uuid primary key default gen_random_uuid(),
  result_id uuid not null references public.verification_results(id) on delete cascade,
  rule_code text not null,
  rule_name text not null,
  passed boolean not null,
  severity public.severity not null,
  evidence text not null,
  recommendation text not null,
  created_at timestamptz not null default now()
);
create index vev_result_idx on public.verification_evidence (result_id);
grant select on public.verification_evidence to authenticated;
grant all on public.verification_evidence to service_role;
alter table public.verification_evidence enable row level security;
create policy "Owner or moderator read evidence" on public.verification_evidence for select to authenticated
  using (result_id in (select r.id from public.verification_results r join public.offer_documents d on d.id = r.document_id where d.candidate_id = (select auth.uid())) or (select public.has_role((select auth.uid()), 'moderator')));

-- CONSENT
create table public.consent_requests (
  id uuid primary key default gen_random_uuid(),
  hr_user_id uuid not null,
  company_id uuid not null references public.companies(id) on delete cascade,
  candidate_id uuid not null,
  document_id uuid references public.offer_documents(id) on delete cascade,
  purpose text not null check (char_length(purpose) between 10 and 500),
  requested_fields text[] not null,
  status public.consent_status not null default 'pending',
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index consent_requests_candidate_idx on public.consent_requests (candidate_id, created_at desc);
create index consent_requests_hr_idx on public.consent_requests (hr_user_id, created_at desc);
grant select on public.consent_requests to authenticated;
grant all on public.consent_requests to service_role;
alter table public.consent_requests enable row level security;
create policy "Parties read consent requests" on public.consent_requests for select to authenticated
  using (candidate_id = (select auth.uid()) or hr_user_id = (select auth.uid()));

create table public.consent_permissions (
  id uuid primary key default gen_random_uuid(),
  consent_request_id uuid not null unique references public.consent_requests(id) on delete cascade,
  granted_fields text[] not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index consent_permissions_expiry_idx on public.consent_permissions (expires_at);
grant select on public.consent_permissions to authenticated;
grant all on public.consent_permissions to service_role;
alter table public.consent_permissions enable row level security;
create policy "Parties read permissions" on public.consent_permissions for select to authenticated
  using (consent_request_id in (select id from public.consent_requests where candidate_id = (select auth.uid()) or hr_user_id = (select auth.uid())));

create table public.compensation_access_logs (
  id uuid primary key default gen_random_uuid(),
  consent_request_id uuid not null references public.consent_requests(id) on delete cascade,
  hr_user_id uuid not null,
  candidate_id uuid not null,
  fields text[] not null,
  accessed_at timestamptz not null default now()
);
create index cal_candidate_idx on public.compensation_access_logs (candidate_id, accessed_at desc);
grant select on public.compensation_access_logs to authenticated;
grant all on public.compensation_access_logs to service_role;
alter table public.compensation_access_logs enable row level security;
create policy "Parties read access logs" on public.compensation_access_logs for select to authenticated
  using (candidate_id = (select auth.uid()) or hr_user_id = (select auth.uid()));

-- FRAUD
create sequence public.fraud_case_seq start 1001;
create table public.fraud_reports (
  id uuid primary key default gen_random_uuid(),
  case_id text not null unique default ('OT-' || to_char(now(),'YYYY') || '-' || lpad(nextval('public.fraud_case_seq')::text, 5, '0')),
  reporter_id uuid not null,
  category public.fraud_category not null,
  entity_type text not null check (entity_type in ('company','recruiter','document','domain','email')),
  entity_identifier text not null check (char_length(entity_identifier) between 2 and 200),
  description text not null check (char_length(description) between 20 and 4000),
  related_document_id uuid references public.offer_documents(id) on delete set null,
  related_company_id uuid references public.companies(id) on delete set null,
  status public.case_status not null default 'submitted',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index fraud_reports_reporter_idx on public.fraud_reports (reporter_id, created_at desc);
create index fraud_reports_status_idx on public.fraud_reports (status, created_at desc);
create index fraud_reports_company_idx on public.fraud_reports (related_company_id);
grant select, insert on public.fraud_reports to authenticated;
grant usage on sequence public.fraud_case_seq to authenticated;
grant all on public.fraud_reports to service_role;
grant usage on sequence public.fraud_case_seq to service_role;
alter table public.fraud_reports enable row level security;
create policy "Reporter, company or moderator read reports" on public.fraud_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or related_company_id in (select public.user_company_ids(false)) or (select public.has_role((select auth.uid()), 'moderator')));
create policy "Users file reports" on public.fraud_reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and status = 'submitted');

create table public.fraud_evidence (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.fraud_reports(id) on delete cascade,
  uploaded_by uuid not null,
  storage_path text not null unique,
  file_name text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index fraud_evidence_report_idx on public.fraud_evidence (report_id);
grant select, insert on public.fraud_evidence to authenticated;
grant all on public.fraud_evidence to service_role;
alter table public.fraud_evidence enable row level security;
create policy "Reporter or moderator read evidence" on public.fraud_evidence for select to authenticated
  using (report_id in (select id from public.fraud_reports where reporter_id = (select auth.uid())) or (select public.has_role((select auth.uid()), 'moderator')));
create policy "Reporter adds evidence" on public.fraud_evidence for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and report_id in (select id from public.fraud_reports where reporter_id = (select auth.uid()))
    and storage_path like ((select auth.uid())::text || '/%'));

create table public.fraud_investigations (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.fraud_reports(id) on delete cascade,
  actor_id uuid not null,
  from_status public.case_status not null,
  to_status public.case_status not null,
  note text not null,
  created_at timestamptz not null default now()
);
create index fraud_inv_report_idx on public.fraud_investigations (report_id, created_at);
grant select on public.fraud_investigations to authenticated;
grant all on public.fraud_investigations to service_role;
alter table public.fraud_investigations enable row level security;
create policy "Reporter or moderator read investigations" on public.fraud_investigations for select to authenticated
  using (report_id in (select id from public.fraud_reports where reporter_id = (select auth.uid())) or (select public.has_role((select auth.uid()), 'moderator')));

create table public.fraud_registry (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references public.fraud_reports(id) on delete restrict,
  case_id text not null,
  entity_type text not null,
  entity_identifier text not null,
  finding_summary text not null,
  evidence_refs uuid[] not null default '{}',
  investigation_date date not null default current_date,
  reviewer_id uuid not null,
  decision_status text not null default 'substantiated' check (decision_status in ('substantiated','withdrawn')),
  appeal_status text not null default 'none' check (appeal_status in ('none','pending','upheld','overturned')),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index fraud_registry_entity_idx on public.fraud_registry (lower(entity_identifier));
grant select on public.fraud_registry to authenticated;
grant all on public.fraud_registry to service_role;
alter table public.fraud_registry enable row level security;
create policy "Signed-in users read registry" on public.fraud_registry for select to authenticated using (decision_status = 'substantiated' or (select public.has_role((select auth.uid()), 'moderator')));

create table public.fraud_appeals (
  id uuid primary key default gen_random_uuid(),
  registry_id uuid not null references public.fraud_registry(id) on delete cascade,
  appellant_id uuid not null,
  reason text not null check (char_length(reason) between 20 and 4000),
  status text not null default 'pending' check (status in ('pending','upheld','overturned')),
  decided_by uuid,
  decision_note text,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index fraud_appeals_status_idx on public.fraud_appeals (status, created_at);
create index fraud_appeals_appellant_idx on public.fraud_appeals (appellant_id);
create unique index fraud_appeals_one_pending on public.fraud_appeals (registry_id) where status = 'pending';
grant select on public.fraud_appeals to authenticated;
grant all on public.fraud_appeals to service_role;
alter table public.fraud_appeals enable row level security;
create policy "Appellant or moderator read appeals" on public.fraud_appeals for select to authenticated
  using (appellant_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'moderator')));

-- PROFILES policies (after company tables exist)
create policy "Own profile read" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'moderator')));
create policy "Own profile update" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- ============ TRUSTED WORKFLOW FUNCTIONS ============

-- Company registration
create or replace function public.register_company(_name text, _domain text, _reg text, _evidence text)
returns uuid language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _cid uuid;
begin
  if _uid is null or not public.has_role(_uid,'company_admin') then raise exception 'Only company administrators can register a company'; end if;
  insert into public.companies(name, domain, registration_number, created_by) values (trim(_name), lower(trim(_domain)), trim(coalesce(_reg,'')), _uid) returning id into _cid;
  insert into public.company_members(company_id, user_id, member_role) values (_cid, _uid, 'admin');
  insert into public.company_verification_requests(company_id, submitted_by, evidence_note) values (_cid, _uid, _evidence);
  perform public.write_audit(_uid, 'company.registered', 'company', _cid, jsonb_build_object('domain', lower(trim(_domain))));
  return _cid;
end $$;

create or replace function public.review_company(_request_id uuid, _approve boolean, _note text)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _req record;
begin
  if not public.has_role(_uid,'moderator') then raise exception 'Not authorized'; end if;
  if char_length(coalesce(_note,'')) < 5 then raise exception 'A reasoned decision note is required'; end if;
  select * into _req from public.company_verification_requests where id = _request_id and status = 'pending' for update;
  if not found then raise exception 'Request not found or already decided'; end if;
  update public.company_verification_requests set status = case when _approve then 'approved' else 'rejected' end, reviewer_id = _uid, decision_note = _note, decided_at = now() where id = _request_id;
  update public.companies set status = case when _approve then 'verified'::public.company_status else 'rejected'::public.company_status end,
    verified_at = case when _approve then now() else null end, updated_at = now() where id = _req.company_id;
  perform public.notify(_req.submitted_by, case when _approve then 'Company verified' else 'Company verification rejected' end, _note, '/company');
  perform public.write_audit(_uid, case when _approve then 'company.verified' else 'company.rejected' end, 'company', _req.company_id, '{}'::jsonb);
end $$;

create or replace function public.set_company_suspension(_company_id uuid, _suspend boolean, _note text)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid();
begin
  if not public.has_role(_uid,'moderator') then raise exception 'Not authorized'; end if;
  if char_length(coalesce(_note,'')) < 5 then raise exception 'A reason is required'; end if;
  update public.companies set status = case when _suspend then 'suspended'::public.company_status else 'verified'::public.company_status end, updated_at = now() where id = _company_id;
  perform public.write_audit(_uid, case when _suspend then 'company.suspended' else 'company.reinstated' end, 'company', _company_id, jsonb_build_object('reason', left(_note,200)));
end $$;

create or replace function public.add_company_member(_company_id uuid, _email text)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _target uuid;
begin
  if not exists (select 1 from public.company_members where company_id = _company_id and user_id = _uid and member_role = 'admin') then raise exception 'Not authorized'; end if;
  select id into _target from public.profiles where lower(email) = lower(trim(_email));
  if _target is null or not public.has_role(_target,'hr') then raise exception 'No HR account found for that email'; end if;
  insert into public.company_members(company_id, user_id, member_role) values (_company_id, _target, 'hr') on conflict do nothing;
  perform public.notify(_target, 'Added to a company', 'You were added as an HR member.', '/dashboard');
  perform public.write_audit(_uid, 'company.member_added', 'company', _company_id, jsonb_build_object('member', _target));
end $$;

create or replace function public.remove_company_member(_member_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _m record;
begin
  select * into _m from public.company_members where id = _member_id;
  if not found or not exists (select 1 from public.company_members where company_id = _m.company_id and user_id = _uid and member_role = 'admin') then raise exception 'Not authorized'; end if;
  if _m.member_role = 'admin' then raise exception 'Cannot remove an administrator'; end if;
  delete from public.company_members where id = _member_id;
  perform public.write_audit(_uid, 'company.member_removed', 'company', _m.company_id, jsonb_build_object('member', _m.user_id));
end $$;

create or replace function public.list_company_members(_company_id uuid)
returns table(id uuid, user_id uuid, member_role text, full_name text, email text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.user_id, m.member_role, p.full_name, p.email, m.created_at from public.company_members m join public.profiles p on p.id = m.user_id
  where m.company_id = _company_id and _company_id in (select public.user_company_ids(false)) order by m.created_at
$$;

-- Consent workflow
create or replace function public.request_compensation_access(_candidate_email text, _purpose text, _fields text[])
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _cid uuid; _company uuid; _cand uuid;
  _allowed text[] := array['total_ctc','fixed','variable','joining_bonus','annual_bonus','job_title','company','location','verification_status'];
begin
  if not public.has_role(_uid,'hr') then raise exception 'Only HR professionals can request access'; end if;
  select m.company_id into _company from public.company_members m join public.companies c on c.id = m.company_id
    where m.user_id = _uid and c.status = 'verified' limit 1;
  if _company is null then raise exception 'You must belong to a verified company to request access'; end if;
  if _fields is null or array_length(_fields,1) is null or not (_fields <@ _allowed) then raise exception 'Invalid field selection'; end if;
  if char_length(coalesce(_purpose,'')) < 10 then raise exception 'Please state the purpose (at least 10 characters)'; end if;
  if (select count(*) from public.consent_requests where hr_user_id = _uid and created_at > now() - interval '1 hour') >= 20 then raise exception 'Rate limit reached. Try again later.'; end if;
  select id into _cand from public.profiles where lower(email) = lower(trim(_candidate_email));
  -- respond identically whether or not the candidate exists, to avoid account enumeration
  if _cand is null or not public.has_role(_cand,'candidate') then return; end if;
  insert into public.consent_requests(hr_user_id, company_id, candidate_id, purpose, requested_fields) values (_uid, _company, _cand, _purpose, _fields) returning id into _cid;
  perform public.notify(_cand, 'New compensation access request', 'An HR professional requested access to selected offer details.', '/consents');
  perform public.write_audit(_uid, 'consent.requested', 'consent_request', _cid, jsonb_build_object('fields', _fields));
end $$;

create or replace function public.decide_consent(_request_id uuid, _approve boolean, _fields text[], _document_id uuid, _days integer)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _req record;
begin
  select * into _req from public.consent_requests where id = _request_id and candidate_id = _uid and status = 'pending' for update;
  if not found then raise exception 'Request not found'; end if;
  if not _approve then
    update public.consent_requests set status = 'rejected', decided_at = now() where id = _request_id;
    perform public.notify(_req.hr_user_id, 'Access request declined', 'The candidate declined your request.', '/consents');
    perform public.write_audit(_uid, 'consent.rejected', 'consent_request', _request_id, '{}'::jsonb);
    return;
  end if;
  if _fields is null or array_length(_fields,1) is null or not (_fields <@ _req.requested_fields) then raise exception 'You can only share fields that were requested'; end if;
  if _days not in (1,7,30,90) then raise exception 'Invalid duration'; end if;
  if not exists (select 1 from public.offer_documents where id = _document_id and candidate_id = _uid) then raise exception 'Choose one of your offers to share'; end if;
  update public.consent_requests set status = 'approved', decided_at = now(), document_id = _document_id where id = _request_id;
  insert into public.consent_permissions(consent_request_id, granted_fields, expires_at) values (_request_id, _fields, now() + make_interval(days => _days));
  perform public.notify(_req.hr_user_id, 'Access granted', 'The candidate shared selected offer details with you.', '/consents');
  perform public.write_audit(_uid, 'consent.granted', 'consent_request', _request_id, jsonb_build_object('fields', _fields, 'days', _days));
end $$;

create or replace function public.revoke_consent(_request_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _req record;
begin
  select * into _req from public.consent_requests where id = _request_id and candidate_id = _uid and status = 'approved' for update;
  if not found then raise exception 'Active permission not found'; end if;
  update public.consent_requests set status = 'revoked' where id = _request_id;
  update public.consent_permissions set revoked_at = now() where consent_request_id = _request_id;
  perform public.notify(_req.hr_user_id, 'Access revoked', 'A candidate revoked your access to shared details.', '/consents');
  perform public.write_audit(_uid, 'consent.revoked', 'consent_request', _request_id, '{}'::jsonb);
end $$;

-- The only path for HR to read compensation: field-filtered, consent-checked, logged.
create or replace function public.get_shared_compensation(_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _req record; _perm record; _d record; _doc record; _out jsonb := '{}'::jsonb;
begin
  select * into _req from public.consent_requests where id = _request_id and hr_user_id = _uid;
  if not found or _req.status <> 'approved' then raise exception 'Access not authorized'; end if;
  select * into _perm from public.consent_permissions where consent_request_id = _request_id;
  if not found or _perm.revoked_at is not null or _perm.expires_at <= now() then raise exception 'Access expired or revoked'; end if;
  select * into _d from public.extracted_offer_details where document_id = _req.document_id;
  select * into _doc from public.offer_documents where id = _req.document_id;
  if 'total_ctc' = any(_perm.granted_fields) then _out := _out || jsonb_build_object('total_ctc', _d.annual_ctc); end if;
  if 'fixed' = any(_perm.granted_fields) then _out := _out || jsonb_build_object('fixed', _d.fixed_compensation); end if;
  if 'variable' = any(_perm.granted_fields) then _out := _out || jsonb_build_object('variable', _d.variable_compensation); end if;
  if 'joining_bonus' = any(_perm.granted_fields) then _out := _out || jsonb_build_object('joining_bonus', _d.joining_bonus); end if;
  if 'annual_bonus' = any(_perm.granted_fields) then _out := _out || jsonb_build_object('annual_bonus', _d.annual_bonus); end if;
  if 'job_title' = any(_perm.granted_fields) then _out := _out || jsonb_build_object('job_title', _d.designation); end if;
  if 'company' = any(_perm.granted_fields) then _out := _out || jsonb_build_object('company', _d.company_name); end if;
  if 'location' = any(_perm.granted_fields) then _out := _out || jsonb_build_object('location', _d.location); end if;
  if 'verification_status' = any(_perm.granted_fields) then _out := _out || jsonb_build_object('verification_status', _doc.status); end if;
  insert into public.compensation_access_logs(consent_request_id, hr_user_id, candidate_id, fields) values (_request_id, _uid, _req.candidate_id, _perm.granted_fields);
  perform public.write_audit(_uid, 'compensation.accessed', 'consent_request', _request_id, jsonb_build_object('fields', _perm.granted_fields));
  return jsonb_build_object('fields', _out, 'expires_at', _perm.expires_at);
end $$;

-- Fraud moderation
create or replace function public.moderate_report(_report_id uuid, _status public.case_status, _note text, _publish_summary text)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _r record; _rid uuid;
begin
  if not public.has_role(_uid,'moderator') then raise exception 'Not authorized'; end if;
  if char_length(coalesce(_note,'')) < 10 then raise exception 'A reasoned decision (at least 10 characters) is required'; end if;
  select * into _r from public.fraud_reports where id = _report_id for update;
  if not found then raise exception 'Case not found'; end if;
  if _status = 'submitted' or _status = 'appealed' then raise exception 'Invalid target status'; end if;
  update public.fraud_reports set status = _status, updated_at = now() where id = _report_id;
  insert into public.fraud_investigations(report_id, actor_id, from_status, to_status, note) values (_report_id, _uid, _r.status, _status, _note);
  if _status = 'substantiated' and _publish_summary is not null then
    if char_length(_publish_summary) < 20 then raise exception 'Registry summary must be at least 20 characters'; end if;
    if not exists (select 1 from public.fraud_evidence where report_id = _report_id) then raise exception 'A registry entry requires at least one evidence file'; end if;
    insert into public.fraud_registry(report_id, case_id, entity_type, entity_identifier, finding_summary, evidence_refs, reviewer_id)
    values (_report_id, _r.case_id, _r.entity_type, _r.entity_identifier, _publish_summary, (select coalesce(array_agg(id), '{}') from public.fraud_evidence where report_id = _report_id), _uid)
    on conflict (report_id) do update set finding_summary = excluded.finding_summary, decision_status = 'substantiated', updated_at = now()
    returning id into _rid;
    perform public.write_audit(_uid, 'registry.published', 'fraud_registry', _rid, jsonb_build_object('case_id', _r.case_id));
  end if;
  perform public.notify(_r.reporter_id, 'Case ' || _r.case_id || ' updated', 'Status: ' || replace(_status::text,'_',' '), '/reports');
  perform public.write_audit(_uid, 'fraud.decision', 'fraud_report', _report_id, jsonb_build_object('status', _status));
end $$;

create or replace function public.submit_appeal(_registry_id uuid, _reason text)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _aid uuid;
begin
  if _uid is null then raise exception 'Not authorized'; end if;
  if char_length(coalesce(_reason,'')) < 20 then raise exception 'Please explain the appeal (at least 20 characters)'; end if;
  if not exists (select 1 from public.fraud_registry where id = _registry_id and decision_status = 'substantiated') then raise exception 'Entry not found'; end if;
  insert into public.fraud_appeals(registry_id, appellant_id, reason) values (_registry_id, _uid, _reason) returning id into _aid;
  update public.fraud_registry set appeal_status = 'pending', updated_at = now() where id = _registry_id;
  update public.fraud_reports set status = 'appealed', updated_at = now() where id = (select report_id from public.fraud_registry where id = _registry_id);
  perform public.write_audit(_uid, 'appeal.submitted', 'fraud_appeal', _aid, '{}'::jsonb);
end $$;

create or replace function public.decide_appeal(_appeal_id uuid, _overturn boolean, _note text)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _a record;
begin
  if not public.has_role(_uid,'moderator') then raise exception 'Not authorized'; end if;
  if char_length(coalesce(_note,'')) < 10 then raise exception 'A reasoned decision is required'; end if;
  select * into _a from public.fraud_appeals where id = _appeal_id and status = 'pending' for update;
  if not found then raise exception 'Appeal not found'; end if;
  update public.fraud_appeals set status = case when _overturn then 'overturned' else 'upheld' end, decided_by = _uid, decision_note = _note, decided_at = now() where id = _appeal_id;
  update public.fraud_registry set appeal_status = case when _overturn then 'overturned' else 'upheld' end,
    decision_status = case when _overturn then 'withdrawn' else decision_status end, updated_at = now() where id = _a.registry_id;
  update public.fraud_reports set status = case when _overturn then 'unsubstantiated'::public.case_status else 'closed'::public.case_status end, updated_at = now()
    where id = (select report_id from public.fraud_registry where id = _a.registry_id);
  perform public.notify(_a.appellant_id, 'Appeal decided', _note, '/registry');
  perform public.write_audit(_uid, case when _overturn then 'appeal.overturned' else 'appeal.upheld' end, 'fraud_appeal', _appeal_id, '{}'::jsonb);
end $$;

-- Audit triggers for client-side inserts
create or replace function public.audit_fraud_report_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin perform public.write_audit(new.reporter_id, 'fraud.reported', 'fraud_report', new.id, jsonb_build_object('case_id', new.case_id, 'category', new.category)); return new; end $$;
create trigger fraud_report_audit after insert on public.fraud_reports for each row execute function public.audit_fraud_report_insert();
create or replace function public.audit_fraud_evidence_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin perform public.write_audit(new.uploaded_by, 'fraud.evidence_added', 'fraud_report', new.report_id, '{}'::jsonb); return new; end $$;
create trigger fraud_evidence_audit after insert on public.fraud_evidence for each row execute function public.audit_fraud_evidence_insert();
create or replace function public.audit_offer_record_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin perform public.write_audit(new.created_by, 'company.offer_record_added', 'company', new.company_id, jsonb_build_object('reference', new.offer_reference)); return new; end $$;
create trigger offer_record_audit after insert on public.company_offer_records for each row execute function public.audit_offer_record_insert();

-- Platform stats for moderators (real counts)
create or replace function public.platform_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(),'moderator') then raise exception 'Not authorized'; end if;
  return jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'companies', (select count(*) from public.companies),
    'verified_companies', (select count(*) from public.companies where status='verified'),
    'offers', (select count(*) from public.offer_documents),
    'verified_offers', (select count(*) from public.offer_documents where status='verified'),
    'flagged_offers', (select count(*) from public.offer_documents where status='flagged'),
    'duplicate_hashes', (select count(*) from (select sha256 from public.offer_documents group by sha256 having count(distinct candidate_id) > 1) d),
    'pending_investigations', (select count(*) from public.fraud_reports where status in ('submitted','under_review','evidence_required','appealed')),
    'substantiated', (select count(*) from public.fraud_reports where status='substantiated'),
    'appeals_pending', (select count(*) from public.fraud_appeals where status='pending'),
    'pending_company_reviews', (select count(*) from public.company_verification_requests where status='pending')
  );
end $$;

do $$ declare f text; begin
  foreach f in array array['register_company(text,text,text,text)','review_company(uuid,boolean,text)','set_company_suspension(uuid,boolean,text)','add_company_member(uuid,text)','remove_company_member(uuid)','list_company_members(uuid)','request_compensation_access(text,text,text[])','decide_consent(uuid,boolean,text[],uuid,integer)','revoke_consent(uuid)','get_shared_compensation(uuid)','moderate_report(uuid,public.case_status,text,text)','submit_appeal(uuid,text)','decide_appeal(uuid,boolean,text)','platform_stats()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.audit_fraud_report_insert() from public, anon, authenticated;
revoke execute on function public.audit_fraud_evidence_insert() from public, anon, authenticated;
revoke execute on function public.audit_offer_record_insert() from public, anon, authenticated;

-- STORAGE policies: owner folder = user id
create policy "Owners upload offer files" on storage.objects for insert to authenticated
  with check (bucket_id = 'offer-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owners read offer files" on storage.objects for select to authenticated
  using (bucket_id = 'offer-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owners delete offer files" on storage.objects for delete to authenticated
  using (bucket_id = 'offer-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Reporters upload evidence" on storage.objects for insert to authenticated
  with check (bucket_id = 'fraud-evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Reporters or moderators read evidence" on storage.objects for select to authenticated
  using (bucket_id = 'fraud-evidence' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.has_role((select auth.uid()), 'moderator'))));

-- DEMO DATA (fictional, clearly labelled)
insert into public.companies(name, domain, registration_number, status, is_demo, verified_at) values
  ('Northwind Analytics (Demo)', 'northwind-demo.example', 'DEMO-U72900KA2019', 'verified', true, now()),
  ('Contoso Systems (Demo)', 'contoso-demo.example', 'DEMO-U74999MH2016', 'verified', true, now()),
  ('Fabrikam Talent (Demo, unverified)', 'fabrikam-demo.example', 'DEMO-PENDING', 'pending', true, null);
insert into public.company_offer_records(company_id, offer_reference, verification_code, candidate_name, designation, annual_ctc, issue_date)
select id, 'NWA-2026-0142', 'DEMOVERIFY01', 'Asha Verma', 'Data Analyst', 1200000, date '2026-10-01' from public.companies where domain = 'northwind-demo.example';
insert into public.company_offer_records(company_id, offer_reference, verification_code, candidate_name, designation, annual_ctc, issue_date)
select id, 'CTS-2026-0077', 'DEMOVERIFY02', 'Rahul Iyer', 'Software Engineer', 1800000, date '2026-09-15' from public.companies where domain = 'contoso-demo.example';
