import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ScrollView, Switch, Alert, Platform, Linking, Image, ActivityIndicator, TouchableWithoutFeedback } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Fonts, THEMES, ThemeType } from '@/constants/theme';
import { Bouncable } from '@/components/Bouncable';
import { AppModal } from '@/components/AppModal';
import { CustomInput } from '@/components/CustomInput';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation } from '@/context/LanguageContext';
import { useAuth } from '@/hooks/use-auth';
import { usePwaInstall } from '@/hooks/use-pwa-install';
import { authService, getAuthErrorMessage } from '@/services/authService';
import { dbService } from '@/services/dbService';
import { appAlert } from '@/services/appAlert';
import { safeBack } from '@/utils/navigation';
import Constants from 'expo-constants';

const NOTIFS_STORAGE_KEY = '@hiv_notifications_enabled';

export default function SettingsScreen() {
  const router = useRouter();
  const { theme, currentTheme, setTheme } = useTheme();
  const { t, language, setLanguage } = useTranslation();
  const { user, logout, unblockUser } = useAuth();
  const { isInstalled, promptInstall } = usePwaInstall();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [reauthModalVisible, setReauthModalVisible] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthError, setReauthError] = useState('');

  const [blockedModalVisible, setBlockedModalVisible] = useState(false);
  const [blockedProfiles, setBlockedProfiles] = useState<Array<{ id: string; name: string; avatar?: string }>>([]);
  const [loadingBlocked, setLoadingBlocked] = useState(false);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  const blockedUids = user?.blockedUsers || [];

  const remoteNotificationsEnabled = (user as { notificationsEnabled?: boolean } | null)?.notificationsEnabled;

  useEffect(() => {
    AsyncStorage.getItem(NOTIFS_STORAGE_KEY).then((val) => {
      if (val !== null) {
        setNotificationsEnabled(val === 'true');
      } else if (typeof remoteNotificationsEnabled === 'boolean') {
        setNotificationsEnabled(remoteNotificationsEnabled);
      }
    }).catch(() => {});
  }, [remoteNotificationsEnabled]);

  const loadBlockedProfiles = useCallback(async (uids: string[]) => {
    const cleanUids = Array.from(new Set((uids || []).filter(Boolean)));
    if (cleanUids.length === 0) {
      setBlockedProfiles([]);
      setLoadingBlocked(false);
      return;
    }

    setLoadingBlocked(true);
    try {
      const profiles = await dbService.getBlockedUsersProfiles(cleanUids);
      const profileMap = new Map(profiles.map((p) => [p.id, p]));
      const merged = cleanUids.map((uid) =>
        profileMap.get(uid) || { id: uid, name: t('settings.blockedUserFallback') }
      );
      setBlockedProfiles(merged);
    } catch {
      setBlockedProfiles(
        cleanUids.map((uid) => ({ id: uid, name: t('settings.blockedUserFallback') }))
      );
    } finally {
      setLoadingBlocked(false);
    }
  }, [t]);

  const handleOpenBlockedUsers = () => {
    setBlockedModalVisible(true);
    loadBlockedProfiles(blockedUids);
  };

  const handleUnblockFromList = async (targetUid: string) => {
    if (!targetUid || unblockingId) return;
    setUnblockingId(targetUid);
    try {
      await unblockUser(targetUid);
      setBlockedProfiles((prev) => prev.filter((item) => item.id !== targetUid));
      appAlert.alert(t('ugc.unblock'), t('ugc.unblockSuccess'));
    } catch {
      appAlert.alert(t('common.error'), t('settings.unblockError'));
    } finally {
      setUnblockingId(null);
    }
  };

  const handleToggleNotifications = async (val: boolean) => {
    setNotificationsEnabled(val);
    try {
      await AsyncStorage.setItem(NOTIFS_STORAGE_KEY, String(val));
    } catch (e) {
      console.warn('Bildirim tercihi kaydedilemedi:', e);
    }
    if (user?.uid) {
      dbService.updateUserProfile(user.uid, { notificationsEnabled: val }).catch(() => {});
    }
  };

  const handleLogout = () => {
    if (isLoggingOut) return;
    appAlert.confirm(
      t('settings.logoutConfirmTitle'),
      t('settings.logoutConfirmMsg'),
      async () => {
        if (isLoggingOut) return;
        setIsLoggingOut(true);
        try {
          await logout();
          router.replace('/login');
        } finally {
          setIsLoggingOut(false);
        }
      },
      { confirmText: t('settings.logoutConfirmAction'), cancelText: t('common.cancel'), destructive: true }
    );
  };

  const executeDeleteAccount = async (password?: string) => {
    if (isDeleting) return;
    setIsDeleting(true);
    setReauthError('');
    try {
      await authService.deleteUserAccount(password);
      setReauthModalVisible(false);
      setReauthPassword('');
      await logout();
      appAlert.alert(t('settings.accountDeletedTitle'), t('settings.accountDeletedMsg'), [
        { text: t('common.ok'), onPress: () => router.replace('/login') },
      ]);
      router.replace('/login');
    } catch (err: any) {
      if (err?.code === 'auth/requires-recent-login') {
        setReauthPassword('');
        setReauthError('');
        setReauthModalVisible(true);
        return;
      }
      const errMsg = getAuthErrorMessage(err);
      if (reauthModalVisible) {
        setReauthError(errMsg);
      } else {
        appAlert.alert(t('common.error'), errMsg);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteAccount = () => {
    if (isDeleting) return;
    appAlert.confirm(
      t('settings.deleteConfirmTitle'),
      t('settings.deleteConfirmMsg'),
      () => executeDeleteAccount(),
      { confirmText: t('settings.deleteConfirmAction'), cancelText: t('settings.deleteCancelAction'), destructive: true }
    );
  };

  const renderSettingRow = (icon: any, title: string, subtitle?: string, action?: () => void, rightElement?: React.ReactNode) => (
    <Bouncable style={styles.settingRow} onPress={action} disabled={!action}>
      <View style={styles.settingIconBox}>
        <MaterialIcons name={icon} size={22} color={theme.primary} />
      </View>
      <View style={styles.settingTextCol}>
        <Text style={styles.settingTitle}>{title}</Text>
        {subtitle && <Text style={styles.settingSubtitle}>{subtitle}</Text>}
      </View>
      {rightElement || (
        action ? <MaterialIcons name="chevron-right" size={24} color={theme.secondary} /> : null
      )}
    </Bouncable>
  );

  const themeOptions = Object.keys(THEMES) as ThemeType[];

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => safeBack(router, '/(tabs)/profile')} accessibilityLabel={t('settings.backA11y')} accessibilityRole="button">
          <MaterialIcons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('settings.headerTitle')}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
        
        <Text style={styles.sectionTitle}>{t('settings.sectionAccount')}</Text>
        <View style={styles.sectionCard}>
          {renderSettingRow('person', t('settings.editProfileTitle'), t('settings.editProfileSub'), () => router.push('/edit-profile'))}
          <View style={styles.divider} />
          {renderSettingRow('lock', t('settings.changePasswordTitle'), t('settings.changePasswordSub'), () => {
            if (Platform.OS === 'ios' && typeof Alert.prompt === 'function') {
              Alert.prompt(
                t('settings.changePasswordTitle'),
                t('settings.changePasswordPromptMsg'),
                async (newPass) => {
                  if (!newPass || newPass.length < 6) {
                    appAlert.alert(t('settings.invalidPasswordTitle'), t('settings.invalidPasswordMsg'));
                    return;
                  }
                  try {
                    await authService.changePassword(newPass);
                    appAlert.alert(t('common.success'), t('settings.passwordUpdatedMsg'));
                  } catch (err: any) {
                    appAlert.alert(t('common.error'), getAuthErrorMessage(err));
                  }
                },
                'secure-text'
              );
            } else {
              router.push('/forgot-password');
            }
          })}
          <View style={styles.divider} />
          {renderSettingRow(
            'block',
            t('settings.blockedUsersTitle'),
            blockedUids.length > 0
              ? t('settings.blockedUsersCount', { count: blockedUids.length })
              : t('settings.blockedUsersNone'),
            handleOpenBlockedUsers,
            blockedUids.length > 0 ? (
              <View style={styles.countRowRight}>
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{blockedUids.length}</Text>
                </View>
                <MaterialIcons name="chevron-right" size={24} color={theme.secondary} />
              </View>
            ) : undefined
          )}
        </View>

        <Text style={styles.sectionTitle}>{t('settings.sectionPreferences')}</Text>
        <View style={styles.sectionCard}>
          {renderSettingRow(
            'notifications', 
            t('settings.notificationsTitle'), 
            t('settings.notificationsSub'), 
            undefined,
            <Switch 
              value={notificationsEnabled} 
              onValueChange={handleToggleNotifications}
              trackColor={{ false: theme.surfaceContainerHighest, true: `${theme.primary}66` }}
              thumbColor={notificationsEnabled ? theme.primary : theme.textMuted}
            />
          )}
          <View style={styles.divider} />
          {renderSettingRow(
            'language',
            t('settings.languageTitle'),
            t('settings.languageSub'),
            undefined,
            <View style={styles.langPillGroup}>
              <TouchableOpacity
                style={[styles.langPillBtn, language === 'en' && styles.langPillBtnActive]}
                onPress={() => setLanguage('en')}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={t('settings.languageEn')}
                accessibilityState={{ selected: language === 'en' }}
              >
                <Text style={[styles.langPillText, language === 'en' && styles.langPillTextActive]}>
                  {t('settings.languageEn')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.langPillBtn, language === 'tr' && styles.langPillBtnActive]}
                onPress={() => setLanguage('tr')}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={t('settings.languageTr')}
                accessibilityState={{ selected: language === 'tr' }}
              >
                <Text style={[styles.langPillText, language === 'tr' && styles.langPillTextActive]}>
                  {t('settings.languageTr')}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <Text style={styles.sectionTitle}>{t('settings.sectionTheme')}</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 8, marginHorizontal: -16 }}
          contentContainerStyle={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16 }}
        >
          {themeOptions.map((themeKey) => (
            <TouchableOpacity 
              key={themeKey}
              style={[styles.themeOption, currentTheme === themeKey && styles.themeOptionActive]}
              onPress={() => setTheme(themeKey)}
            >
              <View style={[styles.themePreview, { backgroundColor: THEMES[themeKey].background }]}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: THEMES[themeKey].primary }} />
              </View>
              <Text style={[styles.themeName, currentTheme === themeKey && { color: theme.primary }]}>
                {themeKey.replace(/-/g, ' ').toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {Platform.OS === 'web' && (
          <>
            <Text style={styles.sectionTitle}>{t('settings.sectionApp')}</Text>
            <View style={styles.sectionCard}>
              {renderSettingRow(
                isInstalled ? 'check-circle' : 'get-app',
                isInstalled ? t('settings.appInstalledTitle') : t('settings.appInstallTitle'),
                isInstalled ? t('settings.appInstalledSub') : t('settings.appInstallSub'),
                !isInstalled ? () => promptInstall() : undefined
              )}
            </View>
          </>
        )}

        <Text style={styles.sectionTitle}>{t('settings.sectionOther')}</Text>
        <View style={styles.sectionCard}>
          {renderSettingRow('privacy-tip', t('settings.privacyPolicyTitle'), '', () => router.push('/privacy' as any))}
          <View style={styles.divider} />
          {renderSettingRow('description', t('settings.termsTitle'), '', () => router.push('/terms' as any))}
          <View style={styles.divider} />
          {renderSettingRow(
            'help-outline', 
            t('settings.helpSupportTitle'), 
            'barandivatyali@gmail.com', 
            () => {
              Linking.openURL('mailto:barandivatyali@gmail.com').catch(() => {
                appAlert.alert(t('settings.helpSupportTitle'), t('settings.helpSupportFallbackMsg'));
              });
            }
          )}
        </View>

        <Bouncable style={[styles.logoutBtn, isLoggingOut && { opacity: 0.6 }]} onPress={handleLogout} disabled={isLoggingOut}>
          <MaterialIcons name="logout" size={20} color={theme.error} />
          <Text style={styles.logoutText}>{isLoggingOut ? t('settings.loggingOutBtn') : t('settings.logoutBtn')}</Text>
        </Bouncable>

        <TouchableOpacity style={styles.deleteAccountBtn} onPress={handleDeleteAccount} disabled={isDeleting}>
          <Text style={styles.deleteAccountText}>{isDeleting ? t('settings.deletingAccountBtn') : t('settings.deleteAccountBtn')}</Text>
        </TouchableOpacity>

        <Text style={styles.versionText}>{t('settings.versionLabel', { version: Constants.expoConfig?.version || '1.0.0' })}</Text>

      </ScrollView>

      <AppModal
        visible={blockedModalVisible}
        transparent
        animationType="fade"
        onClose={() => setBlockedModalVisible(false)}
        onRequestClose={() => setBlockedModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableWithoutFeedback onPress={() => setBlockedModalVisible(false)}>
            <View style={StyleSheet.absoluteFillObject} />
          </TouchableWithoutFeedback>
          <View style={styles.blockedModalBox}>
            <View style={styles.blockedModalHeader}>
              <View style={styles.blockedModalTitleRow}>
                <View style={styles.blockedModalIcon}>
                  <MaterialIcons name="block" size={18} color={theme.error} />
                </View>
                <Text style={styles.blockedModalTitle}>{t('settings.blockedUsersModalTitle')}</Text>
              </View>
              <TouchableOpacity
                style={styles.blockedModalCloseBtn}
                onPress={() => setBlockedModalVisible(false)}
                accessibilityLabel={t('common.close')}
                accessibilityRole="button"
              >
                <MaterialIcons name="close" size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={styles.blockedModalDesc}>{t('settings.blockedUsersModalDesc')}</Text>

            {loadingBlocked ? (
              <View style={styles.blockedEmptyWrap}>
                <ActivityIndicator size="small" color={theme.primary} />
                <Text style={styles.blockedEmptySub}>{t('settings.blockedUsersLoading')}</Text>
              </View>
            ) : blockedProfiles.length === 0 ? (
              <View style={styles.blockedEmptyWrap}>
                <MaterialIcons name="verified-user" size={36} color={theme.primary} />
                <Text style={styles.blockedEmptyTitle}>{t('settings.blockedUsersEmptyTitle')}</Text>
                <Text style={styles.blockedEmptySub}>{t('settings.blockedUsersEmptySub')}</Text>
              </View>
            ) : (
              <ScrollView style={styles.blockedListScroll} showsVerticalScrollIndicator={false}>
                <View style={styles.blockedList}>
                  {blockedProfiles.map((item) => {
                    const isUnblocking = unblockingId === item.id;
                    return (
                      <View key={item.id} style={styles.blockedUserRow}>
                        {item.avatar ? (
                          <Image source={{ uri: item.avatar }} style={styles.blockedUserAvatar} />
                        ) : (
                          <View style={[styles.blockedUserAvatar, styles.blockedUserAvatarFallback]}>
                            <MaterialIcons name="person" size={20} color={theme.textMuted} />
                          </View>
                        )}
                        <Text style={styles.blockedUserName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <TouchableOpacity
                          style={[styles.unblockRowBtn, isUnblocking && { opacity: 0.6 }]}
                          onPress={() => handleUnblockFromList(item.id)}
                          disabled={isUnblocking || Boolean(unblockingId)}
                          activeOpacity={0.85}
                        >
                          {isUnblocking ? (
                            <ActivityIndicator size="small" color={theme.onPrimary} />
                          ) : (
                            <Text style={styles.unblockRowBtnText}>{t('ugc.unblock')}</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </AppModal>

      <AppModal
        visible={reauthModalVisible}
        transparent
        animationType="fade"
        onClose={() => { if (!isDeleting) setReauthModalVisible(false); }}
        onRequestClose={() => { if (!isDeleting) setReauthModalVisible(false); }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>{t('settings.reauthTitle')}</Text>
            <Text style={styles.modalDesc}>
              {t('settings.reauthDesc')}
            </Text>
            <CustomInput
              icon="lock"
              value={reauthPassword}
              onChangeText={(val) => {
                setReauthPassword(val);
                if (reauthError) setReauthError('');
              }}
              placeholder={t('settings.reauthPlaceholder')}
              isPassword
              error={reauthError || undefined}
            />
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                disabled={isDeleting}
                onPress={() => {
                  setReauthModalVisible(false);
                  setReauthPassword('');
                  setReauthError('');
                }}
              >
                <Text style={styles.modalCancelText}>{t('settings.reauthCancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, (isDeleting || !reauthPassword) && { opacity: 0.6 }]}
                disabled={isDeleting || !reauthPassword}
                onPress={() => executeDeleteAccount(reauthPassword)}
              >
                <Text style={styles.modalConfirmText}>{isDeleting ? t('settings.reauthDeleting') : t('settings.reauthConfirm')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </AppModal>
    </SafeAreaView>
  );
}

const createStyles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 16,
    color: theme.text,
    letterSpacing: 1,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  sectionTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.secondary,
    letterSpacing: 1,
    marginTop: 24,
    marginBottom: 8,
    paddingHorizontal: 8,
  },
  sectionCard: {
    backgroundColor: theme.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    overflow: 'hidden',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  settingIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: `${theme.primary}15`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingTextCol: {
    flex: 1,
  },
  settingTitle: {
    fontFamily: Fonts.headline,
    fontSize: 15,
    color: theme.text,
    marginBottom: 2,
  },
  settingSubtitle: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: theme.border,
    marginLeft: 60,
  },
  langPillGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surfaceContainer,
    borderRadius: 999,
    padding: 3,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    gap: 2,
  },
  langPillBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  langPillBtnActive: {
    backgroundColor: theme.primary,
  },
  langPillText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.textMuted,
  },
  langPillTextActive: {
    color: theme.onPrimary,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: `${theme.error}15`,
    borderWidth: 1,
    borderColor: `${theme.error}40`,
    borderRadius: 16,
    padding: 16,
    marginTop: 32,
    gap: 8,
  },
  logoutText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.error,
    letterSpacing: 1,
  },
  deleteAccountBtn: {
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 8,
  },
  deleteAccountText: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: theme.textMuted,
    textDecorationLine: 'underline',
  },
  versionText: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
    textAlign: 'center',
    marginTop: 16,
  },
  themeOption: {
    width: 90,
    alignItems: 'center',
    gap: 8,
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  themeOptionActive: {
    borderColor: theme.primary,
    backgroundColor: `${theme.primary}10`,
  },
  themePreview: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeName: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.textMuted,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalBox: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: theme.surfaceContainer,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.border,
    gap: 12,
  },
  modalTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 16,
    color: theme.error,
    letterSpacing: 0.5,
  },
  modalDesc: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: theme.textMuted,
    lineHeight: 19,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: theme.surfaceContainerHighest,
    alignItems: 'center',
  },
  modalCancelText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.text,
  },
  modalConfirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: theme.error,
    alignItems: 'center',
  },
  modalConfirmText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: '#ffffff',
  },
  countRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  countBadge: {
    backgroundColor: `${theme.error}20`,
    borderWidth: 1,
    borderColor: `${theme.error}45`,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  countBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.error,
  },
  blockedModalBox: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    backgroundColor: theme.surface,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.border,
    gap: 12,
  },
  blockedModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  blockedModalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  blockedModalIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: `${theme.error}18`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockedModalTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 15,
    color: theme.text,
    letterSpacing: 0.4,
  },
  blockedModalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.surfaceContainerHighest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockedModalDesc: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
    lineHeight: 18,
  },
  blockedEmptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    paddingHorizontal: 12,
    gap: 8,
  },
  blockedEmptyTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.text,
    textAlign: 'center',
  },
  blockedEmptySub: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  blockedListScroll: {
    maxHeight: 340,
  },
  blockedList: {
    gap: 10,
  },
  blockedUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.surfaceContainer,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    borderRadius: 14,
    padding: 12,
  },
  blockedUserAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.surfaceContainerHighest,
  },
  blockedUserAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockedUserName: {
    flex: 1,
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.text,
  },
  unblockRowBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    minWidth: 74,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unblockRowBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.onPrimary,
  },
});
