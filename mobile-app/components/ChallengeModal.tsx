import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ScrollView, Image, KeyboardAvoidingView, Platform } from 'react-native';
import { AppModal as Modal } from '@/components/AppModal';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/hooks/use-auth';
import { dbService, ClubModel } from '@/services/dbService';
import { appAlert } from '@/services/appAlert';
import { PITCH_DATABASE } from '@/config/pitches';
import { useTranslation } from '@/context/LanguageContext';
import { toLocaleUpper, TranslationKey } from '@/i18n';

const normalizeTr = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/\u0307/g, '');

interface ChallengeModalProps {
  visible: boolean;
  onClose: () => void;
  targetClub?: ClubModel | null;
  clubsList?: ClubModel[];
}

const DEFAULT_DATE_KEYS: TranslationKey[] = [
  'challenge.dateThisEvening',
  'challenge.dateTomorrow',
  'challenge.dateSaturday',
  'challenge.dateSunday',
  'challenge.dateNextWeek',
];

export const ChallengeModal: React.FC<ChallengeModalProps> = ({ 
  visible, 
  onClose,
  targetClub,
  clubsList = []
}) => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { t } = useTranslation();
  const styles = useStyles(theme);

  const dateOptions = useMemo(() => DEFAULT_DATE_KEYS.map(key => t(key)), [t]);

  const [selectedClub, setSelectedClub] = useState<ClubModel | null>(targetClub || null);
  const [selectedClubName, setSelectedClubName] = useState('');
  const [selectedVenue, setSelectedVenue] = useState('');
  const [selectedDate, setSelectedDate] = useState(() => dateOptions[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fetchedClubs, setFetchedClubs] = useState<ClubModel[]>([]);

  useEffect(() => {
    if (!dateOptions.includes(selectedDate)) {
      setSelectedDate(dateOptions[0]);
    }
  }, [dateOptions, selectedDate]);

  const effectiveClubsList = useMemo(
    () => (clubsList.length > 0 ? clubsList : fetchedClubs).filter(c => c.id !== user?.clubId),
    [clubsList, fetchedClubs, user?.clubId]
  );

  // Available pitches based on target club or user city
  const city = targetClub?.city || selectedClub?.city || user?.city || 'İstanbul';
  const venueList: string[] = React.useMemo(() => {
    const cityPitches = PITCH_DATABASE.filter(p => normalizeTr(p.city) === normalizeTr(city));
    const pitches = cityPitches.length > 0 ? cityPitches : PITCH_DATABASE;
    return pitches.map(p => p.name);
  }, [city]);

  useEffect(() => {
    if (!visible) return;
    let isMounted = true;
    if (!targetClub && clubsList.length === 0) {
      dbService.getClubs().then(list => {
        if (!isMounted) return;
        const otherClubs = (list || []).filter(c => c.id !== user?.clubId);
        setFetchedClubs(otherClubs);
        if (otherClubs.length > 0) {
          setSelectedClub(prev => {
            if (prev && otherClubs.some(c => c.id === prev.id)) return prev;
            const next = otherClubs[0];
            setSelectedClubName(next.name);
            return next;
          });
        } else {
          setSelectedClub(null);
          setSelectedClubName('');
        }
      }).catch(() => {
        if (isMounted) {
          setFetchedClubs([]);
        }
      });
    }
    return () => {
      isMounted = false;
    };
  }, [visible, targetClub, clubsList.length, user?.clubId]);

  useEffect(() => {
    if (!visible) return;
    if (targetClub?.name) {
      setSelectedClub(targetClub);
      setSelectedClubName(targetClub.name);
    } else if (effectiveClubsList.length > 0) {
      setSelectedClub(prev => {
        if (prev && effectiveClubsList.some(c => c.id === prev.id)) return prev;
        const next = effectiveClubsList[0];
        setSelectedClubName(next.name);
        return next;
      });
    } else {
      setSelectedClub(null);
      setSelectedClubName('');
    }
  }, [visible, targetClub, effectiveClubsList]);

  useEffect(() => {
    if (visible && venueList.length > 0 && (!selectedVenue || !venueList.includes(selectedVenue))) {
      setSelectedVenue(venueList[0]);
    }
  }, [visible, venueList, selectedVenue]);

  const handleSendChallenge = async () => {
    if (isSubmitting) return;

    if (!user?.clubId && !user?.clubName) {
      appAlert.alert(
        t('challenge.noClubTitle'),
        t('challenge.noClubMsg')
      );
      return;
    }

    const resolvedTargetClubId = targetClub?.id || selectedClub?.id;
    const resolvedTargetClubName = targetClub?.name || selectedClub?.name || selectedClubName;

    if (!resolvedTargetClubId || !resolvedTargetClubName) {
      appAlert.alert(t('challenge.selectOpponentTitle'), t('challenge.selectOpponentMsg'));
      return;
    }

    if (user.clubId && resolvedTargetClubId === user.clubId) {
      appAlert.alert(t('challenge.invalidOpponentTitle'), t('challenge.invalidOpponentMsg'));
      return;
    }

    setIsSubmitting(true);
    try {
      if (user.clubId) {
        let myClub: ClubModel | null = null;
        try {
          myClub = await dbService.getClubById(user.clubId);
        } catch {
          appAlert.alert(t('challenge.verifyErrorTitle'), t('challenge.verifyErrorMsg'));
          setIsSubmitting(false);
          return;
        }
        const myUid = user.uid;
        if (myClub && myClub.captainId && myClub.captainId !== myUid) {
          appAlert.alert(t('challenge.noPermissionTitle'), t('challenge.noPermissionMsg'));
          setIsSubmitting(false);
          return;
        }
      }

      await dbService.sendClubChallenge({
        fromClubId: user.clubId || undefined,
        fromClubName: user.clubName || t('challenge.myClubFallback'),
        toClubId: resolvedTargetClubId,
        toClubName: resolvedTargetClubName,
        venue: selectedVenue || t('challenge.pitchFallback'),
        date: selectedDate,
        senderId: user.uid || 'anon',
        senderName: user.name || t('common.captain'),
      });

      const successMsg = t('challenge.sentMsg', {
        clubName: resolvedTargetClubName,
        venue: selectedVenue,
        date: selectedDate,
      });

      appAlert.alert(
        t('challenge.sentTitle'),
        successMsg,
        [{ text: t('common.ok'), onPress: onClose }]
      );
    } catch {
      appAlert.alert(t('common.error'), t('challenge.sendErrorMsg'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onClose={onClose} onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
      >
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <MaterialIcons name="sports-mma" size={24} color="#a855f7" />
              <Text style={styles.headerTitle}>{t('challenge.headerTitle')}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} accessibilityLabel={t('common.close')}>
              <MaterialIcons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* 1. Hedef Kulüp Kartı */}
            <View style={styles.section}>
              <Text style={styles.label}>{t('challenge.opponentClubLabel')}</Text>
              {targetClub ? (
                <View style={styles.targetClubCard}>
                  <View style={styles.targetClubLogoBox}>
                    {targetClub.logo ? (
                      <Image source={{ uri: targetClub.logo }} style={styles.targetClubLogo} resizeMode="contain" />
                    ) : (
                      <MaterialIcons name="shield" size={32} color="#a855f7" />
                    )}
                  </View>
                  <View style={styles.targetClubInfo}>
                    <Text style={styles.targetClubName}>{targetClub.name}</Text>
                    <Text style={styles.targetClubMeta}>{targetClub.city || t('common.defaultCity')} • {targetClub.points || 100} {t('challenge.pointsShort')} • {targetClub.rank || t('challenge.leagueTeam')}</Text>
                  </View>
                </View>
              ) : (
                <View style={styles.clubGrid}>
                  {effectiveClubsList.filter(c => c.id !== user?.clubId).slice(0, 6).map((c) => (
                    <TouchableOpacity
                      key={c.id || c.name}
                      style={[styles.clubCard, (selectedClub?.id === c.id || selectedClubName === c.name) && styles.clubCardActive]}
                      onPress={() => {
                        setSelectedClub(c);
                        setSelectedClubName(c.name);
                      }}
                    >
                      <MaterialIcons name="shield" size={20} color={selectedClubName === c.name ? '#a855f7' : theme.textMuted} />
                      <Text style={[styles.clubCardText, selectedClubName === c.name && styles.clubCardTextActive]}>{c.name}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            {/* 2. Saha Seçimi */}
            <View style={styles.section}>
              <Text style={styles.label}>{t('challenge.pitchLabel', { city: toLocaleUpper(city) })}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {venueList.map((v: string) => (
                  <TouchableOpacity
                    key={v}
                    style={[styles.chip, selectedVenue === v && styles.chipActive]}
                    onPress={() => setSelectedVenue(v)}
                  >
                    <MaterialIcons name="stadium" size={16} color={selectedVenue === v ? theme.onPrimary : theme.textMuted} />
                    <Text style={[styles.chipText, selectedVenue === v && styles.chipTextActive]}>{v}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* 3. Tarih */}
            <View style={styles.section}>
              <Text style={styles.label}>{t('challenge.matchTimeLabel')}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {dateOptions.map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[styles.chip, selectedDate === d && styles.chipActive]}
                    onPress={() => setSelectedDate(d)}
                  >
                    <MaterialIcons name="event" size={16} color={selectedDate === d ? theme.onPrimary : theme.textMuted} />
                    <Text style={[styles.chipText, selectedDate === d && styles.chipTextActive]}>{d}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </ScrollView>

          {/* Footer Submit */}
          <View style={styles.footer}>
            <TouchableOpacity 
              style={[styles.submitBtn, isSubmitting && { opacity: 0.6 }]} 
              activeOpacity={0.9} 
              onPress={handleSendChallenge}
              disabled={isSubmitting}
            >
              <Text style={styles.submitBtnText}>{isSubmitting ? t('challenge.sendingBtn') : t('challenge.submitBtn')}</Text>
              <MaterialIcons name="send" size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const useStyles = (theme: any) => StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: theme.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '85%', paddingBottom: 24 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: theme.border },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerTitle: { fontFamily: Fonts.headlineBold, fontSize: 18, color: '#a855f7', fontStyle: 'italic', letterSpacing: -0.5 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surfaceContainerHighest, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 24, gap: 24 },
  section: { gap: 12 },
  label: { fontFamily: Fonts.headlineBold, fontSize: 11, color: '#c084fc', letterSpacing: 1.5 },
  targetClubCard: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: theme.surfaceContainer, padding: 14, borderRadius: 14, borderWidth: 1.5, borderColor: 'rgba(168, 85, 247, 0.4)' },
  targetClubLogoBox: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(168, 85, 247, 0.15)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  targetClubLogo: { width: '100%', height: '100%' },
  targetClubInfo: { flex: 1, gap: 4 },
  targetClubName: { fontFamily: Fonts.headlineBold, fontSize: 16, color: theme.text },
  targetClubMeta: { fontFamily: Fonts.body, fontSize: 11, color: theme.textMuted },
  clubGrid: { gap: 10 },
  clubCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.surfaceContainer, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 12, borderWidth: 1, borderColor: theme.border },
  clubCardActive: { backgroundColor: 'rgba(168, 85, 247, 0.15)', borderColor: '#a855f7' },
  clubCardText: { fontFamily: Fonts.headlineBold, fontSize: 14, color: theme.text },
  clubCardTextActive: { color: '#c084fc' },
  chipRow: { gap: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.surfaceContainer, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: theme.border },
  chipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  chipText: { fontFamily: Fonts.body, fontSize: 13, color: theme.text, fontWeight: '600' },
  chipTextActive: { color: theme.onPrimary, fontWeight: 'bold' },
  footer: { paddingHorizontal: 24, paddingTop: 8 },
  submitBtn: { backgroundColor: '#a855f7', height: 56, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  submitBtnText: { fontFamily: Fonts.headlineBold, fontSize: 16, color: '#ffffff', fontStyle: 'italic', letterSpacing: 1 },
});
