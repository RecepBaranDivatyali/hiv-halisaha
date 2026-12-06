import React, { useState, useEffect, useRef } from 'react';
import { 
  StyleSheet, 
  View, 
  Text, 
  TouchableOpacity, 
  ScrollView, 
  useWindowDimensions, 
  TouchableWithoutFeedback 
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';
import { AppModal as Modal } from '@/components/AppModal';
import { useTranslation } from '@/context/LanguageContext';
import { TranslationKey } from '@/i18n';

interface AppGuideModalProps {
  visible: boolean;
  onClose: () => void;
}

export interface GuideSlide {
  step: string;
  icon: string;
  color: string;
  badgeKey: TranslationKey;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  tipKey: TranslationKey;
}

export const GUIDE_SLIDES: GuideSlide[] = [
  {
    step: '01',
    icon: 'sports-soccer',
    color: '#22c55e',
    badgeKey: 'appGuide.slide1Badge',
    titleKey: 'appGuide.slide1Title',
    descKey: 'appGuide.slide1Desc',
    tipKey: 'appGuide.slide1Tip',
  },
  {
    step: '02',
    icon: 'radar',
    color: '#38bdf8',
    badgeKey: 'appGuide.slide2Badge',
    titleKey: 'appGuide.slide2Title',
    descKey: 'appGuide.slide2Desc',
    tipKey: 'appGuide.slide2Tip',
  },
  {
    step: '03',
    icon: 'view-quilt',
    color: '#a855f7',
    badgeKey: 'appGuide.slide3Badge',
    titleKey: 'appGuide.slide3Title',
    descKey: 'appGuide.slide3Desc',
    tipKey: 'appGuide.slide3Tip',
  },
  {
    step: '04',
    icon: 'sports-mma',
    color: '#f59e0b',
    badgeKey: 'appGuide.slide4Badge',
    titleKey: 'appGuide.slide4Title',
    descKey: 'appGuide.slide4Desc',
    tipKey: 'appGuide.slide4Tip',
  },
  {
    step: '05',
    icon: 'credit-card',
    color: '#06b6d4',
    badgeKey: 'appGuide.slide5Badge',
    titleKey: 'appGuide.slide5Title',
    descKey: 'appGuide.slide5Desc',
    tipKey: 'appGuide.slide5Tip',
  },
  {
    step: '06',
    icon: 'military-tech',
    color: '#eab308',
    badgeKey: 'appGuide.slide6Badge',
    titleKey: 'appGuide.slide6Title',
    descKey: 'appGuide.slide6Desc',
    tipKey: 'appGuide.slide6Tip',
  },
];

export const AppGuideModal: React.FC<AppGuideModalProps> = ({ visible, onClose }) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const modalInnerWidth = Math.min(width - 48, 360);
  const styles = useStyles(theme, modalInnerWidth);

  const [currentIdx, setCurrentIdx] = useState(0);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (visible) {
      setCurrentIdx(0);
      scrollRef.current?.scrollTo({ x: 0, animated: false });
    }
  }, [visible]);

  if (!visible) return null;

  const currentSlide = GUIDE_SLIDES[currentIdx];

  const goToSlide = (idx: number) => {
    if (idx < 0 || idx >= GUIDE_SLIDES.length) return;
    setCurrentIdx(idx);
    scrollRef.current?.scrollTo({ x: idx * modalInnerWidth, animated: true });
  };

  const handleNext = () => {
    if (currentIdx < GUIDE_SLIDES.length - 1) {
      goToSlide(currentIdx + 1);
    } else {
      handleClose();
    }
  };

  const handlePrev = () => {
    if (currentIdx > 0) {
      goToSlide(currentIdx - 1);
    }
  };

  const handleClose = () => {
    setCurrentIdx(0);
    onClose();
  };

  const handleScrollEnd = (e: any) => {
    const x = e.nativeEvent.contentOffset.x;
    if (modalInnerWidth > 0) {
      const idx = Math.round(x / modalInnerWidth);
      if (idx >= 0 && idx < GUIDE_SLIDES.length && idx !== currentIdx) {
        setCurrentIdx(idx);
      }
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <TouchableWithoutFeedback onPress={handleClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalContent}>
              {/* Header */}
              <View style={styles.header}>
                <View style={styles.headerTitleRow}>
                  <MaterialIcons name="menu-book" size={20} color={theme.primary} />
                  <Text style={styles.headerTitle} numberOfLines={1}>{t('appGuide.headerTitle')}</Text>
                </View>
                <TouchableOpacity style={styles.closeBtn} onPress={handleClose} activeOpacity={0.7} accessibilityLabel={t('appGuide.closeA11y')} accessibilityRole="button">
                  <MaterialIcons name="close" size={18} color={theme.text} />
                </TouchableOpacity>
              </View>

              {/* Sub-header: Step Badge & Category */}
              <View style={styles.subHeader}>
                <View style={styles.stepBadge}>
                  <Text style={styles.stepBadgeText}>
                    {t('appGuide.stepBadge', { step: currentSlide.step, total: String(GUIDE_SLIDES.length).padStart(2, '0') })}
                  </Text>
                </View>
                <View style={[styles.categoryBadge, { backgroundColor: `${currentSlide.color}20`, borderColor: `${currentSlide.color}50` }]}>
                  <Text style={[styles.categoryBadgeText, { color: currentSlide.color }]}>
                    {t(currentSlide.badgeKey)}
                  </Text>
                </View>
              </View>

              {/* Horizontal Swipeable Slides */}
              <ScrollView
                ref={scrollRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={handleScrollEnd}
                scrollEventThrottle={16}
                style={{ width: modalInnerWidth }}
                contentContainerStyle={{ width: modalInnerWidth * GUIDE_SLIDES.length }}
              >
                {GUIDE_SLIDES.map((slide) => (
                  <View key={slide.step} style={[styles.slideContainer, { width: modalInnerWidth }]}>
                    <View style={[styles.iconCircle, { backgroundColor: `${slide.color}18`, borderColor: slide.color }]}>
                      <MaterialIcons name={slide.icon as any} size={36} color={slide.color} />
                    </View>

                    <Text style={styles.slideTitle}>{t(slide.titleKey)}</Text>
                    <Text style={styles.slideDesc}>{t(slide.descKey)}</Text>

                    <View style={styles.tipBox}>
                      <Text style={styles.tipText}>{t(slide.tipKey)}</Text>
                    </View>
                  </View>
                ))}
              </ScrollView>

              {/* Clickable Pagination Dots */}
              <View style={styles.dotsRow}>
                {GUIDE_SLIDES.map((s, idx) => (
                  <TouchableOpacity
                    key={s.step}
                    onPress={() => goToSlide(idx)}
                    hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                    style={[
                      styles.dot,
                      idx === currentIdx && { backgroundColor: currentSlide.color, width: 22 },
                    ]}
                  />
                ))}
              </View>

              {/* Footer Controls */}
              <View style={styles.footer}>
                {currentIdx > 0 ? (
                  <TouchableOpacity style={styles.prevBtn} onPress={handlePrev} activeOpacity={0.8}>
                    <MaterialIcons name="chevron-left" size={18} color={theme.textMuted} />
                    <Text style={styles.prevBtnText}>{t('appGuide.prev')}</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={{ flex: 1 }} />
                )}

                <TouchableOpacity 
                  style={[styles.nextBtn, { backgroundColor: currentSlide.color }]} 
                  onPress={handleNext}
                  activeOpacity={0.85}
                >
                  <Text style={styles.nextBtnText}>
                    {currentIdx === GUIDE_SLIDES.length - 1 ? t('appGuide.finish') : t('appGuide.next')}
                  </Text>
                  <MaterialIcons
                    name={currentIdx === GUIDE_SLIDES.length - 1 ? 'check-circle' : 'chevron-right'}
                    size={18}
                    color="#090B10"
                  />
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const useStyles = (theme: any, modalInnerWidth: number) => StyleSheet.create({
  overlay: { 
    flex: 1, 
    backgroundColor: 'rgba(0,0,0,0.85)', 
    justifyContent: 'center', 
    alignItems: 'center', 
    paddingHorizontal: 16, 
    paddingVertical: 20 
  },
  modalContent: { 
    width: modalInnerWidth,
    backgroundColor: theme.surface, 
    borderRadius: 20, 
    borderWidth: 1, 
    borderColor: theme.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    paddingHorizontal: 16, 
    paddingVertical: 14, 
    borderBottomWidth: 1, 
    borderBottomColor: theme.borderSubtle,
  },
  headerTitleRow: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 8, 
    flex: 1, 
    marginRight: 8 
  },
  headerTitle: { 
    fontFamily: Fonts.headlineBold, 
    fontSize: 13, 
    color: theme.primary, 
    fontStyle: 'italic', 
    letterSpacing: 0.5 
  },
  closeBtn: { 
    width: 28, 
    height: 28, 
    borderRadius: 14, 
    backgroundColor: theme.surfaceContainerHighest, 
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 4,
  },
  stepBadge: { 
    backgroundColor: theme.surfaceContainerHighest, 
    paddingHorizontal: 8, 
    paddingVertical: 3, 
    borderRadius: 6, 
  },
  stepBadgeText: { 
    fontFamily: Fonts.headlineBold, 
    fontSize: 9, 
    color: theme.textMuted, 
    letterSpacing: 1 
  },
  categoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  categoryBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    letterSpacing: 0.5,
  },
  slideContainer: { 
    paddingHorizontal: 18, 
    paddingTop: 10,
    paddingBottom: 12, 
    alignItems: 'center',
  },
  iconCircle: { 
    width: 68, 
    height: 68, 
    borderRadius: 34, 
    alignItems: 'center', 
    justifyContent: 'center', 
    borderWidth: 2, 
    marginBottom: 12,
  },
  slideTitle: { 
    fontFamily: Fonts.headlineBold, 
    fontSize: 14, 
    color: theme.text, 
    textAlign: 'center', 
    marginBottom: 8,
    lineHeight: 19,
    letterSpacing: 0.3,
  },
  slideDesc: { 
    fontFamily: Fonts.body, 
    fontSize: 12, 
    color: theme.textMuted, 
    textAlign: 'center', 
    lineHeight: 18, 
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  tipBox: {
    width: '100%',
    backgroundColor: theme.surfaceContainer,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  tipText: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: 11,
    color: theme.text,
    lineHeight: 16,
    textAlign: 'center',
  },
  dotsRow: { 
    flexDirection: 'row', 
    gap: 6, 
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  dot: { 
    width: 6, 
    height: 6, 
    borderRadius: 3, 
    backgroundColor: theme.surfaceContainerHighest,
  },
  footer: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingHorizontal: 16, 
    paddingVertical: 12, 
    borderTopWidth: 1,
    borderTopColor: theme.borderSubtle,
    gap: 10,
    backgroundColor: theme.surface,
  },
  prevBtn: { 
    flex: 1, 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center', 
    gap: 4, 
    height: 40, 
    borderRadius: 10, 
    backgroundColor: theme.surfaceContainerHighest,
  },
  prevBtnText: { 
    fontFamily: Fonts.headlineBold, 
    fontSize: 11, 
    color: theme.textMuted,
    letterSpacing: 0.5,
  },
  nextBtn: { 
    flex: 2, 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center', 
    gap: 6, 
    height: 40, 
    borderRadius: 10, 
  },
  nextBtnText: { 
    fontFamily: Fonts.headlineBold, 
    fontSize: 12, 
    color: '#090B10', 
    letterSpacing: 0.5,
    fontWeight: '800',
  },
});
