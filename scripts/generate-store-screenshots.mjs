#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const SCRATCH_DIR =
  process.env.HIV_SCREENSHOT_SCRATCH ||
  path.join(os.tmpdir(), 'hiv-store-screenshots');

const TARGETS = [
  {
    id: 'ios',
    outDir: path.join(ROOT, 'store-assets', 'ios-appstore'),
    width: 1206,
    height: 2622,
    chromeWinHeight: 2800,
    isIos: true,
  },
  {
    id: 'android',
    outDir: path.join(ROOT, 'store-assets', 'android-play'),
    width: 1080,
    height: 1920,
    chromeWinHeight: 2100,
    isIos: false,
  },
];

function findBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Chrome veya Edge bulunamadı.');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function avatar(initials, accent = '#8eff71', darkText = true) {
  return `<div class="avatar" style="background:${accent};color:${
    darkText ? '#0A0D10' : '#FFFFFF'
  }">${escapeHtml(initials)}</div>`;
}

function renderScreen1() {
  return `
    <div class="app-topbar">
      <div class="brand-row">
        <div class="hiv-pill">HİV</div>
        <div>
          <div class="top-title">ODTÜ Mezunları Halı Saha</div>
          <div class="top-sub">Ankara • 7v7 • Bu Akşam 21:00</div>
        </div>
      </div>
      <div class="badge-green">SAHA HAZIR</div>
    </div>

    <div class="mode-strip">
      <span class="chip chip-active">2-3-1 Diziliş</span>
      <span class="chip">Çift Kaptan</span>
      <span class="chip">Taktik Gizli</span>
    </div>

    <div class="pitch-card">
      <div class="pitch-header">
        <span>TAKTİK SAHASI • A TAKIMI (7/7)</span>
        <span class="neon-txt">Kaleciler Ücretsiz</span>
      </div>
      <div class="pitch">
        <div class="pitch-midline"></div>
        <div class="pitch-circle"></div>
        <div class="pitch-box-top"></div>
        <div class="pitch-box-bot"></div>

        <div class="pitch-row">
          <div class="slot filled">
            ${avatar('BŞ', '#B4FF39')}
            <div class="slot-name">Burak Şahin</div>
            <div class="slot-pos">FV • 8.9</div>
          </div>
        </div>

        <div class="pitch-row">
          <div class="slot filled">
            ${avatar('CY', '#58A6FF', false)}
            <div class="slot-name">Caner Yılmaz</div>
            <div class="slot-pos">OS • 8.6</div>
          </div>
          <div class="slot captain">
            ${avatar('MK', '#B4FF39')}
            <div class="slot-name">Mert Kaya ★</div>
            <div class="slot-pos">OS • Kaptan</div>
          </div>
          <div class="slot filled">
            ${avatar('ED', '#34D399')}
            <div class="slot-name">Emre Demir</div>
            <div class="slot-pos">OS • 8.4</div>
          </div>
        </div>

        <div class="pitch-row">
          <div class="slot filled">
            ${avatar('OA', '#A78BFA', false)}
            <div class="slot-name">Oğuzhan A.</div>
            <div class="slot-pos">DF • 8.5</div>
          </div>
          <div class="slot filled">
            ${avatar('TA', '#FBBF24')}
            <div class="slot-name">Tuna Aydın</div>
            <div class="slot-pos">DF • 8.2</div>
          </div>
        </div>

        <div class="pitch-row">
          <div class="slot gk">
            ${avatar('KY', '#ff7351', false)}
            <div class="slot-name">Kaan Yıldız</div>
            <div class="slot-pos">KL • Ücretsiz</div>
          </div>
        </div>
      </div>
    </div>

    <div class="info-card">
      <div class="info-row">
        <div>
          <div class="info-label">Yedek Kulübesi (2 Oyuncu)</div>
          <div class="info-val">Selim Koç, Arda Y. • Otomatik Terfi Aktif</div>
        </div>
        <div class="badge-outline">OTOMATİK</div>
      </div>
    </div>

    <div class="bottom-cta">
      <div class="cta-btn">Kadroyu Onayla & Maç Sohbetini Aç</div>
    </div>
  `;
}

function renderScreen2() {
  return `
    <div class="app-topbar">
      <div class="brand-row">
        <div class="hiv-pill">HİV</div>
        <div>
          <div class="top-title">Maç & Oyuncu Radarı</div>
          <div class="top-sub">81 il ve ilçe canlı saha ağı</div>
        </div>
      </div>
      <div class="signal-on">● MAÇ ARIYORUM</div>
    </div>

    <div class="filter-row">
      <span class="chip chip-active">Ankara</span>
      <span class="chip chip-active">Bugün</span>
      <span class="chip chip-active">7v7</span>
      <span class="chip">KL</span>
      <span class="chip">DF</span>
      <span class="chip">OS</span>
    </div>

    <div class="match-card highlight-card">
      <div class="match-top">
        <span class="tag-coral">1 KALECİ EKSİK • ÜCRETSİZ</span>
        <span class="match-time">Bugün • 21:00</span>
      </div>
      <div class="match-title">Çankaya Spor Tesisleri</div>
      <div class="match-meta">Çankaya, Ankara • 7v7 • Sahası Hazır • Ort. Puan 8.3</div>
      <div class="match-foot">
        <div class="pos-badges">
          <span class="pos-pill need">KL (1)</span>
          <span class="pos-pill ok">13/14 Dolu</span>
        </div>
        <div class="join-btn">Hemen Katıl</div>
      </div>
    </div>

    <div class="match-card">
      <div class="match-top">
        <span class="tag-green">2 OYUNCU EKSİK • 220 ₺</span>
        <span class="match-time">Yarın • 20:00</span>
      </div>
      <div class="match-title">ODTÜ Mezunları Halı Saha</div>
      <div class="match-meta">Çankaya, Ankara • 7v7 • Çift Kaptan • Yağış Yok 18°C</div>
      <div class="match-foot">
        <div class="pos-badges">
          <span class="pos-pill need">DF (1)</span>
          <span class="pos-pill need">OS (1)</span>
        </div>
        <div class="join-btn secondary">Odaya Gir</div>
      </div>
    </div>

    <div class="match-card">
      <div class="match-top">
        <span class="tag-blue">SAHA ARANIYOR • 6v6</span>
        <span class="match-time">Çarşamba • 22:00</span>
      </div>
      <div class="match-title">Ataköy Park Halı Saha</div>
      <div class="match-meta">Bakırköy, İstanbul • 6v6 • Güvenilirlik %95+</div>
      <div class="match-foot">
        <div class="pos-badges">
          <span class="pos-pill need">FV (1)</span>
          <span class="pos-pill ok">11/12 Dolu</span>
        </div>
        <div class="join-btn secondary">Odaya Gir</div>
      </div>
    </div>

    <div class="info-card">
      <div class="info-row">
        <div>
          <div class="info-label">Canlı Hava Durumu Uyarısı</div>
          <div class="info-val">Ankara Çankaya • 21:00 Açık, Rüzgar 8 km/s</div>
        </div>
        <div class="badge-green">UYGUN</div>
      </div>
    </div>
  `;
}

