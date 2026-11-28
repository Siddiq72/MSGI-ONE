import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  GraduationCap,
  ShieldCheck,
  Building2,
  Users,
  Briefcase,
  MessageSquare,
  Sparkles,
  ArrowUpRight,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';

export default function HomeScreen() {
  const router = useRouter();
  const { profile, user } = useAuth();

  const isVerifiedAlumni =
    profile?.role === 'alumni' && profile?.verification_status === 'verified';
  const roleDisplay = profile?.role
    ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1)
    : 'Member';

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Polished Institutional Welcome Header */}
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.brandRow}>
              <View style={styles.brandBadge}>
                <GraduationCap size={22} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.institutionName}>MSGI ONE</Text>
                <Text style={styles.campusSubtitle}>Meenakshi Sundararajan</Text>
              </View>
            </View>
          </View>

          {/* User Welcome Card */}
          <View style={styles.userCard}>
            <View style={styles.userCardHeader}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {profile?.full_name ? profile.full_name.charAt(0).toUpperCase() : 'M'}
                </Text>
              </View>
              <View style={styles.userInfo}>
                <Text style={styles.greeting}>Welcome back,</Text>
                <Text style={styles.userName} numberOfLines={1}>
                  {profile?.full_name || user?.email?.split('@')[0] || 'Member'}
                </Text>
              </View>
            </View>

            {/* Badges Row */}
            <View style={styles.badgesRow}>
              {/* Role Badge */}
              <View
                style={[
                  styles.roleBadge,
                  profile?.role === 'admin'
                    ? styles.roleBadgeAdmin
                    : profile?.role === 'alumni'
                    ? styles.roleBadgeAlumni
                    : styles.roleBadgeStudent,
                ]}
              >
                <Text style={styles.roleBadgeText}>{roleDisplay}</Text>
              </View>

              {/* Verified Badge for verified alumni */}
              {isVerifiedAlumni && (
                <View style={styles.verifiedBadge}>
                  <ShieldCheck size={14} color="#FFFFFF" strokeWidth={2.5} />
                  <Text style={styles.verifiedBadgeText}>Verified Alumni</Text>
                </View>
              )}

              {/* Department Badge */}
              {profile?.departments?.code && (
                <View style={styles.departmentBadge}>
                  <Building2 size={13} color={BrandColors.primary} />
                  <Text style={styles.departmentBadgeText}>
                    {profile.departments.code}
                    {profile.batch_year ? ` '${String(profile.batch_year).slice(-2)}` : ''}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* Quick Navigation Cards */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Explore Network</Text>
          <View style={styles.grid}>
            {/* Mentors & Directory */}
            <TouchableOpacity
              style={styles.navCard}
              onPress={() => router.push('/(tabs)/network')}
              activeOpacity={0.85}
            >
              <View style={[styles.cardIconBox, { backgroundColor: '#EEF2FF' }]}>
                <Users size={22} color="#4F46E5" />
              </View>
              <View style={styles.cardContent}>
                <Text style={styles.cardTitle}>Directory & Mentors</Text>
                <Text style={styles.cardDescription}>
                  Connect with alumni across tech, civil, and core industries
                </Text>
              </View>
              <ArrowUpRight size={18} color={Colors.light.textMuted} />
            </TouchableOpacity>

            {/* Jobs & Events */}
            <TouchableOpacity
              style={styles.navCard}
              onPress={() => router.push('/(tabs)/opportunities')}
              activeOpacity={0.85}
            >
              <View style={[styles.cardIconBox, { backgroundColor: '#ECFDF5' }]}>
                <Briefcase size={22} color="#059669" />
              </View>
              <View style={styles.cardContent}>
                <Text style={styles.cardTitle}>Opportunities & Jobs</Text>
                <Text style={styles.cardDescription}>
                  Exclusive internships, full-time roles, and institutional referrals
                </Text>
              </View>
              <ArrowUpRight size={18} color={Colors.light.textMuted} />
            </TouchableOpacity>

            {/* Chat & Groups */}
            <TouchableOpacity
              style={styles.navCard}
              onPress={() => router.push('/(tabs)/messages')}
              activeOpacity={0.85}
            >
              <View style={[styles.cardIconBox, { backgroundColor: BrandColors.primarySoft }]}>
                <MessageSquare size={22} color={BrandColors.primary} />
              </View>
              <View style={styles.cardContent}>
                <Text style={styles.cardTitle}>Campus & Alumni Chat</Text>
                <Text style={styles.cardDescription}>
                  Department channels, mentorship 1-on-1s, and batch groups
                </Text>
              </View>
              <ArrowUpRight size={18} color={Colors.light.textMuted} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Institutional Bulletin */}
        <View style={styles.bulletinCard}>
          <View style={styles.bulletinHeader}>
            <Sparkles size={18} color={BrandColors.primary} />
            <Text style={styles.bulletinTitle}>Institutional Highlights</Text>
          </View>
          <Text style={styles.bulletinText}>
            Welcome to MSGI One Wave 1. The unified digital home connecting Meenakshi Sundararajan
            Engineering College and Group institutions with distinguished alumni globally.
          </Text>
        </View>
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
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    marginBottom: Spacing.four,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.three,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  institutionName: {
    fontSize: 18,
    fontWeight: '800',
    color: BrandColors.primary,
    letterSpacing: 0.8,
  },
  campusSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    color: Colors.light.textSecondary,
  },
  userCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  userCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  userInfo: {
    flex: 1,
  },
  greeting: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    fontWeight: '500',
  },
  userName: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.light.text,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: Spacing.three,
  },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  roleBadgeStudent: {
    backgroundColor: '#EFF6FF',
  },
  roleBadgeAlumni: {
    backgroundColor: BrandColors.primarySoft,
  },
  roleBadgeAdmin: {
    backgroundColor: '#FEF3C7',
  },
  roleBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.light.verified,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  verifiedBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  departmentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.light.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.light.border,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  departmentBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: BrandColors.primary,
  },
  section: {
    marginBottom: Spacing.four,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.light.text,
    marginBottom: Spacing.three,
  },
  grid: {
    gap: 12,
  },
  navCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: Spacing.three,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  cardIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardContent: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.text,
  },
  cardDescription: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  bulletinCard: {
    backgroundColor: BrandColors.primarySoft,
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    borderWidth: 1,
    borderColor: '#E9C4D7',
  },
  bulletinHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  bulletinTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  bulletinText: {
    fontSize: 12,
    color: BrandColors.primaryDark,
    lineHeight: 18,
  },
});
