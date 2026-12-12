import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { StyleSheet, View, Text, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useRouter } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { parseTargetTimestamp, getMatchEndTimestamp } from '@/services/dateUtils';
import { useTranslation } from '@/context/LanguageContext';
import { formatMatchDateDisplay } from '@/i18n';

interface MatchCountdownCardProps {
  targetHours?: number;
  matchId?: string;
  arena?: string;
  dateTime?: string;
  mode?: string;
  isCompleted?: boolean;
  onDismiss?: () => void;
  onMatchPast?: () => void;
}

type MatchPhase = 'upcoming' | 'live' | 'past';

interface TickerState {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isLive: boolean;
}

const format2Digits = (num: number) => num.toString().padStart(2, '0');

function computeMatchPhase(dateTime: string, targetHours: number, isCompleted: boolean): MatchPhase {
  if (isCompleted) return 'past';
  const now = Date.now();
  const endTimestamp = getMatchEndTimestamp(dateTime);
  if (now >= endTimestamp) return 'past';
  const targetTimestamp = parseTargetTimestamp(dateTime, targetHours);
  if (now >= targetTimestamp) return 'live';
  return 'upcoming';
}

interface CountdownTickerProps {
  targetHours: number;
  dateTime: string;
  theme: any;
  styles: ReturnType<typeof createStyles>;
  t: (key: any, params?: any) => string;
  onPhaseChange: (phase: MatchPhase) => void;
}

