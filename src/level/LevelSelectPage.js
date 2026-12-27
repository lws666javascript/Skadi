import { CanvasUi } from "../ui/canvasUi.js";
import { ActionButton } from "../ui/widgets.js";
import { createLevelSelectLayout, LevelSelectView } from "./LevelSelectView.js";
import { LevelVideoBackdrop } from "./levelVideoBackdrop.js";

const DRAG_THRESHOLD_PX = 6;

/**
 * 关卡选择页。
 * 只读取 LevelRegistry 提供的元数据与回调，不依赖任何主页内部实现。
 * 背景播放 public/assets/level/bg_img.mp4，加载中或失败时自动回退到深海背景。
 */
export class LevelSelectPage {
  constructor({ levels, onAction }) {
    this.kind = "level-select";
    this.levels = Array.isArray(levels) ? levels : [];
    this.onAction = onAction ?? null;
    this.width = 0;
    this.height = 0;
    this.layout = null;

    this.videoBackdrop = new LevelVideoBackdrop();
    this.ui = new CanvasUi({
      onActivate: (id, source) => this.#handleActivate(id, source),
    });
    this.view = new LevelSelectView(this.levels);
    this.backButton = new ActionButton({
      id: "level-select-back",
      label: "返回主页",
      icon: "back",
      variant: "utility",
    });
    this.ui.add(this.view);
    this.ui.add(this.backButton);

    this.dragState = null;
  }

  getAccessibleMarkup() {
    const cards = this.levels
      .map((level) => {
        const label = level.description ? `${level.title}，${level.description}` : level.title;
        return `<button type="button" data-ui-action="level:${escapeAttribute(level.id)}" aria-label="${escapeAttribute(label)}">${escapeHtml(level.title)}</button>`;
      })
      .join("");
    return `
      <h1>选择关卡</h1>
      <button type="button" data-ui-action="level-select-back">返回主页</button>
      <nav aria-label="关卡列表">${cards}</nav>
    `;
  }

  enter() {
    // 趁用户点击「选择关卡」的交互上下文内直接发起播放，提升有声自动播放成功率。
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.videoBackdrop?.sync(Boolean(reducedMotion));
  }

  resize(viewport) {
    this.width = viewport.width;
    this.height = viewport.height;
    this.layout = createLevelSelectLayout(viewport.width, viewport.height, this.levels);
    this.view.layout(this.layout);
    this.backButton.setRect(this.layout.backButton);
  }

  update(deltaSeconds, frame) {
    this.videoBackdrop?.sync(frame.reducedMotion);
    this.view?.update(deltaSeconds, frame.reducedMotion);
  }

  render(ctx, frame) {
    this.videoBackdrop?.draw(ctx, this.width, this.height);
    this.ui?.draw(ctx, frame.now, { reducedMotion: frame.reducedMotion });
  }

  pointerMove(x, y) {
    this.ui?.pointerMove(x, y);
  }

  pointerDown(x, y) {
    if (this.backButton?.hitTest(x, y)) {
      return this.ui.pointerDown(x, y);
    }

    const handled = this.ui?.pointerDown(x, y) ?? false;
    if (this.view?.canScroll) {
      this.dragState = {
        startX: x,
        startY: y,
        startScroll: this.view.scrollX,
        lastX: x,
        lastTime: performance.now(),
        velocity: 0,
        moved: false,
      };
      return true;
    }
    return handled;
  }

  pointerDrag(x, _y) {
    const drag = this.dragState;
    if (!drag || !this.view) return;

    const dx = x - drag.startX;
    if (!drag.moved && Math.abs(dx) >= DRAG_THRESHOLD_PX) {
      drag.moved = true;
      this.view.isDragging = true;
      this.ui?.cancelPointer();
    }

    if (drag.moved) {
      const now = performance.now();
      const dt = Math.max(8, now - drag.lastTime);
      drag.velocity = ((drag.lastX - x) / dt) * 16;
      drag.lastX = x;
      drag.lastTime = now;
      this.view.setScrollImmediate(drag.startScroll - dx);
    }
  }

  pointerUp(x, y) {
    const drag = this.dragState;
    this.dragState = null;

    if (drag?.moved && this.view) {
      this.view.isDragging = false;
      this.view.flingScroll(drag.velocity);
      this.ui?.pointerMove(x, y);
      return;
    }

    if (this.view) this.view.isDragging = false;
    this.ui?.pointerUp(x, y);
  }

  pointerCancel() {
    this.dragState = null;
    if (this.view) this.view.isDragging = false;
    this.ui?.cancelPointer();
  }

  pointerLeave() {
    if (!this.dragState) {
      this.ui?.pointerMove(-1, -1);
    }
  }

  wheel(deltaX, deltaY) {
    if (!this.view?.canScroll) return false;
    const primary = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
    return this.view.scrollBy(primary * 1.15);
  }

  get cursor() {
    if (this.dragState?.moved) return "grabbing";
    if (this.ui?.cursor === "pointer") return "pointer";
    return this.view?.canScroll ? "grab" : "default";
  }

  setFocus(id) {
    this.ui?.setFocus(id || null);
  }

  activateControl(id) {
    this.ui?.activate(id, "keyboard");
  }

  handleEscape() {
    this.onAction?.("level-select-back", "keyboard");
    return true;
  }

  destroy() {
    this.dragState = null;
    this.videoBackdrop?.destroy();
    this.videoBackdrop = null;
    this.ui?.cancelPointer();
    this.ui = null;
    this.view = null;
    this.backButton = null;
    this.layout = null;
  }

  #handleActivate(id, source) {
    if (id === "level-page-prev") {
      this.view?.pageBy(-1);
      return;
    }
    if (id === "level-page-next") {
      this.view?.pageBy(1);
      return;
    }
    this.onAction?.(id, source);
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttribute(value) {
  return escapeHtml(value);
}
