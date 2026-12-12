// Uygulamanın Firestore'a yaptığı yazmaların sadeleştirilmiş kopyaları.
// Kaynak: mobile-app/services/dbService.ts (aynı alan adları ve aynı yazma biçimi).
// Amaç: güvenlik kuralları sıkılaştırıldığında gerçek uygulama akışlarının bozulmadığını kanıtlamak.
import {
  doc, runTransaction, serverTimestamp, deleteField, increment, updateDoc, setDoc,
} from 'firebase/firestore';

const strip = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export async function joinMatchSlot(db, matchId, slotKey, player) {
  const ref = doc(db, 'matches', matchId);
  await runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    if (data.slots?.[slotKey]?.uid && data.slots[slotKey].uid !== player.uid) throw new Error('dolu');
    const isTargetExempt = Boolean(data.isGkFree && slotKey.includes('KALECI') && !data.isRotatingGk);
    let prevPaid = false; let prevStatus; let prevMethod;
    Object.values(data.slots || {}).forEach((s) => {
      if (s && s.uid === player.uid && s.paymentStatus && s.paymentStatus !== 'exempt') {
        prevPaid = Boolean(s.paid); prevStatus = s.paymentStatus; prevMethod = s.paymentMethod;
      }
    });
    for (const bench of [data.benchA, data.benchB]) {
      const f = Array.isArray(bench) ? bench.find((b) => b && b.uid === player.uid) : null;
      if (f && f.paymentStatus && f.paymentStatus !== 'exempt') { prevPaid = Boolean(f.paid); prevStatus = f.paymentStatus; prevMethod = f.paymentMethod; }
    }
    const updates = {
      [`slots.${slotKey}`]: {
        ...strip(player),
        paid: isTargetExempt ? true : prevPaid,
        paymentStatus: isTargetExempt ? 'exempt' : (prevStatus || 'unpaid'),
        ...(prevMethod ? { paymentMethod: prevMethod } : {}),
        joinedAt: serverTimestamp(),
      },
      updatedAt: serverTimestamp(),
    };
    const cur = { ...(data.slots || {}) };
    Object.entries(cur).forEach(([k, s]) => {
      if (s && s.uid === player.uid && k !== slotKey) { delete cur[k]; updates[`slots.${k}`] = deleteField(); }
    });
    cur[slotKey] = { uid: player.uid };
    const r = (data.reserves || []).filter((x) => x && x.uid !== player.uid);
    const a = (data.benchA || []).filter((x) => x && x.uid && x.uid !== player.uid);
    const b = (data.benchB || []).filter((x) => x && x.uid && x.uid !== player.uid);
    if (r.length !== (data.reserves || []).length) updates.reserves = r;
    if (a.length !== (data.benchA || []).length) updates.benchA = a;
    if (b.length !== (data.benchB || []).length) updates.benchB = b;
    updates.joinedPlayersCount = Object.keys(cur).filter((k) => cur[k]?.uid).length + a.length + b.length;
    tx.update(ref, updates);
  });
}

export async function leaveMatchSlot(db, matchId, slotKey, userId) {
  const ref = doc(db, 'matches', matchId);
  await runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    const slotData = data.slots[slotKey];
    const leaving = slotData?.uid || userId;
    const updates = { updatedAt: serverTimestamp() };
    const slots = { ...data.slots }; delete slots[slotKey];
    const A = [...(data.benchA || [])]; const B = [...(data.benchB || [])]; const R = [...(data.reserves || [])];
    let promoted = null;
    if (slotKey.startsWith('A_')) {
      const i = A.findIndex((p) => p && p.uid && p.uid !== leaving);
      if (i !== -1) { promoted = A.splice(i, 1)[0]; updates.benchA = A; }
    } else if (slotKey.startsWith('B_')) {
      const i = B.findIndex((p) => p && p.uid && p.uid !== leaving);
      if (i !== -1) { promoted = B.splice(i, 1)[0]; updates.benchB = B; }
    }
    if (!promoted) {
      const i = R.findIndex((p) => p && p.uid && p.uid !== leaving);
      if (i !== -1) { promoted = R.splice(i, 1)[0]; updates.reserves = R; }
    }
    if (promoted) {
      const v = strip({ uid: promoted.uid, name: promoted.name || 'Oyuncu', avatar: promoted.avatar, position: slotData?.position || promoted.position || slotKey, paid: false, paymentStatus: 'unpaid', joinedAt: new Date().toISOString() });
      slots[slotKey] = v; updates[`slots.${slotKey}`] = v;
    } else {
      updates[`slots.${slotKey}`] = deleteField();
    }
    updates.joinedPlayersCount = Object.keys(slots).filter((k) => slots[k]?.uid).length + A.length + B.length;
    tx.update(ref, updates);
  });
}

