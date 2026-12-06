import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { StyleSheet, View, Text, FlatList, TouchableOpacity, Image, TextInput, KeyboardAvoidingView, Platform, Keyboard } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation } from '@/context/LanguageContext';
import { getLocaleTag } from '@/i18n';
import { useAuth } from '@/hooks/use-auth';
import { dbService, MessageModel, ReportTargetType } from '@/services/dbService';
import { appAlert } from '@/services/appAlert';
import { pickParam, safeBack } from '@/utils/navigation';
import { ReportModal } from '@/components/ReportModal';

export default function ChatDetailScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { t, translateDynamic } = useTranslation();
  const { user, blockUser, unblockUser } = useAuth();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const flatListRef = useRef<FlatList<MessageModel>>(null);
  const params = useLocalSearchParams<{
    conversationId?: string | string[];
    userName?: string | string[];
    avatar?: string | string[];
    recipientId?: string | string[];
    title?: string | string[];
  }>();

  const conversationIdParam = pickParam(params.conversationId);
  const userNameParam = pickParam(params.userName);
  const avatarParam = pickParam(params.avatar);
  const recipientIdParam = pickParam(params.recipientId);
  const titleParam = pickParam(params.title);

  const otherUserName = userNameParam || titleParam || t('chat.chatTitleFallback');
  const otherAvatar = avatarParam || 'https://lh3.googleusercontent.com/aida-public/AB6AXuD61ghtvJ5sJMQ7y3fD6Z_Ofd2S-DzwZ9il8dq6Fso8NMmg-Tkq63ki6TyBmTGKXf_ywAxfY8d0QQXSdPpDl6ppdLL89aww_eFnmBSi_-QELpMWokrZFoAKoHyiqaFQ566c3N-JvTKbu2r8ZTFl1P3T2VEJ8tn1uNe9kzEfLPmbOut5nd7pdEu76Bc4M5oqcDoKZ9p4rnuG4YBC1M4ICV9DM5_xplUAGZS-xailrob1N-XgNYCXmqen_ioHfxLib6k6uReyvMAKisex';

  const chatId = conversationIdParam || (recipientIdParam && user?.uid ? [user.uid, recipientIdParam].sort().join('_') : '');

  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<MessageModel[]>([]);
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    targetUserId?: string;
    targetUserName?: string;
    contextId?: string;
  } | null>(null);

  const isGroupRoom =
    chatId.startsWith('match_') ||
    chatId.startsWith('club_') ||
    chatId === 'general_chat';

  const resolvedOtherUserId = useMemo(() => {
    if (isGroupRoom) return undefined;
    if (recipientIdParam && recipientIdParam !== user?.uid) return recipientIdParam;
    if (!chatId || !user?.uid) return undefined;
    const cleanId = chatId.startsWith('dm_') ? chatId.slice(3) : chatId;
    if (cleanId.startsWith(`${user.uid}_`)) {
      return cleanId.slice(user.uid.length + 1) || undefined;
    }
    if (cleanId.endsWith(`_${user.uid}`)) {
      return cleanId.slice(0, -(user.uid.length + 1)) || undefined;
    }
    const otherSender = messages.find(
      (m) => m.senderId && m.senderId !== 'system' && m.senderId !== user.uid
    )?.senderId;
    return otherSender || undefined;
  }, [isGroupRoom, recipientIdParam, chatId, user?.uid, messages]);

  const blockedSet = useMemo(() => new Set(user?.blockedUsers || []), [user?.blockedUsers]);
  const isOtherUserBlocked = Boolean(resolvedOtherUserId && blockedSet.has(resolvedOtherUserId));
  const canModerateOtherUser = Boolean(
    resolvedOtherUserId && user?.uid && resolvedOtherUserId !== user.uid
  );

  const visibleMessages = useMemo(() => {
    return messages.filter(
      (item) =>
        !item.senderId ||
        item.senderId === 'system' ||
        item.senderId === user?.uid ||
        !blockedSet.has(item.senderId)
    );
  }, [messages, user?.uid, blockedSet]);

  const hiddenBlockedCount = messages.length - visibleMessages.length;

  useEffect(() => {
    if (!chatId) {
      setMessages([]);
      return;
    }

    let isMounted = true;
    let scrollTimer: ReturnType<typeof setTimeout> | null = null;

    const unsub = dbService.subscribeMessages(chatId, (newMsgs) => {
      if (!isMounted) return;
      setMessages(newMsgs);
      if (scrollTimer) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    });

    const keyboardShowEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const keyboardListener = Keyboard.addListener(keyboardShowEvent, () => {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 50);
    });

    return () => {
      isMounted = false;
      if (scrollTimer) clearTimeout(scrollTimer);
      if (unsub) unsub();
      keyboardListener.remove();
    };
  }, [chatId]);

  const handleSend = async () => {
    if (!inputText.trim() || isSending || isOtherUserBlocked) return;
    if (!chatId || !user?.uid) {
      appAlert.alert(t('common.error'), t('chat.noActiveChannelError'));
      return;
    }
    const textToSend = inputText.trim().slice(0, 1000);
    setInputText('');
    setIsSending(true);

    try {
      await dbService.sendMessage(chatId, {
        senderId: user.uid,
        senderName: user?.name || t('common.player'),
        senderAvatar: user?.avatar || '',
        text: textToSend,
        ...(resolvedOtherUserId ? { recipientId: resolvedOtherUserId } : {}),
      });
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 50);
    } catch (e) {
      console.log('Mesaj gönderme hatası:', e);
      setInputText(textToSend);
      appAlert.alert(t('common.error'), t('chat.sendError'));
    } finally {
      setIsSending(false);
    }
  };

  const handleToggleBlock = () => {
    if (!resolvedOtherUserId || resolvedOtherUserId === user?.uid) return;
    if (isOtherUserBlocked) {
      unblockUser(resolvedOtherUserId)
        .then(() => {
          appAlert.alert(t('ugc.unblock'), t('ugc.unblockSuccess'));
        })
        .catch(() => {
          appAlert.alert(t('common.error'), t('chat.blockFailed'));
        });
      return;
    }

    setTimeout(
      () => {
        appAlert.confirm(
          t('ugc.blockConfirmTitle'),
          t('ugc.blockConfirmMsg'),
          async () => {
            try {
              await blockUser(resolvedOtherUserId);
              appAlert.alert(t('ugc.blockConfirmTitle'), t('ugc.blockSuccess'));
            } catch {
              appAlert.alert(t('common.error'), t('chat.blockFailed'));
            }
          },
          { confirmText: t('ugc.block'), cancelText: t('common.cancel'), destructive: true }
        );
      },
      Platform.OS === 'ios' ? 200 : 0
    );
  };

  const handleOpenSafetyMenu = () => {
    if (!canModerateOtherUser || !resolvedOtherUserId) return;
    appAlert.choose(
      t('chat.safetyMenuTitle'),
      t('chat.safetyMenuMsg', { name: otherUserName }),
      [
        {
          text: t('ugc.report'),
          onPress: () => {
            setTimeout(
              () => {
                setReportTarget({
                  targetType: 'message',
                  targetId: chatId,
                  targetUserId: resolvedOtherUserId,
                  targetUserName: otherUserName,
                  contextId: chatId,
                });
              },
              Platform.OS === 'ios' ? 250 : 0
            );
          },
        },
        {
          text: isOtherUserBlocked ? t('ugc.unblock') : t('ugc.block'),
          style: isOtherUserBlocked ? 'default' : 'destructive',
          onPress: handleToggleBlock,
        },
        {
          text: t('common.cancel'),
          style: 'cancel',
        },
      ]
    );
  };

  const formatMsgTime = useCallback((timeVal: any) => {
    if (!timeVal) return '';
    try {
      const date = typeof timeVal?.toDate === 'function' ? timeVal.toDate() : new Date(timeVal);
      if (isNaN(date.getTime())) return '';
      return date.toLocaleTimeString(getLocaleTag(), { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }, []);

  const messageKeyExtractor = useCallback(
    (item: MessageModel, index: number) => item.id || `msg-${index}`,
    []
  );

  const listHeaderComponent = useMemo(
    () => (
      <>
        {/* Date Indicator */}
        <View style={styles.dateIndicatorWrap}>
          <View style={styles.dateIndicator}>
            <Text style={styles.dateIndicatorText}>{t('chat.liveMessagesBadge')}</Text>
          </View>
        </View>

        {hiddenBlockedCount > 0 && (
          <View style={styles.blockedNoticePill}>
            <MaterialIcons name="block" size={14} color={theme.textMuted} />
            <Text style={styles.blockedNoticeText}>{t('chat.blockedMessagesHidden')}</Text>
          </View>
        )}
      </>
    ),
    [styles, t, hiddenBlockedCount, theme.textMuted]
  );

  const listEmptyComponent = useMemo(
    () => (
      <View style={{ alignItems: 'center', paddingVertical: 40, gap: 12 }}>
        <MaterialIcons name="chat-bubble-outline" size={48} color={theme.surfaceContainerHighest} />
        <Text style={{ fontFamily: Fonts.body, fontSize: 13, color: theme.textMuted, textAlign: 'center' }}>
          {isOtherUserBlocked ? t('chat.blockedMessagesHidden') : t('chat.noMessagesYet')}
        </Text>
      </View>
    ),
    [theme.surfaceContainerHighest, theme.textMuted, isOtherUserBlocked, t]
  );

  const renderMessageItem = useCallback(
    ({ item }: { item: MessageModel }) => {
      const isSystem = item.type === 'system' || item.senderId === 'system';
      const displayText = item.i18nKey
        ? translateDynamic(item.i18nKey, item.i18nParams, item.text)
        : item.text;

      if (isSystem) {
        return (
          <View style={styles.systemMsgWrap}>
            <View style={styles.systemMsgBubble}>
              <Text style={styles.systemMsgText}>{displayText}</Text>
            </View>
          </View>
        );
      }

      const isSelf = item.senderId === user?.uid;
      const senderDisplayName =
        item.senderName === 'Sistem' || item.senderName === 'System'
          ? t('common.system')
          : item.senderName;

      return (
        <View>
          {!isSelf ? (
            <View style={styles.msgLeftWrap}>
              <View style={styles.msgSenderHeader}>
                <Text style={styles.msgSenderName}>{senderDisplayName}</Text>
                {isGroupRoom && Boolean(item.senderId) && (
                  <TouchableOpacity
                    onPress={() =>
                      setReportTarget({
                        targetType: 'message',
                        targetId: item.id || chatId,
                        targetUserId: item.senderId,
                        targetUserName: senderDisplayName,
                        contextId: chatId,
                      })
                    }
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel={t('ugc.report')}
                    accessibilityRole="button"
                  >
                    <MaterialIcons name="outlined-flag" size={14} color={theme.textMuted} />
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.msgLeftBubble}>
                <Text style={styles.msgLeftText}>{displayText}</Text>
              </View>
              <Text style={styles.msgTime}>
                {formatMsgTime(item.createdAt)}
              </Text>
            </View>
          ) : (
            <View style={styles.msgRightWrap}>
              <View style={styles.msgRightBubble}>
                <Text style={styles.msgRightText}>{displayText}</Text>
              </View>
              <View style={styles.msgRightMeta}>
                <Text style={styles.msgTime}>
                  {formatMsgTime(item.createdAt)}
                </Text>
                <MaterialIcons name="done-all" size={14} color={theme.primary} />
              </View>
            </View>
          )}
        </View>
      );
    },
    [translateDynamic, styles, user?.uid, t, isGroupRoom, chatId, theme.textMuted, theme.primary, formatMsgTime]
  );

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 10 : 0}
        style={styles.container}
      >
        {/* TopAppBar */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <TouchableOpacity style={styles.iconBtnHover} onPress={() => safeBack(router, '/conversations')} accessibilityLabel={t('chat.backA11y')} accessibilityRole="button">
              <MaterialIcons name="arrow-back" size={24} color={theme.text} />
            </TouchableOpacity>
            <View style={styles.headerProfileInfo}>
              <View style={styles.headerAvatarWrap}>
                <Image source={{ uri: otherAvatar }} style={styles.headerAvatar} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle} numberOfLines={1}>{otherUserName}</Text>
                <Text style={styles.headerSubtitle}>{t('chat.liveChatBadge')}</Text>
              </View>
            </View>
          </View>
          {canModerateOtherUser && (
            <View style={styles.headerRight}>
              <TouchableOpacity
                style={[styles.iconBtnHover, { backgroundColor: theme.surfaceContainerHighest, borderRadius: 8 }]}
                onPress={handleOpenSafetyMenu}
                accessibilityLabel={t('chat.safetyMenuA11y')}
                accessibilityRole="button"
              >
                <MaterialCommunityIcons
                  name="shield-alert-outline"
                  size={20}
                  color={isOtherUserBlocked ? theme.error : theme.text}
                />
              </TouchableOpacity>
            </View>
          )}
        </View>

        {!chatId ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 }}>
            <MaterialIcons name="chat-bubble-outline" size={48} color={theme.textMuted} />
            <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 16, color: theme.text }}>
              {t('chat.roomNotFoundTitle')}
            </Text>
            <Text style={{ fontFamily: Fonts.body, fontSize: 13, color: theme.textMuted, textAlign: 'center' }}>
              {t('chat.roomNotFoundDesc')}
            </Text>
            <TouchableOpacity
              style={{ marginTop: 8, backgroundColor: theme.primary, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 }}
              onPress={() => safeBack(router, '/conversations')}
            >
              <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.onPrimary }}>{t('chat.backToConversations')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
        <>
        <FlatList
          ref={flatListRef}
          style={{ flex: 1 }}
          data={visibleMessages}
          renderItem={renderMessageItem}
          keyExtractor={messageKeyExtractor}
          ListHeaderComponent={listHeaderComponent}
          ListEmptyComponent={listEmptyComponent}
          contentContainerStyle={styles.chatScroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={20}
          maxToRenderPerBatch={15}
          windowSize={10}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        />

        {/* Input Bar or Blocked Banner */}
        {isOtherUserBlocked ? (
          <View style={styles.blockedBar}>
            <View style={styles.blockedBarLeft}>
              <MaterialIcons name="block" size={18} color={theme.error} />
              <Text style={styles.blockedBarText} numberOfLines={2}>
                {t('chat.blockedBannerText')}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.unblockBtn}
              onPress={handleToggleBlock}
              activeOpacity={0.85}
            >
              <Text style={styles.unblockBtnText}>{t('ugc.unblock')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.inputBar}>
            <TextInput
              style={styles.textInput}
              placeholder={t('chat.messagePlaceholder')}
              placeholderTextColor={theme.textMuted}
              value={inputText}
              onChangeText={setInputText}
              onSubmitEditing={handleSend}
              maxLength={1000}
            />
            <TouchableOpacity
              style={[styles.sendBtn, (!inputText.trim() || isSending) && { opacity: 0.5 }]}
              onPress={handleSend}
              disabled={!inputText.trim() || isSending}
              accessibilityLabel={t('chat.sendA11y')}
              accessibilityRole="button"
            >
              <MaterialIcons name="send" size={20} color={theme.onPrimary} />
            </TouchableOpacity>
          </View>
        )}
        </>
        )}
      </KeyboardAvoidingView>

      {reportTarget && (
        <ReportModal
          visible={Boolean(reportTarget)}
          onClose={() => setReportTarget(null)}
          targetType={reportTarget.targetType}
          targetId={reportTarget.targetId}
          targetUserId={reportTarget.targetUserId}
          targetUserName={reportTarget.targetUserName}
          contextId={reportTarget.contextId}
        />
      )}
    </SafeAreaView>
  );
}

