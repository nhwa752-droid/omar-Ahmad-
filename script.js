const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const startScreen = document.getElementById("startScreen");
const gameOverScreen = document.getElementById("gameOverScreen");
const distanceText = document.getElementById("distance");
const bestText = document.getElementById("bestDistance");
const finalScore = document.getElementById("finalScore");

let width = 0, height = 0, roadLeft = 0, roadWidth = 0;
let running = false, lastTime = 0, distance = 0, speed = 330;
let spawnTimer = 0, coinTimer = 0, roadOffset = 0;
let obstacles = [], coins = [], stars = [];
let collectedCoins = 0;
let soundEnabled = localStorage.getItem("race-game-sound") !== "off";
const keys = { left: false, right: false };

const bestKey = "race-game-best";
let bestDistance = Number(localStorage.getItem(bestKey) || 0);
bestText.textContent = `${bestDistance} م`;

const player = { x: 0, y: 0, width: 58, height: 112, speed: 430 };
let playerColor = localStorage.getItem("race-game-car") || "#2563eb";
let trackTheme = localStorage.getItem("race-game-track") || "night";
let playerModel = localStorage.getItem("race-game-model") || "sport";
let playerSpeed = Number(localStorage.getItem("race-game-speed") || 480);
const playerSpeedStats = document.getElementById("speedStats");
player.speed = playerSpeed;
playerSpeedStats.innerHTML = `سرعة السيارة: <strong>${playerSpeed}</strong>`;

function resize() {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  width = rect.width;
  height = rect.height;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  roadWidth = Math.min(width * .82, 520);
  roadLeft = (width - roadWidth) / 2;
  player.width = Math.max(48, Math.min(68, width * .14));
  player.height = player.width * 1.85;
  player.y = height - player.height - Math.max(104, height * .12);
  player.x = Math.max(roadLeft + 16, Math.min(player.x || width / 2 - player.width / 2, roadLeft + roadWidth - player.width - 16));
  stars = Array.from({ length: 45 }, () => ({
    x: Math.random() * width, y: Math.random() * height,
    size: .5 + Math.random() * 1.8, alpha: .25 + Math.random() * .7
  }));
}

function resetGame() {
  distance = 0;
  speed = 330;
  spawnTimer = 0;
  coinTimer = 0;
  roadOffset = 0;
  collectedCoins = 0;
  document.getElementById("coinCount").textContent = "0";
  obstacles = [];
  coins = [];
  player.x = width / 2 - player.width / 2;
  distanceText.textContent = "0 م";
  gameOverScreen.hidden = true;
  startScreen.hidden = true;
  running = false;
  startCountdown();
}

function playTone(frequency, duration = .08) {
  if (!soundEnabled) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const audio = new AudioContextClass();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = frequency;
    oscillator.type = "sine";
    gain.gain.setValueAtTime(.08, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + duration);
  } catch (_) {}
}

function startCountdown() {
  const countdown = document.getElementById("countdown");
  let value = 3;
  countdown.hidden = false;
  const showValue = () => {
    countdown.textContent = value > 0 ? value : "انطلق!";
    countdown.classList.remove("pop");
    void countdown.offsetWidth;
    countdown.classList.add("pop");
    playTone(value > 0 ? 440 + (3 - value) * 100 : 880, value > 0 ? .08 : .18);
    if (value < 0) {
      countdown.hidden = true;
      running = true;
      lastTime = performance.now();
      requestAnimationFrame(loop);
    } else {
      value--;
      setTimeout(showValue, 700);
    }
  };
  showValue();
}

function spawnObstacle() {
  const laneCount = 3;
  const laneWidth = (roadWidth - 32) / laneCount;
  const lane = Math.floor(Math.random() * laneCount);
  const carWidth = player.width * (.9 + Math.random() * .15);
  obstacles.push({
    x: roadLeft + 16 + lane * laneWidth + (laneWidth - carWidth) / 2,
    y: -140, width: carWidth, height: carWidth * 1.85,
    color: ["#ef4444", "#f97316", "#a855f7", "#14b8a6"][Math.floor(Math.random() * 4)]
  });
}

