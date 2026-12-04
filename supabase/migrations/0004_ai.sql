-- Gauge phase 3: remember when Claude (via the private connector) last went through each page.
alter table notes add column ai_processed_at timestamptz;
create index links_suggested_idx on links (source_id) where status = 'suggested';
