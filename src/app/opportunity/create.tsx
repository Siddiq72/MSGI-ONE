import { BorderRadius, BrandColors, Colors, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { OpportunityCategory, OpportunityLocationType } from '@/types/database';
import { canCreateOpportunities } from '@/utils/permissions';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  DollarSign,
  FileText,
  Link as LinkIcon,
  MapPin,
  ShieldAlert,
  Tag,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const CATEGORIES: { label: string; value: OpportunityCategory; desc: string }[] = [
  { label: 'Internship', value: 'internship', desc: 'Summer/winter student roles' },
  { label: 'Job Opening', value: 'job', desc: 'Full-time / part-time graduate roles' },
  { label: 'Mentorship', value: 'mentorship', desc: '1-on-1 career or project guidance' },
  { label: 'Project', value: 'project', desc: 'Startup or open research collaboration' },
];

const LOCATION_TYPES: { label: string; value: OpportunityLocationType }[] = [
  { label: 'Remote', value: 'remote' },
  { label: 'On-site', value: 'onsite' },
  { label: 'Hybrid', value: 'hybrid' },
];

export default function CreateOpportunityScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const insets = useSafeAreaInsets();

  const [category, setCategory] = useState<OpportunityCategory>('internship');
  const [title, setTitle] = useState('');
  const [companyOrOrg, setCompanyOrOrg] = useState('');
  const [locationType, setLocationType] = useState<OpportunityLocationType>('remote');
  const [location, setLocation] = useState('');
  const [compensation, setCompensation] = useState('');
  const [skillsInput, setSkillsInput] = useState('');
  const [deadline, setDeadline] = useState('');
  const [applicationUrl, setApplicationUrl] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const canPost = canCreateOpportunities(profile);

  useEffect(() => {
    if (profile && !canCreateOpportunities(profile)) {
      router.replace('/(tabs)/opportunities');
    }
  }, [profile, router]);

  if (!canPost) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.replace('/(tabs)/opportunities')} style={styles.backButton}>
            <ArrowLeft size={22} color={BrandColors.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Post Opportunity</Text>
          <View style={{ width: 22 }} />
        </View>
        <View style={styles.restrictedContainer}>
          <ShieldAlert size={48} color={Colors.light.error} />
          <Text style={styles.restrictedTitle}>Access Restricted: Faculty & Admin Only</Text>
          <Text style={styles.restrictedText}>
            Opportunity creation is restricted exclusively to authorized MSGI Faculty and Institutional Administrators.
          </Text>
          <TouchableOpacity style={styles.returnButton} onPress={() => router.replace('/(tabs)/opportunities')}>
            <Text style={styles.returnButtonText}>Back to Opportunities</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const handleSubmit = async () => {
    if (!title.trim()) {
      Alert.alert('Missing Field', 'Please enter an opportunity title.');
      return;
    }
    if (!companyOrOrg.trim()) {
      Alert.alert('Missing Field', 'Please enter a company or organization name.');
      return;
    }
    if (!description.trim()) {
      Alert.alert('Missing Field', 'Please enter an opportunity description.');
      return;
    }

    try {
      setSubmitting(true);

      const skillsArray = skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      const initialStatus = 'approved';

      const payload = {
        title: title.trim(),
        organization: companyOrOrg.trim(),
        company_or_org: companyOrOrg.trim(),
        type: category,
        category: category,
        location_type: locationType,
        location: location.trim() || null,
        stipend_or_compensation: compensation.trim() || null,
        skills_required: skillsArray.length > 0 ? skillsArray : null,
        application_deadline: deadline.trim() ? new Date(deadline.trim()).toISOString() : null,
        application_url: applicationUrl.trim() || null,
        description: description.trim(),
        posted_by: user?.id,
        status: initialStatus,
        approval_status: initialStatus,
      };

      const { error } = await supabase.from('opportunities').insert(payload);

      if (error) {
        Alert.alert('Submission Error', error.message);
        return;
      }

      Alert.alert('Published!', 'Your opportunity is live on the MSGI Opportunities Hub.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to submit opportunity.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft size={22} color={BrandColors.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Post Opportunity</Text>
          <View style={{ width: 22 }} />
        </View>

        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 24) + 60 }]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Section: Category */}
          <Text style={styles.sectionLabel}>Opportunity Category *</Text>
          <View style={styles.categoryGrid}>
            {CATEGORIES.map((cat) => {
              const isSelected = category === cat.value;
              return (
                <TouchableOpacity
                  key={cat.value}
                  style={[
                    styles.categoryCard,
                    isSelected && styles.categoryCardSelected,
                  ]}
                  onPress={() => setCategory(cat.value)}
                >
                  <Text
                    style={[
                      styles.categoryCardLabel,
                      isSelected && styles.categoryCardLabelSelected,
                    ]}
                  >
                    {cat.label}
                  </Text>
                  <Text style={styles.categoryCardDesc}>{cat.desc}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Title */}
          <Text style={styles.inputLabel}>Opportunity Title *</Text>
          <TextInput
            style={styles.textInput}
            placeholder="e.g. Frontend React Native Intern, Cloud Architect Mentorship"
            placeholderTextColor={Colors.light.textSecondary}
            value={title}
            onChangeText={setTitle}
          />

          {/* Company / Org */}
          <Text style={styles.inputLabel}>Company / Organization *</Text>
          <View style={styles.inputWithIcon}>
            <Building2 size={18} color={Colors.light.textSecondary} />
            <TextInput
              style={styles.iconInput}
              placeholder="e.g. Zoho, Freshworks, MSGI Innovation Lab"
              placeholderTextColor={Colors.light.textSecondary}
              value={companyOrOrg}
              onChangeText={setCompanyOrOrg}
            />
          </View>

          {/* Location Mode */}
          <Text style={styles.inputLabel}>Workplace Mode</Text>
          <View style={styles.locationTypeRow}>
            {LOCATION_TYPES.map((lt) => {
              const isSelected = locationType === lt.value;
              return (
                <TouchableOpacity
                  key={lt.value}
                  style={[
                    styles.locationPill,
                    isSelected && styles.locationPillSelected,
                  ]}
                  onPress={() => setLocationType(lt.value)}
                >
                  <Text
                    style={[
                      styles.locationPillText,
                      isSelected && styles.locationPillTextSelected,
                    ]}
                  >
                    {lt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Location details (if onsite or hybrid) */}
          {locationType !== 'remote' && (
            <View>
              <Text style={styles.inputLabel}>Location / City</Text>
              <View style={styles.inputWithIcon}>
                <MapPin size={18} color={Colors.light.textSecondary} />
                <TextInput
                  style={styles.iconInput}
                  placeholder="e.g. Chennai, Bangalore, Hybrid - Guindy"
                  placeholderTextColor={Colors.light.textSecondary}
                  value={location}
                  onChangeText={setLocation}
                />
              </View>
            </View>
          )}

          {/* Compensation / Stipend */}
          <Text style={styles.inputLabel}>Stipend / Compensation (Optional)</Text>
          <View style={styles.inputWithIcon}>
            <DollarSign size={18} color={Colors.light.textSecondary} />
            <TextInput
              style={styles.iconInput}
              placeholder="e.g. ₹20,000 / month, Competitive, Unpaid"
              placeholderTextColor={Colors.light.textSecondary}
              value={compensation}
              onChangeText={setCompensation}
            />
          </View>

          {/* Skills Required */}
          <Text style={styles.inputLabel}>Required Skills (Comma separated)</Text>
          <View style={styles.inputWithIcon}>
            <Tag size={18} color={Colors.light.textSecondary} />
            <TextInput
              style={styles.iconInput}
              placeholder="e.g. React Native, TypeScript, Supabase, UI/UX"
              placeholderTextColor={Colors.light.textSecondary}
              value={skillsInput}
              onChangeText={setSkillsInput}
            />
          </View>

          {/* Application Deadline */}
          <Text style={styles.inputLabel}>Application Deadline (Optional, YYYY-MM-DD)</Text>
          <View style={styles.inputWithIcon}>
            <Calendar size={18} color={Colors.light.textSecondary} />
            <TextInput
              style={styles.iconInput}
              placeholder="e.g. 2026-12-31"
              placeholderTextColor={Colors.light.textSecondary}
              value={deadline}
              onChangeText={setDeadline}
            />
          </View>

          {/* Application URL */}
          <Text style={styles.inputLabel}>External Application Link (Optional)</Text>
          <View style={styles.inputWithIcon}>
            <LinkIcon size={18} color={Colors.light.textSecondary} />
            <TextInput
              style={styles.iconInput}
              placeholder="https://company.com/careers/role"
              placeholderTextColor={Colors.light.textSecondary}
              value={applicationUrl}
              onChangeText={setApplicationUrl}
              autoCapitalize="none"
              keyboardType="url"
            />
          </View>

          {/* Description */}
          <Text style={styles.inputLabel}>Description & Eligibility *</Text>
          <TextInput
            style={[styles.textInput, styles.multilineInput]}
            placeholder="Outline the responsibilities, project goals, eligibility criteria, and what candidates will learn..."
            placeholderTextColor={Colors.light.textSecondary}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={6}
            textAlignVertical="top"
          />

          {/* Info note */}
          <View style={styles.infoBanner}>
            <FileText size={18} color={BrandColors.primary} />
            <Text style={styles.infoBannerText}>
              Postings by authorized MSGI Faculty and Administrators are published directly to students and alumni.
            </Text>
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <CheckCircle2 size={18} color="#FFFFFF" />
                <Text style={styles.submitButtonText}>Submit Opportunity</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  scrollContent: {
    padding: Spacing.four,
    paddingBottom: 140,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.light.text,
    marginBottom: Spacing.two,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: Spacing.four,
  },
  categoryCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
  },
  categoryCardSelected: {
    borderColor: BrandColors.primary,
    backgroundColor: BrandColors.primarySoft,
  },
  categoryCardLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.light.text,
    marginBottom: 4,
  },
  categoryCardLabelSelected: {
    color: BrandColors.primary,
  },
  categoryCardDesc: {
    fontSize: 11,
    color: Colors.light.textSecondary,
    lineHeight: 14,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
    marginTop: Spacing.three,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    fontSize: 14,
    color: Colors.light.text,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  inputWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.three,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  iconInput: {
    flex: 1,
    paddingVertical: 12,
    marginLeft: 8,
    fontSize: 14,
    color: Colors.light.text,
  },
  locationTypeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  locationPill: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  locationPillSelected: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  locationPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  locationPillTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  multilineInput: {
    minHeight: 120,
    paddingTop: 12,
  },
  infoBanner: {
    flexDirection: 'row',
    backgroundColor: BrandColors.primarySoft,
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    alignItems: 'center',
    marginTop: Spacing.four,
    gap: 8,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 12,
    color: BrandColors.primary,
    lineHeight: 16,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandColors.primary,
    borderRadius: BorderRadius.xl,
    paddingVertical: 14,
    marginTop: Spacing.five,
    gap: 8,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  restrictedContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.six,
    marginTop: 60,
  },
  restrictedTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.light.text,
    marginTop: Spacing.three,
  },
  restrictedText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 18,
    maxWidth: 320,
  },
  returnButton: {
    marginTop: Spacing.four,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: Spacing.four,
    paddingVertical: 10,
    borderRadius: BorderRadius.lg,
  },
  returnButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
