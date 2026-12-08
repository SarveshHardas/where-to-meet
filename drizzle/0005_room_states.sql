-- Stage 8.3: Shared room-level state for optimization and venue discovery

CREATE TABLE IF NOT EXISTS public.room_states (
  room_id uuid PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  location_revision integer NOT NULL DEFAULT 0,
  optimization_status text NOT NULL DEFAULT 'idle',
  optimization_revision integer NOT NULL DEFAULT 0,
  optimization jsonb,
  venue_category text NOT NULL DEFAULT 'all',
  venues_revision integer NOT NULL DEFAULT 0,
  venues_result jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT room_states_opt_status_chk CHECK (
    optimization_status IN ('idle', 'ready', 'stale', 'insufficient')
  )
);

ALTER TABLE public.room_states ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Room members can read room state" ON public.room_states;

CREATE POLICY "Room members can read room state"
  ON public.room_states
  FOR SELECT
  TO authenticated
  USING (public.is_room_member(room_id));

ALTER TABLE public.room_states REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'room_states'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.room_states;
  END IF;
END $$;
