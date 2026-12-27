/**
 * 关卡渲染接口占位。
 * 后续可在这里接入分图层绘制、后处理或渲染目标；当前所有方法均留空。
 */
export class RenderInterface {
  constructor(level) {
    this.level = level;
  }

  resize(_viewport) {}

  beginFrame(_ctx, _frame) {}

  endFrame(_ctx, _frame) {}

  dispose() {}
}