export async function joinMatchReserve(db, matchId, player) {
  const ref = doc(db, 'matches', matchId);
  await runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    const cur = Array.isArray(data.reserves) ? data.reserves : [];
    tx.update(ref, { reserves: [...cur, strip({ ...player, joinedAt: new Date().toISOString() })], updatedAt: serverTimestamp() });
  });
}

export async function leaveMatchReserve(db, matchId, userId) {
  const ref = doc(db, 'matches', matchId);
  await runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    tx.update(ref, { reserves: (data.reserves || []).filter((r) => r.uid !== userId), updatedAt: serverTimestamp() });
  });
}

export async function joinTeamBench(db, matchId, team, player) {
  const ref = doc(db, 'matches', matchId);
  await runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    const key = team === 'A' ? 'benchA' : 'benchB'; const other = team === 'A' ? 'benchB' : 'benchA';
    const cur = data[key] || []; const oth = data[other] || [];
    let paid = false; let status = 'unpaid'; let method = 'cash';
    const updates = { updatedAt: serverTimestamp() };
    const slots = { ...(data.slots || {}) };
    Object.entries(slots).forEach(([k, s]) => {
      if (s && s.uid === player.uid) {
        if (s.paymentStatus && s.paymentStatus !== 'exempt') { paid = Boolean(s.paid); status = s.paymentStatus; method = s.paymentMethod || 'cash'; }
        delete slots[k]; updates[`slots.${k}`] = deleteField();
      }
    });
    const nb = [...cur, { uid: player.uid, name: player.name, position: player.position || 'Yedek', joinedAt: Date.now(), paid, paymentStatus: status, paymentMethod: method }];
    const no = oth.filter((p) => p && p.uid !== player.uid);
    updates[key] = nb; updates[other] = no;
    const r = (data.reserves || []).filter((x) => x && x.uid !== player.uid);
    if (r.length !== (data.reserves || []).length) updates.reserves = r;
    updates.joinedPlayersCount = Object.keys(slots).filter((k) => slots[k]?.uid).length + nb.length + no.length;
    tx.update(ref, updates);
  });
}

export async function assignBenchPlayerToSlot(db, matchId, team, playerUid, slotKey) {
  const ref = doc(db, 'matches', matchId);
  await runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    const key = team === 'A' ? 'benchA' : 'benchB';
    const bench = data[key] || [];
    const bp = bench.find((p) => p.uid === playerUid);
    const updates = {};
    const occ = data.slots?.[slotKey];
    const nb = bench.filter((p) => p.uid !== playerUid);
    if (occ && occ.uid && occ.uid !== playerUid) {
      nb.push({ uid: occ.uid, name: occ.name, position: occ.position || 'Yedek', joinedAt: occ.joinedAt || Date.now(), paid: occ.paid ?? false, paymentStatus: occ.paymentStatus ?? 'unpaid', paymentMethod: occ.paymentMethod ?? 'cash' });
    }
    updates[key] = nb;
    updates[`slots.${slotKey}`] = { uid: bp.uid, name: bp.name, position: bp.position || slotKey, joinedAt: bp.joinedAt || Date.now(), paid: bp.paid ?? false, paymentStatus: bp.paymentStatus ?? 'unpaid', paymentMethod: bp.paymentMethod ?? 'cash' };
    updates.updatedAt = serverTimestamp();
    tx.update(ref, updates);
  });
}

export async function moveSlotToBench(db, matchId, team, slotKey) {
  const ref = doc(db, 'matches', matchId);
  await runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    const occ = data.slots[slotKey];
    const key = team === 'A' ? 'benchA' : 'benchB';
    const bench = data[key] || [];
    const bp = { uid: occ.uid, name: occ.name, position: occ.position || 'Yedek', joinedAt: occ.joinedAt || Date.now(), paid: occ.paymentStatus === 'exempt' ? false : (occ.paid ?? false), paymentStatus: occ.paymentStatus === 'exempt' ? 'unpaid' : (occ.paymentStatus ?? 'unpaid'), paymentMethod: occ.paymentMethod ?? 'cash' };
    tx.update(ref, { [`slots.${slotKey}`]: deleteField(), [key]: [...bench.filter((p) => p.uid !== occ.uid), bp], updatedAt: serverTimestamp() });
  });
}

