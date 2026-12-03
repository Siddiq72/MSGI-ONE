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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Eye, EyeOff } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { InstitutionalAuthHeader } from '@/components/auth/InstitutionalAuthHeader';
import { isValidEmail } from '@/utils/validation';

type FocusedField = 'firstName' | 'lastName' | 'email' | 'password' | 'confirmPassword' | null;

export default function SignUpScreen() {
  const router = useRouter();
  const { refreshProfile } = useAuth();
  const params = useLocalSearchParams<{ email?: string | string[] }>();
  const initialEmail = Array.isArray(params.email) ? params.email[0] : params.email ?? '';

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<FocusedField>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSignInPrompt, setShowSignInPrompt] = useState(false);
  const [loading, setLoading] = useState(false);

  const lastNameRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const emailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const confirmPasswordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (initialEmail && !email) {
      setEmail(initialEmail);
    }
  }, [initialEmail, email]);

  const clearError = () => {
    if (errorMessage) setErrorMessage(null);
    if (showSignInPrompt) setShowSignInPrompt(false);
  };

  const handleSignUp = async () => {
    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedFirst) {
      setErrorMessage('Please enter your first name.');
      return;
    }

    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    try {
      setLoading(true);
      setErrorMessage(null);
      setShowSignInPrompt(false);

      const fullName = `${trimmedFirst} ${trimmedLast}`.trim();

      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            first_name: trimmedFirst,
            last_name: trimmedLast,
            full_name: fullName,
          },
        },
      });

      if (error) {
        const lowerMsg = error.message.toLowerCase();
        if (
          lowerMsg.includes('already registered') ||
          lowerMsg.includes('already exists') ||
          lowerMsg.includes('user already')
        ) {
          setErrorMessage('An account with this email is already registered.');
          setShowSignInPrompt(true);
        } else {
          setErrorMessage(error.message);
        }
        return;
      }

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setErrorMessage('An account with this email already exists.');
        setShowSignInPrompt(true);
        return;
      }

      let activeSession = data.session;

      if (!activeSession) {
        const { data: signInData, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: trimmedEmail,
            password,
          });

        if (signInError) {
          setErrorMessage(signInError.message);
          setShowSignInPrompt(true);
          return;
        }

        activeSession = signInData.session;
      }

      if (activeSession) {
        await refreshProfile().catch(() => {});
      }

      router.replace('/(auth)/role-details');
    } catch (err: any) {
      setErrorMessage(err?.message || 'An unexpected error occurred during sign up.');
    } finally {
      setLoading(false);
    }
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
        >
          <View style={styles.innerContainer}>
            {/* Top Institutional Header */}
            <InstitutionalAuthHeader logoSize={125} titleFontSize={19} />

            {/* Section Heading */}
            <Text style={styles.sectionHeading}>Sign Up</Text>

            {/* Row 1: First Name* & Last Name */}
            <View style={styles.nameRow}>
              <View style={styles.nameColumn}>
                <Text
                  style={[
                    styles.floatingLabel,
                    focusedField === 'firstName' && styles.floatingLabelFocused,
                  ]}
                >
                  First Name*
                </Text>
                <TextInput
                  style={[
                    styles.underlineInput,
                    focusedField === 'firstName' && styles.underlineInputFocused,
                  ]}
                  value={firstName}
                  onChangeText={(text) => {
                    setFirstName(text);
                    clearError();
                  }}
                  onFocus={() => setFocusedField('firstName')}
                  onBlur={() => setFocusedField(null)}
                  autoCapitalize="words"
                  returnKeyType="next"
                  onSubmitEditing={() => lastNameRef.current?.focus()}
                  editable={!loading}
                />
              </View>

              <View style={styles.nameColumn}>
                <TextInput
                  ref={lastNameRef}
                  style={[
                    styles.underlineInput,
                    focusedField === 'lastName' && styles.underlineInputFocused,
                  ]}
                  placeholder="Last Name"
                  placeholderTextColor="#64748B"
                  value={lastName}
                  onChangeText={(text) => {
                    setLastName(text);
                    clearError();
                  }}
                  onFocus={() => setFocusedField('lastName')}
                  onBlur={() => setFocusedField(null)}
                  autoCapitalize="words"
                  returnKeyType="next"
                  onSubmitEditing={() => emailRef.current?.focus()}
                  editable={!loading}
                />
              </View>
            </View>

            {/* Row 2: E-mail* */}
            <View style={styles.emailRow}>
              <Text
                style={[
                  styles.floatingLabel,
                  focusedField === 'email' && styles.floatingLabelFocused,
                ]}
              >
                E-mail*
              </Text>
              <TextInput
                ref={emailRef}
                style={[
                  styles.underlineInput,
                  focusedField === 'email' && styles.underlineInputFocused,
                ]}
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  clearError();
                }}
                onFocus={() => setFocusedField('email')}
                onBlur={() => setFocusedField(null)}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                editable={!loading}
              />
            </View>

            {/* Row 3: Password* */}
            <View
              style={[
                styles.passwordRow,
                focusedField === 'password' && styles.underlineInputFocused,
              ]}
            >
              <TextInput
                ref={passwordRef}
                style={styles.passwordInput}
                placeholder="Password* (minimum 8 characters)"
                placeholderTextColor="#64748B"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  clearError();
                }}
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField(null)}
                onSubmitEditing={() => confirmPasswordRef.current?.focus()}
                editable={!loading}
              />
              <TouchableOpacity
                onPress={() => setShowPassword((prev) => !prev)}
                style={styles.eyeButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <EyeOff size={19} color="#64748B" />
                ) : (
                  <Eye size={19} color="#64748B" />
                )}
              </TouchableOpacity>
            </View>

            {/* Row 4: Re-type password */}
            <View
              style={[
                styles.passwordRow,
                focusedField === 'confirmPassword' && styles.underlineInputFocused,
              ]}
            >
              <TextInput
                ref={confirmPasswordRef}
                style={styles.passwordInput}
                placeholder="Re-type password"
                placeholderTextColor="#64748B"
                secureTextEntry={!showConfirmPassword}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                value={confirmPassword}
                onChangeText={(text) => {
                  setConfirmPassword(text);
                  clearError();
                }}
                onFocus={() => setFocusedField('confirmPassword')}
                onBlur={() => setFocusedField(null)}
                onSubmitEditing={handleSignUp}
                editable={!loading}
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPassword((prev) => !prev)}
                style={styles.eyeButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityLabel={
                  showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                }
              >
                {showConfirmPassword ? (
                  <EyeOff size={19} color="#64748B" />
                ) : (
                  <Eye size={19} color="#64748B" />
                )}
              </TouchableOpacity>
            </View>

            {errorMessage ? (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>{errorMessage}</Text>
                {showSignInPrompt ? (
                  <TouchableOpacity
                    onPress={() => router.replace('/(auth)/login')}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.signInRedirectLink}>Sign in with your password →</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            {/* Bottom Action Bar */}
            <View style={styles.actionBar}>
              <TouchableOpacity
                onPress={() => router.back()}
                disabled={loading}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Back"
              >
                <Text style={styles.backText}>BACK</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.signUpButton, loading && styles.buttonDisabled]}
                onPress={handleSignUp}
                disabled={loading}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Sign Up"
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.signUpButtonText}>SIGN UP</Text>
                )}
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
  sectionHeading: {
    color: '#1E293B',
    fontSize: 24,
    fontWeight: '600',
    marginTop: 24,
    marginBottom: 20,
  },
  nameRow: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'flex-end',
  },
  nameColumn: {
    flex: 1,
  },
  emailRow: {
    marginTop: 18,
  },
  floatingLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
    marginBottom: 2,
  },
  floatingLabelFocused: {
    color: '#9A7228',
  },
  underlineInput: {
    borderBottomWidth: 1.5,
    borderBottomColor: '#CBD5E1',
    fontSize: 15.5,
    color: '#0F172A',
    paddingVertical: 8,
    paddingHorizontal: 0,
    minHeight: 40,
  },
  underlineInputFocused: {
    borderBottomColor: '#B68B38',
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: '#CBD5E1',
    marginTop: 20,
    minHeight: 42,
  },
  passwordInput: {
    flex: 1,
    fontSize: 15.5,
    color: '#0F172A',
    paddingVertical: 8,
    paddingRight: 10,
  },
  eyeButton: {
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorContainer: {
    marginTop: 16,
    gap: 6,
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '500',
  },
  signInRedirectLink: {
    color: '#081B3E',
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  actionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 36,
  },
  backText: {
    color: '#081B3E',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  signUpButton: {
    backgroundColor: '#081B3E',
    borderWidth: 1,
    borderColor: '#B68B38',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 4,
    minWidth: 108,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  signUpButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
});