const CountdownTicker = React.memo<CountdownTickerProps>(({
  targetHours,
  dateTime,
  theme,
  styles,
  t,
  onPhaseChange,
}) => {
  const onPhaseChangeRef = useRef(onPhaseChange);
  onPhaseChangeRef.current = onPhaseChange;
  const lastPhaseRef = useRef<MatchPhase | null>(null);

  const [ticker, setTicker] = useState<TickerState>(() => {
    const now = Date.now();
    const targetTimestamp = parseTargetTimestamp(dateTime, targetHours);
    const diffSec = Math.floor((targetTimestamp - now) / 1000);
    if (diffSec <= 0) {
      const elapsed = Math.floor(Math.abs(diffSec) / 60);
      return { days: 0, hours: 0, minutes: elapsed, seconds: Math.abs(diffSec) % 60, isLive: true };
    }
    return {
      days: Math.floor(diffSec / 86400),
      hours: Math.floor((diffSec % 86400) / 3600),
      minutes: Math.floor((diffSec % 3600) / 60),
      seconds: diffSec % 60,
      isLive: false,
    };
  });

  useEffect(() => {
    lastPhaseRef.current = null;
    const targetTimestamp = parseTargetTimestamp(dateTime, targetHours);
    const endTimestamp = getMatchEndTimestamp(dateTime);
    let timer: ReturnType<typeof setInterval> | null = null;

    const updateTimer = () => {
      const now = Date.now();
      const diffSec = Math.floor((targetTimestamp - now) / 1000);

      if (now >= endTimestamp) {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        if (lastPhaseRef.current !== 'past') {
          lastPhaseRef.current = 'past';
          onPhaseChangeRef.current('past');
        }
      } else if (diffSec <= 0) {
        if (lastPhaseRef.current !== 'live') {
          lastPhaseRef.current = 'live';
          onPhaseChangeRef.current('live');
        }
        const elapsed = Math.floor(Math.abs(diffSec) / 60);
        setTicker({
          days: 0,
          hours: 0,
          minutes: elapsed,
          seconds: Math.abs(diffSec) % 60,
          isLive: true,
        });
      } else {
        if (lastPhaseRef.current !== 'upcoming') {
          lastPhaseRef.current = 'upcoming';
          onPhaseChangeRef.current('upcoming');
        }
        setTicker({
          days: Math.floor(diffSec / 86400),
          hours: Math.floor((diffSec % 86400) / 3600),
          minutes: Math.floor((diffSec % 3600) / 60),
          seconds: diffSec % 60,
          isLive: false,
        });
      }
    };

    updateTimer();
    timer = setInterval(updateTimer, 1000);
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [targetHours, dateTime]);

  if (ticker.isLive) {
    return (
      <View style={styles.timerRow}>
        <View style={styles.timeBox}>
          <Text style={[styles.timeVal, { color: theme.secondary }]}>{format2Digits(ticker.minutes)}&apos;</Text>
          <Text style={styles.timeLabel}>{t('countdown.minutesLabel')}</Text>
        </View>
        <Text style={[styles.colon, { color: theme.secondary }]}>:</Text>
        <View style={[styles.timeBox, { width: 90 }]}>
          <Text style={[styles.timeVal, { fontSize: 18, color: theme.secondary }]}>{t('countdown.liveWord')}</Text>
          <Text style={styles.timeLabel}>{t('countdown.statusLabel')}</Text>
        </View>
        <Text style={[styles.colon, { color: theme.secondary }]}>:</Text>
        <View style={styles.timeBox}>
          <Text style={[styles.timeVal, { color: theme.secondary }]}>{format2Digits(ticker.seconds)}</Text>
          <Text style={styles.timeLabel}>{t('countdown.secondsLabel')}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.timerRow}>
      <View style={styles.timeBox}>
        <Text style={styles.timeVal}>{format2Digits(ticker.days)}</Text>
        <Text style={styles.timeLabel}>{t('countdown.daysLabel')}</Text>
      </View>
      <Text style={styles.colon}>:</Text>
      <View style={styles.timeBox}>
        <Text style={styles.timeVal}>{format2Digits(ticker.hours)}</Text>
        <Text style={styles.timeLabel}>{t('countdown.hoursLabel')}</Text>
      </View>
      <Text style={styles.colon}>:</Text>
      <View style={styles.timeBox}>
        <Text style={styles.timeVal}>{format2Digits(ticker.minutes)}</Text>
        <Text style={styles.timeLabel}>{t('countdown.minutesLabel')}</Text>
      </View>
      <Text style={styles.colon}>:</Text>
      <View style={styles.timeBox}>
        <Text style={[styles.timeVal, { color: theme.primary }]}>{format2Digits(ticker.seconds)}</Text>
        <Text style={styles.timeLabel}>{t('countdown.secondsLabel')}</Text>
      </View>
    </View>
  );
});
CountdownTicker.displayName = 'CountdownTicker';

const MatchCountdownCardInner: React.FC<MatchCountdownCardProps> = ({
  targetHours = 2,
  matchId,
  arena,
  dateTime = '21:00',
  mode = '7v7',
  isCompleted = false,
  onDismiss,
  onMatchPast
}) => {
  const router = useRouter();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const onMatchPastRef = useRef(onMatchPast);
  onMatchPastRef.current = onMatchPast;
  const hasTriggeredPastRef = useRef(false);

  const [phase, setPhase] = useState<MatchPhase>(() =>
    computeMatchPhase(dateTime, targetHours, Boolean(isCompleted))
  );

  useEffect(() => {
    hasTriggeredPastRef.current = false;
  }, [matchId, dateTime]);

  useEffect(() => {
    const nextPhase = computeMatchPhase(dateTime, targetHours, Boolean(isCompleted));
    setPhase(nextPhase);
    if (nextPhase === 'past' && !isCompleted && !hasTriggeredPastRef.current) {
      hasTriggeredPastRef.current = true;
      onMatchPastRef.current?.();
    }
  }, [targetHours, dateTime, isCompleted]);

  const handlePhaseChange = useCallback((nextPhase: MatchPhase) => {
    setPhase((prev) => (prev === nextPhase ? prev : nextPhase));
    if (nextPhase === 'past' && !hasTriggeredPastRef.current) {
      hasTriggeredPastRef.current = true;
      onMatchPastRef.current?.();
    }
  }, []);

  const isLive = phase === 'live';
  const isPast = phase === 'past';
  const displayTime = formatMatchDateDisplay(dateTime);
  const displayArena = arena || t('countdown.defaultArena');

  return (
    <View style={[styles.card, isPast && styles.cardPastReview]}>
      {/* Top Header Row */}
      <View style={styles.topRow}>
        <View style={[
          styles.badge,
          isLive && { backgroundColor: `${theme.secondary}26` },
          isPast && { backgroundColor: `${theme.primary}25` }
        ]}>
          <View style={[
            styles.pulseDot,
            isLive && { backgroundColor: theme.secondary },
            isPast && { backgroundColor: theme.primary }
          ]} />
          <Text style={[
            styles.badgeText,
            isLive && { color: theme.secondary },
            isPast && { color: theme.primary }
          ]}>
            {isLive ? t('countdown.liveBadge') : isPast ? t('countdown.pastBadge') : t('countdown.upcomingBadge')}
          </Text>
        </View>

        {isPast && onDismiss && (
          <TouchableOpacity onPress={onDismiss} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel={t('common.close')}>
            <MaterialIcons name="close" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Saha Adı */}
      <View style={styles.venueRow}>
        <MaterialIcons name="sports-soccer" size={15} color={theme.primary} />
        <Text style={styles.venueText} numberOfLines={1}>
          {displayArena}
        </Text>
      </View>

      {/* Sahanın 1 Alt Satırında Saat / Tarih Bilgisi */}
      {displayTime ? (
        <View style={styles.timeInfoRow}>
          <MaterialIcons name="schedule" size={13} color={theme.textMuted} />
          <Text style={styles.timeInfoText} numberOfLines={1}>
            {displayTime}
          </Text>
        </View>
      ) : null}

      {/* Conditional Content: Past Review VS Isolated CountdownTicker */}
      {isPast ? (
        <View style={styles.reviewContainer}>
          <View style={styles.reviewContentBox}>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((s) => (
                <MaterialIcons key={s} name="star" size={26} color={theme.primary} />
              ))}
            </View>
            <Text style={styles.reviewMainTitle}>{t('countdown.reviewMainTitle')}</Text>
            <Text style={styles.reviewSubtitle}>
              {t('countdown.reviewSubtitle')}
            </Text>
          </View>

          <View style={styles.reviewActionsRow}>
            <TouchableOpacity
              style={styles.reviewPrimaryBtn}
              activeOpacity={0.85}
              onPress={() => router.push(matchId ? { pathname: '/rate-match', params: { matchId } } : '/rate-match')}
            >
              <MaterialIcons name="grade" size={18} color={theme.onPrimary} />
              <Text style={styles.reviewPrimaryBtnText}>{t('countdown.rateMatchBtn')}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.reviewSecondaryBtn}
              activeOpacity={0.85}
              onPress={() => router.push(matchId ? { pathname: '/match-room', params: { matchId } } : '/match-room')}
            >
              <Text style={styles.reviewSecondaryBtnText}>{t('countdown.goRoomSecondary')}</Text>
              <MaterialIcons name="chevron-right" size={16} color={theme.text} />
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <>
          <CountdownTicker
            targetHours={targetHours}
            dateTime={dateTime}
            theme={theme}
            styles={styles}
            t={t}
            onPhaseChange={handlePhaseChange}
          />

          <View style={styles.bottomRow}>
            <Text style={styles.subHint}>
              {isLive ? t('countdown.liveHint') : t('countdown.upcomingHint', { mode })}
            </Text>
            <TouchableOpacity
              style={styles.goBtn}
              onPress={() => router.push(matchId ? { pathname: '/match-room', params: { matchId } } : '/match-room')}
            >
              <Text style={styles.goBtnText}>{t('countdown.goRoomPrimary')}</Text>
              <MaterialIcons name="chevron-right" size={16} color={theme.onPrimary} />
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
};

export const MatchCountdownCard = React.memo(MatchCountdownCardInner);

const createStyles = (theme: any) => StyleSheet.create({
  card: {
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: `${theme.primary}66`,
    marginBottom: 20,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 8,
  },
  cardPastReview: {
    borderColor: theme.primary,
    backgroundColor: theme.surfaceContainer,
  },
  topRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginBottom: 6 
  },
  badge: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 6, 
    backgroundColor: `${theme.primary}26`, 
    paddingHorizontal: 10, 
    paddingVertical: 4, 
    borderRadius: 10 
  },
  pulseDot: { 
    width: 6, 
    height: 6, 
    borderRadius: 3, 
    backgroundColor: theme.primary 
  },
  badgeText: { 
    fontFamily: Fonts.headlineBold, 
    fontSize: 9, 
    color: theme.primary, 
    letterSpacing: 0.5 
  },
  venueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
    paddingLeft: 2,
  },
  venueText: { 
    fontFamily: Fonts.headlineBold, 
    fontSize: 13, 
    color: theme.text,
    flex: 1,
    lineHeight: 17,
  },
  timeInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 10,
    paddingLeft: 3,
  },
  timeInfoText: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    lineHeight: 15,
  },
  timerRow: { 
    flexDirection: 'row', 
    justifyContent: 'center', 
    alignItems: 'center', 
    gap: 6, 
    marginVertical: 6 
  },
  timeBox: { 
    backgroundColor: theme.surfaceContainer, 
    width: 58, 
    height: 52, 
    borderRadius: 12, 
    alignItems: 'center', 
    justifyContent: 'center', 
    borderWidth: 1, 
    borderColor: `${theme.border}4D` 
  },
  timeVal: { 
    fontFamily: Fonts.headlineBold, 
    fontSize: 21, 
    color: theme.text, 
    fontStyle: 'italic', 
    lineHeight: 25 
  },
  timeLabel: { 
    fontFamily: Fonts.headlineBold, 
    fontSize: 8, 
    color: theme.textMuted, 
    letterSpacing: 0.8, 
    marginTop: 2 
  },
  colon: { 
    fontFamily: Fonts.headlineBold, 
    fontSize: 18, 
    color: theme.primary, 
    marginTop: -8 
  },
  bottomRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginTop: 10, 
    paddingTop: 10, 
    borderTopWidth: 1, 
    borderTopColor: `${theme.border}33` 
  },
  subHint: { 
    fontFamily: Fonts.body, 
    fontSize: 10, 
    color: theme.textMuted 
  },
  goBtn: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 2, 
    backgroundColor: theme.primary, 
    paddingHorizontal: 10, 
    paddingVertical: 4, 
    borderRadius: 8 
  },
  goBtnText: { 
    fontFamily: Fonts.headlineBold, 
    fontSize: 9, 
    color: theme.onPrimary 
  },

  // Yemeksepeti-style Değerlendir Kartı Stilleri
  reviewContainer: {
    alignItems: 'center',
    paddingVertical: 8,
    gap: 12,
  },
  reviewContentBox: {
    alignItems: 'center',
    gap: 4,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 4,
  },
  reviewMainTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 18,
    color: theme.text,
    letterSpacing: 0.5,
  },
  reviewSubtitle: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
    textAlign: 'center',
    paddingHorizontal: 16,
    lineHeight: 16,
  },
  reviewActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    marginTop: 4,
  },
  reviewPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.primary,
    paddingVertical: 12,
    borderRadius: 12,
  },
  reviewPrimaryBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.onPrimary,
    letterSpacing: 0.5,
  },
  reviewSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: theme.surfaceContainerHighest,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  reviewSecondaryBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.text,
  },
});
