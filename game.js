/* GearLine MRO — V2.5 (vue 3/4, site multi-bâtiments, unités de manutention)
   Atelier de révision de trains d'atterrissage. Univers et entreprises fictifs. */
'use strict';
(() => {

// =====================================================================
// 1. DONNÉES DE JEU  (montants en k€, durées en jours d'atelier)
// =====================================================================
const T = 24;              // taille d'une case (unités monde)
const DAY = 3;             // secondes réelles par jour d'atelier (×1)
const MAP_W = 34, MAP_H = 40;
const LIFT_TPD = 60;        // vitesse des chariots élévateurs (cases par jour)
const HK = 0.7;            // écrasement de la hauteur (vue hybride)
const SAVE_KEY = 'gearline-mro-v4';
const CART_TPD = 60;       // vitesse des petits chariots à pièces (mode Réaliste)

const R = (x, y, w, h) => ({x, y, w, h});
const inR = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
const REC = R(0, 1, 4, 7), EXP = R(0, 30, 4, 8);
const ZONES = {crane: R(5, 0, 29, 12), chem: R(5, 13, 9, 12), cnd: R(15, 13, 7, 7), massif: R(27, 13, 7, 7)};
const ZLABEL = {crane: 'TRAVÉE PONT ROULANT 10 t', chem: 'ZONE CHIMIQUE', cnd: 'SALLE CND', massif: "MASSIF D'ESSAIS"};
const AY1 = 12.5 * T, AY2 = 29.5 * T, VX = 4.5 * T;   // allées : deux transversales + une longitudinale
const PARK = i => [1.4 * T + (i % 2) * 1.4 * T, (9.4 + Math.floor(i / 2) * 1.5) * T];
const BAYS = [{id: 'A', r: R(14, 30, 10, 10), cost: 180, days: 50}, {id: 'B', r: R(24, 30, 10, 10), cost: 320, days: 70}];

const MT = {
  dem:    {name: 'Bâti de démontage',      short: 'Démontage', op: 'dem', w: 3, h: 3, z: ['crane', 'free'],  cost: 30, days: 4,   ht: 26, col: '#2a4f97'},
  bain:   {name: 'Bain de nettoyage',      short: 'Nettoyage', op: 'net', w: 2, h: 3, z: ['chem'],   cost: 20, days: 3,   ht: 12, col: '#3c475e', liq: '#7fc4f0'},
  cnd:    {name: 'Cabine de contrôle CND', short: 'CND',       op: 'cnd', w: 3, h: 2, z: ['cnd'],    cost: 35, days: 3,   ht: 22, col: '#2c2350'},
  chrome: {name: 'Ligne de chromage',      short: 'Chromage',  op: 'chr', w: 2, h: 3, z: ['chem'],   cost: 45, days: 8,   ht: 12, col: '#3c475e', liq: '#b5651d'},
  four:   {name: 'Four de dégazage',       short: 'Dégazage',  op: 'deg', w: 4, h: 2, z: ['free'],   cost: 30, days: 4,   ht: 16, col: '#4a5670'},
  usi:    {name: 'Centre d’usinage',       short: 'Usinage',   op: 'usi', w: 3, h: 2, z: ['free'],   cost: 40, days: 6,     ht: 22, col: '#c9d3e2'},
  fin:    {name: 'Cabine HVOF / peinture', short: 'Finition',  op: 'fin', w: 3, h: 3, z: ['free'],   cost: 40, days: 6,     ht: 18, col: '#9fb0c8'},
  rem:    {name: 'Bâti de remontage',      short: 'Remontage', op: 'rem', w: 3, h: 3, z: ['crane', 'free'],  cost: 30, days: 6,     ht: 26, col: '#2a4f97'},
  ess:    {name: 'Banc d’essais',          short: 'Essais',    op: 'ess', w: 3, h: 3, z: ['massif'], cost: 60, days: 3,   ht: 34, col: '#9fb0c8'},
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
  leg:  {name: 'Aviation légère',       size: 1, mil: false, f: .35, price: 20,  margin: .18, tat: 85},
  reg:  {name: 'Régional',              size: 2, mil: false, f: .70, price: 50,  margin: .22, tat: 110},
  ent:  {name: 'Avion d’entraînement',  size: 1, mil: true,  f: .45, price: 36,  margin: .25, tat: 95,
         req: {cost: 150,   days: 80, rep: 52, m: {cnd: 1, ess: 1, usi: 1}}},
  hel:  {name: 'Hélicoptère de combat', size: 2, mil: true,  f: .85, price: 85,  margin: .34, tat: 130,
         req: {cost: 500,  days: 120, rep: 56, m: {cnd: 2, usi: 2, chrome: 1}}},
  mono: {name: 'Monocouloir',           size: 3, mil: false, f: 1.2, price: 130, margin: .30, tat: 130,
         req: {cost: 1000,  days: 160, rep: 58, m: {usi: 2, chrome: 2, rem: 2, fin: 2}}},
  tac:  {name: 'Transport tactique',    size: 3, mil: true,  f: 1.3, price: 200, margin: .42, tat: 140,
         req: {cost: 2200,  days: 200, rep: 64, m: {cnd: 3, usi: 3, chrome: 2, four: 2}}},
  gros: {name: 'Gros-porteur',          size: 4, mil: false, f: 1.8, price: 300, margin: .38, tat: 150,
         req: {cost: 4000, days: 250, rep: 68, m: {rem: 3, ess: 2, fin: 3, usi: 4}, bay: 'A'}},
  cha:  {name: 'Chasseur embarqué',     size: 4, mil: true,  f: 1.6, price: 460, margin: .55, tat: 150,
         req: {cost: 8000, days: 300, rep: 74, m: {cnd: 4, usi: 5, chrome: 3, ess: 2}, bay: 'B'}},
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
// 5 lots : chacun son parcours et sa part du travail d'un train ; temps de passage réduits (RL_SPEED) pour équilibrer la charge
const LOTS = [
  {k: 'T', n: 'Tige', w: .30, ops: ['net', 'cnd', 'chr', 'deg', 'usi', 'fin'], len: 'max'},
  {k: 'C', n: 'Caisson', w: .25, ops: ['net', 'cnd', 'usi', 'deg', 'fin'], len: 'max', joints: true},
  {k: 'A', n: 'Palette d’axes', w: .20, ops: ['net', 'cnd', 'chr', 'deg', 'usi'], len: 'max'},
  {k: 'S', n: 'Palette de supports', w: .15, ops: ['net', 'cnd', 'usi', 'fin'], len: 'std', fiss: true},
  {k: 'P', n: 'Pièces simples', w: .10, ops: ['net', 'cnd', 'fin'], len: 'crt'}];
const PARTS = LOTS, RL_SPEED = .75;
const trPt = p => [Math.round(p[0] / T * 10) / 10, Math.round(p[1] / T * 10) / 10];   // point de tracé, en cases
function traceAdd(j, f, t, pts, crane) { if (!j.trace) j.trace = []; j.trace.push({f, t, c: crane ? 1 : 0, p: pts.map(trPt)}); if (j.trace.length > 40) j.trace.shift(); }
const lotOf = j => (j && j.kind === 'part' ? LOTS.find(l => l.k === j.lot) : null);
// Kit de composants neufs (magasin) : un kit par remontage ; stock par famille, commandes standard ou express
const FAMS = [{k: 'joi', n: 'Joints', c: .12}, {k: 'bag', n: 'Bagues', c: .2}, {k: 'gra', n: 'Graisseurs', c: .05}, {k: 'vis', n: 'Vis et écrous', c: .05}, {k: 'gou', n: 'Goupilles, freins', c: .04}];
const ST_DAYS = 5, EX_DAYS = 2, EX_MUL = 1.7;
const newStore = () => ({fam: {joi: 8, bag: 8, gra: 8, vis: 8, gou: 8}, auto: true, thr: 4, qty: 6, ord: [], warned: {}});

// =====================================================================
// 2. ÉTAT
// =====================================================================
let S;
function newState(mode = 'arcade') {
  const s = {
    v: 4, day: 0, money: 180, speed: 1, nid: 1, sound: true, mode,
    site: {name: 'Site de Valmont', buildings: [{id: 1, type: 'rev', name: 'Bât. 1 · Révision', x0: 0, y0: 0, w: MAP_W, h: MAP_H}]},
    cranes: ['crane'], aisle: null, kits: {}, opts: {pause: 'auto', names: 'zoom', signs: true, halos: true, away: 'pause', theme: 'dark', themeSet: false, hd: true, events: true, autosave: true},
    log: [], history: [], eggs: {}, level: 1, event: null, nextEv: 80, month: {n: 1, start: 0, del: 0, late: 0, ontime: 0, rev: 0},
    contracts: [], alv: 1, xp: 0, pts: 0, tree: {met: 0, out: 0, app: 0}, streak: 0, tatLog: [], rec: {tat: {}, streak: 0, avg: null}, pal: 0, serene: 0, known: {}, obj: null, offersOn: false, report: null, calm: 0, retired: false, retirePending: false,
    machines: [], jobs: [], orders: [], offers: [], decisions: [], nextOffer: 1e9,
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
  if (mode === 'realiste') { carrier('lift', 0); carrier('lift', 1); for (let i = 2; i < 8; i++) carrier('cart', i); s.store = newStore(); }
  else for (let i = 0; i < 3; i++) carrier('lift', i);
  // premier appel d'offres (tutoriel) : contrat cadencé Aéro Atlantique
  s.offers.push({id: s.nid++, client: 'aa', type: 'cad', progs: ['reg'], n: 6, every: 30, tat: 210, price: 50, margin: .22, expires: 1e9, tuto: true});
  return s;
}
const J = id => S.jobs.find(j => j.id === id);
const M = id => S.machines.find(m => m.id === id);
const dims = m => (m.r ? [MT[m.t].h, MT[m.t].w] : [MT[m.t].w, MT[m.t].h]);
const countType = t => S.machines.filter(m => m.t === t).length;
const buyCost = t => Math.round(MT[t].cost * Math.pow(1.6, countType(t)));
const upCost = m => Math.round(MT[m.t].cost * .8 * m.lvl);
const liftCost = () => (S.mode === 'realiste' ? Math.round(15 * Math.pow(1.3, Math.max(0, S.lifts.filter(l => l.type === 'cart').length - 6)))   // mode Réaliste : on achète des petits chariots à lots
  : Math.round(25 * Math.pow(1.5, Math.max(0, S.lifts.filter(l => l.type !== 'cart').length - 3))));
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
const TRK = [];   // camions qui repartent après avoir déposé un train (affichage seulement)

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
  snd('click'); toast(`🛬 ${CLIENTS[o.client].name} : ${o.qty} train${o.qty > 1 ? 's' : ''} en route vers la réception`);
  emit('launch', o);
}

function discoveries(j) {
  const p = PROGS[j.prog]; let d = {corr: false, usure: false, fiss: false, joints: false};
  const part = lotOf(j);
  if (j.tutoJob && !part) d = {corr: true, usure: false, fiss: true, joints: false};
  else if (part) {   // mode Réaliste : parcours fixe par lot ; seuls la fissure (supports) et les joints (caisson) se découvrent
    d.fiss = !!part.fiss && (j.tutoJob || Math.random() < .1 + p.size * .03);
    d.joints = !!part.joints && Math.random() < .3;
  } else {
    d.corr = Math.random() < .3 + (p.mil ? .15 : 0);
    d.usure = Math.random() < .4;
    d.fiss = Math.random() < .1 + p.size * .03;
    d.joints = Math.random() < .3;
  }
  const add = [];
  if (d.corr) add.push('chr', 'deg');
  if (d.corr || d.usure) add.push('usi');
  if (!part) j.ops.splice(1, 0, ...add);  // ops[0] = 'cnd' (retiré juste après) → insertion à la suite
  j.joints = d.joints;
  j.disc = [d.corr && 'Corrosion sous le chrome', d.usure && 'Usure des bagues', d.fiss && 'Fissure de la contrefiche', d.joints && 'Fuite aux joints du vérin'].filter(Boolean);
  if (d.fiss) { j.state = 'decide'; j.decideAt = S.day; S.decisions.push(j.id); snd('alert'); if (!QUIET && !j.tutoJob) openDecision(j.id); emit('decision', j); }   // tutoriel : on zoome d'abord sur le CND, la fiche s'ouvre ensuite
  else if (j.disc.length) snd('disc');
}

function decide(jid, choice) {
  const j = J(jid); if (!j || j.state !== 'decide') return;
  const p = PROGS[j.prog]; const cost = 3 + p.size * 5, wait = choice === 'exch' ? 1 : partLead();
  if (choice === 'exch') {
    if (!(S.stock[j.prog] > 0) || !j.oid) return;
    S.stock[j.prog]--; const o = S.orders.find(x => x.id === j.oid);
    deliverExchange(o); j.toStock = true; j.oid = null; j.client = null;
    toast('🔁 Échange standard : le client reçoit un rotable du stock ; ce train rejoindra le stock après révision', 'good');
  }
  if (j.tl && j.decideAt != null) j.tl.push({op: 'decision', r: j.decideAt, e: S.day});
  S.money -= cost; j.state = 'wait'; j.waitKind = 'piece'; j.waitAt = S.day; j.waitUntil = S.day + (j.tutoJob ? wait / 6 : (j.fast ? wait / 3 : wait));   // tutoriel : délai de pièce raccourci pour la démo
  S.decisions = S.decisions.filter(x => x !== jid);
  closeSheet(); snd('click'); emit('decided', j);
}

const gainOf = o => Math.round(o.price * o.margin * 10) / 10;
function deliverExchange(o) {   // échange standard : le client reçoit un rotable du stock tout de suite
  if (!o) return 0; const pay = Math.round(gainOf(o) * .9 * 10) / 10;
  S.money += pay; S.stats.revenue += pay; o.delivered++; o.status = 'done'; S.stats.delivered++; S.rep[o.client] = Math.min(100, S.rep[o.client] + 2);
  const c = o.cid ? S.contracts.find(x => x.id === o.cid) : null; if (c) { c.done++; c.hist.push('d'); if (c.done >= c.n && c.status === 'actif') { c.status = 'fini'; toast(`✅ Contrat ${CLIENTS[c.client].name} terminé`, 'good'); } }
  if (S.month) { S.month.del++; S.month.ontime++; S.month.rev += pay; }
  return pay;
}
function finishJob(j) {
  j.state = 'gone';
  if (j.toStock || !j.oid) { S.stock[j.prog] = (S.stock[j.prog] || 0) + 1; anim('out', '#8ea2c4', 'Rotable +1'); toast(`🔁 Train révisé ajouté au stock d’échange (${PROGS[j.prog].name})`); }
  else {
    const o = S.orders.find(x => x.id === j.oid);
    if (!o) { S.stock[j.prog] = (S.stock[j.prog] || 0) + 1; return; }
    const ev = evalDelivery(j, o); o.delivered++; o.status = 'done'; S.stats.delivered++; if (ev.late) { S.stats.late++; S.tipLate = true; }
    S.money += ev.pay; S.stats.revenue += Math.max(0, ev.pay);
    S.stats.tat.push(ev.tat); if (S.stats.tat.length > 20) S.stats.tat.shift();
    anim('out', CLIENTS[o.client].col, `${ev.late ? 'Retard · ' : ''}${'★'.repeat(ev.ns)}${'☆'.repeat(3 - ev.ns)} +${fmt(ev.pay)}`);
    j.tl = j.tl || []; j.trips = j.trips || []; if (j.qAt != null) j.tl.push({op: 'lib', r: j.readyAt != null ? j.readyAt : j.qAt, a: j.assignAt != null ? j.assignAt : j.qAt, q: j.qAt, s: j.qAt, e: S.day});
    const c = ev.c;
    for (const h of S.history.slice(11)) { h.trace = null; if (h.lots) for (const L of h.lots) L.tr = null; }
    S.history.unshift({id: S.nid++, wo: j.wo, oid: j.oid, client: o.client, prog: j.prog, type: o.type, created: j.created, done: S.day, deadline: o.deadline, tat: o.tat, late: ev.late, pay: ev.pay, tl: j.tl, trips: j.trips, dist: Math.round(j.dist || 0), disc: j.disc, trace: j.trace || [], lots: j.lots || null, tuto: !!j.tutoJob,
      stars: ev.stars, ns: ev.ns, annex: ev.annex, budget: ev.budget, bonus: ev.bonus, streak: ev.streak, pen: ev.pen, sat0: ev.sat0, sat1: ev.sat1, retouche: j.retouche || 0, pos: o.pos, cn: c ? c.n : 0, tuto: !!j.tutoJob, xp: 40 + 25 * ev.ns});
    if (S.history.length > 30) S.history.length = 30; j.hist = S.history[0].id;
    (S.obj || []).forEach(x => { if (x.k === 'streak' && S.streak >= x.goal) x.hit = true; });
    afterDelivery(o, ev);
  }
  snd('cash');
  emit('deliver', j);
}

// --- magasin de composants (mode Réaliste) ---
function lotsTrainsCore() { return Object.entries(S.kits || {}).map(([wo, k]) => Object.assign({}, k.base, {wo: +wo, lots: true})); }
function storeS() { return S.store || (S.store = newStore()); }
const kitNeed = j => ({joi: j.joints ? 2 : 1, bag: 1, gra: 1, vis: 1, gou: 1});
function kitMissing(j) { const st = storeS(), nd = kitNeed(j); return FAMS.filter(f => st.fam[f.k] < nd[f.k]).map(f => f.k); }
function kitTake(j) {   // prélève un kit au magasin ; sinon note les familles manquantes
  const miss = kitMissing(j); j.kitMiss = miss.length ? miss : null; if (miss.length) { if (!j.kitMissAt) j.kitMissAt = S.day; return false; }
  const st = storeS(), nd = kitNeed(j); for (const f of FAMS) st.fam[f.k] -= nd[f.k];
  if (j.kitMissAt != null && j.tl) j.tl.push({op: 'kit', r: j.kitMissAt, e: S.day}); j.kitOk = true; j.kitMissAt = null; return true;
}
const famCost = (k, n, ex) => Math.round(FAMS.find(f => f.k === k).c * n * (ex ? EX_MUL : 1) * 100) / 100;
function storeOrder(k, n, ex, auto) {
  const st = storeS(), c = famCost(k, n, ex); S.money -= c;
  st.ord.push({k, n, at: S.day + (ex ? EX_DAYS : ST_DAYS + Math.floor(Math.random() * 4)), ex: !!ex});
  if (!QUIET && !auto) toast(`📦 Commande : ${n} kits de ${FAMS.find(f => f.k === k).n.toLowerCase()} · ${fmt(c)} · ${ex ? 'express' : 'standard'}`);
}
const onOrder = k => storeS().ord.filter(o => o.k === k).reduce((a, o) => a + o.n, 0);
function storeDay() {
  const st = storeS();
  for (const o of st.ord.slice()) if (S.day >= o.at) { st.fam[o.k] += o.n; st.ord.splice(st.ord.indexOf(o), 1); }
  // remontages à venir : trains en lots et trains au remontage sans kit
  const up = lotsTrainsCore().concat(S.jobs.filter(j => j.kind === 'train' && j.ops[0] === 'rem' && !j.kitOk));
  for (const f of FAMS) {
    const need = up.reduce((a, j) => a + (f.k === 'joi' && j.joints ? 2 : 1), 0), soon = st.fam[f.k] + st.ord.filter(o => o.k === f.k && o.at <= S.day + 6).reduce((a, o) => a + o.n, 0);
    if (need > soon && !st.alerted?.[f.k]) { st.alerted = st.alerted || {}; st.alerted[f.k] = true; const names = up.slice(soon).slice(0, 3).map(j => jcode(j)).join(', ');
      if (!QUIET) { toast(`🔩 Arnaud : ${f.n.toLowerCase()} pour ${soon} remontage${soon > 1 ? 's' : ''} seulement, ${need} à venir. En attente : ${names}. Commande au magasin !`, 'badt', 'store'); if (typeof say === 'function') say('arnaud', `Attention, rupture de ${f.n.toLowerCase()} en vue : ${names} attendront au remontage. Une commande express arrive en ${EX_DAYS} jours.`, true); } }
    if (need <= soon && st.alerted) st.alerted[f.k] = false;
    if (st.auto && st.fam[f.k] + onOrder(f.k) < st.thr) storeOrder(f.k, st.qty, false, true);
    const low = st.fam[f.k] <= 1 && !onOrder(f.k);
    if (low && !st.warned[f.k] && !QUIET) { st.warned[f.k] = true; toast(`⚠ Magasin : plus que ${st.fam[f.k]} kit${st.fam[f.k] > 1 ? 's' : ''} de ${f.n.toLowerCase()}, aucune commande en cours`, 'badt'); }
    if (!low) st.warned[f.k] = false;
  }
}

function splitJob(j) {   // mode Réaliste : le train démonté devient des pièces, chacune avec son parcours jusqu'au remontage
  const rest = j.ops.slice(1), cut = rest.indexOf('rem'), upto = cut >= 0 ? rest.slice(0, cut + 1) : rest;
  S.kits[j.wo] = {n: LOTS.length, got: [], mid: null, at: S.day, after: cut >= 0 ? rest.slice(cut + 1) : [], base: Object.assign({}, j)};
  for (const L of LOTS) S.jobs.push(Object.assign({}, j, {id: S.nid++, kind: 'part', part: L.n, lot: L.k, ops: L.ops.concat('rem'), state: 'ready', disc: [], tl: [], trips: [], trace: [], dist: 0, admKey: null, readyAt: S.day, lastMid: j.lastMid || null}));
  j.state = 'gone';
}
function kitArrive(j, m) {   // une pièce arrive au remontage : on attend le kit complet
  const k = S.kits[j.wo]; if (!k) return false;
  k.got.push(j.id); j.state = 'kit'; k.mid = m.id; j.kitAt = S.day;
  if (j.tl) j.tl.push({op: 'kitr', r: j.readyAt != null ? j.readyAt : S.day, a: j.assignAt != null ? j.assignAt : S.day, q: S.day, s: S.day, e: S.day});   // dernier trajet : vers le kitting
  if (k.got.length < k.n) return true;
  const parts = k.got.map(J).filter(Boolean);
  // le rapport retient le lot le plus long (celui qui complète le kit) pour expliquer la phase « lots »
  const crit = {lot: lotOf(j) ? lotOf(j).n : '', tl: (j.tl || []).slice()}, t0 = k.at != null ? k.at : (k.base.readyAt || S.day);
  const tl = (k.base.tl || []).concat([{op: 'lots', r: t0, e: S.day, crit}]);
  const t = Object.assign({}, k.base, {id: S.nid++, kind: 'train', part: null, ops: ['rem'].concat(k.after), state: 'queue', disc: parts.flatMap(p => p.disc),
    joints: parts.some(p => p.joints), toStock: parts.some(p => p.toStock) || k.base.toStock, tl, readyAt: S.day, assignAt: S.day, qAt: S.day, trips: (k.base.trips || []).concat(j.trips || []),
    lots: parts.map(p => ({k: p.lot, tl: p.tl || [], tr: p.trace || [], s: t0, e: p.kitAt, d: Math.round(p.dist || 0)})), lastMid: m.id});
  if (t.toStock) { t.oid = null; t.client = null; }
  for (const p of parts) p.state = 'gone';
  S.jobs.push(t); m.q.push(t.id); m.q.sort((x, y) => prio(J(y)) - prio(J(x))); delete S.kits[j.wo];
  return true;
}

// --- Challenge : aléas, bilan mensuel, retraite d'Andréas ---
function genEvent() {
  const f = (1 + S.day / 1200) * (S.level >= 2 ? 1.3 : 1), c = (n) => Math.round(n * f), pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const busy = S.machines.filter(m => (m.job || m.q.length) && S.day >= (m.down || 0)), waiting = S.jobs.filter(j => j.state === 'wait' && j.waitKind === 'piece'), queued = S.machines.filter(m => m.q.length >= 3);
  const kinds = []; if (busy.length) kinds.push('panne', 'panne', 'absence'); if (waiting.length) kinds.push('fourn'); if (queued.length) kinds.push('audit');
  if (!kinds.length) return null;
  const k = pick(kinds);
  if (k === 'panne') { const m = pick(busy), d = MT[m.t];
    return {k, mid: m.id, who: chief(), title: `Panne · ${d.name}`, text: `${d.name} vient de tomber en panne. ${m.q.length ? `<b>${m.q.length} train${m.q.length > 1 ? 's' : ''}</b> attendent derrière.` : ''} Qu’est-ce qu’on fait ?`,
      opts: [{id: 'express', t: 'Réparation express', s: 'Technicien sur place · arrêt 5 j', cost: c(d.cost * .6), tag: 't-w'}, {id: 'std', t: 'Réparation standard', s: 'Pièce sous 30 jours · arrêt 25 j', cost: c(d.cost * .2), tag: 't-civ'},
        {id: 'degrade', t: 'Tourner en mode dégradé', s: 'Cadence −50 % pendant 40 j · 1 chance sur 3 de casse (50 j d’arrêt)', cost: 0, tag: 't-aog', risky: true}]}; }
  if (k === 'absence') { const m = pick(busy), d = MT[m.t];
    return {k, mid: m.id, who: chief(), title: `Opérateur absent · ${d.short}`, text: `L’opérateur du poste ${d.short} est absent pour vingt jours. Le poste tournera à mi-cadence.`,
      opts: [{id: 'hs', t: 'Heures supplémentaires', s: 'Un collègue le remplace · cadence normale', cost: c(4), tag: 't-civ'}, {id: 'accept', t: 'Faire avec', s: 'Cadence −50 % pendant 20 j', cost: 0, tag: 't-w'}]}; }
  if (k === 'fourn') { const j = pick(waiting);
    return {k, jid: j.id, who: 'arnaud', title: 'Pièce en retard chez le fournisseur', text: `La pièce neuve pour le train ${j.client ? CLIENTS[j.client].name : 'du stock'} (${PROGS[j.prog].name}) aura <b>30 jours de retard</b>.`,
      opts: [{id: 'express', t: 'Transport express', s: 'Retard ramené à 5 j', cost: c(6), tag: 't-w'}, {id: 'accept', t: 'Accepter le retard', s: '+30 jours d’attente', cost: 0, tag: 't-aog'}]}; }
  const m = pick(queued), d = MT[m.t];
  return {k: 'audit', mid: m.id, who: 'laurent', title: 'Audit surprise', text: `Laurent passe à l’improviste : <b>${m.q.length} trains</b> s’entassent devant ${d.name}. « Risque de mélange et d’erreur de traçabilité. »`,
    opts: [{id: 'plan', t: 'Plan d’action immédiat', s: 'Rangement, étiquetage, point qualité', cost: c(8), tag: 't-civ'}, {id: 'ignore', t: 'Ignorer l’observation', s: '−3 de satisfaction chez tous les clients', cost: 0, tag: 't-aog'}]};
}
function resolveEvent(choice) {
  const e = S.event; if (!e) return; const o = e.opts.find(x => x.id === choice); if (!o) return;
  if (o.cost) S.money -= o.cost;
  const m = e.mid ? M(e.mid) : null, j = e.jid ? J(e.jid) : null;
  if (e.k === 'panne' && m) { if (choice === 'express') m.down = S.day + 5; else if (choice === 'std') m.down = S.day + 25; else { m.slow = S.day + 40; if (Math.random() < .33) { m.down = S.day + 50; toast(`💥 Casse totale : ${MT[m.t].name} arrêté 50 jours`, 'badt'); } } }
  if (e.k === 'absence' && m && choice === 'accept') m.slow = S.day + 20;
  if (e.k === 'fourn' && j) j.waitUntil += choice === 'express' ? 5 : 30;
  if (e.k === 'audit' && choice === 'ignore') for (const k of CK) S.rep[k] = Math.max(0, S.rep[k] - 3);
  S.event = null;
}
function chief() { return S && S.retired ? 'mickael' : 'andreas'; }   // qui conseille au quotidien (Mickael après le départ d'Andréas)
function retire() {   // pot de départ : la partie continue, en plus exigeant
  S.retired = true; S.retirePending = false; S.level = 2; S.money += 100;
  for (const k of CK) S.rep[k] = Math.min(100, S.rep[k] + 5);
}
function challengeTick() {
  if (!S.tuto.done) return null;
  if (S.month && S.day >= S.month.start + 30 && !S.report) { if (monthEnd()) return 'report'; }
  if (S.retirePending && !S.report && !S.event) return 'retire';
  if ((S.alv || 1) >= 4 && (S.opts || {}).events !== false && !S.event && S.day >= S.nextEv) {
    S.nextEv = S.day + (S.level >= 2 ? 40 + Math.random() * 30 : 60 + Math.random() * 40);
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
function rebalance() {
  const byT = {}, ld = m => m.q.length + (m.job ? 1 : 0) + S.lifts.filter(l => l.tgt && l.tgt.mid === m.id).length;
  for (const m of S.machines) if (!m.lock && !(S.day < (m.down || 0)) && served(m)) (byT[m.t] = byT[m.t] || []).push(m);
  for (const t in byT) {
    const ms = byT[t]; if (ms.length < 2) continue; ms.sort((a, b) => ld(b) - ld(a)); const A = ms[0], B = ms[ms.length - 1];
    if (!A.q.length || ld(A) - ld(B) < 2) continue;
    const jid = A.q[A.q.length - 1], j = J(jid); if (!j || j.kind === 'part' || j.state !== 'queue') continue;
    A.q.pop(); const [cx, cy] = machineCenter(A); j.px = cx; j.py = cy; j.state = 'ready'; j.readyAt = S.day; j.qAt = null; j.rebal = (j.rebal || 0) + 1;
    if (!QUIET) toast(`⇄ Délestage ${MT[t].short} : un train en file part vers le poste le moins chargé`);
  }
}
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
  S.money -= (.04 + .012 * S.machines.length + .012 * S.lifts.length) * dt;   // frais fixes : personnel, énergie, entretien
  for (const j of S.jobs) {
    if ((j.state === 'arrive' || j.state === 'wait') && S.day >= j.waitUntil) { if (j.state === 'wait' && j.tl) j.tl.push({op: j.waitKind === 'adm' ? 'adm' : 'piece', f: j.ops[0], r: j.waitAt != null ? j.waitAt : j.waitUntil, e: S.day}); if (j.waitKind === 'adm') j.admKey = j.ops.join(); if (j.state === 'arrive' && !QUIET) TRK.push({id: j.id, d: S.day}); j.waitKind = null; j.state = 'ready'; j.readyAt = S.day; }
    if (j.state === 'lib' && S.day >= j.waitUntil) { j.ops.shift(); finishJob(j); }
    if (j.state === 'crane' && j.crane) {
      const c = j.crane, k = Math.min(1, (S.day - c.t0) / Math.max(.001, c.t1 - c.t0)); j.px = c.from[0] + (c.to[0] - c.from[0]) * k; j.py = c.from[1] + (c.to[1] - c.from[1]) * k;
      if (k >= 1) { const m = M(c.mid); if (j.trips) j.trips.push({from: j.last, to: m ? MT[m.t].short : '?', d: Math.round(c.d), crane: true}); j.qAt = S.day; j.crane = null;
        if (!m) j.state = 'ready'; else if (j.kind === 'part' && m.t === 'rem') { [j.px, j.py] = outPos(m); kitArrive(j, m); } else { m.q.push(j.id); j.state = 'queue'; m.q.sort((x, y) => prio(J(y)) - prio(J(x))); } }
    }
  }
  S.jobs = S.jobs.filter(j => j.state !== 'gone');
  // affectation des chariots (priorité aux urgences)
  const ready = S.jobs.filter(j => j.state === 'ready').sort((a, b) => prio(b) - prio(a) || a.created - b.created);
  for (const j of ready) {
    if (j.state !== 'ready') continue;   // déjà parti dans le convoi d'un autre lot
    // attente de lancement (dossier, gamme, contrôle) avant chaque opération : réduite par l'arbre Méthodes et le niveau des postes
    if (j.admKey !== j.ops.join() && j.ops.length) {
      let w = admWait(j, j.ops[0]); j.admKey = j.ops.join();
      if (j.kind === 'part') { const A = S.admWo || (S.admWo = {}), key = j.wo + ':' + j.ops[0]; if (A[key] != null) w = Math.max(0, A[key] - S.day); else A[key] = S.day + w; }   // un seul dossier par train et par opération
      if (w > .05) { j.state = 'wait'; j.waitKind = 'adm'; j.waitAt = S.day; j.waitUntil = S.day + w; continue; } }
    const tg = target(j);
    if (!tg) { j.missing = j.ops[0]; continue; }
    j.missing = null;
    if (tg.mid) {   // même secteur couvert par un pont roulant : transfert par le pont, sans chariot
      const s1 = craneAt(Math.floor(j.px / T), Math.floor(j.py / T)), tm = M(tg.mid), s2 = tm ? craneAt(...mCenterTile(tm)) : null;
      if (s1 && s1 === s2) {
        S.craneBusy = S.craneBusy || {}; if (S.day < (S.craneBusy[s1.id] || 0)) { j.waitLift = true; continue; }
        const d = Math.hypot(tg.x - j.px, tg.y - j.py) / T, t1 = S.day + (.03 + d / 400) * TK; S.craneBusy[s1.id] = t1;
        j.waitLift = false; j.state = 'crane'; j.assignAt = S.day; if (j.readyAt == null) j.readyAt = S.day; j.crane = {s: s1.id, from: [j.px, j.py], to: [tg.x, tg.y], t0: S.day, t1, mid: tg.mid, d}; traceAdd(j, j.lastMid || null, tg.mid, [[j.px, j.py], [tg.x, tg.y]], true);
        continue;
      }
    }
    const l = j.kind === 'part' ? (freeLift(j.px, j.py, 'cart') || freeLift(j.px, j.py, 'lift')) : freeLift(j.px, j.py, 'lift');   // les lots prennent un petit chariot, ou un élévateur libre
    if (!l) { j.waitLift = true; continue; }
    j.waitLift = false; j.state = 'assigned'; j.assignAt = S.day; if (j.readyAt == null) j.readyAt = S.day;
    l.st = 'pick'; l.job = j.id; l.tgt = tg; l.path = route([l.x, l.y], [j.px, j.py]); l.with = [];
    if (j.kind === 'part') for (const o of ready) if (o !== j && o.state === 'ready' && o.kind === 'part' && o.wo === j.wo && o.ops[0] === j.ops[0] && o.admKey === o.ops.join() && Math.abs(o.px - j.px) + Math.abs(o.py - j.py) < T * 1.5 && l.with.length < 4) {
      o.waitLift = false; o.state = 'assigned'; o.assignAt = S.day; if (o.readyAt == null) o.readyAt = S.day; l.with.push(o.id); }
  }
  // déplacement des chariots
  S.lifts.forEach((l, i) => {
    const j = l.job ? J(l.job) : null;
    const v = (l.type === 'cart' ? CART_TPD : LIFT_TPD) * T * dt * (j && j.fast ? 3 : 1);
    if (l.st === 'idle') { l.idleT += dt; if (l.idleT > 6) { const p = PARK(i); if (Math.abs(l.x - p[0]) + Math.abs(l.y - p[1]) > 4) { l.st = 'park'; l.path = route([l.x, l.y], p); } else l.idleT = -1e9; } return; }
    const x0 = l.x, y0 = l.y, done = moveLift(l, v);
    if (l.st === 'carry' && j) { const dd = (Math.abs(l.x - x0) + Math.abs(l.y - y0)) / T; for (const o of [j].concat((l.with || []).map(J).filter(Boolean))) { o.px = l.x; o.py = l.y; o.dist = (o.dist || 0) + dd; o.legD = (o.legD || 0) + dd; } }
    if (!done) return;
    if (l.st === 'park') { l.st = 'idle'; l.idleT = -1e9; return; }
    if (l.st === 'pick') {
      if (!j) { l.st = 'idle'; l.idleT = 0; l.job = null; l.tgt = null; return; }
      j.state = 'carried'; l.st = 'carry'; l.path = route([l.x, l.y], [l.tgt.x, l.tgt.y]); for (const o of (l.with || []).map(J)) if (o) o.state = 'carried';
      { const pts = [[l.x, l.y]].concat(l.path); for (const o of [j].concat((l.with || []).map(J)).filter(Boolean)) traceAdd(o, o.lastMid || null, l.tgt.mid, pts); }
      return;
    }
    if (l.st === 'carry') {
      const grp = [j].concat((l.with || []).map(J)).filter(Boolean);
      for (const j of grp) {
        if (l.tgt.mid && j.lastMid && (j.legD || 0) > 25 && !S.longTrip && M(j.lastMid) && !(S.chap && S.chap.done && S.chap.done.allees)) S.longTrip = {a: j.lastMid, b: l.tgt.mid, d: Math.round(j.legD)};   // chapitre « allées »
        if (j.trips) { const tm = l.tgt.mid === null ? null : M(l.tgt.mid); j.trips.push({from: j.last, to: tm ? MT[tm.t].short : 'Expédition', d: Math.round(j.legD || 0)}); j.legD = 0; j.qAt = S.day; }
        if (l.tgt.mid === null) { j.state = 'lib'; j.waitUntil = S.day + (j.fast ? .7 : 2); [j.px, j.py] = EXPP; }
        else { const m = M(l.tgt.mid); if (!m) { j.state = 'ready'; } else if (j.kind === 'part' && m.t === 'rem') { [j.px, j.py] = outPos(m); kitArrive(j, m); } else { m.q.push(j.id); j.state = 'queue'; m.q.sort((x, y) => prio(J(y)) - prio(J(x))); } }
      }
      l.st = 'idle'; l.idleT = 0; l.job = null; l.tgt = null; l.with = [];
    }
  });
  // machines
  for (const m of S.machines) {
    if (!m.job && m.q.length && m.t === 'rem' && S.mode === 'realiste') {   // le remontage démarre seulement avec un kit de composants complet
      const qi = m.q.findIndex(id => { const x = J(id); return x && (x.kitOk || kitTake(x)); });
      m.waitKit = qi < 0; if (qi < 0) continue; if (qi > 0) m.q.unshift(m.q.splice(qi, 1)[0]);
    }
    if (!m.job && m.q.length) {
      const j = J(m.q.shift()); if (!j) continue;
      m.job = j.id; j.state = 'proc'; m.prog = 0; j.procAt = S.day;
      const op = j.ops[0];
      m.need = MT[m.t].days * PROGS[j.prog].f * (j.kind === 'part' ? lotOf(j).w * RL_SPEED : 1) * (op === 'rem' && j.joints ? 1.3 : 1) / (1 + .3 * (m.lvl - 1)) * (j.fast ? 1 / 3 : 1) * ((m.t === 'dem' || m.t === 'rem') && !craneAt(...mCenterTile(m)) ? 1.25 : 1) * toolMul();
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
          j.readyAt = S.day; j.assignAt = null; j.qAt = null; j.last = MT[m.t].short; j.lastMid = m.id;
          if (op === 'cnd') discoveries(j);
          if (op === 'ess' && !j.retouche && !j.tutoJob && j.kind === 'train') {   // essais : fuite détectée → retouche au remontage
            const lv = S.machines.reduce((a, x) => a + x.lvl, 0) / Math.max(1, S.machines.length), risk = .14 * qualMul() * (lv >= 2.5 ? .5 : (lv >= 1.5 ? .75 : 1));
            if (Math.random() < risk) { j.ops.splice(1, 0, 'rem', 'ess'); j.retouche = 1; if (!QUIET) toast(`🔧 Essais : fuite au vérin sur un train ${PROGS[j.prog].name}, retour au remontage (retouche)`, 'badt'); }
          }
          if (op === 'dem' && S.mode === 'realiste' && j.kind === 'train') splitJob(j);
          else j.ops.shift();
        }
      }
    } else m.util += (0 - m.util) * Math.min(1, dt * .8);
  }
  // déplacements et ventes programmés en mode plan : appliqués dès que le poste est libre
  for (const m of S.machines.slice()) if (m.pend && !m.job && !m.q.length && !S.lifts.some(l => l.tgt && l.tgt.mid === m.id) && !S.jobs.some(j => j.state === 'crane' && j.crane && j.crane.mid === m.id)) applyPend(m);
  // chantiers et audits
  for (const b of BAYS) { const st = S.bays[b.id]; if (st.end !== null && S.day >= st.end) { st.open = true; st.end = null; toast(`🏗️ Travée ${b.id} aménagée : nouvel espace disponible`, 'good'); snd('cash'); } }
  for (const k in S.audits) if (S.day >= S.audits[k]) { delete S.audits[k]; S.unlocked[k] = true; toast(`🧾 Agrément obtenu : ${PROGS[k].name} · un client te propose déjà un contrat`, 'good'); snd('cash'); S.newProg = {k, n: 2}; if (S.offersOn) genContractOffer({prog: k, type: 'cad'}); }
  // commandes et offres
  // délestage : un train en file passe vers un poste du même type moins chargé
  if (S.day >= (S.nextBal || 0)) { S.nextBal = S.day + 1; rebalance(); if (S.mode === 'realiste') { storeDay(); if (S.admWo && Object.keys(S.admWo).length > 200) { const live = new Set(S.jobs.map(j => j.wo)); for (const k in S.admWo) if (!live.has(+k.split(':')[0])) delete S.admWo[k]; } } }
  // contrats : commandes automatiques et appels d'offres
  contractTick();
  S.orders = S.orders.filter(o => o.status !== 'done' || S.jobs.some(j => j.oid === o.id)).slice(-80);
}
const prio = j => (j ? (j.fast ? 3 : 0) + (j.urgent ? 3 : 0) + (j.prio || 0) : 0);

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

// =====================================================================
// 3b. CONTRATS, SATISFACTION, ÉTOILES ET PROGRESSION (lot « Contrats & progression »)
// =====================================================================
const TK = 10;            // échelle du temps : 1 jour = 3 s, les durées physiques sont ×10 par rapport à la V2
const ADM0 = 15;          // attente de lancement par opération (gamme, dossier, contrôle d'entrée) au départ, en jours
const PART0 = 45;         // délai d'une pièce neuve au départ, en jours

// --- satisfaction client (S.rep, 0–100) : 5 paliers ---
const TIERS = [{k: 'Rupture', min: 0, col: '#ff6b6b'}, {k: 'Vigilance', min: 25, col: '#f3b23f'}, {k: 'Stable', min: 45, col: '#7fb0e6'}, {k: 'Fidèle', min: 70, col: '#35c98a'}, {k: 'Partenaire', min: 88, col: '#b48cff'}];
const TIER_FX = ['Contrats résiliés', 'Pénalités ×2 · volume réduit de 30 %', 'Conditions normales', 'Prix +5 % · renouvellement probable', 'Prix +10 % · bonus de fin de contrat'];
const tierOf = v => { let t = 0; TIERS.forEach((x, i) => { if (v >= x.min) t = i; }); return t; };
const priceMul = k => [1, 1, 1, 1.05, 1.1][tierOf(S.rep[k])];

// --- contrats ---
const CTYPE = {
  cad:  {k: 'Cadencé',      tag: 't-cad',  d: 'commandes régulières',     lv: 1},
  camp: {k: 'Campagne',     tag: 't-camp', d: 'un pic de commandes',      lv: 4},
  dem:  {k: 'À la demande', tag: 't-dem',  d: 'commandes irrégulières, AOG possibles', lv: 4},
  flo:  {k: 'Flotte',       tag: 't-flo',  d: 'plusieurs programmes',     lv: 4},
  ponct: {k: 'Ponctuelle',   tag: 't-pon',  d: 'commande isolée',          lv: 1, iso: true},
  urg:  {k: 'Urgente',      tag: 't-dem',  d: 'commande isolée, délai court', lv: 2, iso: true},
};
const isPonct = o => !!(CTYPE[o.type] && CTYPE[o.type].iso);
const TATF = [1.9, 1.45, 1.2, 1.0];   // exigence de délai des clients : elle se resserre quand l'atelier prouve qu'il fait mieux (paliers de TAT)
const tatReq = (prog, k = 1) => Math.max(30, Math.round(PROGS[prog].tat * TATF[Math.min(3, S.pal || 0)] * k / 5) * 5);

// --- progression ---
const LV = [0, 0, 400, 1100, 2200, 3800];          // expérience pour atteindre chaque niveau d'atelier
const LVINFO = {
  1: {n: 'Premiers trains', d: 'Postes, flux, contrats cadencés, étoiles'},
  2: {n: 'Clients', d: 'Séries à l’heure, satisfaction client', who: 'mickael', t: 'Niveau 2 ! Nos clients nous regardent : chaque compagnie a désormais une <b>jauge de satisfaction</b>, qui change ses prix et ses renouvellements. Et chaque livraison à l’heure allonge ta <b>série</b> : +2 % de gain par train, jusqu’à +20 %.'},
  3: {n: 'Amélioration continue', d: 'Objectifs du mois, arbre Méthodes · Outillages · Appro', who: 'vincent', t: 'Niveau 3 ! Christophe et moi pouvons enfin travailler les <b>gammes</b>. Dans <b>Menu</b>, l’<b>arbre d’améliorations</b> s’ouvre, et Mickael te fixera <b>3 objectifs par mois</b>. Chaque objectif atteint rapporte un point d’amélioration.'},
  4: {n: 'Pression', d: 'Campagnes, commandes à la demande, flottes, imprévus', who: 'arnaud', t: 'Niveau 4 ! On joue dans la cour des grands : contrats de <b>campagne</b>, commandes <b>à la demande</b> avec des AOG, <b>flottes</b> multi-programmes… et les <b>imprévus</b> commencent. Garde des rotables en stock !'},
  5: {n: 'Expansion', d: 'Records, nouvelles travées', who: 'andreas', t: 'Niveau 5. Les <b>travées A et B</b> peuvent être aménagées, et tes <b>records</b> comptent désormais. Je n’ai plus grand-chose à t’apprendre… presque.'},
};
const PALIERS = [{k: 'Débutant', v: 200}, {k: 'Confirmé', v: 120}, {k: 'Expert', v: 80}, {k: 'Maîtrise', v: 45}];
const TREE = {
  met: {n: 'Méthodes', who: 'vincent', nodes: [['Gammes standardisées', 'Attentes de lancement −40 %'], ['Dossiers pré-remplis', 'Attentes de lancement −70 %'], ['Lancement en flux tiré', 'Attentes de lancement −90 %']]},
  out: {n: 'Outillages', who: 'vurpi', nodes: [['Kits d’outillage', 'Réalisation −10 % · retouches −40 %'], ['Changements rapides', 'Réalisation −20 % · retouches −65 %'], ['Outillages dédiés', 'Réalisation −30 % · retouches −85 %']]},
  app: {n: 'Approvisionnement', who: 'arnaud', nodes: [['Stock de pièces critiques', 'Pièce neuve : 45 → 25 j'], ['Contrats fournisseurs', 'Pièce neuve : 25 → 12 j'], ['Kitting anticipé', 'Pièce neuve : 12 → 4 j']]},
};
const TREE_COST = [[1, 30], [2, 70], [3, 130]];
const tr = k => (S.tree && S.tree[k]) || 0;
const methMul = () => [1, .6, .3, .1][tr('met')];
const toolMul = () => [1, .9, .8, .7][tr('out')];
const qualMul = () => [1, .6, .35, .15][tr('out')];
const partLead = () => Math.round(PART0 * [1, .55, .27, .09][tr('app')]);

// attente de lancement avant une opération (dossier, gamme, contrôle d'entrée) : le principal levier du TAT
function admWait(j, op) {
  const p = PROGS[j.prog]; let w = ADM0 * (.55 + .25 * p.size) * methMul() * (op === 'lib' ? .5 : 1);
  const t = OP2MT[op]; if (t) { const lv = Math.max(1, ...S.machines.filter(m => m.t === t).map(m => m.lvl)); w *= [1, .85, .7][lv - 1]; }
  if (j.tutoJob) w *= .15; else if (j.fast) w /= 3;
  if (j.urgent) w *= .5;
  return w;
}

// --- appels d'offres ---
function genContractOffer(o = {}) {
  const alv = S.alv || 1, progs = PK.filter(k => S.unlocked[k]);
  const types = Object.keys(CTYPE).filter(t => !CTYPE[t].iso && CTYPE[t].lv <= alv && (t !== 'flo' || progs.length >= 2));
  const type = o.type || types[Math.floor(Math.random() * types.length)];
  const w = progs.map(k => 1 + PROGS[k].size * .5); let x = Math.random() * w.reduce((a, b) => a + b, 0), prog = progs[0];
  for (let i = 0; i < progs.length; i++) { x -= w[i]; if (x <= 0) { prog = progs[i]; break; } }
  if (!o.prog && S.newProg && S.newProg.n > 0 && S.unlocked[S.newProg.k]) { prog = S.newProg.k; S.newProg.n--; }
  if (o.prog) prog = o.prog;
  const p = PROGS[prog];
  let pl = [prog];
  if (type === 'flo') { const other = progs.filter(k => k !== prog && PROGS[k].mil === p.mil); pl = [prog, other.length ? other[Math.floor(Math.random() * other.length)] : progs.find(k => k !== prog)]; }
  const busy = new Set(S.contracts.filter(c => c.status === 'actif').map(c => c.client));
  let pool = CK.filter(k => !CLIENTS[k].gov && !!CLIENTS[k].mil === p.mil && S.rep[k] >= 25);
  const free = pool.filter(k => !busy.has(k)); if (free.length) pool = free;
  const client = o.client || pool[Math.floor(Math.random() * pool.length)] || 'aa';
  const f = pl.reduce((a, k) => a + PROGS[k].f, 0) / pl.length;
  const base = {cad: 26 + f * 14, camp: 10 + f * 5, dem: 28 + f * 10, flo: 22 + f * 12, ponct: 3, urg: 3}[type];
  const n = {cad: 6 + Math.floor(Math.random() * 7), camp: 4 + Math.floor(Math.random() * 3), dem: 5 + Math.floor(Math.random() * 4), flo: 8 + Math.floor(Math.random() * 5), ponct: 1 + (Math.random() < .4 ? 1 : 0), urg: 1}[type];
  const low = CTYPE[type].iso && loadModel().pct < 70;   // bonus quand l'atelier est sous-chargé
  const pm = {cad: 1, camp: 1.1, dem: 1.15, flo: 1.05, ponct: 1, urg: 1.3}[type] * (o.renew ? 1.05 : 1) * (low ? 1.1 : 1);
  const price = Math.round(pl.reduce((a, k) => a + PROGS[k].price, 0) / pl.length * pm * (.95 + Math.random() * .15) * priceMul(client) * 10) / 10;
  const tat = Math.round(pl.reduce((a, k) => a + tatReq(k, type === 'dem' ? .9 : (type === 'urg' ? .6 : 1)), 0) / pl.length / 5) * 5;
  const margin = Math.round(pl.reduce((a, k) => a + PROGS[k].margin, 0) / pl.length * 100) / 100;
  const off = {id: S.nid++, client, type, progs: pl, n, every: Math.round(base * (.9 + Math.random() * .3) * (S.mode === 'realiste' && !CTYPE[type].iso ? 1.2 : 1)), tat, price, margin, expires: S.day + (CTYPE[type].iso ? 15 : 45), renew: !!o.renew, tuto: !!o.tuto, low};
  S.offers.push(off);
  return off;
}
function signContract(id) {
  const o = S.offers.find(x => x.id === id); if (!o) return;
  S.offers = S.offers.filter(x => x !== o);
  const c = Object.assign({}, o, {launched: 0, done: 0, late: 0, start: S.day, nextAt: S.day + (o.tuto ? 0 : 3), status: 'actif', hist: []});
  delete c.expires; S.contracts.push(c); S.known = S.known || {}; S.known[c.client] = 1;
  snd('cash'); toast(isPonct(c) ? `🤝 Commande ${CTYPE[c.type].k.toLowerCase()} signée : ${CLIENTS[c.client].name}, ${c.n} train${c.n > 1 ? 's' : ''}` : `🤝 Contrat signé avec ${CLIENTS[c.client].name} : ${c.n} trains, ${CTYPE[c.type].k.toLowerCase()}`, 'good');
  contractTick(); emit('launch', c);
}
// échange direct : une commande unitaire servie tout de suite par le stock de rotables ; les trains du client reviennent réviser pour le stock
const exchOk = o => isPonct(o) && o.progs.length === 1 && (S.stock[o.progs[0]] || 0) >= o.n;
const exchPay = o => Math.round(gainOf(o) * (o.type === 'urg' ? 1.2 : 1) * 10) / 10;
function exchangeOffer(id) {
  const o = S.offers.find(x => x.id === id); if (!o || !exchOk(o)) return;
  const k = o.progs[0], pay = exchPay(o) * o.n; S.offers = S.offers.filter(x => x !== o);
  S.stock[k] -= o.n; S.money += pay; S.stats.revenue += pay; S.stats.delivered += o.n; S.rep[o.client] = Math.min(100, S.rep[o.client] + (o.type === 'urg' ? 3 : 2));
  if (S.month) { S.month.del += o.n; S.month.ontime += o.n; S.month.rev += pay; }
  S.known = S.known || {}; S.known[o.client] = 1;
  for (let i = 0; i < o.n; i++) spawnJob(null, {prog: k, toStock: true, waitUntil: S.day + 2 + i});
  anim('out', CLIENTS[o.client].col, `Échange +${fmt(pay)}`); snd('cash');
  toast(`🔁 Échange direct ${CLIENTS[o.client].name} : ${o.n} rotable${o.n > 1 ? 's' : ''} expédié${o.n > 1 ? 's' : ''} (+${fmt(pay)}). Son train rejoindra le stock après révision`, 'good');
}
function declineContract(id) { S.offers = S.offers.filter(x => x.id !== id); snd('click'); }

// --- commandes automatiques des contrats ---
function contractTick() {
  if (S.tuto.done && !S.offersOn) { S.offersOn = true; S.nextOffer = S.day + 40; S.nextPonct = S.day + 12; if (S.offers.length < 2) { genContractOffer({type: 'cad'}); genContractOffer({type: 'cad'}); } }
  for (const c of S.contracts) {
    if (c.status !== 'actif') continue;
    while (c.launched < c.n && S.day >= c.nextAt) {
      const vig = tierOf(S.rep[c.client]) === 1;
      if (vig && c.launched % 3 === 2) { c.n--; c.nextAt += c.every; toast(`📉 ${CLIENTS[c.client].name} réduit ses volumes (satisfaction « Vigilance »)`, 'badt'); continue; }
      const prog = c.progs[c.launched % c.progs.length];
      let aog = c.type === 'dem' && Math.random() < .3;
      if (aog && (S.stock[prog] || 0) > 0) {   // AOG servie par le stock d'échange : le train endommagé arrive pour rejoindre le stock
        S.stock[prog]--; const prime = Math.round(c.price * c.margin * 1.3 * 10) / 10; S.money += prime; S.stats.revenue += prime; S.rep[c.client] = Math.min(100, S.rep[c.client] + 3);
        c.launched++; c.done++; spawnJob(null, {prog, toStock: true, waitUntil: S.day + 2});
        anim('out', CLIENTS[c.client].col, `AOG +${fmt(prime)}`); toast(`🚨 AOG ${CLIENTS[c.client].name} : train d’échange expédié depuis le stock (+${fmt(prime)})`, 'good'); snd('cash');
      } else {
        const tat = aog ? Math.round(c.tat * .5 / 5) * 5 : c.tat;
        const o = {id: S.nid++, client: c.client, prog, qty: 1, price: c.price, margin: c.margin, tat, pen: 1, type: aog ? 'aog' : 'normal', urgent: aog, status: 'encours', deadline: S.day + tat, delivered: 0, cid: c.id, pos: c.launched + 1, tuto: c.tuto && c.launched === 0};
        S.orders.push(o); c.launched++;
        spawnJob(o, {waitUntil: S.day + (o.tuto ? .5 : 2), urgent: aog});
        if (!QUIET) { toast(aog ? `🚨 AOG ${CLIENTS[c.client].name} : train urgent, TAT ${tat} j (pas de rotable en stock)` : `🛬 ${CLIENTS[c.client].name} : train ${o.pos}/${c.n} en route vers la réception`, aog ? 'badt' : ''); }
      }
      c.nextAt += c.type === 'dem' ? c.every * (.35 + Math.random() * 1.3) : c.every;
    }
  }
  // nouveaux appels d'offres
  if (S.offersOn) {
    S.offers = S.offers.filter(o => o.tuto || S.day <= o.expires);
    const max = (S.alv || 1) >= 2 ? 3 : 2;
    if (S.day >= S.nextOffer) { if (S.offers.filter(o => !isPonct(o)).length < max) genContractOffer(); S.nextOffer = S.day + 30 + Math.random() * 30; }
    if (S.day >= (S.nextPonct || 0)) { if (S.offers.filter(isPonct).length < 2) genContractOffer({type: (S.alv || 1) >= 2 && Math.random() < .35 ? 'urg' : 'ponct'}); S.nextPonct = S.day + 15 + Math.random() * 20; }
  }
}

// --- charge de l'atelier : demande des contrats / capacité des postes ---
const OPP_RL = (() => { const o = {dem: 1, rem: 1, ess: 1}; for (const L of LOTS) for (const op of L.ops) o[op] = (o[op] || 0) + L.w * RL_SPEED; return o; })();   // charge par opération en mode Réaliste (somme des lots)
const OPP = (p) => (S && S.mode === 'realiste' ? OPP_RL : {dem: 1, net: 1, cnd: 1, fin: 1, rem: 1, ess: 1, chr: .3 + (p.mil ? .15 : 0), deg: .3 + (p.mil ? .15 : 0), usi: .6});
function capOf(t, extra = 0) { return S.machines.filter(m => m.t === t).reduce((a, m) => a + 1 + .3 * (m.lvl - 1), 0) + extra; }
function demandOf(c) {
  const D = {}; if (c.status && c.status !== 'actif') return D; if (c.launched !== undefined && c.launched >= c.n) return D;
  const div = isPonct(c) ? 60 / c.n : c.every;   // une commande isolée pèse sur deux mois
  for (const k of c.progs) { const p = PROGS[k], pr = OPP(p); for (const op in pr) { const t = OP2MT[op]; D[t] = (D[t] || 0) + MT[t].days * p.f * toolMul() * pr[op] / c.progs.length / div; } }
  return D;
}
function wipRec() {   // encours conseillé : trains que tes contrats mettent en atelier en même temps (cadence × objectif de TAT), plafonné par la capacité du goulot
  const cs = S.contracts.filter(c => c.status === 'actif' && !(c.launched >= c.n)); if (!cs.length) return null;
  let lt = 0; for (const c of cs) lt += (isPonct(c) ? c.n / 60 : 1 / c.every) * c.tat;
  const L = loadModel().pct / 100; return Math.max(3, Math.round(lt * (L > 1 ? 1 / L : 1)));
}
function trainsPerMonth() { return S.contracts.filter(c => c.status === 'actif').reduce((a, c) => a + (isPonct(c) ? c.n / 2 : 30 / c.every), 0); }
const BKL_H = 60;   // horizon (jours) pour écouler le travail déjà présent dans l'atelier
function backlogOf() {   // jours-poste restant à faire sur les trains et lots déjà dans l'atelier, par type de poste
  const B = {}, add = (j, op, mul) => { const t = OP2MT[op]; if (!t || !MT[t] || !PROGS[j.prog]) return; B[t] = (B[t] || 0) + MT[t].days * PROGS[j.prog].f * toolMul() * mul; };
  const rl = S.mode === 'realiste';
  for (const j of S.jobs) {
    if (j.state === 'gone' || j.state === 'lib' || j.state === 'kit') continue;
    if (j.kind === 'part') { const L = lotOf(j); if (L) for (const op of j.ops) if (op !== 'rem') add(j, op, L.w * RL_SPEED); continue; }
    if (rl && j.ops.includes('dem')) { add(j, 'dem', 1); for (const op in OPP_RL) if (!['dem', 'rem', 'ess'].includes(op)) add(j, op, OPP_RL[op]); for (const op of j.ops) if (op === 'rem' || op === 'ess') add(j, op, 1); continue; }
    for (const op of j.ops) add(j, op, 1);
    if (!rl && j.ops.includes('cnd')) { const pr = OPP(PROGS[j.prog]); for (const op of ['chr', 'deg', 'usi']) add(j, op, pr[op]); }   // pas encore contrôlé : opérations probables
  }
  for (const v of lotsTrains()) for (const op of v.ops) add(v, op, 1);   // trains démontés : remontage et essais à venir
  return B;
}
function loadModel(extra, addT) {   // charge = max(demande des contrats, travail déjà dans l'atelier à écouler sur BKL_H jours)
  const D = {}; for (const c of S.contracts.concat(extra ? [extra] : [])) { const d = demandOf(c); for (const t in d) D[t] = (D[t] || 0) + d[t]; }
  const B = backlogOf(), E = {}, H = Math.max(BKL_H, .6 * (tatAvg() || 150));   // l'encours s'écoule sur ~60 % d'un TAT for (const t in extra ? demandOf(extra) : {}) E[t] = 1;
  let pct = 0, goul = null; const by = {}, bk = {};
  for (const t of new Set(Object.keys(D).concat(Object.keys(B)))) { const cap = capOf(t, t === addT ? 1 : 0), vd = cap ? (D[t] || 0) / cap : Infinity, vb = cap ? (B[t] || 0) / H / cap : Infinity;
    const v = Math.max(vd, vb + (extra && E[t] && vb > vd ? demandOf(extra)[t] / cap : 0)); by[t] = v; bk[t] = vb > vd; if (v > pct) { pct = v; goul = t; } }
  return {pct: pct * 100, t: goul, by, bk, B, H};
}

// --- évaluation d'une livraison : étoiles, série, satisfaction ---
function evalDelivery(j, o) {
  const tat = S.day - j.created, late = S.day > o.deadline, weeks = late ? Math.ceil((S.day - o.deadline) / 7) : 0;
  const annex = tat * o.price * .0005 + (j.dist || 0) * .005, budget = o.price * .1;
  const stars = {d: !late, c: annex <= budget, q: !j.retouche}, ns = (stars.d ? 1 : 0) + (stars.c ? 1 : 0) + (stars.q ? 1 : 0);
  const sat0 = S.rep[o.client], t0 = tierOf(sat0);
  S.streak = late ? 0 : (S.streak || 0) + 1;
  const bonus = (S.alv || 1) >= 2 ? Math.min(.2, .02 * S.streak) : 0;
  const pen = late ? Math.min(.4, .05 * weeks) * o.price * (t0 === 1 ? 2 : 1) : 0;
  const base = gainOf(o) + (budget - annex), pay = Math.max(0, base) * (1 + bonus) - pen;
  S.rep[o.client] = Math.max(0, Math.min(100, sat0 + (late ? -6 - Math.min(6, weeks) : 2 + ns) - (j.retouche ? 1 : 0)));
  const c = o.cid ? S.contracts.find(x => x.id === o.cid) : null;
  if (c) { c.done++; if (late) c.late++; c.hist.push(late ? 'l' : 'd'); }
  if (!j.tutoJob) {
    S.tatLog = S.tatLog || []; S.tatLog.push({d: S.day, t: tat}); S.tatLog = S.tatLog.filter(x => x.d >= S.day - 200);
    S.rec = S.rec || {tat: {}, streak: 0, avg: null}; if (!S.rec.tat[o.prog] || tat < S.rec.tat[o.prog]) S.rec.tat[o.prog] = Math.round(tat); S.rec.streak = Math.max(S.rec.streak, S.streak);
  }
  if (S.month) { S.month.del++; S.month.rev += pay; if (late) S.month.late++; else S.month.ontime++; }
  return {tat, late, weeks, annex, budget, stars, ns, bonus, streak: S.streak, pen, pay, sat0, sat1: S.rep[o.client], c};
}
function afterDelivery(o, ev) {
  const c = ev.c, t1 = tierOf(ev.sat1);
  if (t1 === 0) for (const k of S.contracts) if (k.client === o.client && k.status === 'actif') { k.status = 'resilie'; toast(`💔 ${CLIENTS[o.client].name} résilie son contrat : satisfaction trop basse`, 'badt'); snd('alert'); }
  if (c && c.status === 'actif' && c.done >= c.n) {
    c.status = 'fini';
    if (t1 === 4) { const b = Math.round(c.price * c.n * .03); S.money += b; toast(`🏆 Contrat ${CLIENTS[c.client].name} terminé · statut Partenaire : bonus +${fmt(b)}`, 'good'); }
    else toast(`✅ Contrat ${CLIENTS[c.client].name} terminé (${c.n - c.late}/${c.n} à l’heure)`, 'good');
    if (t1 >= 3) { genContractOffer({client: c.client, type: c.type, prog: c.progs[0], renew: true}); toast(`🔁 ${CLIENTS[c.client].name} propose de renouveler le contrat`, 'good'); }
  }
  addXp(40 + 25 * ev.ns);
  palierCheck();
}

// --- TAT moyen glissant (3 mois) et paliers ---
function tatAvg(win = 90) { const L = (S.tatLog || []).filter(x => x.d >= S.day - win); return L.length ? L.reduce((a, x) => a + x.t, 0) / L.length : null; }
const tatCount = (win = 90) => (S.tatLog || []).filter(x => x.d >= S.day - win).length;
function palierCheck() {
  const a = tatAvg(); if (a == null || tatCount() < 3) return;
  let p = 0; PALIERS.forEach((x, i) => { if (a <= x.v) p = i; });
  S.pal = S.pal || 0; S.palBest = Math.max(S.palBest || 0, S.pal);
  if (p > S.pal) {
    const first = p > S.palBest; S.pal = p; S.palBest = Math.max(S.palBest, p);
    toast(`🏅 Palier de TAT ${first ? 'atteint' : 'retrouvé'} : ${PALIERS[p].k}`, 'good'); snd('cash');
    if (first && S.retired) say('mickael', 'Palier retrouvé. Andréas a envoyé une photo de ses tomates pour fêter ça.', true);
    else if (first) say('andreas', ['', `${Math.round(a)} jours… On avance. Mes tomates, elles, attendent toujours.`, 'Tu vois ce post-it sur mon bureau ? Il est là depuis longtemps. Quarante-cinq…', 'Quarante-cinq jours. Je n’y croyais plus. Si ça tient… je crois que je vais commander des graines.'][p], true);
  } else if (p < S.pal && a > PALIERS[S.pal].v + 4) {   // petite marge pour éviter les allers-retours
    const old = S.pal; S.pal = p; toast(`📉 Palier « ${PALIERS[old].k} » perdu : TAT moyen ${Math.round(a)} j`, 'badt'); snd('alert');
    say(chief(), S.retired ? 'Les trains se remettent à attendre. Regardons ensemble où ça coince.' : 'Hum… les trains se remettent à attendre. Regarde où ça coince, on peut refaire mieux.');
  }
}
function palierNear() {   // la jauge ne s'affiche qu'à l'approche d'un palier (dans un sens ou dans l'autre)
  const a = tatAvg(); if (a == null || tatCount() < 3) return null; const p = S.pal || 0;
  if (p < 3 && a - PALIERS[p + 1].v <= 8) return {k: 'up', d: Math.max(0, Math.ceil(a - PALIERS[p + 1].v)), n: p + 1};
  if (p > 0 && PALIERS[p].v + 4 - a <= 8) return {k: 'down', d: Math.max(0, Math.ceil(PALIERS[p].v + 4 - a)), n: p};
  return null;
}
const palName = i => (i === 3 && (S.palBest || 0) < 2 ? '???' : PALIERS[i].k);
const andreasMood = () => ((S.pal || 0) >= 3 ? 'radieux' : ((S.pal || 0) >= 1 ? 'content' : 'neutre'));
function satAvg() { const ks = Object.keys(S.known || {}); if (!ks.length) return null; return ks.reduce((a, k) => a + S.rep[k], 0) / ks.length; }

// --- expérience et niveaux d'atelier ---
function addXp(n) {
  S.xp = (S.xp || 0) + n;
  while ((S.alv || 1) < 5 && S.xp >= LV[(S.alv || 1) + 1]) {
    S.alv = (S.alv || 1) + 1; S.pts = (S.pts || 0) + 1; const I = LVINFO[S.alv];
    toast(`⭐ Atelier niveau ${S.alv} : ${I.n}`, 'good'); snd('cash');
    if (S.alv === 3 && !S.obj) S.obj = genObjectives();
    say(I.who, I.t, true);
  }
}

// --- objectifs du mois (niveau 3) ---
function genObjectives() {
  const a = tatAvg(), del = Math.max(2, Math.round((S.lastDel || 3) * .9));
  const L = [{k: 'otd', goal: del, t: `Livrer ${del} trains à l’heure`}];
  const x = Math.max(45, Math.floor(((a || 200) * .92) / 5) * 5); L.push({k: 'tat', goal: x, t: `TAT moyen sous ${x} j`});
  const act = S.contracts.filter(c => c.status === 'actif').map(c => c.client), low = act.sort((p, q) => S.rep[p] - S.rep[q])[0];
  const pool = [{k: 'nolate', goal: 1, t: 'Aucun retard ce mois-ci'}, {k: 'streak', goal: (S.streak || 0) + 3, t: `Atteindre une série de ${(S.streak || 0) + 3}`}];
  if (low && S.rep[low] < 90) { const y = Math.min(95, Math.ceil((S.rep[low] + 8) / 5) * 5); pool.push({k: 'sat', c: low, goal: y, t: `${CLIENTS[low].name} au-dessus de ${y} %`}); pool.push({k: 'sat', c: low, goal: y, t: `${CLIENTS[low].name} au-dessus de ${y} %`}); }
  L.push(pool[Math.floor(Math.random() * pool.length)]);
  return L;
}
function objState(o) {   // {v: valeur affichée, ok: atteint, left: reste}
  const m = S.month || {};
  if (o.k === 'otd') return {v: `${m.ontime || 0}/${o.goal}`, ok: (m.ontime || 0) >= o.goal, left: o.goal - (m.ontime || 0)};
  if (o.k === 'tat') { const a = tatAvg(); return {v: a == null ? '–' : `${Math.round(a)} j`, ok: a != null && a <= o.goal, left: a == null ? 9 : (a <= o.goal ? 0 : 2)}; }
  if (o.k === 'nolate') return {v: m.late ? `${m.late} retard${m.late > 1 ? 's' : ''}` : (m.del ? '0 retard' : '–'), ok: !m.late && m.del > 0, left: m.late ? 9 : (m.del ? 0 : 1)};
  if (o.k === 'streak') return {v: `${S.streak || 0}/${o.goal}`, ok: (S.streak || 0) >= o.goal || o.hit, left: o.goal - (S.streak || 0)};
  if (o.k === 'sat') return {v: `${Math.round(S.rep[o.c])} %`, ok: S.rep[o.c] >= o.goal, left: Math.ceil((o.goal - S.rep[o.c]) / 4)};
  return {v: '', ok: false, left: 9};
}

// --- arbre d'améliorations ---
function buyNode(k) {
  const lv = tr(k); if (lv >= 3 || (S.alv || 1) < 3) return false; const [pt, ce] = TREE_COST[lv];
  if ((S.pts || 0) < pt || S.money < ce) return false;
  S.pts -= pt; S.money -= ce; S.tree = S.tree || {met: 0, out: 0, app: 0}; S.tree[k] = lv + 1;
  const nd = TREE[k].nodes[lv]; toast(`🧩 ${TREE[k].n} : ${nd[0]} (${nd[1]})`, 'good'); snd('place');
  say(TREE[k].who, {met: ['Les gammes sont prêtes : moins de papiers, moins d’attente entre deux postes.', 'Dossiers pré-remplis : les trains n’attendent presque plus leur paperasse.', 'Flux tiré : chaque poste prépare le suivant. Les attentes ont fondu.'], out: ['J’ai fait des kits d’outillage ! Enfin… j’en ai fait tomber un, mais il marche.', 'Changements rapides : on passe d’un programme à l’autre en un clin d’œil.', 'Des outillages dédiés pour chaque programme. Elle va être impressionnée, non ?'], app: ['J’ai constitué un stock de pièces critiques. Je respire un peu mieux.', 'Contrats fournisseurs signés : 12 jours pour une pièce neuve. À l’abordage !', 'Kitting anticipé : la pièce attend le train, plus l’inverse.']}[k][lv], true);
  return true;
}

// --- fin de mois (notification) et bilan trimestriel (pause) ---
function monthEnd() {
  const m = S.month, a = tatAvg(), sa = satAvg();
  let okN = 0; const objs = (S.obj || []).map(o => { const st = objState(o); if (st.ok) okN++; return {t: o.t, ok: st.ok, v: st.v}; });
  if (okN) { S.pts = (S.pts || 0) + okN; addXp(150 * okN); }
  if (a != null && a <= 45 && (sa == null || sa >= 70) && tatCount() >= 3) S.serene = (S.serene || 0) + 1; else S.serene = 0;
  palierCheck();
  if (S.rec && a != null && tatCount() >= 3 && (S.rec.avg == null || a < S.rec.avg)) S.rec.avg = Math.round(a);
  const trend = S.tatPrev != null && a != null ? a - S.tatPrev : null; S.tatPrev = a; S.lastDel = m.del;
  if (!S.retired && S.serene >= 6) S.retirePending = true;
  if (!S.retired && S.serene === 2) say('andreas', 'Encore un peu comme ça… et je commence à regarder les graines.', true);
  if (!S.retired && S.serene === 4) say('andreas', 'Je me suis surpris à feuilleter un catalogue de semences. Ne le dis à personne.', true);
  if (!S.retired && S.serene === 5) { say('andreas', 'Dernier mois… Si le bilan est bon, je pose mon casque. Tiens bon !', true); toast('🌱 Andréas : encore un mois serein et il part à la retraite', 'good'); }
  const q = m.n % 3 === 0;
  const line = S.retired ? (a == null ? 'Pas assez de livraisons ce mois-ci pour juger.' : (a <= 45 ? 'On tient le cap d’Andréas. Il serait fier.' : (a <= 60 ? 'Ça reste solide. Gardons un œil sur les files.' : 'Le TAT remonte. Je te prépare la liste des postes qui coincent.')))
    : S.retirePending ? 'Six mois sous les quarante-cinq jours… Je crois que l’atelier est entre de bonnes mains.'
    : (a == null ? 'Pas encore assez de trains livrés pour juger. On continue.' : (a <= 45 ? 'Quarante-cinq jours tenus. Tiens bon, c’est ça qui compte.' : (a <= 80 ? 'Les trains filent. Mes tomates commencent à y croire.' : (a <= 120 ? 'On progresse. Les attentes entre les postes, c’est là que tout se joue.' : 'Un train passe encore beaucoup de temps à attendre chez nous. Regarde les rapports de Mickael.'))));
  const rep = {n: m.n, q, del: m.del, late: m.late, rev: m.rev, tat: a, trend, sat: sa, objs, okN, line, lvl: S.alv, serene: S.serene};
  S.month = {n: m.n + 1, start: S.day, del: 0, late: 0, ontime: 0, rev: 0};
  if ((S.alv || 1) >= 3) S.obj = genObjectives();
  if (q || S.retirePending) { S.report = rep; return true; }
  toast(`📅 Fin du mois ${m.n} · ${m.del} livré${m.del > 1 ? 's' : ''}${m.late ? ` (${m.late} en retard)` : ''}${a != null ? ` · TAT moyen ${Math.round(a)} j` : ''}${objs.length ? ` · objectifs ${okN}/${objs.length}${okN ? ` (+${okN} pt)` : ''}` : ''}`, okN || !m.late ? 'good' : '');
  return false;
}

// --- suivi des trains : code, état, prévision ---
const jOrder = j => (j.oid ? S.orders.find(o => o.id === j.oid) : null);
function jcode(j) { const lot = j.kind === 'part' ? '·' + j.lot : ''; if (!j.client) return 'STK' + lot; const o = jOrder(j); return j.client.toUpperCase() + (o && o.pos ? '·' + o.pos : '') + lot; }
function lotsTrains() {   // mode Réaliste : un train démonté vit sous forme de lots jusqu'au kit complet
  return Object.entries(S.kits || {}).map(([wo, k]) => Object.assign({}, k.base, {id: -wo, wo: +wo, lots: true, state: 'lots', ops: ['rem'].concat(k.after), kitGot: k.got.length}));
}
const trainsAll = () => S.jobs.filter(j => j.kind === 'train').concat(lotsTrains());
function jstat(j) {
  const op = j.ops[0], n = OPN[op] || '';
  if (j.state === 'lots') return {ic: '🧩', c: '#7fb0e6', t: `En lots · ${j.kitGot}/${LOTS.length} au kitting`, s: j.created, k: 'lots'};
  if (j.state === 'queue' && j.kitMiss) return {ic: '🔩', c: '#ff6b6b', t: `Attend un kit : ${j.kitMiss.map(k => FAMS.find(f => f.k === k).n.toLowerCase()).join(', ')}`, s: j.kitMissAt, k: 'kit'};
  if (j.state === 'kit') return {ic: '✓', c: '#35c98a', t: 'Au kitting, attend les autres lots', s: j.qAt, k: 'kitw'};
  if (j.state === 'arrive') return {ic: '🛬', c: '#7fb0e6', t: 'En route vers la réception', s: j.created};
  if (j.state === 'wait' && j.waitKind === 'adm') return {ic: '⧗', c: '#8ea2c4', t: `Lancement · ${n.toLowerCase()}`, s: j.waitAt, k: 'adm'};
  if (j.state === 'wait') return {ic: '📦', c: '#b48cff', t: 'Attente pièce neuve', s: j.waitAt, k: 'piece'};
  if (j.state === 'decide') return {ic: '❗', c: '#ff6b6b', t: 'Décision CND à prendre', s: j.decideAt, k: 'dec'};
  if (j.state === 'queue') return {ic: '☰', c: '#f3b23f', t: `En file · ${n.toLowerCase()}`, s: j.qAt, k: 'queue'};
  if (j.state === 'proc') return {ic: '▶', c: '#35c98a', t: n, s: j.procAt, k: 'proc'};
  if (j.state === 'lib') return {ic: '✍', c: '#35c98a', t: 'Libération Form 1', s: j.qAt};
  if (j.missing) return {ic: '?', c: '#ff6b6b', t: `Poste manquant : ${MT[OP2MT[j.missing]] ? MT[OP2MT[j.missing]].short : ''}`, s: j.readyAt, k: 'miss'};
  return {ic: '🚚', c: '#2f8cff', t: j.waitLift ? 'Attend un chariot' : 'Transport', s: j.readyAt, k: 'lift'};
}
function jEta(j) {   // jours restants estimés jusqu'à la livraison
  if (j.lots) { const ps = S.jobs.filter(p => p.kind === 'part' && p.wo === j.wo && p.state !== 'kit');
    const mp = ps.length ? Math.max(...ps.map(p => jEta(Object.assign({}, p, {ops: p.ops.filter(o => o !== 'rem')})))) : 0;
    return mp + jEta(Object.assign({}, j, {lots: false, state: 'ready', admKey: null})); }
  let d = 0;
  j.ops.forEach((op, i) => {
    const t = OP2MT[op]; let adm = admWait(j, op), pr = 2;
    if (t) { const ms = S.machines.filter(m => m.t === t), sp = ms.length ? Math.max(...ms.map(m => 1 + .3 * (m.lvl - 1))) : 1; pr = MT[t].days * PROGS[j.prog].f * (j.kind === 'part' ? lotOf(j).w * RL_SPEED : 1) * toolMul() / sp / (j.fast ? 3 : 1) + 2.5; }
    if (i === 0) {
      if (j.state === 'wait' && j.waitKind === 'adm') adm = Math.max(0, j.waitUntil - S.day);
      else if (j.state === 'wait') adm += Math.max(0, j.waitUntil - S.day);
      else if (j.state === 'decide') adm += partLead();
      else if (j.admKey === j.ops.join()) adm = 0;
      if (j.state === 'proc') { const m = S.machines.find(x => x.job === j.id); adm = 0; pr = m ? Math.max(0, m.need - m.prog) + 2.5 : pr; }
      if (j.state === 'queue') { const m = S.machines.find(x => x.q.includes(j.id)); adm = 0; if (m) pr += (m.q.indexOf(j.id) + (m.job ? 1 : 0)) * MT[m.t].days * PROGS[j.prog].f * toolMul(); }
    }
    d += adm + pr;
  });
  return d;
}
function jRisk(j) { const o = jOrder(j); if (!o) return null; const eta = jEta(j); return {eta, due: o.deadline, margin: o.deadline - (S.day + eta), late: S.day + eta > o.deadline}; }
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
  const bb = build.on ? document.getElementById('buildbar') : null, mx = 120 / cam.z, top = (build.on ? 150 : 130) / cam.z, bot = ((bb ? bb.offsetHeight : 110) + 40) / cam.z;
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
function ilot(k, x, y, z, tag, n) {   // mode Réaliste : un lot (tige, caisson, palette d'axes, palette de supports, boîte de pièces)
  const pal = (a, b, c, f) => { ishadow(a, b, .8, .62); ibox(a, b, c, .8, .62, .1, '#b08050', '#c49264'); f(a, b, c + .1); };
  if (k === 'T') { ishadow(x, y + .1, 1, .32); ibox(x + .05, y + .1, z, .1, .3, .14, '#9a6b3e'); ibox(x + .82, y + .1, z, .1, .3, .14, '#9a6b3e'); ibox(x - .05, y + .17, z + .14, 1.05, .13, .13, '#e7ecf3', '#ffffff'); ibox(x + .95, y + .14, z + .12, .13, .19, .17, '#9aa3ae'); }
  else if (k === 'C') { ishadow(x, y, .9, .45); ibox(x + .05, y + .08, z, .1, .3, .14, '#9a6b3e'); ibox(x + .72, y + .08, z, .1, .3, .14, '#9a6b3e'); ibox(x, y + .05, z + .14, .85, .34, .32, '#8e9bad', '#a9b5c4'); ibox(x + .32, y + .1, z + .46, .2, .22, .08, '#6f7b8c'); }
  else if (k === 'A') pal(x, y, z, (a, b, c) => { for (let i = 0; i < 4; i++) ibox(a + .08, b + .08 + i * .13, c, .64, .08, .08, '#cfd6e0', '#f2f5f9'); for (let i = 0; i < 3; i++) ibox(a + .12, b + .14 + i * .14, c + .08, .56, .07, .07, '#dfe5ee', '#ffffff'); });
  else if (k === 'S') pal(x, y, z, (a, b, c) => { ibox(a + .08, b + .1, c, .62, .13, .12, '#7d8a63'); ibox(a + .08, b + .1, c, .13, .45, .12, '#7d8a63'); ibox(a + .35, b + .36, c, .4, .12, .1, '#6c7854'); });
  else { ishadow(x, y, .62, .46); ibox(x, y, z, .62, .46, .27, '#2f6fd1', '#4a86e0'); ibox(x + .04, y + .04, z + .27, .54, .38, .03, '#1f55a8'); }
  if (tag) ibox(x, y, z, .62, .05, .1, tag);
  if (icam.z > .85) { const [bx, by] = IP(x + .3, y + .3, z + .75), r = IK * .15; ctx.fillStyle = 'rgba(6,18,42,.85)'; ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill(); ctx.fillStyle = LOTSC[k] || '#fff'; ctx.font = `900 ${IK * .19}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(k + (n > 1 ? '+' : ''), bx, by + IK * .065); ctx.textAlign = 'left'; }
}
function ikitting(m, w, d) {   // zone de kitting devant le remontage : 6 emplacements (5 lots + kit de composants)
  const ks = Object.entries(S.kits || {}).filter(([, k]) => k.mid === m.id).map(([wo, k]) => ({wo: +wo, k})).sort((a, b) => b.k.got.length - a.k.got.length), cur = ks[0];
  const slots = ['T', 'C', 'A', 'S', 'P', 'K'], got = cur ? cur.k.got.map(J).filter(Boolean) : [];
  slots.forEach((sk, i) => { const x = m.x + (i % 3) * 1.02, y = m.y + d + .25 + Math.floor(i / 3) * .92, has = sk === 'K' ? !!cur : got.some(p => p.lot === sk);
    ctx.setLineDash([4, 3]); poly([IP(x, y, .01), IP(x + .95, y, .01), IP(x + .95, y + .85, .01), IP(x, y + .85, .01)], has ? 'rgba(31,98,181,.10)' : 'rgba(31,98,181,.04)', has ? '#1f62b5' : 'rgba(31,98,181,.45)'); ctx.setLineDash([]);
    if (!has) { const [lx, ly] = IP(x + .48, y + .45, .01); ctx.fillStyle = 'rgba(31,98,181,.55)'; ctx.font = `800 ${IK * .2}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(sk, lx, ly + IK * .07); ctx.textAlign = 'left'; return; }
    if (sk === 'K') { const miss = kitMissing(cur.k.base).length; ishadow(x + .15, y + .15, .62, .45); ibox(x + .15, y + .15, 0, .62, .45, .24, '#f3b23f', '#f7c766');
      if (miss) { const [px, py] = IP(x + .46, y + .38, .85); ctx.fillStyle = '#d64545'; ctx.beginPath(); ctx.arc(px, py, IK * .15, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `900 ${IK * .2}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('!', px, py + IK * .07); ctx.textAlign = 'left'; } return; }
    const p = got.find(q => q.lot === sk); ilot(sk, x + .07, y + .12, 0, ucol(p)); });
  if (cur) ilabel(m.x + 1.5, m.y + d + 1.2, 1.25, `${jcode(cur.k.base)} · kit ${cur.k.got.length}/${LOTS.length}${ks.length > 1 ? ` · +${ks.length - 1} en cours` : ''}`, '#0b2a5c', '#c9d1dc');
}
function ipart(x, y, z, tag) {   // pièce détachée (mode Réaliste) : tige ou caisson sur berceau
  ibox(x, y, z, .9, .5, .12, '#b08050'); ibox(x + .15, y + .1, z + .12, .6, .3, .3, '#dfe5ee'); if (tag) ibox(x, y, z, .9, .08, .14, tag);
}
function icart(cx, cy, dir, tag, lot, n) {   // petit chariot à lots poussé par un opérateur
  const ax = Math.abs(Math.cos(dir)) >= Math.abs(Math.sin(dir));
  const x = cx - (ax ? .55 : .35), y = cy - (ax ? .35 : .55), w = ax ? 1.1 : .7, d = ax ? .7 : 1.1;
  ishadow(x, y, w, d); ibox(x, y, .25, w, d, .08, PAL.sb);
  for (const [px, py] of [[x + .05, y + .05], [x + w - .12, y + .05], [x + .05, y + d - .12], [x + w - .12, y + d - .12]]) ibox(px, py, 0, .07, .07, .25, '#2b2f38');
  if (tag) { if (lot) ilot(lot, x + (w - .8) / 2, y + (d - .55) / 2, .33, tag, n); else ipart(x + (w - .9) / 2, y + (d - .5) / 2, .33, tag); }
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
  if (parrotOn()) iparrot(x + w - .95, y + d - .95, h + .72);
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
function iadesk(x, y) {   // bureau d'Andréas : post-it « 45 » et photo de potager
  idesk(x, y); ibox(x + 1.12, y + .5, .76, .26, .24, .015, '#ffe36e'); ibox(x + .08, y + .52, .75, .34, .05, .28, '#f5f7fa'); fL(x + .08, y + .52, .34, .05, .75, .28, .06, .94, .1, .9, '#5aa84a');
  if (icam.z > 1.3) screenAt(x + 1.25, y + .62, .8, () => { ctx.font = `800 ${Math.round(7 * Math.min(2.2, icam.z))}px system-ui`; ctx.fillStyle = '#3a2a00'; ctx.textAlign = 'center'; ctx.fillText('45', 0, 3); ctx.textAlign = 'left'; });
}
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
  ['desk', 2.2, 36.3], ['adesk', .25, 33.2],
];
const DSZ = {mezz: (d) => [d[3] + 1.1, d[4] + 2.8], plant: () => [.4, .4], station: () => [2.6, .9], tires: () => [2.7, 1], toolbox: () => [.7, .55], shelf: (d) => [d[3], d[4]], bench: () => [2.2, .7], trolley: () => [.7, .5], cabinet: () => [.9, .5], drum: () => [.6, .6], pallet: () => [1.2, 1], waste: () => [1.35, .4], eyewash: () => [.4, .4], desk: () => [1.6, .8], adesk: () => [1.6, .8]};
function decorFree(x, y, w, d) {
  for (const m of S.machines) { const [mw, md] = dims(m); if (x < m.x + mw + .05 && x + w > m.x - .05 && y < m.y + md + .05 && y + d > m.y - .05) return false; }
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
  else if (k === 'drum') idrum(x, y, d[3]); else if (k === 'pallet') ipallet(x, y); else if (k === 'waste') iwaste(x, y); else if (k === 'eyewash') ieyewash(x, y); else if (k === 'desk') idesk(x, y); else if (k === 'adesk') iadesk(x, y);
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
  andreas: {name: 'Andréas', role: 'Chef d’atelier', vest: '#13295a', hair: '#cfd3da', lines: ['Tu as vu le post-it sur mon bureau ? Il est là depuis longtemps.', 'Mes tomates n’attendent qu’une chose… que l’atelier tourne tout seul.', 'Un atelier serein, c’est un atelier où rien n’attend.', 'À mon époque, les gammes s’écrivaient au crayon. Et on attendait, on attendait…', 'Quarante-cinq. Ce n’est qu’un chiffre. Mais quel chiffre.']},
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
  const u = m('usi'); let home = null; if (u) { const [w, d] = dims(u); home = [u.x - .7, u.y + d * .5]; }
  const vp = vurpiPos(home); if (vp) sp.push(['vurpi', ...vp]);
  const c = m('cnd'); if (c) { const [w, d] = dims(c); sp.push(['pascal', c.x + w + .5, c.y + .3]); }
  sp.push(['arnaud', 3.4, EXP.y + 5.6]); if (!S.retired && !outro) sp.push(['andreas', ...A_DESK]);
  const tk = npcTalk.oliv; if (!(tk && tk.until > performance.now() && tk.x != null)) { const t = performance.now() / 9000; npcTalk.oliv = Object.assign(tk || {c: 0, i: -1}, {x: 7 + (Math.sin(t) + 1) / 2 * 22}); }
  sp.push(['oliv', npcTalk.oliv.x, 12.55]);   // toujours à fond dans l'allée (il s'arrête quand on lui parle)
  return sp;
}
function npcHit(ix, iy) {
  for (const w in npcPos) { const [x, y, z] = npcPos[w], [sx, sy] = IP(x, y, z); if (Math.hypot(ix - sx, iy - (sy - 10)) < 16 / icam.z + 6) return w; }
  return null;
}
function npcTap(w) {
  if (w === 'postit') { const t = npcTalk.postit || {c: 0, i: -1}; t.i = (t.i + 1) % POSTIT.length; t.msg = POSTIT[t.i]; t.until = performance.now() + 4200; npcTalk.postit = t; snd('click'); return; }
  if (w === 'parrot') return parrotTap();
  const n = NPC[w], t = npcTalk[w] || {c: 0, i: -1}, now = performance.now();
  if (now - (t.at || 0) > 5000) t.c = 0; t.c++; t.at = now;
  if (w === 'arnaud' && S.tuto.done && t.c === 1) setTimeout(() => (S.mode === 'realiste' ? openStore() : openStock()), 900);   // Arnaud : les stocks
  if (w === 'vurpi' && t.c === 7 && !/github\.io$/.test(location.hostname)) { t.c = 0; npcTalk[w] = t; vurpiLab = !vurpiLab; toast(vurpiLab ? '🧪 Labo : easter egg Vurpi actif (maintiens-le pour le déplacer)' : '🧪 Labo : easter egg Vurpi coupé', 'good'); return; }
  if (w === 'andreas' && t.c === 7 && !S.retired && !/github\.io$/.test(location.hostname)) { t.c = 0; npcTalk[w] = t; S.retirePending = true; setSpeed(1); return; }   // Labo : raccourci de test du pot de départ
  let msg;
  if (t.c === 1) msg = `${n.name || w[0].toUpperCase() + w.slice(1)} · ${n.role}`;
  else if (t.c === 2) msg = '…oui ?';
  else { const ls = w === 'vurpi' ? n.lines.concat(S.mode === 'realiste' || vurpiLab ? VDM : VURPI_ARC) : n.lines; t.i = (t.i + 1 + Math.floor(Math.random() * (ls.length - 1))) % ls.length; msg = ls[t.i];
    if (!S.eggs[w]) { S.eggs[w] = 1; const nb = Object.keys(S.eggs).length; setTimeout(() => toast(`🥚 Easter egg trouvé : ${n.name || w[0].toUpperCase() + w.slice(1)} (${nb}/${Object.keys(NPC).length})`, 'good'), 400); } }
  t.msg = msg; t.until = now + 3800; npcTalk[w] = t; snd('click');
}
function icar(c) {   // voiture de course années 20, noire, orientée selon +y (avant vers y croissant)
  if (c.alpha != null) ctx.globalAlpha = c.alpha;
  const cx = c.x, cy0 = c.y - 1.65, L = 3.3;            // c.y = centre de la voiture
  const S_ = [[0, .05, .4, .5], [.5, .38, .3, .71], [1.0, .52, .28, .79], [1.75, .5, .28, .82], [2.4, .44, .28, .79], [3.0, .36, .3, .73], [3.3, .3, .32, .69]];   // u, demi-largeur, bas, haut
  const P = (s, side, top) => IP(cx + side * s[1], cy0 + s[0], top ? s[3] : s[2]);
  const ru = .85, fu = 3.05, wx = .64, r = .34, tt = .15;
  // ombre
  ctx.globalAlpha = .22; poly([IP(cx - .85, cy0 + .1), IP(cx + .95, cy0 + .1), IP(cx + .95, cy0 + L + .15), IP(cx - .85, cy0 + L + .15)], '#1b2640'); ctx.globalAlpha = 1;
  const wheel = (x, u) => { wheelX(x, cy0 + u, r, r, tt, '#15171b', '#c9ced6');
    const [hx, hy] = IP(x + tt + .01, cy0 + u, r); ctx.strokeStyle = '#4a515c'; ctx.lineWidth = .9;
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, [px, py] = IP(x + tt + .01, cy0 + u + Math.cos(a) * r * .5, r + Math.sin(a) * r * .5); ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(px, py); ctx.stroke(); } };
  // roues côté gauche (au fond)
  wheel(cx - wx - tt, ru); wheel(cx - wx - tt, fu);
  // essieu avant poli
  ibox(cx - wx, cy0 + fu - .04, r - .03, 2 * wx, .08, .06, '#c9ced6');
  // carrosserie : flancs droits, dessus, face avant
  for (let i = 0; i < S_.length - 1; i++) { const a = S_[i], b = S_[i + 1];
    poly([P(a, 1, 0), P(b, 1, 0), P(b, 1, 1), P(a, 1, 1)], i < 2 ? '#1b1d22' : '#17191d'); }
  for (let i = 0; i < S_.length - 1; i++) { const a = S_[i], b = S_[i + 1];
    poly([P(a, -1, 1), P(a, 1, 1), P(b, 1, 1), P(b, -1, 1)], '#2b2f36'); }
  // reflet longitudinal
  ctx.beginPath(); S_.forEach((s, i) => { const [x, y] = IP(cx + s[1] * .45, cy0 + s[0], s[3] + .005); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.strokeStyle = 'rgba(190,205,225,.55)'; ctx.lineWidth = 1.4; ctx.stroke();
  // habitacle ouvert : creux, sièges cuir
  const cu0 = 1.08, cu1 = 1.72, cw = .42, cz = .8;
  poly([IP(cx - cw, cy0 + cu0, cz), IP(cx + cw, cy0 + cu0, cz), IP(cx + cw, cy0 + cu1, cz + .02), IP(cx - cw, cy0 + cu1, cz + .02)], '#0b0c0e');
  ibox(cx - .36, cy0 + cu0 + .02, .62, .32, .2, .26, '#7a4428'); ibox(cx + .04, cy0 + cu0 + .02, .62, .32, .2, .26, '#7a4428');
  // pare-brise : deux petits écrans
  for (const ox of [-.3, .08]) poly([IP(cx + ox, cy0 + 1.78, .82), IP(cx + ox + .24, cy0 + 1.78, .82), IP(cx + ox + .24, cy0 + 1.78, 1.0), IP(cx + ox, cy0 + 1.78, 1.0)], 'rgba(200,225,245,.55)', 'rgba(230,240,250,.9)');
  // volant (conduite à droite)
  { const [vx, vy] = IP(cx + .22, cy0 + 1.6, .95); ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(vx, vy, IK * .13, IK * .09, 0, 0, 7); ctx.stroke(); }
  if (c.driver) c.driver(cx + .22, cy0 + 1.35);
  // sangle de capot en cuir
  { const s = [2.45, .44]; ctx.strokeStyle = '#8a5530'; ctx.lineWidth = 2; ctx.beginPath(); const a = IP(cx - s[1], cy0 + s[0], .79), b = IP(cx + s[1], cy0 + s[0], .79), d = IP(cx + s[1], cy0 + s[0], .42); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...d); ctx.stroke(); }
  // persiennes de capot
  for (let k = 0; k < 6; k++) { const u = 2.0 + k * .14; iline(IP(cx + .47 - k * .012, cy0 + u, .5), IP(cx + .47 - k * .012, cy0 + u + .07, .68), '#08090b', 1.2); }
  // échappement côté droit
  { const a = IP(cx + .56, cy0 + 2.5, .4), b = IP(cx + .6, cy0 + .4, .36); ctx.strokeStyle = '#a9b0ba'; ctx.lineWidth = IK * .07; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.lineCap = 'butt'; }
  // rond de course sur la poupe : « 45 »
  { const [nx, ny] = IP(cx + .36, cy0 + .55, .52); ctx.fillStyle = '#f5f7fa'; ctx.beginPath(); ctx.ellipse(nx, ny, IK * .13, IK * .15, -.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = `900 ${IK * .16}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('45', nx, ny + IK * .055); ctx.textAlign = 'left'; }
  // face avant : calandre en fer à cheval
  { const s = S_[S_.length - 1], y = cy0 + s[0], w = s[1], zb = s[2], zt = s[3];
    poly([IP(cx - w, y, zb), IP(cx + w, y, zb), IP(cx + w, y, zt), IP(cx - w, y, zt)], '#101114');
    const hs = [], hm = [], N = 14; for (let i = 0; i <= N; i++) { const a = Math.PI * (1 + i / N); hs.push(IP(cx + Math.cos(a) * w * .78, y + .005, (zb + zt) / 2 + .04 - Math.sin(a) * (zt - zb) * .44)); hm.push(IP(cx + Math.cos(a) * w * .62, y + .006, (zb + zt) / 2 + .04 - Math.sin(a) * (zt - zb) * .32)); }
    hs.push(IP(cx + w * .55, y + .005, zb + .03), IP(cx - w * .55, y + .005, zb + .03)); hm.push(IP(cx + w * .42, y + .006, zb + .06), IP(cx - w * .42, y + .006, zb + .06));
    poly(hs, '#d6dbe2'); poly(hm, '#2a2e35');
    for (let k = 1; k < 6; k++) iline(IP(cx - w * .5 + k * w * .17, y + .007, zb + .07), IP(cx - w * .5 + k * w * .17, y + .007, zt - .08), '#555c66', .8); }
  // roues côté droit (devant)
  wheel(cx + wx, ru); wheel(cx + wx, fu);
  if (c.dust) for (let i = 0; i < 6; i++) { const [px, py] = IP(cx - .3 + i * .15, cy0 - .3 - i * .25, .1 + i * .05); ctx.fillStyle = `rgba(210,214,220,${.5 - i * .07})`; ctx.beginPath(); ctx.arc(px, py, IK * (.12 + i * .05), 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
}
function iseated(who, x, y, wave) {   // conducteur assis : buste, tête, écharpe au vent
  const n = NPC[who], [sx, sy] = IP(x, y, .62), k = IK / 16;
  ctx.fillStyle = n.vest; rr(sx - 4 * k, sy - 9 * k, 8 * k, 9 * k, 2 * k); ctx.fill();
  ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(sx - 3 * k, sy - 9 * k); ctx.quadraticCurveTo(sx + 6 * k, sy - 13 * k, sx + 14 * k, sy - 16 * k); ctx.lineTo(sx + 13 * k, sy - 12 * k); ctx.quadraticCurveTo(sx + 5 * k, sy - 9 * k, sx + 3 * k, sy - 7 * k); ctx.fill();
  ctx.fillStyle = '#ecbf9c'; ctx.beginPath(); ctx.arc(sx, sy - 12 * k, 3 * k, 0, 7); ctx.fill();
  ctx.fillStyle = n.hair; ctx.beginPath(); ctx.arc(sx, sy - 12.8 * k, 3.1 * k, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#3a2a1a'; ctx.fillRect(sx - 3 * k, sy - 13 * k, 6 * k, 1.4 * k);   // lunettes de pilote
  if (wave) { ctx.strokeStyle = n.vest; ctx.lineWidth = 2.2 * k; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx - 3 * k, sy - 7 * k); ctx.lineTo(sx - 7 * k, sy - 17 * k); ctx.stroke(); ctx.fillStyle = '#ecbf9c'; ctx.beginPath(); ctx.arc(sx - 7.3 * k, sy - 17.8 * k, 1.6 * k, 0, 7); ctx.fill(); ctx.lineCap = 'butt'; }
}

// ---------- pot de départ : la voiture vient chercher Andréas (séquence ≈ 8,5 s, non sauvegardée) ----------
let outro = null; const OUT_X = 4.6, OUT_STOP = 33.6, A_DESK = [2.55, EXP.y + 3.75];
function outroStart(done) { outro = {t0: performance.now(), done, cam: {x: icam.x, y: icam.y, z: icam.z}, said: false}; followId = null; camTween = null; document.body.classList.add('cine'); }
function outroEnd() { if (!outro) return; const o = outro; outro = null; delete npcTalk.andreas; document.body.classList.remove('cine'); tweenCam(o.cam, 700); o.done && o.done(); }
function outroState() {
  const t = (performance.now() - outro.t0) / 1000, ease = u => 1 - (1 - u) * (1 - u), lerp = (a, b, u) => a + (b - a) * u, cl = u => Math.max(0, Math.min(1, u));
  const seat = [OUT_X + .22, OUT_STOP - 1.65 + 1.35];
  if (t < 3.4) return {car: {x: OUT_X, y: lerp(-3, OUT_STOP, ease(t / 3.4)), dust: t < 3}, a: [...A_DESK, 0]};
  if (t < 4.2) { const u = cl((t - 3.4) / .8); if (!outro.said) { outro.said = true; npcTalk.andreas = {c: 0, i: -1, msg: 'Mes tomates m’attendent !', until: performance.now() + 2600}; }
    return {car: {x: OUT_X, y: OUT_STOP}, a: [lerp(A_DESK[0], 3.65, u), lerp(A_DESK[1], 34, u), 0]}; }
  if (t < 5) { const u = cl((t - 4.2) / .8); return {car: {x: OUT_X, y: OUT_STOP}, a: [lerp(3.65, seat[0], u), lerp(34, seat[1], u), .62 * u + 1.3 * 4 * u * (1 - u)], arms: true}; }
  if (t < 5.6) return {car: {x: OUT_X, y: OUT_STOP, seat: true, wave: true}};
  if (t < 8.6) { const u = (t - 5.6) / 3, y = OUT_STOP + 11 * u * u; return {car: {x: OUT_X, y, seat: true, wave: true, dust: true, alpha: cl((39.4 - y) / 1.8)}}; }
  outroEnd(); return null;
}
function outroCam(st) {   // la caméra accompagne la voiture, puis la laisse filer
  const c = st.car, y = Math.min(c.y, 37.5), z = 1.7, [ix, iy] = IP(c.x, y);
  const tx = ix - innerWidth / z / 2, ty = iy - innerHeight / z * .5;
  icam.z += (z - icam.z) * .08; icam.x += (tx - icam.x) * .1; icam.y += (ty - icam.y) * .1;
}
function drawOutro(add) {
  const st = outroState(); if (!st) return; outroCam(st);
  const c = Object.assign({}, st.car); if (c.seat) c.driver = (x, y) => iseated('andreas', x, y, c.wave);
  add(c.x + c.y + 1.2, () => icar(c));
  if (st.a) { const [ax, ay, az] = st.a; add(ax + ay + .2 + (az > .3 ? 6 : 0), () => { if (az > .05) { const [gx, gy] = IP(ax, ay, 0); ctx.fillStyle = 'rgba(27,38,64,.18)'; ctx.beginPath(); ctx.ellipse(gx, gy, IK * .3, IK * .14, 0, 0, 7); ctx.fill(); }
    inpc('andreas', ax, ay, az);
    if (st.arms) { const [sx, sy] = IP(ax, ay, az), k = IK / 16; ctx.strokeStyle = NPC.andreas.vest; ctx.lineWidth = 2.2 * k; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx - 3.5 * k, sy - 13 * k); ctx.lineTo(sx - 7 * k, sy - 22 * k); ctx.moveTo(sx + 3.5 * k, sy - 13 * k); ctx.lineTo(sx + 7 * k, sy - 22 * k); ctx.stroke(); ctx.lineCap = 'butt'; } }); }
}
const POSTIT = ['« Quarante-cinq. Ce n’est qu’un chiffre. Mais quel chiffre. » — A.', '« Un atelier serein, c’est un atelier où rien n’attend. » — A.', '« Les tomates poussent bien. Et toi, tes trains ? » — A.', '« Ne décolle pas ce post-it. Il porte bonheur. » — A.'];

// ---------- easter egg Vurpi (mode réaliste) : on le déplace, Arnaud le chambre, le perroquet raconte ses vurpillades ----------
const VURPI_ARC = ['En arcade, il ne m’arrive jamais rien… ça manque de vurpillades.', 'Le mode réaliste ? Je le sens mal. Il va forcément m’arriver un truc.'];
const VDM = ['Aujourd’hui, on m’a déplacé comme une palette. Personne ne m’a demandé mon avis. VDM', 'Aujourd’hui, j’ai tenu la porte cinq minutes à quelqu’un. Il allait dans l’autre sens. VDM', 'Aujourd’hui, j’ai salué quelqu’un qui saluait la personne derrière moi. VDM', 'Aujourd’hui, j’ai enfin osé lui parler. C’était le distributeur de café. VDM', 'Aujourd’hui, j’ai fini un outillage au centième. Du mauvais côté. VDM', 'Aujourd’hui, ma mère m’a appelé devant tout l’atelier pour savoir si j’avais mis mon pull. VDM', 'Aujourd’hui, j’ai pris l’escalier de la mezzanine. L’escalier a gagné. VDM'];
const ARNAUD_VP = ['Alors Vurpi, toujours célibataire ? Même ta mère commence à désespérer.', 'Tu dors encore chez maman ? Elle te fait toujours tes tartines ?', 'Un jour, ton perroquet racontera toutes tes vurpillades. Et ce jour-là, on rira.', 'Même le perroquet a plus de vie sociale que toi.'];
const PARROT = ['Un jour, Vurpi est resté coincé 20 minutes derrière une porte… non verrouillée.', 'Vurpi a passé 30 minutes enfermé dans un sas, entre deux portes sectionnelles. Sauvé par un cariste.', 'Le jour de son entretien, Vurpi a descendu l’escalier de la mezzanine… sur les fesses. « Au moins, j’ai fait une bonne entrée ! »', 'Vurpi est déjà marié… à sa maman.', 'Le clavier de Vurpi fait « splash splash » : il y renverse son café tous les matins.', 'Vurpi a perdu son short dans un ravin. Le short n’a jamais été retrouvé.', 'Vurpi a testé une clôture électrique. À la main. Deux fois.', 'Une chèvre a appris à dire « arrêêête »… à force d’écouter Vurpi raconter ses vurpillades.', 'Vurpi détient le record de l’atelier : trois portes ouvertes dans le mauvais sens en une matinée.', 'La légende dit que Vurpi a déjà perdu une clé de 12… dans sa propre main.'];
const VP = {mode: null, x: 0, y: 0, until: 0, s: 0, lt: 0}; let vdrag = null, vurpiLab = false, parrot = null;
const MEZZ_FOOT = [28.15, 6.6], ARN = () => [3.4, EXP.y + 5.6];
function vurpiCanDrag() { return !build.on && !outro && (S.mode === 'realiste' || vurpiLab); }
function vsay(w, msg, ms = 4200) { const t = npcTalk[w] || {c: 0, i: -1}; t.msg = msg; t.until = performance.now() + ms; npcTalk[w] = t; }
function vurpiFollow() { const [ix, iy0] = s2i(vdrag.x, vdrag.y), iy = iy0 + 12, x = (ix / IC + iy / IS) / 2, y = (iy / IS - ix / IC) / 2; VP.x = Math.max(.3, Math.min(MAP_W - .3, x)); VP.y = Math.max(.3, Math.min(MAP_H - .3, y)); }
function vurpiDrop() { VP.mode = 'stay'; VP.until = performance.now() + 15000; VP.teased = false; vsay('vurpi', VDM[Math.floor(Math.random() * VDM.length)], 4800); snd('click'); }
function vurpiPos(home) {
  const now = performance.now(), dt = Math.min(.1, (now - (VP.lt || now)) / 1000); VP.lt = now;
  if (VP.mode === 'drag') return [VP.x, VP.y];
  if (VP.mode === 'stay') {
    const [ax, ay] = ARN();
    if (!VP.teased && Math.hypot(VP.x - ax, VP.y - ay) < 2.8) { VP.teased = true; vsay('arnaud', ARNAUD_VP[Math.floor(Math.random() * ARNAUD_VP.length)], 5200);
      parrot = {until: VP.until, used: false}; setTimeout(() => vsay('parrot', 'Croâ ! Vurpi Story !', 2600), 900); setTimeout(() => { if (parrot) vsay('christophe', 'Est-ce que ça se mange, un perroquet ?', 4000); }, 2600); }
    if (now < VP.until) return [VP.x, VP.y];
    VP.mode = 'back'; VP.from = [VP.x, VP.y]; VP.t0 = now; parrot = null;
  }
  if (!home) return null;
  if (VP.mode === 'back') { const d = Math.hypot(home[0] - VP.from[0], home[1] - VP.from[1]), u = Math.min(1, (now - VP.t0) / 1000 * 2.4 / Math.max(d, .01));
    if (u < 1) return [VP.from[0] + (home[0] - VP.from[0]) * u, VP.from[1] + (home[1] - VP.from[1]) * u]; VP.mode = 'roam'; VP.s = 0; }
  if (VP.mode === 'roam') {   // il rôde entre l'usinage et le bureau des méthodes, par l'allée
    const P = [home, [home[0], 12.55], [MEZZ_FOOT[0], 12.55], MEZZ_FOOT], seg = P.slice(1).map((q, i) => Math.hypot(q[0] - P[i][0], q[1] - P[i][1])), L = seg.reduce((a, b) => a + b, 0);
    const tk = npcTalk.vurpi; if (!(tk && tk.until > now)) VP.s += dt * 1.3;
    let s = VP.s % (2 * L); if (s > L) s = 2 * L - s;
    for (let i = 0; i < seg.length; i++) { if (s <= seg[i]) { const u = s / seg[i]; return [P[i][0] + (P[i + 1][0] - P[i][0]) * u, P[i][1] + (P[i + 1][1] - P[i][1]) * u]; } s -= seg[i]; }
  }
  return home;
}
function vurpiFrame() {   // activation du glisser après un appui maintenu, et défilement aux bords
  if (!vdrag) return; const now = performance.now();
  if (!vdrag.on && now - vdrag.t0 > 280 && ptrs.size === 1) { vdrag.on = true; VP.mode = 'drag'; vurpiFollow(); vsay('vurpi', 'Hé ! Où tu m’emmènes ?', 1800); try { navigator.vibrate && navigator.vibrate(15); } catch (e) {} }
  if (vdrag.on) { const m = 46, dx = vdrag.x < m ? -1 : (vdrag.x > innerWidth - m ? 1 : 0), dy = vdrag.y < 150 ? -1 : (vdrag.y > innerHeight - 150 ? 1 : 0);
    if (dx || dy) { icam.x += dx * 9 / icam.z; icam.y += dy * 9 / icam.z; clampCam(); vurpiFollow(); } }
}
function parrotOn() { return parrot && performance.now() < parrot.until; }
function iparrot(x, y, z) {   // petit ara rouge, à l'échelle d'un vrai perroquet
  const [sx, sy] = IP(x, y, z), k = IK / 16; npcPos.parrot = [x, y, z];
  ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 1.2 * k; ctx.beginPath(); ctx.moveTo(sx - 3 * k, sy); ctx.lineTo(sx + 3 * k, sy - .6 * k); ctx.stroke();   // perchoir
  ctx.fillStyle = '#1f5fbf'; ctx.beginPath(); ctx.moveTo(sx - .6 * k, sy - 1.5 * k); ctx.lineTo(sx + .4 * k, sy - 1.5 * k); ctx.lineTo(sx + 1.4 * k, sy + 3.6 * k); ctx.lineTo(sx + .6 * k, sy + 3.8 * k); ctx.fill();   // queue
  ctx.fillStyle = '#d7262e'; ctx.beginPath(); ctx.ellipse(sx, sy - 3 * k, 1.5 * k, 2.3 * k, -.2, 0, 7); ctx.fill();   // corps
  ctx.fillStyle = '#f2c230'; ctx.beginPath(); ctx.ellipse(sx + .7 * k, sy - 2.6 * k, .6 * k, 1.4 * k, -.3, 0, 7); ctx.fill(); ctx.fillStyle = '#1f5fbf'; ctx.beginPath(); ctx.ellipse(sx + .8 * k, sy - 1.6 * k, .5 * k, .9 * k, -.3, 0, 7); ctx.fill();   // aile
  ctx.fillStyle = '#d7262e'; ctx.beginPath(); ctx.arc(sx - .3 * k, sy - 5.6 * k, 1.2 * k, 0, 7); ctx.fill();   // tête
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx - .7 * k, sy - 5.8 * k, .45 * k, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(sx - .75 * k, sy - 5.8 * k, .2 * k, 0, 7); ctx.fill();
  ctx.fillStyle = '#e9e0cf'; ctx.beginPath(); ctx.moveTo(sx - 1.3 * k, sy - 5.9 * k); ctx.lineTo(sx - 2.3 * k, sy - 5.3 * k); ctx.lineTo(sx - 1.2 * k, sy - 4.9 * k); ctx.fill();   // bec
}
function parrotUnlocked() { return vurpiLab ? PARROT.length : Math.min(PARROT.length, Math.floor(S.day / 1000)); }
function parrotTap() {
  if (!parrotOn()) return;
  if (parrot.used) { vsay('parrot', 'Croâ ! Une seule histoire par visite !', 2200); snd('click'); return; }
  parrot.used = true; S.vp = S.vp || {seen: []}; const n = parrotUnlocked();
  let i = -1; for (let k = 0; k < n; k++) if (!S.vp.seen.includes(k)) { i = k; break; }
  if (i < 0 && n) i = Math.floor(Math.random() * n); if (i >= 0 && !S.vp.seen.includes(i)) S.vp.seen.push(i);
  snd('cash'); openParrot(i, n);
}
function drawChapTrip(tp) {   // chapitre « allées » : le trajet trop long, en rouge sur la carte
  const pts = tp.pts.map(([x, y]) => IP(x / T, y / T, .06)), ph = performance.now() / 60;
  ctx.strokeStyle = '#ff4d4d'; ctx.lineWidth = 3.2; ctx.setLineDash([9, 7]); ctx.lineDashOffset = -ph; ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
  for (const p of [pts[0], pts[pts.length - 1]]) { ctx.fillStyle = '#ff4d4d'; ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, 7); ctx.fill(); }
  const m = tp.pts[Math.floor(tp.pts.length / 2)]; ilabel(m[0] / T, m[1] / T, .9, `${tp.d} cases à chaque passage`, '#d64545', '#d64545');
}
let tdUser = 0, tdHold = 0;
function tutoDirector() {   // tutoriel : la caméra suit le train (camion, chariot, poste) ; ×1 quand ça bouge, ×8 pendant les attentes
  if (S.tuto.done || build.on || outro || !S.speed || camTween) return;
  const tj = S.jobs.find(j => j.tutoJob && j.state !== 'gone' && j.state !== 'kit'); if (!tj) return;
  const l = S.lifts.find(x => x.job === tj.id || (x.with || []).includes(tj.id)), m = S.machines.find(x => x.job === tj.id || x.q.includes(tj.id));
  let tx = tj.px / T, ty = tj.py / T, z = 1.45, moving = false;
  if (tj.state === 'arrive') { const t = 1 - (tj.waitUntil - S.day) / ARR_D; tx = -1.2; ty = REC.y + 2.5 - (t < .45 ? Math.pow(1 - t / .45, 2) * 8 : 0); moving = t > 0; z = 1.3; }
  else if (l) { tx = l.x / T; ty = l.y / T; moving = true; z = 1.6; }
  else if (tj.state === 'crane') moving = true;
  else if (m) { const [w, d] = dims(m); tx = m.x + w / 2; ty = m.y + d / 2; z = 1.35; }
  if (performance.now() - tdUser > 6000 && $('sheet').classList.contains('hidden')) {
    const [ix, iy] = IP(tx, ty), cx = ix - innerWidth / z / 2, cy = iy - innerHeight / z * .36;   // sujet dans le tiers haut, au-dessus de la bulle
    icam.z += (z - icam.z) * .04; icam.x += (cx - icam.x) * .06; icam.y += (cy - icam.y) * .06;
  }
  if (S.tuto.step >= 3 && performance.now() > tdHold) { const want = moving ? .125 : 1; if (S.speed !== want) setSpeed(want); }
}
function recLaunch() {   // trains à la réception qui attendent leur lancement (dossier) avant le démontage
  const w = S.jobs.filter(j => j.kind === 'train' && j.ops[0] === 'dem' && j.state === 'wait' && j.waitKind === 'adm');
  return {n: w.length, next: w.length ? Math.min(...w.map(j => j.waitUntil - S.day)) : 0};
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
function imachine(t, x, y, w, d, job, ghost, g = 0) {   // g : gamme (0 = aspect actuel, 1 conventionnel, 2 automatisé, 3 robotisé)
  const jc = job ? ucol(job) : null;
  if (t === 'usi' && g === 1) { ilathe(x, y, w, d, job); return; }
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
    if (g !== 1) { const a = IP(x + .7, y + .7, .8), b = IP(x + 1.2, y + .4, 1.6), c = IP(x + 1.8, y + .9, 1.2);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.strokeStyle = '#e8edf5'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke(); }
    else { ibox(x + .45, y + .45, 0, .5, .4, .45, '#5d6b82'); iline(IP(x + .7, y + .65, .45), IP(x + 1.3, y + .8, .9), '#2b2f38', 1.6); ibox(x + 1.25, y + .72, .85, .18, .1, .1, PAL.yel); }   // conventionnel : pistolet manuel et son flexible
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
  if (g >= 2) igamme(t, x, y, w, d, g, job);
}

// ---------- gammes d'équipement : ajouts visuels (automatisé, robotisé) ----------
function ihmi(x, y, z = 0, col = '#59c1ff') {   // pupitre opérateur sur pied, écran allumé
  ibox(x, y, z, .12, .12, .95, '#5d6b82'); ibox(x - .08, y - .14, z + .95, .14, .42, .3, '#24324a');
  fR(x - .08, y - .14, .14, .42, z + .95, .3, .12, .88, .15, .85, col);
}
function itower(x, y, z, on) { ibox(x - .05, y - .05, z, .1, .1, .35, '#2b2f38'); [['#d64545', 0], [PAL.ora, 1], [PAL.ok, 2]].forEach(([c, k]) => { const [sx, sy] = IP(x, y, z + .42 + k * .13); ctx.fillStyle = (on === k) ? c : shade(c, .5); ctx.fillRect(sx - 2.4, sy - 2, 4.8, 3.6); }); }
function irobot(x, y, z, s, col = PAL.ora, pose = 0) {   // bras robot 6 axes : socle, épaule, coude, poignet, outil
  cylZ(x, y, z, .24 * s, .22 * s, '#3a4458'); cylZ(x, y, z + .22 * s, .17 * s, .2 * s, col);
  const P0 = IP(x, y, z + .42 * s), P1 = IP(x - .15 * s, y + .05 * s, z + 1.35 * s), P2 = IP(x - (.75 + .15 * pose) * s, y + (.25 - .2 * pose) * s, z + (1.2 - .2 * pose) * s), P3 = IP(x - (.85 + .15 * pose) * s, y + (.3 - .2 * pose) * s, z + (.8 - .2 * pose) * s);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [lw, c] of [[9 * s, shade(col, .6)], [6.5 * s, col]]) { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(...P0); ctx.lineTo(...P1); ctx.lineTo(...P2); ctx.stroke(); }
  ctx.strokeStyle = '#3a4458'; ctx.lineWidth = 3.4 * s; ctx.beginPath(); ctx.moveTo(...P2); ctx.lineTo(...P3); ctx.stroke();
  for (const q of [P0, P1, P2]) { ctx.fillStyle = '#2b2f38'; ctx.beginPath(); ctx.arc(q[0], q[1], 3.6 * s, 0, 7); ctx.fill(); ctx.fillStyle = shade(col, 1.25); ctx.beginPath(); ctx.arc(q[0], q[1], 1.6 * s, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#c9d1dc'; ctx.fillRect(P3[0] - 3 * s, P3[1] - 1, 6 * s, 4 * s);
}
function igantry(x, y, w, d, h, u = .4, n = 1) {   // pont automatique au-dessus des cuves : portique, chariot(s), palan
  for (const [px, py] of [[x + .05, y + .05], [x + w - .2, y + .05], [x + .05, y + d - .2], [x + w - .2, y + d - .2]]) ibox(px, py, 0, .15, .15, h, '#7f8ea6');
  ibox(x + .05, y + .05, h, w - .1, .15, .14, PAL.yel); ibox(x + .05, y + d - .2, h, w - .1, .15, .14, PAL.yel);
  for (let k = 0; k < n; k++) { const bx = x + .25 + (w - .7) * ((u + k * .45) % 1);
    ibox(bx, y + .05, h + .14, .2, d - .1, .14, PAL.sn); ibox(bx - .04, y + d / 2 - .2, h - .18, .28, .4, .2, '#2b2f38');
    iline(IP(bx + .1, y + d / 2, h - .18), IP(bx + .1, y + d / 2, 1.25), '#2b2f38', 1.2); ibox(bx - .1, y + d / 2 - .25, .95, .4, .5, .3, '#c9d1dc'); }
}
function ifence(x, y, w, d, h = 1.15) {   // barrière de sécurité grillagée (côtés visibles)
  const pts = []; for (let i = 0; i <= w + .01; i += Math.max(.6, w / Math.ceil(w / 1))) pts.push([x + i, y + d]); for (let i = 0; i <= d + .01; i += Math.max(.6, d / Math.ceil(d / 1))) pts.push([x + w, y + d - i]);
  ctx.globalAlpha *= .9; poly([IP(x, y + d, .1), IP(x + w, y + d, .1), IP(x + w, y + d, h), IP(x, y + d, h)], 'rgba(255,205,60,.14)'); poly([IP(x + w, y, .1), IP(x + w, y + d, .1), IP(x + w, y + d, h), IP(x + w, y, h)], 'rgba(255,205,60,.12)'); ctx.globalAlpha /= .9;
  for (let k = 0; k < 5; k++) { const z = .2 + k * (h - .2) / 5; iline(IP(x, y + d, z), IP(x + w, y + d, z), 'rgba(80,80,60,.25)', .6); iline(IP(x + w, y + d, z), IP(x + w, y, z), 'rgba(80,80,60,.25)', .6); }
  for (const [px, py] of pts) iline(IP(px, py, 0), IP(px, py, h), '#e0b21c', 1.6);
  iline(IP(x, y + d, h), IP(x + w, y + d, h), PAL.yel, 2.2); iline(IP(x + w, y + d, h), IP(x + w, y, h), PAL.yel, 2.2);
}
function ifloorlight(x, y, w, d) { ctx.save(); ctx.setLineDash([4, 3]); itop(x, y, x + w, y + d, .015, 'rgba(63,214,255,.10)', '#3fd6ff'); ctx.restore(); }
function ilathe(x, y, w, d, job) {   // tour conventionnel : banc, poupée, contre-pointe, chariot, bac à copeaux, tapis opérateur
  const X = x + .25, Y = y + .45, L = w - .5;
  ishadow(X, Y, L, .9); ibox(X, Y + .1, 0, L, .7, .75, '#5f7896'); ibox(X + .05, Y, .75, L - .1, .9, .08, '#3d4f66');
  ibox(X + .05, Y + .1, .83, .75, .7, .6, '#4c6688'); fL(X + .05, Y + .1, .75, .7, .83, .6, .2, .8, .3, .7, '#2b3a50');
  ibox(X + L - .65, Y + .2, .83, .5, .5, .4, '#4c6688'); ibox(X + L * .5, Y + .05, .83, .45, .8, .22, '#c9d3e2'); ibox(X + L * .5 + .1, Y + .25, 1.05, .25, .3, .14, '#8a97ab');
  iline(IP(X + .8, Y + .45, 1.1), IP(X + L - .65, Y + .45, 1.05), '#aab4c3', 3);
  itop(x + .3, y + d - .45, x + w - .3, y + d - .1, .015, '#2b2f38'); ctx.save(); ctx.setLineDash([3, 3]); itop(x + .3, y + d - .45, x + w - .3, y + d - .1, .02, null, PAL.yel); ctx.restore();
  ibox(X - .2, Y + .15, 0, .2, .5, .35, '#5d6b82');
  if (job) { const [sx, sy] = IP(X + L - .2, Y + .2, 1.45); ctx.fillStyle = PAL.ok; ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, 7); ctx.fill(); }
}
function igamme(t, x, y, w, d, g, job) {
  const R = g === 3;
  if (t === 'dem' || t === 'rem') {
    ibox(x + w * .38, y + d * .45, 0, 1.3, .9, .55, PAL.yel); ibox(x + w * .38 + .1, y + d * .45 + .1, .55, 1.1, .7, .08, '#3a4458'); iline(IP(x + w * .38 + .25, y + d * .45 + .9, .1), IP(x + w * .38 + .65, y + d * .45 + .9, .5), '#c9d1dc', 3.5);   // table vireuse hydraulique
    ihmi(x + w - .35, y + d - .35);
    if (R) { ifloorlight(x + w - 1.3, y + .55, 1.1, 1.1); irobot(x + w - .55, y + .9, 0, 1.15, '#e9eef6'); itower(x + w - .25, y + .3, 0, 2); }
  } else if (t === 'bain' || t === 'chrome') {
    igantry(x, y, w, d, 2.1, .3, R ? 2 : 1);
    ibox(x + w - .05, y + d - .9, 0, .3, .7, 1.1, '#3c475e'); fR(x + w - .05, y + d - .9, .3, .7, 0, 1.1, .15, .85, .55, .85, '#59c1ff');   // armoire de pilotage
    if (R) { ifence(x - .05, y - .05, w + .1, d + .1, 1.2); itower(x + w + .05, y + .1, 0, 2); }
  } else if (t === 'cnd') {
    ibox(x + w - .15, y + .35, .55, .6, d - .7, .07, '#9aa6ba'); for (let i = 0; i < 4; i++) iline(IP(x + w - .1 + i * .15, y + .38, .63), IP(x + w - .1 + i * .15, y + d - .38, .63), '#5d6b82', 1);   // convoyeur d'entrée
    ihmi(x + .35, y + d + .05);
    if (R) { irobot(x + w + .3, y + d - .4, 0, 1.0, PAL.ora, 1); const [sx, sy] = IP(x + w * .5, y + d * .45, 2.15); ctx.fillStyle = '#3fd6ff'; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, 7); ctx.fill(); ctx.globalAlpha = .25; ctx.beginPath(); ctx.arc(sx, sy, 9, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }   // caméra de vision
  } else if (t === 'usi') {
    if (R) { ifloorlight(x - .1, y + d - .1, 1.2, .9); ibox(x - .15, y + d - .05, 0, .6, .6, .5, '#8a97ab'); for (let k = 0; k < 2; k++) ibox(x - .1, y + d, .5 + k * .22, .5, .5, .18, k ? '#c9d3e2' : '#aab4c3'); irobot(x + .8, y + d + .35, 0, .95, PAL.ora); itower(x + w - .3, y + .2, 1.75, 2); }   // robot de chargement et magasin à palettes
    else ihmi(x + w + .1, y + d - .5);
  } else if (t === 'four') {
    ihmi(x + w - .2, y + d + .1, 0, '#ffb347');
    if (R) { iline(IP(x + .2, y + d + .25, .02), IP(x + w - .7, y + d + .25, .02), '#7f8ea6', 2); iline(IP(x + .2, y + d + .55, .02), IP(x + w - .7, y + d + .55, .02), '#7f8ea6', 2); ibox(x + w * .35, y + d + .15, .03, .8, .5, .25, PAL.sn); ibox(x + w * .35 + .15, y + d + .2, .28, .5, .4, .2, '#c9d1dc'); ifloorlight(x + .1, y + d + .1, w - .8, .6); }   // navette de chargement
  } else if (t === 'fin') {
    if (R) { irobot(x + w * .55, y + d * .45, 0, 1.05, PAL.ora); poly([IP(x + .1, y + d - .1, 0), IP(x + w - .1, y + d - .1, 0), IP(x + w - .1, y + d - .1, 1.6), IP(x + .1, y + d - .1, 1.6)], 'rgba(169,231,255,.22)', '#7fb0e6'); poly([IP(x + w - .1, y + .1, 0), IP(x + w - .1, y + d - .1, 0), IP(x + w - .1, y + d - .1, 1.6), IP(x + w - .1, y + .1, 1.6)], 'rgba(169,231,255,.18)', '#7fb0e6'); itower(x + w - .25, y + d - .25, 1.6, 2); }   // cellule vitrée robotisée
    ihmi(x + w + .1, y + d - .6);
  } else if (t === 'ess') {
    ibox(x + .35, y + d - .05, 0, .9, .4, 1.6, '#24324a'); for (let k = 0; k < 3; k++) fL(x + .35, y + d - .05, .9, .4, 0, 1.6, .12, .88, .2 + k * .25, .38 + k * .25, ['#59c1ff', '#7cf0b0', '#ffb347'][k]);   // baie d'instrumentation
    if (R) { irobot(x + w - .2, y + d - .6, 0, 1.05, PAL.ora, 1); ifence(x - .05, y - .05, w + .1, d + .55, 1.1); }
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
const ANIMS = [], ARR_D = .6, truckDock = {};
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
  stepTween(); for (const k in npcPos) delete npcPos[k]; vurpiFrame();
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
    add(m.x + m.y + w + d - .5, () => { imachine(m.t, m.x, m.y, w, d, job, false, window.__gamPreview ? m.lvl : 0); beacon(m.x + w - .35, m.y + .35, HT[m.t], m.lock ? PAL.bad : (job ? PAL.ok : (m.q.length ? PAL.ora : '#9aa6ba'))); });
    if ((m.t === 'dem' || m.t === 'rem') && m.x > 5.5) add(m.x + m.y + d - 1, () => iplatform(m.x, m.y, d));
    if (!served(m)) add(m.x + m.y + w + d + 1, () => ilabel(m.x + w / 2, m.y + d / 2, HT[m.t] + 1.4, '⛔ non desservi par une allée', PAL.bad, PAL.bad));
    if (m.lock) add(m.x + m.y + w + d + .9, () => { for (const [a, b] of [[[m.x - .3, m.y + d + .3], [m.x + w + .3, m.y + d + .3]], [[m.x + w + .3, m.y - .3], [m.x + w + .3, m.y + d + .3]]]) { irail(a[0], a[1], b[0], b[1], 0, .8, '#d64545'); } ibadge(m.x + w / 2, m.y + d / 2, HT[m.t] + 1.2, '🔒', PAL.bad); });
    if (m.t === 'ess') { add(m.x + m.y - .6, () => { ifence(m.x - .3, m.y - .3, m.x + w + .3, m.y - .3); ifence(m.x - .3, m.y - .3, m.x - .3, m.y + d + .3); });
      add(m.x + m.y + w + d + .8, () => { ifence(m.x + w + .3, m.y - .3, m.x + w + .3, m.y + d + .3); ifence(m.x - .3, m.y + d + .3, m.x + .6, m.y + d + .3); ifence(m.x + w - .6, m.y + d + .3, m.x + w + .3, m.y + d + .3); }); }
    if (m.x + w + .5 < W_) add(m.x + w + m.y + d + .1, () => iperson(m.x + w + .35, m.y + d - .45, VEST[m.t]));
    const rlRem = m.t === 'rem' && S.mode === 'realiste'; if (rlRem) add(m.x + m.y + d + 1.5, () => ikitting(m, w, d));
    m.q.slice(0, 2).forEach((id, i) => { const j = J(id); if (!j) return; const sx = m.x + .1 + i * 2.3, sy = m.y + d + .2 + (rlRem ? 1.95 : 0); add(sx + sy + 3.7, () => j.kind === 'part' ? ilot(j.lot, sx + .4, sy + .3, 0, ucol(j)) : istand(sx, sy, ucol(j), .82)); });
  }
  for (const j of S.jobs) {
    const atRec = Math.abs(j.px - RECP[0]) < 1 && Math.abs(j.py - RECP[1]) < 1;
    if (!['ready', 'assigned', 'wait', 'decide', 'kit'].includes(j.state) || atRec) continue;
    if (j.state === 'kit' && S.mode === 'realiste') continue;   // dessiné dans la zone de kitting
    const x = j.px / T - 1.05, y = j.py / T - .8;
    add(x + y + 3.7, () => (j.kind === 'part' ? ilot(j.lot, x + .45, y + .35, 0, ucol(j)) : istand(x, y, ucol(j), .82)));
  }
  // réception : trains arrivés ou en route ; expédition : rotables et trains libérés
  const rec = S.jobs.filter(j => ['arrive', 'ready', 'assigned', 'wait'].includes(j.state) && Math.abs(j.px - RECP[0]) < 1 && Math.abs(j.py - RECP[1]) < 1);
  rec.slice(0, 4).forEach((j, i) => { const x = .8, y = REC.y + .2 + i * 1.7;
    if (j.state === 'arrive') {   // le camion arrive par le quai, s'arrête, le train glisse jusqu'à la réception
      const t = 1 - (j.waitUntil - S.day) / ARR_D; if (t <= 0) return; const dock = y - 1.6, ty = t < .45 ? dock - Math.pow(1 - t / .45, 2) * 16 : dock; truckDock[j.id] = dock;
      add(-3.2 + ty + 2, () => itruck(-3.2, ty));
      if (t > .5) { const u = Math.min(1, (t - .5) / .4), sx = -2.2 + (x + 2.2) * u; add(sx + y + 3.2, () => istand(sx, y, ucol(j), .78)); }
      return; }
    add(x + y + 3, () => istand(x, y, ucol(j), .78)); });
  for (let i = TRK.length - 1; i >= 0; i--) { const k = TRK[i], t = (S.day - k.d) / .45; if (t > 1 || t < 0) { TRK.splice(i, 1); continue; } const ty = (truckDock[k.id] != null ? truckDock[k.id] : REC.y) + t * t * 18; add(-3.2 + ty + 2, () => itruck(-3.2, ty)); }
  const stockN = PK.reduce((a, k) => a + (S.stock[k] || 0), 0);
  add(.7 + EXP.y + 4.5, () => irack(.6, EXP.y + .3, stockN));
  S.jobs.filter(j => j.state === 'lib').slice(0, 2).forEach((j, i) => { const x = 2.2, y = EXP.y + 4.2 + i * 1.7; add(x + y + 3, () => istand(x, y, ucol(j), .7)); });
  // chariots
  for (const l of S.lifts) {
    const j = l.job ? J(l.job) : null, cx = l.x / T, cy = l.y / T, carry = l.st === 'carry' && j;
    const nW = 1 + (l.with || []).length;
    add(cx + cy + 1, () => (l.type === 'cart' ? icart(cx, cy, l.dir, carry ? ucol(j) : null, carry && j.kind === 'part' ? j.lot : null, nW) : iforklift(cx, cy, l.dir, carry ? ucol(j) : null, l.path.length > 0)));
  }
  { const t = now / 9000, ax = 7 + (Math.sin(t) + 1) / 2 * 24; add(ax + 29.2 + 1, () => iagv(ax, 29.15)); }   // robot de transport
  for (const [w, x, y] of npcSpots()) add(x + y + .2, () => inpc(w, x, y));
  { const tp = chapTripPts(); if (tp) add(9998, () => drawChapTrip(tp)); }
  if (outro) drawOutro(add); else if (S.retired) npcPos.postit = [1.55, EXP.y + 3.7, .1];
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
    if (j.state === 'decide') ibadge(x, y, 3.3, '!', PAL.bad); else if (j.state === 'wait' && j.waitKind === 'adm') { if (icam.z > .75) ibadge(x, y, 3.3, '…', '#8ea2c4'); } else if (j.state === 'wait') ibadge(x, y, 3.3, '⏱', PAL.warn); else if (j.missing) ibadge(x, y, 3.3, '?', PAL.bad);
    else if (j.waitLift) screenAt(x, y, .1, () => { ctx.strokeStyle = `rgba(232,163,23,${pulse})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, 22, 11, 0, 0, 7); ctx.stroke(); });
  }
  if (rec.some(j => j.state === 'arrive')) ilabel(2, REC.y + 1, 2.2, 'en route', PAL.sb);
  safe('étiquettes', () => drawTrainTags(rec));
  // sélection
  if (selected) { const m = M(selected); if (m) { const [w, d] = mdims(m); ctx.lineWidth = 2.4 / icam.z; poly([IP(m.x - .2, m.y - .2, .03), IP(m.x + w + .2, m.y - .2, .03), IP(m.x + w + .2, m.y + d + .2, .03), IP(m.x - .2, m.y + d + .2, .03)], null, PAL.sb); } }
  // panneaux suspendus (îlots) et noms des postes au zoom
  if ((S.opts || {}).signs !== false) {
    for (const k in ZONES) { const r = ZONES[k]; isign(r.x + r.w / 2, r.y + r.h / 2, k === 'crane' ? 5.6 : 4.2, ...ZSIGN[k]); }
    for (const t in TSIGN) { const g = ms.filter(m => m.t === t && zoneAt(m.x, m.y) === 'free'); if (!g.length) continue; const cx = g.reduce((a, m) => a + m.x + mdims(m)[0] / 2, 0) / g.length, cy = g.reduce((a, m) => a + m.y + mdims(m)[1] / 2, 0) / g.length; isign(cx, cy, 3.8, ...TSIGN[t]); }
    isign(2, REC.y + REC.h / 2, 3.4, 'RÉCEPTION', '#3b8be6');
    { const L = recLaunch(); if (L.n) ilabel(2, REC.y + REC.h - .4, 1.1, `⧗ ${L.n} en lancement · prochain dans ${Math.max(1, Math.ceil(L.next))} j`, '#5a6b86', '#c9d1dc'); } isign(2, EXP.y + EXP.h / 2, 3.4, 'EXPÉDITION · FORM 1', '#0f7b8a');
  }
  const names = (S.opts || {}).names || 'zoom';
  if (names === 'always' || (names === 'zoom' && icam.z >= 1.05)) for (const m of ms) { const [w, d] = mdims(m); ilabel(m.x + w / 2, m.y + d + .35, 0, MT[m.t].name); }
  for (const b of BAYS) { const st = S.bays[b.id]; if (!st.open) ilabel(b.r.x + b.r.w / 2, b.r.y + b.r.h / 2, .1, st.end !== null ? `Chantier travée ${b.id} · ${Math.max(0, Math.ceil(st.end - S.day))} j` : `Travée ${b.id} à aménager · ${fmt(b.cost)}`, '#8a5d00', PAL.warn); }
  drawNpcBubbles();   // les bulles passent devant les panneaux
}

// ---------- étiquettes des trains : code client, état, risque de retard ----------
const TL_HITS = [];
function jobAnchor(j, rec) {
  if (j.state === 'proc') { const m = S.machines.find(x => x.job === j.id); if (m) { const [w, d] = mdims(m); return [m.x + w / 2, m.y + d / 2, (HT[m.t] || 2) + .9]; } }
  if (j.state === 'queue') for (const m of S.machines) { const i = m.q.indexOf(j.id); if (i >= 0) { const [w, d] = mdims(m); return i < 2 ? [m.x + .1 + i * 2.3 + 1.05, m.y + d + .2 + .8, 1.5] : null; } }
  if (j.state === 'carried') { const l = S.lifts.find(x => x.job === j.id); if (l) return [l.x / T, l.y / T, 1.8]; }
  const ri = rec.indexOf(j); if (ri >= 0) return ri < 4 ? [.8 + 1.05, REC.y + .2 + ri * 1.7 + .8, 1.3] : null;
  if (j.state === 'lib') return [2.2 + 1, EXP.y + 4.2 + .8, 1.2];
  if (j.state === 'crane' || j.state === 'kit' || j.state === 'gone') return null;
  return [j.px / T - .1, j.py / T, 1.4];
}
function drawTrainTags(rec) {
  TL_HITS.length = 0; if (icam.z < .45) return;
  const S2 = (x, y, z) => { const [ix, iy] = IP(x, y, z); return [(ix - icam.x) * icam.z, (iy - icam.y) * icam.z]; };
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const j of S.jobs) {
    if (j.kind !== 'train') continue; const a = jobAnchor(j, rec); if (!a) continue;
    const st = jstat(j), rk = jRisk(j), risk = rk && rk.late, foc = followId === j.id;
    if (icam.z < .7 && !risk && st.k !== 'dec' && !foc) continue;
    const [sx, sy] = S2(...a); if (sx < -60 || sy < -30 || sx > innerWidth + 60 || sy > innerHeight + 30) continue;
    const code = jcode(j); ctx.font = '800 10px system-ui'; const tw = ctx.measureText(code).width, w = tw + 30, h = 17, x = sx - w / 2, y = sy - h - 6;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; rr(x + 1, y + 2, w, h, 8.5); ctx.fill();
    ctx.fillStyle = risk ? '#d64545' : '#ffffff'; rr(x, y, w, h, 8.5); ctx.fill(); if (foc) { ctx.strokeStyle = '#1e90ff'; ctx.lineWidth = 2.5; ctx.stroke(); }
    ctx.fillStyle = ucol(j); rr(x + 3, y + 3, 5, h - 6, 2.5); ctx.fill();
    ctx.fillStyle = risk ? '#fff' : '#0b1f40'; ctx.textBaseline = 'middle'; ctx.fillText(code, x + 11, y + h / 2 + .5);
    ctx.beginPath(); ctx.arc(x + w - 9, y + h / 2, 6.5, 0, 7); ctx.fillStyle = st.c; ctx.fill();
    if (st.k === 'proc') { const m = S.machines.find(q => q.job === j.id); if (m) { ctx.beginPath(); ctx.arc(x + w - 9, y + h / 2, 6.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, m.prog / m.need)); ctx.strokeStyle = '#0b5c3c'; ctx.lineWidth = 2; ctx.stroke(); } }
    ctx.fillStyle = '#fff'; ctx.font = '800 8px system-ui'; ctx.textAlign = 'center'; ctx.fillText(st.ic === '▶' ? '▶' : (st.ic.length > 1 ? '' : st.ic), x + w - 9, y + h / 2 + .5); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.beginPath(); ctx.moveTo(sx - 4, y + h); ctx.lineTo(sx, y + h + 5); ctx.lineTo(sx + 4, y + h); ctx.fillStyle = risk ? '#d64545' : '#ffffff'; ctx.fill();
    TL_HITS.push({x: x - 4, y: y - 4, w: w + 8, h: h + 12, id: j.id});
  }
  // train (ou lot) suivi : anneau pulsé au sol pour le retrouver d'un coup d'œil
  if (followId != null) { const j = J(followId); const a = j && (jobAnchor(j, rec) || [j.px / T, j.py / T, 1]);
    if (a) { const [sx, sy] = S2(a[0], a[1], 0), t = performance.now() / 1000, k = (t % 1.2) / 1.2, boost = typeof locAt !== 'undefined' && performance.now() - locAt < 4000 ? 1.4 : 1;
      ctx.save(); ctx.lineWidth = 3; ctx.strokeStyle = '#ffd166'; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.ellipse(sx, sy, 30 * icam.z * boost, 17 * icam.z * boost, 0, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1 - k; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(sx, sy, (30 + 30 * k) * icam.z * boost, (17 + 17 * k) * icam.z * boost, 0, 0, 7); ctx.stroke(); ctx.restore();
      if (j.kind === 'part') { const [px, py] = S2(a[0], a[1], a[2] + .6), code = jcode(j); ctx.font = '800 10px system-ui'; const w = ctx.measureText(code).width + 14; ctx.fillStyle = '#ffd166'; rr(px - w / 2, py - 18, w, 16, 8); ctx.fill(); ctx.fillStyle = '#06122a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(code, px, py - 10); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; } } }
  ctx.restore();
}
function trainAt(sx, sy) {   // train posé sous le doigt (bâti, file, chariot)
  const rec = S.jobs.filter(x => ['arrive', 'ready', 'assigned', 'wait'].includes(x.state) && Math.abs(x.px - RECP[0]) < 1 && Math.abs(x.py - RECP[1]) < 1);
  let best = null, bd = 30;
  for (const j of S.jobs) { if (j.kind !== 'train' && !(j.kind === 'part' && j.state !== 'kit' && j.state !== 'gone')) continue; const a = jobAnchor(j, rec); if (!a) continue; const [ix, iy] = IP(a[0], a[1], Math.min(a[2], 1.2) * .5), x = (ix - icam.x) * icam.z, y = (iy - icam.y) * icam.z, d = Math.hypot(x - sx, y - sy); if (d < bd) { bd = d; best = j; } }
  return best;
}
function followStep() {   // la caméra accompagne le train suivi
  if (followId == null || build.on) return; const j = J(followId); if (!j) { followId = null; return; }
  const rec = S.jobs.filter(x => ['arrive', 'ready', 'assigned', 'wait'].includes(x.state) && Math.abs(x.px - RECP[0]) < 1 && Math.abs(x.py - RECP[1]) < 1);
  const a = jobAnchor(j, rec) || [j.px / T, j.py / T, 1]; const sh = !document.getElementById('sheet').classList.contains('hidden'), [ix, iy] = IP(a[0], a[1], 0), tx = ix - innerWidth / 2 / icam.z, ty = iy - innerHeight * (sh ? .24 : .42) / icam.z;
  icam.x += (tx - icam.x) * .12; icam.y += (ty - icam.y) * .12;
}

// ---------- vue de dessus (construction) ----------
function flatMachine(t, x, y, w, h, alpha = 1) {
  const X = x * T + 2, Y = y * T + 2, W_ = w * T - 4, H_ = h * T - 4, c = FLATCOL[t];
  ctx.globalAlpha = alpha; ctx.fillStyle = c; rr(X, Y, W_, H_, 5); ctx.fill(); ctx.strokeStyle = 'rgba(11,31,64,.25)'; ctx.lineWidth = 1; ctx.stroke();
  if (MT[t].liq) { ctx.fillStyle = MT[t].liq; rr(X + 5, Y + 5, W_ - 10, H_ - 10, 3); ctx.fill(); }
  const dark = ['dem', 'rem', 'cnd', 'four', 'chrome'].includes(t);
  ctx.fillStyle = dark ? '#ffffff' : PAL.ink; ctx.font = '700 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText(MT[t].short, X + W_ / 2, Y + H_ / 2 + 3.5); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
}
function drawFlat() { drawPlan(); }
function draw() { try { followStep(); if (build.on) drawFlat(); else drawIso(); } catch (e) { safe('vue', () => { throw e; }); } }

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
const ptrs = new Map(); let pinch = null, moved = false, downT = 0, planEat = false, followId = null;
const curCam = () => (build.on ? cam : icam);
const s2c = (sx, sy) => (build.on ? s2w(sx, sy) : s2i(sx, sy));
const zr = () => (build.on ? [.35, 2.2] : [.3, 2.4]);
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (ptrs.size === 1) { moved = false; downT = performance.now(); planEat = false; if (build.on) { const r = planDown(e.clientX, e.clientY); if (r === 'eat') planEat = true; } }
  if (ptrs.size === 1 && vurpiCanDrag()) { const [ix, iy] = s2i(e.clientX, e.clientY); vdrag = npcHit(ix, iy) === 'vurpi' ? {t0: performance.now(), x: e.clientX, y: e.clientY, on: false} : null; }
  if (ptrs.size === 2) vdrag = null;
  if (ptrs.size === 2 && build.on) { planCand = null; planLine = null; }
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], C = curCam(); pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), z: C.z, w: s2c((a.x + b.x) / 2, (a.y + b.y) / 2)}; moved = true; }
});
cv.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y, C = curCam(); p.x = e.clientX; p.y = e.clientY;
  tdUser = performance.now();
  if (ptrs.size === 1 && vdrag) { if (vdrag.on) { vdrag.x = e.clientX; vdrag.y = e.clientY; vurpiFollow(); moved = true; return; } if (Math.hypot(e.clientX - vdrag.x, e.clientY - vdrag.y) > 8) vdrag = null; else return; }
  if (ptrs.size === 1 && build.on && planMove(e.clientX, e.clientY)) { if (planDrag || planLine) moved = true; }
  else if (ptrs.size === 1) { C.x -= dx / C.z; C.y -= dy / C.z; if (Math.abs(dx) > 2 || Math.abs(dy) > 2) { moved = true; if (!build.on) followId = null; } clampCam(); }
  else if (ptrs.size === 2 && pinch) {
    const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, [z0, z1] = zr();
    C.z = Math.min(z1, Math.max(z0, pinch.z * d / pinch.d)); C.x = pinch.w[0] - mx / C.z; C.y = pinch.w[1] - my / C.z; clampCam();
  }
});
const up = e => {
  const had = ptrs.has(e.pointerId); ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (had && ptrs.size === 0 && build.on) { if (planEat) { planEat = false; return; } if (planUp()) return; }
  if (vdrag) { const was = vdrag.on; vdrag = null; if (was) { vurpiDrop(); return; } }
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
  if (sheetKind === 'parrot') return;   // la vurpillade reste affichée jusqu'à « Retour au jeu »
  if (build.on) {
    if (spagV) return;
    const [wx, wy] = s2w(sx, sy), tx = Math.floor(wx / T), ty = Math.floor(wy / T);
    planTapEmpty(tx, ty); return;
  }
  const [ix, iy] = s2i(sx, sy), [fx, fy] = iso2tile(ix, iy), tx = Math.floor(fx), ty = Math.floor(fy);
  const th = TL_HITS.find(h => sx >= h.x && sx <= h.x + h.w && sy >= h.y && sy <= h.y + h.h); if (th) { openTrain(th.id); snd('click'); return; }
  { const tj = trainAt(sx, sy); if (tj) { if (tj.kind === 'part') openLot(tj.id); else openTrain(tj.id); snd('click'); return; } }
  const who = npcHit(ix, iy); if (who) { npcTap(who); return; }
  const m = hitMachineIso(ix, iy);
  if (m) { selected = m.id; openMachine(m.id); snd('click'); return; }
  if (inR(REC, tx, ty) || (tx < 0 && ty >= REC.y && ty < REC.y + REC.h)) { const L = recLaunch(); openInfo('Réception', `Les trains arrivent ici par camion. Avant le démontage, chacun attend son <b>lancement</b> : dossier de travail, gamme, contrôle d’entrée. Pendant ce temps, il reste à la réception, même si le démontage est libre.${L.n ? `<br><br><b>${L.n} train${L.n > 1 ? 's' : ''} en lancement</b> · le prochain part dans ${Math.max(1, Math.ceil(L.next))} j.` : ''}<br><br>Pour raccourcir ces attentes : l’arbre <b>Méthodes</b> (Vincent et Christophe) et des postes de niveau supérieur.`); return; }
  if (inR(EXP, tx, ty)) { openExp(); return; }
  const b = BAYS.find(b => inR(b.r, tx, ty) && !S.bays[b.id].open); if (b) { openBay(b.id); return; }
  selected = null; closeSheet();
}

// =====================================================================
// 6b. MODE PLAN : construction façon plan d'atelier (clins d'œil à Revit, sans BIM)
//     brouillon + annuler/rétablir, glisser-déposer, cotes temporaires, niveaux de détail, calques, propriétés
// =====================================================================
const PLAN = {lod: 'auto', layers: {spag: false, charge: false, desserte: false, ponts: false, zones: true}, tab: 'postes', tool: 'trace', iso: null, sort: 'charge', secHL: null};
let plan = null, planHist = [], planFut = [], planSel = null, planDrag = null, planLine = null, planCand = null, planQuitAt = 0, planSig = '', nid2 = 1;
const ICO = {dem: '🔧', rem: '🔩', bain: '💧', chrome: '⚗', cnd: '🔍', four: '🔥', usi: '⚙', fin: '🎨', ess: '✅'};

function planInit() {
  plan = {ms: S.machines.map(m => ({id: m.id, t: m.t, x: (m.pend && !m.pend.sell) ? m.pend.x : m.x, y: (m.pend && !m.pend.sell) ? m.pend.y : m.y, r: (m.pend && !m.pend.sell) ? m.pend.r : m.r, lvl: m.lvl})).filter(d => !(M(d.id).pend && M(d.id).pend.sell)),
    aisle: S.aisle || defaultAisles(), cranes: (S.cranes || []).slice(), sells: []};
  planHist = []; planFut = []; planSel = null; planDrag = null; planLine = null; planCand = null;
}
const pSnap = () => JSON.stringify({ms: plan.ms, aisle: plan.aisle, cranes: plan.cranes, sells: plan.sells});
function planPush() { planHist.push(pSnap()); if (planHist.length > 80) planHist.shift(); planFut = []; }
function planRestore(t) { const o = JSON.parse(t); Object.assign(plan, o); if (planSel && !plan.ms.some(d => d.id === planSel)) planSel = null; }
function planUndo() { if (!planHist.length) return; planFut.push(pSnap()); planRestore(planHist.pop()); planRefresh(); snd('click'); }
function planRedo() { if (!planFut.length) return; planHist.push(pSnap()); planRestore(planFut.pop()); planRefresh(); snd('click'); }
const selD = () => (plan && planSel != null ? plan.ms.find(d => d.id === planSel) : null);
const realM = d => (typeof d.id === 'number' ? M(d.id) : null);

// zone d'une case selon la grille d'allées du brouillon
function zoneAtG(x, y, g) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return 'wall';
  if (inR(REC, x, y) || inR(EXP, x, y)) return 'fixed';
  if (g[y * MAP_W + x] === '1') return 'aisle';
  if (x <= 3) return 'free';
  for (const b of BAYS) if (inR(b.r, x, y) && !S.bays[b.id].open) return 'locked';
  for (const k of ['crane', 'chem', 'cnd', 'massif']) if (inR(ZONES[k], x, y)) return k;
  return 'free';
}
function planOk(d) {
  const [w, h] = dims(d);
  for (let i = 0; i < w; i++) for (let k = 0; k < h; k++) { const z = zoneAtG(d.x + i, d.y + k, plan.aisle); if (!MT[d.t].z.includes(z)) return {ok: false, why: z === 'aisle' ? 'Sur une allée' : (z === 'locked' ? 'Travée non aménagée' : (z === 'wall' || z === 'fixed' ? 'Hors zone' : `Se pose ${ZNAME[MT[d.t].z[0]]}`))}; }
  for (const o of plan.ms) { if (o === d) continue; const [ow, oh] = dims(o); if (d.x < o.x + ow && d.x + w > o.x && d.y < o.y + oh && d.y + h > o.y) return {ok: false, why: 'Emplacement occupé'}; }
  return {ok: true};
}
let srvKey = null, srvMap = null;
function planServed(d) {   // desserte selon le brouillon (calcul mis en cache tant que les allées ne changent pas)
  const key = plan.aisle; if (key !== srvKey) { srvKey = key; srvMap = new Map(); }
  const k = d.x + ',' + d.y + ',' + d.r + d.t; if (!srvMap.has(k)) srvMap.set(k, served(d, plan.aisle)); return srvMap.get(k);
}
function findSpotD(t, cx, cy) {
  for (let rad = 0; rad < 40; rad++) for (let dx = -rad; dx <= rad; dx++) for (let dy = -rad; dy <= rad; dy++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
    for (const r of [0, 1]) { const d = {t, x: cx + dx, y: cy + dy, r}; if (planOk(d).ok) return d; }
  }
  return {t, x: cx, y: cy, r: 0};
}

// --- différences avec l'atelier réel : coût et liste des modifications ---
function planDiff() {
  const ch = {add: [], move: [], sell: [], aisAdd: 0, aisDel: 0, crAdd: [], crDel: [], cost: 0, n: 0};
  const cnt = {}; for (const m of S.machines) cnt[m.t] = (cnt[m.t] || 0) + 1;
  for (const d of plan.ms) {
    const m = realM(d);
    if (!m) { const c = Math.round(MT[d.t].cost * Math.pow(1.6, cnt[d.t] || 0)); cnt[d.t] = (cnt[d.t] || 0) + 1; ch.add.push(d); ch.cost += c; d.cost = c; }
    else { const p = m.pend && !m.pend.sell ? m.pend : m; if (p.x !== d.x || p.y !== d.y || p.r !== d.r) { ch.move.push(d); ch.cost += Math.round(m.paid * .1); } }
  }
  for (const id of plan.sells) { const m = M(id); if (m) { ch.sell.push(m); ch.cost -= Math.round(m.paid * .5); } }
  const g0 = S.aisle || defaultAisles(); for (let i = 0; i < g0.length; i++) { if (plan.aisle[i] === '1' && g0[i] !== '1') ch.aisAdd++; else if (plan.aisle[i] !== '1' && g0[i] === '1') ch.aisDel++; }
  ch.cost += Math.ceil(ch.aisAdd * .5);
  const c0 = S.cranes || [];
  for (const id of plan.cranes) if (!c0.includes(id)) { ch.crAdd.push(id); ch.cost += craneCost(SECTORS.find(z => z.id === id)); }
  for (const id of c0) if (!plan.cranes.includes(id)) { ch.crDel.push(id); ch.cost -= Math.round(craneCost(SECTORS.find(z => z.id === id)) * .3); }
  ch.n = ch.add.length + ch.move.length + ch.sell.length + (ch.aisAdd || ch.aisDel ? 1 : 0) + ch.crAdd.length + ch.crDel.length;
  ch.bad = plan.ms.filter(d => !planOk(d).ok);
  return ch;
}
function planApply() { if (!plan) return;
  const ch = planDiff(); if (!ch.n || ch.bad.length || S.money < ch.cost) return;
  S.money -= ch.cost; let wait = 0;
  for (const d of ch.add) { const c = buyCost(d.t); S.machines.push({id: S.nid++, t: d.t, x: d.x, y: d.y, r: d.r, lvl: 1, q: [], job: null, prog: 0, need: 0, util: 0, paid: c}); emit('built', d.t); }
  for (const d of ch.move) { const m = realM(d); if (machineBusy(m)) { m.lock = true; m.pend = {x: d.x, y: d.y, r: d.r}; wait++; } else { m.x = d.x; m.y = d.y; m.r = d.r; delete m.pend; } }
  for (const m of ch.sell) { if (machineBusy(m)) { m.lock = true; m.pend = {sell: true}; wait++; } else S.machines = S.machines.filter(x => x !== m); }
  S.aisle = plan.aisle; aislesChanged(); S.cranes = plan.cranes.slice();
  toast(`📐 Plan validé · ${ch.n} modification${ch.n > 1 ? 's' : ''}${ch.cost ? ` · ${ch.cost > 0 ? '−' : '+'}${fmt(Math.abs(ch.cost))}` : ''}${wait ? ` · ${wait} poste${wait > 1 ? 's' : ''} consigné${wait > 1 ? 's' : ''} : appliqué dès qu’il est libre` : ''}`, 'good');
  snd('place'); vib(20); missionCheck();
  planInit(); planRefresh();
  if (!S.tuto.done) setTimeout(() => { if (build.on) exitBuild(); }, 500);
}
function applyPend(m) {   // appelé par la simulation quand un poste consigné se libère
  const p = m.pend; delete m.pend; m.lock = false;
  if (p.sell) { S.machines = S.machines.filter(x => x !== m); toast(`🗑 ${MT[m.t].name} retiré de l’atelier`); return; }
  if (canPlace(m.t, p.x, p.y, p.r, m.id).ok) { m.x = p.x; m.y = p.y; m.r = p.r; toast(`📐 ${MT[m.t].name} déplacé selon le plan`, 'good'); }
  else toast(`⚠ ${MT[m.t].name} : l’emplacement prévu n’est plus libre, déplacement annulé`, 'badt');
  if (build.on && plan) { const d = plan.ms.find(x => x.id === m.id); if (d && !planHist.length) { d.x = m.x; d.y = m.y; d.r = m.r; } }
}

// --- flux réels (rapports de révision) : base du spaghetti et des propriétés ---
function flows() {
  const F = {}; let n = 0;
  for (const h of S.history) { if (h.tuto) continue; n++; for (const t of h.trips || []) { const k = t.from + '→' + t.to; const f = F[k] || (F[k] = {a: t.from, b: t.to, c: 0, d: 0}); f.c++; f.d += t.d; } }
  return {list: Object.values(F).map(f => Object.assign(f, {d: f.d / f.c})), n: Math.max(1, n)};
}
const SHORT2T = () => Object.fromEntries(Object.keys(MT).map(t => [MT[t].short, t]));
function posOf(name, src) {   // point d'un poste (ou réception / expédition) dans le brouillon ou l'atelier réel
  if (name === 'Réception') return [RECP[0] / T, RECP[1] / T]; if (name === 'Expédition') return [EXPP[0] / T, EXPP[1] / T];
  const t = SHORT2T()[name]; if (!t) return null; const L = src === 'real' ? S.machines : plan.ms; const m = L.find(x => x.t === t); if (!m) return null; const [w, h] = dims(m); return [m.x + w / 2, m.y + h / 2];
}
const manh = (a, b) => (a && b ? Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) : 0);

// --- mission de Mickael : rapprocher les deux postes du trajet le plus coûteux ---
function missionPick() {
  if (S.mission && !S.mission.done) return S.mission;
  if ((S.missions || 0) >= 3) return null;
  const F = flows(); if (F.n < 3) return null;
  const best = F.list.filter(f => f.a !== 'Réception' && f.b !== 'Expédition' && f.d > 22).sort((p, q) => q.c * q.d - p.c * p.d)[0];
  if (!best) return null;
  S.mission = {a: best.a, b: best.b, d0: Math.round(manh(posOf(best.a, 'real'), posOf(best.b, 'real'))), m: Math.round(best.d), done: false};
  return S.mission;
}
function missionCheck() {
  const ms = S.mission; if (!ms || ms.done) return;
  const d = manh(posOf(ms.a, 'real'), posOf(ms.b, 'real')); if (d > ms.d0 * .6) return;
  ms.done = true; S.missions = (S.missions || 0) + 1; S.money += 30; addXp(200);
  say('mickael', `Bien vu ! ${ms.a} et ${ms.b} sont maintenant à ${Math.round(d)} m au lieu de ${ms.d0}. Moins de chariots, moins d’attente : +200 xp et une prime de 30 k€.`, true);
}

// --- niveaux de détail ---
const lodNow = () => (PLAN.lod !== 'auto' ? PLAN.lod : (cam.z < .55 ? 'gro' : (cam.z < 1.15 ? 'moy' : 'det')));
const LODN = {gro: 'Grossier', moy: 'Moyen', det: 'Détaillé'};

// --- dessin du plan (vue de dessus, « nuit bleue ») ---
function grad(x0, y0, x1, y1, c0, c1) { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; }
function pRect(x, y, w, h, fill, r = 2, stroke, lw = 1) { rr(x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } }
function pCirc(x, y, r, fill, stroke, lw = 1) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } }
function planStation(d, lod, alpha = 1) {   // dessin de dessus d'un poste (Moyen : à plat · Détaillé : relief léger)
  const [w0, h0] = dims(d), X = d.x * T, Y = d.y * T, W = w0 * T, H = h0 * T, t = d.t, det = lod === 'det';
  ctx.save(); ctx.globalAlpha = alpha;
  if (d.r) { ctx.translate(X + W / 2, Y + H / 2); ctx.rotate(Math.PI / 2); ctx.translate(-(X + H / 2), -(Y + W / 2)); }
  const w = d.r ? H : W, h = d.r ? W : H;
  if (det) { ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 6; ctx.shadowOffsetX = 3; ctx.shadowOffsetY = 4; }
  const L = (px, py, pw, ph, f, r = 2) => pRect(X + px * w, Y + py * h, pw * w, ph * h, f, r, det ? 'rgba(0,0,0,.25)' : '#e9f2ff', det ? .6 : .8);
  const Cc = (px, py, r, f) => pCirc(X + px * w, Y + py * h, r * Math.min(w, h), f, det ? 'rgba(0,0,0,.25)' : '#e9f2ff', det ? .6 : .8);
  const base = det ? grad(X, Y, X + w, Y + h, '#56627c', '#2f3a52') : '#163f7e';
  const metal = det ? grad(X, Y, X + w, Y + h, '#eef2f7', '#a8b4c6') : '#c9d3e2';
  const navy = det ? grad(X, Y, X + w, Y + h, '#4b7bcc', '#1d3f7a') : '#2a5ea8';
  L(.05, .05, .9, .9, base, 4); ctx.shadowColor = 'transparent';
  if (t === 'dem' || t === 'rem') { L(.1, .12, .1, .76, navy); L(.8, .12, .1, .76, navy); L(.47, .2, .06, .6, metal, 1); L(.25, .46, .5, .08, metal, 1); L(.22, .36, .1, .28, '#22262e', 3); L(.68, .36, .1, .28, '#22262e', 3); Cc(.5, .5, .07, det ? '#f2c230' : '#e9f2ff'); }
  else if (t === 'bain') { L(.16, .16, .68, .68, det ? grad(X, Y, X + w, Y + h, '#bfe6ff', '#3f8fd0') : '#4f8fd0', 3); L(.04, .46, .92, .07, '#8a94a6', 1); }
  else if (t === 'chrome') { ['#e8973a', '#3aa870', '#4f8fd0'].forEach((c, i) => L(.14, .1 + i * .29, .72, .23, det ? grad(X, Y, X + w, Y + h, '#ffffffaa', c) : c, 2)); }
  else if (t === 'cnd') { L(.12, .18, .76, .64, '#1d1640', 2); if (det) { const g = ctx.createRadialGradient(X + w / 2, Y + h / 2, 1, X + w / 2, Y + h / 2, h * .4); g.addColorStop(0, 'rgba(180,140,255,.8)'); g.addColorStop(1, 'rgba(180,140,255,0)'); ctx.fillStyle = g; ctx.fillRect(X, Y, w, h); } else Cc(.5, .5, .28, 'rgba(180,140,255,.35)'); L(.36, .38, .28, .24, metal, 1); }
  else if (t === 'four') { L(.07, .18, .72, .64, '#26232c', 2); ctx.strokeStyle = '#ff6a3a'; ctx.lineWidth = 1.3; for (let i = 0; i < 10; i++) { const xx = X + (.11 + i * .066) * w; ctx.beginPath(); ctx.moveTo(xx, Y + .24 * h); ctx.lineTo(xx, Y + .76 * h); ctx.stroke(); } L(.83, .25, .09, .5, '#9fb0c8', 1); Cc(.875, .36, .05, '#35c98a'); }
  else if (t === 'usi') { L(.06, .1, .88, .8, det ? metal : '#2a5ea8', 4); L(.11, .25, .5, .5, det ? '#5a6680' : '#163f7e', 2); ctx.strokeStyle = '#c9d3e2'; ctx.lineWidth = .7; for (let i = 0; i < 4; i++) { const yy = Y + (.33 + i * .1) * h; ctx.beginPath(); ctx.moveTo(X + .13 * w, yy); ctx.lineTo(X + .59 * w, yy); ctx.stroke(); } Cc(.78, .5, .24, det ? '#2b2f38' : '#163f7e'); Cc(.78, .5, .08, det ? '#f2c230' : '#e9f2ff'); }
  else if (t === 'fin') { L(.1, .1, .8, .8, det ? '#cfd8e5' : '#1a4a8f', 2); ctx.strokeStyle = det ? '#9fb0c8' : '#2a5ea8'; ctx.lineWidth = .7; for (let i = 0; i < 6; i++) { const yy = Y + (.2 + i * .12) * h; ctx.beginPath(); ctx.moveTo(X + .1 * w, yy); ctx.lineTo(X + .9 * w, yy); ctx.stroke(); } Cc(.5, .5, .13, det ? '#f2a33a' : '#7fe0b0'); }
  else if (t === 'ess') { L(.14, .14, .72, .72, det ? '#2a4f97' : '#1a4a8f', 2); L(.46, .18, .08, .64, metal, 1); L(.2, .46, .6, .08, metal, 1); Cc(.5, .5, .1, det ? '#d64545' : '#45d6a0'); L(.7, .7, .14, .12, '#35c98a', 1); }
  ctx.restore();
  // sortie (point de dépose des chariots)
  const [ox, oy] = outPos(d); ctx.fillStyle = '#ffcf6e'; ctx.beginPath(); ctx.moveTo(ox - 4, oy - 4); ctx.lineTo(ox + 2, oy); ctx.lineTo(ox - 4, oy + 4); ctx.fill();
}
function dimLine(x0, y0, x1, y1, txt) {   // cote temporaire bleue
  ctx.strokeStyle = '#5ab8ff'; ctx.fillStyle = '#5ab8ff'; ctx.lineWidth = 1.4 / cam.z;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  const a = Math.atan2(y1 - y0, x1 - x0), s = 6 / cam.z;
  for (const [x, y, k] of [[x0, y0, 0], [x1, y1, Math.PI]]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a + k + .45) * s, y + Math.sin(a + k + .45) * s); ctx.lineTo(x + Math.cos(a + k - .45) * s, y + Math.sin(a + k - .45) * s); ctx.fill(); }
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; ctx.font = `800 ${11 / cam.z}px system-ui`; const tw = ctx.measureText(txt).width + 8 / cam.z;
  pRect(mx - tw / 2, my - 8 / cam.z, tw, 15 / cam.z, '#06122a', 3 / cam.z, '#5ab8ff', 1 / cam.z); ctx.fillStyle = '#5ab8ff'; ctx.textAlign = 'center'; ctx.fillText(txt, mx, my + 4 / cam.z); ctx.textAlign = 'left';
}
function freeRun(d, dx, dy) {   // distance libre (en cases) depuis le bord d'un poste jusqu'au premier obstacle
  const [w, h] = dims(d), occ = (x, y) => x < 0 || y < 0 || x >= MAP_W || y >= MAP_H || plan.aisle[y * MAP_W + x] === '1' || plan.ms.some(o => { if (o === d) return false; const [ow, oh] = dims(o); return x >= o.x && x < o.x + ow && y >= o.y && y < o.y + oh; });
  for (let k = 0; k < 20; k++) {
    if (dx) { const x = dx > 0 ? d.x + w + k : d.x - 1 - k; for (let y = d.y; y < d.y + h; y++) if (occ(x, y)) return k; }
    else { const y = dy > 0 ? d.y + h + k : d.y - 1 - k; for (let x = d.x; x < d.x + w; x++) if (occ(x, y)) return k; }
  }
  return null;
}
function drawPlan() {
  const lod = lodNow(), Ly = PLAN.layers, WW = MAP_W * T, WH = MAP_H * T;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#061a3d'; ctx.fillRect(0, 0, innerWidth, innerHeight);
  const z = cam.z * dpr; ctx.setTransform(z, 0, 0, z, -cam.x * z, -cam.y * z);
  // sol : dalles (Détaillé), grille fine (Moyen), grille large (Grossier)
  ctx.fillStyle = lod === 'det' ? '#123a74' : '#0a2a5e'; ctx.fillRect(0, 0, WW, WH);
  ctx.lineWidth = lod === 'det' ? 1 : .6; ctx.strokeStyle = lod === 'det' ? '#0d2f63' : '#24528f'; const step = lod === 'det' ? 4 : (lod === 'moy' ? 1 : 5);
  ctx.beginPath(); for (let i = 0; i <= MAP_W; i += step) { ctx.moveTo(i * T, 0); ctx.lineTo(i * T, WH); } for (let k = 0; k <= MAP_H; k += step) { ctx.moveTo(0, k * T); ctx.lineTo(WW, k * T); } ctx.stroke();
  if (lod === 'moy') { ctx.strokeStyle = '#3a6cb4'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i <= MAP_W; i += 5) { ctx.moveTo(i * T, 0); ctx.lineTo(i * T, WH); } for (let k = 0; k <= MAP_H; k += 5) { ctx.moveTo(0, k * T); ctx.lineTo(WW, k * T); } ctx.stroke(); }
  // zones
  const ZC = {crane: '#5aa0ff', chem: '#ff7b7b', cnd: '#a58bff', massif: '#45d6a0'}, ZT = {crane: '#2c5aa0', chem: '#7a3446', cnd: '#4f3c8f', massif: '#1f6b55'};
  for (const k in ZONES) {
    const r = ZONES[k], x = r.x * T, y = r.y * T, w = r.w * T, h = r.h * T;
    if (lod === 'gro') { pRect(x + 3, y + 3, w - 6, h - 6, ZC[k] + '55', 8, ZC[k], 2.5); const n = plan.ms.filter(d => inR(r, d.x, d.y)).length; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '900 30px system-ui'; ctx.fillText(ZLABEL[k].replace(' 10 t', ''), x + w / 2, y + h / 2); ctx.font = '700 22px system-ui'; ctx.fillStyle = '#ffffffcc'; ctx.fillText(`${n} poste${n > 1 ? 's' : ''}`, x + w / 2, y + h / 2 + 30); ctx.textAlign = 'left'; }
    else {
      if (lod === 'det') { ctx.fillStyle = ZT[k] + '99'; ctx.fillRect(x, y, w, h); if (k === 'chem') { ctx.lineWidth = 5; ctx.setLineDash([9, 9]); ctx.strokeStyle = '#f2c230'; ctx.strokeRect(x + 3, y + 3, w - 6, h - 6); ctx.lineDashOffset = 9; ctx.strokeStyle = '#1b2338'; ctx.strokeRect(x + 3, y + 3, w - 6, h - 6); ctx.lineDashOffset = 0; ctx.setLineDash([]); } }
      else if (Ly.zones) { ctx.fillStyle = ZC[k] + '14'; ctx.fillRect(x, y, w, h); }
      ctx.setLineDash([7, 5]); ctx.strokeStyle = ZC[k]; ctx.lineWidth = 1.4; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4); ctx.setLineDash([]);
      ctx.fillStyle = ZC[k]; ctx.font = '800 10px system-ui'; ctx.fillText(ZLABEL[k], x + 7, y + 15);
    }
  }
  for (const [r, lab] of [[REC, 'RÉCEPTION'], [EXP, 'EXPÉDITION']]) { ctx.fillStyle = '#1b4a8c'; ctx.fillRect(r.x * T, r.y * T, r.w * T, r.h * T); ctx.fillStyle = '#a9d3ff'; ctx.font = '800 10px system-ui'; ctx.fillText(lab, r.x * T + 6, r.y * T + 15); }
  for (const b of BAYS) {
    const st = S.bays[b.id]; if (st.open) continue; const r = b.r, x = r.x * T, y = r.y * T, w = r.w * T, h = r.h * T;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = '#0b2550'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(243,178,63,.25)'; ctx.lineWidth = 5; for (let i = -h; i < w; i += 20) { ctx.beginPath(); ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + h, y); ctx.stroke(); } ctx.restore();
    ctx.fillStyle = '#ffcf6e'; ctx.font = '800 13px system-ui'; ctx.textAlign = 'center'; ctx.fillText(st.end !== null ? `Chantier travée ${b.id}` : `🔒 Travée ${b.id}`, x + w / 2, y + h / 2 - 2); ctx.font = '600 11px system-ui'; ctx.fillText(st.end !== null ? `${Math.max(0, Math.ceil(st.end - S.day))} j restants` : `${fmt(b.cost)} · ${b.days} jours`, x + w / 2, y + h / 2 + 15); ctx.textAlign = 'left';
  }
  // allées
  const g = plan.aisle, g0 = S.aisle || defaultAisles();
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const a = g[y * MAP_W + x] === '1', a0 = g0[y * MAP_W + x] === '1';
    if (a) { ctx.fillStyle = lod === 'gro' ? 'rgba(255,255,255,.22)' : (a0 ? 'rgba(255,255,255,.11)' : 'rgba(53,201,138,.35)'); ctx.fillRect(x * T, y * T, T + .5, T + .5);
      if (lod === 'det') { ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 1.4; ctx.beginPath(); if (g[y * MAP_W + x - 1] !== '1' && x > 0) { ctx.moveTo(x * T + 1, y * T); ctx.lineTo(x * T + 1, y * T + T); } if (x < MAP_W - 1 && g[y * MAP_W + x + 1] !== '1') { ctx.moveTo(x * T + T - 1, y * T); ctx.lineTo(x * T + T - 1, y * T + T); } if (y > 0 && g[(y - 1) * MAP_W + x] !== '1') { ctx.moveTo(x * T, y * T + 1); ctx.lineTo(x * T + T, y * T + 1); } if (y < MAP_H - 1 && g[(y + 1) * MAP_W + x] !== '1') { ctx.moveTo(x * T, y * T + T - 1); ctx.lineTo(x * T + T, y * T + T - 1); } ctx.stroke(); } }
    else if (a0) { ctx.fillStyle = 'rgba(255,107,107,.3)'; ctx.fillRect(x * T, y * T, T, T); }
  }
  // ponts roulants (calque, ou onglet Ponts, ou détail fin)
  const showP = Ly.ponts || PLAN.tab === 'ponts';
  for (const z0 of SECTORS) {
    const own = plan.cranes.includes(z0.id), q = z0.r; if (!own && !showP) continue; if (z0.bay && !S.bays[z0.bay].open) continue;
    const x = q.x * T, y = q.y * T, w = q.w * T, h = q.h * T;
    if (own && (lod === 'det' || showP)) { ctx.strokeStyle = '#7f8da3'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y + 3); ctx.lineTo(x + w, y + 3); ctx.moveTo(x, y + h - 3); ctx.lineTo(x + w, y + h - 3); ctx.stroke(); const bx = x + w * .45; ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 3; pRect(bx, y + 1, T * 1.1, h - 2, '#f2c230', 2); ctx.restore(); pRect(bx - 3, y + h * .45, T * 1.1 + 6, T * 1.1, '#2b2f38', 2); }
    if (showP) { ctx.fillStyle = own ? 'rgba(90,160,255,.13)' : 'rgba(255,255,255,.03)'; ctx.fillRect(x, y, w, h); ctx.setLineDash(own ? [] : [6, 5]); ctx.strokeStyle = PLAN.secHL === z0.id ? '#fff' : (own ? '#5aa0ff' : '#5aa0ff88'); ctx.lineWidth = PLAN.secHL === z0.id ? 3.5 : 2; ctx.strokeRect(x + 4, y + 4, w - 8, h - 8); ctx.setLineDash([]); ctx.fillStyle = '#a9d3ff'; ctx.font = '800 10px system-ui'; ctx.fillText(`🏗 ${z0.n}${own ? '' : ' · ' + fmt(craneCost(z0))}`, x + 9, y + h - 9); }
  }
  // calque desserte
  if (Ly.desserte) for (const d of plan.ms) { const [ox, oy] = outPos(d), ok = planServed(d); pCirc(ox, oy, ok ? 10 * T : 9, ok ? 'rgba(53,201,138,.05)' : 'rgba(255,107,107,.25)', ok ? 'rgba(53,201,138,.45)' : '#ff6b6b', 1.2); }
  // postes
  const L = Ly.charge ? loadModel() : null;
  for (const d of plan.ms) {
    const dimm = PLAN.iso && d.t !== PLAN.iso ? .15 : 1, [w, h] = dims(d), X = d.x * T, Y = d.y * T;
    if (lod === 'gro') { ctx.globalAlpha = dimm; pRect(X + 2, Y + 2, w * T - 4, h * T - 4, 'rgba(255,255,255,.08)', 4, '#ffffff99', 1.2); ctx.globalAlpha = 1; }
    else planStation(d, lod, dimm);
    if (L) { const v = Math.round((L.by[d.t] || 0) * 100), c = v < 60 ? '#35c98a' : (v < 85 ? '#f3b23f' : '#ff6b6b'); ctx.globalAlpha = dimm; pRect(X, Y, w * T, h * T, c + '55', 4, c, 2.5); pRect(X + w * T / 2 - 20, Y + h * T / 2 - 9, 40, 18, c, 9); ctx.fillStyle = '#06122a'; ctx.font = '900 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(isFinite(v) ? v + ' %' : '∞', X + w * T / 2, Y + h * T / 2 + 4); ctx.textAlign = 'left'; ctx.globalAlpha = 1; }
    if (lod !== 'gro') { ctx.globalAlpha = dimm; ctx.fillStyle = '#e9f2ff'; ctx.font = `800 ${Math.max(9, 10 / Math.max(cam.z, .7))}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(MT[d.t].short, X + w * T / 2, Y + h * T + 12); ctx.textAlign = 'left'; ctx.globalAlpha = 1; }
    if (!realM(d)) { ctx.fillStyle = '#35c98a'; ctx.font = '800 9px system-ui'; ctx.fillText('NOUVEAU', X + 3, Y - 4); }
    const m = realM(d); if (m && m.pend) { ctx.fillStyle = '#ffcf6e'; ctx.font = '800 9px system-ui'; ctx.fillText('🔒 en attente', X + 3, Y - 4); }
    const ok = planOk(d); if (!ok.ok) { pRect(X - 2, Y - 2, w * T + 4, h * T + 4, 'rgba(255,107,107,.25)', 4, '#ff6b6b', 2.5); }
    else if (!planServed(d) && lod !== 'gro') { ctx.setLineDash([5, 4]); ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 2; ctx.strokeRect(X - 3, Y - 3, w * T + 6, h * T + 6); ctx.setLineDash([]); pRect(X + w * T / 2 - 40, Y - 20, 80, 15, '#ff6b6b', 7); ctx.fillStyle = '#fff'; ctx.font = '800 9px system-ui'; ctx.textAlign = 'center'; ctx.fillText('non desservi', X + w * T / 2, Y - 9.5); ctx.textAlign = 'left'; }
  }
  // calque spaghetti : trajets réels des trains, épaisseur = fréquence
  if (Ly.spag) {
    const F = flows();
    for (const f of F.list) {
      const a = posOf(f.a), b = posOf(f.b); if (!a || !b) continue; const wv = Math.min(8, 1.5 + f.c / F.n * 5);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const [lw, col] of [[wv + 6, 'rgba(255,122,26,.18)'], [wv * .55, 'rgba(255,154,61,.95)']]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(a[0] * T, a[1] * T); ctx.lineTo(b[0] * T, a[1] * T); ctx.lineTo(b[0] * T, b[1] * T); ctx.stroke(); }
    }
  }
  // tracé d'allée en cours
  if (planLine) { for (const [x, y] of linePath(planLine.a, planLine.b)) { ctx.fillStyle = PLAN.tool === 'trace' ? 'rgba(90,184,255,.55)' : 'rgba(255,107,107,.45)'; ctx.fillRect(x * T + 1, y * T + 1, T - 2, T - 2); }
    const p = linePath(planLine.a, planLine.b), e = p[p.length - 1]; for (const q of [planLine.a, e]) pCirc(q[0] * T + T / 2, q[1] * T + T / 2, 8, '#2f8cff', '#fff', 2.5);
    dimLine(planLine.a[0] * T + T / 2, planLine.a[1] * T - 10, planLine.a[0] * T + T / 2 + 1, planLine.a[1] * T - 10, `${p.length} m`); }
  // sélection : cadre bleu, poignées, rotation ; cotes temporaires et accroches pendant le glissé
  const sd = selD();
  if (sd) {
    const [w, h] = dims(sd), X = sd.x * T, Y = sd.y * T, W = w * T, H = h * T;
    ctx.fillStyle = 'rgba(30,144,255,.14)'; ctx.fillRect(X - 3, Y - 3, W + 6, H + 6); ctx.strokeStyle = '#1e90ff'; ctx.lineWidth = 2.4 / Math.min(1, cam.z); ctx.strokeRect(X - 3, Y - 3, W + 6, H + 6);
    for (const [qx, qy] of [[0, 0], [W, 0], [0, H], [W, H]]) pRect(X + qx - 4 - 3 * Math.sign(.5 - qx / Math.max(W, 1)), Y + qy - 4 - 3 * Math.sign(.5 - qy / Math.max(H, 1)), 8, 8, '#fff', 1, '#1e90ff', 1.5);
    const gx = X + W / 2, gy = Y - 18 / cam.z; pCirc(gx, gy, 10 / cam.z, '#1e90ff', '#fff', 1.5); ctx.fillStyle = '#fff'; ctx.font = `900 ${12 / cam.z}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('⟳', gx, gy + 4 / cam.z); ctx.textAlign = 'left';
    if (planDrag) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = freeRun(sd, dx, dy); if (k == null || k > 15) continue;
        if (dx) { const yy = Y + H / 2 + 14, x0 = dx > 0 ? X + W : X - k * T, x1 = dx > 0 ? X + W + k * T : X; if (k) dimLine(x0, yy, x1, yy, `${k} m`); }
        else { const xx = X + W / 2 + 14, y0 = dy > 0 ? Y + H : Y - k * T, y1 = dy > 0 ? Y + H + k * T : Y; if (k) dimLine(xx, y0, xx, y1, `${k} m`); }
      }
      const cx = sd.x + w / 2, cy = sd.y + h / 2;
      for (const o of plan.ms) { if (o === sd) continue; const [ow, oh] = dims(o), ocx = o.x + ow / 2, ocy = o.y + oh / 2; ctx.setLineDash([3, 4]); ctx.strokeStyle = '#35c98a'; ctx.lineWidth = 1.2; if (Math.abs(ocx - cx) < .01) { ctx.beginPath(); ctx.moveTo(cx * T, Math.min(cy, ocy) * T); ctx.lineTo(cx * T, Math.max(cy, ocy) * T); ctx.stroke(); } if (Math.abs(ocy - cy) < .01) { ctx.beginPath(); ctx.moveTo(Math.min(cx, ocx) * T, cy * T); ctx.lineTo(Math.max(cx, ocx) * T, cy * T); ctx.stroke(); } ctx.setLineDash([]); }
    }
  }
  ctx.strokeStyle = '#e9f2ff'; ctx.lineWidth = lod === 'det' ? 6 : 3; ctx.strokeRect(-3, -3, WW + 6, WH + 6);
  // tutoriel : projecteur sur la zone chimique
  if (!S.tuto.done && S.tuto.step === 5) {
    const zc = ZONES.chem, p = .5 + .5 * Math.sin(performance.now() / 300);
    ctx.fillStyle = 'rgba(2,10,25,.3)'; ctx.beginPath(); ctx.rect(-600, -600, WW + 1200, WH + 1200); ctx.rect(zc.x * T + zc.w * T, zc.y * T, -zc.w * T, zc.h * T); ctx.fill('evenodd');
    ctx.strokeStyle = `rgba(255,107,107,${.5 + .5 * p})`; ctx.lineWidth = 4; ctx.setLineDash([10, 6]); ctx.strokeRect(zc.x * T + 3, zc.y * T + 3, zc.w * T - 6, zc.h * T - 6); ctx.setLineDash([]);
  }
  if (chapSugg) drawChapPlan(z);
  if (spagV) drawSpag(z);
}
function drawChapPlan(z) {   // chapitre « allées » : trajet actuel en rouge, allée suggérée en bleu, nouveau trajet en vert
  const g = chapSugg; ctx.setTransform(z, 0, 0, z, -cam.x * z, -cam.y * z);
  const line = (pts, col, w, dash) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); ctx.setLineDash([]); };
  line(g.before, 'rgba(255,107,107,.9)', 4, [10, 8]);
  for (const [x, y] of g.tiles) { const on = plan && plan.aisle[y * MAP_W + x] === '1'; ctx.fillStyle = on ? 'rgba(53,201,138,.35)' : 'rgba(89,193,255,.3)'; ctx.fillRect(x * T + 1, y * T + 1, T - 2, T - 2); ctx.strokeStyle = on ? '#35c98a' : '#59c1ff'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.strokeRect(x * T + 2, y * T + 2, T - 4, T - 4); ctx.setLineDash([]); }
  if (g.path.length) line(g.path.map(([x, y]) => [(x + .5) * T, (y + .5) * T]), '#35c98a', 5);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const tagAt = (p, txt, bg, fg) => { const sx = (p[0] - cam.x) * cam.z, sy = (p[1] - cam.y) * cam.z; ctx.font = '800 11.5px system-ui'; const w = ctx.measureText(txt).width + 16; ctx.fillStyle = bg; rr(sx - w / 2, sy - 22, w, 19, 9.5); ctx.fill(); ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.fillText(txt, sx, sy - 8.5); ctx.textAlign = 'left'; };
  const mid = a => a[Math.floor(a.length / 2)];
  tagAt(mid(g.before), `avant : ${g.d0} cases`, '#ff6b6b', '#fff');
  if (g.path.length) tagAt(((t) => [(t[0] + .5) * T, (t[1] + .5) * T])(mid(g.path)), `après : ${g.d1} cases`, '#35c98a', '#06122a');
}
function linePath(a, b) {   // allée en ligne droite ou en L (horizontale puis verticale)
  const p = [], sx = Math.sign(b[0] - a[0]), sy = Math.sign(b[1] - a[1]);
  let x = a[0], y = a[1]; p.push([x, y]); while (x !== b[0]) { x += sx; p.push([x, y]); } while (y !== b[1]) { y += sy; p.push([x, y]); }
  return p;
}
function aisleBlocked(x, y) { return x < 0 || y < 0 || x >= MAP_W || y >= MAP_H || inR(REC, x, y) || inR(EXP, x, y) || BAYS.some(b => inR(b.r, x, y) && !S.bays[b.id].open) || plan.ms.some(o => { const [ow, oh] = dims(o); return x >= o.x && x < o.x + ow && y >= o.y && y < o.y + oh; }); }
function setAisle(pts, v) { const a = plan.aisle.split(''); let n = 0; for (const [x, y] of pts) { if (aisleBlocked(x, y)) continue; const i = y * MAP_W + x; if (a[i] !== v) { a[i] = v; n++; } } plan.aisle = a.join(''); return n; }
function linkToNetwork(d) {   // chemin le plus court du point de sortie du poste vers une allée reliée à la réception
  const [ox, oy] = outPos(d), s = [Math.floor(ox / T), Math.floor(oy / T)], comp = comps(plan.aisle), rc = recComp(plan.aisle);
  const prev = new Map(), key = (x, y) => y * MAP_W + x, q = [s]; prev.set(key(...s), null);
  for (let h = 0; h < q.length; h++) {
    const [x, y] = q[h];
    if (plan.aisle[key(x, y)] === '1' && comp[key(x, y)] === rc) { const path = []; let k = key(x, y); while (k != null) { path.push([k % MAP_W, (k / MAP_W) | 0]); k = prev.get(k); } return path; }
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const k = key(nx, ny); if (prev.has(k) || aisleBlocked(nx, ny)) continue; prev.set(k, key(x, y)); q.push([nx, ny]); }
  }
  return null;
}

// --- gestes du mode plan (appelés par la gestion des pointeurs) ---
function hitDraft(wx, wy) { for (let i = plan.ms.length - 1; i >= 0; i--) { const d = plan.ms[i], [w, h] = dims(d); if (wx >= d.x * T - 4 && wx <= (d.x + w) * T + 4 && wy >= d.y * T - 4 && wy <= (d.y + h) * T + 4) return d; } return null; }
function planDown(sx, sy) {
  if (spagV) return null;   // vue spaghetti : lecture seule (on peut seulement déplacer la vue)
  const [wx, wy] = s2w(sx, sy), tx = Math.floor(wx / T), ty = Math.floor(wy / T);
  if (PLAN.tab === 'allees') { planLine = {a: [tx, ty], b: [tx, ty]}; return true; }
  const sd = selD();
  if (sd) { const [w] = dims(sd), gx = (sd.x + w / 2) * T, gy = sd.y * T - 18 / cam.z; if (Math.hypot(wx - gx, wy - gy) < 16 / cam.z) { planRotate(); planCand = null; return 'eat'; } }
  const d = hitDraft(wx, wy);
  if (d) { planCand = {d, t0: performance.now(), sx, sy, ox: wx / T - d.x, oy: wy / T - d.y, sel: planSel === d.id}; return true; }
  return false;
}
function planMove(sx, sy) {
  if (spagV) return false;
  const [wx, wy] = s2w(sx, sy);
  if (planLine) { planLine.b = [Math.floor(wx / T), Math.floor(wy / T)]; return true; }
  if (planDrag) {
    const d = planDrag.d, [w, h] = dims(d), nx = Math.max(0, Math.min(MAP_W - w, Math.round(wx / T - planDrag.ox))), ny = Math.max(0, Math.min(MAP_H - h, Math.round(wy / T - planDrag.oy)));
    if (nx !== d.x || ny !== d.y) { d.x = nx; d.y = ny; vib(4); planRefresh(); }
    $('buildbar').classList.add('min');   // le panneau se replie pendant le glissé
    // bord de l'écran : la vue suit le doigt
    const edge = 46; if (sx < edge) cam.x -= 6 / cam.z; if (sx > innerWidth - edge) cam.x += 6 / cam.z; if (sy < edge + 90) cam.y -= 6 / cam.z; if (sy > innerHeight * .62) cam.y += 6 / cam.z; clampCam();
    return true;
  }
  if (planCand) {
    const held = performance.now() - planCand.t0, dist = Math.hypot(sx - planCand.sx, sy - planCand.sy);
    if (dist > 7) { if (planCand.sel || held > 230) { planPush(); planDrag = {d: planCand.d, ox: planCand.ox, oy: planCand.oy}; planSel = planCand.d.id; planCand = null; vib(12); planRefresh(); return true; } planCand = null; return false; }
    return true;
  }
  return false;
}
function planUp() {
  if (spagV) return;
  if (planLine) { const pts = linePath(planLine.a, planLine.b); planLine = null; planPush(); const n = setAisle(pts, PLAN.tool === 'trace' ? '1' : '0'); if (!n) planHist.pop(); else snd('place'); planRefresh(); return true; }
  if (planDrag) { planDrag = null; $('buildbar').classList.remove('min'); planRefresh(); return true; }
  if (planCand) { planSel = planCand.d.id; planCand = null; PLAN.tab = PLAN.tab === 'allees' ? 'postes' : PLAN.tab; $('buildbar').classList.remove('min'); planRefresh(); snd('click'); return true; }
  return false;
}
function planTapEmpty(tx, ty) {
  if (PLAN.tab === 'ponts') { const z0 = SECTORS.find(z => inR(z.r, tx, ty)); if (z0) { PLAN.secHL = z0.id; planRefresh(); return; } }
  const b = BAYS.find(b => inR(b.r, tx, ty) && !S.bays[b.id].open); if (b) { openBay(b.id); return; }
  if (planSel != null) { planSel = null; planRefresh(); }
}
function planRotate() { const d = selD(); if (!d) return; planPush(); d.r = d.r ? 0 : 1; snd('click'); planRefresh(); }

// --- interface : barre du haut, calques, panneau du bas ---
function enterBuild() {
  syncCam(true); build.on = true; selected = null; followId = null; closeSheet(); setTab('usine'); planInit(); missionPick();
  build.prevSpeed = S.speed; if (S.speed) setSpeed(0);   // le temps s'arrête pendant la conception du plan
  document.body.classList.add('building'); $('nav').classList.add('hidden'); $('buildbar').classList.remove('hidden'); $('plantop').classList.remove('hidden');
  if (!$('pb-pal').childElementCount) renderPalette();
  PLAN.tab = 'postes'; planRefresh(); emit('buildmode'); renderTuto();
  if (!S.tuto.done && S.tuto.step === 5) tutoChromeFocus();
}
function exitBuild(force) {
  if (!force && plan && planDiff().n) { openSheet('pquit', `<h3>Quitter le mode plan ?</h3><p class="sm mut" style="margin:6px 0 4px">${planDiff().n} modification(s) ne sont pas encore appliquées à l’atelier.</p><div class="btns"><button class="btn" data-a="pokquit" ${planDiff().bad.length || S.money < planDiff().cost ? 'disabled' : ''}>Valider et quitter · ${fmt(Math.max(0, planDiff().cost))}</button></div><div class="btns"><button class="btn danger" data-a="pdrop">Abandonner les modifications</button><button class="btn alt" data-a="closesheet">Continuer</button></div>`); return; }
  planQuitAt = 0; PLAN.iso = null; syncCam(false); build.on = false; plan = null; document.body.classList.remove('building'); if (build.prevSpeed && S.tuto.done) setSpeed(build.prevSpeed); build.prevSpeed = 0;
  $('nav').classList.remove('hidden'); $('buildbar').classList.add('hidden'); $('plantop').classList.add('hidden'); $('isof').classList.add('hidden'); closeSheet(); renderTuto();
}
function renderPalette() {
  const box = $('pb-pal'); box.innerHTML = '';
  for (const t of MT_ORDER) {
    const b = document.createElement('button'); b.className = 'bcard'; b.dataset.a = 'padd'; b.dataset.id = t;
    const mc = miniCanvas(t); b.appendChild(mc.c); b.insertAdjacentHTML('beforeend', `<b>${MT[t].short}</b><span data-pc="${t}"></span>`); box.appendChild(b); mc.draw();
  }
}
function planAdd(t) {
  const [wx, wy] = s2w(innerWidth / 2, innerHeight * .38), d = findSpotD(t, Math.floor(wx / T) - 1, Math.floor(wy / T) - 1);
  planPush(); d.id = 'n' + (nid2++); d.lvl = 1; plan.ms.push(d); planSel = d.id; snd('click'); planRefresh();
  const [w, h] = dims(d); if (Math.abs((d.x + w / 2) * T - wx) > innerWidth / cam.z * .4 || Math.abs((d.y + h / 2) * T - wy) > innerHeight / cam.z * .25) focusOn(d.x, d.y, .35);
  return d;
}
function propsHtml(d) {
  const m = realM(d), [w, h] = dims(d), ok = planOk(d), L = loadModel(), v = Math.round((L.by[d.t] || 0) * 100), F = flows(), nm = MT[d.t].short;
  const ins = F.list.filter(f => f.b === nm).sort((a, b) => b.c - a.c).slice(0, 2), outs = F.list.filter(f => f.a === nm).sort((a, b) => b.c - a.c).slice(0, 2);
  const traffic = Math.round(F.list.filter(f => f.b === nm).reduce((a, f) => a + f.c, 0) / F.n * 10) / 10;
  const cz = craneAt(Math.floor(d.x + w / 2), Math.floor(d.y + h / 2)), inCrane = cz && plan.cranes.includes(cz.id);
  const z = zoneAtG(d.x, d.y, plan.aisle), zn = {crane: 'Travée pont roulant', chem: 'Zone chimique', cnd: 'Salle CND', massif: 'Massif d’essais', free: 'Zone libre', aisle: 'Allée'}[z] || z;
  // impact d'un déplacement : distances des trajets réels avant / après
  let imp = '';
  if (m && (m.x !== d.x || m.y !== d.y || m.r !== d.r)) {
    const rows = []; let dd = 0;
    for (const f of F.list.filter(f => f.a === nm || f.b === nm).sort((a, b) => b.c - a.c)) {
      const a0 = posOf(f.a, 'real'), b0 = posOf(f.b, 'real'), a1 = posOf(f.a), b1 = posOf(f.b), m0 = manh(a0, b0), m1 = manh(a1, b1);
      dd += (m1 - m0) * f.c / F.n; if (rows.length < 3) rows.push(`<div class="li"><span>${f.a} → ${f.b}</span><span><span class="mut">${Math.round(m0)} m →</span> <b class="${m1 < m0 ? 'okc' : (m1 > m0 ? 'badc' : '')}">${Math.round(m1)} m</b></span></div>`);
    }
    const dj = dd / LIFT_TPD * 1.3, ow = ['dem', 'rem'].includes(d.t) && craneAt(...mCenterTile(m)) && (S.cranes || []).includes(craneAt(...mCenterTile(m)).id) && !inCrane;
    imp = `<div class="grp">Impact estimé du déplacement</div>${rows.join('') || '<div class="xs mut">Pas encore assez de trains livrés pour mesurer les trajets.</div>'}
      <div class="li"><span>TAT estimé par train</span><b class="${dj < -.05 ? 'okc' : (dj > .05 ? 'badc' : '')}">${dj > .05 ? '+' : (dj < -.05 ? '−' : '≈ ')}${nf1.format(Math.abs(dj))} j</b></div>${ow ? '<div class="li"><span class="wc">⚠ Hors pont roulant</span><b class="wc">démontage / remontage +25 %</b></div>' : ''}`;
  }
  const head = `<div class="row sb"><b class="sm">${ICO[d.t]} ${MT[d.t].name}${m ? ` · niv. ${m.lvl}` : ''}</b>${ok.ok ? (m ? (m.pend ? '<span class="tag t-w">en attente</span>' : '') : `<span class="tag t-ok">nouveau · ${fmt(d.cost || buyCost(d.t))}</span>`) : `<span class="tag t-aog">${ok.why}</span>`}</div>`;
  const perf = m ? `<div class="grp">Performance</div><div class="kv"><span>Charge</span><b class="${v >= 85 ? 'badc' : (v >= 60 ? 'wc' : 'okc')}">${isFinite(v) ? v + ' %' : '∞'}${L.t === d.t ? ' · goulot' : ''}</b><span>File actuelle</span><b>${m.q.length} train${m.q.length > 1 ? 's' : ''}</b><span>Occupation</span><b>${Math.round(m.util * 100)} %</b><span>Attente de lancement</span><b>${Math.round(admWait({prog: 'reg'}, MT[d.t].op))} j / train</b></div>` : '';
  const flux = `<div class="grp">Flux</div><div class="kv"><span>Entrées</span><b>${ins.map(f => `${f.a} ${Math.round(f.d)} m`).join(' · ') || '–'}</b><span>Sorties</span><b>${outs.map(f => `${f.b} ${Math.round(f.d)} m`).join(' · ') || '–'}</b><span>Trafic</span><b>${traffic ? `${nf1.format(traffic)} passage${traffic > 1 ? 's' : ''} / train` : '–'}</b></div>`;
  const impl = `<div class="grp">Implantation</div><div class="kv"><span>Zone</span><b>${zn}</b><span>Pont roulant</span><b>${inCrane ? 'oui' : 'non'}</b><span>Desserte</span><b class="${planServed(d) ? 'okc' : 'badc'}">${planServed(d) ? '✓ reliée aux allées' : '✗ non desservi'}</b></div>`;
  return head + imp + perf + flux + impl;
}
let tcsPrev = null;
function planRefresh(live) {
  if (!build.on || !plan) return;
  if (tutoChrome()) { const cs = tutoChromeState(); if (cs !== tcsPrev) { tcsPrev = cs; setTimeout(renderTuto); } }
  const ch = planDiff(), sd = selD(), lod = lodNow();
  // barre du haut
  $('pt-title').innerHTML = `💰 <b style="color:${S.money < Math.max(0, ch.cost) ? '#ff6b6b' : '#e9eff8'}">${fmt(S.money)}</b>${ch.n ? ` · ${ch.n} modif.${ch.cost > 0 ? ` → reste ${fmt(S.money - ch.cost)}` : ''}` : ''}`;   // budget de construction toujours visible
  const vb = $('pt-ok'); vb.textContent = ch.bad.length ? `⚠ ${ch.bad.length} invalide${ch.bad.length > 1 ? 's' : ''}` : (ch.n ? `✓ ${ch.cost >= 0 ? fmt(ch.cost) : '+' + fmt(-ch.cost)}` : '✓ Valider'); vb.disabled = !ch.n || ch.bad.length > 0 || S.money < ch.cost;
  $('pt-undo').disabled = !planHist.length; $('pt-redo').disabled = !planFut.length;
  document.querySelectorAll('#planlayers [data-a=layer]').forEach(b => b.classList.toggle('on', !!PLAN.layers[b.dataset.id]));
  set('pl-lod', `${PLAN.lod === 'auto' ? 'Auto · ' : '🔒 '}${LODN[lod]}`);
  $('isof').classList.toggle('hidden', !PLAN.iso); if (PLAN.iso) set('isof-t', `Isolement temporaire · ${MT[PLAN.iso].short}`);
  document.querySelectorAll('#pb-tabs button').forEach(b => b.classList.toggle('on', b.dataset.id === PLAN.tab && !sd));
  // panneau du bas
  const show = id => ['pb-postes', 'pb-allees', 'pb-ponts', 'pb-nom', 'pb-sel'].forEach(k => $(k).classList.toggle('hidden', k !== id));
  let sig = ch.cost + '|' + ch.n + '|' + PLAN.tab + '|' + (sd ? sd.id + ',' + sd.x + ',' + sd.y + ',' + sd.r : '') + '|' + S.money.toFixed(0) + '|' + plan.aisle.length + PLAN.tool + PLAN.sort + PLAN.secHL + plan.cranes.join() + (S.mission ? S.mission.done : '');
  if (live) sig += '|' + Math.floor(S.day);
  if (sig === planSig) return; planSig = sig;
  if (sd) {
    show('pb-sel'); const m = realM(sd);
    $('pb-sel').innerHTML = `<div class="rib"><div class="rt">Modifier | <b>Poste</b><span data-a="desel" class="rx">✕</span></div><div class="tools">
      <span data-a="prot">⟳<i>Pivoter</i></span><span data-a="pdup">⧉<i>Dupliquer</i></span>${m ? `<span data-a="pup" data-cost="${m.lvl < 3 ? upCost(m) : 0}" class="${m.lvl >= 3 ? 'off' : ''}">⬆<i>${m.lvl < 3 ? fmt(upCost(m)) : 'max'}</i></span><span data-a="plock" class="${m.lock ? 'on' : ''}">🔒<i>${m.lock ? 'Lever' : 'Consigner'}</i></span>` : ''}
      <span data-a="piso" class="${PLAN.iso ? 'on' : ''}">🕶<i>Isoler</i></span><span data-a="plink">🔗<i>Relier</i></span><span data-a="pdel">🗑<i>${m ? fmt(m.paid * .5) : 'Retirer'}</i></span></div></div><div class="props">${propsHtml(sd)}</div>`;
  } else if (PLAN.tab === 'postes') {
    show('pb-postes'); document.querySelectorAll('[data-pc]').forEach(e => { e.textContent = fmt(buyCost(e.dataset.pc)); }); document.querySelectorAll('[data-bl]').forEach(e => { e.textContent = `${fmt(liftCost())} · ${S.lifts.length}`; });
    const ms = S.mission && !S.mission.done ? S.mission : null;
    $('pb-hint').innerHTML = ms ? `<div class="mk">${AVATAR(15, 'mickael')}<div class="xs"><b>Mickael</b> · Le trajet <b>${ms.a} → ${ms.b}</b> fait ${ms.m} m en moyenne. Rapproche-les : appui long sur un poste, puis fais-le glisser. <span class="lnk" data-a="pshow">Montrer</span></div></div>`
      : '<div class="xs mut" style="margin-top:6px">Touche un poste pour voir ses propriétés · appui long puis glisser pour le déplacer · touche une carte pour ajouter un poste.</div>';
  } else if (PLAN.tab === 'allees') {
    show('pb-allees'); const bad = plan.ms.filter(d => !planServed(d));
    $('pb-allees').innerHTML = `<div class="row" style="gap:6px"><button class="btn ${PLAN.tool === 'trace' ? '' : 'alt'}" data-a="ptool" data-id="trace">✏ Tracer</button><button class="btn ${PLAN.tool === 'erase' ? '' : 'alt'}" data-a="ptool" data-id="erase">⌫ Effacer</button><button class="btn alt" data-a="plinkall" ${bad.length ? '' : 'disabled'} style="background:${bad.length ? '#1e9e6a' : ''}">🔗 Relier tout</button></div>
      <div class="xs mut" style="margin-top:6px">Glisse du point de départ au point d’arrivée : l’allée suit une ligne droite ou un L. ${ch.aisAdd ? `${ch.aisAdd} m ajoutés (${fmt(Math.ceil(ch.aisAdd * .5))})` : ''}${ch.aisDel ? ` · ${ch.aisDel} m retirés` : ''}</div>
      ${bad.length ? `<div class="xs badc" style="margin-top:4px">⚠ Non desservi : ${bad.map(d => MT[d.t].short).join(', ')}</div>` : ''}`;
  } else if (PLAN.tab === 'ponts') {
    show('pb-ponts');
    const rl = S.mode === 'realiste', nL = S.lifts.filter(l => (l.type || 'lift') !== 'cart').length, nC = S.lifts.filter(l => l.type === 'cart').length, lc = liftCost(), full = S.lifts.length >= (rl ? 14 : 10), waitL = S.jobs.filter(j => j.waitLift).length;
    $('pb-ponts').innerHTML = `<div class="sm" style="font-weight:800;margin-bottom:4px">Chariots</div><div class="sec"><div><b class="sm">${rl ? 'Chariots à lots' : 'Chariots élévateurs'}</b><div class="xs mut">${rl ? `${nC} chariots à lots · ${nL} élévateurs` : `${nL} en service`}${waitL ? ` · <span class="bad">${waitL} en attente d’un chariot</span>` : ''}</div></div>${full ? '<span class="xs mut">maximum atteint</span>' : `<button class="btn" style="flex:none;min-height:30px;padding:4px 10px" data-a="buylift" data-cost="${lc}">+1 · ${fmt(lc)}</button>`}</div>`
      + '<div class="sm" style="font-weight:800;margin:10px 0 4px">Ponts roulants</div><div class="xs mut" style="margin-bottom:6px">Un pont roulant fait les transferts de son îlot sans chariot, et évite +25 % de temps au démontage et au remontage.</div>' + SECTORS.map(z0 => { const own = plan.cranes.includes(z0.id), lock = z0.bay && !S.bays[z0.bay].open, c = craneCost(z0);
      return `<div class="sec ${PLAN.secHL === z0.id ? 'on' : ''}" data-a="psec" data-id="${z0.id}"><div><b class="sm">${z0.n}</b><div class="xs mut">${z0.r.w} × ${z0.r.h} m${own ? ' · équipé' : ''}</div></div>${lock ? '<span class="xs mut">travée à aménager</span>' : `<button class="btn ${own ? 'alt' : ''}" style="flex:none;min-height:30px;padding:4px 10px" data-a="pcrane" data-id="${z0.id}">${own ? 'Retirer' : fmt(c)}</button>`}</div>`; }).join('');
  } else {
    show('pb-nom'); const L = loadModel();
    const rows = plan.ms.map(d => { const m = realM(d), v = Math.round((L.by[d.t] || 0) * 100); return {d, m, n: MT[d.t].short, lvl: m ? m.lvl : 1, v: isFinite(v) ? v : 999, q: m ? m.q.length : 0, adm: Math.round(admWait({prog: 'reg'}, MT[d.t].op)), srv: planServed(d)}; });
    const k = PLAN.sort; rows.sort((a, b) => (k === 'n' ? a.n.localeCompare(b.n) : (b[k] - a[k]) || a.n.localeCompare(b.n)));
    $('pb-nom').innerHTML = `<table class="sch"><tr>${[['n', 'Poste'], ['lvl', 'Niv.'], ['v', 'Charge'], ['q', 'File'], ['adm', 'Lanc.'], ['srv', 'Desservi']].map(([c, l]) => `<th data-a="psort" data-id="${c}" class="${k === c ? 'on' : ''}">${l}</th>`).join('')}</tr>` +
      rows.map(r => `<tr data-a="pselrow" data-id="${r.d.id}"><td>${ICO[r.d.t]} ${r.n}${r.m ? '' : ' <i class="okc">nouv.</i>'}</td><td>${r.lvl}</td><td class="${r.v >= 85 ? 'badc' : (r.v >= 60 ? 'wc' : 'okc')}">${r.v === 999 ? '∞' : r.v + ' %'}</td><td>${r.q}</td><td>${r.adm} j</td><td class="${r.srv ? 'okc' : 'badc'}">${r.srv ? '✓' : '✗'}</td></tr>`).join('') + '</table><div class="xs mut" style="margin-top:4px">Touche un en-tête pour trier · une ligne pour sélectionner le poste.</div>';
  }
  liveUpdate($('buildbar'));
}
function focusDraft(d) { const [w, h] = dims(d); const vh = innerHeight * .33; cam.x = (d.x + w / 2) * T - innerWidth / 2 / cam.z; cam.y = (d.y + h / 2) * T - vh / cam.z; clampCam(); }
const PACT = {
  pundo: () => { planUndo(); return 'keep'; }, predo: () => { planRedo(); return 'keep'; },
  pok: () => { planApply(); return 'keep'; }, pquit: () => { exitBuild(); return 'keep'; },
  pokquit: () => { closeSheet(); planApply(); if (build.on) exitBuild(true); return 'keep'; }, pdrop: () => { closeSheet(); exitBuild(true); return 'keep'; },
  pmin: () => { $('buildbar').classList.toggle('min'); clampCam(); return 'keep'; },
  ptab: id => { PLAN.tab = id; planSel = null; PLAN.secHL = null; planRefresh(); snd('click'); return 'keep'; },
  layer: id => { PLAN.layers[id] = !PLAN.layers[id]; planSig = ''; planRefresh(); snd('click'); return 'keep'; },
  plod: () => { const o = ['auto', 'gro', 'moy', 'det']; PLAN.lod = o[(o.indexOf(PLAN.lod) + 1) % o.length]; planSig = ''; planRefresh(); snd('click'); return 'keep'; },
  padd: t => { if (tutoChrome() && t === 'chrome') tutoChromeAdd(); else planAdd(t); return 'keep'; },
  desel: () => { planSel = null; planRefresh(); return 'keep'; },
  prot: () => { planRotate(); return 'keep'; },
  pdup: () => { const d = selD(); if (!d) return 'keep'; const n = findSpotD(d.t, d.x + dims(d)[0] + 1, d.y); planPush(); n.id = 'n' + (nid2++); n.lvl = 1; plan.ms.push(n); planSel = n.id; planRefresh(); snd('click'); return 'keep'; },
  pup: () => { const d = selD(), m = d && realM(d); if (!m || m.lvl >= 3) return 'keep'; const c = upCost(m); if (S.money < c) return 'keep'; S.money -= c; m.lvl++; d.lvl = m.lvl; snd('place'); toast(`⬆ ${MT[m.t].name} amélioré : niveau ${m.lvl}`, 'good'); planSig = ''; planRefresh(); return 'keep'; },
  plock: () => { const d = selD(), m = d && realM(d); if (!m) return 'keep'; m.lock = !m.lock; toast(m.lock ? `🔒 ${MT[m.t].name} consigné : il termine sa file et ne reçoit plus de trains` : `🔓 ${MT[m.t].name} remis en service`); planSig = ''; planRefresh(); return 'keep'; },
  piso: () => { const d = selD(); PLAN.iso = PLAN.iso ? null : (d ? d.t : null); planSig = ''; planRefresh(); return 'keep'; },
  pdel: () => { const d = selD(); if (!d) return 'keep'; planPush(); plan.ms = plan.ms.filter(x => x !== d); if (realM(d)) plan.sells.push(d.id); planSel = null; snd('click'); planRefresh(); return 'keep'; },
  plink: () => { const d = selD(); if (!d) return 'keep'; if (planServed(d)) { toast('Ce poste est déjà desservi'); return 'keep'; } const p = linkToNetwork(d); if (!p) { toast('Aucun chemin libre vers une allée'); return 'keep'; } planPush(); setAisle(p, '1'); snd('place'); planRefresh(); return 'keep'; },
  plinkall: () => { const bad = plan.ms.filter(d => !planServed(d)); if (!bad.length) return 'keep'; planPush(); let n = 0; for (const d of bad) { const p = linkToNetwork(d); if (p) { setAisle(p, '1'); n++; } } if (!n) planHist.pop(); snd('place'); planRefresh(); return 'keep'; },
  ptool: id => { PLAN.tool = id; planRefresh(); return 'keep'; },
  psec: id => { PLAN.secHL = id; const z0 = SECTORS.find(z => z.id === id); if (z0) focusOn(z0.r.x + z0.r.w / 2 - 1.5, z0.r.y + z0.r.h / 2 - 1, .35); planRefresh(); return 'keep'; },
  pcrane: id => { planPush(); plan.cranes = plan.cranes.includes(id) ? plan.cranes.filter(x => x !== id) : plan.cranes.concat(id); PLAN.secHL = id; snd('click'); planRefresh(); return 'keep'; },
  psort: id => { PLAN.sort = id; planRefresh(); return 'keep'; },
  pselrow: id => { const d = plan.ms.find(x => String(x.id) === String(id)); if (d) { planSel = d.id; focusDraft(d); planRefresh(); } return 'keep'; },
  pshow: () => { const ms = S.mission; if (!ms) return 'keep'; const t = SHORT2T()[ms.a], d = plan.ms.find(x => x.t === t); if (d) { planSel = d.id; focusDraft(d); PLAN.layers.spag = true; planSig = ''; planRefresh(); } return 'keep'; },
};
function tutoChromeFocus() {   // tuto : rien n'est pré-posé ; on cadre la zone chimique et l'espace juste au-dessus
  const zc = ZONES.chem; PLAN.tab = 'postes';
  focusOn(zc.x + zc.w / 2 - 1.5, zc.y - 1, .36, Math.min(1, innerWidth / ((zc.w + 7) * T)));
  cam.y = (zc.y - 5.6) * T - Math.max(230, innerHeight * .27) / cam.z; clampCam();   // le poste posé au-dessus de la zone reste sous la bulle d'Andréas
}
const tutoChrome = () => !S.tuto.done && S.tuto.step === 5 && build.on && plan;
function tutoChromeDraft() { return plan ? plan.ms.find(x => x.t === 'chrome' && !realM(x)) : null; }
function tutoChromeState() {   // pick : choisir la carte · drag : la glisser en zone chimique · ok : valider
  const d = tutoChromeDraft(); if (!d) return 'pick';
  return planOk(d).ok ? 'ok' : 'drag';
}
function tutoChromeAdd() {   // posée volontairement hors zone (travée du pont roulant, juste au-dessus) : le joueur la glisse lui-même
  const ex = tutoChromeDraft(); if (ex) { planSel = ex.id; planRefresh(); return; }
  const zc = ZONES.chem; planPush(); const d = {t: 'chrome', x: zc.x + 3, y: zc.y - 5, r: 0, id: 'n' + (nid2++), lvl: 1};
  plan.ms.push(d); planSel = d.id; snd('click'); planRefresh(); renderTuto();
}

// ---------- vue spaghetti d'un train livré : le tracé réel de chaque lot ----------
let spagV = null;
const LOTSC = {T: '#ffd84d', C: '#ff8a5c', A: '#59e0ff', S: '#8ee36b', P: '#d18bff'};
function spagData(h) {   // segments réels ; les trajets identiques de plusieurs lots sont regroupés en faisceau
  const segs = [], key = sg => `${sg.f}>${sg.t}>${sg.p[0]}>${sg.p[sg.p.length - 1]}`, map = {};
  for (const L of (h.lots || [])) for (const sg of (L.tr || [])) { const k = key(sg); if (!map[k]) { map[k] = {p: sg.p, c: sg.c, f: sg.f, t: sg.t, lots: []}; segs.push(map[k]); } if (!map[k].lots.includes(L.k)) map[k].lots.push(L.k); }
  const len = p => p.reduce((a, q, i) => i ? a + Math.abs(q[0] - p[i - 1][0]) + Math.abs(q[1] - p[i - 1][1]) : 0, 0);
  for (const g of segs) g.len = len(g.p);
  return {segs, train: (h.trace || []).map(sg => sg.p), len};
}
function drawSpag(z) {
  const h = S.history.find(x => x.id === spagV.hid); if (!h) return; const D = spagData(h), K = 1 / cam.z, only = spagV.only;
  ctx.setTransform(z, 0, 0, z, -cam.x * z, -cam.y * z); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const poly = (p, col, w, off, dash, a) => { ctx.globalAlpha = a == null ? 1 : a; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath();
    p.forEach((q, i) => { const n = p[Math.min(i + 1, p.length - 1)], pv = p[Math.max(i - 1, 0)], dx = n[0] - pv[0], dy = n[1] - pv[1], l = Math.hypot(dx, dy) || 1, ox = -dy / l * off, oy = dx / l * off;
      const x = q[0] * T + ox, y = q[1] * T + oy; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; };
  if (!only) for (const p of D.train) poly(p, '#ffffff', 2.2 * K, 0, [6 * K, 5 * K], .8);
  for (const g of D.segs) {
    const ls = only ? g.lots.filter(k => k === only) : g.lots; if (!ls.length) continue; const n = ls.length, gap = 3.4 * K;
    poly(g.p, 'rgba(0,0,0,.45)', (n * gap + 3 * K), 0);
    ls.forEach((k, i) => poly(g.p, LOTSC[k], (only ? 4.2 : 2.8) * K, (i - (n - 1) / 2) * gap, g.c ? [5 * K, 4 * K] : null));
  }
  // repères : départ (démontage) et arrivée (kitting)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function spagFit(h) {
  const D = spagData(h), P = D.segs.flatMap(g => g.p).concat(D.train.flat()); if (!P.length) return;
  const xs = P.map(p => p[0] * T), ys = P.map(p => p[1] * T), x0 = Math.min(...xs) - 2 * T, x1 = Math.max(...xs) + 2 * T, y0 = Math.min(...ys) - 2 * T, y1 = Math.max(...ys) + 2 * T;
  const top = 130, bot = 250, vh = innerHeight - top - bot; cam.z = Math.max(.25, Math.min(1.4, innerWidth / (x1 - x0), vh / (y1 - y0)));
  cam.x = (x0 + x1) / 2 - innerWidth / cam.z / 2; cam.y = (y0 + y1) / 2 - (top + vh / 2) / cam.z; clampCam();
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
const LOWRX = /^(🛬|🔁|📦 Train livré|🤝|📅|⇄|⬆|💾|🔒|🔓|🚜|📐|🗑|🔧 Essais)/;   // messages courants : journal seulement en mode « essentielles »
function toast(msg, kind, ref) { if (QUIET) return; try { if (S && S.log) { S.log.unshift({d: S.day, t: msg, k: kind || '', ref: ref || null}); if (S.log.length > 80) S.log.length = 80; S.unread = (S.unread || 0) + 1; } } catch (e) {} if (S && S.opts && S.opts.notif !== 'all' && kind !== 'badt' && LOWRX.test(msg) && S.tuto.done) return; const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = msg + (ref ? '  ▸ rapport' : ''); if (ref) { t.classList.add('lnk'); t.onclick = () => openReportH(ref); } const b = $('toasts'); b.appendChild(t); while (b.children.length > 2) b.firstChild.remove(); setTimeout(() => t.remove(), 3200); }

let resetArmedAt = 0;
let tab = 'usine', panelSig = '', sheetKind = null, sheetSig = '';
function setTab(t) {
  tab = t; ['usine', 'produits', 'contrats', 'menu'].forEach(k => $('nav-' + k).classList.toggle('on', k === t));
  if (t === 'usine') { $('panel').classList.add('hidden'); }
  else { closeSheet(); $('panel').classList.remove('hidden'); $('panel-title').textContent = {produits: 'Programmes et agréments', contrats: 'Contrats', menu: 'Menu'}[t]; panelSig = ''; renderPanel(); $('panel-body').scrollTop = 0; }
  emit('tab', t); renderTuto();
}

// ---------- Contrats ----------
const pctTxt = v => (isFinite(v) ? Math.round(v) + ' %' : '∞');
const loadCls = v => (v < 85 ? 'ok' : (v <= 100 ? 'wc' : 'bad'));
function gaugeHtml(k, v) {   // jauge de satisfaction à 5 paliers
  const t = tierOf(v), T0 = TIERS[t];
  return `<div class="gauge"><div class="gn" style="left:${v}%"></div><div class="gl" style="left:${Math.min(86, Math.max(10, v))}%;color:${T0.col}">${Math.round(v)} % · ${T0.k}</div></div>
    <div class="tiers"><span style="width:25%">Rupture</span><span style="width:20%">Vigilance</span><span style="width:25%">Stable</span><span style="width:18%">Fidèle</span><span style="width:12%">Partenaire</span></div>`;
}
function nextTierTxt(k) {
  const v = S.rep[k], t = tierOf(v);
  if (t < 4) { const need = TIERS[t + 1].min - v, n = Math.max(1, Math.ceil(need / 4)); if (n <= 2) return `<div class="xs" style="margin-top:5px;color:#5fe0a8">🎯 Plus qu’${n === 1 ? '1 livraison' : '2 livraisons'} à l’heure pour « ${TIERS[t + 1].k} »</div>`; }
  if (t > 0 && v - TIERS[t].min < 6) return `<div class="xs" style="margin-top:5px;color:#ffcf6e">⚠ Un retard de plus → « ${TIERS[t - 1].k} » (${TIER_FX[t - 1].toLowerCase()})</div>`;
  return `<div class="xs mut" style="margin-top:5px">${TIER_FX[t]}</div>`;
}
function contractCard(c) {
  const C = CLIENTS[c.client], ty = CTYPE[c.type], inShop = S.jobs.filter(j => S.orders.some(o => o.id === j.oid && o.cid === c.id)).length;
  const dots = Array.from({length: c.n}, (_, i) => `<i class="${c.hist[i] || (i < c.launched ? 'n' : '')}"></i>`).join('');
  const next = c.status === 'actif' && c.launched < c.n ? `prochain dans <b data-until="${c.nextAt}"></b>` : (c.status === 'actif' ? 'tous lancés' : '');
  const st = c.status === 'fini' ? '<span class="tag t-ok">Terminé</span>' : (c.status === 'resilie' ? '<span class="tag t-aog">Résilié</span>' : `<span class="tag ${ty.tag}">${ty.k}</span>`);
  return `<div class="card"><i class="bar-l" style="background:${C.col}"></i><div class="row sb"><h3>${C.name}</h3>${st}</div>
    <div class="xs mut" style="margin-top:2px">${c.progs.map(k => PROGS[k].name).join(' + ')} · ${isPonct(c) ? `commande isolée de ${c.n} train${c.n > 1 ? 's' : ''}` : `${c.type === 'dem' ? 'environ ' : ''}1 train tous les ${c.every} j`} · TAT exigé ${c.tat} j · ${fmt(gainOf(c))}/train</div>
    <div class="cdots">${dots}</div>
    <div class="row sb xs mut" style="margin-top:4px"><span>${c.done}/${c.n} livrés${inShop ? ` · ${inShop} en atelier` : ''}${next ? ' · ' + next : ''}</span><span>auto ✓</span></div>
    ${(S.alv || 1) >= 2 ? gaugeHtml(c.client, S.rep[c.client]) + nextTierTxt(c.client) : ''}</div>`;
}
function offerCard(o) {
  const C = CLIENTS[o.client], ty = CTYPE[o.type], L0 = loadModel(), L1 = loadModel(o), add = L1.t ? loadModel(o, L1.t) : null, pc = isPonct(o);
  const who = o.type === 'dem' || o.type === 'flo' ? 'arnaud' : 'mickael';
  return `<div class="card ${o.tuto ? 'sel' : ''}"><i class="bar-l" style="background:${C.col}"></i><div class="row sb"><h3>${C.name}</h3><span class="tag ${ty.tag}">${o.renew ? 'Renouvellement · ' : ''}${ty.k}</span></div>
    <div class="row" style="gap:8px;margin-top:6px">${AVATAR(15, who)}<div class="xs mut">${o.n} train${o.n > 1 ? 's' : ''} ${o.progs.map(k => PROGS[k].name).join(' + ')} · ${ty.d}${o.low ? ' · <b class="okc">bonus charge basse +10 %</b>' : ''}</div></div>
    <div class="kv" style="margin-top:8px">${pc ? `<span>Quantité</span><b>${o.n} train${o.n > 1 ? 's' : ''}, livrés tout de suite</b>` : `<span>Rythme</span><b>${o.type === 'dem' ? '≈ ' : ''}1 train / ${o.every} j</b>`}<span>TAT exigé</span><b>≤ ${o.tat} j</b><span>Gain par train</span><b>${fmt(gainOf(o))}</b>
      <span>Pénalité retard</span><b class="bad">−${fmt(o.price * .05)} / sem.</b>${(S.alv || 1) >= 2 ? `<span>Satisfaction client</span><b style="color:${TIERS[tierOf(S.rep[o.client])].col}">${Math.round(S.rep[o.client])} % · ${TIERS[tierOf(S.rep[o.client])].k}</b>` : ''}
      ${pc ? '' : `<span>Bonus « Partenaire »</span><b class="ok">+${fmt(Math.round(o.price * o.n * .03))} en fin de contrat</b>`}${o.tuto ? '' : `<span>Expire dans</span><b data-until="${o.expires}"></b>`}</div>
    <div class="card" style="margin:8px 0 0;background:var(--card2)"><div class="row sb sm"><b>Charge atelier</b><span><b>${pctTxt(L0.pct)}</b> → <b class="${loadCls(L1.pct)}">${pctTxt(L1.pct)}</b></span></div>
      <div class="bar ${L1.pct > 100 ? 'r' : (L1.pct > 85 ? 'y' : 'g')}" style="margin:6px 0 4px"><i style="width:${Math.min(100, isFinite(L1.pct) ? L1.pct : 100)}%"></i></div>
      <div class="xs mut">${!isFinite(L1.pct) ? (o.tuto ? `Il manque une ligne de <b>${MT[L1.t].short.toLowerCase()}</b> : on l’installera ensemble au bon moment.` : `<b class="bad">Poste manquant : ${MT[L1.t].short}</b>. Ce contrat ne pourra pas être tenu sans lui.`) : (L1.pct > 85 && add ? `Goulot prévu : <b style="color:#ffcf6e">${MT[L1.t].short}</b>. Un 2ᵉ poste ou une amélioration ramènerait la charge à ${pctTxt(add.pct)}.` : `Goulot : ${L1.t ? MT[L1.t].short : '–'}. Capacité suffisante.`)}</div></div>
    ${!o.tuto && L1.pct > 85 && isFinite(L1.pct) ? `<button class="btn alt" data-a="chargeoff" data-id="${o.id}" style="margin-top:8px;width:100%">📊 Voir la charge avec cette offre</button>` : ''}
    ${pc && o.progs.length === 1 ? (exchOk(o) ? `<div class="exch"><div class="row sb"><b>🔁 Échange direct</b><b class="okc">+${fmt(exchPay(o) * o.n)} tout de suite</b></div><div class="xs" style="margin:4px 0 6px;line-height:1.4">Le client reçoit ${o.n > 1 ? o.n + ' rotables révisés' : 'un rotable révisé'} <b>aujourd’hui</b>${o.type === 'urg' ? ' (prime d’urgence +20 %)' : ''}. Son train arrive, est révisé sans échéance, puis <b>retourne au stock</b>.</div><div class="xs mut">Stock ${PROGS[o.progs[0]].name} : ${S.stock[o.progs[0]]} → ${S.stock[o.progs[0]] - o.n}</div><button class="btn" data-a="exchoff" data-id="${o.id}" style="margin-top:8px;width:100%">Échanger maintenant</button></div>` : ((S.stock[o.progs[0]] || 0) > 0 ? `<div class="xs mut" style="margin-top:8px">🔁 Échange direct impossible : ${S.stock[o.progs[0]]} rotable ${PROGS[o.progs[0]].name} en stock pour ${o.n} trains.</div>` : '')) : ''}
    <div class="btns">${o.tuto ? '' : `<button class="btn alt" data-a="decline" data-id="${o.id}">Décliner</button>`}<button class="btn" data-a="sign" data-id="${o.id}">${pc ? 'Accepter la commande' : 'Signer le contrat'}</button></div></div>`;
}
let ctab = 'cur';
function panelContrats() {
  const act = S.contracts.filter(c => c.status === 'actif'), L = loadModel();
  if (!S.tuto.done && !act.length && S.offers.length) ctab = 'off';
  const tabs = `<div class="seg" style="margin-bottom:10px"><button data-a="ctab" data-id="cur" class="${ctab === 'cur' ? 'on' : ''}" style="flex:1">En cours (${act.length})</button><button data-a="ctab" data-id="off" class="${ctab === 'off' ? 'on' : ''}" style="flex:1">Appels d’offres (${S.offers.length})</button><button data-a="ctab" data-id="liv" class="${ctab === 'liv' ? 'on' : ''}" style="flex:1">Livrés</button></div>`;
  const ks = [...new Set(S.contracts.filter(c => c.status === 'actif').map(c => c.client))], sa = satAvg();
  const head = (S.alv || 1) >= 2 ? `<div class="card"><div class="row sb"><h3>Satisfaction clients</h3><b style="font-size:18px;color:${sa == null ? 'inherit' : TIERS[tierOf(sa)].col}">${sa == null ? '–' : Math.round(sa) + ' %'}</b></div>
    ${ks.map(k => `<div class="srow2"><span>${CLIENTS[k].name}</span><span class="bar"><i style="width:${S.rep[k]}%;background:${TIERS[tierOf(S.rep[k])].col}"></i></span><b style="color:${TIERS[tierOf(S.rep[k])].col}">${Math.round(S.rep[k])} %</b></div>`).join('') || '<div class="xs mut">Aucun contrat actif.</div>'}
    <div class="xs mut" style="margin-top:4px">Moyenne de tes clients. Chaque palier change les prix, les volumes et les renouvellements.</div></div>`
    : '<div class="card lockc"><h3>Satisfaction clients</h3><div class="xs mut" style="margin-top:4px">Se débloque au niveau 2 : chaque compagnie aura sa jauge, qui fait évoluer ses contrats.</div></div>';
  if (ctab === 'liv') return tabs + (S.history.length ? S.history.map(h => `<div class="card"><i class="bar-l" style="background:${h.client ? CLIENTS[h.client].col : '#8ea2c4'}"></i><div class="row sb"><b>${h.client ? CLIENTS[h.client].name : 'Stock'}</b><span class="stars-s">${'★'.repeat(h.ns || 0)}<i>${'★'.repeat(3 - (h.ns || 0))}</i></span></div><div class="xs mut">${PROGS[h.prog].name} · livré J${Math.floor(h.done) + 1} · TAT ${Math.round(h.done - h.created)} / ${h.tat} j · ${h.late ? '<b class="bad">retard</b>' : 'à l’heure'} · +${fmt(h.pay)}</div><div class="btns"><button class="btn alt" data-a="report" data-id="${h.id}">Voir le rapport de révision</button></div></div>`).join('') : '<div class="card sm mut">Aucun train livré pour l’instant. Chaque livraison ajoute ici son rapport de révision.</div>');
  if (ctab === 'off') return tabs + head + (S.offers.map(offerCard).join('') || '<div class="card sm mut">Pas d’appel d’offres pour le moment. De nouveaux clients se présentent régulièrement, et un client satisfait propose de renouveler son contrat.</div>');
  let h = tabs;
  if (S.decisions.length) h += '<h4>Décisions en attente</h4>' + S.decisions.map(id => { const j = J(id); if (!j) return ''; return `<div class="card sel"><div class="row sb"><h3>Fissure détectée</h3><span class="tag t-aog">Contrôle</span></div><div class="sm mut">${j.client ? CLIENTS[j.client].name + ' · ' : ''}${PROGS[j.prog].name}</div><div class="btns"><button class="btn" data-a="opendec" data-id="${id}">Décider</button></div></div>`; }).join('');
  h += trainsCard() + head;
  h += act.map(contractCard).join('') || `<div class="card sm mut">Aucun contrat en cours. Ouvre l’onglet <b>Appels d’offres</b> pour en signer un.</div>`;
  const old = S.contracts.filter(c => c.status !== 'actif').slice(-4).reverse(); if (old.length) h += '<h4>Contrats terminés</h4>' + old.map(contractCard).join('');
  h += '<h4>Stock d’échange (rotables)</h4><div class="card"><div class="xs mut" style="margin-bottom:4px">Un rotable sert une AOG tout de suite, ou remplace un train dont la pièce manque (échange standard).</div>' + PK.filter(k => S.unlocked[k]).map(k => { const c = Math.round(PROGS[k].price * .8); return `<div class="row sb" style="margin:5px 0"><div><b class="sm">${PROGS[k].name}</b><div class="xs mut">${S.stock[k] || 0} en stock</div></div><button class="btn alt" style="flex:none;min-height:34px;padding:6px 10px" data-a="buystock" data-id="${k}" data-cost="${c}">Acheter · ${fmt(c)}</button></div>`; }).join('') + '</div>';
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
// ---------- Progression (en tête du Menu) ----------
function ribbonHtml(big, nr) {   // paliers de TAT : 200 → 120 → 80 → « ? » (révélé une fois le palier Expert atteint)
  const a = tatAvg(), pal = S.pal || 0, X = v => Math.max(0, Math.min(100, (200 - v) / 155 * 100));
  const ms = PALIERS.map((p, i) => `<div class="ms" style="left:${X(p.v)}%"><span>${i === 3 && (S.palBest || 0) < 2 ? '?' : p.v + ' j'}</span></div>`).join('');
  const msg = nr ? (nr.k === 'up' ? `<b style="color:#35c98a">🎯 Plus que ${nr.d} j pour « ${palName(nr.n)} »</b>` : `<b style="color:#ff6b6b">⚠ À ${nr.d} j de perdre « ${PALIERS[nr.n].k} »</b>`) : (a == null ? 'premiers trains…' : `palier « ${PALIERS[pal].k} »`);
  return `<div class="ribbon ${big ? 'big' : ''}" data-a="tat"><div class="rt"><span>TAT moyen${nr ? ` · ${Math.round(a)} j` : ''}</span><span>${msg}</span></div><div class="track">${ms}${a != null ? `<div class="cur" style="left:${X(a)}%"></div>` : ''}</div></div>`;
}
function objHtml() {
  if (!S.obj) return '';
  const left = Math.max(0, Math.ceil(S.month.start + 30 - S.day));
  return `<div class="card"><div class="row sb"><h3>🎯 Objectifs du mois</h3><span class="xs mut">Mickael · ${left} j restants</span></div>` +
    S.obj.map(o => { const st = objState(o); return `<div class="li"><span>${o.t}</span><span><b class="${st.ok ? 'ok' : ''}">${st.v}${st.ok ? ' ✓' : ''}</b>${!st.ok && st.left === 1 ? ' <span class="tag t-w">plus qu’1 !</span>' : ''}</span></div>`; }).join('') +
    '<div class="xs mut" style="margin-top:5px">Par objectif atteint : +150 xp et +1 point d’amélioration</div></div>';
}
function treeHtml() {
  if ((S.alv || 1) < 3) return `<div class="card lockc"><h3>🧩 Arbre d’améliorations</h3><div class="xs mut" style="margin-top:4px">Se débloque au niveau 3 : Méthodes (attentes de lancement), Outillages (réalisation, retouches), Approvisionnement (délais des pièces).</div></div>`;
  return `<div class="card"><div class="row sb"><h3>🧩 Arbre d’améliorations</h3><span class="tag t-cad">${S.pts || 0} point${(S.pts || 0) > 1 ? 's' : ''}</span></div>` + Object.keys(TREE).map(k => {
    const B = TREE[k], lv = tr(k), nx = lv < 3 ? TREE_COST[lv] : null;
    return `<div class="branch"><div class="row" style="gap:8px">${AVATAR(15, B.who)}<b class="sm">${B.n}</b><span class="xs mut" style="margin-left:auto">${lv}/3</span></div>
      <div class="nodes">${B.nodes.map((n, i) => `<div class="node ${i < lv ? 'on' : (i === lv ? 'nx' : '')}"><b>${n[0]}</b><span>${n[1]}</span></div>`).join('')}</div>
      ${nx ? `<button class="btn ${(S.pts || 0) >= nx[0] ? '' : 'alt'}" data-a="node" data-id="${k}" data-cost="${nx[1]}" ${(S.pts || 0) >= nx[0] ? '' : 'disabled data-locked="1"'}>Débloquer · ${nx[0]} pt + ${fmt(nx[1])}</button>` : '<div class="xs ok" style="margin-top:4px;font-weight:700">Branche complète ✓</div>'}</div>`;
  }).join('') + '</div>';
}
function panelProgression() {
  const alv = S.alv || 1, nx = LV[alv + 1], prev = LV[alv], xp = S.xp || 0;
  let h = `<div class="card"><div class="row sb"><h3>Atelier niveau ${alv}</h3><span class="tag t-cad">${S.pts || 0} pt d’amélioration</span></div>
    ${alv < 5 ? `<div class="bar" style="margin:8px 0 4px"><i style="width:${Math.min(100, (xp - prev) / (nx - prev) * 100)}%"></i></div><div class="xs mut">${Math.round(xp)} / ${nx} xp · prochain : <b style="color:var(--acc2)">${LVINFO[alv + 1].d}</b></div>` : '<div class="xs mut" style="margin-top:4px">Niveau maximal de l’atelier. La suite dépend de toi… et d’Andréas.</div>'}
    <div class="xs mut" style="margin-top:4px">Chaque livraison rapporte de l’expérience : 40 xp + 25 xp par étoile.</div></div>`;
  if (!S.retired && (S.tuto.done)) { const ser = Math.min(6, S.serene || 0), a = tatAvg(), sa = satAvg(), n = tatCount();
    h += `<div class="card"><div class="row" style="gap:10px">${AVATAR(18, 'andreas')}<div><h3>Le départ d’Andréas</h3><div class="xs mut">6 mois sereins d’affilée et il range son casque</div></div></div>
      <div class="g6">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i < ser ? 'd' : ''}"></i>`).join('')}</div>
      <div class="kv"><span>TAT moyen ≤ 45 j</span><b class="${a != null && a <= 45 ? 'ok' : 'bad'}">${a == null ? '–' : Math.round(a) + ' j'} ${a != null && a <= 45 ? '✓' : '✗'}</b><span>Satisfaction ≥ 70</span><b class="${sa == null || sa >= 70 ? 'ok' : 'bad'}">${sa == null ? '–' : Math.round(sa)} ${sa == null || sa >= 70 ? '✓' : '✗'}</b><span>Au moins 3 trains livrés (3 mois)</span><b class="${n >= 3 ? 'ok' : 'bad'}">${n} ${n >= 3 ? '✓' : '✗'}</b></div>
      <div class="xs mut" style="margin-top:6px">${ser >= 5 ? '<b class="wc">Dernier mois !</b> Tiens le cap jusqu’au bilan.' : (ser ? `Encore ${6 - ser} mois comme ça.` : 'Le compteur démarre au premier mois qui remplit les trois conditions.')} Un mois raté remet le compteur à zéro.</div></div>`; }
  h += objHtml();
  h += '<div class="card">' + [1, 2, 3, 4, 5].map(i => `<div class="lv ${i < alv ? 'done' : (i === alv ? 'now' : 'lock')}"><div class="dot">${i < alv ? '✓' : i}</div><div><b>Niv. ${i} · ${LVINFO[i].n}</b><p>${LVINFO[i].d}</p></div></div>`).join('') +
    `<div class="lv ${S.retired ? 'done' : 'lock'}"><div class="dot">★</div><div><b>${S.retired ? 'Directeur de site' : '???'}</b><p>${S.retired ? 'Andréas profite de son potager' : '« Un jour, peut-être… » — Andréas'}</p></div></div></div>`;
  h += treeHtml();
  const R = S.rec || {tat: {}}, best = Object.entries(R.tat || {}).sort((a, b) => a[1] - b[1]);
  h += `<div class="card"><h3>📈 TAT moyen</h3>${ribbonHtml(true)}<div class="xs mut">Moyenne glissante sur 3 mois des trains livrés aux clients.</div></div>`;
  h += `<div class="card"><h3>🏆 Records</h3>${best.map(([k, v]) => `<div class="li"><span>Meilleur TAT · ${PROGS[k].name}</span><b>${v} j</b></div>`).join('')}<div class="li"><span>Meilleure série à l’heure</span><b>🔥 ${R.streak || 0}</b></div><div class="li"><span>Meilleur TAT moyen (3 mois)</span><b>${R.avg != null ? R.avg + ' j' : '–'}</b></div></div>`;
  return h;
}
// ---------- Menu ----------
const MODES = tuto => `<div class="modes"><div class="mode ${S.mode !== 'realiste' ? 'on' : ''}" data-a="setmode" data-id="arcade"><b style="color:#1f62b5">Arcade</b><div class="xs mut">Le train circule entier${tuto ? ' · conseillé' : ''}</div></div><div class="mode ${S.mode === 'realiste' ? 'on' : ''}" data-a="setmode" data-id="realiste"><b style="color:#f3b23f">Réaliste</b><div class="xs mut">5 lots + kit de composants · bêta</div></div></div>`;
function panelMenu() {
  const st = S.stats;
  return `<h4>Progression</h4>${panelProgression()}<h4>Partie</h4><div class="card"><div class="kv"><span>Jour</span><b>${Math.floor(S.day) + 1}</b><span>Trains livrés</span><b>${st.delivered}</b><span>Dont en retard</span><b>${st.late}</b><span>Série en cours</span><b>🔥 ${S.streak || 0}</b><span>Chiffre d’affaires</span><b>${fmt(st.revenue)}</b><span>Machines</span><b>${S.machines.length}</b><span>Programmes agréés</span><b>${PK.filter(k => S.unlocked[k]).length}/8</b></div></div>
  <h4>Mode de jeu</h4>${MODES()}<div class="xs mut" style="margin-top:4px">Chaque mode a sa propre sauvegarde : tu passes de l’un à l’autre sans rien perdre.</div>
  <h4>Réglages</h4><div class="card"><div class="row sb"><span>Effets sonores</span><input type="checkbox" class="tog" data-a="sound" ${S.sound ? 'checked' : ''}></div>
  <div class="row sb" style="margin-top:10px"><span>Menus</span></div>${THEMES()}
  <div class="row sb" style="margin-top:10px"><span>Notifications</span><div class="seg"><button data-a="notif" data-id="ess" class="${S.opts.notif !== 'all' ? 'on' : ''}">Essentielles</button><button data-a="notif" data-id="all" class="${S.opts.notif === 'all' ? 'on' : ''}">Toutes</button></div></div>
  <div class="xs mut" style="margin-top:4px">Essentielles : seuls les problèmes et les étapes importantes s’affichent ; le reste va dans le journal 🔔.</div>
  <div class="row sb" style="margin-top:10px"><span>Pause à la livraison</span><div class="seg"><button data-a="pausemode" data-id="auto" class="${(S.opts.pause || 'auto') === 'auto' ? 'on' : ''}">Auto</button><button data-a="pausemode" data-id="always" class="${S.opts.pause === 'always' ? 'on' : ''}">Toujours</button><button data-a="pausemode" data-id="never" class="${S.opts.pause === 'never' ? 'on' : ''}">Jamais</button></div></div>
  <div class="xs mut" style="margin-top:4px">Auto : les 5 premières livraisons, les AOG et les livraisons 3 étoiles. Sinon une notification, à relire dans le journal 🔔.</div>
  <div class="row sb" style="margin-top:10px"><span>Aléas (pannes, retards…)</span><div class="seg"><button data-a="events" data-id="on" class="${S.opts.events !== false ? 'on' : ''}">Activés</button><button data-a="events" data-id="off" class="${S.opts.events === false ? 'on' : ''}">Désactivés</button></div></div>
  <div class="row sb" style="margin-top:10px"><span>En mon absence</span><div class="seg"><button data-a="away" data-id="pause" class="${S.opts.away !== 'run' ? 'on' : ''}">Pause</button><button data-a="away" data-id="run" class="${S.opts.away === 'run' ? 'on' : ''}">L’atelier tourne</button></div></div>
  <div class="xs mut" style="margin-top:6px">Pause : la partie s’arrête dès que tu quittes le jeu. L’atelier tourne : la production continue jusqu’à 2 h, sauf si tu as mis le jeu en pause.</div>
  <div class="btns"><button class="btn alt" data-a="retuto">Revoir le tutoriel</button></div></div>
  <h4>Sauvegarde</h4><div class="card"><div class="xs mut">Une seule sauvegarde par téléphone, enregistrée sur l’appareil.${S.savedAt ? ` Dernière sauvegarde : ${new Date(S.savedAt).toLocaleString('fr-FR', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})}.` : ''}</div>
  <div class="row sb" style="margin-top:10px"><span>Sauvegarde automatique</span><input type="checkbox" class="tog" data-a="autosave" ${S.opts.autosave !== false ? 'checked' : ''}></div>
  <div class="xs mut" style="margin-top:4px">${S.opts.autosave !== false ? 'La partie est enregistrée toutes les 10 secondes et quand tu quittes le jeu.' : 'Désactivée : pense à sauvegarder avant de quitter, sinon la progression depuis la dernière sauvegarde sera perdue.'}</div>
  <div class="btns"><button class="btn alt" data-a="savenow">💾 Sauvegarder maintenant</button></div>
  <div class="btns"><button class="btn danger" data-a="reset">${Date.now() - resetArmedAt < 4000 ? 'Appuie encore pour tout effacer' : '🗑 Effacer les données du jeu'}</button></div>
  <div class="xs mut" style="margin-top:4px">Efface la partie et les réglages de ce téléphone, puis relance le jeu depuis le début.</div></div>
  <h4>Tes retours</h4><div class="card"><div class="xs mut">Envoie un résumé de ta partie (version, jour, niveau, TAT moyen…) avec tes remarques : bugs, idées, passages pas clairs.</div><div class="btns"><button class="btn" data-a="feedback">✉️ Envoyer mon retour</button><button class="btn alt" data-a="news">Quoi de neuf ?</button></div></div>
  <h4>Installer</h4><div class="card sm mut">Android : menu ⋮ → « Installer l’application ». iPhone : Partager → « Sur l’écran d’accueil ».</div>
  <h4>À propos</h4><div class="card sm mut">GearLine MRO · version ${VERSION} (contrats, progression, suivi des trains, mode plan). Univers, compagnies et personnages fictifs. Procédés simplifiés.</div>`;
}
function sigPanel() {
  if (tab === 'contrats') return 'c' + ctab + S.history.length + (ctab === 'cur' ? '|' + trainsAllOpen + trainsAll().map(j => j.id + j.state + (j.ops[0] || '') + (j.waitKind || '') + Math.round((jRisk(j) || {}).margin / 5 || 0)).join() : '') + '|' + S.contracts.map(c => c.id + c.status + c.launched + c.done).join() + '|' + S.offers.map(o => o.id).join() + '|' + S.decisions.join() + '|' + PK.map(k => (S.stock[k] || 0) + (S.unlocked[k] ? 'u' : '')).join() + '|' + S.jobs.length + '|' + CK.map(k => Math.round(S.rep[k])).join() + '|' + S.machines.map(m => m.t + m.lvl).join() + S.alv;
  if (tab === 'produits') return 'p' + PK.map(k => (S.unlocked[k] ? 1 : 0) + (S.audits[k] ? 'a' + Math.floor(S.day) : '') + JSON.stringify(reqStatus(k)?.items.map(i => i.ok))).join();
  if (tab === 'menu') return 'm' + S.sound + S.stats.delivered + '|' + S.alv + '|' + Math.round(S.xp || 0) + '|' + (S.pts || 0) + JSON.stringify(S.tree) + (S.obj ? S.obj.map(o => objState(o).v).join() : '') + (S.pal || 0) + Math.floor(S.day / 30) + JSON.stringify(S.rec);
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
let sheetDragging = false;
function sheetDrag() {   // glisser vers le bas pour fermer la fiche (poignée, ou n'importe où quand le contenu est tout en haut)
  const sh = $('sheet'); let y0 = null, x0 = 0, dy = 0, live = false;
  const begin = (x, y, onGrab) => { if (!onGrab && sh.scrollTop > 0) return; y0 = y; x0 = x; dy = 0; live = onGrab; };
  const move = (x, y) => {
    if (y0 === null) return false;
    const d = y - y0;
    if (!live) { if (Math.abs(x - x0) > 12 && Math.abs(x - x0) > Math.abs(d)) { y0 = null; return false; } if (d < -6) { y0 = null; return false; } if (d > 10) live = true; else return false; }
    dy = Math.max(0, d); sheetDragging = true; sh.style.transition = 'none'; sh.style.transform = `translateY(${dy}px)`; return true;
  };
  const end = () => {
    if (y0 === null) return; const was = live; y0 = null; live = false; if (!was) return;
    sh.style.transition = 'transform .2s';
    if (dy > Math.min(110, sh.offsetHeight * .25)) { sh.style.transform = 'translateY(110%)'; setTimeout(() => { sh.style.transform = ''; sh.style.transition = ''; sheetDragging = false; ACT.closesheet(); }, 180); }
    else { sh.style.transform = ''; sheetDragging = false; }
  };
  const onGrab = (el, y) => !!(el && el.closest && el.closest('.grab')) || (y - sh.getBoundingClientRect().top < 30);
  // Écrans tactiles : événements touch (non passifs) pour pouvoir bloquer le défilement natif pendant le glissé
  sh.addEventListener('touchstart', e => { if (e.touches.length !== 1 || sheetKind === 'parrot') { y0 = null; return; } const t = e.touches[0]; begin(t.clientX, t.clientY, onGrab(e.target, t.clientY)); }, {passive: true});
  sh.addEventListener('touchmove', e => { const t = e.touches[0]; if (move(t.clientX, t.clientY) && e.cancelable) e.preventDefault(); }, {passive: false});
  sh.addEventListener('touchend', end); sh.addEventListener('touchcancel', end);
  // Souris (ordinateur) : poignée uniquement
  sh.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || sheetKind === 'parrot' || !onGrab(e.target, e.clientY)) return; begin(e.clientX, e.clientY, true); sh.setPointerCapture(e.pointerId); });
  sh.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') move(e.clientX, e.clientY); });
  sh.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') end(); });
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
    ${m.waitKit ? `<div class="card" style="margin-top:8px;border-color:var(--bad)"><div class="sm"><b class="bad">🔩 Kit de composants manquant</b> : ${(J(m.q[0]) && J(m.q[0]).kitMiss || []).map(k => FAMS.find(f => f.k === k).n.toLowerCase()).join(', ')}. Le remontage reprend dès la livraison.</div><button class="btn alt" data-a="store" style="margin-top:6px">📦 Ouvrir le magasin</button></div>` : ''}
    <div class="sm" style="margin-top:10px">${j ? `En cours : <b>${j.client ? CLIENTS[j.client].name : 'Stock d’échange'}</b> · ${PROGS[j.prog].name}` : 'Libre'}</div>
    ${stepsHtml(m)}
    <div class="kv" style="margin-top:6px"><span>File d’attente</span><b>${m.q.length} train${m.q.length > 1 ? 's' : ''} · ${nf1.format(m.q.reduce((a, id) => a + (J(id) ? needOf(J(id), m.t, m) : 0), 0))} j de travail</b><span>Taux d’occupation</span><b>${Math.round(m.util * 100)} %</b></div>
    ${queue.length ? `<div class="xs mut" style="margin-top:6px">En attente : ${queue.slice(0, 4).map(q => q.client ? CLIENTS[q.client].name : 'stock').join(', ')}${queue.length > 4 ? '…' : ''}</div>` : ''}
    ${m.lock ? `<div class="card" style="margin-top:8px;border-color:var(--bad)"><b>🔒 Poste consigné</b><div class="xs mut">${machineBusy(m) ? `Il ne reçoit plus de trains et termine sa file (${(m.job ? 1 : 0) + m.q.length} restant${(m.job ? 1 : 0) + m.q.length > 1 ? 's' : ''}).` : 'Prêt pour intervention : tu peux le déplacer ou le vendre en mode construction.'}</div></div>` : ''}
    ${S.day < (m.down || 0) ? `<div class="act" style="margin-top:8px">${AVATAR(15, chief())}<div class="ad"><b>⚠ En panne encore ${Math.ceil(m.down - S.day)} j</b><div>Réparation express : reprise sous 3 jours.</div></div><button class="btn" data-a="mrepair" data-id="${m.id}" data-cost="${Math.round(MT[m.t].cost * .4)}">${fmt(Math.round(MT[m.t].cost * .4))}</button></div>` : ''}
    ${m.q.length >= 2 ? diagHtml('queue', d.op) : ''}
    <div class="btns">${m.lvl < 3 ? `<button class="btn" data-a="upgrade" data-id="${m.id}" data-cost="${uc}">Améliorer · ${fmt(uc)}</button>` : '<button class="btn" disabled>Niveau max</button>'}<button class="btn ${m.lock ? '' : 'danger'}" data-a="lock" data-id="${m.id}">${m.lock ? 'Lever la consignation' : '🔒 Consigner'}</button></div>
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`;
}
function openParrot(i, n) {   // le perroquet raconte une vurpillade : reste affichée jusqu'à « Retour au jeu »
  const next = n < PARROT.length ? (n + 1) * 1000 - Math.floor(S.day) : 0;
  const body = i < 0 ? `<p class="sm">Le perroquet n’a encore rien à raconter…</p><div class="xs mut">Première vurpillade au jour 1000${next > 0 ? ` (dans ${next} jours)` : ''}.</div>`
    : `<div class="card" style="background:var(--card2);margin-top:8px"><div class="sm" style="font-size:16px;line-height:1.45"><i>« ${PARROT[i]} »</i></div></div>
       <div class="xs mut" style="margin-top:8px">Vurpillade n°${i + 1} · ${n}/${PARROT.length} débloquées${next > 0 ? ` · la suivante dans ${next} jours` : ''}</div>`;
  openSheet('parrot', `<style>#sheet .grab{visibility:hidden}</style><div class="row" style="gap:10px"><svg width="34" height="40" viewBox="0 0 34 40"><path d="M15 22 L19 22 L24 39 L20 39 Z" fill="#1f5fbf"/><ellipse cx="16" cy="19" rx="7" ry="10" fill="#d7262e"/><ellipse cx="19" cy="20" rx="3.4" ry="7" fill="#f2c230" transform="rotate(-15 19 20)"/><ellipse cx="20" cy="25" rx="2.6" ry="4.4" fill="#1f5fbf" transform="rotate(-15 20 25)"/><circle cx="14" cy="8" r="6" fill="#d7262e"/><circle cx="12" cy="7" r="2.2" fill="#fff"/><circle cx="11.7" cy="7" r="1" fill="#111"/><path d="M8 7 L2 11 L8 12 Z" fill="#e9e0cf"/></svg><div><h3>Vurpi Story</h3><div class="xs mut">Le perroquet du bureau des méthodes</div></div></div>${body}
    <div class="btns"><button class="btn" data-a="closesheet">Retour au jeu</button></div>`);
}
function openKit(wo) {   // mode Réaliste : où sont les lots d'un train
  const k = S.kits[wo]; if (!k) { closeSheet(); return; }
  const v = lotsTrains().find(x => x.wo === +wo), rk = jRisk(v), o = jOrder(v);
  const rows = LOTS.map(L => { const p = S.jobs.find(x => x.kind === 'part' && x.wo === +wo && x.lot === L.k); if (!p) return '';
    const done = p.state === 'kit' ? L.ops.length : L.ops.length - (p.ops.length - 1), st = jstat(p), eta = p.state === 'kit' ? 0 : jEta(Object.assign({}, p, {ops: p.ops.filter(x => x !== 'rem')}));
    return `<div class="lotr"><i class="lsw" style="background:${LOTC[L.k]}"></i><div><b>${L.n}</b> <span class="xs mut">·${L.k}</span><div class="steps">${L.ops.map((_, i) => `<u class="${i < done ? 'd' : (i === done && p.state === 'proc' ? 'c' : '')}"></u>`).join('')}</div></div><span class="xs" style="text-align:right;color:${st.c}">${st.ic} ${st.t}${eta > 0 ? `<br><span class="mut">≈ ${Math.round(eta)} j</span>` : ''}</span><button class="btn alt sm2" data-a="lotview" data-id="${p.id}">📍</button></div>`; }).join('');
  const slow = S.jobs.filter(x => x.kind === 'part' && x.wo === +wo && x.state !== 'kit').map(p => ({p, e: jEta(Object.assign({}, p, {ops: p.ops.filter(x => x !== 'rem')}))})).sort((a, b) => b.e - a.e)[0];
  const miss = kitMissing(v);
  openSheet('kit', `<div class="row sb"><h3>${jcode(v)} · ${PROGS[v.prog].name}</h3><span class="tag">${v.client ? CLIENTS[v.client].name : 'Stock'}</span></div>
    <div class="xs mut" style="margin-top:3px">${o ? `Objectif ${o.tat} j · J+${Math.floor(S.day - v.created)}` : ''}${rk ? ` · livraison estimée ${rk.late ? '<b class="bad">en retard</b>' : 'à l’heure'}` : ''}</div>
    <div class="row sb sm" style="margin-top:8px"><b>Kitting ${k.got.length}/${LOTS.length}</b><span class="xs mut">le remontage démarre quand tout est là</span></div>
    <div class="lbar"><i style="width:${k.got.length / LOTS.length * 100}%;background:var(--warn)"></i></div>${rows}
    <div class="lotr"><i class="lsw" style="background:${LOTC.K}"></i><div><b>Kit composants</b> <span class="xs mut">·K</span></div><span class="xs" style="text-align:right;color:${miss.length ? 'var(--bad)' : 'var(--ok)'}">${miss.length ? '⚠ manque : ' + miss.map(x => FAMS.find(f => f.k === x).n.toLowerCase()).join(', ') : '✓ disponible au magasin'}</span><button class="btn alt sm2" data-a="store">📦</button></div>
    ${slow ? `<div class="card" style="margin-top:10px;background:var(--card2)"><div class="row" style="gap:10px">${AVATAR(18, 'mickael')}<div class="sm">${slow.e < 1 ? `Dernier lot attendu : <b>${lotOf(slow.p).n.toLowerCase()}</b>, il arrive (${jstat(slow.p).t.toLowerCase()}).` : `Le remontage attendra <b>${lotOf(slow.p).n.toLowerCase()}</b> (≈ ${Math.round(slow.e)} j) : ${jstat(slow.p).t.toLowerCase()}.`}</div></div></div>` : ''}
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`);
}
const LOTC = Object.assign({}, LOTSC, {K: '#f3b23f'});
function openStore() {   // magasin de composants : stock par famille, commandes, réappro auto
  const st = storeS();
  const rows = FAMS.map(f => { const n = st.fam[f.k], oo = st.ord.filter(o => o.k === f.k), c = n <= 1 ? 'var(--bad)' : (n < st.thr ? 'var(--warn)' : 'var(--ok)');
    return `<div class="famr"><div><b>${f.n}</b><div class="lbar"><i style="width:${Math.min(100, n / 12 * 100)}%;background:${c}"></i></div>${oo.length ? `<div class="xs mut">🚚 ${oo.map(o => `${o.n} le jour ${Math.floor(o.at) + 1}${o.ex ? ' (express)' : ''}`).join(' · ')}</div>` : ''}</div><b style="color:${c}">${n}</b>
      <div class="famb"><button class="btn alt sm2" data-a="sord" data-id="${f.k}" data-cost="${famCost(f.k, st.qty)}">+${st.qty} · ${fmt(famCost(f.k, st.qty))}<small>${ST_DAYS}–${ST_DAYS + 3} j</small></button><button class="btn alt sm2" data-a="sordx" data-id="${f.k}" data-cost="${famCost(f.k, st.qty, true)}">⚡ ${fmt(famCost(f.k, st.qty, true))}<small>${EX_DAYS} j</small></button></div></div>`; }).join('');
  const val = FAMS.reduce((a, f) => a + st.fam[f.k] * f.c, 0);
  openSheet('store', `<div class="row sb"><h3>Magasin · composants</h3><span class="tag">kits en stock</span></div>
    <div class="row sb card" style="margin-top:6px;background:var(--card2)"><span class="sm">🔁 Rotables (échange standard) : <b>${PK.reduce((a, k) => a + (S.stock[k] || 0), 0)}</b></span><button class="btn alt sm2" style="flex:none" data-a="stock">Voir</button></div>
    <div class="xs mut" style="margin:3px 0 6px">1 kit par remontage (2 kits de joints si fuite au vérin). Le remontage attend s’il en manque.</div>${rows}
    <div class="row sb card" style="margin-top:10px;background:var(--card2)"><div><b class="sm">Réappro automatique</b><div class="xs mut">commande ${st.qty} kits en standard sous ${st.thr} kits</div></div><input type="checkbox" class="tog" data-a="sauto" ${st.auto ? 'checked' : ''}></div>
    <div class="kv" style="margin-top:8px"><span>Stock immobilisé</span><b>${fmt(val)}</b><span>Délais</span><b>standard ${ST_DAYS}–${ST_DAYS + 3} j · express ${EX_DAYS} j (+${Math.round((EX_MUL - 1) * 100)} %)</b></div>
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`);
  liveUpdate($('sheet'));
}

const LOTN = {T: 'Tige', C: 'Caisson', A: 'Axes', S: 'Supports', P: 'Pièces'};
function lotsCard(h) {   // mode Réaliste : durée de chaque lot jusqu'au kitting, lot critique, accès au spaghetti
  const hasTr = (h.lots && h.lots.some(L => L.tr && L.tr.length)) || (h.trace && h.trace.length);
  if (!h.lots) return hasTr ? `<button class="btn alt" data-a="spag" data-id="${h.id}" style="margin-top:8px;width:100%">🍝 Voir le parcours du train</button>` : '';
  const Ls = h.lots.map(L => ({L, d: Math.max(0, L.e - L.s), lot: LOTS.find(x => x.k === L.k)})).sort((a, b) => b.d - a.d), mx = Math.max(.1, Ls[0].d);
  const waste = Ls[Ls.length - 1], wd = mx - waste.d;
  return `<div class="card" style="margin-top:8px"><b class="sm">Lots : qui a fait attendre le remontage ?</b><div class="xs mut" style="margin:2px 0 6px">Du démontage au kitting · le lot le plus long fixe la date du remontage</div>
    ${Ls.map((x, i) => `<div class="lotq"><span style="color:${LOTSC[x.L.k]}"><b>${LOTN[x.L.k]}</b>${i === 0 ? '<i class="crit">critique</i>' : ''}</span><div class="gb2"><i style="width:${x.d / mx * 100}%;background:${LOTSC[x.L.k]}"></i></div><b>${nf1.format(x.d)} j</b></div>`).join('')}
    ${wd > 8 ? `<div class="xs mut" style="margin-top:4px">${waste.lot.n} : ${Math.round(wd)} j d’attente au kitting, rien ne sert de les accélérer.</div>` : ''}
    ${hasTr ? `<button class="btn" data-a="spag" data-id="${h.id}" style="margin-top:8px;width:100%">🍝 Voir le spaghetti des lots</button>` : ''}</div>`;
}
function spagUI() {   // barre du haut (retour, une puce par lot) et panneau d'analyse en bas
  const bar = $('spagbar'), pan = $('spagpanel'); if (!spagV) { bar.classList.add('hidden'); pan.classList.add('hidden'); return; }
  const h = S.history.find(x => x.id === spagV.hid); if (!h) return; const D = spagData(h), only = spagV.only;
  const lotLen = k => D.segs.filter(g => g.lots.includes(k)).reduce((a, g) => a + g.len, 0);
  bar.classList.remove('hidden'); pan.classList.remove('hidden');
  bar.innerHTML = `<div class="row sb"><button class="btn alt sm2" data-a="spagback" style="flex:none">← Rapport</button><b class="sm">${h.lots ? 'Spaghetti' : 'Parcours'} · WO-${h.wo}</b><span class="xs mut">vue plan</span></div>
    <div class="spchips">${(h.lots || []).map(L => `<button class="spchip ${only === L.k ? 'on' : (only ? 'off' : '')}" data-a="spagonly" data-id="${L.k}"><i style="background:${LOTSC[L.k]}"></i>${LOTN[L.k]} ${Math.round(lotLen(L.k))} m</button>`).join('')}${D.train.length ? `<span class="spchip ${only ? 'off' : ''}"><i class="dash"></i>Train entier</span>` : ''}</div>`;
  if (!only) {
    const all = D.segs.reduce((a, g) => a + g.len * g.lots.length, 0), shared = D.segs.filter(g => g.lots.length > 1), lg = D.segs.slice().sort((a, b) => b.len - a.len)[0];
    const nm = id => { const m = M(id); return m ? MT[m.t].short.toLowerCase() : (id == null ? 'démontage' : 'un poste déplacé'); };
    pan.innerHTML = h.lots ? `<div class="row sb"><b class="sm">${Math.round(all)} m parcourus par les lots</b><span class="xs mut">${D.segs.reduce((a, g) => a + g.lots.length, 0)} trajets · ${shared.length} partagés</span></div>
      ${lg ? `<div class="spcard"><b class="ba">Plus long trajet :</b> ${nm(lg.f)} → ${nm(lg.t)}, <b>${Math.round(lg.len)} m</b>, fait par ${lg.lots.map(k => LOTS.find(x => x.k === k).n.toLowerCase()).join(', ')}.</div>` : ''}
      <div class="xs mut" style="margin-top:6px">Touche une couleur pour isoler un lot · traits côte à côte = trajet fait par plusieurs lots · pointillés = pont roulant</div>`
      : `<div class="row sb"><b class="sm">${Math.round((h.trace || []).reduce((a, sg) => a + D.len(sg.p), 0))} m parcourus par le train</b><span class="xs mut">${(h.trace || []).length} trajets</span></div>`;
    return;
  }
  const L = h.lots.find(x => x.k === only), lot = LOTS.find(x => x.k === only), A = analyse({tl: L.tl, trips: [], created: L.s, done: L.e}), sm = A.sum;
  const parts = [['#1e9e6a', sm.proc], ['#8ea2c4', sm.adm], ['#e8a317', sm.queue], ['#7fb0e6', sm.lift], ['#1f62b5', sm.carry], ['#8b5cd6', sm.piece + sm.decision]];
  const span = Math.max(.5, L.e - L.s), X = d => ((d - L.s) / span * 100).toFixed(1) + '%', W = (a, b) => Math.max(.6, (b - a) / span * 100).toFixed(1) + '%';
  let pend = null; const rows = L.tl.map(r => { if (r.op === 'adm') { pend = r; return ''; } const ad = pend && pend.f === r.op ? pend : null; pend = null; if (r.op === 'kitr') return '';
    const nm = r.op === 'decision' ? 'Décision CND' : (r.op === 'piece' ? 'Attente pièce' : OPN[r.op]), q = Math.max(0, r.s - r.q), hot = q > 3;
    const bars = (ad ? `<i style="left:${X(ad.r)};width:${W(ad.r, ad.e)};background:#8ea2c4"></i>` : '') + ((r.op === 'piece' || r.op === 'decision') ? `<i style="left:${X(r.r)};width:${W(r.r, r.e)};background:#8b5cd6"></i>` : `<i style="left:${X(r.r)};width:${W(r.r, r.a)};background:#7fb0e6"></i><i style="left:${X(r.a)};width:${W(r.a, r.q)};background:#1f62b5"></i><i style="left:${X(r.q)};width:${W(r.q, r.s)};background:#e8a317"></i><i style="left:${X(r.s)};width:${W(r.s, r.e)};background:#1e9e6a"></i>`);
    return `<div class="gr"><span class="${hot ? 'bad' : ''}">${nm}</span><div class="gb">${bars}</div></div>`; }).join('');
  const segs = D.segs.filter(g => g.lots.includes(only)), lg = segs.slice().sort((a, b) => b.len - a.len)[0], nm = id => { const m = M(id); return m ? MT[m.t].short.toLowerCase() : 'démontage'; };
  const worst = Object.entries(A.worst ? {[A.worst[0]]: A.worst[1]} : {})[0], recs = [];
  if (worst && worst[1] > 3 && OP2MT[worst[0]]) recs.push(`<div class="sprec"><b>${OPN[worst[0]]} : ${nf1.format(worst[1])} j d’attente devant le poste</b>Un 2ᵉ poste ou un niveau de plus.</div>`);
  if (lg && lg.len > 22) recs.push(`<div class="sprec" style="border-color:#1f62b5"><b>Rapprocher ${nm(lg.f)} et ${nm(lg.t)}</b>${Math.round(lg.len)} m à chaque passage${lg.lots.length > 1 ? `, pour ${lg.lots.length} lots sur 5` : ''}.</div>`);
  if (sm.lift > 2) recs.push(`<div class="sprec" style="border-color:#7fb0e6"><b>${nf1.format(sm.lift)} j à attendre un chariot</b>Un chariot à lots de plus.</div>`);
  pan.innerHTML = `<div class="sptabs">${h.lots.map(x => `<button class="${x.k === only ? 'on' : ''}" data-a="spagonly" data-id="${x.k}" style="${x.k === only ? `color:${LOTSC[x.k]};border-color:${LOTSC[x.k]}` : ''}">${LOTN[x.k]}</button>`).join('')}</div>
    <div class="row sb" style="margin-top:6px"><b style="font-size:20px;color:${LOTSC[only]}">${nf1.format(span)} j</b><span class="xs mut">${lot.n} · ${lot.ops.length} postes · ${Math.round(segs.reduce((a, g) => a + g.len, 0))} m</span></div>
    <div class="stack">${parts.map(p => `<i style="flex:${Math.max(.001, p[1])};background:${p[0]}"></i>`).join('')}</div>${rows}${recs.join('')}`;
}
let chargeOpen = null, chargeOff = null;   // types dépliés dans la fenêtre Charge (par défaut : le goulot)
function chargePct(v) { return isFinite(v) ? Math.round(v * 100) + ' %' : '∞'; }
function chargeCls(v) { return v < .85 ? 'g' : (v <= 1 ? 'y' : 'r'); }
function openCharge(keep, offId) {   // charge de l'atelier : postes, niveaux, capacité face aux contrats (et, si demandé, avec une offre en plus)
  if (!keep) chargeOff = offId ? S.offers.find(o => o.id === offId) || null : null;
  if (chargeOff && !S.offers.includes(chargeOff)) chargeOff = null;
  const sh = $('sheet'), sc = keep ? sh.scrollTop : 0, EX = chargeOff;
  const L = loadModel(EX), ms = S.machines, wip = trainsAll().length, waitL = S.jobs.filter(j => j.waitLift).length;
  if (!chargeOpen) chargeOpen = new Set(L.t ? [L.t] : []);
  const types = MT_ORDER.filter(t => L.by[t] != null || ms.some(m => m.t === t)).sort((x, y) => (L.by[y] || 0) - (L.by[x] || 0));
  const avg = ms.length ? ms.reduce((a, m) => a + m.lvl, 0) / ms.length : 0;
  const tile = (lab, val, cls) => `<div class="cks"><b class="${cls || ''}">${val}</b><span>${lab}</span></div>`;
  const head = `<div class="ckg">${tile('charge', L.t ? chargePct(L.pct / 100) : '–', L.pct > 100 ? 'bad' : '')}${tile('postes', ms.length)}${tile('niveau moyen', 'N' + nf1.format(avg))}${tile('encours', wip, waitL >= 3 ? 'bad' : '')}</div>`;
  const rows = types.map(t => {
    const list = ms.filter(m => m.t === t), n = list.length, v = L.by[t] != null ? L.by[t] : 0, c = n ? chargeCls(v) : 'r', open = chargeOpen.has(t);
    const q = list.reduce((a, m) => a + m.q.length, 0), down = list.filter(m => S.day < (m.down || 0)).length, lock = list.filter(m => m.lock).length;
    const st = [t === L.t && v > .85 ? '<b class="bad">goulot</b>' : '', q ? q + ' en file' : '', down ? '🔧 ' + down + ' en panne' : '', lock ? '🔒 ' + lock + ' consigné' + (lock > 1 ? 's' : '') : '', !n ? '<b class="bad">aucun poste</b>' : (L.by[t] == null ? 'pas de demande' : '')].filter(Boolean).join(' · ');
    const pills = list.map(m => `<i class="lvp l${m.lvl}">N${m.lvl}</i>`).join('');
    let body = '';
    if (open) {
      const det = list.map((m, k) => { const dn = S.day < (m.down || 0);
        return `<div class="ckm"><span><b>n°${k + 1}</b> <span class="stars-s">${'★'.repeat(m.lvl)}<i>${'★'.repeat(3 - m.lvl)}</i></span>${dn ? ' 🔧' : ''}${m.lock ? ' 🔒' : ''}</span><span class="xs mut">occ. ${Math.round(m.util * 100)} % · file ${m.q.length}</span><button class="btn alt sm2" data-a="mview" data-id="${m.id}">📍 Voir</button></div>`; }).join('');
      const cap = capOf(t), up = list.filter(m => m.lvl < 3).sort((x, y) => x.lvl - y.lvl || y.q.length - x.q.length)[0];
      const adm = admWait({prog: 'reg'}, MT[t].op), bc = buyCost(t), va = loadModel(EX, t).by[t];
      const acts = (up ? `<button class="btn sm2" data-a="cup" data-id="${up.id}" data-cost="${upCost(up)}">⬆ Améliorer n°${list.indexOf(up) + 1} · ${fmt(upCost(up))}${L.by[t] != null ? `<small>→ ${chargePct(v * cap / (cap + .3))}</small>` : ''}</button>` : '')
        + `<button class="btn ${up ? 'alt ' : ''}sm2" data-a="cadd" data-id="${t}">＋ poste · ${fmt(bc)}${va != null ? `<small>→ ${chargePct(va)}</small>` : ''}</button>`;
      const bkd = L.B && L.B[t] ? Math.round(L.B[t] / Math.max(.3, capOf(t))) : 0;
      body = `<div class="ckd">${det}${bkd ? `<div class="xs ${L.bk && L.bk[t] ? 'bad' : 'mut'}" style="margin:4px 0 2px">Travail déjà dans l’atelier : ≈ ${bkd} j pour ce poste${L.bk && L.bk[t] ? ' · c’est l’encours qui sature' : ''}</div>` : ''}${n ? `<div class="xs mut" style="margin:4px 0 2px">Délai de lancement ≈ ${Math.round(adm)} j${list.some(m => m.lvl < 3) ? ' · un poste N2/N3 le réduit' : ''}</div>` : '<div class="xs mut">Aucun poste de ce type : tes contrats ne peuvent pas avancer.</div>'}<div class="cka">${acts}</div></div>`;
    }
    return `<div class="ckr${open ? ' on' : ''}${!n ? ' miss' : ''}"><button class="ckh" data-a="ctog" data-id="${t}"><span class="ckn"><b>${MT[t].short}</b> <span class="xs mut">×${n}</span></span><span class="bar ${c}"><i style="width:${n ? Math.min(100, isFinite(v) ? v * 100 : 100) : 100}%"></i></span><b class="ckp ${c === 'r' ? 'bad' : ''}">${n ? (L.by[t] != null ? chargePct(v) : '0 %') : '–'}</b><span class="ckc">${open ? '▾' : '▸'}</span><span class="ckl">${pills}<span class="xs mut">${st}</span></span></button>${body}</div>`;
  }).join('');
  const msg = !EX && L.t && L.bk && L.bk[L.t] && L.pct > 100 ? `<b>${MT[L.t].short}</b> a ≈ ${Math.round(L.B[L.t] / Math.max(.3, capOf(L.t)))} jours de travail devant lui : l’encours déjà dans l’atelier dépasse ce qu’il peut écouler. N’accepte plus de commande tant que la file n’a pas baissé, et renforce ce poste.` : EX && L.pct > 100 ? `Avec cette offre, <b>${MT[L.t].short}</b> passe à ${chargePct(L.pct / 100)} : améliore-le ou ajoute un poste avant de signer, sinon tous les trains attendront.` : !L.t ? 'Pas encore de contrat : la charge se calcule à partir de tes engagements.' : (L.pct > 100 ? `<b>${MT[L.t].short}</b> ne peut pas suivre tes contrats : ajoute un poste de ce type, améliore-le, ou signe moins.` : (L.pct > 85 ? `<b>${MT[L.t].short}</b> approche de la saturation : prudence avant de signer un nouveau contrat.` : 'Ta capacité suit tes contrats. Garde un œil sur l’encours : trop de trains en même temps, et ils attendent.'));
  openSheet('charge', `<div class="row sb"><h3>Charge atelier</h3><span class="xs mut">${EX ? `avec l’offre ${CLIENTS[EX.client].name}` : 'contrats et encours / capacité'}</span></div>${EX ? `<div class="xs mut" style="margin-top:3px">Simulation : la charge si tu signes cette offre. Améliore le goulot, puis reviens signer.</div>` : ''}${head}${rows}
    ${waitL ? `<div class="xs ${waitL >= 3 ? 'bad' : 'mut'}" style="margin-top:6px">${waitL} train${waitL > 1 ? 's' : ''} en attente de chariot</div>` : ''}
    <div class="card" style="margin-top:10px;background:var(--card2)"><div class="row" style="gap:10px">${AVATAR(18, 'mickael')}<div class="sm">${msg}</div></div></div>
    <div class="btns">${EX ? `<button class="btn" data-a="sign" data-id="${EX.id}">Signer l’offre</button>` : '<button class="btn alt" data-a="wip">🚂 Voir l’encours</button>'}<button class="btn alt" data-a="closesheet">Fermer</button></div>`);
  liveUpdate(sh); if (keep) sh.scrollTop = sc;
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
  openSheet('stock', `<div class="row sb"><h3>Stock d’échange · rotables</h3><span class="tag t-civ">${PK.reduce((a, k) => a + (S.stock[k] || 0), 0)} trains</span></div>${S.mode === 'realiste' ? '<div class="row sb card" style="margin-top:6px;background:var(--card2)"><span class="sm">📦 Composants de remontage</span><button class="btn alt sm2" style="flex:none" data-a="store">Magasin</button></div>' : ''}
    <p class="sm mut" style="margin:6px 0 4px">Des trains déjà révisés, prêts à partir. Ils servent aux <b>urgences AOG</b> (prime immédiate) et aux <b>échanges standard</b> quand une pièce est rebutée. Après révision, le train échangé revient dans le stock.</p>
    ${PK.filter(k => S.unlocked[k]).map(k => { const c = Math.round(PROGS[k].price * .8); return `<div class="row sb" style="margin:8px 0"><div><b class="sm">${PROGS[k].name}</b><div class="xs mut">${S.stock[k] || 0} en stock</div></div><button class="btn" style="flex:none;min-height:36px;padding:6px 12px" data-a="buystock" data-id="${k}" data-cost="${c}">Racheter · ${fmt(c)}</button></div>`; }).join('')}
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`);
  liveUpdate($('sheet'));
}
function openHelp() {
  openSheet('help', `<div class="row" style="gap:10px">${AVATAR(20)}<div><h3>Guide de l’atelier</h3><div class="xs mut">par Andréas, chef d’atelier</div></div></div>
    <h4>Le parcours d’un train</h4><div class="sm">Réception → démontage → nettoyage → contrôle CND → (chromage, dégazage, usinage selon les découvertes) → finition → remontage → essais → libération Form 1.</div>
    <h4>Lire la charge</h4><div class="sm">Les trains en attente s’alignent devant chaque poste. Le halo vert, orange ou rouge montre la charge. La pastille <b>Charge</b> en haut indique le goulot : touche-la pour le détail.</div>
    <h4>Contrats et satisfaction</h4><div class="sm">Un contrat lance ses commandes tout seul. Avant de signer, regarde la <b>charge atelier</b> : au-delà de 100 %, les files s’allongent. Chaque client a une jauge de <b>satisfaction</b> (niveau 2) qui change ses prix, ses volumes et ses renouvellements.</div>
    <h4>Le TAT, c’est l’attente</h4><div class="sm">Un train passe surtout du temps à <b>attendre</b> : lancement (dossiers, gammes), files, chariots, pièces. Les rapports de Mickael montrent où. Améliore les postes, puis l’<b>arbre d’améliorations</b> (niveau 3, dans Menu).</div>
    <h4>Étoiles et séries</h4><div class="sm">Chaque livraison est notée sur 3 étoiles : délai, coût, qualité. Les livraisons à l’heure d’affilée forment une série qui augmente tes gains.</div>
    <h4>Rotables</h4><div class="sm">Le stock d’échange (Contrats) sert les urgences AOG et l’échange standard quand une pièce manque.</div>
    <div class="btns"><button class="btn alt" data-a="retuto">Revoir le tutoriel</button><button class="btn" data-a="closesheet">Compris</button></div>`);
}
const WHO = {andreas: ['Andréas', 'chef d’atelier'], arnaud: ['Arnaud', 'approvisionneur'], laurent: ['Laurent', 'auditeur qualité'], mickael: ['Mickael', 'chef de projets'], pascal: ['Pascal', 'contrôleur CND'], vincent: ['Vincent', 'méthodes'], christophe: ['Christophe', 'méthodes'], vurpi: ['Vurpi', 'outillages'], oliv: ['Oliv', 'atelier']};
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
  const r = S.report; if (!r) return;
  const tr0 = r.trend == null ? '' : (r.trend <= 0 ? `<span class="ok">▼ ${Math.abs(Math.round(r.trend))} j</span>` : `<span class="bad">▲ ${Math.round(r.trend)} j</span>`);
  openSheet('report', `<div class="row sb"><h3>${r.q ? `Bilan du trimestre ${r.n / 3}` : `Bilan du mois ${r.n}`}</h3><span class="tag t-cad">Atelier niv. ${r.lvl}</span></div>
    <div class="row" style="gap:10px;margin-top:8px">${whoHtml('mickael')}</div>
    <div class="kv" style="margin-top:10px"><span>TAT moyen (3 mois)</span><b>${r.tat == null ? '–' : Math.round(r.tat) + ' j'} ${tr0}</b><span>Livrés ce mois</span><b>${r.del}${r.late ? ` · <span class="bad">${r.late} en retard</span>` : ''}</b>
      <span>Marge du mois</span><b>${fmt(r.rev)}</b><span>Satisfaction moyenne</span><b>${r.sat == null ? '–' : Math.round(r.sat) + ' %'}</b></div>
    ${r.objs.length ? `<div class="card" style="margin-top:10px"><b>Objectifs du mois : ${r.okN}/${r.objs.length}</b>${r.objs.map(o => `<div class="li"><span>${o.t}</span><b class="${o.ok ? 'ok' : 'bad'}">${o.ok ? '✓' : '✗'} ${o.v}</b></div>`).join('')}${r.okN ? `<div class="xs ok" style="margin-top:4px">+${r.okN} point${r.okN > 1 ? 's' : ''} d’amélioration · +${150 * r.okN} xp</div>` : ''}</div>` : ''}
    <div class="card" style="margin-top:10px;background:var(--card2)"><div class="row" style="gap:10px">${AVATAR(18, chief())}<div class="sm"><i>« ${r.line} »</i></div></div></div>
    <div class="btns"><button class="btn" data-a="reportok">Continuer</button></div>`);
}
function openRetire() {
  const team = ['mickael', 'laurent', 'arnaud', 'pascal', 'christophe', 'vincent', 'vurpi', 'oliv'];
  openSheet('retire', `<div style="text-align:center"><div style="font-size:30px">🥂</div><h3>Pot de départ d’Andréas</h3><div class="xs mut">Six mois sous les 45 jours de TAT moyen, des clients satisfaits : l’atelier est maîtrisé.</div></div>
    <div class="card" style="margin-top:10px"><div class="row" style="gap:10px">${AVATAR(26, 'andreas')}<div class="sm"><i>« Quarante ans sous les ponts roulants… et enfin quarante-cinq jours. Le post-it peut quitter mon bureau : tu as la main. Mes tomates m’attendent, mais Mickael prendra le relais au quotidien. Le post-it, lui, reste là ! »</i></div></div></div>
    <div class="row" style="gap:4px;justify-content:center;margin-top:8px;flex-wrap:wrap">${team.map(w => AVATAR(15, w)).join('')}</div>
    <div class="xs mut" style="text-align:center;margin-top:4px">Carte signée par toute l’équipe</div>
    <h4>Tu passes à la vitesse supérieure</h4><div class="sm">• Prime de départ : +100 k€ et +5 de satisfaction partout<br>• « Directeur de site » : aléas plus fréquents et plus coûteux<br>• Mickael devient ton bras droit<br>• Prochain chapitre : agrandir le site (bientôt)</div>
    <div class="btns"><button class="btn gold" data-a="retireok">Lever son verre à Andréas</button></div>`);
}
function analyse(h) {   // décompose le délai d'un train livré
  const sum = {proc: 0, queue: 0, carry: 0, lift: 0, piece: 0, decision: 0, adm: 0}, st = {};
  const flat = []; for (const r of h.tl) { if (r.op === 'lots' && r.crit) flat.push(...r.crit.tl); else flat.push(r); }   // mode Réaliste : la phase « lots » se lit sur le lot le plus long
  for (const r of flat) {
    if (r.op === 'adm') { sum.adm += r.e - r.r; continue; } if (r.op === 'piece' || r.op === 'kit') { sum.piece += r.e - r.r; continue; } if (r.op === 'decision') { sum.decision += r.e - r.r; continue; }
    const lw = Math.max(0, r.a - r.r), cr = Math.max(0, r.q - r.a), qw = Math.max(0, r.s - r.q), pr = Math.max(0, r.e - r.s);
    sum.lift += lw; sum.carry += cr; sum.queue += qw; sum.proc += pr; st[r.op] = (st[r.op] || 0) + qw;
  }
  const tat = h.done - h.created, longest = h.trips.slice().sort((a, b) => b.d - a.d)[0], worst = Object.entries(st).sort((a, b) => b[1] - a[1])[0];
  const recs = [];
  if (sum.adm > 8) recs.push({c: '#8ea2c4', imp: sum.adm * 1.2, t: (S.alv || 1) >= 3 ? (tr('met') < 3 ? 'Travailler les gammes (arbre Méthodes)' : 'Améliorer les postes les plus lents') : 'Améliorer les postes (niveau 2 et 3)', d: `${dd(sum.adm)} d’attentes de lancement entre les postes (dossiers, gammes). ${(S.alv || 1) >= 3 ? 'Vincent et Christophe peuvent les réduire jusqu’à −90 %.' : 'Un poste amélioré réduit son attente ; l’arbre Méthodes arrive au niveau 3.'}`, b: (S.alv || 1) >= 3 ? 'Menu' : 'Améliorer'});
  if (worst && worst[1] > 4 && OP2MT[worst[0]]) { const t = OP2MT[worst[0]], m = S.machines.find(x => x.t === t); recs.push({c: '#d64545', imp: worst[1], t: `Ajouter un 2e poste « ${MT[t].short} »`, d: `Plus longue attente (${dd(worst[1])}). Ou améliore-le : +30 % de cadence par niveau.`, b: fmt(buyCost(t)) }); }
  if (sum.lift > 3) recs.push({c: '#e8a317', imp: sum.lift, t: S.mode === 'realiste' ? 'Acheter un chariot à lots' : 'Acheter un chariot élévateur', d: `${S.mode === 'realiste' ? 'Le lot le plus long' : 'Le train'} a attendu un chariot ${dd(sum.lift)} au total.`, b: fmt(liftCost())});
  if (longest && longest.d > 25) recs.push({c: '#1f62b5', imp: longest.d / 60, t: `Rapprocher ${longest.from} et ${longest.to}`, d: `${longest.d} m pour ce trajet : consigne un poste puis déplace-le.`, b: 'Déplacer'});
  if (sum.decision > 4) recs.push({c: '#7b5cd6', imp: sum.decision, t: 'Décider plus vite au contrôle', d: `Le train a attendu ta décision ${dd(sum.decision)}.`, b: '—'});
  if (sum.piece > 5) recs.push({c: '#1e9e6a', imp: sum.piece * .7, t: (S.alv || 1) >= 3 && tr('app') < 3 ? 'Raccourcir les délais pièces (arbre Appro)' : 'Garder des rotables en stock', d: `${dd(sum.piece)} d’attente de pièce. Arnaud peut réduire le délai ; un rotable permet l’échange standard.`, b: 'Stock'});
  recs.sort((a, b) => b.imp - a.imp);
  return {sum, tat, longest, worst, recs: recs.slice(0, 3)};
}
function openReportH(hid) {
  const h = S.history.find(x => x.id === +hid); if (!h) return;
  const A = analyse(h), s = A.sum, parts = [['Réalisation', s.proc, '#1e9e6a'], ['Attente lancement', s.adm, '#8ea2c4'], ['Attente poste', s.queue, '#e8a317'], ['Attente chariot', s.lift, '#7fb0e6'], ['Transport', s.carry, '#1f62b5'], ['Pièce, kit, décision', s.piece + s.decision, '#8b5cd6']], tot = Math.max(.01, parts.reduce((a, p) => a + p[1], 0));
  const span = Math.max(.5, h.done - h.created), X = d => ((d - h.created) / span * 100).toFixed(2) + '%', W = (a, b) => Math.max(.6, (b - a) / span * 100).toFixed(2) + '%';
  let pend = null; const lotTag = {};
  const rowsSrc = []; for (const r of h.tl) { if (r.op === 'lots' && r.crit) { rowsSrc.push({op: '_lots', lot: r.crit.lot, r: r.r, e: r.e}); for (const x of r.crit.tl) rowsSrc.push(Object.assign({sub: true}, x)); } else rowsSrc.push(r); }
  const rows = rowsSrc.map(r => { if (r.op === '_lots') return `<div class="gr"><span class="xs mut"><b>Lots</b> · le plus long : ${r.lot.toLowerCase()}</span><div class="gb"><i style="left:${X(r.r)};width:${W(r.r, r.e)};background:rgba(127,176,230,.25)"></i></div></div>`;
    if (r.op === 'adm') { pend = r; return ''; } const ad = pend && pend.f === r.op ? pend : null; pend = null;
    const nm = (r.op === 'piece' ? 'Attente pièce' : (r.op === 'decision' ? 'Décision CND' : (r.op === 'kit' ? 'Kit composants' : (r.op === 'kitr' ? '→ Kitting' : OPN[r.op])))), hot = A.worst && r.op === A.worst[0] && A.worst[1] > 4;
    const bars = (ad ? `<i style="left:${X(ad.r)};width:${W(ad.r, ad.e)};background:#8ea2c4"></i>` : '') + ((r.op === 'piece' || r.op === 'decision' || r.op === 'kit') ? `<i style="left:${X(r.r)};width:${W(r.r, r.e)};background:#8b5cd6"></i>`
      : `<i style="left:${X(r.r)};width:${W(r.r, r.a)};background:#7fb0e6"></i><i style="left:${X(r.a)};width:${W(r.a, r.q)};background:#1f62b5"></i><i style="left:${X(r.q)};width:${W(r.q, r.s)};background:#e8a317"></i><i style="left:${X(r.s)};width:${W(r.s, r.e)};background:#1e9e6a"></i>`);
    return `<div class="gr"><span class="${hot ? 'bad' : ''}" style="${hot ? 'font-weight:800' : ''}${r.sub ? ';padding-left:10px' : ''}">${r.sub ? '↳ ' : ''}${nm}</span><div class="gb">${bars}</div></div>`; }).join('');
  const late = h.done - h.deadline;
  openSheet('rep', `<div class="row sb"><h3>Rapport de révision</h3><span class="tag ${h.late ? 't-aog' : 't-ok'}">${h.late ? 'En retard' : 'À l’heure'}</span></div>
    <div class="xs mut">WO-${h.wo} · ${h.client ? CLIENTS[h.client].name : 'Stock'} · ${PROGS[h.prog].name}</div>
    ${h.tuto ? `<div class="card" style="margin-top:8px;border-left:3px solid var(--acc)"><div class="xs"><b>🎓 Train du tutoriel</b> : la fissure était imposée pour la démonstration, et ses délais ont été raccourcis (pièce neuve, opérations). Les trains suivants suivent les règles normales.</div></div>` : ''}
    <div class="card" style="margin-top:8px"><div class="xs mut">Délai total (TAT)</div><div class="row sb" style="align-items:baseline"><b style="font-size:24px">${nf1.format(A.tat)} j</b><span class="sm ${h.late ? 'bad' : 'ok'}" style="font-weight:700">sur ${h.tat} j · ${h.late ? 'retard de ' + dd(late) : 'avance de ' + dd(-late)}</span></div>
      <div class="stack">${parts.map(p => `<i style="flex:${Math.max(.001, p[1])};background:${p[2]}"></i>`).join('')}</div>
      <div class="leg">${parts.map(p => `<span><i style="background:${p[2]}"></i>${p[0]} · <b>${nf1.format(p[1])} j</b> (${Math.round(p[1] / tot * 100)} %)</span>`).join('')}</div></div>
    ${lotsCard(h)}
    <div class="card"><b>Parcours poste par poste</b><div class="gantt">${rows}</div><div class="xs mut" style="margin-top:6px">Gris : attente de lancement (dossier, gamme) · bleu clair : attente chariot · bleu : transport · orange : attente devant le poste · vert : réalisation · violet : pièce ou décision</div></div>
    <div class="card"><b>Transport</b><div class="kv" style="margin-top:6px"><span>Trajets</span><b>${h.trips.length}</b><span>Distance</span><b>${h.dist} m</b><span>Temps roulé</span><b>${dd(s.carry)}</b><span>Attente chariot</span><b>${dd(s.lift)}</b></div>
      ${A.longest ? `<div class="xs" style="margin-top:6px;color:#1f62b5;font-weight:700">Trajet le plus long : ${A.longest.from} → ${A.longest.to} (${A.longest.d} m)</div>` : ''}</div>
    <div class="card"><div class="row" style="gap:10px">${whoHtml('mickael', 20)}</div>
      ${A.recs.length ? A.recs.map(r => `<div class="rec" style="border-left-color:${r.c}"><div class="row sb"><b class="sm">${r.t}</b><span class="tag t-civ">${r.b}</span></div><div class="xs mut">${r.d}</div></div>`).join('') : '<div class="sm" style="margin-top:6px">Rien à redire : parcours fluide. Continue comme ça !</div>'}</div>
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`);
}
function openDeliver(hid) {   // le moment de récompense : étoiles, série, satisfaction
  const h = S.history.find(x => x.id === +hid); if (!h) return; const A = analyse(h), late = h.done - h.deadline, st = h.stars || {d: !h.late, c: true, q: true};
  const conf = Array.from({length: 26}, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${['#1f62b5', '#1e9e6a', '#f2c230', '#d64545', '#8b5cd6'][i % 5]};animation-delay:${(i % 7) * .12}s"></i>`).join('');
  const S3 = [st.d, st.c, st.q].map((v, i) => `<span class="star ${v ? '' : 'off'}" style="animation-delay:${.15 + i * .25}s">★</span>`).join('');
  const alv = S.alv || 1, tip = A.recs[0];
  openSheet('deliver', `<div class="confetti">${conf}</div><div style="text-align:center"><div style="font-size:26px">📦</div><h3>Train livré !</h3><div class="xs mut">${h.client ? CLIENTS[h.client].name : 'Stock'} · ${PROGS[h.prog].name}${h.pos ? ` · livraison ${h.pos}/${h.cn}` : ''} · <b style="color:var(--ok)">Form 1 ✓</b></div><div class="stars">${S3}</div></div>
    <div class="card" style="padding:6px 11px"><div class="li"><span>⏱ Délai</span><span><b>${Math.round(A.tat)} j</b> / exigé ${h.tat} j ${st.d ? '<b class="sy">★</b>' : `<b class="bad">retard ${dd(late)}</b>`}</span></div>
      <div class="li"><span>💶 Coût annexe</span><span><b>${fmt(h.annex || 0)}</b> / budget ${fmt(h.budget || 0)} ${st.c ? '<b class="sy">★</b>' : '<b class="so">★</b>'}</span></div>
      <div class="li"><span>✅ Qualité</span><span>${h.retouche ? '1 retouche au remontage <b class="so">★</b>' : 'sans retouche <b class="sy">★</b>'}</span></div></div>
    <div class="row" style="gap:8px;margin-bottom:8px">${alv >= 2 ? `<div class="card" style="flex:1;margin:0;text-align:center;${h.streak ? 'border-color:#f3b23f' : ''}"><div class="xs mut">Série à l’heure</div><div style="font-size:20px;font-weight:800;color:${h.streak ? '#ffd27a' : 'var(--mut)'}">🔥 ×${h.streak || 0}</div><div class="xs" style="color:#ffcf6e">${h.bonus ? `bonus +${Math.round(h.bonus * 100)} %` : (h.late ? 'série remise à zéro' : '')}</div></div>` : ''}
      <div class="card" style="flex:1.3;margin:0;text-align:center"><div class="xs mut">Gain net</div><div style="font-size:20px;font-weight:800;color:${h.pay > 0 ? '#5fe0a8' : 'var(--bad)'}">${h.pay >= 0 ? '+' : ''}${fmt(h.pay)}</div><div class="xs mut">${h.pen ? `dont pénalité −${fmt(h.pen)}` : (h.bonus ? `dont série +${fmt(h.pay - h.pay / (1 + h.bonus))}` : '')}</div></div></div>
    ${alv >= 2 && h.client ? `<div class="card"><div class="row sb sm"><b>Satisfaction ${CLIENTS[h.client].name}</b><b>${Math.round(h.sat0)} → ${Math.round(h.sat1)} %</b></div>${gaugeHtml(h.client, h.sat1)}${nextTierTxt(h.client)}</div>` : ''}
    <div class="row sb xs"><span>Atelier niv. ${alv} · <b style="color:var(--acc2)">+${h.xp || 0} xp</b></span><span>${alv < 5 ? `niv. ${alv + 1} à ${Math.round(Math.min(100, ((S.xp || 0) - LV[alv]) / (LV[alv + 1] - LV[alv]) * 100))} %` : 'niveau max'}</span></div>
    ${alv < 5 ? `<div class="bar" style="margin:4px 0 10px"><i style="width:${Math.min(100, ((S.xp || 0) - LV[alv]) / (LV[alv + 1] - LV[alv]) * 100)}%"></i></div>` : ''}
    ${tip ? `<div class="row" style="gap:8px;background:var(--card2);border-radius:12px;padding:7px 9px;margin-bottom:10px">${AVATAR(15, 'mickael')}<div class="xs"><b>Mickael</b> · ${tip.t}. ${tip.d}</div></div>` : ''}
    <div class="btns"><button class="btn alt" data-a="report" data-id="${h.id}">Voir le rapport</button><button class="btn" data-a="delivok">Continuer ▸</button></div>`);
}
// Contrats ▸ En cours : où sont mes trains ? (les plus en risque d'abord, 📍 pour les retrouver sur la carte)
let trainsAllOpen = false, locList = [];
function trainsSorted() { return trainsAll().map(j => ({j, st: jstat(j), rk: jRisk(j)})).sort((a, b) => (a.rk ? a.rk.margin : 999) - (b.rk ? b.rk.margin : 999)); }
function trainsCard() {
  const L = trainsSorted(); if (!L.length) return '';
  const N = trainsAllOpen ? L.length : Math.min(6, L.length);
  return `<h4>Trains dans l’atelier (${L.length})</h4><div class="card tlist"><div class="xs mut" style="margin-bottom:4px">Les plus en risque d’abord · 📍 pour le voir sur la carte</div>` + L.slice(0, N).map(({j, st, rk}) => {
    const o = jOrder(j), cl = j.client ? CLIENTS[j.client].name : 'Stock';
    return `<div class="trow2"><i style="background:${ucol(j)}"></i><div class="tc2"><b class="${!rk ? '' : (rk.margin < 0 ? 'badc' : (rk.margin < 15 ? 'wc' : ''))}">${jcode(j).split('·').slice(0, 2).join('·')}</b> <span class="xs mut">${PROGS[j.prog].name} · ${cl}</span><div class="xs"><span style="color:${st.c}">${st.ic} ${st.t}</span><span class="mut"> · ${!rk ? 'rejoint le stock' : (rk.margin >= 0 ? 'marge ' + Math.round(rk.margin) + ' j' : '<b class="badc">retard ≈ ' + Math.round(-rk.margin) + ' j</b>')}</span></div></div><button class="btn alt loc" data-a="locate" data-id="${j.lots ? 'w' + j.wo : j.id}">📍 Voir</button></div>`; }).join('') +
    (L.length > 6 ? `<button class="btn alt" style="margin-top:6px" data-a="tlall">${trainsAllOpen ? 'Réduire' : `Voir les ${L.length - 6} autres`}</button>` : '') + '</div>';
}
function locTarget(key) {   // train entier, ou lot le plus en retard d'un train démonté (mode Réaliste)
  if (typeof key === 'string' && key[0] === 'w') { const wo = +key.slice(1), ps = S.jobs.filter(p => p.kind === 'part' && p.wo === wo && p.state !== 'kit' && p.state !== 'gone');
    if (!ps.length) { const t = S.jobs.find(x => x.kind === 'train' && x.wo === wo); return t ? t.id : null; }
    return ps.map(p => ({p, e: jEta(Object.assign({}, p, {ops: p.ops.filter(o => o !== 'rem')}))})).sort((a, b) => b.e - a.e)[0].p.id; }
  const j = J(+key); if (j) return j.id;
  return null;
}
function locate(key) {
  const id = locTarget(key); if (id == null) { toast('Ce train vient de changer d’état : rouvre la liste'); return; }
  locList = trainsSorted().map(({j}) => (j.lots ? 'w' + j.wo : String(j.id)));
  locKey = String(key); setTab('usine'); closeSheet(); followId = id; locAt = performance.now(); if (icam.z < .9) icam.z = 1;
  const j = J(id); if (j && j.kind === 'part') openLot(id); else if (j) openTrain(id);
}
let locKey = null, locAt = 0;
function locNext() { if (!locList.length) return; const i = locList.indexOf(locKey); for (let k = 1; k <= locList.length; k++) { const key = locList[(i + k) % locList.length]; if (locTarget(key) != null) { locate(key); return; } } }
function openTrains() {   // liste de suivi : les trains les plus en risque d'abord
  const L = trainsAll().map(j => ({j, st: jstat(j), rk: jRisk(j)})).sort((a, b) => (a.rk ? a.rk.margin : 999) - (b.rk ? b.rk.margin : 999));
  openSheet('trains', `<div class="row sb"><h3>🚂 Trains en atelier</h3><span class="xs mut">${L.length} train${L.length > 1 ? 's' : ''}</span></div><div class="xs mut" style="margin:2px 0 6px">Classés par marge sur l’échéance. Touche un train pour le suivre.</div>` +
    (L.map(({j, st, rk}) => { const done = (j.tl || []).filter(r => OPN[r.op] && r.op !== 'lib').length, tot = done + j.ops.length;
      return `<div class="trow" data-a="${j.lots ? 'kitv' : 'train'}" data-id="${j.lots ? j.wo : j.id}"><i style="background:${ucol(j)}"></i><div class="tc"><b>${jcode(j)}</b><span class="xs mut">${PROGS[j.prog].name}</span></div><div class="ts"><span style="color:${st.c}">${st.ic} ${st.t}</span><span class="xs mut">étape ${Math.min(tot, done + 1)}/${tot}${st.s != null ? ` · depuis ${Math.max(0, Math.round(S.day - st.s))} j` : ''}</span></div><b class="${!rk ? 'mut' : (rk.margin < 0 ? 'badc' : (rk.margin < 15 ? 'wc' : 'okc'))}">${!rk ? 'stock' : (rk.margin >= 0 ? '+' : '−') + Math.abs(Math.round(rk.margin)) + ' j'}</b></div>`; }).join('') || '<div class="card sm mut">Aucun train dans l’atelier pour l’instant.</div>') +
    '<div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>');
}
function trainActions(j) {   // actions possibles sur un train bloqué ou en retard
  const A = [], o = jOrder(j), sz = PROGS[j.prog].size, m = S.machines.find(x => x.q.includes(j.id) || x.job === j.id);
  const part = j.kind === 'part', rk = jRisk(j), late = rk && rk.margin < 15;
  if (j.state === 'wait' && j.waitKind === 'piece') {
    const rem = Math.max(0, j.waitUntil - S.day);
    if (rem > 6 && !j.expr) A.push({id: 'expr', who: 'arnaud', t: 'Commande express de la pièce', s: `Arnaud relance le fournisseur : pièce sous 5 j au lieu de ${Math.ceil(rem)} j.`, cost: Math.round(2 + rem * .25 * sz)});
  }
  if (o && !j.urgent) A.push({id: 'urg', who: chief(), t: part ? 'Passer le train en urgence' : 'Passer en urgence', s: `${part ? 'Tous ses lots passent' : 'Il passe'} devant les autres dans chaque file, et ses attentes de lancement sont divisées par deux.`, cost: Math.round(2 + 3 * sz)});
  if (o && (S.stock[j.prog] || 0) > 0) A.push({id: 'exch', who: 'arnaud', t: 'Échange standard', s: `Le client reçoit tout de suite un rotable du stock (${S.stock[j.prog]} dispo, marge −10 %, livraison à l’heure). ${part ? 'Tous les lots de ce train' : 'Ce train'} rejoindront le stock après révision.`, cost: 0, hot: late});
  else if (o && (late || (j.state === 'wait' && j.waitKind === 'piece'))) A.push({id: 'none', who: 'arnaud', t: 'Échange standard impossible', s: `Aucun rotable ${PROGS[j.prog].name} en stock (Menu ▸ Stocks pour en acheter).`, cost: 0, off: true});
  if (j.state === 'wait' && j.waitKind === 'adm') { const rem = Math.max(0, j.waitUntil - S.day); if (rem > 3 && !j.fastL) A.push({id: 'lanc', who: 'vincent', t: 'Lancement prioritaire', s: `Le dossier passe en priorité : ${Math.ceil(rem)} j → ${Math.ceil(rem * .25)} j.`, cost: Math.round(1 + rem * .2)}); }
  if (j.state === 'queue' && !j.prio && m && m.q.indexOf(j.id) > 0) A.push({id: 'prio', who: chief(), t: 'Passer en tête de file', s: `Gratuit, mais ${part ? 'les' : 'les'} ${m.q.indexOf(j.id)} ${part ? 'lot(s)' : 'train(s)'} devant attendront plus longtemps.`, cost: 0});
  if (j.state === 'decide') A.push({id: 'dec', who: 'pascal', t: 'Décider maintenant', s: 'Le contrôle CND attend ta décision.', cost: 0});
  if (j.missing) A.push({id: 'build', who: chief(), t: `Construire : ${MT[OP2MT[j.missing]].short}`, s: 'Aucun poste disponible pour l’opération suivante.', cost: 0});
  if (j.waitLift) A.push({id: 'lift', who: chief(), t: S.mode === 'realiste' ? 'Acheter un chariot à lots' : 'Acheter un chariot élévateur', s: S.mode === 'realiste' ? 'Des lots attendent qu’un chariot se libère.' : 'Le train attend qu’un chariot se libère.', cost: liftCost()});
  if (m && S.day < (m.down || 0)) A.push({id: 'repair', who: chief(), t: `Réparation express · ${MT[m.t].short}`, s: `Le poste est en panne encore ${Math.ceil(m.down - S.day)} j.`, cost: Math.round(MT[m.t].cost * .4)});
  if (late) A.sort((a, b) => (b.hot ? 1 : 0) - (a.hot ? 1 : 0));
  return A;
}
function diagFor(kind, op) {   // situation isolée ou problème récurrent ? (10 derniers trains livrés)
  const H = S.history.filter(h => !h.tuto).slice(0, 10); if (H.length < 3) return null;
  let n = 0, tot = 0;
  for (const h of H) { let v = 0; for (const r of h.tl) { if (kind === 'piece' && (r.op === 'piece')) v += r.e - r.r; else if (kind === 'adm' && r.op === 'adm') v += r.e - r.r; else if (kind === 'queue' && r.op === op) v += Math.max(0, r.s - r.q); else if (kind === 'lift' && OPN[r.op]) v += Math.max(0, r.a - r.r); } if (v > (kind === 'adm' ? 40 : 5)) n++; tot += v; }
  return {lvl: n / H.length >= .5 ? 'rec' : (n / H.length >= .25 ? 'risk' : 'iso'), n, N: H.length, avg: tot / H.length};
}
function diagHtml(kind, op) {
  const d = diagFor(kind, op); if (!d) return `<div class="diag iso"><b>Mickael</b> · Pas encore assez de trains livrés pour savoir si c’est récurrent. Traite ce cas, puis surveille les rapports.</div>`;
  const alv = S.alv || 1, tag = {rec: '🔴 Problème récurrent', risk: '🟠 À surveiller', iso: '🟢 Situation isolée'}[d.lvl];
  let t = '', btn = '';
  if (kind === 'piece') { t = `${d.n} des ${d.N} derniers trains ont attendu une pièce (moy. ${Math.round(d.avg)} j par train).`; if (d.lvl !== 'iso') { t += alv >= 3 ? ' Remède durable : l’arbre Approvisionnement d’Arnaud raccourcit les délais.' : ' Remède durable : garder des rotables pour les échanges standard.'; btn = alv >= 3 ? '<button class="btn alt" data-a="gomenu">Voir l’arbre</button>' : '<button class="btn alt" data-a="stock">Stock de rotables</button>'; } }
  else if (kind === 'adm') { t = `Les attentes de lancement touchent tous les trains : ${Math.round(d.avg)} j par train en moyenne. C’est structurel : améliore les postes${alv >= 3 ? ', puis l’arbre Méthodes' : ' (l’arbre Méthodes arrive au niveau 3)'}.`; btn = alv >= 3 ? '<button class="btn alt" data-a="gomenu">Voir l’arbre</button>' : ''; d.lvl = 'rec'; }
  else if (kind === 'queue') { const tt = OP2MT[op]; t = `Le poste ${MT[tt] ? MT[tt].short : ''} a fait attendre ${d.n} des ${d.N} derniers trains (moy. ${Math.round(d.avg)} j).`; if (d.lvl !== 'iso') { t += ' C’est un goulot : améliore-le ou ajoute un 2ᵉ poste.'; btn = `<button class="btn alt" data-a="pfocus" data-id="${tt}">Ouvrir le plan</button>`; } }
  else if (kind === 'lift') { t = `${d.n} des ${d.N} derniers trains ont attendu un chariot (moy. ${Math.round(d.avg)} j).`; if (d.lvl !== 'iso') { t += ' Ajoute un chariot, ou rapproche les postes (calque spaghetti du plan).'; btn = '<button class="btn alt" data-a="pfocus" data-id="">Ouvrir le plan</button>'; } }
  return `<div class="diag ${d.lvl}"><b>Mickael · ${tag}</b><div style="margin-top:3px">${t}${d.lvl === 'iso' ? ' L’action ponctuelle suffit.' : ''}</div>${btn ? `<div class="btns" style="margin-top:6px">${btn}</div>` : ''}</div>`;
}
const woJobs = j => (j.kind === 'part' ? S.jobs.filter(x => x.kind === 'part' && x.wo === j.wo && x.state !== 'gone') : [j]);
function locNav() { return locList.length > 1 ? `<button class="btn alt" data-a="locnext">Suivant ›</button>` : ''; }
function openLot(id) {   // fiche d'un lot (mode Réaliste) : où il en est, ce qu'il retarde, et comment le débloquer
  const p = J(id); if (!p || p.kind !== 'part') return; followId = p.id;
  const L = lotOf(p), st = jstat(p), o = jOrder(p), k = S.kits && S.kits[p.wo], v = lotsTrains().find(x => x.wo === p.wo), rk = v ? jRisk(v) : null;
  const eta = p.state === 'kit' ? 0 : jEta(Object.assign({}, p, {ops: p.ops.filter(x => x !== 'rem')}));
  const others = S.jobs.filter(x => x.kind === 'part' && x.wo === p.wo && x.state !== 'kit' && x.id !== p.id).map(x => jEta(Object.assign({}, x, {ops: x.ops.filter(q => q !== 'rem')})));
  const crit = eta > 0 && others.every(e => e <= eta), A = trainActions(p);
  openSheet('lot', `<div class="row sb"><div class="row" style="gap:8px"><i style="width:8px;height:30px;border-radius:4px;background:${LOTC[L.k]}"></i><div><h3>${L.n} · ${jcode(p).split('·').slice(0, 2).join('·')}</h3><div class="xs mut">${p.client ? CLIENTS[p.client].name : 'Stock d’échange'} · ${PROGS[p.prog].name}${p.urgent ? ' · <b class="badc">urgent</b>' : ''}</div></div></div><span class="tag" style="background:${st.c}33;color:${st.c}">${st.ic} ${st.t}</span></div>
    <div class="kv" style="margin-top:10px"><span>Au kitting</span><b>${p.state === 'kit' ? '✓ arrivé' : 'dans ≈ ' + Math.round(eta) + ' j'}</b><span>Kit du train</span><b>${k ? k.got.length : 0}/${LOTS.length} lots</b>${rk ? `<span>Marge du train</span><b class="${rk.margin < 0 ? 'badc' : (rk.margin < 15 ? 'wc' : 'okc')}">${rk.margin >= 0 ? '+' : '−'}${Math.abs(Math.round(rk.margin))} j</b>` : ''}</div>
    ${crit ? '<div class="xs" style="margin-top:6px;color:var(--warn)">⚠ C’est le lot le plus long : le remontage du train l’attendra.</div>' : ''}
    ${A.length ? `<div class="grp" style="margin-top:10px">Que faire ?</div><div class="acts">${A.map(a => `<div class="act">${AVATAR(15, a.who)}<div class="ad"><b>${a.t}</b><div>${a.s}</div></div>${a.off ? '' : `<button class="btn" data-a="tact" data-id="${p.id}" data-c="${a.id}" ${a.cost ? `data-cost="${a.cost}"` : ''}>${a.cost ? fmt(a.cost) : 'OK'}</button>`}</div>`).join('')}</div>` : ''}
    <div class="btns"><button class="btn alt" data-a="kitv" data-id="${p.wo}">🧩 Tous les lots</button>${locNav()}</div>`);
  liveUpdate($('sheet'));
}
function openTrain(id) {   // fiche d'un train : où il en est, prévision, actions et diagnostic
  const j = J(id); if (!j) return; const st = jstat(j), rk = jRisk(j), o = jOrder(j);
  followId = j.id;   // la vue suit le train dès qu'on le sélectionne
  const done = (j.tl || []).filter(r => OPN[r.op]).map(r => r.op), sum = {adm: 0, queue: 0, lift: 0, piece: 0};
  for (const r of j.tl || []) { if (r.op === 'adm') sum.adm += r.e - r.r; else if (r.op === 'piece' || r.op === 'decision') sum.piece += r.e - r.r; else if (OPN[r.op]) { sum.lift += Math.max(0, r.q - r.r); sum.queue += Math.max(0, r.s - r.q); } }
  const kind = st.k === 'piece' ? 'piece' : (st.k === 'adm' ? 'adm' : (st.k === 'queue' ? 'queue' : (st.k === 'lift' ? 'lift' : Object.entries(sum).sort((a, b) => b[1] - a[1])[0][0])));
  const steps = done.map(op => `<span class="st ok">✓ ${OPN[op]}</span>`).join('') + j.ops.map((op, i) => `<span class="st ${i === 0 ? 'cur' : ''}">${i === 0 ? '● ' : ''}${OPN[op] || op}</span>`).join('');
  const A = trainActions(j);
  openSheet('train', `<div class="row sb"><div class="row" style="gap:8px"><i style="width:8px;height:30px;border-radius:4px;background:${ucol(j)}"></i><div><h3>${jcode(j)}</h3><div class="xs mut">${j.client ? CLIENTS[j.client].name : 'Stock d’échange'} · ${PROGS[j.prog].name}${o && o.pos ? ` · train ${o.pos}` : ''}</div></div></div><span class="tag" style="background:${st.c}33;color:${st.c}">${st.ic} ${st.t}</span></div>
    ${rk ? `<div class="kv" style="margin-top:10px"><span>Entré à l’atelier</span><b>il y a ${Math.round(S.day - j.created)} j</b><span>Livraison prévue</span><b>dans ≈ ${Math.round(rk.eta)} j</b><span>Échéance client</span><b>dans ${Math.round(rk.due - S.day)} j</b><span>Marge</span><b class="${rk.margin < 0 ? 'badc' : (rk.margin < 15 ? 'wc' : 'okc')}">${rk.margin >= 0 ? '+' : '−'}${Math.abs(Math.round(rk.margin))} j${rk.margin < 0 ? ' · risque de retard' : ''}</b></div>` : '<div class="xs mut" style="margin-top:8px">Train d’échange : il rejoindra le stock de rotables.</div>'}
    ${A.length ? `<div class="grp" style="margin-top:10px">Que faire ?</div><div class="acts">${A.map(a => `<div class="act">${AVATAR(15, a.who)}<div class="ad"><b>${a.t}</b><div>${a.s}</div></div>${a.off ? '' : `<button class="btn" data-a="tact" data-id="${j.id}" data-c="${a.id}" ${a.cost ? `data-cost="${a.cost}"` : ''}>${a.cost ? fmt(a.cost) : 'OK'}</button>`}</div>`).join('')}</div>` : ''}
    ${diagHtml(kind, j.ops[0])}
    <div class="grp" style="margin-top:10px">Parcours</div><div class="steps2">${steps}</div>
    <div class="btns"><button class="btn" data-a="tfollow" data-id="${j.id}">🎥 Suivre ce train</button>${locNav()}</div>`);
  liveUpdate($('sheet'));
}
const VERSION = '3.5', VER_KEY = 'gearline-mro-ver', OLD_KEYS = ['gearline-mro-v3a', 'gearline-mro-v3', 'gearline-mro-v2'];
function checkVersion() {   // première ouverture d'une nouvelle version : on explique ce qui change
  let seen = null, old = false; try { seen = localStorage.getItem(VER_KEY); old = OLD_KEYS.some(k => localStorage.getItem(k)); localStorage.setItem(VER_KEY, VERSION); } catch (e) {}
  if (seen === VERSION) return;
  if (old || seen) openNews(old);
  if (old) try { for (const k of OLD_KEYS) localStorage.removeItem(k); } catch (e) {}
}
function openNews(fromOld) {
  const L = [['📍', 'Retrouver un train', 'Contrats ▸ En cours liste les trains de l’atelier, les plus en retard d’abord. « 📍 Voir » centre la caméra dessus (ou sur son lot le plus en retard en Réaliste) et ouvre sa fiche pour agir : tête de file, urgence, échange standard. « Suivant » passe au train d’après. En Réaliste, toucher un lot sur la carte ouvre aussi sa fiche.'],
    ['🔁', 'Échange direct', 'Une commande isolée ou urgente peut être servie tout de suite par un rotable du stock (+20 % si urgente). Le train du client est révisé ensuite et rejoint le stock.'],
    ['🐢', 'Menus plus calmes', 'Quand un menu ou une fiche est ouvert, le jeu passe en ×1 ; ta vitesse revient à la fermeture.'],
    ['🧾', 'Nouvel agrément, nouveaux clients', 'Dès qu’un programme est agréé, un client te propose un contrat dessus.'],
    ['🌱', 'Le départ d’Andréas se prépare', 'Une jauge (Menu ▸ Progression) compte les mois sereins. La scène met le jeu en pause… en musique.'],
    ['🎓', 'Tutoriel du chromage', 'Tu installes toi-même la ligne de chromage : choisir le poste, le placer en zone chimique, valider.'],
    ['🧩', 'Mode Réaliste (bêta)', 'Au démontage, le train devient 5 lots (tige, caisson, axes, supports, pièces simples), chacun avec son parcours, puis ils se retrouvent au kitting avec un kit de composants du magasin. Choix dans Menu ▸ Mode de jeu : chaque mode a sa propre sauvegarde.'],
    ['⏩', 'Nouvelles vitesses', '×1 = vitesse réelle des chariots (pour observer), puis ×4, ×8 (l’ancien ×1) et ×16. Ton ancien ×4 devient ×16.'],
    ['🎓', 'Démarrage plus doux', 'Le tutoriel suit le train à la caméra (camion, chariot, contrôle). Ensuite, des chapitres courts arrivent au bon moment : les allées, l’encours, la charge.'],
    ['🚂', 'Encours conseillé', 'La pastille 🚂 indique combien de trains ton atelier peut porter sereinement, en vert, orange ou rouge. Touche-la pour comprendre et agir.'],
    ['📊', 'Rapports plus justes', 'Nouvelle catégorie « attente chariot », et en Réaliste l’analyse spaghetti du vrai trajet de chaque lot.'],
    ['🥂', 'Et après Andréas…', 'Son départ a désormais sa petite scène. Une surprise attend aussi les curieux en mode Réaliste.'],
    ['🤝', 'Contrats clients', 'Les compagnies signent des contrats qui lancent leurs commandes toutes seules, plus quelques commandes ponctuelles. Fini le clic à répétition : tu choisis tes engagements selon la charge de l’atelier.'],
    ['⭐', 'Étoiles, séries et satisfaction', 'Chaque train livré est noté sur 3 étoiles (délai, coût, qualité). Les livraisons à l’heure d’affilée augmentent tes gains. Chaque client a sa jauge de satisfaction.'],
    ['⏱', 'Le TAT au cœur du jeu', 'Un train reste d’abord près de 200 jours chez nous, surtout à attendre. À toi de descendre vers 45 jours. Les paliers suivent ta performance… et Andréas observe.'],
    ['📈', 'Progression', 'Niveaux d’atelier, objectifs du mois de Mickael, arbre d’améliorations (Méthodes, Outillages, Approvisionnement).'],
    ['🚂', 'Suivi des trains', 'Chaque train a son étiquette. Touche-le : la caméra le suit, tu vois où il en est et quoi faire s’il bloque, avec le diagnostic de Mickael.'],
    ['📐', 'Mode plan', 'Construire se fait sur un plan d’atelier : tout est provisoire jusqu’à « Valider », avec cotes, calques et propriétés des postes.'],
    ['📱', 'Interface', 'Thème foncé, vitesse en bas à droite sous le pouce, offres et alertes affichées seulement quand elles comptent.']];
  openSheet('news', `<div style="text-align:center"><div style="font-size:28px">🛬</div><h3>${fromOld ? 'Nouvelle version de GearLine MRO' : 'Quoi de neuf ?'}</h3><div class="xs mut">Version ${VERSION}</div></div>
    ${fromOld ? '<div class="card" style="margin-top:10px;border-color:#f3b23f"><b class="sm">Ta partie repart de zéro</b><div class="xs mut" style="margin-top:3px">Le jeu a beaucoup changé (temps, contrats, progression) : l’ancienne sauvegarde n’est pas compatible. Le tutoriel te présente les nouveautés en quelques minutes.</div></div>' : ''}
    ${L.map(([i, t, d]) => `<div class="row" style="gap:10px;align-items:flex-start;margin-top:10px"><div style="font-size:20px;width:26px;text-align:center">${i}</div><div><b class="sm">${t}</b><div class="xs mut" style="margin-top:2px;line-height:1.4">${d}</div></div></div>`).join('')}
    <div class="card" style="margin-top:12px;background:var(--card2)"><b class="sm">Conseil de rythme</b><div class="xs mut" style="margin-top:3px">En ×1, les chariots roulent à vitesse réelle (1 jour = 24 s) : idéal pour observer. En ×8, 1 jour = 3 s ; en ×16, les mois défilent pour attendre les livraisons.</div></div>
    <div class="btns"><button class="btn" data-a="closesheet">C’est parti !</button></div>`);
}
function sendFeedback() {   // résumé de partie à coller dans un message, avec les remarques du testeur
  const a = tatAvg(), txt = `GearLine MRO · retour de test\nVersion ${VERSION} · jour ${Math.floor(S.day) + 1} · atelier niv. ${S.alv || 1}\nTAT moyen : ${a == null ? '–' : Math.round(a) + ' j'} (palier ${PALIERS[S.pal || 0].k}) · livrés ${S.stats.delivered} dont ${S.stats.late} en retard\nContrats actifs : ${S.contracts.filter(c => c.status === 'actif').length} · trésorerie ${fmt(S.money)} · arbre M${tr('met')} O${tr('out')} A${tr('app')}\nAppareil : ${innerWidth}×${innerHeight} · ${/iPhone|iPad/.test(navigator.userAgent) ? 'iOS' : (/Android/.test(navigator.userAgent) ? 'Android' : 'autre')}\n\nMes remarques :\n`;
  if (navigator.share) { navigator.share({title: 'Retour GearLine MRO', text: txt}).catch(() => {}); return; }
  try { navigator.clipboard.writeText(txt); toast('✉️ Résumé copié : colle-le dans un message avec tes remarques', 'good'); } catch (e) { openInfo('Ton retour', `<textarea style="width:100%;height:160px">${txt}</textarea>`); }
}
function openTat() {   // détail du TAT moyen et des paliers
  const a = tatAvg(), pal = S.pal || 0;
  openSheet('tat', `<div class="row sb"><h3>TAT moyen</h3><b style="font-size:20px">${a == null ? '–' : Math.round(a) + ' j'}</b></div>${ribbonHtml(true)}
    <div class="card">${PALIERS.map((p, i) => `<div class="li"><span>${i <= pal && a != null ? '✅' : (i <= (S.palBest || 0) ? '☑️' : '⬜')} ${palName(i)}${i <= (S.palBest || 0) && i > pal ? ' <span class="xs mut">(déjà atteint)</span>' : ''}</span><b>${i === 3 && (S.palBest || 0) < 2 ? '?' : (i ? '≤ ' : '') + p.v + ' j'}</b></div>`).join('')}</div>
    <div class="xs mut" style="margin-bottom:8px">Le palier suit ta performance : il peut redescendre. Les déblocages déjà obtenus restent acquis.</div>
    <div class="card" style="background:var(--card2)"><div class="row" style="gap:10px">${AVATAR(20, chief())}<div class="sm"><i>« ${S.retired ? (pal >= 2 ? 'Le post-it est toujours sur son bureau. On le garde, il porte bonheur.' : 'Andréas nous a laissé un atelier sous les quarante-cinq jours. À nous de le tenir.') : pal >= 3 ? 'Quarante-cinq jours… Tiens-les, et je pourrai enfin partir tranquille.' : (pal >= 2 ? 'Tu as vu le post-it sur mon bureau ? Il attend quelqu’un.' : (pal >= 1 ? 'On avance. Les attentes entre les postes, c’est là que tout se joue.' : 'Un train passe encore beaucoup de temps à attendre chez nous. Les rapports de Mickael t’aideront.'))} »</i></div></div></div>
    <div class="xs mut">Moyenne glissante sur 3 mois des trains livrés aux clients (${tatCount()} train${tatCount() > 1 ? 's' : ''}).</div>
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`);
}
function onDeliver(j) {
  if (!j || !j.hist) return; const h = S.history.find(x => x.id === j.hist); if (!h) return;
  toast(`📦 Train livré · ${h.client ? CLIENTS[h.client].name : ''} · ${'★'.repeat(h.ns || 0)}${'☆'.repeat(3 - (h.ns || 0))} · ${h.pay >= 0 ? "+" : ""}${fmt(h.pay)}${h.late ? ' (retard)' : ''}${h.streak > 1 && (S.alv || 1) >= 2 ? ` · 🔥${h.streak}` : ''}`, h.late ? 'badt' : 'good', h.id);
  const mode = (S.opts || {}).pause || 'auto', n = S.history.length;
  if (S.event || S.report || S.retirePending) return;
  if (mode === 'always' || (mode === 'auto' && (n <= 5 || h.type === 'aog' || h.ns === 3))) { S.prevSpeed = S.speed || S.prevSpeed || 1; setSpeed(0); openDeliver(h.id); }
}
function openJournal() {
  S.unread = 0;
  openSheet('journal', `<div class="row sb"><h3>Journal de l’atelier</h3><span class="xs mut">${S.log.length} notifications</span></div>
    <div class="journal">${S.log.map(e => `<div class="je ${e.k}"><span class="xs mut">J${Math.floor(e.d) + 1}</span><span class="sm">${e.t}</span>${e.ref ? (e.ref === 'store' ? `<button class="btn alt" data-a="store">Magasin</button>` : `<button class="btn alt" data-a="report" data-id="${e.ref}">Rapport</button>`) : ''}</div>`).join('') || '<div class="sm mut">Rien pour l’instant.</div>'}</div>
    <div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`);
}
function openMachine(id) { openSheet('machine:' + id, machineHtml(id)); sheetSig = ''; liveUpdate($('sheet')); const m = M(id); if (m) zoomToMachine(m); }
function openDecFocus(jid) {   // ouvre la décision CND et montre le poste où le défaut a été trouvé
  const j = J(jid); if (!j) return; if (tab !== 'usine') setTab('usine'); openDecision(jid); const m = M(j.lastMid) || S.machines.find(x => x.t === 'cnd'); if (m) zoomToMachine(m);
}
function openDecision(jid) {
  const j = J(jid); if (!j) return;
  const p = PROGS[j.prog], cost = 3 + p.size * 5, wait = partLead() / (j.tutoJob ? 6 : (j.fast ? 3 : 1)), can = (S.stock[j.prog] || 0) > 0 && j.oid;
  openSheet('decision', `<div class="row sb"><h3>Résultat du contrôle CND</h3><span class="tag t-aog">Décision</span></div>
    <div class="sm mut" style="margin-top:3px">${j.client ? CLIENTS[j.client].name + ' · ' : ''}${p.name}</div>
    <div class="row" style="gap:10px;margin-top:8px">${AVATAR(22, 'pascal')}<div class="sm"><b>Pascal</b>, contrôleur CND · « J’ai trouvé des défauts au ressuage, regarde le rapport. »</div></div>
    <ul class="chk">${j.disc.map(x => `<li><span>${x.startsWith('Fissure') ? '🔴' : '🟠'} ${x}</span></li>`).join('')}</ul>
    <div class="sm" style="margin-top:6px">La contrefiche fissurée doit être remplacée. Les autres défauts ajoutent des opérations à la gamme.</div>
    <div class="card" style="margin-top:10px"><b>Commander une pièce neuve</b><div class="xs mut">${fmt(cost)} · le train attend ${Math.ceil(wait)} jours la pièce</div><div class="btns"><button class="btn" data-a="decide" data-id="${jid}" data-c="new">Commander la pièce</button></div></div>
    <div class="card"><b>Échange standard</b><div class="xs mut">Le client reçoit tout de suite un train du stock (marge −10 %, satisfaction +2). Ce train-ci rejoindra le stock après révision. Stock : ${S.stock[j.prog] || 0}.</div><div class="btns"><button class="btn alt" data-a="decide" data-id="${jid}" data-c="exch" ${can ? '' : 'disabled'}>Faire un échange standard</button></div></div>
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
// ---------- Mode construction : voir le mode plan (d_plan) ----------
function findSpot(t, cx, cy) {   // emplacement valide le plus proche du centre de la vue
  for (let rad = 0; rad < 40; rad++) for (let dx = -rad; dx <= rad; dx++) for (let dy = -rad; dy <= rad; dy++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
    for (const r of [0, 1]) if (canPlace(t, cx + dx, cy + dy, r).ok) return {x: cx + dx, y: cy + dy, r};
  }
  return {x: cx - 1, y: cy - 1, r: 0};
}
const vib = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
const ACT = {
  ...PACT,
  tab: id => { if (build.on) exitBuild(); setTab(id); snd('click'); },
  build: () => { build.on ? exitBuild() : enterBuild(); snd('click'); },
  exitbuild: () => exitBuild(),
  trains: () => openTrains(),
  locate: id => locate(id),
  locnext: () => locNext(),
  tlall: () => { trainsAllOpen = !trainsAllOpen; panelSig = ''; },
  train: id => openTrain(+id),
  tfollow: id => { followId = +id; closeSheet(); if (icam.z < .9) icam.z = 1; },
  finfo: () => { const j = followId != null ? J(followId) : null; if (!j) return; if (j.kind === 'part') openLot(j.id); else openTrain(j.id); },
  fstop: () => { followId = null; locList = []; },
  pfocus: t => { closeSheet(); enterBuild(); const d = t && plan && plan.ms.find(x => x.t === t); if (d) { planSel = d.id; focusDraft(d); } else PLAN.layers.spag = true; planSig = ''; planRefresh(); return 'keep'; },
  tact: (id, el) => { const j = J(+id); if (!j) return; const c = el.dataset.c, cost = +(el.dataset.cost || 0); if (cost && S.money < cost) return;
    const m = S.machines.find(x => x.q.includes(j.id) || x.job === j.id);
    if (c === 'expr') { S.money -= cost; j.expr = true; j.waitUntil = Math.min(j.waitUntil, S.day + 5); toast(`📦 Arnaud : « Pièce en express, arrivée sous 5 jours. »`, 'good'); }
    else if (c === 'exch') { const o = jOrder(j); if (!o || !(S.stock[j.prog] > 0)) return; S.stock[j.prog]--; deliverExchange(o);
      for (const x of woJobs(j)) { x.toStock = true; x.oid = null; x.client = null; } const k = j.wo != null && S.kits && S.kits[j.wo]; if (k) { k.base.toStock = true; k.base.oid = null; k.base.client = null; }
      toast('🔁 Échange standard : le client est servi, ce train rejoindra le stock', 'good'); snd('cash'); }
    else if (c === 'urg') { S.money -= cost; for (const x of woJobs(j)) x.urgent = true; const k = j.wo != null && S.kits && S.kits[j.wo]; if (k) k.base.urgent = true;
      for (const mm of S.machines) mm.q.sort((x, y) => prio(J(y)) - prio(J(x))); toast(`🚨 ${jcode(j).split('·').slice(0, 2).join('·')} passe en urgence`, 'good'); }
    else if (c === 'lanc') { S.money -= cost; j.fastL = true; j.waitUntil = S.day + Math.max(0, j.waitUntil - S.day) * .25; toast('📋 Vincent : « Dossier traité en priorité. »', 'good'); }
    else if (c === 'prio') { j.prio = 2; if (m) m.q.sort((x, y) => prio(J(y)) - prio(J(x))); toast('⏫ Train passé en tête de file'); }
    else if (c === 'dec') { openDecision(j.id); return; }
    else if (c === 'build') { const t = OP2MT[j.missing]; closeSheet(); enterBuild(); if (S.tuto.done) planAdd(t); return 'keep'; }
    else if (c === 'lift') { ACT.buylift(); }
    else if (c === 'repair' && m) { S.money -= cost; m.down = S.day + 3; m.slow = 0; toast(`🔧 ${MT[m.t].name} : réparation express, reprise sous 3 jours`, 'good'); }
    snd('click'); if (j.kind === 'part') openLot(j.id); else openTrain(j.id); },
  closepanel: () => setTab('usine'),
  closesheet: () => { if (sheetKind === 'train' || sheetKind === 'lot') followId = null; closeSheet(); selected = null; },
  speed: id => { setSpeed(+id); snd('click'); emit('speed', +id); if (!S.tuto.done && S.tuto.step >= 3) tdHold = performance.now() + 20000; },
  notif: id => { S.opts.notif = id; panelSig = ''; snd('click'); },
  charge: () => { chargeOpen = null; openCharge(); },
  spag: id => { const h = S.history.find(x => x.id === +id); if (!h) return 'keep'; closeSheet(); if (tab !== 'usine') setTab('usine'); enterBuild(); spagV = {hid: h.id, only: null, lod: PLAN.lod}; PLAN.lod = 'moy'; document.body.classList.add('spagview'); spagFit(h); spagUI(); planSig = ''; planRefresh(); return 'keep'; },
  spagonly: k => { if (!spagV) return 'keep'; spagV.only = spagV.only === k ? null : k; spagUI(); return 'keep'; },
  spagback: () => { const hid = spagV && spagV.hid; if (spagV) PLAN.lod = spagV.lod || 'auto'; spagV = null; document.body.classList.remove('spagview'); spagUI(); exitBuild(); if (hid != null) setTimeout(() => openReportH(hid), 60); return 'keep'; },
  kitv: wo => { openKit(+wo); return 'keep'; },
  lotview: id => { const p = J(+id); if (!p) return 'keep'; if (tab !== 'usine') setTab('usine'); if (icam.z < 1.2) icam.z = 1.4; openLot(p.id); locAt = performance.now(); return 'keep'; },
  store: () => { openStore(); return 'keep'; },
  sord: k => { const st = storeS(), c = famCost(k, st.qty); if (S.money < c) return 'keep'; storeOrder(k, st.qty, false); snd('cash'); openStore(); return 'keep'; },
  sordx: k => { const st = storeS(), c = famCost(k, st.qty, true); if (S.money < c) return 'keep'; storeOrder(k, st.qty, true); snd('cash'); openStore(); return 'keep'; },
  sauto: () => { const st = storeS(); st.auto = !st.auto; openStore(); return 'keep'; },
  setmode: m => {   // chaque mode a sa sauvegarde : on range la partie en cours et on reprend (ou commence) celle de l'autre mode
    if (S.mode === m || !['arcade', 'realiste'].includes(m)) return 'keep';
    const keep = {opts: S.opts, sound: S.sound}; save();
    const had = load(m); if (!had) { S = newState(m); S.opts = keep.opts; S.sound = keep.sound; }
    applyTheme(); setSpeed(0); save(); setTab('usine'); closeSheet(); centerCam(); renderTuto(); panelSig = ''; progSig = '';
    toast(had ? `↩ Partie ${m === 'realiste' ? 'Réaliste' : 'Arcade'} reprise (jour ${Math.floor(S.day) + 1})` : (m === 'realiste' ? '🧩 Nouvelle partie Réaliste : le train est démonté en 5 lots, puis remonté avec un kit de composants' : '🚂 Nouvelle partie Arcade : le train circule entier'), 'good'); return 'keep'; },
  ctog: t => { if (chargeOpen.has(t)) chargeOpen.delete(t); else chargeOpen.add(t); snd('click'); openCharge(true); return 'keep'; },
  mview: id => { const m = M(+id); if (!m) return 'keep'; closeSheet(); if (tab !== 'usine') setTab('usine'); selected = m.id; openMachine(m.id); snd('click'); return 'keep'; },
  cup: id => { const m = M(+id); if (!m) return 'keep'; const c = upCost(m); if (m.lvl >= 3 || S.money < c) return 'keep'; S.money -= c; m.lvl++; snd('place'); toast(`⬆ ${MT[m.t].short} passé niveau ${m.lvl}`); openCharge(true); return 'keep'; },
  cadd: t => { if (!MT[t]) return 'keep'; closeSheet(); if (tab !== 'usine') setTab('usine'); enterBuild(); if (S.tuto.done) planAdd(t); return 'keep'; },
  sign: id => { signContract(+id); panelSig = ''; },
  exchoff: id => { exchangeOffer(+id); panelSig = ''; },
  decline: id => { declineContract(+id); panelSig = ''; },
  node: id => { buyNode(id); panelSig = ''; },
  tat: () => openTat(),
  gomenu: () => setTab('menu'),
  report: id => openReportH(id),
  ctab: id => { ctab = id; panelSig = ''; },
  journal: () => openJournal(),
  delivok: () => { closeSheet(); if (!S.event && !S.report && !S.retirePending) setSpeed(S.prevSpeed || 1); },
  pausemode: id => { S.opts.pause = id; panelSig = ''; snd('click'); },
  evchoice: id => { resolveEvent(id); closeSheet(); if (!S.report && !S.retirePending) setSpeed(S.prevSpeed || 1); },
  reportok: () => { S.report = null; closeSheet(); if (S.retirePending) openRetire(); else setSpeed(S.prevSpeed || 1); },
  retireok: () => { const back = S.prevSpeed || 1; retire(); closeSheet(); setSpeed(0); fanfare(); outroStart(() => { toast('🥂 Andréas part à la retraite : tu passes Directeur de site !', 'good'); setSpeed(back); }); },
  skipcine: () => { outroEnd(); return 'keep'; },
  events: id => { S.opts.events = id === 'on'; panelSig = ''; snd('click'); },
  opendec: id => { openDecFocus(+id); return 'keep'; },
  decide: (id, el) => { decide(+id, el.dataset.c); if (S.decisions.length) setTimeout(() => openDecFocus(S.decisions[0]), 250); },
  buystock: k => { const c = Math.round(PROGS[k].price * .8); if (S.money < c) return; S.money -= c; S.stock[k] = (S.stock[k] || 0) + 1; snd('cash'); toast(`🔁 Rotable acheté : ${PROGS[k].name} (${S.stock[k]} en stock)`); if (tab === 'contrats') panelSig = ''; else openStock(); },
  audit: k => startAudit(k),
  mrepair: id => { const m = M(+id); if (!m) return; const c = Math.round(MT[m.t].cost * .4); if (S.money < c) return; S.money -= c; m.down = S.day + 3; m.slow = 0; toast(`🔧 ${MT[m.t].name} : réparation express, reprise sous 3 jours`, 'good'); sheetSig = ''; },
  upgrade: id => { const m = M(+id); const c = upCost(m); if (m.lvl >= 3 || S.money < c) return; S.money -= c; m.lvl++; snd('place'); openMachine(m.id); },
  bay: id => { const b = BAYS.find(x => x.id === id); if (S.money < b.cost || S.bays[id].end !== null) return; S.money -= b.cost; S.bays[id].end = S.day + b.days; closeSheet(); snd('place'); toast(`🏗️ Chantier de la travée ${id} lancé (${b.days} jours)`); },
  lock: id => { const m = M(+id); if (!m) return; m.lock = !m.lock; toast(m.lock ? `🔒 ${MT[m.t].name} consigné : il termine sa file puis s’arrête` : `🔓 ${MT[m.t].name} remis en service`); if (sheetKind && sheetKind.startsWith('machine:')) { sheetSig = ''; } },
  move: id => { closeSheet(); enterBuild(); const d = plan && plan.ms.find(x => x.id === +id); if (d) { planSel = d.id; focusDraft(d); planRefresh(); } return 'keep'; },
  gooffers: () => { ctab = 'off'; setTab('contrats'); },
  alerts: () => {   // une seule alerte « décision CND » : on ouvre directement la décision ; sinon une liste d'alertes avec leur action
    if (S.event) { openEvent(); return; } if (S.report) { openReport(); return; }
    const miss = [...new Set(S.jobs.filter(j => j.missing).map(j => j.missing))], liftSat = S.jobs.filter(j => j.waitLift).length >= 3;
    if (S.decisions.length && !miss.length && !liftSat) { openDecFocus(S.decisions[0]); return 'keep'; }
    const rows = [...S.decisions.map(id => { const j = J(id); return j ? `<div class="alr"><span>🔍 Décision CND · <b>${jcode(j)}</b> ${PROGS[j.prog].name}${j.kind === 'part' ? ' · ' + lotOf(j).n.toLowerCase() : ''}</span><button class="btn sm2" data-a="opendec" data-id="${id}">Décider</button></div>` : ''; }),
      ...miss.map(o => S.machines.some(m => m.t === OP2MT[o]) ? `<div class="alr"><span>⛔ « ${MT[OP2MT[o]].name} » inutilisable : consigné ou non desservi par une allée.</span><button class="btn alt sm2" data-a="build">Plan</button></div>` : `<div class="alr"><span>⛔ Aucun poste « ${MT[OP2MT[o]].name} » : construis-en un ${ZNAME[MT[OP2MT[o]].z[0]]}.</span><button class="btn sm2" data-a="build">Construire</button></div>`),
      ...(liftSat ? [`<div class="alr"><span>🚜 Transport saturé : des trains attendent un chariot.</span><button class="btn sm2" data-a="buylift" data-cost="${liftCost()}">Acheter · ${fmt(liftCost())}</button></div>`] : [])];
    openSheet('alerts', `<h3>Alertes</h3>${rows.join('') || '<div class="sm mut" style="margin-top:8px">Aucune alerte.</div>'}<div class="btns"><button class="btn alt" data-a="closesheet">Fermer</button></div>`); liveUpdate($('sheet')); return 'keep';
  },
  sound: (_, el) => { S.sound = el.checked; },
  theme: id => { S.opts.theme = id; S.opts.themeSet = true; applyTheme(); panelSig = ''; renderTuto(); snd('click'); },
  away: id => { S.opts.away = id; panelSig = ''; snd('click'); },
  retuto: () => { S.tuto = {step: 1, done: false}; closeSheet(); setTab('usine'); renderTuto(); },
  autosave: (_, el) => { S.opts.autosave = el.checked; if (el.checked) save(); panelSig = ''; toast(el.checked ? '💾 Sauvegarde automatique activée' : 'Sauvegarde automatique désactivée : sauvegarde à la main avant de quitter'); },
  savenow: () => { save(); panelSig = ''; toast('💾 Partie sauvegardée (remplace la précédente)', 'good'); },
  feedback: () => sendFeedback(),
  news: () => openNews(false),
  reset: () => {   // double appui : l'état est gardé hors du bouton, car le panneau est redessiné après chaque action
    if (Date.now() - resetArmedAt < 4000) { resetArmedAt = 0; try { for (const k of [SAVE_KEY, SAVE_KEY + '-rl', SAVE_KEY + '-last', ...OLD_KEYS]) localStorage.removeItem(k); } catch (e) {} S = newState(); applyTheme(); setSpeed(0); save(); setTab('usine'); closeSheet(); centerCam(); renderTuto(); toast('🗑 Données effacées : nouvelle partie, le jeu est en pause'); }
    else { resetArmedAt = Date.now(); setTimeout(() => { panelSig = ''; }, 4100); }
  },
  tnext: () => tutoNext(),
  stock: () => openStock(),
  load: () => { openWip(); return 'keep'; },
  wip: () => { openWip(); return 'keep'; },
  chargeoff: id => { chargeOpen = null; openCharge(false, +id); return 'keep'; },
  chap: v => { chapAct(v); return 'keep'; },
  help: () => openHelp(),
  tipok: () => { tipShown = sayQ.length ? sayQ.shift() : null; renderTuto(); },
  buylift: () => { if (build.on) setTimeout(() => planRefresh(), 0); const c = liftCost(); if (S.money < c || S.lifts.length >= (S.mode === 'realiste' ? 14 : 10)) return; S.money -= c; const [x, y] = PARK(S.lifts.length); const rl = S.mode === 'realiste'; S.lifts.push({id: S.nid++, type: rl ? 'cart' : 'lift', x, y, st: 'idle', job: null, tgt: null, path: [], dir: 0, idleT: -1e9}); snd('place'); toast(rl ? `🛒 Nouveau chariot à lots (${S.lifts.length} en service)` : `🚜 Nouveau chariot élévateur (${S.lifts.length} en service)`, 'good'); if (build.on) { planSig = ''; planRefresh(); } },
  tskip: () => { const to = S.offers.find(o => o.tuto); if (to) signContract(to.id); S.tuto.done = true; if (!countType('chrome') && canPlace('chrome', 10, 14, 0).ok) { S.machines.push({id: S.nid++, t: 'chrome', x: 10, y: 14, r: 0, lvl: 1, q: [], job: null, prog: 0, need: 0, util: 0, paid: MT.chrome.cost}); toast('🔧 Andréas a installé une ligne de chromage dans la zone chimique', 'good'); } for (const j of S.jobs) j.fast = false; renderTuto(); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  const f = ACT[b.dataset.a]; if (f && f(b.dataset.id, b, e) !== 'keep') { panelSig = ''; renderPanel(); }
});

// =====================================================================
// 7. TUTORIEL (Andréas, chef d'atelier)
// =====================================================================
(function () {   // expressions d'Andréas : neutre et bienveillant au départ, de plus en plus souriant quand le TAT baisse
  const s0 = PORTRAITS.andreas, M0 = 'M-8 18 Q0 25 8 18', B0 = 'M-18 -14 Q-11 -17 -4 -14 M4 -14 Q11 -17 18 -14';
  PORTRAITS.andreas_neutre = s0;
  PORTRAITS.andreas_content = s0.replace(M0, 'M-10 16 Q0 28 10 16');
  PORTRAITS.andreas_radieux = s0.replace(`<path d="${M0}" stroke="#b5584a" stroke-width="2.2" fill="none" stroke-linecap="round"/>`, '<path d="M-12 14 Q0 32 12 14 Z" fill="#7a2e26" stroke="#b5584a" stroke-width="1.6"/><path d="M-10 15 L10 15 L9 18 L-9 18 Z" fill="#fff"/>').split('ry="3.9" fill="#ffffff"').join('ry="2.6" fill="#ffffff"').replace(B0, 'M-18 -16 Q-11 -20 -4 -16 M4 -16 Q11 -20 18 -16');
})();
const AVATAR = (r, who = 'andreas') => { const k = who === 'andreas' && S ? 'andreas_' + andreasMood() : who; return `<svg width="${2 * r}" height="${2 * r}" viewBox="-47 -52.5 94 94" style="flex:none"><defs><clipPath id="pv-${k}"><circle cx="0" cy="-5.5" r="45"/></clipPath></defs><circle cx="0" cy="-5.5" r="46" fill="#e8f0fa" stroke="#1f62b5" stroke-width="2"/><g clip-path="url(#pv-${k})">${PORTRAITS[k] || PORTRAITS[who]}</g></svg>`; };
function applyTheme() { document.body.classList.toggle('dark', (S.opts || {}).theme === 'dark'); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = (S.opts || {}).theme === 'dark' ? '#06122a' : '#f3f6fa'; }
const THEMES = () => `<div class="themes"><button data-a="theme" data-id="light" class="${S.opts.theme !== 'dark' ? 'on' : ''}"><span class="sw" style="background:linear-gradient(90deg,#f3f6fa 60%,#0b2a5c 60%)"></span>Clair</button><button data-a="theme" data-id="dark" class="${S.opts.theme === 'dark' ? 'on' : ''}"><span class="sw" style="background:linear-gradient(90deg,#0d1f42 60%,#7fb0e6 60%)"></span>Foncé</button></div>`;
// menus et fiches ouverts : la simulation ralentit à ×1 (la vitesse choisie revient à la fermeture)
const menuOpen = () => !$('panel').classList.contains('hidden') || !$('sheet').classList.contains('hidden');
const effSpeed = () => (S.speed > .125 && S.tuto.done && menuOpen() ? .125 : S.speed);
function setSpeed(v) { if (v > 0 && outro) return; if (v > 0 && (S.event || S.report || S.retirePending)) { if (S.event) openEvent(); else if (S.report) openReport(); else openRetire(); v = 0; } S.speed = v; document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.id === v)); }
const TUTO = [
  {t: 'Bienvenue ! Je suis Andréas, chef d’atelier. Je t’accompagne pour ta première révision. Aujourd’hui, un train reste près de <b>200 jours</b> chez nous… 45 jours, à mon époque, on en rêvait. Un jour, peut-être. Le jeu est en <b>pause</b> : rien ne bouge tant que tu ne lances pas le temps.', btn: 'Commencer', modes: true},
  {t: 'Aéro Atlantique nous propose un <b>contrat</b> : 6 trains Régional, un tous les 30 jours. Ouvre <b>Contrats</b> et signe-le : ensuite, les commandes arrivent toutes seules.', short: 'Signe le contrat d’<b>Aéro Atlantique</b> (bouton bleu).', wait: 'launch', hl: 'nav-contrats'},
  {t: 'Le temps est encore arrêté. Appuie sur <b>×1</b> en bas à droite pour le lancer : c’est la vitesse réelle des chariots. Regarde le camion arriver, je te montre la suite.', wait: 'speed', hl: 'speed', top: true},
  {t: 'Le camion dépose le train à la réception. Un <b>chariot élévateur</b> vient le chercher et l’emmène au démontage par les allées. Avant chaque poste, le train attend aussi son <b>lancement</b> (dossier, gamme) : pastille « … ». Déplace la vue au doigt, zoome en pinçant.', btn: 'Suivant'},
  {t: 'J’ai mis le jeu en <b>pause</b> pour que tu réfléchisses. Pour la démonstration, j’ai provoqué un cas courant : le contrôle a trouvé une <b>fissure</b> sur la contrefiche, et de la corrosion sous le chrome. Choisis comment remplacer la pièce.', short: 'Jeu en pause. Lis le rapport de <b>Pascal</b> ci-dessous, puis choisis comment remplacer la contrefiche.', wait: 'decided', top: true},
  {t: 'Il faut rechromer la tige, mais l’atelier n’a pas de <b>ligne de chromage</b> ! Touche <b>Construire</b>, en bas à gauche : on va l’installer ensemble. Le jeu reste en pause pendant que tu construis.', short: 'Voici le <b>mode plan</b>. La ligne de chromage est posée dans la <b style="color:#d64545">zone chimique</b> : appui long pour la déplacer si tu veux, puis touche <b>Valider</b> en haut.', wait: 'built', hl: 'nav-build', top: true},
  {t: 'Parfait. Relance le temps, cette fois en <b>×8</b> : le train va finir sa révision (chromage, dégazage, usinage, finition, remontage, essais). Dès que tu veux réfléchir, appuie sur <b>❚❚</b> en bas à droite : tout s’arrête, mais tu peux consulter et construire.', wait: 'deliver', hl: 'speed', top: true},
  {t: 'Premier train libéré avec sa <b>Form 1</b> ! Chaque livraison est notée sur <b>3 étoiles</b> : délai, coût, qualité. Le jour où cet atelier tiendra les 45 jours… mes tomates me reverront. D’autres compagnies t’attendent dans <b>Contrats</b>. À toi de jouer !', btn: 'Terminer'},
];
let tipShown = null; const sayQ = [];
function say(who, t, force) {   // un personnage réagit (rarement) : bulle avec « Compris »
  if (QUIET || !S || !S.tuto.done) return; if (!force && S.day - (S.lastSay || -99) < 25) return; S.lastSay = S.day;
  if (tipShown) sayQ.push({who, t}); else { tipShown = {who, t}; renderTuto(); snd('disc'); }
}
const TIPS = {
  queue: () => { const m = S.machines.find(m => m.q.length >= 3); return m && `Une file se forme au poste <b>${MT[m.t].short}</b> (halo orange ou rouge). Ajoute une machine du même type, améliore-la, ou espace tes lancements. La pastille <b>Charge</b> montre le goulot.`; },
  offers: () => S.offersOn && S.offers.length >= 1 && 'De nouveaux <b>appels d’offres</b> t’attendent dans Contrats. Regarde la <b>charge atelier</b> avant de signer : au-delà de 100 %, les files s’allongent et le TAT grimpe.',
  adm: () => S.history.filter(h => !h.tuto).length >= 2 && 'Ouvre un <b>rapport de révision</b> (Contrats ▸ Livrés) : la plus grosse part du délai, ce sont les <b>attentes de lancement</b> entre les postes. Un poste amélioré réduit la sienne.',
  transport: () => S.jobs.filter(j => j.waitLift).length >= 3 && 'Des trains attendent un chariot (cercle orange). Achète un <b>chariot élévateur</b> dans Construire.',
  late: () => S.tipLate && 'Un train est sorti en retard : pénalité à chaque semaine de retard, et le client perd en satisfaction. Renforce le goulot, ou signe moins de contrats.',
  audit: () => { const k = PK.find(k => !S.unlocked[k] && !S.audits[k] && reqStatus(k)?.ok); return k && `Tu remplis les conditions de l’agrément <b>${PROGS[k].name}</b>. Va dans <b>Produits</b> pour lancer l’audit.`; },
};
function checkTips() {
  if (!S.tuto.done || tipShown || build.on) return;
  for (const k in TIPS) { if (S.tips[k]) continue; const t = TIPS[k](); if (t) { S.tips[k] = 1; tipShown = {who: chief(), t}; renderTuto(); snd('disc'); return; } }
}
function renderTuto() {
  const el = $('tuto'); document.querySelectorAll('.pulse').forEach(e => e.classList.remove('pulse'));
  // dans Menu et Produits, la bulle d'Andréas ne doit pas masquer les boutons
  if (tab === 'menu' || tab === 'produits') { el.classList.add('hidden'); return; }
  if (S.tuto.done && S.chap && S.chap.cur && CHAP[S.chap.cur]) {
    const so = !$('sheet').classList.contains('hidden'); el.classList.remove('hidden'); el.classList.toggle('mini', so); el.classList.toggle('top', so || (build.on && !chapSugg));
    el.innerHTML = chapHtml(); return;
  }
  if (tipShown && S.tuto.done) {
    el.classList.remove('hidden'); el.classList.toggle('top', !$('sheet').classList.contains('hidden'));
    el.innerHTML = `<div class="who">${AVATAR(20, tipShown.who)}<div><b>${WHO[tipShown.who][0]}</b><div class="xs mut">${WHO[tipShown.who][1]}</div></div></div><p>${tipShown.t}</p><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" style="flex:none;min-height:32px;padding:4px 16px" data-a="tipok">Compris</button></div>`;
    return;
  }
  if (S.tuto.done || !TUTO[S.tuto.step]) { el.classList.add('hidden'); return; }
  const st = TUTO[S.tuto.step];
  el.classList.remove('hidden'); const panelOpen = tab !== 'usine' && !!st.short;
  el.classList.toggle('top', !!st.top || build.on || panelOpen || !$('sheet').classList.contains('hidden'));
  const sheetOpen = !$('sheet').classList.contains('hidden'), compact = (build.on && !!st.short) || sheetOpen || panelOpen;
  el.classList.toggle('mini', compact);
  if (compact) {   // bulle compacte : la carte ou la fiche ouverte reste lisible
    const cs = S.tuto.step === 5 && build.on && typeof tutoChromeState === 'function' ? tutoChromeState() : null;
    const txt = cs ? {pick: 'Voici le <b>plan</b> de l’atelier. Les postes sont dans le bandeau du bas : touche la carte <b>Chromage</b>.', drag: 'Elle est posée là où tu regardes… mais un bain chimique ne va pas n’importe où. <b>Appui long</b> dessus, puis <b>glisse-la</b> dans la <b style="color:#d64545">zone chimique</b> (bordure rouge).', ok: 'Parfait : elle est en zone chimique et reliée aux allées ✓. Touche <b>✓ Valider</b> en haut à droite pour l’acheter.'}[cs] : (st.short || (st.t.split(/(?<=[.!?])\s/)[0]));
    el.innerHTML = `<div class="row" style="gap:10px;align-items:flex-start">${AVATAR(16)}<div style="flex:1"><div class="row sb"><b class="sm">Andréas</b><span class="xs" style="color:#1f62b5;font-weight:700">étape ${S.tuto.step + 1}/${TUTO.length}</span></div><p>${txt}</p>${st.btn && !build.on ? `<div class="row" style="justify-content:flex-end;margin-top:4px"><button class="btn" style="flex:none;min-height:28px;padding:2px 12px" data-a="tnext">${st.btn}</button></div>` : ''}</div></div>`;
    if (cs) { const e = cs === 'pick' ? document.querySelector('[data-a=padd][data-id=chrome]') : (cs === 'ok' ? $('pt-ok') : null); if (e) { e.classList.add('pulse'); if (cs === 'pick') e.scrollIntoView({inline: 'center', block: 'nearest'}); } return; }
    if (st.hl) $(st.hl).classList.add('pulse'); return;
  }
  el.innerHTML = `<div class="who">${AVATAR(22)}<div><b>Andréas</b><div class="xs mut">chef d’atelier</div></div><div style="flex:1"></div><span class="xs" style="color:#1f62b5;font-weight:700">${S.tuto.step + 1}/${TUTO.length}</span></div>
    <p>${st.t}</p>${st.modes ? '<div class="xs mut" style="margin-top:6px">Affichage des menus</div>' + THEMES() : ''}${st.modes ? '<div class="xs mut" style="margin-top:6px">Mode de jeu</div>' + MODES(true) : ''}
    <div class="row sb" style="margin-top:10px"><div class="dots">${TUTO.map((_, i) => `<i class="${i <= S.tuto.step ? 'on' : ''}"></i>`).join('')}</div><div class="row"><button class="btn alt" style="flex:none;min-height:32px;padding:4px 12px" data-a="tskip">Passer</button>${st.btn ? `<button class="btn" style="flex:none;min-height:32px;padding:4px 14px" data-a="tnext">${st.btn}</button>` : ''}</div></div>`;
  if (st.hl) $(st.hl).classList.add('pulse');
}
function tutoNext() { S.tuto.step++; if (S.tuto.step === 2 && S.speed > 0) S.tuto.step = 3; if (S.tuto.step === 5 && countType('chrome') > 0) S.tuto.step = 6; if (S.tuto.step >= TUTO.length) S.tuto.done = true; renderTuto(); if (S.tuto.step === 3) focusOn(6, 2); if (S.tuto.step === 5) focusOn(8, 15, .55, .45); }
function tutoEvent(ev, data) {
  if (ev === 'deliver') onDeliver(data);
  if (S.tuto.done) return;
  const st = TUTO[S.tuto.step]; if (!st) return;
  if (ev === 'decision' && data.tutoJob) { setSpeed(0); const mc = M(data.lastMid) || S.machines.find(m => m.t === 'cnd');
    if (mc) { const [w, d] = dims(mc); focusOn(mc.x + w / 2 - 1.5, mc.y + d / 2 - 1.5, .5, 1.9); }
    vsay('pascal', 'Attends… j’ai trouvé quelque chose au ressuage !', 2600);
    setTimeout(() => { if (S.decisions.includes(data.id) && !QUIET) { openDecision(data.id); if (mc) zoomToMachine(mc); } }, 2400);
    if (S.tuto.step < 4) { S.tuto.step = 4; renderTuto(); } return; }
  if (ev === 'speed' && !(data > 0)) return;
  if (st.wait === ev && (ev !== 'deliver' || data.tutoJob) && (ev !== 'built' || data === 'chrome')) { if (ev === 'launch') setTimeout(() => setTab('usine'), 600); tutoNext(); }
}


// =====================================================================
// 7b. CHAPITRES : une notion à la fois, déclenchée par le jeu (allées, encours, charge, lots)
// =====================================================================
let chapSugg = null, chapT = 0;
function chapS() { return S.chap || (S.chap = {done: {}, later: {}, cur: null, step: 0}); }
const CHAP = {
  allees: {n: 2, t: 'les allées', steps: [
    d => ({p: `Regarde ce trajet : pour aller ${de(d.A)} ${au(d.B)}, le chariot fait le tour par les allées. <b>${d.d} cases</b>, à chaque train ! Une allée plus directe, et chacun gagne du temps.`, b: [['later', 'Plus tard', 1], ['next', 'Montre-moi']]}),
    d => (chapSugg && chapSugg.tiles.length ? {p: `En pointillés bleus, l’allée que je te propose : <b>${chapSugg.tiles.length} cases</b> (${fmt(Math.ceil(chapSugg.tiles.length * .5))}). Le trajet passe de <b>${chapSugg.d0} à ${chapSugg.d1} cases</b> : ${chapGain()}.`, b: [['skip', 'Non merci', 1], ['addais', 'Ajouter au plan']]}
      : {p: `Ici, pas de raccourci évident : les postes sont trop entourés. Essaie de <b>rapprocher ces deux postes</b> (appui long puis glisser), ou trace une allée dans l’onglet <b>Allées</b>.`, b: [['end', 'Compris']]}),
    () => ({p: 'C’est dans ton plan, en vert. Touche <b>Valider</b> en haut pour construire l’allée. Tu peux en tracer d’autres dans l’onglet <b>Allées</b> : glisse le doigt de case en case.', b: [['end', 'Compris']]})]},
  encours: {n: 3, t: 'l’encours', steps: [
    d => ({p: `<b>${d.wip} trains</b> en même temps, pour un atelier qui en fait passer <b>${d.rec}</b> sereinement. Les autres ne vont pas plus vite : ils attendent leur tour à chaque poste. C’est ça qui fait grimper le <b>TAT</b>.`, b: [['later', 'Plus tard', 1], ['wip', 'Voir l’encours']]})]},
  charge: {n: 4, t: 'la charge', steps: [
    d => ({p: `Belle offre… mais regarde la charge : avec elle, l’atelier passerait à <b>${chargePct(loadModel(S.offers.find(o => o.id === d.oid) || null).pct / 100)}</b>. Au-delà de 100 %, ton goulot ne suit plus : tous les trains attendront, même ceux des autres clients.`, b: [['later', 'Plus tard', 1], ['chargeoff', 'Voir la charge']]}),
    () => ({p: 'Ici, la charge si tu signes. Améliore le <b>goulot</b> (en haut) ou ajoute un poste, puis signe : tu resteras sous 100 %.', b: [['end', 'Compris']]})]},
  lots: {n: 5, t: 'lots et kit', steps: [
    () => ({p: 'Mode Réaliste : au démontage, le train devient <b>5 lots</b> (tige, caisson, axes, supports, pièces simples). Chacun suit son propre parcours, puis ils se retrouvent au <b>kitting</b> devant le remontage.', b: [['later', 'Plus tard', 1], ['kit', 'Voir les lots']]}),
    () => ({p: 'Le remontage démarre quand les 5 lots sont là <b>et</b> qu’un kit de composants neufs est disponible. Surveille la pastille <b>📦</b> en haut : c’est ton magasin.', b: [['end', 'Compris']]})]},
};
const de = m => (m ? (/^[AEIOUÉ]/i.test(MT[m.t].short) ? 'de l’' : 'du ') + MT[m.t].short.toLowerCase() : 'd’un poste');
const au = m => (m ? (/^[AEIOUÉ]/i.test(MT[m.t].short) ? 'à l’' : 'au ') + MT[m.t].short.toLowerCase() : 'à l’autre');
function chapGain() { const g = chapSugg, pm = trainsPerMonth(), dj = (g.d0 - g.d1) / LIFT_TPD; return `environ <b>−${nf1.format(dj)} j par passage</b>${pm >= 1 ? `, soit ≈ ${Math.max(1, Math.round(dj * pm))} j gagnés par mois` : ''}`; }
function chapStart(k, data) { const c = chapS(); c.cur = k; c.step = 0; c.data = data || {}; c.prev = S.speed || c.prev || 1; if (S.speed) setSpeed(0); chapSugg = null;
  if (k === 'allees' && data.pts) { const m = data.pts[Math.floor(data.pts.length / 2)]; focusOn(m[0] / T - 1.5, m[1] / T - 1.5, .5, 1.1); }
  renderTuto(); snd('disc'); }
function chapEnd(later) { const c = chapS(); if (!c.cur) return; if (later) c.later[c.cur] = S.day + 60; else c.done[c.cur] = 1; if (c.cur === 'allees') S.longTrip = null; c.cur = null; chapSugg = null; renderTuto(); if (!build.on && !S.speed) setSpeed(c.prev || 1); }
function chapAct(v) {
  const c = chapS(); if (!c.cur) return; const d = c.data;
  if (v === 'later') return chapEnd(true);
  if (v === 'end' || v === 'skip') return chapEnd(false);
  if (v === 'next' && c.cur === 'allees') { enterBuild(); build.prevSpeed = c.prev; PLAN.tab = 'allees'; chapSugg = suggestAisle(d.a, d.b); c.step = 1;
    if (chapSugg) { const P = chapSugg.before.concat(chapSugg.tiles.map(([x, y]) => [(x + .5) * T, (y + .5) * T])), xs = P.map(p => p[0]), ys = P.map(p => p[1]);
      const x0 = Math.min(...xs) - 2 * T, x1 = Math.max(...xs) + 2 * T, y0 = Math.min(...ys) - 2 * T, y1 = Math.max(...ys) + 2 * T, hv = innerHeight - 330;
      cam.z = Math.max(.35, Math.min(1.6, innerWidth / (x1 - x0), hv / (y1 - y0))); cam.x = (x0 + x1) / 2 - innerWidth / cam.z / 2; cam.y = (y0 + y1) / 2 - (110 + hv / 2) / cam.z; clampCam(); }
    planRefresh(); renderTuto(); return; }
  if (v === 'addais' && chapSugg && plan) { planPush(); const g = plan.aisle.split(''); for (const [x, y] of chapSugg.tiles) g[y * MAP_W + x] = '1'; plan.aisle = g.join(''); planSig = ''; planRefresh(); c.step = 2; renderTuto(); snd('place'); return; }
  if (v === 'wip') { chapEnd(false); openWip(); return; }
  if (v === 'chargeoff') { c.step = 1; chargeOpen = null; openCharge(false, d.oid); renderTuto(); return; }
  if (v === 'kit') { c.step = 1; openKit(d.wo); renderTuto(); return; }
}
function chapCheck() {   // déclencheurs (une fois par seconde, jamais pendant un autre dialogue)
  if (performance.now() - chapT < 1000) return; chapT = performance.now();
  const c = chapS(); if (!S.tuto.done || c.cur || tipShown || outro || build.on || !$('sheet').classList.contains('hidden') || S.retirePending) return;
  const ok = k => !c.done[k] && S.day >= (c.later[k] || 0);
  if (ok('lots') && S.mode === 'realiste' && Object.keys(S.kits || {}).length) return chapStart('lots', {wo: +Object.keys(S.kits)[0]});
  if (ok('allees') && S.longTrip && S.speed > 0 && tab === 'usine') { const A = M(S.longTrip.a), B = M(S.longTrip.b); if (!A || !B) { S.longTrip = null; return; }
    const pts = [outPos(A)].concat(route(outPos(A), machineCenter(B))); return chapStart('allees', Object.assign({}, S.longTrip, {A, B, pts})); }
  const rec = wipRec(), wip = trainsAll().length;
  if (ok('encours') && rec && wip >= 5 && wip > rec * 1.15 && S.speed > 0) return chapStart('encours', {wip, rec});
  if (ok('charge') && tab === 'contrats') { const o = S.offers.find(o => { const p = loadModel(o).pct; return !o.tuto && isFinite(p) && p > 85; }); if (o) return chapStart('charge', {oid: o.id}); }
}
function chapTripPts() { const c = S && S.chap; return c && c.cur === 'allees' && c.step === 0 && !build.on && c.data.pts ? c.data : null; }
function chapHtml() {   // bulle du chapitre en cours (même gabarit que le tutoriel)
  const c = chapS(), C = CHAP[c.cur]; if (!C) return ''; const st = C.steps[Math.min(c.step, C.steps.length - 1)](c.data);
  return `<div class="who">${AVATAR(20, chief())}<div><b>${WHO[chief()][0]}</b><div class="xs mut">chapitre ${C.n} · ${C.t}</div></div></div><p>${st.p}</p>
    <div class="row sb" style="margin-top:8px"><div class="dots">${C.steps.map((_, i) => `<i class="${i <= c.step ? 'on' : ''}"></i>`).join('')}</div><div class="row">${st.b.map(([a, t, alt]) => `<button class="btn ${alt ? 'alt' : ''}" style="flex:none;min-height:32px;padding:4px 12px" data-a="chap" data-id="${a}">${t}</button>`).join('')}</div></div>`;
}
function suggestAisle(a, b) {   // plus court chemin du poste A au poste B, en réutilisant les allées ; les cases nouvelles forment l'allée suggérée
  const A = M(a), B = M(b); if (!A || !B) return null;
  const occ = new Uint8Array(MAP_W * MAP_H); for (const m of S.machines) { const [w, h] = dims(m); for (let i = 0; i < w; i++) for (let k = 0; k < h; k++) { const x = m.x + i, y = m.y + k; if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) occ[y * MAP_W + x] = 1; } }
  const pass = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H && !occ[y * MAP_W + x] && (isAisle(x, y) || !['wall', 'locked', 'fixed'].includes(zoneAt(x, y)));
  const [ox, oy] = outPos(A), sx = Math.max(0, Math.min(MAP_W - 1, Math.floor(ox / T))), sy = Math.max(0, Math.min(MAP_H - 1, Math.floor(oy / T)));
  const [bw, bh] = dims(B), goal = (x, y) => x >= B.x - 1 && x <= B.x + bw && y >= B.y - 1 && y <= B.y + bh;
  const N = MAP_W * MAP_H, dist = new Float32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N), s0 = sy * MAP_W + sx; dist[s0] = 0;
  let end = -1;
  for (let it = 0; it < N; it++) { let u = -1, du = 1e9; for (let i = 0; i < N; i++) if (!done[i] && dist[i] < du) { du = dist[i]; u = i; } if (u < 0) break; done[u] = 1;
    const x = u % MAP_W, y = (u / MAP_W) | 0; if (u !== s0 && goal(x, y)) { end = u; break; }
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { if (!pass(nx, ny)) continue; const v = ny * MAP_W + nx, w = du + (isAisle(nx, ny) ? 1 : 1.6); if (w < dist[v]) { dist[v] = w; prev[v] = u; } } }
  const rt = [outPos(A)].concat(route(outPos(A), machineCenter(B))); let d0 = 0; for (let i = 1; i < rt.length; i++) d0 += (Math.abs(rt[i][0] - rt[i - 1][0]) + Math.abs(rt[i][1] - rt[i - 1][1])) / T;
  const res = {before: rt, d0: Math.round(d0), tiles: [], path: [], d1: Math.round(d0)};
  if (end < 0) return res;
  const path = []; for (let c = end; c >= 0; c = c === s0 ? -1 : prev[c]) path.push([c % MAP_W, (c / MAP_W) | 0]); path.reverse();
  const tiles = path.filter(([x, y]) => !isAisle(x, y)), d1 = path.length + 1;
  if (!tiles.length || tiles.length > 16 || d1 > d0 - 4) return res;
  return Object.assign(res, {tiles, path, d1});
}
function openWip() {   // fiche Encours : combien de trains en même temps, et pourquoi c'est important
  const tr = trainsAll(), n = tr.length, rec = wipRec(), L = loadModel(), rk = tr.filter(j => { const r = jRisk(j); return r && r.late; }).length;
  const col = !rec || n <= rec ? 'var(--ok)' : (n <= rec * 1.3 ? 'var(--warn)' : 'var(--bad)'), mx = Math.max(2 * (rec || n || 1), n + 1);
  openSheet('wip', `<div class="row sb"><h3>Encours</h3><span class="xs mut">trains en atelier</span></div>
    <div class="row" style="align-items:baseline;gap:8px;margin-top:8px"><b style="font-size:34px;color:${col}">${n}</b><span class="sm mut">${rec ? `pour <b style="color:var(--txt)">${rec} conseillés</b>` : 'aucun contrat actif'}${rk ? ` · <b class="bad">${rk} à risque</b>` : ''}</span></div>
    ${rec ? `<div class="wipg"><i style="left:${Math.min(98, n / mx * 100)}%"></i><u style="left:${rec / mx * 100}%"></u></div><div class="xs mut row sb"><span>0</span><span>conseillé ${rec}</span><span>${mx}</span></div>` : ''}
    <div class="card" style="background:var(--card2);margin-top:10px"><div class="sm"><b>Ce que ça change</b></div>
      <svg viewBox="0 0 330 104" width="100%"><line x1="24" y1="88" x2="320" y2="88" stroke="#21407a"/><line x1="24" y1="8" x2="24" y2="88" stroke="#21407a"/><path d="M24 82 C80 48 120 32 165 28 L320 27" fill="none" stroke="#35c98a" stroke-width="3"/><path d="M24 76 L165 68 C230 56 280 28 320 12" fill="none" stroke="#ff6b6b" stroke-width="3"/><line x1="165" y1="8" x2="165" y2="88" stroke="#8ea2c4" stroke-dasharray="4 4"/><text x="170" y="100" fill="#8ea2c4" font-size="10">conseillé</text><text x="226" y="22" fill="#35c98a" font-size="10.5">livraisons / mois</text><text x="212" y="56" fill="#ff6b6b" font-size="10.5">TAT</text><text x="268" y="100" fill="#8ea2c4" font-size="10">encours →</text></svg>
      <div class="xs mut">Au-delà du conseillé, tu ne livres pas plus vite : chaque train attend plus longtemps à chaque poste.</div></div>
    <div class="card" style="background:var(--card2)"><div class="sm"><b>${rec && n > rec ? `Pour revenir à ${rec}` : 'Pour garder le cap'}</b></div><div class="xs" style="line-height:1.6;margin-top:4px">• ne signe pas toutes les offres tout de suite<br>• étale les commandes ponctuelles<br>• renforce ton goulot${L.t ? ` : <b>${MT[L.t].short}</b> (le conseillé monte)` : ''}</div></div>
    <div class="xs mut" style="margin-top:8px">Conseillé = les trains que tes contrats mettent normalement en atelier (cadence × objectif de TAT), réduit si ton goulot dépasse 100 % de charge.</div>
    <div class="btns"><button class="btn alt" data-a="trains">🚂 Liste des trains</button><button class="btn alt" data-a="charge">📊 Charge</button></div>`);
}
// =====================================================================
// 8. SONS (WebAudio, sans fichier)
// =====================================================================
let actx = null;
// fanfare 8 bits originale pour le départ d'Andréas (≈ 8,5 s, calée sur la scène)
function fanfare() {
  if (!S || !S.sound || QUIET) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const N = n => { const m = /^([A-G])(b?)(\d)$/.exec(n), st = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11}[m[1]] - (m[2] ? 1 : 0); return 440 * Math.pow(2, (st + 12 * (+m[3] + 1) - 69) / 12); };
    const e = .19, t0 = actx.currentTime + .05, out = actx.createGain(); out.gain.value = .6; out.connect(actx.destination);
    const tone = (f, t, d, type, v) => { const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.setValueAtTime(v, t + d * .7); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .02); };
    const lead = [['C5', 1], ['C5', 1], ['C5', 1], ['F5', 2], ['A5', 2], ['G5', 1], ['F5', 1], ['G5', 1], ['A5', 1], ['Bb5', 2], ['A5', 1], ['G5', 1], ['F5', 2], ['D5', 1], ['F5', 1], ['A5', 1], ['C6', 3], ['Bb5', 1], ['A5', 1], ['G5', 2], ['E5', 1], ['G5', 1], ['Bb5', 1], ['D6', 2], ['C6', 1], ['A5', 1], ['F5', 1], ['G5', 1], ['A5', 1], ['C6', 1], ['F6', 6]];
    let t = t0; for (const [n, b] of lead) { tone(N(n), t, b * e * .95, 'square', .045); t += b * e; }
    const bass = ['F3', 'C3', 'F3', 'C3', 'Bb2', 'F3', 'F3', 'C3', 'D3', 'A2', 'Bb2', 'C3', 'C3', 'G2', 'C3', 'E3', 'F3', 'C3', 'F2', 'F2', 'F2'];
    bass.forEach((n, i) => tone(N(n), t0 + i * 2 * e, 2 * e * .9, 'triangle', .09));
    const end = t0 + 37 * e; for (const n of ['F5', 'A5', 'C6']) tone(N(n), end, 6 * e, 'triangle', .03);
    const nb = actx.createBuffer(1, actx.sampleRate * .06, actx.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    for (let i = 0; i < 40; i++) { const s = actx.createBufferSource(), g = actx.createGain(); s.buffer = nb; g.gain.value = i % 4 === 0 ? .06 : .025; s.connect(g).connect(out); s.start(t0 + i * e); }
  } catch (err) {}
}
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
const slotKey = m => (m === 'realiste' ? SAVE_KEY + '-rl' : SAVE_KEY);   // une sauvegarde par mode de jeu
function save() { S.savedAt = Date.now(); try { localStorage.setItem(slotKey(S.mode), JSON.stringify(S)); localStorage.setItem(SAVE_KEY + '-last', S.mode || 'arcade'); } catch (e) {} }
sheetDrag();
function load(mode) { try { const m = mode || localStorage.getItem(SAVE_KEY + '-last') || 'arcade', r = localStorage.getItem(slotKey(m)); if (r) { S = Object.assign(newState(m), JSON.parse(r)); if (S.speed > 2) S.speed = 2; if (S.tuto && !S.tuto.done && S.tuto.step >= TUTO.length) S.tuto.done = true; if (!S.lifts || !S.lifts.length) S.lifts = newState().lifts; S.tips = S.tips || {}; return true; } } catch (e) {} S = newState(); return false; }
function simulate(sec) { const days = Math.min(sec, 7200) / DAY; QUIET = true; try { let d = days; while (d > 0) { const s = Math.min(.05, d); step(s, true); d -= s; } } finally { QUIET = false; } return days; }

let progSig = '';
function hud() {
  set('h-money', fmt(S.money)); $('h-money').style.color = S.money < 0 ? '#ff6b6b' : '';
  const a = tatAvg(); set('h-tat', a == null ? '–' : `${Math.round(a)} j`);
  const td = S.tatPrev != null && a != null ? a - S.tatPrev : null, te = $('h-tat-t'); if (te) { const t = td == null || Math.abs(td) < 1 ? '' : (td < 0 ? `▼${Math.round(-td)}` : `▲${Math.round(td)}`); if (te.textContent !== t) te.textContent = t; te.className = 'tr ' + (td < 0 ? 'ok' : 'bad'); }
  { const L = loadModel(), v = L.pct; set('h-load', !L.t ? '–' : (isFinite(v) ? Math.round(v) + ' %' : '∞')); const c = v < 85 ? '#35c98a' : (v <= 100 ? '#f3b23f' : '#ff6b6b'); $('h-load').style.color = L.t ? c : ''; $('h-loadb').style.width = Math.min(100, isFinite(v) ? v : 100) + '%'; $('h-loadb').style.background = c; }
  set('h-lvl', `Niv. ${S.alv || 1}`); { const alv = S.alv || 1, x = $('h-xp'); if (x) x.style.width = (alv >= 5 ? 100 : Math.min(100, ((S.xp || 0) - LV[alv]) / (LV[alv + 1] - LV[alv]) * 100)) + '%'; }
  { const fc = $('followchip'), fj = followId != null && !build.on && $('sheet').classList.contains('hidden') ? J(followId) : null; fc.classList.toggle('hidden', !fj); if (fj) { set('fc-t', `🎥 ${jcode(fj)} · ${jstat(fj).t}`); $('fc-next').classList.toggle('hidden', locList.length < 2); } }
  { const u = S.unread || 0, b = $('unread'); if (b) { b.classList.toggle('hidden', !u); b.textContent = u > 9 ? '9+' : u; } }
  set('day', S.speed ? `Jour ${Math.floor(S.day) + 1}${effSpeed() < S.speed ? ' · ×1 (menu)' : ''}` : `❚❚ En pause · Jour ${Math.floor(S.day) + 1}`); $('day').classList.toggle('paused', !S.speed);
  { const tr = trainsAll(), rk = tr.filter(j => { const r = jRisk(j); return r && r.late; }).length;
    const rec = S.tuto.done ? wipRec() : null, n = tr.length, col = !rec ? '#35c98a' : (n <= rec ? '#35c98a' : (n <= rec * 1.3 ? '#f3b23f' : '#ff6b6b'));
    $('load').querySelector('.ld').style.background = col;
    set('load-txt', rec ? (rk ? `🚂 ${n}/${rec} · ⚠ ${rk}` : `🚂 ${n} · conseillé ${rec}`) : (rk ? `🚂 ${n} · ⚠ ${rk} à risque` : `🚂 ${n} en atelier`)); }
  chapCheck();
  const miss = [...new Set(S.jobs.filter(j => j.missing).map(j => j.missing))];
  const liftSat = S.jobs.filter(j => j.waitLift).length >= 3;
  const n = miss.length + (S.decisions.length ? 1 : 0) + (liftSat ? 1 : 0), al = $('alerts'); al.classList.toggle('hidden', !n);
  set('alerts', S.decisions.length && n === 1 ? `⚠ ${S.decisions.length} décision${S.decisions.length > 1 ? 's' : ''} CND` : (miss.length && n === 1 ? `⚠ Poste manquant : ${MT[OP2MT[miss[0]]].short}` : `⚠ ${n} alerte${n > 1 ? 's' : ''}`));
  { const no = S.tuto.done ? S.offers.length : 0, uo = $('u-off'); uo.classList.toggle('hidden', !no); if (no) set('u-off', `📑 ${no} ${no > 1 ? 'offres' : 'offre'} à étudier ›`); $('urow').classList.toggle('hidden', !no && !n); }
  let goal = '';
  if (!S.tuto.done && S.tuto.step < 8) goal = ['première révision : suis Andréas', 'signe le contrat d’Aéro Atlantique', 'lance le temps avec ×1', 'suis le train jusqu’au contrôle', 'décide du sort de la contrefiche', 'construis une ligne de chromage', 'livre le premier train', 'surveille l’encours et la charge'][S.tuto.step];
  else if (miss.length) goal = `construis : ${MT[OP2MT[miss[0]]].name}`;
  else if (S.decisions.length) goal = 'une décision t’attend au contrôle';
  else if (!S.contracts.some(c => c.status === 'actif') && S.tuto.done) goal = 'signe un contrat (Contrats ▸ Appels d’offres)';
  if (!S.tuto.done) {} else goal = '';   // après le tutoriel, les urgences passent par la ligne d'alertes
  set('goal-txt', goal); $('goal').classList.toggle('hidden', !goal);
  { const pg = $('prog'), nr = S.tuto.done ? palierNear() : null; pg.classList.toggle('hidden', !nr);
    { const alv = S.alv || 1, ob = S.obj ? S.obj.filter(o => objState(o).ok).length : 0;
      const rl = S.mode === 'realiste', smin = rl ? Math.min(...FAMS.map(f => storeS().fam[f.k])) : 0, sblk = rl && S.machines.some(m => m.waitKit), rot = PK.reduce((a, k) => a + (S.stock[k] || 0), 0);
      const ser = !S.retired && (S.serene || 0) >= 2 ? S.serene : 0;
      const sig = [Math.round(a || 0), S.pal, alv, S.streak, ob, S.obj ? S.obj.length : 0, nr ? nr.k + nr.d : '', smin, sblk, rot, ser].join();
      if (sig !== progSig) { progSig = sig; pg.innerHTML = nr ? ribbonHtml(false, nr) : ''; $('st-chips').innerHTML = (ser ? `<div class="chip ${ser >= 5 ? 'hot' : ''}" data-a="gomenu">🌱 Andréas ${ser}/6</div>` : '') + (alv >= 2 ? `<div class="chip ${S.streak >= 3 ? 'hot' : ''}" data-a="gomenu">🔥 ×${S.streak || 0}</div>` : '') + (alv >= 3 && S.obj ? `<div class="chip" data-a="gomenu">🎯 ${ob}/${S.obj.length}</div>` : '') + (rl ? `<div class="chip ${sblk || smin <= 1 ? 'hot' : ''}" data-a="store">📦 ${sblk ? 'kit manquant' : smin}</div>` : (S.tuto.done ? `<div class="chip" data-a="stock">🔁 ${rot}</div>` : '')); } } }
  // les notifications restent au-dessus de l’élément du bas visible
  const sheetOn = !$('sheet').classList.contains('hidden'); document.body.classList.toggle('sheeton', sheetOn); document.body.classList.toggle('panelon', tab !== 'usine');
  const spOn = !build.on && !sheetOn && tab === 'usine';
  const bottomEl = build.on ? $('buildbar') : (sheetOn ? $('sheet') : (spOn ? $('speedbox') : $('nav')));
  const tu = $('tuto'), tuBottom = !tu.classList.contains('hidden') && !tu.classList.contains('top') ? innerHeight - tu.getBoundingClientRect().top : 0;
  $('toasts').style.bottom = (Math.max(spOn ? innerHeight - bottomEl.getBoundingClientRect().top : bottomEl.offsetHeight, tuBottom) + 8) + 'px';
  const pend = S.decisions.length + S.offers.length;
  const bc = $('b-contr'); bc.classList.toggle('hidden', !pend); set('b-contr', String(pend));
  $('b-prod').classList.toggle('hidden', !PK.some(k => !S.unlocked[k] && !S.audits[k] && reqStatus(k)?.ok && S.money >= PROGS[k].req.cost));
}

let last = Date.now(), uiT = 0, planLiveT = -1;
function frame() {
  requestAnimationFrame(frame);   // planifié d'abord : une erreur ne peut plus figer le jeu
  const now = Date.now(); let dt = (now - last) / 1000; last = now;
  if (dt > 3) { if (S.speed > 0 && S.opts.away === 'run') { const d = simulate(dt); if (d > .5) toast(`⏳ ${Math.round(d)} jour(s) d’atelier rattrapés`); } }
  else if (S.speed > 0) { let days = dt * effSpeed() / DAY; while (days > 0) { const s = Math.min(.05, days); step(s, false); days -= s; } }
  if (S.speed > 0) { const r = challengeTick(); if (r) { S.prevSpeed = S.speed; setSpeed(0); if (r === 'event') { openEvent(); snd('disc'); } else if (r === 'retire') openRetire(); else openReport(); } }
  tutoDirector(); draw();
  uiT += dt; if (uiT > .25) {
    uiT = 0; hud(); renderPanel(); checkTips();
    if (sheetKind && sheetKind.startsWith('machine:')) { const id = +sheetKind.split(':')[1], m = M(id); const sg = m ? `${m.job}|${m.q.length}|${m.lvl}|${Math.round(m.util * 20)}|${Math.ceil(Math.max(0, (m.down || 0) - S.day))}` : ''; if (sg !== sheetSig && !sheetDragging) { sheetSig = sg; $('sheet').innerHTML = '<div class="grab"></div>' + machineHtml(id); } liveUpdate($('sheet')); }
    else if (sheetKind === 'lot' && followId != null && !sheetDragging) { const p = J(followId); if (!p || p.state === 'gone') closeSheet(); else { const sg = p.state + (p.ops[0] || '') + (p.waitKind || '') + (p.urgent ? 'u' : '') + (p.client || '') + S.money.toFixed(0) + (S.kits && S.kits[p.wo] ? S.kits[p.wo].got.length : 'x'); if (sg !== sheetSig) { sheetSig = sg; const sc = $('sheet').scrollTop; openLot(p.id); $('sheet').scrollTop = sc; } } }
    else if (sheetKind === 'train' && followId != null && !sheetDragging) { const j = J(followId); if (!j) closeSheet(); else { const rk = jRisk(j), sg = j.state + (j.ops[0] || '') + (j.waitKind || '') + (rk ? Math.round(rk.margin / 3) : '') + S.money.toFixed(0) + (j.urgent ? 'u' : '') + (j.client || '') + (S.stock[j.prog] || 0); if (sg !== sheetSig) { sheetSig = sg; const sc = $('sheet').scrollTop; openTrain(j.id); $('sheet').scrollTop = sc; } } }
    else if (sheetKind) liveUpdate($('sheet'));
    if (build.on && Math.floor(S.day * 2) !== planLiveT) { planLiveT = Math.floor(S.day * 2); planRefresh(true); }
  }
}

// ---------- Démarrage ----------
window.__dbg = {plan: () => plan, push: () => planPush(), undo: () => planUndo(), redo: () => planRedo(), diff: () => planDiff(), spot: (t, x, y) => findSpotD(t, x, y)};
window.__gamSheet = (c, t, g, sc) => { const d = MT[t], w = d.w, h = d.h, x2 = c.getContext('2d'), ht = 4.6; const xs = [IP(-.8, h + 1.2)[0], IP(w + 1, -.6)[0]], ys = [IP(0, 0, ht)[1], IP(w + 1, h + 1.2)[1]]; const s = Math.min(c.width / (xs[1] - xs[0]), c.height / (ys[1] - ys[0])) * (sc || .95);
  x2.setTransform(1, 0, 0, 1, 0, 0); x2.fillStyle = '#eceff3'; x2.fillRect(0, 0, c.width, c.height); x2.setTransform(s, 0, 0, s, c.width / 2 - (xs[0] + xs[1]) / 2 * s, c.height / 2 - (ys[0] + ys[1]) / 2 * s);
  withCtx(x2, () => { itop(-1, -1, w + 1.2, h + 1.4, 0, '#e3e8ef'); imachine(t, 0, 0, w, h, null, false, g); }); };
window.__open = id => openMachine(id); window.__openExp = () => openExp(); window.__avatar = AVATAR; window.__aisles = () => aislesChanged(); window.__deliv = id => openDeliver(id); window.__npc = w => npcPos[w]; window.__ch = {genEvent, resolveEvent, monthEnd, retire, challengeTick, openEvent, openReport, openRetire}; window.__sheet = (k, h) => openSheet(k, h); window.__tab = t => setTab(t); window.__theme = t => { S.opts.theme = t; applyTheme(); };
Object.defineProperty(window, '__gl', {value: {get S() { return S; }, IP, step, ACT, genContractOffer, signContract, addXp, monthEnd, tatAvg, loadModel, buyNode, evalDelivery, startAudit, decide, simulate, PROGS, MT, canPlace, buyCost, findSpot, reqStatus, BAYS, countType, repAvg, upCost, loadInfo, estLead, bottleneck, liftCost, anim, focusOn, cam, icam, build, served, isAisle, newGame(mode) { S = newState(mode); centerCam(); }, splitJob,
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
const autoSave = () => { if (S.opts.autosave !== false) save(); };
setInterval(autoSave, 10000);
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.opts.away !== 'run') setSpeed(0); autoSave(); } else last = Date.now(); });
window.addEventListener('pagehide', autoSave);
setTimeout(checkVersion, 700);
requestAnimationFrame(frame);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
})();
