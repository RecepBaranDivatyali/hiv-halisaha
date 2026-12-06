import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Fonts } from '@/constants/theme';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { PitchReviewModal } from '@/components/PitchReviewModal';
import { useTheme } from '@/context/ThemeContext';
import { Skeleton } from '@/components/Skeleton';
import { PITCH_DATABASE, PitchDatabaseItem } from '@/config/pitches';
import { DualThumbRangeSlider } from '@/components/DualThumbRangeSlider';
import { dbService } from '@/services/dbService';
import { appAlert } from '@/services/appAlert';
import { useTranslation } from '@/context/LanguageContext';
import { formatMatchDateDisplay, toLocaleUpper } from '@/i18n';

type Tab = 'match' | 'player' | 'opponent';

const CITIES_LIST = ['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Adana', 'Kocaeli', 'Gaziantep', 'Konya', 'Eskişehir', 'Trabzon', 'Samsun'];
const DISTRICTS_MAP: Record<string, string[]> = {
  'İstanbul': ['all', 'Kadıköy', 'Beşiktaş', 'Şişli', 'Üsküdar', 'Bakırköy', 'Maltepe', 'Ataşehir'],
  'Ankara': ['all', 'Çankaya', 'Yenimahalle', 'Batıkent', 'Etimesgut', 'Eryaman', 'Keçiören', 'Gölbaşı', 'Mamak', 'Altındağ', 'Sincan', 'Pursaklar'],
  'İzmir': ['all', 'Karşıyaka', 'Bornova', 'Konak', 'Alsancak', 'Buca'],
  'Bursa': ['all', 'Nilüfer', 'Osmangazi', 'Yıldırım'],
  'Antalya': ['all', 'Muratpaşa', 'Konyaaltı', 'Kepez'],
  'Trabzon': ['all', 'Ortahisar', 'Akçaabat', 'Yomra'],
  'Samsun': ['all', 'Atakum', 'İlkadım', 'Canik'],
};

const TURKISH_MONTHS_NAMES = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
];
const ENGLISH_MONTHS_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const TURKISH_DAYS_NAMES = [
  'Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'
];
const ENGLISH_DAYS_NAMES = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'
];

const SEARCH_PREFS_KEY = '@hiv_search_prefs';

function normalizeTabParam(raw?: string): Tab {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'match' || val === 'maç' || val === 'mac') return 'match';
  if (val === 'opponent' || val === 'rakip') return 'opponent';
  return 'player';
}

function normalizeTimeFrameToken(raw: string): string {
  const trimmed = raw.trim();
  const low = trimmed.toLocaleLowerCase('tr-TR');
  if (low === 'bugün' || low === 'bugun' || low === 'today') return 'today';
  if (low === 'yarın' || low === 'yarin' || low === 'tomorrow') return 'tomorrow';
  if (low === 'bu hafta sonu' || low === 'hafta sonu' || low === 'haftasonu' || low === 'weekend') return 'weekend';
  for (let i = 0; i < TURKISH_MONTHS_NAMES.length; i++) {
    const trMonth = TURKISH_MONTHS_NAMES[i];
    if (trimmed.includes(trMonth)) {
      return trimmed.replace(trMonth, ENGLISH_MONTHS_NAMES[i]);
    }
  }
  return trimmed;
}

