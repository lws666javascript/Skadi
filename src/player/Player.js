import { PlayerAnimationModule } from "./modules/PlayerAnimationModule.js";
import { PlayerInputModule } from "./modules/PlayerInputModule.js";
import { PlayerMovementModule } from "./modules/PlayerMovementModule.js";
import { PlayerRenderModule } from "./modules/PlayerRenderModule.js";
import { PlayerStateModule } from "./modules/PlayerStateModule.js";
import { PlayerTransformModule } from "./modules/PlayerTransformModule.js";

/**
 * 组合式 Player 核心类：
 * - 所有具体能力拆分为独立 PlayerModule（transform / state / input / movement / animation / render），
 *   后续新增战斗、音频等功能只需 registerModule() 即可扩展；
 * - 区分关卡级绑定（attach / detach）与全局销毁（dispose）：
 *   切换关卡时只调用 detach() 复位临时状态与解除关卡引用，不会销毁已加载的模型资源。
 */
export class Player {
  constructor({ actor = null, modules = null } = {}) {
    this.actor = actor;
    this.level = null;
    this.modules = new Map();
    this.disposed = false;

    if (modules) {
      for (const [name, module] of Object.entries(modules)) {
        this.registerModule(name, module);
      }
    } else {
      // 默认组合 6 个基础模块；顺序保证输入先于移动，逻辑更新先于动画、动画先于渲染。
      this.registerModule("transform", new PlayerTransformModule(this));
      this.registerModule("state", new PlayerStateModule(this));
      this.registerModule("input", new PlayerInputModule(this));
      this.registerModule("movement", new PlayerMovementModule(this));
      this.registerModule("animation", new PlayerAnimationModule(this, { actor }));
      this.registerModule("render", new PlayerRenderModule(this, { actor }));
    }
  }

  registerModule(name, module) {
    if (this.disposed) {
      throw new Error("Player 已销毁，无法注册模块。");
    }
    if (typeof name !== "string" || name.length === 0) {
      throw new TypeError("模块名称必须是非空字符串。");
    }
    if (!module || typeof module !== "object") {
      throw new TypeError(`模块「${name}」必须是一个对象。`);
    }

    const previous = this.modules.get(name);
    if (previous && previous !== module) {
      try {
        previous.onDetach?.(this.level);
        previous.destroy?.();
      } catch (error) {
        console.error(`[Skadi] 替换 Player 模块「${name}」时旧模块清理失败：`, error);
      }
    }

    this.modules.set(name, module);
    module.onRegister?.(this);
    if (this.level) {
      module.onAttach?.(this.level, {});
    }
    return module;
  }

  getModule(name) {
    return this.modules.get(name) ?? null;
  }

  hasModule(name) {
    return this.modules.has(name);
  }

  setActor(actor) {
    this.actor = actor ?? null;
    this.getModule("animation")?.setActor?.(this.actor);
    this.getModule("render")?.setActor?.(this.actor);
  }

  /**
   * 绑定到指定关卡，并应用出生点配置（如 mapX / mapY / tileScale / facing）。
   * 若之前仍绑定在旧关卡上，会先自动 detach 旧关卡以避免引用泄漏。
   */
  attach(level, spawnConfig = {}) {
    if (this.disposed) {
      throw new Error("Player 已销毁，无法绑定关卡。");
    }
    if (this.level && this.level !== level) {
      this.detach(this.level);
    }

    this.level = level ?? null;
    for (const module of this.modules.values()) {
      module.onAttach?.(this.level, spawnConfig);
    }
    return this;
  }

  /**
   * 从指定关卡解绑并复位临时状态，保留全局已加载的角色资源供下一关复用。
   */
  detach(level = this.level) {
    if (level && this.level && level !== this.level) return;
    const previousLevel = this.level;
    this.level = null;
    for (const module of this.modules.values()) {
      try {
        module.onDetach?.(previousLevel);
      } catch (error) {
        console.error("[Skadi] Player 模块解绑失败：", error);
      }
    }
  }

  reset() {
    for (const module of this.modules.values()) {
      module.reset?.();
    }
  }

  update(deltaSeconds, frame = null) {
    if (this.disposed) return;
    const delta = Number.isFinite(deltaSeconds) ? Math.max(0, deltaSeconds) : 0;
    for (const module of this.modules.values()) {
      module.update?.(delta, frame);
    }
  }

  render(ctx, frame = null) {
    if (this.disposed) return;
    for (const module of this.modules.values()) {
      module.render?.(ctx, frame);
    }
  }

  /**
   * 彻底销毁 Player 与底层 Spine 资源。仅应由全局 playerLoader.disposeSharedPlayer() 调用，
   * 不要在单个关卡 destroy() 中调用。
   */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.detach(this.level);

    for (const [name, module] of this.modules) {
      try {
        module.destroy?.();
      } catch (error) {
        console.error(`[Skadi] Player 模块「${name}」销毁失败：`, error);
      }
    }
    this.modules.clear();

    try {
      this.actor?.dispose?.();
    } catch (error) {
      console.error("[Skadi] Player 角色资源释放失败：", error);
    }
    this.actor = null;
  }
}
