/**
 * 输入接口占位。
 * 后续可在这里接入键盘、触屏或手柄；当前所有方法均留空。
 */
export class InputInterface {
  constructor(level) {
    this.level = level;
  }

  isDown(_action) {}

  wasPressed(_action) {}

  getAxis(_axis) {}

  dispose() {}
}
