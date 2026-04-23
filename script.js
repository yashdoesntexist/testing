const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("high-score");
const pauseToggleButton = document.getElementById("pause-toggle");
const pauseOverlay = document.getElementById("pause-overlay");
const gameOverOverlay = document.getElementById("game-over-overlay");
const resumeButton = document.getElementById("resume-button");
const restartButton = document.getElementById("restart-button");
const restartGameOverButton = document.getElementById("restart-game-over");
const gameOverScoreEl = document.getElementById("game-over-score");
const evolutionTrack = document.getElementById("evolution-track");
const appShell = document.querySelector(".app-shell");
const hud = document.querySelector(".hud");
const evolutionBar = document.querySelector(".evolution-bar");
const gameFrame = document.querySelector(".game-frame");
const helpText = document.querySelector(".help-text");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const WALL_PADDING = 10;
const DANGER_LINE_Y = 120;
const DANGER_LIMIT_MS = 1800;
const BASE_GRAVITY = 900;
const RESTITUTION = 0.14;
const FRICTION = 0.992;
const DROP_COOLDOWN_MS = 350;
const MERGE_SCALE_DURATION = 180;

const FRUIT_TYPES = [
  { name: "Cherry", radius: 22, score: 10, image: "Asset/berry.png", color: "#d64045" },
  { name: "Strawberry", radius: 28, score: 25, image: "Asset/strawberry.png", color: "#f25c54" },
  { name: "Lemon", radius: 34, score: 45, image: "Asset/lemon.png", color: "#ffd166" },
  { name: "Orange", radius: 40, score: 70, image: "Asset/orange.png", color: "#f48c06" },
  { name: "Peach", radius: 48, score: 100, image: "Asset/peach.png", color: "#f7a278" },
  { name: "Pineapple", radius: 56, score: 150, image: "Asset/pineapple.png", color: "#e9c46a" },
  { name: "Melon", radius: 68, score: 220, image: "Asset/melon.png", color: "#90be6d" },
  { name: "Watermelon", radius: 82, score: 400, image: "Asset/watermelon.png", color: "#43aa8b" }
];

const fruitImages = FRUIT_TYPES.map((fruit) => {
  const image = new Image();
  image.src = fruit.image;
  return image;
});

let fruits = [];
let particles = [];
let nextFruitLevel = 0;
let previewX = WIDTH / 2;
let gameState = "playing";
let score = 0;
let highScore = Number(localStorage.getItem("fruit-merge-high-score") || 0);
let lastDropTime = 0;
let lastTimestamp = 0;
let dangerTimer = 0;
let fruitId = 0;
let resizeFrame = 0;

function randomSpawnLevel() {
  return Math.floor(Math.random() * 3);
}

function updateResponsiveLayout() {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const compactMobile = viewportWidth <= 520;
  const shortMobile = compactMobile && viewportHeight <= 820;
  document.body.classList.toggle("compact-mobile", compactMobile);
  document.body.classList.toggle("short-mobile", shortMobile);

  const shellStyles = getComputedStyle(appShell);
  const verticalPadding =
    parseFloat(shellStyles.paddingTop) + parseFloat(shellStyles.paddingBottom);
  const hudHeight = hud.offsetHeight;
  const evolutionHeight = evolutionBar.offsetHeight;
  const helpHeight = shortMobile ? 0 : helpText.offsetHeight;
  const reservedHeight = verticalPadding + hudHeight + evolutionHeight + helpHeight + 18;
  const availableHeight = Math.max(220, viewportHeight - reservedHeight);
  const availableWidth = Math.max(220, appShell.clientWidth);
  const aspectRatio = WIDTH / HEIGHT;

  let boardHeight = Math.min(HEIGHT, availableHeight);
  let boardWidth = boardHeight * aspectRatio;

  if (boardWidth > availableWidth) {
    boardWidth = availableWidth;
    boardHeight = boardWidth / aspectRatio;
  }

  appShell.style.setProperty("--game-board-width", `${boardWidth}px`);
  appShell.style.setProperty("--game-board-height", `${boardHeight}px`);
}

function scheduleResponsiveLayout() {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(updateResponsiveLayout);
}

