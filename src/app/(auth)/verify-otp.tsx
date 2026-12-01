import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { InstitutionalAuthHeader } from '@/components/auth/InstitutionalAuthHeader';

const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 30;

export default function VerifyOtpScreen() {
  const router = useRouter();
  const { refreshProfile } = useAuth();
  const params = useLocalSearchParams<{
    email?: string | string[];
    firstName?: string | string[];
    lastName?: string | string[];
  }>();

  const rawEmail = Array.isArray(params.email) ? params.email[0] : params.email ?? '';
  const email = rawEmail.trim().toLowerCase();

  const [otp, setOtp] = useState('');
  const [focused, setFocused] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const otpInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleOtpChange = (text: string) => {
    const digitsOnly = text.replace(/[^0-9]/g, '').slice(0, OTP_LENGTH);
    setOtp(digitsOnly);
    if (errorMessage) setErrorMessage(null);
  };

  const handleVerifyOtp = async () => {
    if (!email) {
      setErrorMessage('Missing email address. Please go back and sign up again.');
      return;
    }

    const token = otp.trim();
    if (token.length !== OTP_LENGTH) {
      setErrorMessage('Please enter the complete 6-digit OTP.');
      return;
    }

    try {
      setVerifying(true);
      setErrorMessage(null);
      setStatusMessage(null);

      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token,
        type: 'signup',
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      if (data.session) {
        await refreshProfile().catch(() => {});
      }

      router.replace('/(tabs)');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to verify OTP. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    if (!email || cooldown > 0 || resending || verifying) return;

    try {
      setResending(true);
      setErrorMessage(null);
      setStatusMessage(null);

      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setCooldown(RESEND_COOLDOWN_SECONDS);
      setStatusMessage('A new 6-digit OTP has been sent to your email.');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not resend OTP. Please try again.');
    } finally {
      setResending(false);
    }
  };

  const otpDigits = Array.from({ length: OTP_LENGTH }, (_, idx) => otp[idx] || '');
  const isBusy = verifying || resending;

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
        >
          <View style={styles.innerContainer}>
            {/* Top Institutional Header */}
            <InstitutionalAuthHeader logoSize={125} titleFontSize={19} />

            {/* Title & Subtitle */}
            <Text style={styles.title}>Verify Your Email</Text>
            <Text style={styles.subtitle}>
              Enter the 6-digit OTP sent to{' '}
              <Text style={styles.emailHighlight}>{email || 'your email'}</Text>
            </Text>

            {/* 6-Digit Numeric OTP Input */}
            <Pressable
              style={styles.otpContainer}
              onPress={() => otpInputRef.current?.focus()}
              accessible={false}
            >
              <View style={styles.otpBoxesRow} pointerEvents="none">
                {otpDigits.map((digit, index) => {
                  const isActive =
                    focused &&
                    (index === otp.length ||
                      (otp.length === OTP_LENGTH && index === OTP_LENGTH - 1));
                  const isFilled = digit.length > 0;

                  return (
                    <View
                      key={index}
                      style={[
                        styles.otpBox,
                        isFilled && styles.otpBoxFilled,
                        isActive && styles.otpBoxActive,
                      ]}
                    >
                      <Text style={styles.otpDigit}>{digit}</Text>
                    </View>
                  );
                })}
              </View>

              <TextInput
                ref={otpInputRef}
                style={styles.hiddenOtpInput}
                value={otp}
                onChangeText={handleOtpChange}
                keyboardType="number-pad"
                maxLength={OTP_LENGTH}
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                autoFocus={true}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onSubmitEditing={handleVerifyOtp}
                editable={!verifying}
                caretHidden={true}
                accessibilityLabel="6-digit OTP input"
              />
            </Pressable>

            {errorMessage ? (
              <Text style={styles.errorText}>{errorMessage}</Text>
            ) : null}

            {statusMessage ? (
              <Text style={styles.statusText}>{statusMessage}</Text>
            ) : null}

            {/* Verify & Continue Button */}
            <TouchableOpacity
              style={[styles.verifyButton, isBusy && styles.buttonDisabled]}
              onPress={handleVerifyOtp}
              disabled={isBusy}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Verify and Continue"
            >
              {verifying ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.verifyButtonText}>VERIFY & CONTINUE</Text>
              )}
            </TouchableOpacity>

            {/* Resend OTP + Back */}
            <View style={styles.footerActions}>
              <TouchableOpacity
                onPress={handleResendOtp}
                disabled={cooldown > 0 || isBusy}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Resend OTP"
              >
                {resending ? (
                  <ActivityIndicator color="#081B3E" size="small" />
                ) : (
                  <Text
                    style={[
                      styles.resendText,
                      cooldown > 0 && styles.resendTextDisabled,
                    ]}
                  >
                    {cooldown > 0 ? `Resend OTP (${cooldown}s)` : 'Resend OTP'}
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.back()}
                disabled={verifying}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Back"
              >
                <Text style={styles.backText}>BACK</Text>
              </TouchableOpacity>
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
    paddingTop: 24,
    paddingBottom: 32,
    justifyContent: 'center',
  },
  innerContainer: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  title: {
    color: '#081B3E',
    fontSize: 24,
    fontWeight: '700',
    marginTop: 28,
    marginBottom: 8,
  },
  subtitle: {
    color: '#475569',
    fontSize: 14.5,
    lineHeight: 21,
    marginBottom: 28,
  },
  emailHighlight: {
    color: '#081B3E',
    fontWeight: '600',
  },
  otpContainer: {
    position: 'relative',
    width: '100%',
    marginBottom: 16,
  },
  otpBoxesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  otpBox: {
    flex: 1,
    height: 54,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpBoxFilled: {
    borderColor: '#081B3E',
  },
  otpBoxActive: {
    borderColor: '#B68B38',
    borderWidth: 2,
  },
  otpDigit: {
    fontSize: 22,
    fontWeight: '700',
    color: '#081B3E',
  },
  hiddenOtpInput: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.01,
    fontSize: 22,
    color: 'transparent',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 12,
  },
  statusText: {
    color: '#15803D',
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 12,
  },
  verifyButton: {
    backgroundColor: '#081B3E',
    borderWidth: 1.5,
    borderColor: '#B68B38',
    borderRadius: 6,
    paddingVertical: 14,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    minHeight: 50,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  verifyButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  footerActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 24,
  },
  resendText: {
    color: '#9A7228',
    fontSize: 14,
    fontWeight: '700',
  },
  resendTextDisabled: {
    color: '#94A3B8',
    fontWeight: '600',
  },
  backText: {
    color: '#081B3E',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
});
