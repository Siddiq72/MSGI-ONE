import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  FileText,
  GraduationCap,
  Hash,
  Home,
  Image as ImageIcon,
  LogOut,
  Mail,
  MapPin,
  ShieldAlert,
  Upload,
  User,
  UserCheck,
} from 'lucide-react-native';
import { InstitutionalAuthHeader } from '@/components/auth/InstitutionalAuthHeader';
import { BorderRadius, BrandColors, Colors, Spacing } from '@/constants/theme';
import {
  COMMON_SKILLS,
  INDUSTRY_DOMAINS,
  parseSkillsInput,
} from '@/constants/alumniDirectory';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Department } from '@/types/database';
import {
  PickedCertificateAsset,
  pickDegreeCertificateImage,
  pickDegreeCertificatePdf,
  uploadDegreeCertificate,
} from '@/utils/certificateUpload';
import { normalizeLocationField, parseAddressLocation } from '@/utils/locationParser';
import { isValidEmail } from '@/utils/validation';

type OnboardingRole = 'student' | 'alumni' | 'faculty';

interface RoleOption {
  value: OnboardingRole;
  label: string;
  description: string;
}

interface CourseOption {
  label: string;
  deptCode?: string;
}

const ROLE_OPTIONS: RoleOption[] = [
  {
    value: 'student',
    label: 'Current Student',
    description: 'Currently enrolled in an MSGI programme',
  },
  {
    value: 'alumni',
    label: 'Alumni (Past Student)',
    description: 'Graduated from an MSGI institution',
  },
  {
    value: 'faculty',
    label: 'Faculty',
    description: 'Teaching or academic faculty member at MSGI',
  },
];

const COURSE_OPTIONS: CourseOption[] = [
  { label: 'B.E. - Computer Science and Engineering', deptCode: 'CSE' },
  { label: 'B.Tech - Information Technology', deptCode: 'IT' },
  { label: 'B.E. - Electronics and Communication Engineering', deptCode: 'ECE' },
  { label: 'B.E. - Electrical and Electronics Engineering', deptCode: 'EEE' },
  { label: 'B.E. - Mechanical Engineering', deptCode: 'MECH' },
  { label: 'B.E. - Civil Engineering', deptCode: 'CIVIL' },
  { label: 'B.Tech - Artificial Intelligence and Data Science', deptCode: 'AIDS' },
  { label: 'M.E. / M.Tech' },
  { label: 'MBA / Postgraduate Programme' },
  { label: 'Other' },
];

const DESIGNATION_OPTIONS = [
  'Assistant Professor',
  'Associate Professor',
  'Professor',
  'HOD (Head of Department)',
  'Lecturer / Lab Instructor',
  'Other',
];

const CURRENT_YEAR = new Date().getFullYear();

const STUDENT_JOINING_YEARS = Array.from({ length: 12 }, (_, idx) => CURRENT_YEAR - idx);
const STUDENT_GRADUATION_YEARS = Array.from({ length: 10 }, (_, idx) => CURRENT_YEAR + 6 - idx);
const PAST_AND_CURRENT_YEARS = Array.from(
  { length: CURRENT_YEAR - 1975 + 1 },
  (_, idx) => CURRENT_YEAR - idx
);

type ActivePicker =
  | 'role'
  | 'course'
  | 'department'
  | 'designation'
  | 'joiningYear'
  | 'graduationYear'
  | null;

