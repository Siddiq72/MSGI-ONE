-- =========================================================================
-- MSGI One: Wave 6 SOP Advanced Alumni Directory Filters, Pathways & Sorting
-- Run this script in the Supabase SQL Editor:
-- https://supabase.com/dashboard/project/snerwhhopitvdzcnylsg/sql
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Add SOP Advanced Alumni Directory columns to public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS industry_domain text,
  ADD COLUMN IF NOT EXISTS skills text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS is_entrepreneur boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS startup_name text,
  ADD COLUMN IF NOT EXISTS higher_studies text,
  ADD COLUMN IF NOT EXISTS open_to_mentorship boolean NOT NULL DEFAULT false;

UPDATE public.profiles
SET skills = '{}'
WHERE skills IS NULL;

ALTER TABLE public.profiles
  ALTER COLUMN skills SET DEFAULT '{}';

-- 2. Add GIN and B-tree indexes for fast directory filtering & sorting
CREATE INDEX IF NOT EXISTS idx_profiles_skills_gin
  ON public.profiles USING GIN (skills);

CREATE INDEX IF NOT EXISTS idx_profiles_industry_domain
  ON public.profiles (industry_domain);

CREATE INDEX IF NOT EXISTS idx_profiles_is_entrepreneur
  ON public.profiles (is_entrepreneur);

CREATE INDEX IF NOT EXISTS idx_profiles_open_to_mentorship
  ON public.profiles (open_to_mentorship);

CREATE INDEX IF NOT EXISTS idx_profiles_higher_studies
  ON public.profiles (higher_studies)
  WHERE higher_studies IS NOT NULL AND higher_studies <> '';

-- 3. Update existing seeded Alumni accounts + seed 14 additional verified Alumni records
DO $$
DECLARE
  v_cse uuid;
  v_it uuid;
  v_ece uuid;
  v_eee uuid;
  v_mech uuid;
  v_civil uuid;
  v_aids uuid;
  v_instance_id uuid;
  v_pw_hash text := crypt('MsgiTest@2026', gen_salt('bf'));

  v_rec record;
  v_user_id uuid;
  v_dept_id uuid;
