import React from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      bounces={false}
      showsVerticalScrollIndicator={false}
    >
      {/* 1. MERGED TOP HERO & WELCOME CARD (Unified Light Theme #FAFAFC) */}
      <View style={[styles.heroCard, { paddingTop: insets.top + 20 }]}>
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

        {/* Subtle Gold Accent Divider */}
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

        {/* Primary CTA Button */}
        <TouchableOpacity
          style={styles.ctaButton}
          activeOpacity={0.85}
          onPress={() => router.push('/(auth)/login')}
        >
          <Text style={styles.ctaButtonText}>Get Started</Text>
        </TouchableOpacity>
      </View>

      {/* 2. BOTTOM SECTION — "OUR LEGACY" Institutional Showcase (Light Cool Surface #F4F6F9) */}
      <View
        style={[
          styles.legacySection,
          { paddingBottom: Math.max(insets.bottom, 24) },
        ]}
      >
        <Text style={styles.legacyEyebrow}>OUR LEGACY</Text>

        <Text style={styles.legacyHeadlineNavy}>
          75 Years of Educational Legacy.{'\n'}
          <Text style={styles.legacyHeadlineCrimson}>
            25 Years of Engineering Excellence.
          </Text>
        </Text>

        <Text style={styles.legacySubheadline}>
          A legacy that shaped generations. An ecosystem designed for the future.
        </Text>

        <Text style={styles.legacyBody}>
          Set across 15 acres in the heart of the city, MSEC brings learning, innovation and opportunity together.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAFAFC',
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: '#F4F6F9',
  },

  /* 1. MERGED TOP HERO & WELCOME CARD */
  heroCard: {
    backgroundColor: '#FAFAFC',
    paddingHorizontal: 24,
    paddingBottom: 32,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    alignItems: 'center',
  },
  emblem: {
    width: 170,
    height: 170,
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
    marginBottom: 24,
  },
  ctaButton: {
    backgroundColor: '#081B3E',
    borderWidth: 1.5,
    borderColor: '#B68B38',
    borderRadius: 999,
    paddingVertical: 15,
    paddingHorizontal: 36,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#081B3E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
    width: '100%',
    maxWidth: 320,
  },
  ctaButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  /* 2. BOTTOM SECTION */
  legacySection: {
    backgroundColor: '#F4F6F9',
    paddingHorizontal: 22,
    paddingTop: 28,
  },
  legacyEyebrow: {
    color: '#C8102E',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  legacyHeadlineNavy: {
    color: '#112239',
    fontSize: 27,
    fontWeight: '800',
    lineHeight: 34,
    letterSpacing: -0.5,
  },
  legacyHeadlineCrimson: {
    color: '#C8102E',
  },
  legacySubheadline: {
    color: '#112239',
    fontSize: 17.5,
    fontWeight: '600',
    lineHeight: 24,
    marginTop: 10,
  },
  legacyBody: {
    color: '#4A5568',
    fontSize: 14.5,
    fontWeight: '400',
    lineHeight: 22,
    marginTop: 10,
  },
});
