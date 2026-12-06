import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, TextInput, Image, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useRouter } from 'expo-router';
import { SideMenu } from '@/components/SideMenu';
import { ChallengeModal } from '@/components/ChallengeModal';
import { NotificationCenterModal } from '@/components/NotificationCenterModal';
import { ClubActionModal } from '@/components/ClubActionModal';
import { useTheme } from '@/context/ThemeContext';
import { Skeleton } from '@/components/Skeleton';
import { useAuth } from '@/hooks/use-auth';
import { useUnreadNotifications } from '@/hooks/use-unread-notifications';
import { dbService, ClubModel } from '@/services/dbService';
import { AppGuideModal } from '@/components/AppGuideModal';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { appAlert } from '@/services/appAlert';
import { useTranslation } from '@/context/LanguageContext';
import { formatLocaleNumber } from '@/i18n';

export default function ClubsScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const router = useRouter();
  const { user, saveUser } = useAuth();
  const [menuVisible, setMenuVisible] = useState(false);
  const [challengeModalVisible, setChallengeModalVisible] = useState(false);
  const [selectedClubForChallenge, setSelectedClubForChallenge] = useState<ClubModel | null>(null);
  const [notifVisible, setNotifVisible] = useState(false);
  const [guideVisible, setGuideVisible] = useState(false);
  const [clubActionVisible, setClubActionVisible] = useState(false);
  const [clubActionTab, setClubActionTab] = useState<'create' | 'join'>('create');
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [joiningClubId, setJoiningClubId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [clubsList, setClubsList] = useState<ClubModel[]>([]);
  const { unreadCount } = useUnreadNotifications();
  const [selectedCityFilter, setSelectedCityFilter] = useState('all');

  const loadClubs = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const clubs = await dbService.getClubs();
      if (clubs && clubs.length > 0) {
        setClubsList(clubs);
      } else if (__DEV__) {
        // Geliştirme ortamında DB boş ise demo kulüpler
        setClubsList([
          { id: '1', name: 'CYBER TITANS', desc: t('clubs.demo1Desc'), rank: t('clubs.demo1Rank'), points: 22120, membersCount: 32, maxMembers: 50, level: 8, color: theme.secondary },
          { id: '2', name: 'INFERNO SQUAD', desc: t('clubs.demo2Desc'), rank: t('clubs.demo2Rank'), points: 15400, membersCount: 12, maxMembers: 50, level: 4, color: theme.error },
          { id: '3', name: 'ICE BREAKERS', desc: t('clubs.demo3Desc'), rank: t('clubs.demo3Rank'), points: 18200, membersCount: 24, maxMembers: 50, level: 6, color: theme.tertiary },
          { id: '4', name: 'ZENITH UNITED', desc: t('clubs.demo4Desc'), rank: t('clubs.demo4Rank'), points: 26500, membersCount: 45, maxMembers: 50, level: 12, color: theme.primary },
        ]);
      } else {
        setClubsList([]);
      }
    } catch {
      appAlert.alert(t('common.error'), t('clubs.loadError'));
    } finally {
      setIsLoading(false);
    }
  }, [theme.secondary, theme.error, theme.tertiary, theme.primary, t]);

  useEffect(() => {
    loadClubs();
  }, [loadClubs]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadClubs();
    setRefreshing(false);
  };

  const handleJoinClub = async (club: ClubModel) => {
    if (joiningClubId) return;
    if (!user?.uid) {
      appAlert.alert(t('clubs.loginRequiredTitle'), t('clubs.loginRequiredMsg'));
      return;
    }
    if (user?.clubId) {
      if (user.clubId === club.id) {
        appAlert.alert(t('clubs.alreadyMemberTitle'), t('clubs.alreadyMemberMsg', { clubName: club.name }));
      } else {
        appAlert.alert(
          t('clubs.hasClubTitle'),
          t('clubs.hasClubMsg')
        );
      }
      return;
    }
    if ((club.membersCount ?? 0) >= (club.maxMembers ?? 50)) {
      appAlert.alert(t('clubs.clubFullTitle'), t('clubs.clubFullMsg'));
      return;
    }

    if (club.joinPolicy === 'closed') {
      appAlert.alert(t('clubs.closedTitle'), t('clubs.closedMsg'));
      return;
    }

    if (club.joinPolicy === 'invite') {
      appAlert.confirm(
        t('clubs.inviteRequiredTitle'),
        t('clubs.inviteRequiredMsg', { clubName: club.name }),
        () => {
          setClubActionTab('join');
          setClubActionVisible(true);
        },
        { confirmText: t('clubs.enterInviteCode'), cancelText: t('clubs.giveUp') }
      );
      return;
    }

    if (club.joinPolicy === 'request') {
      appAlert.confirm(
        t('clubs.joinRequestTitle'),
        t('clubs.joinRequestMsg', { clubName: club.name }),
        async () => {
          if (joiningClubId) return;
          setJoiningClubId(club.id || club.name);
          try {
            if (club.id && user?.uid) {
              await dbService.requestToJoinClub(club.id, {
                uid: user.uid,
                name: user.name || t('common.player'),
                avatar: user.avatar,
                position: user.position,
                rating: user.rating,
              });
              appAlert.alert(t('clubs.requestSentTitle'), t('clubs.requestSentMsg'));
            }
          } catch {
            appAlert.alert(t('common.error'), t('clubs.requestErrorMsg'));
          } finally {
            setJoiningClubId(null);
          }
        },
        { confirmText: t('clubs.sendRequest'), cancelText: t('clubs.giveUp') }
      );
      return;
    }

    setJoiningClubId(club.id || club.name);
    try {
      if (club.id) {
        const uid = user.uid;
        await dbService.joinClub(club.id, uid, club.name);
        await saveUser({ clubId: club.id, clubName: club.name, clubLogo: club.logo });
        appAlert.alert(t('clubs.joinSuccessTitle'), t('clubs.joinSuccessMsg', { clubName: club.name }));
        router.push('/my-club');
      }
    } catch {
      appAlert.alert(t('common.error'), t('clubs.joinErrorMsg'));
    } finally {
      setJoiningClubId(null);
    }
  };

  const sortedAllClubs = useMemo(
    () => [...clubsList].sort((a, b) => (b.points || 0) - (a.points || 0)),
    [clubsList]
  );

  const clubRankMap = useMemo(() => {
    const map = new Map<string, number>();
    sortedAllClubs.forEach((club, index) => {
      const key = club.id || club.name;
      if (key && !map.has(key)) {
        map.set(key, index + 1);
      }
    });
    return map;
  }, [sortedAllClubs]);

  const filteredClubs = useMemo(() => {
    const queryLower = searchQuery.trim().toLocaleLowerCase('tr');
    const cityLower = selectedCityFilter.toLocaleLowerCase('tr');
    return sortedAllClubs.filter(c => {
      const matchesSearch =
        !queryLower ||
        Boolean(c.name && c.name.toLocaleLowerCase('tr').includes(queryLower)) ||
        Boolean(c.desc && c.desc.toLocaleLowerCase('tr').includes(queryLower));
      const matchesCity =
        selectedCityFilter === 'all' ||
        Boolean(c.city && c.city.toLocaleLowerCase('tr') === cityLower);
      return matchesSearch && matchesCity;
    });
  }, [sortedAllClubs, searchQuery, selectedCityFilter]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <SideMenu 
        visible={menuVisible} 
        onClose={() => setMenuVisible(false)} 
        onOpenNotifications={() => setNotifVisible(true)} 
        onOpenGuide={() => setGuideVisible(true)}
      />
      <AppGuideModal visible={guideVisible} onClose={() => setGuideVisible(false)} />
      <ChallengeModal 
        visible={challengeModalVisible} 
        onClose={() => {
          setChallengeModalVisible(false);
          setSelectedClubForChallenge(null);
        }} 
        targetClub={selectedClubForChallenge}
        clubsList={clubsList}
      />
      <NotificationCenterModal visible={notifVisible} onClose={() => setNotifVisible(false)} />
      <ClubActionModal 
        visible={clubActionVisible} 
        onClose={() => setClubActionVisible(false)} 
        initialTab={clubActionTab}
        onSuccess={loadClubs}
      />
      
      {/* TopAppBar */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity 
            onPress={() => setMenuVisible(true)} 
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityLabel={t('clubs.a11y.menu')} 
            accessibilityRole="button"
          >
            <MaterialIcons name="menu" size={24} color={theme.primary} />
          </TouchableOpacity>
          <Text style={styles.brandTitle}>{t('app.shortName')}</Text>
        </View>
        <TouchableOpacity 
          style={styles.notificationBtn} 
          onPress={() => setNotifVisible(true)} 
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityLabel={t('clubs.a11y.notifications')} 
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
        {/* Section Header */}
        <View style={styles.sectionHeaderBox}>
          <View>
            <Text style={styles.elitLabel}>{t('clubs.eliteLeague')}</Text>
            <Text style={styles.mainTitle}>{t('clubs.headerTop')}</Text>
            <Text style={[styles.mainTitle, { color: theme.primary }]}>{t('clubs.headerMain')}</Text>
          </View>
          <View style={styles.statBadgeBox}>
            <Text style={styles.statBadgeLabel}>{t('clubs.activeClubsLabel')}</Text>
            <Text style={styles.statBadgeVal}>{formatLocaleNumber(clubsList.length)}</Text>
          </View>
        </View>

        {/* Kullanıcının Kendi Kulübü Varsa Göster */}
        {user?.clubId ? (
          <TouchableOpacity 
            style={styles.myClubBanner} 
            activeOpacity={0.9} 
            onPress={() => router.push('/my-club')}
          >
            <View style={styles.myClubLeft}>
              {(() => {
                const foundClub = clubsList.find(c => c.id === user.clubId);
                const logoUri = foundClub?.logo || (user as any).clubLogo;
                if (logoUri) {
                  return <Image source={{ uri: logoUri }} style={styles.myClubLogoImage} />;
                }
                return (
                  <View style={styles.myClubIconBox}>
                    <MaterialIcons name="shield" size={30} color={theme.primary} />
                  </View>
                );
              })()}
              <View style={{ flex: 1 }}>
                <View style={styles.myClubBadge}>
                  <Text style={styles.myClubBadgeText}>{t('clubs.yourClubBadge')}</Text>
                </View>
                <Text style={styles.myClubName}>{user.clubName || t('clubs.myClubFallback')}</Text>
              </View>
            </View>
            <View style={styles.myClubActionBtn}>
              <Text style={styles.myClubActionText}>{t('clubs.manage')}</Text>
              <MaterialIcons name="chevron-right" size={18} color={theme.primary} />
            </View>
          </TouchableOpacity>
        ) : (
          /* Kulübü Olmayanlar İçin: Kendi Kulübünü Kur Kartı */
          <View style={styles.createClubPromoCard}>
            <View style={styles.promoContent}>
              <View style={styles.promoIconWrap}>
                <MaterialIcons name="shield" size={34} color={theme.primary} />
              </View>
              <View style={styles.promoTextWrap}>
                <View style={styles.promoTag}>
                  <Text style={styles.promoTagText}>{t('clubs.promoTag')}</Text>
                </View>
                <Text style={styles.promoTitle}>{t('clubs.promoTitle')}</Text>
                <Text style={styles.promoDesc}>
                  {t('clubs.promoDesc')}
                </Text>
              </View>
            </View>
            <View style={styles.promoActionsRow}>
              <TouchableOpacity 
                style={styles.createClubPrimaryBtn}
                onPress={() => {
                  setClubActionTab('create');
                  setClubActionVisible(true);
                }}
                activeOpacity={0.85}
              >
                <MaterialIcons name="add-circle" size={18} color={theme.onPrimary} />
                <Text style={styles.createClubPrimaryBtnText}>{t('clubs.createClub')}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.joinClubSecondaryBtn}
                onPress={() => {
                  setClubActionTab('join');
                  setClubActionVisible(true);
                }}
                activeOpacity={0.85}
              >
                <MaterialIcons name="group-add" size={18} color={theme.primary} />
                <Text style={styles.joinClubSecondaryBtnText}>{t('clubs.joinWithCode')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <View style={styles.gridLayout}>
          {/* Main List */}
          <View style={styles.mainCol}>
            {/* Search */}
            <View style={styles.searchBox}>
              <MaterialIcons name="search" size={20} color={theme.textMuted} style={styles.searchIcon} />
              <TextInput 
                placeholder={t('clubs.searchPlaceholder')}
                placeholderTextColor={theme.textMuted}
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            {/* Şehir Hızlı Filtreleri */}
            <View style={{ marginBottom: 14 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {['all', 'İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya'].map((cityName) => {
                  const active = selectedCityFilter === cityName;
                  return (
                    <TouchableOpacity
                      key={cityName}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 16,
                        backgroundColor: active ? `${theme.primary}20` : theme.surfaceContainerHighest,
                        borderWidth: 1,
                        borderColor: active ? theme.primary : theme.borderSubtle,
                      }}
                      onPress={() => setSelectedCityFilter(cityName)}
                      activeOpacity={0.8}
                    >
                      <Text style={{
                        fontFamily: active ? Fonts.headlineBold : Fonts.body,
                        fontSize: 12,
                        color: active ? theme.primary : theme.textMuted
                      }}>
                        {cityName === 'all' ? t('common.all') : cityName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            <View style={styles.listHeader}>
              <View style={styles.listHeaderLeft}>
                <View style={styles.headerBarPrimary} />
                <Text style={styles.listHeaderTitle}>{t('clubs.allClubs')}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {!user?.clubId ? (
                  <TouchableOpacity 
                    onPress={() => {
                      setClubActionTab('create');
                      setClubActionVisible(true);
                    }}
                    style={styles.headerCreateBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <MaterialIcons name="add" size={16} color={theme.primary} />
                    <Text style={styles.headerCreateBtnText}>{t('clubs.createClub')}</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity 
                    onPress={() => router.push('/my-club')}
                    style={styles.headerCreateBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <MaterialIcons name="shield" size={16} color={theme.primary} />
                    <Text style={styles.headerCreateBtnText}>{t('clubs.myClubBtn')}</Text>
                  </TouchableOpacity>
                )}
                {Boolean(user?.clubId) && (
                  <TouchableOpacity 
                    onPress={() => {
                      setSelectedClubForChallenge(null);
                      setChallengeModalVisible(true);
                    }}
                    style={[styles.headerCreateBtn, { borderColor: '#a855f7', backgroundColor: 'rgba(168, 85, 247, 0.12)' }]}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <MaterialIcons name="sports-mma" size={14} color="#c084fc" />
                    <Text style={[styles.headerCreateBtnText, { color: '#c084fc' }]}>{t('clubs.challenge')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Clubs Cards */}
            <View style={{ gap: 16 }}>
              {isLoading ? (
                [1, 2].map((i) => <Skeleton key={i} height={140} borderRadius={16} />)
              ) : filteredClubs.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <View style={styles.emptyIconCircle}>
                    <MaterialIcons name="shield" size={40} color={theme.primary} />
                  </View>
                  <Text style={styles.emptyTitle}>{t('clubs.emptyTitle')}</Text>
                  <Text style={styles.emptySub}>
                    {!user?.clubId ? t('clubs.emptySubNoClub') : t('clubs.emptySubHasClub')}
                  </Text>
                  {!user?.clubId ? (
                    <TouchableOpacity 
                      style={styles.emptyCreateBtn}
                      onPress={() => {
                        setClubActionTab('create');
                        setClubActionVisible(true);
                      }}
                      activeOpacity={0.85}
                    >
                      <MaterialIcons name="add-circle" size={18} color={theme.onPrimary} />
                      <Text style={styles.emptyCreateBtnText}>{t('clubs.createFirstClub')}</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity 
                      style={styles.emptyCreateBtn}
                      onPress={() => router.push('/my-club')}
                      activeOpacity={0.85}
                    >
                      <MaterialIcons name="shield" size={18} color={theme.onPrimary} />
                      <Text style={styles.emptyCreateBtnText}>{t('clubs.goToMyClub')}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : filteredClubs.map((club, idx) => {
                const rankNum = clubRankMap.get(club.id || club.name) ?? idx + 1;
                const isJoiningThis = joiningClubId === (club.id || club.name);
                return (
                <Animated.View key={club.id || club.name} entering={FadeInRight.delay(Math.min(idx, 6) * 50).springify()}>
                  <View style={styles.clubCard}>
                    <TouchableOpacity 
                      style={styles.clubCardTop}
                      activeOpacity={0.85}
                      onPress={() => {
                        if (club.id) {
                          router.push({ pathname: '/my-club', params: { clubId: club.id } });
                        }
                      }}
                    >
                      <View style={{ position: 'relative' }}>
                        {club.logo ? (
                          <Image source={{ uri: club.logo }} style={styles.clubLogoImg} />
                        ) : (
                          <View style={[styles.clubIconCircle, { backgroundColor: `${club.color || theme.primary}20` }]}>
                            <MaterialIcons name="shield" size={28} color={club.color || theme.primary} />
                          </View>
                        )}
                        <View style={{
                          position: 'absolute',
                          bottom: -4,
                          left: -4,
                          backgroundColor: rankNum === 1 ? '#eab308' : rankNum === 2 ? '#94a3b8' : rankNum === 3 ? '#d97706' : (theme.surfaceContainerHighest || '#1e293b'),
                          borderRadius: 8,
                          paddingHorizontal: 5,
                          paddingVertical: 1,
                          borderWidth: 1,
                          borderColor: theme.borderSubtle,
                        }}>
                          <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 9, color: rankNum <= 3 ? '#000000' : theme.text }}>
                            {rankNum === 1 ? '🥇 #1' : rankNum === 2 ? '🥈 #2' : rankNum === 3 ? '🥉 #3' : `#${rankNum}`}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.clubTitleWrap}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={styles.clubNameTitle}>{club.name}</Text>
                          {Boolean(club.city) && (
                            <View style={{ backgroundColor: theme.surfaceContainerHighest || 'rgba(255,255,255,0.06)', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6 }}>
                              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 10, color: theme.textMuted }}>{club.city}</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.clubDesc} numberOfLines={2}>{club.desc}</Text>
                      </View>
                      <MaterialIcons name="chevron-right" size={22} color={theme.textMuted} />
                    </TouchableOpacity>
                    <View style={styles.clubCardFooter}>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => {
                          if (club.id) {
                            router.push({ pathname: '/my-club', params: { clubId: club.id } });
                          }
                        }}
                      >
                        <Text style={styles.clubPointsText}>
                          {t('clubs.points', { points: formatLocaleNumber(club.points || 0) })}
                        </Text>
                        <Text style={styles.clubRankSub}>{t('clubs.leagueRank', { rank: rankNum })}</Text>
                      </TouchableOpacity>
                      {user?.clubId && user.clubId !== club.id ? (
                        <TouchableOpacity 
                          style={[styles.actionJoinBtn, { backgroundColor: 'rgba(168, 85, 247, 0.15)', borderColor: '#a855f7' }]} 
                          onPress={() => {
                            setSelectedClubForChallenge(club);
                            setChallengeModalVisible(true);
                          }}
                        >
                          <Text style={[styles.actionJoinBtnText, { color: '#c084fc' }]}>{t('clubs.challenge')}</Text>
                          <MaterialIcons name="sports-mma" size={14} color="#c084fc" />
                        </TouchableOpacity>
                      ) : user?.clubId === club.id ? (
                        <View style={[styles.actionJoinBtn, { opacity: 0.6, borderColor: theme.borderSubtle }]}>
                          <Text style={[styles.actionJoinBtnText, { color: theme.textMuted }]}>{t('clubs.yourClubBadge')}</Text>
                          <MaterialIcons name="check" size={14} color={theme.textMuted} />
                        </View>
                      ) : (
                        <TouchableOpacity 
                          style={[styles.actionJoinBtn, Boolean(joiningClubId) && { opacity: 0.6 }]} 
                          disabled={Boolean(joiningClubId)}
                          onPress={() => handleJoinClub(club)}
                        >
                          <Text style={styles.actionJoinBtnText}>{isJoiningThis ? t('clubs.joining') : t('clubs.join')}</Text>
                          <MaterialIcons name="person-add" size={14} color={theme.primary} />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </Animated.View>
                );
              })}
            </View>
          </View>
        </View>

      </ScrollView>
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
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16
  },
  brandTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 22,
    color: theme.primary,
    letterSpacing: -0.5
  },
  notificationBtn: {
    padding: 8,
    position: 'relative'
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
  scrollContent: {
    padding: 20,
    paddingBottom: 60
  },
  sectionHeaderBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 24
  },
  elitLabel: {
    fontFamily: Fonts.label,
    fontSize: 11,
    color: theme.primary,
    fontWeight: 'bold',
    letterSpacing: 2
  },
  mainTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 28,
    color: theme.text,
    lineHeight: 32
  },
  statBadgeBox: {
    backgroundColor: theme.surface,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'flex-end'
  },
  statBadgeLabel: {
    fontFamily: Fonts.label,
    fontSize: 9,
    color: theme.textMuted,
    fontWeight: 'bold'
  },
  statBadgeVal: {
    fontFamily: Fonts.headlineBold,
    fontSize: 16,
    color: theme.text
  },
  myClubBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surface,
    padding: 16,
    borderRadius: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: `${theme.primary}40`,
  },
  myClubLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    flex: 1,
  },
  myClubIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: `${theme.primary}1A`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  myClubLogoImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.surfaceContainerHighest,
    borderWidth: 1.5,
    borderColor: theme.primary,
  },
  myClubBadge: {
    alignSelf: 'flex-start',
    backgroundColor: `${theme.primary}26`,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 2,
  },
  myClubBadgeText: {
    fontFamily: Fonts.label,
    fontSize: 9,
    fontWeight: 'bold',
    color: theme.primary,
  },
  myClubName: {
    fontFamily: Fonts.headlineBold,
    fontSize: 16,
    color: theme.text,
  },
  myClubActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${theme.primary}1A`,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  myClubActionText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.primary,
  },

  // Kendi Kulübünü Kur Promo Kartı
  createClubPromoCard: {
    backgroundColor: theme.surface,
    borderRadius: 18,
    padding: 18,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: `${theme.primary}40`,
    gap: 16,
  },
  promoContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  promoIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: `${theme.primary}1A`,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: `${theme.primary}33`,
  },
  promoTextWrap: {
    flex: 1,
    gap: 3,
  },
  promoTag: {
    alignSelf: 'flex-start',
    backgroundColor: `${theme.primary}26`,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 2,
  },
  promoTagText: {
    fontFamily: Fonts.label,
    fontSize: 9,
    fontWeight: 'bold',
    color: theme.primary,
    letterSpacing: 0.8,
  },
  promoTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 17,
    color: theme.text,
    letterSpacing: -0.3,
  },
  promoDesc: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    lineHeight: 15,
  },
  promoActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  createClubPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.primary,
    paddingVertical: 12,
    borderRadius: 10,
  },
  createClubPrimaryBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.onPrimary,
  },
  joinClubSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.surfaceContainerHighest,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  joinClubSecondaryBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.text,
  },

  // Liste Üstü Hızlı Buton
  headerCreateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${theme.primary}1A`,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: `${theme.primary}33`,
  },
  headerCreateBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.primary,
    letterSpacing: 0.5,
  },

  // Boş Durum
  emptyContainer: {
    padding: 32,
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    gap: 10,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: `${theme.primary}1A`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 16,
    color: theme.text,
  },
  emptySub: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
    textAlign: 'center',
    lineHeight: 16,
    maxWidth: 240,
  },
  emptyCreateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.primary,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 6,
  },
  emptyCreateBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.onPrimary,
  },

  gridLayout: {
    gap: 20
  },
  mainCol: {
    gap: 16
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: theme.border
  },
  searchIcon: {
    marginRight: 10
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: 14,
    color: theme.text
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  listHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  headerBarPrimary: {
    width: 4,
    height: 16,
    backgroundColor: theme.primary,
    borderRadius: 2
  },
  listHeaderTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 15,
    color: theme.text
  },
  filterBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.primary
  },
  clubCard: {
    backgroundColor: theme.surface,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    gap: 14
  },
  clubCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  clubIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center'
  },
  clubLogoImg: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  clubTitleWrap: {
    flex: 1
  },
  clubNameTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 16,
    color: theme.text
  },
  clubDesc: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
    marginTop: 2
  },
  clubCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: theme.borderSubtle,
    paddingTop: 12
  },
  clubPointsText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.primary
  },
  clubRankSub: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted
  },
  actionJoinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: `${theme.primary}15`,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `${theme.primary}40`
  },
  actionJoinBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.primary
  }
});
