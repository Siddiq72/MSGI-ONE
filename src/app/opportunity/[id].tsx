import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  Linking,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  Building2,
  MapPin,
  Clock,
  DollarSign,
  Send,
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  CheckCircle2,
  Sparkles,
  XCircle,
  Clock4,
  Trash2,
  MessageSquare,
  Users,
  GraduationCap,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import {
  Opportunity,
  OpportunityApplication,
  OpportunityApplicationStatus,
} from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import { getOrCreateDirectConversation } from '@/lib/chat';
import {
  canPerformInteractiveActions,
  formatPosterRoleLabel,
  promptPendingVerification,
} from '@/utils/permissions';

export default function OpportunityDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, profile } = useAuth();
  const insets = useSafeAreaInsets();
  const isInteractive = canPerformInteractiveActions(profile);

  const [loading, setLoading] = useState(true);
  const [opportunity, setOpportunity] = useState<Opportunity | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [existingApplication, setExistingApplication] =
    useState<OpportunityApplication | null>(null);
  const [applicants, setApplicants] = useState<OpportunityApplication[]>([]);

  // Apply modal state
  const [applyModalVisible, setApplyModalVisible] = useState(false);
  const [pitchNote, setPitchNote] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [applying, setApplying] = useState(false);

  // Status updating state for creator
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);

  const isOwner = opportunity?.posted_by === user?.id;
  const isAdmin = profile?.role === 'admin';
  const canManageApplicants = isOwner || isAdmin;

  // Fetch opportunity data
  const fetchData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);

      // 1. Fetch Opportunity
      const { data: oppData, error: oppError } = await supabase
        .from('opportunities')
        .select(`
          id,
          title,
          description,
          organization,
          company_or_org,
          type,
          category,
          location_type,
          location,
          stipend_or_compensation,
          application_deadline,
          skills_required,
          application_url,
          posted_by,
          approval_status,
          status,
          created_at,
          creator:profiles!opportunities_posted_by_fkey (
            id,
            full_name,
            role,
            batch_year,
            company,
            designation,
            department_id,
            departments (code, name)
          )
        `)
        .eq('id', id)
        .single();

      if (oppError || !oppData) {
        console.error('Error fetching opportunity:', oppError?.message);
        setOpportunity(null);
        return;
      }

      setOpportunity(oppData as unknown as Opportunity);

      // 2. Fetch saved state
      if (user) {
        const { data: savedData } = await supabase
          .from('saved_opportunities')
          .select('opportunity_id')
          .eq('user_id', user.id)
          .eq('opportunity_id', id)
          .maybeSingle();

        setIsSaved(!!savedData);

        // 3. Fetch existing application for this user
        const { data: appData } = await supabase
          .from('opportunity_applications')
          .select('*')
          .eq('opportunity_id', id)
          .eq('applicant_id', user.id)
          .maybeSingle();

        setExistingApplication((appData as OpportunityApplication) || null);
      }

      // 4. If owner/admin, fetch all applicants
      if (oppData.posted_by === user?.id || profile?.role === 'admin') {
        const { data: applicantsData, error: applicantsError } = await supabase
          .from('opportunity_applications')
          .select(`
            id,
            opportunity_id,
            applicant_id,
            pitch_note,
            portfolio_or_resume_url,
            status,
            created_at,
            applicant:profiles!opportunity_applications_applicant_id_fkey (
              id,
              full_name,
              role,
              batch_year,
              current_year,
              company,
              designation,
              department_id,
              departments (code, name)
            )
          `)
          .eq('opportunity_id', id)
          .order('created_at', { ascending: false });

        if (!applicantsError && applicantsData) {
          setApplicants(applicantsData as unknown as OpportunityApplication[]);
        }
      }
    } catch (err) {
      console.error('Opportunity fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [id, user, profile]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Toggle Save
  const handleToggleSave = async () => {
    if (!user || !id) return;
    const nextSaved = !isSaved;
    setIsSaved(nextSaved);

    try {
      if (nextSaved) {
        await supabase.from('saved_opportunities').insert({
          user_id: user.id,
          opportunity_id: id,
        });
      } else {
        await supabase
          .from('saved_opportunities')
          .delete()
          .eq('user_id', user.id)
          .eq('opportunity_id', id);
      }
    } catch (err) {
      console.error('Error toggling save:', err);
      setIsSaved(!nextSaved);
    }
  };

  // Submit Application
  const handleSubmitApplication = async () => {
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    if (!pitchNote.trim()) {
      Alert.alert('Required', 'Please write a brief pitch or introduction explaining your interest and qualifications.');
      return;
    }
    if (!user || !id) return;

    try {
      setApplying(true);
      const { error } = await supabase.from('opportunity_applications').insert({
        opportunity_id: id,
        applicant_id: user.id,
        pitch_note: pitchNote.trim(),
        portfolio_or_resume_url: portfolioUrl.trim() || null,
        status: 'submitted',
      });

      if (error) {
        Alert.alert('Application Error', error.message);
        return;
      }

      setApplyModalVisible(false);
      setPitchNote('');
      setPortfolioUrl('');
      Alert.alert('Application Submitted!', 'The creator has been notified of your application.');
      await fetchData();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to submit application.');
    } finally {
      setApplying(false);
    }
  };

  // Withdraw Application
  const handleWithdrawApplication = async () => {
    if (!existingApplication) return;
    Alert.alert(
      'Withdraw Application',
      'Are you sure you want to withdraw your application for this opportunity?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Withdraw',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('opportunity_applications')
                .delete()
                .eq('id', existingApplication.id);

              if (error) {
                Alert.alert('Error', error.message);
              } else {
                setExistingApplication(null);
                Alert.alert('Withdrawn', 'Your application has been withdrawn.');
                await fetchData();
              }
            } catch (err: any) {
              Alert.alert('Error', err.message);
            }
          },
        },
      ]
    );
  };

  // Creator updates applicant status
  const handleUpdateApplicantStatus = async (
    applicationId: string,
    newStatus: OpportunityApplicationStatus
  ) => {
    try {
      setStatusUpdatingId(applicationId);
      const { error } = await supabase
        .from('opportunity_applications')
        .update({ status: newStatus })
        .eq('id', applicationId);

      if (error) {
        Alert.alert('Status Update Error', error.message);
      } else {
        setApplicants((prev) =>
          prev.map((a) => (a.id === applicationId ? { ...a, status: newStatus } : a))
        );
      }
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setStatusUpdatingId(null);
    }
  };

  // Message Creator or Applicant
  const handleStartDirectChat = async (targetUserId: string, targetName: string) => {
    if (!user) return;
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    try {
      const convId = await getOrCreateDirectConversation(targetUserId);
      router.push({
        pathname: '/chat/[id]',
        params: { id: convId, name: targetName, isGroup: 'false' },
      } as any);
    } catch (err: any) {
      Alert.alert('Error starting chat', err.message);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator size="large" color={BrandColors.primary} />
      </SafeAreaView>
    );
  }

  if (!opportunity) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <Text style={styles.errorTitle}>Opportunity Not Found</Text>
        <Text style={styles.errorSubtitle}>
          This listing may have expired or been removed.
        </Text>
        <TouchableOpacity style={styles.backHomeButton} onPress={() => router.back()}>
          <Text style={styles.backHomeButtonText}>Back to Hub</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const companyName = opportunity.company_or_org || opportunity.organization;
  const cat = opportunity.category || opportunity.type || 'Opportunity';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconButton}>
          <ArrowLeft size={22} color={BrandColors.primary} />
        </TouchableOpacity>

        <Text style={styles.headerTitle} numberOfLines={1}>
          {opportunity.title}
        </Text>

        <TouchableOpacity onPress={handleToggleSave} style={styles.iconButton}>
          {isSaved ? (
            <BookmarkCheck size={22} color={BrandColors.primary} />
          ) : (
            <Bookmark size={22} color={Colors.light.textSecondary} />
          )}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 24) + 80 }]}>
        {/* Category & Status Chips */}
        <View style={styles.chipRow}>
          <View style={styles.categoryBadge}>
            <Text style={styles.categoryBadgeText}>{cat.toUpperCase()}</Text>
          </View>
          {opportunity.status && (
            <View
              style={[
                styles.statusBadge,
                opportunity.status === 'approved' && styles.statusBadgeApproved,
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  opportunity.status === 'approved' && styles.statusBadgeApprovedText,
                ]}
              >
                {opportunity.status.toUpperCase()}
              </Text>
            </View>
          )}
        </View>

        {/* Title & Company */}
        <Text style={styles.title}>{opportunity.title}</Text>
        {companyName && (
          <View style={styles.companyRow}>
            <Building2 size={16} color={BrandColors.primary} />
            <Text style={styles.companyText}>{companyName}</Text>
          </View>
        )}

        {/* Highlight Key Meta Badges */}
        <View style={styles.metaBadgesContainer}>
          {opportunity.location_type && (
            <View style={styles.metaBadge}>
              <MapPin size={14} color={BrandColors.primary} />
              <Text style={styles.metaBadgeText}>
                {opportunity.location_type.toUpperCase()}
                {opportunity.location ? ` • ${opportunity.location}` : ''}
              </Text>
            </View>
          )}

          {opportunity.stipend_or_compensation && (
            <View style={styles.metaBadge}>
              <DollarSign size={14} color="#059669" />
              <Text style={[styles.metaBadgeText, { color: '#059669', fontWeight: '700' }]}>
                {opportunity.stipend_or_compensation}
              </Text>
            </View>
          )}

          {opportunity.application_deadline && (
            <View style={styles.metaBadge}>
              <Clock size={14} color={Colors.light.textSecondary} />
              <Text style={styles.metaBadgeText}>
                Deadline: {new Date(opportunity.application_deadline).toLocaleDateString()}
              </Text>
            </View>
          )}
        </View>

        {/* Existing Application Status Card for Non-Owners */}
        {existingApplication && (
          <View style={styles.existingAppCard}>
            <View style={styles.existingAppHeader}>
              <View style={styles.appStatusPill}>
                <Sparkles size={14} color="#15803D" />
                <Text style={styles.appStatusPillText}>
                  Application {existingApplication.status.toUpperCase()}
                </Text>
              </View>

              <TouchableOpacity
                onPress={handleWithdrawApplication}
                style={styles.withdrawButton}
              >
                <Trash2 size={14} color={Colors.light.error} />
                <Text style={styles.withdrawButtonText}>Withdraw</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.existingAppLabel}>Your Submitted Pitch:</Text>
            <Text style={styles.existingAppPitch}>{existingApplication.pitch_note}</Text>

            {existingApplication.portfolio_or_resume_url && (
              <TouchableOpacity
                style={styles.portfolioLink}
                onPress={() =>
                  Linking.openURL(existingApplication.portfolio_or_resume_url || '')
                }
              >
                <ExternalLink size={12} color="#0A66C2" />
                <Text style={styles.portfolioLinkText}>View Submitted Portfolio</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Required Skills */}
        {opportunity.skills_required && opportunity.skills_required.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionHeading}>Required Skills</Text>
            <View style={styles.skillsWrapper}>
              {opportunity.skills_required.map((skill, idx) => (
                <View key={idx} style={styles.skillChip}>
                  <Text style={styles.skillChipText}>{skill}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Description */}
        <View style={styles.section}>
          <Text style={styles.sectionHeading}>About the Opportunity</Text>
          <Text style={styles.descriptionText}>{opportunity.description}</Text>
        </View>

        {/* External Link */}
        {opportunity.application_url && (
          <TouchableOpacity
            style={styles.externalLinkCard}
            onPress={() => Linking.openURL(opportunity.application_url || '')}
          >
            <View style={styles.externalLinkInfo}>
              <Text style={styles.externalLinkTitle}>External Portal Available</Text>
              <Text style={styles.externalLinkSub}>
                Visit official posting or apply via company website
              </Text>
            </View>
            <ExternalLink size={18} color={BrandColors.primary} />
          </TouchableOpacity>
        )}

        {/* Creator / Alumni Card */}
        {opportunity.creator && (
          <View style={styles.creatorCard}>
            <View style={styles.creatorHeader}>
              <View style={styles.creatorAvatar}>
                <GraduationCap size={20} color={BrandColors.primary} />
              </View>
              <View style={styles.creatorInfo}>
                <Text style={styles.creatorName}>{opportunity.creator.full_name}</Text>
                <Text style={styles.creatorSub}>
                  {opportunity.creator.designation ? `${opportunity.creator.designation} at ` : ''}
                  {opportunity.creator.company ? `${opportunity.creator.company} • ` : ''}
                  {formatPosterRoleLabel(opportunity.creator)}
                </Text>
              </View>
            </View>

            {opportunity.creator.id !== user?.id && (
              <TouchableOpacity
                style={styles.messageCreatorButton}
                onPress={() =>
                  handleStartDirectChat(
                    opportunity.creator?.id || '',
                    opportunity.creator?.full_name || formatPosterRoleLabel(opportunity.creator)
                  )
                }
              >
                <MessageSquare size={16} color={BrandColors.primary} />
                <Text style={styles.messageCreatorText}>
                  Message {formatPosterRoleLabel(opportunity.creator)} Directly
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* CREATOR/ADMIN DASHBOARD: Manage Applicants */}
        {canManageApplicants && (
          <View style={styles.applicantsSection}>
            <View style={styles.applicantsHeader}>
              <Users size={20} color={BrandColors.primary} />
              <Text style={styles.applicantsHeading}>
                Applicants ({applicants.length})
              </Text>
            </View>

            {applicants.length === 0 ? (
              <View style={styles.emptyApplicantsCard}>
                <Text style={styles.emptyApplicantsText}>
                  No applications received yet. Qualified MSGI students and alumni can apply directly through this listing.
                </Text>
              </View>
            ) : (
              applicants.map((item) => {
                const applicantName = item.applicant?.full_name || 'Applicant';
                const dept = item.applicant?.departments?.code;
                const batch = item.applicant?.batch_year;
                const isUpdating = statusUpdatingId === item.id;

                return (
                  <View key={item.id} style={styles.applicantCard}>
                    <View style={styles.applicantCardTop}>
                      <View>
                        <Text style={styles.applicantName}>{applicantName}</Text>
                        <Text style={styles.applicantSub}>
                          {item.applicant?.role ? item.applicant.role.toUpperCase() : 'STUDENT'}
                          {dept ? ` • ${dept}` : ''}
                          {batch ? ` • Batch ${batch}` : ''}
                        </Text>
                      </View>

                      <View style={styles.statusPillSmall}>
                        <Text style={styles.statusPillSmallText}>
                          {item.status.toUpperCase()}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.pitchHeading}>Pitch Note:</Text>
                    <Text style={styles.pitchContent}>{item.pitch_note}</Text>

                    {item.portfolio_or_resume_url && (
                      <TouchableOpacity
                        style={styles.portfolioButton}
                        onPress={() => Linking.openURL(item.portfolio_or_resume_url || '')}
                      >
                        <ExternalLink size={12} color="#0A66C2" />
                        <Text style={styles.portfolioButtonText}>
                          View Portfolio / Resume
                        </Text>
                      </TouchableOpacity>
                    )}

                    {/* Applicant Actions */}
                    <View style={styles.applicantActionsRow}>
                      <TouchableOpacity
                        style={[styles.actionBtn, styles.chatBtn]}
                        onPress={() =>
                          handleStartDirectChat(item.applicant_id, applicantName)
                        }
                      >
                        <MessageSquare size={14} color="#FFFFFF" />
                        <Text style={styles.actionBtnText}>Chat</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.actionBtn, styles.shortlistBtn]}
                        onPress={() =>
                          handleUpdateApplicantStatus(item.id, 'shortlisted')
                        }
                        disabled={isUpdating}
                      >
                        <Sparkles size={14} color="#7E22CE" />
                        <Text style={[styles.actionBtnText, { color: '#7E22CE' }]}>
                          Shortlist
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.actionBtn, styles.acceptBtn]}
                        onPress={() =>
                          handleUpdateApplicantStatus(item.id, 'accepted')
                        }
                        disabled={isUpdating}
                      >
                        <CheckCircle2 size={14} color="#15803D" />
                        <Text style={[styles.actionBtnText, { color: '#15803D' }]}>
                          Accept
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.actionBtn, styles.rejectBtn]}
                        onPress={() =>
                          handleUpdateApplicantStatus(item.id, 'rejected')
                        }
                        disabled={isUpdating}
                      >
                        <XCircle size={14} color={Colors.light.error} />
                        <Text style={[styles.actionBtnText, { color: Colors.light.error }]}>
                          Decline
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}
      </ScrollView>

      {/* Footer CTA: Apply Now (only for non-owners who haven't applied yet) */}
      {!canManageApplicants && !existingApplication && (
        <View style={[styles.footerBar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <TouchableOpacity
            style={[styles.applyNowButton, !isInteractive && { opacity: 0.55 }]}
            onPress={() => {
              if (!isInteractive) {
                promptPendingVerification(() => router.push('/(tabs)/profile'));
                return;
              }
              setApplyModalVisible(true);
            }}
          >
            <Send size={18} color="#FFFFFF" />
            <Text style={styles.applyNowButtonText}>
              {isInteractive ? 'Apply for Opportunity' : 'Apply Locked (View-Only Mode)'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Application Form Modal */}
      <Modal
        visible={applyModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setApplyModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 40 : 0}
        >
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 10 }}
            >
              <Text style={styles.modalTitle}>Apply for {opportunity.title}</Text>
              <Text style={styles.modalSub}>
                Share a tailored introduction and link your relevant projects or resume.
              </Text>

              <Text style={styles.modalInputLabel}>Pitch Note *</Text>
              <TextInput
                style={[styles.modalInput, styles.modalMultilineInput]}
                placeholder="Why are you a great fit? Mention relevant coursework, skills, or prior projects..."
                placeholderTextColor={Colors.light.textSecondary}
                value={pitchNote}
                onChangeText={setPitchNote}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />

              <Text style={styles.modalInputLabel}>Portfolio / Resume / GitHub URL</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="https://github.com/yourhandle or Google Drive link"
                placeholderTextColor={Colors.light.textSecondary}
                value={portfolioUrl}
                onChangeText={setPortfolioUrl}
                autoCapitalize="none"
                keyboardType="url"
              />

              <View style={styles.modalActionsRow}>
                <TouchableOpacity
                  style={styles.modalCancelButton}
                  onPress={() => setApplyModalVisible(false)}
                  disabled={applying}
                >
                  <Text style={styles.modalCancelButtonText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalSubmitButton, applying && styles.buttonDisabled]}
                  onPress={handleSubmitApplication}
                  disabled={applying}
                >
                  {applying ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.modalSubmitButtonText}>Send Application</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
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
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  iconButton: {
    padding: 6,
  },
  headerTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: BrandColors.primary,
    marginHorizontal: Spacing.two,
    textAlign: 'center',
  },
  scrollContent: {
    padding: Spacing.four,
    paddingBottom: 100,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.two,
  },
  categoryBadge: {
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  categoryBadgeText: {
    color: BrandColors.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  statusBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  statusBadgeApproved: {
    backgroundColor: '#DCFCE7',
  },
  statusBadgeText: {
    color: '#B45309',
    fontSize: 11,
    fontWeight: '700',
  },
  statusBadgeApprovedText: {
    color: '#15803D',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.light.text,
    marginBottom: 6,
  },
  companyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: Spacing.three,
  },
  companyText: {
    fontSize: 15,
    fontWeight: '600',
    color: BrandColors.primary,
  },
  metaBadgesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: Spacing.four,
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 6,
  },
  metaBadgeText: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    fontWeight: '500',
  },
  existingAppCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    marginBottom: Spacing.four,
  },
  existingAppHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  appStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  appStatusPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
  withdrawButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
  },
  withdrawButtonText: {
    fontSize: 12,
    color: Colors.light.error,
    fontWeight: '600',
  },
  existingAppLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.textSecondary,
    marginBottom: 2,
  },
  existingAppPitch: {
    fontSize: 13,
    color: Colors.light.text,
    lineHeight: 18,
  },
  portfolioLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  portfolioLinkText: {
    fontSize: 12,
    color: '#0A66C2',
    fontWeight: '600',
  },
  section: {
    marginTop: Spacing.four,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.text,
    marginBottom: 8,
  },
  skillsWrapper: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  skillChip: {
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  skillChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: BrandColors.primary,
  },
  descriptionText: {
    fontSize: 14,
    color: Colors.light.text,
    lineHeight: 22,
  },
  externalLinkCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginTop: Spacing.four,
  },
  externalLinkInfo: {
    flex: 1,
  },
  externalLinkTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.light.text,
  },
  externalLinkSub: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  creatorCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginTop: Spacing.four,
  },
  creatorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  creatorAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  creatorInfo: {
    flex: 1,
  },
  creatorName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.light.text,
  },
  creatorSub: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  messageCreatorButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandColors.primarySoft,
    borderRadius: BorderRadius.lg,
    paddingVertical: 10,
    marginTop: Spacing.three,
    gap: 6,
  },
  messageCreatorText: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  applicantsSection: {
    marginTop: Spacing.six,
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
    paddingTop: Spacing.four,
  },
  applicantsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.three,
  },
  applicantsHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  emptyApplicantsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
  },
  emptyApplicantsText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  applicantCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginBottom: Spacing.three,
  },
  applicantCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  applicantName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.text,
  },
  applicantSub: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  statusPillSmall: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.sm,
  },
  statusPillSmallText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0369A1',
  },
  pitchHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.light.textSecondary,
    marginTop: 4,
    marginBottom: 2,
  },
  pitchContent: {
    fontSize: 13,
    color: Colors.light.text,
    lineHeight: 18,
  },
  portfolioButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  portfolioButtonText: {
    fontSize: 12,
    color: '#0A66C2',
    fontWeight: '600',
  },
  applicantActionsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: Spacing.three,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: BorderRadius.md,
    gap: 4,
  },
  actionBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  chatBtn: {
    backgroundColor: BrandColors.primary,
  },
  shortlistBtn: {
    backgroundColor: '#F3E8FF',
  },
  acceptBtn: {
    backgroundColor: '#DCFCE7',
  },
  rejectBtn: {
    backgroundColor: '#FEE2E2',
  },
  footerBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  applyNowButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandColors.primary,
    borderRadius: BorderRadius.xl,
    paddingVertical: 14,
    gap: 8,
  },
  applyNowButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  modalSub: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 4,
    marginBottom: Spacing.three,
  },
  modalInputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
    marginBottom: 6,
  },
  modalInput: {
    backgroundColor: Colors.light.background,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.light.text,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginBottom: Spacing.three,
  },
  modalMultilineInput: {
    minHeight: 90,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: Spacing.two,
  },
  modalCancelButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  modalCancelButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  modalSubmitButton: {
    flex: 2,
    backgroundColor: BrandColors.primary,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.lg,
  },
  modalSubmitButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.light.text,
  },
  errorSubtitle: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    marginTop: 4,
  },
  backHomeButton: {
    marginTop: Spacing.four,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: Spacing.four,
    paddingVertical: 10,
    borderRadius: BorderRadius.lg,
  },
  backHomeButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
});
