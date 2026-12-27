import { Level } from "../Level.js";
import { CameraComponent } from "../components/CameraComponent.js";
import { HudComponent } from "../components/HudComponent.js";
import { MapComponent } from "../components/MapComponent.js";
import { PlayerComponent } from "../components/PlayerComponent.js";
import { AudioInterface } from "../interfaces/AudioInterface.js";
import { InputInterface } from "../interfaces/InputInterface.js";
import { RenderInterface } from "../interfaces/RenderInterface.js";
import { StorageInterface } from "../interfaces/StorageInterface.js";
import { loadImage, loadSpineActor } from "../spineActor.js";

const LEVEL_0_BACKGROUND_FILE = "assets/level/level-0-bg.jpg";
const SKADI_FRONT_ASSET = Object.freeze({
  directory: "Model/Skadi/263_skadi_front/",
  atlas: "char_263_skadi.atlas",
  skeleton: "char_263_skadi.skel",
});

/**
 * 0 号关卡 / 测试关卡。
 * - 背景：public/assets/level/level-0-bg.jpg（1280×720 战术地图）；
 * - 角色：Model/Skadi/263_skadi_front（约 1.5 个场景格子高，暂未接入移动/战斗逻辑）。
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

  async preload(_loader, { signal } = {}) {
    // 纯 Node 单元测试环境下无 DOM / Image，直接返回空资源以验证生命周期。
    if (typeof document === "undefined" || typeof Image === "undefined") {
      return Object.create(null);
    }

    const backgroundUrl = new URL(LEVEL_0_BACKGROUND_FILE, document.baseURI).href;
    const playerBaseUrl = new URL(SKADI_FRONT_ASSET.directory, document.baseURI).href;

    const [backgroundImage, playerActor] = await Promise.all([
      loadImage(backgroundUrl, signal),
      loadSpineActor({
        baseUrl: playerBaseUrl,
        atlasFile: SKADI_FRONT_ASSET.atlas,
        skeletonFile: SKADI_FRONT_ASSET.skeleton,
        signal,
      }),
    ]);

    return { backgroundImage, playerActor };
  }
}
