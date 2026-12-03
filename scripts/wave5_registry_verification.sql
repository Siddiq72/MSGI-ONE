-- =========================================================================
-- MSGI One: Wave 5 Institutional Registry Verification & Degree Certificates
-- Run this script in the Supabase SQL Editor:
-- https://supabase.com/dashboard/project/snerwhhopitvdzcnylsg/sql
-- =========================================================================

-- 1. Ensure onboarding & certificate columns exist on public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS college_email text,
  ADD COLUMN IF NOT EXISTS degree_certificate_url text,
  ADD COLUMN IF NOT EXISTS degree_certificate_type text,
  ADD COLUMN IF NOT EXISTS current_address text,
  ADD COLUMN IF NOT EXISTS hostel text,
  ADD COLUMN IF NOT EXISTS joining_year int,
  ADD COLUMN IF NOT EXISTS graduation_year int,
  ADD COLUMN IF NOT EXISTS enrollment_number text,
  ADD COLUMN IF NOT EXISTS profession text,
  ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz;

-- 2. Create Dummy Institutional Student & Alumni Registry Table
CREATE TABLE IF NOT EXISTS public.institutional_student_alumni_registry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  register_no text NOT NULL UNIQUE,
  full_name text NOT NULL,
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  graduation_year int NOT NULL,
  role_type text NOT NULL CHECK (role_type IN ('student', 'alumni')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Create Dummy Institutional Faculty Registry Table
CREATE TABLE IF NOT EXISTS public.institutional_faculty_registry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  college_email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  designation text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.institutional_student_alumni_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institutional_faculty_registry ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read student alumni registry" ON public.institutional_student_alumni_registry;
CREATE POLICY "Admins can read student alumni registry"
ON public.institutional_student_alumni_registry
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  )
);

DROP POLICY IF EXISTS "Admins can read faculty registry" ON public.institutional_faculty_registry;
CREATE POLICY "Admins can read faculty registry"
ON public.institutional_faculty_registry
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  )
);

-- 4. Seed Sample Dummy Institutional Records (Idempotent)
DO $$
DECLARE
  v_cse uuid;
  v_it uuid;
  v_ece uuid;
  v_eee uuid;
  v_mech uuid;
  v_aids uuid;
BEGIN
  SELECT id INTO v_cse FROM public.departments WHERE code = 'CSE' LIMIT 1;
  SELECT id INTO v_it FROM public.departments WHERE code = 'IT' LIMIT 1;
  SELECT id INTO v_ece FROM public.departments WHERE code = 'ECE' LIMIT 1;
  SELECT id INTO v_eee FROM public.departments WHERE code = 'EEE' LIMIT 1;
  SELECT id INTO v_mech FROM public.departments WHERE code = 'MECH' LIMIT 1;
  SELECT id INTO v_aids FROM public.departments WHERE code = 'AIDS' LIMIT 1;

  -- Fallback if any department code differs
  v_cse := COALESCE(v_cse, (SELECT id FROM public.departments LIMIT 1));
  v_it := COALESCE(v_it, v_cse);
  v_ece := COALESCE(v_ece, v_cse);
  v_eee := COALESCE(v_eee, v_cse);
  v_mech := COALESCE(v_mech, v_cse);
  v_aids := COALESCE(v_aids, v_cse);

  -- Sample Students
  INSERT INTO public.institutional_student_alumni_registry
    (register_no, full_name, department_id, graduation_year, role_type)
  VALUES
    ('311523104001', 'Arjun Ramesh', v_cse, 2027, 'student'),
    ('311522106012', 'Divya Lakshmi', v_ece, 2026, 'student'),
    ('311524205008', 'Siddharth Narayanan', v_it, 2028, 'student'),
    ('311523243015', 'Meera Sundaram', v_aids, 2027, 'student')
  ON CONFLICT (register_no) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    department_id = EXCLUDED.department_id,
    graduation_year = EXCLUDED.graduation_year,
    role_type = EXCLUDED.role_type;

  -- Sample Alumni
  INSERT INTO public.institutional_student_alumni_registry
    (register_no, full_name, department_id, graduation_year, role_type)
  VALUES
    ('311518104021', 'Karthik Subramanian', v_cse, 2022, 'alumni'),
    ('311517104042', 'Priya Nair', v_cse, 2021, 'alumni'),
    ('311516205019', 'Vikram Menon', v_it, 2020, 'alumni'),
    ('311515106027', 'Ananya Krishnan', v_ece, 2019, 'alumni'),
    ('311519105031', 'Rohan Deshmukh', v_eee, 2023, 'alumni')
  ON CONFLICT (register_no) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    department_id = EXCLUDED.department_id,
    graduation_year = EXCLUDED.graduation_year,
    role_type = EXCLUDED.role_type;

  -- Sample Faculty
  INSERT INTO public.institutional_faculty_registry
    (college_email, full_name, department_id, designation)
  VALUES
    ('anitha.cse@msec.edu.in', 'Dr. Anitha Rajendran', v_cse, 'Professor'),
    ('suresh.ece@msec.edu.in', 'Prof. Suresh Kumar', v_ece, 'Associate Professor'),
    ('kavitha.it@msec.edu.in', 'Dr. Kavitha Venkat', v_it, 'HOD (Head of Department)'),
    ('raghav.mech@msec.edu.in', 'Prof. Raghavan Iyer', v_mech, 'Assistant Professor')
  ON CONFLICT (college_email) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    department_id = EXCLUDED.department_id,
    designation = EXCLUDED.designation;