function renderScreen3() {
  const rows = [
    { init: 'KY', name: 'Kaan Yıldız (Kaleci)', status: 'Muaf (Kaleci)', cls: 'st-blue', amt: '0 ₺' },
    { init: 'MK', name: 'Mert Kaya (Kaptan)', status: 'Ödendi • IBAN', cls: 'st-green', amt: '220 ₺' },
    { init: 'CY', name: 'Caner Yılmaz', status: 'Ödendi • IBAN', cls: 'st-green', amt: '220 ₺' },
    { init: 'ED', name: 'Emre Demir', status: 'Onay Bekliyor', cls: 'st-amber', amt: '220 ₺' },
    { init: 'BŞ', name: 'Burak Şahin', status: 'Sahada Nakit', cls: 'st-gray', amt: '220 ₺' },
    { init: 'TA', name: 'Tuna Aydın', status: 'Ödenmedi', cls: 'st-coral', amt: '220 ₺' },
  ];

  return `
    <div class="app-topbar">
      <div class="brand-row">
        <div class="hiv-pill">HİV</div>
        <div>
          <div class="top-title">Saha Ödeme Defteri</div>
          <div class="top-sub">Komisyonsuz IBAN & Nakit Takibi</div>
        </div>
      </div>
      <div class="badge-green">%0 KOMİSYON</div>
    </div>

    <div class="iban-card">
      <div class="iban-top">
        <div>
          <div class="info-label">MAÇ ORGANİZATÖRÜ / KAPTAN</div>
          <div class="iban-owner">Mert Kaya • FAST Uyumlu</div>
        </div>
        <div class="price-big">220 ₺<span>/kişi</span></div>
      </div>
      <div class="iban-box">
        <span class="iban-num">TR42 0006 2000 •••• •••• 1482 01</span>
        <span class="copy-pill">IBAN Kopyala</span>
      </div>
      <div class="iban-rules">
        <span class="chip chip-active">✓ Kaleciler Ücretsiz</span>
        <span class="chip">✓ Otomatik Hesap</span>
      </div>
    </div>

    <div class="ledger-card">
      <div class="ledger-head">
        <span>OYUNCU ÖDEME LİSTESİ</span>
        <span class="neon-txt">10 / 12 Tamam</span>
      </div>
      ${rows
        .map(
          (r) => `
        <div class="ledger-row">
          <div class="ledger-left">
            ${avatar(r.init, '#242C36', false)}
            <div>
              <div class="ledger-name">${escapeHtml(r.name)}</div>
              <div class="ledger-amt">${escapeHtml(r.amt)}</div>
            </div>
          </div>
          <div class="status-pill ${r.cls}">${escapeHtml(r.status)}</div>
        </div>`
        )
        .join('')}
    </div>

    <div class="bottom-cta">
      <div class="cta-btn">"Ödedim" Bildirimi Gönder</div>
    </div>
  `;
}

function renderScreen4() {
  return `
    <div class="app-topbar">
      <div class="brand-row">
        <div class="hiv-pill">HİV</div>
        <div>
          <div class="top-title">Maç Sonu Oylama & MVP</div>
          <div class="top-sub">Çankaya Kartalları 6 - 4 Boran FC</div>
        </div>
      </div>
      <div class="badge-green">TAMAMLANDI</div>
    </div>

    <div class="mvp-hero">
      <div class="mvp-left">
        <div class="mvp-avatar">MK</div>
        <div>
          <div class="mvp-tag">★ MAÇIN MVP ADAYI</div>
          <div class="mvp-name">MERT KAYA #10</div>
          <div class="mvp-meta">Orta Saha • 2 Gol, 3 Asist</div>
        </div>
      </div>
      <div class="mvp-score">9.2</div>
    </div>

    <div class="rate-card">
      <div class="rate-head">
        <span>PERFORMANS PUANI</span>
        <span class="neon-txt">9.2 / 10</span>
      </div>
      <div class="slider-track">
        <div class="slider-fill" style="width:90%"></div>
        <div class="slider-thumb" style="left:88%"></div>
      </div>
      <div class="slider-labels">
        <span>1.0 Kötü</span>
        <span>5.5 Ortalama</span>
        <span class="neon-txt">10.0 Efsanevi</span>
      </div>
    </div>

    <div class="rate-card">
      <div class="rate-head">
        <span>OYUN TARZI ETİKETLERİ</span>
        <span class="info-label">En fazla 3 seç</span>
      </div>
      <div class="tag-grid">
        <span class="style-chip active">✓ Paslaşmayı Seven</span>
        <span class="style-chip active">✓ Centilmen / Fair Play</span>
        <span class="style-chip active">✓ Oyun Kurucu</span>
        <span class="style-chip">Mücadeleci</span>
        <span class="style-chip">Bitirici Golcü</span>
        <span class="style-chip">Savunma Duvarı</span>
      </div>
    </div>

    <div class="story-card">
      <div>
        <div class="story-title">9:16 Maç Hikaye Kartın Hazır</div>
        <div class="story-sub">Skor, MVP tacı ve istatistiklerle tek dokunuşta paylaş</div>
      </div>
      <div class="story-btn">Paylaş</div>
    </div>
  `;
}