BEGIN
  SELECT id INTO v_cse FROM public.departments WHERE code = 'CSE' LIMIT 1;
  SELECT id INTO v_it FROM public.departments WHERE code = 'IT' LIMIT 1;
  SELECT id INTO v_ece FROM public.departments WHERE code = 'ECE' LIMIT 1;
  SELECT id INTO v_eee FROM public.departments WHERE code = 'EEE' LIMIT 1;
  SELECT id INTO v_mech FROM public.departments WHERE code = 'MECH' LIMIT 1;
  SELECT id INTO v_civil FROM public.departments WHERE code = 'CIVIL' LIMIT 1;
  SELECT id INTO v_aids FROM public.departments WHERE code = 'AIDS' LIMIT 1;

  v_cse := COALESCE(v_cse, (SELECT id FROM public.departments LIMIT 1));
  v_it := COALESCE(v_it, v_cse);
  v_ece := COALESCE(v_ece, v_cse);
  v_eee := COALESCE(v_eee, v_cse);
  v_mech := COALESCE(v_mech, v_cse);
  v_civil := COALESCE(v_civil, v_cse);
  v_aids := COALESCE(v_aids, v_cse);

  SELECT COALESCE((SELECT id FROM auth.instances LIMIT 1), '00000000-0000-0000-0000-000000000000'::uuid)
    INTO v_instance_id;

  -- 3A. Enrich the 5 existing seeded Alumni profiles (by full_name)
  UPDATE public.profiles
  SET
    industry_domain = 'IT & Software',
    skills = ARRAY['React', 'Cloud Architecture', 'TypeScript', 'Node.js'],
    is_entrepreneur = false,
    startup_name = NULL,
    higher_studies = NULL,
    open_to_mentorship = true,
    updated_at = now()
  WHERE role = 'alumni' AND LOWER(full_name) = 'karthik subramanian';

  UPDATE public.profiles
  SET
    industry_domain = 'Cloud & AI',
    skills = ARRAY['Python', 'Data Science', 'Cloud Architecture'],
    is_entrepreneur = false,
    startup_name = NULL,
    higher_studies = 'MS Computer Science, Georgia Tech',
    open_to_mentorship = true,
    updated_at = now()
  WHERE role = 'alumni' AND LOWER(full_name) = 'priya nair';

  UPDATE public.profiles
  SET
    industry_domain = 'FinTech',
    skills = ARRAY['Product Management', 'React', 'Financial Modeling'],
    is_entrepreneur = true,
    startup_name = 'PayBridge Labs',
    higher_studies = 'MBA, IIM Bangalore',
    open_to_mentorship = true,
    updated_at = now()
  WHERE role = 'alumni' AND LOWER(full_name) = 'vikram menon';

  UPDATE public.profiles
  SET
    industry_domain = 'Core Engineering',
    skills = ARRAY['Embedded C', 'VLSI', 'Python'],
    is_entrepreneur = false,
    startup_name = NULL,
    higher_studies = 'MS Embedded Systems, TU Munich',
    open_to_mentorship = false,
    updated_at = now()
  WHERE role = 'alumni' AND LOWER(full_name) = 'ananya krishnan';

  UPDATE public.profiles
  SET
    industry_domain = 'Consulting',
    skills = ARRAY['Product Management', 'Java', 'Cloud Architecture'],
    is_entrepreneur = false,
    startup_name = NULL,
    higher_studies = NULL,
    open_to_mentorship = true,
    updated_at = now()
  WHERE role = 'alumni' AND LOWER(full_name) = 'rohan deshmukh';

  -- 3B. Seed 14 additional verified Alumni test accounts across batches 2014-2024
  FOR v_rec IN
    SELECT *
    FROM (
      VALUES
        ('aarav.founder@msgi.in', 'Aarav Sundararajan', 'CSE', 2016, 'Founder & CTO', 'MedGrid AI', 'Healthcare', ARRAY['Python', 'Data Science', 'Cloud Architecture']::text[], true, 'MedGrid AI', 'MS Health Informatics, Johns Hopkins', true, 'Chennai', 'Tamil Nadu', 'India', 'Adyar, Chennai, Tamil Nadu, India'),
        ('divya.fintech@msgi.in', 'Divya Venkataraman', 'IT', 2018, 'Lead Product Manager', 'Razorpay', 'FinTech', ARRAY['Product Management', 'Financial Modeling', 'UI/UX Design']::text[], false, NULL, 'MBA, ISB Hyderabad', true, 'Bengaluru', 'Karnataka', 'India', 'Indiranagar, Bengaluru, Karnataka, India'),
        ('sanjay.core@msgi.in', 'Sanjay Rajagopal', 'MECH', 2015, 'Principal Robotics Engineer', 'Bosch', 'Core Engineering', ARRAY['Embedded C', 'CAD / CAM', 'Python']::text[], false, NULL, 'M.Sc. Automotive Engineering, RWTH Aachen', true, 'Stuttgart', 'Baden-Wurttemberg', 'Germany', 'Feuerbach, Stuttgart, Germany'),
        ('nithya.design@msgi.in', 'Nithya Balasubramanian', 'CSE', 2021, 'Senior Product Designer', 'Figma', 'Product & Design', ARRAY['UI/UX Design', 'React', 'Product Management']::text[], false, NULL, NULL, true, 'San Francisco', 'California', 'USA', 'SoMa, San Francisco, California, USA'),
        ('harish.edtech@msgi.in', 'Harish Chandrasekhar', 'IT', 2017, 'Co-Founder & CEO', 'SkillForge', 'EdTech', ARRAY['React', 'Product Management', 'Java']::text[], true, 'SkillForge', NULL, true, 'Coimbatore', 'Tamil Nadu', 'India', 'RS Puram, Coimbatore, Tamil Nadu, India'),
        ('meghna.cloud@msgi.in', 'Meghna Iyer', 'AIDS', 2023, 'Applied AI Scientist', 'Microsoft', 'Cloud & AI', ARRAY['Python', 'Data Science', 'Kubernetes']::text[], false, NULL, NULL, true, 'Hyderabad', 'Telangana', 'India', 'Gachibowli, Hyderabad, Telangana, India'),
        ('pranav.consult@msgi.in', 'Pranav Narasimhan', 'EEE', 2014, 'Management Consultant', 'McKinsey & Company', 'Consulting', ARRAY['Financial Modeling', 'Product Management', 'Data Science']::text[], false, NULL, 'MBA, Wharton School', false, 'Mumbai', 'Maharashtra', 'India', 'BKC, Mumbai, Maharashtra, India'),
        ('kavya.infra@msgi.in', 'Kavya Seshadri', 'CIVIL', 2019, 'Structural Engineering Lead', 'Larsen & Toubro', 'Core Engineering', ARRAY['CAD / CAM', 'Project Management']::text[], false, NULL, 'M.Tech Structural Engineering, IIT Madras', true, 'Chennai', 'Tamil Nadu', 'India', 'T. Nagar, Chennai, Tamil Nadu, India'),
        ('varun.saas@msgi.in', 'Varun Krishnamurthy', 'CSE', 2020, 'Staff Backend Engineer', 'Zoho', 'IT & Software', ARRAY['Java', 'Kubernetes', 'Cloud Architecture']::text[], false, NULL, NULL, true, 'Chennai', 'Tamil Nadu', 'India', 'Velachery, Chennai, Tamil Nadu, India'),
        ('shreya.biotech@msgi.in', 'Shreya Mahadevan', 'ECE', 2022, 'Embedded Firmware Engineer', 'Siemens Healthineers', 'Healthcare', ARRAY['Embedded C', 'VLSI', 'Python']::text[], false, NULL, 'MS Biomedical Engineering, TU Delft', false, 'Bengaluru', 'Karnataka', 'India', 'Whitefield, Bengaluru, Karnataka, India'),
        ('aditya.venture@msgi.in', 'Aditya Raghavan', 'CSE', 2015, 'Founder', 'Kovai CloudOps', 'Cloud & AI', ARRAY['Cloud Architecture', 'Kubernetes', 'React']::text[], true, 'Kovai CloudOps', NULL, true, 'Coimbatore', 'Tamil Nadu', 'India', 'Peelamedu, Coimbatore, Tamil Nadu, India'),
        ('swathi.fintech@msgi.in', 'Swathi Padmanabhan', 'IT', 2024, 'Software Development Engineer', 'Stripe', 'FinTech', ARRAY['React', 'Java', 'TypeScript']::text[], false, NULL, NULL, false, 'Singapore', 'Central Region', 'Singapore', 'Marina Bay, Singapore'),
        ('nikhil.edtech@msgi.in', 'Nikhil Jayaraman', 'ECE', 2019, 'Curriculum Architect & Founder', 'CodeVeda', 'EdTech', ARRAY['Python', 'React', 'UI/UX Design']::text[], true, 'CodeVeda', 'M.Ed Learning Analytics, Stanford', true, 'Madurai', 'Tamil Nadu', 'India', 'KK Nagar, Madurai, Tamil Nadu, India'),
        ('deepika.design@msgi.in', 'Deepika Srinivasan', 'AIDS', 2021, 'UX Research Lead', 'Atlassian', 'Product & Design', ARRAY['UI/UX Design', 'Data Science', 'Product Management']::text[], false, NULL, NULL, true, 'Sydney', 'New South Wales', 'Australia', 'Barangaroo, Sydney, NSW, Australia')
    ) AS t(
      email,
      full_name,
      dept_code,
      grad_year,
      profession,
      company,
      industry_domain,
      skills,
      is_entrepreneur,
      startup_name,
      higher_studies,
      open_to_mentorship,
      district,
      state,
      country,
      current_address
    )
  LOOP
    v_dept_id := CASE v_rec.dept_code
      WHEN 'CSE' THEN v_cse
      WHEN 'IT' THEN v_it
      WHEN 'ECE' THEN v_ece
      WHEN 'EEE' THEN v_eee
      WHEN 'MECH' THEN v_mech
      WHEN 'CIVIL' THEN v_civil
      WHEN 'AIDS' THEN v_aids
      ELSE v_cse
    END;

    SELECT id INTO v_user_id
    FROM auth.users
    WHERE LOWER(email) = LOWER(v_rec.email)
    LIMIT 1;

    IF v_user_id IS NULL THEN
      v_user_id := gen_random_uuid();

      INSERT INTO auth.users (
        instance_id,
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        raw_app_meta_data,
        raw_user_meta_data,
        created_at,
        updated_at,
        confirmation_token,
        email_change,
        email_change_token_new,
        recovery_token
      )
      VALUES (
        v_instance_id,
        v_user_id,
        'authenticated',
        'authenticated',
        v_rec.email,
        v_pw_hash,
        now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object(
          'full_name', v_rec.full_name,
          'role', 'alumni'
        ),
        now(),
        now(),
        '',
        '',
        '',
        ''
      );

      INSERT INTO auth.identities (
        id,
        user_id,
        provider_id,
        identity_data,
        provider,
        last_sign_in_at,
        created_at,
        updated_at
      )
      VALUES (
        gen_random_uuid(),
        v_user_id,
        v_user_id::text,
        jsonb_build_object(
          'sub', v_user_id::text,
          'email', v_rec.email,
          'email_verified', true,
          'phone_verified', false
        ),
        'email',
        now(),
        now(),
        now()
      )
      ON CONFLICT DO NOTHING;
    END IF;

    INSERT INTO public.profiles (
      id,
      full_name,
      role,
      verification_status,
      department_id,
      batch_year,
      graduation_year,
      profession,
      company,
      industry_domain,
      skills,
      is_entrepreneur,
      startup_name,
      higher_studies,
      open_to_mentorship,
      district,
      state,
      country,
      city,
      current_address,
      address,
      updated_at
    )
    VALUES (
      v_user_id,
      v_rec.full_name,
      'alumni',
      'verified',
      v_dept_id,
      v_rec.grad_year,
      v_rec.grad_year,
      v_rec.profession,
      v_rec.company,
      v_rec.industry_domain,
      v_rec.skills,
      v_rec.is_entrepreneur,
      v_rec.startup_name,
      v_rec.higher_studies,
      v_rec.open_to_mentorship,
      v_rec.district,
      v_rec.state,
      v_rec.country,
      v_rec.district,
      v_rec.current_address,
      LOWER(v_rec.current_address),
      now()
    )
    ON CONFLICT (id) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      role = 'alumni',
      verification_status = 'verified',
      department_id = EXCLUDED.department_id,
      batch_year = EXCLUDED.batch_year,
      graduation_year = EXCLUDED.graduation_year,
      profession = EXCLUDED.profession,
      company = EXCLUDED.company,
      industry_domain = EXCLUDED.industry_domain,
      skills = EXCLUDED.skills,
      is_entrepreneur = EXCLUDED.is_entrepreneur,
      startup_name = EXCLUDED.startup_name,
      higher_studies = EXCLUDED.higher_studies,
      open_to_mentorship = EXCLUDED.open_to_mentorship,
      district = EXCLUDED.district,
      state = EXCLUDED.state,
      country = EXCLUDED.country,
      city = EXCLUDED.city,
      current_address = EXCLUDED.current_address,
      address = EXCLUDED.address,
      updated_at = now();
  END LOOP;
END $$;
