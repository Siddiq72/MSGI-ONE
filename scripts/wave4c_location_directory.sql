-- =========================================================================
-- MSGI One: Wave 4C Structured Location & District Directory Migration
-- Run this script in the Supabase SQL Editor:
-- https://supabase.com/dashboard/project/snerwhhopitvdzcnylsg/sql
-- =========================================================================

-- 1. Add structured location columns to public.profiles
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS district text,
  ADD COLUMN IF NOT EXISTS state text DEFAULT 'Tamil Nadu',
  ADD COLUMN IF NOT EXISTS country text DEFAULT 'India';

-- 2. Create index on LOWER(district) for instant case-insensitive searching
CREATE INDEX IF NOT EXISTS idx_profiles_district_lower 
  ON public.profiles(LOWER(district));

CREATE INDEX IF NOT EXISTS idx_profiles_state_lower 
  ON public.profiles(LOWER(state));

-- 3. Idempotent backfill: derive district from existing city or address if empty & normalize to lowercase
UPDATE public.profiles
SET 
  address = NULLIF(LOWER(TRIM(address)), ''),
  district = LOWER(COALESCE(NULLIF(TRIM(district), ''), NULLIF(TRIM(city), ''), 'chennai')),
  state = LOWER(COALESCE(NULLIF(TRIM(state), ''), 'tamil nadu')),
  country = LOWER(COALESCE(NULLIF(TRIM(country), ''), 'india')),
  city = LOWER(COALESCE(NULLIF(TRIM(city), ''), NULLIF(TRIM(district), ''), 'chennai'))
WHERE district IS NULL OR district = '' OR district <> LOWER(TRIM(district));

-- Ensure default values for state and country
UPDATE public.profiles
SET state = 'tamil nadu'
WHERE state IS NULL OR state = '';

UPDATE public.profiles
SET country = 'india'
WHERE country IS NULL OR country = '';

-- 4. Trigger function to auto-normalize address, district, state, country to trimmed lowercase
CREATE OR REPLACE FUNCTION public.normalize_profile_location()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.address IS NOT NULL THEN
    NEW.address := NULLIF(LOWER(TRIM(NEW.address)), '');
  END IF;

  IF NEW.district IS NOT NULL THEN
    NEW.district := NULLIF(LOWER(TRIM(NEW.district)), '');
  END IF;

  IF NEW.state IS NOT NULL THEN
    NEW.state := NULLIF(LOWER(TRIM(NEW.state)), '');
  END IF;

  IF NEW.country IS NOT NULL THEN
    NEW.country := NULLIF(LOWER(TRIM(NEW.country)), '');
  END IF;

  IF NEW.city IS NOT NULL THEN
    NEW.city := NULLIF(LOWER(TRIM(NEW.city)), '');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_profile_location ON public.profiles;
CREATE TRIGGER trg_normalize_profile_location
BEFORE INSERT OR UPDATE OF address, district, state, country, city ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.normalize_profile_location();
