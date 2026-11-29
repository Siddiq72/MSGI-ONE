-- =========================================================================
-- MSGI One: Wave 4A Institutional Feed, Events & Announcements Migration
-- Run this script in the Supabase SQL Editor:
-- https://supabase.com/dashboard/project/snerwhhopitvdzcnylsg/sql
-- =========================================================================

-- 1. Create public.institutional_posts table
CREATE TABLE IF NOT EXISTS public.institutional_posts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    post_type text NOT NULL CHECK (post_type IN ('announcement', 'event', 'spotlight')),
    title text NOT NULL,
    body text NOT NULL,
    event_date timestamptz,
    event_location text,
    is_pinned boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- High-performance indexes
CREATE INDEX IF NOT EXISTS idx_inst_posts_created_at ON public.institutional_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inst_posts_pinned ON public.institutional_posts(is_pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inst_posts_type ON public.institutional_posts(post_type);

-- 2. Create public.post_reactions table (Likes / Applause)
CREATE TABLE IF NOT EXISTS public.post_reactions (
    post_id uuid NOT NULL REFERENCES public.institutional_posts(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_post_reactions_post_id ON public.post_reactions(post_id);
CREATE INDEX IF NOT EXISTS idx_post_reactions_user_id ON public.post_reactions(user_id);

-- 3. Create public.post_comments table
CREATE TABLE IF NOT EXISTS public.post_comments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id uuid NOT NULL REFERENCES public.institutional_posts(id) ON DELETE CASCADE,
    author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    content text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_post_comments_post_id ON public.post_comments(post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_post_comments_author_id ON public.post_comments(author_id);

-- Ensure post_comments has proper FK to institutional_posts even if pre-existing
DO $$
BEGIN
  ALTER TABLE public.post_comments 
    DROP CONSTRAINT IF EXISTS post_comments_post_id_fkey;
  ALTER TABLE public.post_comments 
    ADD CONSTRAINT post_comments_post_id_fkey 
    FOREIGN KEY (post_id) REFERENCES public.institutional_posts(id) ON DELETE CASCADE;
EXCEPTION
  WHEN OTHERS THEN NULL;
END $$;

-- 4. Create public.event_rsvps table
CREATE TABLE IF NOT EXISTS public.event_rsvps (
    post_id uuid NOT NULL REFERENCES public.institutional_posts(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status text NOT NULL CHECK (status IN ('going', 'interested')),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_rsvps_post_id ON public.event_rsvps(post_id);
CREATE INDEX IF NOT EXISTS idx_event_rsvps_user_id ON public.event_rsvps(user_id);

-- 5. Enable Row Level Security (RLS)
ALTER TABLE public.institutional_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_rsvps ENABLE ROW LEVEL SECURITY;

-- 6. Drop existing policies to ensure idempotency
DO $$
DECLARE
    pol record;
BEGIN
    FOR pol IN
        SELECT policyname, tablename
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN ('institutional_posts', 'post_reactions', 'post_comments', 'event_rsvps')
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, pol.tablename);
    END LOOP;
END $$;

-- 7. Policies on public.institutional_posts
-- All authenticated users can view posts
CREATE POLICY "institutional_posts_select_policy"
ON public.institutional_posts
FOR SELECT
TO authenticated
USING (true);

-- Only Faculty and Admin roles can create posts
CREATE POLICY "institutional_posts_insert_policy"
ON public.institutional_posts
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = author_id
  AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('faculty', 'admin')
  )
);

-- Authors and admins can update posts
CREATE POLICY "institutional_posts_update_policy"
ON public.institutional_posts
FOR UPDATE
TO authenticated
USING (
  author_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  )
);

-- Authors and admins can delete posts
CREATE POLICY "institutional_posts_delete_policy"
ON public.institutional_posts
FOR DELETE
TO authenticated
USING (
  author_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  )
);

-- 8. Policies on public.post_reactions
CREATE POLICY "post_reactions_select_policy"
ON public.post_reactions
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "post_reactions_insert_policy"
ON public.post_reactions
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
);

CREATE POLICY "post_reactions_delete_policy"
ON public.post_reactions
FOR DELETE
TO authenticated
USING (
  auth.uid() = user_id
);

-- 9. Policies on public.post_comments
CREATE POLICY "post_comments_select_policy"
ON public.post_comments
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "post_comments_insert_policy"
ON public.post_comments
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = author_id
);

CREATE POLICY "post_comments_delete_policy"
ON public.post_comments
FOR DELETE
TO authenticated
USING (
  author_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  )
);

-- 10. Policies on public.event_rsvps
CREATE POLICY "event_rsvps_select_policy"
ON public.event_rsvps
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "event_rsvps_insert_policy"
ON public.event_rsvps
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
);

CREATE POLICY "event_rsvps_update_policy"
ON public.event_rsvps
FOR UPDATE
TO authenticated
USING (
  auth.uid() = user_id
);

CREATE POLICY "event_rsvps_delete_policy"
ON public.event_rsvps
FOR DELETE
TO authenticated
USING (
  auth.uid() = user_id
);
