import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';
import { parseTargetTimestamp } from '@/services/dateUtils';
import { appAlert } from '@/services/appAlert';
import { useTranslation } from '@/context/LanguageContext';
import { formatMatchDateDisplay, getLocaleTag, toLocaleUpper, TranslationKey } from '@/i18n';

interface WeatherAlertCardProps {
  city?: string;
  district?: string;
  arena?: string;
  dateTime?: string;
  temp?: string;
  rainRisk?: number;
  condition?: string;
  isOpenField?: boolean;
}

const CITY_COORDS: Record<string, { lat: number; lon: number }> = {
  // 81 İl (Plaka sırasına göre tüm Türkiye illeri)
  'adana': { lat: 37.0000, lon: 35.3213 },
  'adıyaman': { lat: 37.7648, lon: 38.2786 },
  'afyonkarahisar': { lat: 38.7507, lon: 30.5567 },
  'afyon': { lat: 38.7507, lon: 30.5567 },
  'ağrı': { lat: 39.7191, lon: 43.0503 },
  'amasya': { lat: 40.6499, lon: 35.8353 },
  'ankara': { lat: 39.9334, lon: 32.8597 },
  'antalya': { lat: 36.8841, lon: 30.7056 },
  'artvin': { lat: 41.1828, lon: 41.8183 },
  'aydın': { lat: 37.8560, lon: 27.8416 },
  'balıkesir': { lat: 39.6484, lon: 27.8826 },
  'bilecik': { lat: 40.1451, lon: 29.9799 },
  'bingöl': { lat: 38.8855, lon: 40.4966 },
  'bitlis': { lat: 38.4006, lon: 42.1095 },
  'bolu': { lat: 40.7350, lon: 31.6061 },
  'burdur': { lat: 37.7203, lon: 30.2908 },
  'bursa': { lat: 40.1828, lon: 29.0667 },
  'çanakkale': { lat: 40.1553, lon: 26.4142 },
  'çankırı': { lat: 40.6013, lon: 33.6134 },
  'çorum': { lat: 40.5506, lon: 34.9556 },
  'denizli': { lat: 37.7765, lon: 29.0864 },
  'diyarbakır': { lat: 37.9144, lon: 40.2306 },
  'edirne': { lat: 41.6771, lon: 26.5557 },
  'elazığ': { lat: 38.6810, lon: 39.2264 },
  'erzincan': { lat: 39.7500, lon: 39.5000 },
  'erzurum': { lat: 39.9000, lon: 41.2700 },
  'eskişehir': { lat: 39.7767, lon: 30.5206 },
  'gaziantep': { lat: 37.0662, lon: 37.3833 },
  'antep': { lat: 37.0662, lon: 37.3833 },
  'giresun': { lat: 40.9128, lon: 38.3895 },
  'gümüşhane': { lat: 40.4600, lon: 39.4814 },
  'hakkari': { lat: 37.5744, lon: 43.7408 },
  'hakkâri': { lat: 37.5744, lon: 43.7408 },
  'hatay': { lat: 36.2023, lon: 36.1613 },
  'antakya': { lat: 36.2023, lon: 36.1613 },
  'ısparta': { lat: 37.7648, lon: 30.5566 },
  'mersin': { lat: 36.8121, lon: 34.6415 },
  'içel': { lat: 36.8121, lon: 34.6415 },
  'istanbul': { lat: 41.0082, lon: 28.9784 },
  'izmir': { lat: 38.4192, lon: 27.1287 },
  'kars': { lat: 40.6013, lon: 43.0975 },
  'kastamonu': { lat: 41.3887, lon: 33.7827 },
  'kayseri': { lat: 38.7312, lon: 35.4787 },
  'kırklareli': { lat: 41.7333, lon: 27.2167 },
  'kırşehir': { lat: 39.1425, lon: 34.1709 },
  'kocaeli': { lat: 40.7654, lon: 29.9408 },
  'izmit': { lat: 40.7654, lon: 29.9408 },
  'konya': { lat: 37.8667, lon: 32.4833 },
  'kütahya': { lat: 39.4167, lon: 29.9833 },
  'malatya': { lat: 38.3552, lon: 38.3095 },
  'manisa': { lat: 38.6191, lon: 27.4289 },
  'kahramanmaraş': { lat: 37.5858, lon: 36.9371 },
  'maraş': { lat: 37.5858, lon: 36.9371 },
  'mardin': { lat: 37.3212, lon: 40.7245 },
  'muğla': { lat: 37.2153, lon: 28.3636 },
  'muş': { lat: 38.7432, lon: 41.5064 },
  'nevşehir': { lat: 38.6244, lon: 34.7239 },
  'niğde': { lat: 37.9667, lon: 34.6833 },
  'ordu': { lat: 40.9839, lon: 37.8764 },
  'rize': { lat: 41.0201, lon: 40.5234 },
  'sakarya': { lat: 40.7569, lon: 30.3783 },
  'adapazarı': { lat: 40.7569, lon: 30.3783 },
  'samsun': { lat: 41.2867, lon: 36.3300 },
  'siirt': { lat: 37.9333, lon: 41.9500 },
  'sinop': { lat: 42.0231, lon: 35.1531 },
  'sivas': { lat: 39.7477, lon: 37.0179 },
  'tekirdağ': { lat: 40.9833, lon: 27.5167 },
  'tokat': { lat: 40.3167, lon: 36.5500 },
  'trabzon': { lat: 41.0027, lon: 39.7168 },
  'tunceli': { lat: 39.1079, lon: 39.5401 },
  'şanlıurfa': { lat: 37.1674, lon: 38.7955 },
  'urfa': { lat: 37.1674, lon: 38.7955 },
  'uşak': { lat: 38.6823, lon: 29.4082 },
  'van': { lat: 38.4891, lon: 43.4089 },
  'yozgat': { lat: 39.8181, lon: 34.8147 },
  'zonguldak': { lat: 41.4564, lon: 31.7987 },
  'aksaray': { lat: 38.3687, lon: 34.0370 },
  'bayburt': { lat: 40.2552, lon: 40.2249 },
  'karaman': { lat: 37.1759, lon: 33.2287 },
  'kırıkkale': { lat: 39.8468, lon: 33.5153 },
  'batman': { lat: 37.8812, lon: 41.1351 },
  'şırnak': { lat: 37.5164, lon: 42.4611 },
  'bartın': { lat: 41.6344, lon: 32.3375 },
  'ardahan': { lat: 41.1105, lon: 42.7022 },
  'ığdır': { lat: 39.9167, lon: 44.0333 },
  'yalova': { lat: 40.6500, lon: 29.2667 },
  'karabük': { lat: 41.2061, lon: 32.6204 },
  'kilis': { lat: 36.7184, lon: 37.1212 },
  'osmaniye': { lat: 37.0742, lon: 36.2478 },
  'düzce': { lat: 40.8438, lon: 31.1565 },
};

