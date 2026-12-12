import assert from 'node:assert/strict';
// Firestore güvenlik kuralları testleri.
// Çalıştırma (depo kökünden):  npm run test:rules
// Firestore emülatörünü başlatır, kuralları yükler ve iki şeyi kontrol eder:
//   1) Uygulamanın gerçek akışları (katılma, ayrılma, yedek, ödeme, puanlama...) hâlâ çalışıyor mu?
//   2) Bilinen kötüye kullanım yolları kapalı mı?
import { test, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, addDoc, getDocs, collectionGroup, serverTimestamp, deleteField,
} from 'firebase/firestore';
import * as flows from './flows.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const rules = fs.readFileSync(path.join(here, '..', '..', 'firestore.rules'), 'utf8');
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');

let env;
const as = (uid, token = {}) => env.authenticatedContext(uid, token).firestore();
const admin = () => as('admin1', { admin: true });

const baseMatch = () => ({
  arena: 'Saha', city: 'Ankara', dateTime: '2026-12-20 20:00', mode: '7v7', status: 'active',
  organizerId: 'org', captainAId: 'org', totalRequiredPlayers: 14,
  slots: {
    A_OS_ORTA: { uid: 'org', name: 'Org', paid: true, paymentStatus: 'paid' },
    A_FV: { uid: 'victim', name: 'Kurban', paid: false, paymentStatus: 'unpaid' },
  },
  benchA: [], benchB: [], reserves: [], joinRequests: [], joinedPlayersCount: 2,
});

const user = (extra = {}) => ({
  name: 'Oyuncu', role: 'user', isBanned: false, rating: 7,
  stats: { ratingsCount: 3, ratingSum: 21, reliabilityScore: 90, mvpCount: 0, matchesPlayed: 3, wins: 1, losses: 1, draws: 1, cleanSheets: 0 },
  ...extra,
});

async function seed(fn) {
  await env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));
}

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'hiv-rules-test', firestore: { rules, host, port: Number(port) } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (db) => {
    for (const uid of ['org', 'victim', 'p1', 'p2', 'attacker', 'capB']) await setDoc(doc(db, 'users', uid), user());
    await setDoc(doc(db, 'users', 'victim'), user({ email: 'kurban@example.com', phone: '5550000000', iban: 'TR000000' }));
    await setDoc(doc(db, 'matches', 'm1'), baseMatch());
    await setDoc(doc(db, 'clubs', 'c1'), { name: 'Kulüp', captainId: 'org', members: ['org'], points: 10, joinPolicy: 'open' });
  });
});

// ───────────── 1) Gerçek akışlar çalışmaya devam etmeli ─────────────

test('oyuncu boş mevkiye katılır, mevki değiştirir ve ayrılır', async () => {
  const db = as('p1');
  await assertSucceeds(flows.joinMatchSlot(db, 'm1', 'A_KALECI', { uid: 'p1', name: 'P1' }));
  await assertSucceeds(flows.joinMatchSlot(db, 'm1', 'A_DEFANS', { uid: 'p1', name: 'P1' }));
  await assertSucceeds(flows.leaveMatchSlot(db, 'm1', 'A_DEFANS', 'p1'));
});

test('mevkiden ayrılınca kulübedeki oyuncu otomatik terfi eder', async () => {
  await seed(async (db) => {
    await updateDoc(doc(db, 'matches', 'm1'), {
      'slots.A_KALECI': { uid: 'p1', name: 'P1', paid: false, paymentStatus: 'unpaid' },
      benchA: [{ uid: 'p2', name: 'P2', joinedAt: 1, paid: false, paymentStatus: 'unpaid', paymentMethod: 'cash' }],
    });
  });
  await assertSucceeds(flows.leaveMatchSlot(as('p1'), 'm1', 'A_KALECI', 'p1'));
  const snap = await getDoc(doc(admin(), 'matches', 'm1'));
  if (snap.data().slots.A_KALECI.uid !== 'p2') throw new Error('terfi olmadı');
});

