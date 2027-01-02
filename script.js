const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const TILE_SIZE = 40;
const COLS = canvas.width / TILE_SIZE;  // 32
const ROWS = canvas.height / TILE_SIZE; // 18
const ZONE_COLS = 8;
const ZONE_ROWS = 6;
const ZONES_X = COLS / ZONE_COLS; // 4
const ZONES_Y = ROWS / ZONE_ROWS; // 3

const TERRAIN = {
    GRASS: 0,
    FOREST: 1,
    RIVER: 2,
    MOUNTAIN: 3,
    CASTLE: 4,
    VILLAGE: 5,
    UNEXPLORED: 6,
};

const gameState = {
    gold: 100,
    wood: 50,
    food: 80,
    stone: 30,
    units: 5,
    level: 1,
    won: false,
    gameOver: false,
    timeRemaining: 0,
    resourceTimer: 0,
    enemyAiTimer: 0,
    enemyResources: { gold: 80, wood: 40, food: 60, stone: 20 },
    time: 0,
    lastTime: 0,
    hoveredZone: null,
    selectedZone: null,
    selectedSoldier: null,
    selectedBuilding: null,
    restartHovered: false,
};

const RESTART_BTN = {
    x: canvas.width - 116,
    y: 8,
    w: 100,
    h: 28,
};

const NEXT_LEVEL_BTN = {
    x: canvas.width / 2 - 90,
    y: canvas.height / 2 + 42,
    w: 180,
    h: 34,
};

const RECRUIT_UNITS = [
    {
        id: "spearman",
        label: "Recruit Spearman",
        name: "Spearman",
        moveRange: 3,
        cost: { gold: 30, wood: 20, food: 20, stone: 0 },
        x: 16,
        y: canvas.height - 96,
        w: 210,
        h: 36,
    },
    {
        id: "knight",
        label: "Recruit Knight",
        name: "Knight",
        moveRange: 4,
        cost: { gold: 60, wood: 30, food: 40, stone: 15 },
        x: 16,
        y: canvas.height - 52,
        w: 210,
        h: 36,
    },
];

const BUILD_TYPES = [
    {
        id: "farm",
        label: "Farm",
        cost: { gold: 25, wood: 15, food: 0, stone: 0 },
        x: 240,
        y: canvas.height - 96,
        w: 150,
        h: 36,
    },
    {
        id: "barracks",
        label: "Barracks",
        cost: { gold: 40, wood: 30, food: 0, stone: 20 },
        x: 400,
        y: canvas.height - 96,
        w: 150,
        h: 36,
    },
    {
        id: "watchtower",
        label: "Watchtower",
        cost: { gold: 30, wood: 20, food: 0, stone: 25 },
        x: 240,
        y: canvas.height - 52,
        w: 150,
        h: 36,
    },
    {
        id: "house",
        label: "House",
        cost: { gold: 20, wood: 25, food: 0, stone: 0 },
        x: 400,
        y: canvas.height - 52,
        w: 150,
        h: 36,
    },
];

const buildings = [];
const movingObstacles = [];
const effects = [];

let audioCtx = null;
let bgMusicStarted = false;

function initAudio() {
    if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (AudioContext) {
            audioCtx = new AudioContext();
        }
    }
    if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume();
    }
    if (audioCtx && !bgMusicStarted) {
        bgMusicStarted = true;
        startBgMusic();
    }
}

function playSfx(type) {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;

    const playTone = (freq, duration, wave = "sine", vol = 0.08, delay = 0) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + delay);
        gain.gain.setValueAtTime(vol, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + duration);
    };

    if (type === "click") {
        playTone(520, 0.08, "triangle", 0.07);
    } else if (type === "resource") {
        playTone(880, 0.12, "sine", 0.04);
        playTone(1174, 0.15, "sine", 0.03, 0.06);
    } else if (type === "capture") {
        playTone(440, 0.18, "triangle", 0.08, 0);
        playTone(554, 0.18, "triangle", 0.08, 0.09);
        playTone(659, 0.28, "triangle", 0.09, 0.18);
    } else if (type === "victory") {
        [523, 659, 784, 1046].forEach((f, i) => playTone(f, 0.35, "triangle", 0.09, i * 0.1));
    } else if (type === "defeat") {
        [330, 293, 247, 196].forEach((f, i) => playTone(f, 0.35, "sawtooth", 0.05, i * 0.14));
    }
}

function startBgMusic() {
    if (!audioCtx) return;
    const notes = [261.6, 293.7, 329.6, 392.0, 440.0, 392.0, 329.6, 293.7];
    let step = 0;
    setInterval(() => {
        if (!audioCtx || audioCtx.state !== "running") return;
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(notes[step % notes.length], now);
        gain.gain.setValueAtTime(0.018, now);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.7);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.75);
        step++;
    }, 750);
}

function spawnFloatingText(x, y, text, color = "#facc15") {
    effects.push({ type: "text", x, y, text, color, life: 1.2, maxLife: 1.2 });
}

function spawnCaptureRing(x, y, color = "#60a5fa") {
    effects.push({ type: "ring", x, y, color, radius: 12, life: 0.9, maxLife: 0.9 });
}

function updateEffects(dt) {
    for (let i = effects.length - 1; i >= 0; i--) {
        const ef = effects[i];
        ef.life -= dt;
        if (ef.type === "text") {
            ef.y -= 24 * dt;
        } else if (ef.type === "ring") {
            ef.radius += 110 * dt;
        }
        if (ef.life <= 0) {
            effects.splice(i, 1);
        }
    }
}

