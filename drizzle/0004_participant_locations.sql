-- Stage 6: Participant Locations schema, PostGIS geography(Point, 4326), RLS, and Realtime

DO $$ BEGIN
  CREATE TYPE public.location_source AS ENUM ('current_location', 'map_selection', 'address_search');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS public.participant_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  location geography(Point, 4326) NOT NULL,
  source public.location_source NOT NULL,
  accuracy_meters double precision,
  label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT participant_locations_room_user_key UNIQUE (room_id, user_id),
  CONSTRAINT participant_locations_lat_chk CHECK (latitude >= -90 AND latitude <= 90),
  CONSTRAINT participant_locations_lng_chk CHECK (longitude >= -180 AND longitude <= 180),
  CONSTRAINT participant_locations_accuracy_chk CHECK (accuracy_meters IS NULL OR accuracy_meters > 0)
);

CREATE INDEX IF NOT EXISTS participant_locations_room_idx
  ON public.participant_locations (room_id);

CREATE INDEX IF NOT EXISTS participant_locations_geo_idx
  ON public.participant_locations USING GIST (location);

ALTER TABLE public.participant_locations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Room members can read room locations" ON public.participant_locations;
DROP POLICY IF EXISTS "Room members can insert own location" ON public.participant_locations;
DROP POLICY IF EXISTS "Room members can update own location" ON public.participant_locations;
DROP POLICY IF EXISTS "Room members can delete own location" ON public.participant_locations;

CREATE POLICY "Room members can read room locations"
  ON public.participant_locations
  FOR SELECT
  TO authenticated
  USING (public.is_room_member(room_id));

CREATE POLICY "Room members can insert own location"
  ON public.participant_locations
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_room_member(room_id));

CREATE POLICY "Room members can update own location"
  ON public.participant_locations
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() AND public.is_room_member(room_id))
  WITH CHECK (user_id = auth.uid() AND public.is_room_member(room_id));

CREATE POLICY "Room members can delete own location"
  ON public.participant_locations
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() AND public.is_room_member(room_id));

ALTER TABLE public.participant_locations REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'participant_locations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.participant_locations;
  END IF;
END $$;
