import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  CheckCheck,
  Bell,
  Users,
  Briefcase,
  Megaphone,
  MessageSquare,
  Sparkles,
} from 'lucide-react-native';
import { useNotifications } from '@/context/NotificationContext';
import { Notification, NotificationType } from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';

type FilterTab = 'all' | 'unread' | 'application' | 'feed' | 'connection';

const FILTER_TABS: { label: string; value: FilterTab }[] = [
  { label: 'All', value: 'all' },
  { label: 'Unread', value: 'unread' },
  { label: 'Applications', value: 'application' },
  { label: 'Feed & Events', value: 'feed' },
  { label: 'Connections', value: 'connection' },
];

function formatTimeAgo(dateString: string): string {
  const now = new Date();
  const date = new Date(dateString);
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    notifications,
    unreadCount,
    loading,
    markAsRead,
    markAllAsRead,
    refreshNotifications,
  } = useNotifications();

  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshNotifications();
    setRefreshing(false);
  };

  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      if (activeTab === 'unread') return !item.is_read;
      if (activeTab === 'all') return true;
      return item.type === activeTab;
    });
  }, [notifications, activeTab]);

  const handleNotificationPress = async (item: Notification) => {
    if (!item.is_read) {
      await markAsRead(item.id);
    }

    // Dynamic routing based on notification type and reference_id
    if (item.type === 'application') {
      if (item.reference_id) {
        router.push(`/opportunity/${item.reference_id}` as any);
      } else {
        router.push('/(tabs)/opportunities' as any);
      }
    } else if (item.type === 'feed') {
      if (item.reference_id) {
        router.push(`/feed/${item.reference_id}` as any);
      } else {
        router.push('/(tabs)' as any);
      }
    } else if (item.type === 'connection') {
      router.push('/(tabs)/network' as any);
    } else if (item.type === 'message') {
      if (item.reference_id) {
        router.push(`/chat/${item.reference_id}` as any);
      } else {
        router.push('/(tabs)/messages' as any);
      }
    }
  };

  const getTypeConfig = (type: NotificationType | string) => {
    switch (type) {
      case 'application':
        return { icon: Briefcase, color: '#059669', bg: '#ECFDF5', label: 'Opportunity' };
      case 'feed':
        return { icon: Megaphone, color: '#BE185D', bg: '#FDF2F8', label: 'Feed & Events' };
      case 'connection':
        return { icon: Users, color: '#4F46E5', bg: '#EEF2FF', label: 'Connection' };
      case 'message':
        return { icon: MessageSquare, color: '#0284C7', bg: '#E0F2FE', label: 'Message' };
      default:
        return { icon: Sparkles, color: BrandColors.primary, bg: BrandColors.primarySoft, label: 'Notice' };
    }
  };

  const renderItem = ({ item }: { item: Notification }) => {
    const config = getTypeConfig(item.type);
    const IconComponent = config.icon;

    return (
      <TouchableOpacity
        style={[styles.notificationCard, !item.is_read && styles.notificationCardUnread]}
        onPress={() => handleNotificationPress(item)}
        activeOpacity={0.85}
      >
        {/* Left Icon Badge */}
        <View style={[styles.typeIconBox, { backgroundColor: config.bg }]}>
          <IconComponent size={20} color={config.color} strokeWidth={2.2} />
        </View>

        {/* Content */}
        <View style={styles.cardContent}>
          <View style={styles.cardHeaderRow}>
            <Text style={[styles.cardTypeLabel, { color: config.color }]}>
              {config.label}
            </Text>
            <Text style={styles.cardTimeText}>{formatTimeAgo(item.created_at)}</Text>
          </View>

          <Text
            style={[styles.cardTitle, !item.is_read && styles.cardTitleUnread]}
            numberOfLines={2}
          >
            {item.title}
          </Text>

          <Text style={styles.cardBody} numberOfLines={3}>
            {item.body}
          </Text>
        </View>

        {/* Unread dot indicator */}
        {!item.is_read && <View style={styles.unreadDot} />}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            accessibilityLabel="Go back"
            activeOpacity={0.8}
          >
            <ArrowLeft size={22} color={Colors.light.text} />
          </TouchableOpacity>
          <View>
            <View style={styles.titleRow}>
              <Text style={styles.headerTitle}>Notifications</Text>
              {unreadCount > 0 && (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadBadgeText}>{unreadCount} New</Text>
                </View>
              )}
            </View>
            <Text style={styles.headerSubtitle}>
              Activity alerts, application updates & mentions
            </Text>
          </View>
        </View>

        {/* Mark All as Read Action */}
        {unreadCount > 0 && (
          <TouchableOpacity
            style={styles.markAllBtn}
            onPress={markAllAsRead}
            activeOpacity={0.8}
          >
            <CheckCheck size={16} color={BrandColors.primary} strokeWidth={2.2} />
            <Text style={styles.markAllBtnText}>Mark read</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterTabsContainer}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={FILTER_TABS}
          keyExtractor={(item) => item.value}
          contentContainerStyle={styles.filterTabsList}
          renderItem={({ item }) => {
            const isSelected = activeTab === item.value;
            return (
              <TouchableOpacity
                style={[styles.filterTab, isSelected && styles.filterTabActive]}
                onPress={() => setActiveTab(item.value)}
                activeOpacity={0.8}
              >
                <Text
                  style={[styles.filterTabText, isSelected && styles.filterTabTextActive]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      {/* Notifications List */}
      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
          <Text style={styles.loadingText}>Loading notifications...</Text>
        </View>
      ) : filteredNotifications.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconBox}>
            <Bell size={42} color={BrandColors.primary} />
          </View>
          <Text style={styles.emptyTitle}>All Caught Up!</Text>
          <Text style={styles.emptyText}>
            {activeTab === 'unread'
              ? 'You have no unread notifications.'
              : 'You have no activity alerts right now. We will notify you when opportunities or announcements arrive.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredNotifications}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom, 24) }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[BrandColors.primary]}
            />
          }
        />
      )}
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
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.full,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: BrandColors.primary,
  },
  headerSubtitle: {
    fontSize: 11,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  unreadBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
    backgroundColor: '#FFE4E6',
  },
  unreadBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#E11D48',
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
    backgroundColor: BrandColors.primarySoft,
    flexShrink: 0,
  },
  markAllBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  filterTabsContainer: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  filterTabsList: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    gap: 8,
  },
  filterTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: '#F3F4F6',
  },
  filterTabActive: {
    backgroundColor: BrandColors.primary,
  },
  filterTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  filterTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  listContent: {
    padding: Spacing.four,
    gap: 10,
  },
  notificationCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  notificationCardUnread: {
    backgroundColor: '#FFFDFE',
    borderColor: '#FCE7F3',
  },
  typeIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardContent: {
    flex: 1,
    minWidth: 0,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  cardTypeLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  cardTimeText: {
    fontSize: 11,
    color: Colors.light.textSecondary,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.light.text,
    marginBottom: 4,
    lineHeight: 19,
  },
  cardTitleUnread: {
    fontWeight: '800',
    color: '#111827',
  },
  cardBody: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    lineHeight: 17,
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#E11D48',
    marginTop: 4,
    flexShrink: 0,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: Colors.light.textSecondary,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 60,
  },
  emptyIconBox: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: BrandColors.primary,
    marginBottom: 6,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 280,
  },
});
