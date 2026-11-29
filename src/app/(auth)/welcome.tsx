import React from 'react';
import {
  View,
  Text,
  Image,
  ImageBackground,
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
      {/* 1. TOP SECTION — College Header Banner (Dark Navy #112239) */}
      <View style={[styles.headerBanner, { paddingTop: Math.max(insets.top, 14) }]}>
        <View style={styles.headerRow}>
          {/* MSEC Logo */}
          <Image
            source={require('../../../assets/msec-logo.jpg')}
            style={styles.collegeLogo}
            resizeMode="contain"
          />

          {/* Institutional Typography */}
          <View style={styles.headerTextContainer}>
            <Text style={styles.collegeName}>
              Meenakshi Sundararajan Engineering College
            </Text>
            <Text style={styles.collegeMetaSubtitle}>
              (An Autonomous Institution) | Managed by IIET Society
            </Text>
            <Text style={styles.collegeMetaAffiliation}>
              Approved by AICTE, New Delhi | Affiliated to Anna University, Chennai
            </Text>
            <Text style={styles.collegeMetaResearch}>
              A Recognized Research Center by Anna University
            </Text>
          </View>
        </View>
      </View>

      {/* 2. MIDDLE SECTION — Campus Hero Banner + Welcome Greeting & "Get Started" CTA */}
      <ImageBackground
        source={require('../../../assets/msec-campus.png')}
        style={styles.heroBackground}
        resizeMode="cover"
      >
        {/* Dark translucent overlay: rgba(17, 34, 57, 0.58) */}
        <View style={styles.heroOverlay} />

        <View style={styles.heroContent}>
          {/* Eyebrow Pill */}
          <View style={styles.eyebrowBadge}>
            <Text style={styles.eyebrowBadgeText}>WELCOME TO MSGI ONE</Text>
          </View>

          {/* Greeting Headline */}
          <Text style={styles.greetingHeadline}>
            Welcome & Greetings, MSEC Family!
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
      </ImageBackground>

      {/* 3. BOTTOM SECTION — "OUR LEGACY" Institutional Showcase (Light Cool Surface #F4F6F9) */}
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
    backgroundColor: '#112239',
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: '#F4F6F9',
  },

  /* 1. TOP SECTION */
  headerBanner: {
    backgroundColor: '#112239',
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  collegeLogo: {
    width: 68,
    height: 68,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  headerTextContainer: {
    flex: 1,
    marginLeft: 14,
    justifyContent: 'center',
  },
  collegeName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  collegeMetaSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: '#D1D9E6',
    marginTop: 3,
    lineHeight: 16,
  },
  collegeMetaAffiliation: {
    fontSize: 12,
    fontWeight: '400',
    color: '#D1D9E6',
    marginTop: 2,
    lineHeight: 16,
  },
  collegeMetaResearch: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#E2E8F0',
    marginTop: 3,
    lineHeight: 17,
    letterSpacing: 0.15,
  },

  /* 2. MIDDLE SECTION */
  heroBackground: {
    width: '100%',
    minHeight: 380,
    justifyContent: 'center',
    position: 'relative',
  },
  heroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(17, 34, 57, 0.58)',
  },
  heroContent: {
    paddingHorizontal: 22,
    paddingVertical: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrowBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 16,
  },
  eyebrowBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  greetingHeadline: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 32,
    marginBottom: 12,
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  greetingSubtext: {
    color: '#F1F5F9',
    fontSize: 14.5,
    fontWeight: '400',
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 360,
    marginBottom: 24,
  },
  ctaButton: {
    backgroundColor: '#C8102E',
    paddingVertical: 14,
    paddingHorizontal: 42,
    borderRadius: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 5,
    elevation: 4,
  },
  ctaButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  /* 3. BOTTOM SECTION */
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
