import { useEffect, useRef, useState } from 'react';

const TILE = 48;
const VIEW_WIDTH = 960;
const VIEW_HEIGHT = 540;
const SKY = '#87d7ff';
const GROUND_Y = 10;
const WORLD_ROWS = 12;
const CHUNK_WIDTH = 24;
const BUFFER_CHUNKS_AHEAD = 10;
const BUFFER_CHUNKS_BEHIND = 3;
const CHECKPOINT_INTERVAL = 18;
const SHOOT_DURATION = 30;
const RAINBOW_DURATION = 30;
const BULLET_SPEED = 760;
const ENEMY_BASE_SPEED = 95;
const GRAVITY = 1850;
const MAX_FALL_SPEED = 1300;
const PIT_RESPAWN_MARGIN = 320;
const MAX_SAFE_PIT_WIDTH = 2;
const LANDING_SAFE_TILES = 2;

const playerSprite = new Image();
playerSprite.src = '/tinh2.jpg';
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(seed) {
  const x = Math.sin(seed * 9999.17) * 10000;
  return x - Math.floor(x);
}

function intersects(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function rectTiles(rect) {
  const left = Math.floor(rect.x / TILE);
  const right = Math.floor((rect.x + rect.w - 1) / TILE);
  const top = Math.floor(rect.y / TILE);
  const bottom = Math.floor((rect.y + rect.h - 1) / TILE);
  const tiles = [];

  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      tiles.push({ x, y });
    }
  }

  return tiles;
}

function makeCoin(tx, ty, idSeed) {
  return {
    id: `coin-${tx}-${ty}-${idSeed}`,
    x: tx * TILE + 12,
    y: ty * TILE + 12,
    w: 24,
    h: 24,
    collected: false,
    bobSeed: (tx * 17 + ty * 29 + idSeed * 13) % 1000
  };
}

function makeEnemy(tx, ty, difficulty, idSeed) {
  const speedBoost = Math.min(220, difficulty * 10);
  const facing = rand(idSeed + tx * 3) > 0.5 ? 1 : -1;
  return {
    id: `enemy-${tx}-${ty}-${idSeed}`,
    x: tx * TILE + 8,
    y: ty * TILE + 12,
    w: 34,
    h: 32,
    vx: facing * (ENEMY_BASE_SPEED + speedBoost),
    vy: 0,
    alive: true
  };
}

function makeQuestionBlock(tx, ty, idSeed) {
  const roll = rand(idSeed + tx * 7 + ty * 19);
  const rewardType = roll < 0.5 ? 'coin' : roll < 0.78 ? 'rapid' : 'rainbow';

  return {
    id: `qb-${tx}-${ty}-${idSeed}`,
    tx,
    ty,
    kind: '?',
    used: false,
    rewardType,
    bumpUntil: 0
  };
}