function renderScreen5() {
  const clubs = [
    { rank: '#1', name: 'Çankaya Kartalları', city: 'Ankara', win: '%78', pts: '1.420 P', mine: true },
    { rank: '#2', name: 'Boran FC', city: 'Ankara', win: '%71', pts: '1.280 P', mine: false },
    { rank: '#3', name: 'Bostanlı Gücü', city: 'İzmir', win: '%69', pts: '1.215 P', mine: false },
    { rank: '#4', name: 'Beşiktaş Yıldızları', city: 'İstanbul', win: '%66', pts: '1.160 P', mine: false },
  ];

  return `
    <div class="app-topbar">
      <div class="brand-row">
        <div class="hiv-pill">HİV</div>
        <div>
          <div class="top-title">Kulüpler & Lig Sıralaması</div>
          <div class="top-sub">Meydan oku, 7v7 maç odası otomatik açılsın</div>
        </div>
      </div>
      <div class="badge-green">SEZON 4</div>
    </div>

    <div class="club-hero">
      <div class="club-hero-top">
        <div class="club-shield">ÇK</div>
        <div class="club-info">
          <div class="club-name">ÇANKAYA KARTALLARI</div>
          <div class="club-meta">Ankara • 18 Üye • Davet Kodu: <strong class="neon-txt">HIV-8492</strong></div>
        </div>
      </div>
      <div class="club-stats">
        <div class="cstat"><div class="cval neon-txt">%78</div><div class="clbl">Galibiyet</div></div>
        <div class="cstat"><div class="cval">34</div><div class="clbl">Maç</div></div>
        <div class="cstat"><div class="cval">#1</div><div class="clbl">Lig Sırası</div></div>
      </div>
    </div>

    <div class="filter-row">
      <span class="chip chip-active">Tümü</span>
      <span class="chip">Ankara</span>
      <span class="chip">İstanbul</span>
      <span class="chip">İzmir</span>
    </div>

    <div class="ledger-card">
      <div class="ledger-head">
        <span>KULÜP SIRALAMASI</span>
        <span class="neon-txt">Canlı Puan</span>
      </div>
      ${clubs
        .map(
          (c) => `
        <div class="club-row">
          <div class="club-row-left">
            <div class="rank-pill ${c.rank === '#1' ? 'r1' : ''}">${c.rank}</div>
            <div>
              <div class="ledger-name">${escapeHtml(c.name)}</div>
              <div class="ledger-amt">${escapeHtml(c.city)} • ${escapeHtml(c.win)} Galibiyet • ${escapeHtml(c.pts)}</div>
            </div>
          </div>
          <div class="${c.mine ? 'badge-outline' : 'challenge-btn'}">${
            c.mine ? 'Kulübüm' : 'Meydan Oku'
          }</div>
        </div>`
        )
        .join('')}
    </div>
  `;
}

function renderScreen6() {
  const stats = [
    { val: '42', lbl: 'Maç' },
    { val: '29', lbl: 'Galibiyet' },
    { val: '31', lbl: 'Gol' },
    { val: '24', lbl: 'Asist' },
    { val: '11', lbl: 'MVP' },
    { val: '8.9', lbl: 'Ortalama' },
  ];

  const badges = [
    'Demir Adam',
    'Altın Ayak',
    'Asist Kralı',
    'Centilmen',
    'MVP Seri',
    'Tam Dakik',
  ];

  return `
    <div class="app-topbar">
      <div class="brand-row">
        <div class="hiv-pill">HİV</div>
        <div>
          <div class="top-title">Oyuncu Karnesi</div>
          <div class="top-sub">Sezon istatistikleri ve güvenilirlik</div>
        </div>
      </div>
      <div class="badge-green">AKTİF</div>
    </div>

    <div class="profile-hero">
      <div class="profile-left">
        <div class="profile-avatar">MK</div>
        <div>
          <div class="mvp-name">Mert Kaya</div>
          <div class="mvp-meta">Orta Saha (OS) • Çankaya, Ankara</div>
          <div class="mvp-tag">Çankaya Kartalları Kaptanı</div>
        </div>
      </div>
      <div class="rating-box">
        <div class="rating-num">8.9</div>
        <div class="rating-sub">/ 10 PUAN</div>
      </div>
    </div>

    <div class="rel-card">
      <div class="rel-top">
        <div>
          <div class="info-label">GÜVENİLİRLİK SKORU</div>
          <div class="info-val">Son 20 maçta 0 geç iptal</div>
        </div>
        <div class="rel-score">%100</div>
      </div>
      <div class="rel-bar"><div class="rel-fill"></div></div>
    </div>

    <div class="stat-grid">
      ${stats
        .map(
          (s) => `
        <div class="stat-tile">
          <div class="stat-val">${escapeHtml(s.val)}</div>
          <div class="stat-lbl">${escapeHtml(s.lbl)}</div>
        </div>`
        )
        .join('')}
    </div>

    <div class="rate-card">
      <div class="rate-head">
        <span>BAŞARI ROZETLERİ (6 / 10)</span>
        <span class="neon-txt">4 Kilitli</span>
      </div>
      <div class="badge-grid">
        ${badges
          .map(
            (b) => `<div class="ach-pill"><span class="ach-dot">★</span>${escapeHtml(b)}</div>`
          )
          .join('')}
      </div>
    </div>
  `;
}

