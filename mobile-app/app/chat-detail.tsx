import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, Image, TextInput, KeyboardAvoidingView, Platform, Keyboard } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation } from '@/context/LanguageContext';
import { getLocaleTag } from '@/i18n';
import { useAuth } from '@/hooks/use-auth';
import { dbService, MessageModel } from '@/services/dbService';
import { appAlert } from '@/services/appAlert';
import { pickParam, safeBack } from '@/utils/navigation';

export default function ChatDetailScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { t, translateDynamic } = useTranslation();
  const { user } = useAuth();
  const styles = useStyles(theme);
  const scrollViewRef = useRef<ScrollView>(null);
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
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    });

    const keyboardShowEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const keyboardListener = Keyboard.addListener(keyboardShowEvent, () => {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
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
    if (!inputText.trim() || isSending) return;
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
        text: textToSend
      });
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 50);
    } catch (e) {
      console.log('Mesaj gönderme hatası:', e);
      setInputText(textToSend);
      appAlert.alert(t('common.error'), t('chat.sendError'));
    } finally {
      setIsSending(false);
    }
  };

  const formatMsgTime = (timeVal: any) => {
    if (!timeVal) return '';
    try {
      const date = typeof timeVal?.toDate === 'function' ? timeVal.toDate() : new Date(timeVal);
      if (isNaN(date.getTime())) return '';
      return date.toLocaleTimeString(getLocaleTag(), { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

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
          <View style={styles.headerRight}>
            <TouchableOpacity style={[styles.iconBtnHover, { backgroundColor: theme.surfaceContainerHighest, borderRadius: 8 }]} onPress={() => appAlert.alert(t('chat.callTitle'), t('chat.callComingSoon'))} accessibilityLabel={t('chat.callA11y')} accessibilityRole="button">
              <MaterialIcons name="call" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>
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
        <ScrollView 
          ref={scrollViewRef}
          contentContainerStyle={styles.chatScroll} 
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
        >
          {/* Date Indicator */}
          <View style={styles.dateIndicatorWrap}>
            <View style={styles.dateIndicator}>
              <Text style={styles.dateIndicatorText}>{t('chat.liveMessagesBadge')}</Text>
            </View>
          </View>

          {messages.length === 0 && (
            <View style={{ alignItems: 'center', paddingVertical: 40, gap: 12 }}>
              <MaterialIcons name="chat-bubble-outline" size={48} color={theme.surfaceContainerHighest} />
              <Text style={{ fontFamily: Fonts.body, fontSize: 13, color: theme.textMuted, textAlign: 'center' }}>
                {t('chat.noMessagesYet')}
              </Text>
            </View>
          )}

          {/* Messages */}
          {messages.map((item) => {
            const isSystem = item.type === 'system' || item.senderId === 'system';
            const displayText = item.i18nKey
              ? translateDynamic(item.i18nKey, item.i18nParams, item.text)
              : item.text;

            if (isSystem) {
              return (
                <View key={item.id} style={styles.systemMsgWrap}>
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
              <View key={item.id}>
                {!isSelf ? (
                  <View style={styles.msgLeftWrap}>
                    <Text style={styles.msgSenderName}>{senderDisplayName}</Text>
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
          })}
        </ScrollView>

        {/* Input Bar */}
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
        </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = (theme: any) => StyleSheet.create({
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
  msgSenderName: {
    fontFamily: Fonts.label,
    fontSize: 11,
    color: theme.secondary,
    marginLeft: 4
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