function buildChunk(startX, chunkIndex) {
  const tiles = [];
  const coins = [];
  const enemies = [];
  const questionBlocks = [];
  const difficulty = Math.max(1, Math.floor(chunkIndex / 2) + 1);

  const setTile = (x, y, kind) => {
    tiles.push({ x, y, kind });
  };

  const pitChance = clamp(0.11 + difficulty * 0.018, 0.11, 0.28);
  const platformChance = clamp(0.25 + difficulty * 0.015, 0.25, 0.55);
  const multiEnemyChance = clamp(0.14 + difficulty * 0.018, 0.14, 0.46);

  let x = startX;
  let safeRunway = 6;
  let justEndedPit = false;

  while (x < startX + CHUNK_WIDTH) {
    const localSeed = chunkIndex * 1000 + x;
    const nearChunkEdge = x - startX < 3 || startX + CHUNK_WIDTH - x < 4;
    const canMakePit = !nearChunkEdge && safeRunway <= 0 && !justEndedPit;
    const makePit = canMakePit && x > 8 && rand(localSeed) < pitChance;

    if (makePit) {
      const pitWidth = rand(localSeed + 1) < 0.75 ? 1 : MAX_SAFE_PIT_WIDTH;
      x += pitWidth;
      safeRunway = LANDING_SAFE_TILES;
      justEndedPit = true;
      continue;
    }

    setTile(x, GROUND_Y, '#');
    setTile(x, GROUND_Y + 1, '#');

    if (rand(localSeed + 2) < platformChance) {
      const h = rand(localSeed + 3) < 0.5 ? 7 : rand(localSeed + 4) < 0.5 ? 6 : 5;
      const len = rand(localSeed + 5) < 0.45 ? 2 : 3;
      const useQuestion = rand(localSeed + 6) < 0.55;

      for (let px = 0; px < len && x + px < startX + CHUNK_WIDTH; px += 1) {
        if (useQuestion && px % 2 === 0) {
          questionBlocks.push(makeQuestionBlock(x + px, h, localSeed + px));
        } else {
          setTile(x + px, h, 'B');
        }
      }

      if (rand(localSeed + 7) < 0.85) {
        for (let cx = 0; cx < len; cx += 1) {
          coins.push(makeCoin(x + cx, h - 1, localSeed));
        }
      }
    }

    if (rand(localSeed + 8) < 0.34) {
      coins.push(makeCoin(x, GROUND_Y - 1, localSeed));
      if (rand(localSeed + 9) < 0.35) {
        coins.push(makeCoin(x, GROUND_Y - 2, localSeed + 1));
      }
    }

    const allowEnemyHere = safeRunway <= 1 && !justEndedPit;
    if (allowEnemyHere && rand(localSeed + 10) < clamp(0.16 + difficulty * 0.022, 0.16, 0.6)) {
      enemies.push(makeEnemy(x, GROUND_Y - 1, difficulty, localSeed));
      if (rand(localSeed + 11) < multiEnemyChance && x + 2 < startX + CHUNK_WIDTH) {
        enemies.push(makeEnemy(x + 2, GROUND_Y - 1, difficulty, localSeed + 99));
      }
    }

    x += 1;
    if (safeRunway > 0) {
      safeRunway -= 1;
    }
    justEndedPit = false;
  }

  if (chunkIndex % 2 === 1) {
    const cpX = startX + Math.floor(CHUNK_WIDTH / 2);
    setTile(cpX, GROUND_Y, '#');
    setTile(cpX, GROUND_Y + 1, '#');
  }

  return {
    chunkIndex,
    startX,
    endX: startX + CHUNK_WIDTH - 1,
    difficulty,
    tiles,
    coins,
    enemies,
    questionBlocks
  };
}

function createLevel() {
  return {
    groundY: GROUND_Y,
    worldHeight: WORLD_ROWS * TILE,
    chunks: new Map(),
    solidTiles: new Map(),
    questionBlocks: new Map(),
    coins: [],
    enemies: [],
    checkpointTile: 2,
    maxGeneratedChunk: -1
  };
}

function tileKey(tx, ty) {
  return `${tx},${ty}`;
}

function addChunk(level, chunk) {
  level.chunks.set(chunk.chunkIndex, chunk);

  chunk.tiles.forEach((tile) => {
    level.solidTiles.set(tileKey(tile.x, tile.y), tile.kind);
  });

  chunk.questionBlocks.forEach((block) => {
    level.questionBlocks.set(tileKey(block.tx, block.ty), block);
  });

  level.coins.push(...chunk.coins);
  level.enemies.push(...chunk.enemies);
  level.maxGeneratedChunk = Math.max(level.maxGeneratedChunk, chunk.chunkIndex);
}

function removeChunk(level, chunkIndex) {
  const chunk = level.chunks.get(chunkIndex);
  if (!chunk) {
    return;
  }

  chunk.tiles.forEach((tile) => {
    level.solidTiles.delete(tileKey(tile.x, tile.y));
  });

  chunk.questionBlocks.forEach((block) => {
    level.questionBlocks.delete(tileKey(block.tx, block.ty));
  });

  level.coins = level.coins.filter((coin) => {
    const tx = Math.floor(coin.x / TILE);
    return tx < chunk.startX || tx > chunk.endX;
  });

  level.enemies = level.enemies.filter((enemy) => {
    const tx = Math.floor(enemy.x / TILE);
    return tx < chunk.startX || tx > chunk.endX;
  });

  level.chunks.delete(chunkIndex);
}

function ensureChunksAround(level, focusTileX) {
  const currentChunk = Math.floor(focusTileX / CHUNK_WIDTH);
  const minChunk = Math.max(0, currentChunk - BUFFER_CHUNKS_BEHIND);
  const maxChunk = currentChunk + BUFFER_CHUNKS_AHEAD;

  for (let i = minChunk; i <= maxChunk; i += 1) {
    if (!level.chunks.has(i)) {
      addChunk(level, buildChunk(i * CHUNK_WIDTH, i));
    }
  }

  [...level.chunks.keys()].forEach((chunkIndex) => {
    if (chunkIndex < minChunk || chunkIndex > maxChunk) {
      removeChunk(level, chunkIndex);
    }
  });
}

