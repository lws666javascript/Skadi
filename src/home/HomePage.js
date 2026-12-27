import { HOME_COPY, MASCOT_ASSET } from "../content.js";
import { CanvasUi } from "../ui/canvasUi.js";
import { FONTS, roundRectPath } from "../ui/theme.js";
import {
  ActionButton,
  ButtonGroup,
  TitleWidget,
  UtilityStack,
} from "../ui/widgets.js";
import { HomeBackdrop } from "./backdrop.js";
import { createHomeLayout } from "./layout.js";
import { loadMascot as loadMascotAsset } from "./mascot.js";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * 游戏主页的 Canvas 舞台。
 * 可视内容（标题、角色、按钮、背景、悬停/聚焦反馈）全部画在同一张 Canvas 上；
 * DOM 只保留一个隐藏的语义层，供键盘与读屏使用。
 */
export class HomePage {
  constructor({ root, canvas }) {
    this.root = root;
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    if (!this.ctx) throw new Error("当前浏览器不支持 Canvas 2D。");

    this.backdrop = new HomeBackdrop();
    this.ui = new CanvasUi({
      onActivate: (id, source) => this.#handleAction(id, source),
    });

    // 核心区域：标题 + 居中主菜单；工具栏：右上角设置入口。
    // 后续新增入口时，往相应分组的 children 中追加组件即可。
    this.ui.add(new TitleWidget());
    this.ui.add(
      new ButtonGroup({
        id: "core-menu",
        children: [
          new ActionButton({
            id: "start",
            label: HOME_COPY.start,
            icon: "spark",
            variant: "primary",
          }),
          new ActionButton({
            id: "levels",
            label: HOME_COPY.levels,
            icon: "levels",
            variant: "secondary",
          }),
        ],
      }),
    );
    this.ui.add(
      new UtilityStack({
        id: "utility",
        children: [
          new ActionButton({
            id: "settings",
            label: HOME_COPY.settings,
            icon: "settings",
            variant: "utility",
          }),
        ],
      }),
    );

    this.layout = null;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.elapsed = 0;
    this.lastFrameTime = 0;
    this.rafId = 0;
    this.started = false;

    this.mascot = null;
    this.modelStatus = "loading";
    this.modelError = null;
    this.loadController = null;

    this.pointerId = null;
    this.resizeObserver = null;
    this.reducedMotion = window.matchMedia?.(REDUCED_MOTION_QUERY).matches ?? false;
    this.motionQuery = window.matchMedia?.(REDUCED_MOTION_QUERY) ?? null;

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
  }

  start() {
    if (this.started) return;
    this.started = true;

    this.#setModelStatus("loading");
    this.#bindPointer();

    if ("ResizeObserver" in window) {
      this.resizeObserver = new ResizeObserver(() => this.#resize());
      this.resizeObserver.observe(this.root);
    }
    window.addEventListener("resize", this.onWindowResize);
    window.addEventListener("blur", this.onWindowBlur);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    this.motionQuery?.addEventListener?.("change", this.onMotionChange);

    this.#resize();
    this.#startClock();
  }

  async loadMascot(baseUrl) {
    this.loadController?.abort();
    const controller = new AbortController();
    this.loadController = controller;
    this.modelError = null;
    this.root.dataset.mascotAction = "";
    this.#setModelStatus("loading");

    try {
      const mascot = await loadMascotAsset({
        ctx: this.ctx,
        baseUrl,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return null;

      if (this.layout) mascot.setViewport(this.layout.mascot);
      mascot.onActionChange = (name) => {
        this.root.dataset.mascotAction = name;
      };
      this.mascot = mascot;
      this.root.dataset.mascotAction = mascot.currentAction?.name ?? "";
      this.#setModelStatus("ready");
      console.info(
        `[Skadi] 主页吉祥物已加载：${MASCOT_ASSET.directory}${MASCOT_ASSET.skeleton}（Spine 3.8）。`,
      );
      return mascot;
    } catch (error) {
      if (error?.name === "AbortError") return null;
      this.mascot = null;
      this.modelError = error;
      this.#setModelStatus("error");
      console.error("[Skadi] 主页吉祥物加载失败：", error);
      return null;
    } finally {
      if (this.loadController === controller) this.loadController = null;
    }
  }

  focusControl(id) {
    this.ui.setFocus(id || null);
  }

  activateControl(id) {
    this.ui.activate(id, "keyboard");
  }

  destroy() {
    this.#stopClock();
    this.loadController?.abort();
    this.resizeObserver?.disconnect();
    window.removeEventListener("resize", this.onWindowResize);
    window.removeEventListener("blur", this.onWindowBlur);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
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

    this.mascot?.update(delta, this.reducedMotion);
    this.#render(now);

    this.rafId = requestAnimationFrame(this.onFrame);
  }

  #render(now) {
    const ctx = this.ctx;
    const layout = this.layout;
    if (!layout) return;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, layout.width, layout.height);

    // 背景 → 水面动效 → 角色 → 尘光 → UI。所有内容都在同一张画布上完成。
    this.backdrop.drawBase(ctx);
    this.backdrop.drawTide(ctx, layout, this.elapsed, this.reducedMotion);
    if (this.mascot) this.mascot.draw(ctx);
    else if (this.modelStatus === "error") this.#drawModelError(ctx, layout);
    this.backdrop.drawDust(ctx, layout, this.elapsed, this.reducedMotion);
    this.ui.draw(ctx, now);
  }

  #drawModelError(ctx, layout) {
    const cx = layout.mascot.cx;
    const cy = layout.mascot.cy - 4;
    const boxWidth = Math.min(304, layout.width - 40);
    const boxHeight = 92;

    ctx.save();
    roundRectPath(ctx, cx - boxWidth / 2, cy - boxHeight / 2, boxWidth, boxHeight, 18);
    ctx.fillStyle = "rgba(6, 24, 35, 0.64)";
    ctx.fill();
    ctx.strokeStyle = "rgba(235, 126, 144, 0.34)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255, 226, 231, 0.94)";
    ctx.font = `600 16px ${FONTS.ui}`;
    ctx.fillText("角色加载失败", cx, cy - 10);
    ctx.fillStyle = "rgba(181, 212, 223, 0.82)";
    ctx.font = `400 12px ${FONTS.ui}`;
    ctx.fillText("请检查 263_skadi 模型资源", cx, cy + 14);
    ctx.restore();
  }

