import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, TextInput, ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { AppModal as Modal } from '@/components/AppModal';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/hooks/use-auth';
import { appAlert } from '@/services/appAlert';
import { PITCH_DATABASE } from '@/config/pitches';
import { useTranslation } from '@/context/LanguageContext';
import { formatMatchDateDisplay, toLocaleUpper } from '@/i18n';
import { ALL_MONTHS } from '@/services/dateUtils';

interface MatchSeekingModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const CITIES_LIST = ['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Adana', 'Kocaeli', 'Gaziantep', 'Konya', 'Eskişehir', 'Trabzon', 'Samsun'];
const DISTRICTS_MAP: Record<string, string[]> = {
  'İstanbul': ['Kadıköy', 'Beşiktaş', 'Şişli', 'Üsküdar', 'Bakırköy', 'Maltepe', 'Ataşehir'],
  'Ankara': ['Çankaya', 'Dikmen', 'Yenimahalle', 'Keçiören', 'Etimesgut', 'Mamak'],
  'İzmir': ['Karşıyaka', 'Bornova', 'Konak', 'Alsancak', 'Buca'],
  'Bursa': ['Nilüfer', 'Osmangazi', 'Yıldırım'],
  'Antalya': ['Muratpaşa', 'Konyaaltı', 'Kepez'],
  'Trabzon': ['Ortahisar', 'Akçaabat', 'Yomra'],
  'Samsun': ['Atakum', 'İlkadım', 'Canik'],
};

const TURKISH_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const ENGLISH_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TURKISH_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const ENGLISH_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const ALL_DISTRICTS_SENTINEL = 'Tüm İlçeler';
const ALL_PITCHES_SENTINEL = 'Tüm Sahalar';

const isTodayToken = (val: string) => {
  const low = val.trim().toLocaleLowerCase('tr-TR');
  return low === 'bugün' || low === 'bugun' || low === 'today' || low.startsWith('bugün') || low.startsWith('today');
};

const isTomorrowToken = (val: string) => {
  const low = val.trim().toLocaleLowerCase('tr-TR');
  return low === 'yarın' || low === 'yarin' || low === 'tomorrow' || low.startsWith('yarın') || low.startsWith('tomorrow');
};

const normalizeCityName = (cityStr?: string): string => {
  if (!cityStr) return 'İstanbul';
  const low = cityStr.toLocaleLowerCase('tr-TR').replace(/\u0307/g, '').trim();
  const matched = CITIES_LIST.find(c => c.toLocaleLowerCase('tr-TR').replace(/\u0307/g, '') === low);
  return matched || cityStr.trim();
};

