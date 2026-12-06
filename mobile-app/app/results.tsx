import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, Image, TouchableOpacity, RefreshControl, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Bouncable } from '@/components/Bouncable';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { useTheme } from '@/context/ThemeContext';
import { dbService } from '@/services/dbService';
import { Skeleton } from '@/components/Skeleton';
import { PlayerProfileModal, PlayerProfileData } from '@/components/PlayerProfileModal';
import { pickParam, safeBack } from '@/utils/navigation';
import { useTranslation } from '@/context/LanguageContext';
import {
  translatePosition,
  formatMatchDateDisplay,
  formatLocaleNumber,
} from '@/i18n';

type NormalizedSearchTab = 'match' | 'player' | 'opponent';

function normalizeSearchTab(raw?: string): NormalizedSearchTab {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'match' || val === 'maç' || val === 'mac') return 'match';
  if (val === 'opponent' || val === 'rakip') return 'opponent';
  return 'player';
}

function isAllFilterToken(raw?: string): boolean {
  if (!raw) return true;
  const norm = raw.trim().toLocaleLowerCase('tr-TR');
  return [
    'all',
    'tümü',
    'tumu',
    'any',
    'fark etmez',
    'tüm ilçeler',
    'tum ilceler',
    'all districts',
    'tüm sahalar',
    'tum sahalar',
    'all pitches',
  ].includes(norm);
}

