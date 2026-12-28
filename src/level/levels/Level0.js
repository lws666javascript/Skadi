import { loadImage } from "../../player/spineActor.js";
import { Level } from "../Level.js";
import { CameraComponent } from "../components/CameraComponent.js";
import { HudComponent } from "../components/HudComponent.js";
import { MapComponent } from "../components/MapComponent.js";
import { PlayerComponent } from "../components/PlayerComponent.js";
import { AudioInterface } from "../interfaces/AudioInterface.js";
import { InputInterface } from "../interfaces/InputInterface.js";
import { RenderInterface } from "../interfaces/RenderInterface.js";
import { StorageInterface } from "../interfaces/StorageInterface.js";

const LEVEL_0_BACKGROUND_FILE = "assets/level/level-0-bg.jpg";

/**
 * 0 号关卡 / 测试关卡。
 * - 只负责声明自身地图资源与玩家出生点配置；
 * - 角色模型（263_skadi_front）由全局 Player 单例通过 PlayerComponent 复用加载。
 */
export class Level0 extends Level {
  static id = "level-0";
  static title = "测试关卡";
  static description = "基础场景 · 角色载入验证";
  static badge = "LEVEL 0";
  static order = 0;
  static empty = false;

  generate(_options = {}) {
    // 组件注册：map 与 player 依次绘制背景与角色；其余组件占位保留。
    this.registerComponent("map", new MapComponent(this, { tileHeightRatio: 0.142 }));
    this.registerComponent(
      "player",
      new PlayerComponent(this, {
        mapX: 0.405,
        mapY: 0.485,
        tileScale: 1.5,
      }),
    );
    this.registerComponent("camera", new CameraComponent(this));
    this.registerComponent("hud", new HudComponent(this));

    // 接口占位（当前都留空）。
    this.registerInterface("input", new InputInterface(this));
    this.registerInterface("render", new RenderInterface(this));
    this.registerInterface("audio", new AudioInterface(this));
    this.registerInterface("storage", new StorageInterface(this));
  }

  async preload(loader, { signal } = {}) {
    const playerComponent = this.getComponent("player");

    // 纯 Node 单元测试环境下无 DOM / Image，只驱动 Player 单例加载流程。
    if (typeof document === "undefined" || typeof Image === "undefined") {
      await playerComponent?.loadResources(loader, { signal });
      return Object.create(null);
    }

    const backgroundUrl = new URL(LEVEL_0_BACKGROUND_FILE, document.baseURI).href;
    const [backgroundImage] = await Promise.all([
      loadImage(backgroundUrl, signal),
      playerComponent?.loadResources(loader, { signal }),
    ]);

    return { backgroundImage };
  }
}
