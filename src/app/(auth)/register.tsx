import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Modal,
  FlatList,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  GraduationCap,
  Briefcase,
  User,
  Mail,
  Lock,
  Building2,
  Calendar,
  ChevronDown,
  Check,
  ArrowRight,
  Eye,
  EyeOff,
  MapPin,
} from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Department } from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import { parseAddressLocation } from '@/utils/locationParser';

const BATCH_YEARS = [2028, 2027, 2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014, 2013, 2012, 2011, 2010];
const STUDENT_CURRENT_YEARS = [
  { label: '1st Year', value: 1 },
  { label: '2nd Year', value: 2 },
  { label: '3rd Year', value: 3 },
  { label: '4th Year (Final)', value: 4 },
];

export default function RegisterScreen() {
  const router = useRouter();
  const { refreshProfile } = useAuth();
  const insets = useSafeAreaInsets();

  // Role: Student vs Alumni
  const [role, setRole] = useState<'student' | 'alumni'>('student');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Departments
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedDept, setSelectedDept] = useState<Department | null>(null);
  const [loadingDepts, setLoadingDepts] = useState(true);
  const [deptModalVisible, setDeptModalVisible] = useState(false);

  // Batch & Current Year
  const [batchYear, setBatchYear] = useState<number>(2025);
  const [batchModalVisible, setBatchModalVisible] = useState(false);
  const [currentYear, setCurrentYear] = useState<number>(2);

  // Structured Location Fields
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');
  const [country, setCountry] = useState('');

  // Handle address change with auto-parsing
  const handleAddressChange = (text: string) => {
    setAddress(text);
    if (text.trim().length > 3) {
      const parsed = parseAddressLocation(text);
      if (parsed.district) setDistrict(parsed.district);
      if (parsed.state) setStateName(parsed.state);
      if (parsed.country) setCountry(parsed.country);
    }
  };

  // Submit loading
  const [loading, setLoading] = useState(false);

  // Fetch departments dynamically from Supabase
  useEffect(() => {
    async function fetchDepartments() {
      try {
        setLoadingDepts(true);
        const { data, error } = await supabase
          .from('departments')
          .select('id, code, name')
          .order('name', { ascending: true });

        if (error) {
          console.error('Error fetching departments:', error.message);
        } else if (data && data.length > 0) {
          setDepartments(data as Department[]);
          setSelectedDept((data as Department[])[0]);
        }
      } catch (err) {
        console.error('Failed to load departments:', err);
      } finally {
        setLoadingDepts(false);
      }
    }
    fetchDepartments();
  }, []);

  const handleRegister = async () => {
    if (!fullName.trim() || !email.trim() || !password.trim()) {
      Alert.alert('Required Fields', 'Please fill in your name, email, and password.');
      return;
    }

    if (password.length < 6) {
      Alert.alert('Weak Password', 'Password must be at least 6 characters long.');
      return;
    }

    if (!selectedDept) {
      Alert.alert('Select Department', 'Please select your department.');
      return;
    }

    if (!address.trim()) {
      Alert.alert('Address Required', 'Please enter your residential or current location address.');
      return;
    }

    try {
      setLoading(true);

      const parsedLoc = parseAddressLocation(address);
      const finalDistrict = (district.trim() || parsedLoc.district || 'chennai').toLowerCase();
      const finalState = (stateName.trim() || parsedLoc.state || 'tamil nadu').toLowerCase();
      const finalCountry = (country.trim() || parsedLoc.country || 'india').toLowerCase();

      // 1. Sign up with auth.signUp and user_metadata
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            role: role,
            district: finalDistrict,
            state: finalState,
            country: finalCountry,
          },
        },
      });

      if (authError) {
        Alert.alert('Registration Failed', authError.message);
        return;
      }

      const userId = authData.user?.id;
      if (userId) {
        // 2. Immediately update the profile with department_id, batch_year, current_year, address, district, state, country
        const { error: profileError } = await supabase
          .from('profiles')
          .update({
            department_id: selectedDept.id,
            batch_year: batchYear,
            current_year: role === 'student' ? currentYear : null,
            verification_status: role === 'student' ? 'verified' : 'pending',
            address: address.trim().toLowerCase(),
            district: finalDistrict,
            state: finalState,
            country: finalCountry,
            city: finalDistrict,
            updated_at: new Date().toISOString(),
          })
          .eq('id', userId);

        if (profileError) {
          console.warn('Profile update warning:', profileError.message);
        } else {
          await refreshProfile().catch(() => {});
        }
      }

      if (authData.session) {
        // Automatically handled by Auth listener
      } else {
        Alert.alert(
          'Registration Successful',
          'Account created! You can now log in with your credentials.',
          [{ text: 'Sign In', onPress: () => router.replace('/(auth)/login') }]
        );
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'An unexpected error occurred during registration.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + Spacing.six },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.logoBadge}>
              <GraduationCap size={32} color={BrandColors.primary} strokeWidth={2.2} />
            </View>
            <Text style={styles.title}>Join MSGI One</Text>
            <Text style={styles.subtitle}>
              Student & Alumni Institutional Network
            </Text>
          </View>

          {/* Form Card */}
          <View style={styles.card}>
            {/* Role Selector Pills */}
            <Text style={styles.inputLabel}>I am registering as</Text>
            <View style={styles.roleContainer}>
              <TouchableOpacity
                style={[styles.rolePill, role === 'student' && styles.rolePillActive]}
                onPress={() => setRole('student')}
                activeOpacity={0.8}
              >
                <GraduationCap
                  size={18}
                  color={role === 'student' ? '#FFFFFF' : Colors.light.textSecondary}
                />
                <Text
                  style={[
                    styles.rolePillText,
                    role === 'student' && styles.rolePillTextActive,
                  ]}
                >
                  Student
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.rolePill, role === 'alumni' && styles.rolePillActive]}
                onPress={() => setRole('alumni')}
                activeOpacity={0.8}
              >
                <Briefcase
                  size={18}
                  color={role === 'alumni' ? '#FFFFFF' : Colors.light.textSecondary}
                />
                <Text
                  style={[
                    styles.rolePillText,
                    role === 'alumni' && styles.rolePillTextActive,
                  ]}
                >
                  Alumni
                </Text>
              </TouchableOpacity>
            </View>

            {/* Full Name */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Full Name</Text>
              <View style={styles.inputWrapper}>
                <User size={18} color={Colors.light.textSecondary} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Meenakshi S"
                  placeholderTextColor={Colors.light.textMuted}
                  value={fullName}
                  onChangeText={setFullName}
                />
              </View>
            </View>

            {/* Email */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Email Address</Text>
              <View style={styles.inputWrapper}>
                <Mail size={18} color={Colors.light.textSecondary} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="name@alumni.msgi.edu.in"
                  placeholderTextColor={Colors.light.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={email}
                  onChangeText={setEmail}
                />
              </View>
            </View>

            {/* Password */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Password</Text>
              <View style={styles.inputWrapper}>
                <Lock size={18} color={Colors.light.textSecondary} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="At least 6 characters"
                  placeholderTextColor={Colors.light.textMuted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  value={password}
                  onChangeText={setPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  {showPassword ? (
                    <EyeOff size={18} color={Colors.light.textSecondary} />
                  ) : (
                    <Eye size={18} color={Colors.light.textSecondary} />
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* Department Dropdown Trigger */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Department</Text>
              <TouchableOpacity
                style={styles.dropdownTrigger}
                onPress={() => setDeptModalVisible(true)}
                activeOpacity={0.8}
              >
                <Building2 size={18} color={BrandColors.primary} style={styles.inputIcon} />
                <Text style={styles.dropdownText} numberOfLines={1}>
                  {loadingDepts
                    ? 'Loading departments...'
                    : selectedDept
                    ? `${selectedDept.code} - ${selectedDept.name}`
                    : 'Select Department'}
                </Text>
                <ChevronDown size={18} color={Colors.light.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Batch Year Trigger */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                {role === 'student' ? 'Graduating Batch Year' : 'Pass-out Batch Year'}
              </Text>
              <TouchableOpacity
                style={styles.dropdownTrigger}
                onPress={() => setBatchModalVisible(true)}
                activeOpacity={0.8}
              >
                <Calendar size={18} color={BrandColors.primary} style={styles.inputIcon} />
                <Text style={styles.dropdownText}>{batchYear}</Text>
                <ChevronDown size={18} color={Colors.light.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Current Year (Student Only) */}
            {role === 'student' && (
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Current Academic Year</Text>
                <View style={styles.yearPillRow}>
                  {STUDENT_CURRENT_YEARS.map((item) => (
                    <TouchableOpacity
                      key={item.value}
                      style={[
                        styles.yearPill,
                        currentYear === item.value && styles.yearPillActive,
                      ]}
                      onPress={() => setCurrentYear(item.value)}
                    >
                      <Text
                        style={[
                          styles.yearPillText,
                          currentYear === item.value && styles.yearPillTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Address & Structured Location */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Residential / Current Address *</Text>
              <View style={[styles.inputWrapper, styles.addressInputWrapper]}>
                <MapPin size={18} color={BrandColors.primary} style={styles.addressIcon} />
                <TextInput
                  style={styles.addressInput}
                  placeholder="Street, Area, District (e.g. 14 Anna Nagar, Chennai)"
                  placeholderTextColor="#9CA3AF"
                  value={address}
                  onChangeText={handleAddressChange}
                  multiline={true}
                  textAlignVertical="top"
                />
              </View>
            </View>

            {/* Structured District, State, Country Fields */}
            <View style={styles.locationFieldsGrid}>
              <View style={[styles.inputGroup, styles.locationCol]}>
                <Text style={styles.inputLabel}>District *</Text>
                <TextInput
                  style={styles.locationInput}
                  placeholder="District"
                  placeholderTextColor="#9CA3AF"
                  value={district}
                  onChangeText={setDistrict}
                  autoCapitalize="words"
                />
              </View>
              <View style={[styles.inputGroup, styles.locationCol]}>
                <Text style={styles.inputLabel}>State</Text>
                <TextInput
                  style={styles.locationInput}
                  placeholder="State"
                  placeholderTextColor="#9CA3AF"
                  value={stateName}
                  onChangeText={setStateName}
                  autoCapitalize="words"
                />
              </View>
              <View style={[styles.inputGroup, styles.locationCol]}>
                <Text style={styles.inputLabel}>Country</Text>
                <TextInput
                  style={styles.locationInput}
                  placeholder="Country"
                  placeholderTextColor="#9CA3AF"
                  value={country}
                  onChangeText={setCountry}
                  autoCapitalize="words"
                />
              </View>
            </View>

            {/* Register Action Button */}
            <TouchableOpacity
              style={[styles.primaryButton, loading && styles.buttonDisabled]}
              onPress={handleRegister}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Text style={styles.primaryButtonText}>
                    {role === 'alumni' ? 'Register as Alumni' : 'Register as Student'}
                  </Text>
                  <ArrowRight size={18} color="#FFFFFF" strokeWidth={2.2} />
                </>
              )}
            </TouchableOpacity>

            {/* Sign In Link */}
            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Already registered?</Text>
              <Link href="/(auth)/login" asChild>
                <TouchableOpacity>
                  <Text style={styles.footerLink}>Sign In</Text>
                </TouchableOpacity>
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Department Selection Modal */}
      <Modal
        visible={deptModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setDeptModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setDeptModalVisible(false)}
        >
          <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Department</Text>
              <Text style={styles.modalSubtitle}>From MSGI Academic Registry</Text>
            </View>
            <FlatList
              data={departments}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const isSelected = selectedDept?.id === item.id;
                return (
                  <TouchableOpacity
                    style={[styles.modalItem, isSelected && styles.modalItemSelected]}
                    onPress={() => {
                      setSelectedDept(item);
                      setDeptModalVisible(false);
                    }}
                  >
                    <View style={styles.deptCodeBadge}>
                      <Text style={styles.deptCodeText}>{item.code}</Text>
                    </View>
                    <Text
                      style={[
                        styles.modalItemText,
                        isSelected && styles.modalItemTextSelected,
                      ]}
                    >
                      {item.name}
                    </Text>
                    {isSelected && <Check size={18} color={BrandColors.primary} />}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Batch Year Selection Modal */}
      <Modal
        visible={batchModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setBatchModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setBatchModalVisible(false)}
        >
          <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Batch Year</Text>
            </View>
            <FlatList
              data={BATCH_YEARS}
              keyExtractor={(item) => item.toString()}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const isSelected = batchYear === item;
                return (
                  <TouchableOpacity
                    style={[styles.modalItem, isSelected && styles.modalItemSelected]}
                    onPress={() => {
                      setBatchYear(item);
                      setBatchModalVisible(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.modalItemText,
                        isSelected && styles.modalItemTextSelected,
                      ]}
                    >
                      Class of {item}
                    </Text>
                    {isSelected && <Check size={18} color={BrandColors.primary} />}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: 80,
    justifyContent: 'center',
    maxWidth: 540,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: Spacing.three,
  },
  logoBadge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
    borderWidth: 1.5,
    borderColor: '#E9C4D7',
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: BrandColors.primary,
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  roleContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: Spacing.three,
    marginTop: 2,
  },
  rolePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.surfaceSubtle,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
  },
  rolePillActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  rolePillText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.textSecondary,
  },
  rolePillTextActive: {
    color: '#FFFFFF',
  },
  inputGroup: {
    marginBottom: Spacing.three,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.background,
    paddingHorizontal: Spacing.three,
    height: 48,
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.background,
    paddingHorizontal: Spacing.three,
    height: 48,
  },
  dropdownText: {
    flex: 1,
    fontSize: 14,
    color: Colors.light.text,
    fontWeight: '500',
  },
  deptCodeBadge: {
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginRight: 10,
  },
  deptCodeText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  inputIcon: {
    marginRight: Spacing.two,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: Colors.light.text,
    height: '100%',
  },
  eyeButton: {
    padding: 6,
  },
  yearPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  yearPill: {
    flex: 1,
    minWidth: '45%',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.surfaceSubtle,
    alignItems: 'center',
  },
  yearPillActive: {
    borderColor: BrandColors.primary,
    backgroundColor: BrandColors.primarySoft,
  },
  yearPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  yearPillTextActive: {
    color: BrandColors.primary,
    fontWeight: '700',
  },
  locationFieldsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.one,
    width: '100%',
  },
  locationCol: {
    flex: 1,
    minWidth: 0,
  },
  locationInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 10,
    height: 44,
    fontSize: 14,
    color: Colors.light.text,
    width: '100%',
  },
  addressInputWrapper: {
    alignItems: 'flex-start',
    paddingVertical: 10,
    minHeight: 52,
  },
  addressIcon: {
    marginRight: Spacing.two,
    marginTop: 2,
  },
  addressInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.light.text,
    minHeight: 44,
    lineHeight: 20,
    paddingTop: 0,
    paddingBottom: 0,
  },
  primaryButton: {
    flexDirection: 'row',
    backgroundColor: BrandColors.primary,
    height: 50,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: Spacing.three,
    shadowColor: BrandColors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: Spacing.four,
  },
  footerText: {
    fontSize: 14,
    color: Colors.light.textSecondary,
  },
  footerLink: {
    fontSize: 14,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    width: '100%',
    maxWidth: 440,
    maxHeight: '75%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 5,
  },
  modalHeader: {
    marginBottom: Spacing.three,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.light.text,
  },
  modalSubtitle: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  modalItemSelected: {
    backgroundColor: BrandColors.primarySoft,
  },
  modalItemText: {
    flex: 1,
    fontSize: 14,
    color: Colors.light.text,
    fontWeight: '500',
  },
  modalItemTextSelected: {
    color: BrandColors.primary,
    fontWeight: '700',
  },
});