const createStyles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background
  },
  header: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle,
    backgroundColor: theme.surface
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  iconBtnHover: {
    padding: 8,
    borderRadius: 8
  },
  headerProfileInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  headerAvatarWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    overflow: 'hidden'
  },
  headerAvatar: {
    width: '100%',
    height: '100%'
  },
  headerTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 15,
    color: theme.text
  },
  headerSubtitle: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: theme.primary,
    fontWeight: 'bold'
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  chatScroll: {
    padding: 16,
    paddingBottom: 24,
    gap: 16
  },
  dateIndicatorWrap: {
    alignItems: 'center',
    marginVertical: 8
  },
  dateIndicator: {
    backgroundColor: theme.surfaceContainerHighest,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12
  },
  dateIndicatorText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.textMuted
  },
  systemMsgWrap: {
    alignItems: 'center',
    marginVertical: 4,
  },
  systemMsgBubble: {
    backgroundColor: `${theme.primary}15`,
    borderWidth: 1,
    borderColor: `${theme.primary}30`,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    maxWidth: '90%',
  },
  systemMsgText: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.text,
    textAlign: 'center',
    lineHeight: 18,
  },
  msgLeftWrap: {
    alignSelf: 'flex-start',
    maxWidth: '80%',
    gap: 4
  },
  msgSenderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  msgSenderName: {
    fontFamily: Fonts.label,
    fontSize: 11,
    color: theme.secondary,
    marginLeft: 4
  },
  blockedNoticePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.surfaceContainerHighest,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    alignSelf: 'center',
  },
  blockedNoticeText: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
  },
  blockedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: `${theme.error}12`,
    borderTopWidth: 1,
    borderTopColor: `${theme.error}35`,
    gap: 12,
  },
  blockedBarLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  blockedBarText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.text,
    lineHeight: 17,
  },
  unblockBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  unblockBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.onPrimary,
  },
  msgLeftBubble: {
    backgroundColor: theme.surfaceContainerHighest,
    padding: 12,
    borderRadius: 16,
    borderBottomLeftRadius: 4
  },
  msgLeftText: {
    fontFamily: Fonts.body,
    fontSize: 14,
    color: theme.text,
    lineHeight: 20
  },
  msgRightWrap: {
    alignSelf: 'flex-end',
    maxWidth: '80%',
    gap: 4
  },
  msgRightBubble: {
    backgroundColor: theme.primary,
    padding: 12,
    borderRadius: 16,
    borderBottomRightRadius: 4
  },
  msgRightText: {
    fontFamily: Fonts.body,
    fontSize: 14,
    color: theme.onPrimary,
    lineHeight: 20,
    fontWeight: '500'
  },
  msgRightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4
  },
  msgTime: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: theme.surface,
    borderTopWidth: 1,
    borderTopColor: theme.borderSubtle,
    gap: 10
  },
  textInput: {
    flex: 1,
    height: 44,
    backgroundColor: theme.surfaceContainer,
    borderRadius: 22,
    paddingHorizontal: 16,
    fontFamily: Fonts.body,
    fontSize: 14,
    color: theme.text
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center'
  }
});
