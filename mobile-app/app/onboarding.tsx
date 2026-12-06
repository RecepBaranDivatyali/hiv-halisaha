import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, Text, ScrollView, useWindowDimensions, TouchableOpacity, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useRouter } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation } from '@/context/LanguageContext';
import { useAuth } from '@/hooks/use-auth';
import { Bouncable } from '@/components/Bouncable';

export default function OnboardingScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { t, language, setLanguage } = useTranslation();
  const { completeOnboarding } = useAuth();
  const { width } = useWindowDimensions();
  const [layoutWidth, setLayoutWidth] = useState(0);
  const effectiveWidth = layoutWidth > 0 ? layoutWidth : (Platform.OS === 'web' && width > 520 ? Math.min(width, 480) : width);
  const styles = useStyles(theme);
  const [currentIndex, setCurrentIndex] = useState(0);
  const currentIndexRef = useRef(0);
  const [isCompleting, setIsCompleting] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    if (effectiveWidth > 0) {
      scrollRef.current?.scrollTo({
        x: currentIndexRef.current * effectiveWidth,
        animated: false,
      });
    }
  }, [effectiveWidth]);

  const slides = [
    {
      id: '1',
      title: t('onboarding.slide1Title'),
      subtitle: t('onboarding.slide1Subtitle'),
      icon: 'shield',
      color: theme.primary,
    },
    {
      id: '2',
      title: t('onboarding.slide2Title'),
      subtitle: t('onboarding.slide2Subtitle'),
      icon: 'manage-search',
      color: theme.secondary,
    },
    {
      id: '3',
      title: t('onboarding.slide3Title'),
      subtitle: t('onboarding.slide3Subtitle'),
      icon: 'sports-soccer',
      color: theme.tertiary,
    },
  ];

  const handleScroll = (event: any) => {
    const x = event.nativeEvent.contentOffset.x;
    if (effectiveWidth > 0) {
      const index = Math.round(x / effectiveWidth);
      if (index >= 0 && index < slides.length && index !== currentIndex) {
        setCurrentIndex(index);
      }
    }
  };

  const handleFinish = async () => {
    if (isCompleting) return;
    setIsCompleting(true);
    try {
      await completeOnboarding();
      router.replace('/login');
    } catch (e) {
      console.warn('Onboarding completion error:', e);
      router.replace('/login');
    } finally {
      setIsCompleting(false);
    }
  };

  return (
    <SafeAreaView 
      style={styles.container}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && w !== layoutWidth) {
          setLayoutWidth(w);
        }
      }}
    >
      {/* Top Bar: Language Pill & Skip */}
      <View style={styles.topBar}>
        <View style={styles.langPill}>
          {(['en', 'tr'] as const).map((lng) => (
            <TouchableOpacity
              key={lng}
              onPress={() => { void setLanguage(lng); }}
              activeOpacity={0.8}
              style={[styles.langSeg, language === lng && { backgroundColor: theme.primary }]}
              accessibilityRole="button"
              accessibilityState={{ selected: language === lng }}
              accessibilityLabel={lng === 'en' ? t('common.languageEn') : t('common.languageTr')}
            >
              <Text style={[styles.langSegText, { color: language === lng ? theme.onPrimary : theme.textMuted }]}>
                {lng.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          onPress={handleFinish}
          style={[styles.skipBtn, isCompleting && { opacity: 0.5 }]}
          accessibilityLabel={t('onboarding.skipA11y')}
          accessibilityRole="button"
          disabled={isCompleting}
        >
          <Text style={styles.skipText}>{t('onboarding.skip')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        onMomentumScrollEnd={handleScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
      >
        {slides.map((slide) => (
          <ScrollView
            key={slide.id}
            style={{ width: effectiveWidth, flex: 1 }}
            contentContainerStyle={styles.slide}
            showsVerticalScrollIndicator={false}
          >
            <View style={[styles.iconBox, { backgroundColor: `${slide.color}15`, borderColor: `${slide.color}30` }]}>
              <MaterialIcons name={slide.icon as any} size={80} color={slide.color} />
            </View>
            <View style={styles.textContainer}>
              <Text style={styles.title}>{slide.title}</Text>
              <Text style={styles.subtitle}>{slide.subtitle}</Text>
            </View>
          </ScrollView>
        ))}
      </ScrollView>

      {/* Pagination & Actions */}
      <View style={styles.footer}>
        <View style={styles.pagination}>
          {slides.map((_, index) => (
            <View
              key={index}
              style={[
                styles.dot,
                currentIndex === index && styles.dotActive,
                { backgroundColor: currentIndex === index ? theme.primary : theme.border }
              ]}
            />
          ))}
        </View>

        <View style={styles.actionRow}>
          <Bouncable
            style={[styles.nextBtn, isCompleting && { opacity: 0.6 }]}
            disabled={isCompleting}
            onPress={() => {
              if (currentIndex >= slides.length - 1) {
                handleFinish();
              } else {
                const nextIdx = currentIndex + 1;
                setCurrentIndex(nextIdx);
                scrollRef.current?.scrollTo({ x: nextIdx * effectiveWidth, animated: true });
              }
            }}
            accessibilityLabel={currentIndex === slides.length - 1 ? t('onboarding.startA11y') : t('onboarding.nextA11y')}
            accessibilityRole="button"
          >
            <Text style={styles.nextBtnText}>
              {currentIndex === slides.length - 1 ? t('onboarding.start') : t('onboarding.next')}
            </Text>
          </Bouncable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const useStyles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 4,
  },
  langPill: {
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    backgroundColor: theme.surfaceContainerHighest,
    padding: 3,
  },
  langSeg: {
    minWidth: 38,
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langSegText: {
    fontSize: 11,
    fontFamily: Fonts.headlineBold,
    letterSpacing: 0.8,
  },
  slide: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 36,
  },
  iconBox: {
    width: 160,
    height: 160,
    borderRadius: 80,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    marginBottom: 40,
  },
  textContainer: {
    alignItems: 'center',
    opacity: 1,
    width: '100%',
  },
  title: {
    fontFamily: Fonts.headlineBold,
    fontSize: 32,
    color: theme.text,
    textAlign: 'center',
    marginBottom: 16,
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: 16,
    color: theme.textMuted,
    textAlign: 'center',
    lineHeight: 24,
  },
  footer: {
    padding: 32,
    paddingBottom: 48,
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 32,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    width: 24,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  skipBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  skipText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.textMuted,
    letterSpacing: 0.8,
  },
  nextBtn: {
    width: '100%',
    backgroundColor: theme.primary,
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.onPrimary,
  },
});
