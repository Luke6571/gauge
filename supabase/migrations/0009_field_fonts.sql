-- The fonts a field and everything in it is set in (the app's FONTS list); null is the original.
alter table nodes add column font text check (length(font) <= 32);
