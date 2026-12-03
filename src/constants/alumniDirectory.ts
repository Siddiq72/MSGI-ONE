import { Profile } from '@/types/database';

export type FilterMatchMode = 'AND' | 'OR';

export type DirectorySortOption =
  | 'name_asc'
  | 'grad_newest'
  | 'grad_oldest'
  | 'company_asc';

export const INDUSTRY_DOMAINS = [
  'IT & Software',
  'Core Engineering',
  'FinTech',
  'Consulting',
  'Healthcare',
  'EdTech',
  'Cloud & AI',
  'Product & Design',
] as const;

export const COMMON_SKILLS = [
  'React',
  'Cloud Architecture',
  'Embedded C',
  'Data Science',
  'Product Management',
  'Python',
  'Java',
  'UI/UX Design',
  'Kubernetes',
  'VLSI',
  'Financial Modeling',
  'CAD / CAM',
] as const;

export const DIRECTORY_SORT_OPTIONS: {
  value: DirectorySortOption;
  label: string;
  shortLabel: string;
}[] = [
  { value: 'name_asc', label: 'Name (A–Z)', shortLabel: 'Name A–Z' },
  { value: 'grad_newest', label: 'Graduation Year (Newest First)', shortLabel: 'Batch: Newest' },
  { value: 'grad_oldest', label: 'Graduation Year (Oldest First)', shortLabel: 'Batch: Oldest' },
  { value: 'company_asc', label: 'Company (A–Z)', shortLabel: 'Company A–Z' },
];

export interface AdvancedFilterCriteria {
  profession: string;
  company: string;
  district: string;
  state: string;
  country: string;
  industryDomain: string;
  skills: string[];
  customSkill: string;
  openToMentorship: boolean;
  isEntrepreneur: boolean;
  hasHigherStudies: boolean;
}

export const EMPTY_ADVANCED_FILTERS: AdvancedFilterCriteria = {
  profession: '',
  company: '',
  district: '',
  state: '',
  country: '',
  industryDomain: '',
  skills: [],
  customSkill: '',
  openToMentorship: false,
  isEntrepreneur: false,
  hasHigherStudies: false,
};

/**
 * Parses comma-separated skill tags into deduplicated, trimmed strings.
 */
export function parseSkillsInput(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of raw.split(',')) {
    const trimmed = part.trim().replace(/\s+/g, ' ');
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }

  return result;
}

export function getGraduationYear(
  profile: Pick<Profile, 'graduation_year' | 'batch_year'>
): number | null {
  return profile.graduation_year ?? profile.batch_year ?? null;
}

/**
 * Normalizes whitespace for safe trim + case-insensitive directory comparisons.
 */
export function normalizeDirectoryToken(value: string | null | undefined): string {
  return (value || '').replace(/\s+/g, ' ').trim();
}

/**
 * Deduplicates directory profiles by `id` and normalized `enrollment_number`,
 * preferring verified/richer entries and normalizing trimmed text/skills.
 */
export function deduplicateAndNormalizeProfiles(profiles: Profile[]): Profile[] {
  const byId = new Map<string, Profile>();
  const regNoToId = new Map<string, string>();

  const richnessScore = (p: Profile) =>
    (p.verification_status === 'verified' ? 10 : 0) +
    (p.company ? 2 : 0) +
    (p.industry_domain ? 2 : 0) +
    (p.skills?.length || 0);

  for (const raw of profiles) {
    if (!raw?.id) continue;

    const normalizedSkills = parseSkillsInput((raw.skills || []).join(','));
    const normalized: Profile = {
      ...raw,
      full_name: normalizeDirectoryToken(raw.full_name) || raw.full_name,
      profession: normalizeDirectoryToken(raw.profession) || null,
      company: normalizeDirectoryToken(raw.company) || null,
      industry_domain: normalizeDirectoryToken(raw.industry_domain) || null,
      higher_studies: normalizeDirectoryToken(raw.higher_studies) || null,
      startup_name: normalizeDirectoryToken(raw.startup_name) || null,
      district: normalizeDirectoryToken(raw.district) || null,
      state: normalizeDirectoryToken(raw.state) || null,
      country: normalizeDirectoryToken(raw.country) || null,
      enrollment_number: raw.enrollment_number
        ? normalizeDirectoryToken(raw.enrollment_number).toUpperCase()
        : null,
      skills: normalizedSkills,
    };

    const existingById = byId.get(normalized.id);
    if (existingById) {
      if (richnessScore(normalized) > richnessScore(existingById)) {
        byId.set(normalized.id, normalized);
      }
      continue;
    }

    const regKey = normalized.enrollment_number?.toLowerCase() || '';
    if (regKey) {
      const existingIdForReg = regNoToId.get(regKey);
      if (existingIdForReg) {
        const existingProfile = byId.get(existingIdForReg);
        if (existingProfile && richnessScore(normalized) <= richnessScore(existingProfile)) {
          continue;
        }
        byId.delete(existingIdForReg);
      }
      regNoToId.set(regKey, normalized.id);
    }

    byId.set(normalized.id, normalized);
  }

  return Array.from(byId.values());
}

