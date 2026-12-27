/**
 * 关卡组件基类。
 * 以下生命周期方法全部留空，后续具体组件按需覆盖。
 */
export class LevelComponent {
  constructor(level, options = {}) {
    this.level = level;
    this.options = options;
    this.destroyed = false;
  }

  async loadResources(_loader, _context) {}

  enter(_context) {}

  exit(_level) {}

  update(_deltaSeconds, _frame) {}

  render(_ctx, _frame) {}

  destroy(_level) {
    this.destroyed = true;
  }
}