END $$;

-- 5. SECURITY DEFINER Verification RPC Functions
CREATE OR REPLACE FUNCTION public.verify_student_or_alumni_registry(
  p_register_no text,
  p_full_name text,
  p_department_id uuid,
  p_graduation_year int,
  p_role text
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN NULLIF(TRIM(p_register_no), '') IS NULL
      OR NULLIF(TRIM(p_full_name), '') IS NULL
      OR p_department_id IS NULL
      OR p_graduation_year IS NULL
      OR LOWER(TRIM(COALESCE(p_role, ''))) NOT IN ('student', 'alumni')
    THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.institutional_student_alumni_registry r
      WHERE LOWER(TRIM(r.register_no)) = LOWER(TRIM(p_register_no))
        AND LOWER(REGEXP_REPLACE(TRIM(r.full_name), '\s+', ' ', 'g')) =
            LOWER(REGEXP_REPLACE(TRIM(p_full_name), '\s+', ' ', 'g'))
        AND r.department_id = p_department_id
        AND r.graduation_year = p_graduation_year
        AND r.role_type = LOWER(TRIM(p_role))
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.verify_faculty_registry(
  p_college_email text
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN NULLIF(TRIM(p_college_email), '') IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.institutional_faculty_registry f
      WHERE LOWER(TRIM(f.college_email)) = LOWER(TRIM(p_college_email))
    )
  END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_student_or_alumni_registry(text, text, uuid, int, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_faculty_registry(text) TO authenticated;

-- 6. Helper function for verified-member RLS checks (View-Only Mode enforcement)
CREATE OR REPLACE FUNCTION public.is_verified_member(_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = _user_id
      AND (
        verification_status = 'verified'
        OR (role = 'admin' AND verification_status IN ('verified', 'not_required', 'approved'))
      )
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_verified_member(uuid) TO authenticated;

-- 7. Update enforce_role_verification_rules() trigger on public.profiles
CREATE OR REPLACE FUNCTION public.enforce_role_verification_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_role text;
  v_actor_status text;
  v_auth_email text;
  v_faculty_email text;
  v_is_registry_match boolean;
  v_identity_unchanged boolean;
BEGIN
  -- Allow SQL Editor / service_role operations
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT role, verification_status
    INTO v_actor_role, v_actor_status
  FROM public.profiles
  WHERE id = auth.uid();

  -- Admins can manage any profile verification status
  IF v_actor_role = 'admin' THEN
    RETURN NEW;
  END IF;

  -- Verified Faculty can approve/reject Alumni
  IF v_actor_role = 'faculty'
     AND v_actor_status = 'verified'
     AND auth.uid() <> NEW.id
     AND OLD.role = 'alumni'
     AND NEW.role = 'alumni'
     AND NEW.verification_status IN ('verified', 'rejected') THEN
    RETURN NEW;
  END IF;

  -- Non-admins updating someone else's profile are blocked by RLS
  IF auth.uid() <> NEW.id THEN
    RAISE EXCEPTION 'Not authorized to modify another member profile.';
  END IF;

  -- Never allow users to self-assign admin
  IF NEW.role = 'admin' AND (TG_OP = 'INSERT' OR OLD.role IS DISTINCT FROM 'admin') THEN
    RAISE EXCEPTION 'Admin role cannot be self-assigned.';
  END IF;

  -- Student onboarding: must match student registry
  IF NEW.role = 'student' THEN
    v_identity_unchanged :=
      TG_OP = 'UPDATE'
      AND OLD.role = 'student'
      AND OLD.verification_status = 'verified'
      AND OLD.enrollment_number IS NOT DISTINCT FROM NEW.enrollment_number
      AND OLD.department_id IS NOT DISTINCT FROM NEW.department_id
      AND OLD.graduation_year IS NOT DISTINCT FROM NEW.graduation_year
      AND OLD.full_name IS NOT DISTINCT FROM NEW.full_name;

    IF v_identity_unchanged THEN
      NEW.verification_status := 'verified';
      RETURN NEW;
    END IF;

    v_is_registry_match := public.verify_student_or_alumni_registry(
      NEW.enrollment_number,
      NEW.full_name,
      NEW.department_id,
      NEW.graduation_year,
      'student'
    );

    IF NOT v_is_registry_match THEN
      RAISE EXCEPTION 'Student details do not match the MSGI institutional registry.';
    END IF;

    NEW.verification_status := 'verified';
    NEW.verified_at := COALESCE(NEW.verified_at, now());
    RETURN NEW;
  END IF;

  -- Faculty onboarding: must match faculty registry by institutional college email
  IF NEW.role = 'faculty' THEN
    v_identity_unchanged :=
      TG_OP = 'UPDATE'
      AND OLD.role = 'faculty'
      AND OLD.verification_status = 'verified'
      AND OLD.college_email IS NOT DISTINCT FROM NEW.college_email;

    IF v_identity_unchanged THEN
      NEW.verification_status := 'verified';
      RETURN NEW;
    END IF;

    SELECT email INTO v_auth_email FROM auth.users WHERE id = NEW.id;
    v_faculty_email := COALESCE(NULLIF(TRIM(NEW.college_email), ''), v_auth_email);

    IF NOT public.verify_faculty_registry(v_faculty_email) THEN
      RAISE EXCEPTION 'College Email ID does not match the MSGI institutional faculty registry.';
    END IF;

    NEW.college_email := LOWER(TRIM(v_faculty_email));
    NEW.verification_status := 'verified';
    NEW.verified_at := COALESCE(NEW.verified_at, now());
    RETURN NEW;
  END IF;

  -- Alumni onboarding: auto-verify if optional register_no matches registry, else pending (View-Only)
  IF NEW.role = 'alumni' THEN
    v_identity_unchanged :=
      TG_OP = 'UPDATE'
      AND OLD.role = 'alumni'
      AND OLD.verification_status = 'verified'
      AND OLD.enrollment_number IS NOT DISTINCT FROM NEW.enrollment_number
      AND OLD.department_id IS NOT DISTINCT FROM NEW.department_id
      AND OLD.graduation_year IS NOT DISTINCT FROM NEW.graduation_year
      AND OLD.full_name IS NOT DISTINCT FROM NEW.full_name;

    IF v_identity_unchanged THEN
      NEW.verification_status := 'verified';
      RETURN NEW;
    END IF;

    IF NULLIF(TRIM(NEW.enrollment_number), '') IS NOT NULL
       AND public.verify_student_or_alumni_registry(
         NEW.enrollment_number,
         NEW.full_name,
         NEW.department_id,
         NEW.graduation_year,
         'alumni'
       ) THEN
      NEW.verification_status := 'verified';
      NEW.verified_at := COALESCE(NEW.verified_at, now());
    ELSE
      NEW.verification_status := 'pending';
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_role_verification_rules ON public.profiles;
CREATE TRIGGER trg_enforce_role_verification_rules
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.enforce_role_verification_rules();

-- 8. Ensure RLS policies on public.profiles support onboarding & verification
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
ON public.profiles
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
ON public.profiles
FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_admin_or_verified_faculty" ON public.profiles;
CREATE POLICY "profiles_update_admin_or_verified_faculty"
ON public.profiles
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND (
        p.role = 'admin'
        OR (p.role = 'faculty' AND p.verification_status = 'verified')
      )
  )
)
WITH CHECK (true);

-- 9. Degree Certificates Storage Bucket & Policies
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'degree-certificates',
  'degree-certificates',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "degree_certs_insert_own" ON storage.objects;
CREATE POLICY "degree_certs_insert_own"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'degree-certificates'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "degree_certs_update_own" ON storage.objects;
CREATE POLICY "degree_certs_update_own"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'degree-certificates'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "degree_certs_delete_own" ON storage.objects;
CREATE POLICY "degree_certs_delete_own"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'degree-certificates'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "degree_certs_select_owner_or_reviewer" ON storage.objects;
CREATE POLICY "degree_certs_select_owner_or_reviewer"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'degree-certificates'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role = 'admin'
          OR (p.role = 'faculty' AND p.verification_status = 'verified')
        )
    )
  )
);

