import { UserRole, VerificationStatus } from '@/types/database';
import { supabase } from '@/lib/supabase';

/**
 * Shared helper to format institutional member role display labels.
 * Rules:
 *  - 'admin' -> 'Faculty'
 *  - 'alumni' -> 'Verified Alumni' (if verified) or 'Alumni'
 *  - 'student' -> 'Student'
 *  - default -> 'Member'
 */
export function getRoleDisplayLabel(
  role?: UserRole | string | null,
  verificationStatus?: VerificationStatus | string | null
): string {
  if (!role) return 'Member';
  const normalized = role.toLowerCase();

  if (normalized === 'admin') {
    return 'Faculty';
  }

  if (normalized === 'alumni') {
    return verificationStatus === 'verified' ? 'Verified Alumni' : 'Alumni';
  }

  if (normalized === 'student') {
    return 'Student';
  }

  if (normalized === 'faculty') {
    return 'Faculty';
  }

  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

/**
 * Standard UUID regex for validating PostgreSQL uuid identifiers.
 */
export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Checks whether a string is a valid UUID format.
 */
export function isValidUUID(id?: string | null): boolean {
  if (!id) return false;
  return UUID_REGEX.test(id.trim());
}

/**
 * Resolves or creates a genuine 1-on-1 direct conversation UUID in Supabase
 * using the get_or_create_direct_conversation SECURITY DEFINER RPC.
 */
export async function getOrCreateDirectConversation(targetUserId: string): Promise<string> {
  const { data, error } = await supabase.rpc('get_or_create_direct_conversation', {
    target_user_id: targetUserId,
  });

  if (error) {
    throw new Error(error.message);
  }

  const conversation = typeof data === 'string' ? JSON.parse(data) : data;
  if (!conversation || !conversation.id) {
    throw new Error('Failed to resolve conversation ID from server');
  }

  return conversation.id;
}
