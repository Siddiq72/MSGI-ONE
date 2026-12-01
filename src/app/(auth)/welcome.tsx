import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, useRouter } from 'expo-router';
import { SendHorizontal } from 'lucide-react-native';
import { InstitutionalAuthHeader } from '@/components/auth/InstitutionalAuthHeader';
import { isValidEmail } from '@/utils/validation';

export default function WelcomeScreen() {
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [emailFocused, setEmailFocused] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  const handleEmailContinue = () => {
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail) {
      setEmailError('Please enter your email address.');
      return;
    }

    if (!isValidEmail(trimmedEmail)) {
      setEmailError('Please enter a valid email address.');
      return;
    }

    setEmailError(null);
    router.push({
      pathname: '/(auth)/signup',
      params: { email: trimmedEmail },
    });
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={styles.innerContainer}>
            {/* Top Institutional Header */}
            <InstitutionalAuthHeader logoSize={145} titleFontSize={19} />

            {/* Heading */}
            <Text style={styles.heading}>
              Enter your email to get started
            </Text>

            {/* Inline Email Input + Send Arrow */}
            <View
              style={[
                styles.emailRow,
                emailFocused && styles.emailRowFocused,
                emailError ? styles.emailRowError : null,
              ]}
            >
              <TextInput
                style={styles.emailInput}
                placeholder="Enter your Email..."
                placeholderTextColor="#94A3B8"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (emailError) setEmailError(null);
                }}
                onFocus={() => setEmailFocused(true)}
                onBlur={() => setEmailFocused(false)}
                onSubmitEditing={handleEmailContinue}
              />
              <TouchableOpacity
                style={styles.sendButton}
                onPress={handleEmailContinue}
                activeOpacity={0.75}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Continue with email"
              >
                <SendHorizontal
                  size={22}
                  color={emailFocused ? '#081B3E' : '#9A7228'}
                  strokeWidth={2.2}
                />
              </TouchableOpacity>
            </View>

            {emailError ? (
              <Text style={styles.errorText}>{emailError}</Text>
            ) : null}

            {/* Existing Password Users Sign In Link */}
            <View style={styles.signInRow}>
              <Text style={styles.signInPrompt}>Already have an account? </Text>
              <Link href="/(auth)/login" asChild>
                <TouchableOpacity activeOpacity={0.7}>
                  <Text style={styles.signInLink}>Sign In</Text>
                </TouchableOpacity>
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FAFAFC',
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 26,
    paddingTop: 28,
    paddingBottom: 32,
    justifyContent: 'center',
  },
  innerContainer: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  heading: {
    color: '#1E293B',
    fontSize: 20,
    fontWeight: '600',
    lineHeight: 27,
    marginTop: 32,
    marginBottom: 18,
  },
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: '#CBD5E1',
    paddingBottom: 6,
  },
  emailRowFocused: {
    borderBottomColor: '#081B3E',
  },
  emailRowError: {
    borderBottomColor: '#B91C1C',
  },
  emailInput: {
    flex: 1,
    fontSize: 16,
    color: '#0F172A',
    paddingVertical: 8,
    paddingRight: 10,
  },
  sendButton: {
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 8,
  },
  signInRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
  },
  signInPrompt: {
    color: '#64748B',
    fontSize: 13.5,
  },
  signInLink: {
    color: '#081B3E',
    fontSize: 13.5,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