function renderEvolutionBar() {
  evolutionTrack.innerHTML = "";

  FRUIT_TYPES.forEach((fruit, index) => {
    const item = document.createElement("div");
    item.className = "evolution-item";

    const fruitBadge = document.createElement("div");
    fruitBadge.className = "evolution-fruit";
    fruitBadge.title = fruit.name;

    const image = document.createElement("img");
    image.src = fruit.image;
    image.alt = fruit.name;
    fruitBadge.appendChild(image);
    item.appendChild(fruitBadge);

    if (index < FRUIT_TYPES.length - 1) {
      const arrow = document.createElement("span");
      arrow.className = "evolution-arrow";
      arrow.textContent = "→";
      item.appendChild(arrow);
    }

    evolutionTrack.appendChild(item);
  });
}

function createFruit(level, x, y, options = {}) {
  const type = FRUIT_TYPES[level];
  return {
    id: fruitId++,
    level,
    radius: type.radius,
    x,
    y,
    vx: options.vx || 0,
    vy: options.vy || 0,
    resting: false,
    mergedThisFrame: false,
    bornAt: performance.now(),
    scale: 0.6,
    scaleStart: performance.now()
  };
}

function resetGame() {
  fruits = [];
  particles = [];
  nextFruitLevel = randomSpawnLevel();
  previewX = WIDTH / 2;
  gameState = "playing";
  score = 0;
  lastDropTime = 0;
  lastTimestamp = 0;
  dangerTimer = 0;
  updateScore();
  hideOverlay(pauseOverlay);
  hideOverlay(gameOverOverlay);
  pauseToggleButton.textContent = "Pause";
}

function updateScore() {
  scoreEl.textContent = String(score);
  if (score > highScore) {
    highScore = score;
    localStorage.setItem("fruit-merge-high-score", String(highScore));
  }
  highScoreEl.textContent = String(highScore);
}

function showOverlay(overlay) {
  overlay.classList.remove("hidden");
  overlay.setAttribute("aria-hidden", "false");
}

function hideOverlay(overlay) {
  overlay.classList.add("hidden");
  overlay.setAttribute("aria-hidden", "true");
}

function togglePause() {
  if (gameState === "gameover") {
    return;
  }

  gameState = gameState === "paused" ? "playing" : "paused";
  const paused = gameState === "paused";
  pauseToggleButton.textContent = paused ? "Play" : "Pause";
  paused ? showOverlay(pauseOverlay) : hideOverlay(pauseOverlay);
}

function setPreviewPosition(clientX) {
  const rect = canvas.getBoundingClientRect();
  const relativeX = ((clientX - rect.left) / rect.width) * WIDTH;
  const radius = FRUIT_TYPES[nextFruitLevel].radius;
  previewX = Math.max(WALL_PADDING + radius, Math.min(WIDTH - WALL_PADDING - radius, relativeX));
}

function spawnFruit() {
  if (gameState !== "playing") {
    return;
  }

  const now = performance.now();
  if (now - lastDropTime < DROP_COOLDOWN_MS) {
    return;
  }

  const fruit = createFruit(nextFruitLevel, previewX, 56);
  fruits.push(fruit);
  nextFruitLevel = randomSpawnLevel();
  lastDropTime = now;
}

function updatePhysics(deltaSeconds) {
  const gravity = BASE_GRAVITY + Math.min(score * 1.2, 320);

  for (const fruit of fruits) {
    fruit.mergedThisFrame = false;
    fruit.vy += gravity * deltaSeconds;
    fruit.x += fruit.vx * deltaSeconds;
    fruit.y += fruit.vy * deltaSeconds;
    fruit.vx *= FRICTION;

    const leftBound = WALL_PADDING + fruit.radius;
    const rightBound = WIDTH - WALL_PADDING - fruit.radius;
    if (fruit.x < leftBound) {
      fruit.x = leftBound;
      fruit.vx *= -0.35;
    } else if (fruit.x > rightBound) {
      fruit.x = rightBound;
      fruit.vx *= -0.35;
    }

    const floor = HEIGHT - WALL_PADDING - fruit.radius;
    if (fruit.y > floor) {
      fruit.y = floor;
      fruit.vy *= -RESTITUTION;
      if (Math.abs(fruit.vy) < 40) {
        fruit.vy = 0;
      }
    }

    const elapsed = performance.now() - fruit.scaleStart;
    fruit.scale = Math.min(1, 0.6 + (elapsed / MERGE_SCALE_DURATION) * 0.4);
  }

  resolveCollisions();
  updateParticles(deltaSeconds);
  checkDanger(deltaSeconds);
}

