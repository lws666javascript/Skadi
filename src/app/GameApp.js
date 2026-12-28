import { MASCOT_ASSET } from "../content.js";
import { HomePage } from "../home/HomePage.js";
import { LevelPage } from "../level/LevelPage.js";
import { hasLevel, listLevels } from "../level/LevelRegistry.js";
import { LevelSelectPage } from "../level/LevelSelectPage.js";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const SCENE_STATE_KEYS = ["modelStatus", "mascotAction", "levelStatus", "levelId"];

/**
 * 游戏页面宿主：统一持有一张 Canvas、隐藏语义层、主循环与输入事件。
 * 主页、关卡选择页、关卡页各自是独立场景，通过 onAction 回调请求切换。
 * 场景之间不互相导入，公共能力只来自 app / ui 基础设施。
 */
export class GameApp {
  constructor(root) {
    if (!root) throw new Error("GameApp 需要一个挂载节点。");
    this.root = root;

    this.stage = document.createElement("div");
    this.stage.className = "game-stage";
    this.canvas = document.createElement("canvas");
    this.canvas.className = "game-canvas";
    this.canvas.setAttribute("aria-hidden", "true");
    this.a11yRoot = document.createElement("div");
    this.a11yRoot.className = "scene-a11y";
    this.stage.append(this.canvas, this.a11yRoot);
    this.root.replaceChildren(this.stage);

    this.ctx = this.canvas.getContext("2d", { alpha: false });
    if (!this.ctx) throw new Error("当前浏览器不支持 Canvas 2D。");

    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.viewport = { width: 1, height: 1, dpr: 1 };
    this.scene = null;

    this.elapsed = 0;
    this.lastFrameTime = 0;
    this.rafId = 0;
    this.started = false;
    this.pointerId = null;
    this.resizeObserver = null;

    this.reducedMotion = window.matchMedia?.(REDUCED_MOTION_QUERY).matches ?? false;
    this.motionQuery = window.matchMedia?.(REDUCED_MOTION_QUERY) ?? null;
    this.mascotBaseUrl = new URL(MASCOT_ASSET.directory, document.baseURI).href;

    this.onFrame = this.onFrame.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onPointerCancel = this.onPointerCancel.bind(this);
    this.onPointerLeave = this.onPointerLeave.bind(this);
    this.onLostPointerCapture = this.onLostPointerCapture.bind(this);
    this.onWindowResize = this.onWindowResize.bind(this);
    this.onWindowBlur = this.onWindowBlur.bind(this);
    this.onVisibilityChange = this.onVisibilityChange.bind(this);
    this.onMotionChange = this.onMotionChange.bind(this);
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onWheel = this.onWheel.bind(this);
  }

