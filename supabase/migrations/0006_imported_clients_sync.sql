-- Applied to live Supabase (joibbgpnjwlkwsytfhna) on 2026-12-31 in the SQL editor.
-- Purpose: people in imported_clients also appear in clients (id 'import_<uuid>'), and
-- merge into the real account when lib/current-user.ts sets claimed_by at sign-up.
-- Undo: drop trigger imported_clients_sync on imported_clients;
--       delete from clients where id like 'import\_%';  (check for bookings first)
create or replace function public.phone10(p text) returns text language sql immutable set search_path = public as $f$
  select nullif(right(regexp_replace(coalesce(p,''),'[^0-9]','','g'),10),'')
$f$;

create or replace function public.show_imported_client(i public.imported_clients) returns void language plpgsql set search_path = public as $f$
begin
  if i.claimed_by is not null then return; end if;
  if exists (select 1 from clients c where
       (c.id not like 'import\_%' and (lower(c.email) = i.email_norm or (phone10(c.phone) = i.phone_norm and lower(c.full_name) = lower(i.full_name))))
    or (c.id like 'import\_%' and lower(c.full_name) = lower(coalesce(i.full_name,'')) and lower(c.email) = coalesce(i.email_norm,'') and phone10(c.phone) is not distinct from i.phone_norm)
  ) then return; end if;
  insert into clients (id, full_name, email, phone, admin_notes, created_at)
  values ('import_' || i.id, coalesce(nullif(i.full_name,''),'Guest'), coalesce(i.email,''), i.phone,
    concat_ws(' ', 'Imported from Vagaro.',
      'Customer since ' || (i.raw->>'Customer Since') || '.',
      'Last visit ' || i.last_visit || '.',
      i.total_visits || ' appointments booked.',
      '$' || to_char(nullif(i.total_spent_cents,0)/100.0,'FM999990.00') || ' paid.',
      'No-shows/cancellations: ' || nullif(i.raw->>'No Shows/Cancel','0') || '.',
      'Birthday ' || coalesce(i.raw->>'Birthdate', i.birthday::text) || '.',
      'Address: ' || i.address || '.', 'Tags: ' || i.tags || '.', 'Notes: ' || i.notes),
    coalesce((i.raw->>'Customer Since')::date, current_date))
  on conflict (id) do nothing;
end $f$;

create or replace function public.imported_clients_sync() returns trigger language plpgsql set search_path = public as $f$
declare fk record; old_id text := 'import_' || new.id; ok boolean;
begin
  if tg_op = 'INSERT' then perform show_imported_client(new); return new; end if;
  if new.claimed_by is null or old.claimed_by is not null then return new; end if;
  -- merge only when it is clearly the same person (families can share a phone)
  select lower(c.email) = new.email_norm or lower(c.full_name) = lower(new.full_name) into ok from clients c where c.id = new.claimed_by;
  if not coalesce(ok,false) or not exists (select 1 from clients where id = old_id) then return new; end if;
  for fk in select k.conrelid::regclass t, a.attname col from pg_constraint k join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
            where k.contype = 'f' and k.confrelid = 'public.clients'::regclass loop
    execute format('update %s set %I = $1 where %I = $2', fk.t, fk.col, fk.col) using new.claimed_by, old_id;
  end loop;
  update clients n set admin_notes = o.admin_notes, phone = coalesce(n.phone, o.phone), preferred_staff_id = coalesce(n.preferred_staff_id, o.preferred_staff_id)
    from clients o where n.id = new.claimed_by and o.id = old_id;
  delete from clients where id = old_id;
  return new;
end $f$;

revoke execute on function public.show_imported_client(public.imported_clients), public.imported_clients_sync() from public, anon, authenticated;
drop trigger if exists imported_clients_sync on public.imported_clients;
create trigger imported_clients_sync after insert or update of claimed_by on public.imported_clients for each row execute function public.imported_clients_sync();