const DISTRICT_COORDS: Record<string, { lat: number; lon: number }> = {
  // Ankara
  'çankaya': { lat: 39.9045, lon: 32.8617 },
  'cankaya': { lat: 39.9045, lon: 32.8617 },
  'yenimahalle': { lat: 39.9702, lon: 32.7950 },
  'keçiören': { lat: 40.0076, lon: 32.8624 },
  'kecioren': { lat: 40.0076, lon: 32.8624 },
  'etimesgut': { lat: 39.9498, lon: 32.6756 },
  'mamak': { lat: 39.9428, lon: 32.9125 },
  'gölbaşı': { lat: 39.7915, lon: 32.8086 },
  'golbasi': { lat: 39.7915, lon: 32.8086 },
  'sincan': { lat: 39.9583, lon: 32.5772 },
  'altındağ': { lat: 39.9419, lon: 32.8543 },
  'altindag': { lat: 39.9419, lon: 32.8543 },

  // İstanbul
  'beşiktaş': { lat: 41.0422, lon: 29.0067 },
  'besiktas': { lat: 41.0422, lon: 29.0067 },
  'kadıköy': { lat: 40.9917, lon: 29.0270 },
  'kadikoy': { lat: 40.9917, lon: 29.0270 },
  'şişli': { lat: 41.0602, lon: 28.9877 },
  'sisli': { lat: 41.0602, lon: 28.9877 },
  'üsküdar': { lat: 41.0267, lon: 29.0156 },
  'uskudar': { lat: 41.0267, lon: 29.0156 },
  'bakırköy': { lat: 40.9782, lon: 28.8724 },
  'bakirkoy': { lat: 40.9782, lon: 28.8724 },
  'maltepe': { lat: 40.9250, lon: 29.1308 },
  'sarıyer': { lat: 41.1664, lon: 29.0494 },
  'sariyer': { lat: 41.1664, lon: 29.0494 },
  'ataşehir': { lat: 40.9833, lon: 29.1167 },
  'atasehir': { lat: 40.9833, lon: 29.1167 },
  'beykoz': { lat: 41.1278, lon: 29.1006 },
  'pendik': { lat: 40.8756, lon: 29.2331 },
  'fatih': { lat: 41.0186, lon: 28.9398 },
  'ümraniye': { lat: 41.0256, lon: 29.1167 },
  'umraniye': { lat: 41.0256, lon: 29.1167 },
  'kartal': { lat: 40.8900, lon: 29.1931 },
  'kağıthane': { lat: 41.0811, lon: 28.9731 },
  'kagithane': { lat: 41.0811, lon: 28.9731 },
  'başakşehir': { lat: 41.0944, lon: 28.8028 },
  'basaksehir': { lat: 41.0944, lon: 28.8028 },
  'beylikdüzü': { lat: 41.0019, lon: 28.6419 },
  'beylikduzu': { lat: 41.0019, lon: 28.6419 },

  // İzmir
  'bornova': { lat: 38.4697, lon: 27.2198 },
  'konak': { lat: 38.4192, lon: 27.1287 },
  'karşıyaka': { lat: 38.4559, lon: 27.1122 },
  'karsiyaka': { lat: 38.4559, lon: 27.1122 },
  'buca': { lat: 38.3881, lon: 27.1772 },
  'alsancak': { lat: 38.4382, lon: 27.1423 },
  'bayraklı': { lat: 38.4628, lon: 27.1692 },
  'bayrakli': { lat: 38.4628, lon: 27.1692 },
  'çiğli': { lat: 38.4950, lon: 27.0583 },
  'cigli': { lat: 38.4950, lon: 27.0583 },
  'balçova': { lat: 38.3897, lon: 27.0456 },
  'balcova': { lat: 38.3897, lon: 27.0456 },

  // Bursa
  'nilüfer': { lat: 40.2136, lon: 28.9833 },
  'nilufer': { lat: 40.2136, lon: 28.9833 },
  'osmangazi': { lat: 40.1885, lon: 29.0610 },
  'yıldırım': { lat: 40.1917, lon: 29.0917 },
  'yildirim': { lat: 40.1917, lon: 29.0917 },

  // Antalya
  'muratpaşa': { lat: 36.8874, lon: 30.7074 },
  'muratpasa': { lat: 36.8874, lon: 30.7074 },
  'konyaaltı': { lat: 36.8778, lon: 30.6358 },
  'konyaalti': { lat: 36.8778, lon: 30.6358 },
  'kepez': { lat: 36.9317, lon: 30.6861 },

  // Eskişehir
  'tepebaşı': { lat: 39.7917, lon: 30.5083 },
  'tepebasi': { lat: 39.7917, lon: 30.5083 },
  'odunpazarı': { lat: 39.7583, lon: 30.5250 },
  'odunpazari': { lat: 39.7583, lon: 30.5250 },

  // Diğer Büyük İllerin Popüler İlçeleri
  'seyhan': { lat: 36.9862, lon: 35.3253 },
  'çukurova': { lat: 37.0439, lon: 35.2806 },
  'mezitli': { lat: 36.7594, lon: 34.5394 },
  'melikgazi': { lat: 38.7322, lon: 35.5186 },
  'kocasinan': { lat: 38.7519, lon: 35.4686 },
  'şahinbey': { lat: 37.0583, lon: 37.3750 },
  'şehitkamil': { lat: 37.0819, lon: 37.3672 },
  'selçuklu': { lat: 37.8961, lon: 32.4833 },
  'meram': { lat: 37.8556, lon: 32.4631 },
  'kayapınar': { lat: 37.9436, lon: 40.1819 },
  'gebze': { lat: 40.8028, lon: 29.4307 },
  'serdivan': { lat: 40.7611, lon: 30.3547 },
  'atakum': { lat: 41.3311, lon: 36.2650 },
  'ortahisar': { lat: 41.0014, lon: 39.7178 },
  'bodrum': { lat: 37.0344, lon: 27.4305 },
  'fethiye': { lat: 36.6217, lon: 29.1164 },
  'alanya': { lat: 36.5444, lon: 31.9954 },
};