export async function leaveMatchSquad(db, matchId, playerUid) {
  const ref = doc(db, 'matches', matchId);
  await runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    const updates = { updatedAt: serverTimestamp() };
    Object.entries(data.slots || {}).forEach(([k, s]) => { if (s && s.uid === playerUid) updates[`slots.${k}`] = deleteField(); });
    for (const f of ['benchA', 'benchB', 'reserves']) {
      if (data[f] && data[f].some((p) => p.uid === playerUid)) updates[f] = data[f].filter((p) => p.uid !== playerUid);
    }
    const remaining = [
      ...Object.values(data.slots || {}).filter((s) => s && s.uid && s.uid !== playerUid),
      ...(data.benchA || []).filter((p) => p && p.uid && p.uid !== playerUid),
      ...(data.benchB || []).filter((p) => p && p.uid && p.uid !== playerUid),
    ];
    updates.joinedPlayersCount = remaining.length;
    tx.update(ref, updates);
  });
}

export async function requestJoinMatch(db, matchId, slotKey, player) {
  const ref = doc(db, 'matches', matchId);
  await runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    const existing = Array.isArray(data.joinRequests) ? data.joinRequests : [];
    const team = slotKey.startsWith('A_') ? 'A' : slotKey.startsWith('B_') ? 'B' : undefined;
    tx.update(ref, {
      joinRequests: [...existing, strip({ userId: player.id, name: player.name, position: player.position, slotKey, team, createdAt: new Date().toISOString() })],
      updatedAt: serverTimestamp(),
    });
  });
}

export async function respondToMatchJoinRequest(db, matchId, requesterId, accept) {
  const ref = doc(db, 'matches', matchId);
  await runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    const reqs = data.joinRequests || [];
    const target = reqs.find((r) => r && r.userId === requesterId);
    const updates = { joinRequests: reqs.filter((r) => r && r.userId !== requesterId), updatedAt: serverTimestamp() };
    if (accept) {
      const v = { uid: target.userId, name: target.name, position: target.position || target.slotKey, paid: false, paymentStatus: 'unpaid', joinedAt: new Date().toISOString() };
      updates[`slots.${target.slotKey}`] = v;
    }
    tx.update(ref, updates);
  });
}

export async function updateSlotPayment(db, matchId, slotKey, paid, paymentStatus, paymentMethod) {
  const ref = doc(db, 'matches', matchId);
  if (slotKey.startsWith('BENCH_A_') || slotKey.startsWith('BENCH_B_')) {
    const isA = slotKey.startsWith('BENCH_A_');
    const uid = slotKey.replace(isA ? 'BENCH_A_' : 'BENCH_B_', '');
    await runTransaction(db, async (tx) => {
      const data = (await tx.get(ref)).data();
      const bench = isA ? (data.benchA || []) : (data.benchB || []);
      tx.update(ref, {
        [isA ? 'benchA' : 'benchB']: bench.map((bp) => (bp.uid === uid ? { ...bp, paid, ...(paymentStatus !== undefined ? { paymentStatus } : {}), ...(paymentMethod !== undefined ? { paymentMethod } : {}) } : bp)),
        updatedAt: serverTimestamp(),
      });
    });
    return;
  }
  const updates = { [`slots.${slotKey}.paid`]: paid, updatedAt: serverTimestamp() };
  if (paymentStatus !== undefined) updates[`slots.${slotKey}.paymentStatus`] = paymentStatus;
  if (paymentMethod !== undefined) updates[`slots.${slotKey}.paymentMethod`] = paymentMethod;
  await runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data.slots?.[slotKey]?.uid) return;
    tx.update(ref, updates);
  });
}

