-- Fix the thread RLS policies. Inside the EXISTS subquery the unqualified `id` resolved to m.id,
-- so the check was "the message's thread_id equals its own id". No row matches that, so the
-- policies denied every read and update of thread rows: send-mail's thread counter update
-- (last_message_at, message_count) silently failed. If such a row ever appeared, the same
-- check would have exposed every thread to every mail user.
-- The fix compares against the thread row being checked.

drop policy if exists "mail users can read assigned threads" on public.frankiflow_mail_threads;
create policy "mail users can read assigned threads" on public.frankiflow_mail_threads
  for select to authenticated
  using (exists (
    select 1 from public.frankiflow_mail_messages m
    where m.thread_id = frankiflow_mail_threads.id
      and public.frankiflow_mail_can_access_account(m.account_id)
  ));

drop policy if exists "mail users can update assigned threads" on public.frankiflow_mail_threads;
create policy "mail users can update assigned threads" on public.frankiflow_mail_threads
  for update to authenticated
  using (exists (
    select 1 from public.frankiflow_mail_messages m
    where m.thread_id = frankiflow_mail_threads.id
      and public.frankiflow_mail_can_access_account(m.account_id)
  ))
  with check (exists (
    select 1 from public.frankiflow_mail_messages m
    where m.thread_id = frankiflow_mail_threads.id
      and public.frankiflow_mail_can_access_account(m.account_id)
  ));