test('mevkiden ayrılınca yedek sıradaki oyuncu terfi eder', async () => {
  await seed(async (db) => {
    await updateDoc(doc(db, 'matches', 'm1'), {
      'slots.A_KALECI': { uid: 'p1', name: 'P1', paid: false, paymentStatus: 'unpaid' },
      reserves: [{ uid: 'p2', name: 'P2', joinedAt: 'x' }],
    });
  });
  await assertSucceeds(flows.leaveMatchSlot(as('p1'), 'm1', 'A_KALECI', 'p1'));
});

test('dolu maçta (14 oyuncu, kalabalık kulübe ve yedek) terfi ve katılma çalışır', async () => {
  const pos = ['KALECI', 'DEFANS', 'SOL', 'SAG', 'OS_ORTA', 'FV', 'ORTA'];
  await seed(async (db) => {
    const slots = {};
    let i = 0;
    for (const t of ['A', 'B']) for (const p of pos) {
      slots[`${t}_${p}`] = { uid: `u${i}`, name: `U${i}`, paid: i % 2 === 0, paymentStatus: i % 2 === 0 ? 'paid' : 'unpaid' };
      i++;
    }
    slots.A_KALECI = { uid: 'p1', name: 'P1', paid: false, paymentStatus: 'unpaid' };
    const many = (pfx, n) => Array.from({ length: n }, (_, k) => ({ uid: `${pfx}${k}`, name: `${pfx}${k}`, joinedAt: 'x', paid: false, paymentStatus: 'unpaid' }));
    await setDoc(doc(db, 'matches', 'm1'), {
      ...baseMatch(), slots, benchA: many('ba', 8), benchB: many('bb', 8), reserves: many('r', 15),
      joinRequests: Array.from({ length: 10 }, (_, k) => ({ userId: `j${k}`, name: `J${k}` })), joinedPlayersCount: 45,
    });
  });
  await assertSucceeds(flows.leaveMatchSlot(as('p1'), 'm1', 'A_KALECI', 'p1'));
  await assertSucceeds(flows.joinMatchReserve(as('p2'), 'm1', { uid: 'p2', name: 'P2' }));
  await assertSucceeds(flows.leaveMatchReserve(as('p2'), 'm1', 'p2'));
});

test('yedek sırasına girip çıkma', async () => {
  await assertSucceeds(flows.joinMatchReserve(as('p1'), 'm1', { uid: 'p1', name: 'P1' }));
  await assertSucceeds(flows.joinMatchReserve(as('p2'), 'm1', { uid: 'p2', name: 'P2' }));
  await assertSucceeds(flows.leaveMatchReserve(as('p1'), 'm1', 'p1'));
});

test('kulübeye geçme, kulübeden sahaya çıkma, sahadan kulübeye dönme', async () => {
  const db = as('p1');
  await assertSucceeds(flows.joinMatchSlot(db, 'm1', 'A_KALECI', { uid: 'p1', name: 'P1' }));
  await assertSucceeds(flows.joinTeamBench(db, 'm1', 'A', { uid: 'p1', name: 'P1' }));
  await assertSucceeds(flows.joinTeamBench(db, 'm1', 'B', { uid: 'p1', name: 'P1' }));
  await assertSucceeds(flows.assignBenchPlayerToSlot(db, 'm1', 'B', 'p1', 'B_KALECI'));
  await assertSucceeds(flows.moveSlotToBench(db, 'm1', 'B', 'B_KALECI'));
  await assertSucceeds(flows.leaveMatchSquad(db, 'm1', 'p1'));
});

test('kulübedeki oyuncu yedekten de çıkarak mevkiye katılır', async () => {
  await assertSucceeds(flows.joinMatchReserve(as('p1'), 'm1', { uid: 'p1', name: 'P1' }));
  await assertSucceeds(flows.joinTeamBench(as('p1'), 'm1', 'A', { uid: 'p1', name: 'P1' }));
  await assertSucceeds(flows.joinMatchSlot(as('p1'), 'm1', 'A_KALECI', { uid: 'p1', name: 'P1' }));
});