export default function ResultsScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const styles = useStyles(theme);
  const router = useRouter();
  const params = useLocalSearchParams<{
    tab?: string;
    pos?: string;
    city?: string;
    district?: string;
    level?: string;
    difficulty?: string;
    mode?: string;
    arena?: string;
    timeFrame?: string;
    reservationStatus?: string;
    playerStatus?: string;
    minRating?: string;
    maxRating?: string;
  }>();
  const searchTab = normalizeSearchTab(pickParam(params.tab));
  const posParam = pickParam(params.pos);
  const rawCityParam = pickParam(params.city);
  const cityParam = isAllFilterToken(rawCityParam) ? undefined : rawCityParam;
  const rawDistrictParam = pickParam(params.district);
  const districtParam = isAllFilterToken(rawDistrictParam) ? 'all' : rawDistrictParam;
  const levelParam = pickParam(params.level);
  const difficultyParam = pickParam(params.difficulty);
  const modeParam = pickParam(params.mode);
  const rawArenaParam = pickParam(params.arena);
  const arenaParam = isAllFilterToken(rawArenaParam) ? undefined : rawArenaParam;
  const rawTimeFrameParam = pickParam(params.timeFrame);
  const timeFrameParam = isAllFilterToken(rawTimeFrameParam) ? undefined : rawTimeFrameParam;
  const reservationStatusParam = pickParam(params.reservationStatus);
  const playerStatusParam = pickParam(params.playerStatus);
  const minRatingParam = pickParam(params.minRating);
  const maxRatingParam = pickParam(params.maxRating);

  const posName = posParam ? `(${translatePosition(posParam)})` : '';

  const formatTimeFrameSummary = (raw?: string): string => {
    if (!raw || isAllFilterToken(raw)) return '';
    return raw
      .split(',')
      .map((token) => token.trim())
      .filter((token) => Boolean(token) && !isAllFilterToken(token))
      .map((token) => {
        const low = token.toLocaleLowerCase('tr-TR');
        if (low === 'today' || low === 'bugün' || low === 'bugun') return t('common.today');
        if (low === 'tomorrow' || low === 'yarın' || low === 'yarin') return t('common.tomorrow');
        if (low === 'weekend' || low === 'hafta sonu' || low === 'bu hafta sonu' || low === 'haftasonu') {
          return t('common.thisWeekend');
        }
        return formatMatchDateDisplay(token);
      })
      .join(', ');
  };

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [players, setPlayers] = useState<any[]>([]);
  const [matches, setMatches] = useState<any[]>([]);
  const [opponents, setOpponents] = useState<any[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerProfileData | null>(null);
  const [profileModalVisible, setProfileModalVisible] = useState(false);

  const fetchResults = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const parsedMin = minRatingParam !== undefined ? parseFloat(minRatingParam) : NaN;
      const parsedMax = maxRatingParam !== undefined ? parseFloat(maxRatingParam) : NaN;
      if (searchTab === 'player') {
        const list = await dbService.searchPlayers({
          city: cityParam,
          district: districtParam,
          position: posParam,
          level: levelParam,
          minRating: Number.isFinite(parsedMin) ? parsedMin : undefined,
          maxRating: Number.isFinite(parsedMax) ? parsedMax : undefined,
          onlyLookingForMatch: playerStatusParam === 'looking',
          timeFrame: timeFrameParam,
        });
        setPlayers(list);
      } else if (searchTab === 'match') {
        const list = await dbService.searchMatches({
          city: cityParam,
          district: districtParam,
          mode: modeParam,
          position: posParam,
          difficulty: difficultyParam,
          arena: arenaParam,
          timeFrame: timeFrameParam,
          hasReservation: reservationStatusParam as any,
        });
        setMatches(list);
      } else if (searchTab === 'opponent') {
        const list = await dbService.getClubs({
          city: cityParam,
          district: districtParam,
          difficulty: difficultyParam,
          hasReservation: reservationStatusParam === 'reserved' ? true : reservationStatusParam === 'no_reservation' ? false : undefined,
          timeFrame: timeFrameParam,
        });
        setOpponents(list);
      }
    } catch (e) {
      console.log('Arama sonuçları getirme hatası:', e);
      setError(t('results.loadError'));
    } finally {
      setLoading(false);
    }
  }, [searchTab, cityParam, districtParam, posParam, levelParam, minRatingParam, maxRatingParam, modeParam, difficultyParam, arenaParam, timeFrameParam, reservationStatusParam, playerStatusParam, t]);

  useEffect(() => {
    fetchResults();
  }, [fetchResults]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchResults();
    setRefreshing(false);
  };

  const tabTitle = searchTab === 'opponent'
    ? t('results.tab.opponents')
    : searchTab === 'player'
      ? t('results.tab.players')
      : t('results.tab.matches');
  const resultsCount = searchTab === 'player' ? players.length : searchTab === 'opponent' ? opponents.length : matches.length;
  const timeFrameSummary = formatTimeFrameSummary(timeFrameParam);

  return (
    <SafeAreaView style={styles.container}>
      {/* TopAppBar */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity style={styles.iconBtnHover} onPress={() => safeBack(router, '/(tabs)/search')} accessibilityLabel={t('results.a11y.back')} accessibilityRole="button">
            <MaterialIcons name="arrow-back" size={24} color={theme.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('results.title')}</Text>
        </View>
        <TouchableOpacity style={styles.iconBtnHover} onPress={onRefresh} accessibilityLabel={t('results.a11y.refresh')} accessibilityRole="button">
          <MaterialIcons name="refresh" size={24} color={theme.primary} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={loading || error ? [] : searchTab === 'player' ? players : searchTab === 'opponent' ? opponents : matches}
        keyExtractor={(item, index) => item.id || item.uid || String(index)}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        ListHeaderComponent={
          <View style={[styles.statusBox, { marginBottom: 12 }]}>
            <Text style={styles.statusTitle}>
              {t('results.matchingPrefix')} <Text style={{ color: theme.primary }}>{tabTitle} {posName}</Text>
            </Text>
            <Text style={styles.statusDesc}>
              {loading
                ? t('results.searching')
                : t('results.countSummary', {
                    count: formatLocaleNumber(resultsCount),
                    city: cityParam || t('results.allCities'),
                    timeFrame: timeFrameSummary ? ` • ${timeFrameSummary}` : '',
                  })}
            </Text>
          </View>
        }
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListEmptyComponent={
          loading ? (
            <View style={styles.listContainer}>
              {[1, 2, 3].map((i) => (
                <View key={i} style={[styles.playerCard, { padding: 16, borderLeftColor: theme.border }]}>
                  <Skeleton width={50} height={50} borderRadius={25} style={{ marginRight: 12 }} />
                  <View style={{ flex: 1, gap: 8 }}>
                    <Skeleton width="60%" height={16} />
                    <Skeleton width="40%" height={12} />
                  </View>
                </View>
              ))}
            </View>
          ) : error ? (
            <View style={{ alignItems: 'center', paddingVertical: 50, gap: 16 }}>
              <MaterialIcons name="error-outline" size={60} color={theme.error} />
              <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 16, color: theme.text, textAlign: 'center' }}>
                {error}
              </Text>
              <TouchableOpacity
                onPress={fetchResults}
                style={{ backgroundColor: theme.primary, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10, marginTop: 8 }}
              >
                <Text style={{ fontFamily: Fonts.headlineBold, color: theme.onPrimary, fontSize: 14 }}>{t('results.retry')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ alignItems: 'center', paddingVertical: 60, gap: 16 }}>
              <MaterialIcons name="search-off" size={64} color={theme.surfaceContainerHighest} />
              <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 18, color: theme.textMuted, textAlign: 'center' }}>
                {t('results.emptyTitle')}
              </Text>
              <Text style={{ fontFamily: Fonts.body, fontSize: 13, color: theme.textMuted, textAlign: 'center' }}>
                {t('results.emptySub')}
              </Text>
              <TouchableOpacity
                style={{
                  backgroundColor: theme.primary,
                  paddingHorizontal: 20,
                  paddingVertical: 10,
                  borderRadius: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  marginTop: 6,
                }}
                onPress={() => safeBack(router, '/(tabs)/search')}
              >
                <MaterialIcons name="tune" size={16} color={theme.background} />
                <Text style={{ fontFamily: Fonts.headlineBold, color: theme.background, fontSize: 13 }}>
                  {t('results.changeFilters')}
                </Text>
              </TouchableOpacity>
            </View>
          )
        }
        renderItem={({ item, index: idx }) => {
          if (searchTab === 'player') {
            const player = item;
            const numericRating = Number(player.rating);
            const displayRating = Number.isFinite(numericRating) && numericRating > 0 ? numericRating.toFixed(1) : '5.0';
            return (
              <Animated.View entering={FadeInRight.delay(Math.min(idx, 6) * 50).springify()}>
                <Bouncable 
                  style={[styles.playerCard, player.isLookingForMatch && styles.playerCardHighlight]} 
                  onPress={() => {
                    setSelectedPlayer(player);
                    setProfileModalVisible(true);
                  }}
                >
                  <Image source={{ uri: player.avatar || 'https://lh3.googleusercontent.com/aida-public/AB6AXuDmL5Hz5EJOWErh6AR8u9TjkJdGlp59VyudXCdt-0qrvris37DncsucN9d3WVAIfgM0woMTEEk-pP8Q5RGlqgm2JhZvt-QpZW6zMs29QUq1PnXZDgQhkS0v8jkJHRHGJRg114RpCo09yyL_w7PmiICIU-dlZ4qsb21WWDvr2QDUXk82sNqxgNK--BOb1nRROMskro5IlO--TYYeuXDPeznabVwYIaZ1BOChS3YuHQ98iMHna5Lv975P8F01HCX7lhZDzEKnS1YIpUHG' }} style={styles.playerAvatar} />
                  <View style={styles.playerInfo}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={styles.playerName}>{player.name}</Text>
                      {player.isLookingForMatch && (
                        <View style={styles.lookingMiniBadge}>
                          <View style={styles.greenDot} />
                          <Text style={styles.lookingMiniBadgeText}>{t('results.lookingForMatch')}</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.playerPos}>
                      {translatePosition(player.position) || t('common.player')} • {player.city || t('results.unspecified')}{player.district ? ` / ${player.district}` : ''}
                    </Text>
                    {player.isLookingForMatch && player.availableNote ? (
                      <Text style={styles.playerAvailableNote} numberOfLines={1}>{`💬 "${player.availableNote}"`}</Text>
                    ) : null}
                  </View>
                  <View style={styles.playerRatingBox}>
                    <Text style={styles.playerRating}>{displayRating}</Text>
                    <MaterialIcons name="star" size={12} color={theme.primary} />
                  </View>
                </Bouncable>
              </Animated.View>
            );
          }
          
          if (searchTab === 'opponent') {
            const opp = item;
            return (
              <Animated.View entering={FadeInRight.delay(Math.min(idx, 6) * 50).springify()}>
                <Bouncable style={[styles.playerCard, { borderLeftWidth: 3, borderLeftColor: opp.hasReservation ? '#22c55e' : (opp.color || theme.primary) }]} onPress={() => router.push({ pathname: '/my-club', params: { clubId: opp.id } })}>
                  <View style={[styles.playerAvatar, { backgroundColor: `${opp.color || theme.primary}20`, alignItems: 'center', justifyContent: 'center' }]}>
                    <MaterialIcons name="shield" size={24} color={opp.color || theme.primary} />
                  </View>
                  <View style={styles.playerInfo}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={styles.playerName}>{opp.name}</Text>
                      {opp.hasReservation ? (
                        <View style={styles.reservedBadge}>
                          <MaterialIcons name="verified" size={11} color="#22c55e" />
                          <Text style={styles.reservedBadgeText}>{t('results.pitchReady')}</Text>
                        </View>
                      ) : (
                        <View style={styles.noResBadge}>
                          <MaterialIcons name="location-searching" size={11} color="#f59e0b" />
                          <Text style={styles.noResBadgeText}>{t('results.pitchNeeded')}</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.playerPos}>
                      {t('results.clubMeta', {
                        level: opp.level ?? 1,
                        members: formatLocaleNumber(opp.membersCount ?? 0),
                        city: opp.city || t('results.unspecified'),
                      })}
                    </Text>
                    {opp.reservationDetails ? (
                      <Text style={styles.playerAvailableNote} numberOfLines={1}>🏟️ {formatMatchDateDisplay(opp.reservationDetails)}</Text>
                    ) : null}
                  </View>
                  <View style={[styles.playerRatingBox, { backgroundColor: theme.surfaceContainerHighest }]}>
                    <Text style={styles.playerRating}>{formatLocaleNumber(opp.points ?? 0)} {t('results.pointsShort')}</Text>
                  </View>
                </Bouncable>
              </Animated.View>
            );
          }

          if (searchTab === 'match') {
            const match = item;
            return (
              <Animated.View entering={FadeInRight.delay(Math.min(idx, 6) * 50).springify()}>
                <Bouncable style={[styles.playerCard, { borderLeftWidth: 3, borderLeftColor: match.hasReservation ? '#22c55e' : match.isPitchFlexible ? '#f59e0b' : theme.primary }]} onPress={() => router.push({ pathname: '/match-room', params: { matchId: match.id } })}>
                  <View style={[styles.playerAvatar, { backgroundColor: `${theme.primary}15`, alignItems: 'center', justifyContent: 'center' }]}>
                    <MaterialIcons name="sports-soccer" size={24} color={match.hasReservation ? '#22c55e' : theme.primary} />
                  </View>
                  <View style={styles.playerInfo}>
                    <Text style={styles.playerName}>{match.arena}</Text>
                    <Text style={styles.playerPos}>{formatMatchDateDisplay(match.dateTime)} • {match.mode}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                      {match.hasReservation ? (
                        <View style={styles.reservedBadge}>
                          <MaterialIcons name="verified" size={11} color="#22c55e" />
                          <Text style={styles.reservedBadgeText}>{t('results.reservedBadge')}</Text>
                        </View>
                      ) : match.isPitchFlexible ? (
                        <View style={styles.flexiblePitchBadge}>
                          <MaterialIcons name="location-searching" size={11} color="#f59e0b" />
                          <Text style={styles.flexiblePitchBadgeText}>{t('results.flexiblePitchBadge')}</Text>
                        </View>
                      ) : (
                        <View style={styles.noResBadge}>
                          <MaterialIcons name="hourglass-empty" size={11} color="#f59e0b" />
                          <Text style={styles.noResBadgeText}>{t('results.noReservationBadge')}</Text>
                        </View>
                      )}
                      {match.isTimeFlexible && (
                        <View style={styles.flexibleTimeBadge}>
                          <MaterialIcons name="schedule" size={11} color="#38bdf8" />
                          <Text style={styles.flexibleTimeBadgeText}>{t('results.flexibleTimeBadge')}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                  <View style={[styles.playerRatingBox, { backgroundColor: theme.surfaceContainerHighest }]}>
                    <Text style={styles.playerRating}>
                      {formatLocaleNumber(match.joinedPlayersCount ?? 0)}/{formatLocaleNumber(match.totalRequiredPlayers ?? 0)}
                    </Text>
                    <MaterialIcons name="group" size={12} color={theme.textMuted} />
                  </View>
                </Bouncable>
              </Animated.View>
            );
          }

          return null;
        }}
      />

      <PlayerProfileModal
        visible={profileModalVisible}
        onClose={() => setProfileModalVisible(false)}
        player={selectedPlayer}
      />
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
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16
  },
  iconBtnHover: {
    padding: 8,
    borderRadius: 8
  },
  headerTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 20,
    color: theme.primary,
    letterSpacing: -0.5
  },
  scrollContent: {
    padding: 24,
    paddingBottom: 60
  },
  statusBox: {
    marginBottom: 24,
    backgroundColor: theme.surface,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border
  },
  statusTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 18,
    color: theme.text,
    letterSpacing: -0.5
  },
  statusDesc: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: theme.textMuted,
    marginTop: 4
  },
  listContainer: {
    gap: 12
  },
  playerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border
  },
  playerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: 14
  },
  playerInfo: {
    flex: 1
  },
  playerName: {
    fontFamily: Fonts.headlineBold,
    fontSize: 15,
    color: theme.text
  },
  playerPos: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
    marginTop: 2
  },
  playerRatingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${theme.primary}15`,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4
  },
  playerRating: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.primary
  },
  playerCardHighlight: {
    borderColor: 'rgba(34, 197, 94, 0.4)',
    backgroundColor: 'rgba(34, 197, 94, 0.05)',
  },
  lookingMiniBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  lookingMiniBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: '#22c55e',
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#22c55e',
  },
  playerAvailableNote: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.primary,
    fontStyle: 'italic',
    marginTop: 2,
  },
  reservedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  reservedBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: '#22c55e',
  },
  flexiblePitchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  flexiblePitchBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: '#f59e0b',
  },
  noResBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  noResBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: '#f59e0b',
  },
  flexibleTimeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  flexibleTimeBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: '#38bdf8',
  },
});
