const TILE = 32;
const GRID = 26;
const SIZE = TILE * GRID;

const TILE_KIND = {
  EMPTY: 0,
  BRICK: 1,
  STEEL: 2,
  WATER: 3,
  BUSH: 4,
  BASE: 5,
};

const COLORS = {
  EMPTY: "#2a2a2a",
  BRICK: "#c5652b",
  STEEL: "#9ca3af",
  WATER: "#2f6ee5",
  BUSH: "#2b7e3e",
  BASE: "#f3c654",
};

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const livesEl = document.getElementById("lives");
const waveEl = document.getElementById("wave");
const enemiesEl = document.getElementById("enemies");

const keys = new Set();
let paused = false;
let gameOver = false;

const state = {
  score: 0,
  wave: 1,
  lives: 3,
  enemyQuota: 6,
};

const tileMap = createMap();
const player = createPlayer();
const bullets = [];
const enemies = [];
let spawnTicker = 0;

queueEnemies(state.enemyQuota);
updateHud();

window.addEventListener("keydown", (event) => {
  if (event.code === "KeyP") {
    paused = !paused;
    return;
  }

  if (event.code === "Space") {
    event.preventDefault();
    fireBullet(player, true);
  }

  keys.add(event.code);
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

function createMap() {
  const map = Array.from({ length: GRID }, () => Array(GRID).fill(TILE_KIND.EMPTY));

  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (x === 0 || y === 0 || x === GRID - 1 || y === GRID - 1) {
        map[y][x] = TILE_KIND.STEEL;
      }
    }
  }

  for (let y = 4; y < 20; y += 3) {
    for (let x = 3; x < GRID - 3; x += 2) {
      if ((x + y) % 4 === 0) {
        map[y][x] = TILE_KIND.BRICK;
      }
    }
  }

  for (let y = 8; y < 18; y += 4) {
    for (let x = 2; x < GRID - 2; x += 5) {
      map[y][x] = TILE_KIND.WATER;
      map[y][x + 1] = TILE_KIND.WATER;
    }
  }

  for (let y = 5; y < 22; y += 5) {
    for (let x = 4; x < GRID - 4; x += 7) {
      map[y][x] = TILE_KIND.BUSH;
    }
  }

  const baseX = Math.floor(GRID / 2);
  const baseY = GRID - 2;
  map[baseY][baseX] = TILE_KIND.BASE;

  const shield = [
    [baseX - 1, baseY],
    [baseX + 1, baseY],
    [baseX - 1, baseY - 1],
    [baseX, baseY - 1],
    [baseX + 1, baseY - 1],
  ];

  for (const [x, y] of shield) {
    map[y][x] = TILE_KIND.BRICK;
  }

  return map;
}

function createPlayer() {
  return {
    x: TILE * 12,
    y: TILE * 22,
    dir: "up",
    speed: 2.3,
    size: TILE * 0.82,
    color: "#ffe476",
    cooldown: 0,
    spawnProtected: 120,
  };
}

function queueEnemies(count) {
  state.enemyQueue = count;
}

function spawnEnemy() {
  if (state.enemyQueue <= 0) return;

  const slots = [TILE * 2, TILE * 12, TILE * 22];
  const spawnX = slots[Math.floor(Math.random() * slots.length)];

  enemies.push({
    x: spawnX,
    y: TILE,
    dir: "down",
    speed: 1.35 + Math.random() * 0.35,
    size: TILE * 0.82,
    color: "#ff7f4d",
    cooldown: 25 + Math.random() * 45,
    think: 35,
  });

  state.enemyQueue -= 1;
}

function tick() {
  if (!paused && !gameOver) {
    update();
  }
  render();
  requestAnimationFrame(tick);
}