function tileAt(level, tx, ty) {
  if (ty < 0) {
    return '#';
  }
  if (ty >= WORLD_ROWS) {
    return '.';
  }

  const questionBlock = level.questionBlocks.get(tileKey(tx, ty));
  if (questionBlock && !questionBlock.used) {
    return '?';
  }

  return level.solidTiles.get(tileKey(tx, ty)) || '.';
}

function isSolidChar(char) {
  return char === '#' || char === 'B' || char === '?';
}

function collideWithLevel(level, rect) {
  const hits = [];
  rectTiles(rect).forEach((tile) => {
    const char = tileAt(level, tile.x, tile.y);
    if (isSolidChar(char)) {
      hits.push({
        x: tile.x * TILE,
        y: tile.y * TILE,
        w: TILE,
        h: TILE,
        char,
        tx: tile.x,
        ty: tile.y
      });
    }
  });
  return hits;
}

function createPlayer(spawnX) {
  return {
    x: spawnX * TILE + 9,
    y: (GROUND_Y - 1) * TILE + 8,
    w: 30,
    h: 40,
    vx: 0,
    vy: 0,
    speed: 300,
    jumpForce: 760,
    facing: 1,
    onGround: false,
    invulnerableUntil: 0,
    shootUntil: 0,
    rainbowUntil: 0,
    respawnFreezeUntil: 0
  };
}

function createGame() {
  const level = createLevel();
  ensureChunksAround(level, 2);

  return {
    level,
    player: createPlayer(2),
    cameraX: 0,
    screen: 'menu',
    score: 0,
    coins: 0,
    elapsed: 0,
    distance: 0,
    shots: [],
    floatingTexts: [],
    checkpointX: 2,
    lastCheckpointAnnounce: 2,
    pressedPauseLastFrame: false,
    pressedShootLastFrame: false,
    respawnFlashUntil: 0
  };
}

function addFloatingText(game, x, y, text, kind = 'normal') {
  game.floatingTexts.push({
    id: `${text}-${x}-${y}-${game.elapsed}`,
    x,
    y,
    text,
    life: 1,
    kind
  });
}

function activateReward(game, rewardType, tx, ty) {
  const player = game.player;
  if (rewardType === 'coin') {
    game.coins += 5;
    game.score += 250;
    addFloatingText(game, tx * TILE + 12, ty * TILE, '+5 coin', 'coin');
    return;
  }

  if (rewardType === 'rapid') {
    player.shootUntil = Math.max(player.shootUntil, game.elapsed + SHOOT_DURATION);
    game.score += 400;
    addFloatingText(game, tx * TILE + 6, ty * TILE, 'Bắn 30s', 'rapid');
    return;
  }

  player.rainbowUntil = Math.max(player.rainbowUntil, game.elapsed + RAINBOW_DURATION);
  player.invulnerableUntil = Math.max(player.invulnerableUntil, game.elapsed + RAINBOW_DURATION);
  game.score += 500;
  addFloatingText(game, tx * TILE + 2, ty * TILE, 'Bất tử 30s', 'rainbow');
}

function hitQuestionBlock(game, tx, ty) {
  const block = game.level.questionBlocks.get(tileKey(tx, ty));
  if (!block || block.used) {
    return;
  }

  block.used = true;
  block.bumpUntil = game.elapsed + 0.14;
  activateReward(game, block.rewardType, tx, ty);
}

function setCheckpoint(game) {
  const tileX = Math.floor((game.player.x + game.player.w / 2) / TILE);
  const cp = Math.floor(tileX / CHECKPOINT_INTERVAL) * CHECKPOINT_INTERVAL;

  if (cp > game.checkpointX) {
    game.checkpointX = cp;
    addFloatingText(game, cp * TILE, 160, 'Checkpoint', 'checkpoint');
  }
}

function resetToCheckpoint(game) {
  const px = game.checkpointX;
  ensureChunksAround(game.level, px);
  game.player = createPlayer(px);
  game.player.invulnerableUntil = game.elapsed + 2;
  game.player.respawnFreezeUntil = game.elapsed + 0.35;
  game.cameraX = Math.max(0, px * TILE - VIEW_WIDTH * 0.2);
  game.shots = [];
  game.respawnFlashUntil = game.elapsed + 0.6;
}