const SCREENS = [
  {
    file: '1-2d-taktik-saha.png',
    pill: '2D TAKTİK & KADRO',
    title: 'Kadronu 2D Sahada Kur, Maça Hazır Ol',
    sub: 'Hazır dizilişler, çift kaptan modu ve yedekten otomatik terfi',
    render: renderScreen1,
  },
  {
    file: '2-mac-ve-kaleci-bul.png',
    pill: 'CANLI MAÇ RADARI',
    title: 'Eksik Oyuncu ve Kaleci Derdi Bitti',
    sub: 'Şehir, ilçe, tarih, mevki ve puan aralığına göre maç veya oyuncu bul',
    render: renderScreen2,
  },
  {
    file: '3-komisyonsuz-iban-odeme.png',
    pill: 'KOMİSYONSUZ DEFTER',
    title: 'Kaptan IBAN & Saha Ücreti Tek Ekranda',
    sub: 'Komisyonsuz ödeme defteri, FAST IBAN kopyala ve kaleciler ücretsiz seçeneği',
    render: renderScreen3,
  },
  {
    file: '4-mvp-puanlama-hikaye.png',
    pill: 'MVP & HİKAYE KARTI',
    title: "Maçın MVP'sini Seç, Hikayede Paylaş",
    sub: '1-10 oyuncu puanlama, oyun tarzı etiketleri ve 9:16 hikaye kartı',
    render: renderScreen4,
  },
  {
    file: '5-kulupler-ve-siralama.png',
    pill: 'KULÜPLER & LİG',
    title: 'Kulübünü Kur, Rakip Takımlara Meydan Oku',
    sub: '8 haneli davet kodu, kulüp sıralaması ve otomatik 7v7 maç odası',
    render: renderScreen5,
  },
  {
    file: '6-profil-guvenilirlik-rozet.png',
    pill: 'OYUNCU KARNESİ',
    title: 'İstatistiklerin, Rozetlerin ve Güvenilirlik Puanın',
    sub: 'Gol, asist, MVP, 10 başarı rozeti ve güvenilirlik karnesi',
    render: renderScreen6,
  },
];

