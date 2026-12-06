import React from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Image, Share, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { AppModal as Modal } from '@/components/AppModal';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';
import { appAlert } from '@/services/appAlert';
import { useTranslation } from '@/context/LanguageContext';
import { formatMatchDateDisplay, toLocaleUpper } from '@/i18n';

interface MatchStoryModalProps {
  visible: boolean;
  matchTitle?: string;
  score?: string;
  mvpName?: string;
  mvpAvatar?: string;
  mvpStatsText?: string;
  venue?: string;
  date?: string;
  onClose: () => void;
}

export const MatchStoryModal: React.FC<MatchStoryModalProps> = ({
  visible,
  matchTitle,
  score = '0 - 0',
  mvpName,
  mvpAvatar = 'https://lh3.googleusercontent.com/aida-public/AB6AXuB3zN4BMEVqYUF3QeCqfMmUKmw5cBXxBSRW3VsxvUV-KXfxcfUNy6Y82Uw5RqW42gjFGsQrYA81GzfjxHDInaql-eBPtBAeWIzYvIo5IstQNOYNqQ8g3WQjb_WA4gUlWI3jtxS0-dZvcC5Az1uvxxCDgdHFIH9RwA7ZsebYxmMiF16BfI2i_Ms9TkF9YUXKDArXyw9YMuFV1_yUlUT27aKrZhO--9EpUrIuSs9PmeIxM6YUFzjuQBP3bjtPS29-G09qbUuQ9_U0i825',
  mvpStatsText,
  venue,
  date,
  onClose,
}) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const styles = useStyles(theme);
  const resolvedMatchTitle = matchTitle || t('story.defaultMatchTitle');
  const resolvedScore = score || '0 - 0';
  const resolvedMvpName = mvpName || t('story.defaultMvpName');
  const resolvedVenue = venue || t('story.defaultVenue');
  const resolvedDate = date ? formatMatchDateDisplay(date) : t('story.defaultDate');
  const shareText = t('story.shareTemplate', {
    venue: resolvedVenue,
    date: resolvedDate,
    matchTitle: resolvedMatchTitle,
    score: resolvedScore,
    mvpName: resolvedMvpName,
  });

  const handleCopySummary = async () => {
    try {
      await Clipboard.setStringAsync(shareText);
      appAlert.alert(t('story.copiedTitle'), t('story.copiedMsg'));
    } catch {
      appAlert.alert(t('common.error'), t('story.copyErrorMsg'));
    }
  };

  const handleShareSummary = async () => {
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: t('story.shareTitle'), text: shareText });
          return;
        } catch (err: any) {
          if (err?.name === 'AbortError') return;
        }
      }
      await handleCopySummary();
      return;
    }
    try {
      await Share.share({
        title: t('story.shareTitle'),
        message: shareText,
      });
    } catch {
      appAlert.alert(t('common.info'), t('story.shareOpenError'));
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onClose={onClose} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <MaterialIcons name="camera-alt" size={22} color={theme.primary} />
              <Text style={styles.headerTitle}>{t('story.headerTitle')}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} accessibilityLabel={t('common.close')}>
              <MaterialIcons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          {/* 9:16 Preview Card */}
          <View style={styles.storyCardWrapper}>
            <View style={styles.storyCard}>
              {/* Top Branding */}
              <View style={styles.storyTopBranding}>
                <Text style={styles.storyBrandName}>{t('app.shortName')}</Text>
                <Text style={styles.storyBrandTag}>{t('story.brandTag')}</Text>
              </View>

              {/* Match Score & Title */}
              <View style={styles.storyMatchSection}>
                <Text style={styles.storyVenueText}>{toLocaleUpper(resolvedVenue)} • {toLocaleUpper(resolvedDate)}</Text>
                <Text style={styles.storyMatchTitle}>{resolvedMatchTitle}</Text>
                <View style={styles.storyScoreBox}>
                  <Text style={styles.storyScoreText}>{resolvedScore}</Text>
                </View>
              </View>

              {/* MVP Player Showcase Card */}
              <View style={styles.storyMvpCard}>
                <View style={styles.storyMvpBadge}>
                  <MaterialIcons name="emoji-events" size={14} color={theme.onPrimary} />
                  <Text style={styles.storyMvpBadgeText}>{t('story.mvpBadge')}</Text>
                </View>
                <View style={styles.storyMvpAvatarBorder}>
                  <Image source={{ uri: mvpAvatar }} style={styles.storyMvpAvatar} />
                </View>
                <Text style={styles.storyMvpName}>{resolvedMvpName}</Text>
                <Text style={styles.storyMvpStats}>{mvpStatsText || `${resolvedVenue} • ${resolvedDate}`}</Text>
              </View>

              {/* Bottom Footer */}
              <View style={styles.storyFooter}>
                <Text style={styles.storyFooterText}>{t('story.footerText')}</Text>
              </View>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.shareBtn}
              activeOpacity={0.85}
              onPress={handleShareSummary}
              accessibilityRole="button"
              accessibilityLabel={t('story.shareBtn')}
            >
              <MaterialIcons name="share" size={18} color={theme.onPrimary} />
              <Text style={styles.shareBtnText} numberOfLines={1} adjustsFontSizeToFit>{t('story.shareBtn')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.copyBtn}
              activeOpacity={0.85}
              onPress={handleCopySummary}
              accessibilityRole="button"
              accessibilityLabel={t('story.copyBtn')}
            >
              <MaterialIcons name="content-copy" size={18} color={theme.text} />
              <Text style={styles.copyBtnText} numberOfLines={1} adjustsFontSizeToFit>{t('story.copyBtn')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const useStyles = (theme: any) => StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { width: '100%', maxWidth: 380, backgroundColor: theme.background, borderRadius: 24, padding: 20, alignItems: 'center', borderWidth: 1, borderColor: theme.border },
  header: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.primary, fontStyle: 'italic', letterSpacing: 0.5 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: theme.surfaceContainerHighest, alignItems: 'center', justifyContent: 'center' },
  storyCardWrapper: { width: '100%', maxHeight: 420, aspectRatio: 9 / 14, borderRadius: 16, overflow: 'hidden', borderWidth: 2, borderColor: theme.primary, marginBottom: 16 },
  storyCard: { flex: 1, backgroundColor: theme.surface, padding: 20, justifyContent: 'space-between', alignItems: 'center' },
  storyTopBranding: { alignItems: 'center' },
  storyBrandName: { fontFamily: Fonts.headlineBold, fontSize: 24, color: theme.primary, fontStyle: 'italic', letterSpacing: -1 },
  storyBrandTag: { fontFamily: Fonts.headlineBold, fontSize: 9, color: theme.textMuted, letterSpacing: 2, marginTop: 2 },
  storyMatchSection: { alignItems: 'center', width: '100%' },
  storyVenueText: { fontFamily: Fonts.headlineBold, fontSize: 9, color: theme.secondary, letterSpacing: 1.5, marginBottom: 4 },
  storyMatchTitle: { fontFamily: Fonts.headlineBold, fontSize: 16, color: theme.text, textAlign: 'center', marginBottom: 10 },
  storyScoreBox: { backgroundColor: `${theme.primary}26`, paddingHorizontal: 24, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: theme.primary },
  storyScoreText: { fontFamily: Fonts.headlineBold, fontSize: 28, color: theme.primary, fontStyle: 'italic' },
  storyMvpCard: { backgroundColor: theme.surfaceContainer, width: '100%', borderRadius: 14, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: theme.border },
  storyMvpBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.primary, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, marginBottom: 10 },
  storyMvpBadgeText: { fontFamily: Fonts.headlineBold, fontSize: 9, color: theme.onPrimary, fontWeight: '900' },
  storyMvpAvatarBorder: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: theme.primary, padding: 2, marginBottom: 8 },
  storyMvpAvatar: { width: '100%', height: '100%', borderRadius: 30 },
  storyMvpName: { fontFamily: Fonts.headlineBold, fontSize: 14, color: theme.text },
  storyMvpStats: { fontFamily: Fonts.body, fontSize: 10, color: theme.textMuted, marginTop: 2 },
  storyFooter: { alignItems: 'center' },
  storyFooterText: { fontFamily: Fonts.headlineBold, fontSize: 8, color: theme.textMuted, letterSpacing: 2 },
  actionRow: { width: '100%', flexDirection: 'row', gap: 10 },
  shareBtn: { flex: 1, height: 48, backgroundColor: theme.primary, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10 },
  shareBtnText: { fontFamily: Fonts.headlineBold, fontSize: 11, color: theme.onPrimary, fontStyle: 'italic', letterSpacing: 0.4 },
  copyBtn: { flex: 1, height: 48, backgroundColor: theme.surfaceContainerHighest, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10, borderWidth: 1, borderColor: theme.borderSubtle },
  copyBtnText: { fontFamily: Fonts.headlineBold, fontSize: 11, color: theme.text, letterSpacing: 0.4 },
});
