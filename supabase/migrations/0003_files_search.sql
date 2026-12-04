-- Gauge phase 2a fixes: loose Phase 1 files move into pages; helpers for file purging and heading search.

-- 1. Every node with node-level files (Phase 1 "Files" section) gets a page, and each loose file
--    is appended to it as an inline block, then attached to that page.
insert into notes (node_id, owner_id, content, plain_text)
select distinct f.node_id, f.owner_id, '[]'::jsonb, ''
from files f
where f.note_id is null and f.node_id is not null
  and not exists (select 1 from notes n where n.node_id = f.node_id);

with loose as (
  select f.id, f.node_id, f.mime, f.original_name, f.created_at
  from files f
  where f.note_id is null and f.node_id is not null
),
blocks as (
  select node_id,
         jsonb_agg(
           jsonb_build_object(
             'id', gen_random_uuid()::text,
             'type', case when mime = 'application/pdf' then 'pdf' when mime like 'image/%' then 'image' else 'file' end,
             'props', jsonb_build_object('url', '/api/files/' || id, 'name', original_name),
             'children', '[]'::jsonb
           ) order by created_at, id
         ) as added
  from loose group by node_id
)
update notes n
set content = n.content || b.added, updated_at = now()
from blocks b
where n.node_id = b.node_id;

update files f
set note_id = n.id
from notes n
where f.note_id is null and f.node_id is not null and n.node_id = f.node_id;

-- 2. Another page (than `exclude_note`) whose document still shows this file, if any.
--    Used before deleting stored files, so copying a block between pages never loses the file.
create or replace function note_referencing_file(file_id uuid, exclude_note uuid)
returns uuid language sql stable security invoker as $$
  select id from notes
  where id is distinct from exclude_note
    and content::text like '%/api/files/' || file_id::text || '%'
  limit 1
$$;

-- 3. Headings (at any depth) whose text matches, for the "Link to page" search. RLS applies (invoker).
create or replace function search_headings(q text, exclude_node uuid, lim int default 10)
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
    and jsonb_typeof(h) = 'object'
    and h ->> 'type' = 'heading'
    and t.heading ilike '%' || q || '%'
  limit lim
$$;

grant execute on function note_referencing_file(uuid, uuid) to authenticated;
grant execute on function search_headings(text, uuid, int) to authenticated;