const SPECIFIC_VENUE_COORDS: Record<string, { lat: number; lon: number }> = {
  'odtu': { lat: 39.8913, lon: 32.7844 },
  'odtü': { lat: 39.8913, lon: 32.7844 },
  'hacettepe': { lat: 39.8667, lon: 32.7333 },
  'bilkent': { lat: 39.8692, lon: 32.7500 },
  'çilekli': { lat: 41.0772, lon: 29.0221 },
  'cilekli': { lat: 41.0772, lon: 29.0221 },
  'kalamış': { lat: 40.9786, lon: 29.0433 },
  'kalamis': { lat: 40.9786, lon: 29.0433 },
  'galatasaray': { lat: 41.0667, lon: 29.0417 },
  'anadoluhisarı': { lat: 41.0833, lon: 29.0667 },
  'anadoluhisari': { lat: 41.0833, lon: 29.0667 },
};

const normalizeTR = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/\u0307/g, '').trim();

const toAsciiTR = (s: string) =>
  s
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/â/g, 'a');

const NORMALIZED_CITY_COORDS: Record<string, { lat: number; lon: number }> = Object.entries(CITY_COORDS).reduce(
  (acc, [key, coords]) => {
    acc[key] = coords;
    acc[toAsciiTR(key)] = coords;
    return acc;
  },
  {} as Record<string, { lat: number; lon: number }>
);

