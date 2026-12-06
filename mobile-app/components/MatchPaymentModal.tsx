import React, { useState } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { AppModal as Modal } from '@/components/AppModal';
import { MaterialIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/hooks/use-auth';
import { dbService } from '@/services/dbService';
import { appAlert } from '@/services/appAlert';
import { useTranslation } from '@/context/LanguageContext';
import { formatLocaleNumber } from '@/i18n';

interface MatchPaymentModalProps {
  visible: boolean;
  onClose: () => void;
  matchId: string;
  matchTitle?: string;
  amount?: number;
  isGoalkeeper?: boolean;
  isGkFree?: boolean;
  organizerName?: string;
  organizerIban?: string;
  organizerIbanName?: string;
  organizerBankName?: string;
  userSlotKey?: string | null;
  currentStatus?: 'paid' | 'pending_approval' | 'unpaid' | 'cash_on_pitch' | 'exempt';
  onSuccess?: (newStatus: 'pending_approval' | 'cash_on_pitch') => void;
}

export const MatchPaymentModal: React.FC<MatchPaymentModalProps> = ({
  visible,
  onClose,
  matchId,
  matchTitle,
  amount = 150,
  isGoalkeeper = false,
  isGkFree = false,
  organizerName,
  organizerIban = '',
  organizerIbanName = '',
  organizerBankName = '',
  userSlotKey,
  currentStatus = 'unpaid',
  onSuccess,
}) => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { t } = useTranslation();
  const styles = useStyles(theme);

  const displayMatchTitle = matchTitle || t('matchPayment.defaultMatchTitle');
  const displayOrganizerName = organizerName || t('common.captain');

  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const copiedTimeoutRef = React.useRef<any>(null);

  React.useEffect(() => {
    return () => {
      if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
    };
  }, []);

  const isExempt = isGoalkeeper && isGkFree;
  const isAlreadyPaid = currentStatus === 'paid';
  const isPendingApproval = currentStatus === 'pending_approval';
  const hasOrganizerIban = Boolean(organizerIban?.trim());

  // Format IBAN for clean display
  const formatIban = (iban: string) => {
    const clean = iban.replace(/\s+/g, '').toUpperCase();
    return clean.replace(/(.{4})/g, '$1 ').trim();
  };

  const handleCopyIban = async () => {
    const trimmed = organizerIban?.trim();
    if (!trimmed) return;
    const clean = trimmed.replace(/\s+/g, '').toUpperCase();
    try {
      await Clipboard.setStringAsync(clean);
    } catch {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(clean).catch(() => {});
      }
    }
    setCopied(true);
    if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
    copiedTimeoutRef.current = setTimeout(() => setCopied(false), 2500);
  };

  const handleNotifyIbanPayment = async () => {
    if (submitting || isAlreadyPaid) return;
    if (isPendingApproval) {
      appAlert.alert(t('matchPayment.pendingAlertTitle'), t('matchPayment.pendingAlertMsg'));
      return;
    }
    if (!userSlotKey) {
      appAlert.alert(t('matchPayment.notInSquadTitle'), t('matchPayment.notInSquadIbanMsg'));
      return;
    }

    setSubmitting(true);
    try {
      await dbService.updateSlotPayment(matchId, userSlotKey, false, 'pending_approval', 'iban');

      // Send automatic message to match room chat
      try {
        const senderName = user?.name || t('common.player');
        await dbService.sendMessage(`match_${matchId}`, {
          senderId: user?.uid || 'anon',
          senderName: senderName,
          senderAvatar: user?.avatar,
          text: t('matchPayment.chatIbanMsg', { name: senderName, amount: formatLocaleNumber(amount) })
        });
      } catch (chatErr) {
        console.warn('Ödeme sohbet mesajı gönderilemedi:', chatErr);
      }

      if (onSuccess) onSuccess('pending_approval');
      onClose();

      appAlert.alert(
        t('matchPayment.ibanSentTitle'),
        t('matchPayment.ibanSentMsg')
      );
    } catch (e) {
      console.error('Ödeme bildirme hatası:', e);
      appAlert.alert(t('common.error'), t('matchPayment.ibanErrorMsg'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectCashOnPitch = async () => {
    if (submitting || isAlreadyPaid) return;
    if (!userSlotKey) {
      appAlert.alert(t('matchPayment.notInSquadTitle'), t('matchPayment.notInSquadCashMsg'));
      return;
    }

    setSubmitting(true);
    try {
      await dbService.updateSlotPayment(matchId, userSlotKey, false, 'cash_on_pitch', 'cash');

      // Send automatic message to match room chat
      try {
        const senderName = user?.name || t('common.player');
        await dbService.sendMessage(`match_${matchId}`, {
          senderId: user?.uid || 'anon',
          senderName: senderName,
          senderAvatar: user?.avatar,
          text: t('matchPayment.chatCashMsg', { name: senderName, amount: formatLocaleNumber(amount) })
        });
      } catch (chatErr) {
        console.warn('Nakit sohbet mesajı gönderilemedi:', chatErr);
      }

      if (onSuccess) onSuccess('cash_on_pitch');
      onClose();

      appAlert.alert(
        t('matchPayment.cashSavedTitle'),
        t('matchPayment.cashSavedMsg')
      );
    } catch (e) {
      console.error('Nakit tercihi kaydetme hatası:', e);
      appAlert.alert(t('common.error'), t('matchPayment.cashErrorMsg'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity 
          style={StyleSheet.absoluteFillObject} 
          activeOpacity={1} 
          onPress={onClose} 
          accessibilityLabel={t('matchPayment.closeOverlayA11y')} 
        />
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <MaterialIcons name="sports-soccer" size={22} color={theme.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle} numberOfLines={1}>{t('matchPayment.headerTitle')}</Text>
                <Text style={styles.headerSub} numberOfLines={1}>{t('matchPayment.headerSub')}</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} accessibilityLabel={t('common.close')} accessibilityRole="button">
              <MaterialIcons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollView} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} bounces={true}>
            {/* Amount Summary */}
            <View style={[styles.summaryCard, isExempt && styles.summaryCardExempt]}>
              <Text style={styles.summaryLabel}>
                {isExempt ? t('matchPayment.gkExemptTitle') : t('matchPayment.perPlayerDueTitle')}
              </Text>
              <Text style={[styles.summaryAmount, isExempt && { color: theme.secondary }]}>
                {isExempt ? '0 ₺' : `${formatLocaleNumber(amount)} ₺`}
              </Text>
              <Text style={styles.summaryMatch} numberOfLines={1}>{displayMatchTitle}</Text>
              <View style={styles.badgeRow}>
                <MaterialIcons name="verified-user" size={13} color={theme.primary} />
                <Text style={styles.badgeText}>
                  {isExempt 
                    ? t('matchPayment.gkExemptBadge') 
                    : t('matchPayment.noCommissionBadge')}
                </Text>
              </View>
            </View>

            {isExempt ? (
              <View style={styles.exemptInfoBox}>
                <MaterialIcons name="sports-handball" size={32} color={theme.secondary} />
                <Text style={styles.exemptInfoTitle}>{t('matchPayment.exemptInfoTitle')}</Text>
                <Text style={styles.exemptInfoDesc}>
                  {t('matchPayment.exemptInfoDesc')}
                </Text>
              </View>
            ) : isAlreadyPaid ? (
              <View style={styles.exemptInfoBox}>
                <MaterialIcons name="check-circle" size={36} color={theme.primary} />
                <Text style={[styles.exemptInfoTitle, { color: theme.primary }]}>{t('matchPayment.paidInfoTitle')}</Text>
                <Text style={styles.exemptInfoDesc}>
                  {t('matchPayment.paidInfoDesc')}
                </Text>
              </View>
            ) : (
              <>
                {/* 1. SEÇENEK: KAPTANIN IBAN'INA GÖNDER */}
                <View style={styles.sectionBox}>
                  <View style={styles.sectionHeaderRow}>
                    <MaterialIcons name="account-balance" size={20} color={theme.primary} />
                    <Text style={styles.sectionTitle}>{t('matchPayment.option1Title')}</Text>
                  </View>

                  {hasOrganizerIban ? (
                    <View style={styles.ibanCard}>
                      <View style={styles.ibanTopRow}>
                        <View>
                          <Text style={styles.bankLabel}>{t('matchPayment.bankLabel')}</Text>
                          <Text style={styles.bankValue}>{organizerBankName || t('matchPayment.defaultBank')}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.bankLabel}>{t('matchPayment.accountHolderLabel')}</Text>
                          <Text style={styles.bankValue}>{organizerIbanName || displayOrganizerName}</Text>
                        </View>
                      </View>

                      <View style={styles.ibanNumberBox}>
                        <Text style={styles.ibanNumberText} selectable>
                          {formatIban(organizerIban)}
                        </Text>
                      </View>

                      <TouchableOpacity 
                        style={[styles.copyIbanBtn, copied && styles.copyIbanBtnDone]} 
                        onPress={handleCopyIban}
                        activeOpacity={0.8}
                      >
                        <MaterialIcons name={copied ? "check" : "content-copy"} size={16} color={copied ? (theme.onSecondary || theme.onPrimary) : theme.onPrimary} />
                        <Text style={[styles.copyIbanText, copied && { color: theme.onSecondary || theme.onPrimary }]}>
                          {copied ? t('matchPayment.ibanCopiedBtn') : t('matchPayment.copyIbanBtn')}
                        </Text>
                      </TouchableOpacity>

                      <View style={styles.tipBox}>
                        <MaterialIcons name="info-outline" size={14} color={theme.textMuted} />
                        <Text style={styles.tipText}>
                          {t('matchPayment.fastTipPrefix')}
                          <Text style={{ color: theme.primary, fontWeight: 'bold' }}>{`"${user?.name || t('matchPayment.yourNameFallback')}"`}</Text>
                          {t('matchPayment.fastTipSuffix')}
                        </Text>
                      </View>

                      <TouchableOpacity 
                        style={[styles.notifyBtn, (submitting || isPendingApproval) && { opacity: 0.7 }]}
                        onPress={handleNotifyIbanPayment}
                        disabled={submitting || isPendingApproval}
                        activeOpacity={0.85}
                      >
                        <MaterialIcons name={isPendingApproval ? "hourglass-top" : "send"} size={16} color={theme.onSecondary || theme.onPrimary} />
                        <Text style={styles.notifyBtnText}>
                          {submitting
                            ? t('matchPayment.sendingBtn')
                            : isPendingApproval
                              ? t('matchPayment.pendingApprovalBtn')
                              : t('matchPayment.notifyPaidBtn')}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={styles.noIbanBox}>
                      <MaterialIcons name="info-outline" size={24} color={theme.textMuted} />
                      <Text style={styles.noIbanTitle}>{t('matchPayment.noIbanTitle')}</Text>
                      <Text style={styles.noIbanSub}>
                        {t('matchPayment.noIbanSub', { name: displayOrganizerName })}
                      </Text>
                    </View>
                  )}
                </View>

                {/* 2. SEÇENEK: SAHADA NAKİT ÖDEME */}
                <View style={styles.sectionBox}>
                  <View style={styles.sectionHeaderRow}>
                    <MaterialIcons name="payments" size={20} color={theme.secondary} />
                    <Text style={styles.sectionTitle}>{t('matchPayment.option2Title')}</Text>
                  </View>
                  <Text style={styles.cashDesc}>
                    {t('matchPayment.cashDesc', { amount: formatLocaleNumber(amount) })}
                  </Text>

                  <TouchableOpacity 
                    style={[styles.cashBtn, submitting && { opacity: 0.7 }]}
                    onPress={handleSelectCashOnPitch}
                    disabled={submitting}
                    activeOpacity={0.85}
                  >
                    <MaterialIcons name="handshake" size={18} color={theme.secondary} />
                    <Text style={styles.cashBtnText}>
                      {t('matchPayment.cashBtn')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const useStyles = (theme: any) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: Platform.OS === 'web' ? 'center' : 'flex-end',
    alignItems: 'center',
    padding: Platform.OS === 'web' ? 20 : 0,
  },
  modalContent: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: theme.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderBottomLeftRadius: Platform.OS === 'web' ? 24 : 0,
    borderBottomRightRadius: Platform.OS === 'web' ? 24 : 0,
    maxHeight: '88%',
    flexShrink: 1,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    overflow: 'hidden',
    flexDirection: 'column',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  headerTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 15,
    color: theme.text,
    letterSpacing: 0.3,
  },
  headerSub: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.primary,
    letterSpacing: 0.6,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: theme.surfaceContainerHighest,
  },
  scrollView: {
    flex: 1,
  },
  body: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: Platform.OS === 'ios' ? 40 : 28,
    gap: 14,
  },
  summaryCard: {
    backgroundColor: `${theme.primary}12`,
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: `${theme.primary}30`,
  },
  summaryCardExempt: {
    backgroundColor: `${theme.secondary}12`,
    borderColor: `${theme.secondary}30`,
  },
  summaryLabel: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.textMuted,
    letterSpacing: 1,
  },
  summaryAmount: {
    fontFamily: Fonts.headlineBold,
    fontSize: 34,
    color: theme.primary,
    marginVertical: 4,
  },
  summaryMatch: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.text,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    backgroundColor: `${theme.primary}1A`,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.primary,
  },
  exemptInfoBox: {
    padding: 24,
    borderRadius: 16,
    backgroundColor: theme.surfaceContainerHighest,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  exemptInfoTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 16,
    color: theme.text,
  },
  exemptInfoDesc: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: theme.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  sectionBox: {
    backgroundColor: theme.surfaceContainerHighest,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.text,
    letterSpacing: 0.5,
  },
  ibanCard: {
    backgroundColor: theme.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.border,
    gap: 10,
  },
  ibanTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bankLabel: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
  },
  bankValue: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.text,
  },
  ibanNumberBox: {
    backgroundColor: theme.surfaceContainerHighest,
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    alignItems: 'center',
  },
  ibanNumberText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.primary,
    letterSpacing: 1,
  },
  copyIbanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.primary,
    paddingVertical: 10,
    borderRadius: 8,
  },
  copyIbanBtnDone: {
    backgroundColor: theme.secondary,
  },
  copyIbanText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.onPrimary,
  },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  tipText: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    flex: 1,
    lineHeight: 15,
  },
  notifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.secondary,
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 4,
  },
  notifyBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.onSecondary || '#ffffff',
    letterSpacing: 0.5,
  },
  noIbanBox: {
    padding: 16,
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    gap: 6,
  },
  noIbanTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.text,
  },
  noIbanSub: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
  cashDesc: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
    lineHeight: 17,
  },
  cashBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: `${theme.secondary}20`,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.secondary,
  },
  cashBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.secondary,
    letterSpacing: 0.5,
  },
});
