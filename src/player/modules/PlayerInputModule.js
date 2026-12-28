import { PlayerModule } from "./PlayerModule.js";

/**
 * 输入模块：把当前关卡 InputInterface 的连续输入转换为角色可消费的移动轴。
 * 模块只读取输入，不直接移动角色；移动与朝向由 PlayerMovementModule 负责。
 */
export class PlayerInputModule extends PlayerModule {
  constructor(player = null, options = {}) {
    super(player, options);
    this.input = null;
    this.axisX = 0;
    this.axisY = 0;
  }

  onAttach(level) {
    this.input = level?.getInterface?.("input") ?? null;
    this.reset();
  }

  onDetach() {
    this.input = null;
    this.reset();
  }

  reset() {
    this.axisX = 0;
    this.axisY = 0;
  }

  update() {
    const input = this.input;
    const x = Number(input?.getAxis?.("x") ?? 0);
    const y = Number(input?.getAxis?.("y") ?? 0);
    this.axisX = Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0;
    this.axisY = Number.isFinite(y) ? Math.max(-1, Math.min(1, y)) : 0;
  }

  getAxis() {
    return { x: this.axisX, y: this.axisY };
  }

  destroy() {
    this.input = null;
    this.reset();
    super.destroy();
  }
}