function spawnCoin() {
  const laneCount = 3;
  const laneWidth = (roadWidth - 32) / laneCount;
  const lane = Math.floor(Math.random() * laneCount);
  const size = 24;
  coins.push({
    x: roadLeft + 16 + lane * laneWidth + (laneWidth - size) / 2,
    y: -50, size, spin: 0
  });
}

function intersects(a, b) {
  const padding = 8;
  return a.x + padding < b.x + b.width && a.x + a.width - padding > b.x &&
    a.y + padding < b.y + b.height && a.y + a.height - padding > b.y;
}

function update(dt) {
  speed = Math.min(620, 330 + distance * .32);
  distance += dt * (speed / 12);
  roadOffset = (roadOffset + speed * dt) % 100;
  if (keys.left) player.x -= player.speed * dt;
  if (keys.right) player.x += player.speed * dt;
  player.x = Math.max(roadLeft + 12, Math.min(player.x, roadLeft + roadWidth - player.width - 12));

  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnObstacle();
    spawnTimer = Math.max(.48, 1.05 - distance / 650);
  }
  coinTimer -= dt;
  if (coinTimer <= 0) {
    spawnCoin();
    coinTimer = 1.8 + Math.random() * 1.8;
  }

  obstacles.forEach(car => car.y += speed * dt);
  obstacles = obstacles.filter(car => car.y < height + 150);
  coins.forEach(coin => { coin.y += speed * dt; coin.spin += dt * 5; });
  coins = coins.filter(coin => coin.y < height + 60);

  for (const car of obstacles) {
    if (intersects(player, car)) { endGame(); return; }
  }
  for (let i = coins.length - 1; i >= 0; i--) {
    const coin = coins[i];
    if (intersects(player, { x: coin.x, y: coin.y, width: coin.size, height: coin.size })) {
      coins.splice(i, 1);
      distance += 28;
      collectedCoins++;
      document.getElementById("coinCount").textContent = String(collectedCoins);
      playTone(960, .05);
    }
  }
  distanceText.textContent = `${Math.floor(distance)} م`;
}

