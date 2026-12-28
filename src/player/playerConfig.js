/**
 * 玩家默认配置。
 * 后续若增加角色皮肤或可切换干员，只需扩展此配置或向 loadPlayer() 传入自定义 asset。
 */
export const DEFAULT_PLAYER_ASSET = Object.freeze({
  directory: "Model/Skadi/263_skadi_front/",
  atlas: "char_263_skadi.atlas",
  skeleton: "char_263_skadi.skel",
});

export const DEFAULT_PLAYER_SPAWN = Object.freeze({
  mapX: 0.405,
  mapY: 0.485,
  tileScale: 1.5,
  facing: 1,
});

/**
 * 玩家默认移动配置：
 * - speedTilesPerSecond：每秒移动的场景格子数（以地图高度对应的单格为基准）；
 * - bounds：角色脚底在归一化地图坐标中的活动范围，避免走出可见区域或顶到屏幕边缘。
 */
export const DEFAULT_PLAYER_MOVEMENT = Object.freeze({
  speedTilesPerSecond: 2.2,
  bounds: Object.freeze({
    minX: 0.07,
    maxX: 0.93,
    minY: 0.23,
    maxY: 0.85,
  }),
});
