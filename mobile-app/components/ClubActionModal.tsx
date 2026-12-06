import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform, ScrollView, Image, ActivityIndicator } from 'react-native';
import { AppModal as Modal } from '@/components/AppModal';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';
import { useImagePicker } from '@/hooks/use-image-picker';
import { useAuth } from '@/hooks/use-auth';
import { dbService } from '@/services/dbService';
import { useRouter } from 'expo-router';
import { appAlert } from '@/services/appAlert';
import { PRESET_CLUB_LOGOS as CLUB_LOGO_PRESETS } from '@/components/clubLogoPresets';
import { useTranslation } from '@/context/LanguageContext';

interface ClubActionModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialTab?: 'create' | 'join';
}

const CITIES = ['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Adana', 'Trabzon', 'Eskişehir'];

export const ClubActionModal: React.FC<ClubActionModalProps> = ({ 
  visible, 
  onClose, 
  onSuccess,
  initialTab = 'create',
}) => {
  const router = useRouter();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const styles = useStyles(theme);
  const { pickImage } = useImagePicker();
  const { user, saveUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'create' | 'join'>(initialTab);
  
  // Create Club State
  const [clubName, setClubName] = useState('');
  const [nameError, setNameError] = useState('');
  const [clubDesc, setClubDesc] = useState('');
  const [selectedCity, setSelectedCity] = useState(user?.city || 'İstanbul');
  const [citySelectorOpen, setCitySelectorOpen] = useState(false);
  const [selectedLogo, setSelectedLogo] = useState<string>(CLUB_LOGO_PRESETS[0].uri);
  const [maxMembers, setMaxMembers] = useState<number>(25);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Join Club State
  const [inviteCode, setInviteCode] = useState('');

  useEffect(() => {
    if (visible) {
      setActiveTab(initialTab);
      if (user?.city) setSelectedCity(user.city);
      setNameError('');
    }
  }, [visible, initialTab, user?.city]);

  const handleLogoSelect = async () => {
    try {
      const uri = await pickImage();
      if (uri) {
        setSelectedLogo(uri);
      }
    } catch {
      appAlert.alert(t('common.error'), t('clubAction.logoPickError'));
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;

    if (activeTab === 'create') {
      if (!user?.uid) {
        appAlert.alert(t('clubAction.loginRequiredTitle'), t('clubAction.loginToCreateMsg'));
        return;
      }

      if (user?.clubId) {
        appAlert.alert(t('clubAction.alreadyHaveClubTitle'), t('clubAction.alreadyHaveClubCreateMsg'));
        return;
      }

      if (!clubName.trim()) {
        setNameError(t('clubAction.teamNameRequired'));
        appAlert.alert(t('clubAction.missingInfoTitle'), t('clubAction.missingNameMsg'));
        return;
      }
      setNameError('');
      setIsSubmitting(true);
      try {
        const effectiveUid = user.uid;
        const newClub = await dbService.createClub({
          name: clubName.trim(),
          desc: clubDesc.trim() || t('clubAction.defaultDesc'),
          city: selectedCity,
          logo: selectedLogo || CLUB_LOGO_PRESETS[0].uri,
          captainId: effectiveUid,
          captainName: user?.name || t('common.captain'),
          color: theme.primary,
          rank: t('clubAction.defaultRank'),
          points: 100,
          membersCount: 1,
          maxMembers: maxMembers,
          level: 1,
          members: [effectiveUid],
        });

        if (newClub?.id) {
          try {
            await saveUser({ 
              clubId: newClub.id, 
              clubName: newClub.name, 
              clubLogo: newClub.logo || selectedLogo || CLUB_LOGO_PRESETS[0].uri 
            });
          } catch (saveErr) {
            console.error('Kullanıcı kulüp bilgisi kaydetme hatası:', saveErr);
            appAlert.alert(t('common.warning'), t('clubAction.profileSyncWarning'));
          }
        }

        const createdName = clubName.trim();
        const createdCity = selectedCity;

        setClubName('');
        setClubDesc('');
        setNameError('');
        setSelectedLogo(CLUB_LOGO_PRESETS[0].uri);
        onClose();
        if (onSuccess) onSuccess();

        const successMsg = t('clubAction.createSuccessMsg', { name: createdName, city: createdCity });
        appAlert.alert(
          t('clubAction.createSuccessTitle'),
          successMsg,
          [
            {
              text: t('clubAction.goToMyClub'),
              onPress: () => {
                router.push('/my-club');
              },
            },
          ]
        );
      } catch (err) {
        console.error('Kulüp kurma hatası:', err);
        appAlert.alert(t('common.error'), t('clubAction.createErrorMsg'));
      } finally {
        setIsSubmitting(false);
      }
    } else {
      if (!user?.uid) {
        appAlert.alert(t('clubAction.loginRequiredTitle'), t('clubAction.loginToJoinMsg'));
        return;
      }
      if (user?.clubId) {
        appAlert.alert(t('clubAction.alreadyHaveClubTitle'), t('clubAction.alreadyHaveClubJoinMsg'));
        return;
      }
      if (!inviteCode.trim()) {
        appAlert.alert(t('clubAction.missingInfoTitle'), t('clubAction.missingCodeMsg'));
        return;
      }
      setIsSubmitting(true);
      try {
        const joined = await dbService.joinClubByInviteCode(inviteCode.trim(), user.uid, user.name);
        try {
          await saveUser({
            clubId: joined.id,
            clubName: joined.name,
            clubLogo: joined.logo
          });
        } catch (saveErr) {
          console.error('Kullanıcı kulüp bilgisi kaydetme hatası:', saveErr);
          appAlert.alert(t('common.warning'), t('clubAction.joinSyncWarning'));
        }
        setInviteCode('');
        onClose();
        if (onSuccess) onSuccess();

        const joinMsg = t('clubAction.joinSuccessMsg', { name: joined.name });
        appAlert.alert(
          t('clubAction.joinSuccessTitle'),
          joinMsg,
          [
            {
              text: t('clubAction.goToMyClub'),
              onPress: () => router.push('/my-club')
            }
          ]
        );
      } catch (err: any) {
        console.error('Davet kodu katılım hatası:', err);
        const errMsg = err?.message || t('clubAction.joinErrorFallback');
        appAlert.alert(t('common.error'), errMsg);
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView 
        style={styles.overlay} 
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFillObject}
          activeOpacity={1}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        />
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>{t('clubAction.headerTitle')}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} accessibilityLabel={t('common.close')}>
              <MaterialIcons name="close" size={24} color={theme.text} />
            </TouchableOpacity>
          </View>

          {/* Tabs */}
          <View style={styles.tabContainer}>
            <TouchableOpacity 
              style={[styles.tabBtn, activeTab === 'create' && styles.tabBtnActive]}
              onPress={() => setActiveTab('create')}
            >
              <Text style={[styles.tabText, activeTab === 'create' && styles.tabTextActive]}>{t('clubAction.tabCreate')}</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.tabBtn, activeTab === 'join' && styles.tabBtnActive]}
              onPress={() => setActiveTab('join')}
            >
              <Text style={[styles.tabText, activeTab === 'join' && styles.tabTextActive]}>{t('clubAction.tabJoin')}</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
            {activeTab === 'create' ? (
              <View style={styles.formContainer}>
                {/* Active Selected Logo Display */}
                <View style={styles.logoPickerContainer}>
                  <View style={styles.activeLogoWrap}>
                    <Image source={{ uri: selectedLogo }} style={styles.activeLogoImg} />
                    <TouchableOpacity style={styles.uploadBadgeBtn} onPress={handleLogoSelect} activeOpacity={0.8}>
                      <MaterialIcons name="photo-camera" size={14} color={theme.onPrimary} />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.selectedLogoHint}>{t('clubAction.logoHint')}</Text>
                </View>

                {/* Preset Logos Horizontal List */}
                <View style={styles.presetSection}>
                  <View style={styles.presetHeader}>
                    <Text style={styles.inputLabel}>{t('clubAction.presetLogosLabel')}</Text>
                    <TouchableOpacity onPress={handleLogoSelect} style={styles.uploadCustomBtn}>
                      <MaterialIcons name="upload" size={14} color={theme.primary} />
                      <Text style={styles.uploadCustomText}>{t('clubAction.uploadFromGallery')}</Text>
                    </TouchableOpacity>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetList}>
                    {CLUB_LOGO_PRESETS.map((p) => {
                      const isChosen = selectedLogo === p.uri;
                      return (
                        <TouchableOpacity
                          key={p.id}
                          style={[styles.presetItem, isChosen && styles.presetItemActive]}
                          onPress={() => setSelectedLogo(p.uri)}
                          activeOpacity={0.8}
                        >
                          <Image source={{ uri: p.uri }} style={styles.presetThumb} />
                          {isChosen && (
                            <View style={styles.presetCheckBadge}>
                              <MaterialIcons name="check" size={10} color={theme.onPrimary} />
                            </View>
                          )}
                          <Text style={[styles.presetName, isChosen && { color: theme.primary, fontFamily: Fonts.headlineBold }]} numberOfLines={1}>
                            {t(p.labelKey)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>

                {/* Form Fields */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>{t('clubAction.teamNameLabel')}</Text>
                  <TextInput
                    style={[styles.input, Boolean(nameError) && { borderColor: theme.error, borderWidth: 1 }]}
                    placeholder={t('clubAction.teamNamePlaceholder')}
                    placeholderTextColor={theme.textMuted}
                    value={clubName}
                    onChangeText={(tVal) => {
                      setClubName(tVal);
                      if (nameError) setNameError('');
                    }}
                  />
                  {Boolean(nameError) && (
                    <Text style={{ color: theme.error, fontSize: 11, fontFamily: Fonts.body, marginTop: 4 }}>
                      {nameError}
                    </Text>
                  )}
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>{t('clubAction.descLabel')}</Text>
                  <TextInput
                    style={styles.input}
                    placeholder={t('clubAction.descPlaceholder')}
                    placeholderTextColor={theme.textMuted}
                    value={clubDesc}
                    onChangeText={setClubDesc}
                  />
                </View>

                {/* Şehir Seçici */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>{t('clubAction.cityLabel')}</Text>
                  <TouchableOpacity 
                    style={styles.citySelectorBtn} 
                    onPress={() => setCitySelectorOpen(!citySelectorOpen)}
                    activeOpacity={0.8}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <MaterialIcons name="location-on" size={18} color={theme.primary} />
                      <Text style={styles.citySelectorText}>{selectedCity}</Text>
                    </View>
                    <MaterialIcons name={citySelectorOpen ? "keyboard-arrow-up" : "keyboard-arrow-down"} size={20} color={theme.primary} />
                  </TouchableOpacity>

                  {citySelectorOpen && (
                    <View style={styles.cityChipsGrid}>
                      {CITIES.map((c) => (
                        <TouchableOpacity
                          key={c}
                          style={[styles.cityChip, selectedCity === c && styles.cityChipActive]}
                          onPress={() => {
                            setSelectedCity(c);
                            setCitySelectorOpen(false);
                          }}
                        >
                          <Text style={[styles.cityChipText, selectedCity === c && styles.cityChipTextActive]}>{c}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>

                {/* Kadro Kapasitesi Seçimi */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>{t('clubAction.maxCapacityLabel')}</Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                    {[15, 25, 50].map((cap) => {
                      const active = maxMembers === cap;
                      return (
                        <TouchableOpacity
                          key={cap}
                          style={[
                            styles.cityChip,
                            { flex: 1, alignItems: 'center', justifyContent: 'center' },
                            active && styles.cityChipActive
                          ]}
                          onPress={() => setMaxMembers(cap)}
                          activeOpacity={0.8}
                        >
                          <Text style={[styles.cityChipText, active && styles.cityChipTextActive]}>
                            {t('clubAction.playersCapacity', { count: cap })}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>
            ) : (
              <View style={styles.formContainer}>
                <View style={styles.inviteInfoBox}>
                  <MaterialIcons name="info-outline" size={24} color={theme.secondary} />
                  <Text style={styles.inviteInfoText}>
                    {t('clubAction.inviteInfo')}
                  </Text>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>{t('clubAction.inviteCodeLabel')}</Text>
                  <TextInput
                    style={styles.input}
                    placeholder={t('clubAction.inviteCodePlaceholder')}
                    placeholderTextColor={theme.textMuted}
                    value={inviteCode}
                    onChangeText={setInviteCode}
                    autoCapitalize="characters"
                  />
                </View>
              </View>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={styles.footer}>
            <TouchableOpacity 
              style={[styles.submitBtn, isSubmitting && { opacity: 0.7 }]} 
              onPress={handleSubmit}
              disabled={isSubmitting}
              activeOpacity={0.8}
            >
              {isSubmitting ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <ActivityIndicator size="small" color={theme.onPrimary} />
                  <Text style={styles.submitBtnText}>{activeTab === 'create' ? t('clubAction.creatingBtn') : t('clubAction.joiningBtn')}</Text>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <MaterialIcons name={activeTab === 'create' ? "add-circle" : "login"} size={20} color={theme.onPrimary} />
                  <Text style={styles.submitBtnText}>
                    {activeTab === 'create' ? t('clubAction.createBtn') : t('clubAction.joinBtn')}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const useStyles = (theme: any) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: theme.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    minHeight: '60%',
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: theme.surfaceContainerHighest,
  },
  headerTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 16,
    color: theme.text,
    letterSpacing: 1,
  },
  closeBtn: {
    padding: 4,
  },
  tabContainer: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: theme.surfaceContainerHighest,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 16,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: {
    borderBottomColor: theme.primary,
  },
  tabText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.textMuted,
    letterSpacing: 1,
  },
  tabTextActive: {
    color: theme.primary,
  },
  body: {
    flex: 1,
  },
  formContainer: {
    gap: 20,
    paddingBottom: 20,
  },
  logoPickerContainer: {
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 10,
  },
  logoPickerBtn: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: theme.surfaceContainer,
    borderWidth: 1,
    borderColor: theme.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoPickerText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.secondary,
    marginTop: 4,
  },
  inputGroup: {
    gap: 8,
  },
  inputLabel: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.textMuted,
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: theme.surfaceContainer,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: theme.text,
    fontFamily: Fonts.body,
    fontSize: 14,
  },
  inputDisabled: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderColor: theme.borderSubtle,
  },
  inviteInfoBox: {
    flexDirection: 'row',
    backgroundColor: `${theme.secondary}1A`,
    borderWidth: 1,
    borderColor: `${theme.secondary}4D`,
    borderRadius: 12,
    padding: 16,
    gap: 12,
    alignItems: 'center',
  },
  inviteInfoText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: 13,
    color: theme.secondary,
    lineHeight: 18,
  },
  footer: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: theme.surfaceContainerHighest,
    backgroundColor: theme.background,
  },
  submitBtn: {
    backgroundColor: theme.primary,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  submitBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 15,
    color: theme.onPrimary,
    letterSpacing: 1,
  },

  activeLogoWrap: {
    position: 'relative',
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2,
    borderColor: theme.primary,
    overflow: 'hidden',
  },
  activeLogoImg: {
    width: '100%',
    height: '100%',
  },
  uploadBadgeBtn: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: theme.background,
  },
  selectedLogoHint: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 8,
    textAlign: 'center',
  },

  presetSection: {
    gap: 8,
  },
  presetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  uploadCustomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  uploadCustomText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.primary,
  },
  presetList: {
    gap: 12,
    paddingVertical: 4,
  },
  presetItem: {
    alignItems: 'center',
    width: 64,
    padding: 6,
    borderRadius: 12,
    backgroundColor: theme.surfaceContainer,
    borderWidth: 1.5,
    borderColor: 'transparent',
    position: 'relative',
  },
  presetItemActive: {
    borderColor: theme.primary,
    backgroundColor: `${theme.primary}1A`,
  },
  presetThumb: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginBottom: 4,
  },
  presetCheckBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetName: {
    fontFamily: Fonts.body,
    fontSize: 9,
    color: theme.textMuted,
    textAlign: 'center',
  },

  citySelectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surfaceContainer,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  citySelectorText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.text,
  },
  cityChipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: theme.surfaceContainerHigh,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    marginTop: 6,
  },
  cityChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  cityChipActive: {
    backgroundColor: `${theme.primary}26`,
    borderColor: theme.primary,
  },
  cityChipText: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
  },
  cityChipTextActive: {
    color: theme.primary,
    fontFamily: Fonts.headlineBold,
  },
});
