// Coldsleep Trader — an original space-merchant game.
// You are a free trader searching the frontier for hidden warehouses full of
// cryo-frozen colonists, funding the search by trading goods between worlds.
'use strict';

const GOAL = 12;              // colonists to deliver to Haven to win
const SAVE_KEY = 'coldsleep-trader-save-v1';

const GOODS = [
  { id: 'grain',  name: 'Grain',       base: 20 },
  { id: 'water',  name: 'Water Ice',   base: 15 },
  { id: 'ore',    name: 'Raw Ore',     base: 35 },
  { id: 'alloy',  name: 'Alloys',      base: 80 },
  { id: 'med',    name: 'Medicine',    base: 120 },
  { id: 'elec',   name: 'Electronics', base: 150 },
  { id: 'lux',    name: 'Luxuries',    base: 260 },
];

// Price multiplier per world type (<1 = produced cheaply there, >1 = in demand)
const TYPES = {
  Agricultural: { grain: .5, water: .8, ore: 1.3, alloy: 1.3, med: 1.2, elec: 1.3, lux: 1.1 },
  Mining:       { grain: 1.5, water: 1.4, ore: .45, alloy: .9, med: 1.3, elec: 1.2, lux: 1.2 },
  Industrial:   { grain: 1.2, water: 1.1, ore: 1.4, alloy: .55, med: 1.0, elec: .8, lux: 1.1 },
  'High-Tech':  { grain: 1.3, water: 1.2, ore: 1.2, alloy: 1.2, med: .7, elec: .5, lux: .9 },
  Frontier:     { grain: 1.4, water: .6, ore: 1.0, alloy: 1.4, med: 1.7, elec: 1.4, lux: 1.6 },
  Resort:       { grain: 1.1, water: 1.3, ore: 1.2, alloy: 1.2, med: 1.1, elec: 1.1, lux: .55 },
};

const NAMES = ['Haven', 'Corvane', 'Ilsabet', 'Thorne Reach', 'Mardek', 'Vesh', 'Kalloway',
  'Brightwater', 'Osk', 'Penumbra', 'Tamsin IV', 'Rook', 'Galen\'s Rest', 'Duskmere', 'Ferro', 'Lantern'];

const UPGRADES = {
  hold:    { name: 'Cargo Hold',  max: 4, cost: l => 900 * l,  desc: '+15 cargo units' },
  cryo:    { name: 'Cryo Bay',    max: 4, cost: l => 1200 * l, desc: '+2 cryo pod slots' },
  engine:  { name: 'Drive Core',  max: 4, cost: l => 1100 * l, desc: 'less fuel, faster jumps, better escapes' },
  scanner: { name: 'Deep Scanner',max: 3, cost: l => 1000 * l, desc: 'stronger warehouse hints when searching' },
  guns:    { name: 'Turrets',     max: 4, cost: l => 800 * l,  desc: 'win more fights with raiders and guards' },
  tank:    { name: 'Fuel Tank',   max: 3, cost: l => 600 * l,  desc: '+10 fuel capacity' },
};

