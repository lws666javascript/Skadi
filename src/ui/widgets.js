import { HOME_COPY } from "../content.js";
import { clamp, COLORS, FONTS, roundRectPath } from "./theme.js";

const TAU = Math.PI * 2;

function measureSpacedText(ctx, text, spacing) {
  const glyphs = Array.from(text);
  const widths = glyphs.map((glyph) => ctx.measureText(glyph).width);
  const total = widths.reduce((sum, width) => sum + width, 0) + spacing * Math.max(0, glyphs.length - 1);
  return { glyphs, widths, total };
}

function drawSpacedText(ctx, glyphs, widths, x, baseline, spacing) {
  let cursor = x;
  for (let i = 0; i < glyphs.length; i += 1) {
    ctx.fillText(glyphs[i], cursor, baseline);
    cursor += widths[i] + spacing;
  }
}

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

function drawGearIcon(ctx, cx, cy, size, color) {
  const radius = size * 0.51;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.45, size * 0.115);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  traceGear(ctx, cx, cy, radius, 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.34, 0, TAU);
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
    gap,
    yShift = 0,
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

  if (icon === "spark") drawSparkIcon(ctx, iconCenterX, centerY, iconSize, iconColor);
  else if (icon === "levels") drawLevelsIcon(ctx, iconCenterX, centerY, iconSize, iconColor);
  else if (icon === "settings") drawGearIcon(ctx, iconCenterX, centerY, iconSize, iconColor);

  ctx.fillStyle = color;
  drawSpacedText(
    ctx,
    glyphs,
    widths,
    startX + iconSize + gap,
    centerY + fontSize * 0.355,
    spacing,
  );
}

function drawFocusRing(ctx, rect, radius) {
  ctx.save();
  ctx.shadowColor = "rgba(133, 226, 244, 0.86)";
  ctx.shadowBlur = 14;
  ctx.strokeStyle = "rgba(231, 250, 253, 0.94)";
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8, radius + 4);
  ctx.stroke();
  ctx.restore();
}

