import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, Image, RefreshControl, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { collection, query, where, limit, onSnapshot } from 'firebase/firestore';
import { db } from '@/services/firebaseConfig';
import { Fonts } from '@/constants/theme';
import { useRouter } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation } from '@/context/LanguageContext';
import { formatMatchDateDisplay, getLocaleTag } from '@/i18n';
import { useAuth } from '@/hooks/use-auth';
import { useUnreadNotifications } from '@/hooks/use-unread-notifications';
import { useMatches, isUserInMatchItem } from '@/hooks/use-matches';
import { dbService } from '@/services/dbService';
import { safeBack } from '@/utils/navigation';
import { NotificationCenterModal } from '@/components/NotificationCenterModal';

// In-Memory user profile cache to prevent N+1 Firestore queries across snapshots
const userProfileCache = new Map<string, { name: string; avatar?: string }>();

export default function ConversationsScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { unreadCount } = useUnreadNotifications();
  const { matches, reloadMatches } = useMatches();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [notifVisible, setNotifVisible] = useState(false);
  const [conversations, setConversations] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [clubLogo, setClubLogo] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let mounted = true;
    const directLogo = (user as any)?.clubLogo;
    if (directLogo) {
      setClubLogo(directLogo);
      return;
    }
    if (!user?.clubId) {
      setClubLogo('');
      return;
    }
    dbService.getClubById(user.clubId).then(club => {
      if (mounted && club?.logo) {
        setClubLogo(club.logo);
      }
    }).catch(() => {});
    return () => {
      mounted = false;
    };
  }, [user]);

  // Live real-time Firestore conversation subscription
  useEffect(() => {
    let isMounted = true;
    let latestSeq = 0;

    if (!user?.uid) {
      setConversations([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const convRef = collection(db, 'conversations');
    const q = query(convRef, where('participants', 'array-contains', user.uid), limit(50));

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const seq = ++latestSeq;
      try {
        const rawList = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        }));

        // Sort descending by lastMessageTime client-side
        rawList.sort((a: any, b: any) => {
          const tA = a.lastMessageTime?.toMillis 
            ? a.lastMessageTime.toMillis() 
            : (a.lastMessageTime ? new Date(a.lastMessageTime).getTime() : 0);
          const tB = b.lastMessageTime?.toMillis 
            ? b.lastMessageTime.toMillis() 
            : (b.lastMessageTime ? new Date(b.lastMessageTime).getTime() : 0);
          return tB - tA;
        });

        // Filter out non-DM channels (match & club specific rooms)
        const dmList = rawList.filter((c: any) => 
          !c.id.startsWith('match_') && 
          !c.id.startsWith('club_') && 
          c.id !== 'general_chat'
        );

        // Resolve other user info for DMs in a single batched query
        const missingUidsSet = new Set<string>();
        const dmWithOtherUid = dmList.map((conv: any) => {
          const otherUid = Array.isArray(conv.participants)
            ? conv.participants.find((p: string) => p !== user.uid)
            : undefined;
          if (otherUid && (!conv.otherUserName || !conv.avatar) && !userProfileCache.has(otherUid)) {
            missingUidsSet.add(otherUid);
          }
          return { conv, otherUid };
        });

        const missingUids = Array.from(missingUidsSet);
        if (missingUids.length > 0) {
          try {
            const fetchedProfiles = await dbService.getUserProfilesByIds(missingUids);
            for (const uid of missingUids) {
              const profile = fetchedProfiles[uid];
              if (profile) {
                const fetchedName = profile.name || '';
                const fetchedAvatar = profile.avatar;
                if (fetchedName || fetchedAvatar) {
                  userProfileCache.set(uid, { name: fetchedName, avatar: fetchedAvatar });
                }
              }
            }
          } catch {
            // fallback
          }
        }

        const enriched = dmWithOtherUid.map(({ conv, otherUid }) => {
          let otherName = conv.otherUserName;
          let otherAvatar = conv.avatar;

          if (otherUid && (!otherName || !otherAvatar)) {
            const cached = userProfileCache.get(otherUid);
            if (cached) {
              otherName = otherName || cached.name;
              otherAvatar = otherAvatar || cached.avatar;
            }
          }

          return {
            ...conv,
            otherUid,
            otherUserName: otherName || '',
            avatar: otherAvatar,
          };
        });

        if (!isMounted || seq !== latestSeq) return;
        setConversations(enriched);
      } catch (err) {
        console.error('Conversations real-time sync error:', err);
      } finally {
        if (isMounted && seq === latestSeq) {
          setIsLoading(false);
        }
      }
    }, (error) => {
      console.warn('Conversations snapshot listener error:', error);
      if (isMounted) setIsLoading(false);
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [user?.uid]);

  const blockedSet = useMemo(() => new Set(user?.blockedUsers || []), [user?.blockedUsers]);
  const visibleConversations = useMemo(() => {
    return conversations.filter((conv) => {
      if (conv.otherUid && blockedSet.has(conv.otherUid)) return false;
      if (
        Array.isArray(conv.participants) &&
        conv.participants.some((p: string) => p !== user?.uid && blockedSet.has(p))
      ) {
        return false;
      }
      return true;
    });
  }, [conversations, blockedSet, user?.uid]);

  const myMatches = useMemo(
    () => matches.filter((m) => isUserInMatchItem(m, user?.uid, user?.name)),
    [matches, user?.uid, user?.name]
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await reloadMatches();
    setRefreshing(false);
  };

  const formatTimestamp = (timeVal: any) => {
    if (!timeVal) return '';
    try {
      const date = typeof timeVal?.toDate === 'function' ? timeVal.toDate() : new Date(timeVal);
      if (isNaN(date.getTime())) return '';
      const now = new Date();
      const isToday = date.toDateString() === now.toDateString();
      const localeTag = getLocaleTag();
      if (isToday) {
        return date.toLocaleTimeString(localeTag, { hour: '2-digit', minute: '2-digit' });
      }
      return date.toLocaleDateString(localeTag, { day: 'numeric', month: 'short' });
    } catch {
      return '';
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <NotificationCenterModal visible={notifVisible} onClose={() => setNotifVisible(false)} />
      {/* TopAppBar */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity style={styles.iconBtnHover} onPress={() => safeBack(router, '/(tabs)')} accessibilityLabel={t('chat.backA11y')} accessibilityRole="button">
            <MaterialIcons name="arrow-back" size={24} color={theme.primary} />
          </TouchableOpacity>
          <Text style={styles.brandTitle}>{t('chat.conversationsTitle')}</Text>
        </View>
        <TouchableOpacity style={styles.iconBtnHover} onPress={() => setNotifVisible(true)} accessibilityLabel={t('chat.notificationsA11y')} accessibilityRole="button">
          <MaterialIcons name="notifications" size={24} color={theme.primary} />
          {unreadCount > 0 && (
            <View style={styles.notifBadge}>
              <Text style={styles.notifBadgeText}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView 
        contentContainerStyle={styles.scrollContent} 
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        
        {/* Club Team Chat Card */}
        {Boolean(user?.clubName && user?.clubId) && (
          <View style={styles.sectionMargin}>
            <TouchableOpacity 
              style={styles.chatCard} 
              activeOpacity={0.9} 
              onPress={() => router.push({
                pathname: '/chat-detail',
                params: {
                  conversationId: `club_${user!.clubId}`,
                  title: user?.clubName || t('chat.clubChatTitle'),
                  avatar: clubLogo || undefined,
                }
              })}
            >
              <View style={styles.primaryIndicator} />
              <View style={styles.avatarWrapBig}>
                {clubLogo ? (
                  <Image source={{ uri: clubLogo }} style={styles.avatarImgBig} />
                ) : (
                  <View style={[styles.avatarImgBig, { backgroundColor: `${theme.secondary}20`, alignItems: 'center', justifyContent: 'center' }]}>
                    <MaterialIcons name="shield" size={24} color={theme.secondary} />
                  </View>
                )}
              </View>
              <View style={styles.chatInfo}>
                <View style={styles.chatHeader}>
                  <Text style={styles.chatTitle} numberOfLines={1}>{user?.clubName}</Text>
                  <Text style={styles.chatTime}>{t('common.club')}</Text>
                </View>
                <Text style={styles.chatMessageItalic} numberOfLines={1}>{t('chat.clubLiveRoom')}</Text>
              </View>
            </TouchableOpacity>
          </View>
        )}

        {/* Match Chats */}
        <View style={styles.sectionMargin}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('chat.matchChatsTitle')}</Text>
            <Text style={styles.sectionSubtitle}>{t('chat.activeRooms')}</Text>
          </View>
          
          <View style={styles.listWrap}>
            {myMatches.length === 0 ? (
                <View style={{ padding: 20, alignItems: 'center' }}>
                  <Text style={{ color: theme.textMuted, fontFamily: Fonts.body, fontSize: 13, textAlign: 'center' }}>
                    {t('chat.noActiveMatchChats')}
                  </Text>
                </View>
              ) : myMatches.map((match) => (
              <TouchableOpacity 
                key={match.id} 
                style={styles.chatCard} 
                activeOpacity={0.9} 
                onPress={() => router.push({
                  pathname: '/chat-detail',
                  params: { conversationId: `match_${match.id}`, title: t('chat.matchChatRoomTitle', { arena: match.arena }) }
                })}
              >
                <View style={styles.primaryIndicator} />
                <View style={styles.avatarWrapBig}>
                  <View style={[styles.avatarImgBig, { backgroundColor: `${theme.primary}20`, alignItems: 'center', justifyContent: 'center' }]}>
                    <MaterialIcons name="sports-soccer" size={24} color={theme.primary} />
                  </View>
                  <View style={styles.liveBadge}><Text style={styles.liveBadgeText}>{t('chat.liveBadge')}</Text></View>
                </View>
                <View style={styles.chatInfo}>
                  <View style={styles.chatHeader}>
                    <Text style={styles.chatTitle} numberOfLines={1}>{match.arena}</Text>
                    <Text style={styles.chatTime}>{match.mode}</Text>
                  </View>
                  <Text style={styles.chatMessageItalic} numberOfLines={1}>
                    {formatMatchDateDisplay(match.dateTime)} • {t('chat.squadRoom')}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Direct Messages & Connected Players */}
        <View style={styles.sectionMargin}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('chat.directMessagesTitle')}</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/search')}>
              <Text style={styles.seeAllText}>{t('chat.findPlayer')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.listWrapSmall}>
            {isLoading ? (
              <View style={{ padding: 24, alignItems: 'center', gap: 10 }}>
                <ActivityIndicator size="small" color={theme.primary} />
                <Text style={{ color: theme.textMuted, fontFamily: Fonts.body, fontSize: 12 }}>
                  {t('chat.loadingChats')}
                </Text>
              </View>
            ) : visibleConversations.length === 0 ? (
              <View style={{ padding: 24, alignItems: 'center', gap: 10 }}>
                <MaterialIcons name="chat-bubble-outline" size={32} color={theme.surfaceContainerHighest} />
                <Text style={{ color: theme.textMuted, fontFamily: Fonts.body, fontSize: 13, textAlign: 'center' }}>
                  {t('chat.noDirectMessages')}
                </Text>
                <TouchableOpacity 
                  style={{ 
                    marginTop: 6, 
                    backgroundColor: theme.primary, 
                    paddingHorizontal: 16, 
                    paddingVertical: 9, 
                    borderRadius: 10, 
                    flexDirection: 'row', 
                    alignItems: 'center', 
                    gap: 6 
                  }}
                  onPress={() => router.push({ pathname: '/(tabs)/search', params: { tab: 'player' } })}
                  activeOpacity={0.85}
                >
                  <MaterialIcons name="person-search" size={16} color={theme.onPrimary || theme.background} />
                  <Text style={{ color: theme.onPrimary || theme.background, fontFamily: Fonts.headlineBold, fontSize: 12 }}>
                    {t('chat.findPlayerUpper')}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : visibleConversations.map((conv) => {
              const displayOtherName = conv.otherUserName || t('common.player');
              return (
              <TouchableOpacity 
                key={conv.id} 
                style={styles.dmCard} 
                activeOpacity={0.9} 
                onPress={() => router.push({
                  pathname: '/chat-detail',
                  params: { 
                    conversationId: conv.id, 
                    title: conv.otherUserName || t('chat.directChatTitle'),
                    userName: displayOtherName,
                    avatar: conv.avatar || '',
                    recipientId: conv.otherUid || '',
                  }
                })}
              >
                <View style={styles.avatarWrapSmall}>
                  <Image source={{ uri: conv.avatar || 'https://lh3.googleusercontent.com/aida-public/AB6AXuCl2n8X-3eGGDFE7mZ1zAF_AaY8YYRl0bhQM9XKb5COjdw4b__QrKC7pkASjYrTHLE8sJfxPqcSsiqth9PWhnkLdpbf0EGCq_0aZGOspXmncO-8-1r0SzhntrvsX1llUgtTQfcgfMpefsqt1QzTzBPamBhOw896obyjzis3VrVSJjXTvzdZoHKvqkJifFaKWypEZqf0E921XXw9kyGf3jwukAos91pk5c6lvLhCkBRdypMUbEw6DlKE4rcplDshZ_bLwDzdfggaM4qm' }} style={styles.avatarImgSmall} />
                  <View style={[styles.statusDot, { backgroundColor: theme.primary }]} />
                </View>
                <View style={styles.dmInfoBordered}>
                  <View style={styles.chatHeader}>
                    <Text style={styles.dmTitle} numberOfLines={1}>{displayOtherName}</Text>
                    <Text style={styles.dmTimeHighlight}>
                      {formatTimestamp(conv.lastMessageTime)}
                    </Text>
                  </View>
                  <Text style={styles.dmMessageBold} numberOfLines={1}>
                    {conv.lastSenderId === user?.uid ? t('chat.youPrefix') : ''}{conv.lastMessage || t('chat.conversationStarted')}
                  </Text>
                </View>
              </TouchableOpacity>
              );
            })}
          </View>
        </View>

      </ScrollView>

      {/* FAB: Start conversation */}
      <TouchableOpacity 
        style={styles.fabBtn} 
        onPress={() => router.push({ pathname: '/(tabs)/search', params: { tab: 'player' } })}
        accessibilityLabel={t('chat.startNewChatA11y')}
        accessibilityRole="button"
      >
        <MaterialIcons name="person-add" size={26} color={theme.onPrimary} />
      </TouchableOpacity>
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
    paddingHorizontal: 24,
    backgroundColor: `${theme.background}cc`,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle,
    zIndex: 50
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16
  },
  iconBtnHover: {
    padding: 8,
    borderRadius: 8,
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: theme.error,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: theme.background,
  },
  notifBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: '#ffffff',
    lineHeight: 11,
    textAlign: 'center',
  },
  brandTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 20,
    color: theme.primary,
    letterSpacing: -0.5
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 100
  },
  sectionMargin: {
    marginBottom: 28
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14
  },
  sectionTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 16,
    color: theme.text,
    letterSpacing: -0.3
  },
  sectionSubtitle: {
    fontFamily: Fonts.label,
    fontSize: 11,
    color: theme.primary,
    fontWeight: 'bold'
  },
  seeAllText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.primary
  },
  chatCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    position: 'relative',
    overflow: 'hidden',
    marginBottom: 10
  },
  primaryIndicator: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: theme.primary
  },
  avatarWrapBig: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: 14,
    position: 'relative'
  },
  avatarImgBig: {
    width: '100%',
    height: '100%',
    borderRadius: 24
  },
  liveBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: theme.primary,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4
  },
  liveBadgeText: {
    fontFamily: Fonts.label,
    fontSize: 8,
    color: theme.background,
    fontWeight: 'bold'
  },
  chatInfo: {
    flex: 1
  },
  chatHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4
  },
  chatTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 15,
    color: theme.text
  },
  chatTime: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted
  },
  chatMessage: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: theme.textMuted
  },
  chatMessageItalic: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: theme.primary,
    fontStyle: 'italic'
  },
  listWrap: {
    gap: 4
  },
  listWrapSmall: {
    gap: 8
  },
  dmCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border
  },
  avatarWrapSmall: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
    position: 'relative'
  },
  avatarImgSmall: {
    width: '100%',
    height: '100%',
    borderRadius: 20
  },
  statusDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: theme.surface
  },
  dmInfoBordered: {
    flex: 1
  },
  dmTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.text
  },
  dmTimeHighlight: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: theme.primary,
    fontWeight: 'bold'
  },
  dmMessageBold: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.text,
    marginTop: 2
  },
  fabBtn: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8
  }
});