export default function RoleDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, profile, refreshProfile, signOut } = useAuth();

  const [selectedRole, setSelectedRole] = useState<OnboardingRole | null>(null);
  const [activePicker, setActivePicker] = useState<ActivePicker>(null);

  // Common institutional identity
  const [fullName, setFullName] = useState<string>('');
  const [collegeEmail, setCollegeEmail] = useState<string>('');

  // Departments from Supabase
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loadingDepts, setLoadingDepts] = useState(true);

  // Student & Alumni fields
  const [courseOption, setCourseOption] = useState<string>('');
  const [customCourse, setCustomCourse] = useState<string>('');
  const [enrollmentNumber, setEnrollmentNumber] = useState<string>('');
  const [selectedCert, setSelectedCert] = useState<PickedCertificateAsset | null>(null);

  // Faculty fields
  const [selectedDept, setSelectedDept] = useState<Department | null>(null);
  const [isCustomDept, setIsCustomDept] = useState<boolean>(false);
  const [customDeptName, setCustomDeptName] = useState<string>('');
  const [designationOption, setDesignationOption] = useState<string>('');
  const [customDesignation, setCustomDesignation] = useState<string>('');

  // Year fields
  const [joiningYear, setJoiningYear] = useState<number | null>(null);
  const [graduationYear, setGraduationYear] = useState<number | null>(null);

  // Common Address + Optional Hostel
  const [currentAddress, setCurrentAddress] = useState<string>('');
  const [hostel, setHostel] = useState<string>('');

  // Alumni Optional Career, Pathways & Location fields
  const [profession, setProfession] = useState<string>('');
  const [company, setCompany] = useState<string>('');
  const [industryDomain, setIndustryDomain] = useState<string>('');
  const [skillsText, setSkillsText] = useState<string>('');
  const [openToMentorship, setOpenToMentorship] = useState<boolean>(false);
  const [isEntrepreneur, setIsEntrepreneur] = useState<boolean>(false);
  const [startupName, setStartupName] = useState<string>('');
  const [higherStudies, setHigherStudies] = useState<string>('');
  const [alumniDistrict, setAlumniDistrict] = useState<string>('');
  const [alumniState, setAlumniState] = useState<string>('');
  const [alumniCountry, setAlumniCountry] = useState<string>('');

  const handleToggleAlumniSkillChip = (skill: string) => {
    const current = parseSkillsInput(skillsText);
    const exists = current.some((s) => s.toLowerCase() === skill.toLowerCase());
    const next = exists
      ? current.filter((s) => s.toLowerCase() !== skill.toLowerCase())
      : [...current, skill];
    setSkillsText(next.join(', '));
  };

  // Consent & Submit state
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Post-submit modal for unverified / pending Alumni
  const [showAlumniPendingModal, setShowAlumniPendingModal] = useState<boolean>(false);
  const [alumniPendingReason, setAlumniPendingReason] = useState<'blank' | 'mismatch'>('blank');
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [uploadingCertInModal, setUploadingCertInModal] = useState<boolean>(false);
  const [uploadedCertInfo, setUploadedCertInfo] = useState<{
    name: string;
    fileType: 'image' | 'pdf';
  } | null>(null);

  useEffect(() => {
    const initialFullName =
      profile?.full_name?.trim() ||
      (typeof user?.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name.trim()
        : '');
    if (initialFullName && !fullName) {
      setFullName(initialFullName);
    }

    const initialEmail = profile?.college_email?.trim() || user?.email?.trim() || '';
    if (initialEmail && !collegeEmail) {
      setCollegeEmail(initialEmail);
    }
  }, [user, profile, fullName, collegeEmail]);

  useEffect(() => {
    let mounted = true;
    async function loadDepartments() {
      try {
        setLoadingDepts(true);
        const { data, error } = await supabase
          .from('departments')
          .select('id, code, name')
          .order('name', { ascending: true });

        if (!error && data && mounted) {
          setDepartments(data as Department[]);
        }
      } catch (err) {
        console.error('Failed to fetch departments:', err);
      } finally {
        if (mounted) setLoadingDepts(false);
      }
    }
    loadDepartments();
    return () => {
      mounted = false;
    };
  }, []);

  const resolvedCourseDegree = useMemo(() => {
    if (courseOption === 'Other') return customCourse.trim();
    return courseOption.trim();
  }, [courseOption, customCourse]);

  const resolvedDepartmentName = useMemo(() => {
    if (isCustomDept) return customDeptName.trim();
    return selectedDept ? `${selectedDept.code} - ${selectedDept.name}` : '';
  }, [isCustomDept, customDeptName, selectedDept]);

  const resolvedDesignation = useMemo(() => {
    if (designationOption === 'Other') return customDesignation.trim();
    return designationOption.trim();
  }, [designationOption, customDesignation]);

  const selectedCourseMeta = useMemo(
    () => COURSE_OPTIONS.find((opt) => opt.label === courseOption),
    [courseOption]
  );

  const courseHasImplicitDept = Boolean(selectedCourseMeta?.deptCode);

  const yearRangeError = useMemo(() => {
    if (
      selectedRole === 'student' &&
      joiningYear !== null &&
      graduationYear !== null &&
      graduationYear < joiningYear
    ) {
      return 'Year of Graduation cannot be earlier than Year of Joining.';
    }
    return null;
  }, [selectedRole, joiningYear, graduationYear]);

  const isFormValid = useMemo(() => {
    if (
      !selectedRole ||
      !acceptedTerms ||
      !fullName.trim() ||
      !currentAddress.trim() ||
      yearRangeError
    ) {
      return false;
    }

    if (selectedRole === 'student') {
      return Boolean(
        resolvedCourseDegree &&
          (courseHasImplicitDept || selectedDept?.id) &&
          joiningYear !== null &&
          graduationYear !== null &&
          enrollmentNumber.trim()
      );
    }

    if (selectedRole === 'alumni') {
      return Boolean(
        resolvedCourseDegree &&
          (courseHasImplicitDept || selectedDept?.id) &&
          graduationYear !== null
      );
    }

    return Boolean(
      resolvedDepartmentName &&
        resolvedDesignation &&
        joiningYear !== null &&
        isValidEmail(collegeEmail.trim())
    );
  }, [
    selectedRole,
    acceptedTerms,
    fullName,
    currentAddress,
    yearRangeError,
    resolvedCourseDegree,
    courseHasImplicitDept,
    selectedDept,
    joiningYear,
    graduationYear,
    enrollmentNumber,
    resolvedDepartmentName,
    resolvedDesignation,
    collegeEmail,
  ]);

  const handleSelectRole = (role: OnboardingRole) => {
    setSelectedRole(role);
    setActivePicker(null);
    setErrorMessage(null);

    // Reset role-specific year selections cleanly when switching roles
    setJoiningYear(null);
    setGraduationYear(null);
    if (role !== 'alumni') {
      setSelectedCert(null);
    }
  };

  const resolveDepartmentId = (): string | null => {
    if (selectedRole === 'faculty') {
      return isCustomDept ? null : selectedDept?.id ?? null;
    }

    if (selectedCourseMeta?.deptCode) {
      const dept = departments.find((d) => d.code === selectedCourseMeta.deptCode);
      if (dept?.id) return dept.id;
    }

    return isCustomDept ? null : selectedDept?.id ?? null;
  };

  const handlePickCertificate = async (kind: 'image' | 'pdf') => {
    try {
      const asset =
        kind === 'image'
          ? await pickDegreeCertificateImage()
          : await pickDegreeCertificatePdf();
      if (asset) {
        setSelectedCert(asset);
        setErrorMessage(null);
      }
    } catch (err: any) {
      Alert.alert(
        'Certificate Selection Failed',
        err?.message || 'Unable to select your degree certificate.'
      );
    }
  };

  const handleUploadCertificateInModal = async (kind: 'image' | 'pdf') => {
    if (!pendingUserId || uploadingCertInModal) return;
    try {
      const asset =
        kind === 'image'
          ? await pickDegreeCertificateImage()
          : await pickDegreeCertificatePdf();
      if (!asset) return;

      setUploadingCertInModal(true);
      const uploaded = await uploadDegreeCertificate(pendingUserId, asset);

      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          degree_certificate_url: uploaded.storagePath,
          degree_certificate_type: uploaded.fileType,
          updated_at: new Date().toISOString(),
        })
        .eq('id', pendingUserId);

      if (updateError) {
        Alert.alert('Upload Failed', updateError.message);
        return;
      }

      setUploadedCertInfo({
        name: asset.name,
        fileType: uploaded.fileType,
      });
    } catch (err: any) {
      Alert.alert(
        'Upload Failed',
        err?.message || 'Unable to upload your degree certificate. Please try again.'
      );
    } finally {
      setUploadingCertInModal(false);
    }
  };

  const handleCompletePendingAlumni = async () => {
    setShowAlumniPendingModal(false);
    await refreshProfile();
    router.replace('/(tabs)');
  };

  const handleSubmit = async () => {
    if (!isFormValid || !selectedRole || submitting) return;

    try {
      setSubmitting(true);
      setErrorMessage(null);

      const activeUser = user ?? (await supabase.auth.getUser()).data.user;
      if (!activeUser) {
        setErrorMessage('Session expired. Please sign in again.');
        return;
      }

      const trimmedFullName = fullName.trim().replace(/\s+/g, ' ');
      const trimmedAddress = currentAddress.trim();
      const trimmedHostel = hostel.trim();
      const parsedLocation = parseAddressLocation(trimmedAddress);
      const departmentId = resolveDepartmentId();

      const normalizedJoiningYear =
        selectedRole === 'student' || selectedRole === 'faculty' ? joiningYear : null;
      const normalizedGraduationYear =
        selectedRole === 'student' || selectedRole === 'alumni' ? graduationYear : null;
      const normalizedEnrollmentNumber =
        selectedRole !== 'faculty' && enrollmentNumber.trim()
          ? enrollmentNumber.trim().toUpperCase()
          : null;
      const normalizedCollegeEmail =
        selectedRole === 'faculty' ? collegeEmail.trim().toLowerCase() : null;

      let verificationStatus: 'verified' | 'pending' = 'pending';
      let pendingReason: 'blank' | 'mismatch' = 'blank';

      if (selectedRole === 'student') {
        const { data: matched, error: rpcError } = await supabase.rpc(
          'verify_student_or_alumni_registry',
          {
            p_register_no: normalizedEnrollmentNumber,
            p_full_name: trimmedFullName,
            p_department_id: departmentId,
            p_graduation_year: normalizedGraduationYear,
            p_role: 'student',
          }
        );

        if (rpcError) {
          setErrorMessage(`Verification check failed: ${rpcError.message}`);
          return;
        }

        if (matched !== true) {
          const deniedMsg =
            'Your Register No., Full Name, Department, and Graduation Year did not match MSGI institutional student records. Access is denied until valid institutional details are provided.';
          setErrorMessage(deniedMsg);
          Alert.alert('Student Verification Failed', deniedMsg);
          return;
        }

        verificationStatus = 'verified';
      } else if (selectedRole === 'faculty') {
        const { data: matched, error: rpcError } = await supabase.rpc(
          'verify_faculty_registry',
          {
            p_college_email: normalizedCollegeEmail,
          }
        );

        if (rpcError) {
          setErrorMessage(`Faculty verification failed: ${rpcError.message}`);
          return;
        }

        if (matched !== true) {
          const deniedMsg =
            'Your College Email ID is not listed in the MSGI institutional faculty registry. Access is denied until an institutional faculty email is verified.';
          setErrorMessage(deniedMsg);
          Alert.alert('Faculty Verification Failed', deniedMsg);
          return;
        }

        verificationStatus = 'verified';
      } else if (selectedRole === 'alumni') {
        if (normalizedEnrollmentNumber && departmentId && normalizedGraduationYear) {
          const { data: matched, error: rpcError } = await supabase.rpc(
            'verify_student_or_alumni_registry',
            {
              p_register_no: normalizedEnrollmentNumber,
              p_full_name: trimmedFullName,
              p_department_id: departmentId,
              p_graduation_year: normalizedGraduationYear,
              p_role: 'alumni',
            }
          );

          if (!rpcError && matched === true) {
            verificationStatus = 'verified';
          } else {
            verificationStatus = 'pending';
            pendingReason = 'mismatch';
          }
        } else {
          verificationStatus = 'pending';
          pendingReason = normalizedEnrollmentNumber ? 'mismatch' : 'blank';
        }
      }

      let degreeCertificateUrl: string | null = null;
      let degreeCertificateType: 'image' | 'pdf' | null = null;

      if (selectedRole === 'alumni' && verificationStatus === 'pending' && selectedCert) {
        const uploaded = await uploadDegreeCertificate(activeUser.id, selectedCert);
        degreeCertificateUrl = uploaded.storagePath;
        degreeCertificateType = uploaded.fileType;
      }

      const computedCurrentYear =
        selectedRole === 'student' && joiningYear !== null
          ? Math.min(4, Math.max(1, CURRENT_YEAR - joiningYear + 1))
          : null;

      const batchYear = selectedRole === 'faculty' ? joiningYear : graduationYear;

      const normalizedDistrict = normalizeLocationField(
        selectedRole === 'alumni'
          ? alumniDistrict || parsedLocation.district
          : parsedLocation.district
      );
      const normalizedState = normalizeLocationField(
        selectedRole === 'alumni'
          ? alumniState || parsedLocation.state
          : parsedLocation.state
      );
      const normalizedCountry = normalizeLocationField(
        selectedRole === 'alumni'
          ? alumniCountry || parsedLocation.country
          : parsedLocation.country
      );

      const profileFields = {
        role: selectedRole,
        full_name: trimmedFullName,
        college_email: normalizedCollegeEmail,
        department_id: departmentId,
        degree_program: selectedRole !== 'faculty' ? resolvedCourseDegree : null,
        designation: selectedRole === 'faculty' ? resolvedDesignation : null,
        profession: selectedRole === 'alumni' ? profession.trim() || null : null,
        company: selectedRole === 'alumni' ? company.trim() || null : null,
        industry_domain: selectedRole === 'alumni' ? industryDomain.trim() || null : null,
        skills: selectedRole === 'alumni' ? parseSkillsInput(skillsText) : [],
        open_to_mentorship: selectedRole === 'alumni' ? openToMentorship : false,
        is_entrepreneur: selectedRole === 'alumni' ? isEntrepreneur : false,
        startup_name:
          selectedRole === 'alumni' && isEntrepreneur
            ? startupName.trim() || null
            : null,
        higher_studies: selectedRole === 'alumni' ? higherStudies.trim() || null : null,
        batch_year: batchYear,
        current_year: computedCurrentYear,
        joining_year: normalizedJoiningYear,
        graduation_year: normalizedGraduationYear,
        enrollment_number: normalizedEnrollmentNumber,
        degree_certificate_url: degreeCertificateUrl,
        degree_certificate_type: degreeCertificateType,
        address: trimmedAddress.toLowerCase(),
        current_address: trimmedAddress,
        hostel: trimmedHostel || null,
        district: normalizedDistrict,
        state: normalizedState,
        country: normalizedCountry,
        city: normalizedDistrict,
        verification_status: verificationStatus,
        updated_at: new Date().toISOString(),
      };

      const { data: updatedRows, error: updateError } = await supabase
        .from('profiles')
        .update(profileFields)
        .eq('id', activeUser.id)
        .select('id');

      if (updateError) {
        setErrorMessage(updateError.message);
        return;
      }

      if (!updatedRows || updatedRows.length === 0) {
        const { error: insertError } = await supabase
          .from('profiles')
          .insert({ id: activeUser.id, ...profileFields });

        if (insertError) {
          setErrorMessage(insertError.message);
          return;
        }
      }

      const { error: metadataError } = await supabase.auth.updateUser({
        data: {
          full_name: trimmedFullName,
          role: selectedRole,
          college_email: normalizedCollegeEmail,
          course_degree: selectedRole !== 'faculty' ? resolvedCourseDegree : null,
          department_id: departmentId,
          department_name:
            selectedRole === 'faculty' ? resolvedDepartmentName : resolvedCourseDegree,
          designation: selectedRole === 'faculty' ? resolvedDesignation : null,
          joining_year: normalizedJoiningYear,
          graduation_year: normalizedGraduationYear,
          enrollment_number: normalizedEnrollmentNumber,
          current_address: trimmedAddress,
          hostel: trimmedHostel || null,
          terms_accepted: true,
          terms_accepted_at: new Date().toISOString(),
        },
      });

      if (metadataError) {
        console.warn('Metadata update warning:', metadataError.message);
      }

      if (selectedRole === 'alumni' && verificationStatus === 'pending') {
        setPendingUserId(activeUser.id);
        setAlumniPendingReason(pendingReason);
        if (degreeCertificateUrl && selectedCert) {
          setUploadedCertInfo({
            name: selectedCert.name,
            fileType: selectedCert.fileType,
          });
        } else {
          setUploadedCertInfo(null);
        }
        setShowAlumniPendingModal(true);
        return;
      }

      await refreshProfile();
      router.replace('/(tabs)');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to save your role details. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedRoleLabel =
    ROLE_OPTIONS.find((r) => r.value === selectedRole)?.label ?? '';

  const joiningYearOptions =
    selectedRole === 'student' ? STUDENT_JOINING_YEARS : PAST_AND_CURRENT_YEARS;
  const graduationYearOptions =
    selectedRole === 'student' ? STUDENT_GRADUATION_YEARS : PAST_AND_CURRENT_YEARS;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.innerContainer}>
            {/* Institutional Header */}
            <InstitutionalAuthHeader logoSize={88} titleFontSize={16} />

            {/* Onboarding Header */}
            <View style={styles.titleBlock}>
              <Text style={styles.heading}>Add your role details in - MSGI One</Text>
              <Text style={styles.subheading}>Fields marked * are mandatory</Text>
            </View>

            {/* Form Card */}
            <View style={styles.card}>
              {/* Role * Selector */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  Role <Text style={styles.requiredMark}>*</Text>
                </Text>
                <TouchableOpacity
                  style={styles.selectorTrigger}
                  onPress={() => setActivePicker('role')}
                  activeOpacity={0.8}
                  disabled={submitting}
                  accessibilityRole="button"
                  accessibilityLabel="Select your role"
                >
                  <UserCheck size={18} color={BrandColors.primary} style={styles.fieldIcon} />
                  <Text
                    style={[
                      styles.selectorText,
                      !selectedRoleLabel && styles.placeholderText,
                    ]}
                    numberOfLines={1}
                  >
                    {selectedRoleLabel || 'Select your role'}
                  </Text>
                  <ChevronDown size={18} color={Colors.light.textSecondary} />
                </TouchableOpacity>
              </View>

              {/* Dynamic Questions once a role is selected */}
              {selectedRole !== null && (
                <>
                  {/* Full Name * (Required for institutional record verification) */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>
                      Full Name <Text style={styles.requiredMark}>*</Text>
                    </Text>
                    <View style={styles.inputWrapper}>
                      <User
                        size={18}
                        color={BrandColors.primary}
                        style={styles.fieldIcon}
                      />
                      <TextInput
                        style={styles.innerInput}
                        placeholder="Enter your full name as per MSGI records"
                        placeholderTextColor={Colors.light.textMuted}
                        autoCapitalize="words"
                        value={fullName}
                        onChangeText={(text) => {
                          setFullName(text);
                          if (errorMessage) setErrorMessage(null);
                        }}
                        editable={!submitting}
                      />
                    </View>
                  </View>

                  {/* CURRENT STUDENT & ALUMNI QUESTIONS */}
                  {(selectedRole === 'student' || selectedRole === 'alumni') && (
                    <>
                      {/* 1. Course / Degree * */}
                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>
                          Course / Degree <Text style={styles.requiredMark}>*</Text>
                        </Text>
                        <TouchableOpacity
                          style={styles.selectorTrigger}
                          onPress={() => setActivePicker('course')}
                          activeOpacity={0.8}
                          disabled={submitting}
                        >
                          <BookOpen
                            size={18}
                            color={BrandColors.primary}
                            style={styles.fieldIcon}
                          />
                          <Text
                            style={[
                              styles.selectorText,
                              !courseOption && styles.placeholderText,
                            ]}
                            numberOfLines={1}
                          >
                            {courseOption || 'Select course / degree'}
                          </Text>
                          <ChevronDown size={18} color={Colors.light.textSecondary} />
                        </TouchableOpacity>

                        {courseOption === 'Other' && (
                          <TextInput
                            style={[styles.textInput, styles.customSubInput]}
                            placeholder="Enter your course / degree"
                            placeholderTextColor={Colors.light.textMuted}
                            value={customCourse}
                            onChangeText={(text) => {
                              setCustomCourse(text);
                              if (errorMessage) setErrorMessage(null);
                            }}
                            editable={!submitting}
                          />
                        )}
                      </View>

                      {/* Department * fallback when Course doesn't uniquely identify a department */}
                      {Boolean(courseOption) && !courseHasImplicitDept && (
                        <View style={styles.fieldGroup}>
                          <Text style={styles.label}>
                            Department <Text style={styles.requiredMark}>*</Text>
                          </Text>
                          <TouchableOpacity
                            style={styles.selectorTrigger}
                            onPress={() => setActivePicker('department')}
                            activeOpacity={0.8}
                            disabled={submitting}
                          >
                            <Building2
                              size={18}
                              color={BrandColors.primary}
                              style={styles.fieldIcon}
                            />
                            <Text
                              style={[
                                styles.selectorText,
                                !selectedDept && styles.placeholderText,
                              ]}
                              numberOfLines={1}
                            >
                              {loadingDepts
                                ? 'Loading departments...'
                                : selectedDept
                                ? `${selectedDept.code} - ${selectedDept.name}`
                                : 'Select department'}
                            </Text>
                            <ChevronDown size={18} color={Colors.light.textSecondary} />
                          </TouchableOpacity>
                        </View>
                      )}

                      {/* 2. Year Pickers */}
                      {selectedRole === 'student' ? (
                        <View style={styles.twoColRow}>
                          <View style={[styles.fieldGroup, styles.halfCol]}>
                            <Text style={styles.label}>
                              Year of Joining <Text style={styles.requiredMark}>*</Text>
                            </Text>
                            <TouchableOpacity
                              style={styles.selectorTrigger}
                              onPress={() => setActivePicker('joiningYear')}
                              activeOpacity={0.8}
                              disabled={submitting}
                            >
                              <Calendar
                                size={17}
                                color={BrandColors.primary}
                                style={styles.fieldIcon}
                              />
                              <Text
                                style={[
                                  styles.selectorText,
                                  joiningYear === null && styles.placeholderText,
                                ]}
                              >
                                {joiningYear !== null ? String(joiningYear) : 'Year'}
                              </Text>
                              <ChevronDown size={16} color={Colors.light.textSecondary} />
                            </TouchableOpacity>
                          </View>

                          <View style={[styles.fieldGroup, styles.halfCol]}>
                            <Text style={styles.label}>
                              Year of Graduation <Text style={styles.requiredMark}>*</Text>
                            </Text>
                            <TouchableOpacity
                              style={styles.selectorTrigger}
                              onPress={() => setActivePicker('graduationYear')}
                              activeOpacity={0.8}
                              disabled={submitting}
                            >
                              <Calendar
                                size={17}
                                color={BrandColors.primary}
                                style={styles.fieldIcon}
                              />
                              <Text
                                style={[
                                  styles.selectorText,
                                  graduationYear === null && styles.placeholderText,
                                ]}
                              >
                                {graduationYear !== null ? String(graduationYear) : 'Year'}
                              </Text>
                              <ChevronDown size={16} color={Colors.light.textSecondary} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      ) : (
                        <View style={styles.fieldGroup}>
                          <Text style={styles.label}>
                            Year of Graduation <Text style={styles.requiredMark}>*</Text>
                          </Text>
                          <TouchableOpacity
                            style={styles.selectorTrigger}
                            onPress={() => setActivePicker('graduationYear')}
                            activeOpacity={0.8}
                            disabled={submitting}
                          >
                            <Calendar
                              size={18}
                              color={BrandColors.primary}
                              style={styles.fieldIcon}
                            />
                            <Text
                              style={[
                                styles.selectorText,
                                graduationYear === null && styles.placeholderText,
                              ]}
                            >
                              {graduationYear !== null
                                ? `Class of ${graduationYear}`
                                : 'Select graduation year'}
                            </Text>
                            <ChevronDown size={18} color={Colors.light.textSecondary} />
                          </TouchableOpacity>
                        </View>
                      )}

                      {yearRangeError ? (
                        <Text style={styles.inlineWarning}>{yearRangeError}</Text>
                      ) : null}

                      {/* 3. Register No. */}
                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>
                          Register No.{' '}
                          {selectedRole === 'student' ? (
                            <Text style={styles.requiredMark}>*</Text>
                          ) : (
                            <Text style={styles.optionalTag}>(Optional for Alumni)</Text>
                          )}
                        </Text>
                        <View style={styles.inputWrapper}>
                          <Hash
                            size={18}
                            color={Colors.light.textSecondary}
                            style={styles.fieldIcon}
                          />
                          <TextInput
                            style={styles.innerInput}
                            placeholder={
                              selectedRole === 'student'
                                ? 'e.g. 311523104001'
                                : 'e.g. 311518104021 (leave blank if unavailable)'
                            }
                            placeholderTextColor={Colors.light.textMuted}
                            autoCapitalize="characters"
                            autoCorrect={false}
                            value={enrollmentNumber}
                            onChangeText={(text) => {
                              setEnrollmentNumber(text);
                              if (errorMessage) setErrorMessage(null);
                            }}
                            editable={!submitting}
                          />
                        </View>
                        <Text style={styles.helperText}>
                          {selectedRole === 'student'
                            ? 'Must match your MSGI institutional student record (Name, Department, Graduation Year & Register No.).'
                            : 'If your Register No. matches MSGI records, you are verified automatically. Otherwise you will enter in View-Only Mode until an Admin verifies your Degree Certificate.'}
                        </Text>
                      </View>

                      {/* Optional Degree Certificate Upload (Alumni fallback) */}
                      {selectedRole === 'alumni' && (
                        <View style={styles.certCard}>
                          <View style={styles.certHeaderRow}>
                            <Upload size={16} color={BrandColors.primary} />
                            <Text style={styles.certCardTitle}>
                              Degree Certificate (Optional now)
                            </Text>
                          </View>
                          <Text style={styles.certCardSubtitle}>
                            Don&apos;t remember your Register No.? Attach your Degree Certificate (Image or PDF) for faster Admin verification.
                          </Text>

                          {selectedCert ? (
                            <View style={styles.selectedCertRow}>
                              {selectedCert.fileType === 'pdf' ? (
                                <FileText size={16} color={BrandColors.primary} />
                              ) : (
                                <ImageIcon size={16} color={BrandColors.primary} />
                              )}
                              <Text style={styles.selectedCertName} numberOfLines={1}>
                                {selectedCert.name}
                              </Text>
                              <TouchableOpacity
                                onPress={() => setSelectedCert(null)}
                                disabled={submitting}
                              >
                                <Text style={styles.removeCertText}>Remove</Text>
                              </TouchableOpacity>
                            </View>
                          ) : (
                            <View style={styles.certBtnRow}>
                              <TouchableOpacity
                                style={styles.certPickBtn}
                                onPress={() => handlePickCertificate('image')}
                                disabled={submitting}
                                activeOpacity={0.8}
                              >
                                <ImageIcon size={15} color={BrandColors.primary} />
                                <Text style={styles.certPickBtnText}>Pick Image</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.certPickBtn}
                                onPress={() => handlePickCertificate('pdf')}
                                disabled={submitting}
                                activeOpacity={0.8}
                              >
                                <FileText size={15} color={BrandColors.primary} />
                                <Text style={styles.certPickBtnText}>Pick PDF</Text>
                              </TouchableOpacity>
                            </View>
                          )}
                        </View>
                      )}
                    </>
                  )}

                  {/* FACULTY QUESTIONS */}
                  {selectedRole === 'faculty' && (
                    <>
                      {/* 0. College Email ID * */}
                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>
                          College Email ID <Text style={styles.requiredMark}>*</Text>
                        </Text>
                        <View style={styles.inputWrapper}>
                          <Mail
                            size={18}
                            color={BrandColors.primary}
                            style={styles.fieldIcon}
                          />
                          <TextInput
                            style={styles.innerInput}
                            placeholder="e.g. name.dept@msec.edu.in"
                            placeholderTextColor={Colors.light.textMuted}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                            value={collegeEmail}
                            onChangeText={(text) => {
                              setCollegeEmail(text);
                              if (errorMessage) setErrorMessage(null);
                            }}
                            editable={!submitting}
                          />
                        </View>
                        <Text style={styles.helperText}>
                          Must match an official MSGI institutional faculty email address.
                        </Text>
                      </View>
                      {/* 1. Department * */}
                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>
                          Department <Text style={styles.requiredMark}>*</Text>
                        </Text>
                        <TouchableOpacity
                          style={styles.selectorTrigger}
                          onPress={() => setActivePicker('department')}
                          activeOpacity={0.8}
                          disabled={submitting}
                        >
                          <Building2
                            size={18}
                            color={BrandColors.primary}
                            style={styles.fieldIcon}
                          />
                          <Text
                            style={[
                              styles.selectorText,
                              !resolvedDepartmentName && !isCustomDept && styles.placeholderText,
                            ]}
                            numberOfLines={1}
                          >
                            {loadingDepts
                              ? 'Loading departments...'
                              : isCustomDept
                              ? 'Other'
                              : selectedDept
                              ? `${selectedDept.code} - ${selectedDept.name}`
                              : 'Select department'}
                          </Text>
                          <ChevronDown size={18} color={Colors.light.textSecondary} />
                        </TouchableOpacity>

                        {isCustomDept && (
                          <TextInput
                            style={[styles.textInput, styles.customSubInput]}
                            placeholder="Enter your department name"
                            placeholderTextColor={Colors.light.textMuted}
                            value={customDeptName}
                            onChangeText={(text) => {
                              setCustomDeptName(text);
                              if (errorMessage) setErrorMessage(null);
                            }}
                            editable={!submitting}
                          />
                        )}
                      </View>

                      {/* 2. Designation * */}
                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>
                          Designation <Text style={styles.requiredMark}>*</Text>
                        </Text>
                        <TouchableOpacity
                          style={styles.selectorTrigger}
                          onPress={() => setActivePicker('designation')}
                          activeOpacity={0.8}
                          disabled={submitting}
                        >
                          <Briefcase
                            size={18}
                            color={BrandColors.primary}
                            style={styles.fieldIcon}
                          />
                          <Text
                            style={[
                              styles.selectorText,
                              !designationOption && styles.placeholderText,
                            ]}
                            numberOfLines={1}
                          >
                            {designationOption || 'Select designation'}
                          </Text>
                          <ChevronDown size={18} color={Colors.light.textSecondary} />
                        </TouchableOpacity>

                        {designationOption === 'Other' && (
                          <TextInput
                            style={[styles.textInput, styles.customSubInput]}
                            placeholder="Enter your designation"
                            placeholderTextColor={Colors.light.textMuted}
                            value={customDesignation}
                            onChangeText={(text) => {
                              setCustomDesignation(text);
                              if (errorMessage) setErrorMessage(null);
                            }}
                            editable={!submitting}
                          />
                        )}
                      </View>

                      {/* 3. Year of Joining * */}
                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>
                          Year of Joining <Text style={styles.requiredMark}>*</Text>
                        </Text>
                        <TouchableOpacity
                          style={styles.selectorTrigger}
                          onPress={() => setActivePicker('joiningYear')}
                          activeOpacity={0.8}
                          disabled={submitting}
                        >
                          <Calendar
                            size={18}
                            color={BrandColors.primary}
                            style={styles.fieldIcon}
                          />
                          <Text
                            style={[
                              styles.selectorText,
                              joiningYear === null && styles.placeholderText,
                            ]}
                          >
                            {joiningYear !== null ? String(joiningYear) : 'Select year of joining'}
                          </Text>
                          <ChevronDown size={18} color={Colors.light.textSecondary} />
                        </TouchableOpacity>
                      </View>
                    </>
                  )}

                  {/* Current Address * (Mandatory for all 3 roles) */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>
                      Current Address <Text style={styles.requiredMark}>*</Text>
                    </Text>
                    <View style={styles.multilineWrapper}>
                      <MapPin
                        size={18}
                        color={BrandColors.primary}
                        style={styles.multilineIcon}
                      />
                      <TextInput
                        style={styles.multilineInput}
                        placeholder="Door no., street, area, city, state"
                        placeholderTextColor={Colors.light.textMuted}
                        multiline={true}
                        numberOfLines={3}
                        textAlignVertical="top"
                        value={currentAddress}
                        onChangeText={(text) => {
                          setCurrentAddress(text);
                          if (errorMessage) setErrorMessage(null);
                        }}
                        editable={!submitting}
                      />
                    </View>
                  </View>

                  {/* Hostel (Optional for Student & Alumni only — never marked with *) */}
                  {(selectedRole === 'student' || selectedRole === 'alumni') && (
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>
                        Hostel <Text style={styles.optionalTag}>(Optional)</Text>
                      </Text>
                      <View style={styles.inputWrapper}>
                        <Home
                          size={18}
                          color={Colors.light.textSecondary}
                          style={styles.fieldIcon}
                        />
                        <TextInput
                          style={styles.innerInput}
                          placeholder="Hostel block / room (if applicable)"
                          placeholderTextColor={Colors.light.textMuted}
                          value={hostel}
                          onChangeText={setHostel}
                          editable={!submitting}
                        />
                      </View>
                    </View>
                  )}

                  {/* Career & Location (Optional for Alumni only — never marked with *) */}
                  {selectedRole === 'alumni' && (
                    <View style={styles.optionalSection}>
                      <Text style={styles.optionalSectionTitle}>
                        Career & Location (Optional)
                      </Text>
                      <Text style={styles.optionalSectionSubtitle}>
                        Help peers and students discover you in the alumni directory
                      </Text>

                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>Profession</Text>
                        <View style={styles.inputWrapper}>
                          <Briefcase
                            size={18}
                            color={Colors.light.textSecondary}
                            style={styles.fieldIcon}
                          />
                          <TextInput
                            style={styles.innerInput}
                            placeholder="e.g. Software Engineer, Doctor, Entrepreneur"
                            placeholderTextColor={Colors.light.textMuted}
                            value={profession}
                            onChangeText={setProfession}
                            editable={!submitting}
                          />
                        </View>
                      </View>

                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>Company</Text>
                        <View style={styles.inputWrapper}>
                          <Building2
                            size={18}
                            color={Colors.light.textSecondary}
                            style={styles.fieldIcon}
                          />
                          <TextInput
                            style={styles.innerInput}
                            placeholder="e.g. TCS, Google, Zoho"
                            placeholderTextColor={Colors.light.textMuted}
                            value={company}
                            onChangeText={setCompany}
                            editable={!submitting}
                          />
                        </View>
                      </View>

                      <View style={styles.twoColRow}>
                        <View style={[styles.fieldGroup, styles.halfCol]}>
                          <Text style={styles.label}>District</Text>
                          <TextInput
                            style={styles.textInput}
                            placeholder="e.g. Chennai, Coimbatore"
                            placeholderTextColor={Colors.light.textMuted}
                            value={alumniDistrict}
                            onChangeText={setAlumniDistrict}
                            autoCapitalize="words"
                            editable={!submitting}
                          />
                        </View>

                        <View style={[styles.fieldGroup, styles.halfCol]}>
                          <Text style={styles.label}>State</Text>
                          <TextInput
                            style={styles.textInput}
                            placeholder="e.g. Tamil Nadu"
                            placeholderTextColor={Colors.light.textMuted}
                            value={alumniState}
                            onChangeText={setAlumniState}
                            autoCapitalize="words"
                            editable={!submitting}
                          />
                        </View>
                      </View>

                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>Country</Text>
                        <TextInput
                          style={styles.textInput}
                          placeholder="India"
                          placeholderTextColor={Colors.light.textMuted}
                          value={alumniCountry}
                          onChangeText={setAlumniCountry}
                          autoCapitalize="words"
                          editable={!submitting}
                        />
                      </View>

                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>Industry Domain</Text>
                        <View style={styles.chipWrap}>
                          {INDUSTRY_DOMAINS.map((domain) => {
                            const selected = industryDomain === domain;
                            return (
                              <TouchableOpacity
                                key={domain}
                                style={[styles.choiceChip, selected && styles.choiceChipActive]}
                                onPress={() =>
                                  setIndustryDomain((prev) => (prev === domain ? '' : domain))
                                }
                                disabled={submitting}
                              >
                                <Text
                                  style={[
                                    styles.choiceChipText,
                                    selected && styles.choiceChipTextActive,
                                  ]}
                                >
                                  {domain}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>

                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>Skills</Text>
                        <View style={styles.chipWrap}>
                          {COMMON_SKILLS.map((skill) => {
                            const active = parseSkillsInput(skillsText).some(
                              (s) => s.toLowerCase() === skill.toLowerCase()
                            );
                            return (
                              <TouchableOpacity
                                key={skill}
                                style={[styles.choiceChip, active && styles.choiceChipActive]}
                                onPress={() => handleToggleAlumniSkillChip(skill)}
                                disabled={submitting}
                              >
                                <Text
                                  style={[
                                    styles.choiceChipText,
                                    active && styles.choiceChipTextActive,
                                  ]}
                                >
                                  {skill}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                        <TextInput
                          style={[styles.textInput, { marginTop: 8 }]}
                          placeholder="Comma-separated skills (e.g. React, Cloud Architecture)"
                          placeholderTextColor={Colors.light.textMuted}
                          value={skillsText}
                          onChangeText={setSkillsText}
                          editable={!submitting}
                        />
                      </View>

                      <View style={styles.switchFieldRow}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                          <Text style={styles.label}>Open to Mentorship</Text>
                          <Text style={styles.helperText}>
                            Let MSGI students and peers know you are available for mentorship.
                          </Text>
                        </View>
                        <Switch
                          value={openToMentorship}
                          onValueChange={setOpenToMentorship}
                          disabled={submitting}
                          trackColor={{ false: '#D1D5DB', true: BrandColors.primary }}
                          thumbColor="#FFFFFF"
                        />
                      </View>

                      <View style={styles.switchFieldRow}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                          <Text style={styles.label}>Entrepreneur / Founder</Text>
                          <Text style={styles.helperText}>
                            Toggle on if you founded or co-founded a startup or business.
                          </Text>
                        </View>
                        <Switch
                          value={isEntrepreneur}
                          onValueChange={setIsEntrepreneur}
                          disabled={submitting}
                          trackColor={{ false: '#D1D5DB', true: BrandColors.primary }}
                          thumbColor="#FFFFFF"
                        />
                      </View>

                      {isEntrepreneur && (
                        <View style={styles.fieldGroup}>
                          <Text style={styles.label}>Startup / Venture Name</Text>
                          <TextInput
                            style={styles.textInput}
                            placeholder="e.g. PayBridge Labs, MedGrid AI"
                            placeholderTextColor={Colors.light.textMuted}
                            value={startupName}
                            onChangeText={setStartupName}
                            editable={!submitting}
                          />
                        </View>
                      )}

                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>Higher Studies</Text>
                        <TextInput
                          style={styles.textInput}
                          placeholder="e.g. MS Computer Science, Georgia Tech / MBA, IIM"
                          placeholderTextColor={Colors.light.textMuted}
                          value={higherStudies}
                          onChangeText={setHigherStudies}
                          editable={!submitting}
                        />
                      </View>
                    </View>
                  )}
                </>
              )}

              {/* Consent Checkbox */}
              <Pressable
                style={styles.checkboxRow}
                onPress={() => setAcceptedTerms((prev) => !prev)}
                disabled={submitting}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: acceptedTerms }}
              >
                <View style={[styles.checkboxBox, acceptedTerms && styles.checkboxBoxChecked]}>
                  {acceptedTerms && <Check size={14} color="#FFFFFF" strokeWidth={3} />}
                </View>
                <Text style={styles.checkboxLabel}>
                  I have read and agree to the Privacy Policy and Terms and Conditions.
                </Text>
              </Pressable>

              {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

              {/* Submit Button */}
              <TouchableOpacity
                style={[
                  styles.submitButton,
                  (!isFormValid || submitting) && styles.submitButtonDisabled,
                ]}
                onPress={handleSubmit}
                disabled={!isFormValid || submitting}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Join MSGI One"
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.submitButtonText}>Join MSGI One</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Sign Out escape hatch */}
            <TouchableOpacity
              style={styles.signOutLinkRow}
              onPress={signOut}
              disabled={submitting}
              activeOpacity={0.7}
            >
              <LogOut size={15} color={Colors.light.textSecondary} />
              <Text style={styles.signOutLinkText}>Sign out and switch account</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ROLE PICKER BOTTOM-SHEET MODAL */}
      <Modal
        visible={activePicker === 'role'}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setActivePicker(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setActivePicker(null)}>
          <Pressable style={styles.bottomSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.modalTitle}>Select Your Role *</Text>
            <Text style={styles.modalSubtitle}>
              Choose how you are associated with MSGI
            </Text>

            <View style={styles.sheetOptions}>
              {ROLE_OPTIONS.map((option) => {
                const isSelected = selectedRole === option.value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    style={[styles.radioCard, isSelected && styles.radioCardSelected]}
                    onPress={() => handleSelectRole(option.value)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.radioIconWrap}>
                      <GraduationCap
                        size={18}
                        color={isSelected ? BrandColors.primary : Colors.light.textSecondary}
                      />
                    </View>
                    <View style={styles.radioTextCol}>
                      <Text
                        style={[
                          styles.radioLabel,
                          isSelected && styles.radioLabelSelected,
                        ]}
                      >
                        {option.label}
                      </Text>
                      <Text style={styles.radioDescription}>{option.description}</Text>
                    </View>
                    <View style={[styles.radioOuter, isSelected && styles.radioOuterSelected]}>
                      {isSelected && <View style={styles.radioInner} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* COURSE / DEGREE PICKER MODAL */}
      <Modal
        visible={activePicker === 'course'}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setActivePicker(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setActivePicker(null)}>
          <Pressable style={styles.bottomSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.modalTitle}>Course / Degree *</Text>
            <FlatList
              data={COURSE_OPTIONS}
              keyExtractor={(item) => item.label}
              showsVerticalScrollIndicator={false}
              style={styles.sheetList}
              renderItem={({ item }) => {
                const isSelected = courseOption === item.label;
                return (
                  <TouchableOpacity
                    style={[styles.listOption, isSelected && styles.listOptionSelected]}
                    onPress={() => {
                      setCourseOption(item.label);
                      setActivePicker(null);
                      if (errorMessage) setErrorMessage(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.listOptionText,
                        isSelected && styles.listOptionTextSelected,
                      ]}
                    >
                      {item.label}
                    </Text>
                    {isSelected && <Check size={18} color={BrandColors.primary} />}
                  </TouchableOpacity>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* FACULTY DEPARTMENT PICKER MODAL */}
      <Modal
        visible={activePicker === 'department'}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setActivePicker(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setActivePicker(null)}>
          <Pressable style={styles.bottomSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.modalTitle}>Select Department *</Text>
            <FlatList
              data={
                selectedRole === 'faculty'
                  ? [
                      ...departments.map((dept) => ({ kind: 'dept' as const, dept })),
                      { kind: 'other' as const },
                    ]
                  : departments.map((dept) => ({ kind: 'dept' as const, dept }))
              }
              keyExtractor={(item) => (item.kind === 'dept' ? item.dept.id : 'other')}
              showsVerticalScrollIndicator={false}
              style={styles.sheetList}
              renderItem={({ item }) => {
                const isSelected =
                  item.kind === 'other'
                    ? isCustomDept
                    : !isCustomDept && selectedDept?.id === item.dept.id;

                return (
                  <TouchableOpacity
                    style={[styles.listOption, isSelected && styles.listOptionSelected]}
                    onPress={() => {
                      if (item.kind === 'other') {
                        setIsCustomDept(true);
                        setSelectedDept(null);
                      } else {
                        setIsCustomDept(false);
                        setSelectedDept(item.dept);
                      }
                      setActivePicker(null);
                      if (errorMessage) setErrorMessage(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.listOptionText,
                        isSelected && styles.listOptionTextSelected,
                      ]}
                    >
                      {item.kind === 'other'
                        ? 'Other'
                        : `${item.dept.code} - ${item.dept.name}`}
                    </Text>
                    {isSelected && <Check size={18} color={BrandColors.primary} />}
                  </TouchableOpacity>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* DESIGNATION PICKER MODAL */}
      <Modal
        visible={activePicker === 'designation'}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setActivePicker(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setActivePicker(null)}>
          <Pressable style={styles.bottomSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.modalTitle}>Select Designation *</Text>
            <FlatList
              data={DESIGNATION_OPTIONS}
              keyExtractor={(item) => item}
              showsVerticalScrollIndicator={false}
              style={styles.sheetList}
              renderItem={({ item }) => {
                const isSelected = designationOption === item;
                return (
                  <TouchableOpacity
                    style={[styles.listOption, isSelected && styles.listOptionSelected]}
                    onPress={() => {
                      setDesignationOption(item);
                      setActivePicker(null);
                      if (errorMessage) setErrorMessage(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.listOptionText,
                        isSelected && styles.listOptionTextSelected,
                      ]}
                    >
                      {item}
                    </Text>
                    {isSelected && <Check size={18} color={BrandColors.primary} />}
                  </TouchableOpacity>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* YEAR PICKER MODAL (JOINING / GRADUATION) */}
      <Modal
        visible={activePicker === 'joiningYear' || activePicker === 'graduationYear'}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setActivePicker(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setActivePicker(null)}>
          <Pressable style={styles.bottomSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.modalTitle}>
              {activePicker === 'joiningYear'
                ? 'Year of Joining *'
                : 'Year of Graduation *'}
            </Text>
            <FlatList
              data={
                activePicker === 'joiningYear'
                  ? joiningYearOptions
                  : graduationYearOptions
              }
              keyExtractor={(item) => String(item)}
              showsVerticalScrollIndicator={false}
              style={styles.sheetList}
              renderItem={({ item }) => {
                const isSelected =
                  activePicker === 'joiningYear'
                    ? joiningYear === item
                    : graduationYear === item;
                return (
                  <TouchableOpacity
                    style={[styles.listOption, isSelected && styles.listOptionSelected]}
                    onPress={() => {
                      if (activePicker === 'joiningYear') {
                        setJoiningYear(item);
                      } else {
                        setGraduationYear(item);
                      }
                      setActivePicker(null);
                      if (errorMessage) setErrorMessage(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.listOptionText,
                        isSelected && styles.listOptionTextSelected,
                      ]}
                    >
                      {item}
                    </Text>
                    {isSelected && <Check size={18} color={BrandColors.primary} />}
                  </TouchableOpacity>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* ALUMNI VIEW-ONLY & DEGREE CERTIFICATE MODAL */}
      <Modal
        visible={showAlumniPendingModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {}}
      >
        <View style={styles.centerModalOverlay}>
          <View style={styles.pendingModalCard}>
            <View style={styles.pendingIconCircle}>
              <ShieldAlert size={28} color="#B45309" />
            </View>
            <Text style={styles.pendingModalTitle}>View-Only Mode Activated</Text>
            <Text style={styles.pendingModalBody}>
              {alumniPendingReason === 'mismatch'
                ? 'Your Register No. did not match MSGI institutional records automatically. '
                : 'No Register No. was provided. '}
              You can browse MSGI One in View-Only Mode right away (Connect, Chat, and Post actions stay disabled until an Admin verifies your account).
            </Text>

            <View style={styles.pendingModalCertBox}>
              <Text style={styles.pendingModalCertTitle}>
                Degree Certificate Verification
              </Text>
              <Text style={styles.pendingModalCertSub}>
                Upload your Degree Certificate (Image or PDF) so an Admin can approve full access. You can also upload or replace it later from the Profile tab.
              </Text>

              {uploadedCertInfo ? (
                <View style={styles.selectedCertRow}>
                  {uploadedCertInfo.fileType === 'pdf' ? (
                    <FileText size={16} color={Colors.light.success} />
                  ) : (
                    <ImageIcon size={16} color={Colors.light.success} />
                  )}
                  <Text style={styles.uploadedCertText} numberOfLines={1}>
                    Uploaded: {uploadedCertInfo.name}
                  </Text>
                </View>
              ) : null}

              <View style={styles.certBtnRow}>
                <TouchableOpacity
                  style={styles.certPickBtn}
                  onPress={() => handleUploadCertificateInModal('image')}
                  disabled={uploadingCertInModal}
                  activeOpacity={0.8}
                >
                  {uploadingCertInModal ? (
                    <ActivityIndicator size="small" color={BrandColors.primary} />
                  ) : (
                    <>
                      <ImageIcon size={15} color={BrandColors.primary} />
                      <Text style={styles.certPickBtnText}>
                        {uploadedCertInfo ? 'Replace Image' : 'Upload Image'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.certPickBtn}
                  onPress={() => handleUploadCertificateInModal('pdf')}
                  disabled={uploadingCertInModal}
                  activeOpacity={0.8}
                >
                  {uploadingCertInModal ? (
                    <ActivityIndicator size="small" color={BrandColors.primary} />
                  ) : (
                    <>
                      <FileText size={15} color={BrandColors.primary} />
                      <Text style={styles.certPickBtnText}>
                        {uploadedCertInfo ? 'Replace PDF' : 'Upload PDF'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={styles.submitButton}
              onPress={handleCompletePendingAlumni}
              disabled={uploadingCertInModal}
              activeOpacity={0.85}
            >
              <Text style={styles.submitButtonText}>
                {uploadedCertInfo ? 'Continue to MSGI One' : 'Continue in View-Only Mode'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
  },
  innerContainer: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  titleBlock: {
    marginTop: Spacing.three,
    marginBottom: Spacing.three,
  },
  heading: {
    fontSize: 21,
    fontWeight: '700',
    color: '#081B3E',
    lineHeight: 27,
  },
  subheading: {
    fontSize: 13,
    fontWeight: '500',
    color: '#9A7228',
    marginTop: 4,
  },
  card: {
    backgroundColor: Colors.light.card,
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  fieldGroup: {
    marginBottom: Spacing.three,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 12,
  },
  halfCol: {
    flex: 1,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
    marginBottom: 6,
  },
  requiredMark: {
    color: Colors.light.error,
    fontWeight: '700',
  },
  optionalTag: {
    color: Colors.light.textSecondary,
    fontWeight: '500',
    fontSize: 12,
  },
  optionalSection: {
    marginTop: Spacing.two,
    paddingTop: Spacing.three,
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
  },
  optionalSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#081B3E',
  },
  optionalSectionSubtitle: {
    fontSize: 12.5,
    color: Colors.light.textSecondary,
    marginTop: 2,
    marginBottom: Spacing.three,
  },
  selectorTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.background,
    paddingHorizontal: 12,
    height: 48,
  },
  fieldIcon: {
    marginRight: 10,
  },
  selectorText: {
    flex: 1,
    fontSize: 14.5,
    color: Colors.light.text,
    fontWeight: '500',
  },
  placeholderText: {
    color: Colors.light.textMuted,
    fontWeight: '400',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.background,
    paddingHorizontal: 12,
    height: 48,
  },
  innerInput: {
    flex: 1,
    fontSize: 14.5,
    color: Colors.light.text,
    height: '100%',
  },
  textInput: {
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.background,
    paddingHorizontal: 12,
    height: 46,
    fontSize: 14.5,
    color: Colors.light.text,
  },
  customSubInput: {
    marginTop: 8,
  },
  multilineWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.background,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 84,
  },
  multilineIcon: {
    marginRight: 10,
    marginTop: 2,
  },
  multilineInput: {
    flex: 1,
    fontSize: 14.5,
    color: Colors.light.text,
    minHeight: 62,
    lineHeight: 20,
    paddingTop: 0,
    paddingBottom: 0,
  },
  inlineWarning: {
    color: Colors.light.error,
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: -8,
    marginBottom: Spacing.three,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: Spacing.one,
    marginBottom: Spacing.three,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: Colors.light.textSecondary,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxBoxChecked: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  checkboxLabel: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: Colors.light.textSecondary,
  },
  errorText: {
    color: Colors.light.error,
    fontSize: 13,
    fontWeight: '500',
    marginBottom: Spacing.three,
  },
  submitButton: {
    backgroundColor: BrandColors.primary,
    borderRadius: BorderRadius.md,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: BrandColors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  submitButtonDisabled: {
    opacity: 0.5,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  signOutLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: Spacing.three,
  },
  signOutLinkText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(8, 27, 62, 0.45)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: Spacing.four,
    paddingTop: 12,
    paddingBottom: 28,
    maxHeight: '75%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.light.border,
    alignSelf: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#081B3E',
  },
  modalSubtitle: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    marginTop: 2,
    marginBottom: Spacing.three,
  },
  sheetOptions: {
    gap: 10,
  },
  sheetList: {
    marginTop: Spacing.two,
  },
  radioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.lg,
    padding: 14,
    backgroundColor: '#FFFFFF',
  },
  radioCardSelected: {
    borderColor: BrandColors.primary,
    backgroundColor: BrandColors.primarySoft,
  },
  radioIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.light.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  radioTextCol: {
    flex: 1,
    paddingRight: 10,
  },
  radioLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.text,
  },
  radioLabelSelected: {
    color: BrandColors.primary,
  },
  radioDescription: {
    fontSize: 12.5,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.light.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: BrandColors.primary,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: BrandColors.primary,
  },
  listOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
    borderRadius: BorderRadius.sm,
  },
  listOptionSelected: {
    backgroundColor: BrandColors.primarySoft,
  },
  listOptionText: {
    flex: 1,
    fontSize: 14.5,
    color: Colors.light.text,
    fontWeight: '500',
    paddingRight: 8,
  },
  listOptionTextSelected: {
    color: BrandColors.primary,
    fontWeight: '700',
  },
  helperText: {
    fontSize: 12,
    lineHeight: 16,
    color: Colors.light.textSecondary,
    marginTop: 5,
  },
  certCard: {
    backgroundColor: Colors.light.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    padding: 12,
    marginBottom: Spacing.three,
  },
  certHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  certCardTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.light.text,
  },
  certCardSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.light.textSecondary,
    marginBottom: 10,
  },
  certBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  certPickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: BrandColors.primary,
    backgroundColor: '#FFFFFF',
  },
  certPickBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  selectedCertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  selectedCertName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
  },
  uploadedCertText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.success,
  },
  removeCertText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.light.error,
  },
  centerModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(8, 27, 62, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.three,
  },
  pendingModalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  pendingIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  pendingModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#081B3E',
    textAlign: 'center',
    marginBottom: 8,
  },
  pendingModalBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    marginBottom: 16,
  },
  pendingModalCertBox: {
    backgroundColor: Colors.light.surfaceSubtle,
    borderRadius: BorderRadius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginBottom: 16,
  },
  pendingModalCertTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.light.text,
    marginBottom: 4,
  },
  pendingModalCertSub: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.light.textSecondary,
    marginBottom: 10,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choiceChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.surfaceSubtle,
  },
  choiceChipActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  choiceChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.text,
  },
  choiceChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  switchFieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.three,
  },
});
