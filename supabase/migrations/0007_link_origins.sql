-- Round 1 saved text links and AI suggestions without an origin, so they took the default 'manual'.
-- Text links are 'mentions' rows with the linked words as evidence; suggestions are any not-yet-approved row from the AI.
update links set origin = 'text'
where origin = 'manual' and status = 'approved' and evidence is not null
  and type_id = (select id from link_types where name = 'mentions');
update links set origin = 'ai'
where origin = 'manual' and status in ('suggested', 'rejected');
