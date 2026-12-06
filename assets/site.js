import { LEVEL, SIZE, KINDS, DIRS, cells, sweep, start, tap } from './puzzle.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wait = ms => new Promise(done => setTimeout(done, ms));
const still = matchMedia('(prefers-reduced-motion: reduce)');
const docTop = el => el.getBoundingClientRect().top + scrollY;
/** The page's language's texts (build.py); {0}, {1} are filled by fmt. */
const T = JSON.parse($('#texts').textContent);
const fmt = (text, ...args) => text.replace(/\{(\d)\}/g, (_, i) => args[i]);

/* Language: remember the choice, close the list on an outside click */
$$('.langs a').forEach(a => a.addEventListener('click', () => { try { localStorage.setItem('lang', a.hreflang); } catch { /* storage is blocked: nothing to remember */ } }));
const langList = $('.lang');
if (langList) document.addEventListener('click', e => { if (!langList.contains(e.target)) langList.open = false; });

/* ---------- Parallax: an element sits at its natural place when centred on screen (hero: when the page is at the top) ---------- */
const hero = $('.hero');
const layers = $$('[data-y],[data-x],[data-m]').map(el => ({
  el, y: +el.dataset.y || 0, x: +el.dataset.x || 0, m: +el.dataset.m || 0, hero: hero.contains(el), c: 0, h: 0, near: false, was: '',
}));
let vh = innerHeight, reach = 1, pos = scrollY, aim = scrollY, px = 0, py = 0, tx = 0, ty = 0, busy = false;

function move(item, near, transform) {
  if (item.near !== near) { item.near = near; item.el.style.willChange = near ? 'transform' : ''; }
  if (near && item.was !== transform) { item.was = transform; item.el.style.transform = transform; }
}
function measure() {
  vh = innerHeight; reach = Math.min(1, innerWidth / 1300) ** 2;
  layers.forEach(l => { l.el.style.transform = ''; l.was = ''; l.h = l.el.offsetHeight; l.c = docTop(l.el) + l.h / 2; });
  drive.measure();
  paint();
}
function paint() {
  const mid = pos + vh / 2;
  progressBar.style.transform = `scaleX(${clamp(pos / (document.documentElement.scrollHeight - vh), 0, 1).toFixed(4)})`;
  drive.paint(pos);
  if (still.matches) return;
  layers.forEach(l => {
    const d = l.hero ? pos : mid - l.c;
    const near = l.hero ? pos < vh * 1.4 : Math.abs(d) < vh * 1.1 + l.h / 2;
    move(l, near, near ? `translate3d(${(d * l.x + px * l.m * reach).toFixed(1)}px, ${(d * l.y + py * l.m * .5 * reach).toFixed(1)}px, 0)` : '');
  });
}
function tick() {
  pos += (aim - pos) * .18; px += (tx - px) * .08; py += (ty - py) * .08;
  const done = Math.abs(aim - pos) < .3 && Math.abs(tx - px) + Math.abs(ty - py) < .002;
  if (done) pos = aim;
  paint();
  busy = !done || drive.moving();
  if (busy) requestAnimationFrame(tick);
}
const wake = () => { if (!busy) { busy = true; requestAnimationFrame(tick); } };
const progressBar = $('#progress');

