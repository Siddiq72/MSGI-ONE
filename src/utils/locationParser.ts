/**
 * Location Parser Utility for MSGI One
 * Extracts structured district, state, and country from freeform or comma-separated addresses.
 * Provides smart defaults focused on Tamil Nadu and pan-Indian institutions.
 */

// Known 38 districts of Tamil Nadu
export const TAMIL_NADU_DISTRICTS: readonly string[] = [
  'Ariyalur',
  'Chengalpattu',
  'Chennai',
  'Coimbatore',
  'Cuddalore',
  'Dharmapuri',
  'Dindigul',
  'Erode',
  'Kallakurichi',
  'Kanchipuram',
  'Kanyakumari',
  'Karur',
  'Krishnagiri',
  'Madurai',
  'Mayiladuthurai',
  'Nagapattinam',
  'Namakkal',
  'Nilgiris',
  'Perambalur',
  'Pudukkottai',
  'Ramanathapuram',
  'Ranipet',
  'Salem',
  'Sivaganga',
  'Tenkasi',
  'Thanjavur',
  'Theni',
  'Thoothukudi',
  'Tiruchirappalli',
  'Tirunelveli',
  'Tirupathur',
  'Tiruppur',
  'Tiruvallur',
  'Tiruvannamalai',
  'Tiruvarur',
  'Vellore',
  'Viluppuram',
  'Virudhunagar',
] as const;

// Common aliases and shortforms mapped to standard canonical names
const DISTRICT_ALIASES: Record<string, string> = {
  'trichy': 'Tiruchirappalli',
  'tiruchi': 'Tiruchirappalli',
  'kovai': 'Coimbatore',
  'madras': 'Chennai',
  'ooty': 'Nilgiris',
  'tuticorin': 'Thoothukudi',
  'tanjore': 'Thanjavur',
  'kanyakumari district': 'Kanyakumari',
  'tirupur': 'Tiruppur',
  'villupuram': 'Viluppuram',
  'thiruvallur': 'Tiruvallur',
  'thiruvarur': 'Tiruvarur',
  'thiruvannamalai': 'Tiruvannamalai',
  'kanchi': 'Kanchipuram',
  'bengaluru': 'Bengaluru Urban',
  'bangalore': 'Bengaluru Urban',
};

// Known Indian States & Union Territories
const INDIAN_STATES = [
  'Tamil Nadu',
  'Kerala',
  'Karnataka',
  'Andhra Pradesh',
  'Telangana',
  'Maharashtra',
  'Puducherry',
  'Delhi',
  'Goa',
  'Gujarat',
  'Rajasthan',
  'Uttar Pradesh',
  'West Bengal',
];

export interface ParsedLocation {
  district: string;
  state: string;
  country: string;
}

const STREET_FRAGMENT_REGEX =
  /\b(street|st\.?|road|rd\.?|avenue|ave\.?|lane|ln\.?|cross|main|nagar|colony|block|sector|floor|flat|apt|apartment|door|plot|house|no\.?)\b/i;

const PRESERVED_ACRONYMS: Record<string, string> = {
  usa: 'USA',
  uae: 'UAE',
  uk: 'UK',
};

/**
 * Trims whitespace, collapses multiple spaces, applies Title Case, preserves
 * common country acronyms (USA, UAE, UK), and returns null when empty.
 */