export async function saveMatchRating(db, matchId, r) {
  await runTransaction(db, async (tx) => {
    const target = r.ratedPlayerId;
    const ratingRef = doc(db, 'ratings', `${matchId}_${r.userId}_${target}`);
    const existing = await tx.get(ratingRef);
    const userRef = doc(db, 'users', target);
    const userSnap = await tx.get(userRef);
    const isUpdate = existing.exists();
    const prevVal = isUpdate ? existing.data().rating : 0;
    const prevMvp = isUpdate ? Boolean(existing.data().isMvp) : false;
    const nowMvp = Boolean(r.isMvp);
    tx.set(ratingRef, strip({ matchId, ...r, isMvp: nowMvp, updatedAt: serverTimestamp(), ...(!isUpdate ? { createdAt: serverTimestamp() } : {}) }), { merge: true });
    const u = userSnap.data();
    const cur = typeof u.rating === 'number' ? u.rating : 5;
    const prevCount = typeof u.stats?.ratingsCount === 'number' ? u.stats.ratingsCount : (typeof u.stats?.ratingCount === 'number' ? u.stats.ratingCount : 0);
    const prevSum = typeof u.stats?.ratingSum === 'number' ? u.stats.ratingSum : (prevCount > 0 ? cur * prevCount : 0);
    let newCount = prevCount; let newSum = prevSum;
    if (isUpdate && prevCount > 0) newSum = Math.max(0, prevSum - prevVal + r.rating);
    else { newCount = prevCount + 1; newSum = prevSum + r.rating; }
    const newRating = Number(Math.max(1, Math.min(10, newSum / Math.max(1, newCount))).toFixed(1));
    let delta = 0;
    if ((r.comment || '').includes('tag_rough') || r.rating < 5) delta = -2;
    else if ((r.comment || '').includes('tag_fair_play') || r.rating >= 8) delta = 1;
    const curRel = typeof u.stats?.reliabilityScore === 'number' ? u.stats.reliabilityScore : 100;
    const newRel = isUpdate ? curRel : Math.max(50, Math.min(100, curRel + delta));
    const curMvp = typeof u.stats?.mvpCount === 'number' ? u.stats.mvpCount : 0;
    let newMvp = curMvp;
    if (nowMvp && !prevMvp) newMvp = curMvp + 1;
    else if (!nowMvp && isUpdate && prevMvp) newMvp = Math.max(0, curMvp - 1);
    tx.update(userRef, {
      rating: newRating,
      'stats.ratingsCount': newCount,
      'stats.ratingSum': Number(newSum.toFixed(2)),
      'stats.mvpCount': newMvp,
      'stats.reliabilityScore': newRel,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function updatePlayerStatsAfterScore(db, uid, result, conceded) {
  const s = { 'stats.matchesPlayed': increment(1), updatedAt: serverTimestamp() };
  if (result === 'win') s['stats.wins'] = increment(1);
  if (result === 'loss') s['stats.losses'] = increment(1);
  if (result === 'draw') s['stats.draws'] = increment(1);
  if (conceded === 0) s['stats.cleanSheets'] = increment(1);
  await updateDoc(doc(db, 'users', uid), s);
}

export async function updateUserReliability(db, uid, penalty) {
  const ref = doc(db, 'users', uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const cur = snap.data()?.stats?.reliabilityScore ?? 100;
    tx.update(ref, { 'stats.reliabilityScore': Math.max(0, cur - penalty), updatedAt: serverTimestamp() });
  });
}

export async function createUserProfile(db, uid, data) {
  await setDoc(doc(db, 'users', uid), {
    name: data.name, city: 'İstanbul', position: 'Orta Saha', level: 'Eğlence', role: 'user', isBanned: false,
    rating: 5.0, reliability: 100, isLookingForMatch: false, bio: 'Merhaba',
    stats: { goals: 0, assists: 0, matchesPlayed: 0, wins: 0, losses: 0, draws: 0, mvpCount: 0, reliabilityScore: 100, cleanSheets: 0, ratingSum: 0, ratingsCount: 0 },
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }, { merge: true });
  if (data.email || data.phone) {
    await setDoc(doc(db, 'users', uid, 'private', 'profile'), {
      ...(data.email ? { email: data.email } : {}), ...(data.phone ? { phone: data.phone } : {}), updatedAt: serverTimestamp(),
    }, { merge: true });
  }
}

// dbService.migratePrivateProfile
export async function migratePrivateProfile(db, uid, legacy) {
  await setDoc(doc(db, 'users', uid, 'private', 'profile'), { ...legacy, migratedAt: serverTimestamp() }, { merge: true });
  const removal = {};
  for (const k of Object.keys(legacy)) removal[k] = deleteField();
  await updateDoc(doc(db, 'users', uid), removal);
}
