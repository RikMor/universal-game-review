/* Copia dados da Deadlock API para o Firestore (cópia de reserva do site).
   Corre no GitHub Actions (ver .github/workflows/atualizar-dados.yml). É o ÚNICO que escreve na base de dados:
   as regras do Firestore (firestore.rules) proíbem escritas vindas do site. */
import admin from 'firebase-admin';

const API = 'https://api.deadlock-api.com';
const BADGES = (process.env.SYNC_BADGES || '0').split(',').map(Number);
const DAYS = (process.env.SYNC_DAYS || '14').split(',').map(Number);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arr = x => Array.isArray(x) ? x : (x && (x.data || x.results || x.items || x.heroes)) || [];

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();

async function getJson(path, tries = 4) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(API + path, { headers: { accept: 'application/json' } });
      if (r.ok) return await r.json();
      err = new Error('HTTP ' + r.status + ' ' + path);
      if (r.status < 500 && r.status !== 429) break;
    } catch (e) { err = e; }
    await sleep(1500 * (i + 1));
  }
  throw err;
}

/* mesmo filtro que o site usa (js/dl/deadlock.js → filt) */
function filt(badge, days) {
  const o = { game_mode: 'normal', match_mode: 'ranked,unranked' };
  if (badge) o.min_average_badge = badge;
  o.min_unix_timestamp = Math.floor(Date.now() / 86400000) * 86400 - days * 86400;
  return o;
}
const qs = o => Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
function buyTime(r) {
  for (const k of ['avg_buy_time_s', 'avg_buy_time', 'average_buy_time_s', 'avg_buy_time_relative']) if (typeof r[k] === 'number') return r[k];
  for (const k in r) if (/buy/i.test(k) && /time/i.test(k) && typeof r[k] === 'number') return r[k];
  return null;
}

let written = 0, failed = 0;
async function save(id, value) {
  let json = JSON.stringify(value);
  if (!arr(value).length) { console.log('  ignorado (vazio):', id); failed++; return; }
  if (json.length > 900000) { value = arr(value).slice(0, Math.floor(arr(value).length * 800000 / json.length)); json = JSON.stringify(value); }
  await db.collection('cache').doc(id).set({ json, at: Date.now(), n: arr(value).length });
  written++; console.log('  gravado:', id, '(' + arr(value).length + ' registos,', Math.round(json.length / 1024) + ' kB)');
}
async function step(label, fn) { try { await fn(); } catch (e) { failed++; console.log('  FALHOU', label, '-', e.message); } }

/* 1) heróis e itens (nomes, ícones, tiers, componentes) */
await step('heróis', async () => {
  const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] != null).map(k => [k, o[k]]));
  const heroes = arr(await getJson('/v1/assets/heroes')).filter(h => h && h.id != null).map(h => {
    const im = {};
    for (const k of ['icon_hero_card', 'icon_image_small', 'icon_hero_card_webp', 'icon_image_small_webp', 'minimap_image', 'top_bar_image'])
      if (typeof h.images?.[k] === 'string') im[k] = h.images[k];
    return { ...pick(h, ['id', 'name', 'class_name']), images: im };
  });
  await save('assets_heroes', heroes);
});
await step('itens', async () => {
  const items = arr(await getJson('/v1/assets/items')).filter(i => i && i.id != null)
    .map(i => Object.fromEntries(['id', 'name', 'class_name', 'cost', 'item_slot_type', 'slot', 'item_tier', 'tier', 'component_items', 'components'].filter(k => i[k] != null).map(k => [k, i[k]])));
  await save('assets_items', items);
});

/* 2) estatísticas por herói e por item (base de cada herói) */
for (const badge of BADGES) for (const days of DAYS) {
  console.log(`Estatísticas: rank ${badge}, ${days} dias`);
  let heroIds = [];
  await step('hero-stats', async () => {
    const rows = arr(await getJson('/v1/analytics/hero-stats?' + qs({ ...filt(badge, days), min_hero_matches: 10 })))
      .map(r => ({ hero: r.hero_id, m: r.matches ?? r.matches_played ?? ((r.wins || 0) + (r.losses || 0)), w: r.wins ?? 0 })).filter(r => r.hero != null && r.m > 0);
    heroIds = rows.map(r => r.hero);
    await save(`hs_b${badge}_d${days}`, rows);
  });
  for (const h of heroIds) {
    await step('item-stats ' + h, async () => {
      const rows = arr(await getJson('/v1/analytics/item-stats?' + qs({ ...filt(badge, days), hero_ids: h })))
        .map(r => ({ item: r.item_id, m: r.matches ?? ((r.wins || 0) + (r.losses || 0)), w: r.wins ?? 0, t: buyTime(r) })).filter(r => r.item != null && r.m > 0);
      await save(`is_h${h}_b${badge}_d${days}`, rows);
    });
    await sleep(350);
  }
}

console.log(`Feito: ${written} documentos gravados, ${failed} falhas.`);
/* Se quase nada correu bem, falha o job para teres um aviso por email do GitHub (e a cópia antiga fica intacta). */
if (written === 0 || failed > written) process.exit(1);
