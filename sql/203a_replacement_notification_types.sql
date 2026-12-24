-- 203a: alert types for replacement requests in every ministry (203).
alter type public.notification_type add value if not exists 'replacement_request';
alter type public.notification_type add value if not exists 'replacement_response';
