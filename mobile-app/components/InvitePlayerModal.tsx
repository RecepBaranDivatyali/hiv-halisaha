import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, FlatList, TextInput, Image, ActivityIndicator } from 'react-native';
import { AppModal as Modal } from '@/components/AppModal';
import { MaterialIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/hooks/use-auth';
import { dbService } from '@/services/dbService';
import { appAlert } from '@/services/appAlert';
import { useTranslation } from '@/context/LanguageContext';
import { toLocaleUpper, translatePosition } from '@/i18n';

const normalizeTr = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/\u0307/g, '');

interface InvitePlayerModalProps {
  visible: boolean;
  onClose: () => void;
}

const DEFAULT_PLAYER_AVATAR = 'https://lh3.googleusercontent.com/aida-public/AB6AXuCKH5OYGgw6kyLLpH5wMB9LQxlysnBPQOzGlTYgCblgjVquca3KkOX5eAQ0rqvOjVr9qEQGj-yP235XnroUuyzg7ZsmyIXWpDnxXISTalw3NzTDuw_ZmQX-Ne1hFDC0eysnPT4qZ1-8DGKiHIfmwdX8oJRjOJuuspWloG3YJSs7bU4_nXnrmNdlVphCmkNnCmyMAplXu8T0BShbsk-UUGhVj3_acb9UxRLlDA44DPG15QZILO7eSCKY16cXOu2I3DQjKW4ccIolcKzm';

const PlayerItemSeparator = () => <View style={{ height: 12 }} />;

