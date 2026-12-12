import { Tabs } from 'expo-router';
import React from 'react';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';

import { HapticTab } from '@/components/haptic-tab';
import { useTheme } from '@/context/ThemeContext';
import { Fonts } from '@/constants/theme';
import { useTranslation } from '@/context/LanguageContext';
import { useDesktopSidebarVisible } from '@/components/DesktopShell';

export default function TabLayout() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  // Bilgisayarda sekmeler soldaki menüde; alttaki çubuk gizlenir.
  const sidebarVisible = useDesktopSidebarVisible();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textMuted,
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarStyle: sidebarVisible ? { display: 'none' } : {
          backgroundColor: theme.background,
          borderTopWidth: 1,
          borderTopColor: `${theme.border}26`,
          // Android'de beyaz çizgiyi engellemek için elevation ve shadow sıfırla
          elevation: 0,
          shadowOpacity: 0,
          shadowOffset: { width: 0, height: 0 },
          shadowRadius: 0,
          height: 62 + insets.bottom,
          paddingTop: 8,
          paddingBottom: Math.max(10, insets.bottom),
        },
        tabBarItemStyle: {
          justifyContent: 'center',
          alignItems: 'center',
        },
        tabBarLabel: ({ color, children }) => (
          <Text
            style={{
              fontFamily: Fonts.bodySemiBold,
              fontSize: 11,
              color,
              textAlign: 'center',
              marginTop: 2,
            }}
          >
            {children}
          </Text>
        ),
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          tabBarIcon: ({ color }) => <MaterialIcons size={24} name="home" color={color} />,
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: t('tabs.search'),
          tabBarIcon: ({ color }) => <MaterialIcons size={24} name="search" color={color} />,
        }}
      />
      <Tabs.Screen
        name="matches"
        options={{
          title: t('tabs.matches'),
          tabBarIcon: ({ color }) => <MaterialIcons size={24} name="sports-soccer" color={color} />,
        }}
      />
      <Tabs.Screen
        name="clubs"
        options={{
          title: t('tabs.clubs'),
          tabBarIcon: ({ color }) => <MaterialIcons size={24} name="groups" color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          tabBarIcon: ({ color }) => <MaterialIcons size={24} name="person" color={color} />,
        }}
      />
    </Tabs>
  );
}
