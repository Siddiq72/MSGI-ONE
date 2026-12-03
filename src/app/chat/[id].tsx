import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Modal,
  Keyboard,
  Dimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import {
  ChevronLeft,
  Send,
  Flag,
  Ban,
  ShieldCheck,
  Users,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Message, Profile } from '@/types/database';
import { BrandColors, Colors, BorderRadius, Spacing } from '@/constants/theme';
import { getRoleDisplayLabel, isValidUUID, getOrCreateDirectConversation } from '@/lib/chat';
import {
  canPerformInteractiveActions,
  promptPendingVerification,
} from '@/utils/permissions';

export interface ChatMessageItem extends Message {
  clientKey?: string;
}

interface MessageBubbleProps {
  item: ChatMessageItem;
  isMe: boolean;
}

const MessageBubble = React.memo(function MessageBubble({ item, isMe }: MessageBubbleProps) {
  const isSystem = item.sender_id === 'system';

  if (isSystem) {
    return (
      <View style={styles.systemBubble}>
        <Text style={styles.systemBubbleText}>{item.content}</Text>
      </View>
    );
  }

  const senderRole = item.sender
    ? getRoleDisplayLabel(item.sender.role, item.sender.verification_status)
    : '';

  return (
    <View style={[styles.bubbleWrapper, isMe ? styles.myWrapper : styles.otherWrapper]}>
      {!isMe && (
        <Text style={styles.senderLabel}>
          {item.sender?.full_name || 'Member'}
          {senderRole ? ` (${senderRole})` : ''}
        </Text>
      )}
      <View style={[styles.messageBubble, isMe ? styles.myBubble : styles.otherBubble]}>
        <Text style={[styles.messageText, isMe ? styles.myMessageText : styles.otherMessageText]}>
          {item.content}
        </Text>
      </View>
      <Text style={[styles.timestamp, isMe ? styles.myTimestamp : styles.otherTimestamp]}>
        {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </Text>
    </View>
  );
});

export default function ChatRoomScreen() {
  const router = useRouter();
  const rawParams = useLocalSearchParams<{
    id: string | string[];
    name?: string | string[];
    isGroup?: string | string[];
    otherUserId?: string | string[];
  }>();

  // Normalize route params cleanly
  const rawId = Array.isArray(rawParams.id) ? rawParams.id[0] : rawParams.id;
  const name = Array.isArray(rawParams.name) ? rawParams.name[0] : rawParams.name;
  const isGroup = Array.isArray(rawParams.isGroup) ? rawParams.isGroup[0] : rawParams.isGroup;
  const otherUserId = Array.isArray(rawParams.otherUserId) ? rawParams.otherUserId[0] : rawParams.otherUserId;

  const { user, profile: currentProfile } = useAuth();
  const insets = useSafeAreaInsets();
  const isInteractive = canPerformInteractiveActions(currentProfile);

  const isCohortGroup = isGroup === 'true';

  // Resolved active conversation ID (guaranteed UUID for DB operations)
  const [resolvedId, setResolvedId] = useState<string | null>(() => {
    return isValidUUID(rawId) ? rawId : null;
  });

  // State
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const messagesRef = useRef<ChatMessageItem[]>([]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const initialLoadDoneRef = useRef(false);

  // Keyboard offset state for smooth Android & iOS pinning
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Report modal state
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);

  const flatListRef = useRef<FlatList>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // Auto-scroll helper
  const scrollToBottom = useCallback((animated = true) => {
    requestAnimationFrame(() => {
      flatListRef.current?.scrollToEnd({ animated });
    });
  }, []);

  // Keyboard listeners to guarantee composer is visible and pinned directly above keyboard
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const screenHeight = Dimensions.get('screen').height;
      const windowHeight = Dimensions.get('window').height;
      const navBarDiff = Math.max(0, screenHeight - windowHeight);
      const overlapFromScreenY =
        e.endCoordinates.screenY > 0
          ? Math.max(0, windowHeight - e.endCoordinates.screenY)
          : 0;
      const resolvedKeyboardLift =
        Math.max(e.endCoordinates.height, overlapFromScreenY) +
        (Platform.OS === 'android' ? Math.max(navBarDiff, insets.bottom) : 0);

      setKeyboardHeight(resolvedKeyboardLift);
      scrollToBottom(true);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
      scrollToBottom(true);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [insets.bottom, scrollToBottom]);

  useEffect(() => {
    if (keyboardHeight > 0) {
      scrollToBottom(true);
    }
  }, [keyboardHeight, scrollToBottom]);

  // Auto-resolve non-UUID conversation IDs strictly once per session
  const hasResolvedRef = useRef(false);
  useEffect(() => {
    if (resolvedId && isValidUUID(resolvedId)) {
      hasResolvedRef.current = true;
      return;
    }
    if (hasResolvedRef.current) return;

    let isMounted = true;
    async function resolveConversationId() {
      // Check if target user id can be extracted
      let targetId = otherUserId;
      if (!targetId && rawId?.startsWith('direct_')) {
        const parts = rawId.replace('direct_', '').split('_');
        if (parts.length === 2 && user) {
          targetId = parts[0] === user.id ? parts[1] : parts[0];
        }
      }

      if (targetId && user) {
        try {
          const genuineUuid = await getOrCreateDirectConversation(targetId);
          if (isMounted) {
            hasResolvedRef.current = true;
            setResolvedId(genuineUuid);
          }
        } catch (err: any) {
          console.error('Failed to resolve conversation UUID:', err);
          if (isMounted) {
            Alert.alert('Conversation Error', err?.message || 'Could not resolve chat session.');
            setLoading(false);
          }
        }
      } else if (isValidUUID(rawId)) {
        if (isMounted) {
          hasResolvedRef.current = true;
          setResolvedId(rawId);
        }
      } else {
        if (isMounted) setLoading(false);
      }
    }

    resolveConversationId();
    return () => {
      isMounted = false;
    };
  }, [rawId, otherUserId, user, resolvedId]);

  // Load message history from public.messages with diff-check
  const fetchMessages = useCallback(async (isInitial = false) => {
    if (!resolvedId || !isValidUUID(resolvedId) || !user) return;
    if (isInitial && !initialLoadDoneRef.current) {
      setLoading(true);
    }
    try {
      const { data, error } = await supabase
        .from('messages')
        .select(`
          id,
          conversation_id,
          sender_id,
          content,
          created_at,
          sender:profiles!messages_sender_id_fkey (
            id,
            full_name,
            role,
            verification_status
          )
        `)
        .eq('conversation_id', resolvedId)
        .order('created_at', { ascending: true });

      if (error) {
        console.warn('Supabase messages query error:', error.message);
        Alert.alert('Load Messages Error', error.message);
      } else if (data && data.length > 0) {
        setMessages((prev) => {
          const prevMap = new Map<string, ChatMessageItem>();
          for (const m of prev) {
            prevMap.set(m.id, m);
            if (m.clientKey) {
              prevMap.set(m.clientKey, m);
            }
          }

          // Build updated message list reusing existing object references
          const dbRows = (data as unknown as Message[]).map((row): ChatMessageItem => {
            const existing = prevMap.get(row.id);
            if (
              existing &&
              existing.content === row.content &&
              existing.created_at === row.created_at
            ) {
              return existing;
            }
            return {
              ...row,
              clientKey: existing?.clientKey || row.id,
            };
          });

          // Retain any pending optimistic messages not yet returned by DB
          const dbIds = new Set(data.map((m: any) => m.id));
          const optimistic = prev.filter(
            (m) => m.id.startsWith('local-') && !dbIds.has(m.id)
          );

          const nextMessages = [...dbRows, ...optimistic];

          // Diff check: if length and last element match, return existing reference
          if (
            prev.length === nextMessages.length &&
            prev.length > 0 &&
            prev[prev.length - 1]?.id === nextMessages[nextMessages.length - 1]?.id &&
            prev[prev.length - 1]?.content === nextMessages[nextMessages.length - 1]?.content
          ) {
            return prev;
          }

          return nextMessages;
        });
      } else {
        setMessages((prev) => {
          if (prev.length > 0) return prev;
          return [];
        });
      }
    } catch (err: any) {
      console.error('Failed to fetch messages:', err);
      Alert.alert('Load Messages Error', err?.message || 'Failed to fetch messages');
    } finally {
      initialLoadDoneRef.current = true;
      setLoading(false);
    }
  }, [resolvedId, user]);

  const fetchMessagesRef = useRef(fetchMessages);

  useEffect(() => {
    fetchMessagesRef.current = fetchMessages;
  }, [fetchMessages]);

  // Refetch messages silently when screen gains focus
  useFocusEffect(
    useCallback(() => {
      if (resolvedId && isValidUUID(resolvedId)) {
        fetchMessagesRef.current(false);
      }
    }, [resolvedId])
  );

  // Real-time Subscription + Broadcast Channel + Fallback Interval
  useEffect(() => {
    if (!resolvedId || !isValidUUID(resolvedId)) return;

    // Initial load displays loading spinner if no messages yet
    fetchMessagesRef.current(true);

    // Polling fallback every 3 seconds to guarantee instant message delivery across devices even if WS hiccups (silent)
    const pollInterval = setInterval(() => {
      fetchMessagesRef.current(false);
    }, 3000);

    // Create Supabase Channel supporting both DB postgres_changes AND Realtime Broadcast
    const channel = supabase.channel(`chat-room-${resolvedId}`, {
      config: {
        broadcast: { self: false },
      },
    });

    channelRef.current = channel;

    // 1. Listen to DB changes
    channel.on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${resolvedId}`,
      },
      async (payload) => {
        const newMsg = payload.new as Message;
        if (newMsg.sender_id !== user?.id) {
          const { data: senderProfile } = await supabase
            .from('profiles')
            .select('id, full_name, role, verification_status')
            .eq('id', newMsg.sender_id)
            .maybeSingle();

          if (senderProfile) {
            newMsg.sender = senderProfile as Profile;
          }
        }
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMsg.id)) return prev;
          return [...prev, { ...newMsg, clientKey: newMsg.id }];
        });
      }
    );

    // 2. Listen to Realtime Broadcast (instant cross-device delivery fallback)
    channel.on('broadcast', { event: 'new_chat_message' }, (payload) => {
      const broadcastMsg = payload.payload as Message;
      if (broadcastMsg && broadcastMsg.conversation_id === resolvedId) {
        setMessages((prev) => {
          if (
            prev.some(
              (m) =>
                m.id === broadcastMsg.id ||
                (m.content === broadcastMsg.content && m.sender_id === broadcastMsg.sender_id)
            )
          ) {
            return prev;
          }
          return [...prev, { ...broadcastMsg, clientKey: broadcastMsg.id }];
        });
      }
    });

    channel.subscribe();

    return () => {
      clearInterval(pollInterval);
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [resolvedId, user, scrollToBottom]);

  // Auto-scroll only when messages length increases
  const prevMessagesLengthRef = useRef(0);
  useEffect(() => {
    if (messages.length > prevMessagesLengthRef.current) {
      scrollToBottom(true);
    }
    prevMessagesLengthRef.current = messages.length;
  }, [messages.length, scrollToBottom]);

  // Send message
  const handleSendMessage = async () => {
    if (!isInteractive) {
      promptPendingVerification(() => router.push('/(tabs)/profile'));
      return;
    }
    if (!inputText.trim() || !user || !resolvedId || !isValidUUID(resolvedId)) {
      if (!resolvedId || !isValidUUID(resolvedId)) {
        Alert.alert('Session Error', 'Connecting to chat session... Please retry in a moment.');
      }
      return;
    }
    const textToSend = inputText.trim();
    setInputText('');

    const newMsgId = `local-${Date.now()}`;
    const optimisticMsg: ChatMessageItem = {
      id: newMsgId,
      clientKey: newMsgId,
      conversation_id: resolvedId,
      sender_id: user.id,
      content: textToSend,
      created_at: new Date().toISOString(),
      sender: currentProfile || undefined,
    };

    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      setSending(true);

      // Persist to Supabase public.messages
      const { data, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: resolvedId,
          sender_id: user.id,
          content: textToSend,
          created_at: new Date().toISOString(),
        })
        .select(`
          id,
          conversation_id,
          sender_id,
          content,
          created_at,
          sender:profiles!messages_sender_id_fkey (
            id,
            full_name,
            role,
            verification_status
          )
        `)
        .single();

      if (error) {
        // Rollback optimistic message
        setMessages((prev) => prev.filter((m) => m.clientKey !== newMsgId));
        Alert.alert('Send Failed', error.message);
        return;
      }

      const confirmedMsg: ChatMessageItem = {
        ...((data as unknown as Message) || optimisticMsg),
        clientKey: newMsgId, // Retain original clientKey to prevent remounting
      };

      // Replace optimistic message with confirmed database record in-place
      setMessages((prev) =>
        prev.map((m) => (m.clientKey === newMsgId ? confirmedMsg : m))
      );

      // Broadcast to other device immediately via WebSockets
      if (channelRef.current) {
        channelRef.current.send({
          type: 'broadcast',
          event: 'new_chat_message',
          payload: confirmedMsg,
        }).catch(() => {});
      }
    } catch (err: any) {
      console.error('Send message error:', err);
      setMessages((prev) => prev.filter((m) => m.clientKey !== newMsgId));
      Alert.alert('Send Failed', err?.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  // Block user
  const handleBlockUser = async () => {
    const targetUserId = otherUserId;
    if (!user || isCohortGroup || !targetUserId) return;
    Alert.alert(
      'Block Member',
      `Are you sure you want to block ${name || 'this member'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              await supabase.from('user_blocks').insert({
                blocker_id: user.id,
                blocked_id: targetUserId,
                created_at: new Date().toISOString(),
              });
              Alert.alert('Blocked', 'User has been blocked.');
              router.back();
            } catch (err) {
              console.error('Block failed:', err);
            }
          },
        },
      ]
    );
  };

  // Submit Report
  const handleSubmitReport = async () => {
    if (!user || !reportReason.trim()) {
      Alert.alert('Reason Required', 'Please enter details for the report.');
      return;
    }

    try {
      setReporting(true);
      // For 1-on-1 direct chats, target_id is the reported user's ID (target_type = 'user')
      // For cohort groups, target_id is the group conversation ID (target_type = 'group')
      const targetId = isCohortGroup ? (resolvedId || rawId) : (otherUserId || resolvedId || rawId);
      const targetType = isCohortGroup ? 'group' : (otherUserId ? 'user' : 'message');

      const { error } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_id: targetId,
        target_type: targetType,
        reason: reportReason.trim(),
        status: 'open',
        created_at: new Date().toISOString(),
      });

      if (error) {
        Alert.alert('Error', error.message);
      } else {
        setReportModalVisible(false);
        setReportReason('');
        Alert.alert('Report Submitted', 'Our moderation team will review this interaction.');
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Report failed.');
    } finally {
      setReporting(false);
    }
  };

  const listEmptyComponent = useMemo(() => {
    return (
      <View style={styles.systemBubble}>
        <Text style={styles.systemBubbleText}>
          {isCohortGroup
            ? `Welcome to the ${name || 'Cohort Group'}. Connect, share opportunities, and support fellow MSGI peers.`
            : `This is the direct conversation channel with ${name || 'MSGI Member'}. Direct messages are institutional verified.`}
        </Text>
      </View>
    );
  }, [isCohortGroup, name]);

  const renderItem = useCallback(
    ({ item }: { item: ChatMessageItem }) => {
      const isMe = item.sender_id === user?.id;
      return <MessageBubble item={item} isMe={isMe} />;
    },
    [user?.id]
  );

  const keyExtractor = useCallback((item: ChatMessageItem) => {
    return item.clientKey || String(item.id);
  }, []);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Room Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ChevronLeft size={24} color={BrandColors.primary} />
        </TouchableOpacity>

        <View style={styles.headerTitleBox}>
          <View style={styles.headerTitleRow}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {name || (isCohortGroup ? 'Cohort Group' : 'Direct Chat')}
            </Text>
            {isCohortGroup ? (
              <Users size={16} color={BrandColors.primary} />
            ) : (
              <ShieldCheck size={16} color={Colors.light.verified} />
            )}
          </View>
          <Text style={styles.headerSubtitle}>
            {isCohortGroup ? 'MSGI Cohort Channel' : 'Unified Campus Chat'}
          </Text>
        </View>

        <View style={styles.headerActions}>
          {!isCohortGroup && (
            <TouchableOpacity
              style={styles.headerIconTouch}
              onPress={handleBlockUser}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ban size={18} color={Colors.light.textSecondary} />
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.headerIconTouch}
            onPress={() => setReportModalVisible(true)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Flag size={18} color={Colors.light.error} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Messages List & Composer container with explicit keyboard padding */}
      <View
        style={[
          styles.keyboardContainer,
          {
            paddingBottom:
              keyboardHeight > 0
                ? keyboardHeight + 12
                : Math.max(insets.bottom, 16),
          },
        ]}
      >
        {loading && messages.length === 0 ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={BrandColors.primary} />
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            ListEmptyComponent={listEmptyComponent}
            contentContainerStyle={styles.listContentPadding}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          />
        )}

        {/* Bottom Composer Bar */}
        {isInteractive ? (
          <View style={styles.composerWrapper}>
            <TextInput
              style={styles.composerInput}
              placeholder="Type an institutional message..."
              placeholderTextColor={Colors.light.textMuted}
              value={inputText}
              onChangeText={setInputText}
              multiline={true}
              maxLength={1000}
              textAlignVertical="center"
              onFocus={() => scrollToBottom(true)}
            />
            <TouchableOpacity
              style={[styles.sendButton, !inputText.trim() && styles.sendButtonDisabled]}
              onPress={handleSendMessage}
              disabled={!inputText.trim() || sending}
              activeOpacity={0.85}
            >
              {sending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Send size={18} color="#FFFFFF" strokeWidth={2.2} />
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.viewOnlyComposerBar}
            onPress={() => router.push('/(tabs)/profile')}
            activeOpacity={0.85}
          >
            <Text style={styles.viewOnlyComposerText}>
              View-Only Mode: Messaging is locked until Admin verification. Tap here to upload your Degree Certificate on Profile.
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* REPORT MODAL */}
      <Modal
        visible={reportModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setReportModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setReportModalVisible(false)}
        >
          <View style={styles.modalCard} onStartShouldSetResponder={() => true}>
            <Text style={[styles.modalTitle, { color: Colors.light.error }]}>Report Interaction</Text>
            <Text style={styles.modalSubtitle}>
              Please explain the concern regarding this interaction or message.
            </Text>

            <TextInput
              style={styles.modalInput}
              placeholder="Inappropriate content, spam, harassment, or policy violation..."
              placeholderTextColor={Colors.light.textMuted}
              multiline={true}
              numberOfLines={4}
              value={reportReason}
              onChangeText={setReportReason}
            />

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setReportModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalReportSubmitButton, reporting && styles.buttonDisabled]}
                onPress={handleSubmitReport}
                disabled={reporting}
              >
                {reporting ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalReportSubmitText}>Submit Report</Text>
                )}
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
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  backButton: {
    paddingRight: Spacing.two,
  },
  headerTitleBox: {
    flex: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.light.text,
  },
  headerSubtitle: {
    fontSize: 11,
    color: Colors.light.textSecondary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerIconTouch: {
    padding: 4,
  },
  keyboardContainer: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    gap: 12,
    flexGrow: 1,
  },
  listContentPadding: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.three,
    gap: 12,
    flexGrow: 1,
  },
  bubbleWrapper: {
    maxWidth: '82%',
  },
  myWrapper: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  otherWrapper: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  senderLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: BrandColors.primary,
    marginBottom: 2,
    marginLeft: 4,
  },
  messageBubble: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    borderRadius: BorderRadius.lg,
  },
  myBubble: {
    backgroundColor: BrandColors.primary,
    borderBottomRightRadius: 2,
  },
  otherBubble: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderBottomLeftRadius: 2,
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
  },
  myMessageText: {
    color: '#FFFFFF',
  },
  otherMessageText: {
    color: Colors.light.text,
  },
  timestamp: {
    fontSize: 10,
    color: Colors.light.textMuted,
    marginTop: 2,
    paddingHorizontal: 4,
  },
  myTimestamp: {
    textAlign: 'right',
  },
  otherTimestamp: {
    textAlign: 'left',
  },
  systemBubble: {
    alignSelf: 'center',
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
    maxWidth: '88%',
    marginVertical: 6,
  },
  systemBubbleText: {
    fontSize: 12,
    color: BrandColors.primaryDark,
    textAlign: 'center',
    lineHeight: 16,
  },
  composerWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingTop: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
    gap: 8,
    flexShrink: 0,
  },
  composerInput: {
    flex: 1,
    backgroundColor: Colors.light.background,
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.xl,
    paddingHorizontal: Spacing.four,
    paddingVertical: 10,
    minHeight: 44,
    maxHeight: 100,
    fontSize: 14,
    color: Colors.light.text,
  },
  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: Colors.light.border,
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
  },
  modalSubtitle: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 4,
    marginBottom: Spacing.three,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.md,
    padding: Spacing.three,
    height: 90,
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
  modalReportSubmitButton: {
    backgroundColor: Colors.light.error,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: BorderRadius.md,
  },
  modalReportSubmitText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  viewOnlyComposerBar: {
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  viewOnlyComposerText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#92400E',
    textAlign: 'center',
    lineHeight: 18,
  },
});
