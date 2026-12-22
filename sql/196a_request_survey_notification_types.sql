-- 196a: notification types for sql/196 (requests, decisions, surveys).
alter type public.notification_type add value if not exists 'prayer_request';
alter type public.notification_type add value if not exists 'join_request';
alter type public.notification_type add value if not exists 'finance_request';
alter type public.notification_type add value if not exists 'request_update';
alter type public.notification_type add value if not exists 'survey';
