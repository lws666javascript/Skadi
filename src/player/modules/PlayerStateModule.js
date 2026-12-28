import { PlayerModule } from "./PlayerModule.js";

/**
 * 状态模块：维护角色的关卡内临时状态与基础属性占位。
 * 切换关卡或解绑时会自动调用 reset() 清理临时状态，避免跨关卡污染。
 */
export class PlayerStateModule extends PlayerModule {
  constructor(player = null, options = {}) {
    super(player, options);
    this.flags = new Set();
    this.reset();
  }

  onDetach() {
    this.reset();
  }

  reset() {
    this.alive = true;
    this.moving = false;
    this.action = "idle";
    this.flags.clear();
  }

  setFlag(name, enabled = true) {
    if (enabled) this.flags.add(name);
    else this.flags.delete(name);
  }

  hasFlag(name) {
    return this.flags.has(name);
  }
}