-- 10. View-Only Mode RLS Enforcement on Interactive Tables
-- (a) Connections
DROP POLICY IF EXISTS "connections_insert_verified_only" ON public.connections;
CREATE POLICY "connections_insert_verified_only"
ON public.connections
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (public.is_verified_member(auth.uid()));

-- (b) Messages & Conversations
DROP POLICY IF EXISTS "messages_insert_verified_only" ON public.messages;
CREATE POLICY "messages_insert_verified_only"
ON public.messages
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (public.is_verified_member(auth.uid()));

DROP POLICY IF EXISTS "conversations_insert_verified_only" ON public.conversations;
CREATE POLICY "conversations_insert_verified_only"
ON public.conversations
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (public.is_verified_member(auth.uid()));

-- (c) Institutional Posts, Comments & Opportunities
DROP POLICY IF EXISTS "institutional_posts_insert_verified_only" ON public.institutional_posts;
CREATE POLICY "institutional_posts_insert_verified_only"
ON public.institutional_posts
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (public.is_verified_member(auth.uid()));

DROP POLICY IF EXISTS "post_comments_insert_verified_only" ON public.post_comments;
CREATE POLICY "post_comments_insert_verified_only"
ON public.post_comments
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (public.is_verified_member(auth.uid()));

DROP POLICY IF EXISTS "opportunities_insert_verified_only" ON public.opportunities;
CREATE POLICY "opportunities_insert_verified_only"
ON public.opportunities
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (public.is_verified_member(auth.uid()));

