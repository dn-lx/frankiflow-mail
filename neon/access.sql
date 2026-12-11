-- Access rules for the Neon database, ported from the Supabase project. Run once, as the database owner.
\set ON_ERROR_STOP on
begin;

-- Logins are new on Neon, so user ids no longer point at the copied Supabase users.
do $$ declare r record; begin
  for r in select conrelid::regclass as t, conname from pg_constraint
    where contype='f' and connamespace='public'::regnamespace and confrelid::regclass::text='supabase_auth_stub.users'
  loop execute format('alter table %s drop constraint %I', r.t, r.conname); end loop;
end $$;

-- Lets the Netlify functions ask the database who the caller is.
-- Keep the `return` form: API roles have no USAGE on schema auth, so a quoted body fails.
create or replace function public.frankiflow_mail_current_user() returns uuid
  language sql stable return auth.uid()::uuid;

CREATE OR REPLACE FUNCTION public.frankiflow_mail_can_access_account(p_account_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.frankiflow_mail_user_accounts ua
    join public.frankiflow_mail_users u on u.user_id=ua.user_id and u.active=true
    where ua.user_id=(select auth.uid())::uuid
      and ua.account_id=p_account_id
  );
$function$;

CREATE OR REPLACE FUNCTION public.frankiflow_mail_can_send_from_account(p_account_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.frankiflow_mail_user_accounts ua
    join public.frankiflow_mail_users u on u.user_id=ua.user_id and u.active=true
    where ua.user_id=(select auth.uid())::uuid
      and ua.account_id=p_account_id
      and ua.can_send=true
  );
$function$;

CREATE OR REPLACE FUNCTION public.frankiflow_mail_apply_account_label()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_address text;
  v_system_key text;
  v_label_id uuid;
begin
  if new.direction <> 'inbound' or new.account_id is null then
    return new;
  end if;

  select address into v_address
  from public.frankiflow_mail_accounts
  where id = new.account_id;

  v_system_key := case lower(coalesce(v_address,''))
    when 'info@frankiflow.de' then 'account_info'
    when 'mail@frankiflow.de' then 'account_mail'
    else null
  end;

  if v_system_key is null then
    return new;
  end if;

  select id into v_label_id
  from public.frankiflow_mail_labels
  where system_key = v_system_key;

  if v_label_id is not null then
    insert into public.frankiflow_mail_message_labels(message_id,label_id)
    values(new.id,v_label_id)
    on conflict do nothing;
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.frankiflow_mail_protect_system_labels()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if old.system_key is not null then
    raise exception 'Automatic mailbox labels cannot be deleted';
  end if;
  return old;
end;
$function$;

CREATE OR REPLACE FUNCTION public.sync_frankiflow_mail_test_label()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  test_label_id uuid;
  is_test boolean;
begin
  select id into test_label_id
  from public.frankiflow_mail_labels
  where system_key = 'testing' or lower(name) = 'test'
  order by case when system_key = 'testing' then 0 else 1 end
  limit 1;

  if test_label_id is null then
    return new;
  end if;

  is_test :=
    coalesce(new.subject,'') ~* '^(re:\s*)*test(\s|$)'
    or coalesce(new.subject,'') ilike '%FrankiFlow System Test%'
    or coalesce(new.subject,'') ilike '%FrankiFlow Reply-To Test%';

  if is_test then
    insert into public.frankiflow_mail_message_labels (message_id,label_id)
    values (new.id,test_label_id)
    on conflict do nothing;
  else
    delete from public.frankiflow_mail_message_labels
    where message_id = new.id and label_id = test_label_id;
  end if;

  return new;
end;
$function$;

create or replace trigger frankiflow_mail_account_label_trigger AFTER INSERT OR UPDATE OF account_id, direction ON public.frankiflow_mail_messages FOR EACH ROW EXECUTE FUNCTION frankiflow_mail_apply_account_label();
create or replace trigger frankiflow_mail_protect_system_labels_trigger BEFORE DELETE ON public.frankiflow_mail_labels FOR EACH ROW EXECUTE FUNCTION frankiflow_mail_protect_system_labels();
create or replace trigger frankiflow_mail_test_label_sync AFTER INSERT OR UPDATE OF subject ON public.frankiflow_mail_messages FOR EACH ROW EXECUTE FUNCTION sync_frankiflow_mail_test_label();

alter table public.frankiflow_mail_messages enable row level security;
revoke all on public.frankiflow_mail_messages from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_messages to authenticated;
create policy "mail users can update assigned messages" on public.frankiflow_mail_messages for update to authenticated using (frankiflow_mail_can_access_account(account_id)) with check (frankiflow_mail_can_access_account(account_id));
create policy "mail users can delete assigned messages" on public.frankiflow_mail_messages for delete to authenticated using (frankiflow_mail_can_access_account(account_id));
create policy "mail users can create assigned messages" on public.frankiflow_mail_messages for insert to authenticated with check (frankiflow_mail_can_send_from_account(account_id));
create policy "mail users can read assigned messages" on public.frankiflow_mail_messages for select to authenticated using (frankiflow_mail_can_access_account(account_id));

