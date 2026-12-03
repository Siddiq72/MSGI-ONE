-- =========================================================================
-- MSGI One: Wave 7 Alumni Scale (30+ Profiles) & Deduplication Protections
-- Run this script in the Supabase SQL Editor:
-- https://supabase.com/dashboard/project/snerwhhopitvdzcnylsg/sql
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Normalize whitespace on existing profile directory columns & null empty register nos.
UPDATE public.profiles
SET
  enrollment_number = NULLIF(UPPER(TRIM(enrollment_number)), ''),
  company = NULLIF(REGEXP_REPLACE(TRIM(company), '\s+', ' ', 'g'), ''),
  profession = NULLIF(REGEXP_REPLACE(TRIM(profession), '\s+', ' ', 'g'), ''),
  district = NULLIF(REGEXP_REPLACE(TRIM(district), '\s+', ' ', 'g'), ''),
  state = NULLIF(REGEXP_REPLACE(TRIM(state), '\s+', ' ', 'g'), ''),
  country = NULLIF(REGEXP_REPLACE(TRIM(country), '\s+', ' ', 'g'), '');

-- Clear any legacy duplicate enrollment_number on secondary rows before creating partial unique index
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY LOWER(TRIM(enrollment_number))
      ORDER BY
        CASE WHEN verification_status = 'verified' THEN 0 ELSE 1 END,
        updated_at DESC NULLS LAST,
        created_at ASC
    ) AS rn
  FROM public.profiles
  WHERE enrollment_number IS NOT NULL AND TRIM(enrollment_number) <> ''
)
UPDATE public.profiles p
SET enrollment_number = NULL
FROM ranked r
WHERE p.id = r.id AND r.rn > 1;

-- 2. Database-level duplicate protection & normalized search indexes
CREATE UNIQUE INDEX IF NOT EXISTS uidx_profiles_enrollment_number_norm
  ON public.profiles (LOWER(TRIM(enrollment_number)))
  WHERE enrollment_number IS NOT NULL AND TRIM(enrollment_number) <> '';

CREATE INDEX IF NOT EXISTS idx_profiles_company_norm
  ON public.profiles (LOWER(TRIM(company)));

CREATE INDEX IF NOT EXISTS idx_profiles_profession_norm
  ON public.profiles (LOWER(TRIM(profession)));

CREATE INDEX IF NOT EXISTS idx_profiles_district_norm
  ON public.profiles (LOWER(TRIM(district)));

CREATE INDEX IF NOT EXISTS idx_profiles_state_norm
  ON public.profiles (LOWER(TRIM(state)));

CREATE INDEX IF NOT EXISTS idx_profiles_country_norm
  ON public.profiles (LOWER(TRIM(country)));

