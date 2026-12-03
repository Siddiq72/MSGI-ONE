import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ChevronLeft,
  ShieldCheck,
  Building2,
  Calendar,
  Briefcase,
  MapPin,
  Sparkles,
  UserPlus,
  MessageSquare,
  Flag,
  Check,
  Ban,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Profile, Connection, IntentTag } from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import { getRoleDisplayLabel, getOrCreateDirectConversation } from '@/lib/chat';
import { formatLocationString } from '@/utils/locationParser';
import {
  canPerformInteractiveActions,
  promptPendingVerification,
} from '@/utils/permissions';

const INTENT_TAGS: { label: string; value: IntentTag }[] = [
  { label: 'Mentorship', value: 'mentorship' },
  { label: 'Career Guidance', value: 'career_guidance' },
  { label: 'Technical Discussion', value: 'technical_discussion' },
  { label: 'Networking', value: 'networking' },
  { label: 'Collaboration', value: 'collaboration' },
];

export default function PublicProfileScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, profile: currentProfile } = useAuth();
  const insets = useSafeAreaInsets();
  const isInteractive = canPerformInteractiveActions(currentProfile);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  // Connection state
  const [connection, setConnection] = useState<Connection | null>(null);
  const [connectModalVisible, setConnectModalVisible] = useState(false);
  const [selectedIntent, setSelectedIntent] = useState<IntentTag>('mentorship');
  const [introMessage, setIntroMessage] = useState('');
  const [sendingConnect, setSendingConnect] = useState(false);

  // Report modal state
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const fetchProfileData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          id,
          full_name,
          role,
          verification_status,
          department_id,
          batch_year,
          graduation_year,
          current_year,
          degree_program,
          avatar_url,
          bio,
          profession,
          company,
          designation,
          industry_domain,
          is_entrepreneur,
          startup_name,
          higher_studies,
          open_to_mentorship,
          district,
          state,
          city,
          country,
          skills,
          interests,
          created_at,
          updated_at,
          departments (
            code,
            name
          )
        `)
        .eq('id', id)
        .maybeSingle();

      if (error) {
        console.error('Error fetching member profile:', error.message);
      } else {
        setProfile(data as Profile | null);
      }

      // Check connection status
      if (user) {
        const { data: conn } = await supabase
          .from('connections')
          .select('*')
          .or(`and(requester_id.eq.${user.id},recipient_id.eq.${id}),and(requester_id.eq.${id},recipient_id.eq.${user.id})`)
          .maybeSingle();

        if (conn) setConnection(conn as Connection);
      }
    } catch (err) {
      console.error('Failed to load profile data:', err);
    } finally {
      setLoading(false);
    }
  }, [id, user]);

  useEffect(() => {
    fetchProfileData();
  }, [fetchProfileData]);

  // Handle Connect
  const handleSubmitConnect = async () => {
    if (!user || !profile) return;
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    try {
      setSendingConnect(true);
      const { data, error } = await supabase
        .from('connections')
        .insert({
          requester_id: user.id,
          recipient_id: profile.id,
          status: 'pending',
          intent_tag: selectedIntent,
          intro_message: introMessage.trim() || null,
          created_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) {
        Alert.alert('Connection Error', error.message);
      } else {
        setConnection(data as Connection);
        setConnectModalVisible(false);
        Alert.alert('Request Sent', 'Your connection request has been sent.');
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to send request.');
    } finally {
      setSendingConnect(false);
    }
  };

  // Handle Block User
  const handleBlockUser = async () => {
    if (!user || !profile) return;
    Alert.alert(
      'Block User',
      `Are you sure you want to block ${profile.full_name}? They will not be able to message you or see your profile.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase.from('user_blocks').insert({
                blocker_id: user.id,
                blocked_id: profile.id,
                created_at: new Date().toISOString(),
              });
              if (error) {
                Alert.alert('Error', error.message);
              } else {
                Alert.alert('User Blocked', `${profile.full_name} has been blocked.`);
                router.back();
              }
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Failed to block user.');
            }
          },
        },
      ]
    );
  };

  // Handle Submit Report
  const handleSubmitReport = async () => {
    if (!user || !profile || !reportReason.trim()) {
      Alert.alert('Reason Required', 'Please enter a description for the report.');
      return;
    }

    try {
      setSubmittingReport(true);
      const { error } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_id: profile.id,
        target_type: 'user',
        reason: reportReason.trim(),
        status: 'open',
        created_at: new Date().toISOString(),
      });

      if (error) {
        Alert.alert('Report Error', error.message);
      } else {
        setReportModalVisible(false);
        setReportReason('');
        Alert.alert(
          'Report Received',
          'Thank you for keeping MSGI One safe. The administrative team has been notified.'
        );
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to submit report.');
    } finally {
      setSubmittingReport(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={BrandColors.primary} />
      </View>
    );
  }

  if (!profile) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <Text style={styles.emptyTitle}>Member Not Found</Text>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Text style={styles.backButtonText}>Return</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const isVerified = profile.role === 'alumni' && profile.verification_status === 'verified';
  const roleDisplay = getRoleDisplayLabel(profile.role, profile.verification_status);
  const isSelf = user?.id === profile.id;
  const displayBatchYear = profile.graduation_year ?? profile.batch_year;
  const careerHeadline = profile.profession
    ? profile.company
      ? `${profile.profession} at ${profile.company}`
      : profile.profession
    : profile.company
    ? profile.designation
      ? `${profile.designation} at ${profile.company}`
      : profile.company
    : profile.designation || null;
  const hasLocation = Boolean(
    profile.district || profile.state || profile.country || profile.city
  );
  const formattedLocation = hasLocation ? formatLocationString(profile) : null;

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Header */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backTouch}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ChevronLeft size={24} color={BrandColors.primary} />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>Member Profile</Text>
        {!isSelf && (
          <TouchableOpacity
            style={styles.flagButton}
            onPress={() => setReportModalVisible(true)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Flag size={18} color={Colors.light.error} />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + Spacing.six },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Card Header */}
        <View style={styles.headerCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {profile.full_name ? profile.full_name.charAt(0).toUpperCase() : 'M'}
            </Text>
          </View>
          <View style={styles.nameRow}>
            <Text style={styles.fullName}>{profile.full_name || 'MSGI Member'}</Text>
            {isVerified && <ShieldCheck size={20} color={Colors.light.verified} strokeWidth={2.5} />}
          </View>

          <View style={styles.pillRow}>
            <View style={styles.rolePill}>
              <Text style={styles.rolePillText}>{roleDisplay}</Text>
            </View>
            {profile.departments && (
              <View style={styles.deptPill}>
                <Building2 size={12} color={BrandColors.primary} />
                <Text style={styles.deptPillText}>{profile.departments.code}</Text>
              </View>
            )}
            {displayBatchYear && (
              <View style={styles.deptPill}>
                <Calendar size={12} color={BrandColors.primary} />
                <Text style={styles.deptPillText}>Class of {displayBatchYear}</Text>
              </View>
            )}
          </View>

          {careerHeadline && (
            <View style={styles.companyRow}>
              <Briefcase size={14} color={Colors.light.textSecondary} />
              <Text style={styles.companyText}>{careerHeadline}</Text>
            </View>
          )}

          {formattedLocation && (
            <View style={styles.locationRow}>
              <MapPin size={14} color={Colors.light.textSecondary} />
              <Text style={styles.locationText}>{formattedLocation}</Text>
            </View>
          )}

          {/* Action Row */}
          {!isSelf && (
            <View style={styles.actionRow}>
              {connection?.status === 'accepted' ? (
                <TouchableOpacity
                  style={[styles.messageButton, !isInteractive && { opacity: 0.55 }]}
                  onPress={async () => {
                    if (!user) return;
                    if (!isInteractive) {
                      promptPendingVerification(() => router.push('/(tabs)/profile'));
                      return;
                    }
                    try {
                      const conversationId = await getOrCreateDirectConversation(profile.id);
                      router.push({
                        pathname: '/chat/[id]',
                        params: { id: conversationId, name: profile.full_name || 'Member', isGroup: 'false', otherUserId: profile.id },
                      });
                    } catch (err: any) {
                      console.error('Error starting chat:', err);
                      Alert.alert('Chat Error', err?.message || 'Could not open chat.');
                    }
                  }}
                >
                  <MessageSquare size={16} color="#FFFFFF" />
                  <Text style={styles.messageButtonText}>Message</Text>
                </TouchableOpacity>
              ) : connection?.status === 'pending' ? (
                <View style={styles.pendingBadge}>
                  <Text style={styles.pendingBadgeText}>
                    {connection.requester_id === user?.id ? 'Request Pending' : 'Request Received'}
                  </Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={[styles.connectButton, !isInteractive && { opacity: 0.55 }]}
                  onPress={() => {
                    if (!isInteractive) {
                      promptPendingVerification(() => router.push('/(tabs)/profile'));
                      return;
                    }
                    setConnectModalVisible(true);
                  }}
                >
                  <UserPlus size={16} color="#FFFFFF" strokeWidth={2.2} />
                  <Text style={styles.connectButtonText}>Connect</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity style={styles.blockButton} onPress={handleBlockUser}>
                <Ban size={16} color={Colors.light.textMuted} />
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Bio Section */}
        {profile.bio && (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionHeader}>About</Text>
            <Text style={styles.bioText}>{profile.bio}</Text>
          </View>
        )}

        {/* Skills Section */}
        {profile.skills && profile.skills.length > 0 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <Sparkles size={16} color={BrandColors.primary} />
              <Text style={styles.sectionHeader}>Skills & Mentorship Areas</Text>
            </View>
            <View style={styles.skillsWrapper}>
              {profile.skills.map((skill, index) => (
                <View key={index} style={styles.skillPill}>
                  <Text style={styles.skillPillText}>{skill}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Alumni Pathways Badges */}
        {(profile.open_to_mentorship ||
          profile.is_entrepreneur ||
          Boolean(profile.higher_studies)) && (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionHeader}>Alumni Pathways & Availability</Text>
            <View style={styles.pathwayBadgeWrap}>
              {profile.open_to_mentorship && (
                <View style={[styles.pathwayPill, styles.mentorshipPill]}>
                  <Sparkles size={13} color="#15803D" />
                  <Text style={[styles.pathwayPillText, { color: '#15803D' }]}>
                    Open to Mentorship
                  </Text>
                </View>
              )}
              {profile.is_entrepreneur && (
                <View style={[styles.pathwayPill, styles.founderPill]}>
                  <Briefcase size={13} color="#9A3412" />
                  <Text style={[styles.pathwayPillText, { color: '#9A3412' }]}>
                    {profile.startup_name
                      ? `Entrepreneur • ${profile.startup_name}`
                      : 'Entrepreneur / Founder'}
                  </Text>
                </View>
              )}
              {Boolean(profile.higher_studies) && (
                <View style={[styles.pathwayPill, styles.studiesPill]}>
                  <Calendar size={13} color="#1D4ED8" />
                  <Text style={[styles.pathwayPillText, { color: '#1D4ED8' }]}>
                    Higher Studies: {profile.higher_studies}
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Career & Location Details */}
        {(profile.industry_domain ||
          profile.profession ||
          profile.company ||
          profile.designation ||
          formattedLocation) && (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionHeader}>Career & Location</Text>
            {profile.industry_domain && (
              <>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Industry Domain</Text>
                  <Text style={styles.infoValue}>{profile.industry_domain}</Text>
                </View>
                {(profile.profession ||
                  profile.designation ||
                  profile.company ||
                  formattedLocation) && <View style={styles.divider} />}
              </>
            )}
            {profile.profession && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Profession</Text>
                <Text style={styles.infoValue}>{profile.profession}</Text>
              </View>
            )}
            {profile.profession &&
              (profile.company || profile.designation || formattedLocation) && (
                <View style={styles.divider} />
              )}
            {profile.designation && (
              <>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Designation</Text>
                  <Text style={styles.infoValue}>{profile.designation}</Text>
                </View>
                {(profile.company || formattedLocation) && <View style={styles.divider} />}
              </>
            )}
            {profile.company && (
              <>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Company</Text>
                  <Text style={styles.infoValue}>{profile.company}</Text>
                </View>
                {formattedLocation && <View style={styles.divider} />}
              </>
            )}
            {formattedLocation && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Location</Text>
                <Text style={styles.infoValue}>{formattedLocation}</Text>
              </View>
            )}
          </View>
        )}

        {/* Academic Affiliation */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionHeader}>Institutional Affiliation</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Institution</Text>
            <Text style={styles.infoValue}>Meenakshi Sundararajan Group of Institutions</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Department</Text>
            <Text style={styles.infoValue}>
              {profile.departments ? `${profile.departments.code} - ${profile.departments.name}` : 'Not Specified'}
            </Text>
          </View>
          {profile.degree_program && (
            <>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Course / Degree</Text>
                <Text style={styles.infoValue}>{profile.degree_program}</Text>
              </View>
            </>
          )}
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>
              {profile.role === 'faculty' ? 'Year of Joining' : 'Batch / Graduation Year'}
            </Text>
            <Text style={styles.infoValue}>{displayBatchYear ? `Class of ${displayBatchYear}` : 'N/A'}</Text>
          </View>
        </View>
      </ScrollView>

      {/* CONNECT MODAL */}
      <Modal
        visible={connectModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setConnectModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setConnectModalVisible(false)}
          />
          <View
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <Text style={styles.modalTitle}>Connect with {profile.full_name}</Text>
            <Text style={styles.modalSubtitle}>Select intent for this institutional connection.</Text>

            <View style={styles.intentWrap}>
              {INTENT_TAGS.map((item) => (
                <TouchableOpacity
                  key={item.value}
                  style={[styles.intentPill, selectedIntent === item.value && styles.intentPillActive]}
                  onPress={() => setSelectedIntent(item.value)}
                >
                  <Text
                    style={[styles.intentPillText, selectedIntent === item.value && styles.intentPillTextActive]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={styles.modalInput}
              placeholder="Introduce yourself or mention your inquiry..."
              placeholderTextColor={Colors.light.textMuted}
              multiline={true}
              numberOfLines={3}
              value={introMessage}
              onChangeText={setIntroMessage}
            />

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setConnectModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitButton, sendingConnect && styles.buttonDisabled]}
                onPress={handleSubmitConnect}
                disabled={sendingConnect}
              >
                {sendingConnect ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalSubmitText}>Send Request</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* REPORT MODAL */}
      <Modal
        visible={reportModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setReportModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setReportModalVisible(false)}
          />
          <View
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <Text style={[styles.modalTitle, { color: Colors.light.error }]}>Report Member</Text>
            <Text style={styles.modalSubtitle}>
              Please explain why you are reporting this account to the MSGI moderation team.
            </Text>

            <TextInput
              style={[styles.modalInput, { height: 90 }]}
              placeholder="Spam, impersonation, offensive conduct, or unverified claims..."
              placeholderTextColor={Colors.light.textMuted}
              multiline={true}
              numberOfLines={4}
              value={reportReason}
              onChangeText={setReportReason}
            />

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setReportModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalReportSubmitButton, submittingReport && styles.buttonDisabled]}
                onPress={handleSubmitReport}
                disabled={submittingReport}
              >
                {submittingReport ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalReportSubmitText}>Submit Report</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  backTouch: {
    paddingRight: Spacing.two,
  },
  topBarTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.light.text,
  },
  flagButton: {
    padding: 6,
  },
  scrollContent: {
    padding: Spacing.four,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: Spacing.six,
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginBottom: Spacing.four,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#E9C4D7',
    marginBottom: Spacing.three,
  },
  avatarText: {
    fontSize: 28,
    fontWeight: '800',
    color: BrandColors.primary,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fullName: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.light.text,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  rolePill: {
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  rolePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  deptPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.light.surfaceSubtle,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  deptPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  companyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  companyText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    fontWeight: '500',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  locationText: {
    fontSize: 12,
    color: Colors.light.textMuted,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: Spacing.four,
  },
  connectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
  },
  connectButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  messageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.light.verified,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
  },
  messageButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  pendingBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
  },
  pendingBadgeText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.light.pending,
  },
  blockButton: {
    padding: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginBottom: Spacing.four,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: Spacing.three,
  },
  sectionHeader: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.text,
    marginBottom: Spacing.two,
  },
  bioText: {
    fontSize: 14,
    color: Colors.light.text,
    lineHeight: 20,
  },
  skillsWrapper: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  skillPill: {
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
  },
  skillPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: BrandColors.primary,
  },
  infoRow: {
    paddingVertical: 6,
  },
  infoLabel: {
    fontSize: 11,
    color: Colors.light.textSecondary,
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.light.border,
    marginVertical: 4,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.light.text,
  },
  backButton: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: BrandColors.primary,
    borderRadius: BorderRadius.md,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    width: '100%',
    maxWidth: 460,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.light.text,
  },
  modalSubtitle: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 4,
    marginBottom: Spacing.three,
  },
  intentWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: Spacing.three,
  },
  intentPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  intentPillActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  intentPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  intentPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  modalInput: {
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    padding: Spacing.three,
    height: 80,
    textAlignVertical: 'top',
    fontSize: 13,
    color: Colors.light.text,
  },
  modalActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: Spacing.four,
  },
  modalCancelButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  modalSubmitButton: {
    backgroundColor: BrandColors.primary,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: BorderRadius.md,
  },
  modalSubmitText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  modalReportSubmitButton: {
    backgroundColor: Colors.light.error,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: BorderRadius.md,
  },
  modalReportSubmitText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  pathwayBadgeWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pathwayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  mentorshipPill: {
    backgroundColor: '#DCFCE7',
  },
  founderPill: {
    backgroundColor: '#FFEDD5',
  },
  studiesPill: {
    backgroundColor: '#DBEAFE',
  },
  pathwayPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