  #resize() {
    const bounds = this.root.getBoundingClientRect();
    const width = Math.max(1, bounds.width || window.innerWidth);
    const height = Math.max(1, bounds.height || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));

    if (
      this.layout &&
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

    this.layout = createHomeLayout(width, height);
    this.ui.layout(this.layout);
    this.backdrop.resize(this.layout, dpr);
    this.mascot?.setViewport(this.layout.mascot);

    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = "high";

    if (this.pointerId === null) {
      this.ui.pointerMove(-1, -1);
      this.#syncCursor();
    }
  }

  #bindPointer() {
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("pointercancel", this.onPointerCancel);
    this.canvas.addEventListener("pointerleave", this.onPointerLeave);
    this.canvas.addEventListener("lostpointercapture", this.onLostPointerCapture);
  }

  #unbindPointer() {
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerCancel);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.canvas.removeEventListener("lostpointercapture", this.onLostPointerCapture);
  }

  #eventPoint(event) {
    const bounds = this.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * (this.width / bounds.width),
      y: (event.clientY - bounds.top) * (this.height / bounds.height),
    };
  }

  onPointerMove(event) {
    if (this.pointerId !== null) return;
    if (event.pointerType === "touch") return;
    const point = this.#eventPoint(event);
    this.ui.pointerMove(point.x, point.y);
    this.#syncCursor();
  }

  onPointerDown(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (this.pointerId !== null) return;

    const point = this.#eventPoint(event);
    if (!this.ui.pointerDown(point.x, point.y)) return;

    // 画布按钮与隐藏的原生按钮共享同一份焦点状态。用指针操作时，
    // 主动结束原生按钮的键盘焦点，避免焦点环保留在上一次 Tab 到的入口上。
    const activeElement = document.activeElement;
    if (activeElement instanceof HTMLElement && activeElement.dataset.uiAction) {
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
    this.ui.pointerUp(point.x, point.y);
    if (event.pointerType === "touch") this.ui.pointerMove(-1, -1);
    this.#syncCursor();
  }

  onPointerCancel(event) {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.ui.cancelPointer();
    this.ui.pointerMove(-1, -1);
    this.#syncCursor();
  }

  onPointerLeave(event) {
    if (this.pointerId !== null || event.pointerType === "touch") return;
    this.ui.pointerMove(-1, -1);
    this.#syncCursor();
  }

  onLostPointerCapture(event) {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.ui.cancelPointer();
    this.ui.pointerMove(-1, -1);
    this.#syncCursor();
  }

  onWindowBlur() {
    this.pointerId = null;
    this.ui.cancelPointer();
    this.ui.pointerMove(-1, -1);
    this.#syncCursor();
  }

  onWindowResize() {
    this.#resize();
  }

  onVisibilityChange() {
    if (document.hidden) {
      this.#stopClock();
    } else {
      this.lastFrameTime = 0;
      this.#startClock();
    }
  }

  onMotionChange(event) {
    this.reducedMotion = event.matches;
  }

  #syncCursor() {
    this.canvas.style.cursor = this.ui.cursor;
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

  #setModelStatus(status) {
    this.modelStatus = status;
    this.root.dataset.modelStatus = status;
  }

  #handleAction(id, source) {
    // UI 目前只提供视觉反馈与激活事件，不打开面板、不切换页面。
    // 后续功能可以直接监听此事件，或在 CanvasUi 的 onActivate 回调上接入。
    console.info(`[Skadi] UI「${id}」已触发（${source}）；对应功能尚未接入。`);
    this.root.dispatchEvent(
      new CustomEvent("skadi:ui-action", {
        bubbles: true,
        detail: { id, source },
      }),
    );
  }
}
