export const LevelState = Object.freeze({
  GENERATING: "generating",
  GENERATED: "generated",
  LOADING: "loading",
  LOADED: "loaded",
  ENTERING: "entering",
  ACTIVE: "active",
  DESTROYING: "destroying",
  DESTROYED: "destroyed",
});

/**
 * 所有关卡的抽象父类。
 *
 * 生命周期：
 *   new LevelClass(options)          —— 初始化即生成；构造函数会调用 generate(options)
 *   await level.loadResources(loader) —— 进入前加载资源，可重复调用，Promise 会被复用
 *   await level.enter(context)        —— 资源加载完成后的进入入口
 *   level.update(dt, frame) / level.render(ctx, frame) —— 仅在 active 状态执行
 *   level.destroy()                  —— 可重复调用；中止加载、通知组件并释放资源
 *
 * 子类约定：
 * - 必须继承 Level，并在 generate() 内创建自己的组件/接口；
 * - generate() 必须是同步方法，不要使用会在 super() 之后覆盖基础字段的类字段；
 * - 需要异步资源的关卡覆盖 preload(loader, { signal })，返回资源对象。
 */
export class Level {
  static id = "unnamed-level";
  static title = "未命名关卡";
  static description = "";
  static badge = "";
  static order = Number.MAX_SAFE_INTEGER;
  /** 空关卡占位标记：仅用于页面展示，不影响玩法。 */
  static empty = false;

  constructor(options = {}) {
    if (new.target === Level) {
      throw new TypeError("Level 是抽象父类，不能直接实例化；请继承 Level 并实现 generate()。");
    }

    const metadata = this.constructor;
    this.id = metadata.id || new.target.name;
    this.title = metadata.title || this.id;
    this.description = metadata.description || "";
    this.badge = metadata.badge || "";

    this.state = LevelState.GENERATING;
    this.generated = false;
    this.loaded = false;
    this.entered = false;
    this.destroyed = false;

    this.components = new Map();
    this.interfaces = Object.create(null);
    this.resources = Object.create(null);

    this._loadPromise = null;
    this._loadController = null;
    this._enterPromise = null;

    try {
      const generationResult = this.generate(options);
      if (generationResult && typeof generationResult.then === "function") {
        throw new TypeError("Level.generate() 必须是同步方法；异步资源请放到 preload() 中。");
      }
      this.generated = true;
      this.state = LevelState.GENERATED;
    } catch (error) {
      // 生成中途失败时也要执行已注册组件/资源的清理，再把原始错误抛给调用方。
      try {
        this.destroy();
      } catch (cleanupError) {
        console.error("[Skadi] 关卡构造失败后的清理过程中又发生错误：", cleanupError);
      }
      throw error;
    }
  }

  /** 子类覆盖：在这里注册关卡自己的组件与接口占位。 */
  generate(_options = {}) {}

  registerComponent(name, component) {
    this.#assertUsable("注册组件");
    if (typeof name !== "string" || name.length === 0) {
      throw new TypeError("组件名称必须是非空字符串。");
    }
    if (!component || typeof component !== "object") {
      throw new TypeError(`组件「${name}」必须是一个对象。`);
    }
    if (this.components.has(name)) {
      throw new Error(`组件「${name}」已经注册。`);
    }
    this.components.set(name, component);
    return component;
  }

  getComponent(name) {
    return this.components.get(name) ?? null;
  }

  registerInterface(name, implementation) {
    this.#assertUsable("注册接口");
    if (typeof name !== "string" || name.length === 0) {
      throw new TypeError("接口名称必须是非空字符串。");
    }
    this.interfaces[name] = implementation;
    return implementation;
  }

  getInterface(name) {
    return this.interfaces[name] ?? null;
  }

  /**
   * 资源加载函数。
   * 在进入地图前调用；同一个关卡实例的并发调用会共享同一个 Promise。
   * 子类只需覆盖 preload(loader, context) 并返回资源对象。
   */
  async loadResources(loader = null, { signal } = {}) {
    this.#assertUsable("加载资源");
    if (this.loaded) return this.resources;
    if (this._loadPromise) return this._loadPromise;
    if (signal?.aborted) throw toAbortError(signal.reason);

    this.state = LevelState.LOADING;
    const controller = new AbortController();
    this._loadController = controller;

    let removeExternalAbort = null;
    if (signal) {
      const forwardAbort = () => controller.abort(signal.reason);
      signal.addEventListener("abort", forwardAbort, { once: true });
      removeExternalAbort = () => signal.removeEventListener("abort", forwardAbort);
    }

    const run = async () => {
      try {
        const resources = await this.preload(loader, { signal: controller.signal });
        if (
          this.state === LevelState.DESTROYING ||
          this.state === LevelState.DESTROYED ||
          controller.signal.aborted
        ) {
          throw toAbortError(controller.signal.reason);
        }

        this.resources = resources ?? Object.create(null);
        this.loaded = true;
        this.state = LevelState.LOADED;
        return this.resources;
      } catch (error) {
        if (this.state === LevelState.LOADING) this.state = LevelState.GENERATED;
        throw error;
      }
    };

    const promise = run();
    this._loadPromise = promise;
    const clearLoading = () => {
      removeExternalAbort?.();
      if (this._loadController === controller) this._loadController = null;
      if (this._loadPromise === promise) this._loadPromise = null;
    };
    promise.then(clearLoading, clearLoading);
    return promise;
  }

