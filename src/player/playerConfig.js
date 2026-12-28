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
