import { Level } from "../Level.js";
import { CameraComponent } from "../components/CameraComponent.js";
import { HudComponent } from "../components/HudComponent.js";
import { MapComponent } from "../components/MapComponent.js";
import { PlayerComponent } from "../components/PlayerComponent.js";
import { AudioInterface } from "../interfaces/AudioInterface.js";
import { InputInterface } from "../interfaces/InputInterface.js";
import { RenderInterface } from "../interfaces/RenderInterface.js";
import { StorageInterface } from "../interfaces/StorageInterface.js";

/**
 * 0 号关卡 / 空测试关卡。
 * 这里只完成组件和接口的占位注册，不包含任何实际玩法逻辑。
 * 继承 Level 后，new Level0() 本身即完成关卡生成。
 */
export class Level0 extends Level {
  static id = "level-0";
  static title = "测试关卡";
  static description = "空关卡 · 关卡架构验证";
  static badge = "LEVEL 0";
  static order = 0;
  static empty = true;

  generate(_options = {}) {
    // 组件占位（当前都留空）。
    this.registerComponent("map", new MapComponent(this));
    this.registerComponent("player", new PlayerComponent(this));
    this.registerComponent("camera", new CameraComponent(this));
    this.registerComponent("hud", new HudComponent(this));

    // 接口占位（当前都留空）。
    this.registerInterface("input", new InputInterface(this));
    this.registerInterface("render", new RenderInterface(this));
    this.registerInterface("audio", new AudioInterface(this));
    this.registerInterface("storage", new StorageInterface(this));
  }
}
