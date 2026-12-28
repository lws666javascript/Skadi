import { DEFAULT_PLAYER_SPAWN } from "../playerConfig.js";
import { PlayerModule } from "./PlayerModule.js";

/**
 * 空间变换模块：维护角色在地图上的归一化位置、朝向与格子缩放比例，
 * 并负责通过当前关卡的 MapComponent 将其换算为屏幕坐标。
 */
export class PlayerTransformModule extends PlayerModule {
  constructor(player = null, options = {}) {
    super(player, options);
    this.mapX = options.mapX ?? DEFAULT_PLAYER_SPAWN.mapX;
    this.mapY = options.mapY ?? DEFAULT_PLAYER_SPAWN.mapY;
    this.tileScale = options.tileScale ?? DEFAULT_PLAYER_SPAWN.tileScale;
    this.facing = options.facing ?? DEFAULT_PLAYER_SPAWN.facing;
  }

  onAttach(_level, spawnConfig = {}) {
    this.setSpawn(spawnConfig);
  }

  setSpawn(config = {}) {
    if (Number.isFinite(config.mapX)) this.mapX = config.mapX;
    if (Number.isFinite(config.mapY)) this.mapY = config.mapY;
    if (Number.isFinite(config.tileScale)) this.tileScale = config.tileScale;
    if (config.facing === -1 || config.facing === 1) this.facing = config.facing;
  }

  setPosition(mapX, mapY) {
    if (Number.isFinite(mapX)) this.mapX = mapX;
    if (Number.isFinite(mapY)) this.mapY = mapY;
  }

  setFacing(facing) {
    if (facing < 0) this.facing = -1;
    else if (facing > 0) this.facing = 1;
  }

  /**
   * 依据当前绑定关卡的地图组件计算屏幕像素位置与单格基准高度。
   */
  toScreen(viewportWidth, viewportHeight) {
    const map = this.player?.level?.getComponent?.("map");
    if (map?.mapToScreen) {
      return map.mapToScreen(this.mapX, this.mapY, viewportWidth, viewportHeight);
    }
    return {
      x: viewportWidth * this.mapX,
      y: viewportHeight * this.mapY,
      tileSize: viewportHeight * 0.142,
    };
  }
}
