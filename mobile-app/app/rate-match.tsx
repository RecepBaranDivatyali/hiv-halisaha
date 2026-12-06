import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, Image, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { MatchStoryModal } from '@/components/MatchStoryModal';
import { NotificationCenterModal } from '@/components/NotificationCenterModal';
import { PitchReviewModal } from '@/components/PitchReviewModal';
import { AppModal } from '@/components/AppModal';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation } from '@/context/LanguageContext';
import { formatMatchDateDisplay, toLocaleUpper, translatePosition, TranslationKey } from '@/i18n';
import { useAuth } from '@/hooks/use-auth';
import { dbService } from '@/services/dbService';
import { db } from '@/services/firebaseConfig';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { appAlert } from '@/services/appAlert';
import { pickParam, safeBack } from '@/utils/navigation';
import Slider from '@react-native-community/slider';
import AsyncStorage from '@react-native-async-storage/async-storage';

const normalizeTr = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/\u0307/g, '');

interface RosterPlayer {
  id: string;
  name: string;
  avatar: string;
  position: string;
  number?: string;
  team?: 'A' | 'B';
  isBench?: boolean;
}

const RATING_TAG_DEFS: Array<{ id: string; labelKey: TranslationKey }> = [
  { id: 'team_player', labelKey: 'rateMatch.tagTeamPlayer' },
  { id: 'fair_play', labelKey: 'ratingTag.fairPlay' },
  { id: 'technical', labelKey: 'rateMatch.tagTechnical' },
  { id: 'fighter', labelKey: 'rateMatch.tagFighter' },
  { id: 'selfish', labelKey: 'ratingTag.selfish' },
  { id: 'rough', labelKey: 'ratingTag.rough' },
  { id: 'lazy', labelKey: 'ratingTag.lazy' },
];

const DEFAULT_AVATAR = 'https://lh3.googleusercontent.com/aida-public/AB6AXuDmL5Hz5EJOWErh6AR8u9TjkJdGlp59VyudXCdt-0qrvris37DncsucN9d3WVAIfgM0woMTEEk-pP8Q5RGlqgm2JhZvt-QpZW6zMs29QUq1PnXZDgQhkS0v8jkJHRHGJRg114RpCo09yyL_w7PmiICIU-dlZ4qsb21WWDvr2QDUXk82sNqxgNK--BOb1nRROMskro5IlO--TYYeuXDPeznabVwYIaZ1BOChS3YuHQ98iMHna5Lv975P8F01HCX7lhZDzEKnS1YIpUHG';