// ---------- utilities ----------
let rngState = 1;
function rng() { // mulberry32, seeded so a saved galaxy is reproducible
  rngState |= 0; rngState = (rngState + 0x6D2B79F5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rint = (a, b) => a + Math.floor(rng() * (b - a + 1));
const pick = arr => arr[Math.floor(rng() * arr.length)];
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let S = null;        // game state
let view = 'orbit';  // which panel is open
let selected = null; // selected system on map

// ---------- new game ----------
function newGame() {
  rngState = (Date.now() & 0x7fffffff) || 7;
  const systems = [];
  const typeNames = Object.keys(TYPES);
  for (let i = 0; i < NAMES.length; i++) {
    let x, y, ok, tries = 0;
    do { // keep systems apart
      x = rint(40, 480); y = rint(40, 480);
      ok = systems.every(s => Math.hypot(s.x - x, s.y - y) > 70);
    } while (!ok && ++tries < 500);
    systems.push({
      name: NAMES[i], x, y,
      type: i === 0 ? 'Frontier' : pick(typeNames),
      prices: {}, visited: i === 0, rumored: false,
      warehouses: [],         // {cell, pods, guard, looted}
      searched: [],           // searched district indices (0..24)
      shipyard: i === 0 || rng() < .5,
    });
  }
  // Hide warehouses: 16+ pods spread over several worlds (never Haven)
  let podsLeft = GOAL + 6;
  while (podsLeft > 0) {
    const sys = systems[rint(1, systems.length - 1)];
    if (sys.warehouses.length >= 2) continue;
    const pods = Math.min(podsLeft, rint(2, 5));
    let cell;
    do { cell = rint(0, 24); } while (sys.warehouses.some(w => w.cell === cell));
    sys.warehouses.push({ cell, pods, guard: rint(0, 3), looted: false });
    podsLeft -= pods;
  }
  S = {
    seed: rngState, day: 1, credits: 2500, fuel: 20, hull: 100, loc: 0,
    cargo: {}, pods: [], cells: 6, rescued: 0, lost: 0,
    lv: { hold: 0, cryo: 0, engine: 0, scanner: 0, guns: 0, tank: 0 },
    systems, over: false, log: [],
  };
  systems.forEach(rollPrices);
  selected = null; view = 'orbit';
  log('You inherit the freighter <b>Long Winter</b> and a debt of conscience: the colony at Haven lost ' +
      'its sleepers when the old transports were scattered. Somewhere out there, sealed warehouses still hum. ' +
      `Bring ${GOAL} colonists home.`, 'good');
  log('Tip: buy rumors in the Cantina to learn which worlds hide warehouses. Keep power cells stocked — every pod drains one cell each day.');
  render();
}

function rollPrices(sys) {
  const mod = TYPES[sys.type];
  for (const g of GOODS) {
    const drift = 0.8 + rng() * 0.4;
    sys.prices[g.id] = Math.max(3, Math.round(g.base * mod[g.id] * drift));
  }
}

// ---------- derived stats ----------
const holdCap  = () => 20 + S.lv.hold * 15;
const cryoCap  = () => 2 + S.lv.cryo * 2;
const tankCap  = () => 25 + S.lv.tank * 10;
const used     = () => Object.values(S.cargo).reduce((a, b) => a + b, 0);
const here     = () => S.systems[S.loc];
const dist     = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const jumpFuel = (a, b) => Math.max(1, Math.ceil(dist(a, b) / (35 + S.lv.engine * 8)));
const jumpDays = (a, b) => Math.max(1, Math.ceil(dist(a, b) / (60 + S.lv.engine * 15)));

// ---------- log ----------
function log(msg, cls = '') {
  S.log.push({ d: S.day, msg, cls });
  if (S.log.length > 200) S.log.shift();
}

// ---------- time passing ----------
function passDays(n) {
  for (let i = 0; i < n; i++) {
    S.day++;
    if (S.pods.length) {
      if (S.cells >= S.pods.length) {
        S.cells -= S.pods.length;
      } else {
        const powered = S.cells; S.cells = 0;
        S.pods.forEach((p, idx) => { if (idx >= powered) p.integrity -= rint(15, 30); });
        log('Power cells exhausted! Unpowered cryo pods are warming…', 'bad');
      }
      const dead = S.pods.filter(p => p.integrity <= 0);
      if (dead.length) {
        S.lost += dead.length;
        S.pods = S.pods.filter(p => p.integrity > 0);
        dead.forEach(p => log(`Pod failure: ${esc(p.name)} could not be revived. A grief you will carry.`, 'bad'));
      }
    }
    if (S.day % 3 === 0) S.systems.forEach(s => { if (rng() < .5) rollPrices(s); });
  }
}

// ---------- travel ----------
function jump(to) {
  const from = here(), dest = S.systems[to];
  const f = jumpFuel(from, dest), d = jumpDays(from, dest);
  if (to === S.loc) return;
  if (S.fuel < f) { log(`Not enough fuel for ${dest.name} (need ${f}).`, 'bad'); return render(); }
  S.fuel -= f;
  passDays(d);
  S.loc = to; dest.visited = true; selected = null;
  log(`Jumped to <b>${esc(dest.name)}</b> (${dest.type}) in ${d} day(s), burning ${f} fuel.`);
  if (rng() < 0.18 + (dest.type === 'Frontier' ? 0.1 : 0)) return encounter('raiders');
  arrive();
}

function arrive() {
  view = 'orbit';
  if (S.loc === 0 && S.pods.length) {
    const n = S.pods.length;
    S.rescued += n;
    const bounty = n * 400;
    S.credits += bounty;
    log(`Haven's medics revive ${n} colonist(s)! The colony pays a stipend of ${bounty} cr. ` +
        `(${S.rescued}/${GOAL} rescued)`, 'good');
    S.pods = [];
  }
  checkEnd();
  render();
}

// ---------- encounters ----------
let enc = null;
function encounter(kind, wh) {
  const strength = kind === 'raiders' ? rint(1, 5) : wh.guard + rint(0, 2);
  enc = { kind, strength, wh };
  view = 'encounter';
  log(kind === 'raiders'
    ? `<span class="bad">Raiders drop out of the dark (threat ${strength}) and demand tribute!</span>`
    : `<span class="warn">Automated warehouse sentries power up (threat ${strength}).</span>`);
  render();
}

function resolveEncounter(choice) {
  const e = enc;
  if (choice === 'fight') {
    const me = S.lv.guns * 1.4 + rng() * 4, them = e.strength + rng() * 3;
    if (me >= them) {
      const loot = e.kind === 'raiders' ? rint(100, 500) * e.strength : 0;
      S.credits += loot;
      S.hull -= rint(0, 8);
      log(`Victory! ${loot ? `You salvage ${loot} cr from the wreck.` : 'The sentries fall silent.'}`, 'good');
      return finishEncounter(true);
    }
    const dmg = rint(10, 20) + e.strength * 3;
    S.hull -= dmg;
    log(`Your turrets are outmatched. Hull takes ${dmg} damage.`, 'bad');
    if (S.hull <= 0) return checkEnd(), render();
    if (e.kind === 'raiders') return render(); // still in the fight
    return finishEncounter(false);
  }
  if (choice === 'flee') {
    if (rng() < 0.35 + S.lv.engine * 0.15) {
      log('Your drive core screams and you slip away.', 'good');
      return finishEncounter(false);
    }
    const dmg = rint(5, 15);
    S.hull -= dmg;
    log(`Escape failed — ${dmg} hull damage.`, 'bad');
    if (S.hull <= 0) return checkEnd(), render();
    return render();
  }
  if (choice === 'pay') {
    const toll = tribute();
    if (S.credits >= toll) {
      S.credits -= toll;
      log(`You pay ${toll} cr. ${e.kind === 'raiders' ? 'The raiders let you pass.' : 'A bribed caretaker disables the sentries.'}`);
      return finishEncounter(true);
    }
    // can't pay: raiders take cargo
    const ids = Object.keys(S.cargo);
    if (ids.length) { const g = pick(ids); log(`You can't pay. They seize your ${GOODS.find(x => x.id === g).name}.`, 'bad'); delete S.cargo[g]; }
    else log('You can\'t pay and have nothing worth taking. They leave in disgust.');
    return finishEncounter(e.kind === 'raiders');
  }
}
const tribute = () => enc.strength * 150 + 100;

function finishEncounter(success) {
  const e = enc; enc = null;
  if (e.kind === 'raiders') return arrive();
  if (success) openWarehouse(e.wh);
  view = 'search';
  render();
}

// ---------- planet: search for warehouses ----------
function search(cell) {
  const sys = here();
  if (sys.searched.includes(cell)) return;
  sys.searched.push(cell);
  passDays(1);
  const wh = sys.warehouses.find(w => w.cell === cell && !w.looted);
  if (wh) {
    log(`Behind a rusted loading door in district ${cell + 1} you find a sealed cryo warehouse!`, 'good');
    if (wh.guard > 0) return encounter('guards', wh);
    openWarehouse(wh);
  } else {
    const live = sys.warehouses.filter(w => !w.looted);
    if (S.lv.scanner > 0 && live.length) {
      const [r, c] = [Math.floor(cell / 5), cell % 5];
      const d = Math.min(...live.map(w => Math.abs(Math.floor(w.cell / 5) - r) + Math.abs(w.cell % 5 - c)));
      const word = d <= 1 ? 'BLAZING — very close' : d <= 2 ? 'warm' : d <= 4 ? 'faint' : 'cold';
      let hint = `Scanner reading: ${word}.`;
      if (S.lv.scanner >= 2) hint += ` (${d} block${d > 1 ? 's' : ''} away)`;
      log(`District ${cell + 1}: empty. ${hint}`, 'warn');
    } else {
      log(`District ${cell + 1}: abandoned stalls and dust. Nothing here.`, 'dim');
    }
  }
  checkEnd();
  render();
}

const FIRST = ['Ada', 'Bram', 'Cele', 'Dov', 'Esra', 'Finn', 'Gale', 'Hiro', 'Ines', 'Jory', 'Kael', 'Lio',
  'Mira', 'Nell', 'Oren', 'Pia', 'Quin', 'Rhea', 'Sol', 'Tova', 'Uri', 'Vale', 'Wren', 'Yara', 'Zev'];
const ROLES = ['farmer', 'engineer', 'doctor', 'teacher', 'hydrologist', 'mechanic', 'botanist', 'pilot', 'builder', 'pastor'];

function openWarehouse(wh) {
  wh.looted = true;
  let space = cryoCap() - S.pods.length, took = 0;
  for (let i = 0; i < wh.pods; i++) {
    if (space <= 0) break;
    S.pods.push({ name: `${pick(FIRST)} (${pick(ROLES)})`, integrity: 100 });
    space--; took++;
  }
  const left = wh.pods - took;
  if (left > 0) { // leave the rest for a later trip
    wh.looted = false; wh.pods = left; wh.guard = 0;
    here().searched = here().searched.filter(c => c !== wh.cell);
    log(`You load ${took} pod(s); ${left} remain — your cryo bay is full. The site is marked; return for them.`, 'warn');
  } else log(`You load ${took} cryo pod(s) aboard. Get them to Haven — and keep them powered.`, 'good');
}

// ---------- market / shipyard / cantina ----------
function buy(id, n) {
  const p = here().prices[id];
  n = Math.min(n, holdCap() - used(), Math.floor(S.credits / p));
  if (n <= 0) return;
  S.credits -= p * n; S.cargo[id] = (S.cargo[id] || 0) + n;
  render();
}
function sell(id, n) {
  const have = S.cargo[id] || 0; n = Math.min(n, have);
  if (n <= 0) return;
  const p = Math.round(here().prices[id] * 0.95);
  S.credits += p * n; S.cargo[id] = have - n;
  if (!S.cargo[id]) delete S.cargo[id];
  render();
}
const fuelPrice = () => 18;
const cellPrice = () => 25;
function buyFuel(n) {
  n = Math.min(n, tankCap() - S.fuel, Math.floor(S.credits / fuelPrice()));
  if (n > 0) { S.fuel += n; S.credits -= n * fuelPrice(); }
  render();
}
function buyCells(n) {
  n = Math.min(n, Math.floor(S.credits / cellPrice()));
  if (n > 0) { S.cells += n; S.credits -= n * cellPrice(); }
  render();
}
function repair() {
  const need = 100 - S.hull, cost = need * 12;
  const afford = Math.min(need, Math.floor(S.credits / 12));
  if (afford <= 0) return;
  S.hull += afford; S.credits -= afford * 12;
  log(`Hull repaired (+${afford}).`);
  render();
}
function upgrade(k) {
  const u = UPGRADES[k], lvl = S.lv[k] + 1, cost = u.cost(lvl);
  if (S.lv[k] >= u.max || S.credits < cost) return;
  S.credits -= cost; S.lv[k]++;
  log(`Installed ${u.name} Mk ${lvl + 1}.`, 'good');
  render();
}
function rumor() {
  if (S.credits < 60) return;
  S.credits -= 60;
  const candidates = S.systems.filter(s => s.warehouses.some(w => !w.looted) && !s.rumored);
  if (!candidates.length || rng() < .2) {
    log(pick(['A drunk miner swears the old transports were all scrapped. Useless.',
              'Talk of raider movements near the frontier. Nothing on warehouses.',
              'Someone mentions Haven pays well for revived colonists.']), 'dim');
  } else {
    const s = pick(candidates); s.rumored = true;
    const n = s.warehouses.filter(w => !w.looted).length;
    log(`A dock worker leans in: "There's ${n === 1 ? 'a sealed cold-storage site' : n + ' sealed cold-storage sites'} on <b>${esc(s.name)}</b>. Nobody goes there."`, 'good');
  }
  render();
}

// ---------- end conditions ----------
function checkEnd() {
  if (S.over) return;
  if (S.hull <= 0) { S.over = 'lose'; log('The Long Winter breaks apart. Your voyage ends here.', 'bad'); }
  else if (S.rescued >= GOAL) { S.over = 'win'; log(`Haven rejoices: ${S.rescued} colonists brought home on day ${S.day}. You have won!`, 'good'); }
  else {
    const remaining = S.systems.reduce((a, s) => a + s.warehouses.filter(w => !w.looted).reduce((b, w) => b + w.pods, 0), 0);
    if (remaining + S.pods.length + S.rescued < GOAL) { S.over = 'lose'; log('Too many sleepers have been lost. Haven cannot be saved.', 'bad'); }
  }
  if (S.over) view = 'over';
}

function distressCall() {
  // escape hatch when stranded: tow to Haven, lose cargo
  S.cargo = {}; S.fuel = 5; S.credits = Math.max(0, S.credits - 300);
  passDays(6); S.loc = 0;
  log('A colony tug answers your distress call and tows you to Haven. Your cargo pays for the trip.', 'warn');
  arrive();
}

// ---------- save / load ----------
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ S, rngState })); log('Game saved.', 'good'); }
  catch { log('Could not save (storage unavailable).', 'bad'); }
  render();
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!d) return false;
    S = d.S; rngState = d.rngState; view = S.over ? 'over' : 'orbit'; selected = null;
    log('Game loaded.', 'good'); render(); return true;
  } catch { return false; }
}

