import { getSharedPlayer, loadPlayer } from "../../player/playerLoader.js";
import { LevelComponent } from "./LevelComponent.js";

/**
 * 玩家组件（薄适配层）：
 * - 通过全局 loadPlayer() 复用唯一的 Player 实例（整个应用只加载一次）；
 * - 不将全局 Player 放进 level.resources，防止关卡 destroy() 时误销毁共享资源；
 * - 进入关卡时 attach() 并应用出生点参数，退出/销毁关卡时仅 detach() 复位临时状态。
 */
export class PlayerComponent extends LevelComponent {
  constructor(level, options = {}) {
    super(level, options);
    this.spawnConfig = {
      mapX: options.mapX,
      mapY: options.mapY,
      tileScale: options.tileScale,
      facing: options.facing,
    };
    this.player = null;
  }

  get activePlayer() {
    return this.player ?? getSharedPlayer();
  }

  async loadResources(_loader, { signal } = {}) {
    const player = await loadPlayer({ signal });
    if (!this.destroyed) {
      this.player = player;
    }
    return player;
  }

  enter(_context) {
    const player = this.activePlayer;
    if (player) {
      this.player = player;
      player.attach(this.level, this.spawnConfig);
    }
  }

  exit() {
    this.player?.detach?.(this.level);
  }

  update(deltaSeconds, frame) {
    const player = this.player;
    if (player && player.level === this.level) {
      player.update(deltaSeconds, frame);
    }
  }

  render(ctx, frame) {
    const player = this.player;
    if (player && player.level === this.level) {
      player.render(ctx, frame);
    }
  }

  destroy() {
    this.player?.detach?.(this.level);
    this.player = null;
    super.destroy();
  }
}
