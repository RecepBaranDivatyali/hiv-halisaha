#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'https://api.appstoreconnect.apple.com';
const DEFAULT_RELEASE_NOTES =
  'Performans iyileştirmeleri, güncel güvenlik kuralları ve hata düzeltmeleri.';

const PUBLISHED_STATES = new Set([
  'READY_FOR_SALE',
  'READY_FOR_DISTRIBUTION',
  'REPLACED_WITH_NEW_VERSION',
  'DEVELOPER_REMOVED_FROM_SALE',
  'REMOVED_FROM_SALE',
]);

const SUBMITTED_OR_LIVE_STATES = new Set([
  'WAITING_FOR_REVIEW',
  'IN_REVIEW',
  'PENDING_DEVELOPER_RELEASE',
  'READY_FOR_SALE',
  'READY_FOR_DISTRIBUTION',
]);

const EDITABLE_STATES = new Set([
  'PREPARE_FOR_SUBMISSION',
  'DEVELOPER_REJECTED',
  'REJECTED',
  'METADATA_REJECTED',
  'INVALID_BINARY',
]);

function readAppJson() {
  const candidates = [
    path.resolve(process.cwd(), 'mobile-app', 'app.json'),
    path.resolve(process.cwd(), 'app.json'),
  ];
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  }
  return null;
}

function appendStepSummary(lines) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  const text = Array.isArray(lines) ? lines.join('\n') : String(lines);
  fs.appendFileSync(summaryPath, `${text}\n`, 'utf8');
}

function getRequiredEnv(name) {
  const value = (process.env[name] || '').trim();
  if (!value) {
    throw new Error(`Zorunlu ortam değişkeni eksik: ${name}`);
  }
  return value;
}

function resolveConfig() {
  const keyId = getRequiredEnv('APP_STORE_CONNECT_KEY_ID');
  const issuerId = getRequiredEnv('APP_STORE_CONNECT_ISSUER_ID');
  const apiKeyBase64 = getRequiredEnv('APP_STORE_CONNECT_API_KEY_BASE64');
  const privateKey = Buffer.from(apiKeyBase64, 'base64').toString('utf8');

  const appJson = readAppJson();
  const bundleId = (process.env.BUNDLE_ID || '').trim() || 'com.hiv.halisaha';
  const appVersion =
    (process.env.APP_VERSION || '').trim() ||
    String(appJson?.expo?.version || '').trim();
  const buildNumber =
    (process.env.BUILD_NUMBER || '').trim() ||
    String(appJson?.expo?.ios?.buildNumber || '').trim();

  if (!appVersion) {
    throw new Error(
      'APP_VERSION belirlenemedi (env ve mobile-app/app.json expo.version boş).'
    );
  }
  if (!buildNumber) {
    throw new Error(
      'BUILD_NUMBER belirlenemedi (env ve mobile-app/app.json expo.ios.buildNumber boş).'
    );
  }

  const releaseNotes =
    (process.env.RELEASE_NOTES || '').trim() || DEFAULT_RELEASE_NOTES;

  const maxWaitMinutes = Number(process.env.MAX_WAIT_MINUTES || '25');
  const pollIntervalSeconds = Number(process.env.POLL_INTERVAL_SECONDS || '20');

  if (!Number.isFinite(maxWaitMinutes) || maxWaitMinutes <= 0) {
    throw new Error(`Geçersiz MAX_WAIT_MINUTES değeri: ${process.env.MAX_WAIT_MINUTES}`);
  }
  if (!Number.isFinite(pollIntervalSeconds) || pollIntervalSeconds <= 0) {
    throw new Error(
      `Geçersiz POLL_INTERVAL_SECONDS değeri: ${process.env.POLL_INTERVAL_SECONDS}`
    );
  }

  return {
    keyId,
    issuerId,
    privateKey,
    bundleId,
    appVersion,
    buildNumber,
    releaseNotes,
    maxWaitMinutes,
    pollIntervalSeconds,
  };
}

function createTokenProvider({ keyId, issuerId, privateKey }) {
  let cachedToken = null;
  let tokenExp = 0;

  return function getToken() {
    const now = Math.floor(Date.now() / 1000);
    if (cachedToken && tokenExp - now >= 120) {
      return cachedToken;
    }

    const exp = now + 1140;
    const header = Buffer.from(
      JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' })
    ).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        iss: issuerId,
        iat: now,
        exp,
        aud: 'appstoreconnect-v1',
      })
    ).toString('base64url');
    const data = `${header}.${payload}`;
    const sig = crypto
      .sign('sha256', Buffer.from(data), {
        key: privateKey,
        dsaEncoding: 'ieee-p1363',
      })
      .toString('base64url');

    cachedToken = `${data}.${sig}`;
    tokenExp = exp;
    return cachedToken;
  };
}

