/* GearLine MRO — V2.5 (vue 3/4, site multi-bâtiments, unités de manutention)
   Atelier de révision de trains d'atterrissage. Univers et entreprises fictifs. */
'use strict';
(() => {

// =====================================================================
// 1. DONNÉES DE JEU  (montants en k€, durées en jours d'atelier)
// =====================================================================
const T = 24;              // taille d'une case (unités monde)
const DAY = 30;            // secondes réelles par jour d'atelier
const MAP_W = 34, MAP_H = 40;
const LIFT_TPD = 240;       // vitesse des chariots élévateurs (cases par jour)
const HK = 0.7;            // écrasement de la hauteur (vue hybride)
const SAVE_KEY = 'gearline-mro-v3a';
const CART_TPD = 150;      // vitesse des petits chariots à pièces (mode Réaliste)

const R = (x, y, w, h) => ({x, y, w, h});
const inR = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
const REC = R(0, 1, 4, 7), EXP = R(0, 30, 4, 8);
const ZONES = {crane: R(5, 0, 29, 12), chem: R(5, 13, 9, 12), cnd: R(15, 13, 7, 7), massif: R(27, 13, 7, 7)};
const ZLABEL = {crane: 'TRAVÉE PONT ROULANT 10 t', chem: 'ZONE CHIMIQUE', cnd: 'SALLE CND', massif: "MASSIF D'ESSAIS"};
const AY1 = 12.5 * T, AY2 = 29.5 * T, VX = 4.5 * T;   // allées : deux transversales + une longitudinale
const PARK = i => [1.4 * T + (i % 2) * 1.4 * T, (9.4 + Math.floor(i / 2) * 1.5) * T];
const BAYS = [{id: 'A', r: R(14, 30, 10, 10), cost: 180, days: 5}, {id: 'B', r: R(24, 30, 10, 10), cost: 320, days: 7}];

const MT = {
  dem:    {name: 'Bâti de démontage',      short: 'Démontage', op: 'dem', w: 3, h: 3, z: ['crane', 'free'],  cost: 30, days: 1,   ht: 26, col: '#2a4f97'},
  bain:   {name: 'Bain de nettoyage',      short: 'Nettoyage', op: 'net', w: 2, h: 3, z: ['chem'],   cost: 20, days: 1,   ht: 12, col: '#3c475e', liq: '#7fc4f0'},
  cnd:    {name: 'Cabine de contrôle CND', short: 'CND',       op: 'cnd', w: 3, h: 2, z: ['cnd'],    cost: 35, days: 1,   ht: 22, col: '#2c2350'},
  chrome: {name: 'Ligne de chromage',      short: 'Chromage',  op: 'chr', w: 2, h: 3, z: ['chem'],   cost: 45, days: 2,   ht: 12, col: '#3c475e', liq: '#b5651d'},
  four:   {name: 'Four de dégazage',       short: 'Dégazage',  op: 'deg', w: 4, h: 2, z: ['free'],   cost: 30, days: 1,   ht: 16, col: '#4a5670'},
  usi:    {name: 'Centre d’usinage',       short: 'Usinage',   op: 'usi', w: 3, h: 2, z: ['free'],   cost: 40, days: 1.5,   ht: 22, col: '#c9d3e2'},
  fin:    {name: 'Cabine HVOF / peinture', short: 'Finition',  op: 'fin', w: 3, h: 3, z: ['free'],   cost: 40, days: 1.5,   ht: 18, col: '#9fb0c8'},
  rem:    {name: 'Bâti de remontage',      short: 'Remontage', op: 'rem', w: 3, h: 3, z: ['crane', 'free'],  cost: 30, days: 1.5,   ht: 26, col: '#2a4f97'},
  ess:    {name: 'Banc d’essais',          short: 'Essais',    op: 'ess', w: 3, h: 3, z: ['massif'], cost: 60, days: 1,   ht: 34, col: '#9fb0c8'},
};
// Ponts roulants : amélioration par îlot (transferts sans chariot dans le secteur, démontage/remontage sans pénalité)
const SECTORS = [
  {id: 'crane', n: 'Travée principale', r: ZONES.crane}, {id: 'chem', n: 'Zone chimique', r: ZONES.chem}, {id: 'cnd', n: 'Salle CND', r: ZONES.cnd}, {id: 'massif', n: 'Massif d’essais', r: ZONES.massif},
  {id: 'fc', n: 'Zone libre centre', r: R(14, 20, 13, 9)}, {id: 'fe', n: 'Zone libre est', r: R(27, 20, 7, 9)}, {id: 'fw', n: 'Zone libre ouest', r: R(5, 25, 9, 4)}, {id: 'fs', n: 'Zone libre sud', r: R(5, 30, 9, 10)},
  {id: 'A', n: 'Travée A', r: R(14, 30, 10, 10), bay: 'A'}, {id: 'B', n: 'Travée B', r: R(24, 30, 10, 10), bay: 'B'}];
const craneCost = s => Math.round(s.r.w * s.r.h * .8);
const MT_ORDER = ['dem', 'bain', 'cnd', 'chrome', 'usi', 'four', 'fin', 'rem', 'ess'];
const OPN = {dem: 'Démontage', net: 'Nettoyage', cnd: 'Contrôle CND', chr: 'Chromage', deg: 'Dégazage', usi: 'Usinage', fin: 'Finition', rem: 'Remontage', ess: 'Essais', lib: 'Libération Form 1'};
const OP2MT = {dem: 'dem', net: 'bain', cnd: 'cnd', chr: 'chrome', deg: 'four', usi: 'usi', fin: 'fin', rem: 'rem', ess: 'ess'};
const ZNAME = {crane: 'sous le pont roulant', chem: 'en zone chimique', cnd: 'dans la salle CND', massif: "sur le massif d'essais", free: 'en zone libre'};

const PROGS = {
  leg:  {name: 'Aviation légère',       size: 1, mil: false, f: .35, price: 20,  margin: .18, tat: 10},
  reg:  {name: 'Régional',              size: 2, mil: false, f: .70, price: 50,  margin: .22, tat: 22},
  ent:  {name: 'Avion d’entraînement',  size: 1, mil: true,  f: .45, price: 36,  margin: .25, tat: 14,
         req: {cost: 150,   days: 8,  rep: 52, m: {cnd: 1, ess: 1, usi: 1}}},
  hel:  {name: 'Hélicoptère de combat', size: 2, mil: true,  f: .85, price: 85,  margin: .34, tat: 24,
         req: {cost: 500,  days: 12,  rep: 56, m: {cnd: 2, usi: 2, chrome: 1}}},
  mono: {name: 'Monocouloir',           size: 3, mil: false, f: 1.2, price: 130, margin: .30, tat: 35,
         req: {cost: 1000,  days: 16, rep: 58, m: {usi: 2, chrome: 2, rem: 2, fin: 2}}},
  tac:  {name: 'Transport tactique',    size: 3, mil: true,  f: 1.3, price: 200, margin: .42, tat: 35,
         req: {cost: 2200,  days: 20, rep: 64, m: {cnd: 3, usi: 3, chrome: 2, four: 2}}},
  gros: {name: 'Gros-porteur',          size: 4, mil: false, f: 1.8, price: 300, margin: .38, tat: 50,
         req: {cost: 4000, days: 25, rep: 68, m: {rem: 3, ess: 2, fin: 3, usi: 4}, bay: 'A'}},
  cha:  {name: 'Chasseur embarqué',     size: 4, mil: true,  f: 1.6, price: 460, margin: .55, tat: 45,
         req: {cost: 8000, days: 30, rep: 74, m: {cnd: 4, usi: 5, chrome: 3, ess: 2}, bay: 'B'}},
};
const PK = Object.keys(PROGS);
const CLIENTS = {
  aa: {name: 'Aéro Atlantique', col: '#3b8be6'}, bo: {name: 'Boréal Airways', col: '#1e9e6a'},
  az: {name: 'Azur Intercontinental', col: '#f08a2a'}, in: {name: 'Insula Air', col: '#8b5cd6'},
  tr: {name: 'Transocéan', col: '#d9a520'}, or: {name: 'Escadre Orion', col: '#7d8f3a', mil: true},
  ge: {name: 'Programme Gerfaut', col: '#a8963a', mil: true}, td: {name: 'Flottille Trident', col: '#5f8f3a', mil: true},
  gv: {name: 'Flotte gouvernementale', col: '#c9a227', gov: true},
};
const CK = Object.keys(CLIENTS);
// Mode Réaliste : au démontage, le train se sépare en pièces qui circulent sur de petits chariots, puis se regroupent au remontage (kitting)
const PARTS = [{n: 'Tige coulissante', corr: true}, {n: 'Caisson', corr: false}, {n: 'Roues et essieu', corr: false}, {n: 'Contrefiche', fiss: true}];

// =====================================================================
// 2. ÉTAT
// =====================================================================
let S;
function newState(mode = 'arcade') {
  const s = {
    v: 3, day: 0, money: 128, speed: 1, nid: 1, sound: true, mode,
    site: {name: 'Site de Valmont', buildings: [{id: 1, type: 'rev', name: 'Bât. 1 · Révision', x0: 0, y0: 0, w: MAP_W, h: MAP_H}]},
    cranes: ['crane'], aisle: null, kits: {}, opts: {pause: 'auto', names: 'zoom', signs: true, halos: true, away: 'pause', theme: 'dark', themeSet: false, hd: true, events: true},
    log: [], history: [], eggs: {}, level: 1, event: null, nextEv: 8, month: {n: 1, start: 0, del: 0, late: 0, rev: 0, target: 30}, report: null, calm: 0, retired: false, retirePending: false,
    machines: [], jobs: [], orders: [], offers: [], decisions: [], nextOffer: 2.5,
    bays: {A: {open: false, end: null}, B: {open: false, end: null}},
    rep: Object.fromEntries(CK.map(k => [k, 50])),
    stock: {leg: 1, reg: 2}, unlocked: {leg: true, reg: true}, audits: {},
    stats: {delivered: 0, late: 0, revenue: 0, tat: []},
    tuto: {step: 0, done: false}, tips: {}, lifts: [], savedAt: Date.now(),
  };
  const place = (t, x, y, r = 0) => s.machines.push({id: s.nid++, b: 1, t, x, y, r, lvl: 1, q: [], job: null, prog: 0, need: 0, util: 0, paid: MT[t].cost});
  place('dem', 6, 2); place('rem', 20, 2); place('bain', 6, 14); place('cnd', 16, 14);
  place('usi', 23, 14); place('fin', 16, 22); place('four', 6, 27); place('ess', 28, 14);
  const ord = (client, prog, qty, launchIn, extra = {}) => s.orders.push(Object.assign({
    id: s.nid++, client, prog, qty, price: PROGS[prog].price, margin: PROGS[prog].margin, tat: PROGS[prog].tat,
    type: 'normal', status: 'carnet', launchBy: launchIn, deadline: null, delivered: 0}, extra));
  const carrier = (type, i) => { const [x, y] = PARK(i); s.lifts.push({id: s.nid++, type, x, y, st: 'idle', job: null, tgt: null, path: [], dir: 0, idleT: 9}); };
  if (mode === 'realiste') { carrier('lift', 0); carrier('lift', 1); for (let i = 2; i < 6; i++) carrier('cart', i); }
  else for (let i = 0; i < 3; i++) carrier('lift', i);
  ord('aa', 'reg', 1, 12, {tuto: true, tat: 30});
  ord('bo', 'leg', 2, 10);
  ord('in', 'reg', 1, 14);
  return s;
}
const J = id => S.jobs.find(j => j.id === id);
const M = id => S.machines.find(m => m.id === id);
const dims = m => (m.r ? [MT[m.t].h, MT[m.t].w] : [MT[m.t].w, MT[m.t].h]);
const countType = t => S.machines.filter(m => m.t === t).length;
const buyCost = t => Math.round(MT[t].cost * Math.pow(1.6, countType(t)));
const upCost = m => Math.round(MT[m.t].cost * .8 * m.lvl);
const liftCost = () => Math.round(25 * Math.pow(1.5, Math.max(0, S.lifts.filter(l => l.type !== 'cart').length - 3)));
const repAvg = () => CK.reduce((a, k) => a + S.rep[k], 0) / CK.length;
const machineCenter = m => { const [w, h] = dims(m); return [(m.x + w / 2) * T, (m.y + h / 2) * T]; };
const RECP = [(REC.x + REC.w) * T - 12, (REC.y + REC.h / 2) * T], EXPP = [(EXP.x + EXP.w) * T - 12, (EXP.y + 2) * T];

function defaultAisles() {
  let s = ''; for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) s += ((x <= 3 && !inR(REC, x, y) && !inR(EXP, x, y)) || x === 4 || ((y === 12 || y === 29) && x >= 5)) ? '1' : '0';
  return s;
}
const isAisle = (x, y, g) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H && (g || S.aisle || (S.aisle = defaultAisles()))[y * MAP_W + x] === '1';
function zoneAt(x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return 'wall';
  if (inR(REC, x, y) || inR(EXP, x, y)) return 'fixed';
  if (isAisle(x, y)) return 'aisle';
  if (x <= 3) return 'free';
  for (const b of BAYS) if (inR(b.r, x, y) && !S.bays[b.id].open) return 'locked';
  for (const k of ['crane', 'chem', 'cnd', 'massif']) if (inR(ZONES[k], x, y)) return k;
  return 'free';
}
function canPlace(t, x, y, r, ignoreId) {
  const [w, h] = r ? [MT[t].h, MT[t].w] : [MT[t].w, MT[t].h];
  for (let i = 0; i < w; i++) for (let k = 0; k < h; k++) {
    const z = zoneAt(x + i, y + k);
    if (!MT[t].z.includes(z)) return {ok: false, why: z === 'locked' ? 'Travée non aménagée' : `Se pose uniquement ${ZNAME[MT[t].z[0]]}`};
  }
  for (const m of S.machines) {
    if (m.id === ignoreId) continue;
    const [mw, mh] = dims(m);
    if (x < m.x + mw && x + w > m.x && y < m.y + mh && y + h > m.y) return {ok: false, why: 'Emplacement occupé'};
  }
  return {ok: true};
}

// =====================================================================
// 3. SIMULATION
// =====================================================================
let QUIET = false;
const emit = (ev, data) => tutoEvent(ev, data);

function spawnJob(order, extra = {}) {
  const j = Object.assign({
    id: S.nid++, oid: order ? order.id : null, prog: order ? order.prog : extra.prog, client: order ? order.client : null,
    ops: ['dem', 'net', 'cnd', 'fin', 'rem', 'ess', 'lib'], state: 'arrive', px: RECP[0], py: RECP[1],
    created: S.day, fast: false, toStock: false, joints: false, disc: [], waitUntil: S.day, missing: null, waitLift: false, kind: 'train', tl: [], trips: [], dist: 0, last: 'Réception'}, extra);
  if (!j.wo) j.wo = j.id;   // ordre de travail : partagé par le train et ses pièces (mode Réaliste)
  if (order && order.tuto && !S.jobs.some(x => x.tutoJob) && !S.tuto.done) { j.fast = true; j.tutoJob = true; }
  S.jobs.push(j);
  return j;
}

function launchOrder(o) {
  if (o.status !== 'carnet') return;
  o.status = 'encours'; o.deadline = S.day + o.tat;
  for (let i = 0; i < o.qty; i++) spawnJob(o, {waitUntil: S.day + i * .3});
  anim('in', CLIENTS[o.client].col);
  snd('click'); toast(`🛬 ${CLIENTS[o.client].name} : ${o.qty} train${o.qty > 1 ? 's' : ''} en route vers la réception`);
  emit('launch', o);
}

function discoveries(j) {
  const p = PROGS[j.prog]; let d = {corr: false, usure: false, fiss: false, joints: false};
  const part = j.kind === 'part' ? PARTS.find(x => x.n === j.part) : null;
  if (j.tutoJob && !part) d = {corr: true, usure: false, fiss: true, joints: false};
  else if (part) {   // mode Réaliste : chaque pièce a ses propres découvertes
    d.corr = !!part.corr && Math.random() < .3 + (p.mil ? .15 : 0);
    d.usure = !!part.corr && Math.random() < .4;
    d.fiss = !!part.fiss && Math.random() < .1 + p.size * .03;
    d.joints = part.n === 'Caisson' && Math.random() < .3;
  } else {
    d.corr = Math.random() < .3 + (p.mil ? .15 : 0);
    d.usure = Math.random() < .4;
    d.fiss = Math.random() < .1 + p.size * .03;
    d.joints = Math.random() < .3;
  }
  const add = [];
  if (d.corr) add.push('chr', 'deg');
  if (d.corr || d.usure) add.push('usi');
  j.ops.splice(1, 0, ...add);  // ops[0] = 'cnd' (retiré juste après) → insertion à la suite
  j.joints = d.joints;
  j.disc = [d.corr && 'Corrosion sous le chrome', d.usure && 'Usure des bagues', d.fiss && 'Fissure de la contrefiche', d.joints && 'Fuite aux joints du vérin'].filter(Boolean);
  if (d.fiss) { j.state = 'decide'; j.decideAt = S.day; S.decisions.push(j.id); snd('alert'); if (!QUIET) openDecision(j.id); emit('decision', j); }
  else if (j.disc.length) snd('disc');
}

function decide(jid, choice) {
  const j = J(jid); if (!j || j.state !== 'decide') return;
  const p = PROGS[j.prog]; const cost = 3 + p.size * 5, wait = 2 + p.size * 1.5;
  if (choice === 'exch') {
    if (!(S.stock[j.prog] > 0) || !j.oid) return;
    S.stock[j.prog]--; const o = S.orders.find(x => x.id === j.oid);
    deliverUnit(o, .9, null); j.toStock = true; j.oid = null; j.client = null;
    toast('🔁 Échange standard : le client reçoit un rotable du stock ; ce train rejoindra le stock après révision', 'good');
  }
  if (j.tl && j.decideAt != null) j.tl.push({op: 'decision', r: j.decideAt, e: S.day});
  S.money -= cost; j.state = 'wait'; j.waitAt = S.day; j.waitUntil = S.day + (j.fast ? wait / 3 : wait);
  S.decisions = S.decisions.filter(x => x !== jid);
  closeSheet(); snd('click'); emit('decided', j);
}

const gainOf = o => Math.round(o.price * o.margin * 10) / 10;
function deliverUnit(o, mult, j) {
  if (!o) return 0;
  const late = S.day > o.deadline;
  const pen = o.pen === undefined ? 1 : o.pen;   // délai promis : pénalité doublée (serré), normale, ou nulle (confort)
  const pay = Math.max(0, gainOf(o) - (late ? o.price * .25 * pen : 0)) * mult;   // retard : pénalité de 25 % du prix, sans passer sous zéro
  S.money += pay; S.stats.revenue += pay; o.delivered++; S.stats.delivered++;
  if (S.month) { S.month.del++; S.month.rev += pay; if (late) S.month.late++; }
  if (late) { S.stats.late++; S.rep[o.client] = Math.max(0, S.rep[o.client] - (pen ? 4 : 2)); S.tipLate = true; if (S.tuto.done && Math.random() < .35) toast('👴 Andréas : « Bon… le potager attendra encore un peu. »'); }
  else S.rep[o.client] = Math.min(100, S.rep[o.client] + 1 + (o.deadline - S.day >= 2 ? 1 : 0));
  if (j) { S.stats.tat.push(S.day - j.created); if (S.stats.tat.length > 20) S.stats.tat.shift(); }
  if (o.delivered >= o.qty) {
    o.status = 'done';
    if (o.type === 'prestige' && !late) S.rep[o.client] = Math.min(100, S.rep[o.client] + 12);
    toast(`📦 Commande ${CLIENTS[o.client].name} terminée${late ? ' en retard' : ''}`, late ? 'badt' : 'good');
  }
  return pay;
}

function finishJob(j) {
  j.state = 'gone';
  if (j.toStock) { S.stock[j.prog] = (S.stock[j.prog] || 0) + 1; anim('out', '#8ea2c4', 'Rotable +1'); toast(`🔁 Train révisé ajouté au stock d’échange (${PROGS[j.prog].name})`); }
  else {
    const o = S.orders.find(x => x.id === j.oid); const late = o && S.day > o.deadline; const pay = deliverUnit(o, 1, j); anim('out', j.client ? CLIENTS[j.client].col : '#8ea2c4', `${late ? 'Retard · ' : ''}+${fmt(pay)}`);
    if (j.tl || true) { j.tl = j.tl || []; j.trips = j.trips || []; if (j.qAt != null) j.tl.push({op: 'lib', r: j.readyAt != null ? j.readyAt : j.qAt, a: j.assignAt != null ? j.assignAt : j.qAt, q: j.qAt, s: j.qAt, e: S.day});
      S.history.unshift({id: S.nid++, wo: j.wo, oid: j.oid, client: j.client, prog: j.prog, type: o ? o.type : 'normal', created: j.created, done: S.day, deadline: o ? o.deadline : S.day, tat: o ? o.tat : 0, late: !!late, pay, tl: j.tl, trips: j.trips, dist: Math.round(j.dist || 0), disc: j.disc});
      if (S.history.length > 30) S.history.length = 30; j.hist = S.history[0].id; }
  }
  snd('cash');
  emit('deliver', j);
}

function splitJob(j) {   // mode Réaliste : le train démonté devient des pièces, chacune avec son parcours jusqu'au remontage
  const rest = j.ops.slice(1), cut = rest.indexOf('rem'), upto = cut >= 0 ? rest.slice(0, cut + 1) : rest;
  S.kits[j.wo] = {n: PARTS.length, got: [], mid: null, after: cut >= 0 ? rest.slice(cut + 1) : [], base: Object.assign({}, j)};
  for (const p of PARTS) S.jobs.push(Object.assign({}, j, {id: S.nid++, kind: 'part', part: p.n, ops: upto.slice(), state: 'ready', disc: []}));
  j.state = 'gone';
}
function kitArrive(j, m) {   // une pièce arrive au remontage : on attend le kit complet
  const k = S.kits[j.wo]; if (!k) return false;
  k.got.push(j.id); j.state = 'kit'; k.mid = m.id;
  if (k.got.length < k.n) return true;
  const parts = k.got.map(J).filter(Boolean);
  const t = Object.assign({}, k.base, {id: S.nid++, kind: 'train', part: null, ops: ['rem'].concat(k.after), state: 'queue', disc: parts.flatMap(p => p.disc),
    joints: parts.some(p => p.joints), toStock: parts.some(p => p.toStock) || k.base.toStock});
  if (t.toStock) { t.oid = null; t.client = null; }
  for (const p of parts) p.state = 'gone';
  S.jobs.push(t); m.q.push(t.id); m.q.sort((x, y) => prio(J(y)) - prio(J(x))); delete S.kits[j.wo];
  return true;
}

// --- Challenge : aléas, bilan mensuel, retraite d'Andréas ---
function genEvent() {
  const f = (1 + S.day / 120) * (S.level >= 2 ? 1.3 : 1), c = (n) => Math.round(n * f), pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const busy = S.machines.filter(m => (m.job || m.q.length) && S.day >= (m.down || 0)), waiting = S.jobs.filter(j => j.state === 'wait'), queued = S.machines.filter(m => m.q.length >= 3);
  const kinds = []; if (busy.length) kinds.push('panne', 'panne', 'absence'); if (waiting.length) kinds.push('fourn'); if (queued.length) kinds.push('audit');
  if (!kinds.length) return null;
  const k = pick(kinds);
  if (k === 'panne') { const m = pick(busy), d = MT[m.t];
    return {k, mid: m.id, who: 'andreas', title: `Panne · ${d.name}`, text: `${d.name} vient de tomber en panne. ${m.q.length ? `<b>${m.q.length} train${m.q.length > 1 ? 's' : ''}</b> attendent derrière.` : ''} Qu’est-ce qu’on fait ?`,
      opts: [{id: 'express', t: 'Réparation express', s: 'Technicien ce soir · arrêt 0,5 j', cost: c(d.cost * .6), tag: 't-w'}, {id: 'std', t: 'Réparation standard', s: 'Pièce sous 3 jours · arrêt 2,5 j', cost: c(d.cost * .2), tag: 't-civ'},
        {id: 'degrade', t: 'Tourner en mode dégradé', s: 'Cadence −50 % pendant 4 j · 1 chance sur 3 de casse (5 j d’arrêt)', cost: 0, tag: 't-aog', risky: true}]}; }
  if (k === 'absence') { const m = pick(busy), d = MT[m.t];
    return {k, mid: m.id, who: 'andreas', title: `Opérateur absent · ${d.short}`, text: `L’opérateur du poste ${d.short} est malade pour deux jours. Le poste tournera à mi-cadence.`,
      opts: [{id: 'hs', t: 'Heures supplémentaires', s: 'Un collègue le remplace · cadence normale', cost: c(4), tag: 't-civ'}, {id: 'accept', t: 'Faire avec', s: 'Cadence −50 % pendant 2 j', cost: 0, tag: 't-w'}]}; }
  if (k === 'fourn') { const j = pick(waiting);
    return {k, jid: j.id, who: 'arnaud', title: 'Pièce en retard chez le fournisseur', text: `La pièce neuve pour le train ${j.client ? CLIENTS[j.client].name : 'du stock'} (${PROGS[j.prog].name}) aura <b>3 jours de retard</b>.`,
      opts: [{id: 'express', t: 'Transport express', s: 'Retard ramené à 0,5 j', cost: c(6), tag: 't-w'}, {id: 'accept', t: 'Accepter le retard', s: '+3 jours d’attente', cost: 0, tag: 't-aog'}]}; }
  const m = pick(queued), d = MT[m.t];
  return {k: 'audit', mid: m.id, who: 'laurent', title: 'Audit surprise', text: `Laurent passe à l’improviste : <b>${m.q.length} trains</b> s’entassent devant ${d.name}. « Risque de mélange et d’erreur de traçabilité. »`,
    opts: [{id: 'plan', t: 'Plan d’action immédiat', s: 'Rangement, étiquetage, point qualité', cost: c(8), tag: 't-civ'}, {id: 'ignore', t: 'Ignorer l’observation', s: '−3 de réputation chez tous les clients', cost: 0, tag: 't-aog'}]};
}
function resolveEvent(choice) {
  const e = S.event; if (!e) return; const o = e.opts.find(x => x.id === choice); if (!o) return;
  if (o.cost) S.money -= o.cost;
  const m = e.mid ? M(e.mid) : null, j = e.jid ? J(e.jid) : null;
  if (e.k === 'panne' && m) { if (choice === 'express') m.down = S.day + .5; else if (choice === 'std') m.down = S.day + 2.5; else { m.slow = S.day + 4; if (Math.random() < .33) { m.down = S.day + 5; toast(`💥 Casse totale : ${MT[m.t].name} arrêté 5 jours`, 'badt'); } } }
  if (e.k === 'absence' && m && choice === 'accept') m.slow = S.day + 2;
  if (e.k === 'fourn' && j) j.waitUntil += choice === 'express' ? .5 : 3;
  if (e.k === 'audit' && choice === 'ignore') for (const k of CK) S.rep[k] = Math.max(0, S.rep[k] - 3);
  S.event = null;
}
function monthReport() {
  const m = S.month, otd = m.del ? (m.del - m.late) / m.del : 0, tOtd = S.level >= 2 ? .92 : .85;
  const ok = m.del > 0 && otd >= tOtd && m.rev >= m.target, prime = ok ? Math.round(m.rev * .15) : 0;
  if (ok) { S.money += prime; for (const k of CK) S.rep[k] = Math.min(100, S.rep[k] + 2); }
  else if (m.del && otd < tOtd) for (const k of CK) S.rep[k] = Math.max(0, S.rep[k] - 2);
  S.calm = m.del && otd >= .9 ? S.calm + 1 : 0;
  if (!S.retired && S.calm >= 3 && PK.every(k => S.unlocked[k])) S.retirePending = true;
  const line = S.retirePending ? 'Tu sais quoi ? Je crois que l’atelier est entre de bonnes mains…'
    : (ok && S.calm >= 2 ? 'Encore un mois comme ça… et je commence à feuilleter les catalogues de camping-cars.'
    : (ok ? 'Encore deux ou trois mois comme ça… et je pourrai peut-être enfin m’occuper de mon potager.'
    : (!m.del ? 'Pas une seule livraison ce mois-ci… le potager peut attendre, visiblement.' : 'Bon… la retraite, ce ne sera pas pour ce trimestre.')));
  const bn = bottleneck(loadInfo(false));
  S.report = {n: m.n, del: m.del, late: m.late, otd, tOtd, rev: m.rev, target: m.target, ok, prime, bn: bn.t, line,
    next: {otd: S.level >= 2 ? .92 : .85, rev: Math.max(30, Math.round(Math.max(m.rev, m.target) * 1.1))}};
  S.month = {n: m.n + 1, start: S.day, del: 0, late: 0, rev: 0, target: S.report.next.rev};
}
function retire() {   // pot de départ : la partie continue, en plus exigeant
  S.retired = true; S.retirePending = false; S.level = 2; S.money += 100;
  for (const k of CK) S.rep[k] = Math.min(100, S.rep[k] + 5);
}
function challengeTick() {
  if (!S.tuto.done) return null;
  if (S.month && S.day >= S.month.start + 30 && !S.report) { monthReport(); return 'report'; }
  if ((S.opts || {}).events !== false && !S.event && S.day >= S.nextEv) {
    S.nextEv = S.day + (S.level >= 2 ? 4 + Math.random() * 3 : 6 + Math.random() * 4);
    const e = genEvent(); if (e) { S.event = e; return 'event'; }
  }
  return null;
}

// --- itinéraires par les allées ---
let pathCache = new Map(), compCache = null;
function aislesChanged() { pathCache = new Map(); compCache = null; }
function nearestAisle(tx, ty, g, comp) {   // allée la plus proche (à 10 m maximum), éventuellement limitée au réseau relié à la réception
  const c = comp != null ? comps(g) : null;
  for (let r = 0; r <= 10; r++) for (let dx = -r; dx <= r; dx++) { const dy = r - Math.abs(dx); for (const sy of dy ? [dy, -dy] : [0]) { const x = tx + dx, y = ty + sy; if (isAisle(x, y, g) && (c === null || c[y * MAP_W + x] === comp)) return [x, y]; } }
  return null;
}
function recComp(g) { const c = comps(g), r = nearestAisle(Math.floor(RECP[0] / T), Math.floor(RECP[1] / T), g); return r ? c[r[1] * MAP_W + r[0]] : -1; }
function gridPath(a, b) {
  const key = a + '|' + b; if (pathCache.has(key)) return pathCache.get(key);
  const N = MAP_W * MAP_H, prev = new Int32Array(N).fill(-1), s = a[1] * MAP_W + a[0], e = b[1] * MAP_W + b[0], q = [s]; prev[s] = s;
  for (let h = 0; h < q.length && prev[e] < 0; h++) { const c = q[h], x = c % MAP_W, y = (c / MAP_W) | 0;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { if (!isAisle(nx, ny)) continue; const n = ny * MAP_W + nx; if (prev[n] < 0) { prev[n] = c; q.push(n); } } }
  let out = null; if (prev[e] >= 0) { out = []; for (let c = e; ; c = prev[c]) { out.push([c % MAP_W, (c / MAP_W) | 0]); if (c === s) break; } out.reverse(); }
  pathCache.set(key, out); return out;
}
function route(a, b) {   // chariots : sortie vers l'allée la plus proche, trajet sur la grille d'allées, puis dépose
  const rc = recComp(), ta = nearestAisle(Math.floor(a[0] / T), Math.floor(a[1] / T), null, rc), tb = nearestAisle(Math.floor(b[0] / T), Math.floor(b[1] / T), null, rc);
  const tiles = ta && tb ? gridPath(ta, tb) : null; if (!tiles) return [b];
  const pts = [], C = t => [(t[0] + .5) * T, (t[1] + .5) * T];
  pts.push(C(tiles[0]));
  for (let i = 1; i < tiles.length - 1; i++) { const p = tiles[i - 1], c = tiles[i], n = tiles[i + 1]; if ((c[0] - p[0]) !== (n[0] - c[0]) || (c[1] - p[1]) !== (n[1] - c[1])) pts.push(C(c)); }
  if (tiles.length > 1) pts.push(C(tiles[tiles.length - 1]));
  pts.push(b);
  return pts.filter((p, i) => { const q = i ? pts[i - 1] : a; return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > .5; });
}
function comps(g) {   // composantes connexes du réseau d'allées
  if (!g && compCache) return compCache;
  const N = MAP_W * MAP_H, c = new Int32Array(N).fill(-1); let id = 0;
  for (let k = 0; k < N; k++) { if (c[k] >= 0 || !isAisle(k % MAP_W, (k / MAP_W) | 0, g)) continue; const q = [k]; c[k] = id;
    for (let h = 0; h < q.length; h++) { const x = q[h] % MAP_W, y = (q[h] / MAP_W) | 0; for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { if (!isAisle(nx, ny, g)) continue; const n = ny * MAP_W + nx; if (c[n] < 0) { c[n] = id; q.push(n); } } } id++; }
  if (!g) compCache = c; return c;
}
function served(m, g) {   // un poste est desservi si une allée reliée à la réception passe à moins de 10 m de son point de dépose
  const [px, py] = outPos(m); return !!nearestAisle(Math.floor(px / T), Math.floor(py / T), g, recComp(g));
}
const craneAt = (tx, ty) => { for (const id of S.cranes || []) { const s = SECTORS.find(z => z.id === id); if (s && inR(s.r, tx, ty)) return s; } return null; };
const mCenterTile = m => { const [w, h] = dims(m); return [Math.floor(m.x + w / 2), Math.floor(m.y + h / 2)]; };
const outPos = m => { const [w, h] = dims(m); return (m.x + w) < MAP_W ? [(m.x + w) * T + 9, (m.y + h / 2) * T] : [m.x * T - 9, (m.y + h / 2) * T]; };
function target(j) {
  const op = j.ops[0];
  if (op === 'lib') return {mid: null, x: EXPP[0], y: EXPP[1]};
  let cands = S.machines.filter(m => m.t === OP2MT[op] && !m.lock && served(m));
  if (j.kind === 'part' && op === 'rem' && S.kits[j.wo] && S.kits[j.wo].mid) cands = cands.filter(m => m.id === S.kits[j.wo].mid);
  if (!cands.length) return null;
  let best = null, bs = 1e9;
  for (const m of cands) {
    const [cx, cy] = machineCenter(m), inc = S.lifts.filter(l => l.tgt && l.tgt.mid === m.id).length;
    const sc = m.q.length + (m.job ? 1 : 0) + inc + (Math.abs(cx - j.px) + Math.abs(cy - j.py)) / T / 60;
    if (sc < bs) { bs = sc; best = m; }
  }
  const [cx, cy] = machineCenter(best);
  return {mid: best.id, x: cx, y: cy};
}
function freeLift(x, y, type = 'lift') {
  let best = null, bd = 1e9;
  for (const l of S.lifts) if ((l.type || 'lift') === type && (l.st === 'idle' || l.st === 'park')) { const d = Math.abs(l.x - x) + Math.abs(l.y - y); if (d < bd) { bd = d; best = l; } }
  return best;
}
function moveLift(l, dist) {
  while (dist > 0 && l.path.length) {
    const [tx, ty] = l.path[0], dx = tx - l.x, dy = ty - l.y, d = Math.hypot(dx, dy);
    if (d > .01) l.dir = Math.atan2(dy, dx);
    if (d <= dist) { l.x = tx; l.y = ty; l.path.shift(); dist -= d; } else { l.x += dx / d * dist; l.y += dy / d * dist; dist = 0; }
  }
  return l.path.length === 0;
}

function step(dt, offline) {
  for (const j of S.jobs) if (!j.tl) { j.tl = []; j.trips = j.trips || []; j.dist = j.dist || 0; j.last = j.last || 'Réception'; }
  S.day += dt;
  S.money -= (1 + .25 * S.machines.length + .2 * S.lifts.length) * dt;   // frais fixes : personnel, énergie, entretien
  for (const j of S.jobs) {
    if ((j.state === 'arrive' || j.state === 'wait') && S.day >= j.waitUntil) { if (j.state === 'wait' && j.tl) j.tl.push({op: 'piece', r: j.waitAt || j.waitUntil, e: S.day}); j.state = 'ready'; j.readyAt = S.day; }
    if (j.state === 'lib' && S.day >= j.waitUntil) { j.ops.shift(); finishJob(j); }
    if (j.state === 'crane' && j.crane) {
      const c = j.crane, k = Math.min(1, (S.day - c.t0) / Math.max(.001, c.t1 - c.t0)); j.px = c.from[0] + (c.to[0] - c.from[0]) * k; j.py = c.from[1] + (c.to[1] - c.from[1]) * k;
      if (k >= 1) { const m = M(c.mid); if (j.trips) j.trips.push({from: j.last, to: m ? MT[m.t].short : '?', d: Math.round(c.d), crane: true}); j.qAt = S.day; j.crane = null;
        if (!m) j.state = 'ready'; else { m.q.push(j.id); j.state = 'queue'; m.q.sort((x, y) => prio(J(y)) - prio(J(x))); } }
    }
  }
  S.jobs = S.jobs.filter(j => j.state !== 'gone');
  // affectation des chariots (priorité aux urgences)
  const ready = S.jobs.filter(j => j.state === 'ready').sort((a, b) => prio(b) - prio(a) || a.created - b.created);
  for (const j of ready) {
    const tg = target(j);
    if (!tg) { j.missing = j.ops[0]; continue; }
    j.missing = null;
    if (tg.mid && j.kind !== 'part') {   // même secteur couvert par un pont roulant : transfert par le pont, sans chariot
      const s1 = craneAt(Math.floor(j.px / T), Math.floor(j.py / T)), tm = M(tg.mid), s2 = tm ? craneAt(...mCenterTile(tm)) : null;
      if (s1 && s1 === s2) {
        S.craneBusy = S.craneBusy || {}; if (S.day < (S.craneBusy[s1.id] || 0)) { j.waitLift = true; continue; }
        const d = Math.hypot(tg.x - j.px, tg.y - j.py) / T, t1 = S.day + .03 + d / 400; S.craneBusy[s1.id] = t1;
        j.waitLift = false; j.state = 'crane'; j.assignAt = S.day; if (j.readyAt == null) j.readyAt = S.day; j.crane = {s: s1.id, from: [j.px, j.py], to: [tg.x, tg.y], t0: S.day, t1, mid: tg.mid, d};
        continue;
      }
    }
    const l = freeLift(j.px, j.py, j.kind === 'part' ? 'cart' : 'lift');
    if (!l) { j.waitLift = true; continue; }
    j.waitLift = false; j.state = 'assigned'; j.assignAt = S.day; if (j.readyAt == null) j.readyAt = S.day;
    l.st = 'pick'; l.job = j.id; l.tgt = tg; l.path = route([l.x, l.y], [j.px, j.py]);
  }
  // déplacement des chariots
  S.lifts.forEach((l, i) => {
    const j = l.job ? J(l.job) : null;
    const v = (l.type === 'cart' ? CART_TPD : LIFT_TPD) * T * dt * (j && j.fast ? 3 : 1);
    if (l.st === 'idle') { l.idleT += dt; if (l.idleT > .6) { const p = PARK(i); if (Math.abs(l.x - p[0]) + Math.abs(l.y - p[1]) > 4) { l.st = 'park'; l.path = route([l.x, l.y], p); } else l.idleT = -1e9; } return; }
    const x0 = l.x, y0 = l.y, done = moveLift(l, v);
    if (l.st === 'carry' && j) { j.px = l.x; j.py = l.y; const dd = (Math.abs(l.x - x0) + Math.abs(l.y - y0)) / T; j.dist = (j.dist || 0) + dd; j.legD = (j.legD || 0) + dd; }
    if (!done) return;
    if (l.st === 'park') { l.st = 'idle'; l.idleT = -1e9; return; }
    if (l.st === 'pick') {
      if (!j) { l.st = 'idle'; l.idleT = 0; l.job = null; l.tgt = null; return; }
      j.state = 'carried'; l.st = 'carry'; l.path = route([l.x, l.y], [l.tgt.x, l.tgt.y]);
      return;
    }
    if (l.st === 'carry') {
      if (j) {
        if (j.trips) { const tm = l.tgt.mid === null ? null : M(l.tgt.mid); j.trips.push({from: j.last, to: tm ? MT[tm.t].short : 'Expédition', d: Math.round(j.legD || 0)}); j.legD = 0; j.qAt = S.day; }
        if (l.tgt.mid === null) { j.state = 'lib'; j.waitUntil = S.day + (j.fast ? .2 : .5); [j.px, j.py] = EXPP; }
        else { const m = M(l.tgt.mid); if (!m) { j.state = 'ready'; } else if (j.kind === 'part' && m.t === 'rem') { [j.px, j.py] = outPos(m); kitArrive(j, m); } else { m.q.push(j.id); j.state = 'queue'; m.q.sort((x, y) => prio(J(y)) - prio(J(x))); } }
      }
      l.st = 'idle'; l.idleT = 0; l.job = null; l.tgt = null;
    }
  });
  // machines
  for (const m of S.machines) {
    if (!m.job && m.q.length) {
      const j = J(m.q.shift()); if (!j) continue;
      m.job = j.id; j.state = 'proc'; m.prog = 0; j.procAt = S.day;
      const op = j.ops[0];
      m.need = MT[m.t].days * PROGS[j.prog].f * (op === 'rem' && j.joints ? 1.3 : 1) / (1 + .3 * (m.lvl - 1)) * (j.fast ? 1 / 3 : 1) * ((m.t === 'dem' || m.t === 'rem') && !craneAt(...mCenterTile(m)) ? 1.25 : 1);
      emit('proc', {op, j});
    }
    if (m.job) {
      const rate = S.day < (m.down || 0) ? 0 : (S.day < (m.slow || 0) ? .5 : 1);   // poste en panne ou ralenti (aléas)
      m.prog += dt * rate; m.util += (1 - m.util) * Math.min(1, dt * .8);
      if (m.prog >= m.need) {
        const j = J(m.job); m.job = null;
        if (j) {
          const op = j.ops[0]; [j.px, j.py] = outPos(m); j.state = 'ready';
          if (j.tl) j.tl.push({op, r: j.readyAt != null ? j.readyAt : j.created, a: j.assignAt != null ? j.assignAt : j.procAt, q: j.qAt != null ? j.qAt : j.procAt, s: j.procAt, e: S.day});
          j.readyAt = S.day; j.assignAt = null; j.qAt = null; j.last = MT[m.t].short;
          if (op === 'cnd') discoveries(j);
          if (op === 'dem' && S.mode === 'realiste' && j.kind === 'train') splitJob(j);
          else j.ops.shift();
        }
      }
    } else m.util += (0 - m.util) * Math.min(1, dt * .8);
  }
  // chantiers et audits
  for (const b of BAYS) { const st = S.bays[b.id]; if (st.end !== null && S.day >= st.end) { st.open = true; st.end = null; toast(`🏗️ Travée ${b.id} aménagée : nouvel espace disponible`, 'good'); snd('cash'); } }
  for (const k in S.audits) if (S.day >= S.audits[k]) { delete S.audits[k]; S.unlocked[k] = true; toast(`🧾 Agrément obtenu : ${PROGS[k].name}`, 'good'); snd('cash'); }
  // commandes et offres
  if (!offline) {
    for (const o of S.orders) if (o.status === 'carnet' && S.day > o.launchBy) {
      o.status = 'annule'; S.rep[o.client] = Math.max(0, S.rep[o.client] - 5);
      toast(`⚠️ ${CLIENTS[o.client].name} annule sa commande non lancée (réputation −5)`, 'badt'); snd('alert');
    }
    S.offers = S.offers.filter(o => { if (S.day > o.expires) { S.rep[o.client] = Math.max(0, S.rep[o.client] - 1); return false; } return true; });
    if (S.day >= S.nextOffer) { if (S.offers.length < 4) genOffer(); S.nextOffer = S.day + (1 + Math.random() * 2) / (1 + repAvg() / 150); }
  }
  S.orders = S.orders.filter(o => !(o.status === 'done' || o.status === 'annule') || S.day - (o.deadline || 0) < 6).slice(-40);
}
const prio = j => (j ? (j.fast ? 3 : 0) + (S.orders.find(o => o.id === j.oid)?.type === 'prestige' ? 2 : 0) : 0);

// --- charge des postes et délais estimés ---
const needOf = (j, t, m) => MT[t].days * PROGS[j.prog].f * (j.fast ? 1 / 3 : 1) / (m ? 1 + .3 * (m.lvl - 1) : 1);
const BASE_OPS = ['dem', 'net', 'cnd', 'fin', 'rem', 'ess'];
function loadInfo(withCarnet) {
  const L = {};
  for (const t of MT_ORDER) {
    const ms = S.machines.filter(m => m.t === t); if (!ms.length) continue;
    let work = 0, q = 0, util = 0;
    for (const m of ms) { work += (m.job ? Math.max(0, m.need - m.prog) : 0); for (const id of m.q) { const j = J(id); if (j) work += needOf(j, t, m); } q += m.q.length; util += m.util; }
    for (const j of S.jobs) if (['ready', 'assigned', 'carried', 'arrive'].includes(j.state) && OP2MT[j.ops[0]] === t) { work += needOf(j, t); q++; }
    if (withCarnet) for (const o of S.orders) if (o.status === 'carnet' && BASE_OPS.some(op => OP2MT[op] === t)) work += MT[t].days * PROGS[o.prog].f * o.qty;
    L[t] = {n: ms.length, work: work / ms.length, q, util: util / ms.length};
  }
  return L;
}
function bottleneck(L) { let bt = null, bw = -1; for (const t in L) if (L[t].work > bw) { bw = L[t].work; bt = t; } return {t: bt, w: Math.max(0, bw)}; }
function estLead(prog, qty, L) {
  const p = PROGS[prog]; let tot = .5, warn = null, maxProc = 0;
  for (const op of BASE_OPS) {
    const t = OP2MT[op]; if (!L[t]) return {d: Infinity, warn: `aucun poste « ${MT[t].short} »`};
    const proc = MT[t].days * p.f; tot += L[t].work + proc + .25; maxProc = Math.max(maxProc, proc / L[t].n);
  }
  const pc = .3 + (p.mil ? .15 : 0);
  for (const [op, pr] of [['chr', pc], ['deg', pc], ['usi', .6]]) {
    const t = OP2MT[op]; if (!L[t]) { warn = warn || `pas de ${MT[t].short.toLowerCase()} : un train corrodé resterait bloqué`; continue; }
    tot += pr * (L[t].work + MT[t].days * p.f + .25);
  }
  const waiting = S.jobs.filter(j => j.waitLift).length; tot += waiting / Math.max(1, S.lifts.length) * .3;
  tot += (qty - 1) * maxProc;
  return {d: tot, warn};
}
function verdict(e, tat) {
  if (!isFinite(e.d)) return {cls: 'bad', txt: `Impossible : ${e.warn}`, k: 'x'};
  const d = Math.ceil(e.d);
  if (e.d <= tat * .8) return {cls: 'ok', txt: `≈ ${d} j pour un TAT de ${tat} j · à temps`, k: 'ok'};
  if (e.d <= tat) return {cls: 'wc', txt: `≈ ${d} j pour un TAT de ${tat} j · juste`, k: 'w'};
  return {cls: 'bad', txt: `≈ ${d} j pour un TAT de ${tat} j · retard probable`, k: 'x'};
}

function genOffer() {
  const progs = PK.filter(k => S.unlocked[k]);
  const w = progs.map(k => 1 + PROGS[k].size * .6);
  let x = Math.random() * w.reduce((a, b) => a + b, 0), prog = progs[0];
  for (let i = 0; i < progs.length; i++) { x -= w[i]; if (x <= 0) { prog = progs[i]; break; } }
  const p = PROGS[prog];
  let type = 'normal', roll = Math.random();
  if (roll < .12 && (S.stock[prog] || 0) > 0) type = 'aog';
  else if (roll < .2 && !p.mil && p.size >= 2 && repAvg() > 55) type = 'prestige';
  const pool = type === 'prestige' ? ['gv'] : CK.filter(k => !CLIENTS[k].gov && !!CLIENTS[k].mil === p.mil);
  const client = pool[Math.floor(Math.random() * pool.length)];
  const qty = type === 'aog' ? 1 : 1 + Math.floor(Math.random() * (p.size <= 1 ? 3 : 2));
  let price = p.price * (.9 + Math.random() * .25) * (1 + (S.rep[client] - 50) / 250);
  let tat = Math.round(p.tat * (.9 + Math.random() * .3)), margin = p.margin;
  if (type === 'prestige') { price *= 1.8; tat = Math.round(tat * .7); margin = Math.min(.6, margin + .2); }
  S.offers.push({id: S.nid++, client, prog, qty, price: Math.round(price * 10) / 10, margin, tat, type, expires: S.day + 3});
}

const PROMISE = {tight: {k: 'Serré', tf: .75, pf: 1.15, pen: 2}, std: {k: 'Standard', tf: 1, pf: 1, pen: 1}, comfort: {k: 'Confort', tf: 1.25, pf: .9, pen: 0}};
const promiseOf = (o, p) => { const P = PROMISE[p]; return {tat: Math.round(o.tat * P.tf), price: Math.round(o.price * P.pf * 10) / 10, pen: P.pen}; };
function acceptOffer(id, promise = 'std') {
  const o = S.offers.find(x => x.id === id); if (!o) return;
  if (o.type === 'aog') {
    if (!(S.stock[o.prog] > 0)) return;
    S.stock[o.prog]--; const prime = Math.round(o.price * .6 * 10) / 10; S.money += prime; S.stats.revenue += prime;
    S.rep[o.client] = Math.min(100, S.rep[o.client] + 3);
    spawnJob(null, {prog: o.prog, toStock: true, waitUntil: S.day + 1}); anim('out', CLIENTS[o.client].col, `AOG +${fmt(prime)}`);
    toast(`🚨 AOG : train d’échange expédié à ${CLIENTS[o.client].name} (+${fmt(prime)}). Le train endommagé arrive demain.`, 'good'); snd('cash');
  } else {
    const pr = promiseOf(o, promise);
    S.orders.push({id: o.id, client: o.client, prog: o.prog, qty: o.qty, price: pr.price, margin: o.margin, tat: pr.tat, pen: pr.pen, promise, type: o.type, status: 'carnet', launchBy: S.day + 6, deadline: null, delivered: 0});
    snd('click');
  }
  S.offers = S.offers.filter(x => x !== o);
}
function refuseOffer(id) { const o = S.offers.find(x => x.id === id); if (!o) return; S.rep[o.client] = Math.max(0, S.rep[o.client] - 3); S.offers = S.offers.filter(x => x !== o); snd('click'); }

function reqStatus(k) {
  const r = PROGS[k].req; if (!r) return null;
  const items = [{t: `Réputation moyenne ≥ ${r.rep}`, ok: repAvg() >= r.rep, v: Math.round(repAvg())}];
  for (const t in r.m) items.push({t: `${MT[t].short} × ${r.m[t]}`, ok: countType(t) >= r.m[t], v: `${countType(t)}/${r.m[t]}`});
  if (r.bay) items.push({t: `Travée ${r.bay} aménagée`, ok: S.bays[r.bay].open, v: S.bays[r.bay].open ? 'oui' : 'non'});
  return {items, ok: items.every(i => i.ok)};
}
function startAudit(k) {
  const st = reqStatus(k), r = PROGS[k].req;
  if (!st || !st.ok || S.money < r.cost || S.audits[k] || S.unlocked[k]) return;
  S.money -= r.cost; S.audits[k] = S.day + r.days; snd('click');
  toast(`🧾 Audit d’agrément lancé pour ${PROGS[k].name} (${r.days} jours)`);
}

// =====================================================================
// 4. RENDU (canvas)
// =====================================================================
const PORTRAITS = {"andreas": "<rect x=\"-12.0\" y=\"26\" width=\"24\" height=\"32\" rx=\"8\" fill=\"#cc9672\"/><g transform=\"translate(0,-16)\"><path d=\"M-68 140 C-68 92 -44 70 0 68 C44 70 68 92 68 140 Z\" fill=\"#13295a\"/><path d=\"M-68 112 L68 112 L68 120 L-68 120 Z\" fill=\"#c9d1dc\"/><path d=\"M-22 68 L0 88 L22 68 L14 64 L0 78 L-14 64 Z\" fill=\"#1d3a73\"/><rect x=\"20\" y=\"88\" width=\"16\" height=\"3\" fill=\"#7fb0e6\"/><rect x=\"24\" y=\"80\" width=\"2.5\" height=\"10\" fill=\"#e8c25a\"/></g><ellipse cx=\"0\" cy=\"-8\" rx=\"32\" ry=\"34\" fill=\"#cfd3da\"/><ellipse cx=\"-30\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#cc9672\"/><ellipse cx=\"30\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#cc9672\"/><ellipse cx=\"0\" cy=\"-2\" rx=\"29\" ry=\"35\" fill=\"#e2b08c\"/><path d=\"M-28 -14 C-30 -38 -12 -47 4 -46 C21 -45 31 -35 28 -14 C25 -26 15 -31 3 -31 C-9 -31 -20 -27 -28 -14 Z\" fill=\"#d6dae1\"/><path d=\"M-16 -40 C-6 -36 6 -36 16 -40 M-20 -34 C-8 -30 8 -30 20 -34\" stroke=\"#b3b8c1\" stroke-width=\"1.5\" fill=\"none\"/><path d=\"M-12 -24 Q0 -27 12 -24 M-9 -19 Q0 -21 9 -19\" stroke=\"#cc9672\" stroke-width=\"1.3\" fill=\"none\"/><path d=\"M-21 -2 l-3 -2 M-21 1 l-3 1 M21 -2 l3 -2 M21 1 l3 1\" stroke=\"#cc9672\" stroke-width=\"1.2\"/><path d=\"M-12 12 Q-15 18 -12 24 M12 12 Q15 18 12 24\" stroke=\"#cc9672\" stroke-width=\"1.4\" fill=\"none\"/><ellipse cx=\"-11\" cy=\"-3\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"-10.6\" cy=\"-2.8\" r=\"3.1\" fill=\"#6b5a48\"/><circle cx=\"-10.6\" cy=\"-2.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"-9.6\" cy=\"-3.9\" r=\"0.9\" fill=\"#ffffff\"/><ellipse cx=\"11\" cy=\"-3\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"11.4\" cy=\"-2.8\" r=\"3.1\" fill=\"#6b5a48\"/><circle cx=\"11.4\" cy=\"-2.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"12.4\" cy=\"-3.9\" r=\"0.9\" fill=\"#ffffff\"/><path d=\"M-18 -14 Q-11 -17 -4 -14 M4 -14 Q11 -17 18 -14\" stroke=\"#c3c7ce\" stroke-width=\"3.2\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M1 -3 Q5 6 -1 9\" stroke=\"#cc9672\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M-8 18 Q0 25 8 18\" stroke=\"#b5584a\" stroke-width=\"2.2\" fill=\"none\" stroke-linecap=\"round\"/>", "mickael": "<rect x=\"-12.0\" y=\"26\" width=\"24\" height=\"32\" rx=\"8\" fill=\"#d99f78\"/><g transform=\"translate(0,-16)\"><path d=\"M-70 140 C-70 92 -44 70 0 68 C44 70 70 92 70 140 Z\" fill=\"#1f2a44\"/><path d=\"M-20 68 L0 104 L20 68 Z\" fill=\"#16181d\"/><path d=\"M-24 68 L-6 110 L-16 116 L-34 74 Z\" fill=\"#2b3a5c\"/><path d=\"M24 68 L6 110 L16 116 L34 74 Z\" fill=\"#2b3a5c\"/><path d=\"M-50 78 C-44 98 -44 118 -46 140\" stroke=\"#101215\" stroke-width=\"10\" fill=\"none\"/><path d=\"M50 78 C44 98 44 118 46 140\" stroke=\"#101215\" stroke-width=\"10\" fill=\"none\"/></g><ellipse cx=\"0\" cy=\"-8\" rx=\"32\" ry=\"34\" fill=\"#4a3426\"/><ellipse cx=\"-31\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#d99f78\"/><ellipse cx=\"31\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#d99f78\"/><ellipse cx=\"0\" cy=\"-2\" rx=\"30\" ry=\"35\" fill=\"#ebb994\"/><path d=\"M-25 -22 C-22 -40 -6 -47 7 -46 C20 -45 28 -36 26 -21 C23 -28 17 -31 10 -30 C4 -36 -6 -35 -12 -30 C-17 -29 -22 -26 -25 -22 Z\" fill=\"#4a3426\"/><path d=\"M-6 -42 C0 -46 8 -46 14 -42\" stroke=\"#6a4c38\" stroke-width=\"1.6\" fill=\"none\"/><path d=\"M-29 2 C-29 22 -20 40 0 44 C20 40 29 22 29 2 C26 10 21 15 15 15 C10 12 5 11 0 12 C-5 11 -10 12 -15 15 C-21 15 -26 10 -29 2 Z\" fill=\"#4a3628\"/><path d=\"M-5 32 q2 5 0 9\" stroke=\"#a7a19a\" stroke-width=\"1.6\" fill=\"none\" stroke-linecap=\"round\" opacity=\".8\"/><path d=\"M5 33 q1 4 -1 8\" stroke=\"#a7a19a\" stroke-width=\"1.6\" fill=\"none\" stroke-linecap=\"round\" opacity=\".8\"/><path d=\"M-12 28 q1 4 0 7\" stroke=\"#a7a19a\" stroke-width=\"1.6\" fill=\"none\" stroke-linecap=\"round\" opacity=\".8\"/><ellipse cx=\"-11\" cy=\"-4\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"-10.6\" cy=\"-3.8\" r=\"3.1\" fill=\"#7d95a0\"/><circle cx=\"-10.6\" cy=\"-3.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"-9.6\" cy=\"-4.9\" r=\"0.9\" fill=\"#ffffff\"/><ellipse cx=\"11\" cy=\"-4\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"11.4\" cy=\"-3.8\" r=\"3.1\" fill=\"#7d95a0\"/><circle cx=\"11.4\" cy=\"-3.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"12.4\" cy=\"-4.9\" r=\"0.9\" fill=\"#ffffff\"/><path d=\"M-18 -14 Q-11 -17 -4 -14 M4 -14 Q11 -17 18 -14\" stroke=\"#3a2a20\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M1 -3 Q5 6 -1 9\" stroke=\"#d99f78\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M-9 20 Q0 28 9 20 Q0 23 -9 20 Z\" fill=\"#ffffff\" stroke=\"#7a3d33\" stroke-width=\"1.2\"/>", "laurent": "<rect x=\"-12.0\" y=\"26\" width=\"24\" height=\"32\" rx=\"8\" fill=\"#e2ad88\"/><g transform=\"translate(0,-16)\"><path d=\"M-66 140 C-66 94 -42 72 0 70 C42 72 66 94 66 140 Z\" fill=\"#294a86\"/><path d=\"M-17 70 L0 92 L17 70 Z\" fill=\"#d7e6f7\"/><path d=\"M-17 70 L-6 84 L-12 88 Z M17 70 L6 84 L12 88 Z\" fill=\"#ffffff\"/><path d=\"M-3 86 L3 86 L5 124 L0 130 L-5 124 Z\" fill=\"#0b2a5c\"/><path d=\"M-22 72 L-8 116 M22 72 L8 116\" stroke=\"#1d3a6e\" stroke-width=\"3\"/><path d=\"M-30 74 L-26 104\" stroke=\"#1f62b5\" stroke-width=\"2\"/><rect x=\"-38\" y=\"104\" width=\"22\" height=\"28\" rx=\"3\" fill=\"#ffffff\"/><rect x=\"-38\" y=\"104\" width=\"22\" height=\"7\" rx=\"2\" fill=\"#0b2a5c\"/></g><ellipse cx=\"-28\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#e2ad88\"/><ellipse cx=\"28\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#e2ad88\"/><path d=\"M-27 -6 C-27 22 -16 40 0 42 C16 40 27 22 27 -6 C27 -28 15 -38 0 -38 C-15 -38 -27 -28 -27 -6 Z\" fill=\"#f4cbaa\"/><path d=\"M-29 -4 C-33 -36 -10 -48 6 -46 C24 -45 34 -30 29 -4 C27 -16 22 -24 12 -27 C3 -20 -12 -17 -23 -21 C-26 -16 -28 -11 -29 -4 Z\" fill=\"#e8c25a\"/><path d=\"M-14 -40 C-4 -36 6 -34 18 -36 M-20 -30 C-10 -27 0 -27 10 -29\" stroke=\"#c99a33\" stroke-width=\"1.6\" fill=\"none\" stroke-linecap=\"round\"/><ellipse cx=\"-11\" cy=\"-4\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"-10.6\" cy=\"-3.8\" r=\"3.1\" fill=\"#2f86e8\"/><circle cx=\"-10.6\" cy=\"-3.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"-9.6\" cy=\"-4.9\" r=\"0.9\" fill=\"#ffffff\"/><ellipse cx=\"11\" cy=\"-4\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"11.4\" cy=\"-3.8\" r=\"3.1\" fill=\"#2f86e8\"/><circle cx=\"11.4\" cy=\"-3.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"12.4\" cy=\"-4.9\" r=\"0.9\" fill=\"#ffffff\"/><path d=\"M-18 -14 Q-11 -17 -4 -14 M4 -14 Q11 -17 18 -14\" stroke=\"#c99a33\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M1 -3 Q5 6 -1 9\" stroke=\"#e2ad88\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M-8 18 Q0 25 8 18\" stroke=\"#b5584a\" stroke-width=\"2.2\" fill=\"none\" stroke-linecap=\"round\"/><ellipse cx=\"-17\" cy=\"9\" rx=\"5\" ry=\"3\" fill=\"#f2a08a\" opacity=\".35\"/><ellipse cx=\"17\" cy=\"9\" rx=\"5\" ry=\"3\" fill=\"#f2a08a\" opacity=\".35\"/>", "arnaud": "<rect x=\"-12.0\" y=\"26\" width=\"24\" height=\"32\" rx=\"8\" fill=\"#dfa985\"/><g transform=\"translate(0,-16)\"><path d=\"M-66 140 C-66 94 -42 72 0 70 C42 72 66 94 66 140 Z\" fill=\"#0b2a5c\"/><path d=\"M-20 70 L-4 84 L-10 92 L-26 76 Z M20 70 L4 84 L10 92 L26 76 Z\" fill=\"#7fb0e6\"/><path d=\"M0 84 L0 108\" stroke=\"#071c40\" stroke-width=\"2\"/><circle cx=\"0\" cy=\"96\" r=\"1.6\" fill=\"#ffffff\"/><circle cx=\"0\" cy=\"104\" r=\"1.6\" fill=\"#ffffff\"/><rect x=\"22\" y=\"100\" width=\"26\" height=\"12\" rx=\"3\" fill=\"#ffffff\"/><text x=\"35.0\" y=\"109.0\" font-family=\"'DM Sans','Fira Sans','DejaVu Sans',sans-serif\" font-size=\"6\" font-weight=\"900\" fill=\"#0b2a5c\" text-anchor=\"middle\" >SUPPLY</text></g><ellipse cx=\"0\" cy=\"-8\" rx=\"30\" ry=\"34\" fill=\"#5a3b26\"/><ellipse cx=\"-28.5\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#dfa985\"/><ellipse cx=\"28.5\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#dfa985\"/><path d=\"M-27.5 -6 C-27.5 22 -16 40 0 42 C16 40 27.5 22 27.5 -6 C27.5 -28 15 -38 0 -38 C-15 -38 -27.5 -28 -27.5 -6 Z\" fill=\"#f1c4a0\"/><path d=\"M-28 -10 C-31 -36 -12 -47 4 -46 C21 -45 31 -34 28 -10 C26 -22 19 -28 8 -30 L0 -25 C-10 -29 -21 -24 -28 -10 Z\" fill=\"#5a3b26\"/><path d=\"M0 -25 L6 -44\" stroke=\"#3f2818\" stroke-width=\"1.4\"/><ellipse cx=\"-11\" cy=\"-4\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"-10.6\" cy=\"-3.8\" r=\"3.1\" fill=\"#6b4423\"/><circle cx=\"-10.6\" cy=\"-3.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"-9.6\" cy=\"-4.9\" r=\"0.9\" fill=\"#ffffff\"/><ellipse cx=\"11\" cy=\"-4\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"11.4\" cy=\"-3.8\" r=\"3.1\" fill=\"#6b4423\"/><circle cx=\"11.4\" cy=\"-3.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"12.4\" cy=\"-4.9\" r=\"0.9\" fill=\"#ffffff\"/><path d=\"M-18 -14 Q-11 -17 -4 -14 M4 -14 Q11 -17 18 -14\" stroke=\"#4a2f1d\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M1 -3 Q5 6 -1 9\" stroke=\"#dfa985\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M-8 18 Q0 25 8 18\" stroke=\"#b5584a\" stroke-width=\"2.2\" fill=\"none\" stroke-linecap=\"round\"/><ellipse cx=\"-17\" cy=\"9\" rx=\"5\" ry=\"3\" fill=\"#f2a08a\" opacity=\".35\"/><ellipse cx=\"17\" cy=\"9\" rx=\"5\" ry=\"3\" fill=\"#f2a08a\" opacity=\".35\"/>", "vincent": "<rect x=\"-9.0\" y=\"26\" width=\"18\" height=\"32\" rx=\"8\" fill=\"#e0b394\"/><g transform=\"translate(0,-16)\"><path d=\"M-50 140 C-50 98 -32 74 0 72 C32 74 50 98 50 140 Z\" fill=\"#f4f6f9\"/><path d=\"M-12 72 L0 86 L12 72 Z\" fill=\"#e3e8ef\"/><path d=\"M-2 82 L2 82 L3 126 L0 131 L-3 126 Z\" fill=\"#0b2a5c\"/><rect x=\"22\" y=\"94\" width=\"14\" height=\"2\" fill=\"#9aa6ba\"/><rect x=\"26\" y=\"86\" width=\"2.4\" height=\"10\" fill=\"#1f62b5\"/></g><ellipse cx=\"0\" cy=\"-8\" rx=\"27\" ry=\"35\" fill=\"#2b2420\"/><ellipse cx=\"-25.5\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#e0b394\"/><ellipse cx=\"25.5\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#e0b394\"/><path d=\"M-24.5 -6 C-24.5 22 -16 41 0 43 C16 41 24.5 22 24.5 -6 C24.5 -28 15 -38 0 -38 C-15 -38 -24.5 -28 -24.5 -6 Z\" fill=\"#f3cfb3\"/><path d=\"M-26 -8 C-28 -36 -10 -46 4 -45 C19 -44 28 -33 26 -10 C22 -24 10 -30 -6 -30 C-14 -28 -22 -20 -26 -8 Z\" fill=\"#2b2420\"/><path d=\"M-6 -30 L-10 -44\" stroke=\"#4a3f38\" stroke-width=\"1.3\"/><ellipse cx=\"-9\" cy=\"-4\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"-8.6\" cy=\"-3.8\" r=\"3.1\" fill=\"#5a6b7d\"/><circle cx=\"-8.6\" cy=\"-3.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"-7.6\" cy=\"-4.9\" r=\"0.9\" fill=\"#ffffff\"/><ellipse cx=\"9\" cy=\"-4\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"9.4\" cy=\"-3.8\" r=\"3.1\" fill=\"#5a6b7d\"/><circle cx=\"9.4\" cy=\"-3.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"10.4\" cy=\"-4.9\" r=\"0.9\" fill=\"#ffffff\"/><path d=\"M-15 -13 L-4 -11 M4 -11 L15 -13\" stroke=\"#2b2420\" stroke-width=\"2.4\" stroke-linecap=\"round\"/><rect x=\"-17\" y=\"-10\" width=\"15\" height=\"11\" rx=\"3\" fill=\"none\" stroke=\"#2b2420\" stroke-width=\"1.6\"/><rect x=\"2\" y=\"-10\" width=\"15\" height=\"11\" rx=\"3\" fill=\"none\" stroke=\"#2b2420\" stroke-width=\"1.6\"/><path d=\"M-2 -6 L2 -6\" stroke=\"#2b2420\" stroke-width=\"1.6\"/><path d=\"M1 -3 Q5 6 -1 9\" stroke=\"#e0b394\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M-6 20 L6 20\" stroke=\"#a5584a\" stroke-width=\"2\" stroke-linecap=\"round\"/>", "christophe": "<path d=\"M-36 -6 C-40 -40 -14 -50 4 -48 C26 -47 40 -32 36 -4 C38 20 44 42 40 58 L22 50 L-22 50 L-40 58 C-44 40 -38 18 -36 -6 Z\" fill=\"#7a5a3c\"/><rect x=\"-12.0\" y=\"26\" width=\"24\" height=\"32\" rx=\"8\" fill=\"#dca783\"/><g transform=\"translate(0,-16)\"><path d=\"M-66 140 C-66 94 -42 72 0 70 C42 72 66 94 66 140 Z\" fill=\"#1f8a8a\"/><circle cx=\"-44\" cy=\"100\" r=\"6\" fill=\"#f2a23a\"/><circle cx=\"-44\" cy=\"100\" r=\"2.2\" fill=\"#ffffff\" opacity=\".8\"/><circle cx=\"-22\" cy=\"124\" r=\"6\" fill=\"#f2d23a\"/><circle cx=\"-22\" cy=\"124\" r=\"2.2\" fill=\"#ffffff\" opacity=\".8\"/><circle cx=\"30\" cy=\"96\" r=\"6\" fill=\"#f2a23a\"/><circle cx=\"30\" cy=\"96\" r=\"2.2\" fill=\"#ffffff\" opacity=\".8\"/><circle cx=\"46\" cy=\"126\" r=\"6\" fill=\"#e66a4e\"/><circle cx=\"46\" cy=\"126\" r=\"2.2\" fill=\"#ffffff\" opacity=\".8\"/><circle cx=\"8\" cy=\"130\" r=\"6\" fill=\"#e66a4e\"/><circle cx=\"8\" cy=\"130\" r=\"2.2\" fill=\"#ffffff\" opacity=\".8\"/><circle cx=\"-50\" cy=\"128\" r=\"6\" fill=\"#f2d23a\"/><circle cx=\"-50\" cy=\"128\" r=\"2.2\" fill=\"#ffffff\" opacity=\".8\"/><path d=\"M-16 70 L0 96 L16 70 Z\" fill=\"#dca783\"/><path d=\"M-12 74 Q0 100 12 74\" stroke=\"#5a3b26\" stroke-width=\"1.2\" fill=\"none\"/><circle cx=\"0\" cy=\"98\" r=\"6\" fill=\"none\" stroke=\"#e8c25a\" stroke-width=\"1.8\"/><path d=\"M0 92 V104 M0 98 L-4 102 M0 98 L4 102\" stroke=\"#e8c25a\" stroke-width=\"1.4\"/></g><ellipse cx=\"-30\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#dca783\"/><ellipse cx=\"30\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#dca783\"/><ellipse cx=\"0\" cy=\"-2\" rx=\"29\" ry=\"35\" fill=\"#efbf9b\"/><path d=\"M-30 -10 C-31 -34 -14 -44 3 -43 C20 -43 31 -33 30 -10 C26 -24 16 -30 2 -30 C-12 -30 -24 -24 -30 -10 Z\" fill=\"#7a5a3c\"/><path d=\"M-31 -20 C-14 -28 14 -28 31 -20 L30 -14 C14 -22 -14 -22 -30 -14 Z\" fill=\"#e66a4e\"/><path d=\"M-30 -17 C-14 -25 14 -25 30 -17\" stroke=\"#f2d23a\" stroke-width=\"1.6\" fill=\"none\"/><path d=\"M-26 8 C-24 26 -14 38 0 40 C14 38 24 26 26 8 C22 14 18 17 13 16 C8 13 4 12 0 13 C-4 12 -8 13 -13 16 C-18 17 -22 14 -26 8 Z\" fill=\"#6e5038\"/><ellipse cx=\"-11\" cy=\"-4\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"-10.6\" cy=\"-3.8\" r=\"3.1\" fill=\"#5f7f5a\"/><circle cx=\"-10.6\" cy=\"-3.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"-9.6\" cy=\"-4.9\" r=\"0.9\" fill=\"#ffffff\"/><ellipse cx=\"11\" cy=\"-4\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"11.4\" cy=\"-3.8\" r=\"3.1\" fill=\"#5f7f5a\"/><circle cx=\"11.4\" cy=\"-3.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"12.4\" cy=\"-4.9\" r=\"0.9\" fill=\"#ffffff\"/><path d=\"M-18 -14 Q-11 -17 -4 -14 M4 -14 Q11 -17 18 -14\" stroke=\"#6e5038\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/><circle cx=\"-11\" cy=\"-4\" r=\"7\" fill=\"#f2a23a\" fill-opacity=\".25\" stroke=\"#c99a33\" stroke-width=\"1.6\"/><circle cx=\"11\" cy=\"-4\" r=\"7\" fill=\"#f2a23a\" fill-opacity=\".25\" stroke=\"#c99a33\" stroke-width=\"1.6\"/><path d=\"M-4 -5 L4 -5\" stroke=\"#c99a33\" stroke-width=\"1.6\"/><path d=\"M1 -3 Q5 6 -1 9\" stroke=\"#dca783\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M-7 21 Q0 26 7 21\" stroke=\"#7a3d33\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/>", "vurpi": "<rect x=\"-12\" y=\"26\" width=\"24\" height=\"32\" rx=\"8\" fill=\"#dcaa85\"/><g transform=\"translate(0,-16)\"><path d=\"M-68 140 C-68 92 -44 70 0 68 C44 70 68 92 68 140 Z\" fill=\"#1b2a4a\"/><path d=\"M-22 68 L-4 84 L-12 94 L-30 76 Z M22 68 L4 84 L12 94 L30 76 Z\" fill=\"#24365c\"/><path d=\"M0 84 L0 104\" stroke=\"#101a30\" stroke-width=\"2\"/><circle cx=\"0\" cy=\"94\" r=\"1.5\" fill=\"#c9d1dc\"/><path d=\"M-26 74 C-22 96 -14 112 -6 124 M26 74 C22 96 14 112 6 124\" stroke=\"#1f62b5\" stroke-width=\"4\" fill=\"none\"/></g><ellipse cx=\"0\" cy=\"-8\" rx=\"32\" ry=\"34\" fill=\"#4a3020\"/><ellipse cx=\"-30\" cy=\"3\" rx=\"6\" ry=\"9\" fill=\"#dcaa85\"/><ellipse cx=\"30\" cy=\"3\" rx=\"6\" ry=\"9\" fill=\"#dcaa85\"/><path d=\"M-28 -6 C-28 22 -17 40 0 42 C17 40 28 22 28 -6 C28 -28 15 -38 0 -38 C-15 -38 -28 -28 -28 -6 Z\" fill=\"#efc4a2\"/><circle cx=\"-24\" cy=\"-24\" r=\"8\" fill=\"#4a3020\"/><path d=\"M-28.0 -24 a4.0 4.0 0 0 1 8 0\" stroke=\"#6a4630\" stroke-width=\"1.3\" fill=\"none\"/><circle cx=\"-15\" cy=\"-34\" r=\"9\" fill=\"#4a3020\"/><path d=\"M-19.5 -34 a4.5 4.5 0 0 1 9 0\" stroke=\"#6a4630\" stroke-width=\"1.3\" fill=\"none\"/><circle cx=\"-3\" cy=\"-39\" r=\"9\" fill=\"#4a3020\"/><path d=\"M-7.5 -39 a4.5 4.5 0 0 1 9 0\" stroke=\"#6a4630\" stroke-width=\"1.3\" fill=\"none\"/><circle cx=\"10\" cy=\"-38\" r=\"9\" fill=\"#4a3020\"/><path d=\"M5.5 -38 a4.5 4.5 0 0 1 9 0\" stroke=\"#6a4630\" stroke-width=\"1.3\" fill=\"none\"/><circle cx=\"21\" cy=\"-31\" r=\"8.5\" fill=\"#4a3020\"/><path d=\"M16.75 -31 a4.25 4.25 0 0 1 8.5 0\" stroke=\"#6a4630\" stroke-width=\"1.3\" fill=\"none\"/><circle cx=\"28\" cy=\"-20\" r=\"7\" fill=\"#4a3020\"/><path d=\"M24.5 -20 a3.5 3.5 0 0 1 7 0\" stroke=\"#6a4630\" stroke-width=\"1.3\" fill=\"none\"/><circle cx=\"-29\" cy=\"-12\" r=\"6.5\" fill=\"#4a3020\"/><path d=\"M-32.25 -12 a3.25 3.25 0 0 1 6.5 0\" stroke=\"#6a4630\" stroke-width=\"1.3\" fill=\"none\"/><circle cx=\"-8\" cy=\"-30\" r=\"6\" fill=\"#4a3020\"/><path d=\"M-11.0 -30 a3.0 3.0 0 0 1 6 0\" stroke=\"#6a4630\" stroke-width=\"1.3\" fill=\"none\"/><circle cx=\"6\" cy=\"-30\" r=\"6\" fill=\"#4a3020\"/><path d=\"M3.0 -30 a3.0 3.0 0 0 1 6 0\" stroke=\"#6a4630\" stroke-width=\"1.3\" fill=\"none\"/><circle cx=\"17\" cy=\"-26\" r=\"5.5\" fill=\"#4a3020\"/><path d=\"M14.25 -26 a2.75 2.75 0 0 1 5.5 0\" stroke=\"#6a4630\" stroke-width=\"1.3\" fill=\"none\"/><circle cx=\"-19\" cy=\"-24\" r=\"5\" fill=\"#4a3020\"/><path d=\"M-21.5 -24 a2.5 2.5 0 0 1 5 0\" stroke=\"#6a4630\" stroke-width=\"1.3\" fill=\"none\"/><path d=\"M-26 6 C-24 26 -14 38 0 41 C14 38 24 26 26 6 C24 20 14 30 0 31 C-14 30 -24 20 -26 6 Z\" fill=\"#4a3020\" opacity=\".22\"/><path d=\"M-11 13 C-6 10 -2 11 0 12 C2 11 6 10 11 13 C6 13 3 14 0 14 C-3 14 -6 13 -11 13 Z\" fill=\"#4a3020\" opacity=\".75\"/><path d=\"M-6 31 C-4 37 4 37 6 31 C3 33 -3 33 -6 31 Z\" fill=\"#4a3020\" opacity=\".8\"/><path d=\"M-16 -3 Q-11 -8 -6 -3 M6 -3 Q11 -8 16 -3\" stroke=\"#3a2a20\" stroke-width=\"2.2\" fill=\"none\" stroke-linecap=\"round\"/><rect x=\"-21\" y=\"-11\" width=\"18\" height=\"13\" rx=\"3.5\" fill=\"#ffffff\" fill-opacity=\".12\" stroke=\"#1f1f1f\" stroke-width=\"2.4\"/><rect x=\"3\" y=\"-11\" width=\"18\" height=\"13\" rx=\"3.5\" fill=\"#ffffff\" fill-opacity=\".12\" stroke=\"#1f1f1f\" stroke-width=\"2.4\"/><path d=\"M-3 -6 L3 -6\" stroke=\"#1f1f1f\" stroke-width=\"2.2\"/><path d=\"M-21 -6 L-28 -4 M21 -6 L28 -4\" stroke=\"#1f1f1f\" stroke-width=\"2\"/><path d=\"M-17 -16 Q-11 -19 -5 -16 M5 -16 Q11 -19 17 -16\" stroke=\"#3a2a20\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M1 0 Q5 8 -1 10\" stroke=\"#dcaa85\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M-13 16 Q0 36 13 16 Z\" fill=\"#6e2a26\"/><path d=\"M-12 16.5 Q0 22 12 16.5 L11 20 Q0 24 -11 20 Z\" fill=\"#ffffff\"/><ellipse cx=\"-18\" cy=\"10\" rx=\"5\" ry=\"3\" fill=\"#f2a08a\" opacity=\".35\"/><ellipse cx=\"18\" cy=\"10\" rx=\"5\" ry=\"3\" fill=\"#f2a08a\" opacity=\".35\"/>", "oliv": "<rect x=\"-12.0\" y=\"26\" width=\"24\" height=\"32\" rx=\"8\" fill=\"#d9a37d\"/><g transform=\"translate(0,-16)\"><path d=\"M-64 140 C-64 94 -42 72 0 70 C42 72 64 94 64 140 Z\" fill=\"#13295a\"/><path d=\"M-44 80 L-24 72 L-14 140 L-40 140 Z M44 80 L24 72 L14 140 L40 140 Z\" fill=\"#f2d23a\"/><path d=\"M-42 112 L-16 110 M42 112 L16 110\" stroke=\"#dfe5ee\" stroke-width=\"5\"/></g><ellipse cx=\"0\" cy=\"-6\" rx=\"30.5\" ry=\"32\" fill=\"#3a2c22\"/><ellipse cx=\"-30\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#d9a37d\"/><ellipse cx=\"30\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#d9a37d\"/><ellipse cx=\"0\" cy=\"-2\" rx=\"29\" ry=\"32\" fill=\"#eebd98\"/><path d=\"M-28 -14 C-29 -34 -14 -40 1 -40 C17 -40 29 -33 28 -14 C24 -24 15 -28 1 -28 C-13 -28 -23 -24 -28 -14 Z\" fill=\"#3a2c22\"/><path d=\"M-16 -3 Q-11 -9 -6 -3\" stroke=\"#2a1d16\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M6 -3 Q11 -9 16 -3\" stroke=\"#2a1d16\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M-18 -14 Q-11 -17 -4 -14 M4 -14 Q11 -17 18 -14\" stroke=\"#3a2c22\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M1 -3 Q5 6 -1 9\" stroke=\"#d9a37d\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M-12 15 Q0 32 12 15 Z\" fill=\"#7a2e2a\"/><path d=\"M-11 15.5 Q0 21 11 15.5 L10 18 Q0 22 -10 18 Z\" fill=\"#ffffff\"/><ellipse cx=\"-17\" cy=\"9\" rx=\"5\" ry=\"3\" fill=\"#f2a08a\" opacity=\".35\"/><ellipse cx=\"17\" cy=\"9\" rx=\"5\" ry=\"3\" fill=\"#f2a08a\" opacity=\".35\"/><path d=\"M-46 -30 L-38 -24\" stroke=\"#f2a23a\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M-50 -12 L-41 -12\" stroke=\"#f2a23a\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M-46 6 L-38 1\" stroke=\"#f2a23a\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M46 -30 L38 -24\" stroke=\"#f2a23a\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M50 -12 L41 -12\" stroke=\"#f2a23a\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M46 6 L38 1\" stroke=\"#f2a23a\" stroke-width=\"3\" stroke-linecap=\"round\"/>", "pascal": "<rect x=\"-12\" y=\"26\" width=\"24\" height=\"32\" rx=\"8\" fill=\"#d9a582\"/><g transform=\"translate(0,-16)\"><path d=\"M-68 140 C-68 92 -44 70 0 68 C44 70 68 92 68 140 Z\" fill=\"#eef2f7\"/><path d=\"M-16 70 L0 92 L16 70 Z\" fill=\"#0b2a5c\"/><path d=\"M-24 70 L-6 116 M24 70 L6 116\" stroke=\"#c9d1dc\" stroke-width=\"3\"/><rect x=\"20\" y=\"90\" width=\"18\" height=\"22\" rx=\"2\" fill=\"#dfe5ee\"/><rect x=\"24\" y=\"84\" width=\"3\" height=\"12\" fill=\"#1f62b5\"/><rect x=\"29\" y=\"86\" width=\"3\" height=\"10\" fill=\"#7b5cd6\"/><rect x=\"-40\" y=\"98\" width=\"24\" height=\"9\" rx=\"2\" fill=\"#7b5cd6\"/><text x=\"-28\" y=\"105\" font-size=\"6\" font-weight=\"900\" fill=\"#fff\" text-anchor=\"middle\" font-family=\"sans-serif\">CND</text></g><ellipse cx=\"0\" cy=\"-8\" rx=\"31\" ry=\"34\" fill=\"#5b4535\"/><ellipse cx=\"-30\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#d9a582\"/><ellipse cx=\"30\" cy=\"2\" rx=\"6\" ry=\"9\" fill=\"#d9a582\"/><ellipse cx=\"0\" cy=\"-2\" rx=\"29\" ry=\"35\" fill=\"#ecbf9c\"/><path d=\"M-28 -12 C-30 -36 -12 -46 4 -45 C20 -44 30 -34 28 -12 C25 -24 16 -30 4 -30 C-8 -30 -21 -25 -28 -12 Z\" fill=\"#5b4535\"/><path d=\"M-29 -10 L-27 4 M29 -10 L27 4\" stroke=\"#b9b2aa\" stroke-width=\"4\" stroke-linecap=\"round\"/><path d=\"M-24 -36 Q0 -46 24 -36 L22 -30 Q0 -38 -22 -30 Z\" fill=\"#7fb0e6\" fill-opacity=\".55\" stroke=\"#1f62b5\" stroke-width=\"1.6\"/><ellipse cx=\"-11\" cy=\"-4\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"-10.6\" cy=\"-3.8\" r=\"3.1\" fill=\"#5a7a8a\"/><circle cx=\"-10.6\" cy=\"-3.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"-9.6\" cy=\"-4.9\" r=\"0.9\" fill=\"#ffffff\"/><ellipse cx=\"11\" cy=\"-4\" rx=\"5.6\" ry=\"3.9\" fill=\"#ffffff\"/><circle cx=\"11.4\" cy=\"-3.8\" r=\"3.1\" fill=\"#5a7a8a\"/><circle cx=\"11.4\" cy=\"-3.8\" r=\"1.5\" fill=\"#1a1a1a\"/><circle cx=\"12.4\" cy=\"-4.9\" r=\"0.9\" fill=\"#ffffff\"/><path d=\"M-18 -13 Q-11 -16 -4 -13 M4 -13 Q11 -16 18 -13\" stroke=\"#4a3628\" stroke-width=\"2.6\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M1 -3 Q5 6 -1 9\" stroke=\"#d9a582\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M-10 13 C-5 11 5 11 10 13 C6 15 -6 15 -10 13 Z\" fill=\"#5b4535\" opacity=\".85\"/><path d=\"M-7 20 Q0 24 7 20\" stroke=\"#9b4e42\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/>"};

// =====================================================================
// 4. RENDU : vue 3/4 isométrique (jeu) et vue de dessus (construction)
// =====================================================================
const cv = document.getElementById('map'); let ctx = cv.getContext('2d');
let dpr = 1;
const cam = {x: 0, y: 0, z: .8};      // vue de dessus : coordonnées monde (px)
const icam = {x: 0, y: 0, z: .55};    // vue 3/4 : coordonnées isométriques (px)
let build = {on: false, ghost: null, moving: null};
let selected = null;
const IK = T, IC = IK * .866, IS = IK * .5, IZ = IK * .82;
const IP = (x, y, z = 0) => [(x - y) * IC, (x + y) * IS - z * IZ];          // case (x, y, hauteur) → plan iso
const iso2tile = (ix, iy, z = 0) => { const a = ix / IC, b = (iy + z * IZ) / IS; return [(a + b) / 2, (b - a) / 2]; };
const PAL = {sn: '#0b2a5c', sb: '#1f62b5', ss: '#7fb0e6', ink: '#0b1f40', floor: '#eceff3', grid: '#dfe3ea', aisle: '#d8dee7', yel: '#f2c230', ora: '#ff9a3d', white: '#f5f7fa', grey: '#c9d1dc', ok: '#1e9e6a', bad: '#d64545', warn: '#e8a317'};
const ZCOL = {crane: '#eef2f8', chem: '#f8e3e3', cnd: '#ebe5f7', massif: '#e9edf3'};
const ZSIGN = {crane: ['DÉMONTAGE · REMONTAGE', PAL.sn], chem: ['ZONE CHIMIQUE', '#d64545'], cnd: ['SALLE CND', '#7b5cd6'], massif: ['ESSAIS', '#5d6b82']};
const TSIGN = {usi: ['USINAGE', PAL.sb], fin: ['FINITION', '#1e9e6a'], four: ['DÉGAZAGE', '#f08a2a']};
const HT = {dem: 3.3, rem: 3.3, bain: .9, chrome: .9, cnd: 1.8, four: 1.2, usi: 1.7, fin: 1.6, ess: 4.3};
const VEST = {dem: PAL.ora, rem: PAL.sb, bain: PAL.yel, chrome: PAL.yel, cnd: '#8b5cd6', four: PAL.ora, usi: PAL.sb, fin: PAL.yel, ess: PAL.ora};
const FLATCOL = {dem: PAL.sn, rem: PAL.sn, bain: '#7fc4f0', chrome: '#c9763a', cnd: '#4b3d8f', four: '#5d6b82', usi: '#b9c3d1', fin: '#8fcdb0', ess: '#9aa6ba'};

function resize() {
  dpr = Math.min((S && S.opts && S.opts.hd === false) ? 2 : 3, window.devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
  clampCam();
}
function clampCam() {
  const vw = innerWidth / cam.z, vh = innerHeight / cam.z, ww = MAP_W * T, wh = MAP_H * T;
  const mx = 120 / cam.z, top = 130 / cam.z, bot = 150 / cam.z;
  cam.x = Math.min(Math.max(cam.x, -mx - 60), Math.max(-mx, ww - vw + mx));
  cam.y = Math.min(Math.max(cam.y, -top), Math.max(-top, wh - vh + bot));
  const x0 = IP(0, MAP_H)[0] - 60, x1 = IP(MAP_W, 0)[0] + 60, y0 = IP(0, 0, 6)[1] - 40, y1 = IP(MAP_W, MAP_H)[1] + 60;
  const cx = icam.x + innerWidth / 2 / icam.z, cy = icam.y + innerHeight / 2 / icam.z;
  icam.x += Math.min(Math.max(cx, x0), x1) - cx; icam.y += Math.min(Math.max(cy, y0), y1) - cy;
}
const s2w = (sx, sy) => [sx / cam.z + cam.x, sy / cam.z + cam.y];
const s2i = (sx, sy) => [sx / icam.z + icam.x, sy / icam.z + icam.y];
function viewTile() {   // case au centre de la vue courante
  if (build.on) { const [wx, wy] = s2w(innerWidth / 2, innerHeight * .45); return [wx / T, wy / T]; }
  const [ix, iy] = s2i(innerWidth / 2, innerHeight * .45); return iso2tile(ix, iy);
}
function syncCam(toFlat) {   // garde le même endroit au centre quand on change de vue
  const [tx, ty] = viewTile();
  if (toFlat) { cam.x = tx * T - innerWidth / 2 / cam.z; cam.y = ty * T - innerHeight * .45 / cam.z; }
  else { const [ix, iy] = IP(tx, ty); icam.x = ix - innerWidth / 2 / icam.z; icam.y = iy - innerHeight * .45 / icam.z; }
  clampCam();
}
function focusOn(tx, ty, fy = .45, z) {
  if (build.on) { if (z) cam.z = z; cam.x = (tx + 1.5) * T - innerWidth / cam.z / 2; cam.y = (ty + 1) * T - innerHeight / cam.z * fy; }
  else { if (z) icam.z = z; const [ix, iy] = IP(tx + 1.5, ty + 1.5); icam.x = ix - innerWidth / icam.z / 2; icam.y = iy - innerHeight / icam.z * fy; }
  clampCam();
}
let camTween = null, camBack = null;
function tweenCam(to, dur = 450) { camTween = {from: {x: icam.x, y: icam.y, z: icam.z}, to, t0: performance.now(), dur}; }
function stepTween() {
  if (!camTween) return; const t = Math.min(1, (performance.now() - camTween.t0) / camTween.dur), e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  for (const k of ['x', 'y', 'z']) icam[k] = camTween.from[k] + (camTween.to[k] - camTween.from[k]) * e;
  if (t >= 1) camTween = null;
}
function zoomToMachine(m) {   // centre et zoome sur un poste, dans la partie visible au-dessus de la fiche
  if (build.on) return; if (!camBack) camBack = {x: icam.x, y: icam.y, z: icam.z};
  const [w, d] = dims(m), z = Math.max(icam.z, 1.35), [ix, iy] = IP(m.x + w / 2, m.y + d / 2, HT[m.t] / 2);
  tweenCam({x: ix - innerWidth / 2 / z, y: iy - innerHeight * .3 / z, z});
}
function zoomBack() { if (camBack && !build.on) tweenCam(camBack); camBack = null; }
function centerCam() {
  cam.z = Math.max(.45, Math.min(1, innerWidth / (MAP_W * T) * 1.55)); cam.x = -40 / cam.z; cam.y = -120 / cam.z;
  icam.z = Math.max(.42, Math.min(.9, innerWidth / 700));
  const [ix, iy] = IP(13, 15); icam.x = ix - innerWidth / 2 / icam.z; icam.y = iy - innerHeight * .5 / icam.z;
  clampCam();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (f >= 1) { r += (255 - r) * (f - 1); g += (255 - g) * (f - 1); b += (255 - b) * (f - 1); } else { r *= f; g *= f; b *= f; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

// ---------- primitives isométriques ----------
function poly(pts, fill, line) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (line) { ctx.strokeStyle = line === true ? 'rgba(27,38,64,.2)' : line; ctx.lineWidth = .6; ctx.stroke(); }
}
function ibox(x, y, z, w, d, h, col, top) {
  poly([IP(x, y + d, z), IP(x + w, y + d, z), IP(x + w, y + d, z + h), IP(x, y + d, z + h)], shade(col, .86), true);
  poly([IP(x + w, y, z), IP(x + w, y + d, z), IP(x + w, y + d, z + h), IP(x + w, y, z + h)], shade(col, .7), true);
  if (z === 0 && h > .3 && w * d > .2) {   // occlusion au pied : l'objet est posé au sol
    const a = Math.min(.22, h * .3);
    poly([IP(x, y + d, 0), IP(x + w, y + d, 0), IP(x + w, y + d, a), IP(x, y + d, a)], 'rgba(20,30,50,.10)');
    poly([IP(x + w, y, 0), IP(x + w, y + d, 0), IP(x + w, y + d, a), IP(x + w, y, a)], 'rgba(20,30,50,.12)');
  }
  poly([IP(x, y, z + h), IP(x + w, y, z + h), IP(x + w, y + d, z + h), IP(x, y + d, z + h)], top || shade(col, 1.06), true);
  if (h > .5) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = .8; ctx.beginPath(); const a = IP(x, y + d, z + h), b = IP(x + w, y + d, z + h), c = IP(x + w, y, z + h); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }   // arête éclairée
}
function beacon(x, y, z, col) {   // gyrophare d'état : vert = en production, orange = file d'attente, gris = libre
  ibox(x - .07, y - .07, z, .14, .14, .25, '#2b2f38'); const [sx, sy] = IP(x, y, z + .38);
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, 7); ctx.fill();
  if (col !== '#9aa6ba') { ctx.globalAlpha = .25 + .2 * Math.sin(performance.now() / 260); ctx.beginPath(); ctx.arc(sx, sy, 7, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
}
function ishadow(x, y, w, d) { ctx.globalAlpha *= .16; poly([IP(x, y), IP(x + w + .28, y + .06), IP(x + w + .28, y + d + .12), IP(x, y + d)], '#1b2640'); ctx.globalAlpha /= .16; }
const itop = (x0, y0, x1, y1, z, fill, line) => poly([IP(x0, y0, z), IP(x1, y0, z), IP(x1, y1, z), IP(x0, y1, z)], fill, line);
const fL = (x, y, w, d, z, h, u0, u1, v0, v1, fill) => poly([IP(x + w * u0, y + d, z + h * v0), IP(x + w * u1, y + d, z + h * v0), IP(x + w * u1, y + d, z + h * v1), IP(x + w * u0, y + d, z + h * v1)], fill);
const fR = (x, y, w, d, z, h, u0, u1, v0, v1, fill) => poly([IP(x + w, y + d * u0, z + h * v0), IP(x + w, y + d * u1, z + h * v0), IP(x + w, y + d * u1, z + h * v1), IP(x + w, y + d * u0, z + h * v1)], fill);
function iell(cx, cy, z, r, fill, line) { const [sx, sy] = IP(cx, cy, z); ctx.beginPath(); ctx.ellipse(sx, sy, r * IC * 1.41, r * IS * 1.41, 0, 0, 7); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (line) { ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.stroke(); } }
function iline(a, b, col, w, dash) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; if (dash) ctx.setLineDash(dash); ctx.stroke(); if (dash) ctx.setLineDash([]); }
const ucol = j => (j && j.client ? CLIENTS[j.client].col : '#8ea2c4');

// ---------- formes rondes : roues (axe x) et cylindres verticaux ----------
function wheelX(x, cy, cz, r, t, col = '#23272f', hub = '#aab4c3') {
  const N = 18, back = [], front = [], hb = [];
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); back.push(IP(x, cy + r * c, cz + r * s)); front.push(IP(x + t, cy + r * c, cz + r * s)); hb.push(IP(x + t + .005, cy + r * .52 * c, cz + r * .52 * s)); }
  poly(back, col); const band = shade(col, 1.25); for (let i = 0; i < N; i++) { const j = (i + 1) % N; poly([back[i], back[j], front[j], front[i]], band); }
  poly(front, shade(col, 1.45)); poly(hb, hub); const [hx, hy] = IP(x + t + .01, cy, cz); ctx.fillStyle = '#5d6b82'; ctx.beginPath(); ctx.arc(hx, hy, r * IK * .12, 0, 7); ctx.fill();
}
function cylZ(cx, cy, z, r, h, col) {
  const [ax, ay] = IP(cx, cy, z), [bx, by] = IP(cx, cy, z + h), rx = r * IC * 1.41, ry = r * IS * 1.41;
  const g = ctx.createLinearGradient(ax - rx, 0, ax + rx, 0); g.addColorStop(0, shade(col, .72)); g.addColorStop(.35, shade(col, 1.3)); g.addColorStop(1, shade(col, .6));
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(ax + rx, ay); ctx.ellipse(ax, ay, rx, ry, 0, 0, Math.PI, false); ctx.lineTo(bx - rx, by); ctx.lineTo(bx + rx, by); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(col, 1.12); ctx.beginPath(); ctx.ellipse(bx, by, rx, ry, 0, 0, 7); ctx.fill();
}
function irail(x0, y0, x1, y1, z = 0, h = 1, col = PAL.yel) {   // garde-corps : poteaux + lisses
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / .9));
  for (let i = 0; i <= n; i++) { const px = x0 + (x1 - x0) * i / n, py = y0 + (y1 - y0) * i / n; iline(IP(px, py, z), IP(px, py, z + h), col, 2.2); }
  iline(IP(x0, y0, z + h), IP(x1, y1, z + h), col, 2.6); iline(IP(x0, y0, z + h * .5), IP(x1, y1, z + h * .5), col, 1.6);
}
function ifence(x0, y0, x1, y1, h = 1.7) {   // grillage de protection
  poly([IP(x0, y0, .1), IP(x1, y1, .1), IP(x1, y1, h), IP(x0, y0, h)], 'rgba(120,135,155,.18)');
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 1.2));
  for (let i = 0; i <= n; i++) { const px = x0 + (x1 - x0) * i / n, py = y0 + (y1 - y0) * i / n; iline(IP(px, py, 0), IP(px, py, h), '#56627c', 2); }
  for (const z of [.1, h]) iline(IP(x0, y0, z), IP(x1, y1, z), '#56627c', 1.6);
  for (let k = .4; k < h; k += .3) iline(IP(x0, y0, k), IP(x1, y1, k), 'rgba(86,98,124,.35)', .7);
}