export const InvitePlayerModal: React.FC<InvitePlayerModalProps> = ({ visible, onClose }) => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { t } = useTranslation();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [searchQuery, setSearchQuery] = useState('');
  const [invitedIds, setInvitedIds] = useState<string[]>([]);
  const [players, setPlayers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [invitingId, setInvitingId] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let isMounted = true;
    setLoading(true);
    dbService.searchPlayers({}).then((res) => {
      if (!isMounted) return;
      const otherPlayers = res.filter(
        (p: any) => p.id && (!user?.uid || p.id !== user.uid) && (!user?.clubId || p.clubId !== user.clubId)
      );
      setPlayers(otherPlayers);
    }).catch(err => {
      console.error('Oyuncu listesi yükleme hatası:', err);
      if (isMounted) setPlayers([]);
    }).finally(() => {
      if (isMounted) setLoading(false);
    });
    return () => {
      isMounted = false;
    };
  }, [visible, user?.uid, user?.clubId]);

  const filteredPlayers = useMemo(() => {
    const q = normalizeTr(searchQuery);
    if (!q) return players;
    return players.filter(p => {
      const nameMatch = normalizeTr(p.name || '').includes(q);
      const posMatch = normalizeTr(p.position || '').includes(q);
      return nameMatch || posMatch;
    });
  }, [players, searchQuery]);

  const handleInvite = useCallback(async (player: any) => {
    if (invitingId) return;
    if (!user?.clubId) {
      appAlert.alert(t('common.error'), t('invite.noClubError'));
      return;
    }
    try {
      setInvitingId(player.id);
      await dbService.sendClubInvite(user.clubId, player.id);
      setInvitedIds(prev => (prev.includes(player.id) ? prev : [...prev, player.id]));
      appAlert.alert(t('invite.sentTitle'), t('invite.sentMsg', { name: player.name || t('common.player') }));
    } catch (e) {
      console.error(e);
      appAlert.alert(t('common.error'), t('invite.sendError'));
    } finally {
      setInvitingId(null);
    }
  }, [invitingId, user?.clubId, t]);

  const renderPlayerItem = useCallback(({ item: player }: { item: any }) => {
    const isInvited = invitedIds.includes(player.id);
    const avatarUri = player.avatar || DEFAULT_PLAYER_AVATAR;
    const posName = player.position ? toLocaleUpper(translatePosition(player.position)) : t('invite.defaultPos');
    const lvlName = player.stats?.matchesPlayed != null
      ? t('invite.matchesCount', { count: player.stats.matchesPlayed })
      : (player.rating ? t('invite.ratingLabel', { rating: player.rating }) : t('invite.activeStatus'));

    return (
      <View style={styles.playerCard}>
        <Image source={{ uri: avatarUri }} style={styles.playerAvatar} />
        <View style={styles.playerInfo}>
          <Text style={styles.playerName}>{player.name || t('invite.defaultPlayerName')}</Text>
          <View style={styles.playerSubRow}>
            <Text style={styles.playerPos}>{posName}</Text>
            <Text style={styles.playerDot}>•</Text>
            <Text style={styles.playerLvl}>{lvlName}</Text>
          </View>
        </View>
        <TouchableOpacity
          style={[styles.inviteBtn, (isInvited || invitingId === player.id) && styles.inviteBtnSent]}
          disabled={isInvited || invitingId === player.id}
          onPress={() => handleInvite(player)}
        >
          <Text style={[styles.inviteBtnText, isInvited && styles.inviteBtnTextSent]}>
            {invitingId === player.id ? t('invite.sendingBtn') : isInvited ? t('invite.sentBtn') : t('invite.inviteBtn')}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }, [invitedIds, invitingId, styles, t, handleInvite]);

  const keyExtractor = useCallback((item: any, index: number) => item.id || `player-${index}`, []);

  const listEmptyComponent = useMemo(() => (
    <View style={{ alignItems: 'center', paddingVertical: 40, gap: 10 }}>
      <MaterialIcons name="person-search" size={48} color={theme.surfaceContainerHighest} />
      <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 14, color: theme.textMuted }}>
        {searchQuery ? t('invite.emptySearch') : t('invite.emptyDefault')}
      </Text>
      <Text style={{ fontFamily: Fonts.body, fontSize: 12, color: theme.textMuted, textAlign: 'center' }}>
        {t('invite.emptySub')}
      </Text>
    </View>
  ), [theme.surfaceContainerHighest, theme.textMuted, searchQuery, t]);

  return (
    <Modal visible={visible} transparent animationType="slide" onClose={onClose} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <MaterialIcons name="person-add" size={24} color={theme.secondary} />
              <Text style={styles.headerTitle}>{t('invite.headerTitle')}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} accessibilityLabel={t('common.close')}>
              <MaterialIcons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.body}>
            {/* Search Input */}
            <View style={styles.searchBox}>
              <MaterialIcons name="search" size={20} color={theme.textMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder={t('invite.searchPlaceholder')}
                placeholderTextColor={theme.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            {/* Players List */}
            {loading ? (
              <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                <ActivityIndicator size="large" color={theme.primary} />
              </View>
            ) : (
              <FlatList
                data={filteredPlayers}
                renderItem={renderPlayerItem}
                keyExtractor={keyExtractor}
                ItemSeparatorComponent={PlayerItemSeparator}
                ListEmptyComponent={listEmptyComponent}
                contentContainerStyle={styles.playersList}
                style={styles.playersFlatList}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                initialNumToRender={10}
                maxToRenderPerBatch={10}
                windowSize={5}
              />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (theme: any) => StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: theme.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '80%', paddingBottom: 24 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: theme.border },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerTitle: { fontFamily: Fonts.headlineBold, fontSize: 18, color: theme.secondary, fontStyle: 'italic', letterSpacing: -0.5 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surfaceContainerHighest, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 24, gap: 16, flexShrink: 1 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.surfaceContainer, borderRadius: 12, paddingHorizontal: 16, height: 48, borderWidth: 1, borderColor: theme.border },
  searchInput: { flex: 1, fontFamily: Fonts.body, fontSize: 14, color: theme.text },
  playersFlatList: { flexGrow: 0 },
  playersList: { paddingBottom: 4 },
  playerCard: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: theme.surface, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: theme.borderSubtle },
  playerAvatar: { width: 44, height: 44, borderRadius: 22 },
  playerInfo: { flex: 1 },
  playerName: { fontFamily: Fonts.headlineBold, fontSize: 14, color: theme.text },
  playerSubRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  playerPos: { fontFamily: Fonts.body, fontSize: 11, color: theme.primary, fontWeight: 'bold' },
  playerDot: { fontSize: 10, color: theme.textMuted },
  playerLvl: { fontFamily: Fonts.body, fontSize: 11, color: theme.textMuted },
  inviteBtn: { backgroundColor: theme.secondary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8 },
  inviteBtnSent: { backgroundColor: theme.surfaceContainerHighest },
  inviteBtnText: { fontFamily: Fonts.headlineBold, fontSize: 11, color: theme.background, letterSpacing: 0.5 },
  inviteBtnTextSent: { color: theme.primary },
});