function update() {
  if (player.cooldown > 0) player.cooldown -= 1;
  if (player.spawnProtected > 0) player.spawnProtected -= 1;

  const movement = readMovement();
  moveTank(player, movement.dx, movement.dy);

  spawnTicker += 1;
  if (spawnTicker > 55 && enemies.length < 5 && state.enemyQueue > 0) {
    spawnTicker = 0;
    spawnEnemy();
  }

  for (const enemy of enemies) {
    updateEnemy(enemy);
  }

  for (let i = bullets.length - 1; i >= 0; i -= 1) {
    const bullet = bullets[i];
    bullet.x += bullet.vx;
    bullet.y += bullet.vy;

    if (isOutside(bullet.x, bullet.y)) {
      bullets.splice(i, 1);
      continue;
    }

    const tileHit = collideBulletTile(bullet.x, bullet.y);
    if (tileHit) {
      bullets.splice(i, 1);
      continue;
    }

    if (bullet.fromPlayer) {
      const hit = enemies.find((enemy) => intersects(bullet, enemy));
      if (hit) {
        state.score += 100;
        enemies.splice(enemies.indexOf(hit), 1);
        bullets.splice(i, 1);
        continue;
      }
    } else if (player.spawnProtected === 0 && intersects(bullet, player)) {
      bullets.splice(i, 1);
      loseLife();
      continue;
    }
  }

  if (state.enemyQueue === 0 && enemies.length === 0) {
    state.wave += 1;
    state.enemyQuota += 2;
    queueEnemies(state.enemyQuota);
  }

  updateHud();
}

function readMovement() {
  const up = keys.has("ArrowUp") || keys.has("KeyW");
  const down = keys.has("ArrowDown") || keys.has("KeyS");
  const left = keys.has("ArrowLeft") || keys.has("KeyA");
  const right = keys.has("ArrowRight") || keys.has("KeyD");

  let dx = 0;
  let dy = 0;

  if (up) {
    dy = -1;
    player.dir = "up";
  } else if (down) {
    dy = 1;
    player.dir = "down";
  }

  if (left) {
    dx = -1;
    player.dir = "left";
  } else if (right) {
    dx = 1;
    player.dir = "right";
  }

  return { dx, dy };
}

function updateEnemy(enemy) {
  if (enemy.cooldown > 0) enemy.cooldown -= 1;
  if (enemy.think > 0) enemy.think -= 1;

  if (enemy.think === 0) {
    const dirs = ["up", "down", "left", "right"];
    enemy.dir = dirs[Math.floor(Math.random() * dirs.length)];
    enemy.think = 25 + Math.floor(Math.random() * 45);

    if (Math.random() < 0.4 && enemy.cooldown <= 0) {
      fireBullet(enemy, false);
    }
  }

  const vector = directionToVector(enemy.dir);
  const moved = moveTank(enemy, vector.dx, vector.dy);
  if (!moved) {
    enemy.think = 0;
  }
}

function fireBullet(tank, fromPlayer) {
  if (tank.cooldown > 0) return;

  tank.cooldown = fromPlayer ? 18 : 40;

  const vector = directionToVector(tank.dir);
  const centerOffset = tank.size / 2;

  bullets.push({
    x: tank.x + centerOffset,
    y: tank.y + centerOffset,
    vx: vector.dx * 6,
    vy: vector.dy * 6,
    r: 4,
    fromPlayer,
  });
}

function moveTank(tank, dx, dy) {
  if (dx === 0 && dy === 0) return true;

  const nextX = tank.x + dx * tank.speed;
  const nextY = tank.y + dy * tank.speed;

  if (!canMoveTo(nextX, nextY, tank.size)) {
    return false;
  }

  tank.x = nextX;
  tank.y = nextY;
  return true;
}

function canMoveTo(x, y, size) {
  const points = [
    [x, y],
    [x + size, y],
    [x, y + size],
    [x + size, y + size],
  ];

  for (const [px, py] of points) {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);

    if (tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) return false;

    const cell = tileMap[ty][tx];
    if (cell === TILE_KIND.BRICK || cell === TILE_KIND.STEEL || cell === TILE_KIND.WATER) {
      return false;
    }
  }

  return true;
}

function collideBulletTile(x, y) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);

  if (tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) return true;

  const cell = tileMap[ty][tx];
  if (cell === TILE_KIND.EMPTY || cell === TILE_KIND.BUSH) return false;

  if (cell === TILE_KIND.BRICK) {
    tileMap[ty][tx] = TILE_KIND.EMPTY;
    return true;
  }

  if (cell === TILE_KIND.BASE) {
    gameOver = true;
    return true;
  }

  return cell === TILE_KIND.STEEL || cell === TILE_KIND.WATER;
}

function loseLife() {
  state.lives -= 1;
  if (state.lives <= 0) {
    gameOver = true;
    return;
  }

  player.x = TILE * 12;
  player.y = TILE * 22;
  player.dir = "up";
  player.spawnProtected = 120;
}

