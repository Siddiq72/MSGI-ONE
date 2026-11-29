-- =========================================================================
-- MSGI One: Wave 3 Opportunities & Mentorship Hub Migration
-- Run this script in the Supabase SQL Editor:
-- https://supabase.com/dashboard/project/snerwhhopitvdzcnylsg/sql
-- =========================================================================

-- 1. Ensure public.opportunities has all required Wave 3 columns
ALTER TABLE public.opportunities 
  ADD COLUMN IF NOT EXISTS company_or_org text,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS location_type text DEFAULT 'remote',
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS stipend_or_compensation text,
  ADD COLUMN IF NOT EXISTS application_deadline timestamptz,
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'pending';

-- Sync legacy fields with new fields for backwards compatibility
UPDATE public.opportunities 
SET company_or_org = organization 
WHERE company_or_org IS NULL AND organization IS NOT NULL;

UPDATE public.opportunities 
SET organization = company_or_org 
WHERE organization IS NULL AND company_or_org IS NOT NULL;

UPDATE public.opportunities 
SET category = lower(type) 
WHERE category IS NULL AND type IS NOT NULL;

UPDATE public.opportunities 
SET type = category 
WHERE type IS NULL AND category IS NOT NULL;

UPDATE public.opportunities 
SET status = approval_status 
WHERE status IS NULL AND approval_status IS NOT NULL;

UPDATE public.opportunities 
SET approval_status = status 
WHERE approval_status IS NULL AND status IS NOT NULL;

-- Ensure profiles.role constraint supports 'faculty' alongside 'student', 'alumni', 'admin'
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'profiles_role_check'
  ) THEN
    ALTER TABLE public.profiles DROP CONSTRAINT profiles_role_check;
  END IF;
  
  ALTER TABLE public.profiles 
    ADD CONSTRAINT profiles_role_check 
    CHECK (role IN ('student', 'alumni', 'faculty', 'admin'));
EXCEPTION
  WHEN OTHERS THEN
    NULL;
END $$;

-- 2. Synchronization trigger between legacy and new columns on opportunities
CREATE OR REPLACE FUNCTION public.sync_opportunity_fields()
RETURNS TRIGGER AS $$
BEGIN
  -- Sync company_or_org <-> organization
  IF NEW.company_or_org IS NOT NULL AND NEW.organization IS NULL THEN
    NEW.organization := NEW.company_or_org;
  ELSIF NEW.organization IS NOT NULL AND NEW.company_or_org IS NULL THEN
    NEW.company_or_org := NEW.organization;
  END IF;

  -- Sync category <-> type
  IF NEW.category IS NOT NULL AND NEW.type IS NULL THEN
    NEW.type := NEW.category;
  ELSIF NEW.type IS NOT NULL AND NEW.category IS NULL THEN
    NEW.category := NEW.type;
  END IF;

  -- Sync status <-> approval_status
  IF NEW.status IS NOT NULL AND (NEW.approval_status IS NULL OR NEW.approval_status <> NEW.status) THEN
    NEW.approval_status := NEW.status;
  ELSIF NEW.approval_status IS NOT NULL AND (NEW.status IS NULL OR NEW.status <> NEW.approval_status) THEN
    NEW.status := NEW.approval_status;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_opportunity_fields ON public.opportunities;
CREATE TRIGGER trg_sync_opportunity_fields
BEFORE INSERT OR UPDATE ON public.opportunities
FOR EACH ROW
EXECUTE FUNCTION public.sync_opportunity_fields();

-- 3. Create public.opportunity_applications table
CREATE TABLE IF NOT EXISTS public.opportunity_applications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
    applicant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    pitch_note text NOT NULL,
    portfolio_or_resume_url text,
    status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'shortlisted', 'accepted', 'rejected')),
    created_at timestamptz DEFAULT now(),
    UNIQUE(opportunity_id, applicant_id)
);