/* ---------- Horizontal drive: vertical scroll moves the road; the dashboard shows distance and speed ---------- */
const drive = (() => {
  const section = $('#city'), track = $('#track'), far = $('.d-far'), mid = $('.d-mid'), lines = $('.asphalt .lines'), car = $('.hero-car');
  const odo = $('#odo'), speedOut = $('#speed'), KM = 12.4;
  let top = 0, span = 1, width = 1, last = 0, lastTime = performance.now(), speed = 0, shown = { odo: '', speed: '' };
  return {
    measure() { top = docTop(section); span = section.offsetHeight - innerHeight; width = track.scrollWidth - innerWidth; },
    moving: () => speed > .5,
    paint(y) {
      const p = clamp((y - top) / span, 0, 1), now = performance.now(), dt = Math.max(1, now - lastTime);
      speed += (clamp(Math.abs(p - last) * KM / (dt / 3.6e6) / 40, 0, 240) - speed) * .12;
      last = p; lastTime = now;
      if (y < top - innerHeight || y > top + span + innerHeight) return;
      track.style.transform = `translate3d(${(-p * width).toFixed(1)}px,0,0)`;
      far.style.backgroundPositionX = `${(-p * 500).toFixed(1)}px`;
      mid.style.backgroundPositionX = `${(-p * 1400).toFixed(1)}px`;
      lines.style.backgroundPositionX = `${(-p * 6000).toFixed(1)}px`;
      car.style.setProperty('--spin', `${(p * 7200).toFixed(0)}deg`);
      car.style.translate = `0 ${speed > 1 ? (Math.sin(now / 60) * 1.5).toFixed(1) : 0}px`;
      const o = (p * KM).toFixed(1), s = String(Math.round(speed));
      if (o !== shown.odo) odo.textContent = shown.odo = o;
      if (s !== shown.speed) speedOut.textContent = shown.speed = s;
    },
  };
})();

addEventListener('scroll', () => { aim = scrollY; wake(); }, { passive: true });
addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' && scrollY < vh * 1.4) { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / vh * 2 - 1; wake(); }
}, { passive: true });
new ResizeObserver(() => requestAnimationFrame(measure)).observe(document.body);

/* ---------- Rain over the hero, drawn only while the hero is on screen ---------- */
(() => {
  const canvas = $('#rain'), ctx = canvas.getContext('2d');
  let drops = [], running = false, w = 0, h = 0;
  function size() {
    const ratio = Math.min(devicePixelRatio, 2);
    w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * ratio; canvas.height = h * ratio; ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drops = Array.from({ length: Math.round(w * h / 9000) }, () => ({ x: Math.random() * w, y: Math.random() * h, l: 10 + Math.random() * 18, v: 9 + Math.random() * 9, a: .15 + Math.random() * .35 }));
  }
  function frame() {
    if (!running) return;
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    for (const d of drops) {
      ctx.strokeStyle = `rgba(170, 220, 255, ${d.a})`;
      ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * .18, d.y + d.l); ctx.stroke();
      d.y += d.v; d.x -= d.v * .18;
      if (d.y > h) { d.y = -d.l; d.x = Math.random() * (w + 60); }
    }
    requestAnimationFrame(frame);
  }
  new IntersectionObserver(([e]) => {
    const on = e.isIntersecting && !still.matches;
    if (on && !running) { running = true; size(); requestAnimationFrame(frame); } else if (!on) running = false;
  }).observe(hero);
  addEventListener('resize', () => running && size());
})();