function resolveCollisions() {
  for (let i = 0; i < fruits.length; i += 1) {
    const a = fruits[i];
    for (let j = i + 1; j < fruits.length; j += 1) {
      const b = fruits[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      const minDistance = a.radius + b.radius;

      if (distance === 0 || distance >= minDistance) {
        continue;
      }

      if (a.level === b.level && !a.mergedThisFrame && !b.mergedThisFrame) {
        mergeFruits(a, b);
        return resolveCollisions();
      }

      const overlap = minDistance - distance;
      const nx = dx / distance;
      const ny = dy / distance;
      const pushX = nx * overlap * 0.5;
      const pushY = ny * overlap * 0.5;

      a.x -= pushX;
      a.y -= pushY;
      b.x += pushX;
      b.y += pushY;

      const relativeVelocityX = b.vx - a.vx;
      const relativeVelocityY = b.vy - a.vy;
      const separatingVelocity = relativeVelocityX * nx + relativeVelocityY * ny;

      if (separatingVelocity < 0) {
        const impulse = -(1 + RESTITUTION) * separatingVelocity * 0.5;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;
      }
    }
  }

  for (const fruit of fruits) {
    if (Math.abs(fruit.vx) < 4) {
      fruit.vx = 0;
    }
    if (Math.abs(fruit.vy) < 4) {
      fruit.vy = 0;
    }
  }
}

function mergeFruits(first, second) {
  first.mergedThisFrame = true;
  second.mergedThisFrame = true;

  const indexA = fruits.findIndex((fruit) => fruit.id === first.id);
  const indexB = fruits.findIndex((fruit) => fruit.id === second.id);
  if (indexA === -1 || indexB === -1) {
    return;
  }

  const nextFruits = fruits.filter((fruit) => fruit.id !== first.id && fruit.id !== second.id);
  const isFinalFruit = first.level === FRUIT_TYPES.length - 1;
  const mergeX = (first.x + second.x) / 2;
  const mergeY = (first.y + second.y) / 2;

  if (!isFinalFruit) {
    const nextLevel = first.level + 1;
    const mergedFruit = createFruit(nextLevel, mergeX, mergeY, { vy: -130 });
    nextFruits.push(mergedFruit);
    score += FRUIT_TYPES[nextLevel].score;
  } else {
    score += FRUIT_TYPES[first.level].score * 2;
  }

  fruits = nextFruits;
  updateScore();
  spawnParticles(mergeX, mergeY, FRUIT_TYPES[first.level].color);
}

function spawnParticles(x, y, color) {
  for (let i = 0; i < 10; i += 1) {
    const angle = (Math.PI * 2 * i) / 10;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * (50 + Math.random() * 100),
      vy: Math.sin(angle) * (50 + Math.random() * 100) - 40,
      size: 5 + Math.random() * 5,
      life: 0.5 + Math.random() * 0.25,
      color
    });
  }
}

function updateParticles(deltaSeconds) {
  particles = particles
    .map((particle) => ({
      ...particle,
      x: particle.x + particle.vx * deltaSeconds,
      y: particle.y + particle.vy * deltaSeconds,
      vy: particle.vy + 260 * deltaSeconds,
      life: particle.life - deltaSeconds
    }))
    .filter((particle) => particle.life > 0);
}

function checkDanger(deltaSeconds) {
  const activeDanger = fruits.some((fruit) => fruit.y - fruit.radius < DANGER_LINE_Y && Math.abs(fruit.vy) < 20);

  if (activeDanger) {
    dangerTimer += deltaSeconds * 1000;
    if (dangerTimer >= DANGER_LIMIT_MS) {
      gameOver();
    }
  } else {
    dangerTimer = Math.max(0, dangerTimer - deltaSeconds * 1200);
  }
}

