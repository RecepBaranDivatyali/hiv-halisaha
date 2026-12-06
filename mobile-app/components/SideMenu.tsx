import React from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Image, Animated, Platform, Linking, ScrollView } from 'react-native';
import { AppModal as Modal } from '@/components/AppModal';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useRouter, usePathname } from 'expo-router';
import { useAuth } from '@/hooks/use-auth';
import { checkIsAdmin } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation } from '@/context/LanguageContext';
import { translateLevel } from '@/i18n';
import { usePwaInstall } from '@/hooks/use-pwa-install';
import { appAlert } from '@/services/appAlert';

interface SideMenuProps {
  visible: boolean;
  onClose: () => void;
  onOpenGuide?: () => void;
  onOpenNotifications?: () => void;
}

export const SideMenu: React.FC<SideMenuProps> = ({ visible, onClose, onOpenGuide, onOpenNotifications }) => {
  const { theme } = useTheme();
  const { t, language, setLanguage } = useTranslation();
  const styles = useStyles(theme);
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { isInstalled, promptInstall } = usePwaInstall();
  const [loggingOut, setLoggingOut] = React.useState(false);

  const slideAnim = React.useRef(new Animated.Value(-280)).current;
  const fadeAnim = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    if (visible) {
      slideAnim.setValue(-280);
      fadeAnim.setValue(0);
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 250,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();
    }
  }, [visible, slideAnim, fadeAnim]);

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: -280,
        duration: 200,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(() => {
      onClose();
    });
  };

  interface MenuItem {
    label: string;
    icon: string;
    route?: string;
    action?: string;
    active?: boolean;
    soon?: boolean;
  }

  const isUserAdmin = checkIsAdmin(user?.email, user?.role);

  const menuItems: MenuItem[] = [
    { label: t('sideMenu.profile'), icon: 'person', route: '/(tabs)/profile', active: pathname?.includes('profile') },
    { label: t('sideMenu.notifications'), icon: 'notifications', action: 'notifications' },
    { label: t('sideMenu.settings'), icon: 'settings', route: '/settings', active: pathname?.includes('settings') },
    ...(Platform.OS === 'web' && !isInstalled ? [{ label: t('sideMenu.installApp'), icon: 'get-app', action: 'install' }] : []),
    { label: t('sideMenu.howToUse'), icon: 'help', action: 'guide' },
  ];

  const handleNavigate = (item: MenuItem) => {
    if (item.action === 'install') {
      promptInstall();
      return;
    }
    if (item.action === 'notifications') {
      onClose();
      if (onOpenNotifications) {
        onOpenNotifications();
      } else {
        appAlert.alert(t('sideMenu.notificationsTitle'), t('sideMenu.noNotifications'));
      }
      return;
    }
    if (item.action === 'guide') {
      onClose();
      if (onOpenGuide) onOpenGuide();
      return;
    }
    if (item.action === 'admin') {
      onClose();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
        if (isLocal && window.location.port === '8081') {
          window.open('http://localhost:5173', '_blank');
        } else {
          window.location.href = '/admin';
        }
      } else {
        Linking.openURL('https://hiv-halisaha.vercel.app/admin');
      }
      return;
    }
    if (item.route) {
      router.push(item.route as any);
      onClose();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleClose}
    >
      <View style={styles.overlay}>
        {/* Fullscreen Backdrop (Dark Veil) */}
        <Animated.View style={[styles.backdropWrapper, { opacity: fadeAnim }]}>
          <TouchableOpacity 
            style={styles.backdrop} 
            activeOpacity={1} 
            onPress={handleClose} 
            accessibilityLabel={t('sideMenu.closeMenuA11y')}
          />
        </Animated.View>

        {/* Drawer Slides Smoothly from LEFT */}
        <Animated.View style={[styles.drawer, { transform: [{ translateX: slideAnim }] }]}>
          <ScrollView
            contentContainerStyle={styles.drawerScroll}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <View>
              {/* Header: Language Switcher & Close Button */}
              <View style={styles.header}>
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
                <TouchableOpacity style={styles.closeBtn} onPress={handleClose} accessibilityLabel={t('common.close')}>
                  <MaterialIcons name="close" size={18} color={theme.text} />
                </TouchableOpacity>
              </View>

              {/* User Profile */}
              <View style={styles.profileSection}>
                <View style={styles.avatarWrapper}>
                  <View style={styles.avatarBorder}>
                    <Image 
                      source={{ uri: user?.avatar || 'https://lh3.googleusercontent.com/aida-public/AB6AXuDmL5Hz5EJOWErh6AR8u9TjkJdGlp59VyudXCdt-0qrvris37DncsucN9d3WVAIfgM0woMTEEk-pP8Q5RGlqgm2JhZvt-QpZW6zMs29QUq1PnXZDgQhkS0v8jkJHRHGJRg114RpCo09yyL_w7PmiICIU-dlZ4qsb21WWDvr2QDUXk82sNqxgNK--BOb1nRROMskro5IlO--TYYeuXDPeznabVwYIaZ1BOChS3YuHQ98iMHna5Lv975P8F01HCX7lhZDzEKnS1YIpUHG' }} 
                      style={styles.avatar} 
                    />
                  </View>
                  <View style={styles.proBadge}>
                    <Text style={styles.proBadgeText}>PRO</Text>
                  </View>
                </View>
                <View style={styles.profileText}>
                  <Text style={styles.userName} numberOfLines={1}>{user?.name || t('sideMenu.defaultUser')}</Text>
                  <View style={styles.levelRow}>
                    <View style={styles.levelBadge}><Text style={styles.levelBadgeText}>{user?.level ? translateLevel(user.level) : t('sideMenu.defaultLevel')}</Text></View>
                    <Text style={styles.memberText}>{t('sideMenu.memberBadge')}</Text>
                  </View>
                </View>
              </View>

              {/* Navigation */}
              <View style={styles.nav}>
                {menuItems.map((item, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={[
                      styles.navItem, 
                      item.active && { backgroundColor: theme.surface, borderLeftWidth: 3, borderLeftColor: theme.primary },
                    ]}
                    onPress={() => handleNavigate(item)}
                    activeOpacity={0.7}
                  >
                    <MaterialIcons 
                      name={item.icon as any} 
                      size={18} 
                      color={item.active || item.action === 'guide' ? theme.primary : theme.textMuted} 
                    />
                    <Text style={[
                      styles.navLabel, 
                      { color: item.active || item.action === 'guide' ? theme.primary : theme.textMuted }
                    ]}>
                      {item.label}
                    </Text>
                    {item.soon && (
                      <View style={styles.soonBadge}>
                        <Text style={styles.soonBadgeText}>{t('sideMenu.soon')}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Footer */}
            <View style={styles.footer}>
              {isUserAdmin && (
                <TouchableOpacity 
                  style={styles.adminFooterBtn} 
                  onPress={() => handleNavigate({ label: t('sideMenu.adminPanel'), icon: 'admin-panel-settings', action: 'admin' })}
                  activeOpacity={0.7}
                >
                  <MaterialIcons name="admin-panel-settings" size={18} color={theme.textMuted} />
                  <Text style={styles.adminFooterLabel}>{t('sideMenu.adminPanel')}</Text>
                  <MaterialIcons name="open-in-new" size={14} color={theme.textMuted} style={{ marginLeft: 'auto' }} />
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.logoutBtn, loggingOut && { opacity: 0.6 }]}
                disabled={loggingOut}
                accessibilityRole="button"
                accessibilityLabel={t('sideMenu.logout')}
                onPress={async () => {
                  if (loggingOut) return;
                  setLoggingOut(true);
                  try {
                    await logout();
                    onClose();
                    router.replace('/login');
                  } catch {
                    appAlert.alert(t('common.error'), t('sideMenu.logoutError'));
                  } finally {
                    setLoggingOut(false);
                  }
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.logoutLabel}>{t('sideMenu.logout')}</Text>
                <MaterialIcons name="logout" size={18} color={theme.error} />
              </TouchableOpacity>
              
              <View style={styles.brandRow}>
                <Text style={styles.brandNoir}>{t('app.shortName')}</Text>
                <Text style={styles.version}>{t('sideMenu.versionText')}</Text>
              </View>
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
};

const useStyles = (theme: any) => StyleSheet.create({
  overlay: { 
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  backdropWrapper: { 
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
    zIndex: 1,
  },
  backdrop: { 
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  drawer: { 
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    width: 280, 
    maxWidth: '80%', 
    height: '100%', 
    backgroundColor: theme.background,
    borderRightWidth: 1,
    borderRightColor: `${theme.border}33`,
    zIndex: 10,
    shadowColor: '#000',
    shadowOffset: { width: 6, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 20,
  },
  drawerScroll: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  header: { paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, marginTop: 4 },
  closeBtn: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surfaceContainerHighest },
  profileSection: { paddingHorizontal: 16, marginBottom: 14 },
  avatarWrapper: { position: 'relative', width: 54, height: 54, marginBottom: 8 },
  avatarBorder: { width: 54, height: 54, borderRadius: 27, borderWidth: 2, padding: 2, borderColor: theme.primary },
  avatar: { width: '100%', height: '100%', borderRadius: 25 },
  proBadge: { position: 'absolute', bottom: -2, right: -2, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 3, backgroundColor: theme.primary },
  proBadgeText: { color: theme.onPrimary, fontSize: 8, fontFamily: Fonts.headlineBold, fontStyle: 'italic' },
  profileText: { gap: 2 },
  userName: { fontSize: 16, fontFamily: Fonts.headlineBold, letterSpacing: -0.3, color: theme.text },
  levelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 },
  levelBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: theme.surfaceContainerHighest },
  levelBadgeText: { fontSize: 9, fontFamily: Fonts.headlineBold, color: theme.primary },
  memberText: { fontSize: 8, fontFamily: Fonts.headlineBold, letterSpacing: 0.8, color: theme.textMuted },
  nav: { 
    paddingVertical: 6, 
    borderTopWidth: 1, 
    borderBottomWidth: 1, 
    borderTopColor: theme.borderSubtle, 
    borderBottomColor: theme.borderSubtle,
    gap: 2,
  },
  navItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 8, marginHorizontal: 4 },
  navLabel: { fontSize: 11, fontFamily: Fonts.headlineBold, letterSpacing: 1 },
  footer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, gap: 10 },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, backgroundColor: theme.surface, borderColor: `${theme.error}33` },
  logoutLabel: { fontSize: 11, fontFamily: Fonts.headlineBold, letterSpacing: 1, color: theme.error },
  brandRow: { alignItems: 'center', gap: 2 },
  brandNoir: { fontSize: 13, fontFamily: Fonts.headlineBold, fontStyle: 'italic', letterSpacing: -0.5, opacity: 0.4, color: theme.primary },
  version: { fontSize: 8, fontFamily: Fonts.headlineBold, letterSpacing: 0.8, opacity: 0.5, color: theme.textMuted },
  langPill: { flexDirection: 'row', borderRadius: 999, borderWidth: 1, borderColor: theme.borderSubtle, backgroundColor: theme.surfaceContainerHighest, padding: 2 },
  langSeg: { minWidth: 36, minHeight: 24, paddingHorizontal: 8, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  langSegText: { fontSize: 10, fontFamily: Fonts.headlineBold, letterSpacing: 0.8 },
  soonBadge: { marginLeft: 'auto', backgroundColor: `${theme.secondary}26`, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 },
  soonBadgeText: { fontSize: 8, fontFamily: Fonts.headlineBold, color: theme.secondary, letterSpacing: 0.5 },
  adminFooterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: theme.surface,
    borderColor: theme.borderSubtle,
  },
  adminFooterLabel: {
    fontSize: 11,
    fontFamily: Fonts.headlineBold,
    letterSpacing: 1,
    color: theme.textMuted,
  },
});