  start() {
    if (this.started) return;
    this.started = true;

    if ("ResizeObserver" in window) {
      this.resizeObserver = new ResizeObserver(() => this.#resize());
      this.resizeObserver.observe(this.stage);
    }
    window.addEventListener("resize", this.onWindowResize);
    window.addEventListener("blur", this.onWindowBlur);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    document.addEventListener("keydown", this.onKeyDown);
    document.addEventListener("keyup", this.onKeyUp);
    this.motionQuery?.addEventListener?.("change", this.onMotionChange);
    this.#bindPointer();

    this.#resize(true);
    this.showHome();
    this.#startClock();
  }

  showHome() {
    const scene = new HomePage({
      ctx: this.ctx,
      mascotBaseUrl: this.mascotBaseUrl,
      onAction: (id, source) => this.#handleAction(id, source),
      onModelStatus: (status) => this.#setData("modelStatus", status),
      onMascotAction: (name) => this.#setData("mascotAction", name),
      onStartMenuChange: (expanded) => this.#syncStartMenuAccessibility(expanded),
    });
    this.#activateScene(scene);
  }

  showLevelSelect() {
    const scene = new LevelSelectPage({
      levels: listLevels(),
      onAction: (id, source) => this.#handleAction(id, source),
    });
    this.#activateScene(scene);
  }

  showLevel(levelId) {
    if (!hasLevel(levelId)) {
      console.warn(`[Skadi] 未注册的关卡：${levelId}`);
      return;
    }
    const scene = new LevelPage({
      levelId,
      resourceLoader: null,
      onAction: (id, source) => this.#handleAction(id, source),
      onLevelStatus: (status) => this.#setData("levelStatus", status),
      onAnnounce: (text) => this.#announce(text),
    });
    this.#activateScene(scene);
  }

  destroy() {
    this.#stopClock();
    this.#disposeScene();
    this.resizeObserver?.disconnect();
    window.removeEventListener("resize", this.onWindowResize);
    window.removeEventListener("blur", this.onWindowBlur);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    document.removeEventListener("keydown", this.onKeyDown);
    document.removeEventListener("keyup", this.onKeyUp);
    this.motionQuery?.removeEventListener?.("change", this.onMotionChange);
    this.#unbindPointer();
  }

  onFrame(nowMs) {
    this.rafId = 0;
    if (document.hidden) return;

    const now = nowMs / 1000;
    const delta = this.lastFrameTime > 0 ? Math.min(0.05, Math.max(0, now - this.lastFrameTime)) : 0;
    this.lastFrameTime = now;
    this.elapsed += delta;

    const frame = {
      now,
      elapsed: this.elapsed,
      delta,
      width: this.width,
      height: this.height,
      dpr: this.dpr,
      reducedMotion: this.reducedMotion,
    };

    const scene = this.scene;
    if (scene) {
      scene.update?.(delta, frame);
      // update() 里如果触发了页面切换，本帧就只绘制新的场景。
      if (this.scene === scene) {
        const ctx = this.ctx;
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
        ctx.clearRect(0, 0, this.width, this.height);
        scene.render?.(ctx, frame);
      }
    }

    this.rafId = requestAnimationFrame(this.onFrame);
  }

  #activateScene(scene) {
    this.#disposeScene();
    this.#clearSceneState();

    this.scene = scene;
    this.root.dataset.scene = scene.kind ?? "";
    if (scene.kind === "level" && scene.levelId) {
      this.root.dataset.levelId = scene.levelId;
    }
    this.a11yRoot.innerHTML = scene.getAccessibleMarkup?.() ?? "";
    this.#bindAccessibilityControls();

    scene.resize?.(this.viewport);
    try {
      const result = scene.enter?.();
      if (result && typeof result.catch === "function") {
        result.catch((error) => {
          if (this.scene === scene) console.error(`[Skadi] 场景「${scene.kind}」启动失败：`, error);
        });
      }
    } catch (error) {
      console.error(`[Skadi] 场景「${scene.kind}」启动失败：`, error);
    }
    this.#syncCursor();
  }

