export const FONTS = Object.freeze({
  display:
    '"Noto Serif SC", "STZhongsong", "STSong", "Songti SC", "SimSun", serif',
  ui: '"Noto Sans SC", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif',
  mono: '"Cascadia Mono", "JetBrains Mono", "Consolas", "SFMono-Regular", monospace',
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

export function chamferRectPath(ctx, x, y, width, height, cut) {
  const k = Math.max(0, Math.min(cut, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + width - k, y);
  ctx.lineTo(x + width, y + k);
  ctx.lineTo(x + width, y + height - k);
  ctx.lineTo(x + width - k, y + height);
  ctx.lineTo(x + k, y + height);
  ctx.lineTo(x, y + height - k);
  ctx.lineTo(x, y + k);
  ctx.closePath();
}

export function measureSpacedText(ctx, text, spacing) {
  const glyphs = Array.from(text);
  const widths = glyphs.map((glyph) => ctx.measureText(glyph).width);
  const total =
    widths.reduce((sum, width) => sum + width, 0) +
    spacing * Math.max(0, glyphs.length - 1);
  return { glyphs, widths, total };
}

export function drawSpacedText(ctx, glyphs, widths, x, baseline, spacing, mode = "fill") {
  let cursor = x;
  for (let i = 0; i < glyphs.length; i += 1) {
    if (mode === "stroke") ctx.strokeText(glyphs[i], cursor, baseline);
    else ctx.fillText(glyphs[i], cursor, baseline);
    cursor += widths[i] + spacing;
  }
}

export function drawDiamond(ctx, cx, cy, radius, fill, glowColor = null, glowBlur = 12) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);
  if (glowColor) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = glowBlur;
  }
  ctx.fillStyle = fill;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctx.restore();
}

export function drawCornerBrackets(ctx, x, y, w, h, offset, arm, color, lineWidth = 1.4) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "square";
  ctx.lineJoin = "miter";

  const left = x - offset;
  const right = x + w + offset;
  const top = y - offset;
  const bottom = y + h + offset;

  ctx.beginPath();
  ctx.moveTo(left, top + arm);
  ctx.lineTo(left, top);
  ctx.lineTo(left + arm, top);

  ctx.moveTo(right - arm, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right, top + arm);

  ctx.moveTo(left, bottom - arm);
  ctx.lineTo(left, bottom);
  ctx.lineTo(left + arm, bottom);

  ctx.moveTo(right - arm, bottom);
  ctx.lineTo(right, bottom);
  ctx.lineTo(right, bottom - arm);
  ctx.stroke();
  ctx.restore();
}

/**
 * T1 战术光刃分隔线 + 绯红核心菱形。
 */
export function drawBladeDivider(
  ctx,
  cx,
  cy,
  halfWidth,
  diamondRadius = 3.2,
  gap = 8,
  lineWidth = 1.2,
) {
  ctx.save();
  const left = ctx.createLinearGradient(cx - halfWidth, 0, cx - gap, 0);
  left.addColorStop(0, "rgba(130, 216, 232, 0)");
  left.addColorStop(1, "rgba(210, 244, 255, 0.8)");
  ctx.strokeStyle = left;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(cx - halfWidth, cy);
  ctx.lineTo(cx - gap, cy);
  ctx.stroke();

  const right = ctx.createLinearGradient(cx + gap, 0, cx + halfWidth, 0);
  right.addColorStop(0, "rgba(210, 244, 255, 0.8)");
  right.addColorStop(1, "rgba(130, 216, 232, 0)");
  ctx.strokeStyle = right;
  ctx.beginPath();
  ctx.moveTo(cx + gap, cy);
  ctx.lineTo(cx + halfWidth, cy);
  ctx.stroke();

  drawDiamond(ctx, cx, cy, diamondRadius, COLORS.crimson, "rgba(239, 96, 118, 0.9)", 12);
  ctx.restore();
}

/**
 * T1 英文等宽战术眉标（两侧配绯红刻线）。
 */