test('oyuncu kendi ödemesini "onay bekliyor" ve "sahada nakit" yapabilir', async () => {
  const db = as('victim');
  await assertSucceeds(flows.updateSlotPayment(db, 'm1', 'A_FV', false, 'pending_approval', 'iban'));
  await assertSucceeds(flows.updateSlotPayment(db, 'm1', 'A_FV', false, 'cash_on_pitch', 'cash'));
  await assertSucceeds(flows.joinTeamBench(db, 'm1', 'A', { uid: 'victim', name: 'Kurban' }));
  await assertSucceeds(flows.updateSlotPayment(db, 'm1', 'BENCH_A_victim', false, 'pending_approval', 'iban'));
});

test('ödemesi onaylanmış oyuncu mevki değiştirince "ödendi" bilgisi korunur', async () => {
  await assertSucceeds(flows.updateSlotPayment(as('org'), 'm1', 'A_FV', true, 'paid'));
  await assertSucceeds(flows.joinMatchSlot(as('victim'), 'm1', 'A_DEFANS', { uid: 'victim', name: 'Kurban' }));
});

test('kaleci ücretsizse oyuncu kaleye "muaf" olarak geçebilir', async () => {
  await seed(async (db) => updateDoc(doc(db, 'matches', 'm1'), { isGkFree: true }));
  await assertSucceeds(flows.joinMatchSlot(as('p1'), 'm1', 'A_KALECI', { uid: 'p1', name: 'P1' }));
});

test('katılım isteği gönderme ve organizatörün onaylaması', async () => {
  await assertSucceeds(flows.requestJoinMatch(as('p1'), 'm1', 'A_KALECI', { id: 'p1', name: 'P1' }));
  await assertSucceeds(flows.respondToMatchJoinRequest(as('org'), 'm1', 'p1', true));
});

test('organizatör ödemeyi onaylar ve oyuncuyu kulübeye alır', async () => {
  await assertSucceeds(flows.updateSlotPayment(as('org'), 'm1', 'A_FV', true, 'paid'));
  await assertSucceeds(flows.moveSlotToBench(as('org'), 'm1', 'A', 'A_FV'));
});

test('maç sonu puanlama: ilk puan ve puan güncelleme', async () => {
  await assertSucceeds(flows.saveMatchRating(as('p1'), 'm1', { userId: 'p1', ratedPlayerId: 'victim', rating: 9, isMvp: true }));
  await assertSucceeds(flows.saveMatchRating(as('p1'), 'm1', { userId: 'p1', ratedPlayerId: 'victim', rating: 4, isMvp: false }));
  await assertSucceeds(flows.saveMatchRating(as('p2'), 'm1', { userId: 'p2', ratedPlayerId: 'victim', rating: 2, comment: 'tag_rough' }));
});

test('maç sonu puanlama: istatistiği hiç olmayan eski profil', async () => {
  await seed(async (db) => setDoc(doc(db, 'users', 'victim'), { name: 'Eski', role: 'user', rating: 6 }));
  await assertSucceeds(flows.saveMatchRating(as('p1'), 'm1', { userId: 'p1', ratedPlayerId: 'victim', rating: 8 }));
});

test('skor girilince oyuncu istatistikleri birer artar', async () => {
  await assertSucceeds(flows.updatePlayerStatsAfterScore(as('org'), 'victim', 'win', 0));
  await assertSucceeds(flows.updatePlayerStatsAfterScore(as('org'), 'org', 'loss', 2));
  await seed(async (db) => setDoc(doc(db, 'users', 'p2'), { name: 'Yeni', role: 'user' }));
  await assertSucceeds(flows.updatePlayerStatsAfterScore(as('org'), 'p2', 'draw', 1));
});

test('oyuncu maçtan son anda çekilince kendi güvenilirlik puanını düşürür', async () => {
  await assertSucceeds(flows.updateUserReliability(as('p1'), 'p1', 15));
});