function moveAndCollide(game, dt) {
  const player = game.player;
  const level = game.level;

  player.x += player.vx * dt;
  collideWithLevel(level, player).forEach((tile) => {
    if (!intersects(player, tile)) {
      return;
    }

    if (player.vx > 0) {
      player.x = tile.x - player.w;
    } else if (player.vx < 0) {
      player.x = tile.x + tile.w;
    }
    player.vx = 0;
  });

  player.y += player.vy * dt;
  player.onGround = false;

  collideWithLevel(level, player).forEach((tile) => {
    if (!intersects(player, tile)) {
      return;
    }

    if (player.vy > 0) {
      player.y = tile.y - player.h;
      player.vy = 0;
      player.onGround = true;
      return;
    }

    if (player.vy < 0) {
      player.y = tile.y + tile.h;
      player.vy = 0;
      if (tile.char === '?') {
        hitQuestionBlock(game, tile.tx, tile.ty);
      }
    }
  });
}

function updateEnemies(game, dt) {
  const level = game.level;

  level.enemies.forEach((enemy) => {
    if (!enemy.alive) {
      return;
    }

    enemy.vy = Math.min(MAX_FALL_SPEED, enemy.vy + 1700 * dt);
    enemy.x += enemy.vx * dt;

    collideWithLevel(level, enemy).forEach((tile) => {
      if (!intersects(enemy, tile)) {
        return;
      }

      if (enemy.vx > 0) {
        enemy.x = tile.x - enemy.w;
      } else if (enemy.vx < 0) {
        enemy.x = tile.x + tile.w;
      }
      enemy.vx *= -1;
    });

    enemy.y += enemy.vy * dt;

    collideWithLevel(level, enemy).forEach((tile) => {
      if (!intersects(enemy, tile)) {
        return;
      }

      if (enemy.vy > 0) {
        enemy.y = tile.y - enemy.h;
        enemy.vy = 0;
      } else if (enemy.vy < 0) {
        enemy.y = tile.y + tile.h;
        enemy.vy = 0;
      }
    });

    const footX = enemy.vx > 0 ? enemy.x + enemy.w + 6 : enemy.x - 6;
    const footY = enemy.y + enemy.h + 4;
    const aheadTileX = Math.floor(footX / TILE);
    const aheadTileY = Math.floor(footY / TILE);
    if (!isSolidChar(tileAt(level, aheadTileX, aheadTileY))) {
      enemy.vx *= -1;
    }

    if (enemy.y > level.worldHeight + 200) {
      enemy.alive = false;
    }
  });
}

function updateShots(game, dt) {
  game.shots.forEach((shot) => {
    if (!shot.alive) {
      return;
    }

    shot.x += shot.vx * dt;

    const tx = Math.floor((shot.x + shot.w / 2) / TILE);
    const ty = Math.floor((shot.y + shot.h / 2) / TILE);
    if (isSolidChar(tileAt(game.level, tx, ty))) {
      shot.alive = false;
      return;
    }

    game.level.enemies.forEach((enemy) => {
      if (!enemy.alive || !shot.alive) {
        return;
      }
      if (intersects(shot, enemy)) {
        enemy.alive = false;
        shot.alive = false;
        game.score += 350;
        addFloatingText(game, enemy.x, enemy.y - 12, 'BOOM', 'rapid');
      }
    });
  });

  game.shots = game.shots.filter((shot) => shot.alive && shot.x > game.cameraX - 100 && shot.x < game.cameraX + VIEW_WIDTH + 260);
}

function shoot(game) {
  const player = game.player;
  if (game.elapsed > player.shootUntil) {
    return;
  }

  game.shots.push({
    id: `shot-${game.elapsed}-${game.shots.length}`,
    x: player.x + (player.facing > 0 ? player.w : -14),
    y: player.y + 16,
    w: 14,
    h: 10,
    vx: BULLET_SPEED * player.facing,
    alive: true
  });
}

function updateFloatingTexts(game, dt) {
  game.floatingTexts.forEach((item) => {
    item.life -= dt;
    item.y -= 38 * dt;
  });
  game.floatingTexts = game.floatingTexts.filter((item) => item.life > 0);
}

