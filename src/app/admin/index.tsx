import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  Modal,
  Linking,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ShieldAlert,
  GraduationCap,
  Briefcase,
  Flag,
  CheckCircle2,
  XCircle,
  ExternalLink,
  ChevronLeft,
  Mail,
  RotateCw,
  Building2,
  Calendar,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import {
  AlumniVerification,
  Opportunity,
  Report,
} from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import { getRoleDisplayLabel } from '@/lib/chat';

type AdminTab = 'alumni' | 'opportunities' | 'reports';

export interface EnrichedReport extends Omit<Report, 'reporter'> {
  reporter?: {
    id: string;
    full_name: string | null;
    role: string;
    batch_year: number | null;
    departments?: { code: string; name: string } | null;
  } | null;
  reported_user?: {
    id: string;
    full_name: string | null;
    role: string;
    batch_year: number | null;
    departments?: { code: string; name: string } | null;
  } | null;
  message_content?: string | null;
}

interface VerificationWithProfile extends AlumniVerification {
  profiles?: {
    id: string;
    full_name: string | null;
    batch_year: number | null;
    department_id: string | null;
    verification_status: string;
    departments?: {
      code: string;
      name: string;
    } | null;
  } | null;
}

export default function AdminConsoleScreen() {
  const router = useRouter();
  const { profile, loading: authLoading } = useAuth();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState<AdminTab>('alumni');
  const [loading, setLoading] = useState(false);

  // Queues
  const [alumniQueue, setAlumniQueue] = useState<VerificationWithProfile[]>([]);
  const [oppsQueue, setOppsQueue] = useState<Opportunity[]>([]);
  const [reportsQueue, setReportsQueue] = useState<EnrichedReport[]>([]);

  // Action review note modal
  const [rejectModalVisible, setRejectModalVisible] = useState(false);
  const [selectedVerification, setSelectedVerification] = useState<VerificationWithProfile | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Fetch alumni queue
  const fetchAlumniQueue = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('alumni_verifications')
        .select(`
          id,
          alumni_id,
          linkedin_url,
          institutional_email,
          status,
          review_notes,
          reviewed_by,
          reviewed_at,
          created_at,
          profiles!alumni_verifications_alumni_id_fkey (
            id,
            full_name,
            batch_year,
            department_id,
            verification_status,
            departments (
              code,
              name
            )
          )
        `)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching alumni queue:', error.message);
      } else {
        setAlumniQueue((data as unknown as VerificationWithProfile[]) || []);
      }
    } catch (err) {
      console.error('Error fetching alumni queue:', err);
    }
  }, []);

  // Fetch opportunities queue
  const fetchOppsQueue = useCallback(async () => {
    try {
      const { data, error } = await supabase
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
            departments (code, name)
          )
        `)
        .or('approval_status.eq.pending,status.eq.pending')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching opportunities queue:', error.message);
      } else {
        setOppsQueue((data as unknown as Opportunity[]) || []);
      }
    } catch (err) {
      console.error('Error fetching opportunities queue:', err);
    }
  }, []);

  // Fetch reports queue with enriched reporter, reported user, and message content
  const fetchReportsQueue = useCallback(async () => {
    try {
      const { data: rawReports, error } = await supabase
        .from('reports')
        .select('*')
        .eq('status', 'open')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching reports queue:', error.message);
        return;
      }

      if (!rawReports || rawReports.length === 0) {
        setReportsQueue([]);
        return;
      }

      const reportsList = rawReports as Report[];

      // 1. Gather all candidate IDs
      const userIdsToFetch = new Set<string>();
      const potentialMessageIds = new Set<string>();
      const potentialConversationIds = new Set<string>();

      reportsList.forEach((r) => {
        if (r.reporter_id) userIdsToFetch.add(r.reporter_id);

        if (r.target_type === 'user' && r.target_id) {
          userIdsToFetch.add(r.target_id);
        } else if (r.target_type === 'message' || r.target_type === 'group') {
          if (r.target_id) {
            potentialMessageIds.add(r.target_id);
            potentialConversationIds.add(r.target_id);
          }
        }
      });

      // 2. Batch query public.messages where id IN (potentialMessageIds)
      const messagesById = new Map<string, { id: string; sender_id: string; content: string; conversation_id: string }>();
      if (potentialMessageIds.size > 0) {
        const { data: directMsgRows } = await supabase
          .from('messages')
          .select('id, sender_id, content, conversation_id')
          .in('id', Array.from(potentialMessageIds));

        if (directMsgRows) {
          directMsgRows.forEach((m: any) => {
            messagesById.set(m.id, m);
            if (m.sender_id) userIdsToFetch.add(m.sender_id);
          });
        }
      }

      // 3. For any target_id that was not found by message id, check if target_id matches conversation_id
      const unmatchedTargets = Array.from(potentialConversationIds).filter((id) => !messagesById.has(id));
      const messagesByConvId = new Map<string, { id: string; sender_id: string; content: string; conversation_id: string }>();
      if (unmatchedTargets.length > 0) {
        const { data: convMsgRows } = await supabase
          .from('messages')
          .select('id, sender_id, content, conversation_id, created_at')
          .in('conversation_id', unmatchedTargets)
          .order('created_at', { ascending: false });

        if (convMsgRows) {
          convMsgRows.forEach((m: any) => {
            if (!messagesByConvId.has(m.conversation_id)) {
              messagesByConvId.set(m.conversation_id, m);
            }
            if (m.sender_id) userIdsToFetch.add(m.sender_id);
          });
        }
      }

      // 4. Batch query conversation_participants for co-participants in conversation target_ids
      const convParticipantsMap = new Map<string, string[]>(); // conv_id -> user_ids
      if (unmatchedTargets.length > 0) {
        const { data: partRows } = await supabase
          .from('conversation_participants')
          .select('conversation_id, user_id')
          .in('conversation_id', unmatchedTargets);

        if (partRows) {
          partRows.forEach((p: any) => {
            const list = convParticipantsMap.get(p.conversation_id) || [];
            list.push(p.user_id);
            convParticipantsMap.set(p.conversation_id, list);
            if (p.user_id) userIdsToFetch.add(p.user_id);
          });
        }
      }

      // Also add target_id as a user_id candidate in case target_id itself is directly a user profile
      reportsList.forEach((r) => {
        if (r.target_id) userIdsToFetch.add(r.target_id);
      });

      // 5. Batch-fetch all relevant profiles in a single query
      const profilesMap = new Map<string, any>();
      if (userIdsToFetch.size > 0) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, full_name, role, batch_year, department_id, departments(code, name)')
          .in('id', Array.from(userIdsToFetch));

        if (profileRows) {
          profileRows.forEach((p: any) => {
            profilesMap.set(p.id, p);
          });
        }
      }

      // 6. Map into EnrichedReport items with multi-tier fallback resolution
      const enriched: EnrichedReport[] = reportsList.map((r) => {
        const reporter = r.reporter_id ? profilesMap.get(r.reporter_id) || null : null;

        let reportedUser = null;
        let messageContent: string | null = null;

        if (r.target_type === 'user') {
          reportedUser = profilesMap.get(r.target_id) || null;
        } else {
          // Check if target_id matched a direct message
          const msg = messagesById.get(r.target_id) || messagesByConvId.get(r.target_id);
          if (msg) {
            messageContent = msg.content;
            // Prefer the message sender who is NOT the reporter
            if (msg.sender_id && msg.sender_id !== r.reporter_id) {
              reportedUser = profilesMap.get(msg.sender_id) || null;
            } else if (msg.sender_id) {
              reportedUser = profilesMap.get(msg.sender_id) || null;
            }
          }

          // If still unresolved, look for co-participant in the conversation
          if (!reportedUser) {
            const participants = convParticipantsMap.get(r.target_id);
            if (participants && participants.length > 0) {
              const otherId = participants.find((uid) => uid !== r.reporter_id) || participants[0];
              if (otherId) {
                reportedUser = profilesMap.get(otherId) || null;
              }
            }
          }

          // If still unresolved, check if target_id is directly a profile ID
          if (!reportedUser && profilesMap.has(r.target_id)) {
            reportedUser = profilesMap.get(r.target_id);
          }
        }

        return {
          ...r,
          reporter,
          reported_user: reportedUser,
          message_content: messageContent,
        };
      });

      setReportsQueue(enriched);
    } catch (err) {
      console.error('Error fetching reports queue:', err);
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    await Promise.all([fetchAlumniQueue(), fetchOppsQueue(), fetchReportsQueue()]);
    setLoading(false);
  }, [fetchAlumniQueue, fetchOppsQueue, fetchReportsQueue]);

  useEffect(() => {
    if (profile?.role === 'admin') {
      loadData();
    }
  }, [profile, loadData]);

  // Auth gate check
  if (authLoading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={BrandColors.primary} />
      </View>
    );
  }

  if (profile?.role !== 'admin') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.unauthorizedCard}>
          <ShieldAlert size={48} color={Colors.light.error} />
          <Text style={styles.unauthorizedTitle}>Access Restricted</Text>
          <Text style={styles.unauthorizedText}>
            This portal is restricted to authorized MSGI Institutional Administrators.
          </Text>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.replace('/(tabs)/profile')}
          >
            <Text style={styles.backButtonText}>Return to Profile</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Alumni Approval Action
  const handleApproveAlumni = async (item: VerificationWithProfile) => {
    try {
      setActionLoading(true);
      const now = new Date().toISOString();

      // 1. Update verification record
      const { error: vError } = await supabase
        .from('alumni_verifications')
        .update({
          status: 'approved',
          reviewed_by: profile.id,
          reviewed_at: now,
        })
        .eq('id', item.id);

      if (vError) {
        Alert.alert('Approval Error', vError.message);
        return;
      }

      // 2. Update profile verification status
      const { error: pError } = await supabase
        .from('profiles')
        .update({
          verification_status: 'verified',
          updated_at: now,
        })
        .eq('id', item.alumni_id);

      if (pError) {
        console.warn('Profile status update error:', pError.message);
      }

      Alert.alert('Verified', 'Alumni member has been verified successfully.');
      await fetchAlumniQueue();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to approve alumni verification.');
    } finally {
      setActionLoading(false);
    }
  };

  // Alumni Reject Action
  const handleConfirmReject = async () => {
    if (!selectedVerification) return;
    try {
      setActionLoading(true);
      const now = new Date().toISOString();

      // 1. Update verification record
      const { error: vError } = await supabase
        .from('alumni_verifications')
        .update({
          status: 'rejected',
          review_notes: reviewNote.trim() || null,
          reviewed_by: profile.id,
          reviewed_at: now,
        })
        .eq('id', selectedVerification.id);

      if (vError) {
        Alert.alert('Rejection Error', vError.message);
        return;
      }

      // 2. Update profile verification status
      const { error: pError } = await supabase
        .from('profiles')
        .update({
          verification_status: 'rejected',
          updated_at: now,
        })
        .eq('id', selectedVerification.alumni_id);

      if (pError) {
        console.warn('Profile status update error:', pError.message);
      }

      setRejectModalVisible(false);
      setSelectedVerification(null);
      setReviewNote('');
      Alert.alert('Rejected', 'Alumni verification status updated to rejected.');
      await fetchAlumniQueue();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to reject alumni verification.');
    } finally {
      setActionLoading(false);
    }
  };

  // Opportunity Actions
  const handleModerateOpportunity = async (oppId: string, status: 'approved' | 'rejected') => {
    try {
      setActionLoading(true);
      const { error } = await supabase
        .from('opportunities')
        .update({
          approval_status: status,
          status: status,
        })
        .eq('id', oppId);

      if (error) {
        Alert.alert('Error', error.message);
      } else {
        Alert.alert('Success', `Opportunity has been ${status}.`);
        await fetchOppsQueue();
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Moderation action failed.');
    } finally {
      setActionLoading(false);
    }
  };

  // Report Actions
  const handleModerateReport = async (reportId: string, status: 'resolved' | 'dismissed') => {
    try {
      setActionLoading(true);
      const { error } = await supabase
        .from('reports')
        .update({
          status: status,
          resolved_by: profile.id,
        })
        .eq('id', reportId);

      if (error) {
        Alert.alert('Error', error.message);
      } else {
        Alert.alert('Success', `Report has been marked as ${status}.`);
        await fetchReportsQueue();
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Report action failed.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backTouch}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ChevronLeft size={24} color={BrandColors.primary} />
        </TouchableOpacity>
        <View style={styles.topBarTitleContainer}>
          <Text style={styles.topBarTitle}>Admin Console</Text>
          <Text style={styles.topBarSubtitle}>Institutional Verification & Moderation</Text>
        </View>
        <TouchableOpacity
          style={styles.refreshTouch}
          onPress={loadData}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel="Refresh queues"
        >
          <RotateCw size={20} color={BrandColors.primary} />
        </TouchableOpacity>
      </View>

      {/* Segmented Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'alumni' && styles.tabButtonActive]}
          onPress={() => setActiveTab('alumni')}
          activeOpacity={0.75}
        >
          <GraduationCap
            size={15}
            color={activeTab === 'alumni' ? BrandColors.primary : Colors.light.textSecondary}
          />
          <Text
            style={[styles.tabText, activeTab === 'alumni' && styles.tabTextActive]}
            numberOfLines={1}
            adjustsFontSizeToFit={true}
            minimumFontScale={0.85}
          >
            Alumni ({alumniQueue.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.tabButton,
            styles.opportunitiesTabButton,
            activeTab === 'opportunities' && styles.tabButtonActive,
          ]}
          onPress={() => setActiveTab('opportunities')}
          activeOpacity={0.75}
        >
          <Briefcase
            size={15}
            color={activeTab === 'opportunities' ? BrandColors.primary : Colors.light.textSecondary}
          />
          <Text
            style={[styles.tabText, activeTab === 'opportunities' && styles.tabTextActive]}
            numberOfLines={1}
            adjustsFontSizeToFit={true}
            minimumFontScale={0.85}
          >
            Opportunities ({oppsQueue.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'reports' && styles.tabButtonActive]}
          onPress={() => setActiveTab('reports')}
          activeOpacity={0.75}
        >
          <Flag
            size={15}
            color={activeTab === 'reports' ? BrandColors.primary : Colors.light.textSecondary}
          />
          <Text
            style={[styles.tabText, activeTab === 'reports' && styles.tabTextActive]}
            numberOfLines={1}
            adjustsFontSizeToFit={true}
            minimumFontScale={0.85}
          >
            Reports ({reportsQueue.length})
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
          <Text style={styles.loadingText}>Fetching queue records...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + Spacing.six },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* TAB 1: ALUMNI QUEUE */}
          {activeTab === 'alumni' && (
            <View style={styles.queueContainer}>
              {alumniQueue.length === 0 ? (
                <View style={styles.emptyState}>
                  <CheckCircle2 size={40} color={Colors.light.verified} />
                  <Text style={styles.emptyStateTitle}>Alumni Queue Clear</Text>
                  <Text style={styles.emptyStateText}>
                    There are no pending alumni verification requests awaiting review.
                  </Text>
                </View>
              ) : (
                alumniQueue.map((item) => {
                  const applicantName = item.profiles?.full_name || 'Alumni Applicant';
                  const dept = item.profiles?.departments;
                  const batch = item.profiles?.batch_year;

                  return (
                    <View key={item.id} style={styles.card}>
                      <View style={styles.cardHeader}>
                        <View style={styles.avatarCircle}>
                          <Text style={styles.avatarText}>
                            {applicantName.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <View style={styles.cardHeaderInfo}>
                          <Text style={styles.cardTitle}>{applicantName}</Text>
                          <View style={styles.metaRow}>
                            {dept && (
                              <View style={styles.badgePill}>
                                <Building2 size={12} color={BrandColors.primary} />
                                <Text style={styles.badgePillText}>{dept.code}</Text>
                              </View>
                            )}
                            {batch && (
                              <View style={styles.badgePill}>
                                <Calendar size={12} color={BrandColors.primary} />
                                <Text style={styles.badgePillText}>Batch {batch}</Text>
                              </View>
                            )}
                          </View>
                        </View>
                      </View>

                      {/* Contact / Verification Details */}
                      <View style={styles.detailsBox}>
                        {item.institutional_email && (
                          <View style={styles.detailRow}>
                            <Mail size={14} color={Colors.light.textSecondary} />
                            <Text style={styles.detailText}>{item.institutional_email}</Text>
                          </View>
                        )}
                        {item.linkedin_url && (
                          <TouchableOpacity
                            style={styles.detailRow}
                            onPress={() => Linking.openURL(item.linkedin_url || '')}
                          >
                            <ExternalLink size={14} color="#0A66C2" />
                            <Text style={[styles.detailText, styles.linkText]}>
                              {item.linkedin_url}
                            </Text>
                          </TouchableOpacity>
                        )}
                        <Text style={styles.appliedDate}>
                          Submitted: {new Date(item.created_at).toLocaleDateString()}
                        </Text>
                      </View>

                      {/* Action Buttons */}
                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          style={[styles.approveButton, actionLoading && styles.buttonDisabled]}
                          onPress={() => handleApproveAlumni(item)}
                          disabled={actionLoading}
                        >
                          <CheckCircle2 size={16} color="#FFFFFF" strokeWidth={2.2} />
                          <Text style={styles.approveButtonText}>Approve</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.rejectButton, actionLoading && styles.buttonDisabled]}
                          onPress={() => {
                            setSelectedVerification(item);
                            setRejectModalVisible(true);
                          }}
                          disabled={actionLoading}
                        >
                          <XCircle size={16} color={Colors.light.error} />
                          <Text style={styles.rejectButtonText}>Reject</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          )}

          {/* TAB 2: OPPORTUNITIES QUEUE */}
          {activeTab === 'opportunities' && (
            <View style={styles.queueContainer}>
              {oppsQueue.length === 0 ? (
                <View style={styles.emptyState}>
                  <CheckCircle2 size={40} color={Colors.light.verified} />
                  <Text style={styles.emptyStateTitle}>Opportunities Queue Clear</Text>
                  <Text style={styles.emptyStateText}>
                    No job, referral, or event postings currently pending moderation.
                  </Text>
                </View>
              ) : (
                oppsQueue.map((item) => {
                  const company = item.company_or_org || item.organization;
                  const categoryName = item.category || item.type || 'Opportunity';
                  const posterName = item.creator?.full_name || 'Alumni / Member';
                  const dept = item.creator?.departments?.code;
                  const batch = item.creator?.batch_year;

                  return (
                    <View key={item.id} style={styles.card}>
                      <View style={styles.cardHeader}>
                        <View style={styles.avatarCircle}>
                          <GraduationCap size={20} color={BrandColors.primary} />
                        </View>
                        <View style={styles.cardHeaderInfo}>
                          <Text style={styles.cardTitle}>{item.title}</Text>
                          <Text style={styles.cardSub}>
                            {company ? `${company} • ` : ''}
                            {categoryName.toUpperCase()}
                          </Text>
                        </View>
                      </View>

                      {/* Poster Details */}
                      <View style={styles.detailsBox}>
                        <View style={styles.detailRow}>
                          <Building2 size={14} color={BrandColors.primary} />
                          <Text style={styles.detailText}>
                            Submitted by: <Text style={{ fontWeight: '700' }}>{posterName}</Text>
                            {dept ? ` (${dept})` : ''}
                            {batch ? ` • Batch ${batch}` : ''}
                          </Text>
                        </View>

                        {item.location_type && (
                          <View style={styles.detailRow}>
                            <Briefcase size={14} color={Colors.light.textSecondary} />
                            <Text style={styles.detailText}>
                              Mode: {item.location_type.toUpperCase()}
                              {item.location ? ` • ${item.location}` : ''}
                              {item.stipend_or_compensation ? ` • ${item.stipend_or_compensation}` : ''}
                            </Text>
                          </View>
                        )}

                        {item.description && (
                          <Text style={styles.descriptionText} numberOfLines={3}>
                            {item.description}
                          </Text>
                        )}

                        {item.skills_required && item.skills_required.length > 0 && (
                          <View style={[styles.metaRow, { marginTop: 6 }]}>
                            {item.skills_required.map((s, idx) => (
                              <View key={idx} style={styles.badgePill}>
                                <Text style={styles.badgePillText}>{s}</Text>
                              </View>
                            ))}
                          </View>
                        )}

                        {item.application_url && (
                          <TouchableOpacity
                            style={[styles.detailRow, { marginTop: 6 }]}
                            onPress={() => Linking.openURL(item.application_url || '')}
                          >
                            <ExternalLink size={14} color="#0A66C2" />
                            <Text style={[styles.detailText, styles.linkText]}>
                              View Application URL
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          style={[styles.approveButton, actionLoading && styles.buttonDisabled]}
                          onPress={() => handleModerateOpportunity(item.id, 'approved')}
                          disabled={actionLoading}
                        >
                          <CheckCircle2 size={16} color="#FFFFFF" strokeWidth={2.2} />
                          <Text style={styles.approveButtonText}>Approve Post</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.rejectButton, actionLoading && styles.buttonDisabled]}
                          onPress={() => handleModerateOpportunity(item.id, 'rejected')}
                          disabled={actionLoading}
                        >
                          <XCircle size={16} color={Colors.light.error} />
                          <Text style={styles.rejectButtonText}>Reject</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          )}

          {/* TAB 3: REPORTS QUEUE */}
          {activeTab === 'reports' && (
            <View style={styles.queueContainer}>
              {reportsQueue.length === 0 ? (
                <View style={styles.emptyState}>
                  <CheckCircle2 size={40} color={Colors.light.verified} />
                  <Text style={styles.emptyStateTitle}>All Reports Handled</Text>
                  <Text style={styles.emptyStateText}>
                    Community is safe and active with no open member flags or reports.
                  </Text>
                </View>
              ) : (
                reportsQueue.map((item) => {
                  const reporterRoleLabel = item.reporter
                    ? getRoleDisplayLabel(item.reporter.role)
                    : '';
                  const reporterDeptOrBatch =
                    item.reporter?.departments?.code ||
                    (item.reporter?.batch_year ? `Class of ${item.reporter.batch_year}` : '');
                  const reporterMeta = [reporterRoleLabel, reporterDeptOrBatch].filter(Boolean).join(' • ');

                  const reportedRoleLabel = item.reported_user
                    ? getRoleDisplayLabel(item.reported_user.role)
                    : '';
                  const reportedDeptOrBatch =
                    item.reported_user?.departments?.code ||
                    (item.reported_user?.batch_year ? `Class of ${item.reported_user.batch_year}` : '');
                  const reportedMeta = [reportedRoleLabel, reportedDeptOrBatch].filter(Boolean).join(' • ');

                  return (
                    <View key={item.id} style={styles.card}>
                      <View style={styles.reportTagRow}>
                        <View style={styles.reportTag}>
                          <Flag size={12} color={Colors.light.error} />
                          <Text style={styles.reportTagText}>{item.target_type.toUpperCase()}</Text>
                        </View>
                        <Text style={styles.appliedDate}>
                          Reported: {new Date(item.created_at).toLocaleDateString()}
                        </Text>
                      </View>

                      {/* Participant Context */}
                      <View style={styles.reportContextBox}>
                        <View style={styles.contextRow}>
                          <Text style={styles.contextLabel}>Reported By:</Text>
                          <Text style={styles.contextValue}>
                            {item.reporter?.full_name || 'Unknown User'}{' '}
                            {reporterMeta ? <Text style={styles.contextMeta}>({reporterMeta})</Text> : null}
                          </Text>
                        </View>

                        <View style={styles.contextRow}>
                          <Text style={styles.contextLabel}>Reported User:</Text>
                          <Text style={styles.contextValue}>
                            {item.reported_user?.full_name || 'N/A'}{' '}
                            {reportedMeta ? <Text style={styles.contextMeta}>({reportedMeta})</Text> : null}
                          </Text>
                        </View>
                      </View>

                      {/* Flagged Message Snippet (when applicable) */}
                      {item.message_content && (
                        <View style={styles.reportedMessageBox}>
                          <Text style={styles.reportedMessageHeader}>Flagged Message Content:</Text>
                          <Text style={styles.reportedMessageContent} numberOfLines={4}>
                            "{item.message_content}"
                          </Text>
                        </View>
                      )}

                      <Text style={styles.reportReasonLabel}>Reason:</Text>
                      <Text style={styles.reportReasonText}>{item.reason}</Text>

                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          style={[styles.approveButton, actionLoading && styles.buttonDisabled]}
                          onPress={() => handleModerateReport(item.id, 'resolved')}
                          disabled={actionLoading}
                        >
                          <CheckCircle2 size={16} color="#FFFFFF" />
                          <Text style={styles.approveButtonText}>Resolve</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.rejectButton, actionLoading && styles.buttonDisabled]}
                          onPress={() => handleModerateReport(item.id, 'dismissed')}
                          disabled={actionLoading}
                        >
                          <XCircle size={16} color={Colors.light.textSecondary} />
                          <Text style={[styles.rejectButtonText, { color: Colors.light.textSecondary }]}>
                            Dismiss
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
      )}

      {/* Rejection Review Note Modal */}
      <Modal
        visible={rejectModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setRejectModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setRejectModalVisible(false)}
          />
          <View
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <Text style={styles.modalTitle}>Reject Verification</Text>
            <Text style={styles.modalSubtitle}>
              Optionally provide feedback or notes to the applicant explaining why the verification could not be confirmed.
            </Text>

            <TextInput
              style={styles.modalInput}
              placeholder="e.g. Could not verify graduation register record. Please re-submit with your college roll number or official email."
              placeholderTextColor={Colors.light.textMuted}
              multiline={true}
              numberOfLines={4}
              value={reviewNote}
              onChangeText={setReviewNote}
            />

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => {
                  setRejectModalVisible(false);
                  setSelectedVerification(null);
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalConfirmRejectButton, actionLoading && styles.buttonDisabled]}
                onPress={handleConfirmReject}
                disabled={actionLoading}
              >
                {actionLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalConfirmRejectText}>Confirm Rejection</Text>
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
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: Colors.light.textSecondary,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  backTouch: {
    paddingRight: Spacing.two,
  },
  topBarTitleContainer: {
    flex: 1,
  },
  topBarTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: BrandColors.primary,
  },
  topBarSubtitle: {
    fontSize: 11,
    color: Colors.light.textSecondary,
  },
  refreshTouch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
    paddingHorizontal: 12,
    gap: 8,
  },
  tabButton: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 4,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  opportunitiesTabButton: {
    flex: 1.35,
  },
  tabButtonActive: {
    borderBottomColor: BrandColors.primary,
  },
  tabText: {
    flexShrink: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.light.textSecondary,
    textAlign: 'center',
  },
  tabTextActive: {
    color: BrandColors.primary,
    fontWeight: '700',
  },
  scrollContent: {
    padding: Spacing.four,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  queueContainer: {
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E9C4D7',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  cardHeaderInfo: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.light.text,
  },
  cardSub: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  descriptionText: {
    fontSize: 13,
    color: Colors.light.text,
    marginTop: 6,
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgePillText: {
    fontSize: 11,
    fontWeight: '600',
    color: BrandColors.primary,
  },
  detailsBox: {
    backgroundColor: Colors.light.surfaceSubtle,
    borderRadius: BorderRadius.md,
    padding: Spacing.three,
    marginTop: Spacing.three,
    gap: 6,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailText: {
    fontSize: 13,
    color: Colors.light.text,
  },
  linkText: {
    color: '#0A66C2',
    fontWeight: '600',
  },
  appliedDate: {
    fontSize: 11,
    color: Colors.light.textMuted,
    marginTop: 4,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: Spacing.four,
  },
  approveButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.light.verified,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
  },
  approveButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  rejectButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: '#FECACA',
  },
  rejectButtonText: {
    color: Colors.light.error,
    fontSize: 14,
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  emptyState: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: Spacing.six,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.light.text,
    marginTop: 12,
  },
  emptyStateText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 340,
  },
  reportTagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  reportTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  reportTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.light.error,
  },
  reportReasonLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.textSecondary,
    marginTop: 6,
  },
  reportReasonText: {
    fontSize: 14,
    color: Colors.light.text,
    marginTop: 2,
    lineHeight: 20,
  },
  reportContextBox: {
    backgroundColor: Colors.light.surfaceSubtle,
    borderRadius: BorderRadius.md,
    padding: Spacing.three,
    marginTop: Spacing.two,
    gap: 6,
  },
  contextRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    flexWrap: 'wrap',
  },
  contextLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.light.textSecondary,
  },
  contextValue: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
  },
  contextMeta: {
    fontSize: 11,
    fontWeight: '400',
    color: Colors.light.textMuted,
  },
  reportedMessageBox: {
    backgroundColor: '#FAF5F7',
    borderWidth: 1,
    borderColor: '#E9C4D7',
    borderRadius: BorderRadius.md,
    padding: Spacing.three,
    marginTop: Spacing.two,
  },
  reportedMessageHeader: {
    fontSize: 11,
    fontWeight: '700',
    color: BrandColors.primaryDark,
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  reportedMessageContent: {
    fontSize: 13,
    fontStyle: 'italic',
    color: Colors.light.text,
    lineHeight: 18,
  },
  unauthorizedCard: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    padding: Spacing.five,
  },
  unauthorizedTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.light.text,
    marginTop: Spacing.three,
  },
  unauthorizedText: {
    fontSize: 14,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 320,
  },
  backButton: {
    marginTop: Spacing.four,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: Spacing.four,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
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
    fontSize: 13,
    color: Colors.light.textSecondary,
    marginTop: 4,
    marginBottom: Spacing.three,
    lineHeight: 18,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    padding: Spacing.three,
    height: 100,
    textAlignVertical: 'top',
    fontSize: 14,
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
    fontSize: 14,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  modalConfirmRejectButton: {
    backgroundColor: Colors.light.error,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: BorderRadius.md,
  },
  modalConfirmRejectText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