function formatErrorEntry(err, indent = '  ') {
  const parts = [];
  const head = [err.status, err.code, err.title].filter(Boolean).join(' | ');
  if (head) parts.push(`${indent}- ${head}`);
  if (err.detail) parts.push(`${indent}  Detay: ${err.detail}`);
  if (err.source) {
    const src =
      typeof err.source === 'string' ? err.source : JSON.stringify(err.source);
    parts.push(`${indent}  Kaynak: ${src}`);
  }
  const assoc = err.meta?.associatedErrors;
  if (assoc && typeof assoc === 'object') {
    for (const [resourceKey, subErrors] of Object.entries(assoc)) {
      parts.push(`${indent}  İlişkili Hatalar (${resourceKey}):`);
      const list = Array.isArray(subErrors) ? subErrors : [subErrors];
      for (const sub of list) {
        parts.push(...formatErrorEntry(sub, `${indent}    `));
      }
    }
  }
  return parts;
}

function formatAscErrors(status, apiPath, rawText, parsedJson) {
  const lines = [`App Store Connect API Hatası (${status}) -> ${apiPath}`];
  const errors = Array.isArray(parsedJson?.errors) ? parsedJson.errors : [];

  if (errors.length === 0) {
    lines.push(`  - Yanıt: ${rawText || '(boş yanıt)'}`);
    return lines;
  }

  for (const err of errors) {
    lines.push(...formatErrorEntry(err, ''));
  }
  return lines;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const cfg = resolveConfig();
  const getToken = createTokenProvider(cfg);

  async function ascRequest(method, apiPath, body) {
    const token = getToken();
    const url = `${BASE_URL}${apiPath}`;
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'HIV-iOS-Submit',
    };

    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const rawText = await res.text();
    let json = null;
    if (rawText) {
      try {
        json = JSON.parse(rawText);
      } catch {
        json = null;
      }
    }

    if (!res.ok) {
      const summaryLines = formatAscErrors(res.status, apiPath, rawText, json);
      const summaryText = summaryLines.join('\n');
      appendStepSummary([
        '### App Store Connect API Hatası',
        '',
        ...summaryLines.map((l) => (l.startsWith('App Store') ? `**${l}**` : l)),
        '',
      ]);
      const error = new Error(summaryText);
      error.status = res.status;
      error.ascErrors = json?.errors || [];
      error.alreadySummarized = true;
      throw error;
    }

    return json;
  }

  console.log(
    `Başlatılıyor -> Bundle: ${cfg.bundleId} | Version: ${cfg.appVersion} | Build: ${cfg.buildNumber}`
  );

  // 1. App ID bul
  const appsRes = await ascRequest(
    'GET',
    `/v1/apps?filter[bundleId]=${encodeURIComponent(cfg.bundleId)}`
  );
  const app = appsRes?.data?.[0];
  if (!app?.id) {
    throw new Error(
      `App Store Connect üzerinde "${cfg.bundleId}" bundle ID'sine sahip uygulama bulunamadı.`
    );
  }
  const appId = app.id;
  console.log(`Uygulama bulundu: ${app.attributes?.name || cfg.bundleId} (id: ${appId})`);

  // 2. Hedef Build'i bekle (VALID)
  const deadline = Date.now() + cfg.maxWaitMinutes * 60 * 1000;
  const pollMs = cfg.pollIntervalSeconds * 1000;
  let targetBuild = null;

  while (true) {
    const buildsRes = await ascRequest(
      'GET',
      `/v1/builds?filter[app]=${encodeURIComponent(appId)}&filter[version]=${encodeURIComponent(
        cfg.buildNumber
      )}&include=preReleaseVersion&sort=-uploadedDate&limit=10`
    );

    const builds = buildsRes?.data || [];
    const preRelMap = new Map();
    for (const item of buildsRes?.included || []) {
      if (item.type === 'preReleaseVersions' && item.attributes?.version) {
        preRelMap.set(item.id, String(item.attributes.version));
      }
    }

    const exactMatch = builds.find((b) => {
      const preRelId = b.relationships?.preReleaseVersion?.data?.id;
      return preRelId && preRelMap.get(preRelId) === cfg.appVersion;
    });

    if (exactMatch) {
      const state = exactMatch.attributes?.processingState;
      console.log(
        `Build bulundu (id: ${exactMatch.id}, version: ${cfg.appVersion}, build: ${cfg.buildNumber}, state: ${state})`
      );
      if (state === 'VALID') {
        targetBuild = exactMatch;
        break;
      }
      if (state === 'INVALID' || state === 'FAILED') {
        throw new Error(
          `Hedef build (${cfg.appVersion} / ${cfg.buildNumber}) başarısız durumda: ${state}`
        );
      }
    } else {
      const candidate = builds.find(
        (b) => String(b.attributes?.version || '') === String(cfg.buildNumber)
      );
      if (candidate) {
        const preRelId = candidate.relationships?.preReleaseVersion?.data?.id;
        const preRelVer = preRelId ? preRelMap.get(preRelId) || '?' : 'henüz yok';
        console.log(
          `Aday build loglandı (id: ${candidate.id}, build: ${cfg.buildNumber}, preReleaseVersion: ${preRelVer}, state: ${candidate.attributes?.processingState}) — ${cfg.appVersion} eşleşmesi bekleniyor...`
        );
      } else {
        console.log(
          `Build henüz App Store Connect'te görünmüyor (${cfg.appVersion} / ${cfg.buildNumber}) — bekleniyor...`
        );
      }
    }

    if (Date.now() >= deadline) {
      throw new Error(
        `Zaman aşımı: ${cfg.maxWaitMinutes} dakika içinde VALID durumda build (${cfg.appVersion} / ${cfg.buildNumber}) hazır olmadı.`
      );
    }

    await sleep(pollMs);
  }

  const buildId = targetBuild.id;

  if (targetBuild.attributes?.usesNonExemptEncryption === null) {
    try {
      await ascRequest('PATCH', `/v1/builds/${encodeURIComponent(buildId)}`, {
        data: {
          type: 'builds',
          id: buildId,
          attributes: { usesNonExemptEncryption: false },
        },
      });
      console.log(`Build ${buildId} için usesNonExemptEncryption=false ayarlandı.`);
    } catch (err) {
      console.warn(
        `Uyarı: Build ${buildId} için usesNonExemptEncryption güncellenemedi (akış devam ediyor): ${err.message}`
      );
    }
  }

  // 3. App Store Sürümünü bul / güncelle / oluştur
  const versionsRes = await ascRequest(
    'GET',
    `/v1/apps/${encodeURIComponent(appId)}/appStoreVersions?filter[platform]=IOS&limit=20`
  );
  const versions = versionsRes?.data || [];
  const hasPublishedBefore = versions.some((v) =>
    PUBLISHED_STATES.has(v.attributes?.appStoreState)
  );

  let targetVersion = versions.find(
    (v) => v.attributes?.versionString === cfg.appVersion
  );

  if (targetVersion) {
    const state = targetVersion.attributes?.appStoreState;
    console.log(
      `Mevcut App Store sürümü bulundu: ${cfg.appVersion} (id: ${targetVersion.id}, state: ${state})`
    );

    if (SUBMITTED_OR_LIVE_STATES.has(state)) {
      const msg = `Sürüm ${cfg.appVersion} (id: ${targetVersion.id}) zaten "${state}" durumunda — yeniden gönderim yapılmadı.`;
      console.log(msg);
      appendStepSummary([
        '## iOS App Store İnceleme Gönderim Özeti',
        '',
        `- **Uygulama:** \`${cfg.bundleId}\``,
        `- **Sürüm:** \`${cfg.appVersion}\` (Build \`${cfg.buildNumber}\`)`,
        `- **Durum:** \`${state}\` (zaten incelemede veya yayında)`,
        '',
      ]);
      process.exit(0);
    }

    if (!EDITABLE_STATES.has(state)) {
      throw new Error(
        `Sürüm ${cfg.appVersion} (id: ${targetVersion.id}) düzenlenebilir bir durumda değil: ${state}`
      );
    }
  } else {
    const draft = versions.find((v) =>
      EDITABLE_STATES.has(v.attributes?.appStoreState)
    );
    if (draft) {
      console.log(
        `Düzenlenebilir taslak sürüm (${draft.attributes?.versionString} -> ${cfg.appVersion}) güncelleniyor (id: ${draft.id})...`
      );
      const patched = await ascRequest(
        'PATCH',
        `/v1/appStoreVersions/${encodeURIComponent(draft.id)}`,
        {
          data: {
            type: 'appStoreVersions',
            id: draft.id,
            attributes: { versionString: cfg.appVersion },
          },
        }
      );
      targetVersion = patched?.data || draft;
    } else {
      const waitingVersion = versions.find(
        (v) => v.attributes?.appStoreState === 'WAITING_FOR_REVIEW'
      );

      if (waitingVersion) {
        console.log(
          `Önceki sürüm (${waitingVersion.attributes?.versionString}, id: ${waitingVersion.id}) WAITING_FOR_REVIEW durumunda — yeni sürüm (${cfg.appVersion}) ile değiştirmek için önceki inceleme talebi geri çekiliyor...`
        );
        const waitingSubRes = await ascRequest(
          'GET',
          `/v1/apps/${encodeURIComponent(
            appId
          )}/reviewSubmissions?filter[platform]=IOS&filter[state]=WAITING_FOR_REVIEW`
        );
        const oldSub = waitingSubRes?.data?.[0];
        if (!oldSub?.id) {
          throw new Error(
            `Sürüm ${waitingVersion.attributes?.versionString} WAITING_FOR_REVIEW durumunda ancak iptal edilecek reviewSubmission bulunamadı.`
          );
        }

        await ascRequest(
          'PATCH',
          `/v1/reviewSubmissions/${encodeURIComponent(oldSub.id)}`,
          {
            data: {
              type: 'reviewSubmissions',
              id: oldSub.id,
              attributes: { canceled: true },
            },
          }
        );
        console.log(`Önceki reviewSubmission (${oldSub.id}) iptal edildi. Taslak sürümün düzenlenebilir olması bekleniyor...`);

        let editableAfterCancel = null;
        const cancelDeadline = Date.now() + 60 * 1000;
        while (Date.now() < cancelDeadline) {
          await sleep(5000);
          const refreshed = await ascRequest(
            'GET',
            `/v1/apps/${encodeURIComponent(appId)}/appStoreVersions?filter[platform]=IOS&limit=20`
          );
          editableAfterCancel = (refreshed?.data || []).find((v) =>
            EDITABLE_STATES.has(v.attributes?.appStoreState)
          );
          if (editableAfterCancel) break;
        }

        if (!editableAfterCancel) {
          throw new Error(
            'Önceki inceleme talebi iptal edildi ancak 60 saniye içinde düzenlenebilir sürüm hazır olmadı.'
          );
        }

        console.log(
          `Geri çekilen sürüm (${editableAfterCancel.attributes?.versionString} -> ${cfg.appVersion}) güncelleniyor (id: ${editableAfterCancel.id})...`
        );
        const patched = await ascRequest(
          'PATCH',
          `/v1/appStoreVersions/${encodeURIComponent(editableAfterCancel.id)}`,
          {
            data: {
              type: 'appStoreVersions',
              id: editableAfterCancel.id,
              attributes: { versionString: cfg.appVersion },
            },
          }
        );
        targetVersion = patched?.data || editableAfterCancel;
      } else {
        console.log(`Yeni App Store sürümü oluşturuluyor: ${cfg.appVersion}...`);
        const created = await ascRequest('POST', '/v1/appStoreVersions', {
          data: {
            type: 'appStoreVersions',
            attributes: {
              platform: 'IOS',
              versionString: cfg.appVersion,
              releaseType: 'AFTER_APPROVAL',
            },
            relationships: {
              app: {
                data: { type: 'apps', id: appId },
              },
            },
          },
        });
        targetVersion = created?.data;
      }
    }
  }

  if (!targetVersion?.id) {
    throw new Error('Hedef appStoreVersion ID çözümlenemedi.');
  }
  const versionId = targetVersion.id;

  // 4. Build'i sürüme bağla
  await ascRequest(
    'PATCH',
    `/v1/appStoreVersions/${encodeURIComponent(versionId)}/relationships/build`,
    {
      data: { type: 'builds', id: buildId },
    }
  );
  console.log(`Build (${buildId}) sürüme (${versionId}) bağlandı.`);

  // 5. Sürüm Notları (whatsNew) — yalnızca önceden yayında olmuşsa
  if (hasPublishedBefore && cfg.releaseNotes) {
    const locsRes = await ascRequest(
      'GET',
      `/v1/appStoreVersions/${encodeURIComponent(versionId)}/appStoreVersionLocalizations`
    );
    for (const loc of locsRes?.data || []) {
      const existingWhatsNew = (loc.attributes?.whatsNew || '').trim();
      if (!existingWhatsNew) {
        try {
          await ascRequest(
            'PATCH',
            `/v1/appStoreVersionLocalizations/${encodeURIComponent(loc.id)}`,
            {
              data: {
                type: 'appStoreVersionLocalizations',
                id: loc.id,
                attributes: { whatsNew: cfg.releaseNotes },
              },
            }
          );
          console.log(
            `Localization (${loc.attributes?.locale || loc.id}) için whatsNew güncellendi.`
          );
        } catch (err) {
          console.warn(
            `Uyarı: Localization (${loc.id}) için whatsNew güncellenemedi: ${err.message}`
          );
        }
      }
    }
  }

  // 6. Modern reviewSubmissions API ile Apple İncelemesine Gönder
  const existingSubRes = await ascRequest(
    'GET',
    `/v1/apps/${encodeURIComponent(
      appId
    )}/reviewSubmissions?filter[platform]=IOS&filter[state]=READY_FOR_REVIEW,UNRESOLVED_ISSUES`
  );
  let submission = existingSubRes?.data?.[0];

  if (!submission?.id) {
    const createdSub = await ascRequest('POST', '/v1/reviewSubmissions', {
      data: {
        type: 'reviewSubmissions',
        attributes: { platform: 'IOS' },
        relationships: {
          app: {
            data: { type: 'apps', id: appId },
          },
        },
      },
    });
    submission = createdSub?.data;
  }

  if (!submission?.id) {
    throw new Error('reviewSubmission oluşturulamadı veya bulunamadı.');
  }
  const submissionId = submission.id;
  console.log(`Review Submission hazır: ${submissionId}`);

  const itemsRes = await ascRequest(
    'GET',
    `/v1/reviewSubmissions/${encodeURIComponent(submissionId)}/items?include=appStoreVersion`
  );
  const alreadyIncluded = (itemsRes?.data || []).some(
    (item) => item.relationships?.appStoreVersion?.data?.id === versionId
  );

  if (!alreadyIncluded) {
    await ascRequest('POST', '/v1/reviewSubmissionItems', {
      data: {
        type: 'reviewSubmissionItems',
        relationships: {
          reviewSubmission: {
            data: { type: 'reviewSubmissions', id: submissionId },
          },
          appStoreVersion: {
            data: { type: 'appStoreVersions', id: versionId },
          },
        },
      },
    });
    console.log(`App Store sürümü (${versionId}) submission (${submissionId}) içine eklendi.`);
  } else {
    console.log(`App Store sürümü (${versionId}) submission içinde zaten mevcut.`);
  }

  const submittedRes = await ascRequest(
    'PATCH',
    `/v1/reviewSubmissions/${encodeURIComponent(submissionId)}`,
    {
      data: {
        type: 'reviewSubmissions',
        id: submissionId,
        attributes: { submitted: true },
      },
    }
  );

  const finalState = submittedRes?.data?.attributes?.state || 'SUBMITTED';
  console.log(
    `Başarılı! Sürüm ${cfg.appVersion} (Build ${cfg.buildNumber}) Apple İncelemesine gönderildi. Submission ID: ${submissionId} | Durum: ${finalState}`
  );

  appendStepSummary([
    '## iOS App Store İnceleme Gönderim Özeti',
    '',
    `- **Uygulama:** \`${cfg.bundleId}\` (App ID: \`${appId}\`)`,
    `- **Sürüm:** \`${cfg.appVersion}\` (Build \`${cfg.buildNumber}\`, Build ID: \`${buildId}\`)`,
    `- **App Store Version ID:** \`${versionId}\``,
    `- **Review Submission ID:** \`${submissionId}\``,
    `- **Son Durum:** \`${finalState}\``,
    '',
  ]);
}

main().catch((err) => {
  console.error(err?.message || err);
  if (!err?.alreadySummarized) {
    appendStepSummary([
      '### iOS App Store İnceleme Gönderimi Başarısız',
      '',
      `- ${err?.message || String(err)}`,
      '',
    ]);
  }
  process.exit(1);
});
