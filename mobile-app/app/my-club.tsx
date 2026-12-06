import React, { useState, useEffect, useRef, useMemo } from 'react';
import { StyleSheet, View, Text, ScrollView, Image, TouchableOpacity, RefreshControl, ActivityIndicator, TextInput, Platform, KeyboardAvoidingView, Share } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { SideMenu } from '@/components/SideMenu';
import { Fonts } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { ChallengeModal } from '@/components/ChallengeModal';
import { InvitePlayerModal } from '@/components/InvitePlayerModal';
import { ClubActionModal } from '@/components/ClubActionModal';
import { AppModal } from '@/components/AppModal';
import { useTheme } from '@/context/ThemeContext';
import { dbService, ClubModel, ClubChallengeModel } from '@/services/dbService';
import { auth, db } from '@/services/firebaseConfig';
import { doc, updateDoc } from 'firebase/firestore';
import { appAlert } from '@/services/appAlert';
import { pickParam, safeBack } from '@/utils/navigation';
import { useTranslation } from '@/context/LanguageContext';
import { formatMatchDateDisplay, translateJoinPolicy, translatePosition } from '@/i18n';

export default function MyClubScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const router = useRouter();
  const params = useLocalSearchParams<{ clubId?: string | string[]; id?: string | string[] }>();
  const paramClubId = pickParam(params.clubId) || pickParam(params.id);
  const { user, saveUser } = useAuth();
  const userRef = useRef(user);
  userRef.current = user;
  const [menuVisible, setMenuVisible] = useState(false);
  const [challengeModalVisible, setChallengeModalVisible] = useState(false);
  const [inviteModalVisible, setInviteModalVisible] = useState(false);
  const [clubActionModalVisible, setClubActionModalVisible] = useState(false);
  const [clubData, setClubData] = useState<ClubModel | null>(null);
  const [membersList, setMembersList] = useState<any[]>([]);
  const [isLoadingClub, setIsLoadingClub] = useState<boolean>(Boolean(paramClubId || user?.clubId));
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [incomingChallenges, setIncomingChallenges] = useState<ClubChallengeModel[]>([]);
  const [policyModalVisible, setPolicyModalVisible] = useState(false);
  const [joinModalVisible, setJoinModalVisible] = useState(false);
  const [joinInviteInput, setJoinInviteInput] = useState('');

  // Kaptan İçin Kulüp Bilgilerini Düzenleme State'leri
  const [editClubModalVisible, setEditClubModalVisible] = useState(false);
  const [editClubName, setEditClubName] = useState('');
  const [editClubDesc, setEditClubDesc] = useState('');
  const [editClubCity, setEditClubCity] = useState('');
  const [editClubDistrict, setEditClubDistrict] = useState('');
  const [editClubAvailableDate, setEditClubAvailableDate] = useState('');
  const [editClubVenueName, setEditClubVenueName] = useState('');
  const [savingClubEdit, setSavingClubEdit] = useState(false);

  const handleOpenEditClubModal = () => {
    if (!clubData) return;
    setEditClubName(clubData.name || '');
    setEditClubDesc(clubData.desc || (clubData as any).description || '');
    setEditClubCity(clubData.city || 'İstanbul');
    setEditClubDistrict(clubData.district || '');
    setEditClubAvailableDate(clubData.availableDate || '');
    setEditClubVenueName((clubData as any).venueName || clubData.reservationDetails || '');
    setEditClubModalVisible(true);
  };

  const handleSaveClubDetails = async () => {
    if (!clubData?.id) return;
    if (!editClubName.trim()) {
      appAlert.alert(t('myClub.missingInfoTitle'), t('myClub.missingNameMsg'));
      return;
    }

    setSavingClubEdit(true);
    try {
      const updates: any = {
        name: editClubName.trim(),
        desc: editClubDesc.trim(),
        description: editClubDesc.trim(),
        city: editClubCity.trim(),
        district: editClubDistrict.trim(),
        availableDate: editClubAvailableDate.trim(),
        venueName: editClubVenueName.trim(),
        reservationDetails: editClubVenueName.trim(),
      };

      await updateDoc(doc(db, 'clubs', clubData.id), updates);

      setClubData(prev => prev ? { ...prev, ...updates } : null);

      if (user?.clubId === clubData.id && editClubName.trim() !== user.clubName) {
        await saveUser({ clubName: editClubName.trim() });
      }

      setEditClubModalVisible(false);
      appAlert.alert(t('myClub.updatedTitle'), t('myClub.updatedMsg'));
    } catch (error) {
      console.error('Kulüp güncelleme hatası:', error);
      appAlert.alert(t('common.error'), t('myClub.updateErrorMsg'));
    } finally {
      setSavingClubEdit(false);
    }
  };

  const [confirmModal, setConfirmModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    confirmText: string;
    confirmColor: string;
    icon: string;
    actionType: 'delete' | 'leave_captain_transfer' | 'leave_captain_delete' | 'leave_member';
    targetCaptainId?: string;
  }>({
    visible: false,
    title: '',
    message: '',
    confirmText: '',
    confirmColor: theme.error,
    icon: 'delete-forever',
    actionType: 'delete',
  });

  const targetClubId = paramClubId || user?.clubId;
  const hasClub = Boolean(clubData);
  const isViewingOwnClub = !paramClubId || Boolean(user?.clubId && paramClubId === user.clubId);

  const effectiveUserId = user?.uid || auth.currentUser?.uid || user?.email || 'player';

  const isCaptain = Boolean(
    isViewingOwnClub && (
      // 1. Explicit captainId match with uid or email
      (clubData?.captainId && effectiveUserId && (clubData.captainId === effectiveUserId || clubData.captainId === user?.email)) ||
      // 2. User is first in members list (when captainId is not set)
      (!clubData?.captainId && clubData?.members && clubData.members.length > 0 && effectiveUserId && clubData.members[0] === effectiveUserId) ||
      // 3. Club only has 1 member and user belongs to this club (creator is always the sole member)
      (!clubData?.captainId && user?.clubId && clubData?.id && user.clubId === clubData.id && (!clubData.membersCount || clubData.membersCount <= 1)) ||
      // 4. Club has no captainId set at all, but user has clubId
      (user?.clubId && clubData?.id && user.clubId === clubData.id && !clubData.captainId)
    )
  );
  const hasOtherMembers = Boolean(
    (clubData?.members && clubData.members.filter((m: string) => m && m !== effectiveUserId && m !== user?.email && m !== user?.uid).length > 0) ||
    (membersList.filter(m => m && m.uid !== effectiveUserId && m.uid !== user?.uid).length > 0) ||
    ((clubData?.membersCount ?? 0) > 1)
  );

  const loadClub = React.useCallback(async () => {
    const currentUser = userRef.current;
    if (targetClubId) {
      setIsLoadingClub(true);
      try {
        const data = await dbService.getClubById(targetClubId);
        if (data) {
          setClubData(data);

          // Gelen meydan okumaları çek
          if (data.id) {
            try {
              const challenges = await dbService.getIncomingChallenges(data.id);
              setIncomingChallenges(challenges);
            } catch (chErr) {
              console.warn('Gelen meydan okumalar çekilemedi:', chErr);
            }
          }

          const rawMemberIds = data.members && data.members.length > 0 
            ? data.members 
            : (data.captainId ? [data.captainId] : []);
          const memberIds = Array.from(new Set(rawMemberIds.filter((id): id is string => Boolean(id))));
          
          if (memberIds.length > 0) {
            const uidsToFetch = memberIds.filter(
              (mId) => !(currentUser && (currentUser.uid === mId || currentUser.email === mId))
            );
            const profilesById = uidsToFetch.length > 0
              ? await dbService.getUserProfilesByIds(uidsToFetch)
              : {};

            const memberProfiles = memberIds.map((mId: string) => {
              const isCap = Boolean(data.captainId && mId === data.captainId);
              if (currentUser && (currentUser.uid === mId || currentUser.email === mId)) {
                return {
                  uid: mId,
                  name: currentUser.name || t('myClub.youFallback'),
                  avatar: currentUser.avatar,
                  position: currentUser.position || 'OS',
                  rating: currentUser.rating || 5.0,
                  isCaptain: isCap,
                };
              }
              const p = profilesById[mId];
              if (p) {
                return {
                  uid: mId,
                  name: p.name || t('common.player'),
                  avatar: p.avatar,
                  position: p.position || 'OS',
                  rating: p.rating || 5.0,
                  isCaptain: isCap,
                };
              }
              return {
                uid: mId,
                name: isCap ? (data.captainName || t('common.captain')) : t('myClub.memberFallback'),
                avatar: undefined,
                position: 'OS',
                rating: 5.0,
                isCaptain: isCap,
              };
            });

            memberProfiles.sort((a, b) => {
              if (a.isCaptain && !b.isCaptain) return -1;
              if (!a.isCaptain && b.isCaptain) return 1;
              return (b.rating || 0) - (a.rating || 0);
            });
            setMembersList(memberProfiles);
          } else {
            setMembersList([]);
          }
        } else {
          // Hayalet kulüp temizleme: kulüp silinmişse kullanıcının profilini temizle
          if (currentUser?.clubId && targetClubId === currentUser.clubId) {
            await saveUser({
              clubId: null,
              clubName: null,
              clubLogo: null,
            }).catch(() => {});
          }
          setClubData(null);
          setMembersList([]);
          setIncomingChallenges([]);
        }
      } catch (e) {
        console.error('Kulüp getirme hatası:', e);
        appAlert.alert(t('common.error'), t('myClub.loadError'));
      } finally {
        setIsLoadingClub(false);
      }
    } else {
      setClubData(null);
      setIsLoadingClub(false);
    }
  }, [targetClubId, saveUser, t]);

  useEffect(() => {
    loadClub();
  }, [loadClub]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await loadClub();
    } finally {
      setRefreshing(false);
    }
  };

  const openDeleteClubModal = () => {
    setConfirmModal({
      visible: true,
      title: t('myClub.deleteModalTitle'),
      message: t('myClub.deleteModalMsg', { name: clubData?.name || user?.clubName || t('myClub.defaultClubName') }),
      confirmText: t('myClub.deleteModalConfirm'),
      confirmColor: theme.error,
      icon: 'delete-forever',
      actionType: 'delete',
    });
  };

  const openCaptainLeaveModal = () => {
    const currentUserId = effectiveUserId;
    const otherMembers = membersList.filter(
      (m: any) => m && m.uid !== currentUserId && m.uid !== user?.email && m.uid !== user?.uid
    );

    if (otherMembers.length === 0) {
      setConfirmModal({
        visible: true,
        title: t('myClub.captainLeaveEmptyTitle'),
        message: t('myClub.captainLeaveEmptyMsg'),
        confirmText: t('myClub.captainLeaveEmptyConfirm'),
        confirmColor: theme.error,
        icon: 'delete-forever',
        actionType: 'leave_captain_delete',
      });
    } else {
      const options = otherMembers.map((member: any) => ({
        text: member.name || t('myClub.memberFallback'),
        onPress: () => {
          setConfirmModal({
            visible: true,
            title: t('myClub.captainTransferTitle'),
            message: t('myClub.captainTransferMsg', { name: member.name || t('myClub.selectedMemberFallback') }),
            confirmText: t('myClub.captainTransferConfirm'),
            confirmColor: '#f59e0b',
            icon: 'exit-to-app',
            actionType: 'leave_captain_transfer',
            targetCaptainId: member.uid,
          });
        }
      }));
      
      options.push({ text: t('common.cancel'), style: 'cancel', onPress: () => {} } as any);

      appAlert.choose(
        t('myClub.chooseCaptainTitle'),
        t('myClub.chooseCaptainMsg'),
        options
      );
    }
  };

  const openMemberLeaveModal = () => {
    setConfirmModal({
      visible: true,
      title: t('myClub.memberLeaveTitle'),
      message: t('myClub.memberLeaveMsg', { name: clubData?.name || user?.clubName || t('myClub.defaultClubName') }),
      confirmText: t('myClub.memberLeaveConfirm'),
      confirmColor: theme.error,
      icon: 'exit-to-app',
      actionType: 'leave_member',
    });
  };

  const handleConfirmAction = async () => {
    const actionType = confirmModal.actionType;
    const targetCaptainId = confirmModal.targetCaptainId;
    setConfirmModal(prev => ({ ...prev, visible: false }));
    setActionLoading(true);

    const clubToAct = clubData?.id || user?.clubId || targetClubId;
    const currentUserId = user?.uid || auth.currentUser?.uid || effectiveUserId;

    try {
      if (actionType === 'delete' || actionType === 'leave_captain_delete') {
        if (clubToAct) {
          await dbService.deleteClub(clubToAct, currentUserId);
        }
      } else if (actionType === 'leave_captain_transfer' && targetCaptainId) {
        if (clubToAct) {
          await dbService.transferClubCaptainAndLeave(clubToAct, currentUserId, targetCaptainId);
        }
      } else if (actionType === 'leave_member') {
        if (clubToAct) {
          await dbService.leaveClub(clubToAct, currentUserId);
        }
      }

      try {
        await saveUser({
          clubId: null,
          clubName: null,
          clubLogo: null,
        });
      } catch (err) {
        console.warn('saveUser cleanup warning:', err);
      }
      setClubData(null);
      setMembersList([]);
      router.replace('/(tabs)/clubs');
    } catch (e: any) {
      console.error('Kulüp işlemi hatası:', e);
      appAlert.alert(t('myClub.opFailedTitle'), e?.message || t('myClub.opFailedMsg'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleJoinThisClub = async () => {
    if (actionLoading) return;
    if (!user?.uid) {
      appAlert.alert(t('myClub.loginRequiredTitle'), t('myClub.loginRequiredMsg'));
      return;
    }
    if (user?.clubId) {
      appAlert.alert(
        t('myClub.alreadyInClubTitle'),
        t('myClub.alreadyInClubMsg')
      );
      return;
    }
    if (!clubData?.id) return;

    if (clubData.joinPolicy === 'closed') {
      appAlert.alert(t('myClub.closedTitle'), t('myClub.closedMsg'));
      return;
    }

    if (clubData.joinPolicy === 'invite') {
      setJoinInviteInput('');
      setJoinModalVisible(true);
      return;
    }

    if (clubData.joinPolicy === 'request') {
      appAlert.confirm(
        t('myClub.requestJoinTitle'),
        t('myClub.requestJoinMsg', { name: clubData.name }),
        async () => {
          if (actionLoading) return;
          try {
            if (clubData?.id && user?.uid) {
              setActionLoading(true);
              await dbService.requestToJoinClub(clubData.id, {
                uid: user.uid,
                name: user.name || t('common.player'),
                avatar: user.avatar,
                position: user.position,
                rating: user.rating,
              });
              appAlert.alert(t('myClub.requestSentTitle'), t('myClub.requestSentMsg'));
            }
          } catch {
            appAlert.alert(t('common.error'), t('myClub.requestSentError'));
          } finally {
            setActionLoading(false);
          }
        },
        { confirmText: t('myClub.sendRequestBtn'), cancelText: t('common.cancel') }
      );
      return;
    }

    try {
      setActionLoading(true);
      await dbService.joinClub(clubData.id, user.uid, clubData.name);
      await saveUser({ clubId: clubData.id, clubName: clubData.name, clubLogo: clubData.logo });
      await loadClub();
      appAlert.alert(t('myClub.joinedSuccessTitle'), t('myClub.joinedSuccessMsg', { name: clubData.name }));
    } catch {
      appAlert.alert(t('common.error'), t('myClub.joinErrorMsg'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleJoinByInviteCode = async () => {
    if (actionLoading) return;
    if (!user?.uid) {
      appAlert.alert(t('myClub.loginRequiredTitle'), t('myClub.loginRequiredMsg'));
      return;
    }
    if (!joinInviteInput.trim()) {
      appAlert.alert(t('myClub.missingCodeTitle'), t('myClub.missingCodeMsg'));
      return;
    }
    try {
      setActionLoading(true);
      const joined = await dbService.joinClubByInviteCode(joinInviteInput.trim(), user.uid, user.name);
      await saveUser({ clubId: joined.id, clubName: joined.name, clubLogo: joined.logo });
      setJoinModalVisible(false);
      await loadClub();
      appAlert.alert(t('myClub.joinedSuccessTitle'), t('myClub.joinedByCodeMsg', { name: joined.name }));
    } catch (err: any) {
      appAlert.alert(t('common.error'), err?.message || t('myClub.invalidCodeMsg'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdatePolicy = async (newPolicy: 'open' | 'request' | 'invite' | 'closed') => {
    if (!clubData?.id || actionLoading) return;
    try {
      setActionLoading(true);
      await dbService.updateClubJoinPolicy(clubData.id, newPolicy);
      setClubData(prev => prev ? { ...prev, joinPolicy: newPolicy } : null);
      setPolicyModalVisible(false);
      appAlert.alert(t('common.success'), t('myClub.policyUpdatedMsg'));
    } catch {
      appAlert.alert(t('common.error'), t('myClub.policyUpdateErrorMsg'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleChallengeResponse = async (challenge: ClubChallengeModel, action: 'accept' | 'reject') => {
    if (actionLoading) return;
    try {
      setActionLoading(true);
      const res = await dbService.respondToClubChallenge(
        challenge, 
        action, 
        { uid: user?.uid || 'cap', name: user?.name || t('common.captain') }
      );
      await loadClub();
      if (action === 'accept' && res?.matchId) {
        appAlert.alert(t('myClub.challengeAcceptedTitle'), t('myClub.challengeAcceptedMsg'), [
          {
            text: t('myClub.goToMatchRoom'),
            onPress: () => router.push({ pathname: '/match-room', params: { matchId: res.matchId } })
          }
        ]);
      } else {
        appAlert.alert(t('myClub.challengeRejectedTitle'), t('myClub.challengeRejectedMsg'));
      }
    } catch (e: any) {
      console.error('Meydan okuma yanıtlama hatası:', e);
      appAlert.alert(t('common.error'), t('myClub.actionFailedMsg'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleJoinRequestResponse = async (applicant: { uid: string; name: string }, action: 'accept' | 'reject') => {
    if (!clubData?.id || actionLoading) return;
    try {
      setActionLoading(true);
      await dbService.respondToJoinRequest(clubData.id, applicant, action);
      await loadClub();
      appAlert.alert(
        action === 'accept' ? t('myClub.memberAcceptedTitle') : t('myClub.requestRejectedTitle'),
        action === 'accept'
          ? t('myClub.memberAcceptedMsg', { name: applicant.name })
          : t('myClub.requestRejectedMsg', { name: applicant.name })
      );
    } catch {
      appAlert.alert(t('common.error'), t('myClub.actionFailedMsg'));
    } finally {
      setActionLoading(false);
    }
  };

  const getClubShareLink = () =>
    clubData?.id
      ? `https://hiv-halisaha.vercel.app/my-club?clubId=${encodeURIComponent(clubData.id)}`
      : 'https://hiv-halisaha.vercel.app/clubs';

  const copyInviteCode = async () => {
    if (clubData?.inviteCode) {
      const clubLink = getClubShareLink();
      const invitePayload = `${clubData.inviteCode}\n${clubLink}`;
      await Clipboard.setStringAsync(invitePayload);
      appAlert.alert(t('myClub.copiedTitle'), t('myClub.copiedMsg', { code: invitePayload }));
    }
  };

  const shareInviteCode = async () => {
    if (!clubData?.inviteCode) return;
    const clubLink = getClubShareLink();
    const clubLabel = clubData.name || t('myClub.defaultClubName');
    const shareText = `${clubLabel} — ${t('myClub.inviteCodeLabel')} ${clubData.inviteCode}\n${clubLink}`;
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          try {
            await navigator.share({ title: clubLabel, text: shareText });
            return;
          } catch (err: any) {
            if (err?.name === 'AbortError') return;
          }
        }
        await Clipboard.setStringAsync(shareText);
        appAlert.alert(t('myClub.copiedTitle'), t('myClub.copiedMsg', { code: shareText }));
        return;
      }
      await Share.share({ message: shareText, title: clubLabel });
    } catch {}
  };

  const clubWins = typeof (clubData as any)?.wins === 'number' ? (clubData as any).wins : undefined;
  const clubLosses = typeof (clubData as any)?.losses === 'number' ? (clubData as any).losses : undefined;
  const clubDraws = typeof (clubData as any)?.draws === 'number' ? (clubData as any).draws : 0;
  const clubMatchesPlayed = typeof (clubData as any)?.matchesPlayed === 'number'
    ? (clubData as any).matchesPlayed
    : (clubWins !== undefined && clubLosses !== undefined ? clubWins + clubLosses + clubDraws : undefined);
  const realWinRate = clubWins !== undefined && clubMatchesPlayed !== undefined && clubMatchesPlayed > 0
    ? Math.min(100, Math.max(0, Math.round((clubWins / clubMatchesPlayed) * 100)))
    : null;

  const getPolicyInfo = (policy?: string) => {
    const resolvedPolicy = policy || 'open';
    const label = translateJoinPolicy(resolvedPolicy);
    switch (resolvedPolicy) {
      case 'request':
        return { label, desc: t('myClub.policyRequestDesc'), icon: 'how-to-reg', color: '#38bdf8' };
      case 'invite':
        return { label, desc: t('myClub.policyInviteDesc'), icon: 'vpn-key', color: '#f59e0b' };
      case 'closed':
        return { label, desc: t('myClub.policyClosedDesc'), icon: 'lock', color: theme.error };
      case 'open':
      default:
        return { label, desc: t('myClub.policyOpenDesc'), icon: 'public', color: theme.primary };
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {actionLoading && (
        <View style={styles.actionLoadingOverlay}>
          <View style={styles.actionLoadingBox}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={styles.actionLoadingText}>{t('myClub.actionLoading')}</Text>
          </View>
        </View>
      )}
      <SideMenu visible={menuVisible} onClose={() => setMenuVisible(false)} />
      <ChallengeModal 
        visible={challengeModalVisible} 
        onClose={() => setChallengeModalVisible(false)} 
        targetClub={!isViewingOwnClub ? clubData : null}
      />
      <InvitePlayerModal visible={inviteModalVisible} onClose={() => setInviteModalVisible(false)} />
      <ClubActionModal visible={clubActionModalVisible} onClose={() => setClubActionModalVisible(false)} onSuccess={loadClub} />
      
      {/* TopAppBar */}
      <View style={styles.header}>
        <View style={[styles.headerLeft, { flex: 1, marginRight: 12 }]}>
          <TouchableOpacity onPress={() => safeBack(router, '/(tabs)/clubs')} accessibilityLabel={t('myClub.a11yBack')} accessibilityRole="button">
            <MaterialIcons name="arrow-back" size={24} color={theme.primary} />
          </TouchableOpacity>
          <Text style={[styles.brandTitle, { flex: 1 }]} numberOfLines={1}>
            {isViewingOwnClub ? t('myClub.headerOwn') : (clubData?.name || t('myClub.headerDetail'))}
          </Text>
        </View>
        <TouchableOpacity style={styles.avatarContainer} onPress={() => router.push('/(tabs)/profile')} accessibilityLabel={t('myClub.a11yProfile')} accessibilityRole="button">
          <Image 
            source={{ uri: user?.avatar || 'https://lh3.googleusercontent.com/aida-public/AB6AXuDmL5Hz5EJOWErh6AR8u9TjkJdGlp59VyudXCdt-0qrvris37DncsucN9d3WVAIfgM0woMTEEk-pP8Q5RGlqgm2JhZvt-QpZW6zMs29QUq1PnXZDgQhkS0v8jkJHRHGJRg114RpCo09yyL_w7PmiICIU-dlZ4qsb21WWDvr2QDUXk82sNqxgNK--BOb1nRROMskro5IlO--TYYeuXDPeznabVwYIaZ1BOChS3YuHQ98iMHna5Lv975P8F01HCX7lhZDzEKnS1YIpUHG' }} 
            style={styles.avatar} 
          />
        </TouchableOpacity>
      </View>

      <ScrollView 
        contentContainerStyle={styles.scrollContent} 
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        {isLoadingClub && !clubData ? (
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 80, gap: 12 }}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={{ fontFamily: Fonts.body, fontSize: 13, color: theme.textMuted }}>{t('myClub.loading')}</Text>
          </View>
        ) : hasClub ? (
          <>
            {/* Hero Section: Kulübüm */}
            <View style={styles.heroSection}>
              <View style={styles.heroBgIcon}>
                <MaterialIcons name="shield" size={140} color={`${theme.primary}15`} />
              </View>
              <View style={styles.heroContent}>
                <View style={styles.clubLogoBox}>
                  {clubData?.logo ? (
                    <Image source={{ uri: clubData.logo }} style={styles.clubLogoImg} />
                  ) : (
                    <MaterialIcons name="sports-soccer" size={44} color={theme.primary} />
                  )}
                </View>
                <View style={styles.clubInfo}>
                  <Text style={styles.clubName}>{clubData?.name || (isViewingOwnClub ? user?.clubName : '') || t('myClub.defaultClubName')}</Text>
                  <View style={styles.badgesRow}>
                    <View style={styles.badgeDark}>
                      <MaterialIcons name="group" size={14} color={theme.secondary} />
                      <Text style={styles.badgeDarkText}>
                        {t('myClub.memberBadgeCount', { count: clubData?.membersCount || 1, max: clubData?.maxMembers || 50 })}
                      </Text>
                    </View>
                    <View style={styles.badgePrimary}>
                      <MaterialIcons name="military-tech" size={14} color={theme.primary} />
                      <Text style={styles.badgePrimaryText}>{t('myClub.levelBadge', { level: clubData?.level || 1 })}</Text>
                    </View>
                  </View>
                </View>
              </View>
            </View>

            {/* Stats Grid: Kulüp İstatistikleri */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{t('myClub.statsTitle')}</Text>
              <View style={styles.sectionDivider} />
            </View>
            <View style={styles.statsGrid}>
              <View style={styles.statBoxHalf}>
                <Text style={styles.statLabel}>{t('myClub.winRateLabel')}</Text>
                <View style={styles.statValueRow}>
                  <Text style={[styles.statValue, { color: theme.primary }]}>
                    {realWinRate !== null ? t('myClub.winRateValue', { rate: realWinRate }) : '—'}
                  </Text>
                  <MaterialIcons name="trending-up" size={16} color={theme.primary} />
                </View>
              </View>
              <View style={styles.statBoxHalf}>
                 <Text style={styles.statLabel}>{t('myClub.clubPointsLabel')}</Text>
                 <View style={styles.statValueRow}>
                   <Text style={[styles.statValue, { color: theme.secondary }]}>
                     {t('myClub.pointsValue', { points: clubData?.points || 100 })}
                   </Text>
                   <MaterialIcons name="emoji-events" size={16} color={theme.secondary} />
                 </View>
              </View>
              <View style={styles.statBoxFull}>
                <Text style={styles.statLabel}>{t('myClub.leagueStatusLabel')}</Text>
                <View style={styles.statValueRowSpaced}>
                  <Text style={[styles.statValue, { color: theme.text }]}>{t('myClub.leagueStatusActive')}</Text>
                  <View style={styles.rankBadge}>
                    <Text style={styles.rankBadgeText}>{t('myClub.regionalLeague')}</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Clan Policy & Invite Code Section */}
            <View style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 16, marginTop: 16, gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, marginRight: 8 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: `${getPolicyInfo(clubData?.joinPolicy).color}20`, alignItems: 'center', justifyContent: 'center' }}>
                    <MaterialIcons name={getPolicyInfo(clubData?.joinPolicy).icon as any} size={20} color={getPolicyInfo(clubData?.joinPolicy).color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.text }}>
                        {getPolicyInfo(clubData?.joinPolicy).label}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: Fonts.body, fontSize: 11, color: theme.textMuted }}>
                      {getPolicyInfo(clubData?.joinPolicy).desc}
                    </Text>
                  </View>
                </View>
                {isCaptain && isViewingOwnClub && (
                  <TouchableOpacity
                    style={{ backgroundColor: `${theme.primary}20`, borderWidth: 1, borderColor: theme.primary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
                    onPress={() => setPolicyModalVisible(true)}
                    activeOpacity={0.8}
                  >
                    <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 11, color: theme.primary }}>{t('myClub.editBtn')}</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Invite Code row (Yalnızca kulüp üyeleri görebilir) */}
              {isViewingOwnClub && clubData?.inviteCode ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: theme.background, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: theme.borderSubtle }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <MaterialIcons name="vpn-key" size={16} color={theme.primary} />
                    <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: 12, color: theme.textMuted }}>{t('myClub.inviteCodeLabel')}</Text>
                    <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.primary, letterSpacing: 1 }}>{clubData.inviteCode}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <TouchableOpacity onPress={copyInviteCode} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2, paddingHorizontal: 6 }} activeOpacity={0.7}>
                      <MaterialIcons name="content-copy" size={14} color={theme.primary} />
                      <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 11, color: theme.primary }}>{t('myClub.copyBtn')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={shareInviteCode} style={{ paddingVertical: 2, paddingHorizontal: 4 }} activeOpacity={0.7} accessibilityLabel={t('myClub.inviteCodeLabel')} accessibilityRole="button">
                      <MaterialIcons name="share" size={15} color={theme.primary} />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </View>

            {/* Gelen Meydan Okumalar (Kaptan Görünümü) */}
            {isCaptain && isViewingOwnClub && incomingChallenges.length > 0 && (
              <View style={{ marginTop: 20 }}>
                <View style={styles.sectionHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.sectionTitle}>{t('myClub.incomingChallengesTitle')}</Text>
                    <View style={[styles.memberCountBadge, { backgroundColor: '#a855f7' }]}>
                      <Text style={[styles.memberCountBadgeText, { color: '#ffffff' }]}>{incomingChallenges.length}</Text>
                    </View>
                  </View>
                </View>
                <View style={{ gap: 10, marginTop: 10 }}>
                  {incomingChallenges.map((ch) => (
                    <View key={ch.id} style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: '#a855f7', borderRadius: 14, padding: 14, gap: 10 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <MaterialIcons name="sports-mma" size={22} color="#c084fc" />
                          <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 15, color: theme.text }}>{ch.fromClubName}</Text>
                        </View>
                        <View style={{ backgroundColor: 'rgba(168, 85, 247, 0.15)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                          <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 11, color: '#c084fc' }}>{t('myClub.matchOfferBadge')}</Text>
                        </View>
                      </View>
                      <Text style={{ fontFamily: Fonts.body, fontSize: 13, color: theme.textMuted }}>
                        📍 {ch.venue} • ⏰ {formatMatchDateDisplay(ch.date)}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                        <TouchableOpacity
                          style={[
                            { flex: 1, backgroundColor: `${theme.primary}20`, borderWidth: 1, borderColor: theme.primary, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
                            actionLoading && { opacity: 0.6 }
                          ]}
                          onPress={() => handleChallengeResponse(ch, 'accept')}
                          disabled={actionLoading}
                          activeOpacity={0.8}
                        >
                          <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 12, color: theme.primary }}>{t('myClub.acceptAndGoMatch')}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            { flex: 1, backgroundColor: `${theme.error}15`, borderWidth: 1, borderColor: theme.error, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
                            actionLoading && { opacity: 0.6 }
                          ]}
                          onPress={() => handleChallengeResponse(ch, 'reject')}
                          disabled={actionLoading}
                          activeOpacity={0.8}
                        >
                          <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 12, color: theme.error }}>{t('myClub.rejectBtn')}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Katılım İstekleri (Kaptan Görünümü) */}
            {isCaptain && isViewingOwnClub && Boolean(clubData?.joinRequests && clubData.joinRequests.length > 0) && (
              <View style={{ marginTop: 20 }}>
                <View style={styles.sectionHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.sectionTitle}>{t('myClub.joinRequestsTitle')}</Text>
                    <View style={[styles.memberCountBadge, { backgroundColor: '#38bdf8' }]}>
                      <Text style={[styles.memberCountBadgeText, { color: '#ffffff' }]}>{clubData?.joinRequests?.length}</Text>
                    </View>
                  </View>
                </View>
                <View style={{ gap: 10, marginTop: 10 }}>
                  {clubData?.joinRequests?.map((req) => (
                    <View key={req.uid} style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <View style={styles.memberAvatarBox}>
                          {req.avatar ? (
                            <Image source={{ uri: req.avatar }} style={styles.memberAvatar} />
                          ) : (
                            <MaterialIcons name="person" size={24} color={theme.textMuted} />
                          )}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 14, color: theme.text }}>{req.name}</Text>
                          <Text style={{ fontFamily: Fonts.body, fontSize: 12, color: theme.textMuted }}>{req.position ? translatePosition(req.position) : t('myClub.noPosition')} • ★ {(req.rating || 5.0).toFixed(1)}</Text>
                        </View>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity
                          style={[{ backgroundColor: theme.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 }, actionLoading && { opacity: 0.6 }]}
                          onPress={() => handleJoinRequestResponse(req, 'accept')}
                          disabled={actionLoading}
                          activeOpacity={0.8}
                        >
                          <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 12, color: theme.background }}>{t('myClub.acceptShort')}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[{ backgroundColor: `${theme.error}20`, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 }, actionLoading && { opacity: 0.6 }]}
                          onPress={() => handleJoinRequestResponse(req, 'reject')}
                          disabled={actionLoading}
                          activeOpacity={0.8}
                        >
                          <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 12, color: theme.error }}>{t('myClub.rejectShort')}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Club Quick Action Buttons */}
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
              {isViewingOwnClub ? (
                <>
                  <TouchableOpacity 
                    style={{ flex: 1, backgroundColor: 'rgba(168, 85, 247, 0.15)', borderWidth: 1, borderColor: '#a855f7', borderRadius: 12, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                    activeOpacity={0.8}
                    onPress={() => setChallengeModalVisible(true)}
                  >
                    <MaterialIcons name="sports-mma" size={18} color="#c084fc" />
                    <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 12, color: '#c084fc', letterSpacing: 0.5 }}>{t('myClub.challengeBtn')}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity 
                    style={{ flex: 1, backgroundColor: `${theme.secondary}26`, borderWidth: 1, borderColor: theme.secondary, borderRadius: 12, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                    activeOpacity={0.8}
                    onPress={() => setInviteModalVisible(true)}
                  >
                    <MaterialIcons name="person-add" size={18} color={theme.secondary} />
                    <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 12, color: theme.secondary, letterSpacing: 0.5 }}>{t('myClub.invitePlayerBtn')}</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  {user?.clubId && user.clubId !== clubData?.id ? (
                    <TouchableOpacity 
                      style={{ flex: 1, backgroundColor: 'rgba(168, 85, 247, 0.15)', borderWidth: 1, borderColor: '#a855f7', borderRadius: 12, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                      activeOpacity={0.8}
                      onPress={() => setChallengeModalVisible(true)}
                    >
                      <MaterialIcons name="sports-mma" size={18} color="#c084fc" />
                      <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 12, color: '#c084fc', letterSpacing: 0.5 }}>{t('myClub.challengeThisClubBtn')}</Text>
                    </TouchableOpacity>
                  ) : null}

                  {!user?.clubId ? (
                    <TouchableOpacity 
                      style={{ flex: 1, backgroundColor: `${theme.primary}26`, borderWidth: 1, borderColor: theme.primary, borderRadius: 12, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                      activeOpacity={0.8}
                      onPress={handleJoinThisClub}
                      disabled={actionLoading}
                    >
                      <MaterialIcons name="person-add" size={18} color={theme.primary} />
                      <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 12, color: theme.primary, letterSpacing: 0.5 }}>{t('myClub.joinThisClubBtn')}</Text>
                    </TouchableOpacity>
                  ) : null}
                </>
              )}
            </View>

            {/* Club Squad & Members Section (Kulüp Kadrosu & Üye Listesi) */}
            <View style={{ marginTop: 24 }}>
              <View style={styles.sectionHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={styles.sectionTitle}>{t('myClub.squadTitle')}</Text>
                  <View style={styles.memberCountBadge}>
                    <Text style={styles.memberCountBadgeText}>
                      {t('myClub.memberCountLabel', { count: membersList.length > 0 ? membersList.length : (clubData?.membersCount || 1) })}
                    </Text>
                  </View>
                </View>
                {isViewingOwnClub && (
                  <TouchableOpacity onPress={() => setInviteModalVisible(true)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 12, color: theme.primary }}>{t('myClub.inviteInlineBtn')}</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.membersGrid}>
                {(membersList.length > 0 ? membersList : [
                  {
                    uid: clubData?.captainId || 'cap',
                    name: clubData?.captainName || (isViewingOwnClub ? user?.name : t('common.captain')) || t('common.captain'),
                    avatar: isViewingOwnClub ? user?.avatar : undefined,
                    position: isViewingOwnClub ? (user?.position || 'OS') : 'OS',
                    rating: isViewingOwnClub ? (user?.rating || 5.0) : 5.0,
                    isCaptain: true,
                  }
                ]).map((member, idx) => (
                  <View key={member.uid || idx} style={[styles.memberCard, member.isCaptain && styles.captainCard]}>
                    <View style={styles.memberCardLeft}>
                      <View style={styles.memberAvatarBox}>
                        {member.avatar ? (
                          <Image source={{ uri: member.avatar }} style={styles.memberAvatar} />
                        ) : (
                          <MaterialIcons name="person" size={24} color={theme.textMuted} />
                        )}
                        {member.isCaptain && (
                          <View style={styles.crownIconBox}>
                            <MaterialIcons name="military-tech" size={13} color="#f59e0b" />
                          </View>
                        )}
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.memberName} numberOfLines={1}>
                            {member.name}
                          </Text>
                          {member.isCaptain ? (
                            <View style={styles.captainPill}>
                              <Text style={styles.captainPillText}>{t('myClub.captainPill')}</Text>
                            </View>
                          ) : (
                            <View style={styles.memberPill}>
                              <Text style={styles.memberPillText}>{t('myClub.memberPill')}</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.memberSubInfo}>
                          {member.position ? translatePosition(member.position) : t('myClub.noPosition')} • ★ {(member.rating || 5.0).toFixed(1)}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            </View>

            {/* Club Management / Interaction Section */}
            <View style={{ marginTop: 24, gap: 12 }}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>
                  {isViewingOwnClub ? t('myClub.managementTitle') : t('myClub.interactionTitle')}
                </Text>
                <View style={styles.sectionDivider} />
              </View>

              {isViewingOwnClub ? (
                isCaptain ? (
                  <View style={{ gap: 10 }}>
                    <TouchableOpacity 
                      style={[styles.primaryActionBtn, { width: '100%', backgroundColor: `${theme.primary}20`, borderWidth: 1.5, borderColor: theme.primary }]}
                      activeOpacity={0.85}
                      onPress={handleOpenEditClubModal}
                      disabled={actionLoading}
                    >
                      <MaterialIcons name="edit" size={20} color={theme.primary} />
                      <Text style={[styles.primaryActionBtnText, { color: theme.primary }]}>{t('myClub.editClubDetailsBtn')}</Text>
                    </TouchableOpacity>

                    {hasOtherMembers ? (
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        <TouchableOpacity 
                          style={[styles.dangerBtn, { flex: 1, borderColor: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.12)' }]}
                          activeOpacity={0.8}
                          onPress={openCaptainLeaveModal}
                          disabled={actionLoading}
                        >
                          <MaterialIcons name="exit-to-app" size={18} color="#f59e0b" />
                          <Text style={[styles.dangerBtnText, { color: '#f59e0b' }]}>{t('myClub.leaveTransferBtn')}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity 
                          style={[styles.dangerBtn, { flex: 1, borderColor: theme.error, backgroundColor: `${theme.error}15` }]}
                          activeOpacity={0.8}
                          onPress={openDeleteClubModal}
                          disabled={actionLoading}
                        >
                          <MaterialIcons name="delete-forever" size={18} color={theme.error} />
                          <Text style={[styles.dangerBtnText, { color: theme.error }]}>{t('myClub.deleteClubBtn')}</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      /* Kulüpte başka üye yoksa devret butonu gösterilmez, doğrudan tek tuş Kulübü Sil çıkar */
                      <TouchableOpacity 
                        style={[styles.dangerBtn, { width: '100%', borderColor: theme.error, backgroundColor: `${theme.error}15` }]}
                        activeOpacity={0.8}
                        onPress={openDeleteClubModal}
                        disabled={actionLoading}
                      >
                        <MaterialIcons name="delete-forever" size={18} color={theme.error} />
                        <Text style={[styles.dangerBtnText, { color: theme.error }]}>{t('myClub.deleteClubBtn')}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : (
                  <TouchableOpacity 
                    style={[styles.dangerBtn, { borderColor: theme.error, backgroundColor: `${theme.error}15` }]}
                    activeOpacity={0.8}
                    onPress={openMemberLeaveModal}
                    disabled={actionLoading}
                  >
                    <MaterialIcons name="exit-to-app" size={18} color={theme.error} />
                    <Text style={[styles.dangerBtnText, { color: theme.error }]}>{t('myClub.leaveClubBtn')}</Text>
                  </TouchableOpacity>
                )
              ) : (
                /* Viewing other club: show join or challenge actions */
                <View style={{ gap: 10 }}>
                  {!user?.clubId ? (
                    <TouchableOpacity 
                      style={[styles.primaryActionBtn, { width: '100%' }]}
                      activeOpacity={0.85}
                      onPress={handleJoinThisClub}
                      disabled={actionLoading}
                    >
                      <MaterialIcons name="person-add" size={20} color={theme.onPrimary} />
                      <Text style={styles.primaryActionBtnText}>{t('myClub.joinClubBtn')}</Text>
                    </TouchableOpacity>
                  ) : user.clubId === clubData?.id ? (
                    <TouchableOpacity 
                      style={[styles.dangerBtn, { borderColor: theme.error, backgroundColor: `${theme.error}15` }]}
                      activeOpacity={0.8}
                      onPress={openMemberLeaveModal}
                      disabled={actionLoading}
                    >
                      <MaterialIcons name="exit-to-app" size={18} color={theme.error} />
                      <Text style={[styles.dangerBtnText, { color: theme.error }]}>{t('myClub.leaveClubBtn')}</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity 
                      style={[styles.dangerBtn, { borderColor: '#a855f7', backgroundColor: 'rgba(168, 85, 247, 0.15)' }]}
                      activeOpacity={0.85}
                      onPress={() => setChallengeModalVisible(true)}
                    >
                      <MaterialIcons name="sports-mma" size={18} color="#c084fc" />
                      <Text style={[styles.dangerBtnText, { color: '#c084fc' }]}>{t('myClub.challengeWithOurClubBtn')}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          </>
        ) : paramClubId ? (
          /* Kulüp Bulunamadı (Silinmiş veya Geçersiz Kulüp) */
          <View style={styles.emptyClubContainer}>
            <View style={styles.emptyShieldWrap}>
              <MaterialIcons name="shield" size={80} color={theme.surfaceContainerHighest} />
              <MaterialIcons name="error-outline" size={28} color={theme.error} style={styles.emptyLockIcon} />
            </View>
            <Text style={styles.emptyTitle}>{t('myClub.notFoundTitle')}</Text>
            <Text style={styles.emptyDesc}>
              {t('myClub.notFoundDesc')}
            </Text>
            <View style={styles.emptyBtnGroup}>
              <TouchableOpacity
                style={styles.primaryActionBtn}
                onPress={() => safeBack(router, '/(tabs)/clubs')}
                accessibilityLabel={t('myClub.goBackBtn')}
                accessibilityRole="button"
              >
                <MaterialIcons name="arrow-back" size={20} color={theme.onPrimary} />
                <Text style={styles.primaryActionBtnText}>{t('myClub.goBackBtn')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          /* Empty State: Kulübü Olmayan Kullanıcı */
          <View style={styles.emptyClubContainer}>
            <View style={styles.emptyShieldWrap}>
              <MaterialIcons name="shield" size={80} color={theme.surfaceContainerHighest} />
              <MaterialIcons name="lock" size={28} color={theme.primary} style={styles.emptyLockIcon} />
            </View>
            <Text style={styles.emptyTitle}>{t('myClub.emptyTitle')}</Text>
            <Text style={styles.emptyDesc}>
              {t('myClub.emptyDesc')}
            </Text>

            <View style={styles.emptyBtnGroup}>
              <TouchableOpacity style={styles.primaryActionBtn} onPress={() => router.push('/(tabs)/clubs')} accessibilityLabel={t('myClub.exploreClubsBtn')} accessibilityRole="button">
                <MaterialIcons name="explore" size={20} color={theme.onPrimary} />
                <Text style={styles.primaryActionBtnText}>{t('myClub.exploreClubsBtn')}</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.secondaryActionBtn} onPress={() => setClubActionModalVisible(true)} accessibilityLabel={t('myClub.createOwnClubBtn')} accessibilityRole="button">
                <MaterialIcons name="add-circle-outline" size={20} color={theme.primary} />
                <Text style={styles.secondaryActionBtnText}>{t('myClub.createOwnClubBtn')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      {/* In-App Confirmation Modal */}
      <AppModal 
        visible={confirmModal.visible} 
        transparent 
        animationType="fade" 
        onClose={() => setConfirmModal(prev => ({ ...prev, visible: false }))}
      >
        <View style={styles.confirmModalOverlay}>
          <View style={styles.confirmModalBox}>
            <View style={[styles.confirmIconCircle, { backgroundColor: `${confirmModal.confirmColor}18` }]}>
              <MaterialIcons name={confirmModal.icon as any} size={36} color={confirmModal.confirmColor} />
            </View>
            <Text style={styles.confirmModalTitle}>{confirmModal.title}</Text>
            <Text style={styles.confirmModalDesc}>{confirmModal.message}</Text>
            <View style={styles.confirmModalBtnRow}>
              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={() => setConfirmModal(prev => ({ ...prev, visible: false }))}
                activeOpacity={0.8}
              >
                <Text style={styles.confirmCancelBtnText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmSubmitBtn, { backgroundColor: confirmModal.confirmColor }]}
                onPress={handleConfirmAction}
                activeOpacity={0.85}
              >
                <Text style={styles.confirmSubmitBtnText}>{confirmModal.confirmText}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </AppModal>

      {/* Clan Join Policy Picker Modal (Kaptan İçin) */}
      <AppModal
        visible={policyModalVisible}
        transparent
        animationType="fade"
        onClose={() => setPolicyModalVisible(false)}
      >
        <View style={styles.confirmModalOverlay}>
          <View style={[styles.confirmModalBox, { maxWidth: 380 }]}>
            <View style={[styles.confirmIconCircle, { backgroundColor: `${theme.primary}18` }]}>
              <MaterialIcons name="admin-panel-settings" size={32} color={theme.primary} />
            </View>
            <Text style={styles.confirmModalTitle}>{t('myClub.policyModalTitle')}</Text>
            <Text style={styles.confirmModalDesc}>
              {t('myClub.policyModalDesc')}
            </Text>

            <View style={{ gap: 8, marginVertical: 12, width: '100%' }}>
              {[
                { key: 'open', label: translateJoinPolicy('open'), desc: t('myClub.policyOpenDesc'), icon: 'public', color: theme.primary },
                { key: 'request', label: translateJoinPolicy('request'), desc: t('myClub.policyRequestDesc'), icon: 'how-to-reg', color: '#38bdf8' },
                { key: 'invite', label: translateJoinPolicy('invite'), desc: t('myClub.policyInviteDesc'), icon: 'vpn-key', color: '#f59e0b' },
                { key: 'closed', label: translateJoinPolicy('closed'), desc: t('myClub.policyClosedDesc'), icon: 'lock', color: theme.error },
              ].map((opt) => {
                const isSelected = (clubData?.joinPolicy || 'open') === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      padding: 12,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: isSelected ? opt.color : theme.borderSubtle,
                      backgroundColor: isSelected ? `${opt.color}15` : theme.surface,
                    }}
                    onPress={() => handleUpdatePolicy(opt.key as any)}
                    activeOpacity={0.8}
                  >
                    <MaterialIcons name={opt.icon as any} size={22} color={opt.color} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.text }}>{opt.label}</Text>
                      <Text style={{ fontFamily: Fonts.body, fontSize: 11, color: theme.textMuted }}>{opt.desc}</Text>
                    </View>
                    {isSelected && <MaterialIcons name="check-circle" size={18} color={opt.color} />}
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={[styles.confirmCancelBtn, { width: '100%', alignItems: 'center' }]}
              onPress={() => setPolicyModalVisible(false)}
            >
              <Text style={styles.confirmCancelBtnText}>{t('common.close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </AppModal>

      {/* Join with Invite Code Modal */}
      <AppModal
        visible={joinModalVisible}
        transparent
        animationType="fade"
        onClose={() => setJoinModalVisible(false)}
      >
        <View style={styles.confirmModalOverlay}>
          <View style={[styles.confirmModalBox, { maxWidth: 360 }]}>
            <View style={[styles.confirmIconCircle, { backgroundColor: '#f59e0b18' }]}>
              <MaterialIcons name="vpn-key" size={32} color="#f59e0b" />
            </View>
            <Text style={styles.confirmModalTitle}>{t('myClub.inviteModalTitle')}</Text>
            <Text style={styles.confirmModalDesc}>
              {t('myClub.inviteModalDesc', { name: clubData?.name || t('myClub.defaultClubName') })}
            </Text>

            <TextInput
              style={{
                width: '100%',
                backgroundColor: theme.surface,
                borderWidth: 1,
                borderColor: theme.border,
                borderRadius: 10,
                paddingHorizontal: 14,
                paddingVertical: 10,
                fontFamily: Fonts.headlineBold,
                fontSize: 16,
                letterSpacing: 2,
                textAlign: 'center',
                color: theme.text,
                marginVertical: 12,
              }}
              placeholder={t('myClub.inviteModalPlaceholder')}
              placeholderTextColor={theme.textMuted}
              value={joinInviteInput}
              onChangeText={setJoinInviteInput}
              autoCapitalize="characters"
            />

            <View style={styles.confirmModalBtnRow}>
              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={() => setJoinModalVisible(false)}
                disabled={actionLoading}
              >
                <Text style={styles.confirmCancelBtnText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmSubmitBtn, { backgroundColor: theme.primary }, actionLoading && { opacity: 0.6 }]}
                onPress={handleJoinByInviteCode}
                disabled={actionLoading}
              >
                <Text style={[styles.confirmSubmitBtnText, { color: theme.background }]}>{t('myClub.joinBtn')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </AppModal>

      {/* Kulüp Bilgilerini Düzenle Modalı (Kaptan İçin) */}
      <AppModal
        visible={editClubModalVisible}
        transparent
        animationType="slide"
        onClose={() => setEditClubModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.confirmModalOverlay}
        >
          <View style={[styles.confirmModalBox, { maxWidth: 420, maxHeight: '88%', padding: 20 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <MaterialIcons name="edit" size={24} color={theme.primary} />
                <Text style={styles.confirmModalTitle}>{t('myClub.editModalTitle')}</Text>
              </View>
              <TouchableOpacity onPress={() => setEditClubModalVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel={t('common.close')}>
                <MaterialIcons name="close" size={22} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ width: '100%' }} showsVerticalScrollIndicator={false}>
              <Text style={styles.editInputLabel}>{t('myClub.editNameLabel')}</Text>
              <TextInput
                value={editClubName}
                onChangeText={setEditClubName}
                placeholder={t('myClub.editNamePlaceholder')}
                placeholderTextColor={theme.textMuted}
                style={styles.editTextInput}
              />

              <Text style={styles.editInputLabel}>{t('myClub.editDescLabel')}</Text>
              <TextInput
                value={editClubDesc}
                onChangeText={setEditClubDesc}
                placeholder={t('myClub.editDescPlaceholder')}
                placeholderTextColor={theme.textMuted}
                multiline
                numberOfLines={3}
                style={[styles.editTextInput, { height: 72, textAlignVertical: 'top' }]}
              />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.editInputLabel}>{t('myClub.editCityLabel')}</Text>
                  <TextInput
                    value={editClubCity}
                    onChangeText={setEditClubCity}
                    placeholder={t('myClub.editCityPlaceholder')}
                    placeholderTextColor={theme.textMuted}
                    style={styles.editTextInput}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.editInputLabel}>{t('myClub.editDistrictLabel')}</Text>
                  <TextInput
                    value={editClubDistrict}
                    onChangeText={setEditClubDistrict}
                    placeholder={t('myClub.editDistrictPlaceholder')}
                    placeholderTextColor={theme.textMuted}
                    style={styles.editTextInput}
                  />
                </View>
              </View>

              <Text style={styles.editInputLabel}>{t('myClub.editAvailableDateLabel')}</Text>
              <TextInput
                value={editClubAvailableDate}
                onChangeText={setEditClubAvailableDate}
                placeholder={t('myClub.editAvailableDatePlaceholder')}
                placeholderTextColor={theme.textMuted}
                style={styles.editTextInput}
              />

              <Text style={styles.editInputLabel}>{t('myClub.editVenueLabel')}</Text>
              <TextInput
                value={editClubVenueName}
                onChangeText={setEditClubVenueName}
                placeholder={t('myClub.editVenuePlaceholder')}
                placeholderTextColor={theme.textMuted}
                style={styles.editTextInput}
              />
            </ScrollView>

            <View style={[styles.confirmModalBtnRow, { marginTop: 16, width: '100%' }]}>
              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={() => setEditClubModalVisible(false)}
                disabled={savingClubEdit}
              >
                <Text style={styles.confirmCancelBtnText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmSubmitBtn, { backgroundColor: theme.primary }, savingClubEdit && { opacity: 0.7 }]}
                onPress={handleSaveClubDetails}
                disabled={savingClubEdit}
              >
                <Text style={styles.confirmSubmitBtnText}>
                  {savingClubEdit ? t('myClub.savingBtn') : t('common.save')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </AppModal>
    </SafeAreaView>
  );
}

const createStyles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background
  },
  header: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16
  },
  brandTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 20,
    color: theme.primary,
    letterSpacing: -0.5
  },
  avatarContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.primary
  },
  avatar: {
    width: '100%',
    height: '100%'
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 60
  },
  heroSection: {
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.border,
    position: 'relative',
    overflow: 'hidden',
    marginBottom: 24
  },
  heroBgIcon: {
    position: 'absolute',
    right: -20,
    bottom: -20,
    opacity: 0.5
  },
  heroContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16
  },
  clubLogoBox: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: `${theme.primary}15`,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: `${theme.primary}40`,
    overflow: 'hidden'
  },
  clubLogoImg: {
    width: '100%',
    height: '100%',
    borderRadius: 34
  },
  clubInfo: {
    flex: 1,
    gap: 6
  },
  clubName: {
    fontFamily: Fonts.headlineBold,
    fontSize: 22,
    color: theme.text
  },
  badgesRow: {
    flexDirection: 'row',
    gap: 8
  },
  badgeDark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.surfaceContainerHighest,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6
  },
  badgeDarkText: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: theme.textMuted
  },
  badgePrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${theme.primary}20`,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6
  },
  badgePrimaryText: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: theme.primary,
    fontWeight: 'bold'
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12
  },
  sectionTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.textMuted,
    letterSpacing: 0.5
  },
  sectionDivider: {
    flex: 1,
    height: 1,
    backgroundColor: theme.borderSubtle
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12
  },
  statBoxHalf: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: theme.surface,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border
  },
  statBoxFull: {
    width: '100%',
    backgroundColor: theme.surface,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border
  },
  statLabel: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: theme.textMuted,
    marginBottom: 6
  },
  statValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  statValueRowSpaced: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  statValue: {
    fontFamily: Fonts.headlineBold,
    fontSize: 22,
    color: theme.text
  },
  rankBadge: {
    backgroundColor: `${theme.primary}20`,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6
  },
  rankBadgeText: {
    fontFamily: Fonts.label,
    fontSize: 11,
    color: theme.primary,
    fontWeight: 'bold'
  },
  emptyClubContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 16
  },
  emptyShieldWrap: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: theme.border,
    position: 'relative'
  },
  emptyLockIcon: {
    position: 'absolute',
    bottom: 24,
    right: 24
  },
  emptyTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 18,
    color: theme.text,
    textAlign: 'center',
    marginBottom: 10
  },
  emptyDesc: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: theme.textMuted,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 32
  },
  emptyBtnGroup: {
    width: '100%',
    gap: 12
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.primary,
    height: 52,
    borderRadius: 12,
    gap: 8
  },
  primaryActionBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.onPrimary
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.surface,
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.primary,
    gap: 8
  },
  secondaryActionBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.primary
  },
  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  dangerBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  actionLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLoadingBox: {
    backgroundColor: theme.surfaceContainerHigh,
    paddingVertical: 24,
    paddingHorizontal: 28,
    borderRadius: 16,
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: `${theme.primary}40`,
  },
  actionLoadingText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.text,
  },
  memberCountBadge: {
    backgroundColor: `${theme.primary}20`,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  memberCountBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.primary,
  },
  membersGrid: {
    gap: 10,
    marginTop: 12,
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surfaceContainer,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  captainCard: {
    borderColor: 'rgba(245, 158, 11, 0.4)',
    backgroundColor: 'rgba(245, 158, 11, 0.05)',
  },
  memberCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  memberAvatarBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.surfaceContainerHighest,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'visible',
  },
  memberAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  crownIconBox: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#1f1b13',
    borderRadius: 10,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#f59e0b',
  },
  memberName: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.text,
  },
  memberSubInfo: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  captainPill: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  captainPillText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: '#f59e0b',
  },
  memberPill: {
    backgroundColor: `${theme.primary}15`,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  memberPillText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: theme.primary,
  },
  confirmModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  confirmModalBox: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: theme.surface,
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
  },
  confirmIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  confirmModalTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 18,
    color: theme.text,
    textAlign: 'center',
    marginBottom: 8,
  },
  confirmModalDesc: {
    fontFamily: Fonts.body,
    fontSize: 13,
    color: theme.textMuted,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  confirmModalBtnRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  confirmCancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: theme.surfaceContainerHighest,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  confirmCancelBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.textMuted,
  },
  confirmSubmitBtn: {
    flex: 1.3,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmSubmitBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: '#ffffff',
  },
  editInputLabel: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.textMuted,
    letterSpacing: 0.5,
    marginBottom: 4,
    marginTop: 10,
  },
  editTextInput: {
    backgroundColor: theme.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.text,
    fontFamily: Fonts.body,
    fontSize: 13,
  },
});
