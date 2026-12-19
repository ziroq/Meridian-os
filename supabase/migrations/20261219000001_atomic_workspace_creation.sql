create or replace function public.create_workspace(p_name text, p_slug text)
returns public.organizations
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_org public.organizations;
begin
  if v_user_id is null then
    raise exception 'Authentication is required to create a workspace'
      using errcode = '42501';
  end if;

  if p_name is null or char_length(btrim(p_name)) < 2 or char_length(btrim(p_name)) > 120 then
    raise exception 'Workspace name must contain between 2 and 120 characters'
      using errcode = '22023';
  end if;

  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_slug) > 64 then
    raise exception 'Workspace slug is invalid'
      using errcode = '22023';
  end if;

  insert into public.organizations(name, slug, created_by)
  values (btrim(p_name), p_slug, v_user_id)
  returning * into v_org;

  insert into public.organization_memberships(organization_id, user_id, role)
  values (v_org.id, v_user_id, 'owner');

  return v_org;
end;
$function$;

revoke all on function public.create_workspace(text, text) from public;
revoke all on function public.create_workspace(text, text) from anon;
grant execute on function public.create_workspace(text, text) to authenticated;
