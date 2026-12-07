-- Several people, each with their own private notes. Row security already limits everyone to rows they own;
-- this closes the gaps between rows, counts storage across everyone, and gives each person a Claude key.

-- 1. A row may only point at rows with the same owner. Arguments: column, table, column, table…
--    Only references that change are checked: while a page is being deleted, a file can briefly point at a note already gone.
create function check_same_owner() returns trigger language plpgsql as $$
declare
  ref uuid;
  found_it boolean;
begin
  for i in 0 .. tg_nargs - 1 by 2 loop
    ref := (to_jsonb(new) ->> tg_argv[i])::uuid;
    continue when ref is null;
    continue when tg_op = 'UPDATE' and new.owner_id = old.owner_id and ref::text is not distinct from (to_jsonb(old) ->> tg_argv[i]);
    execute format('select exists (select 1 from public.%I where id = $1 and owner_id = $2)', tg_argv[i + 1])
      into found_it using ref, new.owner_id;
    if not found_it then
      raise exception '%.% points at a row with a different owner', tg_table_name, tg_argv[i];
    end if;
  end loop;
  return new;
end $$;

create trigger nodes_same_owner before insert or update of parent_id, owner_id on nodes
  for each row execute function check_same_owner('parent_id', 'nodes');
create trigger notes_same_owner before insert or update of node_id, owner_id on notes
  for each row execute function check_same_owner('node_id', 'nodes');
create trigger links_same_owner before insert or update of source_id, target_id, owner_id on links
  for each row execute function check_same_owner('source_id', 'nodes', 'target_id', 'nodes');
create trigger files_same_owner before insert or update of node_id, note_id, owner_id on files
  for each row execute function check_same_owner('node_id', 'nodes', 'note_id', 'notes');

-- 2. A file is stored under its owner's id, so nobody can claim someone else's stored file.
alter table files add constraint files_key_owner check (key like owner_id::text || '/%') not valid;

-- 3. Bytes used by everyone together, and nothing else about their files.
create function storage_totals() returns table (bucket text, bytes bigint)
language sql stable security definer set search_path = public as $$
  select f.bucket, sum(f.size)::bigint from files f group by f.bucket
$$;
revoke execute on function storage_totals() from public, anon;
grant execute on function storage_totals() to authenticated;

-- 4. Heading search can be limited to one person, for the connector (row security does not apply to it).
drop function search_headings(text, uuid, int);
create function search_headings(q text, exclude_node uuid, lim int default 10, for_owner uuid default null)
returns table (node_id uuid, block_id text, heading text)
language sql stable security invoker as $$
  select n.node_id, h ->> 'id', t.heading
  from notes n
  cross join lateral jsonb_path_query(n.content, 'strict $.**') as h
  cross join lateral (
    select coalesce(string_agg(x #>> '{}', ''), '') as heading
    from jsonb_path_query(h, 'lax $.content[*].text') as x
  ) t
  where (exclude_node is null or n.node_id <> exclude_node)
    and (for_owner is null or n.owner_id = for_owner)
    and jsonb_typeof(h) = 'object'
    and h ->> 'type' = 'heading'
    and t.heading ilike '%' || q || '%'
  limit lim
$$;
grant execute on function search_headings(text, uuid, int, uuid) to authenticated;

-- 5. One Claude key per person, kept only as a hash. Only the server reads it: row security on, no policies.
create table mcp_tokens (
  user_id    uuid primary key,
  token_hash text not null unique,
  created_at timestamptz not null default now()
);
alter table mcp_tokens enable row level security;
revoke all on mcp_tokens from anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on mcp_tokens to service_role;
  end if;
end $$;
