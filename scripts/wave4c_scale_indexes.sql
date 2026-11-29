-- =========================================================================
-- MSGI One: Wave 4C Scale & Performance Optimization Migration
-- Run this script in the Supabase SQL Editor:
-- https://supabase.com/dashboard/project/snerwhhopitvdzcnylsg/sql
-- =========================================================================

-- 1. Index on institutional_posts for fast feed pagination & pinned sorting
CREATE INDEX IF NOT EXISTS idx_institutional_posts_pinned_created 
  ON public.institutional_posts (is_pinned DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_institutional_posts_type_created 
  ON public.institutional_posts (post_type, created_at DESC);

-- 2. Index on opportunities for range pagination & status filtering
CREATE INDEX IF NOT EXISTS idx_opportunities_status_created 
  ON public.opportunities (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_opportunities_category_created 
  ON public.opportunities (category, created_at DESC);

-- 3. Composite index on profiles for directory & role discovery
CREATE INDEX IF NOT EXISTS idx_profiles_verified_name 
  ON public.profiles (verification_status, full_name);

CREATE INDEX IF NOT EXISTS idx_profiles_role_created 
  ON public.profiles (role, created_at DESC);

-- 4. Fast notification pagination & unread count indexes
CREATE INDEX IF NOT EXISTS idx_notifications_user_created 
  ON public.notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread 
  ON public.notifications (user_id, is_read) 
  WHERE is_read = false;

-- 5. Comments & Reactions relational lookup performance
CREATE INDEX IF NOT EXISTS idx_post_comments_post_created 
  ON public.post_comments (post_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_post_reactions_post_user 
  ON public.post_reactions (post_id, user_id);

CREATE INDEX IF NOT EXISTS idx_event_rsvps_post_status 
  ON public.event_rsvps (post_id, status);
