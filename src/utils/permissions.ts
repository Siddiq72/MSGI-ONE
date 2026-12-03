import { Alert } from 'react-native';

/**
 * Global Role-Based Access Control (RBAC) permissions and role formatters for MSGI One.
 */

export function isVerifiedAccount(
  profile: { role?: string | null; verification_status?: string | null } | null | undefined
): boolean {
  if (!profile) return false;
  const role = profile.role?.trim().toLowerCase();
  const status = profile.verification_status?.trim().toLowerCase();
  if (role === 'admin') {
    return status !== 'pending' && status !== 'rejected';
  }
  return status === 'verified';
}

export function canPerformInteractiveActions(
  profile: { role?: string | null; verification_status?: string | null } | null | undefined
): boolean {
  return isVerifiedAccount(profile);
}

export function canCreateOpportunities(
  profile: { role?: string | null; verification_status?: string | null } | null | undefined
): boolean {
  const role = profile?.role?.trim().toLowerCase();
  return (role === 'faculty' || role === 'admin') && isVerifiedAccount(profile);
}

export function canPublishFeedPosts(
  profile: { role?: string | null; verification_status?: string | null } | null | undefined
): boolean {
  const role = profile?.role?.trim().toLowerCase();
  return (role === 'faculty' || role === 'admin') && isVerifiedAccount(profile);
}

export function canManageVerifications(
  profile: { role?: string | null; verification_status?: string | null } | null | undefined
): boolean {
  const role = profile?.role?.trim().toLowerCase();
  const status = profile?.verification_status?.trim().toLowerCase();
  if (role === 'admin') {
    return status === 'verified' || status === 'not_required' || status === 'approved';
  }
  if (role === 'faculty') {
    return status === 'verified';
  }
  return false;
}

export function promptPendingVerification(onGoToProfile?: () => void): void {
  Alert.alert(
    'View-Only Mode',
    'Your account is awaiting Admin verification. Upload your Degree Certificate on your Profile to unlock Connect, Messaging, and Posting.',
    onGoToProfile
      ? [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Go to Profile', onPress: onGoToProfile },
        ]
      : [{ text: 'OK' }]
  );
}

export function formatPosterRoleLabel(
  creator?: { role?: string | null; batch_year?: number | null } | null
): string {
  if (!creator?.role) return 'Member';
  const role = creator.role.trim().toLowerCase();
  if (role === 'admin') return 'Institutional Admin';
  if (role === 'faculty') return 'Faculty';
  if (role === 'alumni') {
    return creator.batch_year
      ? `Alumni ('${String(creator.batch_year).slice(-2)})`
      : 'Alumni';
  }
  if (role === 'student') return 'Student';
  return role.charAt(0).toUpperCase() + role.slice(1);
}
