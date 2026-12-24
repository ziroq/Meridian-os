-- Recovered from supabase_migrations.schema_migrations (applied SQL).
create or replace function private.stage_probability(p_stage text) returns numeric
language sql immutable set search_path to ''
as $$
  select case p_stage
    when 'qualification' then 0.10
    when 'discovery' then 0.25
    when 'proposal' then 0.50
    when 'negotiation' then 0.75
    when 'won' then 1.00
    else 0.00
  end;
$$;

create table public.opportunity_stage_history (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  opportunity_id uuid not null,
  from_stage text,
  to_stage text not null,
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now(),
  foreign key (organization_id, opportunity_id) references public.opportunities(organization_id, id) on delete cascade
);
create index opportunity_stage_history_idx on public.opportunity_stage_history(organization_id, opportunity_id, changed_at);
alter table public.opportunity_stage_history enable row level security;
create policy opportunity_stage_history_members_select on public.opportunity_stage_history
  for select to authenticated using (public.is_org_member(organization_id));
grant select on public.opportunity_stage_history to authenticated;

create or replace function private.on_opportunity_stage_guard() returns trigger
language plpgsql security definer set search_path to ''
as $$
begin
  if new.stage is distinct from old.stage then
    if old.stage in ('won','lost') then
      raise exception 'Closed opportunities cannot change stage' using errcode = '23514';
    end if;
    if new.stage = 'lost' and nullif(trim(coalesce(new.lost_reason, '')), '') is null then
      raise exception 'A lost opportunity needs a reason' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger opportunities_stage_guard before update of stage on public.opportunities
  for each row execute function private.on_opportunity_stage_guard();

create or replace function private.on_opportunity_stage_history() returns trigger
language plpgsql security definer set search_path to ''
as $$
declare
  v_event text;
begin
  if tg_op = 'INSERT' then
    insert into public.opportunity_stage_history (organization_id, opportunity_id, from_stage, to_stage, changed_by, changed_at)
    values (new.organization_id, new.id, null, new.stage, new.created_by, new.created_at);
    perform private.publish_domain_event(new.organization_id, 'opportunity.created', 'opportunity', new.id,
      jsonb_build_object('opportunity_id', new.id, 'title', new.title, 'customer_id', new.customer_id, 'lead_id', new.lead_id, 'stage', new.stage, 'amount', new.amount, 'currency', new.currency),
      'opportunity.created:' || new.id::text, new.created_at);
    return new;
  end if;

  if new.stage is distinct from old.stage then
    insert into public.opportunity_stage_history (organization_id, opportunity_id, from_stage, to_stage, changed_by, changed_at)
    values (new.organization_id, new.id, old.stage, new.stage, (select auth.uid()), now());

    v_event := case new.stage when 'won' then 'opportunity.won' when 'lost' then 'opportunity.lost' else 'opportunity.stage_changed' end;
    perform private.publish_domain_event(new.organization_id, v_event, 'opportunity', new.id,
      jsonb_build_object('opportunity_id', new.id, 'title', new.title, 'customer_id', new.customer_id, 'from_stage', old.stage, 'to_stage', new.stage,
        'amount', new.amount, 'currency', new.currency, 'lost_reason', new.lost_reason),
      v_event || ':' || new.id::text || ':' || new.stage || ':' || new.updated_at::text, now());
  end if;
  return new;
end;
$$;
create trigger opportunities_stage_history_insert after insert on public.opportunities
  for each row execute function private.on_opportunity_stage_history();
create trigger opportunities_stage_history_update after update of stage on public.opportunities
  for each row execute function private.on_opportunity_stage_history();

create or replace function public.convert_lead_to_opportunity(
  p_lead_id uuid, p_title text, p_amount numeric, p_currency char(3), p_expected_close date
) returns uuid
language plpgsql security definer set search_path to ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_lead public.leads%rowtype;
  v_customer uuid;
  v_opp uuid;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select * into v_lead from public.leads where id = p_lead_id;
  if not found then raise exception 'Lead not found' using errcode = 'P0002'; end if;
  if not private.is_org_editor(v_lead.organization_id) then
    raise exception 'Only members and above can convert leads' using errcode = '42501';
  end if;

  if v_lead.status = 'converted' then
    select id into v_opp from public.opportunities
      where organization_id = v_lead.organization_id and lead_id = v_lead.id
      order by created_at limit 1;
    return v_opp;
  end if;

  if v_lead.status = 'disqualified' then
    raise exception 'Disqualified leads cannot become opportunities' using errcode = '23514';
  end if;
  if p_amount is not null and p_amount < 0 then
    raise exception 'Deal value cannot be negative' using errcode = '23514';
  end if;

  if v_lead.customer_id is null then
    insert into public.customers (organization_id, name, email, phone, lifecycle_status, created_by)
    values (v_lead.organization_id, v_lead.full_name, v_lead.email, v_lead.phone, 'lead', v_uid)
    returning id into v_customer;
    update public.leads set customer_id = v_customer where id = v_lead.id;
  else
    v_customer := v_lead.customer_id;
  end if;

  insert into public.opportunities (organization_id, customer_id, lead_id, title, stage, amount, currency, expected_close_at, owner_user_id, created_by)
  values (v_lead.organization_id, v_customer, v_lead.id,
    coalesce(nullif(trim(coalesce(p_title, '')), ''), v_lead.full_name || ' deal'),
    'qualification', p_amount, coalesce(p_currency, 'USD'), p_expected_close, v_lead.owner_user_id, v_uid)
  returning id into v_opp;

  update public.leads set status = 'converted', converted_at = now() where id = v_lead.id;
  return v_opp;
end;
$$;
revoke all on function public.convert_lead_to_opportunity(uuid, text, numeric, char, date) from public, anon;
grant execute on function public.convert_lead_to_opportunity(uuid, text, numeric, char, date) to authenticated;

create or replace function public.revenue_pipeline_summary(p_organization_id uuid)
returns table (stage text, currency char(3), deal_count bigint, amount_total numeric, weighted_total numeric)
language sql stable security invoker set search_path to ''
as $$
  select o.stage, o.currency, count(*), coalesce(sum(o.amount), 0),
         coalesce(sum(o.amount * private.stage_probability(o.stage)), 0)
  from public.opportunities o
  where o.organization_id = p_organization_id
    and public.is_org_member(p_organization_id)
  group by o.stage, o.currency;
$$;
grant execute on function public.revenue_pipeline_summary(uuid) to authenticated;