function directionToVector(dir) {
  switch (dir) {
    case "up":
      return { dx: 0, dy: -1 };
    case "down":
      return { dx: 0, dy: 1 };
    case "left":
      return { dx: -1, dy: 0 };
    case "right":
      return { dx: 1, dy: 0 };
    default:
      return { dx: 0, dy: 0 };
  }
}

function intersects(bullet, tank) {
  return (
    bullet.x > tank.x &&
    bullet.x < tank.x + tank.size &&
    bullet.y > tank.y &&
    bullet.y < tank.y + tank.size
  );
}

function isOutside(x, y) {
  return x < 0 || y < 0 || x >= SIZE || y >= SIZE;
}

function updateHud() {
  scoreEl.textContent = String(state.score);
  livesEl.textContent = String(state.lives);
  waveEl.textContent = String(state.wave);
  enemiesEl.textContent = String(state.enemyQueue + enemies.length);
}

function render() {
  ctx.clearRect(0, 0, SIZE, SIZE);

  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      drawTile(x, y, tileMap[y][x]);
    }
  }

  drawTank(player, player.color);
  for (const enemy of enemies) drawTank(enemy, enemy.color);

  for (const bullet of bullets) {
    ctx.fillStyle = bullet.fromPlayer ? "#fffcc2" : "#ff9898";
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (paused) overlay("ПАУЗА");
  if (gameOver) overlay("ИГРА ОКОНЧЕНА");
}

function drawTile(x, y, kind) {
  const px = x * TILE;
  const py = y * TILE;

  if (kind === TILE_KIND.EMPTY) {
    ctx.fillStyle = COLORS.EMPTY;
    ctx.fillRect(px, py, TILE, TILE);
    return;
  }

  if (kind === TILE_KIND.BRICK) {
    ctx.fillStyle = COLORS.BRICK;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = "#9e4b20";
    ctx.fillRect(px, py + TILE / 2, TILE, 3);
    return;
  }

  if (kind === TILE_KIND.STEEL) {
    ctx.fillStyle = COLORS.STEEL;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = "#6b7280";
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    return;
  }

  if (kind === TILE_KIND.WATER) {
    ctx.fillStyle = COLORS.WATER;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = "#68a4ff";
    ctx.fillRect(px + 4, py + 8, TILE - 8, 4);
    return;
  }

  if (kind === TILE_KIND.BUSH) {
    ctx.fillStyle = COLORS.BUSH;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = "#35a452";
    ctx.fillRect(px + 6, py + 6, TILE - 12, TILE - 12);
    return;
  }

  if (kind === TILE_KIND.BASE) {
    ctx.fillStyle = COLORS.BASE;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = "#111";
    ctx.fillText("★", px + 8, py + 24);
  }
}

function drawTank(tank, color) {
  ctx.fillStyle = color;
  ctx.fillRect(tank.x, tank.y, tank.size, tank.size);

  const centerX = tank.x + tank.size / 2;
  const centerY = tank.y + tank.size / 2;

  ctx.fillStyle = "#10131a";
  ctx.beginPath();
  ctx.arc(centerX, centerY, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#10131a";
  ctx.lineWidth = 4;
  ctx.beginPath();

  switch (tank.dir) {
    case "up":
      ctx.moveTo(centerX, centerY);
      ctx.lineTo(centerX, tank.y - 6);
      break;
    case "down":
      ctx.moveTo(centerX, centerY);
      ctx.lineTo(centerX, tank.y + tank.size + 6);
      break;
    case "left":
      ctx.moveTo(centerX, centerY);
      ctx.lineTo(tank.x - 6, centerY);
      break;
    case "right":
      ctx.moveTo(centerX, centerY);
      ctx.lineTo(tank.x + tank.size + 6, centerY);
      break;
  }

  ctx.stroke();

  if (tank.spawnProtected > 0) {
    ctx.strokeStyle = "#5be4ff";
    ctx.strokeRect(tank.x - 2, tank.y - 2, tank.size + 4, tank.size + 4);
  }
}

function overlay(text) {
  ctx.fillStyle = "rgba(0,0,0,0.65)";
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = "#fff3c2";
  ctx.font = "bold 54px monospace";
  ctx.textAlign = "center";
  ctx.fillText(text, SIZE / 2, SIZE / 2);
  ctx.font = "20px monospace";
  ctx.fillText("Обнови страницу для рестарта", SIZE / 2, SIZE / 2 + 42);
}

tick();
