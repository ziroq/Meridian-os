-- Applied to live project csprkdsiqbgvcuuiezsb.
-- Lets owners and admins decide workflow approvals from the app.
-- The caller's identity comes from auth.uid(), never from client input.
create or replace function public.decide_my_workflow_approval(p_approval_id uuid, p_decision text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  select organization_id into v_org from public.approvals where id = p_approval_id;
  if v_org is null then
    raise exception 'Approval not found' using errcode = 'P0002';
  end if;
  return public.decide_workflow_approval(v_org, p_approval_id, p_decision, p_note, v_uid);
end;
$$;

revoke all on function public.decide_my_workflow_approval(uuid, text, text) from public, anon;
grant execute on function public.decide_my_workflow_approval(uuid, text, text) to authenticated;