export const MatchSeekingModal: React.FC<MatchSeekingModalProps> = ({
  visible,
  onClose,
  onSuccess,
}) => {
  const { theme } = useTheme();
  const { t, language } = useTranslation();
  const styles = useStyles(theme);
  const { user, saveUser } = useAuth();

  const [selectedDates, setSelectedDates] = useState<string[]>(() => [t('common.today')]);
  const [selectedCity, setSelectedCity] = useState(normalizeCityName(user?.city));
  const [selectedDistrict, setSelectedDistrict] = useState(user?.preferredDistrict || ALL_DISTRICTS_SENTINEL);
  const [selectedPitch, setSelectedPitch] = useState(ALL_PITCHES_SENTINEL);
  const [note, setNote] = useState(user?.availableNote || '');
  const [loading, setLoading] = useState(false);

  const [dateModalVisible, setDateModalVisible] = useState(false);
  const [cityModalVisible, setCityModalVisible] = useState(false);
  const [districtModalVisible, setDistrictModalVisible] = useState(false);
  const [pitchModalVisible, setPitchModalVisible] = useState(false);

  const now = new Date();
  const dayNames = language === 'tr' ? TURKISH_DAYS : ENGLISH_DAYS;
  const monthNames = language === 'tr' ? TURKISH_MONTHS : ENGLISH_MONTHS;
  const todayName = dayNames[now.getDay()];
  const tomorrow = new Date();
  tomorrow.setDate(now.getDate() + 1);
  const tomorrowName = dayNames[tomorrow.getDay()];

  const quickDateOptions = useMemo(() => [
    { key: t('common.today'), matcher: isTodayToken, label: t('matchSeeking.todayLabel', { day: todayName }) },
    { key: t('common.tomorrow'), matcher: isTomorrowToken, label: t('matchSeeking.tomorrowLabel', { day: tomorrowName }) },
  ], [t, todayName, tomorrowName]);

  const upcomingDaysList = useMemo(() => {
    const list: string[] = [];
    const base = new Date();
    for (let i = 2; i <= 21; i++) {
      const d = new Date();
      d.setDate(base.getDate() + i);
      const dayName = dayNames[d.getDay()];
      const monthName = monthNames[d.getMonth()];
      const dateNum = d.getDate();
      list.push(`${dateNum} ${monthName} ${dayName}`);
    }
    return list;
  }, [dayNames, monthNames]);

  useEffect(() => {
    if (visible && user) {
      const parsedDates = user.availableDate
        ? user.availableDate
            .split(',')
            .map((d: string) => d.trim())
            .filter((d: string) => d.length > 0 && d !== 'Hafta Sonu' && d !== 'Bu Hafta' && d !== 'Weekend' && d !== 'This Weekend')
            .map((d: string) => {
              if (isTodayToken(d)) return t('common.today');
              if (isTomorrowToken(d)) return t('common.tomorrow');
              return formatMatchDateDisplay(d);
            })
        : [t('common.today')];
      setSelectedDates(parsedDates.length > 0 ? parsedDates : [t('common.today')]);
      setSelectedCity(normalizeCityName(user.city));
      setSelectedDistrict(user.preferredDistrict || ALL_DISTRICTS_SENTINEL);
      setSelectedPitch((user as any).preferredPitch || ALL_PITCHES_SENTINEL);
      setNote(user.availableNote || '');
    }
  }, [visible, user, t]);

  const toggleDate = (dateVal: string) => {
    const match = selectedDates.find(d => {
      if (isTodayToken(dateVal) && isTodayToken(d)) return true;
      if (isTomorrowToken(dateVal) && isTomorrowToken(d)) return true;
      return d === dateVal || d.startsWith(dateVal);
    });
    if (match) {
      if (selectedDates.length <= 1) {
        appAlert.alert(t('common.warning'), t('matchSeeking.minOneDateMsg'));
        return;
      }
      setSelectedDates(selectedDates.filter(d => d !== match));
    } else {
      setSelectedDates([...selectedDates, dateVal]);
    }
  };

  const calculateAvailableUntil = (dates: string[]): number => {
    let maxTs = 0;
    const current = new Date();
    
    dates.forEach(d => {
      if (isTodayToken(d)) {
        const endOfToday = new Date(current);
        endOfToday.setHours(23, 59, 59, 999);
        maxTs = Math.max(maxTs, endOfToday.getTime());
      } else if (isTomorrowToken(d)) {
        const endOfTomorrow = new Date(current);
        endOfTomorrow.setDate(current.getDate() + 1);
        endOfTomorrow.setHours(23, 59, 59, 999);
        maxTs = Math.max(maxTs, endOfTomorrow.getTime());
      } else {
        const match = d.match(/(\d{1,2})\s+([A-Za-zÇĞİÖŞÜçğıöşü]+)/);
        if (match) {
          const dayNum = parseInt(match[1], 10);
          const monthName = match[2].toLocaleLowerCase('tr-TR').replace(/\u0307/g, '');
          const monthIdx = ALL_MONTHS[monthName] ?? -1;
          if (monthIdx !== -1) {
            const target = new Date(current.getFullYear(), monthIdx, dayNum, 23, 59, 59, 999);
            if (target.getTime() < current.getTime()) {
              target.setFullYear(target.getFullYear() + 1);
            }
            maxTs = Math.max(maxTs, target.getTime());
          }
        }
      }
    });

    return maxTs > 0 ? maxTs : (Date.now() + 24 * 60 * 60 * 1000);
  };

  const availableDistricts = [ALL_DISTRICTS_SENTINEL, ...(DISTRICTS_MAP[selectedCity] || [t('common.defaultDistrict')])];
  const cityPitches = PITCH_DATABASE.filter(
    p => p.city.toLocaleLowerCase('tr-TR').replace(/\u0307/g, '') === selectedCity.toLocaleLowerCase('tr-TR').replace(/\u0307/g, '')
  );

  const handleActivate = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const finalDistrict = selectedDistrict === ALL_DISTRICTS_SENTINEL ? '' : selectedDistrict;
      const finalPitch = selectedPitch === ALL_PITCHES_SENTINEL ? '' : selectedPitch;
      const finalDatesStr = selectedDates.length > 0 ? selectedDates.join(', ') : t('common.today');
      const availableUntil = calculateAvailableUntil(selectedDates);

      await saveUser({
        isLookingForMatch: true,
        availableDate: finalDatesStr,
        availableUntil,
        availableDateUpdatedAt: Date.now(),
        city: selectedCity,
        preferredDistrict: finalDistrict,
        preferredPitch: finalPitch,
        availableNote: note.trim(),
      } as any);

      const locStr = `${selectedCity}${finalDistrict ? ` - ${finalDistrict}` : ''}`;
      appAlert.alert(
        t('matchSeeking.activatedTitle'),
        t('matchSeeking.activatedMsg', { dates: finalDatesStr, location: locStr })
      );
      if (onSuccess) onSuccess();
      onClose();
    } catch (e) {
      console.error('Maç arama durumu güncelleme hatası:', e);
      appAlert.alert(t('common.error'), t('matchSeeking.updateErrorMsg'));
    } finally {
      setLoading(false);
    }
  };

  const handleDeactivate = async () => {
    if (!user) return;
    setLoading(true);
    try {
      await saveUser({
        isLookingForMatch: false,
      } as any);

      appAlert.alert(t('matchSeeking.deactivatedTitle'), t('matchSeeking.deactivatedMsg'));
      if (onSuccess) onSuccess();
      onClose();
    } catch (e) {
      console.error('Maç arama durumu kapatma hatası:', e);
      appAlert.alert(t('common.error'), t('matchSeeking.updateErrorMsg'));
    } finally {
      setLoading(false);
    }
  };

  const isCurrentlyActive = Boolean(user?.isLookingForMatch);
  const displayDistrict = selectedDistrict === ALL_DISTRICTS_SENTINEL ? t('common.allDistricts') : selectedDistrict;
  const displayPitch = selectedPitch === ALL_PITCHES_SENTINEL ? t('common.allPitches') : selectedPitch;

  return (
    <Modal visible={visible} transparent animationType="slide" onClose={onClose} onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <View style={styles.overlay}>
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <View style={styles.headerIconWrap}>
                <MaterialIcons name="radar" size={22} color="#22c55e" />
              </View>
              <View>
                <Text style={styles.headerTitle}>{t('matchSeeking.headerTitle')}</Text>
                <Text style={styles.headerSub}>{t('matchSeeking.headerSub')}</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} accessibilityLabel={t('common.close')}>
              <MaterialIcons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollView} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {/* Status Card */}
            <View style={[styles.statusCard, isCurrentlyActive ? styles.statusCardActive : styles.statusCardInactive]}>
              <MaterialIcons
                name={isCurrentlyActive ? 'wifi-tethering' : 'portable-wifi-off'}
                size={24}
                color={isCurrentlyActive ? '#22c55e' : theme.textMuted}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.statusCardTitle, isCurrentlyActive && { color: '#22c55e' }]}>
                  {isCurrentlyActive ? t('matchSeeking.statusOnTitle') : t('matchSeeking.statusOffTitle')}
                </Text>
                <Text style={styles.statusCardDesc}>
                  {isCurrentlyActive
                    ? t('matchSeeking.statusOnDesc')
                    : t('matchSeeking.statusOffDesc')}
                </Text>
              </View>
            </View>

            {/* Tarih Seçimi (Çoklu Gün Seçimi) */}
            <View style={styles.section}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.sectionLabel}>{t('matchSeeking.daysQuestion')}</Text>
                <Text style={{ fontFamily: Fonts.body, fontSize: 11, color: theme.primary, fontWeight: 'bold' }}>
                  {t('matchSeeking.daysSelectedCount', { count: selectedDates.length })}
                </Text>
              </View>

              <View style={styles.chipsRow}>
                {quickDateOptions.map((opt) => {
                  const isSelected = selectedDates.some(d => opt.matcher(d));
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      style={[styles.dateChip, isSelected && styles.dateChipActive]}
                      onPress={() => toggleDate(opt.key)}
                      activeOpacity={0.8}
                    >
                      <MaterialIcons 
                        name={isSelected ? "check" : "add"} 
                        size={14} 
                        color={isSelected ? theme.onPrimary : theme.textMuted} 
                      />
                      <Text style={[styles.dateChipText, isSelected && styles.dateChipTextActive]}>{opt.label}</Text>
                    </TouchableOpacity>
                  );
                })}

                {/* Display any other selected custom dates */}
                {selectedDates.filter(d => !isTodayToken(d) && !isTomorrowToken(d)).map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[styles.dateChip, styles.dateChipActive]}
                    onPress={() => toggleDate(d)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.dateChipText, styles.dateChipTextActive]}>{formatMatchDateDisplay(d)}</Text>
                    <MaterialIcons name="close" size={13} color={theme.onPrimary} style={{ marginLeft: 2 }} />
                  </TouchableOpacity>
                ))}

                {/* Button to open multi-date selector modal */}
                <TouchableOpacity
                  style={styles.datePickerBtn}
                  onPress={() => setDateModalVisible(true)}
                  activeOpacity={0.8}
                >
                  <MaterialIcons name="calendar-today" size={13} color={theme.primary} />
                  <Text style={styles.datePickerBtnText}>{t('matchSeeking.pickDateBtn')}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Konum & Tesis Filtreleri */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>{t('matchSeeking.locationSectionLabel')}</Text>

              {/* 1. İl / Şehir (ZORUNLU) */}
              <TouchableOpacity 
                style={styles.pickerSelector} 
                onPress={() => setCityModalVisible(true)}
                activeOpacity={0.8}
              >
                <View style={styles.pickerLeft}>
                  <MaterialIcons name="location-city" size={20} color={theme.primary} />
                  <View>
                    <Text style={styles.pickerFieldLabel}>{t('matchSeeking.cityLabel')} <Text style={{ color: theme.primary }}>{t('matchSeeking.requiredTag')}</Text></Text>
                    <Text style={styles.pickerFieldValue}>{selectedCity}</Text>
                  </View>
                </View>
                <MaterialIcons name="keyboard-arrow-down" size={22} color={theme.textMuted} />
              </TouchableOpacity>

              {/* 2. İlçe (İSTEĞE BAĞLI) */}
              <TouchableOpacity 
                style={styles.pickerSelector} 
                onPress={() => setDistrictModalVisible(true)}
                activeOpacity={0.8}
              >
                <View style={styles.pickerLeft}>
                  <MaterialIcons name="place" size={20} color={theme.secondary} />
                  <View>
                    <Text style={styles.pickerFieldLabel}>{t('matchSeeking.districtLabel')}</Text>
                    <Text style={styles.pickerFieldValue}>{displayDistrict}</Text>
                  </View>
                </View>
                <MaterialIcons name="keyboard-arrow-down" size={22} color={theme.textMuted} />
              </TouchableOpacity>

              {/* 3. Tesis / Halısaha (İSTEĞE BAĞLI) */}
              <TouchableOpacity 
                style={styles.pickerSelector} 
                onPress={() => setPitchModalVisible(true)}
                activeOpacity={0.8}
              >
                <View style={styles.pickerLeft}>
                  <MaterialIcons name="sports-soccer" size={20} color="#f59e0b" />
                  <View>
                    <Text style={styles.pickerFieldLabel}>{t('matchSeeking.pitchLabel')}</Text>
                    <Text style={styles.pickerFieldValue} numberOfLines={1}>{displayPitch}</Text>
                  </View>
                </View>
                <MaterialIcons name="keyboard-arrow-down" size={22} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            {/* İsteğe Bağlı Not */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>{t('matchSeeking.noteLabel')}</Text>
              <View style={styles.inputWrap}>
                <MaterialIcons name="chat-bubble-outline" size={18} color={theme.textMuted} />
                <TextInput
                  style={styles.textInput}
                  value={note}
                  onChangeText={setNote}
                  placeholder={t('matchSeeking.notePlaceholder')}
                  placeholderTextColor="#adaaaa"
                  maxLength={70}
                />
              </View>
            </View>

            {/* Buttons */}
            <View style={styles.actionsRow}>
              {isCurrentlyActive && (
                <TouchableOpacity
                  style={[styles.deactivateBtn, loading && { opacity: 0.6 }]}
                  onPress={handleDeactivate}
                  disabled={loading}
                  activeOpacity={0.8}
                >
                  <MaterialIcons name="power-settings-new" size={18} color="#ef4444" />
                  <Text style={styles.deactivateBtnText}>{t('matchSeeking.turnOffBtn')}</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.activateBtn, loading && { opacity: 0.6 }, !isCurrentlyActive && { flex: 1 }]}
                onPress={handleActivate}
                disabled={loading}
                activeOpacity={0.85}
              >
                {loading ? (
                  <ActivityIndicator size="small" color={theme.onPrimary} />
                ) : (
                  <>
                    <MaterialIcons name="check-circle" size={20} color={theme.onPrimary} />
                    <Text style={styles.activateBtnText}>
                      {isCurrentlyActive ? t('matchSeeking.updateBtn') : t('matchSeeking.activateBtn')}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>

          {/* Date Modal Picker (Çoklu Gün Seçimi) */}
          {dateModalVisible && (
            <TouchableOpacity 
              style={styles.pickerModalOverlay}
              activeOpacity={1}
              onPress={() => setDateModalVisible(false)}
            >
              <TouchableOpacity activeOpacity={1} style={styles.pickerModalBox}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <Text style={styles.pickerModalHeader}>{t('matchSeeking.otherDaysTitle')}</Text>
                  <Text style={{ fontFamily: Fonts.body, fontSize: 11, color: theme.primary, fontWeight: 'bold' }}>
                    {t('matchSeeking.multiSelectHint')}
                  </Text>
                </View>
                <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 300 }}>
                  {upcomingDaysList.map((dayStr) => {
                    const isSelected = selectedDates.includes(dayStr);
                    return (
                      <TouchableOpacity
                        key={dayStr}
                        style={[styles.pickerModalItem, isSelected && styles.pickerModalItemActive]}
                        onPress={() => toggleDate(dayStr)}
                        activeOpacity={0.7}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <MaterialIcons 
                            name={isSelected ? "check-box" : "check-box-outline-blank"} 
                            size={20} 
                            color={isSelected ? theme.primary : theme.textMuted} 
                          />
                          <Text style={[styles.pickerModalItemText, isSelected && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                            {dayStr}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <TouchableOpacity 
                  style={[styles.pickerModalClose, { backgroundColor: theme.primary, marginTop: 10 }]} 
                  onPress={() => setDateModalVisible(false)}
                >
                  <Text style={[styles.pickerModalCloseText, { color: theme.onPrimary }]}>
                    {t('matchSeeking.doneCountBtn', { count: selectedDates.length })}
                  </Text>
                </TouchableOpacity>
              </TouchableOpacity>
            </TouchableOpacity>
          )}

          {/* City Modal Picker */}
          {cityModalVisible && (
            <TouchableOpacity 
              style={styles.pickerModalOverlay}
              activeOpacity={1}
              onPress={() => setCityModalVisible(false)}
            >
              <TouchableOpacity activeOpacity={1} style={styles.pickerModalBox}>
                <Text style={styles.pickerModalHeader}>{t('matchSeeking.selectCityTitle')}</Text>
                <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 300 }}>
                  {CITIES_LIST.map((city) => (
                    <TouchableOpacity
                      key={city}
                      style={[styles.pickerModalItem, selectedCity === city && styles.pickerModalItemActive]}
                      onPress={() => {
                        setSelectedCity(city);
                        setSelectedDistrict(ALL_DISTRICTS_SENTINEL);
                        setSelectedPitch(ALL_PITCHES_SENTINEL);
                        setCityModalVisible(false);
                      }}
                    >
                      <Text style={[styles.pickerModalItemText, selectedCity === city && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                        {city}
                      </Text>
                      {selectedCity === city && <MaterialIcons name="check" size={18} color={theme.primary} />}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <TouchableOpacity style={styles.pickerModalClose} onPress={() => setCityModalVisible(false)}>
                  <Text style={styles.pickerModalCloseText}>{toLocaleUpper(t('common.close'))}</Text>
                </TouchableOpacity>
              </TouchableOpacity>
            </TouchableOpacity>
          )}

          {/* District Modal Picker */}
          {districtModalVisible && (
            <TouchableOpacity 
              style={styles.pickerModalOverlay}
              activeOpacity={1}
              onPress={() => setDistrictModalVisible(false)}
            >
              <TouchableOpacity activeOpacity={1} style={styles.pickerModalBox}>
                <Text style={styles.pickerModalHeader}>{t('matchSeeking.selectDistrictTitle', { city: toLocaleUpper(selectedCity) })}</Text>
                <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 300 }}>
                  {availableDistricts.map((dist) => (
                    <TouchableOpacity
                      key={dist}
                      style={[styles.pickerModalItem, selectedDistrict === dist && styles.pickerModalItemActive]}
                      onPress={() => {
                        setSelectedDistrict(dist);
                        setDistrictModalVisible(false);
                      }}
                    >
                      <Text style={[styles.pickerModalItemText, selectedDistrict === dist && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                        {dist === ALL_DISTRICTS_SENTINEL ? t('common.allDistricts') : dist}
                      </Text>
                      {selectedDistrict === dist && <MaterialIcons name="check" size={18} color={theme.primary} />}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <TouchableOpacity style={styles.pickerModalClose} onPress={() => setDistrictModalVisible(false)}>
                  <Text style={styles.pickerModalCloseText}>{toLocaleUpper(t('common.close'))}</Text>
                </TouchableOpacity>
              </TouchableOpacity>
            </TouchableOpacity>
          )}

          {/* Pitch Modal Picker */}
          {pitchModalVisible && (
            <TouchableOpacity 
              style={styles.pickerModalOverlay}
              activeOpacity={1}
              onPress={() => setPitchModalVisible(false)}
            >
              <TouchableOpacity activeOpacity={1} style={styles.pickerModalBox}>
                <Text style={styles.pickerModalHeader}>{t('matchSeeking.selectPitchTitle', { city: toLocaleUpper(selectedCity) })}</Text>
                <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 300 }}>
                  <TouchableOpacity
                    style={[styles.pickerModalItem, selectedPitch === ALL_PITCHES_SENTINEL && styles.pickerModalItemActive]}
                    onPress={() => {
                      setSelectedPitch(ALL_PITCHES_SENTINEL);
                      setPitchModalVisible(false);
                    }}
                  >
                    <Text style={[styles.pickerModalItemText, selectedPitch === ALL_PITCHES_SENTINEL && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                      {t('matchSeeking.allPitchesUnfiltered')}
                    </Text>
                    {selectedPitch === ALL_PITCHES_SENTINEL && <MaterialIcons name="check" size={18} color={theme.primary} />}
                  </TouchableOpacity>

                  {cityPitches.map((pitch) => (
                    <TouchableOpacity
                      key={pitch.id}
                      style={[styles.pickerModalItem, selectedPitch === pitch.name && styles.pickerModalItemActive]}
                      onPress={() => {
                        setSelectedPitch(pitch.name);
                        if (pitch.district) setSelectedDistrict(pitch.district);
                        setPitchModalVisible(false);
                      }}
                    >
                      <View>
                        <Text style={[styles.pickerModalItemText, selectedPitch === pitch.name && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                          {pitch.name}
                        </Text>
                        <Text style={{ fontFamily: Fonts.body, fontSize: 11, color: theme.textMuted }}>
                          {pitch.district} • ★ {pitch.rating}
                        </Text>
                      </View>
                      {selectedPitch === pitch.name && <MaterialIcons name="check" size={18} color={theme.primary} />}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <TouchableOpacity style={styles.pickerModalClose} onPress={() => setPitchModalVisible(false)}>
                  <Text style={styles.pickerModalCloseText}>{toLocaleUpper(t('common.close'))}</Text>
                </TouchableOpacity>
              </TouchableOpacity>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  </Modal>
  );
};

const useStyles = (theme: any) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.88)',
      justifyContent: 'flex-end',
    },
    modalContent: {
      backgroundColor: theme.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      maxHeight: '90%',
      borderTopWidth: 1,
      borderColor: theme.borderSubtle,
    },
    scrollView: {
      maxHeight: '85%',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    headerIconWrap: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: 'rgba(34, 197, 94, 0.15)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      fontFamily: Fonts.headlineBold,
      fontSize: 16,
      color: theme.text,
      letterSpacing: -0.3,
    },
    headerSub: {
      fontFamily: Fonts.body,
      fontSize: 11,
      color: theme.textMuted,
      marginTop: 1,
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.surfaceContainerHighest,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: {
      padding: 20,
      gap: 16,
      paddingBottom: 34,
    },
    statusCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 12,
      borderWidth: 1.5,
    },
    statusCardActive: {
      backgroundColor: 'rgba(34, 197, 94, 0.08)',
      borderColor: '#22c55e',
    },
    statusCardInactive: {
      backgroundColor: theme.surfaceContainer,
      borderColor: theme.borderSubtle,
    },
    statusCardTitle: {
      fontFamily: Fonts.headlineBold,
      fontSize: 12,
      color: theme.textMuted,
      letterSpacing: 0.5,
    },
    statusCardDesc: {
      fontFamily: Fonts.body,
      fontSize: 11,
      color: theme.textMuted,
      marginTop: 2,
      lineHeight: 15,
    },
    section: {
      gap: 8,
    },
    sectionLabel: {
      fontFamily: Fonts.headlineBold,
      fontSize: 11,
      color: theme.primary,
      letterSpacing: 0.5,
    },
    chipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      alignItems: 'center',
    },
    dateChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: theme.surfaceContainer,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderWidth: 1,
      borderColor: theme.borderSubtle,
    },
    dateChipActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    dateChipText: {
      fontFamily: Fonts.headlineBold,
      fontSize: 12,
      color: theme.text,
    },
    dateChipTextActive: {
      color: theme.onPrimary,
      fontWeight: 'bold',
    },
    datePickerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: 'rgba(34, 197, 94, 0.1)',
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderWidth: 1,
      borderColor: '#22c55e',
      borderStyle: 'dashed',
    },
    datePickerBtnText: {
      fontFamily: Fonts.headlineBold,
      fontSize: 12,
      color: '#22c55e',
    },
    pickerSelector: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.surfaceContainer,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: theme.borderSubtle,
    },
    pickerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      flex: 1,
    },
    pickerFieldLabel: {
      fontFamily: Fonts.body,
      fontSize: 10,
      color: theme.textMuted,
      textTransform: 'uppercase',
    },
    pickerFieldValue: {
      fontFamily: Fonts.headlineBold,
      fontSize: 13,
      color: theme.text,
      marginTop: 2,
    },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.surfaceContainer,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderWidth: 1,
      borderColor: theme.borderSubtle,
    },
    textInput: {
      flex: 1,
      fontFamily: Fonts.body,
      fontSize: 13,
      color: theme.text,
    },
    actionsRow: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 6,
    },
    deactivateBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: 'rgba(239, 68, 68, 0.1)',
      borderWidth: 1,
      borderColor: '#ef4444',
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: 12,
    },
    deactivateBtnText: {
      fontFamily: Fonts.headlineBold,
      fontSize: 12,
      color: '#ef4444',
    },
    activateBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: theme.primary,
      paddingVertical: 14,
      paddingHorizontal: 20,
      borderRadius: 12,
    },
    activateBtnText: {
      fontFamily: Fonts.headlineBold,
      fontSize: 13,
      color: theme.onPrimary,
      letterSpacing: 0.3,
    },
    pickerModalOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.7)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 24,
      zIndex: 99,
    },
    pickerModalBox: {
      width: '100%',
      backgroundColor: theme.surface,
      borderRadius: 16,
      padding: 18,
      borderWidth: 1,
      borderColor: theme.border,
    },
    pickerModalHeader: {
      fontFamily: Fonts.headlineBold,
      fontSize: 13,
      color: theme.primary,
      letterSpacing: 0.5,
      marginBottom: 12,
    },
    pickerModalItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 12,
      paddingHorizontal: 10,
      borderBottomWidth: 1,
      borderBottomColor: theme.borderSubtle,
    },
    pickerModalItemActive: {
      backgroundColor: `${theme.primary}15`,
      borderRadius: 8,
    },
    pickerModalItemText: {
      fontFamily: Fonts.body,
      fontSize: 14,
      color: theme.text,
    },
    pickerModalClose: {
      marginTop: 14,
      paddingVertical: 10,
      alignItems: 'center',
      backgroundColor: theme.surfaceContainerHighest,
      borderRadius: 8,
    },
    pickerModalCloseText: {
      fontFamily: Fonts.headlineBold,
      fontSize: 12,
      color: theme.text,
    },
  });