// ---------- objets ----------
function igear(x, y, z, s, tag) {   // train principal : deux roues, essieu, amortisseur (fût + tige chromée), compas, contrefiche
  const cy = y + s, wz = z + .58 * s, cx = x + 1.25 * s;
  if (tag) ibox(x + .2 * s, y + .3 * s, z + .02, 2.1 * s, .15 * s, .1, tag);
  wheelX(x + .05 * s, cy, wz, .56 * s, .42 * s);
  ibox(x + .4 * s, cy - .07 * s, wz - .07 * s, 1.7 * s, .14 * s, .14 * s, '#7d8aa0');
  ibox(cx - .3 * s, cy - .25 * s, wz - .15 * s, .6 * s, .5 * s, .3 * s, '#8496b1');
  cylZ(cx, cy, wz + .1 * s, .12 * s, .55 * s, '#eef2f7');
  cylZ(cx, cy, wz + .6 * s, .21 * s, 1.75 * s, '#a7b2c2');
  ibox(cx - .28 * s, cy - .28 * s, wz + 2.25 * s, .56 * s, .56 * s, .3 * s, '#8a96a8');
  iline(IP(cx + .18 * s, cy, wz + .3 * s), IP(cx + .34 * s, cy, wz + .65 * s), '#56627c', 2.4 * s); iline(IP(cx + .34 * s, cy, wz + .65 * s), IP(cx + .2 * s, cy, wz + 1 * s), '#56627c', 2.4 * s);
  iline(IP(cx, cy - .1 * s, wz + 2.3 * s), IP(x - .1 * s, cy - .1 * s, wz + 3 * s), '#9aa6ba', 4 * s);
  wheelX(x + 1.98 * s, cy, wz, .56 * s, .42 * s);
}
function istand(x, y, tag, s = .82) { ishadow(x, y, 2.6 * s, 1.9 * s); ibox(x, y, 0, 2.6 * s, 1.9 * s, .2, '#56627c'); if (tag) ibox(x, y, .2, 2.6 * s, .12, .06, tag); igear(x + .05, y + .1, .2, s); }
function ipart(x, y, z, tag) {   // pièce détachée (mode Réaliste) : tige ou caisson sur berceau
  ibox(x, y, z, .9, .5, .12, '#b08050'); ibox(x + .15, y + .1, z + .12, .6, .3, .3, '#dfe5ee'); if (tag) ibox(x, y, z, .9, .08, .14, tag);
}
function icart(cx, cy, dir, tag) {   // petit chariot à pièces poussé par un opérateur
  const ax = Math.abs(Math.cos(dir)) >= Math.abs(Math.sin(dir));
  const x = cx - (ax ? .55 : .35), y = cy - (ax ? .35 : .55), w = ax ? 1.1 : .7, d = ax ? .7 : 1.1;
  ishadow(x, y, w, d); ibox(x, y, .25, w, d, .08, PAL.sb);
  for (const [px, py] of [[x + .05, y + .05], [x + w - .12, y + .05], [x + .05, y + d - .12], [x + w - .12, y + d - .12]]) ibox(px, py, 0, .07, .07, .25, '#2b2f38');
  if (tag) ipart(x + (w - .9) / 2, y + (d - .5) / 2, .33, tag);
  const back = ax ? [cx - Math.sign(Math.cos(dir) || 1) * .9, cy] : [cx, cy - Math.sign(Math.sin(dir) || 1) * .9];
  iperson(back[0], back[1], PAL.sb);
}
function iperson(x, y, vest = PAL.ora, z = 0) {
  const [sx, sy] = IP(x, y, z), k = IK / 16;
  ctx.fillStyle = 'rgba(27,38,64,.18)'; ctx.beginPath(); ctx.ellipse(sx, sy, 5.5 * k, 2.6 * k, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#24375f'; ctx.fillRect(sx - 3 * k, sy - 7 * k, 2.4 * k, 7 * k); ctx.fillStyle = '#1d2d50'; ctx.fillRect(sx + .6 * k, sy - 7 * k, 2.4 * k, 7 * k);
  ctx.fillStyle = vest; rr(sx - 4 * k, sy - 15 * k, 8 * k, 9 * k, 2 * k); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(sx - 4 * k, sy - 11 * k, 8 * k, 1.3 * k);
  ctx.fillStyle = '#e8b892'; ctx.beginPath(); ctx.arc(sx, sy - 17.6 * k, 2.8 * k, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(sx, sy - 18 * k, 3.2 * k, Math.PI, 0); ctx.fill();
}
function iforklift(cx, cy, dir, cargo, moving) {   // chariot élévateur orienté selon sa marche (4 directions)
  const ax = Math.abs(Math.cos(dir)) >= Math.abs(Math.sin(dir)), sg = (ax ? Math.cos(dir) : Math.sin(dir)) >= 0 ? 1 : -1;
  const B = (u0, u1, v0, v1, z, h, col) => {
    const a0 = sg > 0 ? u0 : 1.1 - u1, a1 = sg > 0 ? u1 : 1.1 - u0;
    if (ax) ibox(cx - .55 + a0, cy - .45 + v0, z, a1 - a0, v1 - v0, h, col); else ibox(cx - .45 + v0, cy - .55 + a0, z, v1 - v0, a1 - a0, h, col);
  };
  const W = (u, v) => { const a = sg > 0 ? u : 1.1 - u; return ax ? [cx - .55 + a, cy - .45 + v] : [cx - .45 + v, cy - .55 + a]; };
  { const amin = sg > 0 ? -.2 : 1.1 - 2.22; if (ax) ishadow(cx - .55 + amin, cy - .45, 2.42, .9); else ishadow(cx - .45, cy - .55 + amin, .9, 2.42); }
  const body = () => {
    B(-.2, .05, .05, .85, 0, .55, '#c79a1c'); B(0, 1.1, 0, .9, 0, .55, PAL.yel);
    for (const u of [.15, .8]) for (const v of [.1, .72]) B(u, u + .07, v, v + .07, .55, .75, '#2b2f38');
    const [hx, hy] = W(.5, .45), [sx, sy] = IP(hx, hy, .95); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, 7); ctx.fill();
    B(.1, .95, .05, .85, 1.3, .07, '#2b2f38');
    if (moving && Math.floor(performance.now() / 300) % 2) { const [bx, by] = W(.4, .45), [px, py] = IP(bx, by, 1.42); ctx.fillStyle = PAL.ora; ctx.beginPath(); ctx.arc(px, py, 2, 0, 7); ctx.fill(); }
  };
  const front = () => {
    B(1.1, 1.22, .05, .85, 0, 1.5, '#56627c'); B(1.22, 2.12, .15, .29, .1, .05, '#b9c5d6'); B(1.22, 2.12, .62, .76, .1, .05, '#b9c5d6');
    if (cargo) {
      B(1.22, 2.22, .02, .88, .15, .1, '#b08050');
      const a0 = sg > 0 ? 1.22 : -1.12;   // coin de la palette, puis train centré dessus
      if (ax) igear(cx - .55 + a0 - .25, cy - .45 + .02 - .1, .25, .6, cargo); else igear(cx - .45 + .02 - .32, cy - .55 + a0 - .07, .25, .6, cargo);
    }
  };
  if (sg > 0) { body(); front(); } else { front(); body(); }
}
function itruck(x, y) {
  ishadow(x, y, 1.6, 5.8); ibox(x, y, 0, 1.6, 4.4, 1.8, PAL.white); fR(x, y, 1.6, 4.4, 0, 1.8, .05, .95, .7, .8, PAL.sb);
  ibox(x + .05, y + 4.5, 0, 1.5, 1.3, 1.5, PAL.sn); fL(x + .05, y + 4.5, 1.5, 1.3, 0, 1.5, .1, .9, .55, .9, '#9ec9ff');
  for (const yy of [.6, 1.6, 3.6, 5.3]) iell(x + 1.6, y + yy, 0, .22, '#22262e');
}
function irack(x, y, n) {
  for (const [px, py] of [[x, y], [x, y + 3.6], [x + 1.3, y], [x + 1.3, y + 3.6]]) ibox(px, py, 0, .15, .15, 2.6, PAL.sb);
  for (const z of [.1, 1.3]) ibox(x, y, z, 1.45, 3.75, .12, PAL.ora);
  for (let i = 0; i < Math.min(2, n); i++) igear(x + .1, y + .2 + i * 1.8, .22, .55, '#8ea2c4');
  for (let i = 2; i < Math.min(4, n); i++) igear(x + .1, y + .2 + (i - 2) * 1.8, 1.42, .55, '#8ea2c4');
}

// ---------- décor : racks, établis, servantes, armoires… (purement visuel, s'efface si on construit dessus) ----------
function iplatform(x, y, d) {   // passerelle d'accès jaune avec escalier, à gauche d'un bâti
  ibox(x - .95, y + .15, 0, .8, d - .9, .85, '#d9a520'); itop(x - .9, y + .2, x - .2, y + d - .8, .86, '#5d6b82');
  for (let k = 0; k < 4; k++) ibox(x - .9, y + d - .75 + k * .2, 0, .7, .2, .85 - k * .21, k % 2 ? '#c99a1c' : PAL.yel);
  irail(x - .95, y + .15, x - .95, y + d - .75, .85, .9);
}
function imezz(x, y, w, d) {   // mezzanine de bureaux vitrée, escalier, postes informatiques
  const h = 2.7;
  for (const [px, py] of [[x, y + d - .2], [x + w - .2, y + d - .2], [x + w - .2, y], [x + w / 2, y + d - .2]]) ibox(px, py, 0, .2, .2, h, '#56627c');
  ibox(x, y, h, w, d, .22, '#c9d1dc');
  poly([IP(x, y, h + .22), IP(x + w, y, h + .22), IP(x + w, y, h + 2), IP(x, y, h + 2)], 'rgba(210,225,245,.55)', true);
  poly([IP(x, y, h + .22), IP(x, y + d, h + .22), IP(x, y + d, h + 2), IP(x, y, h + 2)], 'rgba(200,215,240,.55)', true);
  idesk(x + .5, y + .5, h + .22); idesk(x + 2.6, y + .5, h + .22); idesk(x + .5, y + 2, h + .22);
  inpc('christophe', x + 1.3, y + 1.6, h + .22); inpc('vincent', x + 3.4, y + 1.7, h + .22);
  ibox(x + w - 1.1, y + d - 1.1, h + .22, .5, .5, .5, '#5d6b82'); iplant(x + w - .8, y + d - .8, h + .72);
  poly([IP(x + w, y, h + .22), IP(x + w, y + d, h + .22), IP(x + w, y + d, h + 2), IP(x + w, y, h + 2)], 'rgba(190,210,240,.28)', '#7b8798');
  poly([IP(x, y + d, h + .22), IP(x + w, y + d, h + .22), IP(x + w, y + d, h + 2), IP(x, y + d, h + 2)], 'rgba(190,210,240,.25)', '#7b8798');
  for (let i = 1; i < 4; i++) iline(IP(x + w * i / 4, y + d, h + .22), IP(x + w * i / 4, y + d, h + 2), '#7b8798', 1);
  ibox(x - .02, y + d - .02, h + .22, w + .04, .06, .12, PAL.sn);
  for (let k = 0; k < 9; k++) ibox(x - 1, y + d - .2 + k * .32, h - (k + 1) * .3, .9, .32, .3, PAL.yel);   // escalier
  irail(x - 1, y + d - .2, x - 1, y + d + 2.6, 0, 1); 
}
function iplant(x, y, z = 0) { ibox(x - .2, y - .2, z, .4, .4, .4, '#e6e9ee'); const [sx, sy] = IP(x, y, z + .7), k = IK / 16; for (const [ox, oy, r, c] of [[0, 0, 6, '#3f9a55'], [-4, -3, 4.5, '#5fb46e'], [4, -4, 4.5, '#4fa862'], [0, -7, 4, '#6cc27a']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(sx + ox * k, sy + oy * k, r * k, 0, 7); ctx.fill(); } }
function istation(x, y) {   // îlot d'établi : tiroirs orange, plan de travail, écrans
  ishadow(x, y, 2.6, .9); ibox(x, y, 0, 1.1, .8, .85, '#f08a2a'); ibox(x + 1.5, y, 0, 1.1, .8, .85, '#f08a2a');
  for (const ox of [0, 1.5]) for (let k = 1; k < 4; k++) fL(x + ox, y, 1.1, .8, 0, .85, .08, .92, k * .24, k * .24 + .025, '#a85a14');
  ibox(x, y, .85, 2.6, .85, .08, '#56627c');
  ibox(x + .5, y + .15, .93, .7, .1, .5, '#13295a'); fL(x + .5, y + .15, .7, .1, .93, .5, .08, .92, .15, .9, '#59c1ff');
  ibox(x + 1.6, y + .15, .93, .7, .1, .5, '#13295a'); fL(x + 1.6, y + .15, .7, .1, .93, .5, .08, .92, .15, .9, '#8fd3ff');
  ibox(x + 1.1, y + .45, .93, .35, .25, .12, '#2b2f38');
}
function itires(x, y) {   // rack de roues
  for (const [px, py] of [[x, y], [x + 2.6, y], [x, y + .9], [x + 2.6, y + .9]]) ibox(px, py, 0, .1, .1, 2, PAL.sb);
  for (const z of [.05, 1]) { ibox(x, y, z, 2.7, 1, .06, PAL.ora); for (let i = 0; i < 4; i++) wheelX(x + .15 + i * .62, y + .5, z + .45, .38, .3); }
}
function itoolbox(x, y) { ishadow(x, y, .7, .55); ibox(x, y, .06, .7, .55, 1.2, '#2f5fb8'); for (let k = 1; k < 6; k++) fL(x, y, .7, .55, .06, 1.2, .08, .92, k * .16, k * .16 + .02, '#183a7a'); ibox(x, y, 1.26, .7, .55, .05, '#2b2f38'); }
function iagv(x, y) { ishadow(x, y, .9, .7); ibox(x, y, .05, .9, .7, .32, PAL.yel); ibox(x + .2, y + .15, .37, .5, .4, .06, '#2b2f38'); const [sx, sy] = IP(x + .45, y + .35, .55); ctx.fillStyle = Math.floor(performance.now() / 400) % 2 ? '#59c1ff' : '#1f62b5'; ctx.beginPath(); ctx.arc(sx, sy, 2.4, 0, 7); ctx.fill(); }
function ishelf(x, y, w = 3, d = 1) {
  for (const [px, py] of [[x, y], [x + w - .12, y], [x, y + d - .12], [x + w - .12, y + d - .12]]) ibox(px, py, 0, .12, .12, 2.4, PAL.sb);
  for (const z of [.15, 1.05, 1.95]) {
    ibox(x, y, z, w, d, .08, PAL.ora);
    for (let i = 0; i < Math.floor(w / .7); i++) if ((i * 7 + z * 10 + x) % 3 > .6) ibox(x + .1 + i * .7, y + .15, z + .08, .55, d - .3, .45, i % 2 ? '#c9a06a' : '#b8895a');
  }
}
function ibench(x, y, w = 2.2) {
  ibox(x, y, 0, .1, .1, .9, '#56627c'); ibox(x + w - .1, y, 0, .1, .1, .9, '#56627c'); ibox(x, y + .6, 0, .1, .1, .9, '#56627c'); ibox(x + w - .1, y + .6, 0, .1, .1, .9, '#56627c');
  ibox(x, y, .9, w, .7, .08, '#b88b5a');
  poly([IP(x, y + .02, .98), IP(x + w, y + .02, .98), IP(x + w, y + .02, 2.1), IP(x, y + .02, 2.1)], '#c9d1dc', true);   // panneau à outils
  for (let i = 0; i < 5; i++) { const a = IP(x + .3 + i * (w - .5) / 4, y + .03, 1.9), b = IP(x + .3 + i * (w - .5) / 4, y + .03, 1.4); iline(a, b, ['#d64545', '#2b2f38', PAL.sb, '#2b2f38', PAL.ora][i], 2); }
  ibox(x + w - .45, y + .2, .98, .3, .25, .2, '#2b2f38');   // étau
  ibox(x + .3, y + .25, .98, .5, .3, .12, '#f2c230');
}
function itrolley(x, y) { ishadow(x, y, .7, .5); ibox(x, y, .08, .7, .5, .85, '#d64545'); for (let k = 1; k < 4; k++) fL(x, y, .7, .5, .08, .85, .08, .92, k * .24, k * .24 + .03, '#7a1f1f'); ibox(x, y, .93, .7, .5, .04, '#2b2f38'); }
function icabinet(x, y, col = '#9aa6ba') { ishadow(x, y, .9, .5); ibox(x, y, 0, .9, .5, 2, col); fL(x, y, .9, .5, 0, 2, .49, .51, .05, .95, shade(col, .7)); }
function idrum(x, y, col = '#1f62b5') { iell(x + .3, y + .3, 0, .3, 'rgba(27,38,64,.15)'); ibox(x + .05, y + .05, 0, .5, .5, .85, col); iell(x + .3, y + .3, .86, .22, shade(col, 1.2)); }
function ipallet(x, y) { ishadow(x, y, 1.2, 1); ibox(x, y, 0, 1.2, 1, .14, '#b08050'); ibox(x + .1, y + .1, .14, .5, .4, .4, '#c9a06a'); ibox(x + .6, y + .1, .14, .5, .4, .4, '#b8895a'); ibox(x + .1, y + .52, .14, 1, .4, .4, '#c9a06a'); ibox(x + .25, y + .25, .54, .7, .5, .35, '#b8895a'); }
function iwaste(x, y) { for (const [i, c] of [[0, '#f2c230'], [1, '#1f62b5'], [2, '#1e9e6a']]) ibox(x + i * .45, y, 0, .4, .4, .7, c); }
function ieyewash(x, y) { ibox(x, y, 0, .16, .16, 2.2, '#1e9e6a'); ibox(x - .2, y - .2, 2.2, .55, .55, .06, '#1e9e6a'); ibox(x - .15, y + .1, 1, .45, .3, .1, '#1e9e6a'); }
function idesk(x, y, z = 0) { ibox(x, y, z, 1.6, .8, .75, '#e6e9ee'); ibox(x + .45, y + .15, z + .75, .7, .1, .5, '#1d3f7a'); fL(x + .45, y + .15, .7, .1, z + .75, .5, .1, .9, .15, .9, '#59c1ff'); ibox(x + .3, y + .45, z + .75, .5, .2, .03, '#2b2f38'); }
const DECOR = [
  // travée pont roulant : mezzanine de bureaux, rayonnages, racks de roues, îlots d'établi
  ['mezz', 27.6, .3, 5.1, 3.6], ['shelf', 10, .2, 3, 1], ['tires', 14, .2], ['shelf', 23.6, .2, 3, 1], ['cabinet', 17.5, .25], ['plant', 27.3, 6.6],
  ['station', 10.2, 8.8], ['station', 24.5, 8.8], ['trolley', 9.6, 3.2], ['toolbox', 9.7, 5.4], ['trolley', 23.6, 3.4], ['toolbox', 23.7, 5.6], ['pallet', 14.5, 9], ['waste', 18, 10.3],
  // zone chimique : fûts, armoire produits, lave-œil
  ['eyewash', 12.6, 13.5], ['cabinet', 12.4, 22.6, '#f2c230'], ['drum', 5.6, 23.2], ['drum', 6.3, 23.4, '#1e9e6a'], ['drum', 7, 23.2],
  // salle CND, massif d'essais
  ['desk', 19.6, 18], ['cabinet', 15.4, 18.2], ['plant', 21.4, 18.4], ['toolbox', 20.6, 14.2], ['desk', 31.4, 18], ['cabinet', 27.4, 18.2], ['station', 31, 13.4],
  // zones libres : servantes, bacs, palettes
  ['trolley', 26.4, 14.4], ['station', 23, 16.8], ['pallet', 25, 25], ['waste', 20, 26.8], ['trolley', 19.6, 22.4], ['tires', 30, 21], ['shelf', 30, 24, 3, 1], ['cabinet', 11, 27.4], ['plant', 3.3, 1.3], ['toolbox', 13, 26.6],
  // expédition : bureau Form 1
  ['desk', 2.2, 36.3],
];
const DSZ = {mezz: (d) => [d[3] + 1.1, d[4] + 2.8], plant: () => [.4, .4], station: () => [2.6, .9], tires: () => [2.7, 1], toolbox: () => [.7, .55], shelf: (d) => [d[3], d[4]], bench: () => [2.2, .7], trolley: () => [.7, .5], cabinet: () => [.9, .5], drum: () => [.6, .6], pallet: () => [1.2, 1], waste: () => [1.35, .4], eyewash: () => [.4, .4], desk: () => [1.6, .8]};
function decorFree(x, y, w, d) {
  for (const m of S.machines) { const [mw, md] = dims(m); if (x < m.x + mw + .05 && x + w > m.x - .05 && y < m.y + md + .05 && y + d > m.y - .05) return false; }
  if (build.ghost) { const g = build.ghost, dd = MT[g.t], [gw, gh] = g.r ? [dd.h, dd.w] : [dd.w, dd.h]; if (x < g.x + gw && x + w > g.x && y < g.y + gh && y + d > g.y) return false; }
  for (let i = Math.floor(x); i < x + w; i++) for (let k = Math.floor(y); k < y + d; k++) if (zoneAt(i, k) === 'aisle' || zoneAt(i, k) === 'wall' || zoneAt(i, k) === 'locked') return false;
  return true;
}
function decorItems() {
  if ((S.opts || {}).decor === false) return [];
  return DECOR.filter(d => { const [w, h] = DSZ[d[0]](d); return decorFree(d[1], d[2], w, h); });
}
function drawDecor(d) {
  const [k, x, y] = d;
  if (k === 'mezz') imezz(x + 1.1, y, d[3], d[4]); else if (k === 'plant') iplant(x + .2, y + .2); else if (k === 'station') istation(x, y); else if (k === 'tires') itires(x, y); else if (k === 'toolbox') itoolbox(x, y);
  else if (k === 'shelf') ishelf(x, y, d[3], d[4]); else if (k === 'bench') ibench(x, y); else if (k === 'trolley') itrolley(x, y); else if (k === 'cabinet') icabinet(x, y, d[3]);
  else if (k === 'drum') idrum(x, y, d[3]); else if (k === 'pallet') ipallet(x, y); else if (k === 'waste') iwaste(x, y); else if (k === 'eyewash') ieyewash(x, y); else if (k === 'desk') idesk(x, y);
}
function wallDecor(W_) {   // extincteurs, panneaux et gaines au mur du fond
  for (let x = 7; x < W_ - 1; x += 8) { ibox(x, .02, .3, .25, .2, .55, '#d64545'); poly([IP(x - .05, .01, 1.15), IP(x + .3, .01, 1.15), IP(x + .3, .01, 1.5), IP(x - .05, .01, 1.5)], '#d64545'); }
  for (let x = 11; x < W_ - 1; x += 8) { poly([IP(x, .01, 1.2), IP(x + .6, .01, 1.2), IP(x + .6, .01, 1.7), IP(x, .01, 1.7)], '#1e9e6a'); poly([IP(x + .1, .012, 1.3), IP(x + .5, .012, 1.3), IP(x + .5, .012, 1.6), IP(x + .1, .012, 1.6)], '#ffffff'); }
  for (let x = 5; x < W_; x += 7) ibox(x, .02, 0, .35, .3, 4.8, '#d5dbe3');   // poteaux de structure
  ibox(5, .05, 3.6, W_ - 6, .35, .35, '#c9d1dc');   // gaine de ventilation
  poly([IP(25.5, .01, 0), IP(28.5, .01, 0), IP(28.5, .01, 3.2), IP(25.5, .01, 3.2)], '#b9c3d1', true);   // porte sectionnelle
  for (let z = .3; z < 3.2; z += .3) iline(IP(25.5, .015, z), IP(28.5, .015, z), '#9aa6ba', 1);
  ibox(25.2, .02, 0, .3, .2, 3.4, PAL.yel); ibox(28.5, .02, 0, .3, .2, 3.4, PAL.yel); ibox(25.2, .02, 3.4, 3.6, .2, .25, PAL.yel);
  for (let x = 8; x < W_ - 2; x += 6) ibox(x, .4, 3.35, .5, .5, .3, '#b9c3d1');
}

// ---------- personnages nommés (easter eggs : touche-les plusieurs fois) ----------
const NPC = {
  christophe: {role: 'Méthodes', vest: '#1f8a8a', hair: '#7a5a3c', band: '#e66a4e', lines: ['Encore une réunion… bon, de toute façon ça ne changera rien.', 'Ils ont encore changé la gamme ? M’en fiche, je recopie.', 'Moi je dis ça, je dis rien… mais je le dis quand même.', 'Rien ne va dans cette boîte. On mange à quelle heure ?', 'Ça ne marchera jamais. Enfin… c’est pas mon problème.']},
  vincent: {role: 'Méthodes', vest: '#1e9e6a', hair: '#2b2420', lines: ['Pause de midi : 10 km. Qui vient ?', 'Une gamme bien faite, c’est comme un fractionné : rien ne dépasse.', 'J’ai monté l’escalier de la mezzanine 14 fois ce matin.', 'Après le Form 1 : gainage, trois séries.', 'Les protéines, c’est mon carburant.']},
  vurpi: {role: 'Outillages', vest: '#1b2a4a', hair: '#4a3020', glasses: true, lines: ['Tu crois qu’elle aime les outillages sur mesure ?', 'J’ai usiné un porte-clés en forme de cœur… au dixième près.', 'Si je l’invite au restaurant d’entreprise, c’est romantique ?', 'Oups, la clé de 12 est encore tombée… elle m’a vu ?', 'Un jour, je trouverai la bonne… cote.']},
  arnaud: {role: 'Approvisionnement', vest: '#0b2a5c', hair: '#5a3b26', lines: ['Trois urgences, deux fournisseurs en retard… respire, Arnaud.', 'À l’abordage des stocks bas !', 'Les rotables, c’est mon trésor. Personne n’y touche.', 'Quand je serai à la retraite, j’achète un trois-mâts.', 'Yo-ho-ho… et une pièce neuve en retard.']},
  oliv: {role: 'Atelier', vest: '#f2d23a', hair: '#3a2c22', small: true, lines: ['Olivre à l’heure !', 'C’est super atterrissant comme histoire…', 'Form 1, Form 2… moi je suis en pleine forme !', 'Avec moi, les trains ne restent jamais au parking !', 'Un train bien révisé, ça roule… tout seul !']},
  pascal: {role: 'Contrôle CND', vest: '#eef2f7', hair: '#5b4535', lines: ['Moi, je vois les fissures que personne ne voit.', 'Sous UV, même tes chaussettes sont suspectes.', 'Un défaut, c’est une histoire. Je lis entre les lignes… de ressuage.', 'Laurent ? Il croit tout savoir. Moi, je sais.']},
};
const npcPos = {}, npcTalk = {};
function inpc(who, x, y, z = 0) {
  const n = NPC[who], [sx, sy] = IP(x, y, z), k = IK / 16 * (n.small ? .85 : 1);
  npcPos[who] = [x, y, z];
  ctx.fillStyle = 'rgba(27,38,64,.2)'; ctx.beginPath(); ctx.ellipse(sx, sy, 5.5 * k, 2.6 * k, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#24375f'; ctx.fillRect(sx - 3 * k, sy - 7 * k, 2.4 * k, 7 * k); ctx.fillStyle = '#1d2d50'; ctx.fillRect(sx + .6 * k, sy - 7 * k, 2.4 * k, 7 * k);
  ctx.fillStyle = n.vest; rr(sx - 4 * k, sy - 15 * k, 8 * k, 9 * k, 2 * k); ctx.fill(); if (n.vest === '#eef2f7') { ctx.strokeStyle = '#9aa6ba'; ctx.lineWidth = .8; ctx.stroke(); }
  ctx.fillStyle = '#ecbf9c'; ctx.beginPath(); ctx.arc(sx, sy - 17.8 * k, 3 * k, 0, 7); ctx.fill();
  ctx.fillStyle = n.hair; ctx.beginPath(); ctx.arc(sx, sy - 18.6 * k, 3.1 * k, Math.PI, 0); ctx.fill();
  if (n.band) { ctx.fillStyle = n.band; ctx.fillRect(sx - 3.2 * k, sy - 19.4 * k, 6.4 * k, 1.2 * k); }
  if (n.glasses) { ctx.strokeStyle = '#1f1f1f'; ctx.lineWidth = .9; ctx.strokeRect(sx - 2.6 * k, sy - 18.3 * k, 2.2 * k, 1.5 * k); ctx.strokeRect(sx + .4 * k, sy - 18.3 * k, 2.2 * k, 1.5 * k); }
}
function npcSpots() {   // emplacements : bureau, près des postes, allée
  const sp = [], m = t => S.machines.find(x => x.t === t);
  const u = m('usi'); if (u) { const [w, d] = dims(u); sp.push(['vurpi', u.x - .7, u.y + d * .5]); }
  const c = m('cnd'); if (c) { const [w, d] = dims(c); sp.push(['pascal', c.x + w + .5, c.y + .3]); }
  sp.push(['arnaud', 3.4, EXP.y + 5.6]);
  const tk = npcTalk.oliv; if (!(tk && tk.until > performance.now() && tk.x != null)) { const t = performance.now() / 9000; npcTalk.oliv = Object.assign(tk || {c: 0, i: -1}, {x: 7 + (Math.sin(t) + 1) / 2 * 22}); }
  sp.push(['oliv', npcTalk.oliv.x, 12.55]);   // toujours à fond dans l'allée (il s'arrête quand on lui parle)
  return sp;
}
function npcHit(ix, iy) {
  for (const w in npcPos) { const [x, y, z] = npcPos[w], [sx, sy] = IP(x, y, z); if (Math.hypot(ix - sx, iy - (sy - 10)) < 16 / icam.z + 6) return w; }
  return null;
}
function npcTap(w) {
  const n = NPC[w], t = npcTalk[w] || {c: 0, i: -1}, now = performance.now();
  if (now - (t.at || 0) > 5000) t.c = 0; t.c++; t.at = now;
  let msg;
  if (t.c === 1) msg = `${w[0].toUpperCase() + w.slice(1)} · ${n.role}`;
  else if (t.c === 2) msg = '…oui ?';
  else { t.i = (t.i + 1 + Math.floor(Math.random() * (n.lines.length - 1))) % n.lines.length; msg = n.lines[t.i];
    if (!S.eggs[w]) { S.eggs[w] = 1; const nb = Object.keys(S.eggs).length; setTimeout(() => toast(`🥚 Easter egg trouvé : ${w[0].toUpperCase() + w.slice(1)} (${nb}/${Object.keys(NPC).length})`, 'good'), 400); } }
  t.msg = msg; t.until = now + 3800; npcTalk[w] = t; snd('click');
}
function drawNpcBubbles() {
  const now = performance.now();
  for (const w in npcTalk) {
    const t = npcTalk[w]; if (!t.until || now > t.until || !npcPos[w]) continue; const [x, y, z] = npcPos[w];
    screenAt(x, y, z + 1.6, () => {
      ctx.font = '700 11px system-ui'; const words = t.msg.split(' '), lines = []; let cur = '';
      for (const wd of words) { if (ctx.measureText(cur + wd).width > 170 && cur) { lines.push(cur.trim()); cur = ''; } cur += wd + ' '; } lines.push(cur.trim());
      const bw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 18, bh = lines.length * 14 + 10;
      ctx.fillStyle = 'rgba(27,38,64,.2)'; rr(-bw / 2 + 2, -bh - 10, bw, bh, 9); ctx.fill();
      ctx.fillStyle = '#ffffff'; rr(-bw / 2, -bh - 12, bw, bh, 9); ctx.fill(); ctx.strokeStyle = '#1f62b5'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6, -13); ctx.lineTo(0, -4); ctx.lineTo(6, -13); ctx.closePath(); ctx.fill(); 
      ctx.fillStyle = '#0b1f40'; lines.forEach((l, i) => ctx.fillText(l, -bw / 2 + 9, -bh - 12 + 17 + i * 14));
    });
  }
}

// ---------- machines ----------
function hazardIso(x, y, w, d) { ctx.save(); poly([IP(x, y, .02), IP(x + w, y, .02), IP(x + w, y + d, .02), IP(x, y + d, .02)], PAL.yel); ctx.clip(); for (let i = -1; i < w + 1; i += .3) iline(IP(x + i, y + d, .02), IP(x + i + d, y, .02), '#2b2f38', 2); ctx.restore(); }
function imachine(t, x, y, w, d, job, ghost) {
  const jc = job ? ucol(job) : null;
  if (t === 'dem' || t === 'rem') {
    itop(x + .1, y + .1, x + w - .1, y + d - .1, .01, '#e3e7ee'); ctx.setLineDash([5, 3]); itop(x + .1, y + .1, x + w - .1, y + d - .1, .01, null, PAL.yel); ctx.setLineDash([]);
    ibox(x + .15, y + .25, 0, .35, .35, 3, PAL.sn); ibox(x + w - .5, y + .25, 0, .35, .35, 3, PAL.sn); ibox(x + .15, y + .25, 3, w - .3, .35, .3, PAL.sn);
    ibox(x + .2, y + .3, 3.3, .2, .2, .05, PAL.sn);
    const hx = x + w * .55; iline(IP(hx, y + .42, 3), IP(hx, y + .42, 2.2), '#5d6b82', 1.2); ibox(hx - .15, y + .3, 1.95, .3, .25, .25, PAL.yel);   // palan à chaîne
    poly([IP(x + .2, y + .6, .6), IP(x + .2, y + 1.4, .6), IP(x + .2, y + 1.4, 1.8), IP(x + .2, y + .6, 1.8)], '#c9d1dc', true);   // panneau d'outils
    for (let i = 0; i < 4; i++) iline(IP(x + .21, y + .75 + i * .18, 1.6), IP(x + .21, y + .75 + i * .18, 1.2), ['#d64545', '#2b2f38', PAL.sb, PAL.ora][i], 1.6);
    if (job) igear(x + .25, y + .75, 0, Math.min(.95, (w - .4) / 2.6), jc);
  } else if (t === 'bain' || t === 'chrome') {
    ishadow(x + .15, y + .15, w - .3, d - .3); ibox(x + .15, y + .15, 0, w - .3, d - .3, .9, '#9aa6ba');
    itop(x + .3, y + .3, x + w - .3, y + d - .3, .91, MT[t].liq); iell(x + w / 2, y + d / 2, .91, .3, null, 'rgba(255,255,255,.6)');
    { const g = ctx.createLinearGradient(...IP(x + .3, y + .3, .92), ...IP(x + w - .3, y + d - .3, .92)); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(.5, 'rgba(255,255,255,0)'); itop(x + .3, y + .3, x + w - .3, y + d - .3, .915, g); }
    if (t === 'chrome') { ibox(x + w - .45, y + d - .1, 0, .4, .3, 1.3, '#56627c'); fL(x + w - .45, y + d - .1, .4, .3, 0, 1.3, .15, .85, .6, .85, '#59c1ff'); }   // redresseur
    irail(x + .1, y + .1, x + w - .1, y + .1, .9, .45, '#c9d1dc');
    if (job) igear(x + w / 2 - .7, y + d / 2 - .5, .35, .55, jc);
  } else if (t === 'cnd') {
    ishadow(x + .1, y + .1, w - .2, d - .2); ibox(x + .1, y + .1, 0, w - .2, d - .2, 1.8, '#4b3d8f');
    fL(x + .1, y + .1, w - .2, d - .2, 0, 1.8, .12, .6, .12, .8, '#b69cff'); fL(x + .1, y + .1, w - .2, d - .2, 0, 1.8, .25, .5, .35, .5, '#d8ffe0');
    fR(x + .1, y + .1, w - .2, d - .2, 0, 1.8, .2, .8, .3, .7, '#6f5cc9');
    fL(x + .1, y + .1, w - .2, d - .2, 0, 1.8, .68, .9, .4, .7, '#13213f'); fL(x + .1, y + .1, w - .2, d - .2, 0, 1.8, .7, .88, .5, .66, '#7cf0b0');   // pupitre
    ibox(x + w * .3, y + d * .3, 1.8, w * .35, d * .35, .3, '#3a2f73');
  } else if (t === 'usi') {
    const X = x + .2, Y = y + .1, w2 = w - .4, d2 = d - .2, h = 1.7;
    ishadow(X, Y, w2, d2); ibox(X, Y, 0, w2, d2, h, PAL.white);
    fL(X, Y, w2, d2, 0, h, .08, .66, .3, .9, '#1d3f7a'); fL(X, Y, w2, d2, 0, h, 0, 1, 0, .12, PAL.yel);
    fR(X, Y, w2, d2, 0, h, .25, .75, .35, .9, PAL.sn); fR(X, Y, w2, d2, 0, h, .33, .67, .55, .85, '#59c1ff');
    ibox(X + w2 * .3, Y + d2 * .3, h, w2 * .3, d2 * .4, .45, PAL.grey);
    ibox(X - .25, Y + d2 * .2, 0, .25, d2 * .6, .5, '#5d6b82');   // convoyeur à copeaux
    for (const [k, c] of [[0, '#d64545'], [1, PAL.ora], [2, PAL.ok]]) { const [sx, sy] = IP(X + w2 - .2, Y + .2, h + .3 + k * .16); ctx.fillStyle = (job ? k === 2 : k === 1) ? c : shade(c, .55); ctx.fillRect(sx - 2.2, sy - 2.2, 4.4, 3.6); }   // colonne lumineuse
    const [sx, sy] = IP(X + w2, Y + d2 * .5, h * .42); ctx.fillStyle = job ? PAL.ok : PAL.ora; ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, 7); ctx.fill();
  } else if (t === 'four') {
    ishadow(x + .1, y + .1, w - .2, d - .2); ibox(x + .1, y + .1, 0, w - .6, d - .2, 1.2, '#5d6b82');
    itop(x + .35, y + .35, x + w - .85, y + d - .35, 1.21, '#3a2418');
    const n = Math.max(3, Math.round((w - 1.2) / .45));
    for (let i = 0; i < n; i++) { const xx = x + .45 + i * (w - 1.4) / n; itop(xx, y + .45, xx + .2, y + d - .45, 1.22, job ? '#ffb347' : PAL.ora); }
    ibox(x + w - .5, y + .35, 0, .4, d - .7, 1.5, PAL.sn); fL(x + w - .5, y + .35, .4, d - .7, 0, 1.5, .15, .85, .6, .8, job ? '#ffb347' : '#59c1ff');
    hazardIso(x + .1, y + d - .25, w - .7, .14);
  } else if (t === 'fin') {
    itop(x + .1, y + .1, x + w - .1, y + d - .1, .01, '#cfd6df');
    ibox(x + .1, y + .1, 0, w - .2, .12, 1.6, PAL.white); ibox(x + .1, y + .1, 0, .12, d - .2, 1.6, PAL.white);
    for (let i = 0; i < 4; i++) poly([IP(x + .4 + i * (w - .8) / 4, y + .23, .3), IP(x + .35 + (i + 1) * (w - .8) / 4, y + .23, .3), IP(x + .35 + (i + 1) * (w - .8) / 4, y + .23, 1.4), IP(x + .4 + i * (w - .8) / 4, y + .23, 1.4)], '#b9c3d1', true);   // filtres d'extraction
    iline(IP(x + .3, y + .3, 1.55), IP(x + w - .3, y + .3, 1.55), '#fff6c8', 2.5);
    ibox(x + w * .45, y + d * .4, 0, w * .35, d * .25, .4, PAL.sb);
    iell(x + .7, y + .7, 0, .3, PAL.yel); ibox(x + .6, y + .6, 0, .2, .2, .7, PAL.yel);
    const a = IP(x + .7, y + .7, .8), b = IP(x + 1.2, y + .4, 1.6), c = IP(x + 1.8, y + .9, 1.2);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.strokeStyle = '#e8edf5'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
    if (job) igear(x + w * .4, y + d * .45, 0, .6, jc);
    ibox(x + w - .22, y + .1, 0, .12, d - .2, 1.6, PAL.white);
  } else if (t === 'ess') {
    itop(x + .1, y + .1, x + w - .1, y + d - .1, .01, '#d0d6df');
    for (const [px, py] of [[x + .15, y + .15], [x + w - .5, y + .15], [x + .15, y + d - .5]]) ibox(px, py, 0, .3, .3, 4, PAL.grey);
    if (job) igear(x + .4, y + .7, .1, .8, jc);
    ibox(x + .15, y + .15, 4, w - .3, .3, .3, PAL.yel);
    ibox(x + w - .5, y + d - .5, 0, .3, .3, 4, PAL.grey); ibox(x + .15, y + d - .5, 4, w - .3, .3, .3, PAL.yel);
    ibox(x + w - .1, y + .3, 0, .5, .8, 1.1, '#2f5fb8'); for (let i = 0; i < 2; i++) { const [sx, sy] = IP(x + w + .4, y + .5 + i * .35, .8); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(sx, sy, 2.4, 0, 7); ctx.fill(); ctx.strokeStyle = '#2b2f38'; ctx.lineWidth = .8; ctx.stroke(); }
  }
}
const mdims = m => dims(m);
function silhouette(m) {   // contour à l'écran d'une machine (pour le toucher)
  const [w, d] = mdims(m), h = HT[m.t], x = m.x, y = m.y;
  return [IP(x, y, h), IP(x + w, y, h), IP(x + w, y, 0), IP(x + w, y + d, 0), IP(x, y + d, 0), IP(x, y + d, h)];
}
function pip(pt, poly_) { let c = false; for (let i = 0, j = poly_.length - 1; i < poly_.length; j = i++) { const [xi, yi] = poly_[i], [xj, yj] = poly_[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; }

// ---------- étiquettes à taille constante à l'écran ----------
function screenAt(x, y, z, fn) {   // dessine fn() en pixels écran, ancré sur un point du monde
  const [ix, iy] = IP(x, y, z), k = 1 / icam.z;
  ctx.save(); ctx.translate(ix, iy); ctx.scale(k, k); fn(); ctx.restore();
}
function isign(x, y, z, label, col) {
  screenAt(x, y, z, () => {
    ctx.font = '800 10.5px system-ui'; const w = ctx.measureText(label).width + 24, h = 21;
    ctx.strokeStyle = '#7b8798'; ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(-w / 2 + 8, -h / 2); ctx.lineTo(-w / 2 + 8, -h / 2 - 30); ctx.moveTo(w / 2 - 8, -h / 2); ctx.lineTo(w / 2 - 8, -h / 2 - 30); ctx.stroke();
    ctx.fillStyle = 'rgba(27,38,64,.18)'; rr(-w / 2 + 2, -h / 2 + 3, w, h, 4); ctx.fill();
    ctx.fillStyle = '#13213f'; rr(-w / 2, -h / 2, w, h, 4); ctx.fill(); ctx.strokeStyle = '#2c3d63'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = col; rr(-w / 2, -h / 2, 6, h, 3); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.fillText(label, 3, 4); ctx.textAlign = 'left';
  });
}
function ilabel(x, y, z, t, col = PAL.ink, border = '#c9d1dc') {
  screenAt(x, y, z, () => {
    ctx.font = '700 10px system-ui'; const w = ctx.measureText(t).width + 16;
    ctx.fillStyle = 'rgba(255,255,255,.95)'; rr(-w / 2, -9, w, 17, 8.5); ctx.fill(); ctx.strokeStyle = border; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.fillText(t, 0, 3.5); ctx.textAlign = 'left';
  });
}
function ibadge(x, y, z, t, c) {
  screenAt(x, y, z, () => { ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = c; ctx.font = '800 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText(t, 0, 3.6); ctx.textAlign = 'left'; });
}

// ---------- animations (camions, tampon Form 1) ----------
const ANIMS = [];
function anim(k, col, text) { if (!QUIET) ANIMS.push({k, col, text, t0: performance.now()}); }
function drawAnimsIso() {
  const now = performance.now();
  for (let i = ANIMS.length - 1; i >= 0; i--) {
    const a = ANIMS[i], t = (now - a.t0) / 1000;
    if (a.k === 'in') { if (t > 1.6) { ANIMS.splice(i, 1); continue; } itruck(-3.2, REC.y - 1 - (1 - Math.min(1, t / 1.2)) * 14); }
    else if (a.k === 'out') {
      if (t > 2.8) { ANIMS.splice(i, 1); continue; }
      itruck(-3.2, EXP.y + Math.max(0, t - .5) * Math.max(0, t - .5) * 6);
      const sc = t < .25 ? .6 + t * 2.4 : 1, al = t < 1.6 ? 1 : Math.max(0, 1 - (t - 1.6) / .8);
      screenAt(2, EXP.y + 3, 3, () => {
        ctx.globalAlpha = al; ctx.rotate(-.18); ctx.scale(sc, sc);
        ctx.fillStyle = '#ffffff'; rr(-34, -14, 68, 28, 6); ctx.fill(); ctx.strokeStyle = PAL.ok; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = PAL.ok; ctx.font = '900 13px system-ui'; ctx.textAlign = 'center'; ctx.fillText('FORM 1', 0, 5); ctx.rotate(.18);
        ctx.globalAlpha = Math.max(0, 1 - t / 2.8); ctx.fillStyle = a.text && a.text.startsWith('Retard') ? PAL.bad : PAL.ok; ctx.font = '800 15px system-ui';
        ctx.fillText(a.text || '', 0, -26 - t * 24); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
      });
    }
  }
}

// ---------- filet de sécurité du rendu ----------
let drawErrs = 0;
function safe(tag, fn) {
  try { fn(); } catch (e) {
    drawErrs++; ctx.setLineDash([]); ctx.globalAlpha = 1;
    if (!window.__drawErr) { window.__drawErr = `${tag} : ${e && e.message ? e.message : e}`; try { toast('⚠ Affichage simplifié (' + window.__drawErr + ')', 'badt'); } catch (_) {} }
    if (tag === 'sol' && S.opts) S.opts.tex = false;      // repli automatique sur le sol simple
    if (tag === 'décor' && S.opts) S.opts.decor = false;
  }
}

// ---------- sol texturé (dessiné à plat en coordonnées de cases, puis projeté) ----------
let concretePat = null;
function concrete() {
  if (concretePat) return concretePat;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  g.fillStyle = '#e9ecef'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 80; i++) {   // marbrures, répétées sur les bords pour un raccord invisible
    const x = Math.random() * N, y = Math.random() * N, r = 12 + Math.random() * 46, dark = Math.random() < .55;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, dark ? 'rgba(110,120,135,.018)' : 'rgba(255,255,255,.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r);
    }
  }
  for (let i = 0; i < 3200; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(80,90,105,.10)' : 'rgba(255,255,255,.45)'; g.fillRect(Math.random() * N, Math.random() * N, 1, 1); }
  concretePat = ctx.createPattern(c, 'repeat'); try { concretePat.setTransform(new DOMMatrix().scale(1 / 42)); } catch (e) {}
  return concretePat;
}
function hazardBand(x, y, w, h) {   // bande jaune et noire (zone à risque)
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = '#f2c230'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#2b2f38'; ctx.lineWidth = .13; ctx.beginPath(); for (let i = -h - 1; i < w + h + 1; i += .42) { ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + h, y); } ctx.stroke(); ctx.restore();
}
function hazardFrame(r, t = .22) { hazardBand(r.x, r.y, r.w, t); hazardBand(r.x, r.y + r.h - t, r.w, t); hazardBand(r.x, r.y, t, r.h); hazardBand(r.x + r.w - t, r.y, t, r.h); }
function floorText(txt_, x, y, size, col) { ctx.save(); ctx.translate(x, y); ctx.scale(1 / 24, 1 / 24); ctx.font = `900 ${size * 24}px system-ui`; ctx.fillStyle = col; ctx.fillText(txt_, 0, 0); ctx.restore(); }
function walker(x, y, s = .5) {   // pictogramme piéton peint
  ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(x, y - s * .55, s * .16, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = s * .14; ctx.lineCap = 'round'; ctx.beginPath();
  ctx.moveTo(x, y - s * .35); ctx.lineTo(x, y + s * .1); ctx.moveTo(x, y + s * .1); ctx.lineTo(x - s * .2, y + s * .5); ctx.moveTo(x, y + s * .1); ctx.lineTo(x + s * .2, y + s * .5);
  ctx.moveTo(x - s * .22, y - s * .15); ctx.lineTo(x + s * .22, y - s * .2); ctx.stroke();
}
function arrowMark(x, y, dx, dy) {   // flèche de sens de circulation
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(dy, dx)); ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.beginPath(); ctx.moveTo(-.6, -.12); ctx.lineTo(.1, -.12); ctx.lineTo(.1, -.3); ctx.lineTo(.5, 0); ctx.lineTo(.1, .3); ctx.lineTo(.1, .12); ctx.lineTo(-.6, .12); ctx.closePath(); ctx.fill(); ctx.restore();
}
function drawFloorTex(W_, H_) {
  ctx.save(); ctx.transform(IC, IS, -IC, IS, 0, 0);   // repère : 1 unité = 1 case, au sol
  ctx.fillStyle = concrete(); ctx.fillRect(0, 0, W_, H_);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { const cx = 4 + i * 8.5, cy = 4 + k * 10, g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 5); g.addColorStop(0, 'rgba(255,250,235,.32)'); g.addColorStop(1, 'rgba(255,250,235,0)'); ctx.fillStyle = g; ctx.fillRect(cx - 5, cy - 5, 10, 10); }
  // joints de dalles sciés
  ctx.strokeStyle = 'rgba(110,120,135,.28)'; ctx.lineWidth = .035; ctx.beginPath();
  for (let i = 4; i < W_; i += 4) { ctx.moveTo(i, 0); ctx.lineTo(i, H_); } for (let k = 4; k < H_; k += 4) { ctx.moveTo(0, k); ctx.lineTo(W_, k); } ctx.stroke();
  // résines de zones
  const RES = {crane: 'rgba(228,236,248,.75)', chem: 'rgba(246,214,214,.7)', cnd: 'rgba(226,218,246,.75)', massif: 'rgba(224,229,236,.7)'};
  for (const k in ZONES) { const r = ZONES[k]; ctx.fillStyle = RES[k]; ctx.fillRect(r.x + .15, r.y + .15, r.w - .3, r.h - .3); }
  for (const r of [REC, EXP]) { ctx.fillStyle = 'rgba(214,230,248,.85)'; ctx.fillRect(r.x, r.y, r.w, r.h); }
  // allées (grille modifiable) : enrobé plus foncé, bordures jaunes, passages piétons aux croisements, flèches
  ctx.fillStyle = 'rgba(176,186,198,.55)';
  for (let y = 0; y < H_; y++) for (let x = 0; x < W_; x++) if (isAisle(x, y)) ctx.fillRect(x, y, 1, 1);
  ctx.strokeStyle = PAL.yel; ctx.lineWidth = .09; ctx.beginPath();
  for (let y = 0; y < H_; y++) for (let x = 0; x < W_; x++) { if (!isAisle(x, y)) continue;
    if (y > 0 && !isAisle(x, y - 1)) { ctx.moveTo(x, y); ctx.lineTo(x + 1, y); } if (y < H_ - 1 && !isAisle(x, y + 1)) { ctx.moveTo(x, y + 1); ctx.lineTo(x + 1, y + 1); }
    if (x > 0 && !isAisle(x - 1, y)) { ctx.moveTo(x, y); ctx.lineTo(x, y + 1); } if (x < W_ - 1 && !isAisle(x + 1, y)) { ctx.moveTo(x + 1, y); ctx.lineTo(x + 1, y + 1); } }
  ctx.stroke();
  for (let y = 0; y < H_; y++) for (let x = 5; x < W_; x++) { if (!isAisle(x, y)) continue;
    const L = isAisle(x - 1, y), Rr = isAisle(x + 1, y), U = isAisle(x, y - 1), D = isAisle(x, y + 1), n = L + Rr + U + D;
    if (n >= 3) { ctx.fillStyle = 'rgba(255,255,255,.8)'; for (let k = 0; k < 4; k++) ctx.fillRect(x + .1, y + .1 + k * .22, .8, .1); }
    else if ((x + y) % 6 === 0 && L && Rr && !U && !D) arrowMark(x + .5, y + .5, (y % 2 ? -1 : 1), 0);
    else if ((x + y) % 6 === 0 && U && D && !L && !Rr) arrowMark(x + .5, y + .5, 0, 1);
  }
  // contours de zones et textes peints au sol
  hazardFrame(ZONES.chem);
  ctx.strokeStyle = PAL.yel; ctx.lineWidth = .1; ctx.strokeRect(ZONES.crane.x + .12, ZONES.crane.y + .12, ZONES.crane.w - .24, ZONES.crane.h - .24);
  ctx.strokeStyle = '#7b5cd6'; ctx.setLineDash([.5, .3]); ctx.strokeRect(ZONES.cnd.x + .12, ZONES.cnd.y + .12, ZONES.cnd.w - .24, ZONES.cnd.h - .24); ctx.setLineDash([]);
  floorText('ZONE CHIMIQUE', ZONES.chem.x + .5, ZONES.chem.y + ZONES.chem.h - .5, .62, 'rgba(214,69,69,.55)');
  floorText('TRAVÉE 10 t', ZONES.crane.x + .6, ZONES.crane.y + ZONES.crane.h - .45, .7, 'rgba(11,42,92,.28)');
  floorText('CND', ZONES.cnd.x + .5, ZONES.cnd.y + ZONES.cnd.h - .5, .7, 'rgba(123,92,214,.4)');
  // quais : chevrons
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  for (const r of [REC, EXP]) for (let k = 0; k < r.h - .6; k += .9) { ctx.beginPath(); ctx.moveTo(.15, r.y + .4 + k); ctx.lineTo(.55, r.y + .7 + k); ctx.lineTo(.15, r.y + 1 + k); ctx.lineTo(.3, r.y + .7 + k); ctx.closePath(); ctx.fill(); }
  // caillebotis sous les bâtis et le long de la zone chimique
  const grate = (x, y, w, h) => { ctx.fillStyle = '#5a6577'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(30,38,52,.55)'; ctx.lineWidth = .04; ctx.beginPath(); for (let i = x + .12; i < x + w; i += .16) { ctx.moveTo(i, y); ctx.lineTo(i, y + h); } ctx.stroke(); ctx.strokeStyle = PAL.yel; ctx.lineWidth = .06; ctx.strokeRect(x, y, w, h); };
  for (const m of S.machines) if (m.t === 'dem' || m.t === 'rem' || m.t === 'ess') { const [w, d] = dims(m); grate(m.x + .4, m.y + .5, w - .8, d - .9); }
  grate(ZONES.chem.x + .5, ZONES.chem.y + ZONES.chem.h - 1.6, ZONES.chem.w - 1, .5);
  hazardBand(25.3, .15, 3.4, .4);
  // emprises des postes : coins jaunes + aire de dépose devant
  for (const m of S.machines) {
    if (build.moving && m.id === build.moving.id) continue;
    const [w, d] = dims(m), x0 = m.x + .08, y0 = m.y + .08, x1 = m.x + w - .08, y1 = m.y + d - .08, L = .5;
    ctx.strokeStyle = PAL.yel; ctx.lineWidth = .1; ctx.beginPath();
    for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { ctx.moveTo(cx + sx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * L); }
    ctx.stroke();
    if (m.y + d + 2 < H_) { ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = .06; ctx.setLineDash([.3, .2]); ctx.strokeRect(m.x + .1, m.y + d + .15, Math.min(4.6, w + 1.6), 1.7); ctx.setLineDash([]); }
  }
  ctx.restore();
}

// ---------- scène 3/4 ----------
function drawIso() {
  stepTween(); for (const k in npcPos) delete npcPos[k];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#e3e9e2'; ctx.fillRect(0, 0, innerWidth, innerHeight);
  const z = icam.z * dpr; ctx.setTransform(z, 0, 0, z, -icam.x * z, -icam.y * z);
  const W_ = MAP_W, H_ = MAP_H, now = performance.now(), pulse = .55 + .45 * Math.sin(now / 250);
  // dehors : quai et cour
  itop(-9, -2, 0, H_ + 4, 0, '#cfd5dc'); itop(0, H_, W_ + 2, H_ + 6, 0, '#cfd5dc');
  for (let j = 2; j < H_; j += 3) iline(IP(-8, j, .01), IP(-6, j, .01), '#ffffff', 1.2);
  // sol, grille, zones, allées
  let texOk = false; if ((S.opts || {}).tex !== false) { ctx.save(); safe('sol', () => { drawFloorTex(W_, H_); texOk = true; }); ctx.restore(); }
  if (!texOk) {
  itop(0, 0, W_, H_, 0, PAL.floor);
  ctx.strokeStyle = PAL.grid; ctx.lineWidth = .6; ctx.beginPath();
  for (let i = 0; i <= W_; i += 2) { const a = IP(i, 0), b = IP(i, H_); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  for (let k = 0; k <= H_; k += 2) { const a = IP(0, k), b = IP(W_, k); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  ctx.stroke();
  for (const k in ZONES) { const r = ZONES[k]; itop(r.x + .1, r.y + .1, r.x + r.w - .1, r.y + r.h - .1, .005, ZCOL[k]); if (k === 'chem') { ctx.setLineDash([6, 3]); itop(r.x + .1, r.y + .1, r.x + r.w - .1, r.y + r.h - .1, .006, null, PAL.bad); ctx.setLineDash([]); } }
  for (const [r, c] of [[REC, '#dde9f8'], [EXP, '#dde9f8']]) itop(r.x + .1, r.y + .1, r.x + r.w - .1, r.y + r.h - .1, .005, c);
  for (let y = 0; y < H_; y++) for (let x = 0; x < W_; x++) if (isAisle(x, y)) itop(x, y, x + 1, y + 1, .01, PAL.aisle);
  ctx.strokeStyle = PAL.yel; ctx.lineWidth = 1.4; ctx.beginPath();
  for (const [a, b] of [[[4, 0], [4, H_]], [[5, 0], [5, H_]], [[5, 12], [W_, 12]], [[5, 13], [W_, 13]], [[5, 29], [W_, 29]], [[5, 30], [W_, 30]]]) { const p = IP(...a, .012), q = IP(...b, .012); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
  ctx.stroke(); }
  // travées non aménagées : sol hachuré
  for (const b of BAYS) {
    const st = S.bays[b.id]; if (st.open) continue; const r = b.r;
    ctx.save(); poly([IP(r.x, r.y, .02), IP(r.x + r.w, r.y, .02), IP(r.x + r.w, r.y + r.h, .02), IP(r.x, r.y + r.h, .02)], '#d9dee6'); ctx.clip();
    ctx.strokeStyle = 'rgba(232,163,23,.35)'; ctx.lineWidth = 5; for (let i = -r.h; i < r.w; i += 1.6) iline(IP(r.x + i, r.y + r.h, .02), IP(r.x + i + r.h, r.y, .02), 'rgba(232,163,23,.35)', 5);
    ctx.restore();
  }
  // murs : fond en coupe, muret à gauche et devant
  poly([IP(0, 0, 0), IP(W_, 0, 0), IP(W_, 0, 4.8), IP(0, 0, 4.8)], '#fafbfc', true);
  for (let i = 2; i < W_ - 2; i += 4) poly([IP(i, 0, 3.2), IP(i + 2.6, 0, 3.2), IP(i + 2.6, 0, 4.2), IP(i, 0, 4.2)], '#d3e3f6', true);
  poly([IP(0, 0, 2.2), IP(W_, 0, 2.2), IP(W_, 0, 2.5), IP(0, 0, 2.5)], PAL.sn);
  ibox(-.25, 0, 0, .25, H_, .6, '#e6e9ee');
  for (const r of [REC, EXP]) itop(-.25, r.y + .3, 0, r.y + r.h - .3, .61, PAL.sb);
  safe('murs', () => wallDecor(W_));
  // objets triés de l'arrière vers l'avant
  const L = [];
  const add = (key, f) => L.push([key, f]);
  safe('décor', () => { for (const d of decorItems()) { const [w, h] = DSZ[d[0]](d); add(d[1] + d[2] + w + h - .3, () => safe('décor', () => drawDecor(d))); } });
  const ms = S.machines.filter(m => !build.moving || m.id !== build.moving.id);
  for (const m of ms) {
    const [w, d] = mdims(m), job = m.job ? J(m.job) : null;
    const n = m.q.length;
    if (n) { const c = n >= 4 ? PAL.bad : (n >= 2 ? PAL.warn : PAL.ok); ctx.globalAlpha = n >= 4 ? .18 + .12 * pulse : .16; itop(m.x - .25, m.y - .25, m.x + w + .25, m.y + d + .25, .02, c); ctx.globalAlpha = 1; itop(m.x - .25, m.y - .25, m.x + w + .25, m.y + d + .25, .021, null, c); }
    add(m.x + m.y + w + d - .5, () => { imachine(m.t, m.x, m.y, w, d, job); beacon(m.x + w - .35, m.y + .35, HT[m.t], m.lock ? PAL.bad : (job ? PAL.ok : (m.q.length ? PAL.ora : '#9aa6ba'))); });
    if ((m.t === 'dem' || m.t === 'rem') && m.x > 5.5) add(m.x + m.y + d - 1, () => iplatform(m.x, m.y, d));
    if (!served(m)) add(m.x + m.y + w + d + 1, () => ilabel(m.x + w / 2, m.y + d / 2, HT[m.t] + 1.4, '⛔ non desservi par une allée', PAL.bad, PAL.bad));
    if (m.lock) add(m.x + m.y + w + d + .9, () => { for (const [a, b] of [[[m.x - .3, m.y + d + .3], [m.x + w + .3, m.y + d + .3]], [[m.x + w + .3, m.y - .3], [m.x + w + .3, m.y + d + .3]]]) { irail(a[0], a[1], b[0], b[1], 0, .8, '#d64545'); } ibadge(m.x + w / 2, m.y + d / 2, HT[m.t] + 1.2, '🔒', PAL.bad); });
    if (m.t === 'ess') { add(m.x + m.y - .6, () => { ifence(m.x - .3, m.y - .3, m.x + w + .3, m.y - .3); ifence(m.x - .3, m.y - .3, m.x - .3, m.y + d + .3); });
      add(m.x + m.y + w + d + .8, () => { ifence(m.x + w + .3, m.y - .3, m.x + w + .3, m.y + d + .3); ifence(m.x - .3, m.y + d + .3, m.x + .6, m.y + d + .3); ifence(m.x + w - .6, m.y + d + .3, m.x + w + .3, m.y + d + .3); }); }
    if (m.x + w + .5 < W_) add(m.x + w + m.y + d + .1, () => iperson(m.x + w + .35, m.y + d - .45, VEST[m.t]));
    m.q.slice(0, 2).forEach((id, i) => { const j = J(id); if (!j) return; const sx = m.x + .1 + i * 2.3, sy = m.y + d + .2; add(sx + sy + 3.7, () => j.kind === 'part' ? ipart(sx + .5, sy + .4, 0, ucol(j)) : istand(sx, sy, ucol(j), .82)); });
  }
  for (const j of S.jobs) {
    const atRec = Math.abs(j.px - RECP[0]) < 1 && Math.abs(j.py - RECP[1]) < 1;
    if (!['ready', 'assigned', 'wait', 'decide', 'kit'].includes(j.state) || atRec) continue;
    const x = j.px / T - 1.05, y = j.py / T - .8;
    add(x + y + 3.7, () => (j.kind === 'part' ? ipart(x + .5, y + .4, 0, ucol(j)) : istand(x, y, ucol(j), .82)));
  }
  // réception : trains arrivés ou en route ; expédition : rotables et trains libérés
  const rec = S.jobs.filter(j => ['arrive', 'ready', 'assigned'].includes(j.state) && Math.abs(j.px - RECP[0]) < 1 && Math.abs(j.py - RECP[1]) < 1);
  rec.slice(0, 4).forEach((j, i) => { const x = .8, y = REC.y + .2 + i * 1.7; add(x + y + 3, () => { if (j.state === 'arrive') ctx.globalAlpha = .45; istand(x, y, ucol(j), .78); ctx.globalAlpha = 1; }); });
  const stockN = PK.reduce((a, k) => a + (S.stock[k] || 0), 0);
  add(.7 + EXP.y + 4.5, () => irack(.6, EXP.y + .3, stockN));
  S.jobs.filter(j => j.state === 'lib').slice(0, 2).forEach((j, i) => { const x = 2.2, y = EXP.y + 4.2 + i * 1.7; add(x + y + 3, () => istand(x, y, ucol(j), .7)); });
  // chariots
  for (const l of S.lifts) {
    const j = l.job ? J(l.job) : null, cx = l.x / T, cy = l.y / T, carry = l.st === 'carry' && j;
    add(cx + cy + 1, () => (l.type === 'cart' ? icart(cx, cy, l.dir, carry ? ucol(j) : null) : iforklift(cx, cy, l.dir, carry ? ucol(j) : null, l.path.length > 0)));
  }
  { const t = now / 9000, ax = 7 + (Math.sin(t) + 1) / 2 * 24; add(ax + 29.2 + 1, () => iagv(ax, 29.15)); }   // robot de transport
  for (const [w, x, y] of npcSpots()) add(x + y + .2, () => inpc(w, x, y));
  L.sort((a, b) => a[0] - b[0]); for (const [, f] of L) { ctx.save(); safe('objets', f); ctx.restore(); }
  // gaines d'aspiration au-dessus de la zone chimique
  { const cz = ZONES.chem, chem = ms.filter(m => m.t === 'bain' || m.t === 'chrome'); if (chem.length) {
    ibox(cz.x + .3, cz.y + .4, 3.9, cz.w - .6, .45, .45, '#c9d1dc');
    for (const m of chem) { const [w, d] = mdims(m); ibox(m.x + w / 2 - .2, m.y + .3, 1.2, .4, .4, 2.7, '#d5dbe3'); ibox(m.x + w / 2 - .2, cz.y + .4, 3.9, .4, m.y + .3 - cz.y - .4 + .4, .45, '#c9d1dc'); } } }
  // muret de façade (premier plan)
  ibox(0, H_, 0, W_, .25, .45, '#e6e9ee'); ibox(W_, 0, 0, .25, H_ + .25, .45, '#dde1e7');
  // ponts roulants des secteurs équipés ; un train en transfert pend sous le palan
  for (const id of S.cranes || []) {
    const s = SECTORS.find(z => z.id === id); if (!s) continue; const cr = s.r, jb = S.jobs.find(j => j.state === 'crane' && j.crane && j.crane.s === id);
    const bx = jb ? Math.min(cr.x + cr.w - .6, Math.max(cr.x, jb.px / T - .25)) : cr.x + cr.w * .3 + Math.sin(now / 9000 + cr.x) * Math.min(3, cr.w / 4), hy = jb ? jb.py / T : cr.y + cr.h * .45;
    ibox(cr.x, cr.y + .3, 4.4, cr.w, .3, .35, PAL.sb); ibox(cr.x, cr.y + cr.h - .6, 4.4, cr.w, .3, .35, PAL.sb);
    ibox(bx, cr.y + .3, 4.75, .5, cr.h - .6, .45, '#3f7fd0'); ibox(bx - .15, hy - .45, 4.5, .8, .9, .35, PAL.sn);
    if (jb) { iline(IP(bx + .25, hy, 4.5), IP(bx + .25, hy, 3.9), '#5d6b82', 1.4); igear(jb.px / T - 1.05, jb.py / T - .8, 1.2, .75, ucol(jb)); }
    else iline(IP(bx + .25, hy, 4.5), IP(bx + .25, hy, 3.2), '#5d6b82', 1.2);
  }
  drawAnimsIso();
  // indicateurs : avancement et file d'attente
  for (const m of ms) {
    const [w, d] = mdims(m), h = HT[m.t];
    if (m.job) screenAt(m.x + w - .4, m.y + .4, h + .6, () => { ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.beginPath(); ctx.arc(0, 0, 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, m.prog / m.need)); ctx.strokeStyle = PAL.ok; ctx.lineWidth = 2.6; ctx.stroke(); });
    if (m.q.length > 2 || (m.q.length && icam.z < .7)) { const c = m.q.length >= 4 ? PAL.bad : (m.q.length >= 2 ? PAL.warn : PAL.sb); ilabel(m.x + w / 2, m.y + d + 1.2, 0, `${m.q.length} en attente`, c, c); }
  }
  for (const j of S.jobs) {
    if (!['ready', 'wait', 'decide'].includes(j.state)) continue;
    const x = j.px / T, y = j.py / T;
    if (j.state === 'decide') ibadge(x, y, 3.3, '!', PAL.bad); else if (j.state === 'wait') ibadge(x, y, 3.3, '⏱', PAL.warn); else if (j.missing) ibadge(x, y, 3.3, '?', PAL.bad);
    else if (j.waitLift) screenAt(x, y, .1, () => { ctx.strokeStyle = `rgba(232,163,23,${pulse})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, 22, 11, 0, 0, 7); ctx.stroke(); });
  }
  if (rec.some(j => j.state === 'arrive')) ilabel(2, REC.y + 1, 2.2, 'en route', PAL.sb);
  // sélection
  if (selected) { const m = M(selected); if (m) { const [w, d] = mdims(m); ctx.lineWidth = 2.4 / icam.z; poly([IP(m.x - .2, m.y - .2, .03), IP(m.x + w + .2, m.y - .2, .03), IP(m.x + w + .2, m.y + d + .2, .03), IP(m.x - .2, m.y + d + .2, .03)], null, PAL.sb); } }
  // panneaux suspendus (îlots) et noms des postes au zoom
  if ((S.opts || {}).signs !== false) {
    for (const k in ZONES) { const r = ZONES[k]; isign(r.x + r.w / 2, r.y + r.h / 2, k === 'crane' ? 5.6 : 4.2, ...ZSIGN[k]); }
    for (const t in TSIGN) { const g = ms.filter(m => m.t === t && zoneAt(m.x, m.y) === 'free'); if (!g.length) continue; const cx = g.reduce((a, m) => a + m.x + mdims(m)[0] / 2, 0) / g.length, cy = g.reduce((a, m) => a + m.y + mdims(m)[1] / 2, 0) / g.length; isign(cx, cy, 3.8, ...TSIGN[t]); }
    isign(2, REC.y + REC.h / 2, 3.4, 'RÉCEPTION', '#3b8be6'); isign(2, EXP.y + EXP.h / 2, 3.4, 'EXPÉDITION · FORM 1', '#0f7b8a');
  }
  const names = (S.opts || {}).names || 'zoom';
  if (names === 'always' || (names === 'zoom' && icam.z >= 1.05)) for (const m of ms) { const [w, d] = mdims(m); ilabel(m.x + w / 2, m.y + d + .35, 0, MT[m.t].name); }
  for (const b of BAYS) { const st = S.bays[b.id]; if (!st.open) ilabel(b.r.x + b.r.w / 2, b.r.y + b.r.h / 2, .1, st.end !== null ? `Chantier travée ${b.id} · ${Math.max(0, Math.ceil(st.end - S.day))} j` : `Travée ${b.id} à aménager · ${fmt(b.cost)}`, '#8a5d00', PAL.warn); }
  drawNpcBubbles();   // les bulles passent devant les panneaux
}

// ---------- vue de dessus (construction) ----------
function flatMachine(t, x, y, w, h, alpha = 1) {
  const X = x * T + 2, Y = y * T + 2, W_ = w * T - 4, H_ = h * T - 4, c = FLATCOL[t];
  ctx.globalAlpha = alpha; ctx.fillStyle = c; rr(X, Y, W_, H_, 5); ctx.fill(); ctx.strokeStyle = 'rgba(11,31,64,.25)'; ctx.lineWidth = 1; ctx.stroke();
  if (MT[t].liq) { ctx.fillStyle = MT[t].liq; rr(X + 5, Y + 5, W_ - 10, H_ - 10, 3); ctx.fill(); }
  const dark = ['dem', 'rem', 'cnd', 'four', 'chrome'].includes(t);
  ctx.fillStyle = dark ? '#ffffff' : PAL.ink; ctx.font = '700 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText(MT[t].short, X + W_ / 2, Y + H_ / 2 + 3.5); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
}
function drawFlat() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#e3e9e2'; ctx.fillRect(0, 0, innerWidth, innerHeight);
  const z = cam.z * dpr; ctx.setTransform(z, 0, 0, z, -cam.x * z, -cam.y * z);
  const WW = MAP_W * T, WH = MAP_H * T;
  ctx.fillStyle = '#f4f6f9'; ctx.fillRect(0, 0, WW, WH);
  ctx.strokeStyle = '#dde3ea'; ctx.lineWidth = .8; ctx.beginPath(); for (let i = 0; i <= MAP_W; i++) { ctx.moveTo(i * T, 0); ctx.lineTo(i * T, WH); } for (let k = 0; k <= MAP_H; k++) { ctx.moveTo(0, k * T); ctx.lineTo(WW, k * T); } ctx.stroke();
  ctx.fillStyle = PAL.aisle; for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (isAisle(x, y)) ctx.fillRect(x * T, y * T, T, T);
  for (const id of S.cranes || []) { const s = SECTORS.find(z => z.id === id); if (!s) continue; const q = s.r; ctx.fillStyle = 'rgba(31,98,181,.07)'; ctx.fillRect(q.x * T, q.y * T, q.w * T, q.h * T); ctx.strokeStyle = 'rgba(31,98,181,.6)'; ctx.lineWidth = 2; ctx.setLineDash([3, 5]); ctx.strokeRect(q.x * T + 4, q.y * T + 4, q.w * T - 8, q.h * T - 8); ctx.setLineDash([]); ctx.fillStyle = PAL.sb; ctx.font = '800 9px system-ui'; ctx.fillText('🏗 PONT ROULANT', q.x * T + 8, (q.y + q.h) * T - 8); }
  if (build.mode === 'crane' && build.secHL) { const s = SECTORS.find(z => z.id === build.secHL); if (s) { const q = s.r; ctx.strokeStyle = PAL.sb; ctx.lineWidth = 4; ctx.strokeRect(q.x * T, q.y * T, q.w * T, q.h * T); ctx.fillStyle = 'rgba(31,98,181,.15)'; ctx.fillRect(q.x * T, q.y * T, q.w * T, q.h * T); } }
  const zl = {crane: PAL.sn, chem: PAL.bad, cnd: '#7b5cd6', massif: '#5d6b82'};
  for (const k in ZONES) { const r = ZONES[k]; ctx.fillStyle = ZCOL[k]; ctx.fillRect(r.x * T, r.y * T, r.w * T, r.h * T); ctx.setLineDash([7, 4]); ctx.strokeStyle = zl[k]; ctx.lineWidth = 1.6; ctx.strokeRect(r.x * T + 2, r.y * T + 2, r.w * T - 4, r.h * T - 4); ctx.setLineDash([]); ctx.fillStyle = zl[k]; ctx.font = '800 10px system-ui'; ctx.fillText(ZSIGN[k][0], r.x * T + 8, r.y * T + 16); }
  for (const [r, lab] of [[REC, 'RÉCEPTION'], [EXP, 'EXPÉDITION']]) { ctx.fillStyle = '#dde9f8'; ctx.fillRect(r.x * T, r.y * T, r.w * T, r.h * T); ctx.fillStyle = PAL.sb; ctx.font = '800 9px system-ui'; ctx.fillText(lab, r.x * T + 6, r.y * T + 14); }
  for (const b of BAYS) {
    const st = S.bays[b.id]; if (st.open) continue; const r = b.r, x = r.x * T, y = r.y * T, w = r.w * T, h = r.h * T;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = '#e1e5eb'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(232,163,23,.35)'; ctx.lineWidth = 6; for (let i = -h; i < w; i += 22) { ctx.beginPath(); ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + h, y); ctx.stroke(); } ctx.restore();
    ctx.fillStyle = '#8a5d00'; ctx.font = '800 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(st.end !== null ? `Chantier travée ${b.id}` : `🔒 Travée ${b.id}`, x + w / 2, y + h / 2 - 2); ctx.font = '600 11px system-ui'; ctx.fillText(st.end !== null ? `${Math.max(0, Math.ceil(st.end - S.day))} j restants` : `${fmt(b.cost)} · ${b.days} jours`, x + w / 2, y + h / 2 + 14); ctx.textAlign = 'left';
  }
  ctx.strokeStyle = '#b8c0cc'; ctx.lineWidth = 6; ctx.strokeRect(-3, -3, WW + 6, WH + 6);
  for (const m of S.machines) { if (build.moving && m.id === build.moving.id) continue; const [w, h] = dims(m); flatMachine(m.t, m.x, m.y, w, h); }
  if (build.mode === 'aisle' && build.ap) {   // allées en cours d'édition : cases ajoutées (vert), retirées (rouge), postes coupés du réseau
    ctx.strokeStyle = 'rgba(11,31,64,.12)'; ctx.lineWidth = 1; for (let i = 0; i <= MAP_W; i++) { ctx.beginPath(); ctx.moveTo(i * T, 0); ctx.lineTo(i * T, WH); ctx.stroke(); }
    for (const k of build.ap.add) { const [x, y] = k.split(',').map(Number); ctx.fillStyle = 'rgba(30,158,106,.45)'; ctx.fillRect(x * T + 1, y * T + 1, T - 2, T - 2); ctx.strokeStyle = PAL.ok; ctx.lineWidth = 1.5; ctx.strokeRect(x * T + 1, y * T + 1, T - 2, T - 2); }
    for (const k of build.ap.del) { const [x, y] = k.split(',').map(Number); ctx.fillStyle = 'rgba(214,69,69,.35)'; ctx.fillRect(x * T + 1, y * T + 1, T - 2, T - 2); ctx.strokeStyle = PAL.bad; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x * T + 5, y * T + 5); ctx.lineTo(x * T + T - 5, y * T + T - 5); ctx.moveTo(x * T + T - 5, y * T + 5); ctx.lineTo(x * T + 5, y * T + T - 5); ctx.stroke(); }
  }
  for (const m of S.machines) { const cut = build.mode === 'aisle' && build.ap ? build.ap.cut.includes(m.id) : !served(m); if (!cut) continue; const [w, h] = dims(m);
    ctx.strokeStyle = PAL.bad; ctx.lineWidth = 3; ctx.setLineDash([6, 4]); ctx.strokeRect(m.x * T - 2, m.y * T - 2, w * T + 4, h * T + 4); ctx.setLineDash([]);
    ctx.fillStyle = PAL.bad; rr(m.x * T + w * T / 2 - 46, m.y * T - 22, 92, 18, 9); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '800 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText('non desservi', m.x * T + w * T / 2, m.y * T - 9.5); ctx.textAlign = 'left'; }
  if (!S.tuto.done && S.tuto.step === 5 && build.ghost && build.ghost.t === 'chrome') {   // tuto : projecteur sur la zone chimique
    const z = ZONES.chem, p = .5 + .5 * Math.sin(performance.now() / 300);
    ctx.fillStyle = 'rgba(11,31,64,.32)'; ctx.beginPath(); ctx.rect(-400, -400, WW + 800, WH + 800); ctx.rect(z.x * T + z.w * T, z.y * T, -z.w * T, z.h * T); ctx.fill('evenodd');
    ctx.strokeStyle = `rgba(214,69,69,${.5 + .5 * p})`; ctx.lineWidth = 4; ctx.setLineDash([10, 6]); ctx.strokeRect(z.x * T + 3, z.y * T + 3, z.w * T - 6, z.h * T - 6); ctx.setLineDash([]);
  }
  if (build.ghost) {
    const g = build.ghost, d = MT[g.t], [w, h] = g.r ? [d.h, d.w] : [d.w, d.h], ok = canPlace(g.t, g.x, g.y, g.r, build.moving && build.moving.id).ok;
    ctx.fillStyle = ok ? 'rgba(30,158,106,.25)' : 'rgba(214,69,69,.28)'; ctx.fillRect(g.x * T - 3, g.y * T - 3, w * T + 6, h * T + 6);
    ctx.strokeStyle = ok ? PAL.ok : PAL.bad; ctx.lineWidth = 2.5; ctx.strokeRect(g.x * T - 3, g.y * T - 3, w * T + 6, h * T + 6);
    flatMachine(g.t, g.x, g.y, w, h, .85);
  }
}
function draw() { try { if (build.on) drawFlat(); else drawIso(); } catch (e) { safe('vue', () => { throw e; }); } }

// ---------- vignettes de la barre de construction ----------
function miniCanvas(t) {
  const c = document.createElement('canvas'); c.width = 168; c.height = 92; const x2 = c.getContext('2d');
  return {c, draw() {
    const d = MT[t], w = d.w, h = d.h, ht = HT[t];
    const xs = [IP(0, h)[0], IP(w, 0)[0]], ys = [IP(0, 0, ht)[1], IP(w, h)[1]], bw = xs[1] - xs[0], bh = ys[1] - ys[0];
    const s = Math.min(150 / bw, 80 / bh);
    x2.setTransform(1, 0, 0, 1, 0, 0); x2.fillStyle = '#eef2f7'; x2.fillRect(0, 0, 168, 92);
    x2.setTransform(s, 0, 0, s, 84 - (xs[0] + bw / 2) * s, 46 - (ys[0] + bh / 2) * s);
    withCtx(x2, () => { itop(0, 0, w, h, 0, '#dfe5ee'); imachine(t, 0, 0, w, h, null); });
  }};
}
function liftCard(c) { const x2 = c.getContext('2d'); x2.fillStyle = '#eef2f7'; x2.fillRect(0, 0, 168, 92); x2.setTransform(1.9, 0, 0, 1.9, 84, 62); withCtx(x2, () => iforklift(0, 0, 0, '#3b8be6', false)); }
function withCtx(c2, fn) { const keep = ctx; ctx = c2; try { fn(); } finally { ctx = keep; } }

// =====================================================================
// 5. GESTES : déplacement, pincement, toucher
// =====================================================================
const ptrs = new Map(); let pinch = null, moved = false, downT = 0;
const curCam = () => (build.on ? cam : icam);
const s2c = (sx, sy) => (build.on ? s2w(sx, sy) : s2i(sx, sy));
const zr = () => (build.on ? [.35, 2.2] : [.3, 2.4]);
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (ptrs.size === 1) { moved = false; downT = performance.now(); if (build.on && build.mode === 'aisle') { const [wx, wy] = s2w(e.clientX, e.clientY); paintAisle(Math.floor(wx / T), Math.floor(wy / T), true); } }
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], C = curCam(); pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), z: C.z, w: s2c((a.x + b.x) / 2, (a.y + b.y) / 2)}; moved = true; }
});
cv.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y, C = curCam(); p.x = e.clientX; p.y = e.clientY;
  if (ptrs.size === 1 && build.on && build.mode === 'aisle') { const [wx, wy] = s2w(e.clientX, e.clientY); paintAisle(Math.floor(wx / T), Math.floor(wy / T)); moved = true; }
  else if (ptrs.size === 1) { C.x -= dx / C.z; C.y -= dy / C.z; if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true; clampCam(); }
  else if (ptrs.size === 2 && pinch) {
    const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, [z0, z1] = zr();
    C.z = Math.min(z1, Math.max(z0, pinch.z * d / pinch.d)); C.x = pinch.w[0] - mx / C.z; C.y = pinch.w[1] - my / C.z; clampCam();
  }
});
const up = e => {
  const had = ptrs.has(e.pointerId); ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (had && ptrs.size === 0 && !moved && performance.now() - downT < 450) tap(e.clientX, e.clientY);
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); pinch = null; });
cv.addEventListener('wheel', e => { e.preventDefault(); const C = curCam(), w = s2c(e.clientX, e.clientY), [z0, z1] = zr(); C.z = Math.min(z1, Math.max(z0, C.z * (e.deltaY < 0 ? 1.1 : .9))); C.x = w[0] - e.clientX / C.z; C.y = w[1] - e.clientY / C.z; clampCam(); }, {passive: false});

function hitMachine(wx, wy) {   // vue de dessus
  for (const m of S.machines) { const [w, h] = dims(m); if (wx >= m.x * T && wx <= (m.x + w) * T && wy >= m.y * T && wy <= (m.y + h) * T) return m; }
  return null;
}
function hitMachineIso(ix, iy) {
  const ms = S.machines.slice().sort((a, b) => (b.x + b.y + mdims(b)[0] + mdims(b)[1]) - (a.x + a.y + mdims(a)[0] + mdims(a)[1]));
  for (const m of ms) if (pip([ix, iy], silhouette(m))) return m;
  return null;
}
function tap(sx, sy) {
  if (build.on) {
    const [wx, wy] = s2w(sx, sy), tx = Math.floor(wx / T), ty = Math.floor(wy / T);
    if (build.mode === 'aisle') return;
    if (build.mode === 'crane') { const s = SECTORS.find(z => inR(z.r, tx, ty)); if (s) { build.secHL = s.id; refreshBuildBar(); } return; }
    if (build.ghost) { const d = MT[build.ghost.t], [w, h] = build.ghost.r ? [d.h, d.w] : [d.w, d.h]; build.ghost.x = tx - Math.floor(w / 2); build.ghost.y = ty - Math.floor(h / 2); refreshBuildBar(); snd('click'); return; }
    const m = hitMachine(wx, wy); if (m) { openBuildMachine(m.id); return; }
    const b = BAYS.find(b => inR(b.r, tx, ty) && !S.bays[b.id].open); if (b) { openBay(b.id); return; }
    return;
  }
  const [ix, iy] = s2i(sx, sy), [fx, fy] = iso2tile(ix, iy), tx = Math.floor(fx), ty = Math.floor(fy);
  const who = npcHit(ix, iy); if (who) { npcTap(who); return; }
  const m = hitMachineIso(ix, iy);
  if (m) { selected = m.id; openMachine(m.id); snd('click'); return; }
  if (inR(REC, tx, ty) || (tx < 0 && ty >= REC.y && ty < REC.y + REC.h)) { openInfo('Réception', 'Les trains arrivent ici par camion. Ils attendent un bâti de démontage libre, puis partent sous le pont roulant.'); return; }
  if (inR(EXP, tx, ty)) { openExp(); return; }
  const b = BAYS.find(b => inR(b.r, tx, ty) && !S.bays[b.id].open); if (b) { openBay(b.id); return; }
  selected = null; closeSheet();
}

// =====================================================================
// 6. INTERFACE
// =====================================================================
const $ = id => document.getElementById(id);
const nf1 = new Intl.NumberFormat('fr-FR', {maximumFractionDigits: 1}), nf2 = new Intl.NumberFormat('fr-FR', {maximumFractionDigits: 2});
function fmt(v) { return Math.abs(v) >= 1000 ? nf2.format(v / 1000) + ' M€' : (Math.abs(v) >= 100 ? Math.round(v) + ' k€' : nf1.format(v) + ' k€'); }
const dd = d => { d = Math.ceil(d); return d <= 0 ? 'aujourd’hui' : `${d} j`; };
const stockTxt = () => PK.filter(k => S.stock[k]).map(k => `${S.stock[k]} ${PROGS[k].name.toLowerCase()}`).join(', ') || 'vide';
function set(id, t) { const e = $(id); if (e && e.textContent !== t) e.textContent = t; }
function toast(msg, kind, ref) { if (QUIET) return; try { if (S && S.log) { S.log.unshift({d: S.day, t: msg, k: kind || '', ref: ref || null}); if (S.log.length > 80) S.log.length = 80; S.unread = (S.unread || 0) + 1; } } catch (e) {} const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = msg + (ref ? '  ▸ rapport' : ''); if (ref) { t.classList.add('lnk'); t.onclick = () => openReportH(ref); } const b = $('toasts'); b.appendChild(t); while (b.children.length > 2) b.firstChild.remove(); setTimeout(() => t.remove(), 3200); }

let resetArmedAt = 0;
let tab = 'usine', panelSig = '', sheetKind = null, sheetSig = '';
function setTab(t) {
  tab = t; ['usine', 'produits', 'contrats', 'menu'].forEach(k => $('nav-' + k).classList.toggle('on', k === t));
  if (t === 'usine') { $('panel').classList.add('hidden'); }
  else { closeSheet(); $('panel').classList.remove('hidden'); $('panel-title').textContent = {produits: 'Programmes et agréments', contrats: 'Contrats', menu: 'Menu'}[t]; panelSig = ''; renderPanel(); $('panel-body').scrollTop = 0; }
  emit('tab', t); renderTuto();
}

// ---------- Contrats ----------
function orderCard(o) {
  const c = CLIENTS[o.client], p = PROGS[o.prog];
  const tag = o.type === 'prestige' ? '<span class="tag t-pre">★ Prestige</span>' : (p.mil ? '<span class="tag t-mil">Militaire</span>' : '<span class="tag t-civ">Civil</span>');
  let body = '';
  if (o.status === 'carnet') {
    const v = verdict(estLead(o.prog, o.qty, loadInfo(false)), o.tat);
    body = `<div class="row sb sm" style="margin-top:6px"><span class="mut">À lancer avant</span><b data-until="${o.launchBy}" class="wc"></b></div>
      <div class="xs ${v.cls}" style="margin-top:4px;font-weight:700">Si lancée maintenant : ${v.txt}</div>
      <div class="btns"><button class="btn" data-a="launch" data-id="${o.id}">Lancer en production</button></div>`;
  } else {
    const inShop = S.jobs.filter(j => j.oid === o.id);
    const st = inShop.map(j => j.state === 'decide' ? 'décision' : (j.state === 'wait' ? 'attente pièce' : (j.missing ? 'poste manquant' : OPN[j.ops[0]] || ''))).join(', ');
    body = `<div class="row sb sm" style="margin-top:6px"><span>Livrés <b>${o.delivered}/${o.qty}</b></span><b data-until="${o.deadline}" data-late="1"></b></div>
      <div class="bar g"><i style="width:${o.delivered / o.qty * 100}%"></i></div><div class="xs mut">${st ? 'En atelier : ' + st : ''}</div>`;
  }
  return `<div class="card"><i class="bar-l" style="background:${c.col}"></i><div class="row sb"><h3>${c.name}</h3>${tag}</div>
    <div class="sm mut" style="margin-top:3px">${p.name} · ${o.qty} train${o.qty > 1 ? 's' : ''} · gain ${fmt(gainOf(o))}/train · TAT ${o.tat} j</div>${body}</div>`;
}
function offerCard(o) {
  const c = CLIENTS[o.client], p = PROGS[o.prog];
  const tag = o.type === 'aog' ? '<span class="tag t-aog">Urgence AOG</span>' : (o.type === 'prestige' ? '<span class="tag t-pre">★ Prestige</span>' : (p.mil ? '<span class="tag t-mil">Militaire</span>' : '<span class="tag t-civ">Civil</span>'));
  const aog = o.type === 'aog', noStock = aog && !(S.stock[o.prog] > 0);
  return `<div class="card"><i class="bar-l" style="background:${c.col}"></i><div class="row sb"><h3>${c.name}</h3>${tag}</div>
    <div class="kv" style="margin-top:8px"><span>Programme</span><b>${p.name}</b><span>Quantité</span><b>${o.qty}</b>
    <span>${aog ? 'Prime d’échange' : 'Gain net par train'}</span><b>${fmt(aog ? o.price * .6 : gainOf(o))}</b>${aog ? '' : `<span>TAT</span><b>${o.tat} j</b><span>Pénalité si retard</span><b>−${fmt(o.price * .25)} par train</b>`}
    <span>Réputation client</span><b>${Math.round(S.rep[o.client])}</b><span>Expire dans</span><b data-until="${o.expires}"></b></div>
    ${aog ? '' : (() => { const v = verdict(estLead(o.prog, o.qty, loadInfo(true)), o.tat); return `<div class="sm ${v.cls}" style="margin-top:8px;font-weight:700">${v.k === 'ok' ? '✅' : (v.k === 'w' ? '🟠' : '⛔')} Délai estimé ${v.txt}</div>`; })()}
    ${aog ? `<div class="xs ${noStock ? 'bad' : 'mut'}" style="margin-top:6px">${noStock ? 'Aucun train d’échange de ce programme en stock.' : 'Un train du stock part tout de suite ; le train endommagé arrive pour révision et rejoindra le stock.'}</div>` : ''}
    ${aog ? `<div class="btns"><button class="btn alt" style="flex:.6" data-a="refuse" data-id="${o.id}">Refuser (−3)</button><button class="btn" data-a="accept" data-id="${o.id}" ${noStock ? 'disabled' : ''}>Expédier l’échange</button></div>` : (() => {
      const est = estLead(o.prog, o.qty, loadInfo(true));
      return `<div class="xs mut" style="margin-top:8px">Choisis le délai promis au client :</div><div class="prom">${['tight', 'std', 'comfort'].map(k => { const pr = promiseOf(o, k), v = verdict(est, pr.tat);
        return `<button data-a="acceptp" data-id="${o.id}" data-p="${k}"><b>${PROMISE[k].k}</b><span>${pr.tat} j · ${fmt(Math.round(pr.price * o.margin * 10) / 10)}</span><span class="${v.cls}">${v.k === 'ok' ? '✅ tenable' : (v.k === 'w' ? '🟠 juste' : '⛔ retard')}</span><span class="xs mut">${k === 'tight' ? 'pénalité ×2' : (k === 'comfort' ? 'sans pénalité' : 'pénalité normale')}</span></button>`; }).join('')}</div>
      <div class="btns"><button class="btn alt" data-a="refuse" data-id="${o.id}">Refuser (−3)</button></div>`; })()}</div>`;
}
let ctab = 'cmd';
function panelContrats() {
  const L = loadInfo(false), bn = bottleneck(L);
  const tabs = `<div class="seg" style="margin-bottom:10px"><button data-a="ctab" data-id="cmd" class="${ctab === 'cmd' ? 'on' : ''}" style="flex:1">Commandes</button><button data-a="ctab" data-id="liv" class="${ctab === 'liv' ? 'on' : ''}" style="flex:1">Livrés et rapports (${S.history.length})</button></div>`;
  if (ctab === 'liv') return tabs + (S.history.length ? S.history.map(h => `<div class="card"><i class="bar-l" style="background:${h.client ? CLIENTS[h.client].col : '#8ea2c4'}"></i><div class="row sb"><b>${h.client ? CLIENTS[h.client].name : 'Stock'}</b><span class="tag ${h.late ? 't-aog' : 't-ok'}">${h.late ? 'Retard' : 'À l’heure'}</span></div><div class="xs mut">${PROGS[h.prog].name} · livré J${Math.floor(h.done) + 1} · TAT ${nf1.format(h.done - h.created)} / ${h.tat} j · +${fmt(h.pay)}</div><div class="btns"><button class="btn alt" data-a="report" data-id="${h.id}">Voir le rapport de révision</button></div></div>`).join('') : '<div class="card sm mut">Aucun train livré pour l’instant. Chaque livraison ajoute ici son rapport de révision.</div>');
  let h = tabs + `<div class="card" data-a="load" style="cursor:pointer"><div class="row sb"><h3>Charge de l’atelier</h3><span class="tag ${bn.w < 4 ? 't-ok' : (bn.w < 8 ? 't-w' : 't-aog')}">${bn.w < 4 ? 'Disponible' : (bn.w < 8 ? 'Chargé' : 'Saturé')}</span></div>
    <div class="sm" style="margin-top:4px">Goulot : <b>${bn.t ? MT[bn.t].short : '–'}</b> · ${nf1.format(bn.w)} jour(s) de travail en attente · chariots ${S.lifts.filter(l => l.st === 'pick' || l.st === 'carry').length}/${S.lifts.length} occupés</div>
    <div class="xs mut" style="margin-top:6px">Règle d’or : accepte une commande si son délai estimé reste sous son TAT. Inutile d’accepter jusqu’à saturation : un retard coûte 25 % du prix et de la réputation. Touche pour le détail ▸</div></div>`;
  if (S.decisions.length) {
    h += '<h4>Décisions en attente</h4>' + S.decisions.map(id => { const j = J(id); if (!j) return ''; return `<div class="card sel"><div class="row sb"><h3>Fissure détectée</h3><span class="tag t-aog">Contrôle</span></div><div class="sm mut">${j.client ? CLIENTS[j.client].name + ' · ' : ''}${PROGS[j.prog].name}</div><div class="btns"><button class="btn" data-a="opendec" data-id="${id}">Décider</button></div></div>`; }).join('');
  }
  const carnet = S.orders.filter(o => o.status === 'carnet'), enc = S.orders.filter(o => o.status === 'encours');
  const histH = S.history.length ? `<h4>Livrés récemment (${S.history.length})</h4>` + S.history.slice(0, 8).map(h => `<div class="card"><i class="bar-l" style="background:${h.client ? CLIENTS[h.client].col : '#8ea2c4'}"></i><div class="row sb"><b>${h.client ? CLIENTS[h.client].name : 'Stock'}</b><span class="tag ${h.late ? 't-aog' : 't-ok'}">${h.late ? 'Retard' : 'À l’heure'}</span></div><div class="xs mut">${PROGS[h.prog].name} · livré J${Math.floor(h.done) + 1} · TAT ${nf1.format(h.done - h.created)} / ${h.tat} j · +${fmt(h.pay)}</div><div class="btns"><button class="btn alt" data-a="report" data-id="${h.id}">Voir le rapport de révision</button></div></div>`).join('') : '';
  h += `<h4>Carnet : à lancer (${carnet.length})</h4>` + (carnet.map(orderCard).join('') || '<div class="card sm mut">Aucune commande à lancer.</div>');
  h += `<h4>En cours (${enc.length})</h4>` + (enc.map(orderCard).join('') || '<div class="card sm mut">Aucune commande en atelier.</div>');
  h += `<h4>Appels d’offres (${S.offers.length}/4)</h4>` + (S.offers.map(offerCard).join('') || '<div class="card sm mut">De nouveaux appels d’offres arrivent régulièrement.</div>');
  h += '<h4>Stock d’échange</h4><div class="card">' + PK.filter(k => S.unlocked[k]).map(k => { const c = Math.round(PROGS[k].price * .8); return `<div class="row sb" style="margin:5px 0"><div><b class="sm">${PROGS[k].name}</b><div class="xs mut">${S.stock[k] || 0} en stock</div></div><button class="btn alt" style="flex:none;min-height:34px;padding:6px 10px" data-a="buystock" data-id="${k}" data-cost="${c}">Acheter · ${fmt(c)}</button></div>`; }).join('') + '</div>';
  h += '<h4>Réputation par compagnie</h4><div class="card">' + CK.map(k => `<div class="row sb sm" style="margin:4px 0"><span style="color:${CLIENTS[k].col}">${CLIENTS[k].name}</span><span style="flex:1;margin:0 10px" class="bar ${S.rep[k] < 40 ? 'r' : (S.rep[k] < 60 ? 'y' : 'g')}"><i style="width:${S.rep[k]}%"></i></span><b>${Math.round(S.rep[k])}</b></div>`).join('') + '<div class="xs mut" style="margin-top:6px">La réputation fait varier les prix proposés par chaque client (±20 %).</div></div>';
  h += histH;
  return h;
}
// ---------- Produits ----------
function panelProduits() {
  let h = '<div class="card sm">À taille égale, le militaire est plus exigeant mais plus rentable. Chaque programme se débloque par un audit d’agrément.</div>';
  for (const k of PK) {
    const p = PROGS[k], st = reqStatus(k), aud = S.audits[k];
    const tag = S.unlocked[k] ? '<span class="tag t-ok">Agréé</span>' : (aud ? '<span class="tag t-w">Audit en cours</span>' : '<span class="tag" style="background:#1b2338;color:#8ea2c4">Verrouillé</span>');
    h += `<div class="card ${S.unlocked[k] ? '' : ''}"><div class="row sb"><h3>${p.name}</h3>${tag}</div>
      <div class="sm mut" style="margin-top:3px">Taille ${p.size} · ${p.mil ? 'État (FRA 145)' : 'Civil (EASA Part-145)'} · marge ${Math.round(p.margin * 100)} % · gain ~${fmt(p.price * p.margin)}/train</div>`;
    if (!S.unlocked[k] && st) {
      h += '<ul class="chk">' + st.items.map(i => `<li><span>${i.ok ? '✅' : '❌'} ${i.t}</span><b class="${i.ok ? 'ok' : 'bad'}">${i.v}</b></li>`).join('') + '</ul>';
      if (aud) h += `<div class="bar y"><i style="width:${Math.min(100, (1 - (aud - S.day) / p.req.days) * 100)}%"></i></div><div class="xs mut">Fin de l’audit dans <b data-until="${aud}"></b></div>`;
      else h += `<div class="btns"><button class="btn" data-a="audit" data-id="${k}" data-cost="${p.req.cost}" ${st.ok ? '' : 'disabled data-locked="1"'}>Lancer l’audit · ${fmt(p.req.cost)} · ${p.req.days} j</button></div>`;
    }
    h += '</div>';
  }
  return h;
}
// ---------- Menu ----------
function panelMenu() {
  const st = S.stats;
  return `<h4>Partie</h4><div class="card"><div class="kv"><span>Jour</span><b>${Math.floor(S.day) + 1}</b><span>Trains livrés</span><b>${st.delivered}</b><span>Dont en retard</span><b>${st.late}</b><span>Chiffre d’affaires</span><b>${fmt(st.revenue)}</b><span>Machines</span><b>${S.machines.length}</b><span>Programmes agréés</span><b>${PK.filter(k => S.unlocked[k]).length}/8</b></div></div>
  <h4>Mode de jeu</h4><div class="modes"><div class="mode on"><b style="color:#1f62b5">Arcade</b><div class="xs mut">Le train circule entier</div></div><div class="mode off"><b style="color:#f3b23f">Réaliste</b><div class="xs mut">Flux éclaté + kitting · bientôt</div></div></div>
  <h4>Réglages</h4><div class="card"><div class="row sb"><span>Effets sonores</span><input type="checkbox" class="tog" data-a="sound" ${S.sound ? 'checked' : ''}></div>
  <div class="row sb" style="margin-top:10px"><span>Menus</span></div>${THEMES()}
  <div class="row sb" style="margin-top:10px"><span>Pause à la livraison</span><div class="seg"><button data-a="pausemode" data-id="auto" class="${(S.opts.pause || 'auto') === 'auto' ? 'on' : ''}">Auto</button><button data-a="pausemode" data-id="always" class="${S.opts.pause === 'always' ? 'on' : ''}">Toujours</button><button data-a="pausemode" data-id="never" class="${S.opts.pause === 'never' ? 'on' : ''}">Jamais</button></div></div>
  <div class="xs mut" style="margin-top:4px">Auto : les 5 premières livraisons, AOG et Prestige. Sinon une notification, à relire dans le journal 🔔.</div>
  <div class="row sb" style="margin-top:10px"><span>Aléas (pannes, retards…)</span><div class="seg"><button data-a="events" data-id="on" class="${S.opts.events !== false ? 'on' : ''}">Activés</button><button data-a="events" data-id="off" class="${S.opts.events === false ? 'on' : ''}">Désactivés</button></div></div>
  <div class="row sb" style="margin-top:10px"><span>En mon absence</span><div class="seg"><button data-a="away" data-id="pause" class="${S.opts.away !== 'run' ? 'on' : ''}">Pause</button><button data-a="away" data-id="run" class="${S.opts.away === 'run' ? 'on' : ''}">L’atelier tourne</button></div></div>
  <div class="xs mut" style="margin-top:6px">Pause : la partie s’arrête dès que tu quittes le jeu. L’atelier tourne : la production continue jusqu’à 2 h, sauf si tu as mis le jeu en pause.</div>
  <div class="btns"><button class="btn alt" data-a="retuto">Revoir le tutoriel</button></div></div>
  <h4>Sauvegarde</h4><div class="card"><div class="xs mut">Sauvegarde automatique sur l’appareil. Sur iPhone, exporte régulièrement ta partie.</div>
  <textarea id="io" placeholder="Code de sauvegarde"></textarea><div class="btns"><button class="btn alt" data-a="export">Exporter</button><button class="btn alt" data-a="import">Importer</button></div>
  <div class="btns"><button class="btn danger" data-a="reset">${Date.now() - resetArmedAt < 4000 ? 'Appuie encore pour confirmer' : 'Recommencer une partie'}</button></div></div>
  <h4>Installer</h4><div class="card sm mut">Android : menu ⋮ → « Installer l’application ». iPhone : Partager → « Sur l’écran d’accueil ».</div>
  <h4>À propos</h4><div class="card sm mut">GearLine MRO · V2 (étape 1, mode Arcade). Univers, compagnies et personnages fictifs. Procédés simplifiés.</div>`;
}
function sigPanel() {
  if (tab === 'contrats') return 'c' + ctab + S.history.length + '|' + S.orders.map(o => o.id + o.status + o.delivered).join() + '|' + S.offers.map(o => o.id).join() + '|' + S.decisions.join() + '|' + PK.map(k => (S.stock[k] || 0) + (S.unlocked[k] ? 'u' : '')).join() + '|' + S.jobs.map(j => j.oid + j.state + (j.ops[0] || '') + (j.missing || '')).join() + '|' + CK.map(k => Math.round(S.rep[k])).join() + '|' + Math.round(bottleneck(loadInfo(false)).w * 2);
  if (tab === 'produits') return 'p' + PK.map(k => (S.unlocked[k] ? 1 : 0) + (S.audits[k] ? 'a' + Math.floor(S.day) : '') + JSON.stringify(reqStatus(k)?.items.map(i => i.ok))).join();
  if (tab === 'menu') return 'm' + S.sound + S.stats.delivered;
  return '';
}
function renderPanel() {
  if (tab === 'usine') return;
  const s = sigPanel();
  if (s !== panelSig) { panelSig = s; const b = $('panel-body'), top = b.scrollTop; b.innerHTML = {contrats: panelContrats, produits: panelProduits, menu: panelMenu}[tab](); b.scrollTop = top; }
  liveUpdate($('panel-body'));
}
function liveUpdate(root) {
  root.querySelectorAll('[data-cost]').forEach(b => { if (!b.dataset.locked) b.disabled = S.money < +b.dataset.cost; });
  root.querySelectorAll('[data-until]').forEach(e => { const r = +e.dataset.until - S.day; const t = e.dataset.late && r < 0 ? `en retard de ${Math.ceil(-r)} j` : (e.dataset.late ? `échéance dans ${dd(r)}` : dd(r)); if (e.textContent !== t) e.textContent = t; if (e.dataset.late) e.className = r < 0 ? 'bad' : (r < 3 ? 'wc' : 'mut'); });
  updSteps(root);
  root.querySelectorAll('[data-prog]').forEach(e => { const m = M(+e.dataset.prog); e.style.width = (m && m.job ? Math.min(100, m.prog / m.need * 100) : 0) + '%'; });
}

// ---------- Fiches du bas ----------
function sheetDrag() {   // poignée : glisser vers le bas pour fermer la fiche (comme les menus des smartphones)
  const sh = $('sheet'); let y0 = null, dy = 0;
  sh.addEventListener('pointerdown', e => { const r = sh.getBoundingClientRect(); if (e.clientY - r.top > 34 || sh.scrollTop > 0) return; y0 = e.clientY; dy = 0; sh.style.transition = 'none'; sh.setPointerCapture(e.pointerId); });
  sh.addEventListener('pointermove', e => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); sh.style.transform = `translateY(${dy}px)`; });
  const end = () => { if (y0 === null) return; y0 = null; sh.style.transition = 'transform .2s'; if (dy > 90) { sh.style.transform = 'translateY(110%)'; setTimeout(() => { sh.style.transform = ''; sh.style.transition = ''; ACT.closesheet(); }, 180); } else sh.style.transform = ''; };
  sh.addEventListener('pointerup', end); sh.addEventListener('pointercancel', end);
}
function openSheet(kind, html) { sheetKind = kind; const s = $('sheet'); s.innerHTML = '<div class="grab"></div>' + html; s.classList.remove('hidden'); if (S) renderTuto(); }
function closeSheet() { if (sheetKind && sheetKind.startsWith('machine:')) zoomBack(); $('sheet').classList.add('hidden'); sheetKind = null; sheetSig = ''; if (S) renderTuto(); }
function openInfo(title, text) { openSheet('info', `<h3 style="margin-bottom:6px">${title}</h3><p class="sm" style="line-height:1.5;margin:0">${text}</p><div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`); }
const SUB = {
  dem: [['Mise sur bâti', .2], ['Démontage', .6], ['Rangement des pièces', .2]], bain: [['Lavage', .5], ['Rinçage', .25], ['Séchage', .25]],
  cnd: [['Ressuage', .35], ['Révélation', .25], ['Lecture et rapport', .4]], chrome: [['Préparation', .2], ['Dépôt de chrome', .65], ['Rinçage', .15]],
  four: [['Montée en température', .25], ['Palier', .55], ['Refroidissement', .2]], usi: [['Bridage', .15], ['Usinage', .7], ['Contrôle des cotes', .15]],
  fin: [['Masquage', .3], ['Peinture', .45], ['Séchage', .25]], rem: [['Préparation du kit', .2], ['Remontage', .6], ['Serrages au couple', .2]],
  ess: [['Mise en place', .2], ['Essais fonctionnels', .6], ['PV d’essai', .2]],
};
function stepsHtml(m) {
  return `<div class="steps" data-steps="${m.id}">${SUB[m.t].map(([n, f], i) => `<div class="st" style="flex:${f}"><div class="sbar"><i></i></div><span>${i + 1}. ${n}</span></div>`).join('')}</div><div class="xs mut" data-stepnow="${m.id}" style="margin-top:4px"></div>`;
}
function updSteps(root) {
  root.querySelectorAll('[data-steps]').forEach(e => {
    const m = M(+e.dataset.steps); if (!m) return; const p = m.job ? Math.min(1, m.prog / m.need) : 0; let acc = 0, cur = -1;
    [...e.children].forEach((c, i) => { const f = SUB[m.t][i][1], v = Math.max(0, Math.min(1, (p - acc) / f)); c.querySelector('i').style.width = v * 100 + '%'; c.classList.toggle('now', !!m.job && v > 0 && v < 1); if (m.job && v > 0 && v < 1) cur = i; acc += f; });
    const t = root.querySelector(`[data-stepnow="${m.id}"]`); if (t) t.textContent = m.job ? `${cur >= 0 ? SUB[m.t][cur][0] : 'Terminé'} · reste ${dd(Math.max(0, (m.need - m.prog)))}` : 'En attente du prochain train';
  });
}
function machineHtml(id) {
  const m = M(id); if (!m) return '';
  const d = MT[m.t], j = m.job ? J(m.job) : null, uc = upCost(m);
  const queue = m.q.map(J).filter(Boolean);
  return `<div class="row sb"><h3>${d.name}</h3><span class="tag ${m.q.length >= 4 ? 't-aog' : (m.q.length >= 2 ? 't-w' : 't-ok')}">${m.q.length >= 4 ? 'Goulot' : (m.q.length >= 2 ? 'Chargé' : 'Fluide')}</span></div>
    <div class="sm mut" style="margin-top:3px">${OPN[d.op]} · niveau ${m.lvl}/3 · cadence ×${nf1.format(1 + .3 * (m.lvl - 1))} · se pose ${ZNAME[d.z[0]]}</div>
    <div class="sm" style="margin-top:10px">${j ? `En cours : <b>${j.client ? CLIENTS[j.client].name : 'Stock d’échange'}</b> · ${PROGS[j.prog].name}` : 'Libre'}</div>
    ${stepsHtml(m)}
    <div class="kv" style="margin-top:6px"><span>File d’attente</span><b>${m.q.length} train${m.q.length > 1 ? 's' : ''} · ${nf1.format(m.q.reduce((a, id) => a + (J(id) ? needOf(J(id), m.t, m) : 0), 0))} j de travail</b><span>Taux d’occupation</span><b>${Math.round(m.util * 100)} %</b></div>
    ${queue.length ? `<div class="xs mut" style="margin-top:6px">En attente : ${queue.slice(0, 4).map(q => q.client ? CLIENTS[q.client].name : 'stock').join(', ')}${queue.length > 4 ? '…' : ''}</div>` : ''}
    ${m.lock ? `<div class="card" style="margin-top:8px;border-color:var(--bad)"><b>🔒 Poste consigné</b><div class="xs mut">${machineBusy(m) ? `Il ne reçoit plus de trains et termine sa file (${(m.job ? 1 : 0) + m.q.length} restant${(m.job ? 1 : 0) + m.q.length > 1 ? 's' : ''}).` : 'Prêt pour intervention : tu peux le déplacer ou le vendre en mode construction.'}</div></div>` : ''}
    <div class="btns">${m.lvl < 3 ? `<button class="btn" data-a="upgrade" data-id="${m.id}" data-cost="${uc}">Améliorer · ${fmt(uc)}</button>` : '<button class="btn" disabled>Niveau max</button>'}<button class="btn ${m.lock ? '' : 'danger'}" data-a="lock" data-id="${m.id}">${m.lock ? 'Lever la consignation' : '🔒 Consigner'}</button></div>
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`;
}
function openLoad() {
  const L = loadInfo(false), bn = bottleneck(L), mx = Math.max(6, ...Object.values(L).map(x => x.work));
  const busy = S.lifts.filter(l => l.st === 'pick' || l.st === 'carry').length, waitL = S.jobs.filter(j => j.waitLift).length;
  openSheet('load', `<div class="row sb"><h3>Charge des postes</h3><span class="xs mut">jours de travail en attente</span></div>
    ${MT_ORDER.map(t => { const x = L[t]; if (!x) return `<div class="lbar"><span>${MT[t].short}</span><span class="xs bad">aucun poste</span><span></span></div>`;
      const c = x.work < 3 ? 'g' : (x.work < 7 ? 'y' : 'r'); return `<div class="lbar"><span>${t === bn.t ? '<b>' + MT[t].short + '</b>' : MT[t].short} <span class="xs mut">×${x.n}</span></span><span class="bar ${c}"><i style="width:${Math.min(100, x.work / mx * 100)}%"></i></span><b class="${c === 'r' ? 'bad' : (c === 'y' ? 'wc' : 'ok')}">${nf1.format(x.work)} j</b></div>`; }).join('')}
    <div class="lbar"><span>Chariots <span class="xs mut">×${S.lifts.length}</span></span><span class="bar ${waitL >= 3 ? 'r' : (busy >= S.lifts.length ? 'y' : 'g')}"><i style="width:${busy / Math.max(1, S.lifts.length) * 100}%"></i></span><b>${busy}/${S.lifts.length}</b></div>
    <div class="card" style="margin-top:10px"><div class="row" style="gap:10px">${AVATAR(18)}<div class="sm">${bn.w >= 7 ? `<b>${MT[bn.t].short}</b> sature : ajoute une machine de ce type, améliore-la, ou attends avant de lancer d’autres commandes.` : (waitL >= 3 ? 'Des trains attendent un chariot : achète un chariot élévateur dans Construire.' : 'L’atelier respire. Tu peux accepter des commandes tant que leur délai estimé reste sous le TAT.')}</div></div></div>
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`);
}
function openExp() {
  const lib = S.jobs.filter(j => j.state === 'lib'), coming = S.jobs.filter(j => j.ops[0] === 'lib' && j.state !== 'lib'), stockN = PK.reduce((a, k) => a + (S.stock[k] || 0), 0);
  const row = j => `<div class="row sb" style="margin:6px 0"><div><b class="sm">${j.client ? CLIENTS[j.client].name : 'Stock d’échange'}</b><div class="xs mut">${PROGS[j.prog].name}${j.oid ? ' · échéance J' + Math.ceil((S.orders.find(o => o.id === j.oid) || {}).deadline || 0) : ''}</div></div><span class="xs" style="font-weight:700;color:#1e9e6a">${j.state === 'lib' ? 'Form 1 · ' + dd(Math.max(0, j.waitUntil - S.day)) : 'aux essais'}</span></div>`;
  openSheet('exp', `<div class="row sb"><h3>Expédition · Form 1</h3><span class="tag t-ok">${lib.length} en libération</span></div>
    <p class="sm mut" style="margin:6px 0 4px">Dernière étape : le personnel habilité établit le Form 1, puis le camion part chez le client.</p>
    <h4>En libération</h4>${lib.length ? lib.map(row).join('') : '<div class="xs mut">Aucun train pour l’instant</div>'}
    <h4>Arrivent bientôt</h4>${coming.length ? coming.map(row).join('') : '<div class="xs mut">Aucun train aux essais</div>'}
    <h4>Livrés</h4><div class="kv"><span>Total</span><b>${S.stats.delivered} trains</b><span>À l’heure</span><b>${S.stats.delivered ? Math.round((S.stats.delivered - S.stats.late) / S.stats.delivered * 100) : 0} %</b></div>
    <div class="card" style="margin-top:10px"><div class="row sb"><b>Stock d’échange (rotables)</b><span class="tag t-civ">${stockN} trains</span></div><div class="btns"><button class="btn alt" data-a="stock">Voir et racheter</button></div></div>
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`);
  liveUpdate($('sheet'));
}
function openStock() {
  openSheet('stock', `<div class="row sb"><h3>Stock d’échange · rotables</h3><span class="tag t-civ">${PK.reduce((a, k) => a + (S.stock[k] || 0), 0)} trains</span></div>
    <p class="sm mut" style="margin:6px 0 4px">Des trains déjà révisés, prêts à partir. Ils servent aux <b>urgences AOG</b> (prime immédiate) et aux <b>échanges standard</b> quand une pièce est rebutée. Après révision, le train échangé revient dans le stock.</p>
    ${PK.filter(k => S.unlocked[k]).map(k => { const c = Math.round(PROGS[k].price * .8); return `<div class="row sb" style="margin:8px 0"><div><b class="sm">${PROGS[k].name}</b><div class="xs mut">${S.stock[k] || 0} en stock</div></div><button class="btn" style="flex:none;min-height:36px;padding:6px 12px" data-a="buystock" data-id="${k}" data-cost="${c}">Racheter · ${fmt(c)}</button></div>`; }).join('')}
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`);
  liveUpdate($('sheet'));
}
function openHelp() {
  openSheet('help', `<div class="row" style="gap:10px">${AVATAR(20)}<div><h3>Guide de l’atelier</h3><div class="xs mut">par Andréas, chef d’atelier</div></div></div>
    <h4>Le parcours d’un train</h4><div class="sm">Réception → démontage → nettoyage → contrôle CND → (chromage, dégazage, usinage selon les découvertes) → finition → remontage → essais → libération Form 1.</div>
    <h4>Lire la charge</h4><div class="sm">Les trains en attente s’alignent devant chaque poste. Le halo vert, orange ou rouge montre la charge. La pastille <b>Charge</b> en haut indique le goulot : touche-la pour le détail.</div>
    <h4>Choisir ses commandes</h4><div class="sm">Chaque offre affiche un <b>délai estimé</b>. Accepte si ce délai reste sous le TAT. L’ordre de lancement compte : lance d’abord ce qui est urgent ou rentable.</div>
    <h4>Rotables</h4><div class="sm">Touche <b>Rotables</b> en haut pour racheter des trains d’échange : indispensables pour les urgences AOG.</div>
    <h4>Grandir</h4><div class="sm">Construis des machines (Construire), achète des chariots, aménage les travées, puis obtiens de nouveaux agréments dans Produits.</div>
    <div class="btns"><button class="btn alt" data-a="retuto">Revoir le tutoriel</button><button class="btn" data-a="closesheet">Compris</button></div>`);
}
const WHO = {andreas: ['Andréas', 'chef d’atelier'], arnaud: ['Arnaud', 'approvisionneur'], laurent: ['Laurent', 'auditeur qualité'], mickael: ['Mickael', 'chef de projets'], pascal: ['Pascal', 'contrôleur CND']};
function whoHtml(w, r = 22) { return `${AVATAR(r, w)}<div><b class="sm">${WHO[w][0]}</b><div class="xs mut">${WHO[w][1]}</div></div>`; }
function openEvent() {
  const e = S.event; if (!e) return;
  openSheet('event', `<div class="row sb"><h3>⚠ ${e.title}</h3><span class="tag t-aog">Jeu en pause</span></div>
    <div class="row" style="gap:10px;margin-top:8px">${AVATAR(22, e.who)}<div class="sm"><b>${WHO[e.who][0]}</b> · ${e.text}</div></div>
    ${e.opts.map(o => `<div class="card"><div class="row sb"><b>${o.t}</b><span class="tag ${o.tag}">${o.cost ? fmt(o.cost) : (o.risky ? 'risqué' : 'gratuit')}</span></div><div class="xs mut">${o.s}</div>
      <div class="btns"><button class="btn ${o.cost ? '' : 'alt'}" data-a="evchoice" data-id="${o.id}" ${o.cost ? `data-cost="${o.cost}"` : ''}>Choisir</button></div></div>`).join('')}`);
  liveUpdate($('sheet'));
}
function openReport() {
  const r = S.report; if (!r) return; const pc = x => Math.round(x * 100) + ' %';
  openSheet('report', `<div class="row sb"><h3>Bilan du mois ${r.n}</h3><span class="tag ${r.ok ? 't-ok' : 't-w'}">${r.ok ? 'Objectifs atteints' : 'Objectifs manqués'}</span></div>
    <div class="row" style="gap:10px;margin-top:8px">${whoHtml('mickael')}</div>
    <div class="kv" style="margin-top:10px"><span>Livrés à l’heure</span><b style="color:${r.otd >= r.tOtd ? 'var(--ok)' : 'var(--bad)'}">${r.del - r.late} / ${r.del} · ${pc(r.otd)} (objectif ${pc(r.tOtd)})</b>
      <span>Marge du mois</span><b style="color:${r.rev >= r.target ? 'var(--ok)' : 'var(--bad)'}">${fmt(r.rev)} (objectif ${fmt(r.target)})</b><span>Goulot du mois</span><b>${r.bn ? MT[r.bn].short : '–'}</b></div>
    <div class="card" style="margin-top:10px">${r.ok ? `<b>Prime d’équipe</b><div class="xs mut">+${fmt(r.prime)} et +2 de réputation chez tous les clients</div>` : `<b>Pas de prime ce mois-ci</b><div class="xs mut">${r.del && r.otd < r.tOtd ? 'Trop de retards : −2 de réputation chez tous les clients.' : 'La marge n’a pas atteint l’objectif.'}</div>`}</div>
    <h4>Objectifs du mois ${r.n + 1}</h4><div class="sm">• ${pc(r.next.otd)} livrés à l’heure &nbsp; • marge ≥ ${fmt(r.next.rev)}</div>
    <div class="card" style="margin-top:10px;background:var(--card2)"><div class="row" style="gap:10px">${AVATAR(18, 'andreas')}<div class="sm"><i>« ${r.line} »</i></div></div></div>
    <div class="btns"><button class="btn" data-a="reportok">Continuer</button></div>`);
}
function openRetire() {
  const team = ['mickael', 'laurent', 'arnaud', 'pascal', 'christophe', 'vincent', 'vurpi', 'oliv'];
  openSheet('retire', `<div style="text-align:center"><div style="font-size:30px">🥂</div><h3>Pot de départ d’Andréas</h3><div class="xs mut">Trois mois sans accroc, tous les agréments obtenus : l’atelier est maîtrisé.</div></div>
    <div class="card" style="margin-top:10px"><div class="row" style="gap:10px">${AVATAR(26, 'andreas')}<div class="sm"><i>« Quarante ans sous les ponts roulants… Je peux partir l’esprit tranquille : tu as la main. Mon potager m’attend, mais j’ai gardé mon badge, appelle-moi si besoin ! »</i></div></div></div>
    <div class="row" style="gap:4px;justify-content:center;margin-top:8px;flex-wrap:wrap">${team.map(w => AVATAR(15, w)).join('')}</div>
    <div class="xs mut" style="text-align:center;margin-top:4px">Carte signée par toute l’équipe</div>
    <h4>Tu passes à la vitesse supérieure</h4><div class="sm">• Prime de départ : +100 k€ et +5 de réputation partout<br>• Niveau 2 « Directeur de site » : objectifs plus exigeants (92 % à l’heure), aléas plus fréquents<br>• Andréas reste joignable comme conseiller</div>
    <div class="btns"><button class="btn gold" data-a="retireok">Lever son verre à Andréas</button></div>`);
}
function analyse(h) {   // décompose le délai d'un train livré
  const sum = {proc: 0, queue: 0, carry: 0, lift: 0, piece: 0, decision: 0}, st = {};
  for (const r of h.tl) {
    if (r.op === 'piece') { sum.piece += r.e - r.r; continue; } if (r.op === 'decision') { sum.decision += r.e - r.r; continue; }
    const lw = Math.max(0, r.a - r.r), cr = Math.max(0, r.q - r.a), qw = Math.max(0, r.s - r.q), pr = Math.max(0, r.e - r.s);
    sum.lift += lw; sum.carry += cr; sum.queue += qw; sum.proc += pr; st[r.op] = (st[r.op] || 0) + qw;
  }
  const tat = h.done - h.created, longest = h.trips.slice().sort((a, b) => b.d - a.d)[0], worst = Object.entries(st).sort((a, b) => b[1] - a[1])[0];
  const recs = [];
  if (worst && worst[1] > .4 && OP2MT[worst[0]]) { const t = OP2MT[worst[0]], m = S.machines.find(x => x.t === t); recs.push({c: '#d64545', imp: worst[1], t: `Ajouter un 2e poste « ${MT[t].short} »`, d: `Plus longue attente (${dd(worst[1])}). Ou améliore-le : +30 % de cadence par niveau.`, b: fmt(buyCost(t)) }); }
  if (sum.lift > .3) recs.push({c: '#e8a317', imp: sum.lift, t: 'Acheter un chariot élévateur', d: `Le train a attendu un chariot ${dd(sum.lift)} au total.`, b: fmt(liftCost())});
  if (longest && longest.d > 25) recs.push({c: '#1f62b5', imp: longest.d / 60, t: `Rapprocher ${longest.from} et ${longest.to}`, d: `${longest.d} m pour ce trajet : consigne un poste puis déplace-le.`, b: 'Déplacer'});
  if (sum.decision > .4) recs.push({c: '#7b5cd6', imp: sum.decision, t: 'Décider plus vite au contrôle', d: `Le train a attendu ta décision ${dd(sum.decision)}.`, b: '—'});
  if (sum.piece > .5) recs.push({c: '#1e9e6a', imp: sum.piece * .7, t: 'Garder des rotables en stock', d: `${dd(sum.piece)} d’attente de pièce : l’échange standard l’aurait évité.`, b: 'Stock'});
  recs.sort((a, b) => b.imp - a.imp);
  return {sum, tat, longest, worst, recs: recs.slice(0, 3)};
}
function openReportH(hid) {
  const h = S.history.find(x => x.id === +hid); if (!h) return;
  const A = analyse(h), s = A.sum, parts = [['Réalisation', s.proc, '#1e9e6a'], ['Attente poste', s.queue, '#e8a317'], ['Transport', s.carry + s.lift, '#1f62b5'], ['Attente pièce / décision', s.piece + s.decision, '#8b5cd6']], tot = Math.max(.01, parts.reduce((a, p) => a + p[1], 0));
  const span = Math.max(.5, h.done - h.created), X = d => ((d - h.created) / span * 100).toFixed(2) + '%', W = (a, b) => Math.max(.6, (b - a) / span * 100).toFixed(2) + '%';
  const rows = h.tl.map(r => {
    const nm = r.op === 'piece' ? 'Attente pièce' : (r.op === 'decision' ? 'Décision CND' : OPN[r.op]), hot = A.worst && r.op === A.worst[0] && A.worst[1] > .4;
    const bars = (r.op === 'piece' || r.op === 'decision') ? `<i style="left:${X(r.r)};width:${W(r.r, r.e)};background:#8b5cd6"></i>`
      : `<i style="left:${X(r.r)};width:${W(r.r, r.a)};background:#7fb0e6"></i><i style="left:${X(r.a)};width:${W(r.a, r.q)};background:#1f62b5"></i><i style="left:${X(r.q)};width:${W(r.q, r.s)};background:#e8a317"></i><i style="left:${X(r.s)};width:${W(r.s, r.e)};background:#1e9e6a"></i>`;
    return `<div class="gr"><span class="${hot ? 'bad' : ''}" style="${hot ? 'font-weight:800' : ''}">${nm}</span><div class="gb">${bars}</div></div>`; }).join('');
  const late = h.done - h.deadline;
  openSheet('rep', `<div class="row sb"><h3>Rapport de révision</h3><span class="tag ${h.late ? 't-aog' : 't-ok'}">${h.late ? 'En retard' : 'À l’heure'}</span></div>
    <div class="xs mut">WO-${h.wo} · ${h.client ? CLIENTS[h.client].name : 'Stock'} · ${PROGS[h.prog].name}</div>
    <div class="card" style="margin-top:8px"><div class="xs mut">Délai total (TAT)</div><div class="row sb" style="align-items:baseline"><b style="font-size:24px">${nf1.format(A.tat)} j</b><span class="sm ${h.late ? 'bad' : 'ok'}" style="font-weight:700">sur ${h.tat} j · ${h.late ? 'retard de ' + dd(late) : 'avance de ' + dd(-late)}</span></div>
      <div class="stack">${parts.map(p => `<i style="flex:${Math.max(.001, p[1])};background:${p[2]}"></i>`).join('')}</div>
      <div class="leg">${parts.map(p => `<span><i style="background:${p[2]}"></i>${p[0]} · <b>${nf1.format(p[1])} j</b> (${Math.round(p[1] / tot * 100)} %)</span>`).join('')}</div></div>
    <div class="card"><b>Parcours poste par poste</b><div class="gantt">${rows}</div><div class="xs mut" style="margin-top:6px">Bleu clair : attente chariot · bleu : transport · orange : attente devant le poste · vert : réalisation · violet : pièce ou décision</div></div>
    <div class="card"><b>Transport</b><div class="kv" style="margin-top:6px"><span>Trajets</span><b>${h.trips.length}</b><span>Distance</span><b>${h.dist} m</b><span>Temps roulé</span><b>${dd(s.carry)}</b><span>Attente chariot</span><b>${dd(s.lift)}</b></div>
      ${A.longest ? `<div class="xs" style="margin-top:6px;color:#1f62b5;font-weight:700">Trajet le plus long : ${A.longest.from} → ${A.longest.to} (${A.longest.d} m)</div>` : ''}</div>
    <div class="card"><div class="row" style="gap:10px">${whoHtml('mickael', 20)}</div>
      ${A.recs.length ? A.recs.map(r => `<div class="rec" style="border-left-color:${r.c}"><div class="row sb"><b class="sm">${r.t}</b><span class="tag t-civ">${r.b}</span></div><div class="xs mut">${r.d}</div></div>`).join('') : '<div class="sm" style="margin-top:6px">Rien à redire : parcours fluide. Continue comme ça !</div>'}</div>
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`);
}
function openDeliver(hid) {   // pause festive à la livraison
  const h = S.history.find(x => x.id === +hid); if (!h) return; const A = analyse(h), late = h.done - h.deadline;
  const conf = Array.from({length: 26}, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${['#1f62b5', '#1e9e6a', '#f2c230', '#d64545', '#8b5cd6'][i % 5]};animation-delay:${(i % 7) * .12}s"></i>`).join('');
  openSheet('deliver', `<div class="confetti">${conf}</div><div style="text-align:center"><div style="font-size:28px">📦</div><h3>Train livré !</h3><div class="sm mut">${h.client ? CLIENTS[h.client].name : 'Stock'} · ${PROGS[h.prog].name} · <b style="color:var(--ok)">FORM 1 ✓</b></div></div>
    <div class="kv" style="margin-top:10px"><span>Gain net</span><b style="color:${h.pay > 0 ? 'var(--ok)' : 'var(--bad)'}">+${fmt(h.pay)}</b><span>TAT</span><b>${nf1.format(A.tat)} j / ${h.tat} j</b><span>${h.late ? 'Retard' : 'Avance'}</span><b class="${h.late ? 'bad' : 'ok'}">${dd(Math.abs(late))}</b><span>Relation client</span><b>${h.client ? Math.round(S.rep[h.client]) : '–'}/100</b></div>
    ${A.worst && A.worst[1] > .3 ? `<div class="card" style="background:#fff6e3;color:#8a5d00;margin-top:8px"><b class="sm">💡 Plus longue attente : ${OPN[A.worst[0]] || A.worst[0]} (${dd(A.worst[1])})</b><div class="xs">Détails et pistes d’amélioration dans le rapport</div></div>` : ''}
    <div class="btns"><button class="btn alt" data-a="report" data-id="${h.id}">Voir le rapport</button><button class="btn" data-a="delivok">Continuer ▸</button></div>`);
}
function onDeliver(j) {
  if (!j || !j.hist) return; const h = S.history.find(x => x.id === j.hist); if (!h) return;
  toast(`📦 Train livré · ${h.client ? CLIENTS[h.client].name : ''} · +${fmt(h.pay)}${h.late ? ' (retard)' : ''}`, h.late ? 'badt' : 'good', h.id);
  const mode = (S.opts || {}).pause || 'auto', n = S.history.length;
  if (S.event || S.report || S.retirePending) return;
  if (mode === 'always' || (mode === 'auto' && (n <= 5 || h.type === 'aog' || h.type === 'prestige'))) { S.prevSpeed = S.speed || S.prevSpeed || 1; setSpeed(0); openDeliver(h.id); }
}
function openJournal() {
  S.unread = 0;
  openSheet('journal', `<div class="row sb"><h3>Journal de l’atelier</h3><span class="xs mut">${S.log.length} notifications</span></div>
    <div class="journal">${S.log.map(e => `<div class="je ${e.k}"><span class="xs mut">J${Math.floor(e.d) + 1}</span><span class="sm">${e.t}</span>${e.ref ? `<button class="btn alt" data-a="report" data-id="${e.ref}">Rapport</button>` : ''}</div>`).join('') || '<div class="sm mut">Rien pour l’instant.</div>'}</div>
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`);
}
function openMachine(id) { openSheet('machine:' + id, machineHtml(id)); sheetSig = ''; liveUpdate($('sheet')); const m = M(id); if (m) zoomToMachine(m); }
function openDecision(jid) {
  const j = J(jid); if (!j) return;
  const p = PROGS[j.prog], cost = 3 + p.size * 5, wait = 2 + p.size * 1.5, can = (S.stock[j.prog] || 0) > 0 && j.oid;
  openSheet('decision', `<div class="row sb"><h3>Résultat du contrôle CND</h3><span class="tag t-aog">Décision</span></div>
    <div class="sm mut" style="margin-top:3px">${j.client ? CLIENTS[j.client].name + ' · ' : ''}${p.name}</div>
    <div class="row" style="gap:10px;margin-top:8px">${AVATAR(22, 'pascal')}<div class="sm"><b>Pascal</b>, contrôleur CND · « J’ai trouvé des défauts au ressuage, regarde le rapport. »</div></div>
    <ul class="chk">${j.disc.map(x => `<li><span>${x.startsWith('Fissure') ? '🔴' : '🟠'} ${x}</span></li>`).join('')}</ul>
    <div class="sm" style="margin-top:6px">La contrefiche fissurée doit être remplacée. Les autres défauts ajoutent des opérations à la gamme.</div>
    <div class="card" style="margin-top:10px"><b>Commander une pièce neuve</b><div class="xs mut">${fmt(cost)} · le train attend ${Math.ceil(j.fast ? wait / 3 : wait)} jours la pièce</div><div class="btns"><button class="btn" data-a="decide" data-id="${jid}" data-c="new">Commander la pièce</button></div></div>
    <div class="card"><b>Échange standard</b><div class="xs mut">Le client reçoit tout de suite un train du stock (marge −10 %, relation +2). Ce train-ci rejoindra le stock après révision. Stock : ${S.stock[j.prog] || 0}.</div><div class="btns"><button class="btn alt" data-a="decide" data-id="${jid}" data-c="exch" ${can ? '' : 'disabled'}>Faire un échange standard</button></div></div>
    <div class="btns"><button class="btn alt" data-a="closesheet">Décider plus tard</button></div>`);
}
function openBay(id) {
  const b = BAYS.find(x => x.id === id), st = S.bays[id];
  openSheet('bay', `<h3>Travée ${id} non aménagée</h3><p class="sm mut">Dalle, éclairage, réseaux d’air et d’électricité : une fois aménagée, la travée devient une zone libre où poser des machines.</p>
    <div class="kv"><span>Coût</span><b>${fmt(b.cost)}</b><span>Chantier</span><b>${b.days} jours</b></div>
    <div class="btns">${st.end !== null ? `<button class="btn" disabled>Chantier en cours</button>` : `<button class="btn" data-a="bay" data-id="${id}" data-cost="${b.cost}">Aménager · ${fmt(b.cost)}</button>`}<button class="btn alt" data-a="closesheet">Fermer</button></div>`);
  liveUpdate($('sheet'));
}
const machineBusy = m => !!(m.job || m.q.length || S.lifts.some(l => l.tgt && l.tgt.mid === m.id));
function openBuildMachine(id) {
  const m = M(id), busy = machineBusy(m);
  openSheet('bm', `<h3>${MT[m.t].name}</h3><p class="sm mut">${busy ? (m.lock ? `Consigné : il termine sa file (${(m.job ? 1 : 0) + m.q.length} train(s)), puis tu pourras intervenir.` : 'Machine occupée. Consigne-la : elle ne recevra plus de trains et sera libre dès sa file terminée.') : 'Déplacer coûte 10 % de son prix. La revente rapporte 50 %.'}</p>
    ${busy && !m.lock ? `<div class="btns"><button class="btn danger" data-a="lock" data-id="${id}">🔒 Consigner ce poste</button></div>` : ''}
    <div class="btns"><button class="btn" data-a="move" data-id="${id}" ${busy ? 'disabled' : ''}>Déplacer</button><button class="btn danger" data-a="sell" data-id="${id}" ${busy ? 'disabled' : ''}>Vendre · ${fmt(m.paid * .5)}</button></div>
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`);
}

// ---------- Mode construction ----------
function renderBuildCards() {
  const box = $('bb-cards'); box.innerHTML = '';
  { const b = document.createElement('button'); b.className = 'bcard'; b.dataset.a = 'buylift';
    const c = document.createElement('canvas'); c.width = 168; c.height = 92; b.appendChild(c);
    b.insertAdjacentHTML('beforeend', `<b>Chariot élévateur</b><span data-bl="1"></span>`); box.appendChild(b);
    liftCard(c); }
  for (const t of MT_ORDER) {
    const b = document.createElement('button'); b.className = 'bcard'; b.dataset.a = 'pick'; b.dataset.id = t;
    const mc = miniCanvas(t); b.appendChild(mc.c);
    b.insertAdjacentHTML('beforeend', `<b>${MT[t].name}</b><span data-bc="${t}"></span>`);
    box.appendChild(b); mc.draw();
  }
  refreshBuildBar();
}
function aisleState() {   // grille provisoire, coût et postes coupés du réseau
  const ap = build.ap; let g = S.aisle || defaultAisles(); const arr = g.split('');
  for (const k of ap.add) { const [x, y] = k.split(',').map(Number); arr[y * MAP_W + x] = '1'; }
  for (const k of ap.del) { const [x, y] = k.split(',').map(Number); arr[y * MAP_W + x] = '0'; }
  g = arr.join(''); ap.g = g; ap.cost = Math.ceil(ap.add.size * .5);
  ap.cut = S.machines.filter(m => !served(m, g)).map(m => m.id);
}
function paintAisle(x, y, first) {
  if (!build.ap || x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return; const k = x + ',' + y, ap = build.ap;
  if (inR(REC, x, y) || inR(EXP, x, y) || BAYS.some(b => inR(b.r, x, y) && !S.bays[b.id].open)) return;
  if (build.tool === 'add') {
    if (ap.add.has(k) || (isAisle(x, y) && !ap.del.has(k))) return;
    if (S.machines.some(m => { const [w, h] = dims(m); return x >= m.x && x < m.x + w && y >= m.y && y < m.y + h; })) return;
    if (ap.del.has(k)) ap.del.delete(k); else ap.add.add(k);
  } else {
    if (ap.add.has(k)) ap.add.delete(k); else if (isAisle(x, y)) ap.del.add(k); else return;
  }
  aisleState(); refreshBuildBar();
}
function refreshBuildBar() {
  const mode = build.mode || 'mach';
  document.querySelectorAll('#bb-tabs button').forEach(b => b.classList.toggle('on', b.dataset.id === mode));
  $('bb-aisle').classList.toggle('hidden', mode !== 'aisle'); $('bb-cranes').classList.toggle('hidden', mode !== 'crane');
  if (mode !== 'mach') {
    $('bb-cards').classList.add('hidden'); $('bb-sel').classList.add('hidden'); $('bb-act').classList.add('hidden');
    if (mode === 'aisle') { const ap = build.ap;
      set('bb-hint', 'Glisse le doigt sur les cases · 2 doigts pour déplacer la vue');
      set('ba-info', `${build.tool === 'add' ? 'Tracer' : 'Effacer'} · ${ap.add.size} case(s) ajoutée(s), ${ap.del.size} retirée(s) · 0,5 k€ par case ajoutée`);
      set('ba-warn', ap.cut.length ? `⚠ ${ap.cut.length} poste(s) non desservi(s) : ${ap.cut.map(id => MT[M(id).t].short).join(', ')}` : '');
      $('ba-add').className = 'btn' + (build.tool === 'add' ? '' : ' alt'); $('ba-del').className = 'btn' + (build.tool === 'del' ? '' : ' alt');
      const ok = $('ba-ok'); ok.textContent = `✓ Valider · ${fmt(ap.cost)}`; ok.disabled = (!ap.add.size && !ap.del.size) || S.money < ap.cost;
    } else {
      set('bb-hint', 'Un pont roulant fait les transferts de son îlot sans chariot');
      const html = SECTORS.map(z => { const own = (S.cranes || []).includes(z.id), lock = z.bay && !S.bays[z.bay].open, c = craneCost(z);
        return `<div class="sec ${build.secHL === z.id ? 'on' : ''}" data-a="sechl" data-id="${z.id}"><b class="sm">${z.n}</b><div class="xs mut">${z.r.w} × ${z.r.h} m${own ? ' · équipé' : ''}</div>
          ${own ? `<button class="btn alt" data-a="crane" data-id="${z.id}">Retirer · +${fmt(Math.round(c * .3))}</button>` : (lock ? '<button class="btn alt" disabled>Travée à aménager</button>' : `<button class="btn" data-a="crane" data-id="${z.id}" data-cost="${c}">Installer · ${fmt(c)}</button>`)}</div>`; }).join('');
      if ($('bb-cranes').dataset.sig !== html) { $('bb-cranes').innerHTML = html; $('bb-cranes').dataset.sig = html; liveUpdate($('bb-cranes')); }
    }
    return;
  }
  $('bb-cards').classList.remove('hidden'); set('bb-hint', 'Choisis une machine puis touche la carte');
  document.querySelectorAll('[data-bl]').forEach(e => { e.textContent = `${fmt(liftCost())} · ${S.lifts.length} en service`; });
  document.querySelectorAll('[data-bc]').forEach(e => { const t = e.dataset.bc; e.textContent = fmt(buyCost(t)); e.parentElement.classList.toggle('on', !!(build.ghost && build.ghost.t === t && !build.moving)); });
  $('bb-act').classList.toggle('hidden', !build.ghost);
  const fold = !!build.ghost && !build.palette;
  $('bb-cards').classList.toggle('hidden', fold); $('bb-sel').classList.toggle('hidden', !fold);
  if (fold) { const t = build.ghost.t; set('bb-selname', build.moving ? `Déplacer : ${MT[t].name}` : MT[t].name); set('bb-selsub', `${fmt(build.moving ? Math.round(build.moving.paid * .1) : buyCost(t))} · se pose ${ZNAME[MT[t].z[0]]}`); }
  if (build.ghost) {
    const g = build.ghost, chk = canPlace(g.t, g.x, g.y, g.r, build.moving && build.moving.id);
    const cost = build.moving ? Math.round(build.moving.paid * .1) : buyCost(g.t);
    const pb = $('bb-place'); pb.textContent = chk.ok ? `✓ Poser · ${fmt(cost)}` : `✗ ${chk.why}`; pb.disabled = !chk.ok || S.money < cost;
    set('bb-hint', 'Touche la carte pour placer la machine');
  } else set('bb-hint', 'Choisis une machine puis touche la carte');
}
function enterBuild() { syncCam(true); build.on = true; selected = null; closeSheet(); setTab('usine'); $('nav').classList.add('hidden'); $('buildbar').classList.remove('hidden'); renderBuildCards(); emit('buildmode'); renderTuto(); if (!S.tuto.done && S.tuto.step === 5) tutoChromeFocus(); }
function exitBuild() { cancelGhost(); build.mode = 'mach'; build.ap = null; syncCam(false); build.on = false; $('nav').classList.remove('hidden'); $('buildbar').classList.add('hidden'); closeSheet(); renderTuto(); }
function cancelGhost() { if (build.moving) { build.moving = null; } build.ghost = null; build.palette = false; refreshBuildBar(); }
function viewCenterTile() { const [wx, wy] = s2w(innerWidth / 2, innerHeight * .42); return [Math.floor(wx / T), Math.floor(wy / T)]; }
function findSpot(t, cx, cy) {   // emplacement valide le plus proche du centre de la vue
  for (let rad = 0; rad < 40; rad++) for (let dx = -rad; dx <= rad; dx++) for (let dy = -rad; dy <= rad; dy++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
    for (const r of [0, 1]) if (canPlace(t, cx + dx, cy + dy, r).ok) return {x: cx + dx, y: cy + dy, r};
  }
  return {x: cx - 1, y: cy - 1, r: 0};
}
function pick(t) { const [cx, cy] = viewCenterTile(); const sp = findSpot(t, cx - 1, cy - 1); build.moving = null; build.palette = false; build.ghost = {t, x: sp.x, y: sp.y, r: sp.r}; closeSheet(); refreshBuildBar(); snd('click');
  const [w, h] = sp.r ? [MT[t].h, MT[t].w] : [MT[t].w, MT[t].h]; const [vx, vy] = s2w(innerWidth / 2, innerHeight * .42);
  if (Math.abs((sp.x + w / 2) * T - vx) > innerWidth / cam.z * .4 || Math.abs((sp.y + h / 2) * T - vy) > innerHeight / cam.z * .3) focusOn(sp.x, sp.y, .4); }
function placeGhost() {
  const g = build.ghost; if (!g) return;
  const chk = canPlace(g.t, g.x, g.y, g.r, build.moving && build.moving.id); if (!chk.ok) return;
  if (build.moving) {
    const m = build.moving, c = Math.round(m.paid * .1); if (S.money < c) return; S.money -= c;
    m.x = g.x; m.y = g.y; m.r = g.r; build.moving = null; build.ghost = null;
  } else {
    const c = buyCost(g.t); if (S.money < c) return; S.money -= c;
    S.machines.push({id: S.nid++, t: g.t, x: g.x, y: g.y, r: g.r, lvl: 1, q: [], job: null, prog: 0, need: 0, util: 0, paid: c});
    emit('built', g.t);
    build.ghost = null;
  }
  snd('place'); vib(15); refreshBuildBar();
  for (const j of S.jobs) if (j.missing) j.missing = null;
}

// ---------- Actions ----------
const vib = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
const ACT = {
  tab: id => { if (build.on) exitBuild(); setTab(id); snd('click'); },
  build: () => { build.on ? exitBuild() : enterBuild(); snd('click'); },
  exitbuild: () => exitBuild(),
  closepanel: () => setTab('usine'),
  closesheet: () => { closeSheet(); selected = null; },
  bmode: id => { cancelGhost(); build.mode = id; if (id === 'aisle') { build.ap = {add: new Set(), del: new Set(), cut: []}; build.tool = build.tool || 'add'; aisleState(); } else build.ap = null; if (id === 'crane') build.secHL = build.secHL || 'crane'; refreshBuildBar(); return 'keep'; },
  atool: id => { build.tool = id; refreshBuildBar(); return 'keep'; },
  acancel: () => { build.ap = {add: new Set(), del: new Set(), cut: []}; aisleState(); refreshBuildBar(); return 'keep'; },
  avalid: () => { const ap = build.ap; if (!ap || S.money < ap.cost) return 'keep'; S.money -= ap.cost; S.aisle = ap.g; aislesChanged(); toast(`🛣 Allées modifiées : +${ap.add.size} / −${ap.del.size} case(s)${ap.cut.length ? ` · ${ap.cut.length} poste(s) non desservi(s)` : ''}`, ap.cut.length ? 'badt' : 'good'); snd('cash'); build.ap = {add: new Set(), del: new Set(), cut: []}; aisleState(); refreshBuildBar(); return 'keep'; },
  sechl: id => { build.secHL = id; refreshBuildBar(); const z = SECTORS.find(x => x.id === id); if (z) focusOn(z.r.x + z.r.w / 2 - 1.5, z.r.y + z.r.h / 2 - 1, .4); return 'keep'; },
  crane: id => { const z = SECTORS.find(x => x.id === id); if (!z) return 'keep'; S.cranes = S.cranes || [];
    if (S.cranes.includes(id)) { S.cranes = S.cranes.filter(x => x !== id); S.money += Math.round(craneCost(z) * .3); toast(`🏗 Pont roulant retiré : ${z.n}`); }
    else { const c = craneCost(z); if (S.money < c) return 'keep'; S.money -= c; S.cranes.push(id); toast(`🏗 Pont roulant installé : ${z.n}`, 'good'); snd('cash'); }
    build.secHL = id; $('bb-cranes').dataset.sig = ''; refreshBuildBar(); return 'keep'; },
  palette: () => { build.palette = !build.palette; refreshBuildBar(); return 'keep'; },
  speed: id => { setSpeed(+id); snd('click'); emit('speed', +id); },
  launch: id => { const o = S.orders.find(x => x.id === +id); if (o) launchOrder(o); },
  accept: id => acceptOffer(+id),
  report: id => openReportH(id),
  ctab: id => { ctab = id; panelSig = ''; },
  journal: () => openJournal(),
  delivok: () => { closeSheet(); if (!S.event && !S.report && !S.retirePending) setSpeed(S.prevSpeed || 1); },
  pausemode: id => { S.opts.pause = id; panelSig = ''; snd('click'); },
  acceptp: (id, el) => { acceptOffer(+id, el.dataset.p); toast(`✍️ Commande signée · délai ${PROMISE[el.dataset.p].k.toLowerCase()}`); },
  evchoice: id => { resolveEvent(id); closeSheet(); if (!S.report && !S.retirePending) setSpeed(S.prevSpeed || 1); },
  reportok: () => { S.report = null; closeSheet(); if (S.retirePending) openRetire(); else setSpeed(S.prevSpeed || 1); },
  retireok: () => { retire(); closeSheet(); snd('cash'); toast('🥂 Andréas part à la retraite : tu passes Directeur de site !', 'good'); setSpeed(S.prevSpeed || 1); },
  events: id => { S.opts.events = id === 'on'; panelSig = ''; snd('click'); },
  refuse: id => refuseOffer(+id),
  opendec: id => openDecision(+id),
  decide: (id, el) => decide(+id, el.dataset.c),
  buystock: k => { const c = Math.round(PROGS[k].price * .8); if (S.money < c) return; S.money -= c; S.stock[k] = (S.stock[k] || 0) + 1; snd('cash'); toast(`🔁 Rotable acheté : ${PROGS[k].name} (${S.stock[k]} en stock)`); openStock(); },
  audit: k => startAudit(k),
  upgrade: id => { const m = M(+id); const c = upCost(m); if (m.lvl >= 3 || S.money < c) return; S.money -= c; m.lvl++; snd('place'); openMachine(m.id); },
  bay: id => { const b = BAYS.find(x => x.id === id); if (S.money < b.cost || S.bays[id].end !== null) return; S.money -= b.cost; S.bays[id].end = S.day + b.days; closeSheet(); snd('place'); toast(`🏗️ Chantier de la travée ${id} lancé (${b.days} jours)`); },
  pick: t => pick(t),
  rotate: () => { if (build.ghost) { build.ghost.r = build.ghost.r ? 0 : 1; refreshBuildBar(); snd('click'); } },
  cancelghost: () => { cancelGhost(); snd('click'); },
  place: () => placeGhost(),
  lock: id => { const m = M(+id); if (!m) return; m.lock = !m.lock; toast(m.lock ? `🔒 ${MT[m.t].name} consigné : il termine sa file puis s’arrête` : `🔓 ${MT[m.t].name} remis en service`); if (sheetKind === 'bm') openBuildMachine(m.id); else if (sheetKind && sheetKind.startsWith('machine:')) { sheetSig = ''; } },
  move: id => { const m = M(+id); if (!m || machineBusy(m)) return; build.moving = m; build.ghost = {t: m.t, x: m.x, y: m.y, r: m.r}; closeSheet(); refreshBuildBar(); },
  sell: id => { const m = M(+id); if (!m || machineBusy(m)) return; S.money += m.paid * .5; S.machines = S.machines.filter(x => x !== m); closeSheet(); snd('cash'); refreshBuildBar(); },
  alerts: () => {
    if (S.event) { openEvent(); return; } if (S.report) { openReport(); return; }
    const miss = [...new Set(S.jobs.filter(j => j.missing).map(j => j.missing))];
    const lines = [...miss.map(o => S.machines.some(m => m.t === OP2MT[o]) ? `• « ${MT[OP2MT[o]].name} » inutilisable : consigné ou non desservi par une allée.` : `• Aucun poste « ${MT[OP2MT[o]].name} » : construis-en un ${ZNAME[MT[OP2MT[o]].z[0]]}.`), ...(S.decisions.length ? [`• ${S.decisions.length} décision(s) en attente au contrôle (onglet Contrats).`] : []), ...(S.jobs.filter(j => j.waitLift).length >= 3 ? ['• Transport saturé : des trains attendent un chariot. Achète un chariot élévateur dans Construire.'] : [])];
    openInfo('Alertes', lines.join('<br>') || 'Aucune alerte.');
  },
  sound: (_, el) => { S.sound = el.checked; },
  theme: id => { S.opts.theme = id; S.opts.themeSet = true; applyTheme(); panelSig = ''; renderTuto(); snd('click'); },
  away: id => { S.opts.away = id; panelSig = ''; snd('click'); },
  retuto: () => { S.tuto = {step: 1, done: false}; closeSheet(); setTab('usine'); renderTuto(); },
  export: () => { save(); const t = $('io'); t.value = btoa(unescape(encodeURIComponent(JSON.stringify(S)))); t.select(); try { navigator.clipboard.writeText(t.value); toast('Sauvegarde copiée'); } catch (e) {} return 'keep'; },
  import: () => { const v = $('io').value.trim(); if (!v) return; try { S = Object.assign(newState(), JSON.parse(decodeURIComponent(escape(atob(v))))); save(); panelSig = ''; toast('Sauvegarde importée', 'good'); } catch (e) { toast('Sauvegarde invalide', 'badt'); } },
  reset: () => {   // double appui : l'état est gardé hors du bouton, car le panneau est redessiné après chaque action
    if (Date.now() - resetArmedAt < 4000) { resetArmedAt = 0; try { localStorage.removeItem(SAVE_KEY); } catch (e) {} const th = S.opts.theme, ts = S.opts.themeSet; S = newState(); S.opts.theme = th; S.opts.themeSet = ts; applyTheme(); setSpeed(0); save(); setTab('usine'); centerCam(); renderTuto(); toast('Nouvelle partie : le jeu est en pause'); }
    else { resetArmedAt = Date.now(); setTimeout(() => { panelSig = ''; }, 4100); }
  },
  tnext: () => tutoNext(),
  stock: () => openStock(),
  load: () => openLoad(),
  help: () => openHelp(),
  tipok: () => { tipShown = null; renderTuto(); },
  buylift: () => { const c = liftCost(); if (S.money < c || S.lifts.length >= 10) return; S.money -= c; const [x, y] = PARK(S.lifts.length); S.lifts.push({id: S.nid++, x, y, st: 'idle', job: null, tgt: null, path: [], dir: 0, idleT: -1e9}); snd('place'); toast(`🚜 Nouveau chariot élévateur (${S.lifts.length} en service)`, 'good'); refreshBuildBar(); },
  tskip: () => { S.tuto.done = true; if (!countType('chrome') && canPlace('chrome', 10, 14, 0).ok) { S.machines.push({id: S.nid++, t: 'chrome', x: 10, y: 14, r: 0, lvl: 1, q: [], job: null, prog: 0, need: 0, util: 0, paid: MT.chrome.cost}); toast('🔧 Andréas a installé une ligne de chromage dans la zone chimique', 'good'); } for (const j of S.jobs) j.fast = false; renderTuto(); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  const f = ACT[b.dataset.a]; if (f && f(b.dataset.id, b, e) !== 'keep') { panelSig = ''; renderPanel(); }
});

// =====================================================================
// 7. TUTORIEL (Andréas, chef d'atelier)
// =====================================================================
const AVATAR = (r, who = 'andreas') => `<svg width="${2 * r}" height="${2 * r}" viewBox="-47 -52.5 94 94" style="flex:none"><defs><clipPath id="pv-${who}"><circle cx="0" cy="-5.5" r="45"/></clipPath></defs><circle cx="0" cy="-5.5" r="46" fill="#e8f0fa" stroke="#1f62b5" stroke-width="2"/><g clip-path="url(#pv-${who})">${PORTRAITS[who]}</g></svg>`;
function applyTheme() { document.body.classList.toggle('dark', (S.opts || {}).theme === 'dark'); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = (S.opts || {}).theme === 'dark' ? '#06122a' : '#f3f6fa'; }
const THEMES = () => `<div class="themes"><button data-a="theme" data-id="light" class="${S.opts.theme !== 'dark' ? 'on' : ''}"><span class="sw" style="background:linear-gradient(90deg,#f3f6fa 60%,#0b2a5c 60%)"></span>Clair</button><button data-a="theme" data-id="dark" class="${S.opts.theme === 'dark' ? 'on' : ''}"><span class="sw" style="background:linear-gradient(90deg,#0d1f42 60%,#7fb0e6 60%)"></span>Foncé</button></div>`;
function setSpeed(v) { if (v > 0 && (S.event || S.report || S.retirePending)) { if (S.event) openEvent(); else if (S.report) openReport(); else openRetire(); v = 0; } S.speed = v; document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.id === v)); }
const TUTO = [
  {t: 'Bienvenue ! Je suis Andréas, chef d’atelier. Je t’accompagne pour ta première révision, de la réception du train jusqu’à sa livraison. Le jeu est en <b>pause</b> : rien ne bouge tant que tu ne lances pas le temps, prends le temps de lire.', btn: 'Commencer', modes: true},
  {t: 'Trois compagnies nous ont déjà confié leurs trains. Ouvre <b>Contrats</b> et lance la commande d’<b>Aéro Atlantique</b>.', wait: 'launch', hl: 'nav-contrats'},
  {t: 'Le temps est encore arrêté. Appuie sur <b>×1</b> en haut à droite pour le lancer, et regarde le camion arriver.', wait: 'speed', hl: 'speed'},
  {t: 'Le camion dépose le train à la réception. Un <b>chariot élévateur</b> vient le chercher et l’emmène au démontage par les allées. Les trains en attente s’alignent devant chaque poste, et le halo coloré montre sa charge (vert, orange, rouge). Déplace la vue au doigt, zoome en pinçant.', btn: 'Suivant'},
  {t: 'J’ai mis le jeu en <b>pause</b> pour que tu réfléchisses. Le contrôle a trouvé une <b>fissure</b> sur la contrefiche, et de la corrosion sous le chrome. Choisis comment remplacer la pièce.', short: 'Jeu en pause. Lis le rapport de <b>Pascal</b> ci-dessous, puis choisis comment remplacer la contrefiche.', wait: 'decided', top: true},
  {t: 'Il faut rechromer la tige, mais l’atelier n’a pas de ligne de chromage ! Ouvre <b>Construire</b>, choisis la ligne de chromage et pose-la dans la <b>zone chimique</b> (bordure rouge). Le jeu reste en pause pendant que tu construis.', short: 'Pose la <b>ligne de chromage</b> dans la <b style="color:#d64545">zone chimique</b>. Touche la carte pour la déplacer, puis <b>Poser</b>. J’ai dézoomé la vue pour toi.', wait: 'built', hl: 'nav-build', top: true},
  {t: 'Parfait. Relance le temps, cette fois en <b>×2</b> : le train va finir sa révision (chromage, dégazage, usinage, finition, remontage, essais). Dès que tu veux réfléchir, appuie sur <b>❚❚</b> : tout s’arrête, mais tu peux consulter et construire.', wait: 'deliver', hl: 'speed'},
  {t: 'Premier train libéré avec sa <b>Form 1</b> ! Livre à l’heure pour fidéliser tes clients et obtenir de meilleurs prix. Quand tu seras à l’aise, passe en <b>×4</b>, et garde le réflexe <b>❚❚</b> avant chaque décision. À toi de jouer !', btn: 'Terminer'},
];
let tipShown = null;
const TIPS = {
  queue: () => { const m = S.machines.find(m => m.q.length >= 3); return m && `Une file se forme au poste <b>${MT[m.t].short}</b> (halo orange ou rouge). Ajoute une machine du même type, améliore-la, ou espace tes lancements. La pastille <b>Charge</b> montre le goulot.`; },
  offers: () => S.offers.length >= 2 && 'Avant d’accepter une offre, regarde son <b>délai estimé</b> : s’il dépasse le TAT, le train sera en retard. Pas la peine d’accepter jusqu’à saturation !',
  transport: () => S.jobs.filter(j => j.waitLift).length >= 3 && 'Des trains attendent un chariot (cercle orange). Achète un <b>chariot élévateur</b> dans Construire.',
  rotable: () => S.offers.some(o => o.type === 'aog' && !(S.stock[o.prog] > 0)) && 'Une urgence AOG se sert dans le stock d’échange. Touche <b>Rotables</b> en haut pour racheter des trains d’échange.',
  late: () => S.tipLate && 'Un train est sorti en retard : la pénalité vaut 25 % du prix et le client perd confiance. Lance moins de commandes à la fois ou renforce le goulot.',
  audit: () => { const k = PK.find(k => !S.unlocked[k] && !S.audits[k] && reqStatus(k)?.ok); return k && `Tu remplis les conditions de l’agrément <b>${PROGS[k].name}</b>. Va dans <b>Produits</b> pour lancer l’audit.`; },
};
function checkTips() {
  if (!S.tuto.done || tipShown || build.on) return;
  for (const k in TIPS) { if (S.tips[k]) continue; const t = TIPS[k](); if (t) { S.tips[k] = 1; tipShown = t; renderTuto(); snd('disc'); return; } }
}
function renderTuto() {
  const el = $('tuto'); document.querySelectorAll('.pulse').forEach(e => e.classList.remove('pulse'));
  // dans Menu et Produits, la bulle d'Andréas ne doit pas masquer les boutons
  if (tab === 'menu' || tab === 'produits') { el.classList.add('hidden'); return; }
  if (tipShown && S.tuto.done) {
    el.classList.remove('hidden'); el.classList.toggle('top', !$('sheet').classList.contains('hidden'));
    el.innerHTML = `<div class="who">${AVATAR(20)}<div><b>Andréas</b><div class="xs mut">conseil du chef d’atelier</div></div></div><p>${tipShown}</p><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" style="flex:none;min-height:32px;padding:4px 16px" data-a="tipok">Compris</button></div>`;
    return;
  }
  if (S.tuto.done || !TUTO[S.tuto.step]) { el.classList.add('hidden'); return; }
  const st = TUTO[S.tuto.step];
  el.classList.remove('hidden'); el.classList.toggle('top', !!st.top || build.on || !$('sheet').classList.contains('hidden'));
  const sheetOpen = !$('sheet').classList.contains('hidden'), compact = (build.on && !!st.short) || sheetOpen;
  el.classList.toggle('mini', compact);
  if (compact) {   // bulle compacte : la carte ou la fiche ouverte reste lisible
    const txt = st.short || (st.t.split(/(?<=[.!?])\s/)[0]);
    el.innerHTML = `<div class="row" style="gap:10px;align-items:flex-start">${AVATAR(16)}<div style="flex:1"><div class="row sb"><b class="sm">Andréas</b><span class="xs" style="color:#1f62b5;font-weight:700">étape ${S.tuto.step + 1}/${TUTO.length}</span></div><p>${txt}</p>${st.btn && !build.on ? `<div class="row" style="justify-content:flex-end;margin-top:4px"><button class="btn" style="flex:none;min-height:28px;padding:2px 12px" data-a="tnext">${st.btn}</button></div>` : ''}</div></div>`;
    if (st.hl) $(st.hl).classList.add('pulse'); return;
  }
  el.innerHTML = `<div class="who">${AVATAR(22)}<div><b>Andréas</b><div class="xs mut">chef d’atelier</div></div><div style="flex:1"></div><span class="xs" style="color:#1f62b5;font-weight:700">${S.tuto.step + 1}/${TUTO.length}</span></div>
    <p>${st.t}</p>${st.modes ? '<div class="xs mut" style="margin-top:6px">Affichage des menus</div>' + THEMES() : ''}${st.modes ? '<div class="modes"><div class="mode on"><b style="color:#1f62b5">Arcade</b><div class="xs mut">Le train circule entier · conseillé</div></div><div class="mode off"><b style="color:#f3b23f">Réaliste</b><div class="xs mut">Flux éclaté + kitting · bientôt</div></div></div>' : ''}
    <div class="row sb" style="margin-top:10px"><div class="dots">${TUTO.map((_, i) => `<i class="${i <= S.tuto.step ? 'on' : ''}"></i>`).join('')}</div><div class="row"><button class="btn alt" style="flex:none;min-height:32px;padding:4px 12px" data-a="tskip">Passer</button>${st.btn ? `<button class="btn" style="flex:none;min-height:32px;padding:4px 14px" data-a="tnext">${st.btn}</button>` : ''}</div></div>`;
  if (st.hl) $(st.hl).classList.add('pulse');
}
function tutoChromeFocus() {   // vue dézoomée centrée sur la zone chimique, ligne de chromage déjà choisie
  const z = ZONES.chem; if (!build.ghost) pick('chrome');
  const sp = findSpot('chrome', z.x + 4, z.y + 2); build.ghost = {t: 'chrome', x: sp.x, y: sp.y, r: sp.r}; refreshBuildBar();
  focusOn(z.x + z.w / 2 - 1.5, z.y + z.h / 2 - 1, .52, Math.min(.85, innerWidth / ((z.w + 6) * T)));
}
function tutoNext() { S.tuto.step++; if (S.tuto.step === 2 && S.speed > 0) S.tuto.step = 3; if (S.tuto.step === 5 && countType('chrome') > 0) S.tuto.step = 6; if (S.tuto.step >= TUTO.length) S.tuto.done = true; renderTuto(); if (S.tuto.step === 3) focusOn(6, 2); if (S.tuto.step === 5) focusOn(8, 15, .55, .45); }
function tutoEvent(ev, data) {
  if (ev === 'deliver') onDeliver(data);
  if (S.tuto.done) return;
  const st = TUTO[S.tuto.step]; if (!st) return;
  if (ev === 'decision' && data.tutoJob) { setSpeed(0); if (S.tuto.step < 4) { S.tuto.step = 4; renderTuto(); } return; }
  if (ev === 'speed' && !(data > 0)) return;
  if (st.wait === ev && (ev !== 'deliver' || data.tutoJob) && (ev !== 'built' || data === 'chrome')) { if (ev === 'launch') setTimeout(() => setTab('usine'), 600); tutoNext(); }
}

// =====================================================================
// 8. SONS (WebAudio, sans fichier)
// =====================================================================
let actx = null;
function snd(kind) {
  if (!S || !S.sound || QUIET) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const P = {click: [[700, .04, 'triangle']], place: [[330, .08, 'square'], [495, .1, 'square']], cash: [[880, .09, 'sine'], [1320, .14, 'sine']], alert: [[240, .18, 'sawtooth'], [180, .22, 'sawtooth']], disc: [[520, .12, 'triangle'], [390, .14, 'triangle']]}[kind];
    let t0 = actx.currentTime;
    for (const [f, d, type] of P) {
      const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(.05, t0); g.gain.exponentialRampToValueAtTime(.0001, t0 + d);
      o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + d); t0 += d * .8;
    }
  } catch (e) {}
}

// =====================================================================
// 9. BOUCLE, SAUVEGARDE, HUD
// =====================================================================
function save() { S.savedAt = Date.now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
sheetDrag();
function load() { try { const r = localStorage.getItem(SAVE_KEY); if (r) { S = Object.assign(newState(), JSON.parse(r)); if (!S.lifts || !S.lifts.length) S.lifts = newState().lifts; S.tips = S.tips || {}; return true; } } catch (e) {} S = newState(); return false; }
function simulate(sec) { const days = Math.min(sec, 7200) / DAY; QUIET = true; try { let d = days; while (d > 0) { const s = Math.min(.05, d); step(s, true); d -= s; } } finally { QUIET = false; } return days; }

function hud() {
  set('h-money', fmt(S.money)); $('h-money').style.color = S.money < 0 ? '#ff6b6b' : ''; set('h-stock', `${PK.reduce((a, k) => a + (S.stock[k] || 0), 0)} train${PK.reduce((a, k) => a + (S.stock[k] || 0), 0) > 1 ? 's' : ''}`);
  set('h-rep', `${Math.round(repAvg())}/100`); const tat = S.stats.tat; set('h-tat', tat.length ? `${Math.round(tat.reduce((a, b) => a + b, 0) / tat.length)} j` : '–');
  { const u = S.unread || 0, b = $('unread'); if (b) { b.classList.toggle('hidden', !u); b.textContent = u > 9 ? '9+' : u; } }
  set('day', S.speed ? `Jour ${Math.floor(S.day) + 1}` : `❚❚ En pause · jour ${Math.floor(S.day) + 1}`); $('day').classList.toggle('paused', !S.speed);
  const L = loadInfo(false), bn = bottleneck(L);
  $('load').querySelector('.ld').style.background = bn.w < 4 ? '#35c98a' : (bn.w < 8 ? '#f3b23f' : '#ff6b6b');
  set('load-txt', bn.t ? `Charge ${nf1.format(bn.w)} j · ${MT[bn.t].short}` : 'Charge');
  const miss = [...new Set(S.jobs.filter(j => j.missing).map(j => j.missing))];
  const liftSat = S.jobs.filter(j => j.waitLift).length >= 3;
  const n = miss.length + (S.decisions.length ? 1 : 0) + (liftSat ? 1 : 0); const al = $('alerts'); al.classList.toggle('hidden', !n); set('alerts', `⚠ ${n} alerte${n > 1 ? 's' : ''}`);
  let goal;
  if (!S.tuto.done && S.tuto.step < 7) goal = ['première révision : suis Andréas', 'lance la commande d’Aéro Atlantique', 'lance le temps avec ×1', 'suis le train jusqu’au contrôle', 'décide du sort de la contrefiche', 'construis une ligne de chromage', 'livre le premier train'][S.tuto.step];
  else if (miss.length) goal = `construis : ${MT[OP2MT[miss[0]]].name}`;
  else if (S.decisions.length) goal = 'une décision t’attend au contrôle';
  else if (S.orders.some(o => o.status === 'carnet')) goal = 'lance les commandes du carnet avant leur date limite';
  else { const next = PK.find(k => !S.unlocked[k] && !S.audits[k]); goal = next ? `obtenir l’agrément ${PROGS[next].name} (Produits)` : 'développe ton atelier et ta réputation'; }
  set('goal-txt', goal);
  // les notifications restent au-dessus de l’élément du bas visible
  const bottomEl = build.on ? $('buildbar') : (!$('sheet').classList.contains('hidden') ? $('sheet') : $('nav'));
  const tu = $('tuto'), tuBottom = !tu.classList.contains('hidden') && !tu.classList.contains('top') ? innerHeight - tu.getBoundingClientRect().top : 0;
  $('toasts').style.bottom = (Math.max(bottomEl.offsetHeight, tuBottom) + 8) + 'px';
  const pend = S.decisions.length + S.offers.length + S.orders.filter(o => o.status === 'carnet').length;
  const bc = $('b-contr'); bc.classList.toggle('hidden', !pend); set('b-contr', String(pend));
  $('b-prod').classList.toggle('hidden', !PK.some(k => !S.unlocked[k] && !S.audits[k] && reqStatus(k)?.ok && S.money >= PROGS[k].req.cost));
}

let last = Date.now(), uiT = 0;
function frame() {
  requestAnimationFrame(frame);   // planifié d'abord : une erreur ne peut plus figer le jeu
  const now = Date.now(); let dt = (now - last) / 1000; last = now;
  if (dt > 3) { if (S.speed > 0 && S.opts.away === 'run') { const d = simulate(dt); if (d > .5) toast(`⏳ ${Math.round(d)} jour(s) d’atelier rattrapés`); } }
  else if (S.speed > 0) { let days = dt * S.speed / DAY; while (days > 0) { const s = Math.min(.05, days); step(s, false); days -= s; } }
  if (S.speed > 0) { const r = challengeTick(); if (r) { S.prevSpeed = S.speed; setSpeed(0); if (r === 'event') { openEvent(); snd('disc'); } else openReport(); } }
  draw();
  uiT += dt; if (uiT > .25) {
    uiT = 0; hud(); renderPanel(); checkTips();
    if (sheetKind && sheetKind.startsWith('machine:')) { const id = +sheetKind.split(':')[1], m = M(id); const sg = m ? `${m.job}|${m.q.length}|${m.lvl}|${Math.round(m.util * 20)}` : ''; if (sg !== sheetSig) { sheetSig = sg; $('sheet').innerHTML = '<div class="grab"></div>' + machineHtml(id); } liveUpdate($('sheet')); }
    else if (sheetKind) liveUpdate($('sheet'));
    if (build.on) refreshBuildBar();
  }
}

// ---------- Démarrage ----------
window.__open = id => openMachine(id); window.__openExp = () => openExp(); window.__avatar = AVATAR; window.__aisles = () => aislesChanged(); window.__deliv = id => openDeliver(id); window.__npc = w => npcPos[w]; window.__ch = {genEvent, resolveEvent, monthReport, retire, challengeTick, openEvent, openReport, openRetire}; window.__sheet = (k, h) => openSheet(k, h); window.__tab = t => setTab(t); window.__theme = t => { S.opts.theme = t; applyTheme(); };
Object.defineProperty(window, '__gl', {value: {get S() { return S; }, step, ACT, launchOrder, genOffer, acceptOffer, startAudit, decide, simulate, PROGS, MT, canPlace, buyCost, findSpot, reqStatus, BAYS, countType, repAvg, upCost, loadInfo, estLead, bottleneck, liftCost, anim, focusOn, cam, icam, build, served, isAisle, newGame(mode) { S = newState(mode); centerCam(); }, splitJob,
  botBuild(t) { const c = buyCost(t); if (S.money < c) return false; const sp = findSpot(t, 18, 20); if (!canPlace(t, sp.x, sp.y, sp.r).ok) return false; S.money -= c; S.machines.push({id: S.nid++, t, x: sp.x, y: sp.y, r: sp.r, lvl: 1, q: [], job: null, prog: 0, need: 0, util: 0, paid: c}); return true; }}});
const had = load();
resize(); centerCam();
window.addEventListener('resize', resize);
S.opts = Object.assign({pause: 'auto', names: 'zoom', signs: true, halos: true, away: 'pause', theme: 'dark', hd: true}, S.opts || {}); if (!S.opts.themeSet) S.opts.theme = 'dark'; applyTheme();  // foncé par défaut tant que le joueur n'a pas choisi
if (!had) setSpeed(0);   // nouvelle partie : on démarre en pause
if (had) { const away = (Date.now() - S.savedAt) / 1000;
  if (away > 20 && S.speed > 0 && S.opts.away === 'run') { const d = simulate(away); if (d > .5) setTimeout(() => toast(`⏳ Bon retour ! ${Math.round(d)} jour(s) d’atelier rattrapés`), 400); }
  else if (away > 20) { setSpeed(0); setTimeout(() => toast('⏸ Partie reprise en pause : appuie sur ×1 pour relancer le temps'), 400); } }
setSpeed(S.speed);
renderTuto(); hud();
setInterval(save, 10000);
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.opts.away !== 'run') setSpeed(0); save(); } else last = Date.now(); });
window.addEventListener('pagehide', save);
requestAnimationFrame(frame);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
})();
