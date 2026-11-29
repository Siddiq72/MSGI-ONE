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
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Search,
  Briefcase,
  Bookmark,
  BookmarkCheck,
  Plus,
  Building2,
  MapPin,
  Clock,
  DollarSign,
  GraduationCap,
  Sparkles,
  CheckCircle2,
  Clock4,
  XCircle,
  FileText,
  ChevronRight,
  Compass,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import {
  Opportunity,
  OpportunityCategory,
  OpportunityApplication,
} from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import { canCreateOpportunities, formatPosterRoleLabel } from '@/utils/permissions';

type MainTab = 'explore' | 'saved' | 'activity';
type CategoryFilter = 'all' | OpportunityCategory;

const CATEGORIES: { label: string; value: CategoryFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Internships', value: 'internship' },
  { label: 'Jobs', value: 'job' },
  { label: 'Mentorship', value: 'mentorship' },
  { label: 'Projects', value: 'project' },
];

const PAGE_SIZE = 25;

export default function OpportunitiesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, profile } = useAuth();

  const [activeTab, setActiveTab] = useState<MainTab>('explore');
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);

  // Data states
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [savedOpportunityIds, setSavedOpportunityIds] = useState<Set<string>>(new Set());
  const [savedOpportunities, setSavedOpportunities] = useState<Opportunity[]>([]);
  const [myApplications, setMyApplications] = useState<OpportunityApplication[]>([]);
  const [myPostings, setMyPostings] = useState<Opportunity[]>([]);
  const [activitySubTab, setActivitySubTab] = useState<'applied' | 'posted'>('applied');

  // RBAC: Only Faculty and Admin can create opportunities
  const canPost = canCreateOpportunities(profile);

  // Fetch all approved opportunities
  const fetchExploreOpportunities = useCallback(
    async (
      pageIndex: number = 0,
      isRefresh: boolean = false,
      category: CategoryFilter = selectedCategory,
      search: string = searchQuery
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
          .from('opportunities')
          .select(`
            id,
            title,
            description,
            organization,
            company_or_org,
            type,
            category,
            location_type,
            location,
            stipend_or_compensation,
            application_deadline,
            skills_required,
            application_url,
            posted_by,
            approval_status,
            status,
            created_at,
            creator:profiles!opportunities_posted_by_fkey (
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
          .or('status.eq.approved,approval_status.eq.approved')
          .order('created_at', { ascending: false });

        if (category !== 'all') {
          query = query.or(`category.eq.${category},type.eq.${category}`);
        }

        const trimmed = search.trim();
        if (trimmed) {
          const sanitized = trimmed.replace(/[%_,]/g, '');
          if (sanitized.length > 0) {
            query = query.or(
              `title.ilike.%${sanitized}%,organization.ilike.%${sanitized}%,company_or_org.ilike.%${sanitized}%,location.ilike.%${sanitized}%`
            );
          }
        }

        const { data, error } = await query.range(from, to);

        if (error) {
          console.error('Error fetching opportunities:', error.message);
          if (pageIndex === 0) setOpportunities([]);
          return;
        }

        const newOpps = (data as unknown as Opportunity[]) || [];

        setOpportunities((prev) => {
          if (pageIndex === 0 || isRefresh) {
            return newOpps;
          }
          const map = new Map(prev.map((item) => [item.id, item]));
          newOpps.forEach((item) => map.set(item.id, item));
          return Array.from(map.values());
        });

        setHasMore(newOpps.length === PAGE_SIZE);
        setPage(pageIndex);
      } catch (err) {
        console.error('Fetch opportunities error:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [selectedCategory, searchQuery]
  );

  // Fetch saved opportunities
  const fetchSavedOpportunities = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('saved_opportunities')
        .select(`
          opportunity_id,
          opportunity:opportunities (
            id,
            title,
            description,
            organization,
            company_or_org,
            type,
            category,
            location_type,
            location,
            stipend_or_compensation,
            application_deadline,
            skills_required,
            application_url,
            posted_by,
            approval_status,
            status,
            created_at,
            creator:profiles!opportunities_posted_by_fkey (
              id,
              full_name,
              role,
              batch_year,
              departments (code, name)
            )
          )
        `)
        .eq('user_id', user.id);

      if (error) {
        console.error('Error fetching saved opportunities:', error.message);
      } else {
        const ids = new Set<string>();
        const opps: Opportunity[] = [];
        (data || []).forEach((row: any) => {
          if (row.opportunity_id) ids.add(row.opportunity_id);
          if (row.opportunity) opps.push(row.opportunity as Opportunity);
        });
        setSavedOpportunityIds(ids);
        setSavedOpportunities(opps);
      }
    } catch (err) {
      console.error('Fetch saved opportunities error:', err);
    }
  }, [user]);

  // Fetch user's own applications
  const fetchMyApplications = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('opportunity_applications')
        .select(`
          id,
          opportunity_id,
          applicant_id,
          pitch_note,
          portfolio_or_resume_url,
          status,
          created_at,
          opportunity:opportunities (
            id,
            title,
            organization,
            company_or_org,
            category,
            type,
            location_type,
            location,
            stipend_or_compensation
          )
        `)
        .eq('applicant_id', user.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching my applications:', error.message);
      } else {
        setMyApplications((data as unknown as OpportunityApplication[]) || []);
      }
    } catch (err) {
      console.error('Fetch my applications error:', err);
    }
  }, [user]);

  // Fetch user's posted opportunities (for alumni / admin)
  const fetchMyPostings = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('opportunities')
        .select(`
          id,
          title,
          description,
          organization,
          company_or_org,
          type,
          category,
          location_type,
          location,
          stipend_or_compensation,
          application_deadline,
          skills_required,
          application_url,
          posted_by,
          approval_status,
          status,
          created_at
        `)
        .eq('posted_by', user.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching my postings:', error.message);
      } else {
        setMyPostings((data as unknown as Opportunity[]) || []);
      }
    } catch (err) {
      console.error('Fetch my postings error:', err);
    }
  }, [user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(0);
      setHasMore(true);
      fetchExploreOpportunities(0, false, selectedCategory, searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [selectedCategory, searchQuery, fetchExploreOpportunities]);

  useEffect(() => {
    fetchSavedOpportunities();
    fetchMyApplications();
    fetchMyPostings();
  }, [fetchSavedOpportunities, fetchMyApplications, fetchMyPostings]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setPage(0);
    setHasMore(true);
    await Promise.all([
      fetchExploreOpportunities(0, true, selectedCategory, searchQuery),
      fetchSavedOpportunities(),
      fetchMyApplications(),
      fetchMyPostings(),
    ]);
    setRefreshing(false);
  };

  const handleLoadMore = () => {
    if (loading || loadingMore || !hasMore) return;
    fetchExploreOpportunities(page + 1, false, selectedCategory, searchQuery);
  };

  const handleCategorySelect = (category: CategoryFilter) => {
    if (selectedCategory === category) return;
    setSelectedCategory(category);
    setPage(0);
    setHasMore(true);
  };

  // Toggle bookmark / save
  const handleToggleSave = async (oppId: string) => {
    if (!user) return;
    const isSaved = savedOpportunityIds.has(oppId);

    // Optimistic UI update
    setSavedOpportunityIds((prev) => {
      const next = new Set(prev);
      if (isSaved) {
        next.delete(oppId);
      } else {
        next.add(oppId);
      }
      return next;
    });

    try {
      if (isSaved) {
        await supabase
          .from('saved_opportunities')
          .delete()
          .eq('user_id', user.id)
          .eq('opportunity_id', oppId);
      } else {
        await supabase.from('saved_opportunities').insert({
          user_id: user.id,
          opportunity_id: oppId,
        });
      }
      // Silently refresh saved list
      fetchSavedOpportunities();
    } catch (err) {
      console.error('Error toggling save:', err);
      // Rollback on error
      fetchSavedOpportunities();
    }
  };

  const getCategoryColor = (category?: string | null) => {
    switch ((category || '').toLowerCase()) {
      case 'internship':
        return { bg: '#E0F2FE', text: '#0369A1' };
      case 'job':
        return { bg: '#DCFCE7', text: '#15803D' };
      case 'mentorship':
        return { bg: '#F3E8FF', text: '#7E22CE' };
      case 'project':
        return { bg: '#FEF3C7', text: '#B45309' };
      default:
        return { bg: BrandColors.primarySoft, text: BrandColors.primary };
    }
  };

  const renderOpportunityCard = (item: Opportunity) => {
    const isSaved = savedOpportunityIds.has(item.id);
    const cat = item.category || item.type || 'Opportunity';
    const catStyle = getCategoryColor(cat);
    const companyName = item.company_or_org || item.organization;

    return (
      <TouchableOpacity
        key={item.id}
        style={styles.card}
        activeOpacity={0.7}
        onPress={() => router.push(`/opportunity/${item.id}` as any)}
      >
        {/* Card Header: Category & Save button */}
        <View style={styles.cardTopRow}>
          <View style={[styles.categoryBadge, { backgroundColor: catStyle.bg }]}>
            <Text style={[styles.categoryBadgeText, { color: catStyle.text }]}>
              {cat.charAt(0).toUpperCase() + cat.slice(1)}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.bookmarkButton}
            onPress={(e) => {
              e.stopPropagation();
              handleToggleSave(item.id);
            }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            {isSaved ? (
              <BookmarkCheck size={20} color={BrandColors.primary} />
            ) : (
              <Bookmark size={20} color={Colors.light.textSecondary} />
            )}
          </TouchableOpacity>
        </View>

        {/* Title */}
        <Text style={styles.cardTitle}>{item.title}</Text>

        {/* Company / Organization */}
        {companyName && (
          <View style={styles.companyRow}>
            <Building2 size={14} color={Colors.light.textSecondary} />
            <Text style={styles.companyText}>{companyName}</Text>
          </View>
        )}

        {/* Meta badges: Location type, stipend, deadline */}
        <View style={styles.metaBadgesRow}>
          {item.location_type && (
            <View style={styles.metaBadge}>
              <MapPin size={12} color={Colors.light.textSecondary} />
              <Text style={styles.metaBadgeText}>
                {item.location_type.charAt(0).toUpperCase() + item.location_type.slice(1)}
                {item.location ? ` • ${item.location}` : ''}
              </Text>
            </View>
          )}

          {item.stipend_or_compensation && (
            <View style={styles.metaBadge}>
              <DollarSign size={12} color="#059669" />
              <Text style={[styles.metaBadgeText, { color: '#059669', fontWeight: '600' }]}>
                {item.stipend_or_compensation}
              </Text>
            </View>
          )}

          {item.application_deadline && (
            <View style={styles.metaBadge}>
              <Clock size={12} color={Colors.light.textSecondary} />
              <Text style={styles.metaBadgeText}>
                Ends {new Date(item.application_deadline).toLocaleDateString()}
              </Text>
            </View>
          )}
        </View>

        {/* Skills required preview */}
        {item.skills_required && item.skills_required.length > 0 && (
          <View style={styles.skillsRow}>
            {item.skills_required.slice(0, 3).map((skill, index) => (
              <View key={index} style={styles.skillPill}>
                <Text style={styles.skillPillText}>{skill}</Text>
              </View>
            ))}
            {item.skills_required.length > 3 && (
              <Text style={styles.moreSkillsText}>
                +{item.skills_required.length - 3} more
              </Text>
            )}
          </View>
        )}

        {/* Footer: Posted by profile */}
        <View style={styles.cardFooter}>
          <View style={styles.posterInfo}>
            <GraduationCap size={14} color={BrandColors.primary} />
            <Text style={styles.posterText}>
              {item.creator?.full_name ? item.creator.full_name : 'MSGI Network'}
              {item.creator ? ` • ${formatPosterRoleLabel(item.creator)}` : ''}
            </Text>
          </View>

          <View style={styles.viewDetailsRow}>
            <Text style={styles.viewDetailsText}>View Details</Text>
            <ChevronRight size={14} color={BrandColors.primary} />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderExploreHeader = () => (
    <View>
      {/* Search Bar */}
      <View style={styles.searchBar}>
        <Search size={18} color={Colors.light.textSecondary} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by title, company, or skills..."
          placeholderTextColor={Colors.light.textSecondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
          clearButtonMode="while-editing"
        />
      </View>

      {/* Category Filter Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryScroll}
      >
        {CATEGORIES.map((cat) => {
          const isSelected = selectedCategory === cat.value;
          return (
            <TouchableOpacity
              key={cat.value}
              style={[
                styles.categoryFilterPill,
                isSelected && styles.categoryFilterPillActive,
              ]}
              onPress={() => handleCategorySelect(cat.value)}
            >
              <Text
                style={[
                  styles.categoryFilterPillText,
                  isSelected && styles.categoryFilterPillTextActive,
                ]}
              >
                {cat.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerTextContainer}>
          <Text style={styles.headerTitle}>Opportunities Hub</Text>
          <Text style={styles.headerSubtitle}>
            Internships, career referrals & mentorship across MSGI
          </Text>
        </View>

        {canPost && (
          <TouchableOpacity
            style={styles.postButton}
            onPress={() => router.push('/opportunity/create' as any)}
            activeOpacity={0.8}
          >
            <Plus size={16} color="#FFFFFF" strokeWidth={2.4} />
            <Text style={styles.postButtonText}>Post</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Main Tabs (Explore / Saved / My Activity) */}
      <View style={styles.mainTabs}>
        <TouchableOpacity
          style={[styles.mainTabItem, activeTab === 'explore' && styles.mainTabItemActive]}
          onPress={() => setActiveTab('explore')}
        >
          <Compass
            size={16}
            color={activeTab === 'explore' ? BrandColors.primary : Colors.light.textSecondary}
          />
          <Text
            style={[
              styles.mainTabText,
              activeTab === 'explore' && styles.mainTabTextActive,
            ]}
          >
            Explore
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.mainTabItem, activeTab === 'saved' && styles.mainTabItemActive]}
          onPress={() => setActiveTab('saved')}
        >
          <Bookmark
            size={16}
            color={activeTab === 'saved' ? BrandColors.primary : Colors.light.textSecondary}
          />
          <Text
            style={[
              styles.mainTabText,
              activeTab === 'saved' && styles.mainTabTextActive,
            ]}
          >
            Saved ({savedOpportunityIds.size})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.mainTabItem, activeTab === 'activity' && styles.mainTabItemActive]}
          onPress={() => setActiveTab('activity')}
        >
          <FileText
            size={16}
            color={activeTab === 'activity' ? BrandColors.primary : Colors.light.textSecondary}
          />
          <Text
            style={[
              styles.mainTabText,
              activeTab === 'activity' && styles.mainTabTextActive,
            ]}
          >
            My Activity
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'explore' ? (
        <FlatList
          data={opportunities}
          renderItem={({ item }) => renderOpportunityCard(item)}
          keyExtractor={(item) => item.id}
          ItemSeparatorComponent={() => <View style={{ height: Spacing.three }} />}
          ListHeaderComponent={renderExploreHeader}
          ListEmptyComponent={
            loading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={BrandColors.primary} />
                <Text style={styles.loadingText}>Loading opportunities...</Text>
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Briefcase size={44} color={BrandColors.primarySoft} />
                <Text style={styles.emptyStateTitle}>No Opportunities Found</Text>
                <Text style={styles.emptyStateText}>
                  {searchQuery || selectedCategory !== 'all'
                    ? 'Try adjusting your search criteria or category filter.'
                    : 'No approved opportunities are currently active. Check back soon!'}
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
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) },
          ]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[BrandColors.primary]}
            />
          }
        >

        {/* TAB 2: SAVED */}
        {activeTab === 'saved' && (
          <View>
            {savedOpportunities.length === 0 ? (
              <View style={styles.emptyState}>
                <Bookmark size={44} color={BrandColors.primarySoft} />
                <Text style={styles.emptyStateTitle}>No Saved Opportunities</Text>
                <Text style={styles.emptyStateText}>
                  Bookmark roles and mentorship listings from the Explore tab to review and apply later.
                </Text>
              </View>
            ) : (
              <View style={styles.listContainer}>
                {savedOpportunities.map(renderOpportunityCard)}
              </View>
            )}
          </View>
        )}

        {/* TAB 3: MY ACTIVITY */}
        {activeTab === 'activity' && (
          <View>
            {/* Activity Sub-tabs */}
            <View style={styles.subTabRow}>
              <TouchableOpacity
                style={[
                  styles.subTabPill,
                  activitySubTab === 'applied' && styles.subTabPillActive,
                ]}
                onPress={() => setActivitySubTab('applied')}
              >
                <Text
                  style={[
                    styles.subTabPillText,
                    activitySubTab === 'applied' && styles.subTabPillTextActive,
                  ]}
                >
                  My Applications ({myApplications.length})
                </Text>
              </TouchableOpacity>

              {canPost && (
                <TouchableOpacity
                  style={[
                    styles.subTabPill,
                    activitySubTab === 'posted' && styles.subTabPillActive,
                  ]}
                  onPress={() => setActivitySubTab('posted')}
                >
                  <Text
                    style={[
                      styles.subTabPillText,
                      activitySubTab === 'posted' && styles.subTabPillTextActive,
                    ]}
                  >
                    Posted by Me ({myPostings.length})
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Applications List */}
            {activitySubTab === 'applied' && (
              <View>
                {myApplications.length === 0 ? (
                  <View style={styles.emptyState}>
                    <FileText size={44} color={BrandColors.primarySoft} />
                    <Text style={styles.emptyStateTitle}>No Applications Yet</Text>
                    <Text style={styles.emptyStateText}>
                      When you apply to internships or mentorship roles, you can track your status right here.
                    </Text>
                  </View>
                ) : (
                  myApplications.map((app) => {
                    const opp = app.opportunity;
                    const statusConfig = {
                      submitted: { label: 'Submitted', color: '#0369A1', bg: '#E0F2FE', icon: Clock4 },
                      shortlisted: { label: 'Shortlisted', color: '#7E22CE', bg: '#F3E8FF', icon: Sparkles },
                      accepted: { label: 'Accepted', color: '#15803D', bg: '#DCFCE7', icon: CheckCircle2 },
                      rejected: { label: 'Closed', color: Colors.light.error, bg: '#FEE2E2', icon: XCircle },
                    }[app.status] || { label: app.status, color: '#4B5563', bg: '#F3F4F6', icon: Clock4 };

                    const StatusIcon = statusConfig.icon;

                    return (
                      <TouchableOpacity
                        key={app.id}
                        style={styles.card}
                        onPress={() => router.push(`/opportunity/${app.opportunity_id}` as any)}
                      >
                        <View style={styles.cardTopRow}>
                          <View
                            style={[
                              styles.categoryBadge,
                              { backgroundColor: statusConfig.bg },
                            ]}
                          >
                            <StatusIcon size={12} color={statusConfig.color} />
                            <Text
                              style={[
                                styles.categoryBadgeText,
                                { color: statusConfig.color, marginLeft: 4 },
                              ]}
                            >
                              {statusConfig.label}
                            </Text>
                          </View>
                          <Text style={styles.dateText}>
                            {new Date(app.created_at).toLocaleDateString()}
                          </Text>
                        </View>

                        <Text style={styles.cardTitle}>{opp?.title || 'Opportunity'}</Text>
                        {(opp?.company_or_org || opp?.organization) && (
                          <Text style={styles.companyText}>
                            {opp?.company_or_org || opp?.organization}
                          </Text>
                        )}

                        <View style={styles.applicationNoteBox}>
                          <Text style={styles.noteLabel}>Your Pitch Note:</Text>
                          <Text style={styles.noteText} numberOfLines={2}>
                            {app.pitch_note}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            )}

            {/* Postings List (for creators) */}
            {activitySubTab === 'posted' && (
              <View>
                {myPostings.length === 0 ? (
                  <View style={styles.emptyState}>
                    <Briefcase size={44} color={BrandColors.primarySoft} />
                    <Text style={styles.emptyStateTitle}>No Posted Opportunities</Text>
                    <Text style={styles.emptyStateText}>
                      Share campus internships, projects, or full-time roles with students and fellow alumni.
                    </Text>
                  </View>
                ) : (
                  myPostings.map((opp) => {
                    const status = opp.status || opp.approval_status || 'pending';
                    const statusConfig = {
                      approved: { label: 'Live / Approved', color: '#15803D', bg: '#DCFCE7' },
                      pending: { label: 'Pending Review', color: '#B45309', bg: '#FEF3C7' },
                      rejected: { label: 'Rejected', color: Colors.light.error, bg: '#FEE2E2' },
                      closed: { label: 'Closed', color: '#6B7280', bg: '#F3F4F6' },
                    }[status] || { label: status, color: '#4B5563', bg: '#F3F4F6' };

                    return (
                      <TouchableOpacity
                        key={opp.id}
                        style={styles.card}
                        onPress={() => router.push(`/opportunity/${opp.id}` as any)}
                      >
                        <View style={styles.cardTopRow}>
                          <View
                            style={[
                              styles.categoryBadge,
                              { backgroundColor: statusConfig.bg },
                            ]}
                          >
                            <Text
                              style={[
                                styles.categoryBadgeText,
                                { color: statusConfig.color },
                              ]}
                            >
                              {statusConfig.label}
                            </Text>
                          </View>
                          <Text style={styles.dateText}>
                            {new Date(opp.created_at).toLocaleDateString()}
                          </Text>
                        </View>

                        <Text style={styles.cardTitle}>{opp.title}</Text>
                        {(opp.company_or_org || opp.organization) && (
                          <Text style={styles.companyText}>
                            {opp.company_or_org || opp.organization}
                          </Text>
                        )}

                        <View style={styles.cardFooter}>
                          <Text style={styles.manageApplicantsText}>
                            Tap to manage applicants & details
                          </Text>
                          <ChevronRight size={14} color={BrandColors.primary} />
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            )}
          </View>
        )}
        </ScrollView>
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
  },
  headerTextContainer: {
    flex: 1,
    marginRight: 12,
    paddingRight: 8,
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
  postButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BrandColors.primary,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: BorderRadius.lg,
    gap: 4,
    flexShrink: 0,
  },
  postButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  mainTabs: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
    paddingHorizontal: Spacing.four,
  },
  mainTabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 6,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  mainTabItemActive: {
    borderBottomColor: BrandColors.primary,
  },
  mainTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  mainTabTextActive: {
    color: BrandColors.primary,
    fontWeight: '700',
  },
  scrollContent: {
    padding: Spacing.four,
    paddingBottom: Spacing.six,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginBottom: Spacing.three,
  },
  searchInput: {
    flex: 1,
    marginLeft: Spacing.two,
    fontSize: 14,
    color: Colors.light.text,
  },
  categoryScroll: {
    paddingBottom: Spacing.three,
    gap: 8,
  },
  categoryFilterPill: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  categoryFilterPillActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  categoryFilterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  categoryFilterPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  listContainer: {
    gap: Spacing.three,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.sm,
  },
  categoryBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  bookmarkButton: {
    padding: 4,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.light.text,
    marginBottom: 4,
  },
  companyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  companyText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    fontWeight: '500',
  },
  metaBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.light.background,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    gap: 4,
  },
  metaBadgeText: {
    fontSize: 11,
    color: Colors.light.textSecondary,
  },
  skillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  skillPill: {
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  skillPillText: {
    fontSize: 11,
    color: BrandColors.primary,
    fontWeight: '600',
  },
  moreSkillsText: {
    fontSize: 11,
    color: Colors.light.textSecondary,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
    paddingTop: 10,
    marginTop: 2,
  },
  posterInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  posterText: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    fontWeight: '500',
  },
  viewDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewDetailsText: {
    fontSize: 12,
    color: BrandColors.primary,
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
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: Spacing.four,
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginTop: Spacing.two,
  },
  emptyStateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.light.text,
    marginTop: Spacing.three,
    marginBottom: 6,
  },
  emptyStateText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 300,
  },
  subTabRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.three,
  },
  subTabPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.lg,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  subTabPillActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  subTabPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  subTabPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  dateText: {
    fontSize: 11,
    color: Colors.light.textSecondary,
  },
  applicationNoteBox: {
    backgroundColor: Colors.light.background,
    borderRadius: BorderRadius.md,
    padding: 8,
    marginTop: 6,
  },
  noteLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.light.textSecondary,
    marginBottom: 2,
  },
  noteText: {
    fontSize: 12,
    color: Colors.light.text,
    lineHeight: 16,
  },
  manageApplicantsText: {
    fontSize: 12,
    color: BrandColors.primary,
    fontWeight: '600',
  },
});
