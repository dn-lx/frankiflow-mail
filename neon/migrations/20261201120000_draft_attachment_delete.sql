-- Drafts keep their files in frankiflow_mail_attachments. The browser removes a file from a
-- draft (storage object first, then this row) when the user takes it out of the composer.
-- Only rows of drafts in an account the user can send from; sent and received files stay.
create policy "mail users can delete draft attachments"
  on public.frankiflow_mail_attachments
  for delete
  to authenticated
  using (exists (
    select 1 from public.frankiflow_mail_messages m
    where m.id = frankiflow_mail_attachments.message_id
      and m.folder = 'drafts'
      and public.frankiflow_mail_can_send_from_account(m.account_id)
  ));
