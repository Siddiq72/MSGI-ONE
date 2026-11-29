import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Search,
  Users,
  ShieldCheck,
  Building2,
  Calendar,
  Briefcase,
  UserCheck,
  UserPlus,
  Clock,
  Check,
  X,
  MessageSquare,
  Sparkles,
  ChevronRight,
  MapPin,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Profile, Connection, IntentTag } from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import { getRoleDisplayLabel, getOrCreateDirectConversation } from '@/lib/chat';
import { formatLocationString } from '@/utils/locationParser';

type SubTab = 'discover' | 'requests';
type RoleFilter = 'all' | 'alumni' | 'student' | 'mentors';

const INTENT_TAGS: { label: string; value: IntentTag; description: string }[] = [
  { label: 'Mentorship', value: 'mentorship', description: 'Seeking or offering career / domain guidance' },
  { label: 'Career Guidance', value: 'career_guidance', description: 'Resume review, interviews & job search' },
  { label: 'Technical Discussion', value: 'technical_discussion', description: 'Tech stacks, architecture & core engineering' },
  { label: 'Networking', value: 'networking', description: 'Institutional connection & expanding network' },
  { label: 'Collaboration', value: 'collaboration', description: 'Projects, startups & hackathons' },
];

const PAGE_SIZE = 25;

