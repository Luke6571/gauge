-- Neutrinos in the text: a neutrino (detail) may also sit directly under a hadron (topic).
-- Leptons (concept under field) stay allowed; every other level sits exactly one below its parent.
create or replace function check_node_level() returns trigger language plpgsql as $$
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
  if new.level = 'concept' and parent_level = 'field' then
    return new;
  end if;
  if new.level = 'detail' and parent_level = 'topic' then
    return new;
  end if;
  if array_position(enum_range(null::node_level), new.level)
     <> array_position(enum_range(null::node_level), parent_level) + 1 then
    raise exception 'Invalid level: a % cannot sit under a %', new.level, parent_level;
  end if;
  return new;
end $$;
