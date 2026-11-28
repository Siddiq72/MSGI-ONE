import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Modal,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  MessageSquare,
  Users,
  Plus,
  Building2,
  Calendar,
  Sparkles,
  ChevronRight,
  User,
  GraduationCap,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Conversation, Connection, Profile } from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';

type ChatTab = 'direct' | 'cohorts';

export default function MessagesScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();

  const [activeTab, setActiveTab] = useState<ChatTab>('direct');
  const [loading, setLoading] = useState(false);

  // Direct connections that can be messaged
  const [connections, setConnections] = useState<Connection[]>([]);

  // Cohort group list
  const [cohortGroups, setCohortGroups] = useState<{
    id: string;
    title: string;
    description: string;
    type: string;
    icon: string;
  }[]>([]);

  // Create group modal state
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupCategory, setGroupCategory] = useState<'department' | 'batch' | 'tech_interest' | 'career'>('department');
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Load user connections
  const loadConnections = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('connections')
        .select(`
          id,
          requester_id,
          recipient_id,
          status,
          intent_tag,
          created_at,
          requester:profiles!connections_requester_id_fkey (
            id, full_name, role, verification_status, batch_year, company, designation, department_id,
            departments (code, name)
          ),
          recipient:profiles!connections_recipient_id_fkey (
            id, full_name, role, verification_status, batch_year, company, designation, department_id,
            departments (code, name)
          )
        `)
        .or(`requester_id.eq.${user.id},recipient_id.eq.${user.id}`)
        .eq('status', 'accepted')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching chat connections:', error.message);
      } else {
        setConnections((data as unknown as Connection[]) || []);
      }
    } catch (err) {
      console.error('Failed to load chat connections:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  // Generate dynamic cohort groups based on user's department, batch, and general MSGI circles
  useEffect(() => {
    loadConnections();

    const deptCode = profile?.departments?.code || 'Campus';
    const batchYear = profile?.batch_year || 'Alumni';

    const defaultCohorts = [
      {
        id: `cohort-dept-${deptCode.toLowerCase()}`,
        title: `${deptCode} Engineering Cohort`,
        description: `Official departmental network for ${deptCode} students and faculty`,
        type: 'department',
        icon: 'building',
      },
      {
        id: `cohort-batch-${batchYear}`,
        title: `Class of ${batchYear} Network`,
        description: `Graduating cohort network for MSGI alumni & seniors`,
        type: 'batch',
        icon: 'calendar',
      },
      {
        id: 'cohort-tech-ai-cloud',
        title: 'MSGI Tech & Cloud Innovators',
        description: 'Cross-departmental circle for software, AI, and systems architecture',
        type: 'tech_interest',
        icon: 'sparkles',
      },
      {
        id: 'cohort-placement-referrals',
        title: 'Campus Placements & Referrals',
        description: 'Direct opportunities, interview prep, and corporate introductions',
        type: 'career',
        icon: 'briefcase',
      },
    ];

    setCohortGroups(defaultCohorts);
  }, [loadConnections, profile]);

  const handleOpenDirectChat = (other: Profile) => {
    router.push({
      pathname: '/chat/[id]',
      params: { id: other.id, name: other.full_name || 'Member', isGroup: 'false' },
    });
  };

  const handleOpenCohortChat = (cohort: { id: string; title: string }) => {
    router.push({
      pathname: '/chat/[id]',
      params: { id: cohort.id, name: cohort.title, isGroup: 'true' },
    });
  };

  const handleCreateGroup = () => {
    if (!groupTitle.trim()) {
      Alert.alert('Group Title Required', 'Please enter a name for the new cohort group.');
      return;
    }

    const newGroup = {
      id: `cohort-${Date.now()}`,
      title: groupTitle.trim(),
      description: `MSGI ${groupCategory.replace('_', ' ').toUpperCase()} Cohort Group`,
      type: groupCategory,
      icon: 'users',
    };

    setCohortGroups((prev) => [newGroup, ...prev]);
    setCreateModalVisible(false);
    setGroupTitle('');
    Alert.alert('Group Created', `Cohort "${newGroup.title}" has been created!`);
    handleOpenCohortChat(newGroup);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <View>
            <Text style={styles.headerTitle}>Messages & Groups</Text>
            <Text style={styles.headerSubtitle}>Direct Mentorship & Cohort Channels</Text>
          </View>
          <TouchableOpacity
            style={styles.createGroupButton}
            onPress={() => setCreateModalVisible(true)}
            activeOpacity={0.8}
          >
            <Plus size={16} color="#FFFFFF" strokeWidth={2.5} />
            <Text style={styles.createGroupText}>New Group</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Segmented Tab Bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'direct' && styles.tabButtonActive]}
          onPress={() => setActiveTab('direct')}
        >
          <User
            size={16}
            color={activeTab === 'direct' ? BrandColors.primary : Colors.light.textSecondary}
          />
          <Text style={[styles.tabText, activeTab === 'direct' && styles.tabTextActive]}>
            Direct Chats ({connections.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'cohorts' && styles.tabButtonActive]}
          onPress={() => setActiveTab('cohorts')}
        >
          <Users
            size={16}
            color={activeTab === 'cohorts' ? BrandColors.primary : Colors.light.textSecondary}
          />
          <Text style={[styles.tabText, activeTab === 'cohorts' && styles.tabTextActive]}>
            Cohort Groups ({cohortGroups.length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* DIRECT CHATS */}
        {activeTab === 'direct' && (
          <View style={styles.listContainer}>
            {loading ? (
              <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color={BrandColors.primary} />
                <Text style={styles.loadingText}>Loading conversations...</Text>
              </View>
            ) : connections.length === 0 ? (
              <View style={styles.emptyCard}>
                <MessageSquare size={36} color={Colors.light.textMuted} />
                <Text style={styles.emptyTitle}>No Direct Chats Yet</Text>
                <Text style={styles.emptySubtitle}>
                  Connect with alumni or student peers in the Network tab to start 1-on-1 conversations.
                </Text>
                <TouchableOpacity
                  style={styles.exploreButton}
                  onPress={() => router.push('/(tabs)/network')}
                >
                  <Text style={styles.exploreButtonText}>Browse Network Directory</Text>
                </TouchableOpacity>
              </View>
            ) : (
              connections.map((conn) => {
                const other = conn.requester_id === user?.id ? conn.recipient : conn.requester;
                if (!other) return null;

                return (
                  <TouchableOpacity
                    key={conn.id}
                    style={styles.chatCard}
                    activeOpacity={0.85}
                    onPress={() => handleOpenDirectChat(other)}
                  >
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {other.full_name ? other.full_name.charAt(0).toUpperCase() : 'M'}
                      </Text>
                    </View>

                    <View style={styles.chatCardInfo}>
                      <View style={styles.chatHeaderRow}>
                        <Text style={styles.chatName} numberOfLines={1}>
                          {other.full_name || 'Member'}
                        </Text>
                        <Text style={styles.chatMeta}>
                          {new Date(conn.created_at).toLocaleDateString()}
                        </Text>
                      </View>

                      <Text style={styles.chatSubtitle} numberOfLines={1}>
                        {other.role === 'alumni' ? 'Alumni' : 'Student'}
                        {other.departments ? ` • ${other.departments.code}` : ''}
                        {other.company ? ` • ${other.company}` : ''}
                      </Text>

                      <View style={styles.intentBadge}>
                        <Text style={styles.intentBadgeText}>
                          {conn.intent_tag.replace('_', ' ')}
                        </Text>
                      </View>
                    </View>

                    <ChevronRight size={18} color={Colors.light.textMuted} />
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        )}

        {/* COHORT GROUPS */}
        {activeTab === 'cohorts' && (
          <View style={styles.listContainer}>
            {cohortGroups.map((group) => (
              <TouchableOpacity
                key={group.id}
                style={styles.cohortCard}
                activeOpacity={0.85}
                onPress={() => handleOpenCohortChat(group)}
              >
                <View style={styles.cohortIconBox}>
                  {group.type === 'department' ? (
                    <Building2 size={22} color={BrandColors.primary} />
                  ) : group.type === 'batch' ? (
                    <Calendar size={22} color={BrandColors.primary} />
                  ) : group.type === 'tech_interest' ? (
                    <Sparkles size={22} color={BrandColors.primary} />
                  ) : (
                    <GraduationCap size={22} color={BrandColors.primary} />
                  )}
                </View>

                <View style={styles.chatCardInfo}>
                  <Text style={styles.cohortTitle} numberOfLines={1}>
                    {group.title}
                  </Text>
                  <Text style={styles.cohortDescription} numberOfLines={2}>
                    {group.description}
                  </Text>
                  <View style={styles.cohortTag}>
                    <Text style={styles.cohortTagText}>
                      {group.type.replace('_', ' ').toUpperCase()} COHORT
                    </Text>
                  </View>
                </View>

                <ChevronRight size={18} color={Colors.light.textMuted} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      {/* CREATE GROUP MODAL */}
      <Modal
        visible={createModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setCreateModalVisible(false)}
        >
          <View style={styles.modalCard} onStartShouldSetResponder={() => true}>
            <Text style={styles.modalTitle}>Create Cohort Group</Text>
            <Text style={styles.modalSubtitle}>
              Create a topic, batch, or interest-based discussion group for students and alumni.
            </Text>

            <Text style={styles.inputLabel}>Group Name</Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. MSGI Competitive Programming Club"
              placeholderTextColor={Colors.light.textMuted}
              value={groupTitle}
              onChangeText={setGroupTitle}
            />

            <Text style={[styles.inputLabel, { marginTop: Spacing.three }]}>Category</Text>
            <View style={styles.categoryRow}>
              {[
                { label: 'Department', value: 'department' },
                { label: 'Batch Year', value: 'batch' },
                { label: 'Tech Interest', value: 'tech_interest' },
                { label: 'Career / Jobs', value: 'career' },
              ].map((c) => (
                <TouchableOpacity
                  key={c.value}
                  style={[
                    styles.categoryChip,
                    groupCategory === c.value && styles.categoryChipActive,
                  ]}
                  onPress={() => setGroupCategory(c.value as any)}
                >
                  <Text
                    style={[
                      styles.categoryChipText,
                      groupCategory === c.value && styles.categoryChipTextActive,
                    ]}
                  >
                    {c.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setCreateModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSubmitButton}
                onPress={handleCreateGroup}
              >
                <Text style={styles.modalSubmitText}>Create Group</Text>
              </TouchableOpacity>
            </View>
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
  header: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    backgroundColor: '#FFFFFF',
  },
  headerTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: BrandColors.primary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  createGroupButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
  },
  createGroupText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
    paddingHorizontal: Spacing.four,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabButtonActive: {
    borderBottomColor: BrandColors.primary,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  tabTextActive: {
    color: BrandColors.primary,
    fontWeight: '700',
  },
  scrollContent: {
    padding: Spacing.four,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: Spacing.six,
  },
  listContainer: {
    gap: 10,
  },
  chatCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#E9C4D7',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  chatCardInfo: {
    flex: 1,
  },
  chatHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chatName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.text,
    flex: 1,
  },
  chatMeta: {
    fontSize: 11,
    color: Colors.light.textMuted,
    marginLeft: 6,
  },
  chatSubtitle: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  intentBadge: {
    alignSelf: 'flex-start',
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 4,
  },
  intentBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: BrandColors.primary,
    textTransform: 'capitalize',
  },
  cohortCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  cohortIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E9C4D7',
  },
  cohortTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.text,
  },
  cohortDescription: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  cohortTag: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.light.surfaceSubtle,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 4,
  },
  cohortTagText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  centerContainer: {
    padding: Spacing.six,
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    marginTop: 8,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.six,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginTop: Spacing.three,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.light.text,
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 300,
    lineHeight: 18,
  },
  exploreButton: {
    marginTop: Spacing.four,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: Spacing.four,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
  },
  exploreButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    width: '100%',
    maxWidth: 460,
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
    marginBottom: Spacing.three,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
    marginBottom: 6,
  },
  textInput: {
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.three,
    height: 44,
    fontSize: 14,
    color: Colors.light.text,
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.light.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  categoryChipActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  categoryChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  categoryChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  modalActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: Spacing.five,
  },
  modalCancelButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  modalSubmitButton: {
    backgroundColor: BrandColors.primary,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: BorderRadius.md,
  },
  modalSubmitText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
