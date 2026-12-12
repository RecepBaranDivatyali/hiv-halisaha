// Web sitesini gerçek veritabanına dokunmadan, bilgisayardaki Firebase emülatörüne karşı uçtan uca dener.
// Nasıl çalıştırılır: tests/web-e2e/README.md
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:5055';
const FS = 'http://127.0.0.1:8080/v1/projects/hivhalisaha/databases/(default)/documents';
const run = Date.now().toString(36);
const mail = (n) => `${n}-${run}@test.local`;

async function fsGet(path) {
  const r = await fetch(`${FS}/${path}`, { headers: { Authorization: 'Bearer owner' } });
  return r.ok ? r.json() : null;
}
async function matchOf(orgName) {
  const r = await fetch(`${FS}/matches?pageSize=200`, { headers: { Authorization: 'Bearer owner' } });
  const docs = (await r.json()).documents || [];
  return docs.find((d) => JSON.stringify(d.fields.slots || {}).includes(orgName));
}
const slotsOf = (m) => Object.fromEntries(Object.entries(m.fields.slots.mapValue.fields || {}).map(([k, v]) => [k, {
  name: v.mapValue.fields.name?.stringValue, paymentStatus: v.mapValue.fields.paymentStatus?.stringValue,
}]));

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true });

async function newPage(name) {
  const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, locale: 'tr-TR' });
  await ctx.route('**/*', (route) => {
    const u = route.request().url();
    return /^(http:\/\/(127\.0\.0\.1|localhost)|data:|blob:)/.test(u) ? route.continue() : route.abort();
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${name}] sayfa hatası:`, e.message.slice(0, 200)));
  page.on('dialog', (d) => d.accept());
  return page;
}
const vis = (p, text, exact = true) => p.getByText(text, { exact }).filter({ visible: true }).first();
const bodyText = async (p) => (await p.locator('body').innerText()).replace(/\n+/g, ' | ');

async function openLogin(p) {
  await p.goto(BASE + '/onboarding', { waitUntil: 'load' });
  await p.waitForTimeout(2000);
  if (await p.getByText('ATLA', { exact: true }).count()) await p.getByText('ATLA', { exact: true }).click();
  await p.waitForURL(/login/, { timeout: 15000 });
}
async function register(p, name, email) {
  await openLogin(p);
  await p.getByText(/kayıt ol/i).last().click();
  await p.getByPlaceholder('Ad Soyad').fill(name);
  await p.getByPlaceholder('E-posta', { exact: true }).fill(email);
  await p.getByPlaceholder('Şifre (En az 6 karakter)').fill('test1234');
  await p.getByPlaceholder('Şifre Tekrar').fill('test1234');
  await p.getByText('Şehir Seçin').click();
  await p.getByText('İstanbul', { exact: true }).click();
  await p.getByRole('checkbox').first().click();
  await p.getByText('DEVAM ET', { exact: true }).click();
  await p.getByText('Orta Saha', { exact: true }).click();
  await p.getByText('DEVAM ET', { exact: true }).click();
  await p.getByText('Orta', { exact: true }).click();
  await p.getByText('KAYDI TAMAMLA', { exact: true }).click();
  await p.waitForURL((u) => !u.pathname.includes('register'), { timeout: 20000 });
  await p.waitForTimeout(2500);
}
async function openRoom(p) {
  await vis(p, 'Maçlar').click(); await p.waitForTimeout(2500);
  await vis(p, 'MAÇ ODASI').click(); await p.waitForTimeout(4000);
}
async function clickSlot(p, label) {
  const el = p.getByText(new RegExp('^' + label + '$', 'i')).filter({ visible: true }).first();
  await el.scrollIntoViewIfNeeded();
  const box = await el.boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y - 30);
}
const step = (s) => console.log('✓', s);

const ORG = `Organizatör ${run}`;
try {
  // 1. Organizatör kayıt olur, e-postası herkese açık profilde değil gizli bölümde durur
  const org = await newPage('organizatör');
  await register(org, ORG, mail('org'));
  step('Organizatör kayıt oldu');

  // 2. Maç oluşturur
  await vis(org, 'MAÇ OLUŞTUR').click(); await org.waitForTimeout(2000);
  await vis(org, '21:00 - 22:00').click();
  await vis(org, '7v7').click();
  await vis(org, 'MAÇ İLANINI KAYDET').click(); await org.waitForTimeout(5000);
  const m0 = await matchOf(ORG); assert.ok(m0, 'maç oluşmadı');
  step('Maç oluşturuldu');

  // 3. Oyuncu kayıt olur, kaleye geçer, sahada nakit öder
  const p1 = await newPage('oyuncu');
  await register(p1, `Oyuncu ${run}`, mail('oyuncu'));
  await openRoom(p1);
  await clickSlot(p1, 'kaleci'); await p1.waitForTimeout(2500);
  if (await p1.getByText('Sonra', { exact: true }).filter({ visible: true }).count()) await vis(p1, 'Sonra').click();
  await p1.getByText(/iban\s*\/\s*nak/i).filter({ visible: true }).last().click(); await p1.waitForTimeout(1500);
  await vis(p1, 'SAHADA NAKİT ÖDEYECEĞİM').click(); await p1.waitForTimeout(2500);
  let s = slotsOf(await matchOf(ORG));
  assert.equal(s.A_KALECI?.paymentStatus, 'cash_on_pitch');
  step('Oyuncu kaleye geçti ve sahada nakit ödeyeceğini bildirdi');

  // 4. Organizatör ödemeyi onaylar
  await openRoom(org);
  await org.getByText(/sahada nak/i).filter({ visible: true }).first().click(); await org.waitForTimeout(1500);
  await org.getByText(/Ödendi Olarak Onayla/).filter({ visible: true }).first().click(); await org.waitForTimeout(2500);
  s = slotsOf(await matchOf(ORG));
  assert.equal(s.A_KALECI?.paymentStatus, 'paid');
  step('Organizatör ödemeyi onayladı');

  // 5. İkinci oyuncu yedek kulübesine girer
  const p2 = await newPage('yedek');
  await register(p2, `Yedek ${run}`, mail('yedek'));
  await openRoom(p2);
  await p2.getByText(/YEDEK KULÜBESİNE KATIL/).filter({ visible: true }).first().click(); await p2.waitForTimeout(3000);
  step('İkinci oyuncu yedek kulübesine girdi');

  // 6. Kaledeki oyuncu ayrılır, yedekteki otomatik kaleye geçer
  await p1.reload({ waitUntil: 'load' }); await p1.waitForTimeout(4000);
  const row = p1.getByText(/\(Siz\)$/).filter({ visible: true }).last();
  await row.scrollIntoViewIfNeeded(); const box = await row.boundingBox();
  await p1.mouse.click(375, box.y + 10); await p1.waitForTimeout(1500);
  await vis(p1, 'Kadrodan Ayrıl').click(); await p1.waitForTimeout(3000);
  s = slotsOf(await matchOf(ORG));
  assert.equal(s.A_KALECI?.name, `Yedek ${run}`);
  step('Kaledeki oyuncu ayrıldı, yedekteki oyuncu otomatik kaleye geçti');

  // 7. Yedek oyuncu IBAN kaydeder; IBAN herkese açık profilde görünmez
  await p2.goto(BASE + '/', { waitUntil: 'load' }); await p2.waitForTimeout(4000);
  await vis(p2, 'Profil').click(); await p2.waitForTimeout(2500);
  await p2.getByText(/iban/i).filter({ visible: true }).first().click(); await p2.waitForTimeout(2500);
  await vis(p2, 'Banka Seçiniz...').click(); await p2.waitForTimeout(800);
  await p2.getByText(/Ziraat/i).filter({ visible: true }).first().click();
  await p2.getByPlaceholder('TR00 0000 0000 0000 0000 0000 00').fill('TR330006100519786457841326');
  await p2.getByText(/kaydet/i).filter({ visible: true }).last().click(); await p2.waitForTimeout(3000);
  const users = (await (await fetch(`${FS}/users?pageSize=300`, { headers: { Authorization: 'Bearer owner' } })).json()).documents;
  const me = users.find((u) => u.fields.name?.stringValue === `Yedek ${run}`);
  assert.ok(me && !me.fields.iban && !me.fields.email, 'IBAN veya e-posta herkese açık profilde');
  const priv = await fsGet(me.name.split('/documents/')[1] + '/private/profile');
  assert.ok(priv?.fields?.iban, 'IBAN gizli bölüme yazılmadı');
  step('IBAN gizli bölüme kaydedildi, herkese açık profilde görünmüyor');

  console.log('\nTüm adımlar başarılı.');
} catch (e) {
  console.error('\nBAŞARISIZ:', e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
