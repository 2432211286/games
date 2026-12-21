(() => {
  'use strict';
  const ROWS = 6, COLS = 8, SIZE = ROWS * COLS;
  const animals = ['🐶','🐱','🐼','🐰','🦊','🐸','🐯','🐨'];

  function canConnect(cells, a, b) {
    if (a === b || !cells[a] || cells[a] !== cells[b]) return false;
    const ar = Math.floor(a / COLS), ac = a % COLS;
    const br = Math.floor(b / COLS), bc = b % COLS;
    if (ar !== br && ac !== bc) return false;
    const step = ar === br ? Math.sign(bc - ac) : Math.sign(br - ar) * COLS;
    for (let i = a + step; i !== b; i += step) if (cells[i]) return false;
    return true;
  }

  function findPair(cells) {
    for (let a = 0; a < SIZE; a++) {
      if (!cells[a]) continue;
      for (let b = a + 1; b < SIZE; b++) if (canConnect(cells, a, b)) return [a, b];
    }
    return null;
  }

  function shuffle(values) {
    for (let i = values.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [values[i], values[j]] = [values[j], values[i]];
    }
    return values;
  }

  function reshuffle(cells) {
    const positions = cells.flatMap((value, index) => value ? [index] : []);
    const values = positions.map(index => cells[index]);
    if (values.length < 2) return cells.slice();
    for (let attempt = 0; attempt < 40; attempt++) {
      const candidate = Array(SIZE).fill(null);
      shuffle(values.slice()).forEach((value, i) => { candidate[positions[i]] = value; });
      if (findPair(candidate)) return candidate;
    }
    // If the remaining positions cannot form a straight line, repack them.
    const packed = Array(SIZE).fill(null);
    const mixed = shuffle(values.slice());
    const match = mixed.findIndex((value, index) => index > 0 && value === mixed[0]);
    [mixed[1], mixed[match]] = [mixed[match], mixed[1]];
    mixed.forEach((value, i) => { packed[i] = value; });
    return packed;
  }

  function newBoard() {
    return reshuffle(shuffle(animals.flatMap(animal => Array(6).fill(animal))));
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { canConnect, findPair, reshuffle, newBoard };
    return;
  }

  const board = document.getElementById('board');
  const wrap = document.getElementById('board-wrap');
  const line = document.getElementById('connection');
  const svg = document.getElementById('lines');
  const scoreEl = document.getElementById('score');
  const timeEl = document.getElementById('time');
  const remainingEl = document.getElementById('remaining');
  const status = document.getElementById('status');
  const start = document.getElementById('start');
  const hint = document.getElementById('hint');
  const restart = document.getElementById('restart');
  let cells = newBoard(), selected = null, hinted = [], points = 0;
  let state = 'ready', deadline = 0, clock = null, pending = null, busy = false;

  function updateStats() {
    scoreEl.textContent = `${points} / 100`;
    remainingEl.textContent = cells.filter(Boolean).length;
  }

  function render() {
    board.replaceChildren();
    cells.forEach((animal, index) => {
      const tile = document.createElement(animal ? 'button' : 'span');
      if (!animal) { tile.className = 'empty'; board.append(tile); return; }
      tile.type = 'button';
      tile.className = 'tile';
      tile.textContent = animal;
      tile.setAttribute('aria-label', `${animal}，第 ${Math.floor(index / COLS) + 1} 行第 ${index % COLS + 1} 列`);
      tile.disabled = state !== 'playing' || busy;
      tile.classList.toggle('selected', selected === index);
      tile.classList.toggle('hint', hinted.includes(index));
      tile.setAttribute('aria-pressed', String(selected === index));
      tile.addEventListener('click', () => choose(index));
      board.append(tile);
    });
    updateStats();
    hint.disabled = state !== 'playing' || busy;
  }

  function finish(won) {
    state = won ? 'won' : 'lost';
    clearInterval(clock);
    timeEl.textContent = won ? timeEl.textContent : '0 秒';
    status.textContent = won ? `恭喜通关！最终得分 ${points} / 100。` : `时间到！最终得分 ${points} / 100。`;
    start.disabled = false;
    start.textContent = '再次开始';
    render();
  }

  function tick() {
    if (state !== 'playing') return;
    const seconds = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
    timeEl.textContent = `${seconds} 秒`;
    if (!seconds) finish(false);
  }

  function reset(play) {
    clearInterval(clock);
    clearTimeout(pending);
    line.setAttribute('visibility', 'hidden');
    cells = newBoard(); selected = null; hinted = []; points = 0; busy = false;
    state = play ? 'playing' : 'ready';
    timeEl.textContent = '60 秒';
    start.disabled = play;
    start.textContent = '开始游戏';
    status.textContent = play ? '游戏开始，选择两只相同的动物。' : '点击开始游戏，准备配对。';
    render();
    if (play) {
      deadline = performance.now() + 60000;
      clock = setInterval(tick, 100);
    }
  }

  function drawLine(a, b) {
    const bounds = wrap.getBoundingClientRect();
    const first = board.children[a].getBoundingClientRect();
    const second = board.children[b].getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
    for (const [key, value] of Object.entries({
      x1: first.left + first.width / 2 - bounds.left, y1: first.top + first.height / 2 - bounds.top,
      x2: second.left + second.width / 2 - bounds.left, y2: second.top + second.height / 2 - bounds.top
    })) line.setAttribute(key, value);
    line.setAttribute('visibility', 'visible');
    const bonus = document.createElement('span');
    bonus.className = 'bonus'; bonus.textContent = '+5';
    bonus.style.left = `${(first.left + second.left + first.width) / 2}px`;
    bonus.style.top = `${(first.top + second.top) / 2}px`;
    document.body.append(bonus);
    setTimeout(() => bonus.remove(), 800);
  }

  function choose(index) {
    if (state !== 'playing' || busy || !cells[index]) return;
    tick();
    if (state !== 'playing') return;
    hinted = [];
    if (selected === index) { selected = null; render(); return; }
    if (selected === null) { selected = index; render(); return; }
    const first = selected;
    if (!canConnect(cells, first, index)) {
      selected = index;
      status.textContent = '无法直线连接，请选择另一只相同的动物。';
      render(); return;
    }
    selected = null; busy = true;
    drawLine(first, index);
    cells[first] = null; cells[index] = null;
    points = Math.min(100, points + 5);
    updateStats();
    hint.disabled = true;
    board.querySelectorAll('button').forEach(tile => { tile.disabled = true; });
    status.textContent = '配对成功！';
    const won = !cells.some(Boolean);
    if (won) finish(true);
    pending = setTimeout(() => {
      line.setAttribute('visibility', 'hidden');
      busy = false;
      if (state === 'playing' && !findPair(cells)) {
        cells = reshuffle(cells);
        status.textContent = '没有可连接的组合，已自动洗牌。';
      }
      render();
    }, 300);
  }

  hint.addEventListener('click', () => {
    if (state !== 'playing' || busy) return;
    tick();
    if (state !== 'playing') return;
    selected = null;
    let pair = findPair(cells);
    if (!pair) { cells = reshuffle(cells); pair = findPair(cells); }
    hinted = pair || [];
    status.textContent = pair ? '已标出一对可以连接的动物。' : '没有可连接的组合。';
    render();
  });
  start.addEventListener('click', () => reset(true));
  restart.addEventListener('click', () => reset(true));
  reset(false);
})();
