import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { AppModal } from '@/components/AppModal';
import { Fonts, ThemeColors } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/hooks/use-auth';
import { useTranslation } from '@/context/LanguageContext';
import { dbService, ReportTargetType } from '@/services/dbService';
import { appAlert } from '@/services/appAlert';

export interface ReportModalProps {
  visible: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId: string;
  targetUserId?: string;
  targetUserName?: string;
  contextId?: string;
  zIndex?: number;
}

type ReasonOption = {
  id: 'harassment' | 'spam' | 'inappropriate' | 'cheating' | 'other';
  labelKey:
    | 'ugc.reasonHarassment'
    | 'ugc.reasonSpam'
    | 'ugc.reasonInappropriate'
    | 'ugc.reasonCheating'
    | 'ugc.reasonOther';
  icon: keyof typeof MaterialIcons.glyphMap;
};

const REPORT_REASONS: ReasonOption[] = [
  { id: 'harassment', labelKey: 'ugc.reasonHarassment', icon: 'report-problem' },
  { id: 'spam', labelKey: 'ugc.reasonSpam', icon: 'block' },
  { id: 'inappropriate', labelKey: 'ugc.reasonInappropriate', icon: 'visibility-off' },
  { id: 'cheating', labelKey: 'ugc.reasonCheating', icon: 'sports' },
  { id: 'other', labelKey: 'ugc.reasonOther', icon: 'more-horiz' },
];

