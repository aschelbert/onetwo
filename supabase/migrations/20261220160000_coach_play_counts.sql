-- Counting which plays were shown and whether the conversation cooled.
-- Board members cannot update shared plays, so the count goes through one function.
-- No table changes.

create or replace function public.coach_play_result(p_play_id text, p_cooled boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.tenant_users tu where tu.user_id = auth.uid() and tu.role = 'board_member') then
    raise exception 'not allowed';
  end if;
  update public.coach_plays
     set shown_count = shown_count + 1,
         cooled_count = cooled_count + (case when p_cooled then 1 else 0 end)
   where id = p_play_id and status = 'active';
end $$;
revoke all on function public.coach_play_result(text, boolean) from public;
revoke all on function public.coach_play_result(text, boolean) from anon;
grant execute on function public.coach_play_result(text, boolean) to authenticated;
