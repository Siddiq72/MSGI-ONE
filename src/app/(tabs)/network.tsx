import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TextInput,
  TouchableOpacity,
  Pressable,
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
  SlidersHorizontal,
  ArrowUpDown,
  GraduationCap,
  Rocket,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Profile, Connection, IntentTag, Department } from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import {
  AdvancedFilterCriteria,
  COMMON_SKILLS,
  DIRECTORY_SORT_OPTIONS,
  DirectorySortOption,
  FilterMatchMode,
  INDUSTRY_DOMAINS,
  computeAlumniInsights,
  deduplicateAndNormalizeProfiles,
  getGraduationYear,
  matchesAdvancedFilters,
  parseSkillsInput,
  sortDirectoryProfiles,
} from '@/constants/alumniDirectory';
import { getRoleDisplayLabel, getOrCreateDirectConversation } from '@/lib/chat';
import { formatLocationString } from '@/utils/locationParser';
import {
  canPerformInteractiveActions,
  promptPendingVerification,
} from '@/utils/permissions';

type SubTab = 'discover' | 'requests';
type RoleFilter = 'all' | 'alumni' | 'student' | 'mentors';

const INTENT_TAGS: { label: string; value: IntentTag; description: string }[] = [
  { label: 'Mentorship', value: 'mentorship', description: 'Seeking or offering career / domain guidance' },
  { label: 'Career Guidance', value: 'career_guidance', description: 'Resume review, interviews & job search' },
  { label: 'Technical Discussion', value: 'technical_discussion', description: 'Tech stacks, architecture & core engineering' },
  { label: 'Networking', value: 'networking', description: 'Institutional connection & expanding network' },
  { label: 'Collaboration', value: 'collaboration', description: 'Projects, startups & hackathons' },
];

const PAGE_SIZE = 60;

