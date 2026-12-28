import { PlayerModule } from "./PlayerModule.js";

/**
 * 渲染模块：负责在 Transform 模块提供的屏幕坐标处绘制角色接地阴影与 Spine 模型。
 */
export class PlayerRenderModule extends PlayerModule {
  constructor(player = null, options = {}) {
    super(player, options);
    this.actor = options.actor ?? null;
    this.showShadow = options.showShadow ?? true;
  }

  setActor(actor) {
    this.actor = actor ?? null;
  }

  render(ctx, frame) {
    const actor = this.actor;
    if (!ctx || !frame || !actor || !Number.isFinite(frame.width) || !Number.isFinite(frame.height)) {
      return;
    }

    const transform = this.player?.getModule?.("transform");
    if (!transform) return;

    const pos = transform.toScreen(frame.width, frame.height);
    const targetHeight = pos.tileSize * transform.tileScale;

    if (this.showShadow && typeof ctx.save === "function") {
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
    }

    actor.draw(ctx, pos.x, pos.y, targetHeight, { facing: transform.facing });
  }

  destroy() {
    this.actor = null;
    super.destroy();
  }
}