-- 3. Idempotently seed 13 additional diverse verified Alumni (bringing total seeded Alumni to 32)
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

  FOR v_rec IN
    SELECT *
    FROM (
      VALUES
        ('arvind.google@msgi.in', 'Arvind Natarajan', 'CSE', 2012, '311508104007', 'Staff Software Engineer', 'Google', 'IT & Software', ARRAY['Cloud Architecture', 'Python', 'Kubernetes']::text[], false, NULL, 'MS Computer Science, Stanford University', true, 'San Francisco', 'California', 'USA', 'Mountain View, San Francisco, California, USA'),
        ('ramya.amazon@msgi.in', 'Ramya Krishnan', 'IT', 2017, '311513205014', 'Principal Solutions Architect', 'Amazon', 'Cloud & AI', ARRAY['Cloud Architecture', 'Java', 'Python']::text[], false, NULL, NULL, true, 'Seattle', 'Washington', 'USA', 'South Lake Union, Seattle, Washington, USA'),
        ('sidharth.nvidia@msgi.in', 'Sidharth Venkat', 'ECE', 2016, '311512106022', 'Senior Silicon Architect', 'Nvidia', 'Core Engineering', ARRAY['VLSI', 'Embedded C', 'Python']::text[], false, NULL, 'MS Computer Engineering, CMU', true, 'San Francisco', 'California', 'USA', 'Santa Clara, California, USA'),
        ('lakshmi.zoho@msgi.in', 'Lakshmi Narayanan', 'CSE', 2018, '311514104039', 'Product Director', 'Zoho', 'IT & Software', ARRAY['Product Management', 'React', 'UI/UX Design']::text[], false, NULL, NULL, true, 'Chennai', 'Tamil Nadu', 'India', 'Estancia IT Park, Guduvanchery, Chennai, Tamil Nadu, India'),
        ('gautam.freshworks@msgi.in', 'Gautam Subramanian', 'IT', 2019, '311515205011', 'Engineering Manager', 'Freshworks', 'IT & Software', ARRAY['React', 'Java', 'Cloud Architecture']::text[], false, NULL, 'MBA, IIM Ahmedabad', true, 'Chennai', 'Tamil Nadu', 'India', 'Perungudi, Chennai, Tamil Nadu, India'),
        ('anisha.qualcomm@msgi.in', 'Anisha Balasubramanian', 'ECE', 2015, '311511106018', 'Staff Firmware Lead', 'Qualcomm', 'Core Engineering', ARRAY['Embedded C', 'VLSI', 'Python']::text[], false, NULL, 'MS ECE, Georgia Tech', false, 'Bengaluru', 'Karnataka', 'India', 'Bagmane Tech Park, Bengaluru, Karnataka, India'),
        ('kiran.paypal@msgi.in', 'Kiran Deshpande', 'CSE', 2014, '311510104029', 'Principal Risk Architect', 'PayPal', 'FinTech', ARRAY['Financial Modeling', 'Java', 'Data Science']::text[], false, NULL, NULL, true, 'London', 'Greater London', 'United Kingdom', 'Richmond, London, United Kingdom'),
        ('tanya.infosys@msgi.in', 'Tanya Menon', 'EEE', 2020, '311516105044', 'Cloud Strategy Consultant', 'Infosys', 'Consulting', ARRAY['Cloud Architecture', 'Product Management', 'Python']::text[], false, NULL, 'MBA, IIM Bangalore', true, 'Pune', 'Maharashtra', 'India', 'Hinjawadi, Pune, Maharashtra, India'),
        ('vivek.tcs@msgi.in', 'Vivek Anand', 'MECH', 2013, '311509114015', 'Digital Twin Lead', 'TCS', 'Core Engineering', ARRAY['CAD / CAM', 'Python', 'Cloud Architecture']::text[], false, NULL, 'M.Sc. Mechanical Engineering, TU Munich', true, 'Munich', 'Bavaria', 'Germany', 'Schwabing, Munich, Germany'),
        ('radhika.siemens@msgi.in', 'Radhika Sundaram', 'EEE', 2021, '311517105009', 'Healthcare IoT Engineer', 'Siemens', 'Healthcare', ARRAY['Embedded C', 'Python', 'Data Science']::text[], false, NULL, 'M.Sc. MedTech, NUS', true, 'Singapore', 'Central Region', 'Singapore', 'Queenstown, Singapore'),
        ('isha.venture@msgi.in', 'Isha Rajasekaran', 'AIDS', 2022, '311518243003', 'Co-Founder & Head of AI', 'VeritasHealth AI', 'Healthcare', ARRAY['Python', 'Data Science', 'React']::text[], true, 'VeritasHealth AI', NULL, true, 'Hyderabad', 'Telangana', 'India', 'HITEC City, Hyderabad, Telangana, India'),
        ('rohit.atlassian@msgi.in', 'Rohit Parthasarathy', 'CIVIL', 2018, '311514103025', 'Senior Design Systems Lead', 'Atlassian', 'Product & Design', ARRAY['UI/UX Design', 'React', 'Product Management']::text[], false, NULL, NULL, true, 'Mumbai', 'Maharashtra', 'India', 'Powai, Mumbai, Maharashtra, India'),
        ('bhavana.edtech@msgi.in', 'Bhavana Chandran', 'CSE', 2024, '311520104052', 'Product Engineer & Co-Founder', 'CampusLoop', 'EdTech', ARRAY['React', 'UI/UX Design', 'Python']::text[], true, 'CampusLoop', 'MS Computer Science, NUS', true, 'Bengaluru', 'Karnataka', 'India', 'Koramangala, Bengaluru, Karnataka, India')
    ) AS t(
      email,
      full_name,
      dept_code,
      grad_year,
      enrollment_number,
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
      enrollment_number,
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
      v_rec.enrollment_number,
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
      enrollment_number = EXCLUDED.enrollment_number,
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