const NORMALIZED_DISTRICT_COORDS: Record<string, { lat: number; lon: number }> = Object.entries(DISTRICT_COORDS).reduce(
  (acc, [key, coords]) => {
    acc[key] = coords;
    acc[toAsciiTR(key)] = coords;
    return acc;
  },
  {} as Record<string, { lat: number; lon: number }>
);

function resolveCoordinates(arenaStr?: string, distStr?: string, cityStr?: string): { lat: number; lon: number; locationName: string } {
  // 1. Belirli bilinen tesis eşleşmesi (Örn: ODTÜ, Çilekli vb.)
  if (arenaStr) {
    const aLower = normalizeTR(arenaStr);
    const aAscii = toAsciiTR(aLower);
    for (const [key, coords] of Object.entries(SPECIFIC_VENUE_COORDS)) {
      if (aLower.includes(key) || aAscii.includes(toAsciiTR(key))) {
        return { ...coords, locationName: arenaStr.split('—')[0].trim() };
      }
    }
  }

  // 2. İlçe koordinatı eşleşmesi (Örn: Çankaya, Beşiktaş, Bornova, Nilüfer)
  if (distStr) {
    const dLower = normalizeTR(distStr);
    const districtCoords = NORMALIZED_DISTRICT_COORDS[dLower] || NORMALIZED_DISTRICT_COORDS[toAsciiTR(dLower)];
    if (districtCoords) {
      return { ...districtCoords, locationName: `${distStr}, ${cityStr || ''}`.trim() };
    }
  }

  // 3. Şehir merkez koordinatı eşleşmesi (81 il + ASCII varyantları + "İl / İlçe" biçimleri)
  if (cityStr) {
    const cLower = normalizeTR(cityStr);
    const directCoords = NORMALIZED_CITY_COORDS[cLower] || NORMALIZED_CITY_COORDS[toAsciiTR(cLower)];
    if (directCoords) {
      return { ...directCoords, locationName: cityStr };
    }
    const parts = cLower.split(/[/,-]/).map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      const partCoords = NORMALIZED_CITY_COORDS[part] || NORMALIZED_CITY_COORDS[toAsciiTR(part)];
      if (partCoords) {
        return { ...partCoords, locationName: cityStr };
      }
    }
  }

  // Fallback: İstanbul
  return { ...CITY_COORDS['istanbul'], locationName: cityStr || 'İstanbul' };
}