export const ReportModal: React.FC<ReportModalProps> = ({
  visible,
  onClose,
  targetType,
  targetId,
  targetUserId,
  targetUserName,
  contextId,
  zIndex = 105000,
}) => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { t } = useTranslation();
  const styles = useStyles(theme);

  const [selectedReason, setSelectedReason] = useState<ReasonOption | null>(null);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible) {
      setSelectedReason(null);
      setDetails('');
      setSubmitting(false);
    }
  }, [visible, targetId]);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (!user?.uid) {
      appAlert.alert(t('common.error'), t('reportModal.loginRequiredMsg'));
      return;
    }
    if (!selectedReason) {
      appAlert.alert(t('common.info'), t('reportModal.selectReasonMsg'));
      return;
    }

    setSubmitting(true);
    try {
      await dbService.reportContent({
        reporterId: user.uid,
        reporterName: user.name || t('common.player'),
        targetType,
        targetId: targetId || targetUserId || 'unknown',
        targetUserId,
        targetUserName,
        reason: t(selectedReason.labelKey),
        details: details.trim() || undefined,
        contextId,
      });

      setSelectedReason(null);
      setDetails('');
      setSubmitting(false);
      onClose();

      setTimeout(
        () => {
          appAlert.alert(t('ugc.reportSuccessTitle'), t('ugc.reportSuccessMsg'));
        },
        Platform.OS === 'ios' ? 250 : 0
      );
    } catch {
      setSubmitting(false);
      appAlert.alert(t('common.error'), t('reportModal.errorMsg'));
    }
  };

  return (
    <AppModal
      visible={visible}
      transparent
      animationType="fade"
      zIndex={zIndex}
      onClose={handleClose}
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
        style={styles.keyboardWrap}
      >
        <View style={styles.overlay}>
          <TouchableWithoutFeedback onPress={handleClose}>
            <View style={StyleSheet.absoluteFillObject} />
          </TouchableWithoutFeedback>

          <View style={styles.modalCard}>
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerLeft}>
                <View style={styles.iconBadge}>
                  <MaterialIcons name="outlined-flag" size={20} color={theme.error} />
                </View>
                <View style={styles.headerTextCol}>
                  <Text style={styles.headerTitle} numberOfLines={1}>
                    {t('ugc.reportTitle')}
                  </Text>
                  {Boolean(targetUserName) && (
                    <Text style={styles.targetLabel} numberOfLines={1}>
                      {t('reportModal.targetLabel', { name: targetUserName })}
                    </Text>
                  )}
                </View>
              </View>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={handleClose}
                disabled={submitting}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityLabel={t('common.close')}
                accessibilityRole="button"
              >
                <MaterialIcons name="close" size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollBody}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.subtitle}>{t('ugc.reportSubtitle')}</Text>

              <Text style={styles.sectionLabel}>{t('ugc.reportReasonLabel')}</Text>
              <View style={styles.reasonsList}>
                {REPORT_REASONS.map((option) => {
                  const isSelected = selectedReason?.id === option.id;
                  return (
                    <TouchableOpacity
                      key={option.id}
                      style={[styles.reasonRow, isSelected && styles.reasonRowSelected]}
                      onPress={() => setSelectedReason(option)}
                      disabled={submitting}
                      activeOpacity={0.8}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <View style={[styles.reasonIconWrap, isSelected && styles.reasonIconWrapSelected]}>
                        <MaterialIcons
                          name={option.icon}
                          size={18}
                          color={isSelected ? theme.onPrimary : theme.textMuted}
                        />
                      </View>
                      <Text style={[styles.reasonText, isSelected && styles.reasonTextSelected]}>
                        {t(option.labelKey)}
                      </Text>
                      <View style={[styles.radioOuter, isSelected && styles.radioOuterSelected]}>
                        {isSelected && <View style={styles.radioInner} />}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.sectionLabel}>{t('reportModal.detailsLabel')}</Text>
              <TextInput
                style={styles.detailsInput}
                placeholder={t('ugc.reportDetailsPlaceholder')}
                placeholderTextColor={theme.textMuted}
                value={details}
                onChangeText={setDetails}
                multiline
                maxLength={500}
                editable={!submitting}
                textAlignVertical="top"
              />

              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={handleClose}
                  disabled={submitting}
                  activeOpacity={0.8}
                >
                  <Text style={styles.cancelBtnText}>{t('common.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.submitBtn,
                    (!selectedReason || submitting) && styles.submitBtnDisabled,
                  ]}
                  onPress={handleSubmit}
                  disabled={!selectedReason || submitting}
                  activeOpacity={0.85}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <>
                      <MaterialIcons name="send" size={16} color="#ffffff" />
                      <Text style={styles.submitBtnText}>{t('ugc.reportSubmit')}</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </AppModal>
  );
};

const useStyles = (theme: ThemeColors) =>
  StyleSheet.create({
    keyboardWrap: {
      flex: 1,
    },
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.78)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    modalCard: {
      width: '100%',
      maxWidth: 440,
      maxHeight: '88%',
      backgroundColor: theme.surface,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: theme.border,
      overflow: 'hidden',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderBottomColor: theme.borderSubtle,
      backgroundColor: theme.surfaceContainer,
    },
    headerLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginRight: 10,
    },
    iconBadge: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: `${theme.error}18`,
      borderWidth: 1,
      borderColor: `${theme.error}40`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTextCol: {
      flex: 1,
    },
    headerTitle: {
      fontFamily: Fonts.headlineBold,
      fontSize: 16,
      color: theme.text,
    },
    targetLabel: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12,
      color: theme.error,
      marginTop: 2,
    },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surfaceContainerHighest,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scrollBody: {
      padding: 20,
      gap: 14,
    },
    subtitle: {
      fontFamily: Fonts.body,
      fontSize: 13,
      color: theme.textMuted,
      lineHeight: 19,
    },
    sectionLabel: {
      fontFamily: Fonts.headlineBold,
      fontSize: 11,
      color: theme.secondary,
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      marginTop: 4,
    },
    reasonsList: {
      gap: 8,
    },
    reasonRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: 14,
      backgroundColor: theme.surfaceContainer,
      borderWidth: 1,
      borderColor: theme.borderSubtle,
    },
    reasonRowSelected: {
      backgroundColor: `${theme.primary}14`,
      borderColor: theme.primary,
    },
    reasonIconWrap: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: theme.surfaceContainerHighest,
      alignItems: 'center',
      justifyContent: 'center',
    },
    reasonIconWrapSelected: {
      backgroundColor: theme.primary,
    },
    reasonText: {
      flex: 1,
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      color: theme.text,
    },
    reasonTextSelected: {
      color: theme.primary,
    },
    radioOuter: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 2,
      borderColor: theme.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioOuterSelected: {
      borderColor: theme.primary,
    },
    radioInner: {
      width: 9,
      height: 9,
      borderRadius: 4.5,
      backgroundColor: theme.primary,
    },
    detailsInput: {
      minHeight: 84,
      backgroundColor: theme.surfaceContainer,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.borderSubtle,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontFamily: Fonts.body,
      fontSize: 13,
      color: theme.text,
    },
    actionsRow: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 6,
    },
    cancelBtn: {
      flex: 1,
      paddingVertical: 13,
      borderRadius: 14,
      backgroundColor: theme.surfaceContainerHighest,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelBtnText: {
      fontFamily: Fonts.headlineBold,
      fontSize: 13,
      color: theme.textMuted,
    },
    submitBtn: {
      flex: 1.5,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 13,
      borderRadius: 14,
      backgroundColor: theme.error,
    },
    submitBtnDisabled: {
      opacity: 0.5,
    },
    submitBtnText: {
      fontFamily: Fonts.headlineBold,
      fontSize: 13,
      color: '#ffffff',
    },
  });

export default ReportModal;