function updateGame(game, dt, keys) {
  if (game.screen !== 'playing') {
    return;
  }

  game.elapsed += dt;

  const pausePressed = keys.KeyP || keys.Escape;
  if (pausePressed && !game.pressedPauseLastFrame) {
    game.screen = 'paused';
    game.pressedPauseLastFrame = true;
    return;
  }
  game.pressedPauseLastFrame = pausePressed;

  const player = game.player;
  ensureChunksAround(game.level, Math.floor((player.x + VIEW_WIDTH) / TILE));

  const shootPressed = keys.KeyJ || keys.KeyF || keys.ControlLeft || keys.ControlRight;
  if (shootPressed && !game.pressedShootLastFrame) {
    shoot(game);
  }
  game.pressedShootLastFrame = shootPressed;

  if (game.elapsed < player.respawnFreezeUntil) {
    updateFloatingTexts(game, dt);
    game.cameraX = Math.max(0, player.x - VIEW_WIDTH * 0.25);
    return;
  }

  const left = keys.ArrowLeft || keys.KeyA;
  const right = keys.ArrowRight || keys.KeyD;
  const jump = keys.Space || keys.ArrowUp || keys.KeyW;

  player.vx = 0;
  if (left) {
    player.vx -= player.speed;
    player.facing = -1;
  }
  if (right) {
    player.vx += player.speed;
    player.facing = 1;
  }

  if (jump && player.onGround) {
    player.vy = -player.jumpForce;
    player.onGround = false;
  }

  player.vy = Math.min(MAX_FALL_SPEED, player.vy + GRAVITY * dt);
  moveAndCollide(game, dt);

  if (player.y > game.level.worldHeight + PIT_RESPAWN_MARGIN) {
    resetToCheckpoint(game);
    return;
  }

  game.level.coins.forEach((coin) => {
    if (!coin.collected && intersects(player, coin)) {
      coin.collected = true;
      game.coins += 1;
      game.score += 100;
    }
  });

  updateEnemies(game, dt);
  updateShots(game, dt);

  game.level.enemies.forEach((enemy) => {
    if (!enemy.alive || !intersects(player, enemy)) {
      return;
    }

    const playerFallingOnTop = player.vy > 120 && player.y + player.h - enemy.y < 18;
    if (playerFallingOnTop) {
      enemy.alive = false;
      player.vy = -450;
      game.score += 250;
      addFloatingText(game, enemy.x, enemy.y - 8, '+250', 'coin');
      return;
    }

    if (game.elapsed <= player.rainbowUntil) {
      enemy.alive = false;
      game.score += 300;
      addFloatingText(game, enemy.x, enemy.y - 8, 'INV', 'rainbow');
      return;
    }

    if (game.elapsed > player.invulnerableUntil) {
      resetToCheckpoint(game);
    }
  });

  setCheckpoint(game);

  const progressTile = Math.floor((player.x + player.w / 2) / TILE);
  game.distance = Math.max(game.distance, progressTile - 2);
  game.score = Math.max(game.score, game.distance * 8 + game.coins * 100);

  game.cameraX = Math.max(0, player.x - VIEW_WIDTH * 0.35);
  updateFloatingTexts(game, dt);
}