export default function RateMatchScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const { user, saveUser } = useAuth();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const params = useLocalSearchParams<{ matchId?: string | string[]; playerName?: string | string[]; playerAvatar?: string | string[]; matchScore?: string | string[]; isOrganizer?: string | string[] }>();
  const matchId = pickParam(params.matchId);
  const playerNameParam = pickParam(params.playerName);
  const matchScoreParam = pickParam(params.matchScore);
  const isOrganizerParam = pickParam(params.isOrganizer);
  const [scoreA, setScoreA] = useState(0);
  const [scoreB, setScoreB] = useState(0);
  const [hasUnsavedScore, setHasUnsavedScore] = useState(false);
  const [evaluatedPlayers, setEvaluatedPlayers] = useState<Record<string, number>>({});

  const [loading, setLoading] = useState(Boolean(matchId));
  const [matchNotFound, setMatchNotFound] = useState(false);
  const [roster, setRoster] = useState<RosterPlayer[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<RosterPlayer | null>(null);
  const [pitchReviewVisible, setPitchReviewVisible] = useState(false);
  const [matchArena, setMatchArena] = useState<string>('');
  const [matchData, setMatchData] = useState<any>(null);
  const [formaGoluTeam, setFormaGoluTeam] = useState<'A' | 'B' | null>(null);
  const [successModalVisible, setSuccessModalVisible] = useState(false);
  const [successData, setSuccessData] = useState<{
    playerName: string;
    playerAvatar: string;
    rating: number;
    isMvp: boolean;
    score: string;
  } | null>(null);

  const isOrganizer = Boolean(
    isOrganizerParam === 'true' || 
    (matchData?.organizerId && user?.uid && matchData.organizerId === user.uid)
  );
  const isCaptain = Boolean(
    (matchData?.captainAId && user?.uid && matchData.captainAId === user.uid) ||
    (matchData?.captainBId && user?.uid && matchData.captainBId === user.uid)
  );
  const canEditScore = Boolean(isOrganizer || isCaptain || (!matchData && !matchId));

  useEffect(() => {
    if (matchScoreParam && matchScoreParam.includes('-')) {
      const parts = matchScoreParam.split('-').map(s => parseInt(s.trim(), 10));
      if (!isNaN(parts[0]) && !isNaN(parts[1])) {
        setScoreA(parts[0]);
        setScoreB(parts[1]);
        setHasUnsavedScore(false);
      }
    }
  }, [matchScoreParam]);

  useEffect(() => {
    let isMounted = true;
    if (matchId) {
      setLoading(true);
      setMatchNotFound(false);

      const storageKey = `@hiv_evaluated_${matchId}`;
      const mvpStorageKey = `@hiv_mvp_${matchId}`;

      const loadLocalCache = async () => {
        let localEval: Record<string, number> = {};
        let localMvp: string | null = null;
        try {
          const [rawEval, rawMvp] = await Promise.all([
            AsyncStorage.getItem(storageKey),
            AsyncStorage.getItem(mvpStorageKey),
          ]);
          if (rawEval) {
            const parsed = JSON.parse(rawEval);
            if (parsed && typeof parsed === 'object') {
              localEval = parsed;
            }
          }
          if (rawMvp) {
            localMvp = rawMvp;
          }
        } catch {}
        return { localEval, localMvp };
      };

      const loadRemoteRatings = async () => {
        if (!user?.uid) return { remoteEval: {} as Record<string, number>, remoteMvp: null as string | null };
        try {
          const ratingsQuery = query(
            collection(db, 'ratings'),
            where('matchId', '==', matchId),
            where('userId', '==', user.uid)
          );
          const snap = await getDocs(ratingsQuery);
          const remoteEval: Record<string, number> = {};
          let remoteMvp: string | null = null;
          snap.docs.forEach((docSnap) => {
            const data = docSnap.data();
            if (data.ratedPlayerId && typeof data.rating === 'number') {
              remoteEval[data.ratedPlayerId] = data.rating;
            }
            if (data.isMvp && data.ratedPlayerId) {
              remoteMvp = data.ratedPlayerId;
            } else if (typeof data.mvpNominee === 'string' && data.mvpNominee) {
              remoteMvp = data.mvpNominee;
            }
          });
          return { remoteEval, remoteMvp };
        } catch (err) {
          console.warn('Firestore değerlendirmeleri yüklenemedi:', err);
          return { remoteEval: {} as Record<string, number>, remoteMvp: null as string | null };
        }
      };

      Promise.all([
        dbService.getMatchById(matchId),
        loadLocalCache(),
        loadRemoteRatings(),
      ]).then(([match, localCache, remoteRatings]) => {
        if (!isMounted) return;

        const mergedEval: Record<string, number> = {
          ...localCache.localEval,
          ...remoteRatings.remoteEval,
        };
        const resolvedMvp = remoteRatings.remoteMvp || localCache.localMvp || null;

        if (Object.keys(mergedEval).length > 0) {
          setEvaluatedPlayers(mergedEval);
          if (Object.keys(remoteRatings.remoteEval).length > 0) {
            AsyncStorage.setItem(storageKey, JSON.stringify(mergedEval)).catch(() => {});
          }
        }
        if (resolvedMvp) {
          setMvpGivenToId(resolvedMvp);
          if (remoteRatings.remoteMvp) {
            AsyncStorage.setItem(mvpStorageKey, resolvedMvp).catch(() => {});
          }
        }

        if (!match) {
          setMatchNotFound(true);
          return;
        }
        setMatchData(match);
        if (match.formaGoluTeam) {
          setFormaGoluTeam(match.formaGoluTeam);
        }
        if (match.arena) setMatchArena(match.arena);
        if (match.score && match.score.includes('-')) {
          const parts = match.score.split('-').map(s => parseInt(s.trim(), 10));
          if (!isNaN(parts[0]) && !isNaN(parts[1])) {
            setScoreA(parts[0]);
            setScoreB(parts[1]);
            setHasUnsavedScore(false);
          }
        }
        if (match.slots || match.benchA || match.benchB) {
          const slotPlayers: RosterPlayer[] = match.slots
            ? Object.entries(match.slots)
                .filter((entry): entry is [string, NonNullable<typeof entry[1]>] => Boolean(entry[1] && entry[1].name))
                .map(([slotKey, s], idx) => ({
                  id: s.uid || `slot-${slotKey}`,
                  name: s.name,
                  avatar: s.avatar || DEFAULT_AVATAR,
                  position: s.position || (slotKey.includes('OS') ? 'Orta Saha' : slotKey.includes('FORVET') ? 'Forvet' : slotKey.includes('DEF') || slotKey.includes('DF') ? 'Defans' : slotKey.includes('KL') ? 'Kaleci' : 'Oyuncu'),
                  number: `#${idx + 1}`,
                  team: slotKey.startsWith('B_') ? 'B' : 'A',
                }))
            : [];

          const benchAPlayers: RosterPlayer[] = Array.isArray(match.benchA)
            ? match.benchA.filter((b: any) => Boolean(b && b.name)).map((b: any, idx: number) => ({
                id: b.uid || `benchA-${idx}`,
                name: b.name,
                avatar: b.avatar || DEFAULT_AVATAR,
                position: 'Yedek (A)',
                number: `#Y${idx + 1}`,
                team: 'A' as const,
                isBench: true,
              }))
            : [];

          const benchBPlayers: RosterPlayer[] = Array.isArray(match.benchB)
            ? match.benchB.filter((b: any) => Boolean(b && b.name)).map((b: any, idx: number) => ({
                id: b.uid || `benchB-${idx}`,
                name: b.name,
                avatar: b.avatar || DEFAULT_AVATAR,
                position: 'Yedek (B)',
                number: `#Y${idx + 1}`,
                team: 'B' as const,
                isBench: true,
              }))
            : [];

          const rawPlayers: RosterPlayer[] = [...slotPlayers, ...benchAPlayers, ...benchBPlayers];

          // Kesin tekilleştirme: Kullanıcı veya aynı isimdeki oyuncular asla 2 kez çıkmaz
          const seenKeys = new Set<string>();
          const deduplicated: RosterPlayer[] = [];

          rawPlayers.forEach((p) => {
            const normName = normalizeTr(p.name.trim());
            const isCurrentUser = (user?.uid && p.id === user.uid) ||
                                  (user?.name && normName === normalizeTr(user.name.trim()));
            const key = isCurrentUser ? '__CURRENT_USER__' : (p.id && !p.id.startsWith('slot-') ? p.id : normName);
            if (!seenKeys.has(key)) {
              seenKeys.add(key);
              deduplicated.push({
                ...p,
                id: isCurrentUser && user?.uid ? user.uid : p.id
              });
            }
          });

          if (deduplicated.length > 0) {
            setRoster(deduplicated);
            const found = deduplicated.find(p => p.name === playerNameParam) ||
                          deduplicated.find(p => p.id !== user?.uid) ||
                          deduplicated[0];
            setSelectedPlayer(found);
            if (found && mergedEval[found.id] !== undefined) {
              setRating(mergedEval[found.id]);
            }
            if (found && resolvedMvp) {
              setIsMvp(resolvedMvp === found.id);
            }
          }
        }
      }).catch((err) => {
        console.log('Maç bilgisi alınamadı:', err);
        if (isMounted) setMatchNotFound(true);
      }).finally(() => {
        if (isMounted) setLoading(false);
      });
    } else {
      setLoading(false);
      setMatchNotFound(true);
    }
    return () => {
      isMounted = false;
    };
  }, [matchId, playerNameParam, user?.uid, user?.name]);

  const [rating, setRating] = useState(8.0);
  const [isMvp, setIsMvp] = useState(false);
  const [mvpGivenToId, setMvpGivenToId] = useState<string | null>(null);
  const [storyVisible, setStoryVisible] = useState(false);
  const [notifVisible, setNotifVisible] = useState(false);
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [savingScore, setSavingScore] = useState(false);

  const handleSaveScore = async (silent?: boolean) => {
    if (!matchId || !canEditScore || savingScore) return;
    setSavingScore(true);
    try {
      const finalScoreStr = `${scoreA} - ${scoreB}`;
      await dbService.updateMatchScore(matchId, finalScoreStr, formaGoluTeam);
      setHasUnsavedScore(false);
      if (!silent) {
        appAlert.alert(t('rateMatch.scoreSavedTitle'), t('rateMatch.scoreSavedMsg', { score: finalScoreStr }));
      }
    } catch {
      if (!silent) {
        appAlert.alert(t('common.error'), t('rateMatch.scoreSaveError'));
      }
    } finally {
      setSavingScore(false);
    }
  };

  const handleSaveScoreOnly = () => handleSaveScore(false);

  const handleScoreChange = (team: 'A' | 'B', delta: number) => {
    if (!canEditScore) {
      appAlert.alert(t('rateMatch.permissionRequiredTitle'), t('rateMatch.scorePermissionMsg'));
      return;
    }
    setHasUnsavedScore(true);
    if (team === 'A') {
      setScoreA(prev => Math.max(0, prev + delta));
    } else {
      setScoreB(prev => Math.max(0, prev + delta));
    }
  };

  const handleFormaGoluSelect = (team: 'A' | 'B') => {
    if (!canEditScore) {
      appAlert.alert(t('rateMatch.permissionRequiredTitle'), t('rateMatch.jerseyPermissionMsg'));
      return;
    }
    setHasUnsavedScore(true);
    setFormaGoluTeam(prev => prev === team ? null : team);
  };


  const toggleTag = (tagId: string) => {
    if (activeTags.includes(tagId)) {
      setActiveTags(activeTags.filter(item => item !== tagId));
    } else {
      setActiveTags([...activeTags, tagId]);
    }
  };

  const handleToggleMvp = () => {
    if (!selectedPlayer) {
      appAlert.alert(t('rateMatch.selectPlayerTitle'), t('rateMatch.selectPlayerBeforeMvp'));
      return;
    }
    if (isMvp) {
      setIsMvp(false);
      if (mvpGivenToId === selectedPlayer.id) {
        setMvpGivenToId(null);
      }
    } else {
      if (mvpGivenToId && mvpGivenToId !== selectedPlayer.id) {
        appAlert.alert(t('rateMatch.mvpLimitTitle'), t('rateMatch.mvpLimitMsg'));
        return;
      }
      setIsMvp(true);
      setMvpGivenToId(selectedPlayer.id);
    }
  };

  const handleSaveRating = async () => {
    if (saving) return;
    if (!matchId) {
      appAlert.alert(t('rateMatch.matchNotFoundTitle'), t('rateMatch.matchNotFoundAlertMsg'));
      return;
    }
    if (!selectedPlayer) {
      appAlert.alert(t('rateMatch.selectPlayerTitle'), t('rateMatch.selectPlayerFromRosterMsg'));
      return;
    }
    if (selectedPlayer?.id === user?.uid) {
      appAlert.alert(t('rateMatch.fairPlayRuleTitle'), t('rateMatch.cannotRateSelfShort'));
      return;
    }
    setSaving(true);
    try {
      const finalScoreStr = `${scoreA} - ${scoreB}`;
      const commentLabels = activeTags
        .map((id) => {
          const def = RATING_TAG_DEFS.find((d) => d.id === id);
          return def ? t(def.labelKey) : id;
        })
        .filter(Boolean);
      const ratingPayload: any = {
        userId: user?.uid || 'anon',
        ratedPlayerId: selectedPlayer.id,
        ratedPlayerName: selectedPlayer.name,
        rating,
        isMvp,
        comment: commentLabels.join(', ')
      };
      if (isMvp && selectedPlayer.id) {
        ratingPayload.mvpNominee = selectedPlayer.id;
      }
      await dbService.saveMatchRating(matchId, ratingPayload);

      try {
        if (canEditScore && hasUnsavedScore) {
          await handleSaveScore(true);
        }
        const raw = await AsyncStorage.getItem('@hiv_rated_matches');
        const list: string[] = raw ? JSON.parse(raw) : [];
        if (!list.includes(matchId)) {
          list.push(matchId);
          await AsyncStorage.setItem('@hiv_rated_matches', JSON.stringify(list));
        }

        if (isMvp && selectedPlayer.id) {
          await AsyncStorage.setItem(`@hiv_mvp_${matchId}`, selectedPlayer.id);
        } else if (mvpGivenToId === selectedPlayer.id && !isMvp) {
          await AsyncStorage.removeItem(`@hiv_mvp_${matchId}`);
        }

        // Değerlendirilen oyuncular haritasını güncelle
        const updatedEval = selectedPlayer.id
          ? { ...evaluatedPlayers, [selectedPlayer.id]: rating }
          : evaluatedPlayers;
        if (selectedPlayer.id) {
          setEvaluatedPlayers(updatedEval);
          await AsyncStorage.setItem(`@hiv_evaluated_${matchId}`, JSON.stringify(updatedEval));
        }

        const rateableRoster = roster.filter(p => p.id !== user?.uid);
        const allEvaluated = rateableRoster.length > 0 && rateableRoster.every(p => updatedEval[p.id] !== undefined);
        if (user?.uid && allEvaluated) {
          await dbService.dismissMatchReview(user.uid, matchId);
          await saveUser({
            dismissedReviews: Array.from(new Set([...(user.dismissedReviews || []), matchId]))
          });
        }
      } catch (err) {
        console.log('Rated storage error:', err);
      }

      setSuccessData({
        playerName: selectedPlayer?.name || t('common.player'),
        playerAvatar: selectedPlayer?.avatar || DEFAULT_AVATAR,
        rating,
        isMvp,
        score: finalScoreStr
      });
      setSuccessModalVisible(true);
    } catch (e) {
      console.log('Puan kaydetme hatası:', e);
      appAlert.alert(t('common.error'), t('rateMatch.ratingSaveError'));
    } finally {
      setSaving(false);
    }
  };

  const getPlayerPositionDisplay = (player?: RosterPlayer | null) => {
    if (!player) return '';
    if (player.isBench) {
      return player.team === 'B' ? t('rateMatch.benchB') : t('rateMatch.benchA');
    }
    return translatePosition(player.position) || t('common.player');
  };

  return (
    <SafeAreaView style={styles.container}>
      <MatchStoryModal
        visible={storyVisible}
        mvpName={selectedPlayer?.name || toLocaleUpper(t('common.player'))}
        mvpAvatar={selectedPlayer?.avatar || DEFAULT_AVATAR}
        venue={matchArena || t('common.pitch')}
        date={matchData?.dateTime ? formatMatchDateDisplay(matchData.dateTime) : t('common.today')}
        score={`${scoreA} - ${scoreB}`}
        onClose={() => setStoryVisible(false)}
      />
      <PitchReviewModal
        visible={pitchReviewVisible}
        pitchName={matchArena}
        onClose={() => setPitchReviewVisible(false)}
      />
      <NotificationCenterModal visible={notifVisible} onClose={() => setNotifVisible(false)} />
      {/* TopAppBar */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity style={styles.iconBtnHover} onPress={() => {
            const rateableRoster = roster.filter(p => p.id !== user?.uid);
            const evaluatedCount = Object.keys(evaluatedPlayers).length;
            const handleExit = async () => {
              if (hasUnsavedScore && canEditScore && matchId) {
                try {
                  await handleSaveScore(true);
                } catch (err) {
                  console.log('Maç skoru çıkışta otomatik kaydedilemedi:', err);
                }
              }
              if (matchId && user?.uid && evaluatedCount > 0) {
                dbService.dismissMatchReview(user.uid, matchId).catch(() => {});
                saveUser({
                  dismissedReviews: Array.from(new Set([...(user.dismissedReviews || []), matchId]))
                }).catch(() => {});
              }
              const allEvaluated = rateableRoster.length > 0 && evaluatedCount >= rateableRoster.length;
              if (allEvaluated) {
                router.replace('/(tabs)/matches');
              } else {
                safeBack(router, '/(tabs)/matches');
              }
            };

            if (rateableRoster.length > 0 && evaluatedCount < rateableRoster.length) {
              const confirmMsg = t('rateMatch.incompleteMsg', { count: rateableRoster.length - evaluatedCount });
              appAlert.confirm(
                t('rateMatch.incompleteTitle'),
                confirmMsg,
                handleExit,
                { confirmText: t('rateMatch.exitConfirm'), cancelText: t('rateMatch.continueEvaluating'), destructive: true }
              );
            } else {
              handleExit();
            }
          }}>
            <MaterialIcons name="arrow-back" size={24} color={theme.primary} />
          </TouchableOpacity>
          <Text style={styles.brandTitle}>{t('rateMatch.headerTitle')}</Text>
        </View>
        <TouchableOpacity style={styles.iconBtnHover} onPress={() => setNotifVisible(true)}>
          <MaterialIcons name="notifications" size={24} color={theme.primary} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={styles.loadingText}>{t('rateMatch.loading')}</Text>
        </View>
      ) : matchNotFound ? (
        <View style={styles.loadingContainer}>
          <MaterialIcons name="sports-soccer" size={48} color={theme.textMuted} />
          <Text style={[styles.loadingText, { fontFamily: Fonts.headlineBold, color: theme.text, fontSize: 16 }]}>
            {t('rateMatch.notFoundTitle')}
          </Text>
          <Text style={[styles.loadingText, { textAlign: 'center', maxWidth: 280 }]}>
            {t('rateMatch.notFoundDesc')}
          </Text>
          <TouchableOpacity
            style={{ marginTop: 12, backgroundColor: theme.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 }}
            onPress={() => safeBack(router, '/(tabs)/matches')}
          >
            <Text style={{ fontFamily: Fonts.headlineBold, color: theme.onPrimary, fontSize: 13 }}>
              {t('rateMatch.backToMatches')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Match Score Section */}
        <View style={styles.scoreSectionCard}>
          <View style={styles.scoreSectionHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <MaterialIcons name="sports-score" size={20} color={theme.primary} />
              <Text style={styles.scoreSectionTitle}>{t('rateMatch.matchScoreTitle')}</Text>
            </View>
            <View style={[
              styles.scoreStatusPill, 
              hasUnsavedScore ? { backgroundColor: 'rgba(234, 179, 8, 0.2)' } : !canEditScore && { backgroundColor: `${theme.secondary}20` }
            ]}>
              <Text style={[
                styles.scoreStatusPillText, 
                hasUnsavedScore ? { color: '#eab308' } : !canEditScore && { color: theme.secondary }
              ]}>
                {hasUnsavedScore ? t('rateMatch.statusUnsaved') : canEditScore ? t('rateMatch.statusEditable') : t('rateMatch.statusReadOnly')}
              </Text>
            </View>
          </View>
          
          <View style={styles.scoreCounterRow}>
            {/* Team A */}
            <View style={styles.teamScoreBox}>
              <Text style={styles.teamNameLabel} numberOfLines={1}>{t('rateMatch.teamA')}</Text>
              {canEditScore ? (
                <View style={styles.stepperContainer}>
                  <TouchableOpacity 
                    style={styles.stepBtn} 
                    onPress={() => handleScoreChange('A', -1)} 
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <MaterialIcons name="remove" size={16} color={theme.text} />
                  </TouchableOpacity>
                  <Text style={styles.scoreBigNum}>{scoreA}</Text>
                  <TouchableOpacity 
                    style={styles.stepBtn} 
                    onPress={() => handleScoreChange('A', 1)} 
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <MaterialIcons name="add" size={16} color={theme.text} />
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.readOnlyScoreBox}>
                  <Text style={styles.scoreBigNum}>{scoreA}</Text>
                </View>
              )}
            </View>

            <View style={styles.scoreDividerBox}>
              <Text style={styles.scoreDividerDash}>-</Text>
            </View>

            {/* Team B */}
            <View style={styles.teamScoreBox}>
              <Text style={styles.teamNameLabel} numberOfLines={1}>{t('rateMatch.teamB')}</Text>
              {canEditScore ? (
                <View style={styles.stepperContainer}>
                  <TouchableOpacity 
                    style={styles.stepBtn} 
                    onPress={() => handleScoreChange('B', -1)} 
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <MaterialIcons name="remove" size={16} color={theme.text} />
                  </TouchableOpacity>
                  <Text style={styles.scoreBigNum}>{scoreB}</Text>
                  <TouchableOpacity 
                    style={styles.stepBtn} 
                    onPress={() => handleScoreChange('B', 1)} 
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <MaterialIcons name="add" size={16} color={theme.text} />
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.readOnlyScoreBox}>
                  <Text style={styles.scoreBigNum}>{scoreB}</Text>
                </View>
              )}
            </View>
          </View>

          {!canEditScore && (
            <Text style={styles.readOnlyNoticeText}>
              {t('rateMatch.readOnlyNotice')}
            </Text>
          )}

          {/* 🎽 Forma Golü — compact inline row */}
          <View style={styles.formaGoluBox}>
            <View style={styles.formaGoluActionsRow}>
              <MaterialIcons name="checkroom" size={14} color={theme.primary} />
              <Text style={styles.formaGoluTitle}>{t('rateMatch.jerseyGoalLabel')}</Text>

              <TouchableOpacity
                style={[
                  styles.formaGoluChoiceBtn,
                  formaGoluTeam === 'A' && styles.formaGoluChoiceBtnActiveA,
                  !canEditScore && { opacity: formaGoluTeam === 'A' ? 1 : 0.4 }
                ]}
                onPress={() => handleFormaGoluSelect('A')}
                disabled={!canEditScore}
                activeOpacity={0.8}
              >
                <MaterialIcons 
                  name={formaGoluTeam === 'A' ? "check-circle" : "sports-soccer"} 
                  size={13} 
                  color={formaGoluTeam === 'A' ? theme.onPrimary : theme.primary} 
                />
                <Text style={[styles.formaGoluChoiceText, formaGoluTeam === 'A' && styles.formaGoluChoiceTextActive]}>
                  A
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.formaGoluChoiceBtn,
                  formaGoluTeam === 'B' && styles.formaGoluChoiceBtnActiveB,
                  !canEditScore && { opacity: formaGoluTeam === 'B' ? 1 : 0.4 }
                ]}
                onPress={() => handleFormaGoluSelect('B')}
                disabled={!canEditScore}
                activeOpacity={0.8}
              >
                <MaterialIcons 
                  name={formaGoluTeam === 'B' ? "check-circle" : "sports-soccer"} 
                  size={13} 
                  color={formaGoluTeam === 'B' ? theme.onSecondary : theme.secondary} 
                />
                <Text style={[styles.formaGoluChoiceText, formaGoluTeam === 'B' && styles.formaGoluChoiceTextActive]}>
                  B
                </Text>
              </TouchableOpacity>

              {/* Inline tiebreaker note */}
              {scoreA === scoreB && (scoreA > 0 || scoreB > 0) && !formaGoluTeam && (
                <Text style={[styles.formaGoluStatusNoteText, { flex: 1, color: '#f59e0b' }]}>
                  {t('rateMatch.drawWarning')}
                </Text>
              )}
              {scoreA === scoreB && formaGoluTeam && (
                <Text style={[styles.formaGoluStatusNoteText, { flex: 1, color: '#22c55e' }]}>
                  {t('rateMatch.teamWon', { team: formaGoluTeam === 'A' ? 'A' : 'B' })}
                </Text>
              )}
            </View>
          </View>

          {canEditScore && params.matchId && (
            <TouchableOpacity
              style={{
                marginTop: 12,
                backgroundColor: hasUnsavedScore ? theme.primary : `${theme.primary}20`,
                borderWidth: 1,
                borderColor: theme.primary,
                borderRadius: 10,
                paddingVertical: 10,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
              onPress={handleSaveScoreOnly}
              disabled={savingScore}
              activeOpacity={0.8}
            >
              <MaterialIcons name="save" size={16} color={hasUnsavedScore ? theme.onPrimary : theme.primary} />
              <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 12, color: hasUnsavedScore ? theme.onPrimary : theme.primary }}>
                {savingScore ? t('rateMatch.savingScore') : hasUnsavedScore ? t('rateMatch.saveScoreApply') : t('rateMatch.saveScore')}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Roster Picker Section */}
        <View style={styles.rosterSection}>
          <View style={styles.rosterHeader}>
            <MaterialIcons name="groups" size={18} color={theme.primary} />
            <Text style={styles.rosterSectionTitle}>{t('rateMatch.selectFromRoster')}</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rosterList}>
            {roster.map((player) => {
              const isSelected = selectedPlayer?.id === player.id;
              const isSelf = (user?.uid && player.id === user.uid) ||
                             (user?.name && normalizeTr(player.name.trim()) === normalizeTr(user.name.trim()));
              const playerRating = evaluatedPlayers[player.id];
              const isRated = playerRating !== undefined;

              return (
                <TouchableOpacity
                  key={player.id}
                  style={[
                    styles.rosterItem, 
                    isSelected && styles.rosterItemActive,
                    isRated && !isSelected && styles.rosterItemRated,
                    isSelf && { borderColor: `${theme.secondary}55` }
                  ]}
                  onPress={() => {
                    if (isSelf) {
                      appAlert.alert(
                        t('rateMatch.fairPlayRuleTitle'),
                        t('rateMatch.cannotRateSelfLong')
                      );
                      return;
                    }
                    setSelectedPlayer(player);
                    if (playerRating !== undefined) {
                      setRating(playerRating);
                    } else {
                      setRating(8.0);
                    }
                    setIsMvp(mvpGivenToId === player.id);
                    setActiveTags([]);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={[
                    styles.rosterAvatarWrap, 
                    isSelected && { borderColor: theme.primary },
                    isRated && !isSelected && { borderColor: '#22c55e' }
                  ]}>
                    <Image source={{ uri: player.avatar }} style={styles.rosterAvatar} />
                    {isSelected && (
                      <View style={styles.rosterSelectedBadge}>
                        <MaterialIcons name="edit" size={9} color={theme.onPrimary} />
                      </View>
                    )}
                    {isRated && !isSelected && (
                      <View style={[styles.rosterSelectedBadge, { backgroundColor: '#22c55e' }]}>
                        <MaterialIcons name="check" size={9} color="#090B10" />
                      </View>
                    )}
                    {isSelf && !isSelected && !isRated && (
                      <View style={[styles.rosterSelectedBadge, { backgroundColor: theme.secondary }]}>
                        <Text style={{ fontSize: 7, color: theme.onSecondary, fontWeight: 'bold' }}>{t('rateMatch.youBadge')}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[
                    styles.rosterName, 
                    isSelected && { color: theme.primary, fontFamily: Fonts.headlineBold },
                    isRated && !isSelected && { color: '#22c55e' }
                  ]} numberOfLines={1}>
                    {player.name}
                  </Text>
                  <Text style={[
                    styles.rosterPosition,
                    isRated && { color: '#22c55e', fontWeight: 'bold' }
                  ]} numberOfLines={1}>
                    {isSelf ? t('rateMatch.yourselfLabel') : isRated ? `✓ ${playerRating.toFixed(1)}` : getPlayerPositionDisplay(player)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Player Context Section */}
        <View style={styles.playerContext}>
          <View style={styles.avatarWrap}>
            <View style={styles.avatarBorder}>
              <Image 
                source={{ uri: selectedPlayer?.avatar || DEFAULT_AVATAR }} 
                style={styles.avatarImg} 
              />
            </View>
            <View style={styles.numberBadge}>
              <Text style={styles.numberBadgeText}>{selectedPlayer?.number || '#10'}</Text>
            </View>
          </View>
          <View style={styles.playerInfo}>
            <Text style={styles.playerName}>{selectedPlayer?.name || t('rateMatch.selectPlayer')}</Text>
            <View style={styles.statusRow}>
              <View style={styles.pulseDot} />
              <Text style={styles.statusText}>
                {selectedPlayer ? getPlayerPositionDisplay(selectedPlayer) : t('editProfile.positionLabel')} • {t('rateMatch.postMatchEval')}
              </Text>
            </View>
          </View>
        </View>

        {/* MVP Vote Section */}
        <TouchableOpacity 
          style={[
            styles.mvpBox, 
            isMvp && styles.mvpBoxActive
          ]} 
          activeOpacity={0.85}
          onPress={handleToggleMvp}
        >
          <View style={styles.mvpLeft}>
            <View style={[styles.mvpIconWrap, isMvp && { backgroundColor: theme.primary }]}>
              <MaterialIcons name="emoji-events" size={24} color={isMvp ? theme.onPrimary : theme.textMuted} />
            </View>
            <View>
              <Text style={[styles.mvpTitle, isMvp && { color: theme.primary }]}>{t('rateMatch.selectMvpTitle')}</Text>
              <Text style={styles.mvpSub}>{t('rateMatch.selectMvpSub')}</Text>
            </View>
          </View>
          <MaterialIcons 
            name={isMvp ? 'check-circle' : 'radio-button-unchecked'} 
            size={24} 
            color={isMvp ? theme.primary : theme.textMuted} 
          />
        </TouchableOpacity>

        {/* Rating Slider Section */}
        <View style={styles.ratingSection}>
          <View style={styles.ratingHeader}>
            <Text style={styles.ratingTitle}>{t('rateMatch.performanceScoreTitle')}</Text>
            <Text style={styles.ratingValue}>{rating.toFixed(1)}</Text>
          </View>
          
          <Slider
            style={styles.slider}
            minimumValue={1}
            maximumValue={10}
            step={0.5}
            value={rating}
            onValueChange={setRating}
            minimumTrackTintColor={theme.primary}
            maximumTrackTintColor={theme.surfaceContainerHighest}
            thumbTintColor={theme.primary}
          />
          
          <View style={styles.sliderLabels}>
            <Text style={styles.sliderLabelText}>{t('rateMatch.ratingLow')}</Text>
            <Text style={styles.sliderLabelText}>{t('rateMatch.ratingMid')}</Text>
            <Text style={styles.sliderLabelText}>{t('rateMatch.ratingHigh')}</Text>
          </View>
        </View>

        {/* Feedback Tags Section */}
        <View style={styles.tagsSection}>
          <Text style={styles.tagsTitle}>{t('rateMatch.specialFeedbackTitle')}</Text>
          <View style={styles.tagsContainer}>
            {RATING_TAG_DEFS.map((tagDef) => {
              const isActive = activeTags.includes(tagDef.id);
              return (
                <TouchableOpacity 
                  key={tagDef.id} 
                  style={[styles.tagBtn, isActive ? styles.tagBtnActive : styles.tagBtnInactive]}
                  onPress={() => toggleTag(tagDef.id)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.tagText, isActive ? styles.tagTextActive : styles.tagTextInactive]}>
                    {t(tagDef.labelKey)}
                  </Text>
                  {isActive && (
                    <MaterialIcons name="check-circle" size={16} color={theme.onPrimary} style={{ marginLeft: 8 }} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Action Buttons */}
        <TouchableOpacity 
          style={[styles.submitBtn, (saving || !selectedPlayer || selectedPlayer?.id === user?.uid) && { opacity: 0.6 }]} 
          activeOpacity={0.9} 
          onPress={handleSaveRating}
          disabled={saving || !selectedPlayer || selectedPlayer?.id === user?.uid}
        >
          {saving ? (
            <ActivityIndicator size="small" color={theme.onPrimary} />
          ) : (
            <>
              <MaterialIcons name="check" size={20} color={theme.onPrimary} />
              <Text style={styles.submitBtnText}>
                {!selectedPlayer ? t('rateMatch.selectPlayerUpper') : selectedPlayer?.id === user?.uid ? t('rateMatch.cannotRateSelfUpper') : t('rateMatch.submitRatingBtn')}
              </Text>
            </>
          )}
        </TouchableOpacity>

        {/* Saha / Tesis Puanlama Butonu */}
        <TouchableOpacity
          style={styles.pitchReviewBtn}
          onPress={() => setPitchReviewVisible(true)}
          activeOpacity={0.85}
        >
          <MaterialIcons name="stadium" size={18} color={theme.secondary} />
          <Text style={styles.pitchReviewBtnText}>{t('rateMatch.ratePitchBtn', { arena: matchArena || t('common.pitch') })}</Text>
        </TouchableOpacity>
      </ScrollView>
      )}

      {/* Değerlendirme Başarılı Modalı */}
      <AppModal
        visible={successModalVisible}
        onRequestClose={() => setSuccessModalVisible(false)}
        animationType="fade"
        transparent
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.successIconCircle}>
              <MaterialIcons name="check" size={36} color="#090B10" />
            </View>

            <Text style={styles.successTitle}>{t('rateMatch.successTitle')}</Text>
            <Text style={styles.successSub}>
              {t('rateMatch.successSub')}
            </Text>

            {successData && (
              <View style={styles.successPlayerCard}>
                <Image
                  source={{ uri: successData.playerAvatar || DEFAULT_AVATAR }}
                  style={styles.successPlayerAvatar}
                />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.successPlayerName}>{successData.playerName}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.successRatingText}>★ {successData.rating.toFixed(1)} / 10</Text>
                    {successData.isMvp && (
                      <View style={styles.successMvpPill}>
                        <Text style={styles.successMvpText}>{t('rateMatch.mvpPill')}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.successScoreText}>{t('rateMatch.matchScoreResult', { score: successData.score })}</Text>
                </View>
              </View>
            )}

            {(() => {
              const nextUnrated = roster.find(
                p => p.id !== user?.uid && evaluatedPlayers[p.id] === undefined && p.id !== selectedPlayer?.id
              );
              return nextUnrated ? (
                <TouchableOpacity
                  style={[styles.storyActionBtn, { width: '100%', marginBottom: 8 }]}
                  onPress={() => {
                    setSuccessModalVisible(false);
                    setSelectedPlayer(nextUnrated);
                    setRating(8.0);
                    setIsMvp(mvpGivenToId === nextUnrated.id);
                    setActiveTags([]);
                  }}
                >
                  <MaterialIcons name="person-add-alt-1" size={18} color={theme.onPrimary} />
                  <Text style={styles.storyActionBtnText}>{t('rateMatch.rateNextPlayer', { name: nextUnrated.name })}</Text>
                </TouchableOpacity>
              ) : null;
            })()}

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.storyActionBtn}
                onPress={() => {
                  setSuccessModalVisible(false);
                  setStoryVisible(true);
                }}
              >
                <MaterialIcons name="auto-awesome" size={18} color={theme.onPrimary} />
                <Text style={styles.storyActionBtnText}>{t('rateMatch.createStory')}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.doneActionBtn}
                onPress={() => {
                  setSuccessModalVisible(false);
                  if (matchId && user?.uid) {
                    dbService.dismissMatchReview(user.uid, matchId).catch(() => {});
                    saveUser({
                      dismissedReviews: Array.from(new Set([...(user.dismissedReviews || []), matchId]))
                    }).catch(() => {});
                  }
                  router.replace('/(tabs)/matches');
                }}
              >
                <Text style={styles.doneActionBtnText}>{t('rateMatch.doneBackToMatches')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </AppModal>


    </SafeAreaView>
  );
}

const createStyles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background},
  header: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    backgroundColor: `${theme.background}CC`,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle,
    zIndex: 50},
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16},
  brandTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 24,
    color: theme.primary,
    fontStyle: 'italic',
    textTransform: 'uppercase',
    letterSpacing: -1},
  iconBtnHover: {
    padding: 8},
  scrollContent: {
    paddingTop: 32,
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  playerContext: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    marginBottom: 40},
  avatarWrap: {
    position: 'relative'},
  avatarBorder: {
    width: 80,
    height: 80,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: `${theme.primary}33`,
    overflow: 'hidden',
    backgroundColor: theme.surfaceContainerHighest},
  avatarImg: {
    width: '100%',
    height: '100%'},
  numberBadge: {
    position: 'absolute',
    bottom: -8,
    right: -8,
    backgroundColor: theme.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4},
  numberBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.onPrimary,
    fontStyle: 'italic'},
  playerInfo: {
    flex: 1},
  playerName: {
    fontFamily: Fonts.headlineBold,
    fontSize: 24,
    color: theme.text,
    letterSpacing: -0.5,
    lineHeight: 28},
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4},
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.secondary},
  statusText: {
    fontFamily: Fonts.label,
    fontSize: 10,
    fontWeight: 'bold',
    color: theme.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.5},
  mvpBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surface,
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: theme.borderSubtle,
    marginBottom: 24,
  },
  mvpBoxActive: {
    backgroundColor: `${theme.background}CC`,
    borderColor: theme.primary,
  },
  mvpLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  mvpIconWrap: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.surfaceContainerHighest, alignItems: 'center', justifyContent: 'center' },
  mvpTitle: { fontFamily: Fonts.headlineBold, fontSize: 14, color: theme.text },
  mvpSub: { fontFamily: Fonts.body, fontSize: 11, color: theme.textMuted, marginTop: 2 },
  ratingSection: {
    backgroundColor: theme.surface,
    borderRadius: 12,
    padding: 32,
    borderLeftWidth: 4,
    borderLeftColor: theme.primary,
    marginBottom: 24},
  ratingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 32},
  ratingTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 18,
    color: theme.text,
    textTransform: 'uppercase',
    letterSpacing: 1},
  ratingValue: {
    fontFamily: Fonts.headlineBold,
    fontSize: 48,
    color: theme.primary,
    fontStyle: 'italic',
    lineHeight: 48},
  slider: {
    width: '100%',
    height: 48},
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16},
  sliderLabelText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.5},
  tagsSection: {
    backgroundColor: theme.surface,
    borderRadius: 12,
    padding: 32,
    marginBottom: 48},
  tagsTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 18,
    color: theme.text,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 24},
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12},
  tagBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 24},
  tagBtnInactive: {
    backgroundColor: theme.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: theme.borderSubtle},
  tagBtnActive: {
    backgroundColor: theme.primary,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 4},
  tagText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14},
  tagTextInactive: {
    color: theme.text},
  tagTextActive: {
    color: theme.onPrimary},
  submitBtn: {
    backgroundColor: theme.primary, // the gradient would be nice but simple flat works in RN unless SVG is used
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    borderRadius: 12,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 40,
    elevation: 8},
  submitBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 18,
    color: theme.onPrimary,
    fontStyle: 'italic',
    textTransform: 'uppercase',
    letterSpacing: -0.5},

  scoreSectionCard: {
    backgroundColor: theme.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: `${theme.primary}30`,
  },
  scoreSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  scoreSectionTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.primary,
    letterSpacing: 0.5,
  },
  scoreStatusPill: {
    backgroundColor: `${theme.primary}20`,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  scoreStatusPillText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: theme.primary,
    letterSpacing: 0.5,
  },
  scoreCounterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  teamScoreBox: {
    alignItems: 'center',
    gap: 6,
  },
  teamNameLabel: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.textMuted,
    letterSpacing: 0.5,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surfaceContainer,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    paddingHorizontal: 6,
    paddingVertical: 4,
    gap: 10,
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: theme.surfaceContainerHighest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreBigNum: {
    fontFamily: Fonts.headlineBold,
    fontSize: 22,
    color: theme.text,
    minWidth: 28,
    textAlign: 'center',
  },
  scoreDividerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 16,
  },
  scoreDividerDash: {
    fontFamily: Fonts.headlineBold,
    fontSize: 28,
    color: theme.textMuted,
  },
  readOnlyScoreBox: {
    backgroundColor: theme.surfaceContainer,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    paddingHorizontal: 24,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readOnlyNoticeText: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
    textAlign: 'center',
    marginTop: 10,
  },
  formaGoluBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.borderSubtle,
  },
  formaGoluHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  formaGoluTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.primary,
    letterSpacing: 0.5,
  },
  formaGoluSub: {
    fontFamily: Fonts.body,
    fontSize: 9,
    color: theme.textMuted,
  },
  formaGoluActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  formaGoluChoiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: theme.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  formaGoluChoiceBtnActiveA: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  formaGoluChoiceBtnActiveB: {
    backgroundColor: theme.secondary,
    borderColor: theme.secondary,
  },
  formaGoluChoiceText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.text,
  },
  formaGoluChoiceTextActive: {
    color: theme.onPrimary,
  },
  formaGoluClearBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.surfaceContainerHighest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tiebreakerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderWidth: 1,
    borderColor: '#22c55e',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  tiebreakerBannerText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: '#22c55e',
    flex: 1,
  },
  tiebreakerHintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.surfaceContainerHighest,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  tiebreakerHintText: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
    flex: 1,
  },
  formaGoluStatusNote: {
    backgroundColor: theme.surfaceContainerHighest,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  formaGoluStatusNoteText: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
  },

  rosterSection: {
    marginBottom: 24,
  },
  rosterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  rosterSectionTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.text,
    letterSpacing: 0.5,
  },
  rosterList: {
    gap: 8,
    paddingVertical: 4,
  },
  rosterItem: {
    alignItems: 'center',
    width: 64,
    padding: 6,
    borderRadius: 10,
    backgroundColor: theme.surface,
    borderWidth: 1.5,
    borderColor: theme.borderSubtle,
  },
  rosterItemActive: {
    borderColor: theme.primary,
    backgroundColor: `${theme.primary}15`,
  },
  rosterItemRated: {
    borderColor: '#22c55e',
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
  },
  rosterAvatarWrap: {
    position: 'relative',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'transparent',
    marginBottom: 4,
  },
  rosterAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
  },
  rosterSelectedBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 15,
    height: 15,
    borderRadius: 7.5,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rosterName: {
    fontFamily: Fonts.headline,
    fontSize: 10,
    color: theme.text,
    textAlign: 'center',
    width: '100%',
  },
  rosterPosition: {
    fontFamily: Fonts.body,
    fontSize: 8,
    color: theme.textMuted,
    textAlign: 'center',
    marginTop: 2,
  },
  pitchReviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: `${theme.secondary}1A`,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: `${theme.secondary}4D`,
    marginTop: 12,
  },
  pitchReviewBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.secondary,
    letterSpacing: 0.5,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 120,
    gap: 16,
  },
  loadingText: {
    fontFamily: Fonts.headlineBold,
    color: theme.textMuted,
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: theme.surfaceContainer,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  successIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#22c55e',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  successTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 18,
    color: theme.text,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  successSub: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: theme.textMuted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 20,
  },
  successPlayerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    width: '100%',
    backgroundColor: theme.background,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: `${theme.primary}33`,
    marginBottom: 20,
  },
  successPlayerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: theme.primary,
  },
  successPlayerName: {
    fontFamily: Fonts.headlineBold,
    fontSize: 15,
    color: theme.text,
  },
  successRatingText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.primary,
  },
  successMvpPill: {
    backgroundColor: 'rgba(234, 179, 8, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  successMvpText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: '#eab308',
  },
  successScoreText: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
  },
  modalActionsRow: {
    width: '100%',
    gap: 10,
  },
  storyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 12,
    backgroundColor: theme.primary,
  },
  storyActionBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.onPrimary,
  },
  doneActionBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: theme.surfaceContainerHighest,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  doneActionBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.text,
  },
});