function gameOver() {
  gameState = "gameover";
  gameOverScoreEl.textContent = `Final score: ${score}`;
  showOverlay(gameOverOverlay);
  hideOverlay(pauseOverlay);
  pauseToggleButton.textContent = "Pause";
}

function drawBackground() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);

  const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  gradient.addColorStop(0, "#fff7e8");
  gradient.addColorStop(1, "#f9d7a0");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath();
    ctx.arc(70 + i * 85, 70 + (i % 2) * 40, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "rgba(200, 71, 54, 0.4)";
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(20, DANGER_LINE_Y);
  ctx.lineTo(WIDTH - 20, DANGER_LINE_Y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawPreview() {
  const fruit = FRUIT_TYPES[nextFruitLevel];
  ctx.strokeStyle = "rgba(85, 48, 30, 0.18)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(previewX, 18);
  ctx.lineTo(previewX, 56);
  ctx.stroke();

  ctx.globalAlpha = 0.65;
  drawFruitSprite(nextFruitLevel, previewX, 56, fruit.radius, 1);
  ctx.globalAlpha = 1;
}

function drawFruitSprite(level, x, y, radius, scale = 1) {
  const image = fruitImages[level];
  const size = radius * 2 * scale;
  const drawX = x - size / 2;
  const drawY = y - size / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius * scale, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (image.complete && image.naturalWidth > 0) {
    ctx.drawImage(image, drawX, drawY, size, size);
  } else {
    ctx.fillStyle = FRUIT_TYPES[level].color;
    ctx.beginPath();
    ctx.arc(x, y, radius * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFruits() {
  for (const fruit of fruits) {
    ctx.save();
    ctx.shadowColor = "rgba(97, 52, 28, 0.2)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 6;
    drawFruitSprite(fruit.level, fruit.x, fruit.y, fruit.radius, fruit.scale);
    ctx.restore();
  }
}

function drawParticles() {
  for (const particle of particles) {
    ctx.globalAlpha = Math.max(particle.life * 1.8, 0);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTopLabels() {
  ctx.fillStyle = "rgba(75, 46, 31, 0.84)";
  ctx.font = "700 18px Trebuchet MS";
  ctx.fillText("Next", 20, 40);
}

function render() {
  drawBackground();
  drawTopLabels();
  drawPreview();
  drawFruits();
  drawParticles();
}

function gameLoop(timestamp) {
  if (!lastTimestamp) {
    lastTimestamp = timestamp;
  }
  const deltaSeconds = Math.min((timestamp - lastTimestamp) / 1000, 0.033);
  lastTimestamp = timestamp;

  if (gameState === "playing") {
    updatePhysics(deltaSeconds);
  }

  render();
  requestAnimationFrame(gameLoop);
}

canvas.addEventListener("mousemove", (event) => {
  setPreviewPosition(event.clientX);
});

canvas.addEventListener("touchmove", (event) => {
  event.preventDefault();
  if (event.touches[0]) {
    setPreviewPosition(event.touches[0].clientX);
  }
}, { passive: false });

canvas.addEventListener("click", () => {
  spawnFruit();
});

canvas.addEventListener("touchstart", (event) => {
  event.preventDefault();
  if (event.touches[0]) {
    setPreviewPosition(event.touches[0].clientX);
  }
  spawnFruit();
}, { passive: false });

pauseToggleButton.addEventListener("click", togglePause);
resumeButton.addEventListener("click", togglePause);
restartButton.addEventListener("click", resetGame);
restartGameOverButton.addEventListener("click", resetGame);

window.addEventListener("keydown", (event) => {
  if (event.key === " " || event.key === "ArrowDown") {
    event.preventDefault();
    spawnFruit();
  }

  if (event.key.toLowerCase() === "p") {
    togglePause();
  }

  if (event.key === "ArrowLeft") {
    previewX = Math.max(24, previewX - 24);
  }

  if (event.key === "ArrowRight") {
    previewX = Math.min(WIDTH - 24, previewX + 24);
  }
});

window.addEventListener("resize", scheduleResponsiveLayout);
window.addEventListener("orientationchange", scheduleResponsiveLayout);

updateScore();
renderEvolutionBar();
resetGame();
scheduleResponsiveLayout();
requestAnimationFrame(gameLoop);