export function normalizeLocationField(value?: string | null): string | null {
  if (!value) return null;
  const collapsed = value.trim().replace(/\s+/g, ' ');
  if (!collapsed) return null;

  return collapsed
    .split(' ')
    .map((word) => {
      const lower = word.toLowerCase();
      if (PRESERVED_ACRONYMS[lower]) {
        return PRESERVED_ACRONYMS[lower];
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/**
 * Returns true when a location string looks like a clean district, state, or
 * country name rather than a raw street address fragment.
 */
export function isValidLocationChipValue(value?: string | null): boolean {
  const normalized = normalizeLocationField(value);
  if (!normalized || normalized.length < 2 || normalized.length > 40) {
    return false;
  }
  if (/\d/.test(normalized)) {
    return false;
  }
  if (STREET_FRAGMENT_REGEX.test(normalized)) {
    return false;
  }
  return true;
}

/**
 * Parses a free-text or comma-separated address into structured location fields.
 * Example inputs:
 *  "14 Anna Nagar, Chennai, Tamil Nadu, India"
 *  "Gandhipuram, Coimbatore"
 *  "Trichy - 620001"
 *  "Vellore, Tamil Nadu"
 */
export function parseAddressLocation(rawAddress: string | null | undefined): ParsedLocation {
  if (!rawAddress || !rawAddress.trim()) {
    return {
      district: '',
      state: '',
      country: '',
    };
  }

  const cleaned = rawAddress.trim();
  const lowerAddress = cleaned.toLowerCase();

  let detectedDistrict = '';
  let detectedState = '';
  let detectedCountry = '';

  // 1. Check for Country
  if (/\bindia\b/i.test(cleaned)) {
    detectedCountry = 'India';
  } else if (/\b(usa|united states|uk|united kingdom|singapore|uae|dubai|canada|germany|australia)\b/i.test(cleaned)) {
    const m = cleaned.match(/\b(usa|united states|uk|united kingdom|singapore|uae|dubai|canada|germany|australia)\b/i);
    if (m) detectedCountry = m[0].toUpperCase();
  }

  // 2. Check for State
  for (const st of INDIAN_STATES) {
    const stateRegex = new RegExp(`\\b${st}\\b`, 'i');
    if (stateRegex.test(cleaned)) {
      detectedState = st;
      break;
    }
  }

  // 3. Check for Known Tamil Nadu Districts & Aliases
  for (const [alias, canonical] of Object.entries(DISTRICT_ALIASES)) {
    const aliasRegex = new RegExp(`\\b${alias}\\b`, 'i');
    if (aliasRegex.test(lowerAddress)) {
      detectedDistrict = canonical;
      if (!detectedState) detectedState = 'Tamil Nadu';
      if (!detectedCountry) detectedCountry = 'India';
      break;
    }
  }

  if (!detectedDistrict) {
    for (const dist of TAMIL_NADU_DISTRICTS) {
      const distRegex = new RegExp(`\\b${dist}\\b`, 'i');
      if (distRegex.test(lowerAddress)) {
        detectedDistrict = dist;
        if (!detectedState) detectedState = 'Tamil Nadu';
        if (!detectedCountry) detectedCountry = 'India';
        break;
      }
    }
  }

  // 4. Fallback: Parse comma-separated parts if no district keyword matched
  if (!detectedDistrict) {
    const parts = cleaned
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p.length > 0);

    if (parts.length >= 2) {
      // Typically: [Street/Area, District/City, State, Country]
      const candidate = parts[parts.length - 2].replace(/\d+/g, '').trim();
      if (
        candidate.length > 2 &&
        candidate.toLowerCase() !== detectedState.toLowerCase() &&
        !STREET_FRAGMENT_REGEX.test(candidate)
      ) {
        detectedDistrict = candidate;
      } else if (parts.length >= 3) {
        const fallbackCandidate = parts[parts.length - 3].replace(/\d+/g, '').trim();
        if (fallbackCandidate.length > 2 && !STREET_FRAGMENT_REGEX.test(fallbackCandidate)) {
          detectedDistrict = fallbackCandidate;
        }
      }
    }

    if (!detectedDistrict && parts.length === 1) {
      const candidate = parts[0].replace(/\d+/g, '').trim();
      if (
        candidate.length > 2 &&
        candidate.toLowerCase() !== detectedState.toLowerCase() &&
        !STREET_FRAGMENT_REGEX.test(candidate)
      ) {
        detectedDistrict = candidate;
      }
    }
  }

  return {
    district: normalizeLocationField(detectedDistrict) ?? '',
    state: normalizeLocationField(detectedState) ?? '',
    country: normalizeLocationField(detectedCountry) ?? '',
  };
}

/**
 * Convert string to clean Title Case for UI display (e.g., "chennai" -> "Chennai", "tamil nadu" -> "Tamil Nadu")
 */
export function toTitleCase(str: string | null | undefined): string {
  return normalizeLocationField(str) ?? '';
}

/**
 * Format structured location into a readable string badge (e.g. "Chennai, Tamil Nadu, India")
 * Renders in clean Title Case.
 */
export function formatLocationString(profile?: {
  district?: string | null;
  state?: string | null;
  country?: string | null;
  city?: string | null;
} | null): string {
  if (!profile) return 'Tamil Nadu, India';

  const district = toTitleCase(profile.district || profile.city);
  const state = toTitleCase(profile.state);
  const country = toTitleCase(profile.country);

  const parts = [district, state, country].filter((p) => p.length > 0);
  if (parts.length > 0) {
    return parts.join(', ');
  }
  return 'Tamil Nadu, India';
}
