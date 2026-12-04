-- Gauge phase 2a: each node has exactly one page (note); in-text links use link type 'mentions'.

-- 1. Merge nodes that have several notes into the oldest one (content concatenated in creation order).
with ranked as (
  select id, node_id, created_at,
         first_value(id) over (partition by node_id order by created_at, id) as keeper,
         count(*) over (partition by node_id) as n
  from notes
),
merged as (
  select r.keeper,
         jsonb_agg(elem order by r.created_at, r.id, ord) as content,
         string_agg(n.plain_text, E'\n' order by r.created_at, r.id) filter (where ord = 1) as plain_text
  from ranked r
  join notes n on n.id = r.id
  cross join lateral jsonb_array_elements(
    case when jsonb_array_length(n.content) = 0 then '[null]'::jsonb else n.content end
  ) with ordinality as e(elem, ord)
  where r.n > 1
  group by r.keeper
)
update notes t
set content = (select coalesce(jsonb_agg(x) filter (where x <> 'null'::jsonb), '[]'::jsonb) from jsonb_array_elements(m.content) x),
    plain_text = coalesce(m.plain_text, ''),
    updated_at = now()
from merged m
where t.id = m.keeper;

-- 2. Point attachments of the merged-away notes at the keeper, then remove those notes.
with ranked as (
  select id, first_value(id) over (partition by node_id order by created_at, id) as keeper
  from notes
)
update files f set note_id = r.keeper
from ranked r
where f.note_id = r.id and r.id <> r.keeper;

delete from notes n
using (select id, first_value(id) over (partition by node_id order by created_at, id) as keeper from notes) r
where n.id = r.id and r.id <> r.keeper;

-- 3. One page per node from now on.
alter table notes add constraint notes_node_id_key unique (node_id);

-- 4. In-text links.
insert into link_types (name, directed, colour) values ('mentions', true, '#2563eb')
on conflict (name) do nothing;
