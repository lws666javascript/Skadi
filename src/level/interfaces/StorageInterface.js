/**
 * 关卡进度存储接口占位。
 * 后续可在这里接入检查点或关卡数据持久化；当前所有方法均留空。
 */
export class StorageInterface {
  constructor(level) {
    this.level = level;
  }

  read(_key) {}

  write(_key, _value) {}

  remove(_key) {}

  dispose() {}
}
