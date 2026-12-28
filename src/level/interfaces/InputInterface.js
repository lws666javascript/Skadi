const KEY_TO_ACTION = Object.freeze({
  KeyW: "moveUp",
  KeyS: "moveDown",
  KeyA: "moveLeft",
  KeyD: "moveRight",
});

const KEY_FALLBACK_TO_ACTION = Object.freeze({
  w: "moveUp",
  s: "moveDown",
  a: "moveLeft",
  d: "moveRight",
});

function actionFromEvent(event) {
  if (!event) return null;
  if (event.code && KEY_TO_ACTION[event.code]) return KEY_TO_ACTION[event.code];
  const key = typeof event.key === "string" ? event.key.toLowerCase() : "";
  return KEY_FALLBACK_TO_ACTION[key] ?? null;
}

function isEditableTarget(target) {
  if (!target || typeof target !== "object") return false;
  if (target.isContentEditable) return true;
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
}

/**
 * 关卡输入接口：集中维护键盘按键状态，供 Player 的输入模块按动作查询。
 * - 当前映射：W / A / S / D → moveUp / moveLeft / moveDown / moveRight；
 * - 由 GameApp 转发键盘事件，由 LevelPage 负责在失焦、隐藏与析构时清理；
 * - 后续接入方向键、手柄或触摸摇杆时，可以继续扩展动作映射，而无需修改 Player 逻辑。
 */
export class InputInterface {
  constructor(level) {
    this.level = level;
    this.down = new Set();
    this.justPressed = new Set();
  }

  handleKeyDown(event) {
    if (!event || event.ctrlKey || event.altKey || event.metaKey) return false;
    if (isEditableTarget(event.target)) return false;
    const action = actionFromEvent(event);
    if (!action) return false;
    if (!this.down.has(action)) this.justPressed.add(action);
    this.down.add(action);
    return true;
  }

  handleKeyUp(event) {
    const action = actionFromEvent(event);
    if (!action) return false;
    // 松开时不检查修饰键和目标：即使按住修饰键切走，也必须能清除按下状态。
    this.down.delete(action);
    return true;
  }

  isDown(action) {
    return this.down.has(action);
  }

  wasPressed(action) {
    return this.justPressed.has(action);
  }

  /**
   * x / horizontal：右为正、左为负；y / vertical：下为正、上为负（与 Canvas 坐标一致）。
   */
  getAxis(axis) {
    if (axis === "x" || axis === "horizontal") {
      return Number(this.down.has("moveRight")) - Number(this.down.has("moveLeft"));
    }
    if (axis === "y" || axis === "vertical") {
      return Number(this.down.has("moveDown")) - Number(this.down.has("moveUp"));
    }
    return 0;
  }

  /** 一帧逻辑结束后调用，清空仅当前帧有效的 wasPressed 标记。 */
  endFrame() {
    this.justPressed.clear();
  }

  /** 窗口失焦、页面隐藏或离开关卡时调用，避免按键状态卡住。 */
  reset() {
    this.down.clear();
    this.justPressed.clear();
  }

  dispose() {
    this.reset();
    this.level = null;
  }
}