function getWeatherInfo(code: number): { conditionKey: TranslationKey; rainRisk: number; icon: string } {
  if (code === 0) return { conditionKey: 'weather.condClear', rainRisk: 5, icon: 'wb-sunny' };
  if (code === 1 || code === 2) return { conditionKey: 'weather.condMostlyClear', rainRisk: 15, icon: 'wb-cloudy' };
  if (code === 3) return { conditionKey: 'weather.condPartlyCloudy', rainRisk: 25, icon: 'cloud' };
  if (code === 45 || code === 48) return { conditionKey: 'weather.condFoggy', rainRisk: 30, icon: 'filter-drama' };
  if (code >= 51 && code <= 57) return { conditionKey: 'weather.condDrizzle', rainRisk: 65, icon: 'grain' };
  if (code >= 61 && code <= 67) return { conditionKey: 'weather.condRainy', rainRisk: 80, icon: 'water-drop' };
  if (code >= 71 && code <= 77) return { conditionKey: 'weather.condSnowy', rainRisk: 75, icon: 'ac-unit' };
  if (code >= 80 && code <= 82) return { conditionKey: 'weather.condHeavyRain', rainRisk: 90, icon: 'grain' };
  if (code >= 95) return { conditionKey: 'weather.condStorm', rainRisk: 95, icon: 'flash-on' };
  return { conditionKey: 'weather.condCloudy', rainRisk: 30, icon: 'cloud' };
}

