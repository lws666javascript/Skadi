import { PlayerModule } from "./PlayerModule.js";

/**
 * 动画模块：负责驱动 SpineActor 的时间轴更新与动作状态切换（当前支持待机循环，响应 reducedMotion）。
 * 后续扩充移动/攻击/受击/技能动作时，只需在此扩展状态映射即可。
 */
export class PlayerAnimationModule extends PlayerModule {
  constructor(player = null, options = {}) {
    super(player, options);
    this.actor = options.actor ?? null;
  }

  setActor(actor) {
    this.actor = actor ?? null;
  }

  update(deltaSeconds, frame) {
    this.actor?.update?.(deltaSeconds, Boolean(frame?.reducedMotion));
  }

  destroy() {
    this.actor = null;
    super.destroy();
  }
}