export default function SearchScreen() {
  const { theme } = useTheme();
  const { t, language } = useTranslation();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  
  // Pre-select tab from URL param (e.g. from home quick buttons)
  const initialTab: Tab = params.tab ? normalizeTabParam(params.tab) : 'player';

  const [activeTab, setActiveTab] = useState<Tab>(initialTab);
  const [pitchReviewVisible, setPitchReviewVisible] = useState(false);
  const [selectedPitch, setSelectedPitch] = useState('all');
  const [selectedCity, setSelectedCity] = useState('İstanbul');
  const [selectedDistrict, setSelectedDistrict] = useState('all');
  const [pitchList, setPitchList] = useState<PitchDatabaseItem[]>(PITCH_DATABASE);

  const [cityModalVisible, setCityModalVisible] = useState(false);
  const [districtModalVisible, setDistrictModalVisible] = useState(false);
  const [pitchModalVisible, setPitchModalVisible] = useState(false);
  const [dateModalVisible, setDateModalVisible] = useState(false);

  const [selectedPositions, setSelectedPositions] = useState<string[]>(['KL']);
  const [minRating, setMinRating] = useState<number>(0);
  const [maxRating, setMaxRating] = useState<number>(10);
  const [selectedDifficulties, setSelectedDifficulties] = useState<string[]>([]);
  const [selectedTimeFrames, setSelectedTimeFrames] = useState<string[]>([]);
  const [reservationStatus, setReservationStatus] = useState<'all' | 'reserved' | 'no_reservation'>('all');
  const [playerStatus, setPlayerStatus] = useState<'all' | 'looking'>('looking');
  const [selectedMode, setSelectedMode] = useState<string>('all');
  const [remember, setRemember] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  const activeRatingPreset = useMemo(() => {
    if (minRating === 0 && maxRating === 10) return 'all';
    if (minRating === 4.0 && maxRating === 6.0) return '4-6';
    if (minRating === 5.0 && maxRating === 9.0) return '5-9';
    if (minRating === 7.0 && maxRating === 10.0) return '7-10';
    return 'custom';
  }, [minRating, maxRating]);

  useEffect(() => {
    let isMounted = true;
    dbService.getCustomPitches().then((customPitches) => {
      if (!isMounted || !Array.isArray(customPitches)) return;
      const map = new Map<string, PitchDatabaseItem>();
      PITCH_DATABASE.forEach(p => map.set(p.id, p));
      customPitches.forEach((p: any) => {
        if (p.status === 'deleted') {
          map.delete(p.id);
          return;
        }
        const subFields = Array.isArray(p.subFields) && p.subFields.length > 0
          ? p.subFields
          : [{ id: `${p.id}-1`, name: p.name ? `${p.name} Sahası` : 'Tek Saha', surface: 'Suni Çim' }];
        const existing = map.get(p.id);
        map.set(p.id, {
          ...(existing || {}),
          id: p.id,
          city: p.city || existing?.city || 'İstanbul',
          district: p.district || existing?.district || 'Merkez',
          name: p.name || existing?.name || 'Halısaha',
          rating: typeof p.rating === 'number' ? p.rating : (existing?.rating ?? 5.0),
          isPopular: p.isPopular !== undefined ? Boolean(p.isPopular) : Boolean(existing?.isPopular),
          hourlyFee: p.hourlyFee || p.fee || existing?.hourlyFee || 2000,
          subscriberFee: p.subscriberFee ?? existing?.subscriberFee,
          openingTime: p.openingTime || existing?.openingTime || '09:00',
          closingTime: p.closingTime || existing?.closingTime || '00:00',
          optimalModes: p.optimalModes || existing?.optimalModes || ['7v7', '8v8'],
          tightModes: p.tightModes || existing?.tightModes || ['6v6', '9v9'],
          phone: p.phone ?? existing?.phone,
          address: p.address ?? existing?.address,
          equipmentRental: p.equipmentRental ?? existing?.equipmentRental,
          subFields: existing?.subFields?.length ? existing.subFields : subFields,
        } as PitchDatabaseItem);
      });
      setPitchList(Array.from(map.values()).filter((p: any) => p.status !== 'deleted'));
    }).catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  const togglePosition = (p: string) => {
    setSelectedPositions(prev => {
      if (prev.includes(p)) {
        if (prev.length <= 1) return prev;
        return prev.filter(x => x !== p);
      } else {
        return [...prev, p];
      }
    });
  };

  const toggleDifficulty = (d: string) => {
    if (d === 'all' || d === 'Tümü') {
      setSelectedDifficulties([]);
      return;
    }
    setSelectedDifficulties(prev => {
      if (prev.includes(d)) {
        return prev.filter(x => x !== d);
      } else {
        return [...prev, d];
      }
    });
  };

  const toggleTimeFrame = (tf: string) => {
    if (tf === 'all' || tf === 'Tümü') {
      setSelectedTimeFrames([]);
      return;
    }
    setSelectedTimeFrames(prev => {
      if (prev.includes(tf)) {
        return prev.filter(item => item !== tf);
      } else {
        return [...prev, tf];
      }
    });
  };

  // Önümüzdeki 30 günün tarih seçenekleri
  const upcomingDateOptions = useMemo(() => {
    const list: { date: Date; value: string; label: string; fullLabel: string; isWeekend: boolean; tag?: string }[] = [];
    const base = new Date();
    const months = language === 'tr' ? TURKISH_MONTHS_NAMES : ENGLISH_MONTHS_NAMES;
    const days = language === 'tr' ? TURKISH_DAYS_NAMES : ENGLISH_DAYS_NAMES;
    for (let i = 0; i < 30; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const day = d.getDate();
      const dayOfWeek = d.getDay();
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
      const canonicalValue = `${day} ${ENGLISH_MONTHS_NAMES[d.getMonth()]}`;
      const month = months[d.getMonth()];
      const dayName = days[dayOfWeek];
      const tag = i === 0 ? t('common.today') : i === 1 ? t('common.tomorrow') : isWeekend ? t('common.thisWeekend') : undefined;
      list.push({
        date: d,
        value: canonicalValue,
        label: `${day} ${month}`,
        fullLabel: `${day} ${month}, ${dayName}`,
        isWeekend,
        tag
      });
    }
    return list;
  }, [language, t]);

  const availableDistricts = DISTRICTS_MAP[selectedCity] || ['all', 'Merkez'];
  const displayDistrict = (dist: string) => {
    if (dist === 'all' || dist === 'Tüm İlçeler') return t('common.allDistricts');
    if (dist === 'Merkez') return t('common.defaultDistrict');
    return dist;
  };
  const cityPitches = useMemo(
    () => pitchList.filter(p => p.city === selectedCity && (p as any).status !== 'deleted'),
    [pitchList, selectedCity]
  );

  // Load remembered preferences
  useEffect(() => {
    const validTimeValues = new Set(['today', 'tomorrow', 'weekend', ...upcomingDateOptions.map(o => o.value)]);
    AsyncStorage.getItem(SEARCH_PREFS_KEY).then((data) => {
      if (data) {
        try {
          const parsed = JSON.parse(data);
          if (parsed.city) setSelectedCity(parsed.city);
          if (parsed.district) {
            setSelectedDistrict(
              parsed.district === 'Tüm İlçeler' || parsed.district === 'All Districts'
                ? 'all'
                : parsed.district
            );
          }
          if (parsed.selectedPositions && Array.isArray(parsed.selectedPositions)) {
            setSelectedPositions(parsed.selectedPositions);
          } else if (parsed.pos) {
            setSelectedPositions(parsed.pos.split(',').map((s: string) => s.trim()).filter(Boolean));
          }
          if (parsed.minRating !== undefined) {
            setMinRating(Number(parsed.minRating));
          } else if (parsed.level) {
            const num = parseFloat(parsed.level);
            if (!isNaN(num)) setMinRating(num);
          }
          if (parsed.maxRating !== undefined) {
            setMaxRating(Number(parsed.maxRating));
          }
          if (parsed.selectedDifficulties && Array.isArray(parsed.selectedDifficulties)) {
            setSelectedDifficulties(parsed.selectedDifficulties.filter((d: string) => d && d !== 'Tümü' && d !== 'all'));
          } else if (parsed.difficulty) {
            setSelectedDifficulties(parsed.difficulty.split(',').map((s: string) => s.trim()).filter((d: string) => Boolean(d) && d !== 'Tümü' && d !== 'all'));
          }
          if (parsed.timeFrames && Array.isArray(parsed.timeFrames)) {
            setSelectedTimeFrames(
              parsed.timeFrames
                .map((tf: string) => normalizeTimeFrameToken(tf))
                .filter((tf: string) => validTimeValues.has(tf))
            );
          } else if (parsed.timeFrame && parsed.timeFrame !== 'Tümü' && parsed.timeFrame !== 'all') {
            setSelectedTimeFrames(
              parsed.timeFrame
                .split(',')
                .map((s: string) => normalizeTimeFrameToken(s))
                .filter((tf: string) => Boolean(tf) && validTimeValues.has(tf))
            );
          }
        } catch (e) {
          console.error('AsyncStorage error:', e);
        }
      }
    }).finally(() => {
      setIsLoading(false);
    });
  }, [upcomingDateOptions]);

  // Update tab if param changes
  useEffect(() => {
    if (params.tab) {
      setActiveTab(normalizeTabParam(params.tab));
    }
  }, [params.tab]);

  const handleStartSearch = async () => {
    const posParam = selectedPositions.length > 0 ? selectedPositions.join(',') : undefined;
    const diffParam = selectedDifficulties.length > 0 ? selectedDifficulties.join(',') : undefined;

    if (remember) {
      AsyncStorage.setItem(SEARCH_PREFS_KEY, JSON.stringify({
        city: selectedCity,
        district: selectedDistrict,
        selectedPositions,
        pos: posParam,
        minRating,
        maxRating,
        level: minRating > 0 ? `${minRating.toFixed(1)}+` : undefined,
        selectedDifficulties,
        difficulty: diffParam,
        timeFrames: selectedTimeFrames,
        timeFrame: selectedTimeFrames.join(','),
      })).catch((e) => { console.error('AsyncStorage error:', e); });
    }

    router.push({
      pathname: '/results',
      params: { 
        tab: activeTab, 
        pos: posParam, 
        difficulty: activeTab === 'opponent' ? diffParam : undefined, 
        level: minRating > 0 ? `${minRating.toFixed(1)}+` : undefined, 
        minRating: minRating > 0 ? minRating.toString() : undefined,
        maxRating: maxRating < 10 ? maxRating.toString() : undefined,
        city: selectedCity, 
        district: selectedDistrict,
        arena: selectedPitch,
        timeFrame: selectedTimeFrames.length > 0 ? selectedTimeFrames.join(',') : 'all',
        mode: activeTab === 'match' && selectedMode !== 'all' ? selectedMode : undefined,
        reservationStatus: (activeTab === 'match' || activeTab === 'opponent') && reservationStatus !== 'all' ? reservationStatus : undefined,
        playerStatus: activeTab === 'player' ? playerStatus : undefined,
      }
    });
  };

  const posBtnStyle = (active: boolean) => ([
    styles.posBtn,
    { borderColor: active ? theme.primary : theme.borderSubtle, backgroundColor: active ? `${theme.primary}15` : theme.surfaceContainerHighest }
  ]);

  const levelBtnStyle = (active: boolean) => ([
    styles.levelBtn,
    { borderColor: active ? theme.primary : theme.borderSubtle, backgroundColor: active ? `${theme.primary}15` : theme.surfaceContainerHighest }
  ]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <PitchReviewModal 
        pitchName={selectedPitch === 'all' ? (cityPitches[0]?.name || 'Beşiktaş Arena') : selectedPitch} 
        visible={pitchReviewVisible} 
        onClose={() => setPitchReviewVisible(false)} 
      />
      {/* Header */}
      <View style={styles.header}>
        <MaterialIcons name="search" size={24} color={theme.primary} />
        <Text style={styles.headerTitle}>{t('search.headerTitle')}</Text>
        <TouchableOpacity 
          onPress={() => {
            setSelectedCity('İstanbul');
            setSelectedDistrict('all');
            setSelectedPitch('all');
            setSelectedPositions(['KL']);
            setMinRating(0);
            setMaxRating(10);
            setSelectedDifficulties([]);
            setSelectedTimeFrames([]);
            setSelectedMode('all');
            setReservationStatus('all');
            setPlayerStatus('looking');
            appAlert.alert(t('search.filtersResetTitle'), t('search.filtersResetMsg'));
          }} 
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityLabel={t('search.resetFiltersA11y')} 
          accessibilityRole="button"
        >
          <MaterialIcons name="restart-alt" size={24} color={theme.textMuted} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Segmented Control */}
        <View style={styles.segmentContainer}>
          {(['match', 'player', 'opponent'] as Tab[]).map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.segmentBtn, activeTab === tab && styles.segmentBtnActive]}
              onPress={() => setActiveTab(tab)}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === tab }}
            >
              <Text style={[styles.segmentText, activeTab === tab && styles.segmentTextActive]}>
                {t(`search.tab.${tab}`)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Location Filters - Compact Layout */}
        <View style={styles.sectionBox}>
          <Text style={styles.sectionTitle}>{t('search.locationFilters')}</Text>
          <View style={styles.locationRow}>
            <TouchableOpacity 
              style={[styles.dropdownBtn, { flex: 1 }]} 
              onPress={() => setCityModalVisible(true)} 
              accessibilityLabel={t('search.selectCityA11y')} 
              accessibilityRole="button"
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.dropdownLabel}>{t('search.city')}</Text>
                <Text style={styles.dropdownValue} numberOfLines={1}>{selectedCity}</Text>
              </View>
              <MaterialIcons name="expand-more" size={20} color={theme.primary} />
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.dropdownBtn, { flex: 1 }]} 
              onPress={() => setDistrictModalVisible(true)} 
              accessibilityLabel={t('search.selectDistrictA11y')} 
              accessibilityRole="button"
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.dropdownLabel}>{t('search.district')}</Text>
                <Text style={styles.dropdownValue} numberOfLines={1}>{displayDistrict(selectedDistrict)}</Text>
              </View>
              <MaterialIcons name="expand-more" size={20} color={theme.primary} />
            </TouchableOpacity>
          </View>

          {/* Saha Seçici */}
          <TouchableOpacity 
            style={styles.dropdownBtn} 
            onPress={() => setPitchModalVisible(true)} 
            accessibilityLabel={t('search.selectPitchA11y')} 
            accessibilityRole="button"
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.dropdownLabel}>{t('search.pitchLabel')}</Text>
              <Text style={styles.dropdownValue} numberOfLines={1}>
                {selectedPitch === 'all' ? t('common.allPitches') : selectedPitch}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {selectedPitch !== 'all' && (
                <TouchableOpacity 
                  onPress={(e) => {
                    e.stopPropagation();
                    setPitchReviewVisible(true);
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialIcons name="rate-review" size={18} color={theme.primary} />
                </TouchableOpacity>
              )}
              <MaterialIcons name="expand-more" size={20} color={theme.primary} />
            </View>
          </TouchableOpacity>
        </View>

        {/* Tab-specific content */}
        {isLoading ? (
          <View style={{ gap: 40, paddingBottom: 20 }}>
            <View style={{ gap: 16 }}>
              <Skeleton width={150} height={16} />
              <View style={styles.posGrid}>
                {[1, 2, 3, 4].map(i => <Skeleton key={i} style={styles.posBtn} borderRadius={12} />)}
              </View>
            </View>
          </View>
        ) : (
          <>
            {/* Position filter for Match & Player tabs (Çoklu Seçim) */}
            {(activeTab === 'match' || activeTab === 'player') && (
              <View style={styles.sectionBox}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                  <Text style={styles.sectionTitle}>{t('search.positionNeed')}</Text>
                  <Text style={{ fontFamily: Fonts.body, fontSize: 11, color: theme.primary }}>
                    {t('search.multiSelectHint')}
                  </Text>
                </View>
                <View style={styles.posGrid}>
                  {[
                    { code: 'KL', shortKey: 'position.gkShort' as const, labelKey: 'position.gk' as const },
                    { code: 'DF', shortKey: 'position.dfShort' as const, labelKey: 'position.df' as const },
                    { code: 'OS', shortKey: 'position.mfShort' as const, labelKey: 'position.mf' as const },
                    { code: 'FV', shortKey: 'position.fwShort' as const, labelKey: 'position.fw' as const },
                  ].map((item) => {
                    const active = selectedPositions.includes(item.code);
                    return (
                      <TouchableOpacity
                        key={item.code}
                        style={posBtnStyle(active)}
                        onPress={() => togglePosition(item.code)}
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                      >
                        <Text style={[styles.posIconText, active && styles.posIconTextActive]}>{t(item.shortKey)}</Text>
                        <Text style={[styles.posLabelText, active && styles.posLabelTextActive]}>{t(item.labelKey)}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Maç Formatı Filtresi (Sadece Maç Sekmesi) */}
            {activeTab === 'match' && (
              <View style={styles.sectionBox}>
                <Text style={styles.sectionTitle}>{t('search.matchFormat')}</Text>
                <View style={styles.levelGrid}>
                  {['all', '6v6', '7v7', '8v8'].map((m) => {
                    const active = selectedMode === m;
                    return (
                      <TouchableOpacity
                        key={m}
                        style={levelBtnStyle(active)}
                        onPress={() => setSelectedMode(m)}
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                      >
                        <Text style={[styles.levelText, active && styles.levelTextActive]}>
                          {m === 'all' ? t('common.all') : m}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 1. Tarih / Zaman Filtresi (Maç, Oyuncu ve Rakip - TÜMÜ) */}
            <View style={styles.sectionBox}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                <Text style={styles.sectionTitle}>
                  {activeTab === 'match'
                    ? t('search.timeMatch')
                    : activeTab === 'player'
                      ? t('search.timePlayer')
                      : t('search.timeOpponent')}
                </Text>
                {selectedTimeFrames.length > 0 && (
                  <TouchableOpacity onPress={() => setSelectedTimeFrames([])}>
                    <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 11, color: theme.primary }}>
                      {t('search.clear')}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.levelGrid}>
                {(['all', 'today', 'tomorrow'] as const).map((tf) => {
                  const active = tf === 'all' ? selectedTimeFrames.length === 0 : selectedTimeFrames.includes(tf);
                  const tfLabel = tf === 'all' ? t('common.all') : tf === 'today' ? t('common.today') : t('common.tomorrow');
                  return (
                    <TouchableOpacity
                      key={tf}
                      style={levelBtnStyle(active)}
                      onPress={() => toggleTimeFrame(tf)}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={[styles.levelText, active && styles.levelTextActive]}>{tfLabel}</Text>
                    </TouchableOpacity>
                  );
                })}

                {/* 4. Buton: Tarih Seçici */}
                {(() => {
                  const customDates = selectedTimeFrames.filter(tf => tf !== 'today' && tf !== 'tomorrow');
                  const isCustomDate = customDates.length > 0;
                  const label = customDates.length === 1 
                    ? toLocaleUpper(customDates[0] === 'weekend' ? t('common.thisWeekend') : formatMatchDateDisplay(customDates[0]))
                    : customDates.length > 1 
                      ? t('search.datesSelectedCount', { count: customDates.length }) 
                      : t('search.selectDate');
                  return (
                    <TouchableOpacity
                      style={[
                        levelBtnStyle(isCustomDate),
                        { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }
                      ]}
                      onPress={() => setDateModalVisible(true)}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isCustomDate }}
                    >
                      <MaterialIcons 
                        name="calendar-today" 
                        size={14} 
                        color={isCustomDate ? theme.primary : theme.textMuted} 
                      />
                      <Text 
                        style={[
                          styles.levelText, 
                          isCustomDate && styles.levelTextActive,
                          { fontSize: isCustomDate ? 11 : 13 }
                        ]}
                        numberOfLines={1}
                      >
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })()}
              </View>
            </View>

            {/* 2. Rezervasyon Durumu Filtresi (Maç & Rakip) */}
            {(activeTab === 'match' || activeTab === 'opponent') && (
              <View style={styles.sectionBox}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                  <Text style={styles.sectionTitle}>{t('search.reservationStatus')}</Text>
                  <Text style={{ fontFamily: Fonts.body, fontSize: 11, color: theme.textMuted }}>
                    {activeTab === 'opponent' ? t('search.reservationSubOpponent') : t('search.reservationSubMatch')}
                  </Text>
                </View>
                <View style={styles.levelGrid}>
                  {[
                    { key: 'all', label: t('search.resAll') },
                    { key: 'reserved', label: t('search.resReady') },
                    { key: 'no_reservation', label: t('search.resNeeded') },
                  ].map((item) => {
                    const active = reservationStatus === item.key;
                    return (
                      <TouchableOpacity
                        key={item.key}
                        style={[
                          styles.levelBtn,
                          { width: undefined, flex: item.key === 'all' ? 0.85 : 1.25, paddingHorizontal: 4 },
                          {
                            borderColor: active
                              ? (item.key === 'reserved' ? '#22c55e' : item.key === 'no_reservation' ? '#f59e0b' : theme.primary)
                              : theme.borderSubtle,
                            backgroundColor: active
                              ? (item.key === 'reserved' ? 'rgba(34,197,94,0.15)' : item.key === 'no_reservation' ? 'rgba(245,158,11,0.15)' : `${theme.primary}15`)
                              : theme.surfaceContainerHighest
                          }
                        ]}
                        onPress={() => setReservationStatus(item.key as any)}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.levelText,
                            { fontSize: 11 },
                            active && {
                              color: item.key === 'reserved' ? '#22c55e' : item.key === 'no_reservation' ? '#f59e0b' : theme.primary,
                              fontFamily: Fonts.headlineBold
                            }
                          ]}
                          numberOfLines={1}
                        >
                          {item.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 3. Oyuncu Durumu Filtresi (Oyuncu Sekmesi) */}
            {activeTab === 'player' && (
              <View style={styles.sectionBox}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                  <Text style={styles.sectionTitle}>{t('search.playerStatus')}</Text>
                  <Text style={{ fontFamily: Fonts.body, fontSize: 11, color: theme.textMuted }}>
                    {playerStatus === 'looking' ? t('search.playerStatusLookingSub') : t('search.playerStatusAllSub')}
                  </Text>
                </View>
                <View style={styles.levelGrid}>
                  {[
                    { key: 'looking', label: t('search.playerStatusLooking') },
                    { key: 'all', label: t('search.playerStatusAll') },
                  ].map((item) => {
                    const active = playerStatus === item.key;
                    return (
                      <TouchableOpacity
                        key={item.key}
                        style={[
                          styles.levelBtn,
                          {
                            borderColor: active ? (item.key === 'looking' ? '#22c55e' : theme.primary) : theme.borderSubtle,
                            backgroundColor: active ? (item.key === 'looking' ? 'rgba(34,197,94,0.15)' : `${theme.primary}15`) : theme.surfaceContainerHighest
                          }
                        ]}
                        onPress={() => setPlayerStatus(item.key as any)}
                        activeOpacity={0.8}
                      >
                        <Text style={[
                          styles.levelText, 
                          active && { color: item.key === 'looking' ? '#22c55e' : theme.primary, fontFamily: Fonts.headlineBold }
                        ]}>
                          {item.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Level filter for Oyuncu tab (Tek Çubukta Çift Toplu Aralık Kaydırıcı) */}
            {activeTab === 'player' && (
              <View style={styles.sectionBox}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>{t('search.ratingRangeTitle')}</Text>
                  <View style={styles.ratingBadge}>
                    <Text style={styles.ratingBadgeText}>
                      {minRating === 0 && maxRating === 10
                        ? t('search.allRatingsLabel')
                        : t('search.ratingRangeLabel', { min: minRating.toFixed(1), max: maxRating.toFixed(1) })}
                    </Text>
                  </View>
                </View>

                {/* 1. Hızlı Puan Aralıkları */}
                <View style={[styles.levelGrid, { marginBottom: 12 }]}>
                  {[
                    { key: 'all', label: t('search.ratingPresetAll'), min: 0, max: 10 },
                    { key: '4-6', label: '4.0 - 6.0', min: 4.0, max: 6.0 },
                    { key: '5-9', label: '5.0 - 9.0', min: 5.0, max: 9.0 },
                    { key: '7-10', label: '7.0 - 10.0', min: 7.0, max: 10.0 },
                  ].map((preset) => {
                    const isActive = activeRatingPreset === preset.key;
                    return (
                      <TouchableOpacity
                        key={preset.key}
                        style={[
                          styles.levelBtn,
                          isActive && { borderColor: theme.primary, backgroundColor: `${theme.primary}20` }
                        ]}
                        onPress={() => {
                          setMinRating(preset.min);
                          setMaxRating(preset.max);
                        }}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.levelText, isActive && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                          {preset.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* 2. Tek Çubukta Çift Toplu Aralık Kaydırıcı (Dual Thumb Range Slider) */}
                <DualThumbRangeSlider
                  min={0}
                  max={10}
                  step={0.5}
                  minGap={0.5}
                  minValue={minRating}
                  maxValue={maxRating}
                  onChange={(newMin, newMax) => {
                    setMinRating(newMin);
                    setMaxRating(newMax);
                  }}
                />
              </View>
            )}

            {/* Difficulty filter for Opponent tab (Çoklu Seçim - Opsiyonel / Tümü Destekli) */}
            {activeTab === 'opponent' && (
              <View style={styles.sectionBox}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                  <Text style={styles.sectionTitle}>{t('search.difficultyTitle')}</Text>
                  <TouchableOpacity onPress={() => setSelectedDifficulties([])}>
                    <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 11, color: theme.primary }}>
                      {selectedDifficulties.length === 0 ? t('search.allSelected') : t('search.allClear')}
                    </Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.levelGrid}>
                  {[
                    { value: 'all', label: t('common.all') },
                    { value: 'Eğlence', label: t('level.fun') },
                    { value: 'Düşük', label: t('search.difficultyLow') },
                    { value: 'Orta', label: t('level.intermediate') },
                    { value: 'Yüksek', label: t('search.difficultyHigh') },
                  ].map((d) => {
                    const active = d.value === 'all' ? selectedDifficulties.length === 0 : selectedDifficulties.includes(d.value);
                    return (
                      <TouchableOpacity
                        key={d.value}
                        style={[
                          levelBtnStyle(active),
                          d.value === 'all' && { width: '100%' }
                        ]}
                        onPress={() => toggleDifficulty(d.value)}
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                      >
                        <Text style={[styles.levelText, active && styles.levelTextActive]}>{d.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}
          </>
        )}

        {/* Settings Toggle */}
        <View style={styles.toggleBox}>
          <View>
            <Text style={styles.toggleTitle}>{t('search.saveSettings')}</Text>
            <Text style={styles.toggleSub}>{t('search.rememberMe')}</Text>
          </View>
          <Switch 
            value={remember}
            onValueChange={setRemember}
            trackColor={{ false: theme.surfaceContainerHighest, true: theme.primary }}
            thumbColor={remember ? theme.text : theme.textMuted}
          />
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* City Modal with backdrop tap dismissal */}
      {cityModalVisible && (
        <TouchableOpacity 
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setCityModalVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.modalContent}>
            <Text style={styles.modalTitle}>{t('search.selectCityModalTitle')}</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {CITIES_LIST.map((city) => (
                <TouchableOpacity 
                  key={city}
                  style={styles.modalItem}
                  onPress={() => {
                    setSelectedCity(city);
                    setSelectedDistrict('all');
                    setSelectedPitch('all');
                    setCityModalVisible(false);
                  }}
                >
                  <Text style={[styles.modalItemText, selectedCity === city && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>{city}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity 
              style={styles.modalCloseBtn}
              onPress={() => setCityModalVisible(false)}
            >
              <Text style={styles.modalCloseText}>{t('search.closeBtn')}</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      )}

      {/* District Modal with backdrop tap dismissal */}
      {districtModalVisible && (
        <TouchableOpacity 
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setDistrictModalVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {t('search.selectDistrictModalTitle', { city: toLocaleUpper(selectedCity) })}
            </Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {availableDistricts.map((dist) => (
                <TouchableOpacity 
                  key={dist}
                  style={styles.modalItem}
                  onPress={() => {
                    setSelectedDistrict(dist);
                    setDistrictModalVisible(false);
                  }}
                >
                  <Text style={[styles.modalItemText, selectedDistrict === dist && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                    {displayDistrict(dist)}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity 
              style={styles.modalCloseBtn}
              onPress={() => setDistrictModalVisible(false)}
            >
              <Text style={styles.modalCloseText}>{t('search.closeBtn')}</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      )}

      {/* Pitch Modal with backdrop tap dismissal */}
      {pitchModalVisible && (
        <TouchableOpacity 
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setPitchModalVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {t('search.selectPitchModalTitle', { city: toLocaleUpper(selectedCity) })}
            </Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              <TouchableOpacity 
                style={styles.modalItem}
                onPress={() => {
                  setSelectedPitch('all');
                  setPitchModalVisible(false);
                }}
              >
                <Text style={[styles.modalItemText, selectedPitch === 'all' && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                  {t('search.allPitchesOption')}
                </Text>
              </TouchableOpacity>
              {cityPitches.map((pitch) => (
                <TouchableOpacity 
                  key={pitch.id}
                  style={styles.modalItem}
                  onPress={() => {
                    setSelectedPitch(pitch.name);
                    setSelectedDistrict(pitch.district);
                    setPitchModalVisible(false);
                  }}
                >
                  <View>
                    <Text style={[styles.modalItemText, selectedPitch === pitch.name && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                      {pitch.name}
                    </Text>
                    <Text style={{ fontFamily: Fonts.body, fontSize: 11, color: theme.textMuted }}>
                      {pitch.district} • ★ {pitch.rating}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity 
              style={styles.modalCloseBtn}
              onPress={() => setPitchModalVisible(false)}
            >
              <Text style={styles.modalCloseText}>{t('search.closeBtn')}</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      )}

      {/* Date Picker Modal with backdrop tap dismissal */}
      {dateModalVisible && (
        <TouchableOpacity 
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setDateModalVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={[styles.modalContent, { maxHeight: 500, paddingBottom: 16 }]}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalTitle}>{t('search.selectDateModalTitle')}</Text>
                <Text style={styles.modalSubtitle}>
                  {t('search.selectDateModalSub')}
                </Text>
              </View>
              <TouchableOpacity 
                onPress={() => setDateModalVisible(false)} 
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessibilityLabel={t('common.close')}
              >
                <MaterialIcons name="close" size={22} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Quick Option: Weekend */}
            <TouchableOpacity 
              style={[
                styles.modalQuickOption,
                selectedTimeFrames.includes('weekend') && { borderColor: theme.primary, backgroundColor: `${theme.primary}18` }
              ]}
              onPress={() => toggleTimeFrame('weekend')}
              activeOpacity={0.8}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[styles.modalDateIconBox, selectedTimeFrames.includes('weekend') && { backgroundColor: `${theme.primary}33` }]}>
                  <MaterialIcons name="weekend" size={18} color={selectedTimeFrames.includes('weekend') ? theme.primary : theme.textMuted} />
                </View>
                <View>
                  <Text style={[styles.modalItemText, selectedTimeFrames.includes('weekend') && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                    {t('common.thisWeekend')}
                  </Text>
                  <Text style={{ fontFamily: Fonts.body, fontSize: 10, color: theme.textMuted }}>
                    {t('search.weekendFilterSub')}
                  </Text>
                </View>
              </View>
              {selectedTimeFrames.includes('weekend') && (
                <MaterialIcons name="check-box" size={22} color={theme.primary} />
              )}
            </TouchableOpacity>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 290, marginTop: 4 }}>
              {upcomingDateOptions.map((item) => {
                const isSelected = selectedTimeFrames.includes(item.value);
                return (
                  <TouchableOpacity 
                    key={item.value}
                    style={[styles.modalDateItem, isSelected && { borderColor: theme.primary, backgroundColor: `${theme.primary}12` }]}
                    onPress={() => toggleTimeFrame(item.value)}
                    activeOpacity={0.7}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View style={[styles.modalDateNumberBox, isSelected && { borderColor: theme.primary, backgroundColor: `${theme.primary}25` }]}>
                        <Text style={[styles.modalDateNumberText, isSelected && { color: theme.primary }]}>
                          {item.date.getDate()}
                        </Text>
                      </View>
                      <View>
                        <Text style={[styles.modalDateTitle, isSelected && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                          {item.fullLabel}
                        </Text>
                        {item.tag && (
                          <View style={[styles.modalTagBadge, { backgroundColor: isSelected ? `${theme.primary}30` : theme.surfaceContainerHighest }]}>
                            <Text style={[styles.modalTagText, { color: isSelected ? theme.primary : theme.textMuted }]}>
                              {item.tag}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                    <MaterialIcons 
                      name={isSelected ? "check-box" : "check-box-outline-blank"} 
                      size={22} 
                      color={isSelected ? theme.primary : theme.textMuted} 
                    />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity 
              style={[
                styles.modalCloseBtn, 
                selectedTimeFrames.length > 0 && { backgroundColor: theme.primary, borderColor: theme.primary }
              ]}
              onPress={() => setDateModalVisible(false)}
            >
              <Text style={[
                styles.modalCloseText, 
                selectedTimeFrames.length > 0 && { color: theme.background, fontFamily: Fonts.headlineBold }
              ]}>
                {selectedTimeFrames.length > 0
                  ? t('search.applyDates', { count: selectedTimeFrames.length })
                  : t('search.closeBtn')}
              </Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      )}

      {/* Primary Action Button */}
      <View style={styles.actionContainer}>
        <TouchableOpacity 
          style={[styles.actionBtn, !selectedCity && { opacity: 0.5 }]}
          disabled={!selectedCity}
          onPress={handleStartSearch}
          activeOpacity={0.9}
        >
          <Text style={styles.actionBtnText}>{t('search.startSearch')}</Text>
        </TouchableOpacity>
      </View>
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
    backgroundColor: theme.background,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle,
    zIndex: 50
  },
  headerTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 20,
    color: theme.primary,
    textTransform: 'uppercase',
    letterSpacing: -0.5
  },
  scrollContent: {
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 120
  },
  segmentContainer: {
    flexDirection: 'row',
    backgroundColor: theme.surfaceContainerHighest,
    borderRadius: 12,
    padding: 4,
    marginBottom: 16
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10
  },
  segmentBtnActive: {
    backgroundColor: theme.primary
  },
  segmentText: {
    fontFamily: Fonts.label,
    fontSize: 13,
    color: theme.textMuted,
    fontWeight: '500'
  },
  segmentTextActive: {
    color: theme.onPrimary,
    fontFamily: Fonts.headlineBold
  },
  sectionBox: {
    marginBottom: 16,
    gap: 8
  },
  locationRow: {
    flexDirection: 'row',
    gap: 8,
  },
  sectionTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.primary,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    paddingHorizontal: 4
  },
  dropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12
  },
  dropdownLabel: {
    fontFamily: Fonts.label,
    fontSize: 9,
    fontWeight: 'bold',
    color: theme.textMuted,
    textTransform: 'uppercase',
    letterSpacing: -0.5
  },
  dropdownValue: {
    fontFamily: Fonts.body,
    fontSize: 14,
    fontWeight: '600',
    color: theme.text,
    marginTop: 1
  },
  posGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between'
  },
  posBtn: {
    width: '23%',
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: 12,
    paddingVertical: 4,
  },
  posIconText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 18,
    color: theme.text,
    lineHeight: 22,
    textAlign: 'center',
    includeFontPadding: false,
  },
  posIconTextActive: {
    color: theme.primary,
  },
  posLabelText: {
    fontFamily: Fonts.body,
    fontSize: 9,
    fontWeight: 'bold',
    color: theme.textMuted,
    textTransform: 'uppercase',
    includeFontPadding: false,
    textAlign: 'center',
    marginTop: 2,
  },
  posLabelTextActive: {
    color: theme.primary,
  },
  levelGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between'
  },
  levelBtn: {
    width: '48%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    backgroundColor: theme.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    borderRadius: 12
  },
  levelText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.text,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  levelTextActive: {
    color: theme.primary
  },
  sliderContainer: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  sliderBar: {
    width: '100%',
    height: 40,
  },
  ratingBadge: {
    backgroundColor: `${theme.primary}18`,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `${theme.primary}40`,
  },
  ratingBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.primary,
  },
  sliderLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    marginTop: 4,
  },
  sliderMinMaxText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.textMuted,
  },
  sliderCurrentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  sliderCurrentText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.background,
  },
  toggleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surfaceContainer,
    padding: 16,
    borderRadius: 12,
    marginBottom: 32
  },
  toggleTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.text,
    textTransform: 'uppercase'
  },
  toggleSub: {
    fontFamily: Fonts.body,
    fontSize: 11,
    fontWeight: '500',
    color: theme.textMuted,
    marginTop: 2
  },
  actionContainer: {
    position: 'absolute',
    bottom: 16,
    left: 0,
    right: 0,
    paddingHorizontal: 16
  },
  actionBtn: {
    backgroundColor: theme.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8
  },
  actionBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 16,
    color: theme.onPrimary,
    textTransform: 'uppercase',
    letterSpacing: 1.5
  },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
    padding: 24
  },
  modalContent: {
    width: '100%',
    maxHeight: 400,
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.border
  },
  modalTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 18,
    color: theme.text,
    marginBottom: 16
  },
  modalItem: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle
  },
  modalItemText: {
    fontFamily: Fonts.body,
    fontSize: 15,
    color: theme.text
  },
  modalCloseBtn: {
    marginTop: 16,
    padding: 12,
    backgroundColor: theme.surfaceContainerHighest,
    borderRadius: 8,
    alignItems: 'center'
  },
  modalCloseText: {
    color: theme.textMuted,
    fontFamily: Fonts.headlineBold
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalSubtitle: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  modalQuickOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    backgroundColor: theme.surfaceContainerHighest,
    marginBottom: 8,
  },
  modalDateIconBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDateItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    marginBottom: 6,
    backgroundColor: theme.surface,
  },
  modalDateNumberBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    backgroundColor: theme.surfaceContainerHighest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDateNumberText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.text,
  },
  modalDateTitle: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: theme.text,
  },
  modalTagBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    marginTop: 2,
  },
  modalTagText: {
    fontFamily: Fonts.label,
    fontSize: 9,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  }
});
