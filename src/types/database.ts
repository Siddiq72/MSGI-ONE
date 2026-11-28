export type UserRole = 'student' | 'alumni' | 'faculty' | 'admin';

export type VerificationStatus = 'pending' | 'verified' | 'rejected';

export interface Department {
  id: string;
  code: string;
  name: string;
  created_at?: string;
}

export interface Profile {
  id: string;
  full_name: string | null;
  role: UserRole;
  verification_status: VerificationStatus;
  department_id: string | null;
  batch_year: number | null;
  current_year: number | null;
  avatar_url: string | null;
  bio: string | null;
  company: string | null;
  designation: string | null;
  city: string | null;
  country: string | null;
  skills: string[] | null;
  interests: string[] | null;
  created_at: string;
  updated_at: string;
  departments?: {
    code: string;
    name: string;
  } | null;
}

export interface AlumniVerification {
  id: string;
  alumni_id: string;
  linkedin_url: string | null;
  institutional_email: string | null;
  status: VerificationStatus;
  review_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}
