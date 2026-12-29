const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const gameState = {
    gold: 100,
    wood: 50,
    population: 5,
    lastTime: 0,
};

/**
 * Update game logic each frame.
 * @param {number} dt - Delta time in seconds.
 */
function update(dt) {
    // Future game logic (resource generation, unit movement, AI) goes here.
}

/**
 * Render the game world and HUD onto the canvas.
 */
function render() {
    // Clear canvas
    ctx.fillStyle = "#2c4a2e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw subtle tile grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
    ctx.lineWidth = 1;
    const tileSize = 64;

    for (let x = 0; x <= canvas.width; x += tileSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }

    for (let y = 0; y <= canvas.height; y += tileSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }

    // Top HUD bar
    ctx.fillStyle = "rgba(15, 20, 28, 0.8)";
    ctx.fillRect(0, 0, canvas.width, 48);

    ctx.fillStyle = "#f1f5f9";
    ctx.font = "600 16px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText(`Gold: ${gameState.gold}`, 24, 24);
    ctx.fillText(`Wood: ${gameState.wood}`, 150, 24);
    ctx.fillText(`Population: ${gameState.population}`, 276, 24);
}

/**
 * Main animation loop.
 * @param {number} timestamp
 */
function gameLoop(timestamp) {
    const dt = (timestamp - gameState.lastTime) / 1000;
    gameState.lastTime = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
}

// Start the game loop
requestAnimationFrame((timestamp) => {
    gameState.lastTime = timestamp;
    gameLoop(timestamp);
});
