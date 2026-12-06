import React from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation } from '@/context/LanguageContext';
import { Fonts } from '@/constants/theme';
import { safeBack } from '@/utils/navigation';

export default function TermsOfUseScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity
          onPress={() => safeBack(router, '/')}
          style={styles.backButton}
          accessibilityLabel={t('terms.backA11y')}
          accessibilityRole="button"
        >
          <MaterialIcons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
          {t('terms.headerTitle')}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: theme.primary }]}>{t('terms.title')}</Text>
        <Text style={[styles.date, { color: theme.textMuted }]}>{t('terms.lastUpdated')}</Text>

        <Text style={[styles.paragraph, { color: theme.text }]}>{t('terms.intro')}</Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('terms.sec1Title')}</Text>
        <Text style={[styles.paragraph, { color: theme.text }]}>{t('terms.sec1Body')}</Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('terms.sec2Title')}</Text>
        <Text style={[styles.paragraph, { color: theme.text }]}>{t('terms.sec2Body')}</Text>

        <Text style={[styles.sectionTitle, { color: theme.error }]}>{t('terms.sec3Title')}</Text>
        <Text style={[styles.paragraph, { color: theme.text }]}>{t('terms.sec3Intro')}</Text>
        <Text style={[styles.bullet, { color: theme.text }]}>• {t('terms.sec3Item1')}</Text>
        <Text style={[styles.bullet, { color: theme.text, fontWeight: '600' }]}>
          • {t('terms.sec3Item2')}
        </Text>
        <Text style={[styles.bullet, { color: theme.text }]}>• {t('terms.sec3Item3')}</Text>
        <Text style={[styles.bullet, { color: theme.text }]}>• {t('terms.sec3Item4')}</Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('terms.sec4Title')}</Text>
        <Text style={[styles.paragraph, { color: theme.text }]}>{t('terms.sec4Body')}</Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('terms.sec5Title')}</Text>
        <Text style={[styles.paragraph, { color: theme.text }]}>{t('terms.sec5Body')}</Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('terms.sec6Title')}</Text>
        <Text style={[styles.paragraph, { color: theme.text }]}>{t('terms.sec6Body')}</Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('terms.sec7Title')}</Text>
        <Text style={[styles.paragraph, { color: theme.text }]}>{t('terms.sec7Body')}</Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('terms.sec8Title')}</Text>
        <Text style={[styles.paragraph, { color: theme.text }]}>{t('terms.sec8Intro')}</Text>
        <TouchableOpacity
          onPress={() => {
            Linking.openURL('mailto:barandivatyali@gmail.com').catch(() => {});
          }}
          activeOpacity={0.7}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 4, paddingLeft: 8 }}
        >
          <MaterialIcons name="email" size={18} color={theme.primary} />
          <Text style={[styles.bullet, { color: theme.primary, fontWeight: 'bold', paddingLeft: 0, marginBottom: 0 }]}>
            {t('terms.emailText')}
          </Text>
        </TouchableOpacity>
        <Text style={[styles.bullet, { color: theme.text }]}>{t('terms.developerText')}</Text>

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
