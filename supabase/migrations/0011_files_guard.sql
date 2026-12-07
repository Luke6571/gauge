-- Files count towards a storage limit everyone shares, so only the server records them.

-- 1. People may move their own files between notes and delete them, but not make them up or change their size.
revoke insert, update on files from anon, authenticated;
grant update (node_id, note_id) on files to authenticated;

-- 2. A file's key is exactly owner/uuid.ext: no "..", which storage would follow into someone else's folder.
alter table files drop constraint files_key_owner;
alter table files add constraint files_key_owner
  check (key ~ ('^' || owner_id::text || '/[0-9a-f-]{36}(\.[a-z0-9]{1,10})?$')) not valid;

-- 3. The upload limit, 200 MB.
alter table files add constraint files_size_max check (size <= 209715200) not valid;