export function drawEyebrowTag(
  ctx,
  text,
  cx,
  cy,
  {
    fontSize = 10.5,
    spacing = 2.4,
    color = "rgba(138, 224, 240, 0.82)",
    tickColor = "rgba(239, 96, 118, 0.76)",
    tickLength = 11,
    tickGap = 8,
    align = "center",
  } = {},
) {
  ctx.save();
  ctx.font = `600 ${fontSize}px ${FONTS.mono}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const measured = measureSpacedText(ctx, text, spacing);
  const startX = align === "left" ? cx : cx - measured.total / 2;

  ctx.fillStyle = color;
  drawSpacedText(ctx, measured.glyphs, measured.widths, startX, cy, spacing);

  if (tickLength > 0 && align === "center") {
    ctx.strokeStyle = tickColor;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(startX - tickGap - tickLength, cy);
    ctx.lineTo(startX - tickGap, cy);
    ctx.moveTo(startX + measured.total + tickGap, cy);
    ctx.lineTo(startX + measured.total + tickGap + tickLength, cy);
    ctx.stroke();
  }
  ctx.restore();
  return measured.total;
}

/**
 * T1 超大号空心英文水印底纹。
 */
export function drawHollowWatermark(
  ctx,
  text,
  cx,
  cy,
  {
    fontSize = 112,
    spacing = 24,
    color = "rgba(130, 216, 232, 0.085)",
    lineWidth = 1.1,
    font = null,
  } = {},
) {
  ctx.save();
  ctx.font = font ?? `700 ${fontSize}px ${FONTS.ui}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const measured = measureSpacedText(ctx, text, spacing);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  drawSpacedText(
    ctx,
    measured.glyphs,
    measured.widths,
    cx - measured.total / 2,
    cy,
    spacing,
    "stroke",
  );
  ctx.restore();
}

/**
 * T1 三层铭刻金属文字（深海硬底影 + 冰青微光描边 + 冷银切面金属渐变）。
 */
export function drawChiseledSpacedText(
  ctx,
  glyphs,
  widths,
  x,
  baseline,
  spacing,
  {
    fontSize = 48,
    rimColor = "rgba(130, 224, 246, 0.4)",
    shadowBlur = 14,
    shadowOffsetY = 5,
    bevelWidth = null,
    highlightStop = 0.49,
  } = {},
) {
  const strokeWidth = bevelWidth ?? clamp(fontSize * 0.08, 2.2, 4.4);
  const topY = baseline - fontSize * 0.88;
  const bottomY = baseline + fontSize * 0.12;

  const metal = ctx.createLinearGradient(0, topY, 0, bottomY);
  metal.addColorStop(0, "#ffffff");
  metal.addColorStop(0.42, "#eaf7fb");
  metal.addColorStop(highlightStop, "#9ecad9");
  metal.addColorStop(0.55, "#d8f2f9");
  metal.addColorStop(1, "#7ca5b6");

  // 1. 深海硬底影 + 暗色刻边。
  ctx.save();
  ctx.shadowColor = "rgba(2, 10, 18, 0.92)";
  ctx.shadowBlur = shadowBlur;
  ctx.shadowOffsetY = shadowOffsetY;
  ctx.strokeStyle = "rgba(6, 26, 38, 0.9)";
  ctx.lineWidth = strokeWidth;
  ctx.lineJoin = "round";
  drawSpacedText(ctx, glyphs, widths, x, baseline, spacing, "stroke");
  ctx.restore();

  // 2. 冰青锐利微光轮廓。
  ctx.save();
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = Math.max(0.9, fontSize * 0.025);
  ctx.lineJoin = "round";
  drawSpacedText(ctx, glyphs, widths, x, baseline, spacing, "stroke");
  ctx.restore();

  // 3. 冷银刀锋切面渐变填充。
  ctx.save();
  ctx.fillStyle = metal;
  drawSpacedText(ctx, glyphs, widths, x, baseline, spacing, "fill");
  ctx.restore();
}

export function drawTacticalHatch(ctx, x, y, w, h, { count = 4, step = 9, color = "rgba(130, 216, 232, 0.06)" } = {}) {
  ctx.save();
  ctx.fillStyle = color;
  const startX = x + w - Math.min(step * count + 18, w * 0.24);
  for (let i = 0; i < count; i += 1) {
    const sx = startX + i * step;
    ctx.beginPath();
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + 4, y + h);
    ctx.lineTo(sx + 16, y);
    ctx.lineTo(sx + 12, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
