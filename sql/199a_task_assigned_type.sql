-- 199a: notification type for things given to someone (sql/199).
alter type public.notification_type add value if not exists 'task_assigned';
