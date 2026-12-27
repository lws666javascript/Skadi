import { HOME_COPY } from "../content.js";
import {
  chamferRectPath,
  clamp,
  COLORS,
  drawBladeDivider,
  drawChiseledSpacedText,
  drawCornerBrackets,
  drawDiamond,
  drawEyebrowTag,
  drawHollowWatermark,
  drawSpacedText,
  drawTacticalHatch,
  FONTS,
  measureSpacedText,
  roundRectPath,
} from "./theme.js";

const TAU = Math.PI * 2;

function drawSparkIcon(ctx, cx, cy, size, color) {
  const radius = size * 0.56;
  const pinch = radius * 0.24;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - radius);
  ctx.quadraticCurveTo(cx + pinch, cy - pinch, cx + radius, cy);
  ctx.quadraticCurveTo(cx + pinch, cy + pinch, cx, cy + radius);
  ctx.quadraticCurveTo(cx - pinch, cy + pinch, cx - radius, cy);
  ctx.quadraticCurveTo(cx - pinch, cy - pinch, cx, cy - radius);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawLevelsIcon(ctx, cx, cy, size, color) {
  const tile = size * 0.36;
  const gap = size * 0.13;
  const startX = cx - tile - gap / 2;
  const startY = cy - tile - gap / 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.35, size * 0.095);
  ctx.lineJoin = "round";
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      roundRectPath(
        ctx,
        startX + col * (tile + gap),
        startY + row * (tile + gap),
        tile,
        tile,
        tile * 0.24,
      );
      ctx.stroke();
    }
  }
  ctx.restore();
}

function traceGear(ctx, cx, cy, outerRadius, teeth) {
  const innerRadius = outerRadius * 0.76;
  const step = TAU / teeth;
  const toothHalf = step * 0.135;
  const valleyHalf = step * 0.26;

  ctx.beginPath();
  for (let i = 0; i < teeth; i += 1) {
    const angle = i * step - Math.PI / 2;
    const valleyStart = angle - valleyHalf;
    const toothStart = angle - toothHalf;
    const toothEnd = angle + toothHalf;
    const valleyEnd = angle + valleyHalf;

    if (i === 0) {
      ctx.moveTo(cx + Math.cos(valleyStart) * innerRadius, cy + Math.sin(valleyStart) * innerRadius);
    } else {
      ctx.arc(cx, cy, innerRadius, angle - step - valleyHalf, valleyStart, false);
    }

    ctx.lineTo(cx + Math.cos(toothStart) * outerRadius, cy + Math.sin(toothStart) * outerRadius);
    ctx.lineTo(cx + Math.cos(toothEnd) * outerRadius, cy + Math.sin(toothEnd) * outerRadius);
    ctx.lineTo(cx + Math.cos(valleyEnd) * innerRadius, cy + Math.sin(valleyEnd) * innerRadius);
  }
  ctx.closePath();
}

function drawGearIcon(ctx, cx, cy, size, color, rotation = 0) {
  const radius = size * 0.51;
  ctx.save();
  ctx.translate(cx, cy);
  if (rotation) ctx.rotate(rotation);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.45, size * 0.115);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  traceGear(ctx, 0, 0, radius, 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.34, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

function drawBackIcon(ctx, cx, cy, size, color) {
  const halfWidth = size * 0.36;
  const halfHeight = size * 0.24;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, size * 0.115);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(cx + halfWidth, cy);
  ctx.lineTo(cx - halfWidth, cy);
  ctx.moveTo(cx - halfWidth + halfHeight, cy - halfHeight);
  ctx.lineTo(cx - halfWidth, cy);
  ctx.lineTo(cx - halfWidth + halfHeight, cy + halfHeight);
  ctx.stroke();
  ctx.restore();
}

