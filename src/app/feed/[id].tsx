import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Share,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  Heart,
  MessageSquare,
  Share2,
  Pin,
  Check,
  Megaphone,
  Sparkles,
  Send,
  Trash2,
  GraduationCap,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import {
  InstitutionalPost,
  InstitutionalPostType,
  PostComment,
  EventRsvpStatus,
} from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import {
  canPerformInteractiveActions,
  formatPosterRoleLabel,
  promptPendingVerification,
} from '@/utils/permissions';
import { getOrCreateDirectConversation } from '@/lib/chat';

export default function FeedPostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, profile } = useAuth();
  const insets = useSafeAreaInsets();
  const isInteractive = canPerformInteractiveActions(profile);

  const [post, setPost] = useState<InstitutionalPost | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [commentInput, setCommentInput] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const fetchData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);

      // 1. Fetch post
      const { data: postData, error: postError } = await supabase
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
        .eq('id', id)
        .single();

      if (postError || !postData) {
        console.error('Error fetching post detail:', postError?.message);
        setPost(null);
        return;
      }

      // 2. Fetch reactions for this post
      const { data: reactionsData } = await supabase
        .from('post_reactions')
        .select('user_id')
        .eq('post_id', id);

      // 3. Fetch RSVPs if event
      const { data: rsvpsData } = await supabase
        .from('event_rsvps')
        .select('user_id, status')
        .eq('post_id', id);

      let goingCount = 0;
      let interestedCount = 0;
      let userRsvp: EventRsvpStatus | null = null;

      (rsvpsData || []).forEach((r: { user_id: string; status: EventRsvpStatus }) => {
        if (r.status === 'going') goingCount += 1;
        if (r.status === 'interested') interestedCount += 1;
        if (user && r.user_id === user.id) {
          userRsvp = r.status;
        }
      });

      const hasReacted = Boolean(
        user && (reactionsData || []).some((r: { user_id: string }) => r.user_id === user.id)
      );

      // 4. Fetch comments
      const { data: commentsData } = await supabase
        .from('post_comments')
        .select(`
          id,
          post_id,
          author_id,
          content,
          created_at,
          author:profiles!post_comments_author_id_fkey (
            id,
            full_name,
            role,
            batch_year,
            avatar_url,
            departments (code, name)
          )
        `)
        .eq('post_id', id)
        .order('created_at', { ascending: true });

      setComments((commentsData as unknown as PostComment[]) || []);

      setPost({
        ...postData,
        reactions_count: (reactionsData || []).length,
        comments_count: (commentsData || []).length,
        has_reacted: hasReacted,
        user_rsvp: userRsvp,
        going_count: goingCount,
        interested_count: interestedCount,
      } as unknown as InstitutionalPost);
    } catch (err) {
      console.error('Feed post detail error:', err);
    } finally {
      setLoading(false);
    }
  }, [id, user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Toggle reaction
  const handleToggleReaction = async () => {
    if (!user || !post) return;
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    const nextReacted = !post.has_reacted;
    const nextCount = nextReacted
      ? (post.reactions_count || 0) + 1
      : Math.max(0, (post.reactions_count || 1) - 1);

    setPost({
      ...post,
      has_reacted: nextReacted,
      reactions_count: nextCount,
    });

    try {
      if (nextReacted) {
        await supabase.from('post_reactions').insert({
          post_id: post.id,
          user_id: user.id,
        });
      } else {
        await supabase
          .from('post_reactions')
          .delete()
          .eq('post_id', post.id)
          .eq('user_id', user.id);
      }
    } catch (err) {
      console.error('Reaction error:', err);
      fetchData();
    }
  };

  // Toggle RSVP
  const handleToggleRsvp = async (newStatus: EventRsvpStatus) => {
    if (!user || !post) return;
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    const currentRsvp = post.user_rsvp;
    const isRemoving = currentRsvp === newStatus;

    let going = post.going_count || 0;
    let interested = post.interested_count || 0;

    if (currentRsvp === 'going') going = Math.max(0, going - 1);
    if (currentRsvp === 'interested') interested = Math.max(0, interested - 1);

    if (!isRemoving) {
      if (newStatus === 'going') going += 1;
      if (newStatus === 'interested') interested += 1;
    }

    setPost({
      ...post,
      user_rsvp: isRemoving ? null : newStatus,
      going_count: going,
      interested_count: interested,
    });

    try {
      if (isRemoving) {
        await supabase
          .from('event_rsvps')
          .delete()
          .eq('post_id', post.id)
          .eq('user_id', user.id);
      } else {
        await supabase.from('event_rsvps').upsert({
          post_id: post.id,
          user_id: user.id,
          status: newStatus,
        });
      }
    } catch (err) {
      console.error('RSVP error:', err);
      fetchData();
    }
  };

  // Share post
  const handleShare = async () => {
    if (!post) return;
    try {
      await Share.share({
        title: post.title,
        message: `${post.title}\n\n${post.body}\n\nShared via MSGI One`,
      });
    } catch (err) {
      console.error('Share error:', err);
    }
  };

  // Send comment
  const handleSendComment = async () => {
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    if (!commentInput.trim() || !user || !id) return;
    try {
      setPostingComment(true);

      const content = commentInput.trim();
      const { data, error } = await supabase
        .from('post_comments')
        .insert({
          post_id: id,
          author_id: user.id,
          content,
        })
        .select(`
          id,
          post_id,
          author_id,
          content,
          created_at,
          author:profiles!post_comments_author_id_fkey (
            id,
            full_name,
            role,
            batch_year,
            avatar_url,
            departments (code, name)
          )
        `)
        .single();

      if (error) {
        Alert.alert('Comment Error', error.message);
        return;
      }

      setCommentInput('');
      setComments((prev) => [...prev, data as unknown as PostComment]);
      if (post) {
        setPost({
          ...post,
          comments_count: (post.comments_count || 0) + 1,
        });
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  // Delete comment
  const handleDeleteComment = async (commentId: string) => {
    Alert.alert('Delete Comment', 'Are you sure you want to delete this comment?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const { error } = await supabase
              .from('post_comments')
              .delete()
              .eq('id', commentId);

            if (error) {
              Alert.alert('Error', error.message);
            } else {
              setComments((prev) => prev.filter((c) => c.id !== commentId));
              if (post) {
                setPost({
                  ...post,
                  comments_count: Math.max(0, (post.comments_count || 1) - 1),
                });
              }
            }
          } catch (err: any) {
            Alert.alert('Error', err.message);
          }
        },
      },
    ]);
  };

  // Message Author directly
  const handleStartDirectChat = async (targetUserId: string, targetName: string) => {
    if (!user) return;
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    try {
      const convId = await getOrCreateDirectConversation(targetUserId);
      router.push({
        pathname: '/chat/[id]',
        params: { id: convId, name: targetName, isGroup: 'false' },
      } as any);
    } catch (err: any) {
      Alert.alert('Error starting chat', err.message);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator size="large" color={BrandColors.primary} />
      </SafeAreaView>
    );
  }

  if (!post) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <Text style={styles.errorTitle}>Post Not Found</Text>
        <Text style={styles.errorSubtitle}>
          This announcement or event may have been deleted or archived.
        </Text>
        <TouchableOpacity style={styles.backButtonCenter} onPress={() => router.back()}>
          <Text style={styles.backButtonCenterText}>Back to Feed</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const authorRoleLabel = formatPosterRoleLabel(post.author);

  const getPostTypeLabel = (type: InstitutionalPostType) => {
    switch (type) {
      case 'announcement':
        return { label: 'Announcement', icon: Megaphone, bg: '#FDF2F8', text: '#BE185D' };
      case 'event':
        return { label: 'Campus Event', icon: Calendar, bg: '#E0F2FE', text: '#0284C7' };
      case 'spotlight':
        return { label: 'Alumni Spotlight', icon: Sparkles, bg: '#F3E8FF', text: '#7E22CE' };
      default:
        return { label: 'Update', icon: Sparkles, bg: BrandColors.primarySoft, text: BrandColors.primary };
    }
  };

  const typeLabel = getPostTypeLabel(post.post_type);
  const TypeIcon = typeLabel.icon;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.headerIconBtn}>
            <ArrowLeft size={22} color={BrandColors.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {typeLabel.label}
          </Text>
          <TouchableOpacity onPress={handleShare} style={styles.headerIconBtn}>
            <Share2 size={20} color={BrandColors.primary} />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 100 },
          ]}
        >
          {/* Metadata Pill Row */}
          <View style={styles.metaPillRow}>
            <View style={[styles.typePill, { backgroundColor: typeLabel.bg }]}>
              <TypeIcon size={12} color={typeLabel.text} />
              <Text style={[styles.typePillText, { color: typeLabel.text }]}>
                {typeLabel.label}
              </Text>
            </View>

            {post.is_pinned && (
              <View style={styles.pinnedPill}>
                <Pin size={11} color="#B45309" />
                <Text style={styles.pinnedPillText}>Pinned</Text>
              </View>
            )}

            <Text style={styles.dateText}>
              {new Date(post.created_at).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </Text>
          </View>

          {/* Title */}
          <Text style={styles.title}>{post.title}</Text>

          {/* Event Specific Card */}
          {post.post_type === 'event' && (
            <View style={styles.eventBox}>
              {post.event_date && (
                <View style={styles.eventDetailRow}>
                  <Calendar size={16} color={BrandColors.primary} />
                  <Text style={styles.eventDetailText}>
                    {new Date(post.event_date).toLocaleDateString(undefined, {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </View>
              )}

              {post.event_location && (
                <View style={styles.eventDetailRow}>
                  <MapPin size={16} color={BrandColors.primary} />
                  <Text style={styles.eventDetailText}>{post.event_location}</Text>
                </View>
              )}

              {/* RSVP Actions Bar */}
              <View style={styles.rsvpBar}>
                <Text style={styles.rsvpCountsText}>
                  {post.going_count || 0} Going • {post.interested_count || 0} Interested
                </Text>

                <View style={styles.rsvpBtnsRow}>
                  <TouchableOpacity
                    style={[
                      styles.rsvpBtn,
                      post.user_rsvp === 'going' && styles.rsvpBtnGoingActive,
                    ]}
                    onPress={() => handleToggleRsvp('going')}
                  >
                    {post.user_rsvp === 'going' && <Check size={14} color="#FFFFFF" />}
                    <Text
                      style={[
                        styles.rsvpBtnText,
                        post.user_rsvp === 'going' && styles.rsvpBtnTextActive,
                      ]}
                    >
                      Going
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.rsvpBtn,
                      post.user_rsvp === 'interested' && styles.rsvpBtnInterestedActive,
                    ]}
                    onPress={() => handleToggleRsvp('interested')}
                  >
                    <Text
                      style={[
                        styles.rsvpBtnText,
                        post.user_rsvp === 'interested' && styles.rsvpBtnTextActive,
                      ]}
                    >
                      Interested
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}

          {/* Body Content */}
          <Text style={styles.bodyText}>{post.body}</Text>

          {/* Author Card */}
          {post.author && (
            <View style={styles.authorCard}>
              <View style={styles.authorHeader}>
                <View style={styles.authorAvatar}>
                  <GraduationCap size={20} color={BrandColors.primary} />
                </View>
                <View style={styles.authorDetails}>
                  <Text style={styles.authorName}>{post.author.full_name}</Text>
                  <Text style={styles.authorSub}>
                    {authorRoleLabel}
                    {post.author.departments?.code ? ` • ${post.author.departments.code}` : ''}
                  </Text>
                </View>
              </View>

              {post.author.id !== user?.id && (
                <TouchableOpacity
                  style={styles.directChatBtn}
                  onPress={() =>
                    handleStartDirectChat(
                      post.author?.id || '',
                      post.author?.full_name || 'Author'
                    )
                  }
                >
                  <MessageSquare size={16} color={BrandColors.primary} />
                  <Text style={styles.directChatBtnText}>
                    Message {authorRoleLabel} Directly
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Post Action Stats */}
          <View style={styles.statsBar}>
            <TouchableOpacity style={styles.reactionBtn} onPress={handleToggleReaction}>
              <Heart
                size={20}
                color={post.has_reacted ? BrandColors.primary : Colors.light.textSecondary}
                fill={post.has_reacted ? BrandColors.primary : 'transparent'}
              />
              <Text
                style={[
                  styles.reactionBtnText,
                  post.has_reacted && { color: BrandColors.primary, fontWeight: '700' },
                ]}
              >
                {post.reactions_count || 0} {post.reactions_count === 1 ? 'Reaction' : 'Reactions'}
              </Text>
            </TouchableOpacity>

            <View style={styles.commentCountBadge}>
              <MessageSquare size={18} color={Colors.light.textSecondary} />
              <Text style={styles.commentCountText}>
                {comments.length} {comments.length === 1 ? 'Comment' : 'Comments'}
              </Text>
            </View>
          </View>

          {/* Comments Thread */}
          <View style={styles.commentsSection}>
            <Text style={styles.commentsHeading}>Discussion & Inquiries</Text>

            {comments.length === 0 ? (
              <View style={styles.emptyCommentsCard}>
                <Text style={styles.emptyCommentsText}>
                  No comments yet. Be the first student, alumni, or faculty member to join the conversation!
                </Text>
              </View>
            ) : (
              comments.map((comment) => {
                const isAuthor = comment.author_id === user?.id;
                const canDelete = isAuthor || profile?.role === 'admin';
                const commenterRole = formatPosterRoleLabel(comment.author);

                return (
                  <View key={comment.id} style={styles.commentCard}>
                    <View style={styles.commentCardTop}>
                      <View style={styles.commentAuthorRow}>
                        <View style={styles.commentAvatar}>
                          <Text style={styles.commentAvatarText}>
                            {comment.author?.full_name
                              ? comment.author.full_name.charAt(0).toUpperCase()
                              : 'M'}
                          </Text>
                        </View>
                        <View>
                          <Text style={styles.commentAuthorName}>
                            {comment.author?.full_name || 'Member'}
                          </Text>
                          <Text style={styles.commentAuthorRole}>{commenterRole}</Text>
                        </View>
                      </View>

                      <View style={styles.commentRightMeta}>
                        <Text style={styles.commentDate}>
                          {new Date(comment.created_at).toLocaleDateString()}
                        </Text>
                        {canDelete && (
                          <TouchableOpacity
                            onPress={() => handleDeleteComment(comment.id)}
                            style={styles.deleteCommentBtn}
                          >
                            <Trash2 size={14} color={Colors.light.error} />
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>

                    <Text style={styles.commentContent}>{comment.content}</Text>
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>

        {/* Bottom Comment Input Bar */}
        <View
          style={[
            styles.bottomBar,
            { paddingBottom: Math.max(insets.bottom, 16) + 4 },
          ]}
        >
          {isInteractive ? (
            <>
              <TextInput
                style={styles.commentTextInput}
                placeholder="Write a comment or question..."
                placeholderTextColor={Colors.light.textSecondary}
                value={commentInput}
                onChangeText={setCommentInput}
                multiline
              />
              <TouchableOpacity
                style={[
                  styles.sendButton,
                  (!commentInput.trim() || postingComment) && styles.sendButtonDisabled,
                ]}
                onPress={handleSendComment}
                disabled={!commentInput.trim() || postingComment}
              >
                {postingComment ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Send size={18} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity
              onPress={() => router.push('/(tabs)/profile')}
              style={{
                flex: 1,
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderRadius: BorderRadius.md,
                backgroundColor: '#FEF3C7',
                borderWidth: 1,
                borderColor: '#FDE68A',
              }}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '600', color: '#92400E', textAlign: 'center' }}>
                View-Only Mode: Comments & messaging are locked until verified. Tap to upload your Degree Certificate on Profile.
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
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
  headerIconBtn: {
    padding: 6,
  },
  headerTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: BrandColors.primary,
    textAlign: 'center',
    marginHorizontal: Spacing.two,
  },
  scrollContent: {
    padding: Spacing.four,
    paddingBottom: 100,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  metaPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.two,
  },
  typePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    gap: 4,
  },
  typePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  pinnedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    gap: 4,
  },
  pinnedPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  dateText: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginLeft: 'auto',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.light.text,
    marginBottom: Spacing.three,
  },
  eventBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: Spacing.four,
    gap: 8,
  },
  eventDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  eventDetailText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
  },
  rsvpBar: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rsvpCountsText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  rsvpBtnsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  rsvpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 4,
  },
  rsvpBtnGoingActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  rsvpBtnInterestedActive: {
    backgroundColor: '#0284C7',
    borderColor: '#0284C7',
  },
  rsvpBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },
  rsvpBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  bodyText: {
    fontSize: 15,
    color: Colors.light.text,
    lineHeight: 24,
    marginBottom: Spacing.four,
  },
  authorCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginBottom: Spacing.four,
  },
  authorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  authorAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorDetails: {
    flex: 1,
  },
  authorName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.text,
  },
  authorSub: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  directChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandColors.primarySoft,
    borderRadius: BorderRadius.lg,
    paddingVertical: 10,
    marginTop: Spacing.three,
    gap: 6,
  },
  directChatBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  statsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.light.border,
    paddingVertical: 12,
    marginBottom: Spacing.four,
  },
  reactionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reactionBtnText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    fontWeight: '500',
  },
  commentCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  commentCountText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    fontWeight: '500',
  },
  commentsSection: {
    marginTop: 2,
  },
  commentsHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.light.text,
    marginBottom: Spacing.three,
  },
  emptyCommentsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
  },
  emptyCommentsText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  commentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.three,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginBottom: Spacing.two,
  },
  commentCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  commentAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  commentAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentAvatarText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primary,
  },
  commentAuthorName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.light.text,
  },
  commentAuthorRole: {
    fontSize: 11,
    color: Colors.light.textSecondary,
  },
  commentRightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  commentDate: {
    fontSize: 11,
    color: Colors.light.textSecondary,
  },
  deleteCommentBtn: {
    padding: 2,
  },
  commentContent: {
    fontSize: 13,
    color: Colors.light.text,
    lineHeight: 19,
    paddingLeft: 36,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    gap: 8,
  },
  commentTextInput: {
    flex: 1,
    backgroundColor: Colors.light.background,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.three,
    paddingVertical: 8,
    fontSize: 14,
    color: Colors.light.text,
    maxHeight: 90,
  },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.light.text,
  },
  errorSubtitle: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    marginTop: 4,
  },
  backButtonCenter: {
    marginTop: Spacing.four,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: Spacing.four,
    paddingVertical: 10,
    borderRadius: BorderRadius.lg,
  },
  backButtonCenterText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
