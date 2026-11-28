import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  User,
  ShieldAlert,
  Building2,
  Calendar,
  LogOut,
  ChevronRight,
  ShieldCheck,
  Briefcase,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';

export default function ProfileScreen() {
  const { profile, user, signOut } = useAuth();

  const handleAdminConsole = () => {
    Alert.alert(
      'MSGI Institutional Admin Console',
      'Wave 1 Admin Gate is active. Full administrative review dashboard and alumni verification approval tooling will open in Wave 2.'
    );
  };

  const roleDisplay = profile?.role
    ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1)
    : 'Member';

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
});
