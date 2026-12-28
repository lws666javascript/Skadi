/**
 * 玩家组合模块基类。
 * 所有具体功能（变换、动画、渲染、状态、输入、移动、战斗等）都继承此类并注册到 Player 实例中。
 */
export class PlayerModule {
  constructor(player = null, options = {}) {
    this.player = player;
    this.options = options;
    this.destroyed = false;
  }

  /** 模块被注册进 Player 时调用。 */
  onRegister(player) {
    this.player = player;
  }

  /** Player 绑定到某个关卡时调用。 */
  onAttach(_level, _spawnConfig) {}

  /** Player 从当前关卡解绑时调用（不应销毁全局复用的模型资源）。 */
  onDetach(_level) {}

  /** 复位关卡内临时状态。 */
  reset() {}

  /** 每帧逻辑更新。 */
  update(_deltaSeconds, _frame) {}

  /** 每帧画面绘制。 */
  render(_ctx, _frame) {}

  /** 彻底销毁模块（仅在全局 Player.dispose() 时调用）。 */
  destroy() {
    this.destroyed = true;
  }
}