/* ---------- Demo puzzle ---------- */
const demo = (() => {
  const lot = $('#lot'), slotsEl = $('#slots'), queueEl = $('#queue'), say = $('#say');
  const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 10h-5v8H9v-8H4z" fill="currentColor"/></svg>';
  const ROT = { up: 0, right: 90, down: 180, left: 270 };
  let state, buttons = new Map(), slotEls = [], dots = [], busy = false, run = 0;

  const kColor = c => `var(--${c})`;
  function message(text, tone = '') { say.textContent = text; say.className = tone; }

  function build() {
    run++; busy = false; state = start(LEVEL);
    lot.replaceChildren(); buttons = new Map();
    for (const v of state.lot) {
      const xs = cells(v).map(c => c[0]), ys = cells(v).map(c => c[1]), b = document.createElement('button');
      b.type = 'button'; b.className = 'veh'; b.style.setProperty('--k', kColor(v.color));
      Object.assign(b.style, { left: `calc(var(--c) * ${Math.min(...xs)})`, top: `calc(var(--c) * ${Math.min(...ys)})`,
        width: `calc(var(--c) * ${Math.max(...xs) - Math.min(...xs) + 1})`, height: `calc(var(--c) * ${Math.max(...ys) - Math.min(...ys) + 1})` });
      b.innerHTML = `<span class="body">${ARROW}</span>`;
      $('svg', b).style.rotate = `${ROT[v.dir]}deg`;
      b.setAttribute('aria-label', fmt(T.vehicle, T.color[v.kind][v.color], T.kind[v.kind], T.dir[v.dir]));
      b.addEventListener('click', () => { touched = true; press(v.id); });
      lot.append(b); buttons.set(v.id, b);
    }
    slotEls = state.slots.map((_, i) => { const el = document.createElement('div'); el.className = 'slot'; el.dataset.name = `P${i + 1}`; return el; });
    slotsEl.replaceChildren(...slotEls);
    queueEl.replaceChildren(...(dots = state.queue.map(c => { const i = document.createElement('i'); i.style.setProperty('--k', kColor(c)); return i; })));
    message(T.start);
  }

  function fillSlot(i, color, seats) {
    const mini = document.createElement('div');
    mini.className = 'mini'; mini.style.setProperty('--k', kColor(color));
    mini.innerHTML = '<i></i>'.repeat(seats);
    slotEls[i].replaceChildren(mini);
  }
  async function play(events, token) {
    for (const e of events) {
      if (token !== run) return;
      switch (e.type) {
        case 'leave': {
          const v = LEVEL.vehicles.find(x => x.id === e.id), [dx, dy] = DIRS[v.dir], b = buttons.get(e.id);
          b.style.transform = `translate(calc(var(--c) * ${dx * SIZE}), calc(var(--c) * ${dy * SIZE}))`;
          b.classList.add('gone');
          await wait(still.matches ? 0 : 380);
          fillSlot(e.slot, v.color, KINDS[v.kind].seats);
          await wait(still.matches ? 0 : 250);
          break;
        }
        case 'board': {
          dots[e.passenger].classList.add('gone');
          const seat = $$('.mini i:not(.full)', slotEls[e.slot])[0];
          seat?.classList.add('full');
          await wait(still.matches ? 0 : 110);
          break;
        }
        case 'depart':
          $('.mini', slotEls[e.slot])?.classList.add('depart');
          await wait(still.matches ? 0 : 400);
          slotEls[e.slot].replaceChildren();
          break;
        case 'blocked': {
          const b = buttons.get(e.id), hit = buttons.get(e.by), v = LEVEL.vehicles.find(x => x.id === e.id);
          b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); hit.classList.add('hit');
          sweep(v).forEach(([x, y]) => { const r = document.createElement('i'); r.className = 'ray'; r.style.left = `calc(var(--c) * ${x})`; r.style.top = `calc(var(--c) * ${y})`; lot.append(r); setTimeout(() => r.remove(), 700); });
          message(T.blocked);
          await wait(600); hit.classList.remove('hit');
          break;
        }
        case 'full':
          slotsEl.classList.add('flash'); buttons.get(e.id).classList.add('shake');
          message(T.full, 'lose');
          await wait(500); slotsEl.classList.remove('flash'); buttons.get(e.id).classList.remove('shake');
          break;
        case 'win': message(T.win, 'win'); break;
        case 'lose': message(T.lose, 'lose'); break;
        default: throw new Error(`unknown event ${e.type}`);
      }
    }
  }
  async function press(id) {
    if (busy) return;
    busy = true; $$('.veh.cue', lot).forEach(b => b.classList.remove('cue'));
    const token = run, result = tap(state, id);
    state = result.state;
    if (result.events[0]?.type === 'leave' && state.status === 'play') message(T.leaving);
    await play(result.events, token);
    if (token !== run) return;
    if (state.status === 'play' && result.events[0]?.type === 'leave') message(fmt(T.left, state.lot.length));
    busy = false;
  }

  /** Move on a winning path from the current state, or null. The state space is small enough for a memoised search. */
  function hint() {
    const dead = new Set();
    const key = s => s.lot.map(v => v.id).join('') + '|' + s.slots.map(x => x ? x.id + x.free : '-').join('') + '|' + s.next;
    function solve(s) {
      if (s.status === 'win') return [];
      if (s.status === 'lose' || dead.has(key(s))) return null;
      for (const v of s.lot) {
        const r = tap(s, v.id);
        if (r.state === s) continue;
        const rest = solve(r.state);
        if (rest) return [v.id, ...rest];
      }
      dead.add(key(s));
      return null;
    }
    return solve(state)?.[0] ?? null;
  }

  $('#reset').addEventListener('click', () => { touched = true; build(); });
  $('#hint').addEventListener('click', () => {
    touched = true;
    if (busy || state.status !== 'play') return;
    const id = hint();
    if (id) { buttons.get(id).classList.add('cue'); message(T.tryLit); }
    else message(T.stuck, 'lose');
  });

  /* Scripted steps run until the visitor touches the board themselves */
  let touched = false;
  const SCRIPTS = [
    { text: T.tour[0], taps: ['a'] },
    { text: T.tour[1], taps: ['b', 'b'] },
    { text: T.tour[2], taps: ['a', 'h', 'e'] },
    { text: T.tour[3], taps: ['a', 'e', 'd', 'h'] },
  ];
  async function script(step) {
    if (touched) return;
    build();
    const token = run, s = SCRIPTS[step];
    if (!s) { message(T.yourMove); return; }
    message(s.text);
    for (const id of s.taps) {
      await wait(900);
      if (token !== run || touched) return;
      buttons.get(id)?.classList.add('cue');
      await wait(600);
      if (token !== run || touched) return;
      await press(id);
    }
  }
  build();
  return { script };
})();

