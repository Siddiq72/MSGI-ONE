export type UserRole = 'student' | 'alumni' | 'faculty' | 'admin';

export type VerificationStatus = 'pending' | 'verified' | 'rejected' | 'approved';

export type ConnectionStatus = 'pending' | 'accepted' | 'declined' | 'blocked';

export type IntentTag =
  | 'career_guidance'
  | 'mentorship'
  | 'technical_discussion'
  | 'networking'
  | 'collaboration';

export type ConversationType = 'direct' | 'group';

export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export type OpportunityApprovalStatus = 'pending' | 'approved' | 'rejected';

export type OpportunityCategory = 'internship' | 'job' | 'mentorship' | 'project';

export type OpportunityLocationType = 'remote' | 'onsite' | 'hybrid';

export type OpportunityStatus = 'pending' | 'approved' | 'rejected' | 'closed';

export type OpportunityApplicationStatus = 'submitted' | 'shortlisted' | 'accepted' | 'rejected';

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
  joining_year?: number | null;
  graduation_year?: number | null;
  enrollment_number?: string | null;
  degree_program?: string | null;
  avatar_url: string | null;
  bio: string | null;
  profession?: string | null;
  company: string | null;
  designation: string | null;
  industry_domain?: string | null;
  is_entrepreneur?: boolean | null;
  startup_name?: string | null;
  higher_studies?: string | null;
  open_to_mentorship?: boolean | null;
  city: string | null;
  address?: string | null;
  current_address?: string | null;
  hostel?: string | null;
  district?: string | null;
  state?: string | null;
  country: string | null;
  skills: string[] | null;
  interests: string[] | null;
  verified_by?: string | null;
  verified_at?: string | null;
  college_email?: string | null;
  degree_certificate_url?: string | null;
  degree_certificate_type?: string | null;
  expo_push_token?: string | null;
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
  profile?: Profile;
}

export interface Connection {
  id: string;
  requester_id: string;
  recipient_id: string;
  status: ConnectionStatus;
  intent_tag: IntentTag;
  intro_message: string | null;
  created_at: string;
  responded_at?: string | null;
  requester?: Profile;
  recipient?: Profile;
}

export interface UserBlock {
  blocker_id: string;
  blocked_id: string;
  created_at: string;
}

export interface Conversation {
  id: string;
  title: string | null;
  type: ConversationType;
  created_by: string;
  created_at: string;
  participants?: ConversationParticipant[];
  last_message?: Message;
}

export interface ConversationParticipant {
  conversation_id: string;
  user_id: string;
  joined_at: string;
  role: string | null;
  last_read_at: string | null;
  profile?: Profile;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  sender?: Profile;
}

export type NotificationType = 'connection' | 'application' | 'feed' | 'message' | 'system';

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType | string;
  title: string;
  body: string;
  reference_id?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface Report {
  id: string;
  reporter_id: string;
  target_id: string;
  target_type: string;
  reason: string;
  status: ReportStatus;
  resolved_by: string | null;
  created_at: string;
  reporter?: Profile;
}

export interface Opportunity {
  id: string;
  title: string;
  description: string | null;
  organization: string | null;
  company_or_org?: string | null;
  type: string | null;
  category?: OpportunityCategory | string | null;
  location_type?: OpportunityLocationType | string | null;
  location?: string | null;
  stipend_or_compensation?: string | null;
  application_deadline?: string | null;
  skills_required?: string[] | null;
  application_url: string | null;
  posted_by: string | null;
  approval_status: OpportunityApprovalStatus;
  status?: OpportunityStatus | OpportunityApprovalStatus;
  created_at: string;
  creator?: Profile;
}

export interface OpportunityApplication {
  id: string;
  opportunity_id: string;
  applicant_id: string;
  pitch_note: string;
  portfolio_or_resume_url: string | null;
  status: OpportunityApplicationStatus;
  created_at: string;
  applicant?: Profile;
  opportunity?: Opportunity;
}

export interface SavedOpportunity {
  user_id: string;
  opportunity_id: string;
  created_at: string;
  opportunity?: Opportunity;
}

export type InstitutionalPostType = 'announcement' | 'event' | 'spotlight';

export type EventRsvpStatus = 'going' | 'interested';

export interface InstitutionalPost {
  id: string;
  author_id: string;
  post_type: InstitutionalPostType;
  title: string;
  body: string;
  event_date?: string | null;
  event_location?: string | null;
  is_pinned: boolean;
  created_at: string;
  author?: Profile;
  reactions_count?: number;
  comments_count?: number;
  has_reacted?: boolean;
  user_rsvp?: EventRsvpStatus | null;
  going_count?: number;
  interested_count?: number;
}

export interface PostReaction {
  post_id: string;
  user_id: string;
  created_at: string;
}

export interface PostComment {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  created_at: string;
  author?: Profile;
}

export interface EventRsvp {
  post_id: string;
  user_id: string;
  status: EventRsvpStatus;
  created_at: string;
  user?: Profile;
}
