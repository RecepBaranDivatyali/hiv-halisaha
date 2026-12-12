import React, { createContext, useContext } from 'react';
import { View, Text, Image, Pressable, Platform, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation } from '@/context/LanguageContext';

/**
 * Web'de geniş ekran düzeni (bilgisayar / tablet).
 *
 * - Telefon genişliği (<= PHONE_MAX): eski görünüm, hiçbir şey değişmez.
 * - Tablet (PHONE_MAX .. DESKTOP_MIN): içerik ortada, daha geniş; alt sekme çubuğu kalır.
 * - Masaüstü (>= DESKTOP_MIN): solda menü (sekmeler), sağda geniş içerik.
 *   Giriş / kayıt / tanıtım sayfaları ikiye bölünür: solda marka paneli, sağda form.
 */
export const WEB_LAYOUT = {
  PHONE_MAX: 520,
  DESKTOP_MIN: 1024,
  SIDEBAR_WIDTH: 248,
  CONTENT_MAX: 840,
  TABLET_CONTENT_MAX: 760,
  AUTH_PANEL_WIDTH: 520,
  AUTH_CARD_WIDTH: 460,
  AUTH_CARD_MAX_HEIGHT: 700,
} as const;

/** Masaüstü sol menüsü görünüyorsa alt sekme çubuğu gizlenir. */
const DesktopSidebarContext = createContext(false);
export const DesktopSidebarProvider = DesktopSidebarContext.Provider;
export const useDesktopSidebarVisible = () => useContext(DesktopSidebarContext);

/** Masaüstünde giriş / kayıt formu sağda bir kartın içinde gösteriliyorsa true. */
const DesktopAuthCardContext = createContext(false);
export const DesktopAuthCardProvider = DesktopAuthCardContext.Provider;
export const useDesktopAuthCard = () => useContext(DesktopAuthCardContext);

/** Giriş akışı sayfaları: masaüstünde marka paneliyle ikiye bölünür. */
const AUTH_PATHS = ['/login', '/register', '/forgot-password', '/onboarding'];
export function isAuthPath(pathname: string | null | undefined) {
  const p = pathname || '/';
  return AUTH_PATHS.some((r) => p === r || p.startsWith(`${r}/`));
}

type NavItem = {
  key: string;
  href: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  isTab: boolean;
};

const TAB_PATHS = ['/', '/search', '/matches', '/clubs', '/profile'];

