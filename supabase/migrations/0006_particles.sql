-- Particles: everything the three "particles and interactions" rounds need.

alter table nodes
  add column description       text check (length(description) <= 500),
  add column symbol            text check (length(symbol) <= 16),
  add column colour            text check (colour ~ '^#[0-9a-fA-F]{6}$'),
  add column hidden            boolean not null default false,
  add column sort_order        integer,
  add column excited_at        timestamptz not null default now(),
  add column excite_pending_at timestamptz,
  add column is_sample         boolean not null default false;

-- Where a link came from: words in a particle's text (rebuilt on every save), drawn by hand, or suggested by Claude.
alter table links add column origin text not null default 'manual' check (origin in ('text', 'manual', 'ai'));
update links set origin = case
  when status = 'suggested' then 'ai'
  when status = 'approved' and evidence is not null then 'text'
  else 'manual'
end;

-- Fields hold particles, not notes (old field notes stay until the user deletes them).
create function check_note_not_on_field() returns trigger language plpgsql as $$
begin
  if (select level from nodes where id = new.node_id) = 'field' then
    raise exception 'Fields hold particles, not notes';
  end if;
  return new;
end $$;

create trigger notes_not_on_fields
  before insert on notes
  for each row execute function check_note_not_on_field();