function drawIconLabel(ctx, options) {
  const {
    rect,
    label,
    fontSize,
    fontWeight,
    letterSpacing,
    color,
    icon,
    iconColor,
    iconSize,
    iconRotation = 0,
    gap,
    yShift = 0,
    shadowColor = null,
    shadowBlur = 0,
    shadowOffsetY = 0,
  } = options;

  const spacing = fontSize * letterSpacing;
  ctx.font = `${fontWeight} ${fontSize}px ${FONTS.ui}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const { glyphs, widths, total } = measureSpacedText(ctx, label, spacing);

  const groupWidth = iconSize + gap + total;
  const startX = rect.x + (rect.w - groupWidth) / 2;
  const centerY = rect.y + rect.h / 2 + yShift;
  const iconCenterX = startX + iconSize / 2;

  drawIcon(ctx, icon, iconCenterX, centerY, iconSize, iconColor, iconRotation);

  ctx.save();
  if (shadowColor) {
    ctx.shadowColor = shadowColor;
    ctx.shadowBlur = shadowBlur;
    ctx.shadowOffsetY = shadowOffsetY;
  }
  ctx.fillStyle = color;
  drawSpacedText(
    ctx,
    glyphs,
    widths,
    startX + iconSize + gap,
    centerY + fontSize * 0.355,
    spacing,
  );
  ctx.restore();
}

function drawIcon(ctx, icon, cx, cy, size, color, rotation = 0) {
  if (icon === "spark") drawSparkIcon(ctx, cx, cy, size, color);
  else if (icon === "levels") drawLevelsIcon(ctx, cx, cy, size, color);
  else if (icon === "settings") drawGearIcon(ctx, cx, cy, size, color, rotation);
  else if (icon === "back") drawBackIcon(ctx, cx, cy, size, color);
}

function drawFocusRing(ctx, rect, cut) {
  ctx.save();
  ctx.shadowColor = "rgba(133, 226, 244, 0.86)";
  ctx.shadowBlur = 14;
  ctx.strokeStyle = "rgba(231, 250, 253, 0.94)";
  ctx.lineWidth = 1.5;
  chamferRectPath(ctx, rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8, cut + 3);
  ctx.stroke();
  ctx.restore();
}

/**
 * 主页标题完全绘制在 Canvas 上（T1 · 渊海铭刻）。
 * 只有画布外的隐藏语义节点使用 DOM，避免标题在不同缩放下与画布坐标错位。
 */
export class TitleWidget {
  metrics = null;

  layout(metrics) {
    this.metrics = metrics.title;
  }

  hitTest() {
    return null;
  }

  draw(ctx) {
    const metrics = this.metrics;
    if (!metrics) return;

    const { cx, top, ornamentY, maxWidth, compact, short } = metrics;
    let fontSize = metrics.fontSize;
    const centerY = top + fontSize * 0.54;

    ctx.save();
    // 1. 超大号空心英文水印底纹（宽屏与常规竖屏展示）。
    if (!short) {
      const wmSize = clamp(fontSize * 2.25, 68, 152);
      drawHollowWatermark(ctx, "SKADI", cx, centerY - fontSize * 0.04, {
        fontSize: wmSize,
        spacing: wmSize * 0.22,
        color: "rgba(130, 216, 232, 0.085)",
        lineWidth: 1.15,
      });
    }

    // 2. 顶部等宽英文战术眉标（极矮横屏自动隐藏避免贴顶）。
    if (top >= 32) {
      const eyebrowSize = compact ? 9.5 : 11;
      const eyebrowY = Math.max(12, top - (compact ? 11 : 14));
      drawEyebrowTag(ctx, "ABYSSAL HUNTERS // 263", cx, eyebrowY, {
        fontSize: eyebrowSize,
        spacing: compact ? 1.5 : 2.6,
        color: "rgba(138, 224, 240, 0.82)",
        tickColor: "rgba(239, 96, 118, 0.78)",
        tickLength: compact ? 9 : 13,
        tickGap: compact ? 6 : 8,
      });
    }

    // 3. 分段标题：斯卡蒂  [战术光刃+绯红菱形]  进化！
    const splitMatch = HOME_COPY.title.split("——");
    if (splitMatch.length === 2) {
      const leftText = splitMatch[0];
      const rightFull = splitMatch[1];
      const hasBang = rightFull.endsWith("！");
      const rightText = hasBang ? rightFull.slice(0, -1) : rightFull;
      const bangText = hasBang ? "！" : "";

      const measureSplit = (size) => {
        ctx.font = `700 ${size}px ${FONTS.display}`;
        const sp = size * 0.095;
        const leftM = measureSpacedText(ctx, leftText, sp);
        const rightM = measureSpacedText(ctx, rightText, sp);
        const bangW = bangText ? ctx.measureText(bangText).width : 0;
        const midW = clamp(size * 1.15, 30, 74);
        return { sp, leftM, rightM, bangW, midW, total: leftM.total + midW + rightM.total + bangW };
      };

      let layout = measureSplit(fontSize);
      const safeWidth = maxWidth ?? 1200;
      if (layout.total > safeWidth && layout.total > 0) {
        fontSize = Math.max(24, fontSize * (safeWidth / layout.total));
        layout = measureSplit(fontSize);
      }

      const { sp, leftM, rightM, midW, total } = layout;
      const startX = cx - total / 2;
      const rightX = startX + leftM.total + midW;
      const bangX = rightX + rightM.total;
      const baseline = top + fontSize * 0.94;

      ctx.font = `700 ${fontSize}px ${FONTS.display}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";

      drawChiseledSpacedText(ctx, leftM.glyphs, leftM.widths, startX, baseline, sp, {
        fontSize,
        shadowBlur: clamp(fontSize * 0.3, 10, 18),
        shadowOffsetY: clamp(fontSize * 0.09, 3, 6),
      });
      drawChiseledSpacedText(ctx, rightM.glyphs, rightM.widths, rightX, baseline, sp, {
        fontSize,
        shadowBlur: clamp(fontSize * 0.3, 10, 18),
        shadowOffsetY: clamp(fontSize * 0.09, 3, 6),
      });

      // 绯红能量感叹号。
      if (bangText) {
        ctx.save();
        ctx.shadowColor = "rgba(2, 10, 18, 0.92)";
        ctx.shadowBlur = clamp(fontSize * 0.28, 10, 16);
        ctx.shadowOffsetY = clamp(fontSize * 0.09, 3, 6);
        ctx.strokeStyle = "rgba(6, 26, 38, 0.92)";
        ctx.lineWidth = clamp(fontSize * 0.08, 2.2, 4.4);
        ctx.lineJoin = "round";
        ctx.strokeText(bangText, bangX, baseline);
        ctx.restore();

        ctx.save();
        ctx.shadowColor = "rgba(239, 96, 118, 0.85)";
        ctx.shadowBlur = clamp(fontSize * 0.34, 12, 20);
        const bangGrad = ctx.createLinearGradient(0, baseline - fontSize * 0.86, 0, baseline + fontSize * 0.1);
        bangGrad.addColorStop(0, "#ff99aa");
        bangGrad.addColorStop(0.55, COLORS.crimson);
        bangGrad.addColorStop(1, "#a62e46");
        ctx.fillStyle = bangGrad;
        ctx.fillText(bangText, bangX, baseline);
        ctx.restore();
      }

      // 替代生硬「——」的战术光刃分隔符 + 绯红核心菱形。
      const midX = startX + leftM.total + midW / 2;
      const midY = baseline - fontSize * 0.34;
      const bladeHalf = midW * 0.39;
      const bladeGap = Math.max(5.5, fontSize * 0.14);
      ctx.save();
      ctx.strokeStyle = "rgba(210, 244, 255, 0.86)";
      ctx.lineWidth = Math.max(1.2, fontSize * 0.03);
      ctx.beginPath();
      ctx.moveTo(midX - bladeHalf, midY);
      ctx.lineTo(midX - bladeGap, midY);
      ctx.moveTo(midX + bladeGap, midY);
      ctx.lineTo(midX + bladeHalf, midY);
      ctx.stroke();
      drawDiamond(ctx, midX, midY, clamp(fontSize * 0.088, 3.2, 5.2), COLORS.crimson, "rgba(239, 96, 118, 0.92)", 14);
      ctx.restore();

      // 底部收束细线。
      drawBladeDivider(ctx, cx, ornamentY + 0.5, Math.min(total * 0.34, safeWidth * 0.42), compact ? 2.4 : 3, 7, 1);
    } else {
      ctx.font = `700 ${fontSize}px ${FONTS.display}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      const sp = metrics.spacing ?? fontSize * 0.08;
      const { glyphs, widths, total } = measureSpacedText(ctx, HOME_COPY.title, sp);
      drawChiseledSpacedText(ctx, glyphs, widths, cx - total / 2, top + fontSize * 0.94, sp, { fontSize });
      drawBladeDivider(ctx, cx, ornamentY + 0.5, metrics.ornamentLength + 18, 2.8);
    }

    ctx.restore();
  }
}

export class ActionButton {
  constructor({ id, label, icon, variant = "secondary", eyebrow = "", meta = "" }) {
    this.id = id;
    this.label = label;
    this.icon = icon;
    this.variant = variant;
    this.eyebrow = eyebrow;
    this.meta = meta;
    this.rect = null;
  }

  setRect(rect) {
    this.rect = rect;
  }

  hitTest(x, y) {
    const rect = this.rect;
    if (!rect) return null;
    if (x < rect.x || y < rect.y || x > rect.x + rect.w || y > rect.y + rect.h) {
      return null;
    }
    return { id: this.id };
  }

  draw(ctx, now, state) {
    const rect = this.rect;
    if (!rect) return;

    const hovered = state.hoveredId === this.id;
    const pressed = state.pressedId === this.id;
    const focused = state.focusedId === this.id;
    const hoverT = state.hoverAmount ? state.hoverAmount(this.id) : hovered ? 1 : 0;
    const reducedMotion = Boolean(state.reducedMotion);
    const offsetY = pressed ? 1.4 : -hoverT * 1.4;
    const cut =
      this.variant === "menu"
        ? 6
        : this.variant === "utility"
          ? clamp(rect.h * 0.19, 7, 9)
          : clamp(rect.h * 0.22, 10, 14);

    ctx.save();
    if (this.variant === "primary") {
      this.#drawPrimary(ctx, rect, offsetY, hoverT, pressed, now, reducedMotion);
    } else if (this.variant === "utility") {
      this.#drawUtility(ctx, rect, offsetY * 0.65, hoverT, pressed, reducedMotion);
    } else if (this.variant === "menu") {
      this.#drawMenuRow(ctx, rect, offsetY * 0.5, hoverT, pressed);
    } else {
      this.#drawSecondary(ctx, rect, offsetY, hoverT, pressed);
    }
    ctx.restore();

    if (focused) {
      drawFocusRing(ctx, { ...rect, y: rect.y + offsetY * (this.variant === "utility" ? 0.65 : this.variant === "menu" ? 0.5 : 1) }, cut);
    }
  }

  #drawPrimary(ctx, rect, offsetY, hoverT, pressed, now, reducedMotion) {
    const { x, w, h } = rect;
    const y = rect.y + offsetY;
    const cut = clamp(h * 0.22, 10, 14);

    const fill = ctx.createLinearGradient(x, y, x + w, y + h);
    if (pressed) {
      fill.addColorStop(0, "rgba(18, 52, 72, 0.96)");
      fill.addColorStop(0.55, "rgba(9, 32, 47, 0.97)");
      fill.addColorStop(1, "rgba(4, 17, 27, 0.98)");
    } else {
      fill.addColorStop(
        0,
        `rgba(${Math.round(10 + hoverT * 14)}, ${Math.round(38 + hoverT * 24)}, ${Math.round(56 + hoverT * 28)}, 0.94)`,
      );
      fill.addColorStop(
        0.55,
        `rgba(${Math.round(6 + hoverT * 10)}, ${Math.round(26 + hoverT * 18)}, ${Math.round(40 + hoverT * 22)}, 0.95)`,
      );
      fill.addColorStop(1, "rgba(3, 14, 24, 0.97)");
    }

    ctx.save();
    ctx.shadowColor =
      hoverT > 0.05
        ? `rgba(110, 222, 244, ${(0.28 + hoverT * 0.26).toFixed(3)})`
        : "rgba(0, 0, 0, 0.56)";
    ctx.shadowBlur = pressed ? 12 : 18 + hoverT * 16;
    ctx.shadowOffsetY = pressed ? 2 : 8;
    chamferRectPath(ctx, x, y, w, h, cut);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();

    // 战术斜纹装饰与扫光动效。
    ctx.save();
    chamferRectPath(ctx, x, y, w, h, cut);
    ctx.clip();

    drawTacticalHatch(ctx, x, y, w, h);

    if (!reducedMotion && !pressed) {
      const sweepSpan = w + 180;
      const sweepX = x - 90 + ((now * 0.42) % 1.45) * sweepSpan;
      const sheen = ctx.createLinearGradient(sweepX - 44, 0, sweepX + 44, 0);
      sheen.addColorStop(0, "rgba(255, 255, 255, 0)");
      sheen.addColorStop(0.5, `rgba(195, 244, 255, ${(0.06 + hoverT * 0.14).toFixed(3)})`);
      sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = sheen;
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();

    // 双色斜切外边框（冰白 → 海青 → 绯红）。
    const border = ctx.createLinearGradient(x, y, x + w, y + h);
    border.addColorStop(0, `rgba(220, 248, 255, ${(0.52 + hoverT * 0.42).toFixed(3)})`);
    border.addColorStop(0.5, `rgba(116, 206, 228, ${(0.3 + hoverT * 0.35).toFixed(3)})`);
    border.addColorStop(1, `rgba(239, 96, 118, ${(0.42 + hoverT * 0.42).toFixed(3)})`);
    chamferRectPath(ctx, x + 0.6, y + 0.6, w - 1.2, h - 1.2, Math.max(0, cut - 0.6));
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // 内层细线画框。
    chamferRectPath(ctx, x + 4, y + 4, w - 8, h - 8, Math.max(0, cut - 3.5));
    ctx.strokeStyle = `rgba(155, 222, 238, ${(0.14 + hoverT * 0.2).toFixed(3)})`;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 外扩 L 形角标括号。
    drawCornerBrackets(
      ctx,
      x,
      y,
      w,
      h,
      4 + hoverT * 2.5,
      clamp(h * 0.17, 8, 11),
      `rgba(218, 248, 255, ${(0.42 + hoverT * 0.5).toFixed(3)})`,
      1.4,
    );

    // 左侧绯红强调条，呼应斯卡蒂的瞳色与标题菱形。
    ctx.save();
    ctx.fillStyle = COLORS.crimson;
    ctx.shadowColor = "rgba(239, 96, 118, 0.85)";
    ctx.shadowBlur = 10 + hoverT * 6;
    const barHeight = Math.max(18, h - 28);
    ctx.fillRect(x + 11, y + (h - barHeight) / 2, 3, barHeight);
    ctx.restore();

    if (this.eyebrow) {
      const eyebrowSize = clamp(h * 0.145, 8.5, 9.5);
      const eyebrowSpacing = eyebrowSize * 0.13;
      ctx.font = `600 ${eyebrowSize}px ${FONTS.mono}`;
      ctx.fillStyle = `rgba(130, 216, 232, ${(0.72 + hoverT * 0.22).toFixed(3)})`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const eyebrowMeasured = measureSpacedText(ctx, this.eyebrow, eyebrowSpacing);
      drawSpacedText(
        ctx,
        eyebrowMeasured.glyphs,
        eyebrowMeasured.widths,
        x + 24,
        y + Math.max(6, h * 0.12),
        eyebrowSpacing,
      );
    }

    const fontSize = clamp(h * 0.315, 15.5, 19.5);
    const spacing = fontSize * 0.2;
    ctx.font = `700 ${fontSize}px ${FONTS.ui}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const { glyphs, widths, total } = measureSpacedText(ctx, this.label, spacing);
    const textX = x + (w - total) / 2 - 4;
    const textBaseline = y + h / 2 + fontSize * (this.eyebrow ? 0.48 : 0.355);
    const metal = ctx.createLinearGradient(0, textBaseline - fontSize * 0.9, 0, textBaseline + fontSize * 0.12);
    metal.addColorStop(0, "#ffffff");
    metal.addColorStop(0.55, hoverT > 0.3 ? "#eefaff" : "#dff6fc");
    metal.addColorStop(1, hoverT > 0.3 ? "#a6dae8" : "#8cc9da");
    ctx.save();
    ctx.shadowColor = "rgba(1, 12, 20, 0.92)";
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 1.6;
    ctx.fillStyle = metal;
    drawSpacedText(ctx, glyphs, widths, textX, textBaseline, spacing);
    ctx.restore();
  }

  #drawSecondary(ctx, rect, offsetY, hoverT, pressed) {
    const { x, w, h } = rect;
    const y = rect.y + offsetY;
    const cut = clamp(h * 0.22, 9, 12);

    const fill = ctx.createLinearGradient(x, y, x + w, y + h);
    if (pressed) {
      fill.addColorStop(0, "rgba(15, 46, 61, 0.94)");
      fill.addColorStop(1, "rgba(4, 21, 32, 0.96)");
    } else {
      fill.addColorStop(
        0,
        `rgba(${Math.round(10 + hoverT * 14)}, ${Math.round(35 + hoverT * 24)}, ${Math.round(50 + hoverT * 26)}, 0.86)`,
      );
      fill.addColorStop(1, "rgba(3, 16, 26, 0.92)");
    }

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.38)";
    ctx.shadowBlur = pressed ? 10 : 16 + hoverT * 10;
    ctx.shadowOffsetY = pressed ? 2 : 6;
    chamferRectPath(ctx, x, y, w, h, cut);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();

    const border = ctx.createLinearGradient(x, y, x + w, y + h);
    border.addColorStop(0, `rgba(216, 244, 252, ${(0.38 + hoverT * 0.36).toFixed(3)})`);
    border.addColorStop(1, `rgba(112, 194, 216, ${(0.22 + hoverT * 0.28).toFixed(3)})`);
    chamferRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, Math.max(0, cut - 0.5));
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();

    drawIconLabel(ctx, {
      rect: { ...rect, y },
      label: this.label,
      fontSize: clamp(h * 0.3, 15, 18),
      fontWeight: 550,
      letterSpacing: 0.085,
      color: hoverT > 0.3 ? "#f6fdff" : "#e6f5fa",
      icon: this.icon ?? "levels",
      iconColor: hoverT > 0.3 ? "#c0edf5" : "#9cdce9",
      iconSize: clamp(h * 0.27, 14, 17),
      gap: clamp(h * 0.15, 8, 11),
    });
  }

  #drawUtility(ctx, rect, offsetY, hoverT, pressed, reducedMotion) {
    const { x, w, h } = rect;
    const y = rect.y + offsetY;
    const cut = clamp(h * 0.19, 7, 9);

    const fill = ctx.createLinearGradient(x, y, x + w, y + h);
    if (pressed) {
      fill.addColorStop(0, "rgba(17, 47, 62, 0.94)");
      fill.addColorStop(1, "rgba(4, 20, 30, 0.96)");
    } else {
      fill.addColorStop(
        0,
        `rgba(${Math.round(10 + hoverT * 14)}, ${Math.round(32 + hoverT * 22)}, ${Math.round(48 + hoverT * 26)}, 0.88)`,
      );
      fill.addColorStop(1, "rgba(4, 16, 26, 0.94)");
    }

    ctx.save();
    ctx.shadowColor =
      hoverT > 0.05
        ? `rgba(110, 214, 236, ${(0.26 * hoverT).toFixed(3)})`
        : "rgba(0, 0, 0, 0.42)";
    ctx.shadowBlur = pressed ? 8 : 14;
    ctx.shadowOffsetY = pressed ? 2 : 4;
    chamferRectPath(ctx, x, y, w, h, cut);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();

    chamferRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, Math.max(0, cut - 0.5));
    ctx.strokeStyle = `rgba(162, 224, 240, ${(0.34 + hoverT * 0.42).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.stroke();

    // 左侧绯红微光标记条。
    ctx.save();
    ctx.fillStyle = `rgba(239, 96, 118, ${(0.65 + hoverT * 0.35).toFixed(3)})`;
    if (hoverT > 0.2) {
      ctx.shadowColor = "rgba(239, 96, 118, 0.6)";
      ctx.shadowBlur = 6 * hoverT;
    }
    ctx.fillRect(x + 1, y + cut + 2, 2.5, Math.max(6, h - cut * 2 - 4));
    ctx.restore();

    const fontSize = clamp(h * 0.33, 13.5, 15.5);
    const gearRotation = this.icon === "settings" && !reducedMotion ? hoverT * 0.9 : 0;
    const textFill = ctx.createLinearGradient(0, y + h * 0.25, 0, y + h * 0.78);
    textFill.addColorStop(0, "#ffffff");
    textFill.addColorStop(0.65, hoverT > 0.3 ? "#eefaff" : "#d8eef5");
    textFill.addColorStop(1, hoverT > 0.3 ? "#b5e4f0" : "#9ac8d8");
    drawIconLabel(ctx, {
      rect: { x: x + 2, y, w: w - 2, h },
      label: this.label,
      fontSize,
      fontWeight: 550,
      letterSpacing: 0.08,
      color: textFill,
      icon: this.icon ?? "settings",
      iconColor: hoverT > 0.3 ? "#ecfbff" : "#a8dce9",
      iconSize: fontSize * 1.18,
      iconRotation: gearRotation,
      gap: 7,
      shadowColor: "rgba(1, 10, 18, 0.85)",
      shadowBlur: 4,
      shadowOffsetY: 1.2,
    });
  }

  #drawMenuRow(ctx, rect, offsetY, hoverT, pressed) {
    const { x, w, h } = rect;
    const y = rect.y + offsetY;
    const centerY = y + h / 2;

    if (hoverT > 0.01 || pressed) {
      chamferRectPath(ctx, x, y, w, h, 6);
      ctx.fillStyle = pressed
        ? "rgba(102, 204, 228, 0.24)"
        : `rgba(102, 204, 228, ${(0.15 * hoverT).toFixed(3)})`;
      ctx.fill();

      ctx.save();
      ctx.fillStyle = COLORS.crimson;
      ctx.globalAlpha = pressed ? 1 : hoverT;
      ctx.fillRect(x + 4, y + 10, 2.5, Math.max(12, h - 20));
      ctx.restore();
    }

    let cursorX = x + 15;
    if (this.meta) {
      const metaSize = clamp(h * 0.22, 10, 11);
      ctx.font = `600 ${metaSize}px ${FONTS.mono}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = hoverT > 0.3 ? "#ef8094" : "rgba(130, 216, 232, 0.8)";
      ctx.fillText(this.meta, cursorX, centerY + 0.5);

      const dividerX = cursorX + 21;
      ctx.strokeStyle = "rgba(130, 216, 232, 0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(dividerX, y + 11);
      ctx.lineTo(dividerX, y + h - 11);
      ctx.stroke();
      cursorX = dividerX + 16;
    }

    const iconSize = clamp(h * 0.3, 14, 16);
    const fontSize = clamp(h * 0.32, 14, 16);
    drawIcon(
      ctx,
      this.icon ?? "levels",
      cursorX,
      centerY,
      iconSize,
      hoverT > 0.3 ? "#d8f8ff" : "#9edeea",
    );

    const spacing = fontSize * 0.1;
    ctx.font = `600 ${fontSize}px ${FONTS.ui}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.save();
    ctx.shadowColor = "rgba(1, 10, 18, 0.85)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = hoverT > 0.3 ? "#ffffff" : "#e8f6fa";
    const { glyphs, widths } = measureSpacedText(ctx, this.label, spacing);
    drawSpacedText(
      ctx,
      glyphs,
      widths,
      cursorX + iconSize / 2 + 10,
      centerY + fontSize * 0.355,
      spacing,
    );
    ctx.restore();

    const arrowX = x + w - 18 + hoverT * 2.5;
    ctx.strokeStyle = hoverT > 0.3 ? "#ffffff" : "rgba(165, 222, 236, 0.72)";
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(arrowX - 7, centerY);
    ctx.lineTo(arrowX, centerY);
    ctx.moveTo(arrowX - 3.5, centerY - 3.5);
    ctx.lineTo(arrowX, centerY);
    ctx.lineTo(arrowX - 3.5, centerY + 3.5);
    ctx.stroke();
  }
}

export class ButtonGroup {
  constructor({ id, children }) {
    this.id = id;
    this.children = children;
  }

  layout(metrics) {
    metrics.menu.items.forEach((rect, index) => {
      this.children[index]?.setRect(rect);
    });
  }

  hitTest(x, y) {
    for (let i = this.children.length - 1; i >= 0; i -= 1) {
      const hit = this.children[i].hitTest?.(x, y);
      if (hit) return hit;
    }
    return null;
  }

  draw(ctx, now, state) {
    for (const child of this.children) {
      child.draw(ctx, now, state);
    }
  }
}

/**
 * 右上角工具栏。以后新增帮助、音效等入口时直接往 children 里加按钮，
 * 会按顺序自动向下排布，不需要改动主菜单或画布渲染循环。
 */
export class UtilityStack {
  constructor({ id, children }) {
    this.id = id;
    this.children = children;
  }

  layout(metrics) {
    const { right, top, itemWidth, itemHeight, gap } = metrics.utility;
    let y = top;
    for (const child of this.children) {
      child.setRect({
        x: right - itemWidth,
        y,
        w: itemWidth,
        h: itemHeight,
      });
      y += itemHeight + gap;
    }
  }

  hitTest(x, y) {
    for (let i = this.children.length - 1; i >= 0; i -= 1) {
      const hit = this.children[i].hitTest?.(x, y);
      if (hit) return hit;
    }
    return null;
  }

  draw(ctx, now, state) {
    for (const child of this.children) {
      child.draw(ctx, now, state);
    }
  }
}
