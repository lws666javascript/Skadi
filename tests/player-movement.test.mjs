import assert from "node:assert/strict";
import test from "node:test";
import { InputInterface } from "../src/level/interfaces/InputInterface.js";
import { Level0 } from "../src/level/levels/Level0.js";
import { Player } from "../src/player/Player.js";
import { DEFAULT_PLAYER_MOVEMENT } from "../src/player/playerConfig.js";
import { disposeSharedPlayer } from "../src/player/playerLoader.js";

const FRAME = Object.freeze({ width: 1280, height: 720, reducedMotion: false });
const TILE_RATIO = 0.142;

function approx(actual, expected, epsilon = 1e-9) {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `expected ${actual} to be within ${epsilon} of ${expected}`,
  );
}

function createFakeActor() {
  return {
    visualWidth: 80,
    visualHeight: 120,
    update() {},
    draw() {},
    dispose() {},
  };
}

function createMovementHarness() {
  const input = new InputInterface(null);
  const map = {
    getMapFrame(width, height) {
      const scale = Math.max(width / 1280, height / 720);
      const drawW = 1280 * scale;
      const drawH = 720 * scale;
      return {
        drawX: (width - drawW) / 2,
        drawY: (height - drawH) / 2,
        drawW,
        drawH,
        tileSize: drawH * TILE_RATIO,
      };
    },
  };
  const level = {
    getInterface(name) {
      return name === "input" ? input : null;
    },
    getComponent(name) {
      return name === "map" ? map : null;
    },
  };
  const player = new Player({ actor: createFakeActor() });
  player.attach(level, { mapX: 0.5, mapY: 0.5, tileScale: 1.5, facing: 1 });
  return { input, player, level };
}

function step(player, input, deltaSeconds = 0.2, frame = FRAME) {
  player.update(deltaSeconds, frame);
  input.endFrame();
}

test("InputInterface 识别 WASD，提供连续轴、单帧按下状态与清理入口", () => {
  const input = new InputInterface(null);
  assert.equal(input.handleKeyDown({ code: "KeyW", key: "w" }), true);
  assert.equal(input.isDown("moveUp"), true);
  assert.equal(input.wasPressed("moveUp"), true);
  assert.equal(input.getAxis("y"), -1);
  assert.equal(input.getAxis("vertical"), -1);
  assert.equal(input.getAxis("x"), 0);

  // 长按的重复 keydown 不再次制造 wasPressed。
  input.endFrame();
  input.handleKeyDown({ code: "KeyW", key: "w", repeat: true });
  assert.equal(input.wasPressed("moveUp"), false);

  assert.equal(input.handleKeyDown({ code: "KeyD", key: "d" }), true);
  assert.equal(input.getAxis("x"), 1);
  assert.equal(input.getAxis("horizontal"), 1);
  assert.equal(input.getAxis("y"), -1);

  // 修饰键组合和输入框内的 WASD 不应触发角色移动。
  assert.equal(input.handleKeyDown({ code: "KeyA", key: "a", ctrlKey: true }), false);
  assert.equal(input.isDown("moveLeft"), false);
  assert.equal(input.handleKeyDown({ code: "KeyS", key: "s", target: { tagName: "INPUT" } }), false);
  assert.equal(input.isDown("moveDown"), false);

  assert.equal(input.handleKeyDown({ key: "a" }), true);
  assert.equal(input.getAxis("x"), 0);
  assert.equal(input.handleKeyDown({ code: "Space", key: " " }), false);

  assert.equal(input.handleKeyUp({ code: "KeyW", key: "w" }), true);
  assert.equal(input.isDown("moveUp"), false);
  assert.equal(input.handleKeyUp({ code: "KeyA", key: "a", ctrlKey: true }), true);
  assert.equal(input.isDown("moveLeft"), false);
  assert.equal(input.handleKeyUp({ code: "KeyD", key: "d" }), true);
  assert.equal(input.getAxis("x"), 0);

  input.reset();
  assert.equal(input.down.size, 0);
  assert.equal(input.justPressed.size, 0);
});

test("Player 默认组合输入与移动模块，WASD 驱动位置、朝向和状态", () => {
  const { input, player } = createMovementHarness();
  const transform = player.getModule("transform");
  const state = player.getModule("state");
  assert.equal(player.hasModule("input"), true);
  assert.equal(player.hasModule("movement"), true);

  const tileSize = FRAME.height * TILE_RATIO;
  const stepNormalizedX = (DEFAULT_PLAYER_MOVEMENT.speedTilesPerSecond * 0.2 * tileSize) / FRAME.width;
  const stepNormalizedY = (DEFAULT_PLAYER_MOVEMENT.speedTilesPerSecond * 0.2 * tileSize) / FRAME.height;

  input.handleKeyDown({ code: "KeyD", key: "d" });
  step(player, input);
  approx(transform.mapX, 0.5 + stepNormalizedX);
  approx(transform.mapY, 0.5);
  assert.equal(transform.facing, 1);
  assert.equal(state.moving, true);
  assert.equal(state.action, "move");

  input.handleKeyUp({ code: "KeyD", key: "d" });
  input.handleKeyDown({ code: "KeyA", key: "a" });
  step(player, input);
  approx(transform.mapX, 0.5);
  approx(transform.mapY, 0.5);
  assert.equal(transform.facing, -1);
  assert.equal(state.moving, true);

  input.reset();
  step(player, input);
  assert.equal(state.moving, false);
  assert.equal(state.action, "idle");

  input.handleKeyDown({ code: "KeyW", key: "w" });
  step(player, input);
  approx(transform.mapX, 0.5);
  approx(transform.mapY, 0.5 - stepNormalizedY);
  assert.equal(transform.facing, -1);
  assert.equal(state.moving, true);

  input.reset();
  input.handleKeyDown({ code: "KeyS", key: "s" });
  step(player, input);
  approx(transform.mapX, 0.5);
  approx(transform.mapY, 0.5);
  assert.equal(transform.facing, -1);
  assert.equal(state.moving, true);
});