export default function NetworkScreen() {
  const router = useRouter();
  const { user, profile: currentProfile } = useAuth();
  const insets = useSafeAreaInsets();

  const [subTab, setSubTab] = useState<SubTab>('discover');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'alumni' | 'student' | 'mentors'>('all');

  // Directory profiles
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);

  // Connections & Blocks
  const [connections, setConnections] = useState<Connection[]>([]);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);
  const [loadingConnections, setLoadingConnections] = useState(false);

  // Connect Modal state
  const [connectModalVisible, setConnectModalVisible] = useState(false);
  const [targetProfile, setTargetProfile] = useState<Profile | null>(null);
  const [selectedIntent, setSelectedIntent] = useState<IntentTag>('mentorship');
  const [introMessage, setIntroMessage] = useState('');
  const [sendingConnect, setSendingConnect] = useState(false);

  // 1. Fetch blocked users & existing connections
  const fetchConnectionsAndBlocks = useCallback(async () => {
    if (!user) return;
    try {
      setLoadingConnections(true);

      // Fetch blocks
      const { data: blocks } = await supabase
        .from('user_blocks')
        .select('blocked_id')
        .eq('blocker_id', user.id);

      const blockIds = blocks ? blocks.map((b: { blocked_id: string }) => b.blocked_id) : [];
      setBlockedUserIds(blockIds);

      // Fetch connections (sent or received)
      const { data: conns, error } = await supabase
        .from('connections')
        .select(`
          id,
          requester_id,
          recipient_id,
          status,
          intent_tag,
          intro_message,
          created_at,
          responded_at,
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
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching connections:', error.message);
      } else {
        setConnections((conns as unknown as Connection[]) || []);
      }
    } catch (err) {
      console.error('Failed to load connections:', err);
    } finally {
      setLoadingConnections(false);
    }
  }, [user]);

  // 2. Fetch discoverable profiles
  const fetchProfiles = useCallback(
    async (
      pageIndex: number = 0,
      isRefresh: boolean = false,
      role: RoleFilter = roleFilter,
      search: string = searchQuery
    ) => {
      if (!user) return;
      if (isRefresh) {
        setRefreshing(true);
      } else if (pageIndex === 0) {
        setLoadingProfiles(true);
      } else {
        setLoadingMore(true);
      }

      try {
        const from = pageIndex * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;

        let query = supabase
          .from('profiles')
          .select(`
            id,
            full_name,
            role,
            verification_status,
            department_id,
            batch_year,
            current_year,
            company,
            designation,
            address,
            district,
            state,
            city,
            country,
            skills,
            interests,
            bio,
            created_at,
            updated_at,
            departments (
              code,
              name
            )
          `)
          .neq('id', user.id)
          .order('created_at', { ascending: false });

        if (role === 'alumni') {
          query = query.eq('role', 'alumni');
        } else if (role === 'student') {
          query = query.eq('role', 'student');
        } else if (role === 'mentors') {
          query = query.not('skills', 'is', null).neq('skills', '{}');
        }

        const trimmed = search.trim();
        if (trimmed) {
          const sanitized = trimmed.replace(/[%_,]/g, '');
          if (sanitized.length > 0) {
            query = query.or(
              `full_name.ilike.%${sanitized}%,company.ilike.%${sanitized}%,district.ilike.%${sanitized}%,state.ilike.%${sanitized}%,country.ilike.%${sanitized}%,city.ilike.%${sanitized}%,designation.ilike.%${sanitized}%`
            );
          }
        }

        const { data, error } = await query.range(from, to);

        if (error) {
          console.error('Error fetching directory profiles:', error.message);
          if (pageIndex === 0) setProfiles([]);
          return;
        }

        const newProfiles = (data as unknown as Profile[]) || [];

        setProfiles((prev) => {
          if (pageIndex === 0 || isRefresh) {
            return newProfiles;
          }
          const map = new Map(prev.map((item) => [item.id, item]));
          newProfiles.forEach((item) => map.set(item.id, item));
          return Array.from(map.values());
        });

        setHasMore(newProfiles.length === PAGE_SIZE);
        setPage(pageIndex);
      } catch (err) {
        console.error('Failed to fetch directory profiles:', err);
      } finally {
        setLoadingProfiles(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [user, roleFilter, searchQuery]
  );

  useEffect(() => {
    fetchConnectionsAndBlocks();
  }, [fetchConnectionsAndBlocks]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(0);
      setHasMore(true);
      fetchProfiles(0, false, roleFilter, searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, roleFilter, fetchProfiles]);

  const handleRefresh = async () => {
    setPage(0);
    setHasMore(true);
    await Promise.all([
      fetchConnectionsAndBlocks(),
      fetchProfiles(0, true, roleFilter, searchQuery),
    ]);
  };

  const handleLoadMore = () => {
    if (loadingProfiles || loadingMore || !hasMore) return;
    fetchProfiles(page + 1, false, roleFilter, searchQuery);
  };

  // Map of profile ID -> Connection object for instant lookup
  const connectionMap = useMemo(() => {
    if (!user) return new Map<string, Connection>();
    const map = new Map<string, Connection>();
    for (const c of connections) {
      const otherId = c.requester_id === user.id ? c.recipient_id : c.requester_id;
      map.set(otherId, c);
    }
    return map;
  }, [connections, user]);

  // Filtered profiles for discovery (excluding blocked users)
  const displayProfiles = useMemo(() => {
    return profiles.filter((p) => !blockedUserIds.includes(p.id));
  }, [profiles, blockedUserIds]);

  // Pending incoming requests
  const incomingRequests = useMemo(() => {
    if (!user) return [];
    return connections.filter(
      (c) => c.recipient_id === user.id && c.status === 'pending'
    );
  }, [connections, user]);

  // Accepted connections
  const acceptedConnections = useMemo(() => {
    if (!user) return [];
    return connections.filter((c) => c.status === 'accepted');
  }, [connections, user]);

  // Open Connect Modal
  const handleOpenConnect = (p: Profile) => {
    setTargetProfile(p);
    setSelectedIntent('mentorship');
    setIntroMessage('');
    setConnectModalVisible(true);
  };

  // Submit Connection Request
  const handleSubmitConnect = async () => {
    if (!user || !targetProfile) return;
    try {
      setSendingConnect(true);
      const { error } = await supabase.from('connections').insert({
        requester_id: user.id,
        recipient_id: targetProfile.id,
        status: 'pending',
        intent_tag: selectedIntent,
        intro_message: introMessage.trim() || null,
        created_at: new Date().toISOString(),
      });

      if (error) {
        Alert.alert('Connection Request Error', error.message);
      } else {
        Alert.alert('Request Sent', `Connection request sent to ${targetProfile.full_name || 'member'}.`);
        setConnectModalVisible(false);
        setTargetProfile(null);
        await fetchConnectionsAndBlocks();
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to send connection request.');
    } finally {
      setSendingConnect(false);
    }
  };

  // Accept Connection
  const handleAcceptRequest = async (connId: string) => {
    try {
      const { error } = await supabase
        .from('connections')
        .update({
          status: 'accepted',
          responded_at: new Date().toISOString(),
        })
        .eq('id', connId);

      if (error) {
        Alert.alert('Error', error.message);
      } else {
        Alert.alert('Connected', 'Connection request accepted!');
        await fetchConnectionsAndBlocks();
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to accept connection.');
    }
  };

  // Decline Connection
  const handleDeclineRequest = async (connId: string) => {
    try {
      const { error } = await supabase
        .from('connections')
        .update({
          status: 'declined',
          responded_at: new Date().toISOString(),
        })
        .eq('id', connId);

      if (error) {
        Alert.alert('Error', error.message);
      } else {
        await fetchConnectionsAndBlocks();
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to decline connection.');
    }
  };

  // Message a connection (opens chat room with other user's id)
  const handleMessageUser = async (otherUser: Profile) => {
    if (!user) return;
    try {
      const conversationId = await getOrCreateDirectConversation(otherUser.id);
      router.push({
        pathname: '/chat/[id]',
        params: { id: conversationId, name: otherUser.full_name || 'Member', isGroup: 'false', otherUserId: otherUser.id },
      });
    } catch (err: any) {
      console.error('Error starting direct chat:', err);
      Alert.alert('Chat Error', err?.message || 'Could not open direct chat.');
    }
  };

  const renderDiscoverHeader = () => (
    <>
      {/* Search Bar */}
      <View style={styles.searchWrapper}>
        <Search size={18} color={Colors.light.textSecondary} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, company, skills, or city..."
          placeholderTextColor={Colors.light.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <X size={16} color={Colors.light.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        <TouchableOpacity
          style={[styles.filterChip, roleFilter === 'all' && styles.filterChipActive]}
          onPress={() => setRoleFilter('all')}
        >
          <Text style={[styles.filterChipText, roleFilter === 'all' && styles.filterChipTextActive]}>
            All Members
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filterChip, roleFilter === 'alumni' && styles.filterChipActive]}
          onPress={() => setRoleFilter('alumni')}
        >
          <ShieldCheck size={14} color={roleFilter === 'alumni' ? '#FFFFFF' : Colors.light.verified} />
          <Text style={[styles.filterChipText, roleFilter === 'alumni' && styles.filterChipTextActive]}>
            Verified Alumni
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filterChip, roleFilter === 'student' && styles.filterChipActive]}
          onPress={() => setRoleFilter('student')}
        >
          <Text style={[styles.filterChipText, roleFilter === 'student' && styles.filterChipTextActive]}>
            Students
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filterChip, roleFilter === 'mentors' && styles.filterChipActive]}
          onPress={() => setRoleFilter('mentors')}
        >
          <Sparkles size={14} color={roleFilter === 'mentors' ? '#FFFFFF' : BrandColors.primary} />
          <Text style={[styles.filterChipText, roleFilter === 'mentors' && styles.filterChipTextActive]}>
            Mentors
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </>
  );

  const renderProfileCard = ({ item: p }: { item: Profile }) => {
    const conn = connectionMap.get(p.id);
    const isVerified = p.role === 'alumni' && p.verification_status === 'verified';

    return (
      <TouchableOpacity
        key={p.id}
        style={styles.profileCard}
        activeOpacity={0.9}
        onPress={() => router.push({ pathname: '/profile/[id]', params: { id: p.id } })}
      >
        <View style={styles.profileCardHeader}>
          {/* Avatar */}
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {p.full_name ? p.full_name.charAt(0).toUpperCase() : 'M'}
            </Text>
          </View>

          {/* Info */}
          <View style={styles.profileInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.profileName} numberOfLines={1}>
                {p.full_name || 'MSGI Member'}
              </Text>
              {isVerified && (
                <ShieldCheck size={16} color={Colors.light.verified} strokeWidth={2.5} />
              )}
            </View>

            <Text style={styles.roleSubtext}>
              {getRoleDisplayLabel(p.role, p.verification_status)}
              {p.departments ? ` • ${p.departments.code}` : ''}
              {p.batch_year ? ` '${String(p.batch_year).slice(-2)}` : ''}
            </Text>

            {p.company && (
              <View style={styles.metaRow}>
                <Briefcase size={13} color={Colors.light.textSecondary} />
                <Text style={styles.companyText} numberOfLines={1}>
                  {p.designation ? `${p.designation} at ` : ''}{p.company}
                </Text>
              </View>
            )}

            {(p.district || p.city || p.state) && (
              <View style={styles.metaRow}>
                <MapPin size={13} color={BrandColors.primary} />
                <Text style={[styles.companyText, { color: BrandColors.primary, fontWeight: '600' }]} numberOfLines={1}>
                  {formatLocationString(p)}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Skills pills */}
        {p.skills && p.skills.length > 0 && (
          <View style={styles.skillsRow}>
            {p.skills.slice(0, 3).map((skill, idx) => (
              <View key={idx} style={styles.skillBadge}>
                <Text style={styles.skillText}>{skill}</Text>
              </View>
            ))}
            {p.skills.length > 3 && (
              <Text style={styles.moreSkillsText}>+{p.skills.length - 3} more</Text>
            )}
          </View>
        )}

        {/* Bottom Action Footer */}
        <View style={styles.cardFooter}>
          <TouchableOpacity
            style={styles.viewProfileLink}
            onPress={() => router.push({ pathname: '/profile/[id]', params: { id: p.id } })}
          >
            <Text style={styles.viewProfileText}>View Profile</Text>
            <ChevronRight size={14} color={BrandColors.primary} />
          </TouchableOpacity>

          {/* Connection Button */}
          {conn?.status === 'accepted' ? (
            <TouchableOpacity
              style={styles.messageButton}
              onPress={() => handleMessageUser(p)}
            >
              <MessageSquare size={14} color="#FFFFFF" />
              <Text style={styles.messageButtonText}>Message</Text>
            </TouchableOpacity>
          ) : conn?.status === 'pending' ? (
            <View style={styles.pendingBadge}>
              <Clock size={12} color={Colors.light.pending} />
              <Text style={styles.pendingBadgeText}>
                {conn.requester_id === user?.id ? 'Requested' : 'Pending Request'}
              </Text>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.connectButton}
              onPress={() => handleOpenConnect(p)}
            >
              <UserPlus size={14} color="#FFFFFF" strokeWidth={2} />
              <Text style={styles.connectButtonText}>Connect</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Institutional Top Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Network & Directory</Text>
        <Text style={styles.headerSubtitle}>Meenakshi Sundararajan Institutional Directory</Text>
      </View>

      {/* Sub-Tabs: Discover vs My Network */}
      <View style={styles.subTabBar}>
        <TouchableOpacity
          style={[styles.subTabButton, subTab === 'discover' && styles.subTabButtonActive]}
          onPress={() => setSubTab('discover')}
        >
          <Users
            size={16}
            color={subTab === 'discover' ? BrandColors.primary : Colors.light.textSecondary}
          />
          <Text
            style={[styles.subTabText, subTab === 'discover' && styles.subTabTextActive]}
          >
            Discover Directory
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.subTabButton, subTab === 'requests' && styles.subTabButtonActive]}
          onPress={() => setSubTab('requests')}
        >
          <UserCheck
            size={16}
            color={subTab === 'requests' ? BrandColors.primary : Colors.light.textSecondary}
          />
          <Text
            style={[styles.subTabText, subTab === 'requests' && styles.subTabTextActive]}
          >
            My Network {incomingRequests.length > 0 ? `(${incomingRequests.length})` : ''}
          </Text>
        </TouchableOpacity>
      </View>

      {/* SUB-TAB 1: DISCOVER DIRECTORY */}
      {subTab === 'discover' && (
        <FlatList
          data={displayProfiles}
          renderItem={renderProfileCard}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={renderDiscoverHeader}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          ListEmptyComponent={
            loadingProfiles ? (
              <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color={BrandColors.primary} />
                <Text style={styles.loadingText}>Loading MSGI directory...</Text>
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Users size={36} color={Colors.light.textMuted} />
                <Text style={styles.emptyTitle}>No Members Found</Text>
                <Text style={styles.emptySubtitle}>
                  Try adjusting your search criteria or role filters.
                </Text>
              </View>
            )
          }
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color={BrandColors.primary} />
              </View>
            ) : undefined
          }
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[BrandColors.primary]}
            />
          }
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) },
          ]}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* SUB-TAB 2: MY NETWORK & REQUESTS */}
      {subTab === 'requests' && (
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[BrandColors.primary]}
            />
          }
        >
          {/* Section: Incoming Requests */}
          <Text style={styles.sectionTitle}>
            Connection Requests ({incomingRequests.length})
          </Text>

          {incomingRequests.length === 0 ? (
            <View style={styles.emptyCard}>
              <UserCheck size={32} color={Colors.light.textMuted} />
              <Text style={styles.emptyTitle}>No Pending Requests</Text>
              <Text style={styles.emptySubtitle}>
                Incoming mentorship or connection requests from peers and alumni will appear here.
              </Text>
            </View>
          ) : (
            <View style={styles.cardList}>
              {incomingRequests.map((c) => {
                const requester = c.requester;
                return (
                  <View key={c.id} style={styles.requestCard}>
                    <View style={styles.profileCardHeader}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {requester?.full_name ? requester.full_name.charAt(0).toUpperCase() : 'M'}
                        </Text>
                      </View>
                      <View style={styles.profileInfo}>
                        <Text style={styles.profileName}>{requester?.full_name || 'Member'}</Text>
                        <Text style={styles.roleSubtext}>
                          {getRoleDisplayLabel(requester?.role, requester?.verification_status)}
                          {requester?.departments ? ` • ${requester.departments.code}` : ''}
                        </Text>
                        <View style={styles.intentBadge}>
                          <Text style={styles.intentBadgeText}>
                            {c.intent_tag.replace('_', ' ').toUpperCase()}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {c.intro_message && (
                      <View style={styles.introMessageBox}>
                        <Text style={styles.introMessageText}>&ldquo;{c.intro_message}&rdquo;</Text>
                      </View>
                    )}

                    <View style={styles.requestActionsRow}>
                      <TouchableOpacity
                        style={styles.acceptButton}
                        onPress={() => handleAcceptRequest(c.id)}
                      >
                        <Check size={16} color="#FFFFFF" strokeWidth={2.5} />
                        <Text style={styles.acceptButtonText}>Accept</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.declineButton}
                        onPress={() => handleDeclineRequest(c.id)}
                      >
                        <X size={16} color={Colors.light.textSecondary} strokeWidth={2} />
                        <Text style={styles.declineButtonText}>Decline</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Section: Accepted Connections */}
          <Text style={[styles.sectionTitle, { marginTop: Spacing.five }]}>
            My Connections ({acceptedConnections.length})
          </Text>

          {acceptedConnections.length === 0 ? (
            <View style={styles.emptyCard}>
              <Users size={32} color={Colors.light.textMuted} />
              <Text style={styles.emptyTitle}>No Connections Yet</Text>
              <Text style={styles.emptySubtitle}>
                Search the MSGI Discover Directory to expand your network.
              </Text>
            </View>
          ) : (
            <View style={styles.cardList}>
              {acceptedConnections.map((c) => {
                const other = c.requester_id === user?.id ? c.recipient : c.requester;
                if (!other) return null;

                return (
                  <View key={c.id} style={styles.connectedCard}>
                    <View style={styles.avatarSmall}>
                      <Text style={styles.avatarTextSmall}>
                        {other.full_name ? other.full_name.charAt(0).toUpperCase() : 'M'}
                      </Text>
                    </View>
                    <View style={styles.profileInfo}>
                      <Text style={styles.profileName}>{other.full_name || 'Member'}</Text>
                      <Text style={styles.roleSubtext}>
                        {getRoleDisplayLabel(other.role, other.verification_status)}
                        {other.departments ? ` • ${other.departments.code}` : ''}
                        {other.company ? ` • ${other.company}` : ''}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.chatIconButton}
                      onPress={() => handleMessageUser(other)}
                    >
                      <MessageSquare size={16} color={BrandColors.primary} />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}

      {/* CONNECT INTENT MODAL */}
      <Modal
        visible={connectModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setConnectModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setConnectModalVisible(false)}
          />
          <View
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <Text style={styles.modalTitle}>Connect with {targetProfile?.full_name}</Text>
            <Text style={styles.modalSubtitle}>
              Select the purpose of your connection request to set a clear foundation.
            </Text>

            {/* Intent Selector */}
            <Text style={styles.inputLabel}>Connection Purpose</Text>
            <View style={styles.intentList}>
              {INTENT_TAGS.map((item) => {
                const isSelected = selectedIntent === item.value;
                return (
                  <TouchableOpacity
                    key={item.value}
                    style={[styles.intentOption, isSelected && styles.intentOptionSelected]}
                    onPress={() => setSelectedIntent(item.value)}
                  >
                    <View style={[styles.radioCircle, isSelected && styles.radioCircleSelected]}>
                      {isSelected && <View style={styles.radioDot} />}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.intentLabel, isSelected && styles.intentLabelSelected]}>
                        {item.label}
                      </Text>
                      <Text style={styles.intentDescription}>{item.description}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Intro Message */}
            <Text style={[styles.inputLabel, { marginTop: Spacing.three }]}>
              Introductory Message (Optional)
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. Hi, I'm a final year CSE student interested in your work at Zoho..."
              placeholderTextColor={Colors.light.textMuted}
              multiline={true}
              numberOfLines={3}
              value={introMessage}
              onChangeText={setIntroMessage}
            />

            {/* Modal Actions */}
            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setConnectModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalSubmitButton, sendingConnect && styles.buttonDisabled]}
                onPress={handleSubmitConnect}
                disabled={sendingConnect}
              >
                {sendingConnect ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalSubmitText}>Send Request</Text>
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
  subTabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
    paddingHorizontal: Spacing.four,
  },
  subTabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  subTabButtonActive: {
    borderBottomColor: BrandColors.primary,
  },
  subTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  subTabTextActive: {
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
  searchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.three,
    height: 46,
    marginBottom: Spacing.three,
  },
  searchIcon: {
    marginRight: Spacing.two,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.light.text,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.four,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  filterChipActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  cardList: {
    gap: 12,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  profileCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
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
  profileInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  profileName: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.light.text,
  },
  roleSubtext: {
    fontSize: 12,
    fontWeight: '600',
    color: BrandColors.primary,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  companyText: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    flex: 1,
  },
  skillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  skillBadge: {
    backgroundColor: Colors.light.surfaceSubtle,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  skillText: {
    fontSize: 11,
    color: Colors.light.textSecondary,
    fontWeight: '500',
  },
  moreSkillsText: {
    fontSize: 11,
    color: Colors.light.textMuted,
    alignSelf: 'center',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.three,
    paddingTop: Spacing.two,
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
  },
  viewProfileLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewProfileText: {
    fontSize: 12,
    fontWeight: '600',
    color: BrandColors.primary,
  },
  connectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.md,
  },
  connectButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
  },
  pendingBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.light.pending,
  },
  messageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.light.verified,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.md,
  },
  messageButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.text,
    marginBottom: Spacing.three,
  },
  requestCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    elevation: 2,
  },
  intentBadge: {
    alignSelf: 'flex-start',
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 4,
  },
  intentBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  introMessageBox: {
    backgroundColor: Colors.light.surfaceSubtle,
    borderRadius: BorderRadius.sm,
    padding: Spacing.two,
    marginTop: 8,
  },
  introMessageText: {
    fontSize: 12,
    fontStyle: 'italic',
    color: Colors.light.text,
  },
  requestActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: Spacing.three,
  },
  acceptButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.light.verified,
    paddingVertical: 9,
    borderRadius: BorderRadius.md,
  },
  acceptButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  declineButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.light.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.light.border,
    paddingVertical: 9,
    borderRadius: BorderRadius.md,
  },
  declineButtonText: {
    color: Colors.light.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  connectedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: Spacing.three,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  avatarSmall: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTextSmall: {
    fontSize: 16,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  chatIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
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
  footerLoader: {
    paddingVertical: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.six,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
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
    marginTop: 2,
    maxWidth: 280,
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
    maxWidth: 480,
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
  intentList: {
    gap: 8,
  },
  intentOption: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.surfaceSubtle,
  },
  intentOptionSelected: {
    borderColor: BrandColors.primary,
    backgroundColor: BrandColors.primarySoft,
  },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: Colors.light.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  radioCircleSelected: {
    borderColor: BrandColors.primary,
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BrandColors.primary,
  },
  intentLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
  },
  intentLabelSelected: {
    color: BrandColors.primary,
    fontWeight: '700',
  },
  intentDescription: {
    fontSize: 11,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    padding: Spacing.three,
    height: 70,
    textAlignVertical: 'top',
    fontSize: 13,
    color: Colors.light.text,
  },
  modalActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: Spacing.four,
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
