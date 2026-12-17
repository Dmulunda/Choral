-- 195a: types for department schedule notifications (sql/195).
alter type public.notification_type add value if not exists 'schedule_posted';
alter type public.notification_type add value if not exists 'schedule_changed';
