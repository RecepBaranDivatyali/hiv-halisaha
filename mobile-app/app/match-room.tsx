import React, { useState, useRef } from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, Image, TextInput, Linking, Switch, KeyboardAvoidingView, Platform, Share, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { MatchPaymentModal } from '@/components/MatchPaymentModal';
import { PitchReviewModal } from '@/components/PitchReviewModal';
import { MatchStoryModal } from '@/components/MatchStoryModal';
import { WeatherAlertCard } from '@/components/WeatherAlertCard';
import { AppModal as Modal } from '@/components/AppModal';
import { PlayerProfileModal, PlayerProfileData } from '@/components/PlayerProfileModal';
import * as Clipboard from 'expo-clipboard';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { useMatches } from '@/hooks/use-matches';
import { useAuth } from '@/hooks/use-auth';
import { dbService, MatchModel, BenchPlayer, MatchJoinRequest } from '@/services/dbService';
import { auth } from '@/services/firebaseConfig';
import { PITCH_DATABASE } from '@/config/pitches';
import { parseTargetTimestamp, getMatchEndTimestamp, isMatchEnded } from '@/services/dateUtils';
import { appAlert } from '@/services/appAlert';
import { logEvent } from '@/services/analytics';
import { pickParam, safeBack } from '@/utils/navigation';
import { addMatchToCalendar } from '@/utils/calendar';
import { useTranslation } from '@/context/LanguageContext';
import {
  formatMatchDateDisplay,
  formatLocaleNumber,
  translatePosition,
  toLocaleUpper,
  TranslationKey,
} from '@/i18n';

const normalizeTr = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/\u0307/g, '');

const SLOT_ROLE_TRANSLATIONS: Record<string, TranslationKey> = {
  'sol def': 'matchRoom.pos.leftDef',
  'left def': 'matchRoom.pos.leftDef',
  'left defender': 'matchRoom.pos.leftDef',
  'sağ def': 'matchRoom.pos.rightDef',
  'sag def': 'matchRoom.pos.rightDef',
  'right def': 'matchRoom.pos.rightDef',
  'right defender': 'matchRoom.pos.rightDef',
  'sol forvet': 'matchRoom.pos.leftFwd',
  'left fwd': 'matchRoom.pos.leftFwd',
  'left forward': 'matchRoom.pos.leftFwd',
  'sağ forvet': 'matchRoom.pos.rightFwd',
  'sag forvet': 'matchRoom.pos.rightFwd',
  'right fwd': 'matchRoom.pos.rightFwd',
  'right forward': 'matchRoom.pos.rightFwd',
  'forvet': 'position.fw',
  'os_sol': 'position.lm',
  'os_orta': 'position.cm',
  'os_sag': 'position.rm',
  'def_sol': 'matchRoom.pos.leftDef',
  'def_stp': 'position.cb',
  'def_sag': 'matchRoom.pos.rightDef',
  'forvet_sol': 'matchRoom.pos.leftFwd',
  'forvet_sag': 'matchRoom.pos.rightFwd',
  'kaleci': 'position.gk',
  'kaptan': 'common.captain',
};

interface PlayerPayment {
  slotKey: string;
  uid: string;
  name: string;
  role: string;
  avatar: string;
  paid: boolean;
  paymentStatus: 'paid' | 'pending_approval' | 'unpaid' | 'cash_on_pitch' | 'exempt';
  paymentMethod: 'iban' | 'cash';
  amount: number;
  isGk: boolean;
}

const JOIN_TERMS_KEYS = [
  'matchRoom.joinTerms.open',
  'matchRoom.joinTerms.request',
  'matchRoom.joinTerms.invite',
  'matchRoom.joinTerms.closed',
] as const;

