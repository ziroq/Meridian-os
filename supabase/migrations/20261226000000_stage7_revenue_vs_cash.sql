-- Applied to live project csprkdsiqbgvcuuiezsb (stage7_revenue_vs_cash).
-- For a date range, per currency: won deal value, invoiced value (issued in range),
-- cash actually collected (payments dated in range), and the part of the invoiced
-- value still uncollected. Members only.

create or replace function public.revenue_vs_cash(p_organization_id uuid, p_from date, p_to date)
returns table (currency char(3), won_value numeric, invoiced_value numeric, cash_collected numeric, uncollected_invoiced numeric)
language plpgsql stable security invoker set search_path to ''
as $$
begin
  if not public.is_org_member(p_organization_id) then
    raise exception 'Not a member of this workspace' using errcode = '42501';
  end if;
  if p_to < p_from then raise exception 'End must not be before start' using errcode = '22023'; end if;
  return query
  with cur as (
    select o.currency from public.opportunities o where o.organization_id = p_organization_id
    union select i.currency from public.invoices i where i.organization_id = p_organization_id
    union select p.currency from public.payments p where p.organization_id = p_organization_id
  )
  select c.currency,
    (select coalesce(sum(o.amount), 0)::numeric from public.opportunities o
      where o.organization_id = p_organization_id and o.currency = c.currency and o.stage = 'won'
        and o.updated_at::date between p_from and p_to),
    (select coalesce(sum(i.total_amount), 0)::numeric from public.invoices i
      where i.organization_id = p_organization_id and i.currency = c.currency
        and i.status not in ('draft','void') and i.issue_date between p_from and p_to),
    (select coalesce(sum(p.amount), 0)::numeric from public.payments p
      where p.organization_id = p_organization_id and p.currency = c.currency
        and p.status = 'recorded' and p.payment_date between p_from and p_to),
    (select coalesce(sum(i.total_amount - i.amount_paid), 0)::numeric from public.invoices i
      where i.organization_id = p_organization_id and i.currency = c.currency
        and i.status not in ('draft','void') and i.issue_date between p_from and p_to)
  from cur c
  order by c.currency;
end;
$$;

revoke all on function public.revenue_vs_cash(uuid, date, date) from public, anon;
grant execute on function public.revenue_vs_cash(uuid, date, date) to authenticated;
