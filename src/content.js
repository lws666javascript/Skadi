export const HOME_COPY = Object.freeze({
  title: "斯卡蒂——进化！",
  start: "开始游戏",
  levels: "选择关卡",
  settings: "设置",
});

/** 主页背景：由 dsh-imagegen（Qwen Image 3.0 Pro）生成的夜海暴雨图，位于 public/ 下。 */
export const HOME_BACKGROUND_FILE = "assets/home/ocean-rain.webp";

/**
 * 主页吉祥物使用 Model/Skadi/263_skadi 这套默认模型。
 * 路径相对站点入口，构建时由 Vite 插件把 Model/ 原样复制到 dist/。
 */
export const MASCOT_ASSET = Object.freeze({
  directory: "Model/Skadi/263_skadi/",
  atlas: "build_char_263_skadi.atlas",
  skeleton: "build_char_263_skadi.skel",
  fallbackAnimation: "Relax",
});
