import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
  Linking,
  Switch,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  User,
  ShieldAlert,
  Building2,
  Calendar,
  LogOut,
  ChevronRight,
  ShieldCheck,
  Briefcase,
  MapPin,
  Edit3,
  Check,
  Clock,
  XCircle,
  Upload,
  FileText,
  Image as ImageIcon,
  Eye,
  X,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import {
  parseAddressLocation,
  formatLocationString,
  normalizeLocationField,
  toTitleCase,
} from '@/utils/locationParser';
import { canManageVerifications } from '@/utils/permissions';
import {
  COMMON_SKILLS,
  INDUSTRY_DOMAINS,
  parseSkillsInput,
} from '@/constants/alumniDirectory';
import {
  getDegreeCertificateSignedUrl,
  pickDegreeCertificateImage,
  pickDegreeCertificatePdf,
  uploadDegreeCertificate,
} from '@/utils/certificateUpload';

export default function ProfileScreen() {
  const router = useRouter();
  const { profile, user, refreshProfile, signOut } = useAuth();
  const insets = useSafeAreaInsets();

  const [editLocationVisible, setEditLocationVisible] = useState(false);
  const [editAddress, setEditAddress] = useState(profile?.address || '');
  const [editDistrict, setEditDistrict] = useState(profile?.district || '');
  const [editState, setEditState] = useState(profile?.state || '');
  const [editCountry, setEditCountry] = useState(profile?.country || '');
  const [savingLocation, setSavingLocation] = useState(false);

  // Alumni Career & Location Edit Modal
  const [editCareerVisible, setEditCareerVisible] = useState(false);
  const [editProfession, setEditProfession] = useState(profile?.profession || '');
  const [editCompany, setEditCompany] = useState(profile?.company || '');
  const [editIndustryDomain, setEditIndustryDomain] = useState(profile?.industry_domain || '');
  const [editSkillsText, setEditSkillsText] = useState(
    (profile?.skills || []).join(', ')
  );
  const [editOpenToMentorship, setEditOpenToMentorship] = useState(
    Boolean(profile?.open_to_mentorship)
  );
  const [editIsEntrepreneur, setEditIsEntrepreneur] = useState(
    Boolean(profile?.is_entrepreneur)
  );
  const [editStartupName, setEditStartupName] = useState(profile?.startup_name || '');
  const [editHigherStudies, setEditHigherStudies] = useState(profile?.higher_studies || '');
  const [editCareerDistrict, setEditCareerDistrict] = useState(profile?.district || '');
  const [editCareerState, setEditCareerState] = useState(profile?.state || '');
  const [editCareerCountry, setEditCareerCountry] = useState(profile?.country || '');
  const [savingCareer, setSavingCareer] = useState(false);

  const handleOpenEditCareer = () => {
    setEditProfession(profile?.profession || '');
    setEditCompany(profile?.company || '');
    setEditIndustryDomain(profile?.industry_domain || '');
    setEditSkillsText((profile?.skills || []).join(', '));
    setEditOpenToMentorship(Boolean(profile?.open_to_mentorship));
    setEditIsEntrepreneur(Boolean(profile?.is_entrepreneur));
    setEditStartupName(profile?.startup_name || '');
    setEditHigherStudies(profile?.higher_studies || '');
    setEditCareerDistrict(toTitleCase(profile?.district) || '');
    setEditCareerState(toTitleCase(profile?.state) || '');
    setEditCareerCountry(toTitleCase(profile?.country) || '');
    setEditCareerVisible(true);
  };

  const handleToggleEditSkillChip = (skill: string) => {
    const current = parseSkillsInput(editSkillsText);
    const exists = current.some((s) => s.toLowerCase() === skill.toLowerCase());
    const next = exists
      ? current.filter((s) => s.toLowerCase() !== skill.toLowerCase())
      : [...current, skill];
    setEditSkillsText(next.join(', '));
  };

  const handleSaveCareer = async () => {
    if (!user) return;
    try {
      setSavingCareer(true);
      const normalizedDistrict = normalizeLocationField(editCareerDistrict);
      const normalizedState = normalizeLocationField(editCareerState);
      const normalizedCountry = normalizeLocationField(editCareerCountry);
      const parsedSkills = parseSkillsInput(editSkillsText);

      const { error } = await supabase
        .from('profiles')
        .update({
          profession: editProfession.trim() || null,
          company: editCompany.trim() || null,
          industry_domain: editIndustryDomain.trim() || null,
          skills: parsedSkills,
          open_to_mentorship: editOpenToMentorship,
          is_entrepreneur: editIsEntrepreneur,
          startup_name: editIsEntrepreneur ? editStartupName.trim() || null : null,
          higher_studies: editHigherStudies.trim() || null,
          district: normalizedDistrict,
          state: normalizedState,
          country: normalizedCountry,
          city: normalizedDistrict,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id);

      if (error) {
        Alert.alert('Error', error.message);
      } else {
        await refreshProfile().catch(() => {});
        setEditCareerVisible(false);
        Alert.alert('Profile Updated', 'Your career, pathways, and location details have been saved.');
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to update career details.');
    } finally {
      setSavingCareer(false);
    }
  };

  const handleOpenEditLocation = () => {
    setEditAddress(profile?.current_address || profile?.address || '');
    setEditDistrict(toTitleCase(profile?.district) || '');
    setEditState(toTitleCase(profile?.state) || '');
    setEditCountry(toTitleCase(profile?.country) || '');
    setEditLocationVisible(true);
  };

  const handleAddressChange = (text: string) => {
    setEditAddress(text);
    if (text.trim().length > 3) {
      const parsed = parseAddressLocation(text);
      if (parsed.district) setEditDistrict(parsed.district);
      if (parsed.state) setEditState(parsed.state);
      if (parsed.country) setEditCountry(parsed.country);
    }
  };

  const handleSaveLocation = async () => {
    if (!user) return;
    try {
      setSavingLocation(true);
      const parsed = parseAddressLocation(editAddress);
      const finalDistrict = normalizeLocationField(editDistrict || parsed.district);
      const finalState = normalizeLocationField(editState || parsed.state);
      const finalCountry = normalizeLocationField(editCountry || parsed.country);
      const trimmedAddr = editAddress.trim();

      const { error } = await supabase
        .from('profiles')
        .update({
          address: trimmedAddr.toLowerCase(),
          current_address: trimmedAddr || null,
          district: finalDistrict,
          state: finalState,
          country: finalCountry,
          city: finalDistrict,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id);

      if (error) {
        Alert.alert('Error', error.message);
      } else {
        await refreshProfile().catch(() => {});
        setEditLocationVisible(false);
        Alert.alert('Location Updated', 'Your residential location has been updated.');
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to update location.');
    } finally {
      setSavingLocation(false);
    }
  };

  // Alumni Degree Certificate upload & preview
  const { height: windowHeight } = useWindowDimensions();
  const certImageHeight = Math.min(420, Math.max(260, Math.round(windowHeight * 0.55)));
  const [uploadingCertificate, setUploadingCertificate] = useState(false);
  const [previewCertUrl, setPreviewCertUrl] = useState<string | null>(null);
  const [loadingCertPreview, setLoadingCertPreview] = useState(false);
  const [previewImageLoading, setPreviewImageLoading] = useState(false);
  const [previewImageError, setPreviewImageError] = useState<string | null>(null);

  const handleUploadCertificate = async (kind: 'image' | 'pdf') => {
    if (!user || uploadingCertificate) return;
    try {
      const asset =
        kind === 'image'
          ? await pickDegreeCertificateImage()
          : await pickDegreeCertificatePdf();
      if (!asset) return;

      setUploadingCertificate(true);
      const uploaded = await uploadDegreeCertificate(user.id, asset);

      const { error } = await supabase
        .from('profiles')
        .update({
          degree_certificate_url: uploaded.storagePath,
          degree_certificate_type: uploaded.fileType,
          verification_status: 'pending',
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id);

      if (error) {
        Alert.alert('Upload Failed', error.message);
        return;
      }

      await refreshProfile().catch(() => {});
      Alert.alert(
        'Degree Certificate Uploaded',
        'Your certificate has been submitted for Admin review. Your account will stay in View-Only Mode until verified.'
      );
    } catch (err: any) {
      Alert.alert(
        'Upload Failed',
        err?.message || 'Unable to upload your degree certificate. Please try again.'
      );
    } finally {
      setUploadingCertificate(false);
    }
  };

  const handlePreviewCertificate = async () => {
    if (!profile?.degree_certificate_url || loadingCertPreview) return;
    try {
      setLoadingCertPreview(true);
      setPreviewImageError(null);
      const signedUrl = await getDegreeCertificateSignedUrl(profile.degree_certificate_url);
      if (profile.degree_certificate_type === 'pdf') {
        const supported = await Linking.canOpenURL(signedUrl);
        if (supported) {
          await Linking.openURL(signedUrl);
        } else {
          Alert.alert('Cannot Open PDF', 'No PDF viewer is available on this device.');
        }
      } else {
        setPreviewImageLoading(true);
        setPreviewCertUrl(signedUrl);
      }
    } catch (err: any) {
      Alert.alert(
        'Preview Failed',
        err?.message || 'Unable to open your uploaded degree certificate.'
      );
    } finally {
      setLoadingCertPreview(false);
    }
  };

  const handleAdminConsole = () => {
    router.push('/admin');
  };

  const handleOpenVerificationQueue = () => {
    router.push('/(tabs)/verifications');
  };

  const showVerificationQueue = canManageVerifications(profile);
  const isPendingVerification = profile?.verification_status === 'pending';
  const isRejectedVerification = profile?.verification_status === 'rejected';

  const roleDisplay = profile?.role
    ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1)
    : 'Member';

  const locationBadge = formatLocationString(profile);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Institutional Profile</Text>
          <Text style={styles.subtitle}>Manage your credentials and affiliations</Text>
        </View>

        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {profile?.full_name ? profile.full_name.charAt(0).toUpperCase() : 'M'}
            </Text>
          </View>
          <Text style={styles.name}>{profile?.full_name || 'Member'}</Text>
          <Text style={styles.email}>{user?.email}</Text>

          <View style={styles.pillRow}>
            <View style={styles.rolePill}>
              <Text style={styles.rolePillText}>{roleDisplay}</Text>
            </View>
            {profile?.verification_status === 'verified' && (
              <View style={styles.verifiedPill}>
                <ShieldCheck size={12} color="#FFFFFF" strokeWidth={2.5} />
                <Text style={styles.verifiedPillText}>Verified</Text>
              </View>
            )}
            {isPendingVerification && (
              <View style={styles.pendingPill}>
                <Clock size={12} color="#92400E" strokeWidth={2.5} />
                <Text style={styles.pendingPillText}>Pending Verification</Text>
              </View>
            )}
            <View style={styles.locationPill}>
              <MapPin size={12} color={BrandColors.primary} />
              <Text
                style={styles.locationPillText}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {locationBadge}
              </Text>
            </View>
          </View>
        </View>

        {/* Pending Verification Banner */}
        {isPendingVerification && (
          <View style={styles.pendingBanner}>
            <Clock size={20} color="#B45309" style={styles.bannerIcon} />
            <View style={styles.bannerContent}>
              <Text style={styles.pendingBannerTitle}>View-Only Mode (Pending Verification)</Text>
              <Text style={styles.pendingBannerText}>
                {profile?.role === 'faculty'
                  ? 'Your Faculty account is awaiting approval from an MSGI Institutional Admin.'
                  : 'You can browse MSGI One, but Connect, Chat, and Post actions remain locked until an MSGI Admin verifies your Alumni status.'}
              </Text>
            </View>
          </View>
        )}

        {/* Prominent Degree Certificate Verification Card (Unverified Alumni) */}
        {profile?.role === 'alumni' && profile?.verification_status !== 'verified' && (
          <View style={styles.certCard}>
            <View style={styles.certCardHeader}>
              <View style={styles.certCardIconBox}>
                <Upload size={20} color={BrandColors.primary} />
              </View>
              <View style={styles.bannerContent}>
                <Text style={styles.certCardTitle}>Degree Certificate Verification</Text>
                <Text style={styles.certCardSubtitle}>
                  {profile?.degree_certificate_url
                    ? `Uploaded (${profile.degree_certificate_type === 'pdf' ? 'PDF Document' : 'Image'}) — awaiting Admin review.`
                    : 'Upload your Degree Certificate (Image or PDF) so an Admin can approve full access.'}
                </Text>
              </View>
            </View>

            <View style={styles.certButtonRow}>
              <TouchableOpacity
                style={[styles.certActionBtn, uploadingCertificate && styles.buttonDisabled]}
                onPress={() => handleUploadCertificate('image')}
                disabled={uploadingCertificate}
                activeOpacity={0.8}
              >
                {uploadingCertificate ? (
                  <ActivityIndicator size="small" color={BrandColors.primary} />
                ) : (
                  <>
                    <ImageIcon size={15} color={BrandColors.primary} />
                    <Text style={styles.certActionBtnText}>
                      {profile?.degree_certificate_url ? 'Replace Image' : 'Upload Image'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.certActionBtn, uploadingCertificate && styles.buttonDisabled]}
                onPress={() => handleUploadCertificate('pdf')}
                disabled={uploadingCertificate}
                activeOpacity={0.8}
              >
                {uploadingCertificate ? (
                  <ActivityIndicator size="small" color={BrandColors.primary} />
                ) : (
                  <>
                    <FileText size={15} color={BrandColors.primary} />
                    <Text style={styles.certActionBtnText}>
                      {profile?.degree_certificate_url ? 'Replace PDF' : 'Upload PDF'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            {profile?.degree_certificate_url ? (
              <TouchableOpacity
                style={styles.viewCertBtn}
                onPress={handlePreviewCertificate}
                disabled={loadingCertPreview}
                activeOpacity={0.8}
              >
                {loadingCertPreview ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Eye size={15} color="#FFFFFF" />
                    <Text style={styles.viewCertBtnText}>
                      View Uploaded Certificate ({profile.degree_certificate_type === 'pdf' ? 'PDF' : 'Image'})
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            ) : null}
          </View>
        )}

        {isRejectedVerification && (
          <View style={styles.rejectedBanner}>
            <XCircle size={20} color={Colors.light.error} style={styles.bannerIcon} />
            <View style={styles.bannerContent}>
              <Text style={styles.rejectedBannerTitle}>Verification Rejected</Text>
              <Text style={styles.rejectedBannerText}>
                Your verification request was not approved. Please contact the MSGI Alumni & Admin
                office for assistance.
              </Text>
            </View>
          </View>
        )}

        {/* Verification Queue Action (Admin & Verified Faculty) */}
        {showVerificationQueue && (
          <View style={styles.section}>
            <TouchableOpacity
              style={styles.verificationQueueCard}
              onPress={handleOpenVerificationQueue}
              activeOpacity={0.85}
            >
              <View style={styles.verificationQueueIconBox}>
                <ShieldCheck size={22} color={BrandColors.primary} />
              </View>
              <View style={styles.adminContent}>
                <Text style={styles.verificationQueueTitle}>Verification Queue</Text>
                <Text style={styles.verificationQueueSubtitle}>
                  {profile?.role === 'admin'
                    ? 'Approve or reject pending Faculty & Alumni'
                    : 'Approve or reject pending Alumni accounts'}
                </Text>
              </View>
              <ChevronRight size={20} color={BrandColors.primary} />
            </TouchableOpacity>
          </View>
        )}

        {/* Admin Console Action (shown when profile.role === 'admin') */}
        {profile?.role === 'admin' && (
          <View style={styles.section}>
            <TouchableOpacity
              style={styles.adminCard}
              onPress={handleAdminConsole}
              activeOpacity={0.85}
            >
              <View style={styles.adminIconBox}>
                <ShieldAlert size={22} color="#B45309" />
              </View>
              <View style={styles.adminContent}>
                <Text style={styles.adminTitle}>MSGI Admin Console</Text>
                <Text style={styles.adminSubtitle}>
                  Institutional approvals & verification management
                </Text>
              </View>
              <ChevronRight size={20} color="#B45309" />
            </TouchableOpacity>
          </View>
        )}

        {/* Institutional Details Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardHeader}>Residential Location</Text>
            <TouchableOpacity style={styles.editLocationBtn} onPress={handleOpenEditLocation}>
              <Edit3 size={14} color={BrandColors.primary} />
              <Text style={styles.editLocationBtnText}>Edit</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.infoRow}>
            <MapPin size={18} color={BrandColors.primary} />
            <View style={styles.infoCol}>
              <Text style={styles.infoLabel}>District, State & Country</Text>
              <Text style={styles.infoValue}>
                {formatLocationString(profile)}
              </Text>
              {(profile?.current_address || profile?.address) && (
                <Text style={styles.addressSubtext}>
                  {profile.current_address || profile.address}
                </Text>
              )}
            </View>
          </View>
        </View>

        {/* Alumni Career & Location Card */}
        {profile?.role === 'alumni' && (
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.cardHeader}>Career & Location</Text>
              <TouchableOpacity style={styles.editLocationBtn} onPress={handleOpenEditCareer}>
                <Edit3 size={14} color={BrandColors.primary} />
                <Text style={styles.editLocationBtnText}>Edit</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.infoRow}>
              <Briefcase size={18} color={BrandColors.primary} />
              <View style={styles.infoCol}>
                <Text style={styles.infoLabel}>Profession</Text>
                <Text style={styles.infoValue}>
                  {profile?.profession || 'Not specified'}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <Building2 size={18} color={BrandColors.primary} />
              <View style={styles.infoCol}>
                <Text style={styles.infoLabel}>Company</Text>
                <Text style={styles.infoValue}>
                  {profile?.company || 'Not specified'}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <Briefcase size={18} color={BrandColors.primary} />
              <View style={styles.infoCol}>
                <Text style={styles.infoLabel}>Industry Domain</Text>
                <Text style={styles.infoValue}>
                  {profile?.industry_domain || 'Not specified'}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <ShieldCheck size={18} color={BrandColors.primary} />
              <View style={styles.infoCol}>
                <Text style={styles.infoLabel}>Skills</Text>
                <Text style={styles.infoValue}>
                  {profile?.skills && profile.skills.length > 0
                    ? profile.skills.join(', ')
                    : 'Not specified'}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <User size={18} color={BrandColors.primary} />
              <View style={styles.infoCol}>
                <Text style={styles.infoLabel}>Alumni Pathways & Mentorship</Text>
                <Text style={styles.infoValue}>
                  {[
                    profile?.open_to_mentorship ? 'Open to Mentorship' : null,
                    profile?.is_entrepreneur
                      ? profile?.startup_name
                        ? `Entrepreneur (${profile.startup_name})`
                        : 'Entrepreneur / Founder'
                      : null,
                    profile?.higher_studies
                      ? `Higher Studies: ${profile.higher_studies}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' • ') || 'None specified'}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <MapPin size={18} color={BrandColors.primary} />
              <View style={styles.infoCol}>
                <Text style={styles.infoLabel}>District / State / Country</Text>
                <Text style={styles.infoValue}>
                  {[
                    toTitleCase(profile?.district),
                    toTitleCase(profile?.state),
                    toTitleCase(profile?.country),
                  ]
                    .filter(Boolean)
                    .join(', ') || 'Not specified'}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Institutional Details Card */}
        <View style={styles.card}>
          <Text style={styles.cardHeader}>Institutional Information</Text>

          <View style={styles.infoRow}>
            <Building2 size={18} color={BrandColors.primary} />
            <View style={styles.infoCol}>
              <Text style={styles.infoLabel}>Department</Text>
              <Text style={styles.infoValue}>
                {profile?.departments
                  ? `${profile.departments.code} - ${profile.departments.name}`
                  : 'Not specified'}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.infoRow}>
            <Calendar size={18} color={BrandColors.primary} />
            <View style={styles.infoCol}>
              <Text style={styles.infoLabel}>
                {profile?.role === 'student' ? 'Graduation Batch' : 'Pass-out Batch'}
              </Text>
              <Text style={styles.infoValue}>
                {profile?.batch_year ? `Class of ${profile.batch_year}` : 'N/A'}
              </Text>
            </View>
          </View>

          {profile?.role === 'student' && profile?.current_year && (
            <>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <User size={18} color={BrandColors.primary} />
                <View style={styles.infoCol}>
                  <Text style={styles.infoLabel}>Current Year</Text>
                  <Text style={styles.infoValue}>Year {profile.current_year}</Text>
                </View>
              </View>
            </>
          )}

          {profile?.company && (
            <>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Briefcase size={18} color={BrandColors.primary} />
                <View style={styles.infoCol}>
                  <Text style={styles.infoLabel}>Current Organization</Text>
                  <Text style={styles.infoValue}>
                    {profile.company}
                    {profile.designation ? ` (${profile.designation})` : ''}
                  </Text>
                </View>
              </View>
            </>
          )}
        </View>

        {/* Sign Out Button */}
        <TouchableOpacity
          style={styles.signOutButton}
          onPress={signOut}
          activeOpacity={0.85}
        >
          <LogOut size={18} color={Colors.light.error} />
          <Text style={styles.signOutText}>Sign Out from MSGI One</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* EDIT LOCATION MODAL */}
      <Modal
        visible={editLocationVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setEditLocationVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setEditLocationVisible(false)}
          />
          <View
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <Text style={styles.modalTitle}>Edit Residential Location</Text>
            <Text style={styles.modalSubtitle}>
              Update your residential address and district to connect with local alumni & students.
            </Text>

            <Text style={styles.inputLabel}>Full Address *</Text>
            <TextInput
              style={[styles.modalInput, { minHeight: 52, paddingVertical: 10, textAlignVertical: 'top' }]}
              placeholder="e.g. 14 Anna Nagar, Chennai, Tamil Nadu"
              placeholderTextColor="#9CA3AF"
              multiline={true}
              value={editAddress}
              onChangeText={handleAddressChange}
            />

            <View style={styles.locationFieldsGrid}>
              <View style={[styles.inputGroup, styles.locationCol]}>
                <Text style={styles.inputLabel}>District *</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="District"
                  placeholderTextColor="#9CA3AF"
                  value={editDistrict}
                  onChangeText={setEditDistrict}
                  autoCapitalize="words"
                />
              </View>
              <View style={[styles.inputGroup, styles.locationCol]}>
                <Text style={styles.inputLabel}>State</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="State"
                  placeholderTextColor="#9CA3AF"
                  value={editState}
                  onChangeText={setEditState}
                  autoCapitalize="words"
                />
              </View>
              <View style={[styles.inputGroup, styles.locationCol]}>
                <Text style={styles.inputLabel}>Country</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="Country"
                  placeholderTextColor="#9CA3AF"
                  value={editCountry}
                  onChangeText={setEditCountry}
                  autoCapitalize="words"
                />
              </View>
            </View>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setEditLocationVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitButton, savingLocation && styles.buttonDisabled]}
                onPress={handleSaveLocation}
                disabled={savingLocation}
              >
                {savingLocation ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Check size={16} color="#FFFFFF" />
                    <Text style={styles.modalSubmitText}>Save Changes</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* EDIT ALUMNI CAREER & LOCATION MODAL */}
      <Modal
        visible={editCareerVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setEditCareerVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setEditCareerVisible(false)}
          />
          <View
            style={[
              styles.modalCard,
              { maxHeight: '88%', paddingBottom: Math.max(insets.bottom, 20) },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <Text style={styles.modalTitle}>Edit Career, Pathways & Location</Text>
            <Text style={styles.modalSubtitle}>
              Update your industry domain, skills, mentorship availability, pathways, and location.
            </Text>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 8 }}
            >
              <Text style={styles.inputLabel}>Profession</Text>
              <TextInput
                style={[styles.modalInput, { marginBottom: Spacing.two }]}
                placeholder="e.g. Software Engineer, Product Manager"
                placeholderTextColor="#9CA3AF"
                value={editProfession}
                onChangeText={setEditProfession}
              />

              <Text style={styles.inputLabel}>Company</Text>
              <TextInput
                style={[styles.modalInput, { marginBottom: Spacing.two }]}
                placeholder="e.g. TCS, Microsoft, Zoho"
                placeholderTextColor="#9CA3AF"
                value={editCompany}
                onChangeText={setEditCompany}
              />

              <Text style={styles.inputLabel}>Industry Domain</Text>
              <View style={styles.modalChipWrap}>
                {INDUSTRY_DOMAINS.map((domain) => {
                  const selected = editIndustryDomain === domain;
                  return (
                    <TouchableOpacity
                      key={domain}
                      style={[styles.modalChip, selected && styles.modalChipActive]}
                      onPress={() =>
                        setEditIndustryDomain((prev) => (prev === domain ? '' : domain))
                      }
                    >
                      <Text
                        style={[styles.modalChipText, selected && styles.modalChipTextActive]}
                      >
                        {domain}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.inputLabel}>Skills (Tap chips or enter comma-separated)</Text>
              <View style={styles.modalChipWrap}>
                {COMMON_SKILLS.map((skill) => {
                  const active = parseSkillsInput(editSkillsText).some(
                    (s) => s.toLowerCase() === skill.toLowerCase()
                  );
                  return (
                    <TouchableOpacity
                      key={skill}
                      style={[styles.modalChip, active && styles.modalChipActive]}
                      onPress={() => handleToggleEditSkillChip(skill)}
                    >
                      <Text
                        style={[styles.modalChipText, active && styles.modalChipTextActive]}
                      >
                        {skill}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TextInput
                style={[styles.modalInput, { marginBottom: Spacing.two }]}
                placeholder="e.g. React, Cloud Architecture, Python"
                placeholderTextColor="#9CA3AF"
                value={editSkillsText}
                onChangeText={setEditSkillsText}
              />

              <View style={styles.switchRow}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.inputLabel}>Open to Mentorship</Text>
                  <Text style={styles.switchSubLabel}>
                    Show students and juniors you are open to mentoring
                  </Text>
                </View>
                <Switch
                  value={editOpenToMentorship}
                  onValueChange={setEditOpenToMentorship}
                  trackColor={{ false: '#D1D5DB', true: BrandColors.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.inputLabel}>Entrepreneur / Founder</Text>
                  <Text style={styles.switchSubLabel}>
                    Highlight that you founded or co-founded a venture
                  </Text>
                </View>
                <Switch
                  value={editIsEntrepreneur}
                  onValueChange={setEditIsEntrepreneur}
                  trackColor={{ false: '#D1D5DB', true: BrandColors.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {editIsEntrepreneur && (
                <>
                  <Text style={styles.inputLabel}>Startup / Venture Name</Text>
                  <TextInput
                    style={[styles.modalInput, { marginBottom: Spacing.two }]}
                    placeholder="e.g. PayBridge Labs, MedGrid AI"
                    placeholderTextColor="#9CA3AF"
                    value={editStartupName}
                    onChangeText={setEditStartupName}
                  />
                </>
              )}

              <Text style={styles.inputLabel}>Higher Studies (Optional)</Text>
              <TextInput
                style={[styles.modalInput, { marginBottom: Spacing.two }]}
                placeholder="e.g. MS Computer Science, Georgia Tech / MBA, IIM"
                placeholderTextColor="#9CA3AF"
                value={editHigherStudies}
                onChangeText={setEditHigherStudies}
              />

              <View style={styles.locationFieldsGrid}>
                <View style={[styles.inputGroup, styles.locationCol]}>
                  <Text style={styles.inputLabel}>District</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="District"
                    placeholderTextColor="#9CA3AF"
                    value={editCareerDistrict}
                    onChangeText={setEditCareerDistrict}
                    autoCapitalize="words"
                  />
                </View>
                <View style={[styles.inputGroup, styles.locationCol]}>
                  <Text style={styles.inputLabel}>State</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="State"
                    placeholderTextColor="#9CA3AF"
                    value={editCareerState}
                    onChangeText={setEditCareerState}
                    autoCapitalize="words"
                  />
                </View>
                <View style={[styles.inputGroup, styles.locationCol]}>
                  <Text style={styles.inputLabel}>Country</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="India"
                    placeholderTextColor="#9CA3AF"
                    value={editCareerCountry}
                    onChangeText={setEditCareerCountry}
                    autoCapitalize="words"
                  />
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setEditCareerVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitButton, savingCareer && styles.buttonDisabled]}
                onPress={handleSaveCareer}
                disabled={savingCareer}
              >
                {savingCareer ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Check size={16} color="#FFFFFF" />
                    <Text style={styles.modalSubmitText}>Save Changes</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* DEGREE CERTIFICATE IMAGE PREVIEW MODAL */}
      <Modal
        visible={Boolean(previewCertUrl)}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {
          setPreviewCertUrl(null);
          setPreviewImageError(null);
        }}
      >
        <View style={styles.certPreviewBackdrop}>
          <View style={styles.certPreviewCard}>
            <View style={styles.certPreviewHeader}>
              <Text style={styles.certPreviewTitle}>Uploaded Degree Certificate</Text>
              <TouchableOpacity
                onPress={() => {
                  setPreviewCertUrl(null);
                  setPreviewImageError(null);
                }}
                hitSlop={10}
              >
                <X size={20} color={Colors.light.text} />
              </TouchableOpacity>
            </View>
            <View style={[styles.certPreviewImageBox, { height: certImageHeight }]}>
              {previewImageError ? (
                <View style={styles.certPreviewErrorBox}>
                  <ShieldAlert size={28} color={Colors.light.error} />
                  <Text style={styles.certPreviewErrorText}>{previewImageError}</Text>
                </View>
              ) : (
                <>
                  {previewCertUrl ? (
                    <Image
                      key={previewCertUrl}
                      source={{ uri: previewCertUrl }}
                      style={{ width: '100%', height: certImageHeight }}
                      resizeMode="contain"
                      onLoadStart={() => {
                        setPreviewImageLoading(true);
                        setPreviewImageError(null);
                      }}
                      onLoadEnd={() => setPreviewImageLoading(false)}
                      onError={(event) => {
                        console.error(
                          'Profile degree certificate preview failed:',
                          event.nativeEvent?.error,
                          previewCertUrl
                        );
                        setPreviewImageLoading(false);
                        setPreviewImageError(
                          'Unable to display this image. Try replacing your Degree Certificate with a fresh image or PDF.'
                        );
                      }}
                    />
                  ) : null}
                  {previewImageLoading && (
                    <View style={styles.certPreviewLoadingOverlay}>
                      <ActivityIndicator size="large" color={BrandColors.primary} />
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
  scrollContent: {
    padding: Spacing.four,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: Spacing.six,
  },
  header: {
    marginBottom: Spacing.four,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: BrandColors.primary,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginBottom: Spacing.four,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '700',
  },
  name: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.light.text,
  },
  email: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    width: '100%',
    marginTop: Spacing.two,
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
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.light.verified,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  verifiedPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pendingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  pendingPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
  },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    marginBottom: Spacing.four,
  },
  rejectedBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    marginBottom: Spacing.four,
  },
  bannerIcon: {
    marginTop: 2,
  },
  bannerContent: {
    flex: 1,
  },
  pendingBannerTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#92400E',
  },
  pendingBannerText: {
    fontSize: 12.5,
    color: '#92400E',
    marginTop: 2,
    lineHeight: 18,
  },
  rejectedBannerTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#991B1B',
  },
  rejectedBannerText: {
    fontSize: 12.5,
    color: '#991B1B',
    marginTop: 2,
    lineHeight: 18,
  },
  verificationQueueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: Spacing.three,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    borderColor: '#E9C4D7',
    gap: 12,
  },
  verificationQueueIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verificationQueueTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  verificationQueueSubtitle: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  section: {
    marginBottom: Spacing.four,
  },
  adminCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    padding: Spacing.three,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    gap: 12,
  },
  adminIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminContent: {
    flex: 1,
  },
  adminTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#92400E',
  },
  adminSubtitle: {
    fontSize: 12,
    color: '#B45309',
    marginTop: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginBottom: Spacing.four,
  },
  cardHeader: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.text,
    marginBottom: Spacing.three,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
  },
  infoCol: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 11,
    color: Colors.light.textSecondary,
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.light.text,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.light.border,
    marginVertical: 8,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    padding: Spacing.three,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  signOutText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.light.error,
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F3E8FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    maxWidth: '100%',
  },
  locationPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: BrandColors.primary,
    flexShrink: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.three,
  },
  editLocationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.md,
  },
  editLocationBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  addressSubtext: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 2,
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
    maxWidth: 480,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  modalSubtitle: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 4,
    marginBottom: Spacing.three,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
    marginBottom: 6,
  },
  inputGroup: {
    marginBottom: Spacing.two,
  },
  locationFieldsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.two,
    width: '100%',
  },
  locationCol: {
    flex: 1,
    minWidth: 0,
  },
  modalInput: {
    backgroundColor: Colors.light.background,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 10,
    height: 44,
    fontSize: 14,
    color: Colors.light.text,
    borderWidth: 1,
    borderColor: Colors.light.border,
    width: '100%',
  },
  modalActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: Spacing.three,
  },
  modalCancelButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  modalSubmitButton: {
    flex: 2,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: BrandColors.primary,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
  },
  modalSubmitText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  certCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.light.border,
    padding: Spacing.three,
    marginBottom: Spacing.four,
  },
  certCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: Spacing.three,
  },
  certCardIconBox: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  certCardTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: Colors.light.text,
  },
  certCardSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  certButtonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  certActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: BrandColors.primary,
    backgroundColor: BrandColors.primarySoft,
  },
  certActionBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  viewCertBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: BorderRadius.md,
    backgroundColor: BrandColors.primary,
  },
  viewCertBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  certPreviewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  certPreviewCard: {
    width: '100%',
    maxWidth: 500,
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.three,
  },
  certPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.two,
  },
  certPreviewTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.text,
  },
  certPreviewImageBox: {
    width: '100%',
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.surfaceSubtle,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  certPreviewLoadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.light.surfaceSubtle,
  },
  certPreviewErrorBox: {
    padding: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  certPreviewErrorText: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.light.textSecondary,
    textAlign: 'center',
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  modalChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: Spacing.two,
  },
  modalChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.surfaceSubtle,
  },
  modalChipActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  modalChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.text,
  },
  modalChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    marginBottom: 6,
  },
  switchSubLabel: {
    fontSize: 11.5,
    color: Colors.light.textSecondary,
  },
});
