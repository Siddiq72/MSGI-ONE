import React, { useState, useEffect, useCallback, useRef } from 'react';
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
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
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
  Check,
  UserPlus,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Connection, Profile } from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import { getRoleDisplayLabel, getOrCreateDirectConversation } from '@/lib/chat';
import {
  canPerformInteractiveActions,
  promptPendingVerification,
} from '@/utils/permissions';

type ChatTab = 'direct' | 'cohorts';

interface CohortGroupItem {
  id: string;
  title: string;
  description: string;
  type: string;
  created_at: string;
  created_by?: string;
  member_count: number;
}

export default function MessagesScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState<ChatTab>('direct');
  const [loading, setLoading] = useState(false);

  // Direct connections
  const [connections, setConnections] = useState<Connection[]>([]);

  // Cohort groups
  const [cohortGroups, setCohortGroups] = useState<CohortGroupItem[]>([]);
  const [joinedGroupIds, setJoinedGroupIds] = useState<Set<string>>(new Set());

  // Create group modal state
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupCategory, setGroupCategory] = useState<'department' | 'batch' | 'tech_interest' | 'career'>('department');
  const [creatingGroup, setCreatingGroup] = useState(false);

  const cohortSyncChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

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

  // Load cohort groups from Supabase public.conversations (with default fallback & broadcast sync)
  const loadCohortGroups = useCallback(async () => {
    const deptCode = profile?.departments?.code || 'Campus';
    const batchYear = profile?.batch_year || 'Alumni';

    // Default institutional foundation cohort groups
    const defaultCohorts: CohortGroupItem[] = [
      {
        id: `cohort-dept-${deptCode.toLowerCase()}`,
        title: `${deptCode} Engineering Cohort`,
        description: `Official departmental network for ${deptCode} students and faculty`,
        type: 'department',
        created_at: new Date('2026-01-01').toISOString(),
        member_count: 42,
      },
      {
        id: `cohort-batch-${batchYear}`,
        title: `Class of ${batchYear} Network`,
        description: `Graduating cohort network for MSGI alumni & seniors`,
        type: 'batch',
        created_at: new Date('2026-01-01').toISOString(),
        member_count: 28,
      },
      {
        id: 'cohort-tech-ai-cloud',
        title: 'MSGI Tech & Cloud Innovators',
        description: 'Cross-departmental circle for software, AI, and systems architecture',
        type: 'tech_interest',
        created_at: new Date('2026-01-02').toISOString(),
        member_count: 65,
      },
      {
        id: 'cohort-placement-referrals',
        title: 'Campus Placements & Referrals',
        description: 'Direct opportunities, interview prep, and corporate introductions',
        type: 'career',
        created_at: new Date('2026-01-02').toISOString(),
        member_count: 91,
      },
    ];

    try {
      // 1. Query public.conversations where type = 'group'
      const { data: dbGroups, error } = await supabase
        .from('conversations')
        .select('id, title, type, created_by, created_at')
        .eq('type', 'group')
        .order('created_at', { ascending: false });

      if (error) {
        Alert.alert('Database Error (Conversations)', error.message);
      }

      let combined: CohortGroupItem[] = [...defaultCohorts];

      if (!error && dbGroups && dbGroups.length > 0) {
        const dbItems: CohortGroupItem[] = dbGroups.map((g: any) => ({
          id: String(g.id),
          title: g.title || 'Institutional Cohort',
          description: `MSGI Community Discussion Circle`,
          type: 'tech_interest',
          created_at: g.created_at,
          created_by: g.created_by,
          member_count: 1,
        }));

        // Merge DB groups, avoiding ID collision
        const dbIds = new Set(dbItems.map((item) => item.id));
        combined = [...dbItems, ...defaultCohorts.filter((d) => !dbIds.has(d.id))];
      }

      setCohortGroups((prev) => {
        // Keep any broadcasted groups already in memory
        const currentIds = new Set(combined.map((c) => c.id));
        const extra = prev.filter((p) => !currentIds.has(p.id));
        return [...extra, ...combined];
      });

      // 2. Query memberships if available
      if (user) {
        const { data: memberRows, error: memberErr } = await supabase
          .from('conversation_participants')
          .select('conversation_id')
          .eq('user_id', user.id);

        if (memberErr) {
          Alert.alert('Database Error (Memberships)', memberErr.message);
        }

        if (memberRows && memberRows.length > 0) {
          const joinedIds = new Set(memberRows.map((r: any) => String(r.conversation_id)));
          // Department and batch cohort are automatically joined by default
          joinedIds.add(`cohort-dept-${deptCode.toLowerCase()}`);
          joinedIds.add(`cohort-batch-${batchYear}`);
          setJoinedGroupIds(joinedIds);
        } else {
          setJoinedGroupIds(new Set([
            `cohort-dept-${deptCode.toLowerCase()}`,
            `cohort-batch-${batchYear}`,
          ]));
        }
      }
    } catch (err: any) {
      console.warn('Cohort groups fetch note:', err);
      Alert.alert('Load Groups Error', err?.message || 'Failed to load cohort groups');
      setCohortGroups(defaultCohorts);
      setJoinedGroupIds(new Set([
        `cohort-dept-${deptCode.toLowerCase()}`,
        `cohort-batch-${batchYear}`,
      ]));
    }
  }, [profile, user]);

  // Re-fetch connections and cohort groups when tab gains focus
  useFocusEffect(
    useCallback(() => {
      loadConnections();
      loadCohortGroups();
    }, [loadConnections, loadCohortGroups])
  );

  useEffect(() => {
    loadConnections();
    loadCohortGroups();

    // Polling fallback every 8 seconds to keep groups synchronized across devices
    const interval = setInterval(() => {
      loadConnections();
      loadCohortGroups();
    }, 8000);

    // Supabase Realtime broadcast channel to instantly share newly created cohort groups across active devices
    const syncChannel = supabase.channel('global-cohort-groups-sync', {
      config: { broadcast: { self: false } },
    });

    syncChannel.on('broadcast', { event: 'new_cohort_group' }, (payload) => {
      const newGroup = payload.payload as CohortGroupItem;
      if (newGroup && newGroup.id) {
        setCohortGroups((prev) => {
          if (prev.some((g) => g.id === newGroup.id)) return prev;
          return [newGroup, ...prev];
        });
      }
    });

    syncChannel.subscribe();
    cohortSyncChannelRef.current = syncChannel;

    return () => {
      clearInterval(interval);
      if (syncChannel) supabase.removeChannel(syncChannel);
    };
  }, [loadConnections, loadCohortGroups]);

  const isInteractive = canPerformInteractiveActions(profile);

  const handleOpenDirectChat = async (other: Profile) => {
    if (!user) return;
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    try {
      const conversationId = await getOrCreateDirectConversation(other.id);
      router.push({
        pathname: '/chat/[id]',
        params: { id: conversationId, name: other.full_name || 'Member', isGroup: 'false', otherUserId: other.id },
      });
    } catch (err: any) {
      console.error('Error starting direct chat:', err);
      Alert.alert('Chat Error', err?.message || 'Could not open direct chat.');
    }
  };

  const handleOpenCohortChat = (cohort: CohortGroupItem) => {
    router.push({
      pathname: '/chat/[id]',
      params: { id: cohort.id, name: cohort.title, isGroup: 'true' },
    });
  };

  // Join a Cohort Group action
  const handleJoinGroup = async (group: CohortGroupItem) => {
    if (!user) return;
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    try {
      // 1. Insert into public.conversation_participants
      const { error: partErr } = await supabase
        .from('conversation_participants')
        .insert({
          conversation_id: group.id,
          user_id: user.id,
          role: 'member',
          joined_at: new Date().toISOString(),
        });

      if (partErr) {
        Alert.alert('Join Failed', partErr.message);
        return;
      }

      // 2. Update local membership state immediately
      setJoinedGroupIds((prev) => new Set([...prev, String(group.id)]));
      setCohortGroups((prev) =>
        prev.map((g) => (g.id === group.id ? { ...g, member_count: g.member_count + 1 } : g))
      );

      // 3. Navigate into the cohort chat
      handleOpenCohortChat(group);
    } catch (err: any) {
      console.error('Join group error:', err);
      Alert.alert('Join Failed', err?.message || 'Could not join group.');
    }
  };

  // Create a new Cohort Group
  const handleCreateGroup = async () => {
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    if (!groupTitle.trim()) {
      Alert.alert('Group Title Required', 'Please enter a name for the new cohort group.');
      return;
    }

    try {
      setCreatingGroup(true);

      // 1. Attempt insert into public.conversations
      const { data: dbConv, error: convErr } = await supabase
        .from('conversations')
        .insert({
          type: 'group',
          title: groupTitle.trim(),
          created_by: user?.id,
          created_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (convErr) {
        Alert.alert('Group Creation Failed', convErr.message);
        return;
      }

      const generatedId = dbConv ? String(dbConv.id) : `cohort-${Date.now()}`;
      const newGroupItem: CohortGroupItem = {
        id: generatedId,
        title: groupTitle.trim(),
        description: groupDescription.trim() || `MSGI ${groupCategory.replace('_', ' ').toUpperCase()} Discussion Circle`,
        type: groupCategory,
        created_at: dbConv?.created_at || new Date().toISOString(),
        created_by: user?.id,
        member_count: 1,
      };

      // 2. Add creator to conversation_participants
      if (user) {
        const { error: creatorErr } = await supabase
          .from('conversation_participants')
          .insert({
            conversation_id: newGroupItem.id,
            user_id: user.id,
            role: 'admin',
            joined_at: new Date().toISOString(),
          });

        if (creatorErr) {
          Alert.alert('Membership Warning', creatorErr.message);
        }
      }

      // 3. Broadcast across devices instantly
      if (cohortSyncChannelRef.current) {
        cohortSyncChannelRef.current.send({
          type: 'broadcast',
          event: 'new_cohort_group',
          payload: newGroupItem,
        }).catch(() => {});
      }

      // 4. Update local state
      setCohortGroups((prev) => [newGroupItem, ...prev]);
      setJoinedGroupIds((prev) => new Set([...prev, newGroupItem.id]));

      setCreateModalVisible(false);
      setGroupTitle('');
      setGroupDescription('');

      Alert.alert('Group Created', `Cohort "${newGroupItem.title}" has been created!`);
      handleOpenCohortChat(newGroupItem);
    } catch (err: any) {
      console.error('Error creating group:', err);
      Alert.alert('Error', err.message || 'Could not create group.');
    } finally {
      setCreatingGroup(false);
    }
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
            style={[styles.createGroupButton, !isInteractive && { opacity: 0.55 }]}
            onPress={() => {
              if (!isInteractive) {
                promptPendingVerification(() => router.push('/(tabs)/profile'));
                return;
              }
              setCreateModalVisible(true);
            }}
            activeOpacity={0.8}
          >
            <Plus size={16} color="#FFFFFF" strokeWidth={2.5} />
            <Text style={styles.createGroupText}>New Group</Text>
          </TouchableOpacity>
        </View>
      </View>

      {!isInteractive && (
        <TouchableOpacity
          onPress={() => router.push('/(tabs)/profile')}
          activeOpacity={0.85}
          style={{
            marginHorizontal: Spacing.four,
            marginTop: Spacing.two,
            paddingHorizontal: 12,
            paddingVertical: 10,
            borderRadius: BorderRadius.md,
            backgroundColor: '#FEF3C7',
            borderWidth: 1,
            borderColor: '#FDE68A',
          }}
        >
          <Text style={{ fontSize: 12.5, fontWeight: '600', color: '#92400E', lineHeight: 18 }}>
            View-Only Mode: Messaging and Cohort Group creation are locked until verified. Tap here to upload your Degree Certificate on Profile.
          </Text>
        </TouchableOpacity>
      )}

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
        keyboardShouldPersistTaps="handled"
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
                        {getRoleDisplayLabel(other.role, other.verification_status)}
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

        {/* COHORT GROUPS (Discoverable across all accounts) */}
        {activeTab === 'cohorts' && (
          <View style={styles.listContainer}>
            {cohortGroups.map((group) => {
              const isJoined = joinedGroupIds.has(group.id);

              return (
                <View key={group.id} style={styles.cohortCard}>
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
                    <View style={styles.groupHeaderRow}>
                      <Text style={styles.cohortTitle} numberOfLines={1}>
                        {group.title}
                      </Text>
                      {isJoined && (
                        <View style={styles.joinedPill}>
                          <Check size={12} color={Colors.light.verified} strokeWidth={2.5} />
                          <Text style={styles.joinedPillText}>Joined</Text>
                        </View>
                      )}
                    </View>

                    <Text style={styles.cohortDescription} numberOfLines={2}>
                      {group.description}
                    </Text>

                    <View style={styles.groupMetaRow}>
                      <View style={styles.cohortTag}>
                        <Text style={styles.cohortTagText}>
                          {group.type.replace('_', ' ').toUpperCase()}
                        </Text>
                      </View>
                      <Text style={styles.memberCountText}>
                        {group.member_count} {group.member_count === 1 ? 'member' : 'members'}
                      </Text>
                    </View>
                  </View>

                  {/* Join or Open Chat Button */}
                  {isJoined ? (
                    <TouchableOpacity
                      style={styles.openGroupButton}
                      onPress={() => handleOpenCohortChat(group)}
                    >
                      <ChevronRight size={18} color={BrandColors.primary} />
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={styles.joinGroupButton}
                      onPress={() => handleJoinGroup(group)}
                    >
                      <UserPlus size={14} color="#FFFFFF" strokeWidth={2.2} />
                      <Text style={styles.joinGroupButtonText}>Join</Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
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
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setCreateModalVisible(false)}
          />
          <View
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <Text style={styles.modalTitle}>Create Cohort Group</Text>
            <Text style={styles.modalSubtitle}>
              Create a public institutional cohort group discoverable by all MSGI students and alumni.
            </Text>

            <Text style={styles.inputLabel}>Group Name</Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. MSGI Competitive Programming Circle"
              placeholderTextColor={Colors.light.textMuted}
              value={groupTitle}
              onChangeText={setGroupTitle}
            />

            <Text style={[styles.inputLabel, { marginTop: Spacing.three }]}>Description (Optional)</Text>
            <TextInput
              style={[styles.textInput, { height: 64, textAlignVertical: 'top' }]}
              placeholder="Brief details about topics, meetups, or goals..."
              placeholderTextColor={Colors.light.textMuted}
              value={groupDescription}
              onChangeText={setGroupDescription}
              multiline={true}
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
                style={[styles.modalSubmitButton, creatingGroup && styles.buttonDisabled]}
                onPress={handleCreateGroup}
                disabled={creatingGroup}
              >
                {creatingGroup ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalSubmitText}>Create Group</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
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
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cohortTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.text,
    flex: 1,
  },
  joinedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  joinedPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.light.verified,
  },
  cohortDescription: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  groupMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  cohortTag: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.light.surfaceSubtle,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  cohortTagText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  memberCountText: {
    fontSize: 11,
    color: Colors.light.textMuted,
  },
  openGroupButton: {
    padding: 6,
  },
  joinGroupButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
  },
  joinGroupButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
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
    lineHeight: 18,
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
    paddingVertical: 8,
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
  buttonDisabled: {
    opacity: 0.6,
  },
});