alter table public.frankiflow_mail_users enable row level security;
revoke all on public.frankiflow_mail_users from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_users to authenticated;
create policy "mail user can read self" on public.frankiflow_mail_users for select to authenticated using ((((select auth.uid())::uuid = user_id) AND (active = true)));

alter table public.frankiflow_mail_threads enable row level security;
revoke all on public.frankiflow_mail_threads from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_threads to authenticated;
create policy "mail users can create threads" on public.frankiflow_mail_threads for insert to authenticated with check ((EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true)))));
create policy "mail users can read assigned threads" on public.frankiflow_mail_threads for select to authenticated using ((EXISTS ( SELECT 1
   FROM frankiflow_mail_messages m
  WHERE ((m.thread_id = frankiflow_mail_threads.id) AND frankiflow_mail_can_access_account(m.account_id)))));
create policy "mail users can update assigned threads" on public.frankiflow_mail_threads for update to authenticated using ((EXISTS ( SELECT 1
   FROM frankiflow_mail_messages m
  WHERE ((m.thread_id = frankiflow_mail_threads.id) AND frankiflow_mail_can_access_account(m.account_id))))) with check ((EXISTS ( SELECT 1
   FROM frankiflow_mail_messages m
  WHERE ((m.thread_id = frankiflow_mail_threads.id) AND frankiflow_mail_can_access_account(m.account_id)))));

alter table public.frankiflow_mail_labels enable row level security;
revoke all on public.frankiflow_mail_labels from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_labels to authenticated;
create policy "mail users manage labels" on public.frankiflow_mail_labels for all to authenticated using ((EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true))))) with check ((EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true)))));

alter table public.frankiflow_mail_contacts enable row level security;
revoke all on public.frankiflow_mail_contacts from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_contacts to authenticated;
create policy "mail users manage contacts" on public.frankiflow_mail_contacts for all to authenticated using ((EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true))))) with check ((EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true)))));

alter table public.frankiflow_mail_templates enable row level security;
revoke all on public.frankiflow_mail_templates from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_templates to authenticated;
create policy "mail users read templates" on public.frankiflow_mail_templates for select to authenticated using ((is_shared OR (created_by = (select auth.uid())::uuid)));
create policy "mail users create templates" on public.frankiflow_mail_templates for insert to authenticated with check (((created_by = (select auth.uid())::uuid) AND (EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true))))));
create policy "mail users update templates" on public.frankiflow_mail_templates for update to authenticated using ((created_by = (select auth.uid())::uuid)) with check ((created_by = (select auth.uid())::uuid));
create policy "mail users delete templates" on public.frankiflow_mail_templates for delete to authenticated using ((created_by = (select auth.uid())::uuid));

alter table public.frankiflow_mail_settings enable row level security;
revoke all on public.frankiflow_mail_settings from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_settings to authenticated;
create policy "mail user manages own settings" on public.frankiflow_mail_settings for all to authenticated using ((user_id = (select auth.uid())::uuid)) with check ((user_id = (select auth.uid())::uuid));

alter table public.frankiflow_mail_filters enable row level security;
revoke all on public.frankiflow_mail_filters from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_filters to authenticated;
create policy "mail users read own filters" on public.frankiflow_mail_filters for select to authenticated using ((created_by = (select auth.uid())::uuid));
create policy "mail users create own filters" on public.frankiflow_mail_filters for insert to authenticated with check (((created_by = (select auth.uid())::uuid) AND (EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true))))));
create policy "mail users update own filters" on public.frankiflow_mail_filters for update to authenticated using ((created_by = (select auth.uid())::uuid)) with check ((created_by = (select auth.uid())::uuid));
create policy "mail users delete own filters" on public.frankiflow_mail_filters for delete to authenticated using ((created_by = (select auth.uid())::uuid));

alter table public.frankiflow_mail_signatures enable row level security;
revoke all on public.frankiflow_mail_signatures from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_signatures to authenticated;
create policy "mail users read own signatures" on public.frankiflow_mail_signatures for select to authenticated using (((user_id = (select auth.uid())::uuid) AND (EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true))))));
create policy "mail users create own signatures" on public.frankiflow_mail_signatures for insert to authenticated with check (((user_id = (select auth.uid())::uuid) AND (EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true))))));
create policy "mail users update own signatures" on public.frankiflow_mail_signatures for update to authenticated using ((user_id = (select auth.uid())::uuid)) with check ((user_id = (select auth.uid())::uuid));
create policy "mail users delete own signatures" on public.frankiflow_mail_signatures for delete to authenticated using ((user_id = (select auth.uid())::uuid));

