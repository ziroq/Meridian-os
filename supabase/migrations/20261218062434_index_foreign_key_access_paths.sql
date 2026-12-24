do $$
declare
  fk record;
  index_name text;
  column_list text;
begin
  for fk in
    select
      c.conrelid as table_oid,
      c.conrelid::regclass as table_name,
      c.conname,
      array_agg(k.attnum order by k.ord)::smallint[] as column_numbers,
      array_agg(quote_ident(a.attname) order by k.ord) as column_names
    from pg_constraint c
    join pg_namespace n on n.oid = (select relnamespace from pg_class where oid = c.conrelid)
    cross join lateral unnest(c.conkey) with ordinality as k(attnum,ord)
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
    where c.contype = 'f' and n.nspname = 'public'
    group by c.conrelid,c.conname
  loop
    if not exists (
      select 1
      from pg_index i
      where i.indrelid = fk.table_oid
        and i.indisvalid
        and i.indnkeyatts >= cardinality(fk.column_numbers)
        and (
          select array_agg(key_col.attnum order by key_col.ord)::smallint[]
          from unnest(i.indkey::smallint[]) with ordinality as key_col(attnum,ord)
          where key_col.ord <= cardinality(fk.column_numbers)
        ) = fk.column_numbers
    ) then
      index_name := left('idx_fk_' || replace(fk.table_name::text,'.','_') || '_' || substr(md5(fk.conname),1,10), 63);
      column_list := array_to_string(fk.column_names, ', ');
      execute format('create index if not exists %I on %s (%s)', index_name, fk.table_name, column_list);
    end if;
  end loop;
end $$;
