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

  #state(now) {
    const pulsing = this.#pulse && now < this.#pulse.until ? this.#pulse.id : null;
    return {
      hoveredId: this.#hoveredId,
      pressedId: this.#pressedId ?? pulsing,
      focusedId: this.#focusedId,
      now,
    };
  }

  draw(ctx, now) {
    const state = this.#state(now);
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
