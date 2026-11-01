-- Slide deck export of a report (KRB-249): "pptx" becomes a third format of
-- report_exports and of the private "exports" bucket. Expand only: an app
-- version without the deck never writes the new format, and rows of the two
-- other formats stay valid.

alter table public.report_exports
  drop constraint if exists report_exports_format_check;
alter table public.report_exports
  add constraint report_exports_format_check check (format in ('docx', 'pdf', 'pptx'));

update storage.buckets
set allowed_mime_types = array[
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'
]
where id = 'exports';