export default function NetworkScreen() {
  const router = useRouter();
  const { user, profile: currentProfile } = useAuth();
  const insets = useSafeAreaInsets();

  const [subTab, setSubTab] = useState<SubTab>('discover');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'alumni' | 'student' | 'mentors'>('all');

  // Dedicated attribute filters (Profession, Company, District, State, Country + SOP filters)
  const [professionFilter, setProfessionFilter] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [industryDomainFilter, setIndustryDomainFilter] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [customSkillFilter, setCustomSkillFilter] = useState('');
  const [openToMentorshipOnly, setOpenToMentorshipOnly] = useState(false);
  const [entrepreneurOnly, setEntrepreneurOnly] = useState(false);
  const [higherStudiesOnly, setHigherStudiesOnly] = useState(false);
  const [filterMatchMode, setFilterMatchMode] = useState<FilterMatchMode>('AND');
  const [sortBy, setSortBy] = useState<DirectorySortOption>('name_asc');

  // Filter & Sort modal draft state
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [sortModalVisible, setSortModalVisible] = useState(false);
  const [draftProfession, setDraftProfession] = useState('');
  const [draftCompany, setDraftCompany] = useState('');
  const [draftDistrict, setDraftDistrict] = useState('');
  const [draftState, setDraftState] = useState('');
  const [draftCountry, setDraftCountry] = useState('');
  const [draftIndustryDomain, setDraftIndustryDomain] = useState('');
  const [draftSelectedSkills, setDraftSelectedSkills] = useState<string[]>([]);
  const [draftCustomSkill, setDraftCustomSkill] = useState('');
  const [draftOpenToMentorship, setDraftOpenToMentorship] = useState(false);
  const [draftEntrepreneur, setDraftEntrepreneur] = useState(false);
  const [draftHigherStudies, setDraftHigherStudies] = useState(false);
  const [draftMatchMode, setDraftMatchMode] = useState<FilterMatchMode>('AND');
  const [draftSortBy, setDraftSortBy] = useState<DirectorySortOption>('name_asc');

  // Departments lookup for department search matching
  const [departmentsList, setDepartmentsList] = useState<Department[]>([]);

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

  const activeCriteria: AdvancedFilterCriteria = useMemo(
    () => ({
      profession: professionFilter,
      company: companyFilter,
      district: districtFilter,
      state: stateFilter,
      country: countryFilter,
      industryDomain: industryDomainFilter,
      skills: selectedSkills,
      customSkill: customSkillFilter,
      openToMentorship: openToMentorshipOnly,
      isEntrepreneur: entrepreneurOnly,
      hasHigherStudies: higherStudiesOnly,
    }),
    [
      professionFilter,
      companyFilter,
      districtFilter,
      stateFilter,
      countryFilter,
      industryDomainFilter,
      selectedSkills,
      customSkillFilter,
      openToMentorshipOnly,
      entrepreneurOnly,
      higherStudiesOnly,
    ]
  );

  const hasAdvancedCriteria = useMemo(
    () =>
      Boolean(
        professionFilter.trim() ||
          companyFilter.trim() ||
          districtFilter.trim() ||
          stateFilter.trim() ||
          countryFilter.trim() ||
          industryDomainFilter.trim() ||
          selectedSkills.length > 0 ||
          customSkillFilter.trim() ||
          openToMentorshipOnly ||
          entrepreneurOnly ||
          higherStudiesOnly
      ),
    [
      professionFilter,
      companyFilter,
      districtFilter,
      stateFilter,
      countryFilter,
      industryDomainFilter,
      selectedSkills,
      customSkillFilter,
      openToMentorshipOnly,
      entrepreneurOnly,
      higherStudiesOnly,
    ]
  );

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
        // When advanced filters (especially OR mode / skill tags) are active,
        // fetch up to 250 matching records so client-side AND/OR + sorting is exhaustive.
        const useBroadWindow = hasAdvancedCriteria || sortBy !== 'name_asc';
        const effectivePageSize = useBroadWindow ? 250 : PAGE_SIZE;
        const from = pageIndex * effectivePageSize;
        const to = from + effectivePageSize - 1;

        let query = supabase
          .from('profiles')
          .select(`
            id,
            full_name,
            role,
            verification_status,
            department_id,
            batch_year,
            graduation_year,
            current_year,
            enrollment_number,
            profession,
            company,
            designation,
            industry_domain,
            is_entrepreneur,
            startup_name,
            higher_studies,
            open_to_mentorship,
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
          .neq('id', user.id);

        if (sortBy === 'grad_newest') {
          query = query
            .order('graduation_year', { ascending: false, nullsFirst: false })
            .order('batch_year', { ascending: false, nullsFirst: false })
            .order('full_name', { ascending: true });
        } else if (sortBy === 'grad_oldest') {
          query = query
            .order('graduation_year', { ascending: true, nullsFirst: false })
            .order('batch_year', { ascending: true, nullsFirst: false })
            .order('full_name', { ascending: true });
        } else if (sortBy === 'company_asc') {
          query = query
            .order('company', { ascending: true, nullsFirst: false })
            .order('full_name', { ascending: true });
        } else {
          query = query.order('full_name', { ascending: true });
        }

        if (role === 'alumni') {
          query = query.eq('role', 'alumni').eq('verification_status', 'verified');
        } else if (role === 'student') {
          query = query.eq('role', 'student');
        } else if (role === 'mentors') {
          query = query.or('open_to_mentorship.eq.true,skills.neq.{}');
        }

        const sanitize = (value: string) =>
          value.replace(/\s+/g, ' ').trim().replace(/[%_,]/g, '');

        // Apply strict DB-level filters in AND mode (in OR mode, we evaluate union client-side via matchesAdvancedFilters)
        if (filterMatchMode === 'AND') {
          const profVal = sanitize(professionFilter);
          if (profVal) query = query.ilike('profession', `%${profVal}%`);

          const compVal = sanitize(companyFilter);
          if (compVal) query = query.ilike('company', `%${compVal}%`);

          const distVal = sanitize(districtFilter);
          if (distVal) query = query.ilike('district', `%${distVal}%`);

          const stateVal = sanitize(stateFilter);
          if (stateVal) query = query.ilike('state', `%${stateVal}%`);

          const countryVal = sanitize(countryFilter);
          if (countryVal) query = query.ilike('country', `%${countryVal}%`);

          if (industryDomainFilter.trim()) {
            query = query.eq('industry_domain', industryDomainFilter.trim());
          }

          if (openToMentorshipOnly) {
            query = query.eq('open_to_mentorship', true);
          }

          if (entrepreneurOnly) {
            query = query.eq('is_entrepreneur', true);
          }

          if (higherStudiesOnly) {
            query = query.not('higher_studies', 'is', null).neq('higher_studies', '');
          }
        }

        const trimmed = search.trim();
        if (trimmed) {
          const sanitized = sanitize(trimmed);
          if (sanitized.length > 0) {
            const orParts = [
              `full_name.ilike.%${sanitized}%`,
              `profession.ilike.%${sanitized}%`,
              `company.ilike.%${sanitized}%`,
              `industry_domain.ilike.%${sanitized}%`,
              `startup_name.ilike.%${sanitized}%`,
              `higher_studies.ilike.%${sanitized}%`,
              `district.ilike.%${sanitized}%`,
              `state.ilike.%${sanitized}%`,
              `country.ilike.%${sanitized}%`,
              `city.ilike.%${sanitized}%`,
              `designation.ilike.%${sanitized}%`,
            ];

            if (/^\d{4}$/.test(sanitized)) {
              orParts.push(`batch_year.eq.${sanitized}`);
              orParts.push(`graduation_year.eq.${sanitized}`);
            }

            const lowerSearch = sanitized.toLowerCase();
            const matchingDeptIds = departmentsList
              .filter(
                (d) =>
                  d.code.toLowerCase().includes(lowerSearch) ||
                  d.name.toLowerCase().includes(lowerSearch)
              )
              .map((d) => d.id);
            if (matchingDeptIds.length > 0) {
              orParts.push(`department_id.in.(${matchingDeptIds.join(',')})`);
            }

            query = query.or(orParts.join(','));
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

        setHasMore(!useBroadWindow && newProfiles.length === PAGE_SIZE);
        setPage(pageIndex);
      } catch (err) {
        console.error('Failed to fetch directory profiles:', err);
      } finally {
        setLoadingProfiles(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [
      user,
      roleFilter,
      searchQuery,
      professionFilter,
      companyFilter,
      districtFilter,
      stateFilter,
      countryFilter,
      industryDomainFilter,
      openToMentorshipOnly,
      entrepreneurOnly,
      higherStudiesOnly,
      filterMatchMode,
      sortBy,
      hasAdvancedCriteria,
      departmentsList,
    ]
  );

  useEffect(() => {
    supabase
      .from('departments')
      .select('id, code, name')
      .then(({ data }) => {
        if (data) setDepartmentsList(data as Department[]);
      });
  }, []);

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

  // Deduplicated & normalized base profiles (memoized for instant <5ms filtering/sorting)
  const deduplicatedBaseProfiles = useMemo(() => {
    const unblocked = profiles.filter((p) => !blockedUserIds.includes(p.id));
    return deduplicateAndNormalizeProfiles(unblocked);
  }, [profiles, blockedUserIds]);

  const alumniInsights = useMemo(
    () => computeAlumniInsights(deduplicatedBaseProfiles),
    [deduplicatedBaseProfiles]
  );

  // Filtered & sorted profiles for discovery
  const displayProfiles = useMemo(() => {
    const filtered = deduplicatedBaseProfiles.filter((p) =>
      matchesAdvancedFilters(p, activeCriteria, filterMatchMode)
    );
    return sortDirectoryProfiles(filtered, sortBy);
  }, [deduplicatedBaseProfiles, activeCriteria, filterMatchMode, sortBy]);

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

  const isInteractive = canPerformInteractiveActions(currentProfile);

  // Open Connect Modal
  const handleOpenConnect = (p: Profile) => {
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    setTargetProfile(p);
    setSelectedIntent('mentorship');
    setIntroMessage('');
    setConnectModalVisible(true);
  };

  // Submit Connection Request
  const handleSubmitConnect = async () => {
    if (!user || !targetProfile) return;
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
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
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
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
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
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

  type ActiveFilterKey =
    | 'profession'
    | 'company'
    | 'district'
    | 'state'
    | 'country'
    | 'industryDomain'
    | 'customSkill'
    | 'openToMentorship'
    | 'isEntrepreneur'
    | 'hasHigherStudies'
    | `skill:${string}`;

  const activeFilterEntries = useMemo(() => {
    const entries: { key: ActiveFilterKey; label: string; value: string }[] = [];
    if (industryDomainFilter.trim()) {
      entries.push({
        key: 'industryDomain',
        label: 'Domain',
        value: industryDomainFilter.trim(),
      });
    }
    selectedSkills.forEach((sk) => {
      entries.push({ key: `skill:${sk}`, label: 'Skill', value: sk });
    });
    if (customSkillFilter.trim()) {
      entries.push({
        key: 'customSkill',
        label: 'Skills',
        value: customSkillFilter.trim(),
      });
    }
    if (openToMentorshipOnly) {
      entries.push({
        key: 'openToMentorship',
        label: 'Pathway',
        value: 'Open to Mentorship',
      });
    }
    if (entrepreneurOnly) {
      entries.push({
        key: 'isEntrepreneur',
        label: 'Pathway',
        value: 'Entrepreneur / Founder',
      });
    }
    if (higherStudiesOnly) {
      entries.push({
        key: 'hasHigherStudies',
        label: 'Pathway',
        value: 'Higher Studies',
      });
    }
    if (professionFilter.trim()) {
      entries.push({ key: 'profession', label: 'Profession', value: professionFilter.trim() });
    }
    if (companyFilter.trim()) {
      entries.push({ key: 'company', label: 'Company', value: companyFilter.trim() });
    }
    if (districtFilter.trim()) {
      entries.push({ key: 'district', label: 'District', value: districtFilter.trim() });
    }
    if (stateFilter.trim()) {
      entries.push({ key: 'state', label: 'State', value: stateFilter.trim() });
    }
    if (countryFilter.trim()) {
      entries.push({ key: 'country', label: 'Country', value: countryFilter.trim() });
    }
    return entries;
  }, [
    industryDomainFilter,
    selectedSkills,
    customSkillFilter,
    openToMentorshipOnly,
    entrepreneurOnly,
    higherStudiesOnly,
    professionFilter,
    companyFilter,
    districtFilter,
    stateFilter,
    countryFilter,
  ]);

  const handleOpenFilterModal = () => {
    setDraftProfession(professionFilter);
    setDraftCompany(companyFilter);
    setDraftDistrict(districtFilter);
    setDraftState(stateFilter);
    setDraftCountry(countryFilter);
    setDraftIndustryDomain(industryDomainFilter);
    setDraftSelectedSkills(selectedSkills);
    setDraftCustomSkill(customSkillFilter);
    setDraftOpenToMentorship(openToMentorshipOnly);
    setDraftEntrepreneur(entrepreneurOnly);
    setDraftHigherStudies(higherStudiesOnly);
    setDraftMatchMode(filterMatchMode);
    setDraftSortBy(sortBy);
    setFilterModalVisible(true);
  };

  const handleToggleDraftSkill = (skill: string) => {
    setDraftSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  };

  const handleApplyFilters = () => {
    setProfessionFilter(draftProfession.trim());
    setCompanyFilter(draftCompany.trim());
    setDistrictFilter(draftDistrict.trim());
    setStateFilter(draftState.trim());
    setCountryFilter(draftCountry.trim());
    setIndustryDomainFilter(draftIndustryDomain.trim());
    setSelectedSkills(draftSelectedSkills);
    setCustomSkillFilter(parseSkillsInput(draftCustomSkill).join(', '));
    setOpenToMentorshipOnly(draftOpenToMentorship);
    setEntrepreneurOnly(draftEntrepreneur);
    setHigherStudiesOnly(draftHigherStudies);
    setFilterMatchMode(draftMatchMode);
    setSortBy(draftSortBy);
    setFilterModalVisible(false);
  };

  const handleClearFilters = () => {
    setDraftProfession('');
    setDraftCompany('');
    setDraftDistrict('');
    setDraftState('');
    setDraftCountry('');
    setDraftIndustryDomain('');
    setDraftSelectedSkills([]);
    setDraftCustomSkill('');
    setDraftOpenToMentorship(false);
    setDraftEntrepreneur(false);
    setDraftHigherStudies(false);
    setDraftMatchMode('AND');
    setDraftSortBy('name_asc');

    setProfessionFilter('');
    setCompanyFilter('');
    setDistrictFilter('');
    setStateFilter('');
    setCountryFilter('');
    setIndustryDomainFilter('');
    setSelectedSkills([]);
    setCustomSkillFilter('');
    setOpenToMentorshipOnly(false);
    setEntrepreneurOnly(false);
    setHigherStudiesOnly(false);
    setFilterMatchMode('AND');
    setSortBy('name_asc');
    setFilterModalVisible(false);
  };

  const handleRemoveSingleFilter = (key: ActiveFilterKey) => {
    if (key === 'profession') setProfessionFilter('');
    else if (key === 'company') setCompanyFilter('');
    else if (key === 'district') setDistrictFilter('');
    else if (key === 'state') setStateFilter('');
    else if (key === 'country') setCountryFilter('');
    else if (key === 'industryDomain') setIndustryDomainFilter('');
    else if (key === 'customSkill') setCustomSkillFilter('');
    else if (key === 'openToMentorship') setOpenToMentorshipOnly(false);
    else if (key === 'isEntrepreneur') setEntrepreneurOnly(false);
    else if (key === 'hasHigherStudies') setHigherStudiesOnly(false);
    else if (key.startsWith('skill:')) {
      const target = key.slice(6);
      setSelectedSkills((prev) => prev.filter((s) => s !== target));
    }
  };

  const renderProfileCard = ({ item: p }: { item: Profile }) => {
    const conn = connectionMap.get(p.id);
    const isVerified = p.role === 'alumni' && p.verification_status === 'verified';
    const gradYear = getGraduationYear(p);
    const careerHeadline = p.profession
      ? p.company
        ? `${p.profession} at ${p.company}`
        : p.profession
      : p.company
      ? p.designation
        ? `${p.designation} at ${p.company}`
        : p.company
      : p.designation || null;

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
              {gradYear ? ` '${String(gradYear).slice(-2)}` : ''}
              {p.industry_domain ? ` • ${p.industry_domain}` : ''}
            </Text>

            {careerHeadline && (
              <View style={styles.metaRow}>
                <Briefcase size={13} color={Colors.light.textSecondary} />
                <Text style={styles.companyText} numberOfLines={1}>
                  {careerHeadline}
                </Text>
              </View>
            )}

            {(p.district || p.city || p.state || p.country) && (
              <View style={styles.metaRow}>
                <MapPin size={13} color={BrandColors.primary} />
                <Text
                  style={[styles.companyText, { color: BrandColors.primary, fontWeight: '600' }]}
                  numberOfLines={1}
                >
                  {formatLocationString(p)}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Pathway & Domain Badges */}
        {(p.open_to_mentorship || p.is_entrepreneur || Boolean(p.higher_studies)) && (
          <View style={styles.pathwayBadgesRow}>
            {p.open_to_mentorship && (
              <View style={[styles.pathwayPill, styles.mentorshipPill]}>
                <Sparkles size={11} color="#15803D" />
                <Text style={[styles.pathwayPillText, { color: '#15803D' }]}>
                  Open to Mentorship
                </Text>
              </View>
            )}
            {p.is_entrepreneur && (
              <View style={[styles.pathwayPill, styles.founderPill]}>
                <Rocket size={11} color="#9A3412" />
                <Text style={[styles.pathwayPillText, { color: '#9A3412' }]}>
                  {p.startup_name ? `Founder • ${p.startup_name}` : 'Entrepreneur / Founder'}
                </Text>
              </View>
            )}
            {Boolean(p.higher_studies) && (
              <View style={[styles.pathwayPill, styles.studiesPill]}>
                <GraduationCap size={11} color="#1D4ED8" />
                <Text style={[styles.pathwayPillText, { color: '#1D4ED8' }]} numberOfLines={1}>
                  {p.higher_studies}
                </Text>
              </View>
            )}
          </View>
        )}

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
              style={[styles.messageButton, !isInteractive && { opacity: 0.55 }]}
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
              style={[styles.connectButton, !isInteractive && { opacity: 0.55 }]}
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
        <View style={styles.discoverContainer}>
          {/* Fixed Search & Filter Header (kept mounted outside FlatList so keyboard stays open while typing) */}
          <View style={styles.discoverControls}>
            <View style={styles.searchRow}>
              <View style={styles.searchWrapper}>
                <Search size={18} color={Colors.light.textSecondary} style={styles.searchIcon} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search name, profession, company, location, batch..."
                  placeholderTextColor={Colors.light.textMuted}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setSearchQuery('')}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <X size={16} color={Colors.light.textSecondary} />
                  </TouchableOpacity>
                )}
              </View>

              <TouchableOpacity
                style={styles.sortModalBtn}
                onPress={() => setSortModalVisible(true)}
                activeOpacity={0.85}
                accessibilityLabel="Sort directory results"
              >
                <ArrowUpDown size={15} color={BrandColors.primary} />
                <Text style={styles.sortModalBtnText} numberOfLines={1}>
                  {DIRECTORY_SORT_OPTIONS.find((opt) => opt.value === sortBy)?.shortLabel || 'Sort'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.filterModalBtn,
                  activeFilterEntries.length > 0 && styles.filterModalBtnActive,
                ]}
                onPress={handleOpenFilterModal}
                activeOpacity={0.85}
                accessibilityLabel="Filter directory by domain, skills, pathways, profession, company, and location"
              >
                <SlidersHorizontal
                  size={18}
                  color={activeFilterEntries.length > 0 ? '#FFFFFF' : BrandColors.primary}
                />
                {activeFilterEntries.length > 0 && (
                  <View style={styles.filterCountBadge}>
                    <Text style={styles.filterCountText}>{activeFilterEntries.length}</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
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

              <TouchableOpacity
                style={[styles.filterChip, openToMentorshipOnly && styles.filterChipActive]}
                onPress={() => setOpenToMentorshipOnly((prev) => !prev)}
              >
                <Sparkles size={14} color={openToMentorshipOnly ? '#FFFFFF' : '#15803D'} />
                <Text style={[styles.filterChipText, openToMentorshipOnly && styles.filterChipTextActive]}>
                  Open to Mentorship
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.filterChip, entrepreneurOnly && styles.filterChipActive]}
                onPress={() => setEntrepreneurOnly((prev) => !prev)}
              >
                <Rocket size={14} color={entrepreneurOnly ? '#FFFFFF' : '#9A3412'} />
                <Text style={[styles.filterChipText, entrepreneurOnly && styles.filterChipTextActive]}>
                  Entrepreneur
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.filterChip, higherStudiesOnly && styles.filterChipActive]}
                onPress={() => setHigherStudiesOnly((prev) => !prev)}
              >
                <GraduationCap size={14} color={higherStudiesOnly ? '#FFFFFF' : '#1D4ED8'} />
                <Text style={[styles.filterChipText, higherStudiesOnly && styles.filterChipTextActive]}>
                  Higher Studies
                </Text>
              </TouchableOpacity>
            </ScrollView>

            {/* Compact Alumni Insights Summary Strip */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.insightsRow}
            >
              <TouchableOpacity
                style={[
                  styles.insightPill,
                  roleFilter === 'alumni' &&
                    !openToMentorshipOnly &&
                    !entrepreneurOnly &&
                    !higherStudiesOnly &&
                    styles.insightPillActive,
                ]}
                onPress={() => {
                  setRoleFilter('alumni');
                  setOpenToMentorshipOnly(false);
                  setEntrepreneurOnly(false);
                  setHigherStudiesOnly(false);
                }}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.insightCount,
                    roleFilter === 'alumni' &&
                      !openToMentorshipOnly &&
                      !entrepreneurOnly &&
                      !higherStudiesOnly &&
                      styles.insightTextActive,
                  ]}
                >
                  {alumniInsights.totalAlumni}
                </Text>
                <Text
                  style={[
                    styles.insightLabel,
                    roleFilter === 'alumni' &&
                      !openToMentorshipOnly &&
                      !entrepreneurOnly &&
                      !higherStudiesOnly &&
                      styles.insightTextActive,
                  ]}
                >
                  Total Alumni
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.insightPill, openToMentorshipOnly && styles.insightPillActive]}
                onPress={() => setOpenToMentorshipOnly((prev) => !prev)}
                activeOpacity={0.8}
              >
                <Text style={[styles.insightCount, openToMentorshipOnly && styles.insightTextActive]}>
                  {alumniInsights.openToMentorship}
                </Text>
                <Text style={[styles.insightLabel, openToMentorshipOnly && styles.insightTextActive]}>
                  Open to Mentorship
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.insightPill, entrepreneurOnly && styles.insightPillActive]}
                onPress={() => setEntrepreneurOnly((prev) => !prev)}
                activeOpacity={0.8}
              >
                <Text style={[styles.insightCount, entrepreneurOnly && styles.insightTextActive]}>
                  {alumniInsights.entrepreneurs}
                </Text>
                <Text style={[styles.insightLabel, entrepreneurOnly && styles.insightTextActive]}>
                  Entrepreneurs
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.insightPill, higherStudiesOnly && styles.insightPillActive]}
                onPress={() => setHigherStudiesOnly((prev) => !prev)}
                activeOpacity={0.8}
              >
                <Text style={[styles.insightCount, higherStudiesOnly && styles.insightTextActive]}>
                  {alumniInsights.higherStudies}
                </Text>
                <Text style={[styles.insightLabel, higherStudiesOnly && styles.insightTextActive]}>
                  Higher Studies
                </Text>
              </TouchableOpacity>
            </ScrollView>

            {activeFilterEntries.length > 0 && (
              <View style={styles.activeFiltersRow}>
                <TouchableOpacity
                  style={styles.matchModeBadge}
                  onPress={() => setFilterMatchMode((prev) => (prev === 'AND' ? 'OR' : 'AND'))}
                  activeOpacity={0.8}
                >
                  <Text style={styles.matchModeBadgeText}>
                    Match: {filterMatchMode === 'AND' ? 'ALL (AND)' : 'ANY (OR)'}
                  </Text>
                </TouchableOpacity>

                {activeFilterEntries.map((entry) => (
                  <TouchableOpacity
                    key={entry.key}
                    style={styles.activeFilterPill}
                    onPress={() => handleRemoveSingleFilter(entry.key)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.activeFilterPillText}>
                      {entry.label}: {entry.value}
                    </Text>
                    <X size={13} color={BrandColors.primary} />
                  </TouchableOpacity>
                ))}

                <TouchableOpacity
                  style={styles.resetAllPill}
                  onPress={handleClearFilters}
                  activeOpacity={0.8}
                >
                  <Text style={styles.resetAllPillText}>Reset All</Text>
                </TouchableOpacity>
              </View>
            )}

            {loadingProfiles && displayProfiles.length > 0 && (
              <View style={styles.inlineLoadingRow}>
                <ActivityIndicator size="small" color={BrandColors.primary} />
                <Text style={styles.inlineLoadingText}>Updating results...</Text>
              </View>
            )}
          </View>

          <FlatList
            data={displayProfiles}
            renderItem={renderProfileCard}
            keyExtractor={(item) => item.id}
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
            keyboardDismissMode="none"
            contentContainerStyle={[
              styles.discoverListContent,
              { paddingBottom: Math.max(insets.bottom, 24) },
            ]}
            showsVerticalScrollIndicator={false}
          />
        </View>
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

      {/* DIRECTORY ATTRIBUTE FILTER MODAL */}
      <Modal
        visible={filterModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
          pointerEvents="box-none"
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setFilterModalVisible(false)}
          />
          <View
            style={[
              styles.modalCard,
              styles.filterModalCard,
              { paddingBottom: Math.max(insets.bottom, 16) },
            ]}
          >
            <View style={styles.filterModalHeader}>
              <View style={styles.filterModalHeaderTextCol}>
                <Text style={styles.modalTitle}>Filter & Sort Directory</Text>
                <Text style={[styles.modalSubtitle, { marginBottom: 0 }]}>
                  Combine domain, skills, alumni pathways, location & AND/OR logic
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setFilterModalVisible(false)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close filter modal"
              >
                <X size={18} color={Colors.light.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.filterModalScroll}
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.filterModalScrollContent}
            >
              {/* AND / OR Filter Mode Toggle */}
              <Text style={styles.inputLabel}>Filter Match Mode</Text>
              <View style={styles.segmentedRow}>
                <TouchableOpacity
                  style={[
                    styles.segmentedOption,
                    draftMatchMode === 'AND' && styles.segmentedOptionActive,
                  ]}
                  onPress={() => setDraftMatchMode('AND')}
                >
                  <Text
                    style={[
                      styles.segmentedOptionText,
                      draftMatchMode === 'AND' && styles.segmentedOptionTextActive,
                    ]}
                  >
                    Match ALL (AND)
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.segmentedOption,
                    draftMatchMode === 'OR' && styles.segmentedOptionActive,
                  ]}
                  onPress={() => setDraftMatchMode('OR')}
                >
                  <Text
                    style={[
                      styles.segmentedOptionText,
                      draftMatchMode === 'OR' && styles.segmentedOptionTextActive,
                    ]}
                  >
                    Match ANY (OR)
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.filterHelperText}>
                {draftMatchMode === 'AND'
                  ? 'Results must satisfy every active criterion below.'
                  : 'Results matching at least one active criterion below are shown.'}
              </Text>

              {/* Sort By Selector */}
              <Text style={styles.inputLabel}>Sort By</Text>
              <View style={styles.chipWrap}>
                {DIRECTORY_SORT_OPTIONS.map((opt) => {
                  const selected = draftSortBy === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.modalChip, selected && styles.modalChipActive]}
                      onPress={() => setDraftSortBy(opt.value)}
                    >
                      <Text
                        style={[
                          styles.modalChipText,
                          selected && styles.modalChipTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Alumni Pathways / Status Flags */}
              <Text style={styles.inputLabel}>Alumni Pathways & Availability</Text>
              <View style={styles.chipWrap}>
                <TouchableOpacity
                  style={[styles.modalChip, draftOpenToMentorship && styles.modalChipActive]}
                  onPress={() => setDraftOpenToMentorship((prev) => !prev)}
                >
                  <Text
                    style={[
                      styles.modalChipText,
                      draftOpenToMentorship && styles.modalChipTextActive,
                    ]}
                  >
                    Open to Mentorship
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalChip, draftEntrepreneur && styles.modalChipActive]}
                  onPress={() => setDraftEntrepreneur((prev) => !prev)}
                >
                  <Text
                    style={[
                      styles.modalChipText,
                      draftEntrepreneur && styles.modalChipTextActive,
                    ]}
                  >
                    Entrepreneur / Founder
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalChip, draftHigherStudies && styles.modalChipActive]}
                  onPress={() => setDraftHigherStudies((prev) => !prev)}
                >
                  <Text
                    style={[
                      styles.modalChipText,
                      draftHigherStudies && styles.modalChipTextActive,
                    ]}
                  >
                    Higher Studies
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Industry Domain */}
              <Text style={styles.inputLabel}>Industry Domain</Text>
              <View style={styles.chipWrap}>
                {INDUSTRY_DOMAINS.map((domain) => {
                  const selected = draftIndustryDomain === domain;
                  return (
                    <TouchableOpacity
                      key={domain}
                      style={[styles.modalChip, selected && styles.modalChipActive]}
                      onPress={() =>
                        setDraftIndustryDomain((prev) => (prev === domain ? '' : domain))
                      }
                    >
                      <Text
                        style={[
                          styles.modalChipText,
                          selected && styles.modalChipTextActive,
                        ]}
                      >
                        {domain}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Skills Multi-Select + Custom Skill Input */}
              <Text style={styles.inputLabel}>Skills</Text>
              <View style={styles.chipWrap}>
                {COMMON_SKILLS.map((skill) => {
                  const selected = draftSelectedSkills.includes(skill);
                  return (
                    <TouchableOpacity
                      key={skill}
                      style={[styles.modalChip, selected && styles.modalChipActive]}
                      onPress={() => handleToggleDraftSkill(skill)}
                    >
                      <Text
                        style={[
                          styles.modalChipText,
                          selected && styles.modalChipTextActive,
                        ]}
                      >
                        {skill}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TextInput
                style={styles.filterTextInput}
                placeholder="Custom skills (comma-separated, e.g. Rust, Docker)"
                placeholderTextColor={Colors.light.textMuted}
                value={draftCustomSkill}
                onChangeText={setDraftCustomSkill}
              />

              <Text style={styles.inputLabel}>Profession</Text>
              <TextInput
                style={styles.filterTextInput}
                placeholder="e.g. Software Engineer, Product Manager"
                placeholderTextColor={Colors.light.textMuted}
                value={draftProfession}
                onChangeText={setDraftProfession}
              />

              <Text style={styles.inputLabel}>Company</Text>
              <TextInput
                style={styles.filterTextInput}
                placeholder="e.g. TCS, Microsoft, Zoho, Stripe"
                placeholderTextColor={Colors.light.textMuted}
                value={draftCompany}
                onChangeText={setDraftCompany}
              />

              <View style={styles.filterTwoCol}>
                <View style={styles.filterHalfCol}>
                  <Text style={styles.inputLabel}>District</Text>
                  <TextInput
                    style={styles.filterTextInput}
                    placeholder="e.g. Chennai"
                    placeholderTextColor={Colors.light.textMuted}
                    value={draftDistrict}
                    onChangeText={setDraftDistrict}
                  />
                </View>
                <View style={styles.filterHalfCol}>
                  <Text style={styles.inputLabel}>State</Text>
                  <TextInput
                    style={styles.filterTextInput}
                    placeholder="e.g. Tamil Nadu"
                    placeholderTextColor={Colors.light.textMuted}
                    value={draftState}
                    onChangeText={setDraftState}
                  />
                </View>
              </View>

              <Text style={styles.inputLabel}>Country</Text>
              <TextInput
                style={styles.filterTextInput}
                placeholder="e.g. India, USA, Germany"
                placeholderTextColor={Colors.light.textMuted}
                value={draftCountry}
                onChangeText={setDraftCountry}
              />
            </ScrollView>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={handleClearFilters}
              >
                <Text style={styles.modalCancelText}>Reset All</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalSubmitButton}
                onPress={handleApplyFilters}
              >
                <Text style={styles.modalSubmitText}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* SORT MODAL */}
      <Modal
        visible={sortModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setSortModalVisible(false)}
      >
        <View style={styles.modalOverlay} pointerEvents="box-none">
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setSortModalVisible(false)}
          />
          <View style={styles.modalCard}>
            <View style={styles.filterModalHeader}>
              <View style={styles.filterModalHeaderTextCol}>
                <Text style={styles.modalTitle}>Sort Directory</Text>
                <Text style={[styles.modalSubtitle, { marginBottom: 0 }]}>
                  Order members by name, graduation batch, or company
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setSortModalVisible(false)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close sort modal"
              >
                <X size={18} color={Colors.light.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={[styles.intentList, { marginTop: Spacing.three }]}>
              {DIRECTORY_SORT_OPTIONS.map((opt) => {
                const isSelected = sortBy === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[styles.intentOption, isSelected && styles.intentOptionSelected]}
                    onPress={() => {
                      setSortBy(opt.value);
                      setSortModalVisible(false);
                    }}
                  >
                    <View style={[styles.radioCircle, isSelected && styles.radioCircleSelected]}>
                      {isSelected && <View style={styles.radioDot} />}
                    </View>
                    <Text style={[styles.intentLabel, isSelected && styles.intentLabelSelected]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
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
  discoverContainer: {
    flex: 1,
  },
  discoverControls: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  discoverListContent: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.one,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: Spacing.six,
  },
  inlineLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.two,
  },
  inlineLoadingText: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    fontWeight: '500',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.three,
  },
  searchWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.three,
    height: 46,
  },
  filterModalBtn: {
    width: 46,
    height: 46,
    borderRadius: BorderRadius.md,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterModalBtnActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  filterCountBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#9A7228',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterCountText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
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
    marginBottom: Spacing.three,
  },
  activeFiltersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: Spacing.three,
  },
  activeFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BrandColors.primarySoft,
    borderWidth: 1,
    borderColor: '#E9C4D7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  activeFilterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: BrandColors.primary,
  },
  filterTextInput: {
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.three,
    height: 44,
    fontSize: 14,
    color: Colors.light.text,
    marginBottom: Spacing.three,
    backgroundColor: Colors.light.background,
  },
  filterTwoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  filterHalfCol: {
    flex: 1,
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
  sortModalBtn: {
    height: 46,
    paddingHorizontal: 10,
    borderRadius: BorderRadius.md,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 122,
  },
  sortModalBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primary,
    flexShrink: 1,
  },
  matchModeBadge: {
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  matchModeBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  resetAllPill: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  resetAllPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.light.error,
  },
  pathwayBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  pathwayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    maxWidth: '100%',
  },
  mentorshipPill: {
    backgroundColor: '#DCFCE7',
  },
  founderPill: {
    backgroundColor: '#FFEDD5',
  },
  studiesPill: {
    backgroundColor: '#DBEAFE',
  },
  pathwayPillText: {
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 1,
  },
  filterModalCard: {
    maxHeight: '84%',
    width: '100%',
  },
  filterModalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: Spacing.three,
  },
  filterModalHeaderTextCol: {
    flex: 1,
    minWidth: 0,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F4F6',
    flexShrink: 0,
  },
  filterModalScroll: {
    flexShrink: 1,
  },
  filterModalScrollContent: {
    paddingBottom: Spacing.two,
  },
  segmentedRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 6,
  },
  segmentedOption: {
    flex: 1,
    height: 38,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedOptionActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  segmentedOptionText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  segmentedOptionTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  filterHelperText: {
    fontSize: 11.5,
    color: Colors.light.textSecondary,
    marginBottom: Spacing.three,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: Spacing.three,
  },
  modalChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.surfaceSubtle,
  },
  modalChipActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  modalChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.text,
  },
  modalChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  insightsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.three,
  },
  insightPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.light.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.light.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.md,
  },
  insightPillActive: {
    backgroundColor: BrandColors.primarySoft,
    borderColor: BrandColors.primary,
  },
  insightCount: {
    fontSize: 12.5,
    fontWeight: '800',
    color: BrandColors.primary,
  },
  insightLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  insightTextActive: {
    color: BrandColors.primary,
  },
});