DROP POLICY IF EXISTS "opp_applications_insert_verified_only" ON public.opportunity_applications;
CREATE POLICY "opp_applications_insert_verified_only"
ON public.opportunity_applications
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (public.is_verified_member(auth.uid()));

-- (d) Guard get_or_create_direct_conversation RPC for verified members only
CREATE OR REPLACE FUNCTION public.get_or_create_direct_conversation(target_user_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_conv_id uuid;
  v_res json;
BEGIN
  IF NOT public.is_verified_member(auth.uid()) THEN
    RAISE EXCEPTION 'Your account is pending verification. Upload your Degree Certificate to unlock messaging.';
  END IF;

  SELECT cp1.conversation_id INTO v_conv_id
  FROM conversation_participants cp1
  JOIN conversation_participants cp2 ON cp1.conversation_id = cp2.conversation_id
  JOIN conversations c ON c.id = cp1.conversation_id
  WHERE cp1.user_id = auth.uid()
    AND cp2.user_id = target_user_id
    AND c.type = 'direct'
  LIMIT 1;

  IF v_conv_id IS NULL THEN
    INSERT INTO conversations (type, created_by)
    VALUES ('direct', auth.uid())
    RETURNING id INTO v_conv_id;

    INSERT INTO conversation_participants (conversation_id, user_id, role, joined_at)
    VALUES
      (v_conv_id, auth.uid(), 'member', now()),
      (v_conv_id, target_user_id, 'member', now())
    ON CONFLICT DO NOTHING;
  END IF;

  SELECT json_build_object(
    'id', c.id,
    'type', c.type,
    'created_by', c.created_by,
    'created_at', c.created_at
  ) INTO v_res
  FROM conversations c
  WHERE c.id = v_conv_id;

  RETURN v_res;
END;
$$;
