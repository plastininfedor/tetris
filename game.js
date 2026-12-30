(() => {
  'use strict';

  const COLS = 10;
  const ROWS = 20;
  const BLOCK = 30;

  const COLORS = {
    I: '#22d3ee',
    J: '#3b82f6',
    L: '#f59e0b',
    O: '#facc15',
    S: '#22c55e',
    T: '#a855f7',
    Z: '#ef4444',
  };

  const SHAPES = {
    I: [[1, 1, 1, 1]],
    J: [[1, 0, 0], [1, 1, 1]],
    L: [[0, 0, 1], [1, 1, 1]],
    O: [[1, 1], [1, 1]],
    S: [[0, 1, 1], [1, 1, 0]],
    T: [[0, 1, 0], [1, 1, 1]],
    Z: [[1, 1, 0], [0, 1, 1]],
  };

  const TYPES = Object.keys(SHAPES);
  const SCORE_TABLE = [0, 100, 300, 500, 800];
  const BEST_KEY = 'tetris-best-score';

  const $ = (id) => document.getElementById(id);

  const boardCanvas = $('board');
  const ctx = boardCanvas.getContext('2d');
  const nextCanvas = $('next');
  const nextCtx = nextCanvas.getContext('2d');
  const holdCanvas = $('hold');
  const holdCtx = holdCanvas.getContext('2d');

  const scoreEl = $('score');
  const linesEl = $('lines');
  const levelEl = $('level');
  const bestEl = $('best');

  const overlay = $('overlay');
  const overlayTitle = $('overlayTitle');
  const overlayText = $('overlayText');
  const overlayBtn = $('overlayBtn');
  const btnMain = $('btnMain');
  const btnRestart = $('btnRestart');

  let board = createBoard();
  let piece = null;
  let queue = [];
  let bag = [];
  let holdType = null;
  let canHold = true;
  let score = 0;
  let lines = 0;
  let level = 1;
  let best = loadBest();
  let state = 'idle'; // idle | running | paused | over
  let dropCounter = 0;
  let lastTime = 0;

  // ---------- Storage ----------

  function loadBest() {
    try {
      return Math.max(0, parseInt(localStorage.getItem(BEST_KEY), 10) || 0);
    } catch (e) {
      return 0;
    }
  }

  function saveBest() {
    try {
      localStorage.setItem(BEST_KEY, String(best));
    } catch (e) {
      /* localStorage may be unavailable */
    }
  }

  // ---------- Game helpers ----------

  function createBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function fillQueue() {
    while (queue.length < 4) {
      if (bag.length === 0) bag = shuffle(TYPES.slice());
      queue.push(bag.pop());
    }
  }

  function createPiece(type) {
    const matrix = SHAPES[type].map((row) => row.slice());
    return {
      type,
      matrix,
      x: Math.floor((COLS - matrix[0].length) / 2),
      y: 0,
    };
  }

  function collides(matrix, px, py) {
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (!matrix[r][c]) continue;
        const x = px + c;
        const y = py + r;
        if (x < 0 || x >= COLS || y >= ROWS) return true;
        if (y >= 0 && board[y][x]) return true;
      }
    }
    return false;
  }

  function rotateMatrix(m, dir) {
    const rows = m.length;
    const cols = m[0].length;
    const res = Array.from({ length: cols }, () => Array(rows).fill(0));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (dir > 0) {
          res[c][rows - 1 - r] = m[r][c];
        } else {
          res[cols - 1 - c][r] = m[r][c];
        }
      }
    }
    return res;
  }

  function getDropInterval() {
    return Math.max(70, 800 * Math.pow(0.85, level - 1));
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    linesEl.textContent = String(lines);
    levelEl.textContent = String(level);
    bestEl.textContent = String(best);
  }

  function updateButtons() {
    const labels = {
      idle: 'Играть',
      running: 'Пауза',
      paused: 'Продолжить',
      over: 'Заново',
    };
    btnMain.textContent = labels[state];
    overlayBtn.textContent = state === 'paused' ? 'Продолжить' : state === 'over' ? 'Заново' : 'Играть';
  }

  function showOverlay(title, text) {
    overlayTitle.textContent = title;
    overlayText.textContent = text;
    overlay.classList.remove('hidden');
  }

  function hideOverlay() {
    overlay.classList.add('hidden');
  }

  // ---------- Game flow ----------

  function resetGame() {
    board = createBoard();
    piece = null;
    queue = [];
    bag = [];
    holdType = null;
    canHold = true;
    score = 0;
    lines = 0;
    level = 1;
    dropCounter = 0;
    fillQueue();
    updateHud();
  }

  function startGame() {
    resetGame();
    state = 'running';
    hideOverlay();
    updateButtons();
    spawnPiece();
  }

  function spawnPiece() {
    fillQueue();
    const type = queue.shift();
    fillQueue();
    const next = createPiece(type);
    if (collides(next.matrix, next.x, next.y)) {
      piece = next;
      gameOver();
      return false;
    }
    piece = next;
    dropCounter = 0;
    return true;
  }

  function gameOver() {
    state = 'over';
    if (score > best) {
      best = score;
      saveBest();
    }
    updateHud();
    showOverlay('Игра окончена', 'Ваш счёт: ' + score + ' · Линии: ' + lines, 'Заново');
    updateButtons();
  }

  function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showOverlay('Пауза', 'Нажмите «Продолжить» или клавишу P', 'Продолжить');
    updateButtons();
  }

  function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    hideOverlay();
    updateButtons();
    dropCounter = 0;
  }

  function togglePause() {
    if (state === 'running') pauseGame();
    else if (state === 'paused') resumeGame();
  }

  function mergePiece() {
    const p = piece;
    for (let r = 0; r < p.matrix.length; r++) {
      for (let c = 0; c < p.matrix[r].length; c++) {
        if (!p.matrix[r][c]) continue;
        const y = p.y + r;
        const x = p.x + c;
        if (y >= 0 && y < ROWS && x >= 0 && x < COLS) board[y][x] = p.type;
      }
    }
  }

  function clearLines() {
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (board[y].every(Boolean)) {
        board.splice(y, 1);
        board.unshift(Array(COLS).fill(null));
        cleared++;
        y++;
      }
    }
    if (cleared > 0) {
      lines += cleared;
      score += SCORE_TABLE[cleared] * level;
      const newLevel = Math.floor(lines / 10) + 1;
      level = newLevel;
      updateHud();
    }
  }

  function lockPiece() {
    if (!piece) return;
    mergePiece();
    clearLines();
    canHold = true;
    piece = null;
    spawnPiece();
  }

  function moveHoriz(dx) {
    if (state !== 'running' || !piece) return;
    if (!collides(piece.matrix, piece.x + dx, piece.y)) piece.x += dx;
  }

  function tryRotate(dir) {
    if (state !== 'running' || !piece) return;
    const rotated = rotateMatrix(piece.matrix, dir);
    const kicks = [
      [0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0],
      [0, -1], [-1, -1], [1, -1],
    ];
    for (const [dx, dy] of kicks) {
      if (!collides(rotated, piece.x + dx, piece.y + dy)) {
        piece.matrix = rotated;
        piece.x += dx;
        piece.y += dy;
        return;
      }
    }
  }

  function softDrop() {
    if (state !== 'running' || !piece) return;
    if (!collides(piece.matrix, piece.x, piece.y + 1)) {
      piece.y++;
      score += 1;
      dropCounter = 0;
      updateHud();
    } else {
      lockPiece();
    }
  }

  function hardDrop() {
    if (state !== 'running' || !piece) return;
    let dist = 0;
    while (!collides(piece.matrix, piece.x, piece.y + 1)) {
      piece.y++;
      dist++;
    }
    if (dist > 0) {
      score += dist * 2;
      updateHud();
    }
    lockPiece();
    dropCounter = 0;
  }

  function holdPiece() {
    if (state !== 'running' || !piece || !canHold) return;
    if (holdType === null) {
      holdType = piece.type;
      canHold = false;
      piece = null;
      if (!spawnPiece()) return;
    } else {
      const swapped = holdType;
      holdType = piece.type;
      const next = createPiece(swapped);
      if (collides(next.matrix, next.x, next.y)) {
        piece = next;
        gameOver();
        return;
      }
      piece = next;
      dropCounter = 0;
    }
    canHold = false;
  }

  // ---------- Rendering ----------

  function roundRect(c, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + radius, y);
    c.lineTo(x + w - radius, y);
    c.quadraticCurveTo(x + w, y, x + w, y + radius);
    c.lineTo(x + w, y + h - radius);
    c.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    c.lineTo(x + radius, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - radius);
    c.lineTo(x, y + radius);
    c.quadraticCurveTo(x, y, x + radius, y);
    c.closePath();
  }

  function drawBlock(c, px, py, size, color) {
    c.save();
    c.fillStyle = color;
    roundRect(c, px + 1, py + 1, size - 2, size - 2, Math.max(3, size * 0.16));
    c.fill();

    // glossy top highlight
    c.fillStyle = 'rgba(255, 255, 255, 0.28)';
    roundRect(c, px + 3, py + 3, size - 6, Math.max(3, size * 0.18), Math.max(2, size * 0.08));
    c.fill();

    // subtle inner border
    c.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    c.lineWidth = 1.5;
    roundRect(c, px + 1.25, py + 1.25, size - 2.5, size - 2.5, Math.max(3, size * 0.16));
    c.stroke();
    c.restore();
  }

  function drawGhost(c, px, py, size, color) {
    c.save();
    c.globalAlpha = 0.14;
    c.fillStyle = color;
    roundRect(c, px + 1, py + 1, size - 2, size - 2, Math.max(3, size * 0.16));
    c.fill();
    c.globalAlpha = 0.55;
    c.strokeStyle = color;
    c.lineWidth = 2;
    roundRect(c, px + 2, py + 2, size - 4, size - 4, Math.max(3, size * 0.16));
    c.stroke();
    c.restore();
  }

  function drawMiniPiece(c, type, areaX, areaY, areaW, areaH, cell) {
    const m = SHAPES[type];
    const rows = m.length;
    const cols = m[0].length;
    const w = cols * cell;
    const h = rows * cell;
    const ox = areaX + (areaW - w) / 2;
    const oy = areaY + (areaH - h) / 2;
    for (let r = 0; r < rows; r++) {
      for (let cc = 0; cc < cols; cc++) {
        if (m[r][cc]) drawBlock(c, ox + cc * cell, oy + r * cell, cell, COLORS[type]);
      }
    }
  }

  function renderBoard() {
    const W = boardCanvas.width;
    const H = boardCanvas.height;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, W, H);

    // grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 1; x < COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * BLOCK + 0.5, 0);
      ctx.lineTo(x * BLOCK + 0.5, H);
      ctx.stroke();
    }
    for (let y = 1; y < ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * BLOCK + 0.5);
      ctx.lineTo(W, y * BLOCK + 0.5);
      ctx.stroke();
    }

    // settled blocks
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (board[r][c]) drawBlock(ctx, c * BLOCK, r * BLOCK, BLOCK, COLORS[board[r][c]]);
      }
    }

    if (piece) {
      const color = COLORS[piece.type];

      // ghost piece
      let gy = piece.y;
      while (!collides(piece.matrix, piece.x, gy + 1)) gy++;
      for (let r = 0; r < piece.matrix.length; r++) {
        for (let c = 0; c < piece.matrix[r].length; c++) {
          if (piece.matrix[r][c]) {
            const y = gy + r;
            if (y >= 0) drawGhost(ctx, (piece.x + c) * BLOCK, y * BLOCK, BLOCK, color);
          }
        }
      }

      // active piece
      for (let r = 0; r < piece.matrix.length; r++) {
        for (let c = 0; c < piece.matrix[r].length; c++) {
          if (piece.matrix[r][c]) {
            const y = piece.y + r;
            if (y >= 0) drawBlock(ctx, (piece.x + c) * BLOCK, y * BLOCK, BLOCK, color);
          }
        }
      }
    }

    // next queue
    nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    const slotH = nextCanvas.height / 3;
    for (let i = 0; i < 3; i++) {
      const type = queue[i];
      if (!type) continue;
      drawMiniPiece(nextCtx, type, 0, i * slotH, nextCanvas.width, slotH, 18);
    }

    // hold
    holdCtx.clearRect(0, 0, holdCanvas.width, holdCanvas.height);
    if (holdType) {
      holdCtx.save();
      holdCtx.globalAlpha = canHold ? 1 : 0.45;
      drawMiniPiece(holdCtx, holdType, 0, 0, holdCanvas.width, holdCanvas.height, 18);
      holdCtx.restore();
    }
  }

  // ---------- Main loop ----------

  function loop(time) {
    if (!lastTime) lastTime = time;
    const dt = Math.min(time - lastTime, 100);
    lastTime = time;

    if (state === 'running' && piece) {
      dropCounter += dt;
      const interval = getDropInterval();
      while (dropCounter >= interval && state === 'running' && piece) {
        dropCounter -= interval;
        if (!collides(piece.matrix, piece.x, piece.y + 1)) {
          piece.y++;
        } else {
          lockPiece();
        }
      }
    }

    renderBoard();
    requestAnimationFrame(loop);
  }

  // ---------- Input ----------

  document.addEventListener('keydown', (e) => {
    const key = e.key;
    if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', ' ', 'Spacebar'].includes(key)) {
      e.preventDefault();
    }

    if (key === 'ArrowLeft') {
      moveHoriz(-1);
    } else if (key === 'ArrowRight') {
      moveHoriz(1);
    } else if (key === 'ArrowDown') {
      softDrop();
    } else if (key === 'ArrowUp' || key === 'x' || key === 'X') {
      if (!e.repeat) tryRotate(1);
    } else if (key === 'z' || key === 'Z') {
      if (!e.repeat) tryRotate(-1);
    } else if (key === ' ' || key === 'Spacebar') {
      if (e.repeat) return;
      if (state === 'running') hardDrop();
      else if (state === 'idle' || state === 'over') startGame();
      else if (state === 'paused') resumeGame();
    } else if (key === 'c' || key === 'C' || key === 'Shift') {
      if (!e.repeat) holdPiece();
    } else if (key === 'p' || key === 'P' || key === 'Escape') {
      if (!e.repeat) togglePause();
    } else if (key === 'Enter') {
      if (e.repeat) return;
      if (state === 'idle' || state === 'over') startGame();
      else if (state === 'paused') resumeGame();
    }
  });

  overlayBtn.addEventListener('click', () => {
    if (state === 'paused') resumeGame();
    else startGame();
  });

  btnMain.addEventListener('click', () => {
    if (state === 'running') pauseGame();
    else if (state === 'paused') resumeGame();
    else startGame();
  });

  btnRestart.addEventListener('click', startGame);

  document.querySelectorAll('.tbtn').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (state !== 'running') return;
      const action = btn.dataset.action;
      if (action === 'left') moveHoriz(-1);
      else if (action === 'right') moveHoriz(1);
      else if (action === 'down') softDrop();
      else if (action === 'rotate') tryRotate(1);
      else if (action === 'drop') hardDrop();
    });
  });

  // ---------- Boot ----------

  resetGame();
  state = 'idle';
  updateButtons();
  showOverlay('Готовы?', 'Нажмите «Играть», чтобы начать', 'Играть');
  renderBoard();
  requestAnimationFrame(loop);
})();