test('yeni kayıt: profil oluşturma (yeni ve eski uygulama sürümü)', async () => {
  await assertSucceeds(flows.createUserProfile(as('newbie'), 'newbie', { name: 'Yeni', email: 'yeni@example.com', phone: '5551112233' }));
  // Eski sürüm e-posta/telefonu hâlâ herkese açık profile yazıyor; geçiş döneminde izin veriliyor.
  await assertSucceeds(setDoc(doc(as('old'), 'users', 'old'), { name: 'Eski', role: 'user', isBanned: false, email: 'e@x.com', phone: '1', rating: 5 }));
});

test('profil düzenleme: oyuncu kendi bilgilerini günceller', async () => {
  await assertSucceeds(setDoc(doc(as('p1'), 'users', 'p1'), { name: 'Yeni Ad', bio: 'Merhaba', updatedAt: serverTimestamp() }, { merge: true }));
  // Giriş sırasında sunucudan okunan istatistiklerin aynen geri yazılması
  const cur = (await getDoc(doc(as('p1'), 'users', 'p1'))).data();
  await assertSucceeds(setDoc(doc(as('p1'), 'users', 'p1'), { stats: cur.stats, rating: cur.rating }, { merge: true }));
});

test('eski profildeki e-posta/telefon/IBAN gizli bölüme taşınır', async () => {
  await assertSucceeds(flows.migratePrivateProfile(as('victim'), 'victim', { email: 'kurban@example.com', phone: '5550000000', iban: 'TR000000' }));
  const pub = (await getDoc(doc(as('p1'), 'users', 'victim'))).data();
  assert.equal(pub.iban, undefined);
  assert.equal(pub.phone, undefined);
});

test('hassas bilgiler: sahibi kendi gizli profilini yazar ve okur', async () => {
  const ref = doc(as('p1'), 'users', 'p1', 'private', 'profile');
  await assertSucceeds(setDoc(ref, { email: 'p1@x.com', phone: '555', iban: 'TR11', ibanName: 'P Bir', bankName: 'Banka', updatedAt: serverTimestamp() }, { merge: true }));
  await assertSucceeds(getDoc(ref));
  // Eski alanları herkese açık profilden silme (göç)
  await assertSucceeds(updateDoc(doc(as('victim'), 'users', 'victim'), { email: deleteField(), phone: deleteField(), iban: deleteField() }));
});

