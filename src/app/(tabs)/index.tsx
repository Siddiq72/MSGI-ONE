import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Share,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  GraduationCap,
  ShieldCheck,
  Building2,
  Users,
  Briefcase,
  MessageSquare,
  Sparkles,
  ArrowUpRight,
  Plus,
  Pin,
  Calendar,
  Clock,
  MapPin,
  Heart,
  Megaphone,
  Check,
  ChevronRight,
  Star,
  Bell,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationContext';
import { supabase } from '@/lib/supabase';
import {
  InstitutionalPost,
  InstitutionalPostType,
  EventRsvpStatus,
} from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import {
  canPublishFeedPosts,
  canPerformInteractiveActions,
  formatPosterRoleLabel,
  promptPendingVerification,
} from '@/utils/permissions';

type CategoryFilter = 'all' | InstitutionalPostType;

const CATEGORIES: { label: string; value: CategoryFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Announcements', value: 'announcement' },
  { label: 'Campus Events', value: 'event' },
  { label: 'Spotlights', value: 'spotlight' },
];

const PAGE_SIZE = 25;

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile, user } = useAuth();
  const { unreadCount } = useNotifications();

  const [posts, setPosts] = useState<InstitutionalPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');

  const canPublish = canPublishFeedPosts(profile);
  const isInteractive = canPerformInteractiveActions(profile);

  const fetchFeedPosts = useCallback(
    async (
      pageIndex: number = 0,
      isRefresh: boolean = false,
      category: CategoryFilter = selectedCategory
    ) => {
      if (isRefresh) {
        setRefreshing(true);
      } else if (pageIndex === 0) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }

      try {
        const from = pageIndex * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;

        let query = supabase
          .from('institutional_posts')
          .select(`
            id,
            author_id,
            post_type,
            title,
            body,
            event_date,
            event_location,
            is_pinned,
            created_at,
            author:profiles!institutional_posts_author_id_fkey (
              id,
              full_name,
              role,
              batch_year,
              company,
              designation,
              department_id,
              departments (code, name)
            )
          `)
          .order('is_pinned', { ascending: false })
          .order('created_at', { ascending: false });

        if (category !== 'all') {
          query = query.eq('post_type', category);
        }

        const { data: postsData, error: postsError } = await query.range(from, to);

        if (postsError) {
          console.error('Error fetching institutional posts:', postsError.message);
          if (pageIndex === 0) setPosts([]);
          return;
        }

        if (!postsData || postsData.length === 0) {
          if (pageIndex === 0) setPosts([]);
          setHasMore(false);
          setPage(pageIndex);
          return;
        }

        const postIds = postsData.map((p) => p.id);

        // 2. Fetch reactions for these posts
        const { data: reactionsData } = await supabase
          .from('post_reactions')
          .select('post_id, user_id')
          .in('post_id', postIds);

        // 3. Fetch comments count for these posts
        const { data: commentsData } = await supabase
          .from('post_comments')
          .select('id, post_id')
          .in('post_id', postIds);

        // 4. Fetch RSVPs for event posts
        const { data: rsvpsData } = await supabase
          .from('event_rsvps')
          .select('post_id, user_id, status')
          .in('post_id', postIds);

        // Calculate maps
        const reactionsCountMap = new Map<string, number>();
        const userReactedSet = new Set<string>();

        (reactionsData || []).forEach((r: { post_id: string; user_id: string }) => {
          reactionsCountMap.set(r.post_id, (reactionsCountMap.get(r.post_id) || 0) + 1);
          if (user && r.user_id === user.id) {
            userReactedSet.add(r.post_id);
          }
        });

        const commentsCountMap = new Map<string, number>();
        (commentsData || []).forEach((c: { post_id: string }) => {
          commentsCountMap.set(c.post_id, (commentsCountMap.get(c.post_id) || 0) + 1);
        });

        const rsvpGoingMap = new Map<string, number>();
        const rsvpInterestedMap = new Map<string, number>();
        const userRsvpMap = new Map<string, EventRsvpStatus>();

        (rsvpsData || []).forEach((r: { post_id: string; user_id: string; status: EventRsvpStatus }) => {
          if (r.status === 'going') {
            rsvpGoingMap.set(r.post_id, (rsvpGoingMap.get(r.post_id) || 0) + 1);
          } else if (r.status === 'interested') {
            rsvpInterestedMap.set(r.post_id, (rsvpInterestedMap.get(r.post_id) || 0) + 1);
          }
          if (user && r.user_id === user.id) {
            userRsvpMap.set(r.post_id, r.status);
          }
        });

        const enrichedPosts: InstitutionalPost[] = postsData.map((p: any) => ({
          ...p,
          reactions_count: reactionsCountMap.get(p.id) || 0,
          comments_count: commentsCountMap.get(p.id) || 0,
          has_reacted: userReactedSet.has(p.id),
          user_rsvp: userRsvpMap.get(p.id) || null,
          going_count: rsvpGoingMap.get(p.id) || 0,
          interested_count: rsvpInterestedMap.get(p.id) || 0,
        }));

        setPosts((prev) => {
          if (pageIndex === 0 || isRefresh) {
            return enrichedPosts;
          }
          const existingMap = new Map(prev.map((item) => [item.id, item]));
          enrichedPosts.forEach((item) => existingMap.set(item.id, item));
          return Array.from(existingMap.values());
        });

        setHasMore(postsData.length === PAGE_SIZE);
        setPage(pageIndex);
      } catch (err) {
        console.error('Unexpected error loading feed:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [user, selectedCategory]
  );

  useEffect(() => {
    fetchFeedPosts(0, false, selectedCategory);
  }, [fetchFeedPosts, selectedCategory]);

  const handleRefresh = async () => {
    setPage(0);
    setHasMore(true);
    await fetchFeedPosts(0, true, selectedCategory);
  };

  const handleLoadMore = () => {
    if (loading || loadingMore || !hasMore) return;
    fetchFeedPosts(page + 1, false, selectedCategory);
  };

  const handleCategorySelect = (category: CategoryFilter) => {
    if (selectedCategory === category) return;
    setSelectedCategory(category);
    setPage(0);
    setHasMore(true);
    fetchFeedPosts(0, false, category);
  };

  // Toggle Like / Reaction
  const handleToggleReaction = async (postId: string) => {
    if (!user) return;
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    const post = posts.find((p) => p.id === postId);
    if (!post) return;

    const nextReacted = !post.has_reacted;
    const nextCount = nextReacted
      ? (post.reactions_count || 0) + 1
      : Math.max(0, (post.reactions_count || 1) - 1);

    // Optimistic UI update
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, has_reacted: nextReacted, reactions_count: nextCount }
          : p
      )
    );

    try {
      if (nextReacted) {
        await supabase.from('post_reactions').insert({
          post_id: postId,
          user_id: user.id,
        });
      } else {
        await supabase
          .from('post_reactions')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id);
      }
    } catch (err) {
      console.error('Reaction toggle error:', err);
      fetchFeedPosts(0, true, selectedCategory);
    }
  };

  // Toggle Event RSVP
  const handleToggleRsvp = async (postId: string, newStatus: EventRsvpStatus) => {
    if (!user) return;
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    const post = posts.find((p) => p.id === postId);
    if (!post) return;

    const currentRsvp = post.user_rsvp;
    const isRemoving = currentRsvp === newStatus;

    // Optimistic UI update
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        let going = p.going_count || 0;
        let interested = p.interested_count || 0;

        if (currentRsvp === 'going') going = Math.max(0, going - 1);
        if (currentRsvp === 'interested') interested = Math.max(0, interested - 1);

        if (!isRemoving) {
          if (newStatus === 'going') going += 1;
          if (newStatus === 'interested') interested += 1;
        }

        return {
          ...p,
          user_rsvp: isRemoving ? null : newStatus,
          going_count: going,
          interested_count: interested,
        };
      })
    );

    try {
      if (isRemoving) {
        await supabase
          .from('event_rsvps')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id);
      } else {
        await supabase.from('event_rsvps').upsert({
          post_id: postId,
          user_id: user.id,
          status: newStatus,
        });
      }
    } catch (err) {
      console.error('RSVP toggle error:', err);
      fetchFeedPosts(0, true, selectedCategory);
    }
  };

  // Share post
  const handleSharePost = async (post: InstitutionalPost) => {
    try {
      await Share.share({
        title: post.title,
        message: `${post.title}\n\n${post.body}\n\nShared via MSGI One`,
      });
    } catch (err) {
      console.error('Share error:', err);
    }
  };

  const getPostTypeConfig = (type: InstitutionalPostType) => {
    switch (type) {
      case 'announcement':
        return { label: 'Announcement', icon: Megaphone, bg: '#FDF2F8', text: '#BE185D', border: '#FCE7F3' };
      case 'event':
        return { label: 'Campus Event', icon: Calendar, bg: '#E0F2FE', text: '#0284C7', border: '#BAE6FD' };
      case 'spotlight':
        return { label: 'Alumni Spotlight', icon: Sparkles, bg: '#F3E8FF', text: '#7E22CE', border: '#E9D5FF' };
      default:
        return { label: 'Update', icon: Star, bg: BrandColors.primarySoft, text: BrandColors.primary, border: '#FCE7F3' };
    }
  };

  const isVerifiedAlumni =
    profile?.role === 'alumni' && profile?.verification_status === 'verified';
  const roleDisplay = profile?.role
    ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1)
    : 'Member';

  const renderPostCard = (item: InstitutionalPost) => {
    const typeConfig = getPostTypeConfig(item.post_type);
    const TypeIcon = typeConfig.icon;
    const authorRoleLabel = formatPosterRoleLabel(item.author);

    return (
      <TouchableOpacity
        key={item.id}
        style={styles.postCard}
        activeOpacity={0.85}
        onPress={() => router.push(`/feed/${item.id}` as any)}
      >
        {/* Pinned Pill & Category Badge Row */}
        <View style={styles.postMetaTopRow}>
          <View style={styles.postTypeContainer}>
            <View style={[styles.postTypePill, { backgroundColor: typeConfig.bg, borderColor: typeConfig.border }]}>
              <TypeIcon size={12} color={typeConfig.text} />
              <Text style={[styles.postTypePillText, { color: typeConfig.text }]}>
                {typeConfig.label}
              </Text>
            </View>

            {item.is_pinned && (
              <View style={styles.pinnedPill}>
                <Pin size={11} color="#B45309" />
                <Text style={styles.pinnedPillText}>Pinned</Text>
              </View>
            )}
          </View>

          <Text style={styles.postDateText}>
            {new Date(item.created_at).toLocaleDateString()}
          </Text>
        </View>

        {/* Post Title */}
        <Text style={styles.postCardTitle}>{item.title}</Text>

        {/* Post Body Snippet */}
        <Text style={styles.postCardBody} numberOfLines={3}>
          {item.body}
        </Text>

        {/* Event-specific Metadata Box */}
        {item.post_type === 'event' && (
          <View style={styles.eventBox}>
            {item.event_date && (
              <View style={styles.eventDetailRow}>
                <Calendar size={14} color={BrandColors.primary} />
                <Text style={styles.eventDetailText}>
                  {new Date(item.event_date).toLocaleDateString(undefined, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
            )}

            {item.event_location && (
              <View style={styles.eventDetailRow}>
                <MapPin size={14} color={BrandColors.primary} />
                <Text style={styles.eventDetailText}>{item.event_location}</Text>
              </View>
            )}

            {/* Event RSVP Bar */}
            <View style={styles.rsvpRow}>
              <Text style={styles.rsvpStatsText}>
                {item.going_count || 0} Going • {item.interested_count || 0} Interested
              </Text>

              <View style={styles.rsvpButtonsGroup}>
                <TouchableOpacity
                  style={[
                    styles.rsvpButton,
                    item.user_rsvp === 'going' && styles.rsvpButtonGoingActive,
                  ]}
                  onPress={(e) => {
                    e.stopPropagation();
                    handleToggleRsvp(item.id, 'going');
                  }}
                >
                  {item.user_rsvp === 'going' && <Check size={12} color="#FFFFFF" />}
                  <Text
                    style={[
                      styles.rsvpButtonText,
                      item.user_rsvp === 'going' && styles.rsvpButtonTextActive,
                    ]}
                  >
                    Going
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.rsvpButton,
                    item.user_rsvp === 'interested' && styles.rsvpButtonInterestedActive,
                  ]}
                  onPress={(e) => {
                    e.stopPropagation();
                    handleToggleRsvp(item.id, 'interested');
                  }}
                >
                  <Text
                    style={[
                      styles.rsvpButtonText,
                      item.user_rsvp === 'interested' && styles.rsvpButtonTextActive,
                    ]}
                  >
                    Interested
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* Author Attribution */}
        <View style={styles.authorRow}>
          <View style={styles.authorAvatar}>
            <Text style={styles.authorAvatarText}>
              {item.author?.full_name ? item.author.full_name.charAt(0).toUpperCase() : 'M'}
            </Text>
          </View>
          <View style={styles.authorInfo}>
            <Text style={styles.authorName}>
              {item.author?.full_name || 'MSGI Administration'}
            </Text>
            <Text style={styles.authorRoleSub}>{authorRoleLabel}</Text>
          </View>
        </View>

        {/* Bottom Actions Row: Likes / Comments / View Details */}
        <View style={styles.postActionsFooter}>
          <TouchableOpacity
            style={styles.actionCountBtn}
            onPress={(e) => {
              e.stopPropagation();
              handleToggleReaction(item.id);
            }}
          >
            <Heart
              size={18}
              color={item.has_reacted ? BrandColors.primary : Colors.light.textSecondary}
              fill={item.has_reacted ? BrandColors.primary : 'transparent'}
            />
            <Text
              style={[
                styles.actionCountText,
                item.has_reacted && { color: BrandColors.primary, fontWeight: '700' },
              ]}
            >
              {item.reactions_count || 0}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionCountBtn}
            onPress={() => router.push(`/feed/${item.id}` as any)}
          >
            <MessageSquare size={17} color={Colors.light.textSecondary} />
            <Text style={styles.actionCountText}>{item.comments_count || 0}</Text>
          </TouchableOpacity>

          <View style={{ flex: 1 }} />

          <View style={styles.viewDiscussionRow}>
            <Text style={styles.viewDiscussionText}>Details & Discussion</Text>
            <ChevronRight size={14} color={BrandColors.primary} />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderHeader = () => (
    <>
      {/* Polished Institutional Welcome Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.brandRow}>
            <View style={styles.brandBadge}>
              <GraduationCap size={22} color="#FFFFFF" />
            </View>
            <View style={styles.brandTextContainer}>
              <Text style={styles.institutionName}>MSGI ONE</Text>
              <Text style={styles.campusSubtitle}>Meenakshi Sundararajan</Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            {/* Notification Bell Badge */}
            <TouchableOpacity
              style={styles.notificationBellBtn}
              onPress={() => router.push('/notifications' as any)}
              activeOpacity={0.8}
              accessibilityLabel="Notifications"
            >
              <Bell size={20} color={BrandColors.primary} strokeWidth={2.2} />
              {unreadCount > 0 && (
                <View style={styles.notificationBadge}>
                  <Text style={styles.notificationBadgeText}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            {/* Publish Button strictly gated for Faculty & Admin */}
            {canPublish && (
              <TouchableOpacity
                style={styles.publishButton}
                onPress={() => router.push('/feed/create' as any)}
                activeOpacity={0.8}
              >
                <Plus size={16} color="#FFFFFF" strokeWidth={2.4} />
                <Text style={styles.publishButtonText}>Publish</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* User Welcome Card */}
        <View style={styles.userCard}>
          <View style={styles.userCardHeader}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {profile?.full_name ? profile.full_name.charAt(0).toUpperCase() : 'M'}
              </Text>
            </View>
            <View style={styles.userInfo}>
              <Text style={styles.greeting}>Welcome back,</Text>
              <Text style={styles.userName} numberOfLines={1}>
                {profile?.full_name || user?.email?.split('@')[0] || 'Member'}
              </Text>
            </View>
          </View>

          {/* Badges Row */}
          <View style={styles.badgesRow}>
            {/* Role Badge */}
            <View
              style={[
                styles.roleBadge,
                profile?.role === 'admin'
                  ? styles.roleBadgeAdmin
                  : profile?.role === 'faculty'
                  ? styles.roleBadgeFaculty
                  : profile?.role === 'alumni'
                  ? styles.roleBadgeAlumni
                  : styles.roleBadgeStudent,
              ]}
            >
              <Text style={styles.roleBadgeText}>{roleDisplay}</Text>
            </View>

            {/* Verified Badge for verified alumni */}
            {isVerifiedAlumni && (
              <View style={styles.verifiedBadge}>
                <ShieldCheck size={14} color="#FFFFFF" strokeWidth={2.5} />
                <Text style={styles.verifiedBadgeText}>Verified Alumni</Text>
              </View>
            )}

            {/* Department Badge */}
            {profile?.departments?.code && (
              <View style={styles.departmentBadge}>
                <Building2 size={13} color={BrandColors.primary} />
                <Text style={styles.departmentBadgeText}>
                  {profile.departments.code}
                  {profile.batch_year ? ` '${String(profile.batch_year).slice(-2)}` : ''}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {/* Pending Verification Banner */}
      {profile?.verification_status === 'pending' && (
        <View style={styles.pendingBanner}>
          <Clock size={19} color="#B45309" style={styles.pendingBannerIcon} />
          <View style={styles.pendingBannerContent}>
            <Text style={styles.pendingBannerTitle}>Pending Verification</Text>
            <Text style={styles.pendingBannerSubtitle}>
              {profile?.role === 'faculty'
                ? 'Your Faculty account is awaiting approval from an MSGI Institutional Admin.'
                : 'Your account is awaiting approval from MSGI Faculty or Institutional Admin.'}
            </Text>
          </View>
        </View>
      )}

      {/* Quick Navigation Cards (Explore Network) */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Explore Network</Text>
        <View style={styles.quickNavRow}>
          {/* Mentors & Directory */}
          <TouchableOpacity
            style={styles.quickNavCard}
            onPress={() => router.push('/(tabs)/network')}
            activeOpacity={0.85}
          >
            <View style={[styles.cardIconBox, { backgroundColor: '#EEF2FF' }]}>
              <Users size={18} color="#4F46E5" />
            </View>
            <Text
              style={styles.quickNavCardTitle}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={1.15}
            >
              Directory
            </Text>
          </TouchableOpacity>

          {/* Jobs & Opportunities */}
          <TouchableOpacity
            style={styles.quickNavCard}
            onPress={() => router.push('/(tabs)/opportunities')}
            activeOpacity={0.85}
          >
            <View style={[styles.cardIconBox, { backgroundColor: '#ECFDF5' }]}>
              <Briefcase size={18} color="#059669" />
            </View>
            <Text
              style={styles.quickNavCardTitle}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={1.15}
            >
              Opportunities
            </Text>
          </TouchableOpacity>

          {/* Chat & Groups */}
          <TouchableOpacity
            style={styles.quickNavCard}
            onPress={() => router.push('/(tabs)/messages')}
            activeOpacity={0.85}
          >
            <View style={[styles.cardIconBox, { backgroundColor: BrandColors.primarySoft }]}>
              <MessageSquare size={18} color={BrandColors.primary} />
            </View>
            <Text
              style={styles.quickNavCardTitle}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={1.15}
            >
              Messaging
            </Text>
          </TouchableOpacity>
        </View>

        {/* Dedicated "Find People by Location" Feature Card */}
        <TouchableOpacity
          style={styles.districtFeatureCard}
          onPress={() => router.push('/directory/district' as any)}
          activeOpacity={0.88}
        >
          <View style={styles.districtIconBox}>
            <MapPin size={22} color={BrandColors.primary} strokeWidth={2.2} />
          </View>
          <View style={styles.districtContent}>
            <View style={styles.districtTitleRow}>
              <Text style={styles.districtTitle}>Find People by Location</Text>
              <View style={styles.districtNewBadge}>
                <Text style={styles.districtNewBadgeText}>NEW</Text>
              </View>
            </View>
            <Text style={styles.districtSubtitle}>
              Search students, alumni & faculty by district, state, or country
            </Text>
          </View>
          <ChevronRight size={18} color={BrandColors.primary} />
        </TouchableOpacity>
      </View>

      {/* Institutional Feed Section Header & Filter Pills */}
      <View style={styles.feedSection}>
        <View style={styles.feedHeaderRow}>
          <Text style={styles.sectionTitle}>Institutional Feed & Events</Text>
        </View>

        {/* Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterPillsScroll}
        >
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.value;
            return (
              <TouchableOpacity
                key={cat.value}
                style={[
                  styles.filterPill,
                  isSelected && styles.filterPillActive,
                ]}
                onPress={() => handleCategorySelect(cat.value)}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    isSelected && styles.filterPillTextActive,
                  ]}
                >
                  {cat.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    </>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={posts}
        renderItem={({ item }) => renderPostCard(item)}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        ItemSeparatorComponent={() => <View style={{ height: Spacing.three }} />}
        ListEmptyComponent={
          loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={BrandColors.primary} />
              <Text style={styles.loadingText}>Loading institutional feed...</Text>
            </View>
          ) : (
            <View style={styles.emptyFeedCard}>
              <Megaphone size={40} color={BrandColors.primarySoft} />
              <Text style={styles.emptyFeedTitle}>No Posts in this Category</Text>
              <Text style={styles.emptyFeedText}>
                Official announcements and campus events from MSGI faculty and administration will appear here.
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
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[BrandColors.primary]}
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    marginBottom: Spacing.four,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.three,
  },
  brandRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginRight: 10,
  },
  brandTextContainer: {
    flex: 1,
    minWidth: 0,
  },
  brandBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  institutionName: {
    fontSize: 18,
    fontWeight: '800',
    color: BrandColors.primary,
    letterSpacing: 0.8,
  },
  campusSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    color: Colors.light.textSecondary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  notificationBellBtn: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    flexShrink: 0,
  },
  notificationBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#E11D48',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  notificationBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    lineHeight: 12,
  },
  publishButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BrandColors.primary,
    paddingHorizontal: Spacing.three,
    paddingVertical: 7,
    borderRadius: BorderRadius.lg,
    gap: 4,
    flexShrink: 0,
  },
  publishButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  userCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  userCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  userInfo: {
    flex: 1,
  },
  greeting: {
    fontSize: 12,
    color: Colors.light.textSecondary,
  },
  userName: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.light.text,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: Spacing.three,
    paddingTop: Spacing.two,
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
  },
  roleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  roleBadgeAdmin: {
    backgroundColor: '#FEF3C7',
  },
  roleBadgeFaculty: {
    backgroundColor: '#E0E7FF',
  },
  roleBadgeAlumni: {
    backgroundColor: BrandColors.primarySoft,
  },
  roleBadgeStudent: {
    backgroundColor: '#F3F4F6',
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.light.text,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.light.verified,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    gap: 4,
  },
  verifiedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  departmentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.light.background,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    gap: 4,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  departmentBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: BrandColors.primary,
  },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    marginBottom: Spacing.three,
  },
  pendingBannerIcon: {
    marginTop: 2,
  },
  pendingBannerContent: {
    flex: 1,
  },
  pendingBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#92400E',
  },
  pendingBannerSubtitle: {
    fontSize: 12.5,
    color: '#92400E',
    marginTop: 2,
    lineHeight: 18,
  },
  section: {
    marginBottom: Spacing.four,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: BrandColors.primary,
    marginBottom: Spacing.two,
  },
  quickNavRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    gap: 10,
    width: '100%',
  },
  quickNavCard: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  quickNavCardTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.light.text,
    textAlign: 'center',
    width: '100%',
  },
  cardIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  districtFeatureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    marginTop: 10,
    borderWidth: 1.5,
    borderColor: '#E9C4D7',
    shadowColor: BrandColors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  districtIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    flexShrink: 0,
  },
  districtContent: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  districtTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  districtTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  districtNewBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  districtNewBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#B45309',
  },
  districtSubtitle: {
    fontSize: 11,
    color: Colors.light.textSecondary,
    lineHeight: 15,
  },
  feedSection: {
    marginTop: Spacing.two,
  },
  feedHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  filterPillsScroll: {
    paddingBottom: Spacing.three,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  filterPillActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  filterPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: Colors.light.textSecondary,
  },
  footerLoader: {
    paddingVertical: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyFeedCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    paddingVertical: Spacing.six,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  emptyFeedTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.light.text,
    textAlign: 'center',
    width: '100%',
    marginTop: 10,
    marginBottom: 4,
  },
  emptyFeedText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    width: '100%',
    lineHeight: 18,
    maxWidth: 300,
  },
  postsList: {
    gap: Spacing.three,
  },
  postCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  postMetaTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  postTypeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  postTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: 4,
  },
  postTypePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  pinnedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: BorderRadius.sm,
    gap: 3,
  },
  pinnedPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B45309',
  },
  postDateText: {
    fontSize: 11,
    color: Colors.light.textSecondary,
  },
  postCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.light.text,
    marginBottom: 6,
  },
  postCardBody: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    lineHeight: 19,
    marginBottom: 10,
  },
  eventBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
    gap: 6,
  },
  eventDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eventDetailText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.text,
  },
  rsvpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  rsvpStatsText: {
    fontSize: 11,
    color: Colors.light.textSecondary,
    fontWeight: '600',
  },
  rsvpButtonsGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  rsvpButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 4,
  },
  rsvpButtonGoingActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  rsvpButtonInterestedActive: {
    backgroundColor: '#0284C7',
    borderColor: '#0284C7',
  },
  rsvpButtonText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  rsvpButtonTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
    marginBottom: 10,
  },
  authorAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorAvatarText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  authorInfo: {
    flex: 1,
  },
  authorName: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.light.text,
  },
  authorRoleSub: {
    fontSize: 11,
    color: Colors.light.textSecondary,
  },
  postActionsFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
    paddingTop: 8,
    gap: 16,
  },
  actionCountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 2,
  },
  actionCountText: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    fontWeight: '600',
  },
  viewDiscussionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewDiscussionText: {
    fontSize: 12,
    fontWeight: '600',
    color: BrandColors.primary,
  },
});
