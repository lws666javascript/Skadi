/**
 * 音频接口占位。
 * 后续可在这里接入背景音乐、音效与音量控制；当前所有方法均留空。
 */
export class AudioInterface {
  constructor(level) {
    this.level = level;
  }

  playMusic(_track, _options) {}

  stopMusic() {}

  playSfx(_name, _options) {}

  dispose() {}
}