function drawEffects() {
    for (const ef of effects) {
        const alpha = Math.max(0, ef.life / ef.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (ef.type === "text") {
            ctx.font = "700 13px system-ui, sans-serif";
            ctx.fillStyle = ef.color;
            ctx.textAlign = "center";
            ctx.fillText(ef.text, ef.x, ef.y);
        } else if (ef.type === "ring") {
            ctx.strokeStyle = ef.color;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(ef.x, ef.y, ef.radius, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
    }
}

function initMovingObstacles() {
    movingObstacles.length = 0;
    movingObstacles.push(
        {
            type: "rock",
            x: 12 * TILE_SIZE + TILE_SIZE / 2,
            y: 8 * TILE_SIZE + TILE_SIZE / 2,
            baseX: 12 * TILE_SIZE + TILE_SIZE / 2,
            baseY: 8 * TILE_SIZE + TILE_SIZE / 2,
            range: 90,
            speed: 1.4,
            radius: 14,
        },
        {
            type: "barrier",
            x: 15 * TILE_SIZE + TILE_SIZE / 2,
            y: 9 * TILE_SIZE + TILE_SIZE / 2,
            length: 34,
            angle: 0,
            speed: 1.8,
            radius: 8,
        },
        {
            type: "cart",
            x: 11 * TILE_SIZE + TILE_SIZE / 2,
            y: 11 * TILE_SIZE + TILE_SIZE / 2,
            minX: 11 * TILE_SIZE + TILE_SIZE / 2,
            maxX: 16 * TILE_SIZE + TILE_SIZE / 2,
            vx: 65,
            radius: 14,
        }
    );
}

function updateMovingObstacles(dt) {
    for (const obs of movingObstacles) {
        if (obs.type === "rock") {
            obs.x = obs.baseX + Math.sin(gameState.time * obs.speed) * obs.range;
        } else if (obs.type === "barrier") {
            obs.angle += obs.speed * dt;
        } else if (obs.type === "cart") {
            obs.x += obs.vx * dt;
            if (obs.x >= obs.maxX) {
                obs.x = obs.maxX;
                obs.vx = -Math.abs(obs.vx);
            } else if (obs.x <= obs.minX) {
                obs.x = obs.minX;
                obs.vx = Math.abs(obs.vx);
            }
        }
    }
}

function collidesWithObstacle(cx, cy, soldierRadius = 10) {
    for (const obs of movingObstacles) {
        if (obs.type === "rock" || obs.type === "cart") {
            if (Math.hypot(cx - obs.x, cy - obs.y) < soldierRadius + obs.radius) {
                return true;
            }
        } else if (obs.type === "barrier") {
            const dx = Math.cos(obs.angle) * obs.length;
            const dy = Math.sin(obs.angle) * obs.length;
            const x1 = obs.x - dx;
            const y1 = obs.y - dy;
            const x2 = obs.x + dx;
            const y2 = obs.y + dy;

            const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
            const t = Math.max(0, Math.min(1, ((cx - x1) * (x2 - x1) + (cy - y1) * (y2 - y1)) / l2));
            const projX = x1 + t * (x2 - x1);
            const projY = y1 + t * (y2 - y1);
            if (Math.hypot(cx - projX, cy - projY) < soldierRadius + obs.radius) {
                return true;
            }
        }
    }
    return false;
}

function drawMovingObstacles() {
    for (const obs of movingObstacles) {
        if (obs.type === "rock") {
            ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
            ctx.beginPath();
            ctx.ellipse(obs.x, obs.y + 8, obs.radius, obs.radius * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = "#64748b";
            ctx.beginPath();
            ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#94a3b8";
            ctx.lineWidth = 2;
            ctx.stroke();
        } else if (obs.type === "barrier") {
            const dx = Math.cos(obs.angle) * obs.length;
            const dy = Math.sin(obs.angle) * obs.length;
            ctx.strokeStyle = "#b45309";
            ctx.lineWidth = 8;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(obs.x - dx, obs.y - dy);
            ctx.lineTo(obs.x + dx, obs.y + dy);
            ctx.stroke();

            ctx.fillStyle = "#475569";
            ctx.beginPath();
            ctx.arc(obs.x, obs.y, 7, 0, Math.PI * 2);
            ctx.fill();
        } else if (obs.type === "cart") {
            ctx.fillStyle = "#78350f";
            ctx.fillRect(obs.x - 14, obs.y - 9, 28, 18);
            ctx.fillStyle = "#d97706";
            ctx.fillRect(obs.x - 10, obs.y - 6, 20, 12);
            ctx.fillStyle = "#1e293b";
            ctx.beginPath();
            ctx.arc(obs.x - 9, obs.y + 10, 4, 0, Math.PI * 2);
            ctx.arc(obs.x + 9, obs.y + 10, 4, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

const BASE_MAP_GRID = mapGrid.map((row) => [...row]);

function buildLevelMap(level) {
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            mapGrid[r][c] = BASE_MAP_GRID[r][c];
        }
    }

    if (level === 2) {
        // Smaller playable area: lock outer 3-tile border as unexplored
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (r < 3 || r >= ROWS - 3 || c < 4 || c >= COLS - 4) {
                    mapGrid[r][c] = TERRAIN.UNEXPLORED;
                }
            }
        }
        // Difficult terrain: mountain ridges & river choke points
        mapGrid[5][14] = TERRAIN.MOUNTAIN;
        mapGrid[6][14] = TERRAIN.MOUNTAIN;
        mapGrid[7][15] = TERRAIN.MOUNTAIN;
        mapGrid[10][15] = TERRAIN.RIVER;
        mapGrid[11][15] = TERRAIN.RIVER;
        // Additional contested resource zones
        mapGrid[5][17] = TERRAIN.VILLAGE;
        mapGrid[12][17] = TERRAIN.VILLAGE;
        mapGrid[8][19] = TERRAIN.FOREST;
        mapGrid[9][19] = TERRAIN.FOREST;
    }
}

function startLevel(level) {
    gameState.level = level;
    gameState.won = false;
    gameState.gameOver = false;
    gameState.timeRemaining = level === 2 ? 120 : 0;
    gameState.gold = 100;
    gameState.wood = 50;
    gameState.food = 80;
    gameState.stone = 30;
    gameState.units = 5;
    gameState.resourceTimer = 0;
    gameState.enemyAiTimer = 0;
    gameState.enemyResources = { gold: 80, wood: 40, food: 60, stone: 20 };
    gameState.selectedZone = null;
    gameState.hoveredZone = null;
    gameState.selectedSoldier = null;
    gameState.selectedBuilding = null;

    buildLevelMap(level);

    playerKingdom.territory.clear();
    initPlayerKingdom(2);

    buildings.length = 0;
    zones.length = 0;
    initZones();
    initSoldiers();
    initEnemySoldiers();
    initMovingObstacles();
}

const ZONE_NAMES = [
    "Frostpeak Wilds", "Highland Pass", "Eastern Ridge", "Shadowed Frontier",
    "Western Woods", "Heartland", "Riverbend", "Mistwood",
    "Southern Crags", "Greenvale", "Sunlit Plains", "Faravel",
];

const enemySoldiers = [];

function initEnemySoldiers() {
    enemySoldiers.length = 0;
    const startPositions = [
        { col: 19, row: 6 },
        { col: 21, row: 6 },
        { col: 20, row: 7 },
    ];
    startPositions.forEach((pos, idx) => {
        enemySoldiers.push({
            id: 100 + idx + 1,
            col: pos.col,
            row: pos.row,
            x: pos.col * TILE_SIZE,
            y: pos.row * TILE_SIZE,
            path: [],
            moveRange: 3,
        });
    });
}

const soldiers = [];

function initSoldiers() {
    soldiers.length = 0;
    const startPositions = [
        { col: 8, row: 9, name: "Royal Guard" },
        { col: 10, row: 9, name: "Vanguard" },
        { col: 9, row: 8, name: "Scout" },
        { col: 9, row: 10, name: "Spearman" },
        { col: 8, row: 10, name: "Knight" },
    ];
    startPositions.forEach((pos, idx) => {
        soldiers.push({
            id: idx + 1,
            col: pos.col,
            row: pos.row,
            x: pos.col * TILE_SIZE,
            y: pos.row * TILE_SIZE,
            path: [],
            moveRange: 3,
            name: pos.name,
        });
    });
}

function getSoldierAtPixel(px, py) {
    const col = Math.floor(px / TILE_SIZE);
    const row = Math.floor(py / TILE_SIZE);
    return soldiers.find((s) => s.col === col && s.row === row) || null;
}

const zones = [];

function initZones() {
    for (let zy = 0; zy < ZONES_Y; zy++) {
        for (let zx = 0; zx < ZONES_X; zx++) {
            const id = zy * ZONES_X + zx;
            let gold = 0;
            let wood = 0;
            let food = 0;
            let stone = 0;
            let unexploredCount = 0;
            const totalTiles = ZONE_COLS * ZONE_ROWS;

            for (let r = zy * ZONE_ROWS; r < (zy + 1) * ZONE_ROWS; r++) {
                for (let c = zx * ZONE_COLS; c < (zx + 1) * ZONE_COLS; c++) {
                    const t = mapGrid[r][c];
                    if (t === TERRAIN.FOREST) wood += 2;
                    else if (t === TERRAIN.VILLAGE) { gold += 5; food += 4; }
                    else if (t === TERRAIN.CASTLE) { gold += 10; stone += 2; }
                    else if (t === TERRAIN.MOUNTAIN) { gold += 2; stone += 3; }
                    else if (t === TERRAIN.GRASS) food += 1;
                    else if (t === TERRAIN.UNEXPLORED) unexploredCount++;
                }
            }

            const isPlayerStart = zx === 1 && zy === 1;
            const isEnemyStart = (zx === 1 && zy === 0) || (zx === 2 && zy === 1);
            const isUnexplored = unexploredCount > totalTiles * 0.6;

            let owner = "Neutral";
            let captureStatus = "Capturable";
            if (isPlayerStart) {
                owner = "Player";
                captureStatus = "Owned";
            } else if (isEnemyStart) {
                owner = "Enemy";
                captureStatus = "Enemy Held (Locked)";
            } else if (isUnexplored) {
                owner = "Unexplored";
                captureStatus = "Locked (Unexplored)";
            }

            zones.push({
                id,
                name: ZONE_NAMES[id] || `Zone ${id + 1}`,
                zx,
                zy,
                owner,
                captureStatus,
                resources: { gold, wood, food, stone },
            });
        }
    }
}

function getZoneAtPixel(px, py) {
    const col = Math.floor(px / TILE_SIZE);
    const row = Math.floor(py / TILE_SIZE);
    const zx = Math.floor(col / ZONE_COLS);
    const zy = Math.floor(row / ZONE_ROWS);
    if (zx < 0 || zx >= ZONES_X || zy < 0 || zy >= ZONES_Y) return null;
    return zones[zy * ZONES_X + zx];
}

const playerKingdom = {
    name: "Player Kingdom",
    castle: { col: 9, row: 9 },
    territory: new Set(),
};

function initPlayerKingdom(radius = 2) {
    const { col: cx, row: cy } = playerKingdom.castle;
    for (let r = cy - radius; r <= cy + radius; r++) {
        for (let c = cx - radius; c <= cx + radius; c++) {
            if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
                if (mapGrid[r][c] !== TERRAIN.UNEXPLORED) {
                    playerKingdom.territory.add(`${c},${r}`);
                }
            }
        }
    }
}

function isPlayerTile(col, row) {
    return playerKingdom.territory.has(`${col},${row}`);
}

// 32x18 hand-crafted strategy map
// 0: Grass, 1: Forest, 2: River, 3: Mountain, 4: Castle, 5: Village, 6: Unexplored
const mapGrid = [
    [6, 6, 6, 6, 6, 6, 3, 3, 1, 1, 0, 0, 2, 0, 0, 1, 1, 3, 3, 3, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6],
    [6, 6, 6, 6, 6, 3, 3, 1, 1, 0, 0, 2, 2, 0, 5, 0, 1, 1, 3, 3, 3, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6],
    [6, 6, 6, 6, 3, 3, 1, 1, 0, 0, 2, 2, 0, 0, 0, 0, 0, 1, 1, 3, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6],
    [6, 6, 6, 1, 1, 0, 0, 0, 0, 2, 2, 0, 0, 4, 0, 0, 0, 0, 1, 1, 1, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6],
    [6, 6, 1, 1, 0, 0, 5, 0, 2, 2, 0, 0, 0, 0, 0, 0, 5, 0, 0, 1, 1, 0, 0, 6, 6, 6, 6, 6, 6, 6, 6, 6],
    [6, 1, 1, 0, 0, 0, 0, 0, 2, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 6, 6, 6, 6, 6, 6, 6, 6],
    [6, 1, 0, 0, 1, 1, 0, 2, 2, 0, 1, 1, 1, 0, 0, 0, 1, 0, 0, 0, 4, 0, 0, 0, 0, 6, 6, 6, 6, 6, 6, 6],
    [0, 0, 0, 1, 1, 1, 0, 2, 0, 0, 0, 1, 0, 0, 5, 0, 1, 1, 0, 0, 0, 0, 5, 0, 0, 0, 6, 6, 6, 6, 6, 6],
    [0, 0, 5, 0, 1, 0, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 1, 6, 6, 6, 6, 6, 6],
    [0, 0, 0, 0, 0, 0, 2, 0, 0, 4, 0, 0, 0, 2, 2, 2, 0, 0, 0, 1, 1, 0, 0, 1, 1, 3, 3, 6, 6, 6, 6, 6],
    [1, 0, 0, 0, 0, 2, 2, 0, 0, 0, 0, 0, 2, 2, 0, 2, 2, 0, 1, 1, 1, 0, 0, 0, 3, 3, 3, 6, 6, 6, 6, 6],
    [1, 1, 0, 0, 2, 2, 0, 0, 5, 0, 0, 2, 2, 0, 0, 0, 2, 2, 0, 1, 0, 0, 5, 0, 0, 3, 6, 6, 6, 6, 6, 6],
    [3, 1, 0, 2, 2, 0, 0, 0, 0, 0, 2, 2, 0, 0, 1, 0, 0, 2, 2, 0, 0, 0, 0, 0, 0, 6, 6, 6, 6, 6, 6, 6],
    [3, 3, 0, 2, 0, 0, 1, 1, 0, 0, 2, 0, 0, 1, 1, 1, 0, 0, 2, 2, 0, 0, 0, 1, 6, 6, 6, 6, 6, 6, 6, 6],
    [6, 3, 2, 2, 0, 1, 1, 1, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 0, 2, 2, 0, 1, 1, 6, 6, 6, 6, 6, 6, 6, 6],
    [6, 6, 2, 0, 0, 0, 1, 0, 0, 5, 2, 0, 0, 0, 0, 0, 5, 0, 0, 0, 2, 2, 1, 6, 6, 6, 6, 6, 6, 6, 6, 6],
    [6, 6, 6, 6, 0, 0, 0, 0, 0, 0, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6],
    [6, 6, 6, 6, 6, 6, 6, 0, 0, 0, 0, 2, 2, 0, 0, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6],
];

// Deterministic pseudo-random helper for consistent tile details
function tileHash(col, row) {
    const n = Math.sin(col * 127.1 + row * 311.7) * 43758.5453123;
    return n - Math.floor(n);
}

function drawGrass(x, y, col, row) {
    const h = tileHash(col, row);
    ctx.fillStyle = h > 0.5 ? "#3f6d3a" : "#3a6535";
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

    // Subtle grass tufts
    if (h > 0.65) {
        ctx.fillStyle = "#4d8046";
        ctx.fillRect(x + 8, y + 12, 3, 5);
        ctx.fillRect(x + 13, y + 14, 2, 4);
    } else if (h < 0.25) {
        ctx.fillStyle = "#335b2f";
        ctx.fillRect(x + 24, y + 26, 3, 4);
    }
}

function drawRiver(x, y, col, row) {
    // Sandy/grassy bank base
    ctx.fillStyle = "#2b6cb0";
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

    // Animated water shimmer
    const wave = Math.sin(gameState.time * 2.5 + col * 0.8 + row * 0.6);
    ctx.fillStyle = wave > 0 ? "rgba(144, 205, 244, 0.35)" : "rgba(99, 179, 237, 0.2)";
    ctx.fillRect(x + 6, y + 12 + wave * 2, 16, 3);
    ctx.fillRect(x + 18, y + 26 - wave * 2, 14, 2);
}

function drawForest(x, y, col, row) {
    drawGrass(x, y, col, row);

    const trees = [
        { dx: 12, dy: 14, r: 9, color: "#1e4620" },
        { dx: 27, dy: 17, r: 8, color: "#255227" },
        { dx: 19, dy: 27, r: 10, color: "#1a3d1c" },
    ];

    for (const t of trees) {
        // Tree shadow
        ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
        ctx.beginPath();
        ctx.ellipse(x + t.dx + 2, y + t.dy + 5, t.r, t.r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();

        // Tree canopy
        ctx.fillStyle = t.color;
        ctx.beginPath();
        ctx.arc(x + t.dx, y + t.dy, t.r, 0, Math.PI * 2);
        ctx.fill();

        // Highlight
        ctx.fillStyle = "#316834";
        ctx.beginPath();
        ctx.arc(x + t.dx - 2, y + t.dy - 2, t.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawMountain(x, y, col, row) {
    drawGrass(x, y, col, row);

    // Main peak shadow
    ctx.fillStyle = "#4a5568";
    ctx.beginPath();
    ctx.moveTo(x + 4, y + TILE_SIZE - 4);
    ctx.lineTo(x + TILE_SIZE / 2, y + 5);
    ctx.lineTo(x + TILE_SIZE - 4, y + TILE_SIZE - 4);
    ctx.closePath();
    ctx.fill();

    // Lit left face
    ctx.fillStyle = "#718096";
    ctx.beginPath();
    ctx.moveTo(x + 4, y + TILE_SIZE - 4);
    ctx.lineTo(x + TILE_SIZE / 2, y + 5);
    ctx.lineTo(x + TILE_SIZE / 2, y + TILE_SIZE - 4);
    ctx.closePath();
    ctx.fill();

    // Snow cap
    ctx.fillStyle = "#edf2f7";
    ctx.beginPath();
    ctx.moveTo(x + TILE_SIZE / 2, y + 5);
    ctx.lineTo(x + TILE_SIZE / 2 - 7, y + 16);
    ctx.lineTo(x + TILE_SIZE / 2, y + 13);
    ctx.lineTo(x + TILE_SIZE / 2 + 7, y + 16);
    ctx.closePath();
    ctx.fill();
}

function drawCastle(x, y, col, row) {
    drawGrass(x, y, col, row);

    // Stone courtyard shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.fillRect(x + 6, y + 28, 28, 8);

    // Main keep
    ctx.fillStyle = "#a0aec0";
    ctx.fillRect(x + 8, y + 14, 24, 18);

    // Side towers
    ctx.fillStyle = "#cbd5e0";
    ctx.fillRect(x + 6, y + 10, 8, 22);
    ctx.fillRect(x + 26, y + 10, 8, 22);

    // Crenellations
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(x + 6, y + 7, 3, 3);
    ctx.fillRect(x + 11, y + 7, 3, 3);
    ctx.fillRect(x + 26, y + 7, 3, 3);
    ctx.fillRect(x + 31, y + 7, 3, 3);

    // Gate
    ctx.fillStyle = "#4a3219";
    ctx.fillRect(x + 16, y + 22, 8, 10);

    // Banner
    ctx.fillStyle = "#e53e3e";
    ctx.fillRect(x + 19, y + 4, 2, 10);
    ctx.fillRect(x + 21, y + 4, 6, 4);
}

function drawVillage(x, y, col, row) {
    drawGrass(x, y, col, row);

    const houses = [
        { dx: 8, dy: 14 },
        { dx: 22, dy: 20 },
    ];

    for (const h of houses) {
        // Wall
        ctx.fillStyle = "#e2d5b5";
        ctx.fillRect(x + h.dx, y + h.dy + 4, 10, 8);

        // Pitched roof
        ctx.fillStyle = "#9b2c2c";
        ctx.beginPath();
        ctx.moveTo(x + h.dx - 2, y + h.dy + 5);
        ctx.lineTo(x + h.dx + 5, y + h.dy - 2);
        ctx.lineTo(x + h.dx + 12, y + h.dy + 5);
        ctx.closePath();
        ctx.fill();

        // Warm window
        ctx.fillStyle = "#f6e05e";
        ctx.fillRect(x + h.dx + 4, y + h.dy + 7, 3, 3);
    }
}

function drawUnexplored(x, y, col, row) {
    ctx.fillStyle = "#171c24";
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

    // Subtle drifting mist
    const drift = Math.sin(gameState.time * 0.8 + col * 0.5 + row * 0.7);
    ctx.fillStyle = `rgba(45, 55, 72, ${0.28 + drift * 0.08})`;
    ctx.beginPath();
    ctx.arc(x + TILE_SIZE / 2 + drift * 3, y + TILE_SIZE / 2, 14, 0, Math.PI * 2);
    ctx.fill();
}

function drawKingdomBoundary() {
    // Unified territory tint
    ctx.fillStyle = "rgba(59, 130, 246, 0.18)";
    for (const key of playerKingdom.territory) {
        const [col, row] = key.split(",").map(Number);
        ctx.fillRect(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    }

    // Crisp, glowing connected outer boundary lines
    ctx.save();
    ctx.shadowColor = "#3b82f6";
    ctx.shadowBlur = 8;
    ctx.strokeStyle = "#60a5fa";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";

    for (const key of playerKingdom.territory) {
        const [col, row] = key.split(",").map(Number);
        const x = col * TILE_SIZE;
        const y = row * TILE_SIZE;

        if (!isPlayerTile(col, row - 1)) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + TILE_SIZE, y);
            ctx.stroke();
        }
        if (!isPlayerTile(col, row + 1)) {
            ctx.beginPath();
            ctx.moveTo(x, y + TILE_SIZE);
            ctx.lineTo(x + TILE_SIZE, y + TILE_SIZE);
            ctx.stroke();
        }
        if (!isPlayerTile(col - 1, row)) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + TILE_SIZE);
            ctx.stroke();
        }
        if (!isPlayerTile(col + 1, row)) {
            ctx.beginPath();
            ctx.moveTo(x + TILE_SIZE, y);
            ctx.lineTo(x + TILE_SIZE, y + TILE_SIZE);
            ctx.stroke();
        }
    }
    ctx.restore();

    // Kingdom label above central castle
    const labelX = playerKingdom.castle.col * TILE_SIZE + TILE_SIZE / 2;
    const labelY = playerKingdom.castle.row * TILE_SIZE - 8;
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
    ctx.fillRect(labelX - 50, labelY - 9, 100, 18);
    ctx.fillStyle = "#93c5fd";
    ctx.fillText(playerKingdom.name, labelX, labelY);
    ctx.textAlign = "left";
}

function drawZones() {
    const zoneW = ZONE_COLS * TILE_SIZE;
    const zoneH = ZONE_ROWS * TILE_SIZE;

    for (const z of zones) {
        const x = z.zx * zoneW;
        const y = z.zy * zoneH;

        // Territory state tint & dashed border
        if (z.owner === "Player") {
            ctx.fillStyle = "rgba(59, 130, 246, 0.15)";
            ctx.fillRect(x, y, zoneW, zoneH);
        } else if (z.owner === "Enemy") {
            ctx.fillStyle = "rgba(239, 68, 68, 0.18)";
            ctx.fillRect(x, y, zoneW, zoneH);
        } else if (z.owner === "Neutral") {
            ctx.fillStyle = "rgba(250, 204, 21, 0.06)";
            ctx.fillRect(x, y, zoneW, zoneH);
        }

        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle =
            z.owner === "Player"
                ? "rgba(96, 165, 250, 0.6)"
                : z.owner === "Enemy"
                    ? "rgba(248, 113, 113, 0.7)"
                    : z.owner === "Neutral"
                        ? "rgba(250, 204, 21, 0.35)"
                        : "rgba(255, 255, 255, 0.16)";
        ctx.lineWidth = z.owner === "Player" || z.owner === "Enemy" ? 1.5 : 1;
        ctx.strokeRect(x, y, zoneW, zoneH);
        ctx.restore();

        // Highlight hovered or selected zone
        const isSelected = gameState.selectedZone && gameState.selectedZone.id === z.id;
        const isHovered = gameState.hoveredZone && gameState.hoveredZone.id === z.id;

        if (isSelected || isHovered) {
            ctx.fillStyle = isSelected ? "rgba(250, 204, 21, 0.12)" : "rgba(255, 255, 255, 0.08)";
            ctx.fillRect(x, y, zoneW, zoneH);

            ctx.strokeStyle = isSelected ? "#facc15" : "rgba(255, 255, 255, 0.55)";
            ctx.lineWidth = isSelected ? 2.5 : 1.5;
            ctx.strokeRect(x + 1, y + 1, zoneW - 2, zoneH - 2);
        }
    }
}

function drawZoneInfoPanel() {
    const z = gameState.selectedZone;
    if (!z) return;

    const panelW = 260;
    const panelH = 148;
    const px = canvas.width - panelW - 16;
    const py = canvas.height - panelH - 16;

    // Panel background
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px, py, panelW, panelH, 8);
    ctx.fill();
    ctx.stroke();

    // Title
    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 16px system-ui, sans-serif";
    ctx.textBaseline = "top";
    ctx.fillText(z.name, px + 14, py + 14);

    // Ownership & Capture Status
    const ownerColor =
        z.owner === "Player" ? "#60a5fa" :
            z.owner === "Neutral" ? "#facc15" : "#94a3b8";

    ctx.font = "600 13px system-ui, sans-serif";
    ctx.fillStyle = ownerColor;
    ctx.fillText(`Owner: ${z.owner}`, px + 14, py + 42);

    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`Status: ${z.captureStatus}`, px + 14, py + 64);

    // Resources
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.fillText("ZONE RESOURCES", px + 14, py + 92);

    ctx.fillStyle = "#f1f5f9";
    ctx.font = "500 13px system-ui, sans-serif";
    ctx.fillText(
        `Gold: +${z.resources.gold}   Wood: +${z.resources.wood}   Food: +${z.resources.food}`,
        px + 14,
        py + 114
    );
}

function isTileWalkable(col, row, movingSoldier) {
    if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return false;
    const t = mapGrid[row][col];
        if (
            t === TERRAIN.MOUNTAIN ||
            t === TERRAIN.RIVER ||
            t === TERRAIN.UNEXPLORED ||
            t === TERRAIN.CASTLE
        ) {
            return false;
        }
        if (buildings.some((b) => b.col === col && b.row === row)) {
            return false;
        }
        if (collidesWithObstacle(col * TILE_SIZE + TILE_SIZE / 2, row * TILE_SIZE + TILE_SIZE / 2)) {
            return false;
        }
        return (
            !soldiers.some((s) => s.id !== movingSoldier.id && s.col === col && s.row === row) &&
            !enemySoldiers.some((e) => e.id !== movingSoldier.id && e.col === col && e.row === row)
        );
    }

    function collidesWithSolid(cx, cy, movingSoldier, soldierRadius = 10) {
        if (collidesWithObstacle(cx, cy, soldierRadius)) return true;

        for (const other of [...soldiers, ...enemySoldiers]) {
            if (other.id === movingSoldier.id) continue;
            const ox = other.x + TILE_SIZE / 2;
            const oy = other.y + TILE_SIZE / 2;
            if (Math.hypot(cx - ox, cy - oy) < soldierRadius * 1.8) {
                return true;
            }
        }

        for (const b of buildings) {
            const bx = b.col * TILE_SIZE + TILE_SIZE / 2;
            const by = b.row * TILE_SIZE + TILE_SIZE / 2;
            if (Math.hypot(cx - bx, cy - by) < soldierRadius + 14) {
                return true;
            }
        }

        return false;
    }

    function findPath(startCol, startRow, targetCol, targetRow, movingSoldier) {
        if (!isTileWalkable(targetCol, targetRow, movingSoldier)) return null;
        if (startCol === targetCol && startRow === targetRow) return null;

        const queue = [{ col: startCol, row: startRow, path: [] }];
        const visited = new Set([`${startCol},${startRow}`]);
        const dirs = [
            [0, -1],
            [0, 1],
            [-1, 0],
            [1, 0],
        ];

        while (queue.length > 0) {
            const curr = queue.shift();
            if (curr.path.length >= movingSoldier.moveRange) continue;

            for (const [dc, dr] of dirs) {
                const nc = curr.col + dc;
                const nr = curr.row + dr;
                const key = `${nc},${nr}`;
                if (visited.has(key)) continue;
                if (!isTileWalkable(nc, nr, movingSoldier)) continue;

                const nextPath = [...curr.path, { col: nc, row: nr }];
                if (nc === targetCol && nr === targetRow) {
                    return nextPath;
                }
                visited.add(key);
                queue.push({ col: nc, row: nr, path: nextPath });
            }
        }
        return null;
    }

    function drawMovementRange(soldier) {
        for (let r = soldier.row - soldier.moveRange; r <= soldier.row + soldier.moveRange; r++) {
            for (let c = soldier.col - soldier.moveRange; c <= soldier.col + soldier.moveRange; c++) {
                if (!findPath(soldier.col, soldier.row, c, r, soldier)) continue;

                const x = c * TILE_SIZE;
                const y = r * TILE_SIZE;
                ctx.fillStyle = "rgba(56, 189, 248, 0.22)";
                ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
                ctx.strokeStyle = "rgba(125, 211, 252, 0.55)";
                ctx.lineWidth = 1;
                ctx.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
            }
        }
    }

    function drawEnemySoldiers() {
        for (const e of enemySoldiers) {
            const cx = e.x + TILE_SIZE / 2;
            const cy = e.y + TILE_SIZE / 2;

            // Unit shadow
            ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
            ctx.beginPath();
            ctx.ellipse(cx, cy + 10, 10, 5, 0, 0, Math.PI * 2);
            ctx.fill();

            // Enemy body (crimson tunic)
            ctx.fillStyle = "#dc2626";
            ctx.beginPath();
            ctx.arc(cx, cy + 2, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#fca5a5";
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Dark steel helmet
            ctx.fillStyle = "#475569";
            ctx.beginPath();
            ctx.arc(cx, cy - 5, 6, 0, Math.PI * 2);
            ctx.fill();

            // Spear accent
            ctx.strokeStyle = "#94a3b8";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cx + 8, cy + 8);
            ctx.lineTo(cx + 12, cy - 10);
            ctx.stroke();
        }
    }

    function updateEnemyAI(dt) {
        if (gameState.level === 1) return; // Level 1 is a peaceful training environment
        gameState.enemyAiTimer += dt;
        if (gameState.enemyAiTimer < 2.5) return;
        gameState.enemyAiTimer -= 2.5;

        const neutralZones = zones.filter((z) => z.owner === "Neutral");
        const enemyZones = zones.filter((z) => z.owner === "Enemy");

        // Identify threatened enemy zones (player soldier inside or adjacent)
        const threatenedZone = enemyZones.find((ez) => {
            const zc = ez.zx * ZONE_COLS + Math.floor(ZONE_COLS / 2);
            const zr = ez.zy * ZONE_ROWS + Math.floor(ZONE_ROWS / 2);
            return soldiers.some((ps) => Math.abs(ps.col - zc) + Math.abs(ps.row - zr) <= 5);
        });

        for (let i = 0; i < enemySoldiers.length; i++) {
            const e = enemySoldiers[i];
            if (e.path.length > 0) continue;

            let targetZone = null;

            // First soldier defends a threatened enemy territory if needed
            if (i === 0 && threatenedZone) {
                targetZone = threatenedZone;
            } else if (neutralZones.length > 0) {
                // Pick highest-value neutral zone weighted by resource yield vs. distance
                let bestValue = -Infinity;
                for (const z of neutralZones) {
                    const zc = z.zx * ZONE_COLS + Math.floor(ZONE_COLS / 2);
                    const zr = z.zy * ZONE_ROWS + Math.floor(ZONE_ROWS / 2);
                    const dist = Math.max(1, Math.abs(zc - e.col) + Math.abs(zr - e.row));
                    const resourceScore =
                        z.resources.gold * 1.5 +
                        z.resources.wood +
                        z.resources.food +
                        z.resources.stone * 1.2;
                    const value = resourceScore / dist;
                    if (value > bestValue) {
                        bestValue = value;
                        targetZone = z;
                    }
                }
            }

            if (!targetZone) continue;

            const targetCol = targetZone.zx * ZONE_COLS + Math.floor(ZONE_COLS / 2);
            const targetRow = targetZone.zy * ZONE_ROWS + Math.floor(ZONE_ROWS / 2);

            // Find best reachable tile within moveRange that gets closer to targetZone
            let bestPath = null;
            let bestScore = Math.abs(targetCol - e.col) + Math.abs(targetRow - e.row);

            for (let r = e.row - e.moveRange; r <= e.row + e.moveRange; r++) {
                for (let c = e.col - e.moveRange; c <= e.col + e.moveRange; c++) {
                    const p = findPath(e.col, e.row, c, r, e);
                    if (!p) continue;
                    const score = Math.abs(targetCol - c) + Math.abs(targetRow - r);
                    if (score < bestScore) {
                        bestScore = score;
                        bestPath = p;
                    }
                }
            }

            if (bestPath) {
                e.path = bestPath;
            }
        }

        // Enemy competes by recruiting new soldiers with collected resources
        if (
            enemySoldiers.length < 6 &&
            gameState.enemyResources.gold >= 30 &&
            gameState.enemyResources.wood >= 20 &&
            gameState.enemyResources.food >= 20
        ) {
            const cx = 20;
            const cy = 6;
            for (let r = cy - 2; r <= cy + 2; r++) {
                let spawned = false;
                for (let c = cx - 2; c <= cx + 2; c++) {
                    if (isTileWalkable(c, r, { id: -1 })) {
                        gameState.enemyResources.gold -= 30;
                        gameState.enemyResources.wood -= 20;
                        gameState.enemyResources.food -= 20;
                        enemySoldiers.push({
                            id: 100 + enemySoldiers.length + 1,
                            col: c,
                            row: r,
                            x: c * TILE_SIZE,
                            y: r * TILE_SIZE,
                            path: [],
                            moveRange: 3,
                        });
                        spawned = true;
                        break;
                    }
                }
                if (spawned) break;
            }
        }
    }

    function drawSoldiers() {
        if (gameState.selectedSoldier && gameState.selectedSoldier.path.length === 0) {
            drawMovementRange(gameState.selectedSoldier);
        }

        for (const s of soldiers) {
            const cx = s.x + TILE_SIZE / 2;
            const cy = s.y + TILE_SIZE / 2;
            const isSelected = gameState.selectedSoldier && gameState.selectedSoldier.id === s.id;

            // Glowing selection circle
            if (isSelected) {
                const pulse = 1 + Math.sin(gameState.time * 5) * 0.12;
                ctx.save();
                ctx.shadowColor = "#38bdf8";
                ctx.shadowBlur = 14;
                ctx.strokeStyle = "#7dd3fc";
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(cx, cy, 17 * pulse, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }

            // Unit shadow
            ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
            ctx.beginPath();
            ctx.ellipse(cx, cy + 10, 10, 5, 0, 0, Math.PI * 2);
            ctx.fill();

            // Soldier body (royal blue tunic)
            ctx.fillStyle = "#2563eb";
            ctx.beginPath();
            ctx.arc(cx, cy + 2, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#93c5fd";
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Helmet
            ctx.fillStyle = "#e2e8f0";
            ctx.beginPath();
            ctx.arc(cx, cy - 5, 6, 0, Math.PI * 2);
            ctx.fill();

            // Spear / sword accent
            ctx.strokeStyle = "#cbd5e1";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cx + 8, cy + 8);
            ctx.lineTo(cx + 12, cy - 10);
            ctx.stroke();
        }
    }

    function captureZone(zone) {
        if (!zone || zone.owner !== "Neutral") return;
        zone.owner = "Player";
        zone.captureStatus = "Owned";

        // Expand player's visible kingdom territory
        for (let r = zone.zy * ZONE_ROWS; r < (zone.zy + 1) * ZONE_ROWS; r++) {
            for (let c = zone.zx * ZONE_COLS; c < (zone.zx + 1) * ZONE_COLS; c++) {
                if (mapGrid[r][c] !== TERRAIN.UNEXPLORED) {
                    playerKingdom.territory.add(`${c},${r}`);
                }
            }
        }

        // Grant zone capture resource bonus
        gameState.gold += zone.resources.gold;
        gameState.wood += zone.resources.wood;
        gameState.food += zone.resources.food;
        gameState.stone += zone.resources.stone;

        // Level 1 victory condition: all available Neutral resource zones captured
        if (gameState.level === 1 && zones.every((z) => z.owner !== "Neutral")) {
            gameState.won = true;
        }
    }

    function canAfford(cost) {
        if (collidesWithObstacle(col * TILE_SIZE + TILE_SIZE / 2, row * TILE_SIZE + TILE_SIZE / 2)) {
            return false;
        }
        return (
            gameState.gold >= (cost.gold || 0) &&
            gameState.wood >= (cost.wood || 0) &&
            gameState.food >= (cost.food || 0) &&
            gameState.stone >= (cost.stone || 0)
        );
    }

    function findSpawnTile() {
        const { col: cx, row: cy } = playerKingdom.castle;
        for (let radius = 1; radius <= 4; radius++) {
            for (let r = cy - radius; r <= cy + radius; r++) {
                for (let c = cx - radius; c <= cx + radius; c++) {
                    if (isTileWalkable(c, r, { id: -1 })) {
                        return { col: c, row: r };
                    }
                }
            }
        }
        return null;
    }

    function recruitSoldier(unitDef) {
        if (!canAfford(unitDef.cost)) return false;
        const spawn = findSpawnTile();
        if (!spawn) return false;

        gameState.gold -= unitDef.cost.gold || 0;
        gameState.wood -= unitDef.cost.wood || 0;
        gameState.food -= unitDef.cost.food || 0;
        gameState.stone -= unitDef.cost.stone || 0;

        soldiers.push({
            id: soldiers.length + 1,
            col: spawn.col,
            row: spawn.row,
            x: spawn.col * TILE_SIZE,
            y: spawn.row * TILE_SIZE,
            path: [],
            moveRange: unitDef.moveRange,
            name: unitDef.name,
        });
        gameState.units = soldiers.length;
        return true;
    }

    function canBuildAt(col, row) {
        if (!isPlayerTile(col, row)) return false;
        const t = mapGrid[row][col];
        if (t !== TERRAIN.GRASS && t !== TERRAIN.FOREST) return false;
        if (buildings.some((b) => b.col === col && b.row === row)) return false;
        if (soldiers.some((s) => s.col === col && s.row === row)) return false;
        return true;
    }

    function placeBuilding(col, row, buildDef) {
        if (!canAfford(buildDef.cost) || !canBuildAt(col, row)) return false;

        gameState.gold -= buildDef.cost.gold || 0;
        gameState.wood -= buildDef.cost.wood || 0;
        gameState.food -= buildDef.cost.food || 0;
        gameState.stone -= buildDef.cost.stone || 0;

        buildings.push({ type: buildDef.id, col, row });
        gameState.selectedBuilding = null;
        return true;
    }

    function drawBuildings() {
        for (const b of buildings) {
            const x = b.col * TILE_SIZE;
            const y = b.row * TILE_SIZE;

            if (b.type === "farm") {
                ctx.fillStyle = "#ca8a04";
                ctx.fillRect(x + 4, y + 6, 32, 28);
                ctx.fillStyle = "#eab308";
                ctx.fillRect(x + 6, y + 8, 12, 24);
                ctx.fillStyle = "#991b1b";
                ctx.fillRect(x + 20, y + 12, 14, 16);
            } else if (b.type === "barracks") {
                ctx.fillStyle = "#64748b";
                ctx.fillRect(x + 5, y + 10, 30, 22);
                ctx.fillStyle = "#1d4ed8";
                ctx.fillRect(x + 5, y + 8, 30, 6);
                ctx.fillStyle = "#334155";
                ctx.fillRect(x + 16, y + 20, 8, 12);
            } else if (b.type === "watchtower") {
                ctx.fillStyle = "#94a3b8";
                ctx.fillRect(x + 12, y + 8, 16, 26);
                ctx.fillStyle = "#475569";
                ctx.fillRect(x + 10, y + 5, 20, 6);
                ctx.fillStyle = "#facc15";
                ctx.fillRect(x + 18, y + 14, 4, 5);
            } else if (b.type === "house") {
                ctx.fillStyle = "#e2d5b5";
                ctx.fillRect(x + 9, y + 16, 22, 16);
                ctx.fillStyle = "#b45309";
                ctx.beginPath();
                ctx.moveTo(x + 6, y + 17);
                ctx.lineTo(x + 20, y + 6);
                ctx.lineTo(x + 34, y + 17);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = "#fef08a";
                ctx.fillRect(x + 18, y + 21, 5, 5);
            }
        }
    }

    function drawBuildPanel() {
        for (const b of BUILD_TYPES) {
            const affordable = canAfford(b.cost);
            const isSelected = gameState.selectedBuilding && gameState.selectedBuilding.id === b.id;

            ctx.fillStyle = affordable ? "rgba(20, 83, 45, 0.9)" : "rgba(30, 41, 59, 0.78)";
            ctx.strokeStyle = isSelected ? "#facc15" : affordable ? "#4ade80" : "#475569";
            ctx.lineWidth = isSelected ? 2 : 1.5;
            ctx.beginPath();
            ctx.roundRect(b.x, b.y, b.w, b.h, 6);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = affordable ? "#f8fafc" : "#64748b";
            ctx.font = "600 13px system-ui, sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "top";
            ctx.fillText(`Build ${b.label}`, b.x + 10, b.y + 5);

            const costParts = [];
            if (b.cost.gold) costParts.push(`${b.cost.gold}G`);
            if (b.cost.wood) costParts.push(`${b.cost.wood}W`);
            if (b.cost.stone) costParts.push(`${b.cost.stone}S`);

            ctx.fillStyle = affordable ? "#cbd5e1" : "#475569";
            ctx.font = "500 11px system-ui, sans-serif";
            ctx.fillText(costParts.join("  "), b.x + 10, b.y + 20);
        }
    }

    function drawRecruitPanel() {
        for (const u of RECRUIT_UNITS) {
            const affordable = canAfford(u.cost);

            ctx.fillStyle = affordable ? "rgba(30, 58, 138, 0.9)" : "rgba(30, 41, 59, 0.78)";
            ctx.strokeStyle = affordable ? "#60a5fa" : "#475569";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(u.x, u.y, u.w, u.h, 6);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = affordable ? "#f8fafc" : "#64748b";
            ctx.font = "600 13px system-ui, sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "top";
            ctx.fillText(u.label, u.x + 10, u.y + 5);

            const costParts = [];
            if (u.cost.gold) costParts.push(`${u.cost.gold}G`);
            if (u.cost.wood) costParts.push(`${u.cost.wood}W`);
            if (u.cost.food) costParts.push(`${u.cost.food}F`);
            if (u.cost.stone) costParts.push(`${u.cost.stone}S`);

            ctx.fillStyle = affordable ? "#cbd5e1" : "#475569";
            ctx.font = "500 11px system-ui, sans-serif";
            ctx.fillText(costParts.join("  "), u.x + 10, u.y + 20);
        }
    }

    function drawInstructionsPanel() {
        if (gameState.level !== 1 || gameState.won) return;

        const px = 16;
        const py = 56;
        const pw = 310;
        const ph = 112;

        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#93c5fd";
        ctx.font = "700 13px system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText("LEVEL 1 — PEACEFUL TRAINING", px + 12, py + 10);

        ctx.fillStyle = "#e2e8f0";
        ctx.font = "500 12px system-ui, sans-serif";
        ctx.fillText("• Select: Click a blue soldier", px + 12, py + 34);
        ctx.fillText("• Move: Click a highlighted blue tile", px + 12, py + 52);
        ctx.fillText("• Capture: Move into Neutral zones", px + 12, py + 70);
        ctx.fillText("• Goal: Capture all available resource zones", px + 12, py + 88);
    }

    function drawVictoryOverlay() {
        if (!gameState.won) return;

        ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
        ctx.fillRect(0, 44, canvas.width, canvas.height - 44);

        const bw = 460;
        const bh = 180;
        const bx = (canvas.width - bw) / 2;
        const by = (canvas.height - bh) / 2;

        ctx.fillStyle = "rgba(30, 58, 138, 0.95)";
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#facc15";
        ctx.font = "700 24px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("Level 1 Victory!", canvas.width / 2, by + 36);

        const capturedCount = zones.filter((z) => z.owner === "Player").length;
        ctx.fillStyle = "#93c5fd";
        ctx.font = "600 15px system-ui, sans-serif";
        ctx.fillText(`Territories Controlled: ${capturedCount} / ${zones.length}`, canvas.width / 2, by + 74);

        ctx.fillStyle = "#e2e8f0";
        ctx.font = "500 14px system-ui, sans-serif";
        ctx.fillText(
            `Resources: ${gameState.gold} Gold  •  ${gameState.wood} Wood  •  ${gameState.food} Food  •  ${gameState.stone} Stone`,
            canvas.width / 2,
            by + 106
        );

        if (gameState.level === 1) {
            ctx.fillStyle = "#16a34a";
            ctx.strokeStyle = "#86efac";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(NEXT_LEVEL_BTN.x, NEXT_LEVEL_BTN.y, NEXT_LEVEL_BTN.w, NEXT_LEVEL_BTN.h, 6);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#ffffff";
            ctx.font = "600 13px system-ui, sans-serif";
            ctx.fillText("Next Level (Level 2)", canvas.width / 2, NEXT_LEVEL_BTN.y + NEXT_LEVEL_BTN.h / 2);
        } else {
            ctx.fillStyle = "#cbd5e1";
            ctx.font = "500 13px system-ui, sans-serif";
            ctx.fillText("Click Restart to play again.", canvas.width / 2, by + 144);
        }
        ctx.textAlign = "left";
    }

    function drawGameOverOverlay() {
        if (!gameState.gameOver) return;

        ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
        ctx.fillRect(0, 44, canvas.width, canvas.height - 44);

        const bw = 420;
        const bh = 140;
        const bx = (canvas.width - bw) / 2;
        const by = (canvas.height - bh) / 2;

        ctx.fillStyle = "rgba(127, 29, 29, 0.95)";
        ctx.strokeStyle = "#f87171";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#fecaca";
        ctx.font = "700 24px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("Time's Up — Game Over!", canvas.width / 2, by + 48);

        ctx.fillStyle = "#f8fafc";
        ctx.font = "500 14px system-ui, sans-serif";
        ctx.fillText("Click Restart to try again.", canvas.width / 2, by + 94);
        ctx.textAlign = "left";
    }

    function update(dt) {
        if (gameState.won || gameState.gameOver) return;

        gameState.time += dt;
        if (gameState.level === 2) {
            gameState.timeRemaining = Math.max(0, gameState.timeRemaining - dt);
            if (gameState.timeRemaining <= 0) {
                gameState.gameOver = true;
                return;
            }
        }
        updateMovingObstacles(dt);
        gameState.resourceTimer += dt;

        if (gameState.resourceTimer >= 3) {
            gameState.resourceTimer -= 3;
            for (const z of zones) {
                if (z.owner === "Player") {
                    gameState.gold += z.resources.gold;
                    gameState.wood += z.resources.wood;
                    gameState.food += z.resources.food;
                    gameState.stone += z.resources.stone;
                }
            }
        }

        updateEnemyAI(dt);

        const moveSpeed = 180; // pixels per second
        for (const s of [...soldiers, ...enemySoldiers]) {
            if (s.path.length > 0) {
                const target = s.path[0];
                const tx = target.col * TILE_SIZE;
                const ty = target.row * TILE_SIZE;
                const dx = tx - s.x;
                const dy = ty - s.y;
                const dist = Math.hypot(dx, dy);
                const step = moveSpeed * dt;

                if (dist <= step) {
                    s.x = tx;
                    s.y = ty;
                    s.col = target.col;
                    s.row = target.row;
                    s.path.shift();

                    if (s.path.length === 0) {
                        const zone = getZoneAtPixel(s.x + TILE_SIZE / 2, s.y + TILE_SIZE / 2);
                        if (zone && zone.owner === "Neutral") {
                            if (s.id < 100) {
                                captureZone(zone);
                            } else {
                                zone.owner = "Enemy";
                                zone.captureStatus = "Enemy Held (Locked)";
                            }
                        }
                    }
                } else {
                    const nextX = s.x + (dx / dist) * step;
                    const nextY = s.y + (dy / dist) * step;
                        if (!collidesWithSolid(nextX + TILE_SIZE / 2, nextY + TILE_SIZE / 2, s)) {
                            s.x = nextX;
                            s.y = nextY;
                        }
                    }
                }
            }
        }

        function render() {
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            for (let row = 0; row < ROWS; row++) {
                for (let col = 0; col < COLS; col++) {
                    const tile = mapGrid[row][col];
                    const x = col * TILE_SIZE;
                    const y = row * TILE_SIZE;

                    switch (tile) {
                        case TERRAIN.GRASS:
                            drawGrass(x, y, col, row);
                            break;
                        case TERRAIN.FOREST:
                            drawForest(x, y, col, row);
                            break;
                        case TERRAIN.RIVER:
                            drawRiver(x, y, col, row);
                            break;
                        case TERRAIN.MOUNTAIN:
                            drawMountain(x, y, col, row);
                            break;
                        case TERRAIN.CASTLE:
                            drawCastle(x, y, col, row);
                            break;
                        case TERRAIN.VILLAGE:
                            drawVillage(x, y, col, row);
                            break;
                        case TERRAIN.UNEXPLORED:
                            drawUnexplored(x, y, col, row);
                            break;
                    }
                }
            }

            // Kingdom territory & boundary
            drawKingdomBoundary();

            // Interactive territory zones
            drawZones();
            drawBuildings();
            drawMovingObstacles();
            drawEnemySoldiers();
            drawSoldiers();
            drawZoneInfoPanel();
            drawRecruitPanel();
            drawBuildPanel();
            drawInstructionsPanel();
            drawVictoryOverlay();
            drawGameOverOverlay();

            // Subtle grid overlay
            ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
            ctx.lineWidth = 1;
            for (let x = 0; x <= canvas.width; x += TILE_SIZE) {
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, canvas.height);
                ctx.stroke();
            }
            for (let y = 0; y <= canvas.height; y += TILE_SIZE) {
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(canvas.width, y);
                ctx.stroke();
            }

            // Top HUD bar
            ctx.fillStyle = "rgba(15, 20, 28, 0.88)";
            ctx.fillRect(0, 0, canvas.width, 44);
            ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, 44);
            ctx.lineTo(canvas.width, 44);
            ctx.stroke();

            const capturedCount = zones.filter((z) => z.owner === "Player").length;

            ctx.font = "600 14px system-ui, sans-serif";
            ctx.textBaseline = "middle";
            ctx.textAlign = "left";

            // Resources & stats
            ctx.fillStyle = "#facc15";
            ctx.fillText(`Gold: ${gameState.gold}`, 18, 22);

            ctx.fillStyle = "#a3e635";
            ctx.fillText(`Wood: ${gameState.wood}`, 120, 22);

            ctx.fillStyle = "#fb923c";
            ctx.fillText(`Food: ${gameState.food}`, 224, 22);

            ctx.fillStyle = "#cbd5e1";
            ctx.fillText(`Stone: ${gameState.stone}`, 324, 22);

            ctx.fillStyle = "#60a5fa";
            ctx.fillText(`Territories: ${capturedCount}/${zones.length}`, 434, 22);

            ctx.fillStyle = "#f472b6";
            ctx.fillText(`Units: ${gameState.units}`, 590, 22);

            // Clear Level Indicator badge
            const lvlX = canvas.width - 230;
            ctx.fillStyle = "rgba(59, 130, 246, 0.22)";
            ctx.strokeStyle = "#60a5fa";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(lvlX, 8, 96, 28, 6);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#eff6ff";
            ctx.font = "700 13px system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(`LEVEL ${gameState.level}`, lvlX + 48, 22);

            // Level 2 Countdown Timer
            if (gameState.level === 2) {
                const secs = Math.ceil(gameState.timeRemaining);
                const mins = Math.floor(secs / 60);
                const remSecs = String(secs % 60).padStart(2, "0");
                const urgent = secs <= 20;

                const timerX = lvlX - 114;
                ctx.fillStyle = urgent ? "rgba(185, 28, 28, 0.35)" : "rgba(30, 41, 59, 0.9)";
                ctx.strokeStyle = urgent ? "#f87171" : "#94a3b8";
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.roundRect(timerX, 8, 102, 28, 6);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = urgent ? "#fecaca" : "#facc15";
                ctx.font = "700 13px system-ui, sans-serif";
                ctx.fillText(`TIME ${mins}:${remSecs}`, timerX + 51, 22);
            }

            // Restart Button
            ctx.fillStyle = gameState.restartHovered ? "#dc2626" : "#b91c1c";
            ctx.strokeStyle = "#fca5a5";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(RESTART_BTN.x, RESTART_BTN.y, RESTART_BTN.w, RESTART_BTN.h, 6);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#ffffff";
            ctx.font = "600 13px system-ui, sans-serif";
            ctx.fillText("Restart", RESTART_BTN.x + RESTART_BTN.w / 2, RESTART_BTN.y + RESTART_BTN.h / 2);
            ctx.textAlign = "left";
        }

        function gameLoop(timestamp) {
            const dt = (timestamp - gameState.lastTime) / 1000;
            gameState.lastTime = timestamp;

            update(dt);
            render();

            requestAnimationFrame(gameLoop);
        }

        function isInsideRestartBtn(mx, my) {
            if (collidesWithObstacle(col * TILE_SIZE + TILE_SIZE / 2, row * TILE_SIZE + TILE_SIZE / 2)) {
                return false;
            }
            return (
                mx >= RESTART_BTN.x &&
                mx <= RESTART_BTN.x + RESTART_BTN.w &&
                my >= RESTART_BTN.y &&
                my <= RESTART_BTN.y + RESTART_BTN.h
            );
        }

        function restartGame() {
            gameState.gold = 100;
            gameState.wood = 50;
            gameState.food = 80;
            gameState.stone = 30;
            gameState.units = 5;
            gameState.level = 1;
            gameState.resourceTimer = 0;
            gameState.enemyAiTimer = 0;
            gameState.selectedZone = null;
            gameState.hoveredZone = null;
            gameState.selectedSoldier = null;
            gameState.selectedBuilding = null;

            playerKingdom.territory.clear();
            initPlayerKingdom(2);

            buildings.length = 0;
            zones.length = 0;
            initZones();
            initSoldiers();
            initEnemySoldiers();
            initMovingObstacles();
        }

        canvas.addEventListener("mousemove", (e) => {
            const rect = canvas.getBoundingClientRect();
            const scaleX = canvas.width / rect.width;
            const scaleY = canvas.height / rect.height;
            const mx = (e.clientX - rect.left) * scaleX;
            const my = (e.clientY - rect.top) * scaleY;

            gameState.restartHovered = isInsideRestartBtn(mx, my);
            canvas.style.cursor = gameState.restartHovered ? "pointer" : "default";
            gameState.hoveredZone = my > 44 ? getZoneAtPixel(mx, my) : null;
        });

        canvas.addEventListener("click", (e) => {
            const rect = canvas.getBoundingClientRect();
            const scaleX = canvas.width / rect.width;
            const scaleY = canvas.height / rect.height;
            const mx = (e.clientX - rect.left) * scaleX;
            const my = (e.clientY - rect.top) * scaleY;

            if (isInsideRestartBtn(mx, my)) {
                startLevel(1);
                return;
            }

            if (
                gameState.won &&
                gameState.level === 1 &&
                mx >= NEXT_LEVEL_BTN.x &&
                mx <= NEXT_LEVEL_BTN.x + NEXT_LEVEL_BTN.w &&
                my >= NEXT_LEVEL_BTN.y &&
                my <= NEXT_LEVEL_BTN.y + NEXT_LEVEL_BTN.h
            ) {
                startLevel(2);
                return;
            }

            for (const u of RECRUIT_UNITS) {
                if (mx >= u.x && mx <= u.x + u.w && my >= u.y && my <= u.y + u.h) {
                    recruitSoldier(u);
                    return;
                }
            }

            for (const b of BUILD_TYPES) {
                if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
                    if (canAfford(b.cost)) {
                        gameState.selectedBuilding =
                            gameState.selectedBuilding && gameState.selectedBuilding.id === b.id ? null : b;
                        gameState.selectedSoldier = null;
                    }
                    return;
                }
            }

            if (my > 44) {
                if (gameState.selectedBuilding) {
                    const targetCol = Math.floor(mx / TILE_SIZE);
                    const targetRow = Math.floor(my / TILE_SIZE);
                    if (placeBuilding(targetCol, targetRow, gameState.selectedBuilding)) {
                        return;
                    }
                }
                const clickedSoldier = getSoldierAtPixel(mx, my);
                if (clickedSoldier) {
                    gameState.selectedSoldier = clickedSoldier;
                    return;
                }

                if (gameState.selectedSoldier) {
                    const targetCol = Math.floor(mx / TILE_SIZE);
                    const targetRow = Math.floor(my / TILE_SIZE);
                    const path = findPath(
                        gameState.selectedSoldier.col,
                        gameState.selectedSoldier.row,
                        targetCol,
                        targetRow,
                        gameState.selectedSoldier
                    );
                    if (path) {
                        gameState.selectedSoldier.path = path;
                        return;
                    }
                }

                gameState.selectedSoldier = null;

                const clicked = getZoneAtPixel(mx, my);
                if (clicked) {
                    gameState.selectedZone = clicked;
                }
            }
        });

        initPlayerKingdom(2);
        initZones();
        initSoldiers();
        initEnemySoldiers();
        initMovingObstacles();

        requestAnimationFrame((timestamp) => {
            gameState.lastTime = timestamp;
            gameLoop(timestamp);
        });