function drawBackdrop(ctx, cameraX) {
  ctx.fillStyle = SKY;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  ctx.fillStyle = '#dff7ff';
  const clouds = [
    [90, 80, 30], [250, 130, 24], [470, 70, 34], [690, 120, 28], [860, 90, 26],
    [1140, 100, 30], [1370, 80, 34], [1620, 120, 28], [1860, 90, 30], [2100, 70, 32],
    [2480, 88, 28], [2820, 118, 34], [3200, 78, 30], [3580, 132, 24]
  ];

  clouds.forEach(([baseX, baseY, r]) => {
    const x = baseX - cameraX * 0.25;
    const y = baseY;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.arc(x + r * 0.8, y + 4, r * 0.9, 0, Math.PI * 2);
    ctx.arc(x + r * 1.55, y, r * 0.75, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#70c06c';
  for (let i = 0; i < 16; i += 1) {
    const hillX = i * 320 - (cameraX * 0.4) % 320;
    ctx.beginPath();
    ctx.moveTo(hillX, VIEW_HEIGHT);
    ctx.quadraticCurveTo(hillX + 80, VIEW_HEIGHT - 130, hillX + 180, VIEW_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#5a9d54';
  for (let i = 0; i < 20; i += 1) {
    const hillX = i * 220 - (cameraX * 0.55) % 220;
    ctx.beginPath();
    ctx.moveTo(hillX, VIEW_HEIGHT);
    ctx.quadraticCurveTo(hillX + 60, VIEW_HEIGHT - 90, hillX + 130, VIEW_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }
}

function drawTile(ctx, char, x, y, isUsedQuestion = false, bumpOffset = 0) {
  const drawY = y + bumpOffset;

  if (char === '#') {
    ctx.fillStyle = '#6cc04a';
    ctx.fillRect(x, drawY, TILE, TILE);
    ctx.fillStyle = '#5fa13f';
    ctx.fillRect(x, drawY + TILE * 0.65, TILE, TILE * 0.35);
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(x, drawY + TILE * 0.15, TILE, TILE * 0.5);
    ctx.fillStyle = '#6e451f';
    for (let iy = 0; iy < 3; iy += 1) {
      for (let ix = 0; ix < 4; ix += 1) {
        ctx.fillRect(x + 4 + ix * 11, drawY + 10 + iy * 10, 6, 4);
      }
    }
    return;
  }

  const base = char === '?' && !isUsedQuestion ? '#e8b13b' : '#9e7d4e';
  const inner = char === '?' && !isUsedQuestion ? '#f6d16d' : '#b79a74';

  ctx.fillStyle = base;
  ctx.fillRect(x, drawY, TILE, TILE);
  ctx.fillStyle = inner;
  ctx.fillRect(x + 4, drawY + 4, TILE - 8, TILE - 8);

  if (char === '?' && !isUsedQuestion) {
    ctx.fillStyle = '#8d5c00';
    ctx.font = 'bold 24px monospace';
    ctx.fillText('?', x + 15, drawY + 32);
  } else {
    ctx.fillStyle = '#8a4a1d';
    ctx.fillRect(x + 10, drawY + 10, TILE - 20, 4);
    ctx.fillRect(x + 10, drawY + 22, TILE - 20, 4);
  }
}

function drawCoins(ctx, game) {
  game.level.coins.forEach((coin) => {
    if (coin.collected) {
      return;
    }
    const bob = Math.sin(game.elapsed * 6 + coin.bobSeed) * 3;
    const x = coin.x - game.cameraX;
    const y = coin.y + bob;
    if (x < -40 || x > VIEW_WIDTH + 40) {
      return;
    }
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.ellipse(x + coin.w / 2, y + coin.h / 2, 10, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b87900';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fff0a1';
    ctx.fillRect(x + 9, y + 6, 4, 12);
  });
}

function drawEnemies(ctx, game) {
  game.level.enemies.forEach((enemy) => {
    if (!enemy.alive) {
      return;
    }

    const x = enemy.x - game.cameraX;
    const y = enemy.y;
    if (x < -80 || x > VIEW_WIDTH + 80) {
      return;
    }

    ctx.fillStyle = '#8f542e';
    ctx.fillRect(x, y + 10, enemy.w, enemy.h - 10);
    ctx.fillStyle = '#704122';
    ctx.fillRect(x + 4, y + 6, enemy.w - 8, 10);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + 7, y + 12, 7, 7);
    ctx.fillRect(x + 20, y + 12, 7, 7);
    ctx.fillStyle = '#222';
    ctx.fillRect(x + 9, y + 14, 3, 3);
    ctx.fillRect(x + 22, y + 14, 3, 3);
    ctx.fillStyle = '#5a3118';
    ctx.fillRect(x + 4, y + enemy.h - 4, 8, 4);
    ctx.fillRect(x + enemy.w - 12, y + enemy.h - 4, 8, 4);
  });
}

function drawShots(ctx, game) {
  game.shots.forEach((shot) => {
    const x = shot.x - game.cameraX;
    if (x < -30 || x > VIEW_WIDTH + 30) {
      return;
    }
    ctx.fillStyle = '#ff7c2b';
    ctx.beginPath();
    ctx.roundRect(x, shot.y, shot.w, shot.h, 4);
    ctx.fill();
    ctx.fillStyle = '#fff7cc';
    ctx.fillRect(x + 3, shot.y + 2, 6, 6);
  });
}

function drawCheckpoints(ctx, game) {
  const checkpointX = game.checkpointX * TILE - game.cameraX;
  if (checkpointX < -60 || checkpointX > VIEW_WIDTH + 60) {
    return;
  }

  ctx.fillStyle = '#d9d9d9';
  ctx.fillRect(checkpointX + 20, 170, 6, 220);
  ctx.fillStyle = '#2cd16d';
  ctx.beginPath();
  ctx.moveTo(checkpointX + 26, 176);
  ctx.lineTo(checkpointX + 70, 192);
  ctx.lineTo(checkpointX + 26, 208);
  ctx.closePath();
  ctx.fill();
}


function drawPlayer(ctx, game) {
  const player = game.player;
  const x = player.x - game.cameraX;
  const y = player.y;

  const blink =
    game.elapsed < player.invulnerableUntil &&
    game.elapsed > player.rainbowUntil &&
    Math.floor(game.elapsed * 12) % 2 === 0;

  if (blink) return;

  if (playerSprite.complete) {
    ctx.drawImage(playerSprite, x, y, player.w, player.h);
    return;
  }

  ctx.fillStyle = '#d24141';
  ctx.fillRect(x, y, player.w, player.h);
}

// function drawPlayer(ctx, game) {
//   const player = game.player;
//   const x = player.x - game.cameraX;
//   const y = player.y;
//   const blink = game.elapsed < player.invulnerableUntil && game.elapsed > player.rainbowUntil && Math.floor(game.elapsed * 12) % 2 === 0;

//   if (blink) {
//     return;
//   }

//   const rainbowColors = ['#ff3b30', '#ff9500', '#ffd60a', '#34c759', '#0a84ff', '#5e5ce6', '#bf5af2'];
//   const rainbowIndex = Math.floor(game.elapsed * 12) % rainbowColors.length;
//   const capColor = game.elapsed <= player.rainbowUntil ? rainbowColors[rainbowIndex] : '#d24141';
//   const bodyColor = game.elapsed <= player.rainbowUntil ? rainbowColors[(rainbowIndex + 3) % rainbowColors.length] : '#2d67c7';

//   ctx.fillStyle = capColor;
//   ctx.fillRect(x + 4, y, 22, 10);
//   ctx.fillStyle = game.elapsed <= player.rainbowUntil ? rainbowColors[(rainbowIndex + 1) % rainbowColors.length] : '#e46363';
//   ctx.fillRect(x + 2, y + 8, 26, 10);

//   ctx.fillStyle = '#f2c49e';
//   ctx.fillRect(x + 7, y + 11, 16, 11);

//   ctx.fillStyle = bodyColor;
//   ctx.fillRect(x + 4, y + 22, 22, 12);
//   ctx.fillRect(x + 7, y + 34, 7, 6);
//   ctx.fillRect(x + 17, y + 34, 7, 6);

//   ctx.fillStyle = '#8b4d1b';
//   ctx.fillRect(x + 5, y + 20, 6, 4);
//   ctx.fillRect(x + 19, y + 20, 6, 4);
//   ctx.fillRect(x + 6, y + 38, 8, 2);
//   ctx.fillRect(x + 16, y + 38, 8, 2);

//   ctx.fillStyle = '#fff';
//   ctx.fillRect(x + 12, y + 14, 5, 5);
//   ctx.fillStyle = '#111';
//   ctx.fillRect(x + 14, y + 16, 2, 2);
// }

function drawFloatingTexts(ctx, game) {
  game.floatingTexts.forEach((item) => {
    const x = item.x - game.cameraX;
    if (x < -120 || x > VIEW_WIDTH + 120) {
      return;
    }

    ctx.globalAlpha = clamp(item.life, 0, 1);
    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = item.kind === 'rainbow'
      ? '#ff4fd8'
      : item.kind === 'rapid'
        ? '#ff8a00'
        : item.kind === 'checkpoint'
          ? '#00b36b'
          : '#ffffff';
    ctx.fillText(item.text, x, item.y);
    ctx.globalAlpha = 1;
  });
}

function drawHud(ctx, game) {
  ctx.fillStyle = 'rgba(9, 35, 62, 0.72)';
  ctx.fillRect(18, 18, 520, 96);
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.strokeRect(18, 18, 520, 96);

  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px monospace';
  ctx.fillText(`Đỉm ${String(game.score).padStart(6, '0')}`, 34, 46);
  ctx.fillText(`Tìn ${String(game.coins).padStart(3, '0')}`, 34, 76);
  ctx.fillText(`Bước ${String(game.distance).padStart(4, '0')}`, 34, 106);
  ctx.fillText(`Chét poi ${game.checkpointX}`, 284, 46);

  const shootLeft = Math.max(0, Math.ceil(game.player.shootUntil - game.elapsed));
  const rainbowLeft = Math.max(0, Math.ceil(game.player.rainbowUntil - game.elapsed));
  ctx.fillText(`Pắn ${shootLeft}s`, 284, 76);
  ctx.fillText(`Bét tử ${rainbowLeft}s`, 284, 106);
}

function drawOverlay(ctx, title, subtitle, hint) {
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  ctx.fillStyle = 'rgba(10, 28, 48, 0.86)';
  ctx.fillRect(140, 110, 680, 290);
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.strokeRect(140, 110, 680, 290);

  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px monospace';
  ctx.fillText(title, VIEW_WIDTH / 2, 185);
  ctx.font = '22px monospace';
  ctx.fillText(subtitle, VIEW_WIDTH / 2, 250);
  ctx.font = '18px monospace';
  ctx.fillText(hint, VIEW_WIDTH / 2, 325);
  ctx.textAlign = 'left';
}

function drawGame(ctx, game) {
  ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  drawBackdrop(ctx, game.cameraX);

  const startTileX = Math.floor(game.cameraX / TILE) - 1;
  const endTileX = Math.ceil((game.cameraX + VIEW_WIDTH) / TILE) + 1;

  for (let y = 0; y < WORLD_ROWS; y += 1) {
    for (let x = startTileX; x <= endTileX; x += 1) {
      const solid = game.level.solidTiles.get(tileKey(x, y));
      if (solid) {
        drawTile(ctx, solid, x * TILE - game.cameraX, y * TILE);
      }

      const question = game.level.questionBlocks.get(tileKey(x, y));
      if (question) {
        const isUsed = question.used;
        const remaining = Math.max(0, question.bumpUntil - game.elapsed);
        const bumpOffset = remaining > 0 ? -Math.sin((remaining / 0.14) * Math.PI) * 10 : 0;
        drawTile(ctx, '?', x * TILE - game.cameraX, y * TILE, isUsed, bumpOffset);
      }
    }
  }

  drawCheckpoints(ctx, game);
  drawCoins(ctx, game);
  drawEnemies(ctx, game);
  drawShots(ctx, game);
  drawPlayer(ctx, game);
  drawFloatingTexts(ctx, game);
  drawHud(ctx, game);

  if (game.screen === 'menu') {
    drawOverlay(
      ctx,
      'Endless Platformer',
      'Map vô tận, quái tăng dần, chết hồi sinh ở checkpoint',
      'Enter để chơi | A D di chuyển | Space nhảy | J bắn khi có skill | P tạm dừng'
    );
  }

  if (game.screen === 'paused') {
    drawOverlay(
      ctx,
      'Tạm dừng',
      'Nhấn P hoặc Esc để chơi tiếp',
      'Đi càng xa quái càng đông. Đập ô ? để ăn buff.'
    );
  }
}

export default function App() {
  const canvasRef = useRef(null);
  const animationRef = useRef(0);
  const keysRef = useRef({});
  const gameRef = useRef(createGame());
  const [screen, setScreen] = useState(gameRef.current.screen);
  const [hudVersion, setHudVersion] = useState(0);

  const syncScreen = () => {
    setScreen(gameRef.current.screen);
  };

  const startGame = () => {
    gameRef.current = createGame();
    gameRef.current.screen = 'playing';
    syncScreen();
  };

  const togglePause = () => {
    const game = gameRef.current;
    if (game.screen === 'playing') {
      game.screen = 'paused';
    } else if (game.screen === 'paused') {
      game.screen = 'playing';
    }
    syncScreen();
  };

  useEffect(() => {
    const handleKeyDown = (event) => {
      keysRef.current[event.code] = true;

      const game = gameRef.current;
      if (event.code === 'Enter' && game.screen === 'menu') {
        startGame();
      }
      if ((event.code === 'KeyP' || event.code === 'Escape') && game.screen === 'paused') {
        game.screen = 'playing';
        game.pressedPauseLastFrame = true;
        syncScreen();
      }
    };

    const handleKeyUp = (event) => {
      keysRef.current[event.code] = false;
      if (event.code === 'KeyP' || event.code === 'Escape') {
        gameRef.current.pressedPauseLastFrame = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let lastTime = performance.now();

    const loop = (timestamp) => {
      const dt = Math.min(0.033, (timestamp - lastTime) / 1000);
      lastTime = timestamp;

      const game = gameRef.current;
      updateGame(game, dt, keysRef.current);
      drawGame(ctx, game);

      if (screen !== game.screen) {
        setScreen(game.screen);
      }

      if (Math.floor(timestamp / 250) !== hudVersion) {
        setHudVersion(Math.floor(timestamp / 250));
      }

      animationRef.current = requestAnimationFrame(loop);
    };

    animationRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationRef.current);
  }, [screen, hudVersion]);

  return (
    <div className="app-shell">
      <div className="game-card">
        <div className="header-row">
          <div>
            <h1>Mariỏ</h1>
          </div>
          <div className="button-row">
            {screen === 'menu' && (
              <button onClick={startGame} className="primary-btn" type="button">
                Start Game
              </button>
            )}
            {screen === 'playing' && (
              <button onClick={togglePause} className="secondary-btn" type="button">
                Pause
              </button>
            )}
            {screen === 'paused' && (
              <button onClick={togglePause} className="primary-btn" type="button">
                Continue
              </button>
            )}
          </div>
        </div>

        <div className="canvas-frame">
          <canvas ref={canvasRef} width={VIEW_WIDTH} height={VIEW_HEIGHT} />
        </div>
      </div>
    </div>
  );
}