/**
 * 主页标题完全绘制在 Canvas 上。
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

    const { cx, top, fontSize, spacing, ornamentY, ornamentLength } = metrics;
    const text = HOME_COPY.title;

    ctx.save();
    ctx.font = `600 ${fontSize}px ${FONTS.display}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const { glyphs, widths, total } = measureSpacedText(ctx, text, spacing);

    const gradient = ctx.createLinearGradient(0, top, 0, top + fontSize * 1.06);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.36, "#edf8fb");
    gradient.addColorStop(0.72, "#c2dce6");
    gradient.addColorStop(1, "#88adbd");
    ctx.fillStyle = gradient;
    ctx.shadowColor = "rgba(76, 180, 204, 0.38)";
    ctx.shadowBlur = fontSize * 0.42;
    ctx.shadowOffsetY = fontSize * 0.045;
    drawSpacedText(
      ctx,
      glyphs,
      widths,
      cx - total / 2,
      top + fontSize * 0.94,
      spacing,
    );

    // 标题下的细线与深红菱形构成小型装饰标记，颜色取自角色的眼睛与剑饰。
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    const gap = Math.max(12, fontSize * 0.22);
    const lineStart = cx - gap - ornamentLength;
    const lineEnd = cx - gap;
    const leftLine = ctx.createLinearGradient(lineStart, 0, lineEnd, 0);
    leftLine.addColorStop(0, "rgba(174, 221, 233, 0)");
    leftLine.addColorStop(1, "rgba(203, 237, 246, 0.58)");
    ctx.strokeStyle = leftLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lineStart, ornamentY + 0.5);
    ctx.lineTo(lineEnd, ornamentY + 0.5);
    ctx.stroke();

    const rightLine = ctx.createLinearGradient(cx + gap, 0, cx + gap + ornamentLength, 0);
    rightLine.addColorStop(0, "rgba(203, 237, 246, 0.58)");
    rightLine.addColorStop(1, "rgba(174, 221, 233, 0)");
    ctx.strokeStyle = rightLine;
    ctx.beginPath();
    ctx.moveTo(cx + gap, ornamentY + 0.5);
    ctx.lineTo(cx + gap + ornamentLength, ornamentY + 0.5);
    ctx.stroke();

    const diamond = Math.max(2.8, fontSize * 0.055);
    ctx.save();
    ctx.translate(cx, ornamentY + 0.5);
    ctx.rotate(Math.PI / 4);
    ctx.shadowColor = "rgba(239, 96, 118, 0.82)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = COLORS.crimson;
    ctx.fillRect(-diamond, -diamond, diamond * 2, diamond * 2);
    ctx.restore();
    ctx.restore();
  }
}

export class ActionButton {
  constructor({ id, label, icon, variant = "secondary" }) {
    this.id = id;
    this.label = label;
    this.icon = icon;
    this.variant = variant;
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
    const offsetY = pressed ? 1.2 : hovered ? -1 : 0;
    const radius = rect.h / 2;

    ctx.save();
    if (this.variant === "primary") {
      this.#drawPrimary(ctx, rect, offsetY, hovered, pressed);
    } else if (this.variant === "utility") {
      this.#drawUtility(ctx, rect, offsetY, hovered, pressed);
    } else {
      this.#drawSecondary(ctx, rect, offsetY, hovered, pressed);
    }
    ctx.restore();

    if (focused) {
      drawFocusRing(ctx, rect, radius);
    }
  }

  #drawPrimary(ctx, rect, offsetY, hovered, pressed) {
    const { x, w, h } = rect;
    const y = rect.y + offsetY;
    const radius = h / 2;

    const fill = ctx.createLinearGradient(0, y, 0, y + h);
    if (pressed) {
      fill.addColorStop(0, "#e0f2f7");
      fill.addColorStop(0.52, "#c3dee8");
      fill.addColorStop(1, "#9cc6d5");
    } else if (hovered) {
      fill.addColorStop(0, "#ffffff");
      fill.addColorStop(0.5, "#e6f5f9");
      fill.addColorStop(1, "#b8dbe7");
    } else {
      fill.addColorStop(0, "#f4fbfd");
      fill.addColorStop(0.5, "#d8ebf1");
      fill.addColorStop(1, "#abcadb");
    }

    ctx.save();
    ctx.shadowColor = hovered
      ? "rgba(102, 204, 228, 0.46)"
      : "rgba(52, 146, 171, 0.3)";
    ctx.shadowBlur = hovered ? 30 : 20;
    ctx.shadowOffsetY = pressed ? 2 : hovered ? 10 : 7;
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();

    const edge = ctx.createLinearGradient(0, y, 0, y + h);
    edge.addColorStop(0, "rgba(255, 255, 255, 0.94)");
    edge.addColorStop(0.55, "rgba(255, 255, 255, 0.4)");
    edge.addColorStop(1, "rgba(151, 206, 223, 0.4)");
    roundRectPath(ctx, x + 0.7, y + 0.7, w - 1.4, h - 1.4, Math.max(0, radius - 0.7));
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.save();
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
    const sheen = ctx.createLinearGradient(x, y, x + w, y + h);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.32)");
    sheen.addColorStop(0.44, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, w, h);
    ctx.restore();

    drawIconLabel(ctx, {
      rect: { ...rect, y },
      label: this.label,
      fontSize: clamp(h * 0.31, 15, 19),
      fontWeight: 650,
      letterSpacing: 0.09,
      color: COLORS.ink,
      icon: "spark",
      iconColor: "#0b5b6d",
      iconSize: clamp(h * 0.3, 14, 19),
      gap: clamp(h * 0.15, 8, 11),
    });
  }

  #drawSecondary(ctx, rect, offsetY, hovered, pressed) {
    const { x, w, h } = rect;
    const y = rect.y + offsetY;
    const radius = h / 2;

    const fill = ctx.createLinearGradient(0, y, 0, y + h);
    if (pressed) {
      fill.addColorStop(0, "rgba(15, 46, 61, 0.92)");
      fill.addColorStop(1, "rgba(4, 21, 32, 0.94)");
    } else if (hovered) {
      fill.addColorStop(0, "rgba(26, 67, 84, 0.88)");
      fill.addColorStop(0.55, "rgba(13, 44, 59, 0.86)");
      fill.addColorStop(1, "rgba(5, 24, 36, 0.92)");
    } else {
      fill.addColorStop(0, "rgba(10, 37, 50, 0.76)");
      fill.addColorStop(0.55, "rgba(6, 28, 41, 0.78)");
      fill.addColorStop(1, "rgba(3, 18, 28, 0.88)");
    }

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.36)";
    ctx.shadowBlur = hovered ? 26 : 18;
    ctx.shadowOffsetY = pressed ? 2 : hovered ? 8 : 6;
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();

    const border = ctx.createLinearGradient(0, y, 0, y + h);
    border.addColorStop(
      0,
      hovered ? "rgba(227, 248, 252, 0.7)" : "rgba(183, 224, 236, 0.4)",
    );
    border.addColorStop(0.5, hovered ? "rgba(125, 210, 227, 0.4)" : "rgba(102, 166, 187, 0.2)");
    border.addColorStop(
      1,
      hovered ? "rgba(122, 199, 217, 0.32)" : "rgba(90, 154, 175, 0.14)",
    );
    roundRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, Math.max(0, radius - 0.5));
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();

    drawIconLabel(ctx, {
      rect: { ...rect, y },
      label: this.label,
      fontSize: clamp(h * 0.3, 15, 18),
      fontWeight: 550,
      letterSpacing: 0.085,
      color: hovered ? "#f6fdff" : "#e6f5fa",
      icon: "levels",
      iconColor: hovered ? "#c0edf5" : "#9cdce9",
      iconSize: clamp(h * 0.27, 14, 17),
      gap: clamp(h * 0.15, 8, 11),
    });
  }

  #drawUtility(ctx, rect, offsetY, hovered, pressed) {
    const { x, w, h } = rect;
    const y = rect.y + offsetY;
    const radius = h / 2;

    const fill = ctx.createLinearGradient(0, y, 0, y + h);
    if (pressed) {
      fill.addColorStop(0, "rgba(17, 47, 62, 0.9)");
      fill.addColorStop(1, "rgba(4, 21, 31, 0.94)");
    } else if (hovered) {
      fill.addColorStop(0, "rgba(31, 72, 88, 0.86)");
      fill.addColorStop(1, "rgba(7, 28, 41, 0.9)");
    } else {
      fill.addColorStop(0, "rgba(11, 37, 50, 0.68)");
      fill.addColorStop(1, "rgba(4, 20, 30, 0.8)");
    }

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.3)";
    ctx.shadowBlur = hovered ? 18 : 12;
    ctx.shadowOffsetY = pressed ? 2 : 4;
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();

    const border = ctx.createLinearGradient(0, y, 0, y + h);
    border.addColorStop(
      0,
      hovered ? "rgba(223, 246, 251, 0.64)" : "rgba(182, 224, 236, 0.32)",
    );
    border.addColorStop(1, hovered ? "rgba(111, 193, 213, 0.3)" : "rgba(83, 148, 168, 0.14)");
    roundRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, Math.max(0, radius - 0.5));
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();

    const fontSize = clamp(h * 0.34, 14, 16);
    drawIconLabel(ctx, {
      rect: { ...rect, y },
      label: this.label,
      fontSize,
      fontWeight: 500,
      letterSpacing: 0.065,
      color: hovered ? "#ffffff" : "#d9eef4",
      icon: "settings",
      iconColor: hovered ? "#dcf6fc" : "#afe1ed",
      iconSize: fontSize * 1.38,
      gap: 7,
    });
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
