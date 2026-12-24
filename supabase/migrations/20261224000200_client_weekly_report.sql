-- Applied to live project csprkdsiqbgvcuuiezsb (client_weekly_report).
-- What a client can see today: enquiries and their sources, time to first contact
-- (the first move to 'contacted'), unanswered enquiries, qualified leads, and won deals.

create or replace function public.client_weekly_report(p_organization_id uuid, p_from timestamptz, p_to timestamptz)
returns table (
  enquiries bigint,
  enquiries_by_source jsonb,
  contacted bigint,
  unanswered bigint,
  median_minutes_to_first_contact numeric,
  qualified bigint,
  deals_won bigint,
  won_value numeric
)
language plpgsql stable security invoker set search_path to ''
as $$
begin
  if not public.is_org_member(p_organization_id) then
    raise exception 'Not a member of this workspace' using errcode = '42501';
  end if;
  if p_to <= p_from then raise exception 'End must be after start' using errcode = '22023'; end if;

  return query
  with enq as (
    select l.id, l.source, l.created_at, l.status
      from public.leads l
     where l.organization_id = p_organization_id
       and l.created_at >= p_from and l.created_at < p_to
  ),
  first_contact as (
    select e.entity_id as lead_id, min(e.occurred_at) as at
      from public.business_events e
     where e.organization_id = p_organization_id
       and e.event_type = 'lead.status_changed'
       and e.payload ->> 'to_status' = 'contacted'
     group by e.entity_id
  ),
  timed as (
    select enq.id, (extract(epoch from (fc.at - enq.created_at)) / 60.0)::numeric as minutes
      from enq join first_contact fc on fc.lead_id = enq.id
  )
  select
    (select count(*) from enq),
    (select coalesce(jsonb_object_agg(s.source, s.n), '{}'::jsonb)
       from (select source, count(*) as n from enq group by source) s),
    (select count(*) from timed),
    (select count(*) from enq where not exists (select 1 from first_contact fc where fc.lead_id = enq.id)),
    (select percentile_cont(0.5) within group (order by minutes)::numeric from timed),
    (select count(*) from enq where status in ('qualified','converted')),
    (select count(*) from public.opportunities o
       where o.organization_id = p_organization_id and o.stage = 'won' and o.updated_at >= p_from and o.updated_at < p_to),
    (select coalesce(sum(o.amount), 0)::numeric from public.opportunities o
       where o.organization_id = p_organization_id and o.stage = 'won' and o.updated_at >= p_from and o.updated_at < p_to);
end;
$$;

revoke all on function public.client_weekly_report(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.client_weekly_report(uuid, timestamptz, timestamptz) to authenticated;