function drawStars() {
  const backgrounds = {
    night: "#080d18",
    city: "#12172a",
    desert: "#2d1d12"
  };
  ctx.fillStyle = backgrounds[trackTheme] || backgrounds.night;
  ctx.fillRect(0, 0, width, height);
  stars.forEach(star => {
    ctx.globalAlpha = star.alpha;
    ctx.fillStyle = "#dbeafe";
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  const horizon = height * .18;
  const skyGradient = ctx.createLinearGradient(0, 0, 0, horizon);
  skyGradient.addColorStop(0, trackTheme === "desert" ? "#7c2d12" : trackTheme === "city" ? "#172554" : "#020617");
  skyGradient.addColorStop(1, trackTheme === "desert" ? "#fdba74" : trackTheme === "city" ? "#38bdf8" : "#1e3a5f");
  ctx.fillStyle = skyGradient;
  ctx.fillRect(0, 0, width, horizon);

  ctx.fillStyle = trackTheme === "desert" ? "#a16207" : "#020617";
  ctx.globalAlpha = trackTheme === "night" ? .55 : .35;
  ctx.fillRect(0, horizon - 22, width, 22);
  ctx.globalAlpha = 1;
}

function drawRoad() {
  const roadColors = {
    night: "#111827",
    city: "#263247",
    desert: "#7c4a2d"
  };
  const horizon = height * .18;
  const center = width / 2;
  const topWidth = roadWidth * .34;

  ctx.fillStyle = roadColors[trackTheme] || roadColors.night;
  ctx.beginPath();
  ctx.moveTo(center - topWidth / 2, horizon);
  ctx.lineTo(center + topWidth / 2, horizon);
  ctx.lineTo(roadLeft + roadWidth + 18, height);
  ctx.lineTo(roadLeft - 18, height);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = trackTheme === "desert" ? "#c2410c" : "#334155";
  ctx.beginPath();
  ctx.moveTo(center - topWidth / 2 - 28, horizon);
  ctx.lineTo(center - topWidth / 2, horizon);
  ctx.lineTo(roadLeft - 18, height);
  ctx.lineTo(roadLeft - 42, height);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(center + topWidth / 2, horizon);
  ctx.lineTo(center + topWidth / 2 + 28, horizon);
  ctx.lineTo(roadLeft + roadWidth + 42, height);
  ctx.lineTo(roadLeft + roadWidth + 18, height);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#facc15";
  for (let i = 0; i < 9; i++) {
    const t1 = ((i * .12 + roadOffset / 1000) % 1);
    const t2 = Math.min(1, t1 + .055);
    const leftAt = (v) => center - (topWidth / 2) * (1 - v) - roadWidth * v / 2;
    const rightAt = (v) => center + (topWidth / 2) * (1 - v) + roadWidth * v / 2;
    ctx.beginPath();
    ctx.moveTo(leftAt(t1), horizon + (height - horizon) * t1);
    ctx.lineTo(leftAt(t1) + 4, horizon + (height - horizon) * t1);
    ctx.lineTo(leftAt(t2) + 9, horizon + (height - horizon) * t2);
    ctx.lineTo(leftAt(t2), horizon + (height - horizon) * t2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(rightAt(t1), horizon + (height - horizon) * t1);
    ctx.lineTo(rightAt(t1) - 4, horizon + (height - horizon) * t1);
    ctx.lineTo(rightAt(t2) - 9, horizon + (height - horizon) * t2);
    ctx.lineTo(rightAt(t2), horizon + (height - horizon) * t2);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = "rgba(255,255,255,.48)";
  for (let lane = 1; lane <= 2; lane++) {
    for (let i = 0; i < 8; i++) {
      const t1 = ((i * .14 + roadOffset / 800) % 1);
      const t2 = Math.min(1, t1 + .06);
      const roadHalf = (v) => (topWidth * (1 - v) + roadWidth * v) / 2;
      const laneOffset = lane === 1 ? -roadHalf(t1) / 3 : roadHalf(t1) / 3;
      const laneOffset2 = lane === 1 ? -roadHalf(t2) / 3 : roadHalf(t2) / 3;
      ctx.beginPath();
      ctx.moveTo(center + laneOffset - 2, horizon + (height - horizon) * t1);
      ctx.lineTo(center + laneOffset + 2, horizon + (height - horizon) * t1);
      ctx.lineTo(center + laneOffset2 + 4, horizon + (height - horizon) * t2);
      ctx.lineTo(center + laneOffset2 - 4, horizon + (height - horizon) * t2);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function roundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function drawCar(car, isPlayer = false) {
  ctx.save();
  const model = isPlayer ? playerModel : "sport";
  const depth = isPlayer ? 1 : Math.max(.36, Math.min(1.18, .36 + (car.y + 140) / Math.max(1, height + 140)));
  ctx.translate(car.x + car.width / 2, car.y + car.height / 2);
  ctx.scale(depth, depth);
  ctx.translate(-(car.x + car.width / 2), -(car.y + car.height / 2));
  const x = car.x;
  const y = car.y;
  const w = car.width;
  const h = car.height;

  ctx.fillStyle = "#090d14";
  ctx.fillRect(x - w * .06, y + h * .20, w * .12, h * .18);
  ctx.fillRect(x + w * .94, y + h * .20, w * .12, h * .18);
  ctx.fillRect(x - w * .06, y + h * .70, w * .12, h * .18);
  ctx.fillRect(x + w * .94, y + h * .70, w * .12, h * .18);

  ctx.shadowBlur = 18;
  ctx.shadowColor = isPlayer ? "rgba(96,165,250,.7)" : "rgba(0,0,0,.5)";
  ctx.fillStyle = isPlayer ? playerColor : car.color;
  ctx.beginPath();
  ctx.moveTo(x + w * .18, y);
  ctx.quadraticCurveTo(x + w * .50, y - h * .025, x + w * .82, y);
  ctx.lineTo(x + w * .98, y + h * .20);
  ctx.lineTo(x + w * .92, y + h * .82);
  ctx.quadraticCurveTo(x + w * .82, y + h, x + w * .50, y + h);
  ctx.quadraticCurveTo(x + w * .18, y + h, x + w * .08, y + h * .82);
  ctx.lineTo(x + w * .02, y + h * .20);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  const roofHeight = model === "suv" ? .26 : model === "classic" ? .22 : .20;
  ctx.fillStyle = "#18243a";
  ctx.beginPath();
  ctx.moveTo(x + w * .24, y + h * (0.24 + roofHeight));
  ctx.lineTo(x + w * .28, y + h * .28);
  ctx.quadraticCurveTo(x + w * .50, y + h * .20, x + w * .72, y + h * .28);
  ctx.lineTo(x + w * .76, y + h * (0.24 + roofHeight));
  ctx.quadraticCurveTo(x + w * .70, y + h * (0.28 + roofHeight), x + w * .50, y + h * (0.30 + roofHeight));
  ctx.quadraticCurveTo(x + w * .30, y + h * (0.28 + roofHeight), x + w * .24, y + h * (0.24 + roofHeight));
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "rgba(180,220,255,.35)";
  ctx.fillRect(x + w * .27, y + h * .31, w * .46, h * .035);

  ctx.fillStyle = "#0f172a";
  ctx.fillRect(x + w * .14, y + h * .54, w * .72, h * .018);

  ctx.fillStyle = "#fff4be";
  ctx.fillRect(x + w * .14, y + h * .10, w * .20, h * .055);
  ctx.fillRect(x + w * .66, y + h * .10, w * .20, h * .055);
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(x + w * .13, y + h * .82, w * .19, h * .055);
  ctx.fillRect(x + w * .68, y + h * .82, w * .19, h * .055);

  if (model === "sport") {
    ctx.fillStyle = "#111827";
    ctx.fillRect(x + w * .20, y + h * .87, w * .60, h * .035);
  }
  ctx.restore();
}

function drawCoins() {
  coins.forEach(coin => {
    ctx.save();
    ctx.translate(coin.x + coin.size / 2, coin.y + coin.size / 2);
    ctx.scale(Math.max(.25, Math.abs(Math.cos(coin.spin))), 1);
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(0, 0, coin.size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

function draw() {
  drawStars();
  drawRoad();
  drawCoins();
  obstacles.forEach(car => drawCar(car));
  drawCar(player, true);
}

function endGame() {
  running = false;
  const score = Math.floor(distance);
  if (score > bestDistance) {
    bestDistance = score;
    localStorage.setItem(bestKey, String(bestDistance));
  }
  bestText.textContent = `${bestDistance} م`;
  finalScore.textContent = `قطعت ${score} متر وجمعت ${collectedCoins} عملة`;
  const scoresKey = "race-game-scores";
  const scores = JSON.parse(localStorage.getItem(scoresKey) || "[]");
  scores.push(score);
  scores.sort((a, b) => b - a);
  const topScores = scores.slice(0, 5);
  localStorage.setItem(scoresKey, JSON.stringify(topScores));
  document.getElementById("leaderboard").innerHTML = topScores
    .map((value, index) => `<div><span>${index + 1}. ${index === 0 ? "أفضل نتيجة" : "نتيجة"}</span><strong>${value} م</strong></div>`)
    .join("");
  playTone(180, .25);
  gameOverScreen.hidden = false;
}

function loop(time) {
  if (!running) { draw(); return; }
  const dt = Math.min((time - lastTime) / 1000, .033);
  lastTime = time;
  update(dt);
  draw();
  if (running) requestAnimationFrame(loop);
}

document.getElementById("startButton").addEventListener("click", resetGame);
document.getElementById("restartButton").addEventListener("click", resetGame);

const soundButton = document.getElementById("soundButton");
soundButton.textContent = soundEnabled ? "🔊" : "🔇";
soundButton.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  localStorage.setItem("race-game-sound", soundEnabled ? "on" : "off");
  soundButton.textContent = soundEnabled ? "🔊" : "🔇";
  if (soundEnabled) playTone(660, .08);
});

window.addEventListener("keydown", event => {
  if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") { keys.left = true; event.preventDefault(); }
  if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") { keys.right = true; event.preventDefault(); }
  if ((event.key === "Enter" || event.key === " ") && !running) resetGame();
});
window.addEventListener("keyup", event => {
  if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") keys.left = false;
  if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") keys.right = false;
});

function bindTouch(buttonId, key) {
  const button = document.getElementById(buttonId);
  button.addEventListener("pointerdown", event => { event.preventDefault(); keys[key] = true; });
  ["pointerup", "pointercancel", "pointerleave"].forEach(name => {
    button.addEventListener(name, () => keys[key] = false);
  });
}

bindTouch("leftButton", "left");
bindTouch("rightButton", "right");

const previewCar = document.getElementById("previewCar");
const previewGlow = document.getElementById("previewGlow");
const selectedCarName = document.getElementById("selectedCarName");
const selectedCarSpeed = document.getElementById("selectedCarSpeed");
const carNames = {
  sport: "سيارة رياضية",
  luxury: "سيارة فاخرة",
  suv: "دفع رباعي",
  classic: "سيارة كلاسيكية"
};

function updateCarPreview(button) {
  playerColor = button.dataset.color;
  playerModel = button.dataset.model;
  playerSpeed = Number(button.dataset.speed);
  player.speed = playerSpeed;
  previewCar.style.background = playerColor;
  previewGlow.style.background = playerColor;
  previewCar.className = `preview-car ${playerModel}`;
  selectedCarName.textContent = carNames[playerModel];
  selectedCarSpeed.textContent = `سرعة ${playerSpeed}`;
  localStorage.setItem("race-game-car", playerColor);
  localStorage.setItem("race-game-model", playerModel);
  localStorage.setItem("race-game-speed", String(playerSpeed));
  playerSpeedStats.innerHTML = `سرعة السيارة: <strong>${playerSpeed}</strong>`;
}

document.querySelectorAll(".car-choice").forEach(button => {
  if (button.dataset.color === playerColor) button.classList.add("selected");
  else button.classList.remove("selected");

  button.addEventListener("click", () => {
    updateCarPreview(button);
    document.querySelectorAll(".car-choice").forEach(choice => choice.classList.remove("selected"));
    button.classList.add("selected");
  });
});

const selectedCarButton = document.querySelector(".car-choice.selected");
if (selectedCarButton) updateCarPreview(selectedCarButton);

document.querySelectorAll(".store-categories button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".store-categories button").forEach(choice => choice.classList.remove("active"));
    button.classList.add("active");
  });
});

document.querySelectorAll(".track-choice").forEach(button => {
  if (button.dataset.theme === trackTheme) button.classList.add("selected");
  else button.classList.remove("selected");

  button.addEventListener("click", () => {
    trackTheme = button.dataset.theme;
    localStorage.setItem("race-game-track", trackTheme);
    document.querySelectorAll(".track-choice").forEach(choice => choice.classList.remove("selected"));
    button.classList.add("selected");
    const selectedTrackLabel = document.getElementById("selectedTrackLabel");
    const trackNames = { night: "ليلي", city: "مدينة", desert: "صحراوي" };
    if (selectedTrackLabel) selectedTrackLabel.textContent = trackNames[trackTheme];
  });
});

const selectedTrackLabel = document.getElementById("selectedTrackLabel");
if (selectedTrackLabel) {
  const trackNames = { night: "ليلي", city: "مدينة", desert: "صحراوي" };
  selectedTrackLabel.textContent = trackNames[trackTheme];
}

document.querySelectorAll(".bottom-nav button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".bottom-nav button").forEach(choice => choice.classList.remove("active"));
    button.classList.add("active");
  });
});

let installPrompt = null;
const installButton = document.getElementById("installButton");

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;
  installButton.textContent = "⬇";
  installButton.title = "تثبيت اللعبة";
});

installButton.addEventListener("click", async () => {
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
  } else {
    alert("من كروم: افتح قائمة المتصفح ⋮ ثم اختر «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق».");
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}

window.addEventListener("resize", resize);
resize();
draw();