// ---------- rendering ----------
function render() {
  const sys = here();
  $('status').innerHTML = [
    ['Day', S.day], ['Credits', S.credits.toLocaleString() + ' cr'], ['Fuel', `${S.fuel}/${tankCap()}`],
    ['Hull', `<span class="${S.hull < 35 ? 'bad' : ''}">${S.hull}%</span>`], ['Cargo', `${used()}/${holdCap()}`],
    ['Pods', `${S.pods.length}/${cryoCap()}`], ['Cells', `<span class="${S.cells < S.pods.length * 3 ? 'warn' : ''}">${S.cells}</span>`],
    ['Rescued', `<span class="good">${S.rescued}/${GOAL}</span>`],
  ].map(([k, v]) => `<span>${k}: <b>${v}</b></span>`).join('');
  drawMap();
  $('panel').innerHTML = panelHTML(sys);
  const L = $('log');
  L.innerHTML = S.log.map(l => `<div class="${l.cls}"><span class="dim">[D${l.d}]</span> ${l.msg}</div>`).join('');
  L.scrollTop = L.scrollHeight;
}

function navButtons() {
  const sys = here();
  const b = (v, label, dis) => `<button ${view === v ? 'disabled' : ''} ${dis ? 'disabled' : ''} onclick="go('${v}')">${label}</button>`;
  return `<div>${b('orbit', 'Orbit')}${b('market', 'Market')}${b('shipyard', 'Shipyard', !sys.shipyard)}` +
    `${b('cantina', 'Cantina')}${b('search', 'Search Districts', S.loc === 0)}${b('ship', 'Ship & Crew')}</div>`;
}

