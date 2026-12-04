-- Gauge: initial schema. Single owner per row, enforced by RLS.
create extension if not exists vector with schema extensions;

create type node_level as enum ('field', 'topic', 'concept', 'detail');

-- ── nodes ────────────────────────────────────────────────────────────────
create table nodes (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  title       text not null check (length(trim(title)) > 0),
  level       node_level not null,
  parent_id   uuid references nodes(id) on delete restrict,
  summary     text,
  embedding   extensions.vector(384),
  is_ghost    boolean not null default false,
  x           double precision,
  y           double precision,
  pinned      boolean not null default false,
  created_by  text not null default 'user' check (created_by in ('user', 'ai')),
  created_at  timestamptz not null default now()
);
create index nodes_parent_idx on nodes(parent_id);
create index nodes_owner_idx on nodes(owner_id);

-- One home per node; a child is exactly one level below its parent.
create function check_node_level() returns trigger language plpgsql as $$
declare
  parent_level node_level;
begin
  if new.level = 'field' then
    if new.parent_id is not null then
      raise exception 'A field cannot have a parent';
    end if;
    return new;
  end if;
  if new.parent_id is null then
    raise exception 'A % needs a parent one level above it', new.level;
  end if;
  select level into parent_level from nodes where id = new.parent_id;
  if parent_level is null then
    raise exception 'Parent node not found';
  end if;
  if array_position(enum_range(null::node_level), new.level)
     <> array_position(enum_range(null::node_level), parent_level) + 1 then
    raise exception 'Invalid level: a % cannot sit under a %', new.level, parent_level;
  end if;
  return new;
end $$;

create trigger nodes_level_check
  before insert or update of level, parent_id on nodes
  for each row execute function check_node_level();

-- ── notes ────────────────────────────────────────────────────────────────
create table notes (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  node_id     uuid not null references nodes(id) on delete cascade,
  content     jsonb not null default '[]'::jsonb,
  plain_text  text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index notes_node_idx on notes(node_id);

-- ── files ────────────────────────────────────────────────────────────────
create table files (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid(),
  node_id        uuid references nodes(id) on delete set null,
  note_id        uuid references notes(id) on delete set null,
  bucket         text not null check (bucket in ('supabase', 'r2', 'b2')),
  key            text not null unique,
  size           bigint not null check (size > 0),
  mime           text not null,
  original_name  text not null,
  extracted_text text,
  created_at     timestamptz not null default now()
);
create index files_node_idx on files(node_id);
create index files_note_idx on files(note_id);

-- ── link types (global, extensible) ──────────────────────────────────────
create table link_types (
  id        uuid primary key default gen_random_uuid(),
  name      text not null unique,
  directed  boolean not null default true,
  colour    text not null default '#888888'
);
insert into link_types (name, directed, colour) values
  ('uses',            true,  '#4f8cff'),
  ('prerequisite_of', true,  '#f5a524'),
  ('derived_from',    true,  '#a855f7'),
  ('example_of',      true,  '#22c55e'),
  ('related',         false, '#94a3b8');

-- ── links ────────────────────────────────────────────────────────────────
create table links (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  source_id   uuid not null references nodes(id) on delete cascade,
  target_id   uuid not null references nodes(id) on delete cascade,
  type_id     uuid not null references link_types(id),
  status      text not null default 'suggested' check (status in ('suggested', 'approved', 'rejected')),
  confidence  real,
  rationale   text,
  evidence    jsonb,
  created_at  timestamptz not null default now(),
  unique (source_id, target_id, type_id),
  check (source_id <> target_id)
);

-- ── AI queue ─────────────────────────────────────────────────────────────
create table jobs (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  kind        text not null,
  status      text not null default 'queued',
  input       jsonb,
  tokens_in   integer not null default 0,
  tokens_out  integer not null default 0,
  error       text,
  created_at  timestamptz not null default now()
);

create table suggestions (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  kind        text not null,
  payload     jsonb not null,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  job_id      uuid references jobs(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- ── storage usage (respects RLS of the caller) ───────────────────────────
create view storage_usage with (security_invoker = true) as
  select bucket, coalesce(sum(size), 0)::bigint as bytes
  from files group by bucket;

-- ── row level security ───────────────────────────────────────────────────
alter table nodes       enable row level security;
alter table notes       enable row level security;
alter table files       enable row level security;
alter table links       enable row level security;
alter table jobs        enable row level security;
alter table suggestions enable row level security;
alter table link_types  enable row level security;

create policy owner_all on nodes       for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on notes       for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on files       for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on links       for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on jobs        for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on suggestions for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy read_all  on link_types  for select to authenticated using (true);
