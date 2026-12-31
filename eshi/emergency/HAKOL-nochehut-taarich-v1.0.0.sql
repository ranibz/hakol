create or replace function public.keep_last_active_date() returns trigger
language plpgsql as $$
begin
  if new.key = 'last_active_date' and new.value < old.value then new.value := old.value; end if;
  return new;
end $$;
drop trigger if exists keep_last_active_date on public.app_state;
create trigger keep_last_active_date before update on public.app_state
  for each row execute function public.keep_last_active_date();

select count(*) = 1 as ready from pg_trigger where tgname = 'keep_last_active_date';
