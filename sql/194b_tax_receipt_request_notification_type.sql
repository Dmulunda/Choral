-- 194b: the notification kind for website tax receipt requests.
alter type public.notification_type add value if not exists 'tax_receipt_request';
