/**
 * Global Role-Based Access Control (RBAC) permissions and role formatters for MSGI One.
 */

export function canCreateOpportunities(
  profile: { role?: string | null } | null | undefined
): boolean {
  const role = profile?.role?.trim().toLowerCase();
  return role === 'faculty' || role === 'admin';
}

export function canPublishFeedPosts(
  profile: { role?: string | null } | null | undefined
): boolean {
  const role = profile?.role?.trim().toLowerCase();
  return role === 'faculty' || role === 'admin';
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
