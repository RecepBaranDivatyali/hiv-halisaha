import React, { useState, useCallback } from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useRouter } from 'expo-router';
import { SideMenu } from '@/components/SideMenu';
import { CreateMatchModal } from '@/components/CreateMatchModal';
import { useMatches, isUserInMatchItem } from '@/hooks/use-matches';
import { useAuth } from '@/hooks/use-auth';
import { useUnreadNotifications } from '@/hooks/use-unread-notifications';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { NotificationCenterModal } from '@/components/NotificationCenterModal';
import { Skeleton } from '@/components/Skeleton';
import { useTheme } from '@/context/ThemeContext';
import { isMatchPast, parseTargetTimestamp } from '@/services/dateUtils';
import { AppGuideModal } from '@/components/AppGuideModal';
import { useTranslation } from '@/context/LanguageContext';
import { formatMatchDateDisplay, translateMatchStatus, formatLocaleNumber, toLocaleUpper } from '@/i18n';

export default function MatchesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { unreadCount } = useUnreadNotifications();
  const { matches, pastMatches, loading, reloadMatches } = useMatches();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const styles = useStyles(theme);

  const isUserMatch = useCallback((m: any) => {
    return isUserInMatchItem(m, user?.uid, user?.name);
  }, [user]);

  const [activeTab, setActiveTab] = useState<'active' | 'past'>('active');
  const [activeFilter, setActiveFilter] = useState<'all' | 'mine'>('all');

  const actualActiveMatches = matches
    .filter(m => !isMatchPast(m.dateTime) && m.status !== 'completed' && m.status !== 'cancelled')
    .filter(m => activeFilter === 'mine' ? isUserMatch(m) : true)
    .sort((a, b) => {
      // Önce kullanıcının kendi maçları öne çıksın
      const aMine = isUserMatch(a) ? 1 : 0;
      const bMine = isUserMatch(b) ? 1 : 0;
      if (aMine !== bMine) return bMine - aMine;
      return parseTargetTimestamp(a.dateTime) - parseTargetTimestamp(b.dateTime);
    });

  // Yalnızca kullanıcının bizzat dahil olduğu geçmiş maçlar
  const actualPastMatches = [
    ...pastMatches.filter(isUserMatch),
    ...matches.filter(m => (isMatchPast(m.dateTime) || m.status === 'completed') && isUserMatch(m))
  ]
    .filter((m, i, arr) => arr.findIndex(x => x.id === m.id) === i)
    .sort((a, b) => parseTargetTimestamp(b.dateTime) - parseTargetTimestamp(a.dateTime));

  // Kullanıcının daha önce en az 1 maça katılıp katılmadığı veya oluşturup oluşturmadığı
  const hasEverPlayedOrCreated = Boolean(
    actualPastMatches.length > 0 || 
    (user?.stats?.matchesPlayed ?? 0) > 0 ||
    matches.some(isUserMatch)
  );

  const [menuVisible, setMenuVisible] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [guideVisible, setGuideVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await reloadMatches();
    } catch (e) {
      console.error('Maçları yenileme hatası:', e);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <SideMenu 
        visible={menuVisible} 
        onClose={() => setMenuVisible(false)} 
        onOpenNotifications={() => setNotifModalVisible(true)} 
        onOpenGuide={() => setGuideVisible(true)}
      />
      <AppGuideModal visible={guideVisible} onClose={() => setGuideVisible(false)} />
      <NotificationCenterModal visible={notifModalVisible} onClose={() => setNotifModalVisible(false)} />
      <CreateMatchModal 
        visible={createModalVisible} 
        onClose={() => setCreateModalVisible(false)}
        onSuccess={async (created) => {
          await reloadMatches();
          if (created?.id) {
            router.push({ pathname: '/match-room', params: { matchId: created.id } });
          } else {
            router.replace({ pathname: '/(tabs)', params: { matchCreated: '1' } });
          }
        }}
      />

      {/* TopAppBar */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.iconBtnHover} 
          onPress={() => setMenuVisible(true)} 
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityLabel={t('matches.a11y.menu')} 
          accessibilityRole="button"
        >
          <MaterialIcons name="menu" size={24} color={theme.primary} />
        </TouchableOpacity>
        <Text style={styles.brandTitle}>{t('app.shortName')}</Text>
        <TouchableOpacity 
          style={styles.iconBtnHover} 
          onPress={() => setNotifModalVisible(true)} 
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityLabel={t('matches.a11y.notifications')} 
          accessibilityRole="button"
        >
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
        {/* Screen Header & Filters */}
        <View style={styles.screenHeaderBox}>
          <View style={styles.screenHeaderTop}>
            <Text style={styles.pageTitle}>{t('matches.title')}</Text>
            <TouchableOpacity style={styles.filterBtn} onPress={onRefresh} accessibilityLabel={t('matches.a11y.refresh')} accessibilityRole="button">
              <MaterialIcons name="refresh" size={22} color={theme.primary} />
            </TouchableOpacity>
          </View>
          
          {/* Segmented Control */}
          <View style={styles.segmentContainer}>
            <TouchableOpacity 
              style={[styles.segmentBtn, activeTab === 'active' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('active')}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'active' }}
            >
              <Text style={[styles.segmentText, activeTab === 'active' && styles.segmentTextActive]}>{t('matches.tab.active')}</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.segmentBtn, activeTab === 'past' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('past')}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'past' }}
            >
              <Text style={[styles.segmentText, activeTab === 'past' && styles.segmentTextActive]}>{t('matches.tab.past')}</Text>
            </TouchableOpacity>
          </View>

          {/* Aktif Maçlar Alt Filtre Butonları */}
          {activeTab === 'active' && (
            <View style={styles.filterChipRow}>
              <TouchableOpacity 
                style={[styles.filterChip, activeFilter === 'all' && styles.filterChipActive]}
                onPress={() => setActiveFilter('all')}
                activeOpacity={0.8}
              >
                <Text style={[styles.filterChipText, activeFilter === 'all' && styles.filterChipTextActive]}>
                  {t('matches.filterAll', {
                    count: formatLocaleNumber(
                      matches.filter(m => !isMatchPast(m.dateTime) && m.status !== 'completed' && m.status !== 'cancelled').length
                    ),
                  })}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.filterChip, activeFilter === 'mine' && styles.filterChipActive]}
                onPress={() => setActiveFilter('mine')}
                activeOpacity={0.8}
              >
                <Text style={[styles.filterChipText, activeFilter === 'mine' && styles.filterChipTextActive]}>
                  {t('matches.filterMine', {
                    count: formatLocaleNumber(
                      matches.filter(m => !isMatchPast(m.dateTime) && m.status !== 'completed' && m.status !== 'cancelled' && isUserMatch(m)).length
                    ),
                  })}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Active Matches */}
        {activeTab === 'active' && (
          <View style={styles.matchesList}>
            {loading ? (
              [1, 2, 3].map((item) => (
                <View key={item} style={[styles.matchCard, { padding: 16, borderLeftColor: theme.surfaceContainerHigh }]}>
                  <Skeleton width={100} height={20} borderRadius={6} style={{ marginBottom: 12 }} />
                  <View style={[styles.matchCardBody, { backgroundColor: 'transparent', padding: 0 }]}>
                    <Skeleton width={50} height={50} borderRadius={12} style={{ marginRight: 12 }} />
                    <View style={{ flex: 1, gap: 8 }}>
                      <Skeleton width="80%" height={16} />
                      <Skeleton width="50%" height={14} />
                    </View>
                  </View>
                </View>
              ))
            ) : actualActiveMatches.length === 0 ? (
              <View style={{ alignItems: 'center', paddingVertical: 60, gap: 16 }}>
                <MaterialIcons name="sports-soccer" size={64} color={theme.surfaceContainerHighest} />
                <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 18, color: theme.textMuted, textAlign: 'center' }}>
                  {activeFilter === 'mine' ? t('matches.emptyMineTitle') : t('matches.emptyAllTitle')}
                </Text>
                <Text style={{ fontFamily: Fonts.body, fontSize: 13, color: theme.textMuted, textAlign: 'center', maxWidth: 300, lineHeight: 19 }}>
                  {hasEverPlayedOrCreated 
                    ? (activeFilter === 'mine' 
                        ? t('matches.emptyMineSub')
                        : t('matches.emptyAllSub'))
                    : t('matches.emptyFirstSub')}
                </Text>
                <TouchableOpacity 
                  style={{ backgroundColor: theme.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, marginTop: 8 }}
                  onPress={() => setCreateModalVisible(true)}
                >
                  <Text style={{ fontFamily: Fonts.headlineBold, color: theme.onPrimary, fontSize: 13 }}>
                    {hasEverPlayedOrCreated ? t('matches.createNewMatch') : t('matches.createFirstMatch')}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : actualActiveMatches.map((match, idx) => {
              const isOrganizer = Boolean(
                (user?.uid && match.organizerId === user.uid) ||
                (user?.name && user.name.trim().length >= 2 && match.organizer?.toLowerCase() === user.name.trim().toLowerCase())
              );
              const isCaptainB = Boolean(user?.uid && match.captainBId === user.uid);
              const isJoined = isUserMatch(match);
              const isMatchFull = (match.joinedPlayersCount ?? 0) >= (match.totalRequiredPlayers ?? 14);
              
              const badgeColor = isOrganizer ? theme.primary : isCaptainB ? theme.secondary : isJoined ? theme.secondary : theme.textMuted;
              const badgeBg = isOrganizer ? `${theme.primary}25` : isCaptainB ? `${theme.secondary}25` : isJoined ? `${theme.secondary}25` : `${theme.border}33`;
              const badgeText = isOrganizer
                ? t('matches.roleOrganizer')
                : isCaptainB
                  ? t('matches.roleCaptainB')
                  : isJoined
                    ? t('matches.roleJoined')
                    : toLocaleUpper(translateMatchStatus(isMatchFull ? 'full' : 'open'));
              const cardBorder = isOrganizer ? theme.primary : isCaptainB ? theme.secondary : isJoined ? theme.secondary : `${theme.border}66`;
              const iconColor = isOrganizer ? theme.primary : isCaptainB ? theme.secondary : isJoined ? theme.secondary : theme.textMuted;

              return (
                <Animated.View key={match.id || idx} entering={FadeInRight.delay(Math.min(idx, 6) * 50).springify()}>
                  <View style={[styles.matchCard, { borderLeftColor: cardBorder }]}>
                    {/* Üst Başlık Satırı: Saha Rozeti (Sol) ve Durum Rozeti (Sağ) */}
                    <View style={styles.matchCardTopHeader}>
                      <View style={styles.matchCardTopBadges}>
                        {match.hasReservation ? (
                          <View style={styles.resMiniBadge}>
                            <MaterialIcons name="verified" size={11} color="#22c55e" />
                            <Text style={styles.resMiniBadgeText}>{t('matches.pitchReady')}</Text>
                          </View>
                        ) : match.isPitchFlexible ? (
                          <View style={styles.flexMiniBadge}>
                            <MaterialIcons name="location-searching" size={11} color="#f59e0b" />
                            <Text style={styles.flexMiniBadgeText}>{t('matches.pitchNeeded')}</Text>
                          </View>
                        ) : (
                          <View style={styles.flexMiniBadge}>
                            <MaterialIcons name="schedule" size={11} color="#f59e0b" />
                            <Text style={styles.flexMiniBadgeText}>{t('matches.noReservation')}</Text>
                          </View>
                        )}
                      </View>
                      <View style={[styles.matchStatusBadge, { backgroundColor: badgeBg }]}>
                        <Text style={[styles.matchStatusText, { color: badgeColor }]}>
                          {badgeText}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.matchCardBody}>
                      <View style={styles.matchInfoRow}>
                        <View style={styles.matchIconWrap}>
                          <MaterialIcons name="sports-soccer" size={32} color={iconColor} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.matchTitle} numberOfLines={2}>{match.arena}</Text>
                          <Text style={styles.matchSubtitle}>{formatMatchDateDisplay(match.dateTime)} • {match.mode}</Text>
                        </View>
                      </View>
                      <View style={styles.matchStatusRow}>
                        <View>
                          <Text style={styles.rosterStatus}>
                            {t('matches.feePerPerson', { fee: formatLocaleNumber(match.fee ?? 0) })}
                          </Text>
                          <Text style={styles.timeTag}>
                            {t('matches.squadCount', {
                              joined: formatLocaleNumber(match.joinedPlayersCount ?? 0),
                              total: formatLocaleNumber(match.totalRequiredPlayers ?? 0),
                            })}
                          </Text>
                        </View>
                        <TouchableOpacity style={styles.detailBtn} onPress={() => router.push({ pathname: '/match-room', params: { matchId: match.id } })}>
                          <Text style={styles.detailBtnText}>{t('matches.matchRoom')}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                </Animated.View>
              );
            })}
          </View>
        )}

        {/* Past Matches */}
        {activeTab === 'past' && (
          <View style={styles.matchesList}>
            {loading ? (
              [1, 2, 3].map((item) => (
                <View key={item} style={[styles.matchCard, { padding: 16, borderLeftColor: theme.surfaceContainerHigh }]}>
                  <Skeleton width={100} height={20} borderRadius={6} style={{ marginBottom: 12 }} />
                  <View style={[styles.matchCardBody, { backgroundColor: 'transparent', padding: 0 }]}>
                    <Skeleton width={50} height={50} borderRadius={12} style={{ marginRight: 12 }} />
                    <View style={{ flex: 1, gap: 8 }}>
                      <Skeleton width="80%" height={16} />
                      <Skeleton width="50%" height={14} />
                    </View>
                  </View>
                </View>
              ))
            ) : actualPastMatches.length === 0 ? (
              <View style={{ alignItems: 'center', paddingVertical: 60, gap: 16 }}>
                <MaterialIcons name="history" size={64} color={theme.surfaceContainerHighest} />
                <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 18, color: theme.textMuted, textAlign: 'center' }}>{t('matches.emptyPastTitle')}</Text>
                <Text style={{ fontFamily: Fonts.body, fontSize: 13, color: theme.textMuted, textAlign: 'center', maxWidth: 280 }}>
                  {t('matches.emptyPastSub')}
                </Text>
              </View>
            ) : actualPastMatches.map((match, idx) => (
              <Animated.View key={match.id || idx} entering={FadeInRight.delay(Math.min(idx, 6) * 50).springify()}>
                <View style={[styles.matchCard, { borderLeftColor: theme.secondary }]}>
                  <View style={styles.matchCardTopHeader}>
                    <View />
                    <View style={[styles.matchStatusBadge, { backgroundColor: `${theme.secondary}22` }]}>
                      <Text style={[styles.matchStatusText, { color: theme.secondary }]}>
                        {toLocaleUpper(translateMatchStatus(match.status === 'cancelled' ? 'cancelled' : 'completed'))}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.matchCardBody}>
                    <View style={styles.matchInfoRow}>
                      <View style={styles.matchIconWrap}>
                        <MaterialIcons name="sports-soccer" size={32} color={theme.secondary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.matchTitle} numberOfLines={2}>{match.arena}</Text>
                        <Text style={styles.matchSubtitle}>{formatMatchDateDisplay(match.dateTime)} • {match.mode}</Text>
                      </View>
                    </View>
                    <View style={styles.matchStatusRow}>
                      <View>
                        <Text style={[styles.rosterStatus, { color: theme.primary }]}>{match.score || '-'}</Text>
                        <Text style={styles.timeTag}>{t('matches.matchScore')}</Text>
                      </View>
                      {match.status !== 'cancelled' && ((match.joinedPlayersCount || Object.keys(match.slots || {}).length) >= 2) && (
                        <TouchableOpacity style={styles.detailBtn} onPress={() => router.push({ pathname: '/rate-match', params: { matchId: match.id } })}>
                          <Text style={styles.detailBtnText}>{t('matches.rate')}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </View>
              </Animated.View>
            ))}
          </View>
        )}

      </ScrollView>

      {/* FAB: Create Match */}
      <TouchableOpacity 
        style={styles.fabBtn} 
        onPress={() => setCreateModalVisible(true)}
        accessibilityLabel={t('matches.a11y.createMatch')}
        accessibilityRole="button"
      >
        <MaterialIcons name="add" size={32} color={theme.onPrimary} />
      </TouchableOpacity>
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
    paddingHorizontal: 24,
    backgroundColor: `${theme.background}cc`,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle,
    zIndex: 50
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
    fontSize: 24,
    color: theme.primary,
    fontStyle: 'italic',
    textTransform: 'uppercase',
    letterSpacing: -1
  },
  scrollContent: {
    paddingTop: 32,
    paddingHorizontal: 16,
    paddingBottom: 100
  },
  screenHeaderBox: {
    gap: 24,
    marginBottom: 32
  },
  screenHeaderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end'
  },
  pageTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 36,
    color: theme.text,
    fontStyle: 'italic',
    textTransform: 'uppercase',
    letterSpacing: -1
  },
  filterBtn: {
    backgroundColor: theme.surfaceContainer,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.border
  },
  segmentContainer: {
    flexDirection: 'row',
    backgroundColor: theme.surface,
    padding: 4,
    borderRadius: 8
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 6
  },
  segmentBtnActive: {
    backgroundColor: theme.surfaceContainerHighest,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 4
  },
  segmentText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.textMuted,
    letterSpacing: 1.5
  },
  segmentTextActive: {
    color: theme.primary
  },
  filterChipRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  filterChipActive: {
    backgroundColor: `${theme.primary}20`,
    borderColor: theme.primary,
  },
  filterChipText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.textMuted,
    letterSpacing: 0.5,
  },
  filterChipTextActive: {
    color: theme.primary,
  },
  matchesList: {
    gap: 16
  },
  matchCard: {
    backgroundColor: theme.surface,
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    overflow: 'hidden',
    gap: 10,
  },
  matchCardTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    minHeight: 24,
  },
  matchCardTopBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  matchStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  matchStatusText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  matchCardBody: {
    gap: 16
  },
  matchInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8
  },
  matchIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 4,
    backgroundColor: theme.surfaceContainerHighest,
    alignItems: 'center',
    justifyContent: 'center'
  },
  matchTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 18,
    color: theme.text,
    textTransform: 'uppercase',
    lineHeight: 20
  },
  matchSubtitle: {
    fontFamily: Fonts.body,
    fontSize: 14,
    fontWeight: '500',
    color: theme.textMuted,
    marginTop: 2
  },
  matchStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8
  },
  rosterStatus: {
    fontFamily: Fonts.headlineBold,
    fontSize: 20,
    color: theme.text,
    fontStyle: 'italic',
    textTransform: 'uppercase',
    letterSpacing: -1
  },
  timeTag: {
    fontFamily: Fonts.label,
    fontSize: 10,
    fontWeight: 'bold',
    color: theme.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginTop: 2
  },
  detailBtn: {
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.surfaceContainer,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8
  },
  detailBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.text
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
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 24,
    elevation: 8,
    borderWidth: 2,
    borderColor: `${theme.primary}40`
  },
  resMiniBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  resMiniBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: '#22c55e',
  },
  flexMiniBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  flexMiniBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: '#f59e0b',
  },
});
