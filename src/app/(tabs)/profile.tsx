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
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import { parseAddressLocation, formatLocationString } from '@/utils/locationParser';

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

  const handleOpenEditLocation = () => {
    setEditAddress(profile?.address || '');
    setEditDistrict(profile?.district || '');
    setEditState(profile?.state || '');
    setEditCountry(profile?.country || '');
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
      const finalDistrict = (editDistrict.trim() || parsed.district).toLowerCase();
      const finalState = (editState.trim() || parsed.state).toLowerCase();
      const finalCountry = (editCountry.trim() || parsed.country).toLowerCase();

      const { error } = await supabase
        .from('profiles')
        .update({
          address: editAddress.trim().toLowerCase(),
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

  const handleAdminConsole = () => {
    router.push('/admin');
  };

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
            <View style={styles.locationPill}>
              <MapPin size={12} color={BrandColors.primary} />
              <Text style={styles.locationPillText}>{locationBadge}</Text>
            </View>
          </View>
        </View>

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
              <Text style={styles.infoLabel}>District & State</Text>
              <Text style={styles.infoValue}>
                {profile?.district || 'Chennai'}, {profile?.state || 'Tamil Nadu'}
              </Text>
              {profile?.address && (
                <Text style={styles.addressSubtext}>{profile.address}</Text>
              )}
            </View>
          </View>
        </View>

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
    gap: 8,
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
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  locationPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: BrandColors.primary,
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
  buttonDisabled: {
    opacity: 0.65,
  },
});