test('admin: gizli profilleri toplu okur, yasak koyar ve kaldırır', async () => {
  await seed(async (db) => setDoc(doc(db, 'users', 'p1', 'private', 'profile'), { email: 'p1@x.com' }));
  await assertSucceeds(getDocs(collectionGroup(admin(), 'private')));
  await assertSucceeds(setDoc(doc(admin(), 'bans', 'p1'), { reason: 'spam', createdAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(admin(), 'users', 'p1'), { isBanned: true, banReason: 'spam' }));
  await assertSucceeds(getDoc(doc(as('p1'), 'bans', 'p1')));
  await assertSucceeds(deleteDoc(doc(admin(), 'bans', 'p1')));
});

test('sistem mesajı hazır metin anahtarıyla gönderilebilir', async () => {
  await assertSucceeds(addDoc(collection(as('p1'), 'conversations/match_m1/messages'), {
    senderId: 'system', senderName: 'Sistem', text: 'P2 yedekten kadroya geçti', i18nKey: 'db.sys.reservePromoted', i18nParams: { name: 'P2' }, type: 'system',
  }));
  await assertSucceeds(addDoc(collection(as('org'), 'conversations/match_m1/messages'), {
    senderId: 'system', senderName: 'Sistem', text: 'Saha seçildi', i18nKey: 'matchRoom.sys.pitchSelected', type: 'system',
  }));
});

test('puan kaydı: uygulamanın kullandığı kimlik biçimi', async () => {
  await assertSucceeds(setDoc(doc(as('p1'), 'ratings', 'm1_p1_victim'), { matchId: 'm1', userId: 'p1', ratedPlayerId: 'victim', rating: 8 }));
});

test('kulüp: üye kendi katılır, kaptan yönetir, maç sonu puanı eklenir', async () => {
  await assertSucceeds(updateDoc(doc(as('p1'), 'clubs', 'c1'), { members: ['org', 'p1'], membersCount: 2 }));
  await assertSucceeds(updateDoc(doc(as('org'), 'clubs', 'c1'), { name: 'Yeni Ad' }));
  await assertSucceeds(updateDoc(doc(as('org'), 'clubs', 'c1'), { points: 35 }));
});

// ───────────── 2) Kötüye kullanım yolları kapalı olmalı ─────────────

test('saldırı: başkasının puanını 0 yapmak', async () => {
  await assertFails(updateDoc(doc(as('attacker'), 'users', 'victim'), { rating: 0 }));
  await assertFails(updateDoc(doc(as('attacker'), 'users', 'victim'), { rating: 1, 'stats.ratingsCount': 4, 'stats.ratingSum': 0 }));
});

test('saldırı: başkasının güvenilirlik puanını 0 yapmak', async () => {
  await assertFails(updateDoc(doc(as('attacker'), 'users', 'victim'), { stats: { reliabilityScore: 0 } }));
  await assertFails(updateDoc(doc(as('attacker'), 'users', 'victim'), { 'stats.reliabilityScore': 0 }));
});

test('saldırı: başkasının istatistiklerini toplu artırmak/sıfırlamak', async () => {
  await assertFails(updateDoc(doc(as('attacker'), 'users', 'victim'), { 'stats.wins': 100 }));
  await assertFails(updateDoc(doc(as('attacker'), 'users', 'victim'), { 'stats.matchesPlayed': 0 }));
});

test('saldırı: kendi puanını 10 yapmak', async () => {
  await assertFails(updateDoc(doc(as('p1'), 'users', 'p1'), { rating: 10 }));
  await assertFails(updateDoc(doc(as('p1'), 'users', 'p1'), { 'stats.mvpCount': 50 }));
  await assertFails(setDoc(doc(as('fresh'), 'users', 'fresh'), { name: 'X', role: 'user', rating: 10 }));
});

test('saldırı: maçta olmayan kullanıcı kadroyu siler veya başkasını taşır', async () => {
  const db = as('attacker');
  await assertFails(updateDoc(doc(db, 'matches', 'm1'), { slots: {} }));
  await assertFails(updateDoc(doc(db, 'matches', 'm1'), { 'slots.A_FV': deleteField() }));
  await assertFails(updateDoc(doc(db, 'matches', 'm1'), {
    'slots.A_FV': deleteField(), 'slots.A_DEFANS': { uid: 'victim', name: 'Kurban', paid: false, paymentStatus: 'unpaid' },
  }));
  await assertFails(updateDoc(doc(db, 'matches', 'm1'), { 'slots.A_FV': { uid: 'attacker', name: 'Saldırgan', paid: false, paymentStatus: 'unpaid' } }));
});

test('saldırı: kadrodaki oyuncu başkasının yerini kendi değeriyle değiştirir', async () => {
  await seed(async (db) => updateDoc(doc(db, 'matches', 'm1'), { 'slots.A_KALECI': { uid: 'p1', name: 'P1', paid: false, paymentStatus: 'unpaid' } }));
  await assertFails(updateDoc(doc(as('p1'), 'matches', 'm1'), {
    'slots.A_KALECI': { uid: 'victim', name: 'Kurban', paid: false, paymentStatus: 'unpaid' },
    'slots.A_FV': { uid: 'p1', name: 'P1', paid: false, paymentStatus: 'pending_approval' },
  }));
});

test('saldırı: oyuncu kendine "ödendi" yazar', async () => {
  await assertFails(flows.updateSlotPayment(as('victim'), 'm1', 'A_FV', true, 'paid'));
  await assertFails(updateDoc(doc(as('victim'), 'matches', 'm1'), { payments: { victim: 'paid' } }));
  await assertFails(updateDoc(doc(as('p1'), 'matches', 'm1'), { 'slots.A_KALECI': { uid: 'p1', name: 'P1', paid: true, paymentStatus: 'paid' } }));
});

test('saldırı: muafiyet yokken kendini "muaf" yapmak', async () => {
  await assertFails(updateDoc(doc(as('p1'), 'matches', 'm1'), { 'slots.A_KALECI': { uid: 'p1', name: 'P1', paid: true, paymentStatus: 'exempt' } }));
});

test('saldırı: başkasını yedek/kulübe listesinden silmek veya sırayı değiştirmek', async () => {
  await seed(async (db) => updateDoc(doc(db, 'matches', 'm1'), {
    reserves: [{ uid: 'victim', name: 'K', joinedAt: '1' }, { uid: 'p2', name: 'P2', joinedAt: '2' }],
    benchA: [{ uid: 'victim', name: 'K', joinedAt: 1 }],
  }));
  const db = as('attacker');
  await assertFails(updateDoc(doc(db, 'matches', 'm1'), { reserves: [] }));
  await assertFails(updateDoc(doc(db, 'matches', 'm1'), { reserves: [{ uid: 'p2', name: 'P2', joinedAt: '2' }, { uid: 'victim', name: 'K', joinedAt: '1' }] }));
  await assertFails(updateDoc(doc(db, 'matches', 'm1'), { benchA: [] }));
  await assertFails(updateDoc(doc(db, 'matches', 'm1'), { reserves: [{ uid: 'victim', name: 'K', joinedAt: '1' }, { uid: 'p2', name: 'P2', joinedAt: '2' }, { uid: 'p9', name: 'Sahte' }] }));
});

test('saldırı: başkası adına katılım isteği eklemek veya silmek', async () => {
  await seed(async (db) => updateDoc(doc(db, 'matches', 'm1'), { joinRequests: [{ userId: 'victim', name: 'K', slotKey: 'A_KALECI' }] }));
  await assertFails(updateDoc(doc(as('attacker'), 'matches', 'm1'), { joinRequests: [] }));
  await assertFails(updateDoc(doc(as('attacker'), 'matches', 'm1'), { joinRequests: [{ userId: 'victim', name: 'K', slotKey: 'A_KALECI' }, { userId: 'p2', name: 'Sahte', slotKey: 'A_DEFANS' }] }));
});

test('saldırı: maçta "system" adına serbest metin yazmak', async () => {
  await assertFails(addDoc(collection(as('attacker'), 'conversations/match_m1/messages'), { senderId: 'system', text: 'Maç iptal edildi' }));
  await assertFails(addDoc(collection(as('attacker'), 'conversations/match_m1/messages'), { senderId: 'system', text: 'x', i18nKey: 'custom.evil' }));
});

test('saldırı: başkasının gizli profilini okumak veya yazmak', async () => {
  await seed(async (db) => setDoc(doc(db, 'users', 'victim', 'private', 'profile'), { iban: 'TR000000' }));
  await assertFails(getDoc(doc(as('attacker'), 'users', 'victim', 'private', 'profile')));
  await assertFails(setDoc(doc(as('attacker'), 'users', 'victim', 'private', 'profile'), { iban: 'TR999' }));
  await assertFails(getDocs(collectionGroup(as('attacker'), 'private')));
  await assertFails(setDoc(doc(as('p1'), 'users', 'p1', 'private', 'profile'), { role: 'admin' }));
});

test('saldırı: aynı maçta aynı kişiyi farklı kimliklerle tekrar tekrar puanlamak', async () => {
  await assertFails(addDoc(collection(as('attacker'), 'ratings'), { matchId: 'm1', userId: 'attacker', ratedPlayerId: 'victim', rating: 1 }));
  await assertFails(setDoc(doc(as('attacker'), 'ratings', 'm1_attacker_victim_2'), { matchId: 'm1', userId: 'attacker', ratedPlayerId: 'victim', rating: 1 }));
});

test('yasak: yasaklı kullanıcı yazamaz, profilini silip yasaksız yeniden açamaz', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'users', 'banned'), user({ isBanned: true, banReason: 'spam' }));
    await setDoc(doc(db, 'bans', 'banned'), { reason: 'spam' });
  });
  const db = as('banned');
  await assertFails(flows.joinMatchReserve(db, 'm1', { uid: 'banned', name: 'B' }));
  await assertFails(addDoc(collection(db, 'conversations/general_chat/messages'), { senderId: 'banned', text: 'selam' }));
  await assertFails(addDoc(collection(db, 'users/victim/notifications'), { title: 'x', body: 'y' }));
  await assertFails(setDoc(doc(db, 'users', 'banned'), { bio: 'x' }, { merge: true }));
  await assertFails(setDoc(doc(db, 'bans', 'banned'), { reason: '' }));
  // Hesap silme hakkı korunur (mağaza kuralı), ama yasak kaydı kaldığı için yeniden profil açılamaz.
  await assertSucceeds(deleteDoc(doc(db, 'users', 'banned')));
  await assertFails(setDoc(doc(db, 'users', 'banned'), { name: 'B', role: 'user', isBanned: false }));
});