  /**
   * 子类覆盖：返回需要预加载的资源对象。
   * 例如：{ map: ... }。默认关卡没有资源，直接返回空对象。
   */
  async preload(_loader, _context) {
    return Object.create(null);
  }

  /**
   * 进入地图的入口函数。
   * 必须先由 loadResources() 完成资源加载；加载进行中时也可调用，会等待同一个 Promise。
   */
  async enter(context = {}) {
    this.#assertUsable("进入关卡");
    if (this.state === LevelState.ACTIVE || this.entered) return this;
    if (this._enterPromise) return this._enterPromise;

    const run = async () => {
      if (!this.loaded && this._loadPromise) await this._loadPromise;
      this.#assertUsable("进入关卡");
      if (!this.loaded || this.state !== LevelState.LOADED) {
        throw new Error(
          `关卡「${this.title}」尚未完成资源加载，请先调用 loadResources() 再调用 enter()。`,
        );
      }

      this.state = LevelState.ENTERING;
      try {
        await this.onEnter(context);
        this.#assertStillEntering();

        for (const component of this.components.values()) {
          this.#assertStillEntering();
          await component.enter?.(context);
        }
        this.#assertStillEntering();

        this.entered = true;
        this.state = LevelState.ACTIVE;
        return this;
      } catch (error) {
        if (this.state === LevelState.ENTERING) this.state = LevelState.LOADED;
        throw error;
      }
    };

    const promise = run();
    this._enterPromise = promise;
    const clearEntering = () => {
      if (this._enterPromise === promise) this._enterPromise = null;
    };
    promise.then(clearEntering, clearEntering);
    return promise;
  }

  /** 进入时的关卡级钩子（留空，等待后续实现）。 */
  async onEnter(_context) {}

  update(deltaSeconds, frame = null) {
    if (this.state !== LevelState.ACTIVE) return;
    const delta = Number.isFinite(deltaSeconds) ? Math.max(0, deltaSeconds) : 0;
    this.onUpdate(delta, frame);
    for (const component of this.components.values()) {
      component.update?.(delta, frame);
    }
  }

  /** 每帧逻辑钩子（留空）。 */
  onUpdate(_deltaSeconds, _frame) {}

  render(ctx, frame = null) {
    if (this.state !== LevelState.ACTIVE) return;
    this.onRender(ctx, frame);
    for (const component of this.components.values()) {
      component.render?.(ctx, frame);
    }
  }

  /** 每帧绘制钩子（留空）。 */
  onRender(_ctx, _frame) {}

  /**
   * 析构函数。可重复调用。
   * 清理顺序：中止资源加载 → 通知并销毁组件 → 关卡钩子 → 释放资源 → 清空容器。
   * 任何一个清理项出错都不会阻断后续清理。
   */
  destroy() {
    if (this.state === LevelState.DESTROYED || this.state === LevelState.DESTROYING) return;

    this.state = LevelState.DESTROYING;
    this.destroyed = true;
    this._loadController?.abort(toAbortError("Level destroyed."));

    for (const [name, component] of this.components) {
      try {
        component.exit?.(this);
      } catch (error) {
        console.error(`[Skadi] 关卡组件「${name}」退出失败：`, error);
      }
      try {
        component.destroy?.(this);
      } catch (error) {
        console.error(`[Skadi] 关卡组件「${name}」析构失败：`, error);
      }
    }

    try {
      this.onDestroy();
    } catch (error) {
      console.error("[Skadi] 关卡 onDestroy() 执行失败：", error);
    }

    for (const [name, gameInterface] of Object.entries(this.interfaces)) {
      try {
        gameInterface?.dispose?.();
      } catch (error) {
        console.error(`[Skadi] 关卡接口「${name}」清理失败：`, error);
      }
    }

    disposeResource(this.resources);
    this.resources = Object.create(null);
    this.components.clear();
    for (const name of Object.keys(this.interfaces)) delete this.interfaces[name];

    this._loadPromise = null;
    this._loadController = null;
    this._enterPromise = null;
    this.generated = false;
    this.loaded = false;
    this.entered = false;
    this.state = LevelState.DESTROYED;
  }

  /** 析构时的关卡级钩子（留空）。 */
  onDestroy() {}

  #assertUsable(action) {
    if (
      this.destroyed ||
      this.state === LevelState.DESTROYING ||
      this.state === LevelState.DESTROYED
    ) {
      throw new Error(`关卡已经销毁，无法${action}。`);
    }
  }

  #assertStillEntering() {
    if (this.state !== LevelState.ENTERING) throw toAbortError("Level entry was interrupted.");
  }
}

function toAbortError(reason) {
  if (reason instanceof Error && reason.name === "AbortError") return reason;
  const message =
    typeof reason === "string" ? reason : reason?.message || "Level operation was aborted.";
  if (typeof DOMException === "function") {
    return new DOMException(message, "AbortError");
  }
  const error = new Error(message);
  error.name = "AbortError";
  return error;
}

function disposeResource(value, seen = new Set()) {
  if (value == null) return;
  if (typeof value === "object") {
    if (seen.has(value)) return;
    seen.add(value);
    if (typeof value.dispose === "function") {
      try {
        value.dispose();
      } catch (error) {
        console.error("[Skadi] 关卡资源释放失败：", error);
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) disposeResource(item, seen);
      return;
    }
    if (value instanceof Map) {
      for (const item of value.values()) disposeResource(item, seen);
      return;
    }
    for (const key of Object.keys(value)) {
      disposeResource(value[key], seen);
    }
  }
}
