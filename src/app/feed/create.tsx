import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Switch,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Megaphone,
  Calendar,
  Sparkles,
  MapPin,
  Clock,
  Pin,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { InstitutionalPostType } from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import { canPublishFeedPosts } from '@/utils/permissions';

const POST_TYPES: {
  type: InstitutionalPostType;
  title: string;
  desc: string;
  icon: typeof Megaphone;
}[] = [
  {
    type: 'announcement',
    title: 'Announcement',
    desc: 'Official institutional circular, news, or policy update',
    icon: Megaphone,
  },
  {
    type: 'event',
    title: 'Campus Event',
    desc: 'Symposium, guest lecture, workshop, or alumni reunion',
    icon: Calendar,
  },
  {
    type: 'spotlight',
    title: 'Alumni Spotlight',
    desc: 'Alumni achievements, career success, and impact stories',
    icon: Sparkles,
  },
];

export default function CreateFeedPostScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const insets = useSafeAreaInsets();

  const [postType, setPostType] = useState<InstitutionalPostType>('announcement');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const canPublish = canPublishFeedPosts(profile);

  useEffect(() => {
    if (profile && !canPublishFeedPosts(profile)) {
      router.replace('/(tabs)');
    }
  }, [profile, router]);

  if (!canPublish) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.replace('/(tabs)')} style={styles.backButton}>
            <ArrowLeft size={22} color={BrandColors.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Publish Update</Text>
          <View style={{ width: 22 }} />
        </View>
        <View style={styles.restrictedContainer}>
          <ShieldAlert size={48} color={Colors.light.error} />
          <Text style={styles.restrictedTitle}>Access Restricted: Faculty & Admin Only</Text>
          <Text style={styles.restrictedText}>
            Publishing to the official institutional feed is restricted exclusively to authorized MSGI Faculty and Administrators.
          </Text>
          <TouchableOpacity style={styles.returnButton} onPress={() => router.replace('/(tabs)')}>
            <Text style={styles.returnButtonText}>Back to Home</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const handlePublish = async () => {
    if (!title.trim()) {
      Alert.alert('Missing Field', 'Please provide a title for the post or event.');
      return;
    }
    if (!body.trim()) {
      Alert.alert('Missing Field', 'Please write the announcement or event details.');
      return;
    }
    if (!user) return;

    try {
      setSubmitting(true);

      const payload = {
        author_id: user.id,
        post_type: postType,
        title: title.trim(),
        body: body.trim(),
        event_date:
          postType === 'event' && eventDate.trim()
            ? new Date(eventDate.trim()).toISOString()
            : null,
        event_location: postType === 'event' && eventLocation.trim() ? eventLocation.trim() : null,
        is_pinned: isPinned,
      };

      const { error } = await supabase.from('institutional_posts').insert(payload);

      if (error) {
        Alert.alert('Publish Error', error.message);
        return;
      }

      Alert.alert('Published!', 'Your post is now live on the institutional feed.', [
        { text: 'OK', onPress: () => router.replace('/(tabs)') },
      ]);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to publish post.');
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
          <Text style={styles.headerTitle}>Publish to Feed</Text>
          <View style={{ width: 22 }} />
        </View>

        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 24) + 60 }]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Post Type Selector */}
          <Text style={styles.sectionLabel}>Select Post Category *</Text>
          <View style={styles.typesRow}>
            {POST_TYPES.map((item) => {
              const isSelected = postType === item.type;
              const IconComp = item.icon;
              return (
                <TouchableOpacity
                  key={item.type}
                  style={[
                    styles.typeCard,
                    isSelected && styles.typeCardSelected,
                  ]}
                  onPress={() => setPostType(item.type)}
                  activeOpacity={0.8}
                >
                  <View
                    style={[
                      styles.typeIconBox,
                      isSelected && styles.typeIconBoxSelected,
                    ]}
                  >
                    <IconComp
                      size={18}
                      color={isSelected ? '#FFFFFF' : BrandColors.primary}
                    />
                  </View>
                  <Text
                    style={[
                      styles.typeTitle,
                      isSelected && styles.typeTitleSelected,
                    ]}
                  >
                    {item.title}
                  </Text>
                  <Text style={styles.typeDesc}>{item.desc}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Title */}
          <Text style={styles.inputLabel}>Headline / Title *</Text>
          <TextInput
            style={styles.textInput}
            placeholder={
              postType === 'event'
                ? 'e.g. Annual MSGI Alumni Meet & Innovation Conclave 2026'
                : 'e.g. Campus Placement Drive: Tier-1 Core Companies Announced'
            }
            placeholderTextColor={Colors.light.textSecondary}
            value={title}
            onChangeText={setTitle}
          />

          {/* Event Specific Inputs */}
          {postType === 'event' && (
            <View style={styles.eventInputsContainer}>
              <Text style={styles.inputLabel}>Event Date & Time (YYYY-MM-DD or readable date)</Text>
              <View style={styles.inputWithIcon}>
                <Clock size={18} color={Colors.light.textSecondary} />
                <TextInput
                  style={styles.iconInput}
                  placeholder="e.g. 2026-12-20 10:00 AM"
                  placeholderTextColor={Colors.light.textSecondary}
                  value={eventDate}
                  onChangeText={setEventDate}
                />
              </View>

              <Text style={styles.inputLabel}>Venue / Location</Text>
              <View style={styles.inputWithIcon}>
                <MapPin size={18} color={Colors.light.textSecondary} />
                <TextInput
                  style={styles.iconInput}
                  placeholder="e.g. MSGI Main Auditorium or Zoom Link"
                  placeholderTextColor={Colors.light.textSecondary}
                  value={eventLocation}
                  onChangeText={setEventLocation}
                />
              </View>
            </View>
          )}

          {/* Post Body */}
          <Text style={styles.inputLabel}>Details & Information *</Text>
          <TextInput
            style={[styles.textInput, styles.multilineInput]}
            placeholder="Write the full announcement, schedule details, registration instructions, or spotlight biography..."
            placeholderTextColor={Colors.light.textSecondary}
            value={body}
            onChangeText={setBody}
            multiline
            numberOfLines={6}
            textAlignVertical="top"
          />

          {/* Pin to Top Toggle */}
          <View style={styles.pinToggleCard}>
            <View style={styles.pinToggleInfo}>
              <View style={styles.pinTitleRow}>
                <Pin size={16} color={BrandColors.primary} />
                <Text style={styles.pinToggleTitle}>Pin to Top of Feed</Text>
              </View>
              <Text style={styles.pinToggleDesc}>
                Keeps this post prominently at the very top of the institutional home feed.
              </Text>
            </View>
            <Switch
              value={isPinned}
              onValueChange={setIsPinned}
              trackColor={{ false: '#E5E7EB', true: BrandColors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            style={[styles.publishButton, submitting && styles.publishButtonDisabled]}
            onPress={handlePublish}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <CheckCircle2 size={18} color="#FFFFFF" />
                <Text style={styles.publishButtonText}>Publish to Feed</Text>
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
  typesRow: {
    gap: 8,
    marginBottom: Spacing.four,
  },
  typeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
  },
  typeCardSelected: {
    borderColor: BrandColors.primary,
    backgroundColor: BrandColors.primarySoft,
  },
  typeIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  typeIconBoxSelected: {
    backgroundColor: BrandColors.primary,
  },
  typeTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.light.text,
    marginBottom: 2,
  },
  typeTitleSelected: {
    color: BrandColors.primary,
  },
  typeDesc: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    lineHeight: 16,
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
  eventInputsContainer: {
    marginTop: 2,
  },
  multilineInput: {
    minHeight: 120,
    paddingTop: 12,
  },
  pinToggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginTop: Spacing.four,
  },
  pinToggleInfo: {
    flex: 1,
    marginRight: Spacing.two,
  },
  pinTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  pinToggleTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.light.text,
  },
  pinToggleDesc: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    lineHeight: 16,
  },
  publishButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandColors.primary,
    borderRadius: BorderRadius.xl,
    paddingVertical: 14,
    marginTop: Spacing.five,
    gap: 8,
  },
  publishButtonDisabled: {
    opacity: 0.6,
  },
  publishButtonText: {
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
