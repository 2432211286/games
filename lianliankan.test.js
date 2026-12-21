const test = require('node:test');
const assert = require('node:assert/strict');
const { canConnect, findPair, reshuffle, newBoard } = require('./lianliankan.js');

test('only unobstructed horizontal and vertical pairs connect', () => {
  const board = Array(48).fill(null);
  board[0] = board[3] = board[16] = board[9] = '🐱';
  assert.equal(canConnect(board, 0, 3), true);
  assert.equal(canConnect(board, 3, 0), true);
  assert.equal(canConnect(board, 0, 16), true);
  assert.equal(canConnect(board, 16, 0), true);
  assert.equal(canConnect(board, 0, 9), false);
  assert.equal(canConnect(board, 0, 0), false);
  board[1] = '🐶';
  assert.equal(canConnect(board, 0, 3), false);
  board[8] = '🐶';
  assert.equal(canConnect(board, 0, 16), false);
  assert.equal(canConnect(board, 0, 1), false);
});

test('new boards have 48 tiles, even counts and a legal move', () => {
  for (let i = 0; i < 100; i++) {
    const board = newBoard();
    assert.equal(board.length, 48);
    const counts = new Map();
    for (const animal of board) counts.set(animal, (counts.get(animal) || 0) + 1);
    assert.equal(counts.size, 8);
    for (const count of counts.values()) assert.equal(count % 2, 0);
    const pair = findPair(board);
    assert.ok(pair && canConnect(board, ...pair));
  }
});

test('reshuffling preserves animals and guarantees a move even for diagonal positions', () => {
  const board = Array(48).fill(null);
  board[0] = board[9] = '🐱';
  const shuffled = reshuffle(board);
  assert.deepEqual(shuffled.filter(Boolean).sort(), ['🐱', '🐱']);
  assert.ok(findPair(shuffled));
  const mixed = newBoard();
  const pair = findPair(mixed);
  mixed[pair[0]] = mixed[pair[1]] = null;
  const result = reshuffle(mixed);
  assert.deepEqual(result.filter(Boolean).sort(), mixed.filter(Boolean).sort());
  assert.ok(findPair(result));
});

// Exercise the page controller with a small DOM and a controllable clock.
function makePage() {
  const vm = require('node:vm');
  const fs = require('node:fs');
  class Element {
    constructor() { this.children = []; this.attrs = {}; this.events = {}; this.classes = new Set(); this.style = {}; }
    get classList() { return { toggle: (name, on) => on ? this.classes.add(name) : this.classes.delete(name) }; }
    append(child) { this.children.push(child); }
    replaceChildren() { this.children = []; }
    setAttribute(key, value) { this.attrs[key] = value; }
    addEventListener(type, fn) { this.events[type] = fn; }
    click() { if (!this.disabled) this.events.click?.(); }
    querySelectorAll() { return this.children.filter(child => child.tag === 'button'); }
    getBoundingClientRect() { return { left: 0, top: 0, width: 50, height: 50 }; }
    remove() {}
  }
  const ids = Object.fromEntries(['board','board-wrap','connection','lines','score','time','remaining','status','start','hint','restart'].map(id => [id, new Element()]));
  let now = 0, serial = 0;
  const timers = new Map();
  const schedule = (fn, delay, repeat) => { const id = ++serial; timers.set(id, { fn, delay, repeat, at: now + delay }); return id; };
  const document = { getElementById: id => ids[id], createElement: tag => Object.assign(new Element(), { tag }), body: new Element() };
  vm.runInNewContext(fs.readFileSync(require.resolve('./lianliankan.js'), 'utf8'), {
    document, performance: { now: () => now },
    setInterval: (fn, delay) => schedule(fn, delay, true), clearInterval: id => timers.delete(id),
    setTimeout: (fn, delay) => schedule(fn, delay, false), clearTimeout: id => timers.delete(id)
  });
  function advance(ms) {
    const target = now + ms;
    while (true) {
      const next = [...timers.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      const [id, timer] = next; now = timer.at;
      if (timer.repeat) timer.at += timer.delay; else timers.delete(id);
      timer.fn();
    }
    now = target;
  }
  return { ids, advance };
}

test('page supports hints, scoring, automatic shuffling and winning', () => {
  const { ids, advance } = makePage();
  ids.start.click();
  for (let i = 0; i < 24; i++) {
    ids.hint.click();
    const pair = ids.board.children.filter(tile => tile.classes.has('hint'));
    assert.equal(pair.length, 2);
    pair[0].click();
    const selected = ids.board.children.findIndex(tile => tile.classes.has('selected'));
    const other = ids.board.children.findIndex((tile, index) => index !== selected && tile.textContent === ids.board.children[selected].textContent && !tile.disabled && (() => {
      const values = ids.board.children.map(child => child.tag === 'button' ? child.textContent : null);
      return canConnect(values, selected, index);
    })());
    assert.ok(other >= 0);
    ids.board.children[other].click();
    advance(300);
  }
  assert.equal(ids.score.textContent, '100 / 100');
  assert.equal(ids.remaining.textContent, 0);
  assert.match(ids.status.textContent, /恭喜通关/);
});

test('timeout and restart reset the game', () => {
  const { ids, advance } = makePage();
  ids.start.click();
  advance(60000);
  assert.equal(ids.time.textContent, '0 秒');
  assert.match(ids.status.textContent, /时间到/);
  ids.restart.click();
  assert.equal(ids.time.textContent, '60 秒');
  assert.equal(ids.score.textContent, '0 / 100');
  assert.equal(ids.remaining.textContent, 48);
});
