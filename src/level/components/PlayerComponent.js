import { LevelComponent } from "./LevelComponent.js";

/**
 * 玩家组件：将加载好的角色模型（如 263_skadi_front）渲染到地图指定格子上，
 * 视觉高度保持为 tileScale 个场景格子（默认 1.5 格）。当前阶段暂不接入移动与战斗逻辑。
 */
export class PlayerComponent extends LevelComponent {
  constructor(level, options = {}) {
    super(level, options);
    this.mapX = options.mapX ?? 0.405;
    this.mapY = options.mapY ?? 0.485;
    this.tileScale = options.tileScale ?? 1.5;
    this.facing = options.facing ?? 1;
  }

  get actor() {
    return this.level?.resources?.playerActor ?? null;
  }

  update(deltaSeconds, frame) {
    this.actor?.update?.(deltaSeconds, Boolean(frame?.reducedMotion));
  }

  render(ctx, frame) {
    const actor = this.actor;
    if (!ctx || !frame || !actor || !Number.isFinite(frame.width) || !Number.isFinite(frame.height)) {
      return;
    }

    const map = this.level?.getComponent?.("map");
    const pos = map?.mapToScreen
      ? map.mapToScreen(this.mapX, this.mapY, frame.width, frame.height)
      : {
          x: frame.width * this.mapX,
          y: frame.height * this.mapY,
          tileSize: frame.height * 0.142,
        };

    const targetHeight = pos.tileSize * this.tileScale;

    // 脚底接地阴影，增强角色与地图地块的融合度。
    ctx.save();
    ctx.translate(pos.x, pos.y + 2);
    ctx.scale(1, 0.34);
    const shadowRadius = Math.max(18, pos.tileSize * 0.44);
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, shadowRadius);
    shadow.addColorStop(0, "rgba(0, 8, 16, 0.56)");
    shadow.addColorStop(0.6, "rgba(0, 8, 16, 0.24)");
    shadow.addColorStop(1, "rgba(0, 8, 16, 0)");
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(0, 0, shadowRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    actor.draw(ctx, pos.x, pos.y, targetHeight, { facing: this.facing });
  }
}
