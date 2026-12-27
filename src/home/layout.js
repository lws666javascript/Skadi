import { clamp } from "../ui/theme.js";

/**
 * 吉祥物在主页中的基准绘制范围（Spine 坐标系，Y 轴向上）。
 * 水平方向按全部动作里最宽的 Sleep 留出余量；垂直方向以站立姿态为基准，
 * 其它动作由 Mascot 各自对齐脚底并平滑调整取景，不会缩成统一的小人。
 */
export const MASCOT_FRAME = Object.freeze({
  minX: -234,
  maxX: 196,
  minY: -12,
  maxY: 400,
});

export const MASCOT_FRAME_CENTER = Object.freeze({
  x: (MASCOT_FRAME.minX + MASCOT_FRAME.maxX) / 2,
  y: (MASCOT_FRAME.minY + MASCOT_FRAME.maxY) / 2,
});

export const MASCOT_FRAME_SIZE = Object.freeze({
  width: MASCOT_FRAME.maxX - MASCOT_FRAME.minX,
  height: MASCOT_FRAME.maxY - MASCOT_FRAME.minY,
});

/**
 * 主页只使用一组响应式布局指标。
 * 核心区域居中、设置区域固定在右上；其它模块可以读取同一份指标，
 * 继续添加按钮或前景内容时无需改动渲染循环。
 */
export function createHomeLayout(width, height) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const narrow = w < 720;
  const short = h < 560;
  const compact = narrow || short;

  const side = narrow ? 20 : short ? 28 : clamp(w * 0.035, 36, 56);

  // 右上角工具栏：组件按顺序垂直堆叠，设置按钮是第一个入口。
  const settingWidth = compact ? 98 : 112;
  const settingHeight = short ? 42 : compact ? 44 : 46;
  const utility = {
    right: w - side,
    top: short ? 14 : narrow ? 18 : clamp(h * 0.036, 28, 42),
    itemWidth: settingWidth,
    itemHeight: settingHeight,
    gap: 10,
  };

  let titleFont;
  if (short) titleFont = clamp(Math.min(w * 0.058, h * 0.105), 28, 46);
  else if (narrow) titleFont = clamp(w * 0.094, 32, 46);
  else titleFont = clamp(w * 0.052, 44, 76);

  const titleTop = short
    ? clamp(h * 0.045, 14, 28)
    : narrow
      ? 88
      : clamp(h * 0.075, 44, 88);

  const title = {
    cx: w / 2,
    top: titleTop,
    bottom: titleTop + titleFont * 1.12,
    fontSize: titleFont,
    spacing: titleFont * 0.06,
    ornamentY: titleTop + titleFont * 1.12 + (short ? 5 : 10),
    ornamentLength: short ? 34 : clamp(titleFont * 0.74, 36, 64),
  };

  // 居中核心操作。窄屏竖排，其余情况在空间允许时横排。
  const rowGap = short ? 10 : 12;
  const columnGap = 12;
  const menuBottom = narrow && !short ? 28 : short ? 16 : clamp(h * 0.044, 30, 48);
  const buttonHeight = short
    ? clamp(h * 0.115, 46, 54)
    : clamp(h * 0.07, 52, 64);

  const primaryWidth = short
    ? clamp(w * 0.22, 190, 238)
    : clamp(w * 0.2, 224, 284);
  const secondaryWidth = short
    ? clamp(w * 0.18, 160, 196)
    : clamp(w * 0.16, 184, 222);

  let direction = "row";
  if (narrow && !short) direction = "column";
  else if (narrow && primaryWidth + secondaryWidth + rowGap > w - side * 2) {
    direction = "column";
  }

  let menuItems;
  if (direction === "column") {
    const columnWidth = Math.min(w - side * 2, 336);
    const left = (w - columnWidth) / 2;
    const secondary = {
      x: left,
      y: h - menuBottom - buttonHeight,
      w: columnWidth,
      h: buttonHeight,
    };
    const primary = {
      x: left,
      y: secondary.y - columnGap - buttonHeight,
      w: columnWidth,
      h: buttonHeight,
    };
    menuItems = [primary, secondary];
  } else {
    const usageWidth = primaryWidth + rowGap + secondaryWidth;
    const left = (w - usageWidth) / 2;
    const top = h - menuBottom - buttonHeight;
    menuItems = [
      { x: left, y: top, w: primaryWidth, h: buttonHeight },
      { x: left + primaryWidth + rowGap, y: top, w: secondaryWidth, h: buttonHeight },
    ];
  }

  const menu = {
    direction,
    items: menuItems,
    top: Math.min(...menuItems.map((item) => item.y)),
    bottom: Math.max(...menuItems.map((item) => item.y + item.h)),
  };

  // 角色区域位于标题与主菜单之间。根据可用宽高做 contain 适配，保持原始比例。
  const titleBandBottom = title.ornamentY + 7;
  const mascotTop = short
    ? titleBandBottom + 2
    : title.bottom + (narrow ? 24 : 26);
  const mascotBottom = menu.top - (short ? 8 : narrow ? 18 : 24);
  const availableHeight = Math.max(120, mascotBottom - mascotTop);
  const availableWidth = narrow ? w - 16 : short ? w * 0.5 : w * 0.56;
  const scale = Math.min(
    availableWidth / MASCOT_FRAME_SIZE.width,
    availableHeight / MASCOT_FRAME_SIZE.height,
  );
  const centerX = w / 2;
  const centerY = (mascotTop + mascotBottom) / 2;

  const mascot = {
    cx: centerX,
    cy: centerY,
    scale,
    width: MASCOT_FRAME_SIZE.width * scale,
    height: MASCOT_FRAME_SIZE.height * scale,
    region: {
      x: centerX - availableWidth / 2,
      y: mascotTop,
      w: availableWidth,
      h: availableHeight,
    },
    floorY: centerY + (MASCOT_FRAME_CENTER.y - MASCOT_FRAME.minY) * scale,
  };

  const halo = {
    cx: centerX,
    cy: centerY - scale * 10,
    radius: Math.max(
      40,
      Math.min(scale * 208, availableWidth * 0.44, availableHeight * 0.44),
    ),
  };

  return {
    width: w,
    height: h,
    compact,
    narrow,
    short,
    title,
    menu,
    utility,
    mascot,
    halo,
  };
}