function panelHTML(sys) {
  if (view === 'over') {
    return `<h2>${S.over === 'win' ? 'HAVEN IS SAVED' : 'VOYAGE ENDED'}</h2>
      <p>Days: ${S.day} · Rescued: ${S.rescued} · Lost: ${S.lost} · Credits: ${S.credits}</p>
      <button class="big" onclick="newGame()">New Game</button>`;
  }
  if (view === 'encounter') {
    const e = enc;
    return `<h2>${e.kind === 'raiders' ? 'RAIDER INTERCEPT' : 'WAREHOUSE SENTRIES'}</h2>
      <p>Threat level <b class="bad">${e.strength}</b>. Your turrets: Mk ${S.lv.guns + 1}. Drive: Mk ${S.lv.engine + 1}. Hull ${S.hull}%.</p>
      <button class="big" onclick="resolveEncounter('fight')">Fight</button>
      <button class="big" onclick="resolveEncounter('flee')">${e.kind === 'raiders' ? 'Flee' : 'Retreat'}</button>
      <button class="big" onclick="resolveEncounter('pay')">${e.kind === 'raiders' ? 'Pay tribute' : 'Bribe caretaker'} (${tribute()} cr)</button>`;
  }
  let h = `<h2>${esc(sys.name)} <span class="dim">— ${sys.type}${S.loc === 0 ? ' · colony home' : ''}</span></h2>${navButtons()}`;

  if (view === 'orbit') {
    h += `<h3>Navigation</h3>`;
    if (selected != null && selected !== S.loc) {
      const d = S.systems[selected];
      const f = jumpFuel(sys, d), days = jumpDays(sys, d);
      h += `<p>Target: <b>${esc(d.name)}</b> (${d.visited ? d.type : 'unexplored'})${d.rumored ? ' <span class="good">· rumored warehouse</span>' : ''}<br>
        Fuel ${f} · ${days} day(s)${S.pods.length ? ` · uses ~${days * S.pods.length} power cells` : ''}</p>
        <button class="big" ${S.fuel < f ? 'disabled' : ''} onclick="jump(${selected})">Jump</button>`;
    } else h += `<p class="dim">Select a destination on the star map.</p>`;
    const reachable = S.systems.some((s, i) => i !== S.loc && jumpFuel(sys, s) <= S.fuel);
    if (!reachable && S.credits < fuelPrice() * 3) h += `<p class="bad">You're stranded.</p><button onclick="distressCall()">Send distress call</button>`;
    h += `<h3>Captain's log</h3><p class="dim">Haven needs ${GOAL - S.rescued} more colonists. ` +
      `Known sites: ${S.systems.filter(s => s.rumored && s.warehouses.some(w => !w.looted)).map(s => esc(s.name)).join(', ') || 'none — visit a cantina'}.</p>
      <button onclick="save()">Save</button><button onclick="load()">Load</button><button onclick="if(confirm('Start over?'))newGame()">New Game</button>`;
  }

  if (view === 'market') {
    h += `<h3>Commodity Exchange</h3><table><tr><th>Good</th><th>Buy</th><th>Sell</th><th>Held</th><th></th></tr>`;
    for (const g of GOODS) {
      const p = sys.prices[g.id], have = S.cargo[g.id] || 0;
      const cls = p < g.base * .8 ? 'good' : p > g.base * 1.25 ? 'warn' : '';
      h += `<tr><td>${g.name}</td><td class="${cls}">${p}</td><td>${Math.round(p * .95)}</td><td>${have}</td><td>
        <button onclick="buy('${g.id}',1)">+1</button><button onclick="buy('${g.id}',5)">+5</button><button onclick="buy('${g.id}',999)">Max</button>
        <button ${have ? '' : 'disabled'} onclick="sell('${g.id}',1)">-1</button><button ${have ? '' : 'disabled'} onclick="sell('${g.id}',999)">All</button></td></tr>`;
    }
    h += `</table><p class="dim">Green = cheap here, amber = in demand. ${sys.type} worlds: ` +
      `${GOODS.filter(g => TYPES[sys.type][g.id] < .8).map(g => g.name).join(', ')} are local exports.</p>`;
  }

  if (view === 'shipyard') {
    h += `<h3>Supplies</h3>
      <p>Fuel ${fuelPrice()} cr/unit <button onclick="buyFuel(5)">+5</button><button onclick="buyFuel(999)">Fill</button></p>
      <p>Power cells ${cellPrice()} cr <button onclick="buyCells(5)">+5</button><button onclick="buyCells(20)">+20</button></p>
      <p>Hull repair 12 cr/% <button ${S.hull >= 100 ? 'disabled' : ''} onclick="repair()">Repair</button></p>
      <h3>Upgrades</h3><table>`;
    for (const [k, u] of Object.entries(UPGRADES)) {
      const lv = S.lv[k], maxed = lv >= u.max, cost = u.cost(lv + 1);
      h += `<tr><td>${u.name} Mk ${lv + 1}<br><span class="dim">${u.desc}</span></td><td>
        ${maxed ? '<span class="dim">MAX</span>' : `<button ${S.credits < cost ? 'disabled' : ''} onclick="upgrade('${k}')">${cost} cr</button>`}</td></tr>`;
    }
    h += `</table>`;
  }

  if (view === 'cantina') {
    h += `<h3>The Cantina</h3><p>Smoke, cheap synth-ale, and people who know things.</p>
      <button ${S.credits < 60 ? 'disabled' : ''} onclick="rumor()">Buy a round & ask about cold storage (60 cr)</button>
      <h3>Notice board</h3><p class="dim">${esc(pick([
        'WANTED: haulers for medicine to frontier worlds. Pays well.',
        'Haven colony office: we pay 400 cr per revived colonist.',
        'Raiders active along long jumps. Travel armed.',
        'Mining worlds starving for grain. Bring food.',
        'Tech worlds sell electronics cheap — frontier pays double.']))}</p>`;
  }

  if (view === 'search') {
    if (S.loc === 0) h += `<p>Haven has no hidden warehouses — this is where you deliver the sleepers.</p>`;
    else {
      h += `<h3>City Districts</h3><p class="dim">Each search takes 1 day. ${S.lv.scanner ? 'Your scanner reports proximity to cold storage.' : 'Without a Deep Scanner you search blind.'}</p><div class="grid">`;
      for (let c = 0; c < 25; c++) {
        const done = sys.searched.includes(c);
        const found = sys.warehouses.find(w => w.cell === c && w.looted);
        h += `<button ${done ? 'disabled' : ''} onclick="search(${c})">${found ? '❄' : done ? '·' : c + 1}</button>`;
      }
      h += `</div>`;
    }
  }

  if (view === 'ship') {
    h += `<h3>Long Winter — cargo</h3><p>${Object.entries(S.cargo).map(([k, v]) => `${GOODS.find(g => g.id === k).name} ×${v}`).join(', ') || 'Empty hold.'}</p>
      <h3>Cryo bay (${S.pods.length}/${cryoCap()})</h3>`;
    h += S.pods.length ? '<table>' + S.pods.map(p => `<tr><td>${esc(p.name)}</td><td class="${p.integrity < 50 ? 'bad' : 'good'}">${p.integrity}%</td></tr>`).join('') + '</table>'
      : '<p class="dim">No sleepers aboard.</p>';
    h += `<p>Power cells: ${S.cells} (${S.pods.length ? Math.floor(S.cells / S.pods.length) + ' days of life support' : 'idle'})</p>
      <h3>Systems</h3><p>${Object.entries(UPGRADES).map(([k, u]) => `${u.name} Mk ${S.lv[k] + 1}`).join(' · ')}</p>
      <p class="dim">Rescued ${S.rescued} · Lost ${S.lost}</p>`;
  }
  return h;
}