test("斜向移动会归一化，位置始终限制在地图与当前视口的安全边界内", () => {
  const { input, player } = createMovementHarness();
  const transform = player.getModule("transform");
  const state = player.getModule("state");
  const tileSize = FRAME.height * TILE_RATIO;
  const fullStep = DEFAULT_PLAYER_MOVEMENT.speedTilesPerSecond * 0.2 * tileSize;
  const diagonalStep = fullStep / Math.SQRT2;

  input.handleKeyDown({ code: "KeyD", key: "d" });
  input.handleKeyDown({ code: "KeyS", key: "s" });
  step(player, input);
  approx(transform.mapX * FRAME.width, 0.5 * FRAME.width + diagonalStep);
  approx(transform.mapY * FRAME.height, 0.5 * FRAME.height + diagonalStep);
  assert.equal(transform.facing, 1);
  assert.equal(state.action, "move");

  // 右 / 下长按：到达配置边界后继续按键也不能越过。
  step(player, input, 20);
  approx(transform.mapX, DEFAULT_PLAYER_MOVEMENT.bounds.maxX);
  approx(transform.mapY, DEFAULT_PLAYER_MOVEMENT.bounds.maxY);

  input.reset();
  input.handleKeyDown({ code: "KeyA", key: "a" });
  step(player, input, 20);
  approx(transform.mapX, DEFAULT_PLAYER_MOVEMENT.bounds.minX);
  assert.equal(transform.facing, -1);

  input.reset();
  input.handleKeyDown({ code: "KeyW", key: "w" });
  step(player, input, 20);
  // 配置下限为 0.23；在该 16:9 视口下角色完整可见所需的下限约为 0.213，配置边界生效。
  approx(transform.mapY, DEFAULT_PLAYER_MOVEMENT.bounds.minY);

  // 竖屏下背景以 cover 裁切，水平活动范围收紧到可见地图区域并留出角色半宽。
  input.reset();
  transform.setPosition(0.5, 0.5);
  input.handleKeyDown({ code: "KeyD", key: "d" });
  const portraitFrame = { width: 390, height: 844, reducedMotion: false };
  step(player, input, 20, portraitFrame);
  const portraitScale = Math.max(390 / 1280, 844 / 720);
  const drawW = 1280 * portraitScale;
  const drawX = (390 - drawW) / 2;
  const halfWidth = (844 * TILE_RATIO * 1.5 * (80 / 120)) / 2;
  const visibleRight = (390 - drawX) / drawW;
  approx(transform.mapX, visibleRight - halfWidth / drawW, 1e-6);
  assert.ok(transform.mapX < DEFAULT_PLAYER_MOVEMENT.bounds.maxX);
  assert.ok(transform.mapX * drawW + drawX + halfWidth <= 390 + 1e-6);
});

test("Level0 通过 PlayerComponent 将 WASD 接到共享 Player，并在销毁时断开", async () => {
  disposeSharedPlayer();
  const level = new Level0();
  let player = null;
  let input = null;
  try {
    await level.loadResources();
    await level.enter();
    player = level.getComponent("player").player;
    input = level.getInterface("input");
    const transform = player.getModule("transform");
    const state = player.getModule("state");
    const frame = { width: 1280, height: 720, reducedMotion: false };

    input.handleKeyDown({ code: "KeyD", key: "d" });
    level.update(0.2, frame);
    input.endFrame();
    assert.ok(transform.mapX > 0.405);
    assert.equal(state.moving, true);
    assert.equal(state.action, "move");
    assert.equal(transform.facing, 1);

    input.handleKeyUp({ code: "KeyD", key: "d" });
    input.handleKeyDown({ code: "KeyW", key: "w" });
    const beforeY = transform.mapY;
    level.update(0.2, frame);
    input.endFrame();
    assert.ok(transform.mapY < beforeY);
    assert.equal(player, level.getComponent("player").player);
  } finally {
    level.destroy();
  }

  try {
    assert.equal(level.getInterface("input"), null);
    assert.equal(level.getComponent("player"), null);
    assert.equal(input.isDown("moveUp"), false);
    assert.equal(input.isDown("moveDown"), false);
    assert.equal(player.level, null);
    assert.equal(player.getModule("state").moving, false);
  } finally {
    disposeSharedPlayer();
  }
});
