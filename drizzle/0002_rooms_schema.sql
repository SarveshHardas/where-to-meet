-- Stage 4: Rooms and Room Members schema + RLS policies

DO $$ BEGIN
  CREATE TYPE public.room_status AS ENUM ('waiting', 'searching', 'completed', 'expired');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE public.room_member_role AS ENUM ('host', 'member');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  host_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pin varchar(4) NOT NULL,
  invite_token text NOT NULL UNIQUE,
  status public.room_status NOT NULL DEFAULT 'waiting',
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rooms_pin_format_chk CHECK (pin ~ '^\d{4}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS rooms_active_pin_idx
  ON public.rooms (pin)
  WHERE status IN ('waiting', 'searching');

CREATE INDEX IF NOT EXISTS rooms_host_id_idx
  ON public.rooms (host_id);

CREATE TABLE IF NOT EXISTS public.room_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.room_member_role NOT NULL DEFAULT 'member',
  joined_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT room_members_room_user_key UNIQUE (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS room_members_user_id_idx
  ON public.room_members (user_id);

-- Security-definer helper avoids recursive RLS lookups on room_members
CREATE OR REPLACE FUNCTION public.is_room_member(target_room_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.room_members
    WHERE room_id = target_room_id
      AND user_id = auth.uid()
  );
$$;

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can read their rooms" ON public.rooms;
DROP POLICY IF EXISTS "Hosts can create rooms" ON public.rooms;
DROP POLICY IF EXISTS "Hosts can update their rooms" ON public.rooms;
DROP POLICY IF EXISTS "Hosts can delete their rooms" ON public.rooms;

CREATE POLICY "Members can read their rooms"
  ON public.rooms
  FOR SELECT
  TO authenticated
  USING (host_id = auth.uid() OR public.is_room_member(id));

CREATE POLICY "Hosts can create rooms"
  ON public.rooms
  FOR INSERT
  TO authenticated
  WITH CHECK (host_id = auth.uid());

CREATE POLICY "Hosts can update their rooms"
  ON public.rooms
  FOR UPDATE
  TO authenticated
  USING (host_id = auth.uid())
  WITH CHECK (host_id = auth.uid());

CREATE POLICY "Hosts can delete their rooms"
  ON public.rooms
  FOR DELETE
  TO authenticated
  USING (host_id = auth.uid());

DROP POLICY IF EXISTS "Members can read room memberships" ON public.room_members;
DROP POLICY IF EXISTS "Users can join rooms as member" ON public.room_members;
DROP POLICY IF EXISTS "Members can leave rooms" ON public.room_members;

CREATE POLICY "Members can read room memberships"
  ON public.room_members
  FOR SELECT
  TO authenticated
  USING (public.is_room_member(room_id));

CREATE POLICY "Users can join rooms as member"
  ON public.room_members
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() AND role = 'member');

CREATE POLICY "Members can leave rooms"
  ON public.room_members
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() AND role = 'member');
