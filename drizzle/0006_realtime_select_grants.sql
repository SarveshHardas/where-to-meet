-- Stage 8.3 fix: Grant SELECT on Realtime-published tables to authenticated
-- so Supabase Realtime RLS evaluation (realtime.apply_rls) can evaluate policies
-- and deliver postgres_changes events to connected room members.
-- Row-level access remains strictly enforced by each table's RLS policies.

GRANT SELECT ON TABLE
  public.rooms,
  public.room_members,
  public.participant_locations,
  public.room_states
TO authenticated;
