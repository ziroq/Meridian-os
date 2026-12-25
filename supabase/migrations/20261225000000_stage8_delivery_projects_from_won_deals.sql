-- Applied to live project csprkdsiqbgvcuuiezsb (stage8_delivery_projects_from_won_deals).
-- A won deal creates exactly one project. A project cannot be completed while a
-- milestone is open, and completing it records the date. The overview shows the
-- client, deal value and overdue milestones for members only.

create unique index if not exists projects_one_per_opportunity
  on public.projects (organization_id, opportunity_id)
  where opportunity_id is not null;

create or replace function private.on_opportunity_won_create_project()
returns trigger language plpgsql security definer set search_path to ''
as $$
begin
  if new.stage = 'won' and (tg_op = 'INSERT' or old.stage is distinct from new.stage) then
    insert into public.projects (organization_id, customer_id, opportunity_id, name, status, created_by)
    values (new.organization_id, new.customer_id, new.id, new.title, 'planned', (select auth.uid()))
    on conflict (organization_id, opportunity_id) where opportunity_id is not null do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists opportunities_won_creates_project on public.opportunities;
create trigger opportunities_won_creates_project
  after insert or update of stage on public.opportunities
  for each row execute function private.on_opportunity_won_create_project();

create or replace function private.guard_project_completion()
returns trigger language plpgsql security definer set search_path to ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    if exists (
      select 1 from public.project_milestones m
       where m.project_id = new.id and m.organization_id = new.organization_id and m.status <> 'completed'
    ) then
      raise exception 'A project cannot be completed while milestones are still open' using errcode = '23514';
    end if;
    new.completed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists projects_completion_guard on public.projects;
create trigger projects_completion_guard
  before update of status on public.projects
  for each row execute function private.guard_project_completion();

create or replace function public.project_overview(p_organization_id uuid)
returns table (
  project_id uuid, project_name text, status text, customer_name text,
  deal_amount numeric, currency char(3), open_milestones bigint,
  overdue_milestones bigint, next_milestone text, next_due_at timestamptz
)
language plpgsql stable security invoker set search_path to ''
as $$
begin
  if not public.is_org_member(p_organization_id) then
    raise exception 'Not a member of this workspace' using errcode = '42501';
  end if;
  return query
  select p.id, p.name, p.status, c.name, o.amount, coalesce(o.currency, 'USD'::char(3)),
         (select count(*) from public.project_milestones m where m.project_id = p.id and m.status <> 'completed'),
         (select count(*) from public.project_milestones m where m.project_id = p.id and m.status <> 'completed' and m.due_at < now()),
         (select m.name from public.project_milestones m where m.project_id = p.id and m.status <> 'completed' order by m.due_at nulls last limit 1),
         (select min(m.due_at) from public.project_milestones m where m.project_id = p.id and m.status <> 'completed')
    from public.projects p
    left join public.customers c on c.id = p.customer_id
    left join public.opportunities o on o.id = p.opportunity_id
   where p.organization_id = p_organization_id
   order by p.created_at desc;
end;
$$;

revoke all on function public.project_overview(uuid) from public, anon;
grant execute on function public.project_overview(uuid) to authenticated;