/* Steps of the rules: the one in the middle of the screen is active */
(() => {
  const steps = $$('.step');
  let current = -1;
  const io = new IntersectionObserver(es => es.filter(e => e.isIntersecting).forEach(e => {
    const step = +e.target.dataset.step;
    steps.forEach(s => s.classList.toggle('off', s !== e.target));
    if (step !== current) { current = step; demo.script(step); }
  }), { rootMargin: matchMedia('(max-width: 900px)').matches ? '-70% 0px -25% 0px' : '-45% 0px -45% 0px' });
  steps.forEach(s => io.observe(s));
})();

/* ---------- Fleet: colour swatches and tilt ---------- */
(() => {
  const COLORS = ['blue', 'red', 'green', 'yellow', 'purple', 'orange'].map(c => [c, T.swatch[c]]);
  const box = $('#swatches'), cards = $('.cards');
  const buttons = COLORS.map(([color, label], i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', label); b.setAttribute('aria-checked', String(i === 0));
    b.style.setProperty('--k', `var(--${color})`);
    b.addEventListener('click', () => { buttons.forEach(o => o.setAttribute('aria-checked', String(o === b))); cards.style.setProperty('--k', `var(--${color})`); });
    return b;
  });
  box.append(...buttons);
  $$('[data-tilt]').forEach(card => {
    card.addEventListener('pointermove', e => {
      if (still.matches || e.pointerType !== 'mouse') return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - .5) * 16}deg`);
      card.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - .5) * -16}deg`);
    });
    card.addEventListener('pointerleave', () => { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
  });
})();

/* ---------- Reveal and count-up ---------- */
(() => {
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    e.target.classList.add('in');
    const end = +e.target.dataset.count;
    if (!end || still.matches) return;
    const t0 = performance.now(), D = 900;
    const step = now => { const k = clamp((now - t0) / D, 0, 1); e.target.textContent = Math.round(end * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }), { threshold: .3 });
  $$('.reveal,[data-count]').forEach(el => io.observe(el));
})();

measure();