alter table public.frankiflow_mail_push_subscriptions enable row level security;
revoke all on public.frankiflow_mail_push_subscriptions from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_push_subscriptions to authenticated;
create policy "mail users can read own push subscriptions" on public.frankiflow_mail_push_subscriptions for select to authenticated using ((((select auth.uid())::uuid = user_id) AND (EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true))))));
create policy "mail users can insert own push subscriptions" on public.frankiflow_mail_push_subscriptions for insert to authenticated with check ((((select auth.uid())::uuid = user_id) AND (EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true))))));
create policy "mail users can update own push subscriptions" on public.frankiflow_mail_push_subscriptions for update to authenticated using ((((select auth.uid())::uuid = user_id) AND (EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true)))))) with check ((((select auth.uid())::uuid = user_id) AND (EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true))))));
create policy "mail users can delete own push subscriptions" on public.frankiflow_mail_push_subscriptions for delete to authenticated using ((((select auth.uid())::uuid = user_id) AND (EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true))))));

alter table public.frankiflow_mail_events enable row level security;
revoke all on public.frankiflow_mail_events from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_events to authenticated;
create policy "mail users manage own events" on public.frankiflow_mail_events for all to authenticated using ((((select auth.uid())::uuid = user_id) AND (EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true)))))) with check ((((select auth.uid())::uuid = user_id) AND (EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true))))));

alter table public.frankiflow_mail_meetings enable row level security;
revoke all on public.frankiflow_mail_meetings from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_meetings to authenticated;
create policy "mail users can read meetings" on public.frankiflow_mail_meetings for select to authenticated using ((EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true)))));
create policy "mail users can create meetings" on public.frankiflow_mail_meetings for insert to authenticated with check (((created_by = (select auth.uid())::uuid) AND (EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true))))));
create policy "mail users can update meetings" on public.frankiflow_mail_meetings for update to authenticated using ((EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true))))) with check ((EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true)))));
create policy "mail users can delete meetings" on public.frankiflow_mail_meetings for delete to authenticated using ((EXISTS ( SELECT 1
   FROM frankiflow_mail_users u
  WHERE ((u.user_id = (select auth.uid())::uuid) AND (u.active = true)))));

alter table public.frankiflow_mail_user_accounts enable row level security;
revoke all on public.frankiflow_mail_user_accounts from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_user_accounts to authenticated;
create policy "mail user reads own account links" on public.frankiflow_mail_user_accounts for select to authenticated using ((user_id = (select auth.uid())::uuid));

alter table public.frankiflow_mail_accounts enable row level security;
revoke all on public.frankiflow_mail_accounts from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_accounts to authenticated;
create policy "mail users can read assigned accounts" on public.frankiflow_mail_accounts for select to authenticated using (frankiflow_mail_can_access_account(id));

alter table public.frankiflow_mail_attachments enable row level security;
revoke all on public.frankiflow_mail_attachments from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_attachments to authenticated;
create policy "mail users can create assigned attachments" on public.frankiflow_mail_attachments for insert to authenticated with check ((EXISTS ( SELECT 1
   FROM frankiflow_mail_messages m
  WHERE ((m.id = frankiflow_mail_attachments.message_id) AND frankiflow_mail_can_send_from_account(m.account_id)))));
create policy "mail users can read assigned attachments" on public.frankiflow_mail_attachments for select to authenticated using ((EXISTS ( SELECT 1
   FROM frankiflow_mail_messages m
  WHERE ((m.id = frankiflow_mail_attachments.message_id) AND frankiflow_mail_can_access_account(m.account_id)))));
create policy "mail users can delete draft attachments" on public.frankiflow_mail_attachments for delete to authenticated using ((EXISTS ( SELECT 1
   FROM frankiflow_mail_messages m
  WHERE ((m.id = frankiflow_mail_attachments.message_id) AND (m.folder = 'drafts'::text) AND frankiflow_mail_can_send_from_account(m.account_id)))));

alter table public.frankiflow_mail_message_labels enable row level security;
revoke all on public.frankiflow_mail_message_labels from anonymous, authenticated;
grant select, insert, update, delete on public.frankiflow_mail_message_labels to authenticated;
create policy "mail users manage assigned message labels" on public.frankiflow_mail_message_labels for all to authenticated using ((EXISTS ( SELECT 1
   FROM frankiflow_mail_messages m
  WHERE ((m.id = frankiflow_mail_message_labels.message_id) AND frankiflow_mail_can_access_account(m.account_id))))) with check ((EXISTS ( SELECT 1
   FROM frankiflow_mail_messages m
  WHERE ((m.id = frankiflow_mail_message_labels.message_id) AND frankiflow_mail_can_access_account(m.account_id)))));

grant usage on schema public to authenticated;
revoke execute on all functions in schema public from public, anonymous;
grant execute on all functions in schema public to authenticated;
notify pgrst, 'reload schema';
commit;