const WeatherAlertCardInner: React.FC<WeatherAlertCardProps> = ({
  city = 'İstanbul',
  district,
  arena,
  dateTime,
  temp,
  rainRisk,
  condition,
  isOpenField = true,
}) => {
  const { theme } = useTheme();
  const { t, language } = useTranslation();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [currentTemp, setCurrentTemp] = useState(temp || '18°C');
  const [currentRainRisk, setCurrentRainRisk] = useState(rainRisk ?? 25);
  const [currentCondition, setCurrentCondition] = useState<string>(condition || '');
  const [currentConditionKey, setCurrentConditionKey] = useState<TranslationKey | null>(condition ? null : 'weather.loading');
  const [currentIcon, setCurrentIcon] = useState('cloud');
  const [loading, setLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isHourlyForecast, setIsHourlyForecast] = useState(false);
  const [matchTimeLabel, setMatchTimeLabel] = useState<string>('');
  const [resolvedLocationName, setResolvedLocationName] = useState<string>(city);
  const [usedCoords, setUsedCoords] = useState<{ lat: number; lon: number }>({ lat: 41.0082, lon: 28.9784 });

  useEffect(() => {
    if (temp && rainRisk !== undefined && condition) {
      setCurrentTemp(temp);
      setCurrentRainRisk(rainRisk);
      setCurrentCondition(condition);
      setCurrentConditionKey(null);
      setHasError(false);
      return;
    }

    let isMounted = true;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 8000) : null;

    const fetchForecast = async () => {
      try {
        setLoading(true);
        setHasError(false);
        // 1. Tesis / İlçe / Şehir seviyesinde hassas GPS koordinatı çözümleme
        const coords = resolveCoordinates(arena, district, city);
        if (isMounted) {
          setUsedCoords(coords);
          setResolvedLocationName(coords.locationName);
        }

        // 2. Open-Meteo Saatlik ve Anlık Tahmin Sorgusu (16 günlük saatlik veri)
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,weather_code&hourly=temperature_2m,precipitation_probability,weather_code&forecast_days=16&timezone=auto`;

        const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
        if (!res.ok) throw new Error('Weather fetch failed');
        const data = await res.json();

        if (!isMounted) return;

        // 3. Maç Tarihi ve Saati Hedeflemesi
        const targetTs = parseTargetTimestamp(dateTime);
        const targetDate = new Date(targetTs);

        // Hedef saat formatı: YYYY-MM-DDTHH:00
        const yyyy = targetDate.getFullYear();
        const mm = String(targetDate.getMonth() + 1).padStart(2, '0');
        const dd = String(targetDate.getDate()).padStart(2, '0');
        const hh = String(targetDate.getHours()).padStart(2, '0');
        const targetHourStr = `${yyyy}-${mm}-${dd}T${hh}:00`;

        let bestIndex = -1;
        if (data?.hourly?.time && Array.isArray(data.hourly.time)) {
          bestIndex = data.hourly.time.indexOf(targetHourStr);

          // Tam saat bulunamadıysa 6 saat içindeki en yakın saati seç (16 günden uzak maçlarda yanlış saati seçme)
          if (bestIndex === -1) {
            let minDiff = Infinity;
            for (let i = 0; i < data.hourly.time.length; i++) {
              const itemTs = new Date(data.hourly.time[i]).getTime();
              const diff = Math.abs(itemTs - targetTs);
              if (diff < minDiff) {
                minDiff = diff;
                bestIndex = i;
              }
            }
            if (minDiff > 6 * 3600 * 1000) {
              bestIndex = -1;
            }
          }
        }

        // 4. Maç gün ve saatine özel tahmin bulunduysa uygula
        if (bestIndex !== -1 && data?.hourly?.temperature_2m?.[bestIndex] !== undefined) {
          const tVal = `${Math.round(data.hourly.temperature_2m[bestIndex])}°C`;
          const rRisk = data.hourly.precipitation_probability ? (data.hourly.precipitation_probability[bestIndex] ?? 0) : 0;
          const wCode = data.hourly.weather_code ? (data.hourly.weather_code[bestIndex] ?? 0) : 0;
          const wInfo = getWeatherInfo(wCode);

          let datePart = '';
          try {
            datePart = targetDate.toLocaleDateString(getLocaleTag(), {
              day: 'numeric',
              month: 'long',
              weekday: 'long',
            });
          } catch {
            datePart = `${targetDate.getDate()}.${targetDate.getMonth() + 1}.${targetDate.getFullYear()}`;
          }
          const formattedLabel = `${datePart}, ${hh}:${String(targetDate.getMinutes()).padStart(2, '0')}`;

          setCurrentTemp(tVal);
          setCurrentRainRisk(rRisk);
          setCurrentConditionKey(wInfo.conditionKey);
          setCurrentCondition('');
          setCurrentIcon(wInfo.icon);
          setIsHourlyForecast(true);
          setMatchTimeLabel(formattedLabel);
        } else if (data?.current) {
          // Maç çok ileri tarihteyse (16 günden fazla) veya bulunamadıysa anlık hava durumuna fallback yap
          const currentTempStr = `${Math.round(data.current.temperature_2m)}°C`;
          const wInfo = getWeatherInfo(data.current.weather_code);
          setCurrentTemp(currentTempStr);
          setCurrentRainRisk(wInfo.rainRisk);
          setCurrentConditionKey(wInfo.conditionKey);
          setCurrentCondition('');
          setCurrentIcon(wInfo.icon);
          setIsHourlyForecast(false);
          setMatchTimeLabel(dateTime ? formatMatchDateDisplay(dateTime) : t('weather.liveLabel'));
        }
      } catch (err) {
        console.log('Hava durumu çekme hatası:', err);
        if (isMounted) {
          setHasError(true);
          setCurrentTemp('--°C');
          setCurrentRainRisk(0);
          setCurrentConditionKey('weather.unavailable');
          setCurrentCondition('');
          setCurrentIcon('cloud-off');
          setIsHourlyForecast(false);
          setMatchTimeLabel(dateTime ? formatMatchDateDisplay(dateTime) : t('weather.notUpdated'));
        }
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
        if (isMounted) setLoading(false);
      }
    };

    fetchForecast();
    return () => {
      isMounted = false;
      if (timeoutId) clearTimeout(timeoutId);
      controller?.abort();
    };
  }, [city, district, arena, dateTime, temp, rainRisk, condition, language]);

  const resolvedConditionText = currentConditionKey ? t(currentConditionKey) : currentCondition;

  const handleWeatherAdvice = () => {
    const locTitle = resolvedLocationName || (district ? `${district}, ${city}` : city);
    if (hasError) {
      appAlert.alert(
        t('weather.alertErrorTitle', { location: locTitle }),
        t('weather.alertErrorMsg')
      );
      return;
    }
    const advice = isOpenField
      ? (currentRainRisk > 50 ? t('weather.adviceRain') : t('weather.adviceClear'))
      : t('weather.adviceIndoor');

    appAlert.alert(
      t('weather.alertTitle', { location: locTitle }),
      t('weather.alertBody', {
        arena: arena || locTitle,
        resolvedLocation: resolvedLocationName,
        lat: usedCoords.lat.toFixed(4),
        lon: usedCoords.lon.toFixed(4),
        time: matchTimeLabel || (dateTime ? formatMatchDateDisplay(dateTime) : t('weather.liveLabel')),
        temp: currentTemp,
        rain: currentRainRisk,
        condition: resolvedConditionText,
        fieldType: isOpenField ? t('weather.openField') : t('weather.indoorField'),
        advice,
      })
    );
  };

  const displayLocation = district 
    ? `${toLocaleUpper(district)}, ${toLocaleUpper(city)}` 
    : toLocaleUpper(city);

  return (
    <TouchableOpacity style={styles.container} activeOpacity={0.85} onPress={handleWeatherAdvice}>
      <View style={styles.leftRow}>
        <View style={styles.iconBox}>
          {loading ? (
            <ActivityIndicator size="small" color={theme.secondary} />
          ) : (
            <MaterialIcons name={currentIcon as any} size={20} color={theme.secondary} />
          )}
        </View>
        <View style={styles.infoCol}>
          <View style={styles.titleRow}>
            <Text style={styles.cityName}>{displayLocation}</Text>
            <Text style={styles.dot}>•</Text>
            <Text style={styles.tempText}>{currentTemp}</Text>
            <Text style={styles.dot}>•</Text>
            <Text style={styles.conditionText}>
              {hasError ? resolvedConditionText : `${resolvedConditionText} (${t('weather.rainPercent', { percent: currentRainRisk })})`}
            </Text>
          </View>
          <View style={styles.subRow}>
            {isHourlyForecast && (
              <View style={styles.matchTimeTag}>
                <MaterialIcons name="schedule" size={10} color={theme.secondary} />
                <Text style={styles.matchTimeTagText}>{t('weather.matchTimeBadge')}</Text>
              </View>
            )}
            <Text style={styles.subText} numberOfLines={1}>
              {hasError
                ? t('weather.errorBanner')
                : isOpenField 
                  ? (currentRainRisk > 50 
                      ? t('weather.rainRiskBanner')
                      : t('weather.idealBanner')) 
                  : t('weather.indoorBanner')}
            </Text>
          </View>
        </View>
      </View>
      <MaterialIcons name="chevron-right" size={20} color={theme.secondary} />
    </TouchableOpacity>
  );
};

export const WeatherAlertCard = React.memo(WeatherAlertCardInner);

const createStyles = (theme: any) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: `${theme.secondary}1A`,
    borderWidth: 1,
    borderColor: `${theme.secondary}4D`,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  leftRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  iconBox: { width: 36, height: 36, borderRadius: 18, backgroundColor: `${theme.secondary}26`, alignItems: 'center', justifyContent: 'center' },
  infoCol: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  cityName: { fontFamily: Fonts.headlineBold, fontSize: 12, color: theme.secondary, letterSpacing: 0.2 },
  tempText: { fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.text },
  dot: { color: theme.textMuted, fontSize: 12 },
  conditionText: { fontFamily: Fonts.headlineBold, fontSize: 11, color: theme.secondary },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  matchTimeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: `${theme.secondary}26`,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  matchTimeTagText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: theme.secondary,
    letterSpacing: 0.3,
  },
  subText: { fontFamily: Fonts.body, fontSize: 10, color: theme.textMuted, flex: 1 },
});
