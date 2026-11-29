create table public.fraud_ai_reviews (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.fraud_reports(id) on delete cascade,
  moderator_id uuid not null,
  model text not null,
  result jsonb not null,
  evidence_snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create index fraud_ai_reviews_report_idx on public.fraud_ai_reviews (report_id, created_at desc);
grant select on public.fraud_ai_reviews to authenticated;
grant all on public.fraud_ai_reviews to service_role;
alter table public.fraud_ai_reviews enable row level security;
create policy "Moderators read AI case reviews" on public.fraud_ai_reviews for select to authenticated
  using ((select public.has_role((select auth.uid()), 'moderator')));

create or replace function public.store_fraud_ai_review(
  _report_id uuid,
  _model text,
  _result jsonb,
  _evidence_snapshot jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare _uid uuid := auth.uid(); _id uuid;
begin
  if not public.has_role(_uid, 'moderator') then raise exception 'Not authorized'; end if;
  if not exists (select 1 from public.fraud_reports where id = _report_id) then raise exception 'Case not found'; end if;
  if _model <> 'openai/gpt-6-astra' then raise exception 'Unsupported review model'; end if;
  if jsonb_typeof(_result) <> 'object' or jsonb_typeof(_evidence_snapshot) <> 'array'
     or jsonb_array_length(_evidence_snapshot) < 1 or jsonb_array_length(_evidence_snapshot) > 6
     or char_length(coalesce(_result ->> 'summary', '')) < 20 then
    raise exception 'Invalid AI review result';
  end if;
  insert into public.fraud_ai_reviews(report_id, moderator_id, model, result, evidence_snapshot)
    values (_report_id, _uid, _model, _result, _evidence_snapshot)
    returning id into _id;
  perform public.write_audit(_uid, 'fraud.ai_review_completed', 'fraud_report', _report_id,
    jsonb_build_object('review_id', _id, 'model', _model, 'evidence_count', jsonb_array_length(_evidence_snapshot)));
  return _id;
end $$;
revoke execute on function public.store_fraud_ai_review(uuid, text, jsonb, jsonb) from public, anon;
grant execute on function public.store_fraud_ai_review(uuid, text, jsonb, jsonb) to authenticated, service_role;