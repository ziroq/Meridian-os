-- Applied to live project csprkdsiqbgvcuuiezsb (intake_multi_channel_source).
-- The front door accepts enquiries from any channel: website, facebook, instagram,
-- phone, email, referral or other. Retried submissions create one lead only.

drop function if exists public.intake_lead(text, text, text, text, text, text);

create or replace function public.intake_lead(
  p_key text, p_name text, p_email text, p_phone text, p_message text, p_submission_id text,
  p_source text default 'website', p_source_detail text default null
) returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_org uuid;
  v_owner uuid;
  v_request uuid;
  v_inserted int;
begin
  select k.organization_id into v_org
    from public.intake_keys k
   where k.key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')
     and k.revoked_at is null;
  if v_org is null then raise exception 'Invalid or revoked intake key' using errcode = '28000'; end if;

  if p_name is null or char_length(btrim(p_name)) not between 2 and 160 then
    raise exception 'Name must be 2 to 160 characters' using errcode = '22023';
  end if;
  if p_email is not null and p_email <> '' and (char_length(p_email) > 254 or p_email !~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then
    raise exception 'Email is not valid' using errcode = '22023';
  end if;
  if p_phone is not null and char_length(p_phone) > 40 then
    raise exception 'Phone must be 40 characters or fewer' using errcode = '22023';
  end if;
  if p_message is not null and char_length(p_message) > 4000 then
    raise exception 'Message must be 4000 characters or fewer' using errcode = '22023';
  end if;
  if p_submission_id is null or char_length(p_submission_id) not between 1 and 80 then
    raise exception 'Submission id is required' using errcode = '22023';
  end if;
  if p_source not in ('website','facebook','instagram','phone','email','referral','other') then
    raise exception 'Source must be one of website, facebook, instagram, phone, email, referral or other' using errcode = '22023';
  end if;
  if p_source_detail is not null and char_length(p_source_detail) > 240 then
    raise exception 'Source detail must be 240 characters or fewer' using errcode = '22023';
  end if;

  select m.user_id into v_owner
    from public.organization_memberships m
   where m.organization_id = v_org and m.role = 'owner'
   order by m.created_at limit 1;

  v_request := md5(v_org::text || ':' || p_submission_id)::uuid;

  insert into public.leads (
    organization_id, full_name, email, phone, source, source_detail, status, notes,
    owner_user_id, created_by, capture_request_id
  ) values (
    v_org, btrim(p_name), nullif(btrim(coalesce(p_email, '')), ''), nullif(btrim(coalesce(p_phone, '')), ''),
    p_source, coalesce(nullif(btrim(coalesce(p_source_detail, '')), ''), 'Enquiry via ' || p_source),
    'new', nullif(btrim(coalesce(p_message, '')), ''),
    v_owner, v_owner, v_request
  )
  on conflict (organization_id, capture_request_id) do nothing;

  get diagnostics v_inserted = row_count;
  return jsonb_build_object('ok', true, 'duplicate', v_inserted = 0);
end;
$$;

revoke all on function public.intake_lead(text, text, text, text, text, text, text, text) from public;
grant execute on function public.intake_lead(text, text, text, text, text, text, text, text) to anon, authenticated;