export function DesktopSidebar({ isAdmin }: { isAdmin: boolean }) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname() || '/';

  const items: NavItem[] = [
    { key: 'home', href: '/', icon: 'home', label: t('tabs.home'), isTab: true },
    { key: 'search', href: '/search', icon: 'search', label: t('tabs.search'), isTab: true },
    { key: 'matches', href: '/matches', icon: 'sports-soccer', label: t('tabs.matches'), isTab: true },
    { key: 'clubs', href: '/clubs', icon: 'groups', label: t('tabs.clubs'), isTab: true },
    { key: 'profile', href: '/profile', icon: 'person', label: t('tabs.profile'), isTab: true },
    { key: 'messages', href: '/conversations', icon: 'chat-bubble-outline', label: t('desktop.messages'), isTab: false },
    { key: 'settings', href: '/settings', icon: 'settings', label: t('desktop.settings'), isTab: false },
  ];

  const isActive = (item: NavItem) =>
    item.href === '/' ? pathname === '/' : pathname === item.href || pathname.startsWith(`${item.href}/`);

  const go = (item: NavItem) => {
    if (isActive(item)) return;
    if (item.isTab) {
      // Ayarlar gibi bir üst sayfadaysak önce sekmelere dön, sonra sekmeyi değiştir.
      const onTab = TAB_PATHS.includes(pathname);
      if (!onTab && router.canDismiss()) router.dismissAll();
      router.navigate(item.href as any);
    } else {
      router.push(item.href as any);
    }
  };

  return (
    <View
      style={[
        styles.sidebar,
        { width: WEB_LAYOUT.SIDEBAR_WIDTH, borderRightColor: theme.isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.10)' },
      ]}
    >
      <Pressable
        onPress={() => go(items[0])}
        style={styles.brandRow}
        accessibilityRole="button"
        accessibilityLabel={t('tabs.home')}
      >
        <Image source={require('@/assets/images/icon.png')} style={styles.brandLogo} />
        <View style={{ flexShrink: 1 }}>
          <Text style={[styles.brandName, { color: theme.text }]}>{t('app.shortName')}</Text>
          <Text style={[styles.brandSub, { color: theme.textMuted }]} numberOfLines={2}>
            {t('login.brandSub')}
          </Text>
        </View>
      </Pressable>

      <View style={styles.navList}>
        {items.map((item) => {
          const active = isActive(item);
          return (
            <Pressable
              key={item.key}
              onPress={() => go(item)}
              accessibilityRole="link"
              accessibilityState={{ selected: active }}
              accessibilityLabel={item.label}
              style={({ hovered }: any) => [
                styles.navItem,
                active && { backgroundColor: `${theme.primary}1F` },
                !active && hovered && { backgroundColor: theme.surfaceContainerHigh },
              ]}
            >
              <MaterialIcons name={item.icon} size={24} color={active ? theme.primary : theme.textMuted} />
              <Text
                style={[
                  styles.navLabel,
                  { color: active ? theme.text : theme.textMuted, fontFamily: active ? Fonts.headlineBold : Fonts.bodySemiBold },
                ]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
              {active && <View style={[styles.activeBar, { backgroundColor: theme.primary }]} />}
            </Pressable>
          );
        })}
      </View>

      {isAdmin && (
        <Pressable
          onPress={() => {
            if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.href = '/admin';
          }}
          accessibilityRole="link"
          accessibilityLabel={t('desktop.adminPanel')}
          style={({ hovered }: any) => [
            styles.adminBtn,
            { borderColor: `${theme.primary}55` },
            hovered && { backgroundColor: `${theme.primary}14` },
          ]}
        >
          <MaterialIcons name="admin-panel-settings" size={20} color={theme.primary} />
          <Text style={[styles.adminLabel, { color: theme.primary }]}>{t('desktop.adminPanel')}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Masaüstünde giriş / kayıt sayfalarının solundaki marka paneli. */
export function AuthHero() {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const features: { icon: keyof typeof MaterialIcons.glyphMap; title: string; text: string; color: string }[] = [
    { icon: 'shield', title: t('onboarding.slide1Title'), text: t('onboarding.slide1Subtitle'), color: theme.primary },
    { icon: 'manage-search', title: t('onboarding.slide2Title'), text: t('onboarding.slide2Subtitle'), color: theme.secondary },
    { icon: 'sports-soccer', title: t('onboarding.slide3Title'), text: t('onboarding.slide3Subtitle'), color: theme.tertiary },
  ];

  return (
    <View style={[styles.hero, { backgroundColor: theme.isDark ? '#07090D' : theme.surfaceContainer }]}>
      {/* Saha çizgileri: hafif, dekoratif */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.pitchLine, { borderColor: `${theme.primary}14` }]} />
        <View style={[styles.pitchCircle, { borderColor: `${theme.primary}14` }]} />
        <View style={[styles.pitchGlow, { backgroundColor: `${theme.primary}0D` }]} />
      </View>

      <View style={styles.heroInner}>
        <View style={styles.heroBrand}>
          <Image source={require('@/assets/images/icon.png')} style={[styles.heroLogo, { borderColor: `${theme.primary}40` }]} />
          <View>
            <Text style={[styles.heroName, { color: theme.text }]}>{t('app.shortName')}</Text>
            <Text style={[styles.heroSub, { color: theme.textMuted }]}>{t('login.brandSub')}</Text>
          </View>
        </View>

        <Text style={[styles.heroTitle, { color: theme.text }]}>{t('desktop.heroTitle')}</Text>
        <View style={[styles.heroAccent, { backgroundColor: theme.primary }]} />

        <View style={styles.featureList}>
          {features.map((f) => (
            <View key={f.title} style={styles.featureRow}>
              <View style={[styles.featureIcon, { backgroundColor: `${f.color}1A`, borderColor: `${f.color}40` }]}>
                <MaterialIcons name={f.icon} size={22} color={f.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.featureTitle, { color: theme.text }]}>{f.title}</Text>
                <Text style={[styles.featureText, { color: theme.textMuted }]}>{f.text}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    height: '100%',
    paddingTop: 28,
    paddingBottom: 24,
    paddingHorizontal: 16,
    borderRightWidth: 1,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, marginBottom: 28 },
  brandLogo: { width: 44, height: 44, borderRadius: 12 },
  brandName: { fontFamily: Fonts.headlineBold, fontSize: 20, letterSpacing: -0.5 },
  brandSub: { fontFamily: Fonts.body, fontSize: 10, lineHeight: 13, letterSpacing: 0.5, textTransform: 'uppercase', marginTop: 2 },
  navList: { gap: 4, flex: 1 },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    position: 'relative',
    cursor: 'pointer' as any,
  },
  navLabel: { fontSize: 15 },
  activeBar: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderRadius: 2 },
  adminBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    cursor: 'pointer' as any,
  },
  adminLabel: { fontFamily: Fonts.bodyBold, fontSize: 13, letterSpacing: 0.3 },

  hero: { flex: 1, height: '100%', overflow: 'hidden', justifyContent: 'center', position: 'relative' },
  // Orta saha çizgisi ve yarım orta yuvarlak: panelin sağ kenarında, metnin altına girmez
  pitchLine: { position: 'absolute', top: 0, bottom: 0, right: 0, borderRightWidth: 2 },
  pitchCircle: {
    position: 'absolute',
    width: 360,
    height: 360,
    borderRadius: 180,
    borderWidth: 2,
    top: '50%',
    right: 0,
    marginTop: -180,
    marginRight: -180,
  },
  pitchGlow: { position: 'absolute', width: 640, height: 640, borderRadius: 320, top: -220, left: -220 },
  heroInner: { maxWidth: 520, width: '100%', alignSelf: 'center', paddingHorizontal: 48 },
  heroBrand: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 44 },
  heroLogo: { width: 72, height: 72, borderRadius: 20, borderWidth: 1.5 },
  heroName: { fontFamily: Fonts.headlineBold, fontSize: 34, letterSpacing: -1 },
  heroSub: { fontFamily: Fonts.body, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', marginTop: 2 },
  heroTitle: { fontFamily: Fonts.headlineBold, fontSize: 38, lineHeight: 46, letterSpacing: -1 },
  heroAccent: { width: 48, height: 4, borderRadius: 2, marginTop: 18, marginBottom: 36 },
  featureList: { gap: 24 },
  featureRow: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  featureIcon: { width: 46, height: 46, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { fontFamily: Fonts.headlineBold, fontSize: 14, letterSpacing: 1, marginBottom: 4 },
  featureText: { fontFamily: Fonts.body, fontSize: 14, lineHeight: 21 },
});
