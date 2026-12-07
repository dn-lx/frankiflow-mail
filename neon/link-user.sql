-- Moves a mailbox user's old data to their new Neon login.
-- Create the login first (Neon Console > Auth), then run: psql ... -v email=name@example.com -f neon/link-user.sql
\set ON_ERROR_STOP on
begin;
create temp table link on commit drop as
  select u.user_id as old_id, a.id::uuid as new_id
  from public.frankiflow_mail_users u
  join neon_auth."user" a on lower(a.email) = lower(u.email)
  where lower(u.email) = lower(:'email') and u.user_id <> a.id::uuid;
select count(*) as accounts_to_link from link;
update public.frankiflow_mail_users t set user_id = new_id from link where t.user_id = old_id;
update public.frankiflow_mail_user_accounts t set user_id = new_id from link where t.user_id = old_id;
update public.frankiflow_mail_settings t set user_id = new_id from link where t.user_id = old_id;
update public.frankiflow_mail_signatures t set user_id = new_id from link where t.user_id = old_id;
update public.frankiflow_mail_events t set user_id = new_id from link where t.user_id = old_id;
update public.frankiflow_mail_push_subscriptions t set user_id = new_id from link where t.user_id = old_id;
update public.frankiflow_mail_filters t set created_by = new_id from link where t.created_by = old_id;
update public.frankiflow_mail_labels t set created_by = new_id from link where t.created_by = old_id;
update public.frankiflow_mail_meetings t set created_by = new_id from link where t.created_by = old_id;
update public.frankiflow_mail_templates t set created_by = new_id from link where t.created_by = old_id;
commit;