export interface AlumniInsightsSummary {
  totalAlumni: number;
  openToMentorship: number;
  entrepreneurs: number;
  higherStudies: number;
}

/**
 * Computes compact Alumni cohort metrics from deduplicated directory profiles.
 */
export function computeAlumniInsights(profiles: Profile[]): AlumniInsightsSummary {
  const alumniProfiles = profiles.filter((p) => p.role === 'alumni');
  let openToMentorship = 0;
  let entrepreneurs = 0;
  let higherStudies = 0;

  for (const p of alumniProfiles) {
    if (p.open_to_mentorship) openToMentorship += 1;
    if (p.is_entrepreneur) entrepreneurs += 1;
    if (p.higher_studies && p.higher_studies.trim().length > 0) higherStudies += 1;
  }

  return {
    totalAlumni: alumniProfiles.length,
    openToMentorship,
    entrepreneurs,
    higherStudies,
  };
}

/**
 * Evaluates all active advanced directory criteria against a profile using
 * AND (match all active criteria) or OR (match any active criteria).
 */
export function matchesAdvancedFilters(
  profile: Profile,
  criteria: AdvancedFilterCriteria,
  matchMode: FilterMatchMode
): boolean {
  const checks: boolean[] = [];

  const prof = normalizeDirectoryToken(criteria.profession).toLowerCase();
  if (prof) {
    checks.push(normalizeDirectoryToken(profile.profession).toLowerCase().includes(prof));
  }

  const comp = normalizeDirectoryToken(criteria.company).toLowerCase();
  if (comp) {
    checks.push(normalizeDirectoryToken(profile.company).toLowerCase().includes(comp));
  }

  const dist = normalizeDirectoryToken(criteria.district).toLowerCase();
  if (dist) {
    checks.push(normalizeDirectoryToken(profile.district).toLowerCase().includes(dist));
  }

  const st = normalizeDirectoryToken(criteria.state).toLowerCase();
  if (st) {
    checks.push(normalizeDirectoryToken(profile.state).toLowerCase().includes(st));
  }

  const ctry = normalizeDirectoryToken(criteria.country).toLowerCase();
  if (ctry) {
    checks.push(normalizeDirectoryToken(profile.country).toLowerCase().includes(ctry));
  }

  const domain = normalizeDirectoryToken(criteria.industryDomain).toLowerCase();
  if (domain) {
    checks.push(
      normalizeDirectoryToken(profile.industry_domain).toLowerCase() === domain
    );
  }

  const requiredSkills = [
    ...criteria.skills,
    ...parseSkillsInput(criteria.customSkill),
  ].map((s) => s.toLowerCase());

  if (requiredSkills.length > 0) {
    const memberSkills = (profile.skills || []).map((s) => s.trim().toLowerCase());
    // Selected skills: in AND mode, profile matches if it has every selected skill
    // (or in OR mode, any selected skill)
    const skillMatch =
      matchMode === 'AND'
        ? requiredSkills.every((req) =>
            memberSkills.some((ms) => ms === req || ms.includes(req))
          )
        : requiredSkills.some((req) =>
            memberSkills.some((ms) => ms === req || ms.includes(req))
          );
    checks.push(skillMatch);
  }

  if (criteria.openToMentorship) {
    checks.push(Boolean(profile.open_to_mentorship));
  }

  if (criteria.isEntrepreneur) {
    checks.push(Boolean(profile.is_entrepreneur));
  }

  if (criteria.hasHigherStudies) {
    checks.push(Boolean(profile.higher_studies && profile.higher_studies.trim().length > 0));
  }

  if (checks.length === 0) return true;
  return matchMode === 'AND' ? checks.every(Boolean) : checks.some(Boolean);
}

/**
 * Sorts profiles deterministically with case-insensitive name tie-breaking
 * and graceful handling of null companies or graduation years.
 */
export function sortDirectoryProfiles(
  list: Profile[],
  sortBy: DirectorySortOption
): Profile[] {
  const compareNames = (a: Profile, b: Profile) =>
    (a.full_name || '').trim().localeCompare((b.full_name || '').trim(), undefined, {
      sensitivity: 'base',
    });

  return [...list].sort((a, b) => {
    if (sortBy === 'name_asc') {
      return compareNames(a, b);
    }

    if (sortBy === 'grad_newest' || sortBy === 'grad_oldest') {
      const yearA = getGraduationYear(a);
      const yearB = getGraduationYear(b);
      if (yearA === null && yearB === null) return compareNames(a, b);
      if (yearA === null) return 1;
      if (yearB === null) return -1;
      if (yearA !== yearB) {
        return sortBy === 'grad_newest' ? yearB - yearA : yearA - yearB;
      }
      return compareNames(a, b);
    }

    if (sortBy === 'company_asc') {
      const compA = (a.company || '').trim();
      const compB = (b.company || '').trim();
      if (!compA && !compB) return compareNames(a, b);
      if (!compA) return 1;
      if (!compB) return -1;
      const cmp = compA.localeCompare(compB, undefined, { sensitivity: 'base' });
      return cmp !== 0 ? cmp : compareNames(a, b);
    }

    return compareNames(a, b);
  });
}
