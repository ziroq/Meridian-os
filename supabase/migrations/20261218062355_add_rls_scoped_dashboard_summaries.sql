create or replace function public.workspace_record_counts(p_organization_id uuid)
returns table(customer_count bigint, lead_count bigint, open_opportunity_count bigint, active_project_count bigint, open_task_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    (select count(*) from public.customers c where c.organization_id = p_organization_id),
    (select count(*) from public.leads l where l.organization_id = p_organization_id),
    (select count(*) from public.opportunities o where o.organization_id = p_organization_id and o.stage not in ('won','lost')),
    (select count(*) from public.projects p where p.organization_id = p_organization_id and p.status = 'active'),
    (select count(*) from public.tasks t where t.organization_id = p_organization_id and t.status not in ('completed','cancelled'))
  where public.is_org_member(p_organization_id);
$$;

create or replace function public.workspace_cash_summary(p_organization_id uuid)
returns table(currency char(3), open_invoice_count bigint, overdue_invoice_count bigint, outstanding_amount numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    i.currency,
    count(*) filter (where i.status not in ('paid','void','draft') and i.total_amount > i.amount_paid),
    count(*) filter (where i.status not in ('paid','void','draft') and i.total_amount > i.amount_paid and i.due_date < current_date),
    coalesce(sum(i.total_amount - i.amount_paid) filter (where i.status not in ('paid','void','draft') and i.total_amount > i.amount_paid),0)::numeric
  from public.invoices i
  where i.organization_id = p_organization_id
    and public.is_org_member(p_organization_id)
  group by i.currency;
$$;

revoke all on function public.workspace_record_counts(uuid) from public, anon;
revoke all on function public.workspace_cash_summary(uuid) from public, anon;
grant execute on function public.workspace_record_counts(uuid) to authenticated;
grant execute on function public.workspace_cash_summary(uuid) to authenticated;