-- Index for high-volume joins
CREATE INDEX IF NOT EXISTS idx_opp_applications_opp_id ON public.opportunity_applications(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_opp_applications_applicant_id ON public.opportunity_applications(applicant_id);

-- 4. Create public.saved_opportunities table
CREATE TABLE IF NOT EXISTS public.saved_opportunities (
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
    created_at timestamptz DEFAULT now(),
    PRIMARY KEY (user_id, opportunity_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_opportunities_user_id ON public.saved_opportunities(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_opportunities_opp_id ON public.saved_opportunities(opportunity_id);

-- 5. Helper functions for non-recursive security policies
CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = _user_id AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_opportunity_owner(_opp_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.opportunities
    WHERE id = _opp_id AND posted_by = _user_id
  );
$$;

-- 6. Enable RLS
ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunity_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_opportunities ENABLE ROW LEVEL SECURITY;

-- 7. Drop existing policies to prevent conflicts
DO $$
DECLARE
    pol record;
BEGIN
    FOR pol IN
        SELECT policyname, tablename
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN ('opportunities', 'opportunity_applications', 'saved_opportunities')
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, pol.tablename);
    END LOOP;
END $$;

-- 8. Opportunities Policies
-- Anyone authenticated can view approved opportunities, creators can view their own, admins can view all
CREATE POLICY "opportunities_select_policy"
ON public.opportunities
FOR SELECT
TO authenticated
USING (
  status = 'approved'
  OR approval_status = 'approved'
  OR posted_by = auth.uid()
  OR public.is_admin(auth.uid())
);

-- Opportunities INSERT policy: ONLY Faculty and Admin accounts can create/post opportunities
CREATE POLICY "opportunities_insert_policy"
ON public.opportunities
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = posted_by
  AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('faculty', 'admin')
  )
);

-- Creators and admins can update opportunities
CREATE POLICY "opportunities_update_policy"
ON public.opportunities
FOR UPDATE
TO authenticated
USING (
  posted_by = auth.uid()
  OR public.is_admin(auth.uid())
);

-- Creators and admins can delete opportunities
CREATE POLICY "opportunities_delete_policy"
ON public.opportunities
FOR DELETE
TO authenticated
USING (
  posted_by = auth.uid()
  OR public.is_admin(auth.uid())
);

-- 9. Opportunity Applications Policies
-- Applicants can view their own applications, opportunity creators can view applications to their posts, admins can view all
CREATE POLICY "opp_applications_select_policy"
ON public.opportunity_applications
FOR SELECT
TO authenticated
USING (
  applicant_id = auth.uid()
  OR public.is_opportunity_owner(opportunity_id, auth.uid())
  OR public.is_admin(auth.uid())
);

-- Authenticated applicants can submit applications
CREATE POLICY "opp_applications_insert_policy"
ON public.opportunity_applications
FOR INSERT
TO authenticated
WITH CHECK (
  applicant_id = auth.uid()
);

-- Opportunity owners and admins can update application status (e.g. shortlisted, accepted, rejected)
CREATE POLICY "opp_applications_update_policy"
ON public.opportunity_applications
FOR UPDATE
TO authenticated
USING (
  public.is_opportunity_owner(opportunity_id, auth.uid())
  OR public.is_admin(auth.uid())
);

-- Applicants can withdraw (delete) their application
CREATE POLICY "opp_applications_delete_policy"
ON public.opportunity_applications
FOR DELETE
TO authenticated
USING (
  applicant_id = auth.uid()
  OR public.is_admin(auth.uid())
);

-- 10. Saved Opportunities Policies
CREATE POLICY "saved_opportunities_select_policy"
ON public.saved_opportunities
FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
);

CREATE POLICY "saved_opportunities_insert_policy"
ON public.saved_opportunities
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
);

CREATE POLICY "saved_opportunities_delete_policy"
ON public.saved_opportunities
FOR DELETE
TO authenticated
USING (
  user_id = auth.uid()
);