function buildHtml(screen, target) {
  const { width, height, isIos } = target;
  const u = isIos ? 1.0 : 0.78;
  const px = (v) => `${(v * u).toFixed(2)}px`;

  const phoneWidth = isIos ? 980 : 810;
  const phoneHeight = isIos ? 2040 : 1490;
  const headerPadTop = isIos ? 92 : 52;
  const headerPadBottom = isIos ? 48 : 30;

  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: #0A0D10;
    color: #F4F7FA;
    font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
  }

  .canvas {
    width: ${width}px;
    height: ${height}px;
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    background:
      radial-gradient(circle at 50% 0%, rgba(142, 255, 113, 0.16) 0%, rgba(10, 13, 16, 0) 48%),
      radial-gradient(circle at 50% 62%, rgba(180, 255, 57, 0.12) 0%, rgba(10, 13, 16, 0) 56%),
      linear-gradient(180deg, #0B1014 0%, #090C0F 100%);
  }

  .header {
    width: 100%;
    padding: ${headerPadTop}px ${px(72)} ${headerPadBottom}px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: ${px(18)};
  }

  .top-kicker {
    display: inline-flex;
    align-items: center;
    gap: ${px(10)};
    padding: ${px(10)} ${px(24)};
    border-radius: 999px;
    background: rgba(180, 255, 57, 0.12);
    border: 1px solid rgba(180, 255, 57, 0.38);
    color: #B4FF39;
    font-size: ${px(22)};
    font-weight: 800;
    letter-spacing: ${px(1.6)};
  }

  .headline {
    font-size: ${px(56)};
    line-height: 1.12;
    font-weight: 900;
    color: #FFFFFF;
    letter-spacing: -0.5px;
    max-width: ${width - 110}px;
  }

  .subheadline {
    font-size: ${px(30)};
    line-height: 1.32;
    font-weight: 500;
    color: #9FB0C3;
    max-width: ${width - 130}px;
  }

  .phone-shell {
    width: ${phoneWidth}px;
    height: ${phoneHeight}px;
    border-radius: ${isIos ? 116 : 74}px;
    padding: ${isIos ? 22 : 16}px;
    background: linear-gradient(145deg, #3A424D 0%, #1B2027 45%, #2B313B 100%);
    box-shadow:
      0 35px 90px rgba(0, 0, 0, 0.72),
      0 0 0 2px rgba(255, 255, 255, 0.09) inset;
    display: flex;
    flex-direction: column;
  }

  .phone-screen {
    flex: 1;
    width: 100%;
    height: 100%;
    border-radius: ${isIos ? 96 : 58}px;
    background: #0D1116;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    position: relative;
  }

  /* Status Bar */
  .status-bar {
    height: ${isIos ? 88 : 58}px;
    padding: ${isIos ? '26px 52px 0' : '16px 38px 0'};
    display: flex;
    align-items: center;
    justify-content: space-between;
    position: relative;
    flex-shrink: 0;
  }

  .sb-time {
    font-size: ${px(27)};
    font-weight: 700;
    color: #F4F7FA;
  }

  .dynamic-island {
    position: absolute;
    left: 50%;
    top: ${isIos ? 24 : 14}px;
    transform: translateX(-50%);
    width: 230px;
    height: 62px;
    border-radius: 999px;
    background: #000000;
    border: 1px solid rgba(255, 255, 255, 0.08);
    display: flex;
    align-items: center;
    justify-content: flex-end;
    padding-right: 20px;
  }
  .di-lens {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 35%, #2B4C7E 0%, #0A101D 65%, #000 100%);
  }

  .android-cam {
    position: absolute;
    left: 50%;
    top: 16px;
    transform: translateX(-50%);
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #000000;
    border: 2px solid #202730;
  }

  .sb-icons {
    display: flex;
    align-items: center;
    gap: ${px(12)};
    font-size: ${px(22)};
    font-weight: 700;
    color: #E2E8F0;
  }

  .app-body {
    flex: 1;
    padding: ${px(20)} ${px(30)} ${px(18)};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: ${px(16)};
  }

  .home-indicator-wrap {
    height: ${isIos ? 44 : 28}px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .home-indicator {
    width: ${px(290)};
    height: ${px(9)};
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.34);
  }

  /* Common App UI */
  .app-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: ${px(12)};
  }
  .brand-row {
    display: flex;
    align-items: center;
    gap: ${px(16)};
  }
  .hiv-pill {
    width: ${px(72)};
    height: ${px(72)};
    border-radius: ${px(20)};
    background: #0A0D10;
    border: 2px solid #B4FF39;
    color: #B4FF39;
    font-size: ${px(26)};
    font-weight: 900;
    display: flex;
    align-items: center;
    justify-content: center;
    letter-spacing: -0.5px;
    flex-shrink: 0;
  }
  .top-title {
    font-size: ${px(30)};
    font-weight: 800;
    color: #FFFFFF;
  }
  .top-sub {
    font-size: ${px(21)};
    color: #8EA0B5;
    margin-top: ${px(3)};
  }
  .badge-green {
    padding: ${px(9)} ${px(18)};
    border-radius: ${px(12)};
    background: rgba(180, 255, 57, 0.14);
    border: 1px solid rgba(180, 255, 57, 0.42);
    color: #B4FF39;
    font-size: ${px(20)};
    font-weight: 800;
    white-space: nowrap;
  }
  .badge-outline {
    padding: ${px(9)} ${px(18)};
    border-radius: ${px(12)};
    border: 1px solid rgba(142, 255, 113, 0.45);
    color: #8eff71;
    font-size: ${px(20)};
    font-weight: 800;
    white-space: nowrap;
  }
  .signal-on {
    padding: ${px(9)} ${px(16)};
    border-radius: 999px;
    background: rgba(142, 255, 113, 0.16);
    border: 1px solid #8eff71;
    color: #8eff71;
    font-size: ${px(19)};
    font-weight: 800;
    white-space: nowrap;
  }

  .mode-strip, .filter-row {
    display: flex;
    flex-wrap: wrap;
    gap: ${px(12)};
  }
  .chip {
    padding: ${px(11)} ${px(22)};
    border-radius: 999px;
    background: #151B22;
    border: 1px solid #252E3A;
    color: #A0B0C2;
    font-size: ${px(22)};
    font-weight: 700;
  }
  .chip-active {
    background: rgba(180, 255, 57, 0.16);
    border-color: #B4FF39;
    color: #B4FF39;
  }

  .neon-txt { color: #B4FF39; font-weight: 800; }

  /* Pitch Screen 1 */
  .pitch-card {
    background: #13181F;
    border: 1px solid #222B36;
    border-radius: ${px(28)};
    padding: ${px(22)};
    display: flex;
    flex-direction: column;
    gap: ${px(16)};
    flex: 1;
  }
  .pitch-header {
    display: flex;
    justify-content: space-between;
    font-size: ${px(21)};
    font-weight: 800;
    color: #9FB0C3;
  }
  .pitch {
    flex: 1;
    border-radius: ${px(24)};
    background: linear-gradient(180deg, #102B19 0%, #0D2315 50%, #102B19 100%);
    border: 2px solid rgba(142, 255, 113, 0.35);
    position: relative;
    padding: ${px(28)} ${px(18)};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
  }
  .pitch-midline {
    position: absolute; left: 0; right: 0; top: 50%;
    height: 2px; background: rgba(142, 255, 113, 0.22);
  }
  .pitch-circle {
    position: absolute; left: 50%; top: 50%;
    width: ${px(190)}; height: ${px(190)};
    transform: translate(-50%, -50%);
    border-radius: 50%;
    border: 2px solid rgba(142, 255, 113, 0.22);
  }
  .pitch-box-top, .pitch-box-bot {
    position: absolute; left: 50%;
    width: ${px(340)}; height: ${px(120)};
    transform: translateX(-50%);
    border: 2px solid rgba(142, 255, 113, 0.22);
  }
  .pitch-box-top { top: -2px; border-bottom-left-radius: ${px(14)}; border-bottom-right-radius: ${px(14)}; }
  .pitch-box-bot { bottom: -2px; border-top-left-radius: ${px(14)}; border-top-right-radius: ${px(14)}; }

  .pitch-row {
    display: flex;
    justify-content: space-around;
    align-items: center;
    position: relative;
    z-index: 2;
  }
  .slot {
    width: ${px(220)};
    padding: ${px(14)} ${px(10)};
    border-radius: ${px(20)};
    background: rgba(12, 16, 21, 0.92);
    border: 1.5px solid rgba(142, 255, 113, 0.36);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: ${px(6)};
  }
  .slot.captain {
    border: 2px solid #B4FF39;
    box-shadow: 0 0 24px rgba(180, 255, 57, 0.22);
  }
  .slot.gk {
    border-color: rgba(255, 115, 81, 0.65);
  }
  .slot-name { font-size: ${px(21)}; font-weight: 800; color: #FFFFFF; text-align: center; }
  .slot-pos { font-size: ${px(18)}; font-weight: 700; color: #B4FF39; }
  .slot.gk .slot-pos { color: #ff7351; }

  .avatar {
    width: ${px(66)};
    height: ${px(66)};
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: ${px(24)};
    font-weight: 900;
    flex-shrink: 0;
  }

  .info-card {
    background: #141A22;
    border: 1px solid #242E3B;
    border-radius: ${px(22)};
    padding: ${px(22)} ${px(24)};
  }
  .info-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: ${px(16)};
  }
  .info-label { font-size: ${px(20)}; font-weight: 700; color: #8A9BB0; }
  .info-val { font-size: ${px(24)}; font-weight: 800; color: #F4F7FA; margin-top: ${px(4)}; }

  .bottom-cta { flex-shrink: 0; }
  .cta-btn {
    width: 100%;
    padding: ${px(26)};
    border-radius: ${px(22)};
    background: #B4FF39;
    color: #0A0D10;
    font-size: ${px(27)};
    font-weight: 900;
    text-align: center;
  }

  /* Match cards Screen 2 */
  .match-card {
    background: #141A22;
    border: 1px solid #242E3B;
    border-radius: ${px(26)};
    padding: ${px(24)};
    display: flex;
    flex-direction: column;
    gap: ${px(14)};
  }
  .highlight-card {
    border: 1.5px solid rgba(255, 115, 81, 0.55);
    background: linear-gradient(180deg, rgba(255, 115, 81, 0.08) 0%, #141A22 100%);
  }
  .match-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .tag-coral {
    padding: ${px(7)} ${px(14)};
    border-radius: ${px(10)};
    background: rgba(255, 115, 81, 0.18);
    color: #ff7351;
    font-size: ${px(19)};
    font-weight: 800;
  }
  .tag-green {
    padding: ${px(7)} ${px(14)};
    border-radius: ${px(10)};
    background: rgba(180, 255, 57, 0.15);
    color: #B4FF39;
    font-size: ${px(19)};
    font-weight: 800;
  }
  .tag-blue {
    padding: ${px(7)} ${px(14)};
    border-radius: ${px(10)};
    background: rgba(88, 166, 255, 0.16);
    color: #58A6FF;
    font-size: ${px(19)};
    font-weight: 800;
  }
  .match-time { font-size: ${px(22)}; font-weight: 700; color: #C2D0DF; }
  .match-title { font-size: ${px(31)}; font-weight: 900; color: #FFFFFF; }
  .match-meta { font-size: ${px(22)}; color: #96A8BC; }
  .match-foot {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: ${px(4)};
  }
  .pos-badges { display: flex; gap: ${px(10)}; }
  .pos-pill {
    padding: ${px(8)} ${px(16)};
    border-radius: ${px(10)};
    font-size: ${px(20)};
    font-weight: 800;
  }
  .pos-pill.need { background: rgba(255, 115, 81, 0.16); color: #ff7351; border: 1px solid rgba(255, 115, 81, 0.4); }
  .pos-pill.ok { background: #1C232D; color: #9EB0C4; }
  .join-btn {
    padding: ${px(14)} ${px(28)};
    border-radius: ${px(16)};
    background: #B4FF39;
    color: #0A0D10;
    font-size: ${px(22)};
    font-weight: 900;
  }
  .join-btn.secondary {
    background: #1E2733;
    color: #F4F7FA;
    border: 1px solid #303D4E;
  }

  /* IBAN Screen 3 */
  .iban-card {
    background: linear-gradient(135deg, #172219 0%, #121820 100%);
    border: 1.5px solid rgba(180, 255, 57, 0.42);
    border-radius: ${px(26)};
    padding: ${px(26)};
    display: flex;
    flex-direction: column;
    gap: ${px(18)};
  }
  .iban-top { display: flex; justify-content: space-between; align-items: center; }
  .iban-owner { font-size: ${px(29)}; font-weight: 800; color: #FFFFFF; margin-top: ${px(4)}; }
  .price-big { font-size: ${px(44)}; font-weight: 900; color: #B4FF39; }
  .price-big span { font-size: ${px(22)}; color: #9FB0C3; font-weight: 600; margin-left: ${px(4)}; }
  .iban-box {
    background: #0B0F14;
    border: 1px solid #283442;
    border-radius: ${px(18)};
    padding: ${px(18)} ${px(20)};
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: ${px(12)};
  }
  .iban-num { font-size: ${px(24)}; font-weight: 800; color: #E8F0F8; letter-spacing: 0.5px; }
  .copy-pill {
    padding: ${px(12)} ${px(20)};
    border-radius: ${px(12)};
    background: #B4FF39;
    color: #0A0D10;
    font-size: ${px(21)};
    font-weight: 900;
    white-space: nowrap;
  }
  .iban-rules { display: flex; gap: ${px(12)}; flex-wrap: wrap; }

  .ledger-card {
    background: #13181F;
    border: 1px solid #222B36;
    border-radius: ${px(26)};
    padding: ${px(22)} ${px(24)};
    display: flex;
    flex-direction: column;
    gap: ${px(16)};
    flex: 1;
    justify-content: space-between;
  }
  .ledger-head {
    display: flex;
    justify-content: space-between;
    font-size: ${px(21)};
    font-weight: 800;
    color: #9FB0C3;
  }
  .ledger-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: ${px(12)} 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  }
  .ledger-row:last-child { border-bottom: none; padding-bottom: 0; }
  .ledger-left { display: flex; align-items: center; gap: ${px(16)}; }
  .ledger-name { font-size: ${px(25)}; font-weight: 800; color: #FFFFFF; }
  .ledger-amt { font-size: ${px(20)}; color: #8EA0B5; margin-top: ${px(3)}; }
  .status-pill {
    padding: ${px(9)} ${px(16)};
    border-radius: ${px(12)};
    font-size: ${px(20)};
    font-weight: 800;
    white-space: nowrap;
  }
  .st-green { background: rgba(142, 255, 113, 0.16); color: #8eff71; }
  .st-blue { background: rgba(88, 166, 255, 0.16); color: #58A6FF; }
  .st-amber { background: rgba(251, 191, 36, 0.16); color: #FBBF24; }
  .st-gray { background: #1F2732; color: #CBD5E1; }
  .st-coral { background: rgba(255, 115, 81, 0.18); color: #ff7351; }

  /* MVP Screen 4 */
  .mvp-hero {
    background: linear-gradient(135deg, #17241A 0%, #131820 100%);
    border: 1.5px solid #B4FF39;
    border-radius: ${px(26)};
    padding: ${px(26)};
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .mvp-left { display: flex; align-items: center; gap: ${px(20)}; }
  .mvp-avatar, .profile-avatar {
    width: ${px(108)};
    height: ${px(108)};
    border-radius: ${px(28)};
    background: #B4FF39;
    color: #0A0D10;
    font-size: ${px(40)};
    font-weight: 900;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .mvp-tag { font-size: ${px(20)}; font-weight: 900; color: #B4FF39; letter-spacing: 0.6px; }
  .mvp-name { font-size: ${px(34)}; font-weight: 900; color: #FFFFFF; margin-top: ${px(4)}; }
  .mvp-meta { font-size: ${px(22)}; color: #9CB0C4; margin-top: ${px(4)}; }
  .mvp-score { font-size: ${px(56)}; font-weight: 900; color: #B4FF39; }

  .rate-card {
    background: #141A22;
    border: 1px solid #242E3B;
    border-radius: ${px(26)};
    padding: ${px(24)};
    display: flex;
    flex-direction: column;
    gap: ${px(18)};
  }
  .rate-head {
    display: flex;
    justify-content: space-between;
    font-size: ${px(22)};
    font-weight: 800;
    color: #A0B1C4;
  }
  .slider-track {
    height: ${px(18)};
    border-radius: 999px;
    background: #232C37;
    position: relative;
  }
  .slider-fill {
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, #58A6FF 0%, #B4FF39 100%);
  }
  .slider-thumb {
    position: absolute;
    top: 50%;
    transform: translate(-50%, -50%);
    width: ${px(42)};
    height: ${px(42)};
    border-radius: ${px(12)};
    background: #B4FF39;
    border: 4px solid #0A0D10;
  }
  .slider-labels {
    display: flex;
    justify-content: space-between;
    font-size: ${px(20)};
    color: #8496AA;
    font-weight: 700;
  }
  .tag-grid {
    display: flex;
    flex-wrap: wrap;
    gap: ${px(12)};
  }
  .style-chip {
    padding: ${px(14)} ${px(20)};
    border-radius: ${px(16)};
    background: #1B222C;
    border: 1px solid #2A3442;
    color: #C4D0DC;
    font-size: ${px(22)};
    font-weight: 700;
  }
  .style-chip.active {
    background: rgba(180, 255, 57, 0.16);
    border-color: #B4FF39;
    color: #B4FF39;
  }
  .story-card {
    background: linear-gradient(135deg, #1B2735 0%, #141A22 100%);
    border: 1px solid #304156;
    border-radius: ${px(24)};
    padding: ${px(24)};
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: ${px(16)};
  }
  .story-title { font-size: ${px(27)}; font-weight: 900; color: #FFFFFF; }
  .story-sub { font-size: ${px(20)}; color: #97AAC0; margin-top: ${px(4)}; }
  .story-btn {
    padding: ${px(16)} ${px(30)};
    border-radius: ${px(16)};
    background: #B4FF39;
    color: #0A0D10;
    font-size: ${px(24)};
    font-weight: 900;
    white-space: nowrap;
  }

  /* Clubs Screen 5 */
  .club-hero {
    background: linear-gradient(135deg, #162218 0%, #131820 100%);
    border: 1.5px solid rgba(180, 255, 57, 0.45);
    border-radius: ${px(26)};
    padding: ${px(24)};
    display: flex;
    flex-direction: column;
    gap: ${px(20)};
  }
  .club-hero-top { display: flex; align-items: center; gap: ${px(18)}; }
  .club-shield {
    width: ${px(96)};
    height: ${px(96)};
    border-radius: ${px(24)};
    background: #B4FF39;
    color: #0A0D10;
    font-size: ${px(34)};
    font-weight: 900;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .club-name { font-size: ${px(32)}; font-weight: 900; color: #FFFFFF; }
  .club-meta { font-size: ${px(21)}; color: #9FB0C3; margin-top: ${px(5)}; }
  .club-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: ${px(14)}; }
  .cstat {
    background: #0D1217;
    border: 1px solid #222B36;
    border-radius: ${px(18)};
    padding: ${px(16)};
    text-align: center;
  }
  .cval { font-size: ${px(36)}; font-weight: 900; color: #FFFFFF; }
  .clbl { font-size: ${px(19)}; color: #8A9BB0; margin-top: ${px(4)}; font-weight: 700; }

  .club-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: ${px(16)} 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  }
  .club-row:last-child { border-bottom: none; padding-bottom: 0; }
  .club-row-left { display: flex; align-items: center; gap: ${px(16)}; }
  .rank-pill {
    width: ${px(56)};
    height: ${px(56)};
    border-radius: ${px(14)};
    background: #1D2530;
    color: #D2DCE6;
    font-size: ${px(24)};
    font-weight: 900;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .rank-pill.r1 { background: #B4FF39; color: #0A0D10; }
  .challenge-btn {
    padding: ${px(12)} ${px(20)};
    border-radius: ${px(14)};
    background: #B4FF39;
    color: #0A0D10;
    font-size: ${px(21)};
    font-weight: 900;
    white-space: nowrap;
  }

  /* Profile Screen 6 */
  .profile-hero {
    background: #141A22;
    border: 1px solid #263140;
    border-radius: ${px(26)};
    padding: ${px(24)};
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: ${px(14)};
  }
  .profile-left { display: flex; align-items: center; gap: ${px(18)}; }
  .rating-box {
    background: rgba(180, 255, 57, 0.12);
    border: 1px solid rgba(180, 255, 57, 0.45);
    border-radius: ${px(20)};
    padding: ${px(14)} ${px(20)};
    text-align: center;
    flex-shrink: 0;
  }
  .rating-num { font-size: ${px(44)}; font-weight: 900; color: #B4FF39; line-height: 1; }
  .rating-sub { font-size: ${px(17)}; font-weight: 800; color: #B4FF39; margin-top: ${px(4)}; }

  .rel-card {
    background: #141A22;
    border: 1px solid #242E3B;
    border-radius: ${px(24)};
    padding: ${px(22)} ${px(24)};
    display: flex;
    flex-direction: column;
    gap: ${px(14)};
  }
  .rel-top { display: flex; justify-content: space-between; align-items: center; }
  .rel-score { font-size: ${px(42)}; font-weight: 900; color: #8eff71; }
  .rel-bar {
    height: ${px(14)};
    border-radius: 999px;
    background: #222B36;
    overflow: hidden;
  }
  .rel-fill { width: 100%; height: 100%; background: linear-gradient(90deg, #58A6FF, #B4FF39); }

  .stat-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: ${px(14)};
  }
  .stat-tile {
    background: #13181F;
    border: 1px solid #222B36;
    border-radius: ${px(20)};
    padding: ${px(20)} ${px(12)};
    text-align: center;
  }
  .stat-val { font-size: ${px(40)}; font-weight: 900; color: #FFFFFF; }
  .stat-lbl { font-size: ${px(20)}; font-weight: 700; color: #8CA0B5; margin-top: ${px(4)}; }

  .badge-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: ${px(12)};
  }
  .ach-pill {
    padding: ${px(14)} ${px(16)};
    border-radius: ${px(16)};
    background: #1A222C;
    border: 1px solid rgba(180, 255, 57, 0.3);
    color: #F4F7FA;
    font-size: ${px(22)};
    font-weight: 800;
    display: flex;
    align-items: center;
    gap: ${px(10)};
  }
  .ach-dot { color: #B4FF39; }
</style>
</head>
<body>
  <div class="canvas">
    <div class="header">
      <div class="top-kicker">${escapeHtml(screen.pill)}</div>
      <div class="headline">${escapeHtml(screen.title)}</div>
      <div class="subheadline">${escapeHtml(screen.sub)}</div>
    </div>

    <div class="phone-shell">
      <div class="phone-screen">
        <div class="status-bar">
          <div class="sb-time">21:00</div>
          ${
            isIos
              ? `<div class="dynamic-island"><div class="di-lens"></div></div>`
              : `<div class="android-cam"></div>`
          }
          <div class="sb-icons">
            <span>5G</span>
            <span>Wi-Fi</span>
            <span>100%</span>
          </div>
        </div>

        <div class="app-body">
          ${screen.render()}
        </div>

        <div class="home-indicator-wrap">
          <div class="home-indicator"></div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function main() {
  const browserPath = findBrowser();
  console.log(`Tarayıcı bulundu: ${browserPath}`);

  fs.mkdirSync(SCRATCH_DIR, { recursive: true });

  const psScriptPath = path.join(SCRATCH_DIR, 'crop-rgb24.ps1');
  fs.writeFileSync(
    psScriptPath,
    `param([string]$InPath, [string]$OutPath, [int]$W, [int]$H)
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile($InPath)
$bmp = New-Object System.Drawing.Bitmap($W, $H, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.DrawImage($src, (New-Object System.Drawing.Rectangle(0, 0, $W, $H)), (New-Object System.Drawing.Rectangle(0, 0, $W, $H)), [System.Drawing.GraphicsUnit]::Pixel)
$bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()
$src.Dispose()
`,
    'utf8'
  );

  for (const target of TARGETS) {
    fs.mkdirSync(target.outDir, { recursive: true });
    const profileDir = path.join(SCRATCH_DIR, `chrome-profile-${target.id}`);
    fs.mkdirSync(profileDir, { recursive: true });

    for (const screen of SCREENS) {
      const htmlPath = path.join(SCRATCH_DIR, `${target.id}-${screen.file}.html`);
      const rawPngPath = path.join(SCRATCH_DIR, `${target.id}-raw-${screen.file}`);
      const outPngPath = path.join(target.outDir, screen.file);

      fs.writeFileSync(htmlPath, buildHtml(screen, target), 'utf8');

      execFileSync(
        browserPath,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-first-run',
          '--no-default-browser-check',
          '--hide-scrollbars',
          '--force-device-scale-factor=1',
          `--user-data-dir=${profileDir}`,
          `--window-size=${target.width},${target.chromeWinHeight}`,
          `--screenshot=${rawPngPath}`,
          pathToFileURL(htmlPath).href,
        ],
        { stdio: 'pipe' }
      );

      execFileSync(
        'powershell',
        [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          psScriptPath,
          '-InPath',
          rawPngPath,
          '-OutPath',
          outPngPath,
          '-W',
          String(target.width),
          '-H',
          String(target.height),
        ],
        { stdio: 'pipe' }
      );

      console.log(`Üretildi [${target.id} ${target.width}x${target.height}]: ${outPngPath}`);
    }
  }
}

main();