test('yasak: eski usul (yalnızca profilde isBanned) yasaklı da yazamaz', async () => {
  await seed(async (db) => setDoc(doc(db, 'users', 'oldban'), user({ isBanned: true })));
  await assertFails(flows.joinMatchReserve(as('oldban'), 'm1', { uid: 'oldban', name: 'B' }));
});

test('yetki: kullanıcı kendine admin rolü veremez, ayarları değiştiremez', async () => {
  await assertFails(updateDoc(doc(as('p1'), 'users', 'p1'), { role: 'admin' }));
  await assertFails(setDoc(doc(as('p1'), 'settings', 'app'), { maintenance: true }));
  await assertFails(setDoc(doc(as('p1'), 'bans', 'victim'), { reason: 'x' }));
});

// ───────────── 3) Mağazadaki eski mobil sürümle uyum ─────────────
// Yeni kurallar, güncellenmemiş uygulamayı (1.0.4) bozmamalı. Eski sürüm e-posta,
// telefon ve IBAN'ı herkese açık kullanıcı belgesine yazar; admin yasaklamayı yalnızca
// isBanned alanıyla yapar.

test('eski sürüm: kayıt sırasında e-posta ve telefonu açık belgeye yazabilir', async () => {
  await assertSucceeds(setDoc(doc(as('newbie'), 'users', 'newbie'), {
    name: 'Yeni', city: 'İstanbul', position: 'Orta Saha', level: 'Eğlence', role: 'user', isBanned: false,
    rating: 5, reliability: 100, isLookingForMatch: false, bio: 'Merhaba',
    email: 'yeni@example.com', phone: '5551112233',
    stats: { goals: 0, assists: 0, matchesPlayed: 0, wins: 0, losses: 0, draws: 0, mvpCount: 0, reliabilityScore: 100, cleanSheets: 0, ratingSum: 0, ratingsCount: 0 },
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }, { merge: true }));
});

test('eski sürüm: profil düzenlerken IBAN ve telefonu açık belgeye yazabilir', async () => {
  await assertSucceeds(setDoc(doc(as('p1'), 'users', 'p1'), {
    iban: 'TR330006100519786457841326', ibanName: 'Oyuncu', bankName: 'Ziraat', phone: '5552223344', updatedAt: serverTimestamp(),
  }, { merge: true }));
});

test('eski admin paneli: yalnızca isBanned ile yasaklanan kullanıcı yazamaz', async () => {
  await assertSucceeds(updateDoc(doc(admin(), 'users', 'attacker'), { isBanned: true }));
  await assertFails(flows.joinMatchSlot(as('attacker'), 'm1', 'A_KALECI', { uid: 'attacker', name: 'A' }));
});
