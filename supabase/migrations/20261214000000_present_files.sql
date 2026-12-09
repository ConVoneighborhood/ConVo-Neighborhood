-- Present from your phone: show photos, screenshots and documents live in a video call,
-- and send files and photos in chats. Files live in a private Supabase Storage bucket.
-- Paths: meet/<meeting id>/<file>  (only people who can join that meeting)
--        chat/<conversation id>/<file>  (only members of that chat)

create or replace function public.cvn_file_ok(p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare parts text[] := string_to_array(p_name, '/');
begin
  if array_length(parts, 1) < 3 or parts[2] !~ '^[0-9a-f-]{36}$' then return false; end if;
  if public.cvn_is_master() then return true; end if;
  if parts[1] = 'meet' then return public.meet_can_join(parts[2]::uuid); end if;
  if parts[1] = 'chat' then return public.chat_is_member(parts[2]::uuid); end if;
  return false;
end $$;
revoke execute on function public.cvn_file_ok(text) from public, anon;
grant execute on function public.cvn_file_ok(text) to authenticated;

-- Chat messages can carry a file.
alter table public.messages
  add column if not exists file_path text,
  add column if not exists file_name text,
  add column if not exists file_type text,
  add column if not exists file_size bigint;

drop policy if exists msg_send on public.messages;
create policy msg_send on public.messages for insert to authenticated with check (
  public.chat_is_member(conversation_id) and sender_id = auth.uid() and kind = 'text'
  and (file_path is null or file_path like 'chat/' || conversation_id::text || '/%'));

-- Show "📎 file" in the inbox preview (body already holds a short label).

do $$ begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('cvn-files', 'cvn-files', false, 26214400, array[
      'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/heic', 'image/heif',
      'application/pdf', 'text/plain', 'text/csv',
      'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'video/mp4', 'video/quicktime', 'audio/mpeg', 'audio/mp4'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

    execute 'drop policy if exists cvn_files_read on storage.objects';
    execute $p$create policy cvn_files_read on storage.objects for select to authenticated
      using (bucket_id = 'cvn-files' and public.cvn_file_ok(name))$p$;
    execute 'drop policy if exists cvn_files_add on storage.objects';
    execute $p$create policy cvn_files_add on storage.objects for insert to authenticated
      with check (bucket_id = 'cvn-files' and public.cvn_file_ok(name))$p$;
    execute 'drop policy if exists cvn_files_remove on storage.objects';
    execute $p$create policy cvn_files_remove on storage.objects for delete to authenticated
      using (bucket_id = 'cvn-files' and (owner_id = auth.uid()::text or public.cvn_is_master()))$p$;
  end if;
end $$;
