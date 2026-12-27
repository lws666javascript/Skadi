export const FONTS = Object.freeze({
  display:
    '"Noto Serif SC", "STZhongsong", "STSong", "Songti SC", "SimSun", serif',
  ui: '"Noto Sans SC", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif',
});

export const COLORS = Object.freeze({
  ice: "#ecf8fb",
  frost: "#b8d9e5",
  cyan: "#82d8e8",
  cyanDeep: "#247d94",
  crimson: "#ef6076",
  ink: "#061720",
  inkDeep: "#020a10",
});

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function roundRectPath(ctx, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
