-- =========================================================================
-- MSGI One: Wave 4B In-App Activity Alerts & Notifications Migration
-- Run this script in the Supabase SQL Editor:
-- https://supabase.com/dashboard/project/snerwhhopitvdzcnylsg/sql
-- =========================================================================

-- 1. Add expo_push_token column to public.profiles if not present
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS expo_push_token text;

-- 2. Create or upgrade public.notifications table
CREATE TABLE IF NOT EXISTS public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    type text NOT NULL CHECK (type IN ('connection', 'application', 'feed', 'message', 'system')),
    title text NOT NULL,
    body text NOT NULL,
    reference_id text,
    is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Ensure reference_id exists on pre-existing notifications table
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS reference_id text;

-- High-performance indexes for fast query and unread count lookups
CREATE INDEX IF NOT EXISTS idx_notifications_user_created 
  ON public.notifications(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread 
  ON public.notifications(user_id, is_read) 
  WHERE is_read = false;

-- 3. Enable Row-Level Security (RLS)
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- 4. Drop existing policies to ensure idempotency
DO $$
DECLARE
    pol record;
BEGIN
    FOR pol IN
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'notifications'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.notifications', pol.policyname);
    END LOOP;
END $$;

-- 5. Non-recursive RLS Policies
-- Users can only see their own notifications
CREATE POLICY "notifications_select_policy"
ON public.notifications
FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
);

-- Users can update (e.g. mark as read) only their own notifications
CREATE POLICY "notifications_update_policy"
ON public.notifications
FOR UPDATE
TO authenticated
USING (
  auth.uid() = user_id
)
WITH CHECK (
  auth.uid() = user_id
);

-- Users can delete their own notifications
CREATE POLICY "notifications_delete_policy"
ON public.notifications
FOR DELETE
TO authenticated
USING (
  auth.uid() = user_id
);

-- Authenticated users (and backend triggers) can insert notifications for target recipients
CREATE POLICY "notifications_insert_policy"
ON public.notifications
FOR INSERT
TO authenticated
WITH CHECK (
  true
);

-- 6. Enable Supabase Realtime on notifications
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION
  WHEN OTHERS THEN NULL;
END $$;

-- 101. Trigger: Opportunity Application Status Changes (Shortlisted / Accepted)
CREATE OR REPLACE FUNCTION public.notify_on_application_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  opp_title text;
BEGIN
  IF NEW.status IN ('shortlisted', 'accepted') AND (OLD.status IS DISTINCT FROM NEW.status) THEN
    SELECT title INTO opp_title 
    FROM public.opportunities 
    WHERE id = NEW.opportunity_id;

    INSERT INTO public.notifications (
      user_id,
      type,
      title,
      body,
      reference_id,
      is_read
    ) VALUES (
      NEW.applicant_id,
      'application',
      CASE 
        WHEN NEW.status = 'shortlisted' THEN 'Application Shortlisted! 🎉'
        ELSE 'Application Accepted! 🚀'
      END,
      'Your application for "' || COALESCE(opp_title, 'an opportunity') || '" was ' || NEW.status || '.',
      NEW.opportunity_id::uuid,
      false
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_application_status ON public.opportunity_applications;
CREATE TRIGGER trg_notify_application_status
AFTER UPDATE OF status ON public.opportunity_applications
FOR EACH ROW
EXECUTE FUNCTION public.notify_on_application_status();

-- 140. Trigger: New Comment on Post Notification
CREATE OR REPLACE FUNCTION public.notify_on_post_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p_author_id uuid;
  p_title text;
  c_name text;
BEGIN
  SELECT author_id, title INTO p_author_id, p_title
  FROM public.institutional_posts
  WHERE id = NEW.post_id;

  -- Only notify if the commenter is someone other than the post author
  IF p_author_id IS NOT NULL AND p_author_id <> NEW.author_id THEN
    SELECT full_name INTO c_name FROM public.profiles WHERE id = NEW.author_id;

    INSERT INTO public.notifications (
      user_id,
      type,
      title,
      body,
      reference_id,
      is_read
    ) VALUES (
      p_author_id,
      'feed',
      'New Comment on Your Post 💬',
      COALESCE(c_name, 'A member') || ' commented on "' || COALESCE(p_title, 'your post') || '".',
      NEW.post_id::uuid,
      false
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_post_comment ON public.post_comments;
CREATE TRIGGER trg_notify_post_comment
AFTER INSERT ON public.post_comments
FOR EACH ROW
EXECUTE FUNCTION public.notify_on_post_comment();
