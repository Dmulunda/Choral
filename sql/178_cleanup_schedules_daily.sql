-- Keep only one month of past schedules, every day (Dec 2026).
--
-- sql/165 removed schedules older than one month, but only once a month
-- (the 1st), so old schedules could stay up to two months, and it did not
-- cover church program dates, ECODIM sessions or uniform-of-the-day posts.
-- Now: runs every night at 23:15 (Toronto) and also clears those.
-- Not touched: attendance and headcount records (statistics/history).

begin;

create or replace function public.cleanup_old_schedules()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cutoff date := ((now() at time zone 'America/Toronto')::date - interval '1 month')::date;
  v jsonb := jsonb_build_object('cutoff', v_cutoff);
  n integer;
begin
  delete from department_shifts where date < v_cutoff;
  get diagnostics n = row_count; v := v || jsonb_build_object('department_shifts', n);

  delete from media_tech_assignments where date < v_cutoff;
  get diagnostics n = row_count; v := v || jsonb_build_object('media_tech_assignments', n);

  delete from ecodem_session_workers w using ecodem_sessions s
  where s.id = w.session_id and s.date < v_cutoff;
  get diagnostics n = row_count; v := v || jsonb_build_object('ecodem_session_workers', n);

  delete from ecodem_sessions where date < v_cutoff;
  get diagnostics n = row_count; v := v || jsonb_build_object('ecodem_sessions', n);

  delete from preaching_schedule where date < v_cutoff;
  get diagnostics n = row_count; v := v || jsonb_build_object('preaching_schedule', n);

  delete from service_plans where date < v_cutoff;
  get diagnostics n = row_count; v := v || jsonb_build_object('service_plans', n);

  delete from availability where date < v_cutoff;
  get diagnostics n = row_count; v := v || jsonb_build_object('availability', n);

  -- Past dates of church programs (the programs themselves stay).
  delete from church_program_dates where date < v_cutoff;
  get diagnostics n = row_count; v := v || jsonb_build_object('church_program_dates', n);

  delete from department_uniforms where date < v_cutoff;
  get diagnostics n = row_count; v := v || jsonb_build_object('department_uniforms', n);

  return v;
end;
$$;
revoke all on function public.cleanup_old_schedules() from public, anon, authenticated;

do $$ begin perform cron.unschedule('cleanup-old-schedules'); exception when others then null; end $$;
select cron.schedule('cleanup-old-schedules', '15 4 * * *', 'select public.cleanup_old_schedules();');

commit;
