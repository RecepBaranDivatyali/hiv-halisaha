import React from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation } from '@/context/LanguageContext';
import { Fonts } from '@/constants/theme';
import { safeBack } from '@/utils/navigation';

export default function PrivacyPolicyScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity
          onPress={() => safeBack(router, '/')}
          style={styles.backButton}
          accessibilityLabel={t('privacy.backA11y')}
          accessibilityRole="button"
        >
          <MaterialIcons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>{t('privacy.headerTitle')}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: theme.primary }]}>{t('privacy.title')}</Text>
        <Text style={[styles.date, { color: theme.textMuted }]}>{t('privacy.lastUpdated')}</Text>

        <Text style={[styles.paragraph, { color: theme.text }]}>
          {t('privacy.intro')}
        </Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('privacy.sec1Title')}</Text>
        <Text style={[styles.paragraph, { color: theme.text }]}>
          {t('privacy.sec1Intro')}
        </Text>
        <Text style={[styles.bullet, { color: theme.text }]}>• <Text style={{ fontWeight: 'bold' }}>{t('privacy.sec1Item1Label')}</Text> {t('privacy.sec1Item1Body')}</Text>
        <Text style={[styles.bullet, { color: theme.text }]}>• <Text style={{ fontWeight: 'bold' }}>{t('privacy.sec1Item2Label')}</Text> {t('privacy.sec1Item2Body')}</Text>
        <Text style={[styles.bullet, { color: theme.text }]}>• <Text style={{ fontWeight: 'bold' }}>{t('privacy.sec1Item3Label')}</Text> {t('privacy.sec1Item3Body')}</Text>
        <Text style={[styles.bullet, { color: theme.text }]}>• <Text style={{ fontWeight: 'bold' }}>{t('privacy.sec1Item4Label')}</Text> {t('privacy.sec1Item4Body')}</Text>
        <Text style={[styles.bullet, { color: theme.text }]}>• <Text style={{ fontWeight: 'bold' }}>{t('privacy.sec1Item5Label')}</Text> {t('privacy.sec1Item5Body')}</Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('privacy.sec2Title')}</Text>
        <Text style={[styles.bullet, { color: theme.text }]}>• {t('privacy.sec2Item1')}</Text>
        <Text style={[styles.bullet, { color: theme.text }]}>• {t('privacy.sec2Item2')}</Text>
        <Text style={[styles.bullet, { color: theme.text }]}>• {t('privacy.sec2Item3')}</Text>
        <Text style={[styles.bullet, { color: theme.text }]}>• {t('privacy.sec2Item4')}</Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('privacy.sec3Title')}</Text>
        <Text style={[styles.paragraph, { color: theme.text }]}>
          {t('privacy.sec3Body')}
        </Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('privacy.sec4Title')}</Text>
        <Text style={[styles.paragraph, { color: theme.text }]}>
          {t('privacy.sec4Body')}
        </Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('privacy.sec5Title')}</Text>
        <Text style={[styles.paragraph, { color: theme.text }]}>
          {t('privacy.sec5Intro')}
        </Text>
        <TouchableOpacity
          onPress={() => { Linking.openURL('mailto:barandivatyali@gmail.com').catch(() => {}); }}
          activeOpacity={0.7}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 4, paddingLeft: 8 }}
        >
          <MaterialIcons name="email" size={18} color={theme.primary} />
          <Text style={[styles.bullet, { color: theme.primary, fontWeight: 'bold', paddingLeft: 0, marginBottom: 0 }]}>
            {t('privacy.emailText')}
          </Text>
        </TouchableOpacity>
        <Text style={[styles.bullet, { color: theme.text }]}>{t('privacy.developerText')}</Text>

        <View style={{ height: 60 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: Fonts.headlineBold,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  title: {
    fontSize: 22,
    fontFamily: Fonts.headlineBold,
    marginBottom: 6,
  },
  date: {
    fontSize: 13,
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: Fonts.headlineBold,
    marginTop: 20,
    marginBottom: 10,
  },
  paragraph: {
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 10,
  },
  bullet: {
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 6,
    paddingLeft: 8,
  },
});
