/**
 * 轻量画布 UI 层：
 * - 组件只负责声明自己的布局、绘制和命中区域；
 * - 这一层统一维护 hover / pressed / focus 状态与激活事件；
 * - 后续新增界面，只需 add() 新的组件（或分组组件）。
 */
export class CanvasUi {
  #items = [];
  #hoveredId = null;
  #pressedId = null;
  #focusedId = null;
  #pulse = null;
  #onActivate = null;
  #hoverProgress = new Map();
  #lastDrawNow = 0;

  constructor({ onActivate } = {}) {
    this.#onActivate = onActivate ?? null;
  }

  add(item) {
    this.#items.push(item);
    return item;
  }

  layout(layout) {
    for (const item of this.#items) {
      item.layout?.(layout);
    }
  }

  #advanceHover(now, reducedMotion) {
    const dt =
      this.#lastDrawNow > 0 ? Math.min(0.05, Math.max(0, now - this.#lastDrawNow)) : 0;
    this.#lastDrawNow = now;
    const blend = reducedMotion ? 1 : Math.min(1, dt * 13);

    if (this.#hoveredId && !this.#hoverProgress.has(this.#hoveredId)) {
      this.#hoverProgress.set(this.#hoveredId, 0);
    }
    for (const [id, current] of this.#hoverProgress) {
      const target = id === this.#hoveredId ? 1 : 0;
      const next = current + (target - current) * blend;
      if (target === 0 && next < 0.004) {
        this.#hoverProgress.delete(id);
      } else {
        this.#hoverProgress.set(id, Math.abs(target - next) < 0.004 ? target : next);
      }
    }
  }

  #state(now, reducedMotion) {
    const pulsing = this.#pulse && now < this.#pulse.until ? this.#pulse.id : null;
    const hoverProgress = this.#hoverProgress;
    return {
      hoveredId: this.#hoveredId,
      pressedId: this.#pressedId ?? pulsing,
      focusedId: this.#focusedId,
      reducedMotion,
      now,
      hoverAmount(id) {
        return hoverProgress.get(id) ?? 0;
      },
    };
  }

  draw(ctx, now, options = {}) {
    const reducedMotion = Boolean(options.reducedMotion);
    this.#advanceHover(now, reducedMotion);
    const state = this.#state(now, reducedMotion);
    for (const item of this.#items) {
      item.draw?.(ctx, now, state);
    }
  }

  hitTest(x, y) {
    for (let i = this.#items.length - 1; i >= 0; i -= 1) {
      const hit = this.#items[i].hitTest?.(x, y);
      if (hit) return hit;
    }
    return null;
  }

  pointerMove(x, y) {
    const hit = this.hitTest(x, y);
    this.#hoveredId = hit?.id ?? null;
    return hit;
  }

  pointerDown(x, y) {
    const hit = this.hitTest(x, y);
    if (!hit) return false;
    this.#pressedId = hit.id;
    this.#hoveredId = hit.id;
    return true;
  }

  pointerUp(x, y) {
    const wasPressed = this.#pressedId;
    this.#pressedId = null;
    const hit = this.hitTest(x, y);
    this.#hoveredId = hit?.id ?? null;

    if (hit && hit.id === wasPressed) {
      this.activate(hit.id, "pointer");
      return true;
    }
    return false;
  }

  cancelPointer() {
    this.#pressedId = null;
  }

  setFocus(id) {
    this.#focusedId = id;
  }

  activate(id, source = "keyboard") {
    this.#pulse = {
      id,
      until: performance.now() / 1000 + 0.18,
    };
    this.#onActivate?.(id, source);
  }

  get cursor() {
    return this.#hoveredId || this.#pressedId ? "pointer" : "default";
  }
}