  #disposeScene() {
    const previous = this.scene;
    this.scene = null;
    this.pointerId = null;
    if (previous) {
      try {
        previous.destroy?.();
      } catch (error) {
        console.error(`[Skadi] 场景「${previous.kind}」析构失败：`, error);
      }
    }
    this.a11yRoot.replaceChildren();
  }

  #clearSceneState() {
    for (const key of SCENE_STATE_KEYS) delete this.root.dataset[key];
  }

  #setData(key, value) {
    this.root.dataset[key] = value ?? "";
  }

  #announce(text) {
    const live = this.a11yRoot.querySelector("[data-scene-live]");
    if (live) live.textContent = text;
  }

  #bindAccessibilityControls() {
    for (const control of this.a11yRoot.querySelectorAll("[data-ui-action]")) {
      const id = control.dataset.uiAction;
      control.addEventListener("focus", () => this.scene?.setFocus?.(id));
      control.addEventListener("blur", () => this.scene?.setFocus?.(null));
      control.addEventListener("click", (event) => {
        event.preventDefault();
        this.scene?.activateControl?.(id);
      });
    }
  }

  #syncStartMenuAccessibility(expanded) {
    const startButton = this.a11yRoot.querySelector('[data-ui-action="start"]');
    const submenu = this.a11yRoot.querySelector("#home-start-submenu");
    if (!startButton || !submenu) return;
    const restoreFocus = !expanded && submenu.contains(document.activeElement);
    startButton.setAttribute("aria-expanded", expanded ? "true" : "false");
    submenu.hidden = !expanded;
    if (restoreFocus) startButton.focus();
  }

  #handleAction(id, source) {
    // 保留统一事件，方便外部扩展监听；页面切换由宿主统一处理。
    this.root.dispatchEvent(
      new CustomEvent("skadi:ui-action", {
        bubbles: true,
        detail: { id, source },
      }),
    );

    // 「开始游戏」的展开/收起由主页场景内部处理；这里只负责广播事件。
    if (id === "start" && this.scene?.kind === "home") return;
    if (id === "levels") {
      this.showLevelSelect();
      return;
    }
    if (id.startsWith("level:")) {
      this.showLevel(id.slice("level:".length));
      return;
    }
    if (id === "level-select-back") {
      this.showHome();
      return;
    }
    if (id === "level-back") {
      this.showLevelSelect();
      return;
    }

    console.info(`[Skadi] UI「${id}」已触发（${source}）；对应功能尚未接入。`);
  }

  #resize(force = false) {
    const bounds = this.stage.getBoundingClientRect();
    const width = Math.max(1, bounds.width || window.innerWidth);
    const height = Math.max(1, bounds.height || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));

    if (
      !force &&
      width === this.width &&
      height === this.height &&
      dpr === this.dpr &&
      this.canvas.width === pixelWidth &&
      this.canvas.height === pixelHeight
    ) {
      return;
    }

    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = pixelWidth;
    this.canvas.height = pixelHeight;
    this.viewport = { width, height, dpr };

    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = "high";
    this.scene?.resize?.(this.viewport);
    this.#syncCursor();
  }

  #bindPointer() {
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("pointercancel", this.onPointerCancel);
    this.canvas.addEventListener("pointerleave", this.onPointerLeave);
    this.canvas.addEventListener("lostpointercapture", this.onLostPointerCapture);
    this.canvas.addEventListener("wheel", this.onWheel, { passive: false });
  }

  #unbindPointer() {
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerCancel);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.canvas.removeEventListener("lostpointercapture", this.onLostPointerCapture);
    this.canvas.removeEventListener("wheel", this.onWheel);
  }

  #eventPoint(event) {
    const bounds = this.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * (this.width / bounds.width),
      y: (event.clientY - bounds.top) * (this.height / bounds.height),
    };
  }

  onPointerMove(event) {
    if (this.pointerId !== null && event.pointerId !== this.pointerId) return;
    if (this.pointerId === null && event.pointerType === "touch") return;
    const point = this.#eventPoint(event);
    if (this.pointerId !== null) {
      this.scene?.pointerDrag?.(point.x, point.y);
    } else {
      this.scene?.pointerMove?.(point.x, point.y);
    }
    this.#syncCursor();
  }

  onWheel(event) {
    const handled = this.scene?.wheel?.(event.deltaX, event.deltaY);
    if (handled) event.preventDefault();
  }

  onPointerDown(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (this.pointerId !== null) return;

    const point = this.#eventPoint(event);
    const handled = this.scene?.pointerDown?.(point.x, point.y);
    this.#syncCursor();
    if (!handled) return;

    const activeElement = document.activeElement;
    if (
      activeElement instanceof HTMLElement &&
      this.a11yRoot.contains(activeElement) &&
      activeElement.dataset.uiAction
    ) {
      activeElement.blur();
    }

    this.pointerId = event.pointerId;
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // 某些浏览器或合成事件不支持 pointer capture；不影响单击激活。
    }
    event.preventDefault();
    this.#syncCursor();
  }

  onPointerUp(event) {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = null;
    try {
      this.canvas.releasePointerCapture(event.pointerId);
    } catch {
      // 已自动释放时忽略。
    }
    const point = this.#eventPoint(event);
    this.scene?.pointerUp?.(point.x, point.y);
    if (event.pointerType === "touch") this.scene?.pointerMove?.(-1, -1);
    this.#syncCursor();
  }

  onPointerCancel(event) {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.scene?.pointerCancel?.();
    this.scene?.pointerLeave?.();
    this.#syncCursor();
  }

  onPointerLeave(event) {
    if (this.pointerId !== null || event.pointerType === "touch") return;
    this.scene?.pointerLeave?.();
    this.#syncCursor();
  }

  onLostPointerCapture(event) {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.scene?.pointerCancel?.();
    this.scene?.pointerLeave?.();
    this.#syncCursor();
  }

  onWindowBlur() {
    this.pointerId = null;
    this.scene?.pointerCancel?.();
    this.scene?.pointerLeave?.();
    this.scene?.clearInput?.();
    this.#syncCursor();
  }

  onWindowResize() {
    this.#resize();
  }

  onVisibilityChange() {
    if (document.hidden) {
      this.scene?.clearInput?.();
      this.#stopClock();
    } else {
      this.lastFrameTime = 0;
      this.#startClock();
    }
  }

  onMotionChange(event) {
    this.reducedMotion = event.matches;
  }

  onKeyDown(event) {
    if (event.key === "Escape" && !event.altKey && !event.ctrlKey && !event.metaKey) {
      if (this.scene?.handleEscape?.()) {
        event.preventDefault();
        this.#syncCursor();
      }
      return;
    }
    if (this.scene?.handleKeyDown?.(event)) event.preventDefault();
  }

  onKeyUp(event) {
    this.scene?.handleKeyUp?.(event);
  }

  #syncCursor() {
    this.canvas.style.cursor = this.scene?.cursor ?? "default";
  }

  #startClock() {
    if (this.rafId) return;
    this.rafId = requestAnimationFrame(this.onFrame);
  }

  #stopClock() {
    if (!this.rafId) return;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }
}
