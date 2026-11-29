import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Clock,
  XCircle,
  Globe,
  Mail,
  FileText,
  RotateCw,
  LogOut,
  Send,
  GraduationCap,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { AlumniVerification } from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';

export default function VerificationPendingScreen() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const insets = useSafeAreaInsets();

  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [institutionalEmail, setInstitutionalEmail] = useState('');
  const [registerNumber, setRegisterNumber] = useState('');
  const [applicantNotes, setApplicantNotes] = useState('');

  const [existingVerification, setExistingVerification] = useState<AlumniVerification | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Fetch existing verification record if any
  useEffect(() => {
    async function loadVerification() {
      if (!user) return;
      try {
        const { data, error } = await supabase
          .from('alumni_verifications')
          .select('*')
          .eq('alumni_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (error) {
          console.error('Error fetching verification status:', error.message);
        } else if (data) {
          setExistingVerification(data as AlumniVerification);
          if (data.linkedin_url) setLinkedinUrl(data.linkedin_url);
          if (data.institutional_email) setInstitutionalEmail(data.institutional_email);
        }
      } catch (err) {
        console.error('Failed to load alumni verification:', err);
      }
    }

    loadVerification();
  }, [user]);

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      await refreshProfile();
      if (user) {
        const { data } = await supabase
          .from('alumni_verifications')
          .select('*')
          .eq('alumni_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (data) setExistingVerification(data as AlumniVerification);
      }
      Alert.alert('Status Updated', 'Your verification status has been refreshed.');
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not refresh status.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSubmitVerification = async () => {
    if (!user) return;

    if (!linkedinUrl.trim() && !institutionalEmail.trim()) {
      Alert.alert(
        'Details Required',
        'Please provide either your LinkedIn profile URL or institutional/work email for alumni verification.'
      );
      return;
    }

    try {
      setSubmitting(true);

      // Insert verification submission into public.alumni_verifications
      const { data, error } = await supabase
        .from('alumni_verifications')
        .insert({
          alumni_id: user.id,
          linkedin_url: linkedinUrl.trim() || null,
          institutional_email: institutionalEmail.trim() || null,
          status: 'pending',
          created_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) {
        Alert.alert('Submission Error', error.message);
        return;
      }

      // Also ensure profile status is 'pending'
      await supabase
        .from('profiles')
        .update({
          verification_status: 'pending',
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id);

      setExistingVerification(data as AlumniVerification);
      await refreshProfile();

      Alert.alert(
        'Submission Received',
        'Your alumni verification request has been submitted to the MSGI Institutional Alumni Office for review.'
      );
    } catch (err: any) {
      Alert.alert('Error', err.message || 'An unexpected error occurred during submission.');
    } finally {
      setSubmitting(false);
    }
  };

  const isRejected = profile?.verification_status === 'rejected' || existingVerification?.status === 'rejected';
  const reviewNotes = existingVerification?.review_notes;

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + Spacing.six },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Institutional Top Bar */}
          <View style={styles.topBar}>
            <View style={styles.msgiBadge}>
              <GraduationCap size={20} color={BrandColors.primary} />
              <Text style={styles.msgiBadgeText}>MSGI Alumni Gate</Text>
            </View>
            <TouchableOpacity
              style={styles.signOutHeaderButton}
              onPress={signOut}
              activeOpacity={0.8}
            >
              <LogOut size={16} color={Colors.light.error} />
              <Text style={styles.signOutHeaderText}>Sign Out</Text>
            </TouchableOpacity>
          </View>

          {/* Status Banner */}
          {isRejected ? (
            <View style={[styles.statusBanner, styles.bannerRejected]}>
              <View style={styles.statusHeader}>
                <XCircle size={24} color={Colors.light.rejected} />
                <View style={styles.statusHeaderText}>
                  <Text style={styles.rejectedTitle}>Verification Needs Attention</Text>
                  <Text style={styles.statusSub}>
                    Your alumni application was reviewed and requires updated information.
                  </Text>
                </View>
              </View>
              {reviewNotes && (
                <View style={styles.reviewNotesBox}>
                  <Text style={styles.reviewNotesLabel}>Feedback from Reviewer:</Text>
                  <Text style={styles.reviewNotesText}>{reviewNotes}</Text>
                </View>
              )}
            </View>
          ) : (
            <View style={[styles.statusBanner, styles.bannerPending]}>
              <View style={styles.statusHeader}>
                <Clock size={24} color={Colors.light.pending} />
                <View style={styles.statusHeaderText}>
                  <Text style={styles.pendingTitle}>Pending Admin/Faculty Review</Text>
                  <Text style={styles.statusSub}>
                    Your institutional alumni credentials are being reviewed by the MSGI Alumni Cell.
                  </Text>
                </View>
              </View>
            </View>
          )}

          {/* User Profile Summary */}
          <View style={styles.profileCard}>
            <Text style={styles.profileName}>{profile?.full_name || user?.email}</Text>
            <Text style={styles.profileDetails}>
              {profile?.departments ? `${profile.departments.code} • ` : ''}
              {profile?.batch_year ? `Class of ${profile.batch_year}` : 'Alumni'}
            </Text>
            <View style={styles.badgeRow}>
              <View style={styles.statusPill}>
                <Text style={styles.statusPillText}>
                  Status: {isRejected ? 'Action Required' : 'Under Review'}
                </Text>
              </View>
            </View>
          </View>

          {/* Verification Form Card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {existingVerification ? 'Update Verification Details' : 'Submit Alumni Verification'}
            </Text>
            <Text style={styles.cardSubtitle}>
              Provide institutional proof or professional profiles to accelerate approval.
            </Text>

            {/* LinkedIn Profile URL */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>LinkedIn Profile URL</Text>
              <View style={styles.inputWrapper}>
                <Globe size={18} color="#0A66C2" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="https://linkedin.com/in/username"
                  placeholderTextColor={Colors.light.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={linkedinUrl}
                  onChangeText={setLinkedinUrl}
                />
              </View>
            </View>

            {/* Institutional / Work Email */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Institutional or Work Email</Text>
              <View style={styles.inputWrapper}>
                <Mail size={18} color={BrandColors.primary} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="name@company.com or alumni email"
                  placeholderTextColor={Colors.light.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={institutionalEmail}
                  onChangeText={setInstitutionalEmail}
                />
              </View>
            </View>

            {/* Optional University Register Number */}
            <View style={styles.inputGroup}>
              <View style={styles.labelWithOptional}>
                <Text style={styles.inputLabel}>University Register Number</Text>
                <Text style={styles.optionalBadge}>Optional</Text>
              </View>
              <View style={styles.inputWrapper}>
                <GraduationCap size={18} color={Colors.light.textSecondary} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 311520104000 (if known)"
                  placeholderTextColor={Colors.light.textMuted}
                  autoCapitalize="characters"
                  value={registerNumber}
                  onChangeText={setRegisterNumber}
                />
              </View>
            </View>

            {/* Applicant Notes (Graduation / Company) */}
            <View style={styles.inputGroup}>
              <View style={styles.labelWithOptional}>
                <Text style={styles.inputLabel}>Applicant Notes</Text>
                <Text style={styles.optionalBadge}>Optional</Text>
              </View>
              <View style={[styles.inputWrapper, styles.textAreaWrapper]}>
                <FileText
                  size={18}
                  color={Colors.light.textSecondary}
                  style={[styles.inputIcon, { marginTop: 4 }]}
                />
                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="Current company, designation, degree details, or additional remarks for the review team..."
                  placeholderTextColor={Colors.light.textMuted}
                  multiline={true}
                  numberOfLines={3}
                  value={applicantNotes}
                  onChangeText={setApplicantNotes}
                />
              </View>
            </View>

            {/* Submit / Update Button */}
            <TouchableOpacity
              style={[styles.primaryButton, submitting && styles.buttonDisabled]}
              onPress={handleSubmitVerification}
              disabled={submitting}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Send size={18} color="#FFFFFF" strokeWidth={2.2} />
                  <Text style={styles.primaryButtonText}>
                    {existingVerification ? 'Update Submission' : 'Submit for Verification'}
                  </Text>
                </>
              )}
            </TouchableOpacity>

            {/* Action Bar (Refresh + Sign Out) */}
            <View style={styles.buttonActionRow}>
              <TouchableOpacity
                style={styles.refreshButton}
                onPress={handleRefresh}
                disabled={refreshing}
                activeOpacity={0.8}
              >
                {refreshing ? (
                  <ActivityIndicator size="small" color={BrandColors.primary} />
                ) : (
                  <>
                    <RotateCw size={16} color={BrandColors.primary} />
                    <Text style={styles.refreshButtonText}>Refresh Status</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.signOutButton}
                onPress={signOut}
                activeOpacity={0.8}
              >
                <LogOut size={16} color={Colors.light.textSecondary} />
                <Text style={styles.signOutButtonText}>Sign Out</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: 100,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.three,
  },
  msgiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  msgiBadgeText: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  signOutHeaderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  signOutHeaderText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.error,
  },
  statusBanner: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    marginBottom: Spacing.three,
    borderWidth: 1,
  },
  bannerPending: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  bannerRejected: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FECACA',
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  statusHeaderText: {
    flex: 1,
  },
  pendingTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#92400E',
  },
  rejectedTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#991B1B',
  },
  statusSub: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  reviewNotesBox: {
    marginTop: 10,
    padding: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.sm,
    borderLeftWidth: 3,
    borderLeftColor: Colors.light.rejected,
  },
  reviewNotesLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.light.rejected,
    marginBottom: 2,
  },
  reviewNotesText: {
    fontSize: 13,
    color: Colors.light.text,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    marginBottom: Spacing.three,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  profileName: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.light.text,
  },
  profileDetails: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    marginTop: 8,
  },
  statusPill: {
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: BrandColors.primary,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.light.text,
  },
  cardSubtitle: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    marginTop: 2,
    marginBottom: Spacing.three,
  },
  inputGroup: {
    marginBottom: Spacing.three,
  },
  labelWithOptional: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
  },
  optionalBadge: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.light.textMuted,
    backgroundColor: Colors.light.surfaceSubtle,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.background,
    paddingHorizontal: Spacing.three,
    height: 48,
  },
  textAreaWrapper: {
    height: 84,
    alignItems: 'flex-start',
    paddingVertical: 8,
  },
  inputIcon: {
    marginRight: Spacing.two,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: Colors.light.text,
    height: '100%',
  },
  textArea: {
    textAlignVertical: 'top',
  },
  primaryButton: {
    flexDirection: 'row',
    backgroundColor: BrandColors.primary,
    height: 48,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: Spacing.two,
    shadowColor: BrandColors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  buttonActionRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: Spacing.three,
  },
  refreshButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: BrandColors.primary,
    backgroundColor: BrandColors.primarySoft,
  },
  refreshButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  signOutButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.surfaceSubtle,
  },
  signOutButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
});