function go(v) { view = v; render(); }

// ---------- star map ----------
const canvas = $('map'), ctx = canvas.getContext('2d');
const bgStars = Array.from({ length: 160 }, () => [Math.random() * 520, Math.random() * 520, Math.random()]);
const TYPE_COLOR = { Agricultural: '#7ee081', Mining: '#c9a26b', Industrial: '#9aa7b8', 'High-Tech': '#6fc3ff', Frontier: '#ff9f6b', Resort: '#e58bff' };

function drawMap() {
  ctx.fillStyle = '#02040a'; ctx.fillRect(0, 0, 520, 520);
  for (const [x, y, b] of bgStars) { ctx.fillStyle = `rgba(200,220,255,${b * .5})`; ctx.fillRect(x, y, 1, 1); }
  const cur = here();
  // range ring
  const range = S.fuel * (35 + S.lv.engine * 8);
  ctx.strokeStyle = 'rgba(95,240,208,.25)'; ctx.setLineDash([4, 6]);
  ctx.beginPath(); ctx.arc(cur.x, cur.y, range, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  if (selected != null) {
    const t = S.systems[selected];
    ctx.strokeStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(cur.x, cur.y); ctx.lineTo(t.x, t.y); ctx.stroke();
  }
  S.systems.forEach((s, i) => {
    ctx.fillStyle = i === 0 ? '#5ff0d0' : s.visited ? TYPE_COLOR[s.type] : '#556';
    ctx.beginPath(); ctx.arc(s.x, s.y, i === 0 ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    if (s.rumored && s.warehouses.some(w => !w.looted)) {
      ctx.strokeStyle = '#bfefff'; ctx.beginPath(); ctx.arc(s.x, s.y, 10, 0, Math.PI * 2); ctx.stroke();
    }
    if (i === S.loc) { ctx.strokeStyle = '#fff'; ctx.strokeRect(s.x - 11, s.y - 11, 22, 22); }
    if (i === selected) { ctx.strokeStyle = '#ffb347'; ctx.beginPath(); ctx.arc(s.x, s.y, 14, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = '#cfe8ff'; ctx.font = '11px Courier New';
    ctx.fillText(s.name + (s.rumored && s.warehouses.some(w => !w.looted) ? ' ❄' : ''), s.x + 9, s.y - 8);
  });
}

canvas.addEventListener('click', ev => {
  if (S.over || view === 'encounter') return;
  const r = canvas.getBoundingClientRect();
  const x = (ev.clientX - r.left) * 520 / r.width, y = (ev.clientY - r.top) * 520 / r.height;
  let best = null, bd = 25;
  S.systems.forEach((s, i) => { const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = i; } });
  if (best != null) { selected = best; view = 'orbit'; render(); }
});

if (!load()) newGame();
