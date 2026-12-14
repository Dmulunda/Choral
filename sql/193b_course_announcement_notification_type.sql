-- 193b: the notification kind for course announcements.
alter type public.notification_type add value if not exists 'course_announcement';
