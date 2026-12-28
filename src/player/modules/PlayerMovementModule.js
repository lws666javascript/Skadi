import { DEFAULT_PLAYER_MOVEMENT } from "../playerConfig.js";
import { PlayerModule } from "./PlayerModule.js";

const FALLBACK_ACTOR_ASPECT = 0.7;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function readBound(value, fallback) {
  return Number.isFinite(value) ? clamp(value, 0, 1) : fallback;
}

function normalizeBounds(bounds = {}) {
  const defaults = DEFAULT_PLAYER_MOVEMENT.bounds;
  let minX = readBound(bounds.minX, defaults.minX);
  let maxX = readBound(bounds.maxX, defaults.maxX);
  let minY = readBound(bounds.minY, defaults.minY);
  let maxY = readBound(bounds.maxY, defaults.maxY);
  if (minX > maxX) [minX, maxX] = [defaults.minX, defaults.maxX];
  if (minY > maxY) [minY, maxY] = [defaults.minY, defaults.maxY];
  return { minX, maxX, minY, maxY };
}

/**
 * 移动模块：读取 PlayerInputModule 的移动轴，通过 PlayerTransformModule 更新归一化地图坐标。
 * - W / S 控制上下，A / D 控制左右；斜向输入会归一化，避免斜着走更快；
 * - 移动速度以“场景格子 / 秒”定义，换到地图归一化坐标时按背景绘制比例换算，保持各方向速度一致；
 * - 水平移动时同步左右朝向，并更新 StateModule 的 moving / action；
 * - 位置限制在地图安全区内：既尊重配置边界，也避免在当前视口的可见范围外乱走。
 */
export class PlayerMovementModule extends PlayerModule {
  constructor(player = null, options = {}) {
    super(player, options);
    this.speedTilesPerSecond =
      Number.isFinite(options.speedTilesPerSecond) && options.speedTilesPerSecond > 0
        ? options.speedTilesPerSecond
        : DEFAULT_PLAYER_MOVEMENT.speedTilesPerSecond;
    this.bounds = normalizeBounds(options.bounds);
  }

  update(deltaSeconds, frame = null) {
    const player = this.player;
    if (!player || !player.level) return;

    const input = player.getModule("input");
    const transform = player.getModule("transform");
    const state = player.getModule("state");
    if (!input || !transform) return;

    const axis = input.getAxis?.() ?? { x: 0, y: 0 };
    const axisX = Number.isFinite(axis.x) ? clamp(axis.x, -1, 1) : 0;
    const axisY = Number.isFinite(axis.y) ? clamp(axis.y, -1, 1) : 0;
    const moving = axisX !== 0 || axisY !== 0;
    const canMove = moving && state?.alive !== false;

    if (state) {
      state.moving = canMove;
      if (canMove) state.action = "move";
      else if (state.action === "move") state.action = "idle";
    }
    if (!canMove) return;

    const delta = Number.isFinite(deltaSeconds) ? Math.max(0, deltaSeconds) : 0;
    if (delta === 0) return;

    const length = Math.hypot(axisX, axisY) || 1;
    const directionX = axisX / length;
    const directionY = axisY / length;

    const mapFrame = this.#getMapFrame(player, frame);
    let stepX;
    let stepY;
    if (mapFrame) {
      const pixels = this.speedTilesPerSecond * mapFrame.tileSize * delta;
      stepX = (directionX * pixels) / mapFrame.drawW;
      stepY = (directionY * pixels) / mapFrame.drawH;
    } else {
      // 没有地图组件时退化为基于归一化坐标的移动，仍保证方向归一化。
      stepX = directionX * this.speedTilesPerSecond * 0.08 * delta;
      stepY = directionY * this.speedTilesPerSecond * 0.142 * delta;
    }

    const limits = this.#resolveLimits(mapFrame, frame, transform, player.actor);
    transform.setPosition(
      clamp(transform.mapX + stepX, limits.minX, limits.maxX),
      clamp(transform.mapY + stepY, limits.minY, limits.maxY),
    );
    if (axisX !== 0) transform.setFacing(axisX > 0 ? 1 : -1);
  }

  #getMapFrame(player, frame) {
    const width = Number(frame?.width);
    const height = Number(frame?.height);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      return null;
    }
    const map = player.level?.getComponent?.("map");
    const mapFrame = map?.getMapFrame?.(width, height);
    if (
      !mapFrame ||
      !Number.isFinite(mapFrame.drawW) ||
      !Number.isFinite(mapFrame.drawH) ||
      !Number.isFinite(mapFrame.drawX) ||
      !Number.isFinite(mapFrame.drawY) ||
      mapFrame.drawW <= 0 ||
      mapFrame.drawH <= 0
    ) {
      return null;
    }
    return mapFrame;
  }

  #resolveLimits(mapFrame, frame, transform, actor) {
    const configured = this.bounds;
    if (!mapFrame) return configured;

    const viewportWidth = Number(frame.width);
    const viewportHeight = Number(frame.height);
    const visibleMinX = Math.max(0, -mapFrame.drawX / mapFrame.drawW);
    const visibleMaxX = Math.min(1, (viewportWidth - mapFrame.drawX) / mapFrame.drawW);
    const visibleMinY = Math.max(0, -mapFrame.drawY / mapFrame.drawH);
    const visibleMaxY = Math.min(1, (viewportHeight - mapFrame.drawY) / mapFrame.drawH);

    const actorAspect =
      actor?.visualWidth > 0 && actor?.visualHeight > 0
        ? actor.visualWidth / actor.visualHeight
        : FALLBACK_ACTOR_ASPECT;
    const tileScale = Number.isFinite(transform.tileScale) ? Math.max(0, transform.tileScale) : 1;
    const targetHeight = mapFrame.tileSize * tileScale;
    const halfWidth = targetHeight * actorAspect * 0.5;
    const bottomPadding = Math.min(12, viewportHeight * 0.015);

    const safeMinX = visibleMinX + halfWidth / mapFrame.drawW;
    const safeMaxX = visibleMaxX - halfWidth / mapFrame.drawW;
    const safeMinY = visibleMinY + targetHeight / mapFrame.drawH;
    const safeMaxY = visibleMaxY - bottomPadding / mapFrame.drawH;

    let { minX, maxX, minY, maxY } = configured;
    if (safeMinX <= safeMaxX) {
      minX = Math.max(minX, safeMinX);
      maxX = Math.min(maxX, safeMaxX);
    }
    if (safeMinY <= safeMaxY) {
      minY = Math.max(minY, safeMinY);
      maxY = Math.min(maxY, safeMaxY);
    }

    if (minX > maxX) {
      minX = maxX = clamp((minX + maxX) / 2, 0, 1);
    }
    if (minY > maxY) {
      minY = maxY = clamp((minY + maxY) / 2, 0, 1);
    }
    return { minX, maxX, minY, maxY };
  }
}
