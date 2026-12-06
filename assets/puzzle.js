// Правила игры в миниатюре (TrafficCore): машина уезжает, если путь до края стоянки свободен
// и есть пустая стоянка; первый пассажир очереди садится в машину своего цвета; полная машина уезжает.
// Чистые функции: состояние не меняется, tap возвращает новое и список событий для анимации.

export const SIZE = 6;
export const SLOTS = 4;
// Мест меньше, чем в игре (4 / 6 / 10): очередь демо остаётся короткой.
export const KINDS = Object.freeze({
  car: Object.freeze({ length: 2, seats: 2 }),
  van: Object.freeze({ length: 2, seats: 3 }),
  bus: Object.freeze({ length: 3, seats: 4 }),
});
export const DIRS = Object.freeze({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] });

/** Клетки машины: голова (x, y) и корпус позади неё. */
export function cells(vehicle) {
  const [dx, dy] = DIRS[vehicle.dir];
  return Array.from({ length: KINDS[vehicle.kind].length }, (_, i) => [vehicle.x - dx * i, vehicle.y - dy * i]);
}

/** Клетки перед головой до края стоянки. */
export function sweep(vehicle) {
  const [dx, dy] = DIRS[vehicle.dir], path = [];
  for (let x = vehicle.x + dx, y = vehicle.y + dy; x >= 0 && y >= 0 && x < SIZE && y < SIZE; x += dx, y += dy) path.push([x, y]);
  return path;
}

/** Первая машина на пути или null. */
export function blocker(lot, vehicle) {
  for (const [x, y] of sweep(vehicle)) {
    const hit = lot.find(other => other !== vehicle && cells(other).some(([cx, cy]) => cx === x && cy === y));
    if (hit) return hit;
  }
  return null;
}

export function start(level) {
  return Object.freeze({ lot: level.vehicles, slots: Array(SLOTS).fill(null), queue: level.queue, next: 0, status: 'play' });
}

function board(state, events) {
  const slots = [...state.slots];
  let next = state.next;
  for (; next < state.queue.length; next++) {
    const color = state.queue[next], at = slots.findIndex(s => s && s.color === color && s.free > 0);
    if (at < 0) break;
    slots[at] = { ...slots[at], free: slots[at].free - 1 };
    events.push({ type: 'board', slot: at, color, passenger: next });
    if (slots[at].free === 0) { events.push({ type: 'depart', slot: at, id: slots[at].id }); slots[at] = null; }
  }
  return { ...state, slots, next };
}

function verdict(state) {
  const waiting = state.next < state.queue.length;
  if (!waiting && state.lot.length === 0 && state.slots.every(s => s === null)) return 'win';
  const front = state.queue[state.next], fits = state.slots.some(s => s && s.color === front);
  if (waiting && !fits && (state.slots.every(Boolean) || state.lot.length === 0)) return 'lose';
  return 'play';
}

/** Нажатие на машину id. Возвращает { state, events }. */
export function tap(state, id) {
  const vehicle = state.lot.find(v => v.id === id);
  if (state.status !== 'play' || !vehicle) return { state, events: [] };
  const wall = blocker(state.lot, vehicle);
  if (wall) return { state, events: [{ type: 'blocked', id, by: wall.id }] };
  const slot = state.slots.indexOf(null);
  if (slot < 0) return { state, events: [{ type: 'full', id }] };
  const slots = state.slots.map((s, i) => i === slot ? { id, color: vehicle.color, free: KINDS[vehicle.kind].seats } : s);
  const events = [{ type: 'leave', id, slot }];
  const boarded = board({ ...state, lot: state.lot.filter(v => v !== vehicle), slots }, events);
  const status = verdict(boarded);
  if (status !== 'play') events.push({ type: status });
  return { state: Object.freeze({ ...boarded, status }), events };
}

const v = (id, color, kind, x, y, dir) => Object.freeze({ id, color, kind, x, y, dir });

export const LEVEL = Object.freeze({
  vehicles: Object.freeze([
    v('a', 'red', 'car', 0, 0, 'up'),
    v('b', 'blue', 'car', 2, 0, 'right'),
    v('c', 'yellow', 'bus', 3, 2, 'down'),
    v('d', 'green', 'car', 2, 4, 'left'),
    v('e', 'red', 'car', 1, 4, 'down'),
    v('f', 'yellow', 'car', 5, 3, 'up'),
    v('g', 'purple', 'car', 4, 1, 'left'),
    v('h', 'blue', 'van', 4, 5, 'right'),
    v('i', 'purple', 'bus', 2, 2, 'right'),
  ]),
  queue: Object.freeze(['red', 'blue', 'red', 'blue', 'blue', 'red', 'green', 'red', 'green', 'yellow', 'yellow', 'yellow',
    'blue', 'blue', 'purple', 'yellow', 'purple', 'purple', 'yellow', 'purple', 'purple', 'yellow', 'purple']),
});
