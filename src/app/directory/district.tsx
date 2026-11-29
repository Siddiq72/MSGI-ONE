import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Search,
  MapPin,
  Building2,
  Calendar,
  ShieldCheck,
  ChevronRight,
  X,
} from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { Profile, UserRole } from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import { formatLocationString, toTitleCase } from '@/utils/locationParser';
import { formatPosterRoleLabel } from '@/utils/permissions';

export type LocationScope = 'all' | 'district' | 'state' | 'country';
type RoleFilter = 'all' | UserRole;

const SCOPE_OPTIONS: { label: string; value: LocationScope }[] = [
  { label: 'All Locations', value: 'all' },
  { label: 'District', value: 'district' },
  { label: 'State', value: 'state' },
  { label: 'Country', value: 'country' },
];

const ROLE_FILTERS: { label: string; value: RoleFilter }[] = [
  { label: 'All Roles', value: 'all' },
  { label: 'Students', value: 'student' },
  { label: 'Alumni', value: 'alumni' },
  { label: 'Faculty', value: 'faculty' },
  { label: 'Admin', value: 'admin' },
];

const PAGE_SIZE = 25;

export default function LocationDirectoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [scope, setScope] = useState<LocationScope>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState<RoleFilter>('all');
  const [selectedChip, setSelectedChip] = useState<string>('');

  // Dynamic quick-tap chips by scope
  const [quickChips, setQuickChips] = useState<string[]>([]);

  // Member profiles and pagination
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [page, setPage] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Search input dynamic placeholder
  const searchPlaceholder = (() => {
    switch (scope) {
      case 'district':
        return 'Type district name (e.g., Chennai, Madurai)...';
      case 'state':
        return 'Type state name (e.g., Tamil Nadu, Karnataka)...';
      case 'country':
        return 'Type country name (e.g., India, UAE, USA)...';
      case 'all':
      default:
        return 'Search by district, state, or country...';
    }
  })();

  // Fetch quick chips based on active scope
  const fetchQuickChips = useCallback(async (currentScope: LocationScope) => {
    try {
      if (currentScope === 'state') {
        const { data } = await supabase
          .from('profiles')
          .select('state')
          .not('state', 'is', null)
          .limit(80);

        const set = new Set<string>();
        if (data) {
          data.forEach((r) => {
            if (r.state && r.state.trim()) set.add(toTitleCase(r.state.trim()));
          });
        }
        ['Tamil Nadu', 'Karnataka', 'Kerala', 'Andhra Pradesh'].forEach((s) => set.add(s));
        setQuickChips(Array.from(set).slice(0, 10));
      } else if (currentScope === 'country') {
        const { data } = await supabase
          .from('profiles')
          .select('country')
          .not('country', 'is', null)
          .limit(80);

        const set = new Set<string>();
        if (data) {
          data.forEach((r) => {
            if (r.country && r.country.trim()) set.add(toTitleCase(r.country.trim()));
          });
        }
        ['India', 'United States', 'United Arab Emirates', 'Singapore'].forEach((c) => set.add(c));
        setQuickChips(Array.from(set).slice(0, 10));
      } else {
        // District / All Scope
        const { data } = await supabase
          .from('profiles')
          .select('district')
          .not('district', 'is', null)
          .limit(80);

        const set = new Set<string>();
        if (data) {
          data.forEach((r) => {
            if (r.district && r.district.trim()) set.add(toTitleCase(r.district.trim()));
          });
        }
        ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem'].forEach((d) => set.add(d));
        setQuickChips(Array.from(set).slice(0, 10));
      }
    } catch {
      setQuickChips(['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem']);
    }
  }, []);

  // Fetch profiles with pagination and scope matching
  const fetchProfiles = useCallback(
    async (pageIndex: number, isRefresh = false) => {
      try {
        if (pageIndex === 0 && !isRefresh) {
          setLoading(true);
        } else if (pageIndex > 0) {
          setLoadingMore(true);
        }

        const rawTarget = selectedChip || searchQuery.trim();
        const q = rawTarget.toLowerCase();

        let query = supabase
          .from('profiles')
          .select(
            `
            id,
            full_name,
            role,
            verification_status,
            department_id,
            batch_year,
            current_year,
            avatar_url,
            bio,
            company,
            designation,
            address,
            district,
            state,
            country,
            departments (
              code,
              name
            )
          `,
            { count: 'exact' }
          )
          .order('full_name', { ascending: true });

        // Apply Scope-based Location Query
        if (q) {
          if (scope === 'district') {
            query = query.ilike('district', `%${q}%`);
          } else if (scope === 'state') {
            query = query.ilike('state', `%${q}%`);
          } else if (scope === 'country') {
            query = query.ilike('country', `%${q}%`);
          } else {
            // 'all' scope: search across district, state, country, and address simultaneously
            query = query.or(
              `district.ilike.%${q}%,state.ilike.%${q}%,country.ilike.%${q}%,address.ilike.%${q}%`
            );
          }
        }

        // Apply Role Filter
        if (selectedRole !== 'all') {
          query = query.eq('role', selectedRole);
        }

        // Apply Pagination
        const from = pageIndex * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;
        query = query.range(from, to);

        const { data, count, error } = await query;

        if (error) {
          console.error('Error fetching location directory profiles:', error.message);
        } else {
          const list = (data || []) as unknown as Profile[];
          if (pageIndex === 0) {
            setProfiles(list);
          } else {
            setProfiles((prev) => [...prev, ...list]);
          }
          if (count !== null) setTotalCount(count);
          setHasMore(list.length === PAGE_SIZE);
          setPage(pageIndex);
        }
      } catch (err) {
        console.error('Failed to query location directory:', err);
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [scope, searchQuery, selectedChip, selectedRole]
  );

  // Re-fetch quick chips when scope changes
  useEffect(() => {
    fetchQuickChips(scope);
    setSelectedChip('');
  }, [scope, fetchQuickChips]);

  // Debounced query execution on filter/search change
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProfiles(0);
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchProfiles]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchQuickChips(scope);
    fetchProfiles(0, true);
  };

  const handleEndReached = () => {
    if (!loading && !loadingMore && hasMore) {
      fetchProfiles(page + 1);
    }
  };

  const handleSelectChip = (chip: string) => {
    if (selectedChip === chip) {
      setSelectedChip('');
    } else {
      setSelectedChip(chip);
      setSearchQuery('');
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setSelectedChip('');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            activeOpacity={0.8}
          >
            <ArrowLeft size={22} color={BrandColors.primary} />
          </TouchableOpacity>
          <View style={styles.headerTitleBox}>
            <Text style={styles.headerTitle}>Find People by Location</Text>
            <Text style={styles.headerSubtitle}>
              {totalCount} member{totalCount === 1 ? '' : 's'} available
            </Text>
          </View>
        </View>

        {/* Search Scope Filter Row */}
        <View style={styles.scopeSelectorContainer}>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={SCOPE_OPTIONS}
            keyExtractor={(item) => item.value}
            contentContainerStyle={styles.scopeList}
            renderItem={({ item }) => {
              const isSelected = scope === item.value;
              return (
                <TouchableOpacity
                  style={[styles.scopePill, isSelected && styles.scopePillActive]}
                  onPress={() => setScope(item.value)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[styles.scopePillText, isSelected && styles.scopePillTextActive]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
        </View>

        {/* Dynamic Search Bar Input */}
        <View style={styles.searchBarContainer}>
          <View style={styles.searchBar}>
            <Search size={18} color={BrandColors.primary} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder={searchPlaceholder}
              placeholderTextColor={Colors.light.textMuted}
              value={searchQuery}
              onChangeText={(text) => {
                setSearchQuery(text);
                if (selectedChip) setSelectedChip('');
              }}
              autoCapitalize="words"
              autoCorrect={false}
              clearButtonMode="while-editing"
            />
            {(searchQuery.length > 0 || selectedChip.length > 0) && (
              <TouchableOpacity onPress={handleClearSearch} style={styles.clearBtn}>
                <X size={16} color={Colors.light.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Quick-Tap Location Chips */}
        {quickChips.length > 0 && (
          <View style={styles.chipsContainer}>
            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              data={quickChips}
              keyExtractor={(item) => item}
              contentContainerStyle={styles.chipsList}
              renderItem={({ item }) => {
                const isSelected = selectedChip === item;
                return (
                  <TouchableOpacity
                    style={[styles.chip, isSelected && styles.chipSelected]}
                    onPress={() => handleSelectChip(item)}
                    activeOpacity={0.8}
                  >
                    <MapPin
                      size={12}
                      color={isSelected ? '#FFFFFF' : BrandColors.primary}
                      style={{ marginRight: 4 }}
                    />
                    <Text
                      style={[styles.chipText, isSelected && styles.chipTextSelected]}
                    >
                      {item}
                    </Text>
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        )}

        {/* Role Filters Row */}
        <View style={styles.roleFiltersContainer}>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={ROLE_FILTERS}
            keyExtractor={(item) => item.value}
            contentContainerStyle={styles.roleFiltersList}
            renderItem={({ item }) => {
              const isSelected = selectedRole === item.value;
              return (
                <TouchableOpacity
                  style={[styles.rolePill, isSelected && styles.rolePillActive]}
                  onPress={() => setSelectedRole(item.value)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.rolePillText, isSelected && styles.rolePillTextActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
        </View>

        {/* Member Directory List */}
        {loading && !refreshing && profiles.length === 0 ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={BrandColors.primary} />
            <Text style={styles.loadingText}>Searching members by location...</Text>
          </View>
        ) : profiles.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconBox}>
              <MapPin size={40} color={BrandColors.primary} />
            </View>
            <Text style={styles.emptyTitle}>No Members Found</Text>
            <Text style={styles.emptySubtitle}>
              {selectedChip || searchQuery.trim()
                ? `No MSGI members found matching "${selectedChip || searchQuery}". Try another district, state, or country.`
                : 'Enter a district, state, or country above to discover local students, faculty, and alumni.'}
            </Text>
          </View>
        ) : (
          <FlatList
            data={profiles}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: Math.max(insets.bottom, 24) + Spacing.four },
            ]}
            showsVerticalScrollIndicator={false}
            onEndReached={handleEndReached}
            onEndReachedThreshold={0.4}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                colors={[BrandColors.primary]}
              />
            }
            ListFooterComponent={
              loadingMore ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator size="small" color={BrandColors.primary} />
                </View>
              ) : undefined
            }
            renderItem={({ item }) => {
              const displayName = item.full_name || 'Member';
              const firstLetter = displayName.charAt(0).toUpperCase();
              const roleLabel = formatPosterRoleLabel(item);
              const deptCode = item.departments?.code;
              const formattedLocation = formatLocationString(item);

              return (
                <TouchableOpacity
                  style={styles.memberCard}
                  onPress={() => router.push(`/profile/${item.id}` as any)}
                  activeOpacity={0.85}
                >
                  {/* Avatar */}
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{firstLetter}</Text>
                  </View>

                  {/* Info Column */}
                  <View style={styles.memberInfo}>
                    <View style={styles.nameRow}>
                      <Text style={styles.memberName} numberOfLines={1}>
                        {displayName}
                      </Text>
                      {item.verification_status === 'verified' && (
                        <ShieldCheck size={14} color={Colors.light.verified} />
                      )}
                    </View>

                    {/* Role & Dept Badges */}
                    <View style={styles.badgeRow}>
                      <View style={styles.roleBadge}>
                        <Text style={styles.roleBadgeText}>{roleLabel}</Text>
                      </View>
                      {deptCode && (
                        <View style={styles.deptBadge}>
                          <Building2 size={11} color={BrandColors.primary} />
                          <Text style={styles.deptBadgeText}>{deptCode}</Text>
                        </View>
                      )}
                      {item.batch_year && (
                        <View style={styles.deptBadge}>
                          <Calendar size={11} color={BrandColors.primary} />
                          <Text style={styles.deptBadgeText}>
                            '{String(item.batch_year).slice(-2)}
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* Location Badge in Title Case */}
                    <View style={styles.locationRow}>
                      <MapPin size={13} color={BrandColors.primary} />
                      <Text style={styles.locationText} numberOfLines={1}>
                        {formattedLocation}
                      </Text>
                    </View>
                  </View>

                  {/* Arrow Action */}
                  <ChevronRight size={18} color={Colors.light.textMuted} />
                </TouchableOpacity>
              );
            }}
          />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  keyboardContainer: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  backButton: {
    padding: 6,
    marginRight: Spacing.two,
  },
  headerTitleBox: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: BrandColors.primary,
  },
  headerSubtitle: {
    fontSize: 11,
    color: Colors.light.textSecondary,
    marginTop: 1,
  },
  scopeSelectorContainer: {
    backgroundColor: '#FFFFFF',
    paddingTop: Spacing.two,
    paddingBottom: Spacing.one,
  },
  scopeList: {
    paddingHorizontal: Spacing.four,
    gap: 8,
  },
  scopePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  scopePillActive: {
    backgroundColor: BrandColors.primarySoft,
    borderColor: '#E9C4D7',
  },
  scopePillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  scopePillTextActive: {
    color: BrandColors.primary,
    fontWeight: '700',
  },
  searchBarContainer: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    backgroundColor: '#FFFFFF',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.light.background,
    borderRadius: BorderRadius.xl,
    paddingHorizontal: Spacing.three,
    borderWidth: 1,
    borderColor: Colors.light.border,
    height: 44,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.light.text,
    height: '100%',
  },
  clearBtn: {
    padding: 6,
  },
  chipsContainer: {
    backgroundColor: '#FFFFFF',
    paddingBottom: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  chipsList: {
    paddingHorizontal: Spacing.four,
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: '#E9C4D7',
  },
  chipSelected: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: BrandColors.primary,
  },
  chipTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  roleFiltersContainer: {
    backgroundColor: '#FFFFFF',
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  roleFiltersList: {
    paddingHorizontal: Spacing.four,
    gap: 8,
  },
  rolePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: '#F3F4F6',
  },
  rolePillActive: {
    backgroundColor: BrandColors.primary,
  },
  rolePillText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  rolePillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: Colors.light.textSecondary,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.six,
  },
  emptyIconBox: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.three,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.light.text,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
    maxWidth: 340,
  },
  listContent: {
    padding: Spacing.four,
    gap: 10,
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    borderWidth: 1,
    borderColor: Colors.light.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.three,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  memberInfo: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  memberName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.light.text,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  roleBadge: {
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  deptBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  deptBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  locationText: {
    fontSize: 11,
    fontWeight: '600',
    color: BrandColors.primary,
  },
  footerLoader: {
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
});
