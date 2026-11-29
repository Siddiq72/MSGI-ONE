import React from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        bounces={false}
        showsVerticalScrollIndicator={false}
      >
        {/* SECTION 1 — Institutional Crest & Welcome Hero (Top, Centered) */}
        <View style={styles.heroSection}>
          {/* Centered MSGI Emblem */}
          <Image
            source={require('../../../assets/msgi-logo.jpg')}
            style={styles.emblem}
            resizeMode="contain"
          />

          {/* Institutional Title & Subtitles */}
          <Text style={styles.institutionTitle}>
            Meenakshi Sundararajan Group of Institutions
          </Text>
          <Text style={styles.institutionSubtitle1}>
            Managed by IIET Society | Kodambakkam, Chennai
          </Text>
          <Text style={styles.institutionSubtitle2}>
            75+ Years of Educational Excellence • Official Alumni Network
          </Text>

          {/* Thin Centered Gold Accent Bar */}
          <View style={styles.goldDivider} />

          {/* Eyebrow Pill */}
          <View style={styles.eyebrowBadge}>
            <Text style={styles.eyebrowBadgeText}>WELCOME TO MSGI ONE</Text>
          </View>

          {/* Greeting Headline */}
          <Text style={styles.greetingHeadline}>
            Welcome & Greetings, MSGI Family!
          </Text>

          {/* Concise Subtext */}
          <Text style={styles.greetingSubtext}>
            Connect with students, alumni, and faculty—explore mentorship, career opportunities, and campus updates in one unified hub.
          </Text>
        </View>

        {/* SECTION 2 — Merged "OUR LEGACY" Editorial Card (Matching Navy & Gold Theme) */}
        <View style={styles.legacyCard}>
          {/* Eyebrow Row */}
          <View style={styles.legacyEyebrowRow}>
            <View style={styles.legacyGoldBar} />
            <Text style={styles.legacyEyebrowText}>OUR LEGACY</Text>
          </View>

          {/* Two-Tone Headline */}
          <Text style={styles.legacyHeadlineLine1}>
            75 Years of Educational Legacy.
          </Text>
          <Text style={styles.legacyHeadlineLine2}>
            25 Years of Engineering Excellence.
          </Text>

          {/* Sub-headline */}
          <Text style={styles.legacySubheadline}>
            A legacy that shaped generations. An ecosystem designed for the future.
          </Text>

          {/* Body Copy */}
          <Text style={styles.legacyBody}>
            Set across 15 acres in the heart of the city, MSGI brings learning, innovation and opportunity together.
          </Text>
        </View>

        {/* SECTION 3 — Final "Get Started" CTA Button (At the Very Bottom) */}
        <TouchableOpacity
          style={styles.ctaButton}
          activeOpacity={0.85}
          onPress={() => router.push('/(auth)/login')}
        >
          <Text style={styles.ctaButtonText}>Get Started</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FAFAFC',
  },
  container: {
    flex: 1,
    backgroundColor: '#FAFAFC',
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: '#FAFAFC',
    paddingHorizontal: 24,
    paddingTop: 16,
  },

  /* SECTION 1 — Hero Section */
  heroSection: {
    alignItems: 'center',
  },
  emblem: {
    width: 165,
    height: 165,
    marginBottom: 16,
  },
  institutionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#081B3E',
    textAlign: 'center',
    lineHeight: 25,
    letterSpacing: -0.2,
  },
  institutionSubtitle1: {
    fontSize: 13,
    fontWeight: '500',
    color: '#334155',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  institutionSubtitle2: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#9A7228',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  goldDivider: {
    width: 56,
    height: 2,
    backgroundColor: '#B68B38',
    marginVertical: 20,
    borderRadius: 1,
  },
  eyebrowBadge: {
    backgroundColor: 'rgba(182, 139, 56, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(182, 139, 56, 0.35)',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 14,
  },
  eyebrowBadgeText: {
    color: '#081B3E',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  greetingHeadline: {
    color: '#081B3E',
    fontSize: 25,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 32,
    marginBottom: 12,
  },
  greetingSubtext: {
    color: '#475569',
    fontSize: 14.5,
    fontWeight: '400',
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 340,
  },

  /* SECTION 2 — "OUR LEGACY" Editorial Card */
  legacyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(182, 139, 56, 0.28)',
    marginTop: 28,
    shadowColor: '#081B3E',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  legacyEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  legacyGoldBar: {
    width: 24,
    height: 2,
    backgroundColor: '#B68B38',
    marginRight: 8,
    borderRadius: 1,
  },
  legacyEyebrowText: {
    color: '#9A7228',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  legacyHeadlineLine1: {
    color: '#081B3E',
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 29,
    letterSpacing: -0.3,
  },
  legacyHeadlineLine2: {
    color: '#9A7228',
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 29,
    letterSpacing: -0.3,
    marginTop: 2,
  },
  legacySubheadline: {
    color: '#1E293B',
    fontSize: 14.5,
    fontWeight: '600',
    lineHeight: 21,
    marginTop: 12,
  },
  legacyBody: {
    color: '#475569',
    fontSize: 13.5,
    fontWeight: '400',
    lineHeight: 20,
    marginTop: 8,
  },

  /* SECTION 3 — CTA Button */
  ctaButton: {
    backgroundColor: '#081B3E',
    borderWidth: 1.5,
    borderColor: '#B68B38',
    borderRadius: 999,
    paddingVertical: 16,
    paddingHorizontal: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
    shadowColor: '#081B3E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
    width: '100%',
  },
  ctaButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});