export default function MatchRoomScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { t, translateDynamic } = useTranslation();
  const styles = React.useMemo(() => createStyles(theme), [theme]);

  const joinTermsLabels = React.useMemo(
    () => JOIN_TERMS_KEYS.map((key) => t(key)),
    [t]
  );

  const translateSlotRole = React.useCallback(
    (role?: string | null): string => {
      if (!role) return '';
      const trimmed = role.trim();
      if (!trimmed) return '';
      const stripped = trimmed.replace(/^[AB]_/, '');
      const normalized = normalizeTr(stripped);
      const directKey = SLOT_ROLE_TRANSLATIONS[normalized];
      if (directKey) return t(directKey);
      return translatePosition(stripped);
    },
    [t]
  );
  const params = useLocalSearchParams<{ id?: string | string[]; matchId?: string | string[] }>();
  const matchIdParam = pickParam(params.matchId) || pickParam(params.id);
  const { matches, deleteMatch, reloadMatches } = useMatches();
  
  // Realtime match state
  const [remoteMatch, setRemoteMatch] = useState<MatchModel | null>(null);
  const slotActionInFlightRef = useRef(false);
  
  // Find the active match — prefer the one passed by param, else use the first one
  const fallbackMatch = matches.find(m => m.id === matchIdParam) ?? null;
  const activeMatch = remoteMatch ?? fallbackMatch;
  const activeMatchId = matchIdParam || fallbackMatch?.id || 'demo-match';

  const matchArena = activeMatch?.arena ?? 'Beşiktaş Arena';

  // Sahanın veri tabanındaki resmi kaydı (gerçek şehir & ilçe çözümlemesi için)
  const dbPitch = React.useMemo(() => {
    if (!matchArena) return null;
    const lower = matchArena.toLowerCase();
    return PITCH_DATABASE.find(p => 
      lower.includes(p.name.toLowerCase()) || 
      p.name.toLowerCase().includes(lower)
    );
  }, [matchArena]);

  const matchTotalFee = activeMatch?.totalFee ?? 2100;
  const matchMode = activeMatch?.mode ?? '7v7';
  const matchDateTime = activeMatch?.dateTime ?? `${t('common.today')}, 21:00`;
  // Eğer saha veri tabanında bulunuyorsa sahanın gerçek şehri esastır (Örn: ODTÜ Halısaha her zaman Ankara'dır)
  const matchCity = dbPitch?.city || activeMatch?.city || t('common.defaultCity');
  const matchDistrict = dbPitch?.district || activeMatch?.district || '';

  const openVenueLocation = () => {
    const query = encodeURIComponent(`${matchArena} ${matchCity}`);
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`);
  };

  const currentUid = user?.uid || auth.currentUser?.uid;
  const isOrganizer = Boolean(
    (currentUid && activeMatch?.organizerId === currentUid) ||
    (currentUid && activeMatch?.captainAId === currentUid)
  );
  const isCaptainA = isOrganizer || Boolean(currentUid && activeMatch?.captainAId === currentUid);
  const isCaptainB = Boolean(currentUid && activeMatch?.captainBId === currentUid);
  const hasCaptainB = Boolean(activeMatch?.captainBId);
  const isTwoCaptainsMode = activeMatch?.matchFormatType === 'two_captains' || hasCaptainB;

  // Eğer Firestore'daki eski kayıtta şehir yanlış kalmışsa (Örn: ODTÜ için İstanbul girilmişse) organizatör girdiğinde arka planda düzelt
  React.useEffect(() => {
    if (isOrganizer && activeMatchId && dbPitch?.city && activeMatch?.city && activeMatch.city !== dbPitch.city) {
      dbService.updateMatch(activeMatchId, { city: dbPitch.city, district: dbPitch.district }).catch(() => {});
    }
  }, [isOrganizer, activeMatchId, dbPitch?.city, dbPitch?.district, activeMatch?.city]);

  // Maçın bitiş zamanının gelip gelmediği kontrolü
  const isCompleted = activeMatch?.status === 'completed';
  const [hasMatchEnded, setHasMatchEnded] = useState(() => {
    return Boolean(isCompleted || (matchDateTime && isMatchEnded(matchDateTime)));
  });

  React.useEffect(() => {
    if (isCompleted || (matchDateTime && isMatchEnded(matchDateTime))) {
      setHasMatchEnded(true);
      return;
    }

    setHasMatchEnded(false);

    if (matchDateTime) {
      const endTs = getMatchEndTimestamp(matchDateTime);
      const remainingMs = endTs - Date.now();
      if (remainingMs > 0 && remainingMs < 24 * 3600 * 1000) {
        const timer = setTimeout(() => {
          setHasMatchEnded(true);
        }, remainingMs);
        return () => clearTimeout(timer);
      }
    }
  }, [matchDateTime, isCompleted]);

  // Zaman gelmeden "Maçı Bitir ve Skor Gir" butonu gelmesin
  const canFinishMatch = Boolean(isOrganizer && hasMatchEnded && !isCompleted);
  const [joinTerms, setJoinTerms] = useState(activeMatch?.joinTerms ?? 0);
  const [teamAJoinTerms, setTeamAJoinTerms] = useState<number>(activeMatch?.teamAJoinTerms ?? activeMatch?.joinTerms ?? 0);
  const [teamBJoinTerms, setTeamBJoinTerms] = useState<number>(activeMatch?.teamBJoinTerms ?? 0);
  const [userSlot, setUserSlot] = useState<string | null>(null);
  const [activeTeam, setActiveTeam] = useState<'A' | 'B'>('A');
  const hasInitialTeamSet = React.useRef(false);
  const [directPayVisible, setDirectPayVisible] = useState(false);
  const [pitchReviewVisible, setPitchReviewVisible] = useState(false);
  const [storyModalVisible, setStoryModalVisible] = useState(false);
  const [formationModalVisible, setFormationModalVisible] = useState(false);
  const [subTimeModalVisible, setSubTimeModalVisible] = useState(false);
  const [subTimeInput, setSubTimeInput] = useState('');
  const [savingSubTime, setSavingSubTime] = useState(false);
  const [slotActionModalVisible, setSlotActionModalVisible] = useState(false);
  const [cancelMatchModalVisible, setCancelMatchModalVisible] = useState(false);
  const [cloningMatch, setCloningMatch] = useState(false);
  const [addingToCalendar, setAddingToCalendar] = useState(false);
  const [respondingUid, setRespondingUid] = useState<string | null>(null);

  const joinRequests = React.useMemo<MatchJoinRequest[]>(
    () => (Array.isArray(activeMatch?.joinRequests) ? activeMatch.joinRequests.filter(Boolean) : []),
    [activeMatch?.joinRequests]
  );

  const myPendingJoinRequest = React.useMemo<MatchJoinRequest | null>(
    () => (!currentUid ? null : joinRequests.find((r) => r.userId === currentUid) || null),
    [currentUid, joinRequests]
  );
  const [slotActionData, setSlotActionData] = useState<{
    slotKey: string;
    slotLabel: string;
    penalty: number;
  } | null>(null);
  const [teamSwitchModalVisible, setTeamSwitchModalVisible] = useState(false);
  const [teamSwitchData, setTeamSwitchData] = useState<{
    targetSlotKey: string;
    targetSlotLabel: string;
    targetTeam: 'A' | 'B';
  } | null>(null);

  // Player Profile Modal State
  const [playerProfileModalVisible, setPlayerProfileModalVisible] = useState(false);
  const [selectedPlayerForProfile, setSelectedPlayerForProfile] = useState<PlayerProfileData | null>(null);

  // Flexible Pitch Picker State
  const [pitchPickerVisible, setPitchPickerVisible] = useState(false);
  const [pitchPickerSearch, setPitchPickerSearch] = useState('');
  const [customPitchText, setCustomPitchText] = useState('');

  const filteredPitchesList = React.useMemo(() => {
    let list = PITCH_DATABASE;
    if (activeMatch?.city) {
      const matchCityLower = normalizeTr(activeMatch.city);
      const inCity = list.filter(p => normalizeTr(p.city) === matchCityLower);
      if (inCity.length > 0) {
        list = inCity;
      }
    }
    if (pitchPickerSearch.trim()) {
      const q = normalizeTr(pitchPickerSearch.trim());
      list = list.filter(p => 
        normalizeTr(p.name).includes(q) || 
        (p.district && normalizeTr(p.district).includes(q))
      );
    }
    return list.slice(0, 30);
  }, [activeMatch?.city, pitchPickerSearch]);

  const handleConfirmPitchSelection = async (pitchName: string, pitchCity: string, pitchDistrict?: string) => {
    setPitchPickerVisible(false);
    if (!activeMatchId || activeMatchId === 'demo-match') return;
    try {
      await dbService.updateMatch(activeMatchId, {
        arena: pitchName,
        city: pitchCity,
        district: pitchDistrict || '',
        hasReservation: true,
        isPitchFlexible: false,
      });
      const locationText = `${pitchDistrict ? pitchDistrict + ', ' : ''}${pitchCity}`;
      await dbService.sendMessage(`match_${activeMatchId}`, {
        senderId: 'system',
        senderName: t('common.system'),
        text: t('matchRoom.sys.pitchSelected', { pitchName, location: locationText }),
        i18nKey: 'matchRoom.sys.pitchSelected',
        i18nParams: { pitchName, location: locationText },
        type: 'system',
      });
      appAlert.alert(
        t('matchRoom.alert.pitchSelectedTitle'),
        t('matchRoom.alert.pitchSelectedMsg', { pitchName })
      );
    } catch {
      appAlert.alert(t('common.error'), t('matchRoom.alert.pitchSelectError'));
    }
  };

  // Tactical Formations (2-3-1, 3-2-1, 2-2-2, 3-1-2)
  // Bench state from active match
  const benchA: BenchPlayer[] = React.useMemo(() => activeMatch?.benchA || [], [activeMatch?.benchA]);
  const benchB: BenchPlayer[] = React.useMemo(() => activeMatch?.benchB || [], [activeMatch?.benchB]);

  const userInBenchA = Boolean(currentUid && benchA.some(p => p.uid === currentUid));
  const userInBenchB = Boolean(currentUid && benchB.some(p => p.uid === currentUid));
  const userInSlotA = Boolean(userSlot && !userSlot.startsWith('B_'));
  const userInSlotB = Boolean(userSlot && userSlot.startsWith('B_'));

  // My Team ('A' | 'B' | null) — locked to the team user joined (either slot or bench)
  const myTeam: 'A' | 'B' | null = (userInSlotB || userInBenchB) ? 'B' : ((userInSlotA || userInBenchA) ? 'A' : null);

  // Role & Permissions:
  // In single organizer mode (tek organizatör): Organizer can manage BOTH Team A and Team B.
  // In two captains mode: Captain A manages Team A, Captain B manages Team B (or Organizer if no Captain B yet).
  const canManageTeamA = isOrganizer || isCaptainA;
  const canManageTeamB = isTwoCaptainsMode ? (isCaptainB || (!hasCaptainB && isOrganizer)) : isOrganizer;
  const canManageActiveTeam = activeTeam === 'A' ? canManageTeamA : canManageTeamB;

  // Placement state: Selected bench player waiting to be assigned to a pitch slot
  const [selectedBenchPlayer, setSelectedBenchPlayer] = useState<{ team: 'A' | 'B'; player: BenchPlayer } | null>(null);

  // Tactical Formations (2-3-1, 3-2-1, 2-2-2, 3-1-2)
  const currentTeamFormation = activeTeam === 'A'
    ? (activeMatch?.teamAFormation || '2-3-1')
    : (activeMatch?.teamBFormation || '2-3-1');
  const canManageCurrentFormation = canManageActiveTeam;

  const handleSelectFormation = async (newFormation: string) => {
    setFormationModalVisible(false);
    if (!activeMatchId) return;
    try {
      await dbService.updateTeamFormation(activeMatchId, activeTeam, newFormation);
      await dbService.sendMessage(`match_${activeMatchId}`, {
        senderId: currentUid || 'anon',
        senderName:
          activeTeam === 'A'
            ? (activeMatch?.captainAName || t('matchRoom.captainA'))
            : (activeMatch?.captainBName || t('matchRoom.captainB')),
        text: t('matchRoom.sys.formationUpdated', { team: activeTeam, formation: newFormation }),
        i18nKey: 'matchRoom.sys.formationUpdated',
        i18nParams: { team: activeTeam, formation: newFormation },
      });
      appAlert.alert(
        t('matchRoom.alert.formationUpdatedTitle'),
        t('matchRoom.alert.formationUpdatedMsg', { team: activeTeam, formation: newFormation })
      );
    } catch {
      appAlert.alert(t('common.error'), t('matchRoom.alert.formationUpdateError'));
    }
  };

  // Tactical Roster Privacy
  const isTeamAHidden = Boolean(activeMatch?.teamAHidden);
  const isTeamBHidden = Boolean(activeMatch?.teamBHidden);
  const isTeamAHiddenForMe = isTeamAHidden && !(isOrganizer || isCaptainA || myTeam === 'A');
  const isTeamBHiddenForMe = isTeamBHidden && !(isCaptainB || myTeam === 'B' || (isOrganizer && !hasCaptainB));
  
  // Score modal state for captain
  const [scoreModalVisible, setScoreModalVisible] = useState(false);
  const [scoreTeamA, setScoreTeamA] = useState('7');
  const [scoreTeamB, setScoreTeamB] = useState('5');
  const [submittingScore, setSubmittingScore] = useState(false);

  // Payment State

  const [totalMatchFee, setTotalMatchFee] = useState(2100);
  const [showPaymentDetails, setShowPaymentDetails] = useState(true);

  // Firestore live match subscription
  React.useEffect(() => {
    if (matchIdParam) {
      const unsub = dbService.subscribeMatch(matchIdParam, (doc) => {
        if (doc) {
          setRemoteMatch(doc);
          if (doc.totalFee) setTotalMatchFee(doc.totalFee);
          if (doc.joinTerms !== undefined) setJoinTerms(doc.joinTerms);
          if (doc.teamAJoinTerms !== undefined) setTeamAJoinTerms(doc.teamAJoinTerms);
          else if (doc.joinTerms !== undefined) setTeamAJoinTerms(doc.joinTerms);
          if (doc.teamBJoinTerms !== undefined) setTeamBJoinTerms(doc.teamBJoinTerms);
        }
      });
      return () => {
        if (unsub) unsub();
      };
    }
  }, [matchIdParam]);

  // Dynamic Pitch Rating
  const [pitchRating, setPitchRating] = useState<number>(4.8);

  const fetchPitchScore = React.useCallback(async () => {
    if (!matchArena) return;
    try {
      const reviews = await dbService.getPitchReviews(matchArena);
      if (reviews && reviews.length > 0) {
        const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
        setPitchRating(parseFloat(avg.toFixed(1)));
      }
    } catch {
      // keep fallback
    }
  }, [matchArena]);

  React.useEffect(() => {
    fetchPitchScore();
  }, [fetchPitchScore]);

  // Sync with real match data
  React.useEffect(() => {
    if (matchTotalFee) setTotalMatchFee(matchTotalFee);
  }, [matchTotalFee]);

  // Sync userSlot from Firestore match slots
  React.useEffect(() => {
    const effUid = user?.uid || auth.currentUser?.uid;
    if (activeMatch?.slots) {
      const foundSlot = effUid 
        ? Object.keys(activeMatch.slots).find((key) => activeMatch.slots?.[key]?.uid === effUid)
        : null;

      if (foundSlot) {
        setUserSlot(foundSlot);
        if (!hasInitialTeamSet.current) {
          setActiveTeam(foundSlot.startsWith('B_') ? 'B' : 'A');
          hasInitialTeamSet.current = true;
        }
      } else {
        setUserSlot(null);
        if (!hasInitialTeamSet.current && effUid) {
          if (benchB.some(p => p.uid === effUid)) {
            setActiveTeam('B');
            hasInitialTeamSet.current = true;
          } else if (benchA.some(p => p.uid === effUid)) {
            setActiveTeam('A');
            hasInitialTeamSet.current = true;
          }
        }
      }
    } else {
      setUserSlot(null);
      if (!hasInitialTeamSet.current && effUid) {
        if (benchB.some(p => p.uid === effUid)) {
          setActiveTeam('B');
          hasInitialTeamSet.current = true;
        } else if (benchA.some(p => p.uid === effUid)) {
          setActiveTeam('A');
          hasInitialTeamSet.current = true;
        }
      }
    }
  }, [activeMatch?.slots, benchA, benchB, user?.uid]);

  const [isGkFree, setIsGkFree] = useState(activeMatch?.isGkFree ?? false);
  const [isRotatingGk, setIsRotatingGk] = useState(activeMatch?.isRotatingGk ?? false);

  React.useEffect(() => {
    if (activeMatch?.isGkFree !== undefined) {
      setIsGkFree(activeMatch.isGkFree);
    }
  }, [activeMatch?.isGkFree]);

  React.useEffect(() => {
    if (activeMatch?.isRotatingGk !== undefined) {
      setIsRotatingGk(activeMatch.isRotatingGk);
    }
  }, [activeMatch?.isRotatingGk]);

  // Dynamic players and fee calculation based on match mode
  const modePlayersPerTeam = parseInt(matchMode.split('v')[0], 10) || 7;
  const targetPerTeam = modePlayersPerTeam;
  const totalPlayersCount = modePlayersPerTeam * 2;
  // Kale dönmeliyse herkes öder (GK muafiyeti geçersiz). Aksi hâlde isGkFree ise 2 kaleci muaf.
  const activePayersCount = (!isRotatingGk && isGkFree) ? Math.max(1, totalPlayersCount - 2) : totalPlayersCount;
  const perPlayerFee = Math.round(totalMatchFee / activePayersCount);

  // Player counts & missing calculations for Team A & Team B
  const matchSlots = activeMatch?.slots || {};
  const teamAPlayers = Object.keys(matchSlots).filter(k => 
    (k.startsWith('A_') || (!k.startsWith('B_') && ['FORVET', 'OS_SOL', 'OS_SAG', 'DEF_SOL', 'DEF_SAG', 'KALECI', 'KAPTAN', 'OS_ORTA'].includes(k))) && matchSlots[k]
  );
  const teamBPlayers = Object.keys(matchSlots).filter(k => k.startsWith('B_') && matchSlots[k]);
  const teamACount = teamAPlayers.length;
  const teamBCount = teamBPlayers.length;
  const teamAMissing = Math.max(0, modePlayersPerTeam - (teamACount + benchA.length));
  const teamBMissing = Math.max(0, modePlayersPerTeam - (teamBCount + benchB.length));
  const activeTeamMissing = activeTeam === 'A' ? teamAMissing : teamBMissing;

  // All squad members for the active team (pitch slots + bench), sorted chronologically by joinedAt
  const activeTeamAllPlayers = React.useMemo(() => {
    const list: {
      uid: string;
      name: string;
      avatar?: string;
      position?: string;
      joinedAt: number;
      source: 'pitch' | 'bench';
      slotKey?: string;
    }[] = [];

    // 1. Slots for active team
    const slots = activeMatch?.slots || {};
    Object.entries(slots).forEach(([slotKey, slotData]) => {
      if (!slotData || !slotData.uid) return;
      const belongsToThisTeam = activeTeam === 'A' 
        ? (!slotKey.startsWith('B_')) 
        : slotKey.startsWith('B_');
      if (belongsToThisTeam) {
        list.push({
          uid: slotData.uid,
          name: slotData.name,
          avatar: slotData.avatar,
          position: slotData.position || slotKey,
          joinedAt: slotData.joinedAt || 1,
          source: 'pitch',
          slotKey
        });
      }
    });

    // 2. Bench for active team
    const bench = activeTeam === 'A' ? benchA : benchB;
    bench.forEach((bp, index) => {
      if (bp.uid && !list.some(item => item.uid === bp.uid)) {
        list.push({
          uid: bp.uid,
          name: bp.name,
          avatar: bp.avatar,
          position: bp.position,
          joinedAt: bp.joinedAt || (1000 + index),
          source: 'bench'
        });
      }
    });

    // Sort ascending by joinedAt
    list.sort((a, b) => a.joinedAt - b.joinedAt);
    return list;
  }, [activeMatch?.slots, activeTeam, benchA, benchB]);

  // Helper to determine surplus status and order
  const getPlayerSquadStatus = React.useCallback((playerUid: string) => {
    const idx = activeTeamAllPlayers.findIndex(p => p.uid === playerUid);
    if (idx === -1) return { orderNumber: 0, isSurplus: false };
    const orderNumber = idx + 1;
    const isSurplus = orderNumber > targetPerTeam;
    return { orderNumber, isSurplus };
  }, [activeTeamAllPlayers, targetPerTeam]);

  // Dynamic Roster Payments synchronized with Firestore slots and benches
  const rosterPayments: PlayerPayment[] = React.useMemo(() => {
    const slots = activeMatch?.slots || {};
    const list: PlayerPayment[] = [];

    Object.entries(slots).forEach(([slotKey, slotData]) => {
      if (!slotData || !slotData.uid) return;
      const isGk = slotKey.includes('KALECI');
      const isExempt = isGkFree && isGk && !isRotatingGk;
      const isPaid = Boolean(slotData.paid) || slotData.paymentStatus === 'paid';
      const paymentStatus: 'paid' | 'pending_approval' | 'unpaid' | 'cash_on_pitch' | 'exempt' = isExempt
        ? 'exempt'
        : (slotData.paymentStatus || (isPaid ? 'paid' : 'unpaid'));

      list.push({
        slotKey,
        uid: slotData.uid,
        name: slotData.name,
        role: slotData.position || slotKey,
        avatar: slotData.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100',
        paid: isPaid,
        paymentStatus,
        paymentMethod: slotData.paymentMethod || 'cash',
        amount: isExempt ? 0 : perPlayerFee,
        isGk
      });
    });

    // Also include bench players if not already in list
    const appendBench = (bench: BenchPlayer[], teamPrefix: string) => {
      bench.forEach(bp => {
        if (!bp.uid || list.some(p => p.uid === bp.uid)) return;
        const isPaid = Boolean(bp.paid) || bp.paymentStatus === 'paid';
        const paymentStatus: 'paid' | 'pending_approval' | 'unpaid' | 'cash_on_pitch' | 'exempt' =
          bp.paymentStatus || (isPaid ? 'paid' : 'unpaid');
        list.push({
          slotKey: `BENCH_${teamPrefix}_${bp.uid}`,
          uid: bp.uid,
          name: bp.name,
          role: bp.position || t('matchRoom.teamBenchRole', { team: teamPrefix }),
          avatar: bp.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100',
          paid: isPaid,
          paymentStatus,
          paymentMethod: bp.paymentMethod || 'cash',
          amount: perPlayerFee,
          isGk: false
        });
      });
    };
    appendBench(benchA, 'A');
    appendBench(benchB, 'B');

    return list;
  }, [activeMatch?.slots, benchA, benchB, isGkFree, isRotatingGk, perPlayerFee, t]);

  const collectedPaidAmount = rosterPayments
    .filter((p) => p.paymentStatus === 'paid')
    .reduce((sum, p) => sum + p.amount, 0);

  const collectedCashAmount = rosterPayments
    .filter((p) => p.paymentStatus === 'cash_on_pitch')
    .reduce((sum, p) => sum + p.amount, 0);

  const pendingApprovalAmount = rosterPayments
    .filter((p) => p.paymentStatus === 'pending_approval')
    .reduce((sum, p) => sum + p.amount, 0);


  const unpaidAmount = Math.max(0, totalMatchFee - collectedPaidAmount - collectedCashAmount - pendingApprovalAmount);

  // Team A & Team B Subtotals for 2-Captain Mode
  const rosterPaymentsA = rosterPayments.filter(p => p.slotKey.startsWith('A_') || p.slotKey.startsWith('BENCH_A_'));
  const rosterPaymentsB = rosterPayments.filter(p => p.slotKey.startsWith('B_') || p.slotKey.startsWith('BENCH_B_'));

  const effectiveUserSlotKey = React.useMemo(() => {
    if (userSlot) return userSlot;
    if (!currentUid) return null;
    const myBenchPayment = rosterPayments.find(p => p.uid === currentUid && p.slotKey.startsWith('BENCH_'));
    return myBenchPayment ? myBenchPayment.slotKey : null;
  }, [userSlot, currentUid, rosterPayments]);

  const teamAPaid = rosterPaymentsA
    .filter(p => p.paymentStatus === 'paid' || p.paymentStatus === 'cash_on_pitch')
    .reduce((sum, p) => sum + p.amount, 0);

  const teamBPaid = rosterPaymentsB
    .filter(p => p.paymentStatus === 'paid' || p.paymentStatus === 'cash_on_pitch')
    .reduce((sum, p) => sum + p.amount, 0);

  const teamATotal = Math.round(totalMatchFee / 2);
  const teamBTotal = totalMatchFee - teamATotal;

  // Assign or remove B Captain
  const handleAssignCaptainB = (playerUid: string, playerName: string) => {
    if (!isOrganizer) return;
    const isCurrentlyCaptainB = Boolean(activeMatch?.captainBId && activeMatch.captainBId === playerUid);

    appAlert.confirm(
      isCurrentlyCaptainB ? t('matchRoom.alert.removeCaptainBTitle') : t('matchRoom.alert.assignCaptainBTitle'),
      isCurrentlyCaptainB
        ? t('matchRoom.alert.removeCaptainBMsg', { name: playerName })
        : t('matchRoom.alert.assignCaptainBMsg', { name: playerName }),
      async () => {
        if (!activeMatchId) return;
        try {
          if (isCurrentlyCaptainB) {
            await dbService.updateMatchCaptainB(activeMatchId, null, null);
            await dbService.sendMessage(`match_${activeMatchId}`, {
              senderId: user?.uid || 'anon',
              senderName: t('common.organizer'),
              text: t('matchRoom.sys.captainBRemoved', { name: playerName }),
              i18nKey: 'matchRoom.sys.captainBRemoved',
              i18nParams: { name: playerName },
            });
            appAlert.alert(
              t('matchRoom.alert.updatedTitle'),
              t('matchRoom.alert.captainBRemovedMsg', { name: playerName })
            );
          } else {
            await dbService.updateMatchCaptainB(activeMatchId, playerUid, playerName);
            await dbService.sendMessage(`match_${activeMatchId}`, {
              senderId: user?.uid || 'anon',
              senderName: t('common.organizer'),
              text: t('matchRoom.sys.captainBAssigned', { name: playerName }),
              i18nKey: 'matchRoom.sys.captainBAssigned',
              i18nParams: { name: playerName },
            });
            appAlert.alert(
              t('matchRoom.alert.captainBAssignedTitle'),
              t('matchRoom.alert.captainBAssignedMsg', { name: playerName })
            );
          }
        } catch {
          appAlert.alert(t('common.error'), t('matchRoom.alert.captainBError'));
        }
      },
      {
        confirmText: isCurrentlyCaptainB ? t('matchRoom.alert.removeCaptainBtn') : t('matchRoom.alert.assignCaptainBtn'),
        cancelText: t('common.cancel'),
        destructive: isCurrentlyCaptainB,
      }
    );
  };

  // Captain Quick Payment Toggle
  const handleCaptainTogglePayment = (slotKey: string, playerName: string, currentStatus: string, playerUid?: string) => {
    const isTargetInTeamB = slotKey.startsWith('B_') || slotKey.startsWith('BENCH_B_');
    const canManageThisPlayer = isOrganizer || (isCaptainB && isTargetInTeamB);

    if (!canManageThisPlayer) return;

    if (currentStatus === 'exempt') {
      appAlert.alert(t('matchRoom.alert.exemptPlayerTitle'), t('matchRoom.alert.exemptPlayerMsg'));
      return;
    }

    const isSlotCaptainB = Boolean(playerUid && activeMatch?.captainBId === playerUid);

    const buttons: any[] = [
      {
        text: t('matchRoom.alert.actionConfirmPaid'),
        onPress: async () => {
          try {
            await dbService.updateSlotPayment(activeMatchId, slotKey, true, 'paid');
            await dbService.sendMessage(`match_${activeMatchId}`, {
              senderId: user?.uid || 'anon',
              senderName: isOrganizer ? t('common.organizer') : t('matchRoom.captainB'),
              text: t('matchRoom.sys.paymentConfirmed', { name: playerName }),
              i18nKey: 'matchRoom.sys.paymentConfirmed',
              i18nParams: { name: playerName },
            });
          } catch {
            appAlert.alert(t('common.error'), t('matchRoom.alert.paymentUpdateError'));
          }
        }
      },
      {
        text: t('matchRoom.alert.actionCashOnPitch'),
        onPress: async () => {
          try {
            await dbService.updateSlotPayment(activeMatchId, slotKey, false, 'cash_on_pitch', 'cash');
          } catch {
            appAlert.alert(t('common.error'), t('matchRoom.alert.paymentUpdateError'));
          }
        }
      },
      {
        text: t('matchRoom.alert.actionMarkUnpaid'),
        style: 'destructive',
        onPress: async () => {
          try {
            await dbService.updateSlotPayment(activeMatchId, slotKey, false, 'unpaid');
          } catch {
            appAlert.alert(t('common.error'), t('matchRoom.alert.paymentUpdateError'));
          }
        }
      }
    ];

    if (isOrganizer && isTargetInTeamB && playerUid && playerUid !== user?.uid) {
      buttons.unshift({
        text: isSlotCaptainB ? t('matchRoom.alert.actionRemoveCapB') : t('matchRoom.alert.actionMakeCapB'),
        onPress: () => handleAssignCaptainB(playerUid, playerName)
      });
    }

    buttons.push({ text: t('common.cancel'), style: 'cancel' });

    appAlert.choose(
      t('matchRoom.alert.playerMgmtTitle', { name: playerName }),
      t('matchRoom.alert.playerMgmtSub', { role: isOrganizer ? t('common.organizer') : t('matchRoom.captainB') }),
      buttons
    );
  };

  // Captain IBAN Modal state
  const [captainIbanModalVisible, setCaptainIbanModalVisible] = useState(false);
  const [captainIbanInput, setCaptainIbanInput] = useState(activeMatch?.organizerIban || user?.iban || '');
  const [captainIbanNameInput, setCaptainIbanNameInput] = useState(activeMatch?.organizerIbanName || user?.ibanName || user?.name || '');
  const [captainBankNameInput, setCaptainBankNameInput] = useState(activeMatch?.organizerBankName || user?.bankName || '');
  const [savingCaptainIban, setSavingCaptainIban] = useState(false);

  React.useEffect(() => {
    if (captainIbanModalVisible) {
      setCaptainIbanInput(activeMatch?.organizerIban || user?.iban || '');
      setCaptainIbanNameInput(activeMatch?.organizerIbanName || user?.ibanName || user?.name || '');
      setCaptainBankNameInput(activeMatch?.organizerBankName || user?.bankName || '');
    }
  }, [captainIbanModalVisible, activeMatch?.organizerIban, activeMatch?.organizerIbanName, activeMatch?.organizerBankName, user?.iban, user?.ibanName, user?.bankName, user?.name]);

  const handleSaveCaptainIban = async () => {
    if (!captainIbanInput.trim()) {
      appAlert.alert(t('matchRoom.alert.missingInfoTitle'), t('matchRoom.alert.invalidIbanMsg'));
      return;
    }
    setSavingCaptainIban(true);
    try {
      await dbService.updateMatchOrganizerIban(activeMatchId, {
        organizerIban: captainIbanInput.trim().toUpperCase(),
        organizerIbanName: captainIbanNameInput.trim(),
        organizerBankName: captainBankNameInput.trim() || t('matchRoom.defaultBankName')
      });
      setCaptainIbanModalVisible(false);
      appAlert.alert(t('matchRoom.alert.ibanSavedTitle'), t('matchRoom.alert.ibanSavedMsg'));
    } catch {
      appAlert.alert(t('common.error'), t('matchRoom.alert.ibanSaveError'));
    } finally {
      setSavingCaptainIban(false);
    }
  };

  // Dual Chat State (General 14-player & Team 7-player)
  const [chatChannel, setChatChannel] = useState<'general' | 'team'>('general');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<{
    id: string;
    senderId?: string;
    name: string;
    text: string;
    i18nKey?: string;
    i18nParams?: Record<string, string | number>;
    color: string;
    isSelf: boolean;
  }[]>([]);
  const [teamChatMessages, setTeamChatMessages] = useState<{
    id: string;
    senderId?: string;
    name: string;
    text: string;
    i18nKey?: string;
    i18nParams?: Record<string, string | number>;
    color: string;
    isSelf: boolean;
  }[]>([]);

  // Firestore live general chat subscription
  React.useEffect(() => {
    if (!activeMatchId) return;
    const effUid = auth.currentUser?.uid || user?.uid;
    const unsubChat = dbService.subscribeMessages(`match_${activeMatchId}`, (msgs) => {
      if (msgs) {
        setChatMessages(msgs.map(m => ({
          id: m.id || Math.random().toString(),
          senderId: m.senderId,
          name: m.senderName,
          text: m.text,
          i18nKey: m.i18nKey,
          i18nParams: m.i18nParams,
          color: (effUid && m.senderId === effUid) ? theme.secondary : theme.primary,
          isSelf: Boolean(effUid && m.senderId === effUid)
        })));
      }
    });
    return () => {
      if (unsubChat) unsubChat();
    };
  }, [activeMatchId, user?.uid, theme.primary, theme.secondary]);

  // Firestore live team tactical chat subscription (private to Team A or Team B)
  React.useEffect(() => {
    if (!myTeam || !activeMatchId) {
      setTeamChatMessages([]);
      return;
    }
    const effUid = auth.currentUser?.uid || user?.uid;
    const unsubTeamChat = dbService.subscribeMessages(`match_${activeMatchId}_team_${myTeam}`, (msgs) => {
      if (msgs) {
        setTeamChatMessages(msgs.map(m => ({
          id: m.id || Math.random().toString(),
          senderId: m.senderId,
          name: m.senderName,
          text: m.text,
          i18nKey: m.i18nKey,
          i18nParams: m.i18nParams,
          color: (effUid && m.senderId === effUid) ? theme.secondary : theme.primary,
          isSelf: Boolean(effUid && m.senderId === effUid)
        })));
      }
    });
    return () => {
      if (unsubTeamChat) unsubTeamChat();
    };
  }, [activeMatchId, myTeam, user?.uid, theme.primary, theme.secondary]);

  const handleSendChat = async () => {
    if (!chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput('');

    const isTeam = chatChannel === 'team' && myTeam;
    const targetRoomId = isTeam ? `match_${activeMatchId}_team_${myTeam}` : `match_${activeMatchId}`;
    const effUid = auth.currentUser?.uid || user?.uid || 'user';

    const optimisticMsg = {
      id: `temp_${Date.now()}`,
      senderId: effUid,
      name: user?.name || auth.currentUser?.displayName || t('matchRoom.me'),
      text: text,
      color: theme.secondary,
      isSelf: true
    };

    if (isTeam) {
      setTeamChatMessages((prev) => [...prev, optimisticMsg]);
    } else {
      setChatMessages((prev) => [...prev, optimisticMsg]);
    }

    try {
      await dbService.sendMessage(targetRoomId, {
        senderId: effUid,
        senderName: user?.name || auth.currentUser?.displayName || t('matchRoom.me'),
        senderAvatar: user?.avatar || auth.currentUser?.photoURL || '',
        text: text
      });
    } catch (e) {
      console.log('Mesaj gönderme hatası:', e);
      if (isTeam) {
        setTeamChatMessages((prev) => prev.filter((m) => m.id !== optimisticMsg.id));
      } else {
        setChatMessages((prev) => prev.filter((m) => m.id !== optimisticMsg.id));
      }
      setChatInput(text);
      appAlert.alert(t('common.error'), t('matchRoom.alert.chatSendError'));
    }
  };

  // Remaining hours calculation for tiered penalty
  const calculateHoursUntilMatch = (dateTimeStr: string): number => {
    try {
      const targetTs = parseTargetTimestamp(dateTimeStr);
      const hoursLeft = (targetTs - Date.now()) / (1000 * 3600);
      return hoursLeft > 0 ? hoursLeft : 0;
    } catch {}
    return 25; // Default: > 24 hours
  };

  const executeLeaveSlot = async (slotKey: string, slotLabel: string, penaltyPercent: number) => {
    const displaySlotLabel = translateSlotRole(slotLabel) || slotLabel;
    const effUid = user?.uid || auth.currentUser?.uid;
    const targetMatchId = matchIdParam || fallbackMatch?.id;
    if (targetMatchId && targetMatchId !== 'demo-match') {
      try {
        const leaveResult = await dbService.leaveMatchSlot(targetMatchId, slotKey, effUid);
        setUserSlot(null);
        if (leaveResult?.wasPaid) {
          appAlert.alert(
            t('matchRoom.alert.leftRefundTitle'),
            t('matchRoom.alert.leftRefundMsg', { position: displaySlotLabel })
          );
        } else if (penaltyPercent > 0 && effUid) {
          const newScore = await dbService.updateUserReliability(effUid, penaltyPercent).catch(() => null);
          appAlert.alert(
            t('matchRoom.alert.leftPenaltyTitle'),
            newScore !== null
              ? t('matchRoom.alert.leftPenaltyWithScoreMsg', {
                  position: displaySlotLabel,
                  penalty: penaltyPercent,
                  score: newScore,
                })
              : t('matchRoom.alert.leftMsg', { position: displaySlotLabel })
          );
        } else {
          appAlert.alert(
            t('matchRoom.alert.leftTitle'),
            t('matchRoom.alert.leftMsg', { position: displaySlotLabel })
          );
        }
      } catch {
        console.error('Slot ayrılma hatası');
        appAlert.alert(t('common.error'), t('matchRoom.alert.leaveSlotError'));
      }
    } else {
      setUserSlot(null);
      appAlert.alert(
        t('matchRoom.alert.leftTitle'),
        t('matchRoom.alert.leftMsg', { position: displaySlotLabel })
      );
    }
  };

  const handleSelectSlot = async (slotKey: string, slotLabel: string) => {
    const displaySlotLabel = translateSlotRole(slotLabel) || slotLabel;
    if (slotActionInFlightRef.current) return;
    slotActionInFlightRef.current = true;
    try {
      const effUid = user?.uid || auth.currentUser?.uid;
      if (!effUid) {
        appAlert.alert(t('matchRoom.alert.loginRequiredTitle'), t('matchRoom.alert.loginRequiredJoinMsg'));
        return;
      }

      const targetMatchId = matchIdParam || fallbackMatch?.id;
      if (!targetMatchId || targetMatchId === 'demo-match') {
        appAlert.alert(t('matchRoom.alert.demoMatchTitle'), t('matchRoom.alert.demoMatchMsg'));
        return;
      }

      // 1. If a bench player is currently selected for placement
      if (selectedBenchPlayer) {
        if (selectedBenchPlayer.team !== activeTeam) {
          appAlert.alert(t('common.error'), t('matchRoom.alert.wrongTeamBenchMsg'));
          setSelectedBenchPlayer(null);
          return;
        }

        // Check permission: can user place this bench player?
        const isMyOwnBenchPlayer = selectedBenchPlayer.player.uid === effUid;
        if (!canManageActiveTeam && !isMyOwnBenchPlayer) {
          appAlert.alert(t('matchRoom.alert.noPermissionTitle'), t('matchRoom.alert.benchPlaceNoPermMsg'));
          return;
        }

        const existingOccupant = activeMatch?.slots?.[slotKey];
        if (existingOccupant && existingOccupant.uid) {
          // Swap occupant to bench, and put selected bench player here
          appAlert.confirm(
            t('matchRoom.alert.swapPlayerTitle'),
            t('matchRoom.alert.swapPlayerMsg', {
              occupant: existingOccupant.name,
              benchPlayer: selectedBenchPlayer.player.name,
            }),
            async () => {
              try {
                await dbService.assignBenchPlayerToSlot(targetMatchId, activeTeam, selectedBenchPlayer.player.uid, slotKey);
                appAlert.alert(
                  t('matchRoom.alert.swapDoneTitle'),
                  t('matchRoom.alert.swapDoneMsg', {
                    benchPlayer: selectedBenchPlayer.player.name,
                    occupant: existingOccupant.name,
                  })
                );
                setSelectedBenchPlayer(null);
              } catch {
                appAlert.alert(t('common.error'), t('matchRoom.alert.swapErrorMsg'));
              }
            },
            { confirmText: t('matchRoom.alert.confirmSwapBtn'), cancelText: t('common.cancel') }
          );
          return;
        }

        // Slot is empty -> Assign bench player directly
        try {
          await dbService.assignBenchPlayerToSlot(targetMatchId, activeTeam, selectedBenchPlayer.player.uid, slotKey);
          appAlert.alert(
            t('matchRoom.alert.placedOnPitchTitle'),
            t('matchRoom.alert.placedOnPitchMsg', {
              name: selectedBenchPlayer.player.name,
              position: displaySlotLabel,
            })
          );
          setSelectedBenchPlayer(null);
        } catch {
          appAlert.alert(t('common.error'), t('matchRoom.alert.placeBenchErrorMsg'));
        }
        return;
      }

      // 2. Normal Slot Interaction (No bench player selected)
      const existingOccupant = activeMatch?.slots?.[slotKey];

      if (existingOccupant && existingOccupant.uid) {
        const isMySlot = existingOccupant.uid === effUid || userSlot === slotKey;

        if (isMySlot) {
          const hoursLeft = calculateHoursUntilMatch(matchDateTime);
          let penalty = 0;
          if (hoursLeft <= 2) penalty = 15;
          else if (hoursLeft <= 6) penalty = 8;
          else if (hoursLeft <= 24) penalty = 3;

          setSlotActionData({
            slotKey,
            slotLabel,
            penalty
          });
          setSlotActionModalVisible(true);
          return;
        }

        // Slot is occupied by someone else
        if (canManageActiveTeam) {
          const options: any[] = [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('matchRoom.alert.viewProfileBtn'),
              onPress: () => {
                setSelectedPlayerForProfile({
                  uid: existingOccupant.uid,
                  name: existingOccupant.name,
                  avatar: existingOccupant.avatar,
                  position: displaySlotLabel,
                });
                setPlayerProfileModalVisible(true);
              }
            },
            {
              text: t('matchRoom.alert.moveToBenchAction'),
              onPress: async () => {
                try {
                  await dbService.moveSlotToBench(targetMatchId, activeTeam, slotKey);
                  appAlert.alert(
                    t('matchRoom.alert.movedToBenchTitle'),
                    t('matchRoom.alert.movedToBenchMsg', { name: existingOccupant.name })
                  );
                } catch {
                  appAlert.alert(t('common.error'), t('matchRoom.alert.moveToBenchError'));
                }
              }
            },
            {
              text: t('matchRoom.alert.changePayStatusAction'),
              onPress: () => {
                handleCaptainTogglePayment(slotKey, existingOccupant.name, existingOccupant.paymentStatus || 'unpaid', existingOccupant.uid);
              }
            }
          ];

          if (isOrganizer && activeTeam === 'B' && existingOccupant.uid !== effUid) {
            const isSlotCapB = Boolean(activeMatch?.captainBId && activeMatch.captainBId === existingOccupant.uid);
            options.splice(2, 0, {
              text: isSlotCapB ? t('matchRoom.alert.actionRemoveCapB') : t('matchRoom.alert.actionMakeCapB'),
              onPress: () => handleAssignCaptainB(existingOccupant.uid, existingOccupant.name)
            });
          }

          appAlert.choose(
            t('matchRoom.alert.playerMgmtTitle', { name: existingOccupant.name }),
            t('matchRoom.alert.teamMgrSub', { team: activeTeam }),
            options
          );
          return;
        }

        // Regular user clicking someone else's slot -> Open their profile modal
        setSelectedPlayerForProfile({
          uid: existingOccupant.uid,
          name: existingOccupant.name,
          avatar: existingOccupant.avatar,
          position: displaySlotLabel,
        });
        setPlayerProfileModalVisible(true);
        return;
      }

      // 3. Slot is EMPTY:
      // Check if user is in another team -> Offer team switch
      if (myTeam && myTeam !== activeTeam) {
        setTeamSwitchData({
          targetSlotKey: slotKey,
          targetSlotLabel: slotLabel,
          targetTeam: activeTeam
        });
        setTeamSwitchModalVisible(true);
        return;
      }

      // If user is already in this team's bench:
      const isInThisTeamBench = (activeTeam === 'A' ? benchA : benchB).some(p => p.uid === effUid);
      if (isInThisTeamBench) {
        try {
          await dbService.assignBenchPlayerToSlot(targetMatchId, activeTeam, effUid, slotKey);
          setUserSlot(slotKey);
          appAlert.alert(
            t('matchRoom.alert.enteredSquadTitle'),
            t('matchRoom.alert.enteredSquadMsg', { position: displaySlotLabel })
          );
        } catch {
          appAlert.alert(t('common.error'), t('matchRoom.alert.enterSlotError'));
        }
        return;
      }

      // If user is already on another pitch slot in this team:
      if (userSlot && userSlot !== slotKey) {
        try {
          await dbService.joinMatchSlot(targetMatchId, slotKey, {
            uid: effUid,
            name: user?.name || auth.currentUser?.displayName || t('common.player'),
            avatar: user?.avatar || auth.currentUser?.photoURL || '',
            position: slotLabel,
            joinedAt: Date.now()
          });
          setUserSlot(slotKey);
          appAlert.alert(
            t('matchRoom.alert.posChangedTitle'),
            t('matchRoom.alert.posChangedMsg', { position: displaySlotLabel })
          );
        } catch {
          appAlert.alert(t('common.error'), t('matchRoom.alert.posChangeError'));
        }
        return;
      }

      // Check target team's join terms before joining
      const targetTeamTerms = isTwoCaptainsMode
        ? (activeTeam === 'A' ? teamAJoinTerms : teamBJoinTerms)
        : joinTerms;

      const canManageTargetTeam = activeTeam === 'A' ? canManageTeamA : canManageTeamB;

      // 3: Katılma Kapalı
      if (targetTeamTerms === 3 && !canManageTargetTeam) {
        appAlert.alert(
          t('matchRoom.alert.joinClosedTitle'),
          t('matchRoom.alert.joinClosedTeamMsg', { team: activeTeam })
        );
        return;
      }

      // 1: İstekle Katılma
      if (targetTeamTerms === 1 && !canManageTargetTeam) {
        if (myPendingJoinRequest) {
          const reqPosLabel =
            translateSlotRole(myPendingJoinRequest.position || myPendingJoinRequest.slotKey) ||
            translatePosition(myPendingJoinRequest.position || '') ||
            myPendingJoinRequest.slotKey;
          appAlert.alert(
            t('matchRoom.alert.requestAlreadyPendingTitle'),
            t('matchRoom.alert.requestAlreadyPendingMsg', { position: reqPosLabel })
          );
          return;
        }
        const requesterName = user?.name || auth.currentUser?.displayName || t('common.player');
        try {
          await dbService.requestJoinMatch(targetMatchId, slotKey, {
            id: effUid,
            name: requesterName,
            avatar: user?.avatar || auth.currentUser?.photoURL || undefined,
            position: slotLabel,
          });
          appAlert.alert(
            t('matchRoom.alert.requestSentTitle'),
            t('matchRoom.alert.joinRequestSentMsg', { team: activeTeam })
          );
        } catch (err: any) {
          appAlert.alert(
            t('common.error'),
            err?.message || t('matchRoom.alert.joinRequestError')
          );
        }
        return;
      }

      // 2: Davetle Katılma
      if (targetTeamTerms === 2 && !canManageTargetTeam) {
        const inviteMsg = t('matchRoom.alert.inviteOnlyMsg', { team: activeTeam });
        const proceed = await new Promise<boolean>((resolve) => {
          appAlert.alert(
            t('matchRoom.alert.inviteOnlyTitle'),
            inviteMsg,
            [
              { text: t('matchRoom.alert.noCancelBtn'), style: 'cancel', onPress: () => resolve(false) },
              { text: t('matchRoom.alert.yesInvitedJoinBtn'), onPress: () => resolve(true) }
            ]
          );
        });
        if (!proceed) return;
      }

      // If user is not yet in the team at all:
      try {
        await dbService.joinMatchSlot(targetMatchId, slotKey, {
          uid: effUid,
          name: user?.name || auth.currentUser?.displayName || t('common.player'),
          avatar: user?.avatar || auth.currentUser?.photoURL || '',
          position: slotLabel,
          joinedAt: Date.now()
        });
        setUserSlot(slotKey);
        logEvent('join_match', { join_type: 'squad' });

        const isGkSlot = slotKey.includes('KALECI');
        const isExemptGk = Boolean(isGkFree && isGkSlot && !isRotatingGk);

        // After successful join, prompt for payment (unless exempt GK)
        if (isExemptGk) {
          appAlert.alert(
            t('matchRoom.alert.joinedGkTitle'),
            t('matchRoom.alert.joinedGkMsg', { team: activeTeam })
          );
        } else if (perPlayerFee > 0) {
          setTimeout(() => {
            appAlert.alert(
              t('matchRoom.alert.joinedPayTitle'),
              t('matchRoom.alert.joinedPayMsg', { fee: formatLocaleNumber(perPlayerFee) }),
              [
                { text: t('matchRoom.alert.laterBtn'), style: 'cancel' },
                { text: t('matchRoom.alert.payNowBtn'), onPress: () => setDirectPayVisible(true) },
              ]
            );
          }, 500);
        } else {
          appAlert.alert(
            t('matchRoom.alert.joinedTeamTitle'),
            t('matchRoom.alert.joinedTeamMsg', { team: activeTeam, position: displaySlotLabel })
          );
        }
      } catch {
        appAlert.alert(t('common.error'), t('matchRoom.alert.joinTeamError'));
      }
    } finally {
      slotActionInFlightRef.current = false;
    }
  };

  const handleConfirmTeamSwitch = async () => {
    if (slotActionInFlightRef.current) return;
    slotActionInFlightRef.current = true;
    try {
      if (!teamSwitchData) return;
      const { targetSlotKey, targetSlotLabel, targetTeam } = teamSwitchData;
      const displayTargetSlotLabel = translateSlotRole(targetSlotLabel) || targetSlotLabel;
      const effUid = user?.uid || auth.currentUser?.uid;
      const targetMatchId = matchIdParam || fallbackMatch?.id;
      if (!effUid || !targetMatchId) return;

      setTeamSwitchModalVisible(false);

      const canManageTargetTeam = isOrganizer || (targetTeam === 'A' && isCaptainA) || (targetTeam === 'B' && isCaptainB);
      const targetTeamTerms = isTwoCaptainsMode
        ? (targetTeam === 'A' ? teamAJoinTerms : teamBJoinTerms)
        : joinTerms;

      if (targetTeamTerms === 3 && !canManageTargetTeam) {
        appAlert.alert(
          t('matchRoom.alert.joinClosedTitle'),
          t('matchRoom.alert.switchClosedMsg', { team: targetTeam })
        );
        setTeamSwitchData(null);
        return;
      }

      if (targetTeamTerms === 1 && !canManageTargetTeam) {
        const requesterName = user?.name || auth.currentUser?.displayName || t('common.player');
        appAlert.alert(
          t('matchRoom.alert.requestSentTitle'),
          t('matchRoom.alert.switchRequestMsg', { team: targetTeam, position: displayTargetSlotLabel })
        );
        dbService.sendMessage(`match_${targetMatchId}`, {
          senderId: effUid,
          senderName: requesterName,
          text: t('matchRoom.sys.teamSwitchRequest', {
            name: requesterName,
            team: targetTeam,
            position: displayTargetSlotLabel,
          }),
          i18nKey: 'matchRoom.sys.teamSwitchRequest',
          i18nParams: {
            name: requesterName,
            team: targetTeam,
            position: displayTargetSlotLabel,
          },
        }).catch(console.error);
        setTeamSwitchData(null);
        return;
      }

      try {
        await dbService.joinMatchSlot(targetMatchId, targetSlotKey, {
          uid: effUid,
          name: user?.name || auth.currentUser?.displayName || t('common.player'),
          avatar: user?.avatar || auth.currentUser?.photoURL || '',
          position: targetSlotLabel,
          joinedAt: Date.now()
        });
        setUserSlot(targetSlotKey);
        setActiveTeam(targetTeam);
        appAlert.alert(
          t('matchRoom.alert.switchedTeamTitle'),
          t('matchRoom.alert.switchedTeamMsg', { team: targetTeam, position: displayTargetSlotLabel })
        );
      } catch (err) {
        console.error('Takım değiştirme hatası:', err);
        appAlert.alert(t('common.error'), t('matchRoom.alert.switchTeamError'));
      } finally {
        setTeamSwitchData(null);
      }
    } finally {
      slotActionInFlightRef.current = false;
    }
  };

  // Join active team's bench
  const handleJoinActiveTeamBench = async () => {
    if (slotActionInFlightRef.current) return;
    slotActionInFlightRef.current = true;
    try {
      const effUid = user?.uid || auth.currentUser?.uid;
      if (!effUid) {
        appAlert.alert(t('matchRoom.alert.loginRequiredTitle'), t('matchRoom.alert.loginBenchMsg'));
        return;
      }
      if (myTeam && myTeam !== activeTeam) {
        appAlert.alert(
          t('matchRoom.alert.differentTeamTitle'),
          t('matchRoom.alert.differentTeamMsg', { myTeam, activeTeam })
        );
        return;
      }
      const targetMatchId = matchIdParam || fallbackMatch?.id;
      if (!targetMatchId || targetMatchId === 'demo-match') return;

      const targetTeamTerms = isTwoCaptainsMode
        ? (activeTeam === 'A' ? teamAJoinTerms : teamBJoinTerms)
        : joinTerms;

      if (targetTeamTerms === 3 && !canManageActiveTeam) {
        appAlert.alert(
          t('matchRoom.alert.joinClosedTitle'),
          t('matchRoom.alert.benchClosedMsg', { team: activeTeam })
        );
        return;
      }

      if (targetTeamTerms === 1 && !canManageActiveTeam) {
        const requesterName = user?.name || auth.currentUser?.displayName || t('common.player');
        appAlert.alert(
          t('matchRoom.alert.requestSentTitle'),
          t('matchRoom.alert.benchRequestSentMsg', { team: activeTeam })
        );
        dbService.sendMessage(`match_${targetMatchId}`, {
          senderId: effUid,
          senderName: requesterName,
          text: t('matchRoom.sys.benchRequest', { name: requesterName, team: activeTeam }),
          i18nKey: 'matchRoom.sys.benchRequest',
          i18nParams: { name: requesterName, team: activeTeam },
        }).catch(console.error);
        return;
      }

      if (targetTeamTerms === 2 && !canManageActiveTeam) {
        const benchInviteMsg = t('matchRoom.alert.benchInviteOnlyMsg', { team: activeTeam });
        const proceed = await new Promise<boolean>((resolve) => {
          appAlert.alert(
            t('matchRoom.alert.inviteOnlyTitle'),
            benchInviteMsg,
            [
              { text: t('matchRoom.alert.noCancelBtn'), style: 'cancel', onPress: () => resolve(false) },
              { text: t('matchRoom.alert.yesInvitedBtn'), onPress: () => resolve(true) }
            ]
          );
        });
        if (!proceed) return;
      }

      try {
        await dbService.joinTeamBench(targetMatchId, activeTeam, {
          uid: effUid,
          name: user?.name || auth.currentUser?.displayName || t('common.player'),
          avatar: user?.avatar || auth.currentUser?.photoURL || '',
          joinedAt: Date.now()
        });
        logEvent('join_match', { join_type: 'bench' });
        appAlert.alert(
          t('matchRoom.alert.joinedBenchTitle'),
          t('matchRoom.alert.joinedBenchMsg', { team: activeTeam })
        );
      } catch {
        appAlert.alert(t('common.error'), t('matchRoom.alert.joinBenchError'));
      }
    } finally {
      slotActionInFlightRef.current = false;
    }
  };

  // Leave bench
  const handleLeaveBench = async (playerUid: string, playerName: string) => {
    const effUid = user?.uid || auth.currentUser?.uid;
    const canRemove = canManageActiveTeam || playerUid === effUid;
    if (!canRemove) return;

    const targetMatchId = matchIdParam || fallbackMatch?.id;
    if (!targetMatchId || targetMatchId === 'demo-match') return;

    appAlert.confirm(
      playerUid === effUid ? t('matchRoom.alert.leaveBenchTitle') : t('matchRoom.alert.removeBenchPlayerTitle'),
      playerUid === effUid
        ? t('matchRoom.alert.leaveBenchSelfMsg', { team: activeTeam })
        : t('matchRoom.alert.removeBenchOtherMsg', { name: playerName, team: activeTeam }),
      async () => {
        try {
          await dbService.leaveMatchSquad(targetMatchId, playerUid);
          if (selectedBenchPlayer?.player.uid === playerUid) {
            setSelectedBenchPlayer(null);
          }
          appAlert.alert(
            t('matchRoom.alert.leftBenchTitle'),
            t('matchRoom.alert.leftBenchMsg', { name: playerName })
          );
        } catch {
          appAlert.alert(t('common.error'), t('matchRoom.alert.genericOpError'));
        }
      },
      { confirmText: t('matchRoom.alert.leaveOrRemoveBtn'), cancelText: t('common.cancel'), destructive: true }
    );
  };

  const handleConfirmTeamTerms = async (team: 'A' | 'B') => {
    const targetMatchId = matchIdParam || fallbackMatch?.id;
    const termsValue = team === 'A' ? teamAJoinTerms : teamBJoinTerms;
    const termsName = joinTermsLabels[termsValue] || joinTermsLabels[0];

    if (targetMatchId && targetMatchId !== 'demo-match') {
      try {
        await dbService.updateTeamJoinTerms(targetMatchId, team, termsValue);
        await dbService.sendMessage(`match_${targetMatchId}`, {
          senderId: currentUid || 'anon',
          senderName:
            team === 'A'
              ? (activeMatch?.captainAName || activeMatch?.organizer || t('matchRoom.captainA'))
              : (activeMatch?.captainBName || t('matchRoom.captainB')),
          text: t('matchRoom.sys.teamTermsUpdated', { team, terms: termsName }),
          i18nKey: 'matchRoom.sys.teamTermsUpdated',
          i18nParams: { team, terms: termsName },
        });
        appAlert.alert(
          t('matchRoom.alert.termsSavedTitle'),
          t('matchRoom.alert.teamTermsSavedMsg', { team, terms: termsName })
        );
      } catch {
        appAlert.alert(t('common.error'), t('matchRoom.alert.termsSaveError'));
      }
    } else {
      appAlert.alert(
        t('matchRoom.alert.termsApprovedTitle'),
        t('matchRoom.alert.teamTermsApprovedMsg', { team })
      );
    }
  };

  const handleConfirmTerms = async () => {
    const targetMatchId = matchIdParam || fallbackMatch?.id;
    const termsName = joinTermsLabels[joinTerms] || joinTermsLabels[0];
    if (targetMatchId && targetMatchId !== 'demo-match') {
      try {
        await dbService.updateMatchTerms(targetMatchId, joinTerms);
        await dbService.sendMessage(`match_${targetMatchId}`, {
          senderId: currentUid || 'anon',
          senderName: activeMatch?.organizer || t('common.organizer'),
          text: t('matchRoom.sys.matchTermsUpdated', { terms: termsName }),
          i18nKey: 'matchRoom.sys.matchTermsUpdated',
          i18nParams: { terms: termsName },
        });
        appAlert.alert(
          t('matchRoom.alert.termsSavedTitle'),
          t('matchRoom.alert.matchTermsSavedMsg', { terms: termsName })
        );
      } catch {
        appAlert.alert(t('common.error'), t('matchRoom.alert.termsSaveError'));
      }
    } else {
      appAlert.alert(
        t('matchRoom.alert.termsApprovedTitle'),
        t('matchRoom.alert.matchTermsApprovedMsg')
      );
    }
  };

  const handleFinishMatch = async () => {
    if (submittingScore) return;
    const parsedA = parseInt(scoreTeamA.trim(), 10);
    const parsedB = parseInt(scoreTeamB.trim(), 10);
    if (isNaN(parsedA) || isNaN(parsedB) || parsedA < 0 || parsedB < 0) {
      appAlert.alert(t('matchRoom.alert.invalidScoreTitle'), t('matchRoom.alert.invalidScoreMsg'));
      return;
    }
    setSubmittingScore(true);
    try {
      const finalScore = `${parsedA} - ${parsedB}`;
      if (matchIdParam) {
        await dbService.updateMatchScore(matchIdParam, finalScore);
      }
      setScoreModalVisible(false);
      appAlert.alert(
        t('matchRoom.alert.matchCompletedTitle'),
        t('matchRoom.alert.matchCompletedMsg', { score: finalScore }),
        [
          {
            text: t('matchRoom.alert.ratePlayersBtn'),
            onPress: () => router.push({
              pathname: '/rate-match',
              params: {
                matchId: activeMatchId,
                matchScore: finalScore,
                isOrganizer: isOrganizer ? 'true' : 'false'
              }
            })
          },
          { text: t('common.ok'), onPress: () => safeBack(router, '/(tabs)/matches') }
        ]
      );
    } catch {
      console.error('Maç tamamlama hatası');
      appAlert.alert(t('common.error'), t('matchRoom.alert.scoreSaveError'));
    } finally {
      setSubmittingScore(false);
    }
  };

  // WhatsApp & Social Share
  const handleShareMatch = async () => {
    try {
      let teamText = '';
      if (isTwoCaptainsMode) {
        if (activeTeam === 'A') {
          teamText = teamAMissing > 0
            ? t('matchRoom.share.teamANeeds', { count: teamAMissing })
            : t('matchRoom.share.teamAFullSoon');
        } else {
          if (!hasCaptainB) {
            teamText = t('matchRoom.share.teamBNeedsCaptain', { count: teamBMissing });
          } else {
            teamText = teamBMissing > 0
              ? t('matchRoom.share.teamBNeeds', {
                  captain: activeMatch?.captainBName || t('matchRoom.share.opponentFallback'),
                  count: teamBMissing,
                })
              : t('matchRoom.share.teamBFullSoon');
          }
        }
      } else {
        const remainingCount = Math.max(0, totalPlayersCount - rosterPayments.length);
        teamText = remainingCount > 0
          ? t('matchRoom.share.generalNeeds', { count: remainingCount })
          : t('matchRoom.share.generalFullSoon');
      }

      const matchUrl = activeMatchId && activeMatchId !== 'demo-match'
        ? `https://hiv-halisaha.vercel.app/match-room?matchId=${encodeURIComponent(activeMatchId)}`
        : 'https://hiv-halisaha.vercel.app/';

      const shareMessage = t('matchRoom.share.message', {
        arena: matchArena,
        city: matchCity,
        date: formatMatchDateDisplay(matchDateTime),
        mode: matchMode,
        teamText,
        fee: formatLocaleNumber(perPlayerFee),
        link: matchUrl,
      });

      const shareTitle = `${matchArena} ${t('matchRoom.shareTitleSuffix')}`;

      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          try {
            await navigator.share({ title: shareTitle, text: shareMessage });
            return;
          } catch (err: any) {
            if (err?.name === 'AbortError') return;
          }
        }
        await Clipboard.setStringAsync(shareMessage);
        appAlert.alert(t('matchRoom.alert.shareCopiedTitle'), t('matchRoom.alert.shareCopiedMsg'));
        return;
      }

      await Share.share({
        message: shareMessage,
        title: shareTitle,
      });
    } catch (error) {
      console.log('Paylaşım hatası:', error);
    }
  };

  // Organizer: Cancel / Delete Match
  const handleCancelMatch = () => {
    if (!isOrganizer) {
      appAlert.alert(t('matchRoom.alert.noPermissionTitle'), t('matchRoom.alert.onlyOrganizerCancelMsg'));
      return;
    }
    setCancelMatchModalVisible(true);
  };

  const executeDeleteMatch = async () => {
    setCancelMatchModalVisible(false);
    try {
      await deleteMatch(activeMatchId);
      await dbService.sendMessage(`match_${activeMatchId}`, {
        text: t('matchRoom.sys.matchCancelled'),
        i18nKey: 'matchRoom.sys.matchCancelled',
        senderId: 'system',
        senderName: t('common.system'),
        type: 'system',
      }).catch(() => {});
      await reloadMatches();
      appAlert.alert(t('matchRoom.alert.matchCancelledTitle'), t('matchRoom.alert.matchCancelledMsg'));
      router.replace('/(tabs)/matches');
    } catch (err) {
      console.error('Maç iptal edilirken hata:', err);
      appAlert.alert(t('common.error'), t('matchRoom.alert.matchCancelError'));
    }
  };

  const handleAddToCalendar = async () => {
    if (addingToCalendar) return;
    setAddingToCalendar(true);
    try {
      const startTimestamp = parseTargetTimestamp(matchDateTime);
      const fullLocation = matchDistrict
        ? `${matchArena}, ${matchDistrict}, ${matchCity}`
        : `${matchArena}, ${matchCity}`;
      const eventTitle = `${matchArena} • ${matchMode}`;
      const eventDescription = `${t('matchRoom.shareTitleSuffix')} (${matchMode}) • ₺${formatLocaleNumber(perPlayerFee)} / ${t('matchRoom.perPersonShort')}`;

      const result = await addMatchToCalendar({
        title: eventTitle,
        location: fullLocation,
        description: eventDescription,
        startTimestamp,
      });

      if (result === 'downloaded') {
        appAlert.alert(
          t('matchRoom.alert.calendarSuccessTitle'),
          t('matchRoom.alert.calendarDownloadedMsg')
        );
      } else if (result === 'error') {
        appAlert.alert(t('common.error'), t('matchRoom.alert.calendarErrorMsg'));
      }
    } catch {
      appAlert.alert(t('common.error'), t('matchRoom.alert.calendarErrorMsg'));
    } finally {
      setAddingToCalendar(false);
    }
  };

  const handleRepeatNextWeek = () => {
    if (cloningMatch) return;
    if (!isOrganizer && !isCaptainA) return;

    const effUid = user?.uid || auth.currentUser?.uid;
    if (!effUid) {
      appAlert.alert(t('matchRoom.alert.loginRequiredTitle'), t('matchRoom.alert.loginRequiredJoinMsg'));
      return;
    }
    if (!activeMatchId || activeMatchId === 'demo-match') {
      appAlert.alert(t('matchRoom.alert.demoMatchTitle'), t('matchRoom.alert.demoMatchMsg'));
      return;
    }

    appAlert.confirm(
      t('matchRoom.alert.repeatMatchTitle'),
      t('matchRoom.alert.repeatMatchConfirm'),
      async () => {
        if (cloningMatch) return;
        setCloningMatch(true);
        try {
          const newId = await dbService.cloneMatchForNextWeek(activeMatchId, effUid);
          await reloadMatches().catch(() => {});
          appAlert.alert(
            t('matchRoom.alert.repeatMatchSuccessTitle'),
            t('matchRoom.alert.repeatMatchSuccessMsg'),
            [
              {
                text: t('common.ok'),
                onPress: () => router.replace({ pathname: '/match-room', params: { matchId: newId } }),
              },
            ]
          );
        } catch (err: any) {
          appAlert.alert(t('common.error'), err?.message || t('matchRoom.alert.repeatMatchError'));
        } finally {
          setCloningMatch(false);
        }
      },
      { confirmText: t('matchRoom.repeatNextWeekBtn'), cancelText: t('common.cancel') }
    );
  };

  const handleRespondJoinRequest = async (req: MatchJoinRequest, accept: boolean) => {
    if (respondingUid || !activeMatchId || activeMatchId === 'demo-match') return;
    setRespondingUid(req.userId);
    try {
      await dbService.respondToMatchJoinRequest(activeMatchId, req.userId, accept);
      appAlert.alert(
        t(accept ? 'matchRoom.alert.joinApprovedTitle' : 'matchRoom.alert.joinRejectedTitle'),
        t(accept ? 'matchRoom.alert.joinApprovedMsg' : 'matchRoom.alert.joinRejectedMsg', { name: req.name })
      );
    } catch (err: any) {
      appAlert.alert(t('common.error'), err?.message || t('matchRoom.alert.joinRespondError'));
    } finally {
      setRespondingUid(null);
    }
  };

  const renderSlotItem = (keySuffix: string, roleName: string, numberStr: string) => {
    const slotKey = `${activeTeam}_${keySuffix}`;
    let resolvedSlotKey = slotKey;
    const legacyKey = keySuffix;
    let occupant = activeMatch?.slots?.[slotKey];
    if (!occupant && activeTeam === 'A' && activeMatch?.slots?.[legacyKey]) {
      occupant = activeMatch.slots[legacyKey];
      resolvedSlotKey = legacyKey;
    }

    // Fallbacks for key aliases & backwards compatibility:
    if (!occupant) {
      if (activeTeam === 'A' && keySuffix === 'OS_ORTA') {
        if (activeMatch?.slots?.['A_OS_ORTA']) {
          occupant = activeMatch.slots['A_OS_ORTA'];
          resolvedSlotKey = 'A_OS_ORTA';
        } else if (activeMatch?.slots?.['KAPTAN']) {
          occupant = activeMatch.slots['KAPTAN'];
          resolvedSlotKey = 'KAPTAN';
        } else if (activeMatch?.slots?.['OS_ORTA']) {
          occupant = activeMatch.slots['OS_ORTA'];
          resolvedSlotKey = 'OS_ORTA';
        }
      } else if (keySuffix === 'FORVET_SOL' && activeMatch?.slots?.[`${activeTeam}_FORVET`]) {
        occupant = activeMatch.slots[`${activeTeam}_FORVET`];
        resolvedSlotKey = `${activeTeam}_FORVET`;
      } else if (keySuffix === 'FORVET' && activeMatch?.slots?.[`${activeTeam}_FORVET_SOL`]) {
        occupant = activeMatch.slots[`${activeTeam}_FORVET_SOL`];
        resolvedSlotKey = `${activeTeam}_FORVET_SOL`;
      }
    }
    const isSelectedByMe = userSlot === slotKey || userSlot === resolvedSlotKey;
    const isOccupied = !!occupant;
    const isMySlot = isSelectedByMe || Boolean(occupant && occupant.uid === currentUid);
    const teamColor = activeTeam === 'A' ? theme.primary : theme.secondary;

    const occUid = isMySlot ? currentUid : occupant?.uid;
    const { orderNumber, isSurplus } = occUid ? getPlayerSquadStatus(occUid) : { orderNumber: 0, isSurplus: false };

    const avatarUrl = isMySlot
      ? (user?.avatar || 'https://lh3.googleusercontent.com/aida-public/AB6AXuDmL5Hz5EJOWErh6AR8u9TjkJdGlp59VyudXCdt-0qrvris37DncsucN9d3WVAIfgM0woMTEEk-pP8Q5RGlqgm2JhZvt-QpZW6zMs29QUq1PnXZDgQhkS0v8jkJHRHGJRg114RpCo09yyL_w7PmiICIU-dlZ4qsb21WWDvr2QDUXk82sNqxgNK--BOb1nRROMskro5IlO--TYYeuXDPeznabVwYIaZ1BOChS3YuHQ98iMHna5Lv975P8F01HCX7lhZDzEKnS1YIpUHG')
      : (occupant?.avatar || 'https://lh3.googleusercontent.com/aida-public/AB6AXuCGEgY_XdNWMIj9yAYPG31RfO-rUvIt9prSpOqQHShIufOnkDbrYIlyKE5OZY68gsCgDSnwxHtMW-j19KupMZmC1tNOq2QEesdu0Hh1zinr1P_g8cyWt1cHFNPGGmiuhIZPaOmTY8ssYbYKbbtC1nP9RVOEgPKgWBYWiA4E6WPsGYKqCpqU3aMljt6lAwmwmmFRefyWbWiaAfQTMPcUlEPjZEzau9MIBiNfLMhzwyqoMX1Po75F4qVfsV9hLp3_uervSUefQPNM33cr');

    const isGk = slotKey.includes('KALECI');
    const isSlotExempt = isGkFree && isGk && !isRotatingGk;
    const isPaid = occupant?.paid || occupant?.paymentStatus === 'paid';
    const isPending = occupant?.paymentStatus === 'pending_approval';
    const isCash = occupant?.paymentStatus === 'cash_on_pitch';

    let badgeText = t('matchRoom.badgeUnpaid');
    let badgeColor = theme.error;
    let badgeIcon: any = 'cancel';
    if (isSlotExempt) {
      badgeText = t('matchRoom.badgeExempt');
      badgeColor = theme.secondary;
      badgeIcon = 'sports-handball';
    } else if (isPaid) {
      badgeText = t('matchRoom.badgePaid');
      badgeColor = theme.primary;
      badgeIcon = 'check-circle';
    } else if (isPending) {
      badgeText = t('matchRoom.badgePendingShort');
      badgeColor = '#ffb703';
      badgeIcon = 'hourglass-top';
    } else if (isCash) {
      badgeText = t('matchRoom.badgeCash');
      badgeColor = '#6e9bff';
      badgeIcon = 'payments';
    }

    const isSlotPlacementTarget = selectedBenchPlayer && selectedBenchPlayer.team === activeTeam;

    return (
      <View style={styles.slotContainer}>
        {isOccupied || isMySlot ? (
          <TouchableOpacity 
            style={[
              styles.occupiedSlot, 
              { borderColor: isSurplus ? '#f59e0b' : (isMySlot ? teamColor : `${teamColor}99`), borderWidth: isSurplus ? 2.5 : (isMySlot ? 2 : 1.5) },
              isSurplus && { backgroundColor: 'rgba(245, 158, 11, 0.18)' }
            ]} 
            onPress={() => handleSelectSlot(resolvedSlotKey, roleName)}
          >
            <Image source={{ uri: avatarUrl }} style={styles.slotAvatar} />
            <View style={[styles.slotBadge, { backgroundColor: isSurplus ? '#f59e0b' : teamColor }]}>
              <Text style={[styles.slotBadgeText, { color: isSurplus ? '#000000' : (activeTeam === 'A' ? theme.onPrimary : theme.onSecondary) }]}>
                {isSurplus ? `⚡${orderNumber}` : numberStr}
              </Text>
            </View>
            {/* Captain / Organizer Crown Badge */}
            {(() => {
              const isOrg = occUid && (
                occUid === activeMatch?.organizerId || 
                occUid === activeMatch?.captainAId || 
                (isOrganizer && isMySlot)
              );
              const isCapB = occUid && activeMatch?.captainBId && occUid === activeMatch.captainBId;
              if (isOrg) {
                return (
                  <View style={styles.slotCaptainCrownOrg}>
                    <Text style={styles.slotCaptainCrownText}>👑</Text>
                  </View>
                );
              }
              if (isCapB) {
                return (
                  <View style={styles.slotCaptainCrownB}>
                    <Text style={styles.slotCaptainCrownText}>⭐</Text>
                  </View>
                );
              }
              return null;
            })()}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity 
            style={[
              styles.emptySlot, 
              { borderColor: isSlotPlacementTarget ? teamColor : `${teamColor}66` },
              isSlotPlacementTarget && {
                borderWidth: 2.5,
                backgroundColor: `${teamColor}28`,
                shadowColor: teamColor,
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.8,
                shadowRadius: 8,
                elevation: 6
              }
            ]} 
            onPress={() => handleSelectSlot(slotKey, roleName)}
          >
            <MaterialIcons 
              name={isSlotPlacementTarget ? "touch-app" : "add"} 
              size={isSlotPlacementTarget ? 26 : 24} 
              color={teamColor} 
            />
          </TouchableOpacity>
        )}
        <Text 
          style={[
            styles.slotLabel, 
            isMySlot && { color: teamColor, fontWeight: 'bold' },
            isSurplus && { color: '#f59e0b', fontWeight: 'bold' }
          ]} 
          numberOfLines={1}
        >
          {isOccupied ? (isSurplus ? `⚡ ${occupant?.name}` : occupant?.name) : translateSlotRole(roleName)}
        </Text>
        {/* Kale Dönmeli Badge: Kaleci slotundaki kişi gerçek kaleci değil */}
        {isGk && isRotatingGk && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 1 }}>
            <Text style={{ fontSize: 8, color: '#f59e0b', fontWeight: 'bold', letterSpacing: 0.2 }}>{t('matchRoom.rotatingGkBadge')}</Text>
          </View>
        )}
        {(isOccupied || isMySlot) && (
          <TouchableOpacity 
            style={[styles.slotPaymentPill, { backgroundColor: `${badgeColor}22`, borderColor: badgeColor }]}
            onPress={() => {
              const occName = isMySlot ? user?.name : occupant?.name;
              if (isOrganizer || (isCaptainB && resolvedSlotKey.startsWith('B_'))) {
                handleCaptainTogglePayment(resolvedSlotKey, occName || t('common.player'), occupant?.paymentStatus || (isPaid ? 'paid' : 'unpaid'), occUid);
              } else if (isMySlot && !isPaid && !isSlotExempt) {
                setDirectPayVisible(true);
              }
            }}
            activeOpacity={0.8}
          >
            <MaterialIcons name={badgeIcon} size={9} color={badgeColor} />
            <Text style={[styles.slotPaymentPillText, { color: badgeColor }]}>{badgeText}</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined} style={{ flex: 1 }}>
        <MatchPaymentModal
          amount={perPlayerFee}
          matchTitle={matchArena + ' • ' + matchMode}
          visible={directPayVisible}
          onClose={() => setDirectPayVisible(false)}
          matchId={activeMatchId}
          isGoalkeeper={Boolean(userSlot?.includes('KALECI'))}
          isGkFree={isGkFree && !isRotatingGk}
          organizerName={activeMatch?.organizer || t('common.captain')}
          organizerIban={activeMatch?.organizerIban}
          organizerIbanName={activeMatch?.organizerIbanName}
          organizerBankName={activeMatch?.organizerBankName}
          userSlotKey={effectiveUserSlotKey}
          currentStatus={(() => {
            if (!effectiveUserSlotKey) return 'unpaid';
            const myEntry = rosterPayments.find(p => p.slotKey === effectiveUserSlotKey);
            return myEntry?.paymentStatus || 'unpaid';
          })()}
          onSuccess={() => {
            setDirectPayVisible(false);
          }}
        />

        {/* Captain IBAN Edit Modal */}
        <Modal visible={captainIbanModalVisible} transparent animationType="slide" onClose={() => setCaptainIbanModalVisible(false)} onRequestClose={() => setCaptainIbanModalVisible(false)}>
          <View style={styles.captainIbanOverlay}>
            <View style={styles.captainIbanSheet}>
              <View style={styles.captainIbanHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MaterialIcons name="account-balance" size={20} color={theme.primary} />
                  <Text style={styles.captainIbanTitle}>{t('matchRoom.ibanModalTitle')}</Text>
                </View>
                <TouchableOpacity onPress={() => setCaptainIbanModalVisible(false)} style={styles.closeBtn}>
                  <MaterialIcons name="close" size={20} color={theme.text} />
                </TouchableOpacity>
              </View>

              <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
                <Text style={{ fontFamily: Fonts.body, fontSize: 12, color: theme.textMuted, lineHeight: 16 }}>
                  {t('matchRoom.ibanModalDesc')}
                </Text>

                <View style={styles.miniInputGroup}>
                  <Text style={styles.miniInputLabel}>{t('matchRoom.bankNameLabel')}</Text>
                  <TextInput
                    style={styles.captainIbanInput}
                    value={captainBankNameInput}
                    onChangeText={setCaptainBankNameInput}
                    placeholder={t('matchRoom.bankNamePlaceholder')}
                    placeholderTextColor="#adaaaa"
                  />
                </View>

                <View style={styles.miniInputGroup}>
                  <Text style={styles.miniInputLabel}>{t('matchRoom.accountHolderLabel')}</Text>
                  <TextInput
                    style={styles.captainIbanInput}
                    value={captainIbanNameInput}
                    onChangeText={setCaptainIbanNameInput}
                    placeholder={t('matchRoom.accountHolderPlaceholder')}
                    placeholderTextColor="#adaaaa"
                  />
                </View>

                <View style={styles.miniInputGroup}>
                  <Text style={styles.miniInputLabel}>{t('matchRoom.ibanNumberLabel')}</Text>
                  <TextInput
                    style={styles.captainIbanInput}
                    value={captainIbanInput}
                    onChangeText={(t) => setCaptainIbanInput(t.toUpperCase())}
                    placeholder={t('matchRoom.ibanNumberPlaceholder')}
                    placeholderTextColor="#adaaaa"
                    autoCapitalize="characters"
                  />
                </View>

                <TouchableOpacity 
                  style={[styles.saveIbanBtn, savingCaptainIban && { opacity: 0.7 }]}
                  onPress={handleSaveCaptainIban}
                  disabled={savingCaptainIban}
                >
                  <Text style={styles.saveIbanBtnText}>
                    {savingCaptainIban ? t('matchRoom.savingUpper') : t('matchRoom.saveIbanBtn')}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </Modal>

        <PitchReviewModal
          pitchName={matchArena}
          visible={pitchReviewVisible}
          onClose={() => {
            setPitchReviewVisible(false);
            fetchPitchScore();
          }}
        />
        <MatchStoryModal
          visible={storyModalVisible}
          matchTitle={`${matchArena} (${matchMode})`}
          score={activeMatch?.score || `${scoreTeamA} - ${scoreTeamB}`}
          mvpName={rosterPayments[0]?.name || activeMatch?.organizer || t('matchRoom.mvpFallback')}
          mvpAvatar={rosterPayments[0]?.avatar}
          venue={matchArena}
          date={formatMatchDateDisplay(matchDateTime)}
          onClose={() => setStoryModalVisible(false)}
        />

        {/* Tactical Formation Selection Modal */}
        <Modal 
          visible={formationModalVisible} 
          transparent 
          animationType="fade" 
          onClose={() => setFormationModalVisible(false)}
          onRequestClose={() => setFormationModalVisible(false)}
        >
          <View style={styles.formationModalOverlay}>
            <TouchableOpacity 
              style={StyleSheet.absoluteFillObject} 
              activeOpacity={1} 
              onPress={() => setFormationModalVisible(false)} 
            />
            <View style={styles.formationModalContent}>
              <View style={styles.formationModalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MaterialIcons name="grid-on" size={20} color={activeTeam === 'A' ? theme.primary : theme.secondary} />
                  <Text style={styles.formationModalTitle}>{t('matchRoom.formationModalTitle', { team: activeTeam })}</Text>
                </View>
                <TouchableOpacity onPress={() => setFormationModalVisible(false)} style={styles.closeBtn}>
                  <MaterialIcons name="close" size={18} color={theme.text} />
                </TouchableOpacity>
              </View>

              <View style={styles.formationList}>
                {[
                  { id: '2-3-1', title: t('matchRoom.formation231Title'), desc: t('matchRoom.formation231Desc') },
                  { id: '3-2-1', title: t('matchRoom.formation321Title'), desc: t('matchRoom.formation321Desc') },
                  { id: '2-2-2', title: t('matchRoom.formation222Title'), desc: t('matchRoom.formation222Desc') },
                  { id: '3-1-2', title: t('matchRoom.formation312Title'), desc: t('matchRoom.formation312Desc') },
                ].map((f) => {
                  const isSelected = currentTeamFormation === f.id;
                  const activeColor = activeTeam === 'A' ? theme.primary : theme.secondary;
                  return (
                    <TouchableOpacity
                      key={f.id}
                      style={[styles.formationOptionCard, isSelected && { borderColor: activeColor, backgroundColor: `${activeColor}15` }]}
                      onPress={() => handleSelectFormation(f.id)}
                      activeOpacity={0.8}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                        <Text style={[styles.formationOptionTitle, isSelected && { color: activeColor }]}>{f.title}</Text>
                        {isSelected && <MaterialIcons name="check-circle" size={18} color={activeColor} />}
                      </View>
                      <Text style={styles.formationOptionDesc}>{f.desc}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </Modal>

        {/* TopAppBar */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <TouchableOpacity 
              style={styles.iconBtnHover} 
              onPress={() => safeBack(router, '/(tabs)/matches')} 
              accessibilityLabel={t('matchRoom.backA11y')} 
              accessibilityRole="button"
            >
              <MaterialIcons name="arrow-back" size={24} color={theme.primary} />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.brandTitle}>{t('matchRoom.title')}</Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {matchArena}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {canFinishMatch && (
              <TouchableOpacity 
                style={{ backgroundColor: `${theme.primary}26`, borderWidth: 1, borderColor: theme.primary, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }} 
                onPress={() => setScoreModalVisible(true)} 
                accessibilityLabel={t('matchRoom.finishA11y')} 
                accessibilityRole="button"
                activeOpacity={0.8}
              >
                <MaterialIcons name="sports-score" size={16} color={theme.primary} />
                <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 11, color: theme.primary }}>{t('matchRoom.finishBtn')}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.iconBtnHover} onPress={handleShareMatch} accessibilityLabel={t('matchRoom.shareA11y')} accessibilityRole="button">
              <MaterialIcons name="share" size={20} color={theme.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.iconBtnHover, addingToCalendar && { opacity: 0.5 }]}
              onPress={handleAddToCalendar}
              disabled={addingToCalendar}
              accessibilityLabel={t('matchRoom.addToCalendarBtn')}
              accessibilityRole="button"
            >
              <MaterialCommunityIcons name="calendar-plus" size={20} color={theme.primary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtnHover} onPress={openVenueLocation} accessibilityLabel={t('matchRoom.locationA11y')} accessibilityRole="button">
              <MaterialIcons name="location-on" size={20} color={theme.primary} />
            </TouchableOpacity>
            {isOrganizer && (
              <TouchableOpacity style={styles.iconBtnHover} onPress={handleCancelMatch} accessibilityLabel={t('matchRoom.cancelMatchA11y')} accessibilityRole="button">
                <MaterialIcons name="delete-outline" size={20} color={theme.error} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {hasMatchEnded && (
            <TouchableOpacity
              style={{
                backgroundColor: `${theme.secondary}18`,
                borderWidth: 1.5,
                borderColor: theme.secondary,
                borderRadius: 14,
                paddingVertical: 14,
                paddingHorizontal: 16,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                marginBottom: 10,
              }}
              onPress={() =>
                router.push({
                  pathname: '/rate-match',
                  params: {
                    matchId: activeMatchId,
                    matchScore: activeMatch?.score || '',
                    isOrganizer: isOrganizer ? 'true' : 'false',
                  },
                })
              }
              activeOpacity={0.85}
            >
              <MaterialIcons name="grade" size={20} color={theme.secondary} />
              <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.secondary, letterSpacing: 0.5 }}>
                {t('matchRoom.matchEndedRateBanner')}
              </Text>
            </TouchableOpacity>
          )}
          {canFinishMatch && (
            <TouchableOpacity 
              style={{ 
                backgroundColor: `${theme.primary}18`, 
                borderWidth: 1.5, 
                borderColor: theme.primary, 
                borderRadius: 14, 
                paddingVertical: 14, 
                paddingHorizontal: 16, 
                flexDirection: 'row', 
                alignItems: 'center', 
                justifyContent: 'center', 
                gap: 8,
                marginBottom: 10
              }}
              onPress={() => setScoreModalVisible(true)}
              activeOpacity={0.85}
              accessibilityLabel={t('matchRoom.finishA11y')}
              accessibilityRole="button"
            >
              <MaterialIcons name="sports-score" size={22} color={theme.primary} />
              <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.primary, letterSpacing: 0.5 }}>
                {t('matchRoom.finishMatchBanner')}
              </Text>
            </TouchableOpacity>
          )}

          {/* 1. Saha & Maç Bilgi Kartı (Saha Adı, İlçe/Şehir, Tarih/Saat, Format ve Rezervasyon Durumu) */}
          <View style={styles.venueInfoCard}>
            <View style={styles.venueCardTop}>
              <TouchableOpacity style={styles.venueIconBadge} onPress={openVenueLocation} activeOpacity={0.85}>
                <MaterialIcons name="stadium" size={24} color={theme.primary} />
              </TouchableOpacity>
              <View style={styles.venueMainInfo}>
                <TouchableOpacity style={styles.venueTitleRow} onPress={openVenueLocation} activeOpacity={0.85}>
                  <Text style={styles.venueTitle} numberOfLines={2}>
                    {matchArena}
                  </Text>
                </TouchableOpacity>
                <View style={styles.venueLocationRow}>
                  <MaterialIcons name="location-on" size={13} color={theme.primary} />
                  <Text style={styles.venueLocationText}>
                    {matchDistrict ? `${matchDistrict}, ` : ''}{matchCity}
                  </Text>
                  {activeMatch?.hasReservation ? (
                    <View style={styles.venueResBadge}>
                      <MaterialIcons name="verified" size={11} color="#22c55e" />
                      <Text style={styles.venueResBadgeText}>{t('matchRoom.pitchReady')}</Text>
                    </View>
                  ) : activeMatch?.isPitchFlexible ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <View style={styles.venueFlexBadge}>
                        <MaterialIcons name="location-searching" size={11} color="#f59e0b" />
                        <Text style={styles.venueFlexBadgeText}>{t('matchRoom.searchingPitch')}</Text>
                      </View>
                      {isOrganizer && (
                        <TouchableOpacity
                          style={styles.setPitchActionBtn}
                          onPress={() => setPitchPickerVisible(true)}
                          activeOpacity={0.85}
                        >
                          <MaterialIcons name="edit-location-alt" size={12} color="#000000" />
                          <Text style={styles.setPitchActionBtnText}>{t('matchRoom.setPitchBtn')}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ) : null}
                </View>
              </View>
              <TouchableOpacity 
                style={styles.venueMapBtn}
                onPress={openVenueLocation}
                activeOpacity={0.8}
              >
                <MaterialIcons name="directions" size={15} color={theme.onPrimary || theme.background} />
                <Text style={styles.venueMapBtnText}>{t('matchRoom.mapBtn')}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.venueCardDivider} />

            <View style={styles.venueMetaRow}>
              <View style={styles.venueMetaItem}>
                <MaterialIcons name="event" size={13} color={theme.primary} />
                <Text style={styles.venueMetaText}>{formatMatchDateDisplay(matchDateTime)}</Text>
              </View>
              <View style={styles.venueMetaItem}>
                <MaterialIcons name="groups" size={13} color={theme.secondary} />
                <Text style={styles.venueMetaText}>{matchMode}</Text>
              </View>
              <View style={styles.venueMetaItem}>
                <MaterialIcons name="payments" size={13} color={theme.warning || '#f59e0b'} />
                <Text style={styles.venueMetaText}>₺{formatLocaleNumber(perPlayerFee)} / {t('matchRoom.perPersonShort')}</Text>
              </View>
            </View>

            <View style={styles.venueQuickActionsRow}>
              <TouchableOpacity
                style={styles.venueQuickBtn}
                onPress={openVenueLocation}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel={t('matchRoom.directionsBtn')}
              >
                <MaterialIcons name="directions" size={15} color={theme.primary} />
                <Text style={styles.venueQuickBtnText} numberOfLines={1}>{t('matchRoom.directionsBtn')}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.venueQuickBtn}
                onPress={handleShareMatch}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel={t('matchRoom.shareBtn')}
              >
                <MaterialIcons name="share" size={15} color={theme.primary} />
                <Text style={styles.venueQuickBtnText} numberOfLines={1}>{t('matchRoom.shareBtn')}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.venueQuickBtn, styles.venueQuickBtnPrimary, addingToCalendar && { opacity: 0.6 }]}
                onPress={handleAddToCalendar}
                disabled={addingToCalendar}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel={t('matchRoom.addToCalendarBtn')}
              >
                {addingToCalendar ? (
                  <ActivityIndicator size="small" color={theme.onPrimary || theme.background} />
                ) : (
                  <MaterialCommunityIcons name="calendar-plus" size={15} color={theme.onPrimary || theme.background} />
                )}
                <Text style={styles.venueQuickBtnPrimaryText} numberOfLines={1}>{t('matchRoom.addToCalendarBtn')}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* 2. Live Weather Forecast Alert (Tesis Konumu & Maç Günü/Saatine Özel Tahmin) */}
          <WeatherAlertCard 
            city={matchCity}
            district={matchDistrict}
            arena={matchArena}
            dateTime={matchDateTime}
            isOpenField={!matchArena.toLocaleLowerCase('tr-TR').includes('kapalı') && !matchArena.toLowerCase().includes('indoor')} 
          />
          
          {/* Haftalık Düzenli Abonelik Ayarları - Sadece abonelik maçı ise */}
          {activeMatch?.isSubscription && (
            <View style={styles.subSettingsCard}>
              <View style={styles.subSettingsHeader}>
                <View style={styles.subSettingsLeft}>
                  <MaterialIcons name="update" size={20} color={theme.primary} />
                  <View>
                    <Text style={styles.subSettingsTitle}>{t('matchRoom.weeklySubTitle')}</Text>
                    <Text style={styles.subSettingsSub}>{formatMatchDateDisplay(matchDateTime)} • {t('matchRoom.autoRenews')}</Text>
                  </View>
                </View>
                <View style={styles.activeSubBadge}>
                  <Text style={styles.activeSubBadgeText}>{t('matchRoom.activeBadge')}</Text>
                </View>
              </View>

              {isOrganizer && (
                <View style={styles.subActionsRow}>
                  <TouchableOpacity 
                    style={styles.subActionBtn} 
                    onPress={() => {
                      setSubTimeInput(matchDateTime);
                      setSubTimeModalVisible(true);
                    }}
                  >
                    <MaterialIcons name="access-time" size={14} color={theme.primary} />
                    <Text style={styles.subActionText}>{t('matchRoom.updateTimeBtn')}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity 
                    style={[styles.subActionBtn, { borderColor: `${theme.error}66` }]} 
                    onPress={() => appAlert.confirm(
                      t('matchRoom.subCancelTitle'),
                      t('matchRoom.subCancelConfirm'),
                      async () => {
                        try {
                          if (activeMatchId) {
                            await dbService.updateMatch(activeMatchId, { isSubscription: false });
                          }
                          appAlert.alert(t('matchRoom.subStoppedTitle'), t('matchRoom.subStoppedMsg'));
                        } catch {
                          appAlert.alert(t('common.error'), t('matchRoom.subCancelError'));
                        }
                      },
                      { confirmText: t('matchRoom.subCancelConfirmBtn'), cancelText: t('common.cancel'), destructive: true }
                    )}
                  >
                    <MaterialIcons name="cancel" size={14} color={theme.error} />
                    <Text style={[styles.subActionText, { color: theme.error }]}>{t('matchRoom.stopSubBtn')}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        
          {/* Katılım İstekleri (Organizatör / A Kaptanı) */}
          {(isOrganizer || isCaptainA) && joinRequests.length > 0 && (
            <View style={styles.joinRequestsCard}>
              <View style={styles.joinRequestsHeader}>
                <View style={styles.joinRequestsIconBox}>
                  <MaterialIcons name="person-add-alt-1" size={18} color={theme.onPrimary || theme.background} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.joinRequestsTitle}>
                    {t('matchRoom.joinRequestsTitle', { count: joinRequests.length })}
                  </Text>
                  <Text style={styles.joinRequestsSub}>{t('matchRoom.joinRequestsSub')}</Text>
                </View>
              </View>

              <View style={{ gap: 8 }}>
                {joinRequests.map((req) => {
                  const reqTeam = req.team || (req.slotKey.startsWith('B_') ? 'B' : 'A');
                  const reqPos =
                    translateSlotRole(req.position || req.slotKey) ||
                    translatePosition(req.position || '') ||
                    req.slotKey;
                  const isBusy = respondingUid !== null;
                  const isThisBusy = respondingUid === req.userId;

                  return (
                    <View key={req.userId} style={styles.joinRequestRow}>
                      {req.avatar ? (
                        <Image source={{ uri: req.avatar }} style={styles.joinRequestAvatar} />
                      ) : (
                        <View style={styles.joinRequestAvatarFallback}>
                          <Text style={styles.joinRequestAvatarFallbackText}>
                            {(req.name || '?').slice(0, 1).toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View style={styles.joinRequestInfo}>
                        <Text style={styles.joinRequestName} numberOfLines={1}>{req.name}</Text>
                        <Text style={styles.joinRequestSlot} numberOfLines={1}>
                          {t('matchRoom.joinRequestSlotInfo', { team: reqTeam, position: reqPos })}
                        </Text>
                      </View>
                      <View style={styles.joinRequestActions}>
                        <TouchableOpacity
                          style={[styles.joinRequestRejectBtn, isBusy && { opacity: 0.5 }]}
                          onPress={() => handleRespondJoinRequest(req, false)}
                          disabled={isBusy}
                          activeOpacity={0.8}
                          accessibilityRole="button"
                          accessibilityLabel={t('matchRoom.rejectBtn')}
                        >
                          {isThisBusy ? (
                            <ActivityIndicator size="small" color={theme.error} />
                          ) : (
                            <>
                              <MaterialIcons name="close" size={14} color={theme.error} />
                              <Text style={styles.joinRequestRejectText}>{t('matchRoom.rejectBtn')}</Text>
                            </>
                          )}
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.joinRequestApproveBtn, isBusy && { opacity: 0.5 }]}
                          onPress={() => handleRespondJoinRequest(req, true)}
                          disabled={isBusy}
                          activeOpacity={0.8}
                          accessibilityRole="button"
                          accessibilityLabel={t('matchRoom.approveBtn')}
                        >
                          {isThisBusy ? (
                            <ActivityIndicator size="small" color={theme.onPrimary || theme.background} />
                          ) : (
                            <>
                              <MaterialIcons name="check" size={14} color={theme.onPrimary || theme.background} />
                              <Text style={styles.joinRequestApproveText}>{t('matchRoom.approveBtn')}</Text>
                            </>
                          )}
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* Bekleyen Katılım İsteği Rozeti (Oyuncu) */}
          {!isOrganizer && !isCaptainA && myPendingJoinRequest && !userSlot && (
            <View style={styles.pendingJoinBanner}>
              <MaterialIcons name="hourglass-top" size={18} color="#ffb703" />
              <View style={{ flex: 1 }}>
                <Text style={styles.pendingJoinTitle}>{t('matchRoom.pendingJoinBannerTitle')}</Text>
                <Text style={styles.pendingJoinSub}>
                  {t('matchRoom.pendingJoinBannerSub', {
                    position:
                      translateSlotRole(myPendingJoinRequest.position || myPendingJoinRequest.slotKey) ||
                      translatePosition(myPendingJoinRequest.position || '') ||
                      myPendingJoinRequest.slotKey,
                  })}
                </Text>
              </View>
            </View>
          )}

        {/* Strategy & Field */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderLeft}>
              <View style={[styles.sectionHeaderBar, { backgroundColor: theme.primary }]} />
              <Text style={styles.sectionTitle}>{t('matchRoom.fieldLineupTitle', { mode: toLocaleUpper(matchMode) })}</Text>
            </View>
            <TouchableOpacity style={styles.settingsBtn} onPress={() => setPitchReviewVisible(true)}>
              <MaterialIcons name="star" size={14} color={theme.primary} />
              <Text style={styles.settingsBtnText}>{t('matchRoom.venueRatingBtn', { rating: pitchRating.toFixed(1) })}</Text>
            </TouchableOpacity>
          </View>

          {/* Team Switcher Tabs */}
          <View style={styles.teamTabsContainer}>
            <TouchableOpacity 
              style={[styles.teamTabBtn, activeTeam === 'A' && styles.teamTabBtnActiveA]} 
              onPress={() => setActiveTeam('A')}
              activeOpacity={0.8}
            >
              <MaterialIcons name="shield" size={18} color={activeTeam === 'A' ? theme.primary : theme.textMuted} />
              <View style={{ alignItems: 'center' }}>
                <Text style={[styles.teamTabText, activeTeam === 'A' && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                  {isTwoCaptainsMode ? t('matchRoom.teamAUs') : t('matchRoom.teamA')}
                </Text>
                <Text style={{ fontFamily: Fonts.label, fontSize: 9, color: activeTeam === 'A' ? theme.primary : theme.textMuted }}>
                  {isTwoCaptainsMode ? `👑 ${activeMatch?.organizer || t('matchRoom.organizerUpper')}` : `👑 ${t('matchRoom.organizerUpper')}`}
                </Text>
              </View>
              <View style={[styles.teamCountBadge, activeTeam === 'A' && { backgroundColor: `${theme.primary}33` }]}>
                <Text style={[styles.teamCountText, activeTeam === 'A' && { color: theme.primary }]}>{teamACount + benchA.length}/{modePlayersPerTeam}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.teamTabBtn, activeTeam === 'B' && styles.teamTabBtnActiveB]} 
              onPress={() => setActiveTeam('B')}
              activeOpacity={0.8}
            >
              <MaterialIcons name="shield" size={18} color={activeTeam === 'B' ? theme.secondary : theme.textMuted} />
              <View style={{ alignItems: 'center' }}>
                <Text style={[styles.teamTabText, activeTeam === 'B' && { color: theme.secondary, fontFamily: Fonts.headlineBold }]}>
                  {isTwoCaptainsMode ? t('matchRoom.teamBOpponent') : t('matchRoom.teamB')}
                </Text>
                <Text style={{ fontFamily: Fonts.label, fontSize: 9, color: activeTeam === 'B' ? theme.secondary : theme.textMuted }}>
                  {activeMatch?.captainBName ? `⭐ ${activeMatch.captainBName}` : (isTwoCaptainsMode ? `⭐ ${t('matchRoom.rivalCaptainUpper')}` : t('matchRoom.mixedSquadUpper'))}
                </Text>
              </View>
              <View style={[styles.teamCountBadge, activeTeam === 'B' && { backgroundColor: `${theme.secondary}33` }]}>
                <Text style={[styles.teamCountText, activeTeam === 'B' && { color: theme.secondary }]}>{teamBCount + benchB.length}/{modePlayersPerTeam}</Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* Tactical Formation Selector Bar */}
          <View style={styles.formationBar}>
            <View style={styles.formationBarLeft}>
              <MaterialIcons name="grid-on" size={16} color={activeTeam === 'A' ? theme.primary : theme.secondary} />
              <Text style={styles.formationBarLabel}>{t('matchRoom.formationLabel')}</Text>
              <View style={[styles.formationPill, { backgroundColor: activeTeam === 'A' ? `${theme.primary}22` : `${theme.secondary}22` }]}>
                <Text style={[styles.formationPillText, { color: activeTeam === 'A' ? theme.primary : theme.secondary }]}>
                  {currentTeamFormation}
                </Text>
              </View>
            </View>

            {canManageCurrentFormation ? (
              <TouchableOpacity 
                style={[styles.changeFormationBtn, { borderColor: activeTeam === 'A' ? `${theme.primary}66` : `${theme.secondary}66` }]}
                onPress={() => setFormationModalVisible(true)}
                activeOpacity={0.8}
              >
                <MaterialIcons name="tune" size={14} color={activeTeam === 'A' ? theme.primary : theme.secondary} />
                <Text style={[styles.changeFormationBtnText, { color: activeTeam === 'A' ? theme.primary : theme.secondary }]}>
                  {t('matchRoom.changeFormationBtn')}
                </Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.formationBarSubHint}>{t('matchRoom.setByCaptainHint')}</Text>
            )}
          </View>

          {/* B Takımı Kaptan Bilgi & Atama Kartı */}
          {activeTeam === 'B' && (
            <View style={styles.captainBBanner}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <MaterialIcons name="military-tech" size={22} color={theme.secondary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.captainBBannerTitle}>
                    {activeMatch?.captainBName 
                      ? t('matchRoom.captainBAssignedBanner', { name: activeMatch.captainBName })
                      : (isTwoCaptainsMode ? t('matchRoom.captainBUnassignedBanner') : t('matchRoom.mixedTeamBanner'))}
                  </Text>
                  <Text style={styles.captainBBannerSub}>
                    {activeMatch?.captainBName 
                      ? (isCaptainB ? t('matchRoom.captainBYouDesc') : t('matchRoom.captainBOtherDesc'))
                      : (isTwoCaptainsMode ? t('matchRoom.captainBAssignHint') : t('matchRoom.mixedTeamDesc'))}
                  </Text>
                </View>
              </View>
              {isOrganizer && activeMatch?.captainBId && (
                <TouchableOpacity 
                  style={styles.removeCaptainBtn}
                  onPress={() => handleAssignCaptainB(activeMatch.captainBId!, activeMatch.captainBName!)}
                >
                  <Text style={styles.removeCaptainBtnText}>{t('matchRoom.changeBtn')}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Hızlı Kadro Paylaşımı & Eksik Oyuncu Çağır Kartı */}
          <TouchableOpacity 
            style={styles.shareRosterCard}
            onPress={handleShareMatch}
            activeOpacity={0.85}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <View style={styles.shareRosterIconBox}>
                <MaterialIcons name="share" size={18} color={theme.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.shareRosterTitle}>
                  {isTwoCaptainsMode
                    ? (activeTeamMissing === 0
                        ? (activeTeam === 'A' ? t('matchRoom.teamAFullTitle') : t('matchRoom.teamBFullTitle'))
                        : (activeTeam === 'A'
                            ? t('matchRoom.teamAMissingTitle', { count: activeTeamMissing })
                            : (!hasCaptainB 
                                ? t('matchRoom.teamBNeedCaptainTitle', { count: activeTeamMissing })
                                : t('matchRoom.teamBMissingTitle', { count: activeTeamMissing }))))
                    : (rosterPayments.length >= totalPlayersCount
                        ? t('matchRoom.rosterCompleteTitle')
                        : t('matchRoom.rosterMissingTitle', { count: totalPlayersCount - rosterPayments.length }))}
                </Text>
                <Text style={styles.shareRosterSub}>
                  {t('matchRoom.shareWhatsAppSub')}
                </Text>
              </View>
            </View>
            <View style={styles.shareRosterBtnBadge}>
              <Text style={styles.shareRosterBtnBadgeText}>{t('matchRoom.shareBtn')}</Text>
            </View>
          </TouchableOpacity>

          {/* Placement Guide Banner when moving bench player */}
          {selectedBenchPlayer && (
            <View style={styles.placementModeBanner}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <Image 
                  source={{ uri: selectedBenchPlayer.player.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100' }} 
                  style={styles.placementAvatar} 
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.placementTitle} numberOfLines={1}>
                    {t('matchRoom.playerSelectedTitle', { name: selectedBenchPlayer.player.name })}
                  </Text>
                  <Text style={styles.placementSub}>
                    {t('matchRoom.placementGuideSub')}
                  </Text>
                </View>
              </View>
              <TouchableOpacity 
                style={styles.placementCancelBtn} 
                onPress={() => setSelectedBenchPlayer(null)}
              >
                <Text style={styles.placementCancelBtnText}>{t('matchRoom.cancelShort')}</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Field Visualization */}
          <View style={styles.fieldWrap}>
            <View style={styles.fieldBox}>
              <View style={styles.pitchLinesArea} pointerEvents="none">
                {/* Outer Pitch Border */}
                <View style={styles.pitchBorder} />
                
                {/* Horizontal Center Line (Orta Saha Çizgisi) */}
                <View style={styles.pitchCenterLine} />
                {/* Center Circle & Center Spot */}
                <View style={styles.pitchCenterCircle} />
                <View style={styles.pitchCenterSpot} />

                {/* Top Penalty Area & Goal (Hücum Sahası) */}
                <View style={styles.pitchPenaltyAreaTop} />
                <View style={styles.pitchGoalAreaTop} />
                <View style={styles.pitchPenaltySpotTop} />
                <View style={styles.pitchGoalTop} />

                {/* Bottom Penalty Area & Goal (Kaleci / Savunma Sahası) */}
                <View style={styles.pitchPenaltyAreaBottom} />
                <View style={styles.pitchGoalAreaBottom} />
                <View style={styles.pitchPenaltySpotBottom} />
                <View style={styles.pitchGoalBottom} />

                {/* 4 Corner Arcs */}
                <View style={styles.pitchCornerTopLeft} />
                <View style={styles.pitchCornerTopRight} />
                <View style={styles.pitchCornerBottomLeft} />
                <View style={styles.pitchCornerBottomRight} />
              </View>

              {/* Secret Tactical Shroud OR Formation Grid */}
              {((activeTeam === 'A' && isTeamAHiddenForMe) || (activeTeam === 'B' && isTeamBHiddenForMe)) ? (
                <View style={styles.hiddenTacticOverlay}>
                  <View style={[styles.hiddenTacticIconCircle, { borderColor: activeTeam === 'A' ? theme.primary : theme.secondary }]}>
                    <MaterialIcons name="security" size={42} color={activeTeam === 'A' ? theme.primary : theme.secondary} />
                  </View>
                  <Text style={styles.hiddenTacticTitle}>{t('matchRoom.hiddenTacticTitle')}</Text>
                  <Text style={styles.hiddenTacticSub}>
                    {t('matchRoom.hiddenTacticSub', {
                      captain: activeTeam === 'A' ? t('matchRoom.teamACaptainLabel') : t('matchRoom.teamBCaptainLabel'),
                    })}
                  </Text>
                  <View style={[styles.hiddenTacticCountBadge, { backgroundColor: activeTeam === 'A' ? `${theme.primary}26` : `${theme.secondary}26` }]}>
                    <Text style={[styles.hiddenTacticCountText, { color: activeTeam === 'A' ? theme.primary : theme.secondary }]}>
                      {t('matchRoom.joinedCountUpper', {
                        count: activeTeam === 'A' ? teamACount : teamBCount,
                        total: modePlayersPerTeam,
                      })}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.formationGrid}>
                  {currentTeamFormation === '3-2-1' ? (
                    <>
                      {/* Forward (1) */}
                      <View style={styles.slotRow}>
                        {renderSlotItem('FORVET', 'Forvet', '9')}
                      </View>

                      {/* Midfield (2) */}
                      <View style={[styles.slotRow, { justifyContent: 'space-around', paddingHorizontal: 48 }]}>
                        {renderSlotItem('OS_SOL', 'Sol OS', '8')}
                        {renderSlotItem('OS_SAG', 'Sağ OS', '7')}
                      </View>

                      {/* Defenders (3) */}
                      <View style={[styles.slotRow, { justifyContent: 'space-between', paddingHorizontal: 20 }]}>
                        {renderSlotItem('DEF_SOL', 'Sol Def', '3')}
                        {renderSlotItem('DEF_STP', 'Stoper', '5')}
                        {renderSlotItem('DEF_SAG', 'Sağ Def', '4')}
                      </View>

                      {/* GK (1) */}
                      <View style={styles.slotRow}>
                        {renderSlotItem('KALECI', 'Kaleci', '1')}
                      </View>
                    </>
                  ) : currentTeamFormation === '2-2-2' ? (
                    <>
                      {/* Forwards (2) */}
                      <View style={[styles.slotRow, { justifyContent: 'space-around', paddingHorizontal: 48 }]}>
                        {renderSlotItem('FORVET_SOL', 'Sol Forvet', '9')}
                        {renderSlotItem('FORVET_SAG', 'Sağ Forvet', '11')}
                      </View>

                      {/* Midfield (2) */}
                      <View style={[styles.slotRow, { justifyContent: 'space-around', paddingHorizontal: 48 }]}>
                        {renderSlotItem('OS_SOL', 'Sol OS', '8')}
                        {renderSlotItem('OS_SAG', 'Sağ OS', '7')}
                      </View>

                      {/* Defenders (2) */}
                      <View style={[styles.slotRow, { justifyContent: 'space-around', paddingHorizontal: 48 }]}>
                        {renderSlotItem('DEF_SOL', 'Sol Def', '3')}
                        {renderSlotItem('DEF_SAG', 'Sağ Def', '4')}
                      </View>

                      {/* GK (1) */}
                      <View style={styles.slotRow}>
                        {renderSlotItem('KALECI', 'Kaleci', '1')}
                      </View>
                    </>
                  ) : currentTeamFormation === '3-1-2' ? (
                    <>
                      {/* Forwards (2) */}
                      <View style={[styles.slotRow, { justifyContent: 'space-around', paddingHorizontal: 48 }]}>
                        {renderSlotItem('FORVET_SOL', 'Sol Forvet', '9')}
                        {renderSlotItem('FORVET_SAG', 'Sağ Forvet', '11')}
                      </View>

                      {/* Midfield (1) */}
                      <View style={styles.slotRow}>
                        {renderSlotItem('OS_ORTA', 'Merkez OS', '10')}
                      </View>

                      {/* Defenders (3) */}
                      <View style={[styles.slotRow, { justifyContent: 'space-between', paddingHorizontal: 20 }]}>
                        {renderSlotItem('DEF_SOL', 'Sol Def', '3')}
                        {renderSlotItem('DEF_STP', 'Stoper', '5')}
                        {renderSlotItem('DEF_SAG', 'Sağ Def', '4')}
                      </View>

                      {/* GK (1) */}
                      <View style={styles.slotRow}>
                        {renderSlotItem('KALECI', 'Kaleci', '1')}
                      </View>
                    </>
                  ) : (
                    /* Default 2-3-1 */
                    <>
                      {/* Forward (1) */}
                      <View style={styles.slotRow}>
                        {renderSlotItem('FORVET', 'Forvet', '9')}
                      </View>
                      
                      {/* Midfielders (3) */}
                      <View style={[styles.slotRow, { justifyContent: 'space-between', paddingHorizontal: 24 }]}>
                        {renderSlotItem('OS_SOL', 'Sol OS', '8')}
                        {renderSlotItem('OS_ORTA', 'Merkez OS', '10')}
                        {renderSlotItem('OS_SAG', 'Sağ OS', '7')}
                      </View>

                      {/* Defenders (2) */}
                      <View style={[styles.slotRow, { justifyContent: 'space-around', paddingHorizontal: 48 }]}>
                        {renderSlotItem('DEF_SOL', 'Sol Def', '3')}
                        {renderSlotItem('DEF_SAG', 'Sağ Def', '4')}
                      </View>

                      {/* GK (1) */}
                      <View style={styles.slotRow}>
                        {renderSlotItem('KALECI', 'Kaleci', '1')}
                      </View>
                    </>
                  )}
                </View>
              )}
            </View>
          </View>

          {/* ⚡ KULLANICININ MEVKİ & AYRILMA / İPTAL AKSİYON KARTI */}
          {(userSlot || isOrganizer || isCaptainA) && (
            <View style={{
              marginHorizontal: 16,
              marginTop: 12,
              marginBottom: 10,
              backgroundColor: theme.surfaceContainer,
              borderWidth: 1,
              borderColor: userSlot ? `${theme.primary}50` : `${theme.primary}40`,
              borderRadius: 16,
              padding: 14,
              gap: 8,
            }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <MaterialIcons 
                    name={userSlot ? "sports-soccer" : "admin-panel-settings"} 
                    size={20} 
                    color={userSlot ? theme.primary : '#ef4444'} 
                  />
                  <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.text }}>
                    {userSlot 
                      ? t('matchRoom.atPosition', {
                          position: translateSlotRole(activeMatch?.slots?.[userSlot]?.position || userSlot.replace(/^[AB]_/, '')),
                        })
                      : t('matchRoom.organizerPanelTitle')}
                  </Text>
                </View>
                {userSlot && (
                  <View style={{ backgroundColor: `${theme.primary}20`, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                    <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 10, color: theme.primary }}>{t('matchRoom.inSquadBadge')}</Text>
                  </View>
                )}
              </View>

              {(userSlot || isOrganizer) && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {userSlot && (
                    <TouchableOpacity
                      style={{
                        flex: 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        height: 42,
                        borderRadius: 10,
                        backgroundColor: 'rgba(239, 68, 68, 0.12)',
                        borderWidth: 1,
                        borderColor: 'rgba(239, 68, 68, 0.3)',
                      }}
                      onPress={() => {
                        const hoursLeft = calculateHoursUntilMatch(matchDateTime);
                        let penalty = 0;
                        if (hoursLeft <= 2) penalty = 15;
                        else if (hoursLeft <= 6) penalty = 8;
                        else if (hoursLeft <= 24) penalty = 3;
                        setSlotActionData({
                          slotKey: userSlot,
                          slotLabel: activeMatch?.slots?.[userSlot]?.position || userSlot.replace(/^[AB]_/, ''),
                          penalty,
                        });
                        setSlotActionModalVisible(true);
                      }}
                      activeOpacity={0.8}
                    >
                      <MaterialIcons name="logout" size={16} color="#ef4444" />
                      <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 12, color: "#ef4444" }}>
                        {t('matchRoom.leaveSlotOrMatchBtn')}
                      </Text>
                    </TouchableOpacity>
                  )}

                  {isOrganizer && (
                    <TouchableOpacity
                      style={{
                        flex: userSlot ? 1 : undefined,
                        width: userSlot ? undefined : '100%',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        height: 42,
                        borderRadius: 10,
                        backgroundColor: 'rgba(239, 68, 68, 0.18)',
                        borderWidth: 1,
                        borderColor: '#ef4444',
                      }}
                      onPress={handleCancelMatch}
                      activeOpacity={0.8}
                    >
                      <MaterialIcons name="delete-forever" size={17} color="#ef4444" />
                      <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 12, color: "#ef4444" }}>
                        {t('matchRoom.cancelMatchFullBtn')}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {(isOrganizer || isCaptainA) && (
                <TouchableOpacity
                  style={[styles.repeatMatchBtn, cloningMatch && { opacity: 0.6 }]}
                  onPress={handleRepeatNextWeek}
                  disabled={cloningMatch}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={t('matchRoom.repeatNextWeekBtn')}
                >
                  {cloningMatch ? (
                    <ActivityIndicator size="small" color={theme.primary} />
                  ) : (
                    <MaterialCommunityIcons name="calendar-sync" size={18} color={theme.primary} />
                  )}
                  <Text style={styles.repeatMatchBtnText}>
                    {cloningMatch ? t('matchRoom.repeatingMatchText') : t('matchRoom.repeatNextWeekBtn')}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* 🪑 YEDEK KULÜBESİ (TEAM BENCH) */}
          {(() => {
            const currentBench = activeTeam === 'A' ? benchA : benchB;
            const teamColor = activeTeam === 'A' ? theme.primary : theme.secondary;
            const isInMyBench = Boolean(currentUid && currentBench.some(p => p.uid === currentUid));
            const isUserInOtherTeam = Boolean(myTeam && myTeam !== activeTeam);

            return (
              <View style={[styles.benchSection, { borderColor: `${teamColor}40` }]}>
                <View style={styles.benchHeader}>
                  <View style={styles.benchHeaderLeft}>
                    <MaterialIcons name="event-seat" size={18} color={teamColor} />
                    <Text style={[styles.benchTitle, { color: teamColor }]}>
                      {t('matchRoom.teamBenchTitle', { team: activeTeam, count: currentBench.length })}
                    </Text>
                  </View>
                  <Text style={styles.benchSubHint}>
                    {canManageActiveTeam 
                      ? t('matchRoom.benchManagerHint')
                      : t('matchRoom.benchViewerHint')}
                  </Text>
                </View>

                {/* Bench Players List */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.benchList}>
                  {currentBench.length === 0 ? (
                    <Text style={styles.emptyBenchText}>{t('matchRoom.emptyBench')}</Text>
                  ) : (
                    currentBench.map((bp) => {
                      const { orderNumber, isSurplus } = getPlayerSquadStatus(bp.uid);
                      const isSelected = selectedBenchPlayer?.player.uid === bp.uid;
                      const isSelf = bp.uid === currentUid;
                      const canManageThisPlayer = canManageActiveTeam || isSelf;

                      return (
                        <View 
                          key={bp.uid} 
                          style={[
                            styles.benchCard,
                            isSurplus && styles.benchCardSurplus,
                            isSelected && [styles.benchCardSelected, { borderColor: teamColor }]
                          ]}
                        >
                          {/* Surplus badge on top if 8th+ player */}
                          {isSurplus ? (
                            <View style={styles.benchSurplusBadge}>
                              <Text style={styles.benchSurplusBadgeText}>{t('matchRoom.surplusOrderBadge', { order: orderNumber })}</Text>
                            </View>
                          ) : (
                            <View style={[styles.benchOrderBadge, { backgroundColor: teamColor }]}>
                              <Text style={[styles.benchOrderBadgeText, { color: activeTeam === 'A' ? theme.onPrimary : theme.onSecondary }]}>#{orderNumber}</Text>
                            </View>
                          )}

                          <TouchableOpacity 
                            style={[styles.benchCardAvatarWrap, isSurplus && { borderColor: '#f59e0b' }]}
                            onPress={() => {
                              setSelectedPlayerForProfile({
                                uid: bp.uid,
                                name: bp.name,
                                avatar: bp.avatar,
                                position: translateSlotRole(bp.position) || t('position.sub'),
                              });
                              setPlayerProfileModalVisible(true);
                            }}
                            activeOpacity={0.8}
                          >
                            <Image 
                              source={{ uri: bp.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100' }} 
                              style={styles.benchCardAvatar} 
                            />
                          </TouchableOpacity>

                          <Text style={styles.benchCardName} numberOfLines={1}>
                            {bp.name} {isSelf ? t('matchRoom.youSuffix') : ''}
                          </Text>

                          {isSurplus && (
                            <Text style={styles.benchCardSurplusNotice}>
                              {t('matchRoom.joinedLater')}
                            </Text>
                          )}

                          {/* Action button: Sahaya Al / Seçildi */}
                          {canManageThisPlayer && (
                            <TouchableOpacity
                              style={[
                                styles.benchCardBtn,
                                isSelected ? [styles.benchCardBtnSelected, { backgroundColor: teamColor }] : { borderColor: teamColor }
                              ]}
                              onPress={() => {
                                if (isSelected) {
                                  setSelectedBenchPlayer(null);
                                } else {
                                  setSelectedBenchPlayer({ team: activeTeam, player: bp });
                                }
                              }}
                              activeOpacity={0.8}
                            >
                              <Text style={[styles.benchCardBtnText, isSelected ? { color: activeTeam === 'A' ? theme.onPrimary : theme.onSecondary } : { color: teamColor }]}>
                                {isSelected ? t('matchRoom.selectedBadge') : t('matchRoom.putOnPitchBtn')}
                              </Text>
                            </TouchableOpacity>
                          )}

                          {/* Remove button */}
                          {canManageThisPlayer && (
                            <TouchableOpacity
                              style={styles.benchCardRemoveBtn}
                              onPress={() => handleLeaveBench(bp.uid, bp.name)}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            >
                              <MaterialIcons name="close" size={12} color={theme.textMuted} />
                            </TouchableOpacity>
                          )}
                        </View>
                      );
                    })
                  )}
                </ScrollView>

                {/* User actions on Bench */}
                {(() => {
                  if (isUserInOtherTeam) {
                    return (
                      <View style={styles.benchTeamLockedNotice}>
                        <MaterialIcons name="lock" size={16} color={theme.textMuted} />
                        <Text style={styles.benchTeamLockedNoticeText}>
                          {t('matchRoom.benchLockedNotice', { team: myTeam })}
                        </Text>
                      </View>
                    );
                  }

                  if (isInMyBench) {
                    return (
                      <TouchableOpacity
                        style={styles.leaveBenchBtn}
                        onPress={() => {
                          const me = currentBench.find(p => p.uid === currentUid);
                          if (me) handleLeaveBench(me.uid, me.name);
                        }}
                      >
                        <MaterialIcons name="logout" size={15} color={theme.error} />
                        <Text style={styles.leaveBenchBtnText}>{t('matchRoom.leaveBenchBtn')}</Text>
                      </TouchableOpacity>
                    );
                  }

                  if (!myTeam && !userSlot) {
                    return (
                      <TouchableOpacity
                        style={[styles.joinBenchBtn, { backgroundColor: teamColor }]}
                        onPress={handleJoinActiveTeamBench}
                      >
                        <MaterialIcons name="group-add" size={16} color={activeTeam === 'A' ? theme.onPrimary : theme.onSecondary} />
                        <Text style={[styles.joinBenchBtnText, { color: activeTeam === 'A' ? theme.onPrimary : theme.onSecondary }]}>
                          {t('matchRoom.joinBenchBtn', { team: activeTeam })}
                        </Text>
                      </TouchableOpacity>
                    );
                  }

                  return null;
                })()}
              </View>
            );
          })()}

          {/* Match Settings & Conditions */}
          {(isOrganizer || isCaptainB) && (
            <View style={styles.termsBox}>
              {isTwoCaptainsMode ? (
                <>
                  <Text style={styles.termsBoxTitle}>{t('matchRoom.joinTermsTeamTitle')}</Text>
                  
                  {/* A Takımı Şartları — Organizatör/Captain A yönetir */}
                  {canManageTeamA && (
                    <>
                      <Text style={[styles.paymentLabel, { marginBottom: 8 }]}>{t('matchRoom.teamAJoinTermsLabel')}</Text>
                      <View style={styles.termsList}>
                        {joinTermsLabels.map((term, idx) => (
                          <TouchableOpacity key={idx} style={styles.termRow} onPress={() => setTeamAJoinTerms(idx)}>
                            <View style={[styles.radioOutline, teamAJoinTerms === idx && styles.radioActive]}>
                              {teamAJoinTerms === idx && <View style={styles.radioInner} />}
                            </View>
                            <Text style={[styles.termText, teamAJoinTerms === idx && { color: theme.text }]}>{term}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      <TouchableOpacity style={styles.confirmBtn} onPress={() => handleConfirmTeamTerms('A')}>
                        <Text style={styles.confirmBtnText}>{t('matchRoom.saveTeamATerms')}</Text>
                      </TouchableOpacity>
                    </>
                  )}

                  {/* B Takımı Şartları — Captain B yönetir (veya Organizatör kaptan atanmadan önce) */}
                  {canManageTeamB && (
                    <>
                      <Text style={[styles.paymentLabel, { marginTop: canManageTeamA ? 20 : 0, marginBottom: 8 }]}>{t('matchRoom.teamBJoinTermsLabel')}</Text>
                      <View style={styles.termsList}>
                        {joinTermsLabels.map((term, idx) => (
                          <TouchableOpacity key={idx} style={styles.termRow} onPress={() => setTeamBJoinTerms(idx)}>
                            <View style={[styles.radioOutline, teamBJoinTerms === idx && { borderColor: theme.secondary }]}>
                              {teamBJoinTerms === idx && <View style={[styles.radioInner, { backgroundColor: theme.secondary }]} />}
                            </View>
                            <Text style={[styles.termText, teamBJoinTerms === idx && { color: theme.text }]}>{term}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      <TouchableOpacity style={[styles.confirmBtn, { borderColor: `${theme.secondary}4D` }]} onPress={() => handleConfirmTeamTerms('B')}>
                        <Text style={[styles.confirmBtnText, { color: theme.secondary }]}>{t('matchRoom.saveTeamBTerms')}</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </>
              ) : (
                <>
                  <Text style={styles.termsBoxTitle}>{t('matchRoom.joinTermsSingleTitle')}</Text>
                  <View style={styles.termsList}>
                    {joinTermsLabels.map((term, idx) => (
                      <TouchableOpacity key={idx} style={styles.termRow} onPress={() => setJoinTerms(idx)}>
                        <View style={[styles.radioOutline, joinTerms === idx && styles.radioActive]}>
                          {joinTerms === idx && <View style={styles.radioInner} />}
                        </View>
                        <Text style={[styles.termText, joinTerms === idx && { color: theme.text }]}>{term}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirmTerms}>
                    <Text style={styles.confirmBtnText}>{t('matchRoom.saveTermsBtn')}</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}
        </View>

        {/* 💳 KAPTAN & OYUNCU HALISAHAYA ÜCRET ÖDEME TAKİBİ MODULE */}
        <View style={styles.sectionContainer}>
          <TouchableOpacity 
            style={styles.paymentAccordionHeader}
            onPress={() => setShowPaymentDetails(!showPaymentDetails)}
            activeOpacity={0.8}
          >
            <View style={[styles.sectionHeaderLeft, { flex: 1, marginRight: 8 }]}>
              <MaterialIcons name="account-balance-wallet" size={20} color={theme.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle} numberOfLines={1}>{t('matchRoom.paymentSectionTitle')}</Text>
                <Text style={styles.paymentSubTitle} numberOfLines={1}>
                  {t('matchRoom.paymentSectionSub', {
                    perPlayer: formatLocaleNumber(perPlayerFee),
                    total: formatLocaleNumber(totalMatchFee),
                  })}
                </Text>
              </View>
            </View>
            <MaterialIcons name={showPaymentDetails ? "expand-less" : "expand-more"} size={24} color={theme.primary} />
          </TouchableOpacity>

          {showPaymentDetails && (
            <View style={styles.paymentBody}>
              {/* Kaleci Ücret Muafiyeti Toggle - Compact & Editable */}
              <View style={styles.gkFreeCompactRow}>
                <View style={styles.gkFreeLeft}>
                  <MaterialIcons name="sports-handball" size={18} color={theme.primary} />
                  <View>
                    <Text style={styles.gkFreeCompactTitle}>{t('matchRoom.gkFreeTitle')}</Text>
                    <Text style={styles.gkFreeCompactSub}>
                      {isGkFree 
                        ? t('matchRoom.gkFreeSubExempt', { fee: formatLocaleNumber(perPlayerFee), count: activePayersCount })
                        : t('matchRoom.gkFreeSubEqual', { fee: formatLocaleNumber(perPlayerFee), count: totalPlayersCount })}
                    </Text>
                  </View>
                </View>
                {isOrganizer ? (
                  <Switch
                    value={isGkFree}
                    onValueChange={async (val) => {
                      setIsGkFree(val);
                      if (activeMatchId) {
                        try {
                          await dbService.updateMatchGkFree(activeMatchId, val);
                          const nextFee = val
                            ? formatLocaleNumber(Math.round(totalMatchFee / Math.max(1, totalPlayersCount - 2)))
                            : formatLocaleNumber(Math.round(totalMatchFee / totalPlayersCount));
                          await dbService.sendMessage(`match_${activeMatchId}`, {
                            senderId: user?.uid || 'anon',
                            senderName: t('common.organizer'),
                            text: val 
                              ? t('matchRoom.sys.gkFreeEnabled', { fee: nextFee })
                              : t('matchRoom.sys.gkFreeDisabled', { fee: nextFee }),
                            i18nKey: val ? 'matchRoom.sys.gkFreeEnabled' : 'matchRoom.sys.gkFreeDisabled',
                            i18nParams: { fee: nextFee },
                          });
                        } catch {
                          console.error('Kaleci muafiyet güncelleme hatası');
                        }
                      }
                    }}
                    trackColor={{ false: theme.surfaceContainerHighest, true: theme.primary }}
                    thumbColor={isGkFree ? theme.text : theme.textMuted}
                  />
                ) : (
                  <View style={[styles.miniGkBadge, { backgroundColor: isGkFree ? `${theme.primary}26` : theme.surfaceContainerHighest }]}>
                    <Text style={[styles.miniGkBadgeText, { color: isGkFree ? theme.primary : theme.textMuted }]}>
                      {isGkFree ? t('matchRoom.freeBadge') : t('matchRoom.standardBadge')}
                    </Text>
                  </View>
                )}
              </View>

              {/* Kale Dönmeli Toggle */}
              <View style={styles.gkFreeCompactRow}>
                <View style={styles.gkFreeLeft}>
                  <Text style={{ fontSize: 16 }}>🔄</Text>
                  <View>
                    <Text style={styles.gkFreeCompactTitle}>{t('matchRoom.rotatingGkTitle')}</Text>
                    <Text style={styles.gkFreeCompactSub}>
                      {isRotatingGk
                        ? t('matchRoom.rotatingGkSubOn')
                        : t('matchRoom.rotatingGkSubOff')}
                    </Text>
                  </View>
                </View>
                {isOrganizer ? (
                  <Switch
                    value={isRotatingGk}
                    onValueChange={async (val) => {
                      if (val) {
                        appAlert.confirm(
                          t('matchRoom.rotatingGkTitle'),
                          t('matchRoom.rotatingGkConfirmMsg'),
                          async () => {
                            setIsRotatingGk(true);
                            if (activeMatchId) {
                              try {
                                await dbService.updateMatchRotatingGk(activeMatchId, true);
                                const equalFee = formatLocaleNumber(Math.round(totalMatchFee / totalPlayersCount));
                                await dbService.sendMessage(`match_${activeMatchId}`, {
                                  senderId: user?.uid || 'anon',
                                  senderName: t('common.organizer'),
                                  text: t('matchRoom.sys.rotatingGkEnabled', { fee: equalFee }),
                                  i18nKey: 'matchRoom.sys.rotatingGkEnabled',
                                  i18nParams: { fee: equalFee },
                                  type: 'system',
                                });
                              } catch {
                                setIsRotatingGk(false);
                                console.error('Kale dönmeli açma hatası');
                              }
                            }
                          },
                          { confirmText: t('matchRoom.yesEnableBtn'), cancelText: t('matchRoom.cancelShort') }
                        );
                      } else {
                        setIsRotatingGk(false);
                        if (activeMatchId) {
                          try {
                            await dbService.updateMatchRotatingGk(activeMatchId, false);
                            await dbService.sendMessage(`match_${activeMatchId}`, {
                              senderId: user?.uid || 'anon',
                              senderName: t('common.organizer'),
                              text: t('matchRoom.sys.rotatingGkDisabled'),
                              i18nKey: 'matchRoom.sys.rotatingGkDisabled',
                              type: 'system',
                            });
                          } catch {
                            setIsRotatingGk(true);
                            console.error('Kale dönmeli kapatma hatası');
                          }
                        }
                      }
                    }}
                    trackColor={{ false: theme.surfaceContainerHighest, true: '#f59e0b' }}
                    thumbColor={isRotatingGk ? '#fff' : theme.textMuted}
                  />
                ) : (
                  <View style={[styles.miniGkBadge, { backgroundColor: isRotatingGk ? '#f59e0b26' : theme.surfaceContainerHighest }]}>
                    <Text style={[styles.miniGkBadgeText, { color: isRotatingGk ? '#f59e0b' : theme.textMuted }]}>
                      {isRotatingGk ? t('matchRoom.rotatingBadge') : t('matchRoom.fixedBadge')}
                    </Text>
                  </View>
                )}
              </View>

              {/* 1. KAPTAN IBAN BİLGİSİ & KOPYALAMA KARTI */}
              <Text style={[styles.paymentLabel, { marginTop: 14 }]}>{t('matchRoom.ibanSectionTitle')}</Text>
              <View style={styles.ibanCardWrap}>
                <View style={styles.ibanCardHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <MaterialIcons name="account-balance" size={18} color={theme.primary} />
                    <Text style={styles.ibanBankTitle}>
                      {activeMatch?.organizerBankName || t('matchRoom.defaultBankTitle')}
                    </Text>
                  </View>
                  {isOrganizer ? (
                    <TouchableOpacity 
                      style={styles.editIbanPill} 
                      onPress={() => setCaptainIbanModalVisible(true)}
                    >
                      <MaterialIcons name="edit" size={12} color={theme.primary} />
                      <Text style={styles.editIbanPillText}>{t('matchRoom.editIbanBtn')}</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {activeMatch?.organizerIban ? (
                  <View style={styles.ibanCardBody}>
                    <Text style={styles.ibanHolderName}>
                      {t('matchRoom.recipientLabel')} <Text style={{ color: theme.text, fontFamily: Fonts.headlineBold }}>{activeMatch?.organizerIbanName || activeMatch?.organizer || t('common.captain')}</Text>
                    </Text>
                    <View style={styles.ibanCopyRow}>
                      <Text style={styles.ibanNumberText} numberOfLines={1} ellipsizeMode="middle">
                        {activeMatch.organizerIban}
                      </Text>
                      <TouchableOpacity 
                        style={styles.copyIbanBtn} 
                        onPress={async () => {
                          await Clipboard.setStringAsync(activeMatch.organizerIban!);
                          appAlert.alert(t('matchRoom.ibanCopiedTitle'), t('matchRoom.ibanCopiedMsg'));
                        }}
                      >
                        <MaterialIcons name="content-copy" size={14} color={theme.onPrimary} />
                        <Text style={styles.copyIbanBtnText}>{t('matchRoom.copyBtn')}</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.ibanFastHint}>
                      {t('matchRoom.ibanFastHint')}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.noIbanBox}>
                    <MaterialIcons name="info-outline" size={18} color={theme.textMuted} />
                    <Text style={styles.noIbanText}>
                      {isOrganizer 
                        ? t('matchRoom.noIbanOrganizer')
                        : t('matchRoom.noIbanPlayer')}
                    </Text>
                    {isOrganizer && (
                      <TouchableOpacity 
                        style={styles.addIbanBtn} 
                        onPress={() => setCaptainIbanModalVisible(true)}
                      >
                        <MaterialIcons name="add" size={14} color={theme.onPrimary} />
                        <Text style={styles.addIbanBtnText}>{t('matchRoom.addIbanBtn')}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>

              {/* 2. KASA & MUHASEBE DURUMU (ACCOUNTING BAR) — sadece organizatör & kaptanlar */}
              {(isOrganizer || isCaptainB) && (
                <>
                  <Text style={[styles.paymentLabel, { marginTop: 18 }]}>{t('matchRoom.accountingSectionTitle')}</Text>
                  <View style={styles.accountingCard}>
                    <View style={styles.accountingStatsRow}>
                      <View style={styles.accountingCol}>
                        <View style={styles.accColLabelContainer}>
                          <Text style={[styles.accColLabel, { color: theme.primary }]} numberOfLines={1}>{t('matchRoom.statusPaidUpper')}</Text>
                        </View>
                        <Text style={[styles.accColVal, { color: theme.primary }]}>₺{formatLocaleNumber(collectedPaidAmount)}</Text>
                      </View>
                      <View style={styles.accountingDivider} />
                      <View style={styles.accountingCol}>
                        <View style={styles.accColLabelContainer}>
                          <Text style={[styles.accColLabel, { color: '#6e9bff' }]} numberOfLines={1}>{t('matchRoom.statusCashUpper')}</Text>
                        </View>
                        <Text style={[styles.accColVal, { color: '#6e9bff' }]}>₺{formatLocaleNumber(collectedCashAmount)}</Text>
                      </View>
                      <View style={styles.accountingDivider} />
                      <View style={styles.accountingCol}>
                        <View style={styles.accColLabelContainer}>
                          <Text style={[styles.accColLabel, { color: '#ffb703' }]} numberOfLines={1}>{t('matchRoom.statusPendingUpper')}</Text>
                        </View>
                        <Text style={[styles.accColVal, { color: '#ffb703' }]}>₺{formatLocaleNumber(pendingApprovalAmount)}</Text>
                      </View>
                      <View style={styles.accountingDivider} />
                      <View style={styles.accountingCol}>
                        <View style={styles.accColLabelContainer}>
                          <Text style={[styles.accColLabel, { color: theme.error }]} numberOfLines={1}>{t('matchRoom.statusRemainingUpper')}</Text>
                        </View>
                        <Text style={[styles.accColVal, { color: theme.error }]}>₺{formatLocaleNumber(unpaidAmount)}</Text>
                      </View>
                    </View>

                    {/* Multi-segment Progress Bar */}
                    <View style={styles.multiProgressWrap}>
                      <View style={[styles.multiProgressPaid, { flex: Math.max(0.001, collectedPaidAmount) }]} />
                      <View style={[styles.multiProgressCash, { flex: Math.max(0.001, collectedCashAmount) }]} />
                      <View style={[styles.multiProgressPending, { flex: Math.max(0.001, pendingApprovalAmount) }]} />
                      <View style={[styles.multiProgressUnpaid, { flex: Math.max(0.001, unpaidAmount) }]} />
                    </View>
                    <View style={styles.progressSubInfo}>
                      <Text style={styles.progressSubText}>
                        {t('matchRoom.accountingTotalSub', {
                          total: formatLocaleNumber(totalMatchFee),
                          perPlayer: formatLocaleNumber(perPlayerFee),
                        })}
                      </Text>
                      <Text style={[styles.progressSubText, { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                        {t('matchRoom.securedPercent', {
                          percent: totalMatchFee > 0 ? Math.min(100, Math.round(((collectedPaidAmount + collectedCashAmount) / totalMatchFee) * 100)) : 0,
                        })}
                      </Text>
                    </View>

                    {/* İki Takımlı Maç İse: A Takımı vs B Takımı Kasa Kırılımı */}
                    {isTwoCaptainsMode && (
                      <View style={styles.teamAccountingRow}>
                        <View style={styles.teamAccBox}>
                          <Text style={styles.teamAccTitle}>{t('matchRoom.teamAAccountingTitle')}</Text>
                          <Text style={[styles.teamAccFee, { color: theme.primary }]}>₺{formatLocaleNumber(teamAPaid)} / ₺{formatLocaleNumber(teamATotal)}</Text>
                          <Text style={styles.teamAccStatus}>
                            {t('matchRoom.collectedPercent', {
                              percent: teamATotal > 0 ? Math.min(100, Math.round((teamAPaid / teamATotal) * 100)) : 0,
                            })}
                          </Text>
                        </View>
                        <View style={styles.teamAccDivider} />
                        <View style={styles.teamAccBox}>
                          <Text style={styles.teamAccTitle}>
                            {t('matchRoom.teamBAccountingTitle', {
                              captain: activeMatch?.captainBName ? `(${activeMatch.captainBName})` : '',
                            }).trim()}
                          </Text>
                          <Text style={[styles.teamAccFee, { color: theme.secondary }]}>₺{formatLocaleNumber(teamBPaid)} / ₺{formatLocaleNumber(teamBTotal)}</Text>
                          <Text style={styles.teamAccStatus}>
                            {t('matchRoom.collectedPercent', {
                              percent: teamBTotal > 0 ? Math.min(100, Math.round((teamBPaid / teamBTotal) * 100)) : 0,
                            })}
                          </Text>
                        </View>
                      </View>
                    )}

                    {/* B Takımı Kaptanı Bildirim / Yönetim Kartı */}
                    {isCaptainB && !isOrganizer && (
                      <View style={styles.captainBActionCard}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <MaterialIcons name="military-tech" size={20} color={theme.secondary} />
                          <Text style={styles.captainBActionTitle}>{t('matchRoom.captainBManageTitle')}</Text>
                        </View>
                        <Text style={styles.captainBActionDesc}>
                          {t('matchRoom.captainBManageDesc', { amount: formatLocaleNumber(teamBTotal) })}
                        </Text>
                      </View>
                    )}
                  </View>
                </>
              )}

              {/* OYUNCU KENDİ ÖDEME AKSİYONU (Eğer mevkisi veya yedek kaydı varsa ve henüz ödememişse) */}
              {(() => {
                if (!effectiveUserSlotKey) return null;
                const myP = rosterPayments.find(p => p.slotKey === effectiveUserSlotKey);
                if (!myP) return null;
                if (myP.isGk && isGkFree && !isRotatingGk) {
                  return (
                    <View style={styles.myPayNoticeCard}>
                      <MaterialIcons name="sports-handball" size={20} color={theme.secondary} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.myPayNoticeTitle, { color: theme.secondary }]}>{t('matchRoom.myPayGkExemptTitle')}</Text>
                        <Text style={styles.myPayNoticeSub}>{t('matchRoom.myPayGkExemptSub')}</Text>
                      </View>
                    </View>
                  );
                }
                if (myP.paymentStatus === 'paid') {
                  return (
                    <View style={[styles.myPayNoticeCard, { borderColor: theme.primary }]}>
                      <MaterialIcons name="check-circle" size={20} color={theme.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.myPayNoticeTitle, { color: theme.primary }]}>{t('matchRoom.myPayPaidTitle', { amount: formatLocaleNumber(myP.amount) })}</Text>
                        <Text style={styles.myPayNoticeSub}>{t('matchRoom.myPayPaidSub')}</Text>
                      </View>
                    </View>
                  );
                }
                if (myP.paymentStatus === 'pending_approval') {
                  return (
                    <View style={[styles.myPayNoticeCard, { borderColor: '#ffb703' }]}>
                      <MaterialIcons name="hourglass-top" size={20} color="#ffb703" />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.myPayNoticeTitle, { color: '#ffb703' }]}>{t('matchRoom.myPayPendingTitle')}</Text>
                        <Text style={styles.myPayNoticeSub}>{t('matchRoom.myPayPendingSub')}</Text>
                      </View>
                      <TouchableOpacity style={styles.myPayNoticeAction} onPress={() => setDirectPayVisible(true)}>
                        <Text style={styles.myPayNoticeActionText}>{t('matchRoom.changeBtn')}</Text>
                      </TouchableOpacity>
                    </View>
                  );
                }
                if (myP.paymentStatus === 'cash_on_pitch') {
                  return (
                    <View style={[styles.myPayNoticeCard, { borderColor: '#6e9bff' }]}>
                      <MaterialIcons name="payments" size={20} color="#6e9bff" />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.myPayNoticeTitle, { color: '#6e9bff' }]}>{t('matchRoom.myPayCashTitle', { amount: formatLocaleNumber(myP.amount) })}</Text>
                        <Text style={styles.myPayNoticeSub}>{t('matchRoom.myPayCashSub')}</Text>
                      </View>
                      <TouchableOpacity style={styles.myPayNoticeAction} onPress={() => setDirectPayVisible(true)}>
                        <Text style={styles.myPayNoticeActionText}>{t('matchRoom.changeBtn')}</Text>
                      </TouchableOpacity>
                    </View>
                  );
                }
                return (
                  <View style={[styles.myPayNoticeCard, { borderColor: theme.error }]}>
                    <MaterialIcons name="announcement" size={22} color={theme.error} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.myPayNoticeTitle, { color: theme.error }]}>{t('matchRoom.myPayUnpaidTitle', { amount: formatLocaleNumber(perPlayerFee) })}</Text>
                      <Text style={styles.myPayNoticeSub}>{t('matchRoom.myPayUnpaidSub')}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TouchableOpacity style={styles.payNowBtn} onPress={() => setDirectPayVisible(true)}>
                        <Text style={styles.payNowBtnText}>{t('matchRoom.ibanCashBtn')}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })()}

              {/* 3. TÜM OYUNCULARIN ÖDEME LİSTESİ & KAPTAN YÖNETİMİ */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 8 }}>
                <Text style={styles.paymentLabel}>{t('matchRoom.rosterPayListTitle')}</Text>
                {isOrganizer && (
                  <Text style={styles.captainHintText}>{t('matchRoom.tapToChangeHint')}</Text>
                )}
              </View>

              <View style={styles.paymentPlayerList}>
                {rosterPayments.length === 0 ? (
                  <View style={{ paddingVertical: 14, alignItems: 'center' }}>
                    <Text style={{ fontFamily: Fonts.body, fontSize: 12, color: theme.textMuted }}>
                      {t('matchRoom.noPlayersInRoster')}
                    </Text>
                  </View>
                ) : (
                  rosterPayments.map((player) => {
                    const isMe = player.uid === user?.uid;
                    const isPlayerOrg = player.uid && (player.uid === activeMatch?.organizerId || player.uid === activeMatch?.captainAId || (player.slotKey === 'A_FORVET_1' && player.uid === activeMatch?.organizerId));
                    const isPlayerCapB = player.uid && activeMatch?.captainBId && player.uid === activeMatch.captainBId;

                    let badgeBg = `${theme.error}22`;
                    let badgeBorder = theme.error;
                    let badgeText = t('matchRoom.badgeUnpaid');
                    let badgeIcon: any = 'cancel';
                    let badgeTextColor = theme.error;

                    if (player.paymentStatus === 'exempt') {
                      badgeBg = `${theme.secondary}22`;
                      badgeBorder = theme.secondary;
                      badgeText = t('matchRoom.badgeExempt');
                      badgeIcon = 'sports-handball';
                      badgeTextColor = theme.secondary;
                    } else if (player.paymentStatus === 'paid') {
                      badgeBg = `${theme.primary}22`;
                      badgeBorder = theme.primary;
                      badgeText = t('matchRoom.badgePaid');
                      badgeIcon = 'check-circle';
                      badgeTextColor = theme.primary;
                    } else if (player.paymentStatus === 'pending_approval') {
                      badgeBg = '#ffb70326';
                      badgeBorder = '#ffb703';
                      badgeText = t('matchRoom.badgePending');
                      badgeIcon = 'hourglass-top';
                      badgeTextColor = '#ffb703';
                    } else if (player.paymentStatus === 'cash_on_pitch') {
                      badgeBg = '#6e9bff26';
                      badgeBorder = '#6e9bff';
                      badgeText = t('matchRoom.badgeCashOnPitch');
                      badgeIcon = 'payments';
                      badgeTextColor = '#6e9bff';
                    }

                    const canManageThisPlayer = isOrganizer || (isCaptainB && player.slotKey.startsWith('B_'));

                    return (
                      <TouchableOpacity
                        key={player.slotKey}
                        style={[styles.playerPayCard, isMe && { borderColor: `${theme.primary}4D`, borderWidth: 1 }]}
                        onPress={() => {
                          if (canManageThisPlayer) {
                            handleCaptainTogglePayment(player.slotKey, player.name, player.paymentStatus, player.uid);
                          } else if (isMe && player.paymentStatus !== 'paid' && player.paymentStatus !== 'exempt') {
                            setDirectPayVisible(true);
                          }
                        }}
                        activeOpacity={canManageThisPlayer || (isMe && player.paymentStatus !== 'paid') ? 0.7 : 1}
                      >
                        <Image source={{ uri: player.avatar }} style={styles.playerPayAvatar} />
                        <View style={styles.playerPayInfo}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={styles.playerPayName} numberOfLines={1}>
                              {player.name} {isMe ? t('matchRoom.youSuffix') : ''}
                            </Text>
                            {isPlayerOrg && (
                              <View style={styles.organizerBadge}>
                                <Text style={styles.organizerBadgeText}>{t('matchRoom.organizerBadge')}</Text>
                              </View>
                            )}
                            {isPlayerCapB && (
                              <View style={styles.captainBBadge}>
                                <Text style={styles.captainBBadgeText}>{t('matchRoom.captainBBadge')}</Text>
                              </View>
                            )}
                          </View>
                          <View style={styles.playerPaySubRow}>
                            <Text style={styles.playerPayRole}>{translateSlotRole(player.role)}</Text>
                            <Text style={{ fontFamily: Fonts.label, fontSize: 10, color: theme.textMuted }}>•</Text>
                            <Text style={[styles.playerPayAmountText, player.paymentStatus === 'exempt' && { color: theme.secondary }]}>
                              {player.paymentStatus === 'exempt' ? t('matchRoom.freeCurrency') : `₺${formatLocaleNumber(player.amount)}`}
                            </Text>
                          </View>
                        </View>

                        <View style={[styles.payStatusBtn, { backgroundColor: badgeBg, borderColor: badgeBorder }]}>
                          <MaterialIcons name={badgeIcon} size={14} color={badgeTextColor} />
                          <Text style={[styles.payStatusBtnText, { color: badgeTextColor }]}>
                            {badgeText}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>

            </View>
          )}
        </View>

        {/* Players List */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderLeft}>
              <View style={[styles.sectionHeaderBar, { backgroundColor: theme.secondary }]} />
              <Text style={styles.sectionTitle}>{t('matchRoom.currentPlayersTitle')}</Text>
            </View>
          </View>
          
          <View style={styles.playersList}>
            {rosterPayments.length === 0 ? (
              <View style={{ paddingVertical: 16, alignItems: 'center' }}>
                <Text style={{ fontFamily: Fonts.body, fontSize: 13, color: theme.textMuted, textAlign: 'center' }}>
                  {t('matchRoom.noPlayersYetDesc')}
                </Text>
              </View>
            ) : (
              rosterPayments.map((player) => {
                const isCurrent = player.uid === user?.uid;
                const isPlayerOrg = player.uid && (player.uid === activeMatch?.organizerId || player.uid === activeMatch?.captainAId || (player.slotKey === 'A_FORVET_1' && player.uid === activeMatch?.organizerId));
                const isPlayerCapB = player.uid && activeMatch?.captainBId && player.uid === activeMatch.captainBId;
                return (
                  <View key={player.slotKey} style={[styles.playerItem, { borderLeftColor: isCurrent ? theme.primary : 'transparent' }]}>
                    <View style={[styles.playerItemLeft, { flex: 1, marginRight: 8 }]}>
                      <Image source={{ uri: player.avatar || user?.avatar }} style={styles.playerAvatar} />
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={styles.playerName} numberOfLines={1}>{player.name} {isCurrent ? t('matchRoom.youSuffix') : ''}</Text>
                          {isPlayerOrg && (
                            <View style={styles.organizerBadge}>
                              <Text style={styles.organizerBadgeText}>{t('matchRoom.organizerBadge')}</Text>
                            </View>
                          )}
                          {isPlayerCapB && (
                            <View style={styles.captainBBadge}>
                              <Text style={styles.captainBBadgeText}>{t('matchRoom.captainBBadge')}</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.playerRole}>{translateSlotRole(player.role)}</Text>
                      </View>
                    </View>
                    {isCurrent ? (
                      <TouchableOpacity 
                        onPress={() => {
                          if (player.slotKey.startsWith('BENCH_') && player.uid) {
                            handleLeaveBench(player.uid, player.name);
                          } else if (userSlot) {
                            handleSelectSlot(userSlot, player.role);
                          }
                        }}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <MaterialIcons name="logout" size={20} color={theme.error} />
                      </TouchableOpacity>
                    ) : (
                      <MaterialIcons name="verified" size={18} color={theme.primary} />
                    )}
                  </View>
                );
              })
            )}
            
            <View style={styles.playerCountFooter}>
              <Text style={styles.playerCountText}>{t('matchRoom.playersJoinedFooter', { count: rosterPayments.length, total: totalPlayersCount })}</Text>
            </View>
          </View>
        </View>

        {/* Dual Channel Match & Team Chat */}
        <View style={styles.sectionContainer}>
          {/* Chat Channel Selector Tabs (Left: Takım Sohbeti, Right: Genel Sohbet) */}
          <View style={styles.chatTabsHeader}>
            <TouchableOpacity
              style={[styles.chatTabBtn, chatChannel === 'team' && styles.chatTabBtnActiveTeam]}
              onPress={() => setChatChannel('team')}
              activeOpacity={0.8}
            >
              <MaterialIcons name="shield" size={16} color={chatChannel === 'team' ? theme.secondary : theme.textMuted} />
              <Text style={[styles.chatTabText, chatChannel === 'team' && { color: theme.secondary, fontFamily: Fonts.headlineBold }]}>
                {myTeam ? t('matchRoom.teamChatTab', { team: myTeam, count: modePlayersPerTeam }) : t('matchRoom.teamChatTabDefault')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.chatTabBtn, chatChannel === 'general' && styles.chatTabBtnActiveGeneral]}
              onPress={() => setChatChannel('general')}
              activeOpacity={0.8}
            >
              <MaterialIcons name="public" size={16} color={chatChannel === 'general' ? theme.primary : theme.textMuted} />
              <Text style={[styles.chatTabText, chatChannel === 'general' && { color: theme.primary, fontFamily: Fonts.headlineBold }]}>
                {t('matchRoom.generalChatTab', { count: totalPlayersCount })}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Subheader hint */}
          <View style={styles.chatChannelHintBar}>
            <MaterialIcons 
              name={chatChannel === 'general' ? "public" : "security"} 
              size={13} 
              color={chatChannel === 'general' ? theme.primary : theme.secondary} 
            />
            <Text style={styles.chatChannelHintText}>
              {chatChannel === 'general' 
                ? t('matchRoom.generalChatHint')
                : (myTeam 
                    ? t('matchRoom.teamChatHint', { team: myTeam })
                    : t('matchRoom.teamChatLockedHint'))}
            </Text>
          </View>

          <View style={styles.chatBox}>
            {chatChannel === 'team' && !myTeam ? (
              <View style={styles.teamChatLockedBox}>
                <MaterialIcons name="lock" size={32} color={theme.textMuted} />
                <Text style={styles.teamChatLockedTitle}>{t('matchRoom.teamChatLockedTitle')}</Text>
                <Text style={styles.teamChatLockedSub}>
                  {t('matchRoom.teamChatLockedDesc')}
                </Text>
              </View>
            ) : (
              <>
                <ScrollView style={styles.chatList} nestedScrollEnabled showsVerticalScrollIndicator={false}>
                  {(chatChannel === 'team' ? teamChatMessages : chatMessages).length === 0 ? (
                    <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                      <Text style={{ fontFamily: Fonts.body, fontSize: 12, color: theme.textMuted }}>
                        {chatChannel === 'team' 
                          ? t('matchRoom.teamChatEmpty', { team: myTeam })
                          : t('matchRoom.generalChatEmpty')}
                      </Text>
                    </View>
                  ) : (
                    (chatChannel === 'team' ? teamChatMessages : chatMessages).map((msg) => (
                      <View key={msg.id} style={[msg.isSelf ? styles.chatMsgSelf : styles.chatMsgOther, { marginBottom: 12 }]}>
                        <Text style={[styles.chatName, { color: msg.color, textAlign: msg.isSelf ? 'right' : 'left' }]}>
                          {msg.senderId === 'system' ? t('common.system') : msg.name}
                        </Text>
                        <View style={msg.isSelf ? styles.chatBubbleSelf : styles.chatBubbleOther}>
                          <Text style={styles.chatText}>
                            {msg.i18nKey ? translateDynamic(msg.i18nKey, msg.i18nParams, msg.text) : msg.text}
                          </Text>
                        </View>
                      </View>
                    ))
                  )}
                </ScrollView>

                <View style={styles.chatInputWrap}>
                  <TextInput 
                    style={styles.chatInput}
                    placeholder={chatChannel === 'team' ? t('matchRoom.teamChatPlaceholder', { team: myTeam }) : t('matchRoom.generalChatPlaceholder')}
                    placeholderTextColor={theme.textMuted}
                    value={chatInput}
                    onChangeText={setChatInput}
                    onSubmitEditing={handleSendChat}
                  />
                  <TouchableOpacity 
                    style={[styles.chatSendBtn, chatChannel === 'team' && { backgroundColor: theme.secondary }]} 
                    onPress={handleSendChat}
                  >
                    <MaterialIcons name="send" size={16} color={chatChannel === 'team' ? theme.onSecondary : theme.onPrimary} />
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>

        </ScrollView>

        {/* Kaptan Skor Giriş Modalı */}
        <Modal
          visible={scoreModalVisible}
          transparent={true}
          animationType="fade"
          onClose={() => setScoreModalVisible(false)}
          onRequestClose={() => setScoreModalVisible(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
            style={{ flex: 1 }}
          >
            <View style={styles.scoreModalOverlay}>
              <View style={styles.scoreModalContent}>
                <View style={styles.scoreModalHeader}>
                  <MaterialIcons name="sports-score" size={28} color={theme.primary} />
                  <Text style={styles.scoreModalTitle}>{t('matchRoom.scoreModalTitle')}</Text>
                  <Text style={styles.scoreModalSub}>
                    {t('matchRoom.scoreModalSub')}
                  </Text>
                </View>

                <View style={styles.scoreInputsRow}>
                  <View style={styles.scoreTeamCol}>
                    <Text style={[styles.scoreTeamName, { color: theme.primary }]}>{t('matchRoom.teamAUpper')}</Text>
                    <TextInput
                      style={styles.scoreInput}
                      keyboardType="number-pad"
                      maxLength={2}
                      value={scoreTeamA}
                      onChangeText={setScoreTeamA}
                      selectTextOnFocus
                    />
                  </View>

                  <Text style={styles.scoreColon}>-</Text>

                  <View style={styles.scoreTeamCol}>
                    <Text style={[styles.scoreTeamName, { color: theme.secondary }]}>{t('matchRoom.teamBUpper')}</Text>
                    <TextInput
                      style={styles.scoreInput}
                      keyboardType="number-pad"
                      maxLength={2}
                      value={scoreTeamB}
                      onChangeText={setScoreTeamB}
                      selectTextOnFocus
                    />
                  </View>
                </View>

                <View style={styles.scoreModalActions}>
                  <TouchableOpacity
                    style={styles.scoreCancelBtn}
                    onPress={() => setScoreModalVisible(false)}
                    disabled={submittingScore}
                  >
                    <Text style={styles.scoreCancelText}>{t('common.cancel')}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.scoreSubmitBtn, submittingScore && { opacity: 0.6 }]}
                    onPress={handleFinishMatch}
                    disabled={submittingScore}
                  >
                    <Text style={styles.scoreSubmitText}>
                      {submittingScore ? t('matchRoom.savingText') : t('matchRoom.finishAndSaveBtn')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Mevki İşlemleri Modalı */}
        <Modal
          visible={slotActionModalVisible}
          onClose={() => setSlotActionModalVisible(false)}
          onRequestClose={() => setSlotActionModalVisible(false)}
          animationType="slide"
          transparent
        >
          <View style={styles.scoreModalOverlay}>
            <View style={styles.scoreModalContent}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MaterialIcons name="sports-soccer" size={24} color={theme.primary} />
                  <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 16, color: theme.text }}>
                    {t('matchRoom.slotActionTitle')}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setSlotActionModalVisible(false)} style={styles.closeBtn}>
                  <MaterialIcons name="close" size={22} color={theme.text} />
                </TouchableOpacity>
              </View>

              <Text style={{ fontFamily: Fonts.body, fontSize: 13, color: theme.textMuted, marginBottom: 20, textAlign: 'center' }}>
                {t('matchRoom.slotActionPrompt', {
                  team: activeTeam,
                  position: translateSlotRole(slotActionData?.slotLabel),
                })}
              </Text>

              <View style={{ width: '100%', gap: 10 }}>
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 12, backgroundColor: `${theme.secondary}20`, borderWidth: 1, borderColor: `${theme.secondary}40` }}
                  onPress={async () => {
                    if (!slotActionData) return;
                    const targetMatchId = matchIdParam || fallbackMatch?.id;
                    setSlotActionModalVisible(false);
                    if (targetMatchId && targetMatchId !== 'demo-match') {
                      try {
                        await dbService.moveSlotToBench(targetMatchId, activeTeam, slotActionData.slotKey);
                        setUserSlot(null);
                        appAlert.alert(t('matchRoom.alert.movedToBenchTitle'), t('matchRoom.alert.movedToBenchSelfMsg'));
                      } catch {
                        appAlert.alert(t('common.error'), t('matchRoom.alert.movedToBenchSelfError'));
                      }
                    }
                  }}
                >
                  <MaterialIcons name="swap-vert" size={20} color={theme.secondary} />
                  <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.secondary }}>
                    {t('matchRoom.moveToBenchBtn')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 12, backgroundColor: 'rgba(239, 68, 68, 0.15)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.3)' }}
                  onPress={() => {
                    if (!slotActionData) return;
                    setSlotActionModalVisible(false);
                    executeLeaveSlot(slotActionData.slotKey, slotActionData.slotLabel, slotActionData.penalty);
                  }}
                >
                  <MaterialIcons name="logout" size={20} color="#ef4444" />
                  <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 13, color: "#ef4444" }}>
                    {t('matchRoom.leaveSquadBtn')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ height: 44, borderRadius: 12, backgroundColor: theme.surfaceContainerHighest, justifyContent: 'center', alignItems: 'center', marginTop: 4 }}
                  onPress={() => setSlotActionModalVisible(false)}
                >
                  <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.textMuted }}>
                    {t('common.cancel')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Maç İptal Onay Modalı */}
        <Modal
          visible={cancelMatchModalVisible}
          onClose={() => setCancelMatchModalVisible(false)}
          onRequestClose={() => setCancelMatchModalVisible(false)}
          animationType="fade"
          transparent
        >
          <View style={styles.scoreModalOverlay}>
            <View style={styles.scoreModalContent}>
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(239, 68, 68, 0.15)', justifyContent: 'center', alignItems: 'center', marginBottom: 12 }}>
                <MaterialIcons name="delete-forever" size={32} color={theme.error} />
              </View>

              <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 17, color: theme.text, textAlign: 'center', marginBottom: 6 }}>
                {t('matchRoom.cancelMatchModalTitle')}
              </Text>

              <Text style={{ fontFamily: Fonts.body, fontSize: 13, color: theme.textMuted, textAlign: 'center', marginBottom: 20, lineHeight: 19 }}>
                {t('matchRoom.cancelMatchModalDesc')}
              </Text>

              <View style={{ width: '100%', gap: 10 }}>
                <TouchableOpacity
                  style={{ height: 48, borderRadius: 12, backgroundColor: theme.error, justifyContent: 'center', alignItems: 'center' }}
                  onPress={executeDeleteMatch}
                >
                  <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 14, color: '#fff' }}>
                    {t('matchRoom.confirmCancelMatchBtn')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ height: 44, borderRadius: 12, backgroundColor: theme.surfaceContainerHighest, justifyContent: 'center', alignItems: 'center' }}
                  onPress={() => setCancelMatchModalVisible(false)}
                >
                  <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.textMuted }}>
                    {t('common.cancel')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Takım Değiştirme Onay Modalı */}
        <Modal
          visible={teamSwitchModalVisible}
          onClose={() => setTeamSwitchModalVisible(false)}
          onRequestClose={() => setTeamSwitchModalVisible(false)}
          animationType="slide"
          transparent
        >
          <View style={styles.scoreModalOverlay}>
            <View style={styles.scoreModalContent}>
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: `${theme.primary}20`, justifyContent: 'center', alignItems: 'center', marginBottom: 12 }}>
                <MaterialIcons name="swap-horiz" size={32} color={theme.primary} />
              </View>

              <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 16, color: theme.text, textAlign: 'center', marginBottom: 6 }}>
                {t('matchRoom.teamSwitchTitle')}
              </Text>

              <Text style={{ fontFamily: Fonts.body, fontSize: 13, color: theme.textMuted, textAlign: 'center', marginBottom: 20 }}>
                {t('matchRoom.teamSwitchPrompt', {
                  currentTeam: myTeam,
                  targetTeam: teamSwitchData?.targetTeam,
                  position: translateSlotRole(teamSwitchData?.targetSlotLabel),
                })}
              </Text>

              <View style={{ width: '100%', gap: 10 }}>
                <TouchableOpacity
                  style={{ height: 48, borderRadius: 12, backgroundColor: theme.primary, justifyContent: 'center', alignItems: 'center' }}
                  onPress={handleConfirmTeamSwitch}
                >
                  <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 14, color: theme.onPrimary }}>
                    {t('matchRoom.confirmTeamSwitchBtn')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ height: 44, borderRadius: 12, backgroundColor: theme.surfaceContainerHighest, justifyContent: 'center', alignItems: 'center' }}
                  onPress={() => {
                    setTeamSwitchModalVisible(false);
                    setTeamSwitchData(null);
                  }}
                >
                  <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.textMuted }}>
                    {t('common.cancel')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Oyuncu Profil Modalı */}
        <PlayerProfileModal
          visible={playerProfileModalVisible}
          onClose={() => setPlayerProfileModalVisible(false)}
          player={selectedPlayerForProfile}
        />

        {/* Saha Belirleme Modalı */}
        <Modal
          visible={pitchPickerVisible}
          onClose={() => setPitchPickerVisible(false)}
          onRequestClose={() => setPitchPickerVisible(false)}
          animationType="slide"
          transparent
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
            style={{ flex: 1 }}
          >
            <View style={styles.scoreModalOverlay}>
              <View style={[styles.scoreModalContent, { maxHeight: '85%', padding: 20 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <MaterialIcons name="stadium" size={24} color={theme.primary} />
                    <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 16, color: theme.text }}>
                      {t('matchRoom.pitchPickerTitle')}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setPitchPickerVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <MaterialIcons name="close" size={20} color={theme.textMuted} />
                  </TouchableOpacity>
                </View>

                <Text style={{ fontFamily: Fonts.body, fontSize: 12, color: theme.textMuted, marginBottom: 14 }}>
                  {t('matchRoom.pitchPickerDesc')}
                </Text>

                {/* Tesis Arama */}
                <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surfaceContainerHighest, borderRadius: 12, paddingHorizontal: 12, height: 42, marginBottom: 12 }}>
                  <MaterialIcons name="search" size={18} color={theme.textMuted} style={{ marginRight: 8 }} />
                  <TextInput
                    placeholder={t('matchRoom.pitchSearchPlaceholder')}
                    placeholderTextColor={theme.textMuted}
                    value={pitchPickerSearch}
                    onChangeText={setPitchPickerSearch}
                    style={{ flex: 1, color: theme.text, fontFamily: Fonts.body, fontSize: 13 }}
                  />
                  {Boolean(pitchPickerSearch) && (
                    <TouchableOpacity onPress={() => setPitchPickerSearch('')}>
                      <MaterialIcons name="clear" size={16} color={theme.textMuted} />
                    </TouchableOpacity>
                  )}
                </View>

                {/* Tesis Listesi */}
                <ScrollView style={{ maxHeight: 220, width: '100%', marginBottom: 14 }} showsVerticalScrollIndicator={false}>
                  {filteredPitchesList.map(pitch => (
                    <TouchableOpacity
                      key={pitch.id}
                      style={{ padding: 12, borderRadius: 10, backgroundColor: theme.surfaceContainerHighest, marginBottom: 8, borderWidth: 1, borderColor: theme.borderSubtle }}
                      onPress={() => handleConfirmPitchSelection(pitch.name, pitch.city, pitch.district)}
                      activeOpacity={0.8}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.text, flex: 1 }} numberOfLines={1}>
                          {pitch.name}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                          <MaterialIcons name="star" size={12} color="#f59e0b" />
                          <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 11, color: '#f59e0b' }}>{pitch.rating}</Text>
                        </View>
                      </View>
                      <Text style={{ fontFamily: Fonts.body, fontSize: 11, color: theme.textMuted, marginTop: 2 }}>
                        {pitch.district ? `${pitch.district}, ` : ''}{pitch.city}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                {/* Özel Saha Adı Girişi */}
                <View style={{ width: '100%', borderTopWidth: 1, borderTopColor: theme.borderSubtle, paddingTop: 12 }}>
                  <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 11, color: theme.textMuted, marginBottom: 6, letterSpacing: 0.5 }}>
                    {t('matchRoom.customPitchLabel')}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      placeholder={t('matchRoom.customPitchPlaceholder')}
                      placeholderTextColor={theme.textMuted}
                      value={customPitchText}
                      onChangeText={setCustomPitchText}
                      style={{ flex: 1, height: 42, backgroundColor: theme.surfaceContainerHighest, borderRadius: 10, paddingHorizontal: 12, color: theme.text, fontFamily: Fonts.body, fontSize: 13, borderWidth: 1, borderColor: theme.borderSubtle }}
                    />
                    <TouchableOpacity
                      style={{ backgroundColor: theme.primary, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center' }}
                      onPress={() => {
                        if (!customPitchText.trim()) {
                          appAlert.alert(t('common.warning'), t('matchRoom.alert.invalidCustomPitchMsg'));
                          return;
                        }
                        handleConfirmPitchSelection(customPitchText.trim(), activeMatch?.city || 'İstanbul', activeMatch?.district || '');
                      }}
                    >
                      <Text style={{ fontFamily: Fonts.headlineBold, fontSize: 12, color: theme.onPrimary }}>{t('matchRoom.saveUpper')}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Abonelik Saati Güncelleme Modalı */}
        <Modal
          visible={subTimeModalVisible}
          onClose={() => { if (!savingSubTime) setSubTimeModalVisible(false); }}
          onRequestClose={() => { if (!savingSubTime) setSubTimeModalVisible(false); }}
          animationType="fade"
          transparent
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
            style={{ flex: 1 }}
          >
            <View style={styles.scoreModalOverlay}>
              <View style={styles.scoreModalContent}>
                <Text style={[styles.scoreModalTitle, { marginBottom: 8 }]}>{t('matchRoom.subTimeModalTitle')}</Text>
                <Text style={[styles.scoreModalSub, { marginBottom: 14 }]}>
                  {t('matchRoom.subTimeModalDesc')}
                </Text>
                <TextInput
                  style={[styles.captainIbanInput, { width: '100%', marginBottom: 16 }]}
                  value={subTimeInput}
                  onChangeText={setSubTimeInput}
                  placeholder={t('matchRoom.subTimePlaceholder')}
                  placeholderTextColor={theme.textMuted}
                  maxLength={60}
                />
                <View style={styles.scoreModalActions}>
                  <TouchableOpacity
                    style={styles.scoreCancelBtn}
                    onPress={() => setSubTimeModalVisible(false)}
                    disabled={savingSubTime}
                  >
                    <Text style={styles.scoreCancelText}>{t('common.cancel')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.scoreSubmitBtn, savingSubTime && { opacity: 0.6 }]}
                    disabled={savingSubTime}
                    onPress={async () => {
                      const trimmed = subTimeInput.trim();
                      if (!trimmed) {
                        appAlert.alert(t('matchRoom.alert.missingInfoTitle'), t('matchRoom.alert.invalidSubTimeMsg'));
                        return;
                      }
                      if (!activeMatchId || activeMatchId === 'demo-match') {
                        setSubTimeModalVisible(false);
                        return;
                      }
                      setSavingSubTime(true);
                      try {
                        await dbService.updateMatch(activeMatchId, { dateTime: trimmed });
                        await dbService.sendMessage(`match_${activeMatchId}`, {
                          senderId: currentUid || 'anon',
                          senderName: t('common.organizer'),
                          text: t('matchRoom.sys.subTimeUpdated', { dateTime: trimmed }),
                          i18nKey: 'matchRoom.sys.subTimeUpdated',
                          i18nParams: { dateTime: trimmed },
                        }).catch(() => {});
                        setSubTimeModalVisible(false);
                        appAlert.alert(t('common.success'), t('matchRoom.alert.subTimeUpdatedMsg', { dateTime: trimmed }));
                      } catch {
                        appAlert.alert(t('common.error'), t('matchRoom.alert.subTimeUpdateError'));
                      } finally {
                        setSavingSubTime(false);
                      }
                    }}
                  >
                    <Text style={styles.scoreSubmitText}>{savingSubTime ? t('matchRoom.savingText') : t('common.save')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background},
  header: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: `${theme.background}CC`,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle,
    zIndex: 50,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    marginRight: 8,
  },
  brandTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 20,
    color: theme.primary,
    fontStyle: 'italic',
    textTransform: 'uppercase',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    lineHeight: 14,
    marginTop: 1,
  },
  iconBtnHover: {
    padding: 8,
  },
  scrollContent: {
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 40,
  },

  // Venue Info Card Styles
  venueInfoCard: {
    backgroundColor: theme.surfaceContainer,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: `${theme.primary}40`,
    borderLeftWidth: 4,
    borderLeftColor: theme.primary,
    padding: 14,
    marginBottom: 12,
    gap: 10,
  },
  venueCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  venueIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: `${theme.primary}20`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  venueMainInfo: {
    flex: 1,
  },
  venueTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  venueTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 15,
    color: theme.text,
    letterSpacing: -0.3,
    lineHeight: 19,
  },
  venueLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
    flexWrap: 'wrap',
  },
  venueLocationText: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
  },
  venueResBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(34, 197, 94, 0.18)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 4,
  },
  venueResBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: '#22c55e',
  },
  venueFlexBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 4,
  },
  venueFlexBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: '#f59e0b',
  },
  setPitchActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#f59e0b',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  setPitchActionBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: '#000000',
  },
  venueMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  venueMapBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.onPrimary || theme.background,
  },
  venueCardDivider: {
    height: 1,
    backgroundColor: theme.borderSubtle,
  },
  venueMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  venueMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  venueMetaText: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
  },
  sectionContainer: {
    backgroundColor: theme.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    marginBottom: 24,
    overflow: 'hidden'},
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle},
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8},
  sectionHeaderBar: {
    width: 4,
    height: 24,
    borderRadius: 2},
  sectionTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 16,
    color: theme.text,
    textTransform: 'uppercase',
    letterSpacing: -0.5},
  settingsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.surfaceContainerHighest,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8},
  settingsBtnText: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: theme.primary,
    textTransform: 'uppercase',
    letterSpacing: 1},
  fieldWrap: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  fieldBox: {
    backgroundColor: '#0a1f12',
    height: 440,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: `${theme.primary}50`,
    position: 'relative',
    overflow: 'hidden',
  },
  pitchLinesArea: {
    ...StyleSheet.absoluteFillObject,
    padding: 14,
  },
  pitchBorder: {
    flex: 1,
    borderWidth: 2,
    borderColor: 'rgba(34, 197, 94, 0.28)',
    borderRadius: 4,
  },
  pitchCenterLine: {
    position: 'absolute',
    top: '50%',
    left: 14,
    right: 14,
    height: 2,
    backgroundColor: 'rgba(34, 197, 94, 0.28)',
    transform: [{ translateY: -1 }],
  },
  pitchCenterCircle: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2,
    borderColor: 'rgba(34, 197, 94, 0.28)',
    transform: [{ translateX: -42 }, { translateY: -42 }],
  },
  pitchCenterSpot: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(34, 197, 94, 0.45)',
    transform: [{ translateX: -3 }, { translateY: -3 }],
  },
  pitchPenaltyAreaBottom: {
    position: 'absolute',
    bottom: 14,
    left: '20%',
    right: '20%',
    height: 70,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: 'rgba(34, 197, 94, 0.28)',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  pitchGoalAreaBottom: {
    position: 'absolute',
    bottom: 14,
    left: '35%',
    right: '35%',
    height: 28,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: 'rgba(34, 197, 94, 0.22)',
  },
  pitchPenaltySpotBottom: {
    position: 'absolute',
    bottom: 58,
    left: '50%',
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(34, 197, 94, 0.4)',
    transform: [{ translateX: -3 }],
  },
  pitchGoalBottom: {
    position: 'absolute',
    bottom: 8,
    left: '38%',
    right: '38%',
    height: 6,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: 'rgba(34, 197, 94, 0.4)',
  },
  pitchPenaltyAreaTop: {
    position: 'absolute',
    top: 14,
    left: '20%',
    right: '20%',
    height: 55,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: 'rgba(34, 197, 94, 0.28)',
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  pitchGoalAreaTop: {
    position: 'absolute',
    top: 14,
    left: '35%',
    right: '35%',
    height: 22,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: 'rgba(34, 197, 94, 0.22)',
  },
  pitchPenaltySpotTop: {
    position: 'absolute',
    top: 48,
    left: '50%',
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(34, 197, 94, 0.4)',
    transform: [{ translateX: -3 }],
  },
  pitchGoalTop: {
    position: 'absolute',
    top: 8,
    left: '38%',
    right: '38%',
    height: 6,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: 'rgba(34, 197, 94, 0.4)',
  },
  pitchCornerTopLeft: {
    position: 'absolute',
    top: 14,
    left: 14,
    width: 18,
    height: 18,
    borderBottomRightRadius: 18,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: 'rgba(34, 197, 94, 0.28)',
  },
  pitchCornerTopRight: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 18,
    height: 18,
    borderBottomLeftRadius: 18,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: 'rgba(34, 197, 94, 0.28)',
  },
  pitchCornerBottomLeft: {
    position: 'absolute',
    bottom: 14,
    left: 14,
    width: 18,
    height: 18,
    borderTopRightRadius: 18,
    borderRightWidth: 2,
    borderTopWidth: 2,
    borderColor: 'rgba(34, 197, 94, 0.28)',
  },
  pitchCornerBottomRight: {
    position: 'absolute',
    bottom: 14,
    right: 14,
    width: 18,
    height: 18,
    borderTopLeftRadius: 18,
    borderLeftWidth: 2,
    borderTopWidth: 2,
    borderColor: 'rgba(34, 197, 94, 0.28)',
  },
  kaleBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: `${theme.primary}4D`,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    zIndex: 20,
  },
  kaleBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: theme.primary,
    textTransform: 'uppercase',
    letterSpacing: -0.5,
  },
  formationGrid: {
    ...StyleSheet.absoluteFillObject,
    paddingTop: 36,
    paddingBottom: 14,
    paddingHorizontal: 8,
    justifyContent: 'space-between',
  },
  slotRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  slotContainer: {
    alignItems: 'center',
    minWidth: 68,
  },
  emptySlot: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: `${theme.primary}66`,
    backgroundColor: 'rgba(10, 31, 18, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  occupiedSlot: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: theme.primary,
    backgroundColor: `${theme.primary}33`,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  slotAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  slotBadge: {
    position: 'absolute',
    bottom: -3,
    right: -3,
    backgroundColor: theme.primary,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: theme.onPrimary,
  },
  slotLabel: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: theme.text,
    textTransform: 'uppercase',
    marginTop: 2,
    maxWidth: 76,
    textAlign: 'center',
  },
  termsBox: {
    backgroundColor: theme.surface,
    padding: 24,
    borderTopWidth: 1,
    borderTopColor: theme.borderSubtle},
  termsBoxTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.primary,
    textTransform: 'uppercase',
    fontStyle: 'italic',
    letterSpacing: 1.5,
    marginBottom: 16},
  termsList: {
    gap: 12,
    marginBottom: 24},
  termRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12},
  radioOutline: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.textMuted,
    backgroundColor: theme.surfaceContainerHighest,
    alignItems: 'center',
    justifyContent: 'center'},
  radioActive: {
    borderColor: theme.primary},
  radioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.primary},
  termText: {
    fontFamily: Fonts.body,
    fontSize: 14,
    color: theme.textMuted,
    fontWeight: '500'},
  confirmBtn: {
    backgroundColor: theme.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: `${theme.primary}4D`,
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center'},
  confirmBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 16,
    color: theme.primary,
    textTransform: 'uppercase',
    letterSpacing: -0.5},
  
  // Payment Module Styles
  paymentAccordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: theme.surfaceContainer},
  paymentSubTitle: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2},
  paymentBody: {
    padding: 16,
    backgroundColor: theme.surface},
  paymentLabel: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.primary,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: 8},
  splitToggleRow: {
    flexDirection: 'row',
    gap: 12},
  splitBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    backgroundColor: theme.surfaceContainerHighest,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.borderSubtle},
  splitBtnActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary},
  splitBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.textMuted},
  splitBtnTextActive: {
    color: theme.onPrimary},
  paymentSummaryCard: {
    backgroundColor: theme.surfaceContainer,
    padding: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `${theme.primary}33`,
    marginTop: 16},
  paymentSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8},
  summaryLabel: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: theme.textMuted,
    textTransform: 'uppercase'},
  summaryValue: {
    fontFamily: Fonts.headlineBold,
    fontSize: 18,
    color: theme.primary},
  paymentProgressBg: {
    height: 8,
    backgroundColor: theme.surfaceContainerHighest,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 6},
  paymentProgressFill: {
    height: '100%',
    backgroundColor: theme.primary,
    borderRadius: 4},
  progressPercentText: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
    textAlign: 'right'},
  paymentPlayerList: {
    gap: 8},
  playerPayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surfaceContainer,
    padding: 10,
    borderRadius: 8,
    gap: 12},
  playerPayAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18},
  playerPayInfo: {
    flex: 1},
  playerPayName: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.text},
  playerPaySubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2},
  playerPayRole: {
    fontFamily: Fonts.label,
    fontSize: 9,
    color: theme.textMuted},
  playerPayMethodTag: {
    fontFamily: Fonts.body,
    fontSize: 9,
    color: theme.secondary,
    fontWeight: 'bold'},
  payStatusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6},
  payStatusPaid: {
    backgroundColor: `${theme.primary}26`,
    borderWidth: 1,
    borderColor: theme.primary},
  payStatusUnpaid: {
    backgroundColor: `${theme.error}26`,
    borderWidth: 1,
    borderColor: theme.error},
  payStatusBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10},

  playersList: {
    padding: 16,
    gap: 16},
  playerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surfaceContainerHighest,
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4},
  playerItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  playerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
  },
  playerName: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.text,
    letterSpacing: -0.3,
  },
  playerRole: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: theme.textMuted,
    textTransform: 'uppercase'},
  playerCountFooter: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: theme.borderSubtle,
    alignItems: 'center'},
  playerCountText: {
    fontFamily: Fonts.label,
    fontSize: 10,
    color: theme.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.5},
  liveIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.primary,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 8},
  chatBox: {
    height: 320},
  chatList: {
    flex: 1,
    padding: 16},
  chatMsgOther: {
    gap: 4},
  chatMsgSelf: {
    gap: 4,
    alignItems: 'flex-end'},
  chatName: {
    fontFamily: Fonts.label,
    fontSize: 10,
    textTransform: 'uppercase'},
  chatBubbleOther: {
    backgroundColor: theme.surfaceContainerHighest,
    padding: 8,
    borderRadius: 8,
    borderTopLeftRadius: 0,
    maxWidth: '85%'},
  chatBubbleSelf: {
    backgroundColor: `${theme.secondary}33`,
    borderWidth: 1,
    borderColor: `${theme.secondary}33`,
    padding: 8,
    borderRadius: 8,
    borderTopRightRadius: 0,
    maxWidth: '85%'},
  chatText: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.text},
  chatInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: theme.surfaceContainer},
  chatInput: {
    flex: 1,
    backgroundColor: theme.surfaceContainerHighest,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.text},
  chatSendBtn: {
    backgroundColor: theme.primary,
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center'},

  storyHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginLeft: 'auto',
    marginRight: 8,
  },
  storyHeaderBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.onPrimary,
    letterSpacing: 0.5,
  },
  gkFreeToggleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surfaceContainerHigh,
    padding: 14,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: `${theme.primary}4D`,
  },
  gkFreeTitle: { fontFamily: Fonts.headlineBold, fontSize: 11, color: theme.text },
  gkFreeSub: { fontFamily: Fonts.body, fontSize: 10, color: theme.textMuted, marginTop: 2 },
  subSettingsCard: {
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: `${theme.primary}4D`,
    gap: 12,
  },
  subSettingsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  subSettingsLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  subSettingsTitle: { fontFamily: Fonts.headlineBold, fontSize: 12, color: theme.text, letterSpacing: 0.5 },
  subSettingsSub: { fontFamily: Fonts.body, fontSize: 10, color: theme.textMuted, marginTop: 2 },
  activeSubBadge: { backgroundColor: `${theme.primary}26`, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  activeSubBadgeText: { fontFamily: Fonts.headlineBold, fontSize: 9, color: theme.primary },
  subActionsRow: { flexDirection: 'row', gap: 10 },
  subActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.surfaceContainerHigh,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `${theme.primary}4D`,
  },
  subActionText: { fontFamily: Fonts.headlineBold, fontSize: 10, color: theme.primary },

  finishMatchHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  finishMatchHeaderBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: '#000',
    letterSpacing: 0.5,
  },

  teamTabsContainer: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 16,
  },
  teamTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: theme.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  teamTabBtnActiveA: {
    borderColor: theme.primary,
    backgroundColor: `${theme.primary}18`,
  },
  teamTabBtnActiveB: {
    borderColor: theme.secondary,
    backgroundColor: `${theme.secondary}18`,
  },
  teamTabText: {
    fontFamily: Fonts.headline,
    fontSize: 11,
    color: theme.textMuted,
  },
  teamCountBadge: {
    backgroundColor: theme.surfaceContainer,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  teamCountText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.textMuted,
  },

  scoreModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  scoreModalContent: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: theme.surface,
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    alignItems: 'center',
  },
  scoreModalHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  scoreModalTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 16,
    color: theme.text,
    letterSpacing: 0.5,
    marginTop: 8,
  },
  scoreModalSub: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
    textAlign: 'center',
    marginTop: 4,
  },
  scoreInputsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginBottom: 24,
  },
  scoreTeamCol: {
    alignItems: 'center',
    gap: 8,
  },
  scoreTeamName: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    letterSpacing: 0.5,
  },
  scoreInput: {
    width: 64,
    height: 64,
    borderRadius: 14,
    backgroundColor: theme.surfaceContainerHighest,
    borderWidth: 2,
    borderColor: theme.borderSubtle,
    textAlign: 'center',
    fontSize: 28,
    fontFamily: Fonts.headlineBold,
    color: theme.text,
  },
  scoreColon: {
    fontSize: 28,
    fontFamily: Fonts.headlineBold,
    color: theme.textMuted,
    marginTop: 20,
  },
  scoreModalActions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  scoreCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: theme.surfaceContainerHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreCancelText: {
    fontFamily: Fonts.headline,
    fontSize: 13,
    color: theme.textMuted,
  },
  scoreSubmitBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreSubmitText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.onPrimary,
  },
  // Placement Mode Guide Banner
  placementModeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: `${theme.primary}20`,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: theme.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginHorizontal: 16,
    marginBottom: 8,
    gap: 8,
  },
  placementAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: theme.primary,
  },
  placementTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.primary,
  },
  placementSub: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
    marginTop: 1,
  },
  placementCancelBtn: {
    backgroundColor: theme.surfaceContainerHighest,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  placementCancelBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.textMuted,
  },

  // Team Bench Styles
  benchSection: {
    backgroundColor: theme.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    marginHorizontal: 16,
    marginTop: 14,
    gap: 12,
  },
  benchHeader: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 4,
  },
  benchHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  benchTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    letterSpacing: 0.5,
  },
  benchSubHint: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
    lineHeight: 14,
  },
  benchList: {
    gap: 10,
    paddingVertical: 4,
  },
  emptyBenchText: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    fontStyle: 'italic',
    paddingVertical: 10,
  },
  benchCard: {
    alignItems: 'center',
    width: 90,
    backgroundColor: theme.surfaceContainerHigh,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderWidth: 1.5,
    borderColor: theme.borderSubtle,
    position: 'relative',
    gap: 4,
  },
  benchCardSurplus: {
    borderColor: '#f59e0b',
    borderWidth: 2,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
  },
  benchCardSelected: {
    borderWidth: 2,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
    elevation: 4,
  },
  benchSurplusBadge: {
    position: 'absolute',
    top: -8,
    backgroundColor: '#f59e0b',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
    zIndex: 5,
  },
  benchSurplusBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 7.5,
    color: '#000000',
    letterSpacing: 0.2,
  },
  benchOrderBadge: {
    position: 'absolute',
    top: -6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    zIndex: 5,
  },
  benchOrderBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 8,
  },
  benchCardAvatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: theme.borderSubtle,
    overflow: 'hidden',
    marginTop: 4,
  },
  benchCardAvatar: {
    width: '100%',
    height: '100%',
  },
  benchCardName: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.text,
    textAlign: 'center',
    maxWidth: 82,
  },
  benchCardSurplusNotice: {
    fontFamily: Fonts.headline,
    fontSize: 8,
    color: '#f59e0b',
    textAlign: 'center',
  },
  benchCardBtn: {
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    width: '100%',
  },
  benchCardBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
  },
  benchCardBtnSelected: {
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignItems: 'center',
    width: '100%',
  },
  benchCardRemoveBtn: {
    position: 'absolute',
    top: 2,
    right: 2,
    padding: 3,
    zIndex: 6,
  },
  leaveBenchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: `${theme.error}1A`,
    borderWidth: 1,
    borderColor: `${theme.error}55`,
    paddingVertical: 8,
    borderRadius: 8,
  },
  leaveBenchBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.error,
  },
  joinBenchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
  },
  joinBenchBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  benchTeamLockedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.surfaceContainerHighest,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  benchTeamLockedNoticeText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
    lineHeight: 14,
  },
  slotSurplusPill: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    marginTop: 2,
  },
  slotSurplusPillText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 7,
    color: '#000000',
  },

  // Slot Payment Pill Styles
  slotPaymentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    marginTop: 2,
  },
  slotPaymentPillText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 8,
    letterSpacing: 0.5,
  },

  // Captain IBAN Modal Styles
  captainIbanOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  captainIbanSheet: {
    backgroundColor: theme.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    maxHeight: '85%',
  },
  captainIbanHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle,
  },
  captainIbanTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.text,
    letterSpacing: 0.5,
  },
  closeBtn: {
    padding: 4,
  },
  miniInputGroup: {
    gap: 6,
  },
  miniInputLabel: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.textMuted,
    letterSpacing: 1,
  },
  captainIbanInput: {
    backgroundColor: theme.surfaceContainerHighest,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: Fonts.body,
    fontSize: 13,
    color: theme.text,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  saveIbanBtn: {
    backgroundColor: theme.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  saveIbanBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.onPrimary,
    letterSpacing: 0.5,
  },

  // P2P IBAN Card Styles
  ibanCardWrap: {
    backgroundColor: theme.surfaceContainerHigh,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: `${theme.primary}33`,
    overflow: 'hidden',
  },
  ibanCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: theme.surfaceContainerHighest,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle,
  },
  ibanBankTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.primary,
    letterSpacing: 0.5,
  },
  editIbanPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${theme.primary}22`,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  editIbanPillText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.primary,
  },
  ibanCardBody: {
    padding: 14,
    gap: 8,
  },
  ibanHolderName: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
  },
  ibanCopyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surfaceContainer,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    gap: 8,
  },
  ibanNumberText: {
    flex: 1,
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.text,
    letterSpacing: 0.5,
  },
  copyIbanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  copyIbanBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.onPrimary,
  },
  ibanFastHint: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
    lineHeight: 14,
  },
  noIbanBox: {
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  noIbanText: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
  addIbanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 4,
  },
  addIbanBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.onPrimary,
  },

  // Accounting Bar Styles
  accountingCard: {
    backgroundColor: theme.surfaceContainerHigh,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    gap: 12,
  },
  accountingStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  accountingCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  accColLabelContainer: {
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  accColLabel: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  accColVal: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    textAlign: 'center',
  },
  accountingDivider: {
    width: 1,
    height: 28,
    backgroundColor: theme.borderSubtle,
  },
  multiProgressWrap: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.surfaceContainerHighest,
    overflow: 'hidden',
  },
  multiProgressPaid: {
    backgroundColor: theme.primary,
    height: '100%',
  },
  multiProgressCash: {
    backgroundColor: '#6e9bff',
    height: '100%',
  },
  multiProgressPending: {
    backgroundColor: '#ffb703',
    height: '100%',
  },
  multiProgressUnpaid: {
    backgroundColor: `${theme.error}44`,
    height: '100%',
  },
  progressSubInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressSubText: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
  },

  // Player's Notice Card Styles
  myPayNoticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.surfaceContainerHighest,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: theme.borderSubtle,
    marginTop: 14,
  },
  myPayNoticeTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  myPayNoticeSub: {
    fontFamily: Fonts.body,
    fontSize: 9,
    color: theme.textMuted,
    marginTop: 2,
  },
  myPayNoticeAction: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: theme.surfaceContainer,
  },
  myPayNoticeActionText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.text,
  },
  payNowBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  payNowBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.onPrimary,
  },

  // Other List Styles
  captainHintText: {
    fontFamily: Fonts.body,
    fontSize: 9,
    color: theme.textMuted,
  },
  captainBadge: {
    backgroundColor: `${theme.primary}22`,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 0.5,
    borderColor: theme.primary,
  },
  captainBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 8,
    color: theme.primary,
  },
  playerPayAmountText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.text,
  },

  // Organizer & Captain Badges and Crowns
  slotCaptainCrownOrg: {
    position: 'absolute',
    top: -8,
    left: -4,
    backgroundColor: theme.primary,
    borderRadius: 10,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    borderWidth: 1.5,
    borderColor: theme.background,
  },
  slotCaptainCrownB: {
    position: 'absolute',
    top: -8,
    left: -4,
    backgroundColor: theme.secondary,
    borderRadius: 10,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    borderWidth: 1.5,
    borderColor: theme.background,
  },
  slotCaptainCrownText: {
    fontSize: 10,
  },
  organizerBadge: {
    backgroundColor: `${theme.primary}25`,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 0.5,
    borderColor: theme.primary,
  },
  organizerBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 8,
    color: theme.primary,
  },
  captainBBadge: {
    backgroundColor: `${theme.secondary}25`,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 0.5,
    borderColor: theme.secondary,
  },
  captainBBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 8,
    color: theme.secondary,
  },

  // Captain B Banner
  captainBBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surfaceContainerHighest,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    marginTop: 8,
    gap: 8,
  },
  captainBBannerTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.text,
  },
  captainBBannerSub: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
    marginTop: 2,
  },
  removeCaptainBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: `${theme.secondary}22`,
    borderWidth: 1,
    borderColor: theme.secondary,
  },
  removeCaptainBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.secondary,
  },

  // Team Accounting Breakdown
  teamAccountingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surfaceContainer,
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  teamAccBox: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  teamAccTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: theme.textMuted,
    letterSpacing: 0.5,
  },
  teamAccFee: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
  },
  teamAccStatus: {
    fontFamily: Fonts.body,
    fontSize: 9,
    color: theme.textMuted,
  },
  teamAccDivider: {
    width: 1,
    height: 30,
    backgroundColor: theme.borderSubtle,
    marginHorizontal: 8,
  },

  // Captain B Action Card
  captainBActionCard: {
    backgroundColor: `${theme.secondary}15`,
    borderRadius: 8,
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: `${theme.secondary}44`,
    gap: 6,
  },
  captainBActionTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.secondary,
  },
  captainBActionDesc: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.text,
    lineHeight: 14,
  },
  captainBNotifyBtn: {
    alignSelf: 'flex-start',
    backgroundColor: theme.secondary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    marginTop: 4,
  },
  captainBNotifyBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.onSecondary,
  },

  // Share Roster Card
  shareRosterCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: `${theme.primary}12`,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: `${theme.primary}33`,
    marginBottom: 10,
    gap: 8,
  },
  shareRosterIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: `${theme.primary}25`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareRosterTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.primary,
    letterSpacing: 0.5,
  },
  shareRosterSub: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
    marginTop: 2,
  },
  shareRosterBtnBadge: {
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  shareRosterBtnBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.onPrimary,
  },

  // Reserve Join Card
  reserveJoinCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: `${theme.secondary}15`,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: `${theme.secondary}44`,
    marginBottom: 10,
    gap: 8,
  },
  reserveJoinTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.secondary,
    letterSpacing: 0.5,
  },
  reserveJoinSub: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
    marginTop: 2,
  },
  reserveJoinBtn: {
    backgroundColor: theme.secondary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  reserveJoinBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 10,
    color: theme.onSecondary,
  },

  // Tactical Roster Privacy
  rosterPrivacyToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surfaceContainerHigh,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    marginHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    gap: 8,
  },
  rosterPrivacyToggleBtnActive: {
    borderColor: theme.secondary,
    backgroundColor: `${theme.secondary}12`,
  },
  rosterPrivacyToggleText: {
    flex: 1,
    fontFamily: Fonts.headline,
    fontSize: 11,
    color: theme.textMuted,
  },
  miniPrivacyPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  miniPrivacyPillText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    letterSpacing: 0.5,
  },

  // Hidden Tactical Shroud on Pitch
  hiddenTacticOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: `${theme.surface}F2`,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    zIndex: 15,
  },
  hiddenTacticIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.surfaceContainerHighest,
    marginBottom: 12,
  },
  hiddenTacticTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 15,
    color: theme.text,
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  hiddenTacticSub: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: theme.textMuted,
    textAlign: 'center',
    lineHeight: 16,
    maxWidth: 260,
    marginBottom: 12,
  },
  hiddenTacticCountBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
  },
  hiddenTacticCountText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    letterSpacing: 0.5,
  },

  // Open slots notice in reserve section
  openSlotsNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: `${theme.primary}15`,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `${theme.primary}33`,
    marginTop: 4,
  },
  openSlotsNoticeText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.text,
    lineHeight: 14,
  },

  // Compact GK Free Row
  gkFreeCompactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surfaceContainerHigh,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: `${theme.primary}33`,
  },
  gkFreeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  gkFreeCompactTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.text,
  },
  gkFreeCompactSub: {
    fontFamily: Fonts.body,
    fontSize: 9,
    color: theme.textMuted,
    marginTop: 1,
  },
  miniGkBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  miniGkBadgeText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    letterSpacing: 0.5,
  },

  // Dual Chat Styles
  chatTabsHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle,
  },
  chatTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    backgroundColor: theme.surfaceContainerHighest,
  },
  chatTabBtnActiveGeneral: {
    backgroundColor: `${theme.primary}18`,
    borderBottomWidth: 2,
    borderBottomColor: theme.primary,
  },
  chatTabBtnActiveTeam: {
    backgroundColor: `${theme.secondary}18`,
    borderBottomWidth: 2,
    borderBottomColor: theme.secondary,
  },
  chatTabText: {
    fontFamily: Fonts.headline,
    fontSize: 10,
    color: theme.textMuted,
    letterSpacing: 0.5,
  },
  chatChannelHintBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: theme.surfaceContainer,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle,
  },
  chatChannelHintText: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
  },
  teamChatLockedBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
  },
  teamChatLockedTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.text,
  },
  teamChatLockedSub: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    textAlign: 'center',
    lineHeight: 16,
    maxWidth: 280,
  },
  formationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: theme.surfaceContainerHighest,
    borderRadius: 12,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  formationBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  formationBarLabel: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.textMuted,
    letterSpacing: 0.5,
  },
  formationPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  formationPillText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    letterSpacing: 0.5,
  },
  changeFormationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  changeFormationBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
  },
  formationBarSubHint: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: theme.textMuted,
  },
  formationModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  formationModalContent: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: theme.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    overflow: 'hidden',
  },
  formationModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.borderSubtle,
  },
  formationModalTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.text,
    letterSpacing: 0.5,
  },
  formationList: {
    padding: 16,
    gap: 10,
  },
  formationOptionCard: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: theme.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
  },
  formationOptionTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.text,
  },
  formationOptionDesc: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    lineHeight: 15,
  },
  venueQuickActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  venueQuickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: theme.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: `${theme.primary}40`,
  },
  venueQuickBtnPrimary: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  venueQuickBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.primary,
  },
  venueQuickBtnPrimaryText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.onPrimary || theme.background,
  },
  joinRequestsCard: {
    backgroundColor: theme.surfaceContainer,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: theme.primary,
    padding: 14,
    marginBottom: 16,
    gap: 12,
  },
  joinRequestsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  joinRequestsIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinRequestsTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.primary,
    letterSpacing: 0.4,
  },
  joinRequestsSub: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 1,
  },
  joinRequestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.surfaceContainerHighest,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    padding: 10,
  },
  joinRequestAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: `${theme.primary}66`,
  },
  joinRequestAvatarFallback: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: `${theme.primary}22`,
    borderWidth: 1,
    borderColor: `${theme.primary}66`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinRequestAvatarFallbackText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 14,
    color: theme.primary,
  },
  joinRequestInfo: {
    flex: 1,
    minWidth: 0,
  },
  joinRequestName: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.text,
  },
  joinRequestSlot: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  joinRequestActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  joinRequestRejectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: `${theme.error}66`,
  },
  joinRequestRejectText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.error,
  },
  joinRequestApproveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: theme.primary,
  },
  joinRequestApproveText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.onPrimary || theme.background,
  },
  pendingJoinBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255, 183, 3, 0.12)',
    borderWidth: 1,
    borderColor: '#ffb703',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  pendingJoinTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: '#ffb703',
    letterSpacing: 0.4,
  },
  pendingJoinSub: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  repeatMatchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 42,
    borderRadius: 10,
    backgroundColor: `${theme.primary}18`,
    borderWidth: 1,
    borderColor: theme.primary,
  },
  repeatMatchBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 12,
    color: theme.primary,
    letterSpacing: 0.3,
  },
});
