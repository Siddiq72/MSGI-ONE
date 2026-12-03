import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Eye,
  FileText,
  Hash,
  Home,
  Mail,
  MapPin,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react-native';
import { BorderRadius, BrandColors, Colors, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Profile } from '@/types/database';
import { getDegreeCertificateSignedUrl } from '@/utils/certificateUpload';
import { canManageVerifications } from '@/utils/permissions';

type RoleFilter = 'all' | 'faculty' | 'alumni';

interface CertPreviewState {
  applicant: Profile;
  url: string | null;
  loading: boolean;
  imageLoading: boolean;
  error: string | null;
}

export default function VerificationsScreen() {
  const router = useRouter();
  const { profile, loading: authLoading } = useAuth();
  const { height: windowHeight } = useWindowDimensions();
  const certImageHeight = Math.min(420, Math.max(260, Math.round(windowHeight * 0.55)));

  const isAuthorized = canManageVerifications(profile);
  const isAdmin = profile?.role === 'admin';

  const [pendingProfiles, setPendingProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [processingIds, setProcessingIds] = useState<Record<string, 'approve' | 'reject'>>({});
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [loadingCertId, setLoadingCertId] = useState<string | null>(null);
  const [certPreview, setCertPreview] = useState<CertPreviewState | null>(null);

  const fetchPendingProfiles = useCallback(
    async (isRefresh = false) => {
      if (!isAuthorized || !profile) {
        setPendingProfiles([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        const allowedRoles = profile.role === 'admin' ? ['faculty', 'alumni'] : ['alumni'];

        const { data, error } = await supabase
          .from('profiles')
          .select(`
            id,
            full_name,
            role,
            verification_status,
            department_id,
            batch_year,
            current_year,
            joining_year,
            graduation_year,
            enrollment_number,
            college_email,
            degree_certificate_url,
            degree_certificate_type,
            degree_program,
            designation,
            current_address,
            address,
            hostel,
            district,
            state,
            country,
            created_at,
            updated_at,
            departments (
              code,
              name
            )
          `)
          .eq('verification_status', 'pending')
          .in('role', allowedRoles)
          .order('created_at', { ascending: false });

        if (error) {
          console.error('Error loading verification queue:', error.message);
          Alert.alert('Load Error', error.message);
          return;
        }

        setPendingProfiles((data as unknown as Profile[]) || []);
      } catch (err: any) {
        console.error('Unexpected verification queue error:', err);
        Alert.alert('Error', err?.message || 'Could not load pending verifications.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAuthorized, profile]
  );

  useEffect(() => {
    if (!authLoading) {
      fetchPendingProfiles(false);
    }
  }, [authLoading, fetchPendingProfiles]);

  const filteredProfiles = useMemo(() => {
    if (!isAdmin) {
      return pendingProfiles.filter((item) => item.role === 'alumni');
    }
    if (roleFilter === 'all') return pendingProfiles;
    return pendingProfiles.filter((item) => item.role === roleFilter);
  }, [pendingProfiles, isAdmin, roleFilter]);

  const handleDecision = async (
    applicant: Profile,
    decision: 'verified' | 'rejected'
  ) => {
    if (!profile || !isAuthorized) return;
    if (profile.role === 'faculty' && applicant.role !== 'alumni') {
      Alert.alert('Permission Denied', 'Faculty members can only verify Alumni accounts.');
      return;
    }

    const actionType = decision === 'verified' ? 'approve' : 'reject';
    const previousList = pendingProfiles;

    // Optimistic UI update
    setProcessingIds((prev) => ({ ...prev, [applicant.id]: actionType }));
    setPendingProfiles((prev) => prev.filter((item) => item.id !== applicant.id));
    setFeedbackMessage(null);

    try {
      const now = new Date().toISOString();
      const { error } = await supabase
        .from('profiles')
        .update({
          verification_status: decision,
          verified_by: profile.id,
          verified_at: now,
          updated_at: now,
        })
        .eq('id', applicant.id);

      if (error) {
        setPendingProfiles(previousList);
        Alert.alert(
          decision === 'verified' ? 'Approval Failed' : 'Rejection Failed',
          error.message
        );
        return;
      }

      const applicantName = applicant.full_name || 'Applicant';
      setFeedbackMessage(
        decision === 'verified'
          ? `${applicantName} has been verified.`
          : `${applicantName} has been rejected.`
      );
    } catch (err: any) {
      setPendingProfiles(previousList);
      Alert.alert('Error', err?.message || 'Unable to update verification status.');
    } finally {
      setProcessingIds((prev) => {
        const next = { ...prev };
        delete next[applicant.id];
        return next;
      });
    }
  };

  const handleViewCertificate = async (applicant: Profile) => {
    if (!applicant.degree_certificate_url || loadingCertId) return;

    if (applicant.degree_certificate_type === 'pdf') {
      try {
        setLoadingCertId(applicant.id);
        const signedUrl = await getDegreeCertificateSignedUrl(applicant.degree_certificate_url);
        const supported = await Linking.canOpenURL(signedUrl);
        if (supported) {
          await Linking.openURL(signedUrl);
        } else {
          Alert.alert('Cannot Open PDF', 'No PDF viewer is available on this device.');
        }
      } catch (err: any) {
        Alert.alert(
          'Certificate Error',
          err?.message || 'Unable to load degree certificate PDF.'
        );
      } finally {
        setLoadingCertId(null);
      }
      return;
    }

    setCertPreview({
      applicant,
      url: null,
      loading: true,
      imageLoading: true,
      error: null,
    });

    try {
      setLoadingCertId(applicant.id);
      const signedUrl = await getDegreeCertificateSignedUrl(applicant.degree_certificate_url);
      setCertPreview((prev) =>
        prev && prev.applicant.id === applicant.id
          ? { ...prev, url: signedUrl, loading: false, imageLoading: true, error: null }
          : prev
      );
    } catch (err: any) {
      setCertPreview((prev) =>
        prev && prev.applicant.id === applicant.id
          ? {
              ...prev,
              loading: false,
              imageLoading: false,
              error: err?.message || 'Unable to generate certificate preview URL.',
            }
          : prev
      );
    } finally {
      setLoadingCertId(null);
    }
  };

  if (authLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!isAuthorized) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <View style={styles.restrictedCard}>
            <ShieldAlert size={44} color={Colors.light.error} />
            <Text style={styles.restrictedTitle}>Access Restricted</Text>
            <Text style={styles.restrictedSubtitle}>
              The Verification Queue is available only to MSGI Institutional Admins and verified
              Faculty members.
            </Text>
            <TouchableOpacity
              style={styles.returnButton}
              onPress={() => router.replace('/(tabs)/profile')}
              activeOpacity={0.85}
            >
              <Text style={styles.returnButtonText}>Return to Profile</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const renderApplicantCard = ({ item }: { item: Profile }) => {
    const isFacultyApplicant = item.role === 'faculty';
    const isProcessing = Boolean(processingIds[item.id]);
    const courseOrDept = isFacultyApplicant
      ? item.departments
        ? `${item.departments.code} - ${item.departments.name}`
        : 'Department not specified'
      : item.degree_program ||
        (item.departments ? `${item.departments.code} - ${item.departments.name}` : 'Course not specified');

    const yearLabel = isFacultyApplicant
      ? `Year of Joining: ${item.joining_year ?? item.batch_year ?? 'N/A'}`
      : `Year of Graduation: ${item.graduation_year ?? item.batch_year ?? 'N/A'}`;

    const addressValue = item.current_address || item.address || 'Not provided';

    return (
      <View style={styles.card}>
        <View style={styles.cardTopRow}>
          <View style={styles.applicantIdentity}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {item.full_name ? item.full_name.charAt(0).toUpperCase() : 'M'}
              </Text>
            </View>
            <View style={styles.nameColumn}>
              <Text style={styles.applicantName} numberOfLines={1}>
                {item.full_name || 'Applicant'}
              </Text>
              <Text style={styles.appliedDate}>
                Submitted {new Date(item.created_at).toLocaleDateString()}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.roleBadge,
              isFacultyApplicant ? styles.facultyBadge : styles.alumniBadge,
            ]}
          >
            <Text
              style={[
                styles.roleBadgeText,
                isFacultyApplicant ? styles.facultyBadgeText : styles.alumniBadgeText,
              ]}
            >
              {isFacultyApplicant ? 'Faculty' : 'Alumni'}
            </Text>
          </View>
        </View>

        <View style={styles.detailsList}>
          {/* Course or Department */}
          <View style={styles.detailRow}>
            {isFacultyApplicant ? (
              <Building2 size={16} color={BrandColors.primary} style={styles.detailIcon} />
            ) : (
              <BookOpen size={16} color={BrandColors.primary} style={styles.detailIcon} />
            )}
            <Text style={styles.detailText}>{courseOrDept}</Text>
          </View>

          {/* Designation (Faculty) or Register No. (Alumni) */}
          <View style={styles.detailRow}>
            {isFacultyApplicant ? (
              <Briefcase size={16} color={BrandColors.primary} style={styles.detailIcon} />
            ) : (
              <Hash size={16} color={BrandColors.primary} style={styles.detailIcon} />
            )}
            <Text style={styles.detailText}>
              {isFacultyApplicant
                ? `Designation: ${item.designation || 'Not specified'}`
                : `Register No.: ${item.enrollment_number || 'Not provided'}`}
            </Text>
          </View>

          {isFacultyApplicant && item.college_email ? (
            <View style={styles.detailRow}>
              <Mail size={16} color={BrandColors.primary} style={styles.detailIcon} />
              <Text style={styles.detailText}>{item.college_email}</Text>
            </View>
          ) : null}

          {/* Joining / Graduation Year */}
          <View style={styles.detailRow}>
            <Calendar size={16} color={BrandColors.primary} style={styles.detailIcon} />
            <Text style={styles.detailText}>{yearLabel}</Text>
          </View>

          {/* Current Address */}
          <View style={styles.detailRow}>
            <MapPin size={16} color={BrandColors.primary} style={styles.detailIcon} />
            <Text style={styles.detailText}>{addressValue}</Text>
          </View>

          {/* Optional Hostel */}
          {item.hostel ? (
            <View style={styles.detailRow}>
              <Home size={16} color={Colors.light.textSecondary} style={styles.detailIcon} />
              <Text style={styles.detailText}>Hostel: {item.hostel}</Text>
            </View>
          ) : null}
        </View>

        {/* Degree Certificate Review (Alumni) */}
        {!isFacultyApplicant && (
          item.degree_certificate_url ? (
            <TouchableOpacity
              style={styles.certPreviewBtn}
              onPress={() => handleViewCertificate(item)}
              disabled={loadingCertId === item.id}
              activeOpacity={0.8}
            >
              {loadingCertId === item.id ? (
                <ActivityIndicator size="small" color={BrandColors.primary} />
              ) : (
                <>
                  {item.degree_certificate_type === 'pdf' ? (
                    <FileText size={16} color={BrandColors.primary} />
                  ) : (
                    <Eye size={16} color={BrandColors.primary} />
                  )}
                  <Text style={styles.certPreviewBtnText}>
                    View Degree Certificate ({item.degree_certificate_type === 'pdf' ? 'PDF' : 'Image'})
                  </Text>
                </>
              )}
            </TouchableOpacity>
          ) : (
            <View style={styles.noCertBadge}>
              <Text style={styles.noCertBadgeText}>
                No Degree Certificate uploaded yet
              </Text>
            </View>
          )
        )}

        {/* Approve / Reject Actions */}
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.rejectButton, isProcessing && styles.buttonDisabled]}
            onPress={() => handleDecision(item, 'rejected')}
            disabled={isProcessing}
            activeOpacity={0.8}
          >
            <XCircle size={17} color={Colors.light.error} />
            <Text style={styles.rejectButtonText}>Reject</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.approveButton, isProcessing && styles.buttonDisabled]}
            onPress={() => handleDecision(item, 'verified')}
            disabled={isProcessing}
            activeOpacity={0.85}
          >
            <CheckCircle2 size={17} color="#FFFFFF" />
            <Text style={styles.approveButtonText}>Approve</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.headerIconBox}>
            <ShieldCheck size={22} color={BrandColors.primary} />
          </View>
          <View>
            <Text style={styles.title}>Verification Queue</Text>
            <Text style={styles.subtitle}>
              {isAdmin
                ? 'Review pending Faculty & Alumni accounts'
                : 'Review pending Alumni accounts'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => fetchPendingProfiles(true)}
          disabled={refreshing || loading}
          accessibilityLabel="Refresh verification queue"
        >
          <RotateCw size={18} color={BrandColors.primary} />
        </TouchableOpacity>
      </View>

      {isAdmin && (
        <View style={styles.filterRow}>
          {(['all', 'faculty', 'alumni'] as RoleFilter[]).map((filter) => {
            const active = roleFilter === filter;
            return (
              <TouchableOpacity
                key={filter}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setRoleFilter(filter)}
                activeOpacity={0.8}
              >
                <Text
                  style={[styles.filterPillText, active && styles.filterPillTextActive]}
                >
                  {filter === 'all'
                    ? `All (${pendingProfiles.length})`
                    : filter === 'faculty'
                    ? `Faculty (${pendingProfiles.filter((p) => p.role === 'faculty').length})`
                    : `Alumni (${pendingProfiles.filter((p) => p.role === 'alumni').length})`}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {feedbackMessage ? (
        <View style={styles.feedbackBanner}>
          <CheckCircle2 size={16} color={Colors.light.verified} />
          <Text style={styles.feedbackText}>{feedbackMessage}</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
          <Text style={styles.loadingText}>Loading pending requests...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredProfiles}
          keyExtractor={(item) => item.id}
          renderItem={renderApplicantCard}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchPendingProfiles(true)}
              tintColor={BrandColors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <ShieldCheck size={40} color={Colors.light.verified} />
              <Text style={styles.emptyTitle}>All Caught Up</Text>
              <Text style={styles.emptySubtitle}>
                {isAdmin
                  ? 'There are no pending Faculty or Alumni verifications right now.'
                  : 'There are no pending Alumni verifications right now.'}
              </Text>
            </View>
          }
        />
      )}

      {/* DEGREE CERTIFICATE IMAGE PREVIEW MODAL */}
      <Modal
        visible={Boolean(certPreview)}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setCertPreview(null)}
      >
        <View style={styles.certModalBackdrop}>
          <View style={styles.certModalCard}>
            <View style={styles.certModalHeader}>
              <Text style={styles.certModalTitle} numberOfLines={1}>
                {certPreview?.applicant.full_name || 'Alumni Applicant'} — Degree Certificate
              </Text>
              <TouchableOpacity onPress={() => setCertPreview(null)} hitSlop={10}>
                <X size={20} color={Colors.light.text} />
              </TouchableOpacity>
            </View>

            <View style={[styles.certImageContainer, { height: certImageHeight }]}>
              {certPreview?.error ? (
                <View style={styles.certErrorBox}>
                  <ShieldAlert size={30} color={Colors.light.error} />
                  <Text style={styles.certErrorText}>{certPreview.error}</Text>
                  <TouchableOpacity
                    style={styles.certRetryBtn}
                    onPress={() => handleViewCertificate(certPreview.applicant)}
                    activeOpacity={0.8}
                  >
                    <RotateCw size={15} color="#FFFFFF" />
                    <Text style={styles.certRetryBtnText}>Retry</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  {certPreview?.url ? (
                    <Image
                      key={certPreview.url}
                      source={{ uri: certPreview.url }}
                      style={{ width: '100%', height: certImageHeight }}
                      resizeMode="contain"
                      onLoadStart={() =>
                        setCertPreview((prev) =>
                          prev ? { ...prev, imageLoading: true, error: null } : null
                        )
                      }
                      onLoadEnd={() =>
                        setCertPreview((prev) =>
                          prev ? { ...prev, imageLoading: false } : null
                        )
                      }
                      onError={(event) => {
                        console.error(
                          'Degree certificate image load failed:',
                          event.nativeEvent?.error,
                          certPreview.url
                        );
                        setCertPreview((prev) =>
                          prev
                            ? {
                                ...prev,
                                imageLoading: false,
                                error:
                                  'Unable to render this certificate image. The file may be empty (0 bytes) or inaccessible — ask the applicant to re-upload from Profile.',
                              }
                            : null
                        );
                      }}
                    />
                  ) : null}

                  {(certPreview?.loading || certPreview?.imageLoading) && (
                    <View style={styles.certLoadingOverlay}>
                      <ActivityIndicator size="large" color={BrandColors.primary} />
                      <Text style={styles.certLoadingText}>Loading certificate...</Text>
                    </View>
                  )}
                </>
              )}
            </View>
          </View>
        </View>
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
    marginTop: Spacing.two,
    fontSize: 14,
    color: Colors.light.textSecondary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.light.text,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.three,
    gap: 8,
    marginBottom: Spacing.two,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  filterPillActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  feedbackText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#166534',
    flex: 1,
  },
  listContent: {
    padding: Spacing.three,
    paddingBottom: 40,
    gap: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    borderWidth: 1,
    borderColor: Colors.light.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.three,
  },
  applicantIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    paddingRight: 8,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E9C4D7',
  },
  avatarText: {
    fontSize: 17,
    fontWeight: '800',
    color: BrandColors.primary,
  },
  nameColumn: {
    flex: 1,
  },
  applicantName: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.light.text,
  },
  appliedDate: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  facultyBadge: {
    backgroundColor: '#DBEAFE',
  },
  alumniBadge: {
    backgroundColor: '#FEF3C7',
  },
  roleBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  facultyBadgeText: {
    color: '#1D4ED8',
  },
  alumniBadgeText: {
    color: '#B45309',
  },
  detailsList: {
    gap: 8,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
    borderTopWidth: 1,
    borderTopColor: Colors.light.surfaceSubtle,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  detailIcon: {
    marginTop: 2,
  },
  detailText: {
    flex: 1,
    fontSize: 13.5,
    color: Colors.light.text,
    lineHeight: 19,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  rejectButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  rejectButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.light.error,
  },
  approveButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.verified,
  },
  approveButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.five,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginTop: Spacing.three,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.light.text,
    marginTop: Spacing.two,
  },
  emptySubtitle: {
    fontSize: 13.5,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 20,
  },
  restrictedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
    width: '100%',
    maxWidth: 400,
  },
  restrictedTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.light.text,
    marginTop: Spacing.two,
  },
  restrictedSubtitle: {
    fontSize: 14,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.two,
    lineHeight: 20,
  },
  returnButton: {
    marginTop: Spacing.four,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: Spacing.four,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
  },
  returnButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  certPreviewBtn: {
    marginTop: 12,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: BrandColors.primary,
    backgroundColor: BrandColors.primarySoft,
  },
  certPreviewBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  noCertBadge: {
    marginTop: 12,
    marginBottom: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
  },
  noCertBadgeText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: Colors.light.textSecondary,
  },
  certModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  certModalCard: {
    width: '100%',
    maxWidth: 500,
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.three,
  },
  certModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: Spacing.two,
  },
  certModalTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.text,
  },
  certImageContainer: {
    width: '100%',
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.surfaceSubtle,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  certLoadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.light.surfaceSubtle,
    gap: 8,
  },
  certLoadingText: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.light.textSecondary,
  },
  certErrorBox: {
    padding: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  certErrorText: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.light.textSecondary,
    textAlign: 'center',
  },
  certRetryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: BorderRadius.md,
    marginTop: 4,
  },
  certRetryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
