import {
  chamferRectPath,
  clamp,
  COLORS,
  drawCornerBrackets,
  drawDiamond,
  drawEyebrowTag,
  FONTS,
} from "../ui/theme.js";

const TAU = Math.PI * 2;
const ZIGZAG_ROWS = [0.56, 0.38, 0.67, 0.49, 0.32, 0.56, 0.4];

export function createLevelSelectLayout(width, height, levels) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const compact = w < 720 || h < 600;
  const side = compact ? 16 : clamp(w * 0.035, 32, 52);

  const backW = compact ? 116 : 132;
  const backH = compact ? 40 : 46;
  const backButton = {
    x: side,
    y: compact ? 16 : 26,
    w: backW,
    h: backH,
  };

  const nodeW = compact ? clamp(w * 0.4, 146, 174) : clamp(w * 0.145, 166, 198);
  const nodeH = compact ? 52 : 58;
  const nodeStep = compact ? nodeW + 52 : nodeW + 96;
  const hexRadius = compact ? 22 : 26;

  // 右上角当前/悬停关卡详情铭牌。
  const detailW = compact
    ? Math.min(220, w - side * 2 - backW - 12)
    : clamp(w * 0.24, 248, 320);
  const showInlineDetail = detailW >= 150;
  const detailCard = showInlineDetail
    ? {
        x: w - side - detailW,
        y: backButton.y,
        w: detailW,
        h: backH,
      }
    : {
        x: side,
        y: backButton.y + backH + 10,
        w: Math.min(280, w - side * 2),
        h: 44,
      };

  // 右下角进度信息卡（仿参考图 Episode 进度面板，融合深海斜切角样式）。
  const progressW = compact ? 156 : 186;
  const progressH = compact ? 48 : 54;
  const progressCard = {
    x: w - side - progressW,
    y: h - (compact ? 16 : 26) - progressH,
    w: progressW,
    h: progressH,
  };

  const graphTop = (showInlineDetail ? backButton.y + backH : detailCard.y + detailCard.h) + (compact ? 34 : 52);
  const graphBottom = progressCard.y - (compact ? 30 : 44);
  const graphHeight = Math.max(120, graphBottom - graphTop);

  // 计算横向内容总宽与可滚动范围；关卡较少时自动水平居中。
  const leadPad = hexRadius + side + 18;
  const spanWidth = levels.length > 1 ? (levels.length - 1) * nodeStep : 0;
  const totalWidth = leadPad + spanWidth + nodeW + side;
  const maxScrollX = Math.max(0, totalWidth - w);
  const baseOriginX =
    maxScrollX > 0
      ? leadPad
      : (w - (spanWidth + nodeW)) / 2 + 6;

  const nodes = levels.map((level, index) => {
    const row = levels.length === 1 ? 0.5 : ZIGZAG_ROWS[index % ZIGZAG_ROWS.length];
    return {
      id: `level:${level.id}`,
      level,
      index,
      code: formatStageCode(level, index),
      tag: formatStageTag(level),
      special: isSpecialStage(level),
      baseX: baseOriginX + index * nodeStep,
      y: graphTop + graphHeight * row,
      w: nodeW,
      h: nodeH,
      hexRadius,
    };
  });

  // 左右快速翻页按钮（仅在内容超出视口可滚动时显示）。
  const navSize = compact ? 34 : 40;
  const navY = (graphTop + graphBottom) / 2 - navSize / 2;
  const prevButton = { id: "level-page-prev", x: side, y: navY, w: navSize, h: navSize };
  const nextButton = { id: "level-page-next", x: w - side - navSize, y: navY, w: navSize, h: navSize };

  // 底部居中横向滑动进度条。
  const trackW = clamp(w * 0.28, 110, 240);
  const scrollBar = {
    x: (w - trackW) / 2,
    y: progressCard.y + progressH - 12,
    w: trackW,
    h: 3,
  };

  return {
    width: w,
    height: h,
    compact,
    side,
    backButton,
    detailCard,
    progressCard,
    prevButton,
    nextButton,
    scrollBar,
    nodes,
    maxScrollX,
    graphCenterY: (graphTop + graphBottom) / 2,
    emptyMessageY: (graphTop + graphBottom) / 2,
  };
}

/**
 * 关卡选择页串联节点视图：
 * - 连线采用 M3（全息航图）：动态虚线青色航线 + 流动能量光点；
 * - 节点 UI 采用 M2（霜白对比）：常规关卡霜白冰银板 / 特殊·测试关卡深海曜黑板 + 左侧六边形徽章 + 黑色顶条；
 * - 支持多关卡左右平滑拖拽滑动（含惯性与回弹）、滚轮翻页、左右快速翻页按钮与键盘焦点自动滚入视野。
 */
export class LevelSelectView {
  constructor(levels) {
    this.levels = levels;
    this.metrics = null;
    this.scrollX = 0;
    this.targetScrollX = 0;
    this.isDragging = false;
    this.elapsed = 0;
    this.lastFocusedId = null;
  }

  layout(metrics) {
    this.metrics = metrics;
    this.targetScrollX = clamp(this.targetScrollX, 0, metrics.maxScrollX);
    this.scrollX = clamp(this.scrollX, 0, metrics.maxScrollX);
  }

  get canScroll() {
    return Boolean(this.metrics && this.metrics.maxScrollX > 1);
  }

  setScrollImmediate(next) {
    if (!this.metrics) return;
    const max = this.metrics.maxScrollX;
    // 允许轻微越界回弹。
    let value = next;
    if (value < 0) value *= 0.3;
    else if (value > max) value = max + (value - max) * 0.3;
    this.scrollX = value;
    this.targetScrollX = clamp(value, 0, max);
  }

  flingScroll(velocityPxPerFrame) {
    if (!this.metrics) return;
    this.targetScrollX = clamp(
      this.scrollX + velocityPxPerFrame * 11,
      0,
      this.metrics.maxScrollX,
    );
  }

  scrollBy(delta) {
    if (!this.canScroll) return false;
    this.targetScrollX = clamp(this.targetScrollX + delta, 0, this.metrics.maxScrollX);
    return true;
  }

  pageBy(direction) {
    if (!this.canScroll) return false;
    const step = Math.max(200, this.metrics.width * 0.62);
    return this.scrollBy(direction * step);
  }

  scrollNodeIntoView(id) {
    if (!this.metrics || !this.canScroll) return;
    const node = this.metrics.nodes.find((item) => item.id === id);
    if (!node) return;
    const margin = this.metrics.side + 72;
    const leftEdge = node.baseX - node.hexRadius - margin;
    const rightEdge = node.baseX + node.w + margin;
    if (leftEdge < this.targetScrollX) {
      this.targetScrollX = clamp(leftEdge, 0, this.metrics.maxScrollX);
    } else if (rightEdge > this.targetScrollX + this.metrics.width) {
      this.targetScrollX = clamp(rightEdge - this.metrics.width, 0, this.metrics.maxScrollX);
    }
  }

  update(deltaSeconds, reducedMotion) {
    if (!reducedMotion) {
      this.elapsed += Math.max(0, deltaSeconds);
    }
    if (!this.metrics || this.isDragging) return;
    const diff = this.targetScrollX - this.scrollX;
    if (Math.abs(diff) < 0.25) {
      this.scrollX = this.targetScrollX;
    } else {
      const factor = reducedMotion ? 1 : Math.min(1, Math.max(0, deltaSeconds) * 10);
      this.scrollX += diff * factor;
    }
  }

  hitTest(x, y) {
    const m = this.metrics;
    if (!m) return null;

    if (m.maxScrollX > 1) {
      if (this.scrollX > 1 && hitRect(x, y, m.prevButton)) {
        return { id: m.prevButton.id };
      }
      if (this.scrollX < m.maxScrollX - 1 && hitRect(x, y, m.nextButton)) {
        return { id: m.nextButton.id };
      }
    }

    for (let i = m.nodes.length - 1; i >= 0; i -= 1) {
      const node = m.nodes[i];
      const nx = node.baseX - this.scrollX;
      const top = node.y - node.h / 2 - 10;
      const bottom = node.y + node.h / 2 + 4;
      const left = nx - node.hexRadius - 4;
      const right = nx + node.w + 4;
      if (x >= left && x <= right && y >= top && y <= bottom) {
        return { id: node.id };
      }
    }
    return null;
  }

  draw(ctx, now, state) {
    const m = this.metrics;
    if (!m) return;

    if (state.focusedId && state.focusedId !== this.lastFocusedId) {
      this.lastFocusedId = state.focusedId;
      if (state.focusedId.startsWith("level:")) {
        this.scrollNodeIntoView(state.focusedId);
      }
    } else if (!state.focusedId) {
      this.lastFocusedId = null;
    }

    const activeNode =
      m.nodes.find((node) => node.id === state.hoveredId || node.id === state.focusedId) ??
      m.nodes[0] ??
      null;

    if (m.nodes.length === 0) {
      this.#drawEmpty(ctx, m);
    } else {
      // 1. M3 全息航图流动虚线连线（先画线再画节点，保证节点压在线端之上）。
      this.#drawConnectors(ctx, m, state);

      // 2. M2 霜白/深海高对比串联节点。
      for (const node of m.nodes) {
        this.#drawNode(ctx, node, state, m);
      }
    }

    // 3. 顶部详情铭牌、底部进度卡、滚动条与左右翻页箭头。
    this.#drawDetailCard(ctx, m, activeNode);
    this.#drawProgressCard(ctx, m, activeNode);
    if (m.maxScrollX > 1) {
      this.#drawScrollBar(ctx, m);
      this.#drawPageButtons(ctx, m, state);
    }
  }

  #drawEmpty(ctx, m) {
    ctx.save();
    drawEyebrowTag(ctx, "EMPTY // NO STAGES", m.width / 2, m.emptyMessageY - 18, {
      fontSize: 10,
      spacing: 2,
      color: "rgba(130, 216, 232, 0.78)",
    });
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(220, 244, 252, 0.88)";
    ctx.font = `600 ${m.compact ? 15 : 17}px ${FONTS.ui}`;
    ctx.fillText("暂无可用关卡", m.width / 2, m.emptyMessageY + 12);
    ctx.restore();
  }

  /**
   * M3 全息航图连线：动态虚线青色航线 + 沿线行进的能量光点。
   */
  #drawConnectors(ctx, m, state) {
    const t = this.elapsed;
    const reduced = Boolean(state.reducedMotion);

    for (let i = 0; i < m.nodes.length - 1; i += 1) {
      const a = m.nodes[i];
      const b = m.nodes[i + 1];
      const x1 = a.baseX - this.scrollX + a.w - 4;
      const y1 = a.y;
      const x2 = b.baseX - this.scrollX - 4;
      const y2 = b.y;

      // 视野外快速剔除。
      if (x2 < -120 || x1 > m.width + 120) continue;

      const highlighted =
        state.hoveredId === a.id ||
        state.hoveredId === b.id ||
        state.focusedId === a.id ||
        state.focusedId === b.id;

      ctx.save();
      // 柔和外发光底线，提升在动态视频上的可见度。
      ctx.strokeStyle = highlighted
        ? "rgba(130, 232, 252, 0.36)"
        : "rgba(4, 18, 28, 0.45)";
      ctx.lineWidth = highlighted ? 5 : 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // 主虚线航迹。
      ctx.strokeStyle = highlighted
        ? "rgba(162, 240, 255, 0.96)"
        : "rgba(130, 216, 232, 0.62)";
      ctx.lineWidth = highlighted ? 1.8 : 1.5;
      ctx.setLineDash([5, 6]);
      if (!reduced) {
        ctx.lineDashOffset = -t * 24;
      }
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 沿线行进的生物青光点。
      if (!reduced) {
        const progress = ((t * 0.36 + i * 0.27) % 1 + 1) % 1;
        const px = x1 + (x2 - x1) * progress;
        const py = y1 + (y2 - y1) * progress;
        ctx.save();
        ctx.shadowColor = "rgba(130, 232, 252, 0.95)";
        ctx.shadowBlur = 10;
        ctx.fillStyle = highlighted ? "#ffffff" : "#82e8fa";
        ctx.beginPath();
        ctx.arc(px, py, highlighted ? 3.2 : 2.5, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }
  }

  /**
   * M2 霜白对比节点 UI（常规关卡霜白冰银板 vs 特殊/测试关卡深海曜黑板）。
   */
  #drawNode(ctx, node, state, m) {
    const x = node.baseX - this.scrollX;
    if (x < -node.w - 80 || x > m.width + 80) return;

    const hovered = state.hoveredId === node.id;
    const pressed = state.pressedId === node.id;
    const focused = state.focusedId === node.id;
    const hoverT = state.hoverAmount ? state.hoverAmount(node.id) : hovered ? 1 : 0;
    const offsetY = pressed ? 1.4 : -hoverT * 2.2;

    const bx = x;
    const by = node.y - node.h / 2 + offsetY;
    const bw = node.w;
    const bh = node.h;
    const isSpecial = node.special;

    ctx.save();
    // 1. 主体斜切板（常规霜白冰银 / 特殊深海曜黑）。
    ctx.save();
    ctx.shadowColor =
      hoverT > 0.05
        ? isSpecial
          ? `rgba(110, 222, 244, ${(0.28 + hoverT * 0.22).toFixed(3)})`
          : `rgba(255, 255, 255, ${(0.2 + hoverT * 0.16).toFixed(3)})`
        : "rgba(0, 0, 0, 0.56)";
    ctx.shadowBlur = pressed ? 10 : 16 + hoverT * 10;
    ctx.shadowOffsetY = pressed ? 2 : 6;
    chamferRectPath(ctx, bx, by, bw, bh, 4);
    if (isSpecial) {
      const darkFill = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      darkFill.addColorStop(0, hoverT > 0.2 ? "#153245" : "#0d202d");
      darkFill.addColorStop(1, "#06111a");
      ctx.fillStyle = darkFill;
    } else {
      const lightFill = ctx.createLinearGradient(0, by, 0, by + bh);
      lightFill.addColorStop(0, "#ffffff");
      lightFill.addColorStop(0.7, "#eaf2f6");
      lightFill.addColorStop(1, "#d5e4eb");
      ctx.fillStyle = lightFill;
    }
    ctx.fill();
    ctx.restore();

    // 2. 顶部微黑眉标条（致敬参考图 OPERATION / TUTORIAL 顶栏）。
    const headerW = bw - 18;
    const headerX = bx + 18;
    const headerY = by - 8;
    const headerH = 16;
    ctx.fillStyle = "#040d14";
    ctx.fillRect(headerX, headerY, headerW, headerH);
    ctx.fillStyle = isSpecial ? COLORS.cyan : "rgba(255, 255, 255, 0.9)";
    ctx.font = `700 ${m.compact ? 8.5 : 9.5}px ${FONTS.mono}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(node.tag, headerX + headerW / 2, headerY + headerH / 2 + 0.5);

    // 边框细节。
    chamferRectPath(ctx, bx + 0.5, by + 0.5, bw - 1, bh - 1, 3.5);
    ctx.strokeStyle = isSpecial
      ? `rgba(130, 216, 232, ${(0.34 + hoverT * 0.5).toFixed(3)})`
      : `rgba(14, 34, 46, ${(0.22 + hoverT * 0.36).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // 悬停右侧绯红强调条 + 扩展 L 形角标。
    if (hoverT > 0.04) {
      ctx.save();
      ctx.fillStyle = COLORS.crimson;
      ctx.globalAlpha = hoverT;
      ctx.fillRect(bx + bw - 3.5, by, 3.5, bh);
      ctx.restore();

      drawCornerBrackets(
        ctx,
        bx,
        headerY,
        bw,
        bh + 8,
        4 + hoverT * 2,
        m.compact ? 8 : 10,
        `rgba(255, 255, 255, ${(hoverT * 0.92).toFixed(3)})`,
        1.35,
      );
    }

    // 3. 关卡编号与中文副标。
    const textCenterX = bx + 18 + (bw - 18) / 2;
    const codeSize = m.compact ? 19 : 22;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${codeSize}px ${FONTS.ui}`;
    ctx.fillStyle = isSpecial ? "#f5fdff" : "#0b1e29";
    ctx.fillText(node.code, textCenterX, by + bh * 0.48);

    ctx.font = `500 ${m.compact ? 10 : 11}px ${FONTS.ui}`;
    ctx.fillStyle = isSpecial ? "rgba(176, 222, 236, 0.84)" : "rgba(26, 56, 72, 0.78)";
    ctx.fillText(node.level.title, textCenterX, by + bh * 0.79);

    // 4. 左侧双层六边形徽章。
    const hx = bx + 2;
    const hy = by + bh / 2;
    const hr = node.hexRadius;
    ctx.save();
    if (isSpecial || hoverT > 0.15) {
      ctx.shadowColor = isSpecial
        ? `rgba(56, 198, 240, ${(0.55 + hoverT * 0.35).toFixed(3)})`
        : `rgba(130, 216, 232, ${(0.35 * hoverT).toFixed(3)})`;
      ctx.shadowBlur = 12 + hoverT * 6;
    }
    traceHex(ctx, hx, hy, hr);
    ctx.fillStyle = isSpecial ? "#051926" : "#eef6f9";
    ctx.fill();
    ctx.strokeStyle = isSpecial ? COLORS.cyan : "#254555";
    ctx.lineWidth = 2.1;
    ctx.stroke();

    traceHex(ctx, hx, hy, hr * 0.68);
    ctx.fillStyle = isSpecial ? "#24b6e8" : "#9db8c4";
    ctx.fill();
    ctx.restore();

    drawDiamond(ctx, hx, hy, Math.max(3, hr * 0.16), "#ffffff", isSpecial ? "rgba(255,255,255,0.85)" : null, 8);

    // 键盘焦点框。
    if (focused) {
      ctx.save();
      ctx.shadowColor = "rgba(133, 226, 244, 0.9)";
      ctx.shadowBlur = 14;
      ctx.strokeStyle = "rgba(231, 250, 253, 0.96)";
      ctx.lineWidth = 1.6;
      chamferRectPath(ctx, bx - hr - 3, headerY - 4, bw + hr + 7, bh + 16, 7);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  #drawDetailCard(ctx, m, node) {
    if (!node) return;
    const { x, y, w, h } = m.detailCard;

    ctx.save();
    chamferRectPath(ctx, x, y, w, h, 8);
    ctx.fillStyle = "rgba(6, 22, 34, 0.84)";
    ctx.fill();
    ctx.strokeStyle = "rgba(154, 218, 236, 0.36)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // 左侧绯红强调条。
    ctx.fillStyle = COLORS.crimson;
    ctx.fillRect(x + 1, y + 10, 2.5, Math.max(12, h - 20));

    const padX = x + 13;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${m.compact ? 11.5 : 13}px ${FONTS.ui}`;
    ctx.fillStyle = "#f2fcff";
    const headline = `${node.code} · ${node.level.title}`;
    ctx.fillText(truncateText(ctx, headline, w - 24), padX, y + h * 0.35);

    ctx.font = `400 ${m.compact ? 9.5 : 10.5}px ${FONTS.ui}`;
    ctx.fillStyle = "rgba(174, 216, 230, 0.8)";
    const sub = node.level.description || node.tag;
    ctx.fillText(truncateText(ctx, sub, w - 24), padX, y + h * 0.72);
    ctx.restore();
  }

  #drawProgressCard(ctx, m, activeNode) {
    const { x, y, w, h } = m.progressCard;
    const splitX = x + Math.round(w * 0.62);
    const totalStages = String(m.nodes.length).padStart(2, "0");
    const currentOrder = activeNode ? String(activeNode.level.order ?? activeNode.index).padStart(2, "0") : "00";

    ctx.save();
    chamferRectPath(ctx, x, y, w, h, 8);
    ctx.fillStyle = "rgba(6, 22, 34, 0.88)";
    ctx.fill();
    ctx.strokeStyle = "rgba(154, 218, 236, 0.38)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.strokeStyle = "rgba(130, 216, 232, 0.24)";
    ctx.beginPath();
    ctx.moveTo(splitX, y + 9);
    ctx.lineTo(splitX, y + h - 9);
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `500 ${m.compact ? 8.5 : 9.5}px ${FONTS.mono}`;
    ctx.fillStyle = "rgba(168, 212, 226, 0.8)";
    ctx.fillText("CURRENT", (x + splitX) / 2, y + h * 0.29);
    ctx.font = `700 ${m.compact ? 16 : 19}px ${FONTS.mono}`;
    ctx.fillStyle = "#f2fcff";
    ctx.fillText(`EP ${currentOrder}`, (x + splitX) / 2, y + h * 0.68);

    ctx.font = `600 ${m.compact ? 8 : 9}px ${FONTS.mono}`;
    ctx.fillStyle = "#ef8094";
    ctx.fillText("▶ TOTAL", (splitX + x + w) / 2, y + h * 0.29);
    ctx.font = `700 ${m.compact ? 15 : 18}px ${FONTS.mono}`;
    ctx.fillStyle = "#9aeaf7";
    ctx.fillText(totalStages, (splitX + x + w) / 2, y + h * 0.68);
    ctx.restore();
  }

  #drawScrollBar(ctx, m) {
    const { x, y, w, h } = m.scrollBar;
    const ratio = clamp(m.width / (m.width + m.maxScrollX), 0.16, 1);
    const thumbW = w * ratio;
    const progress = clamp(this.scrollX / m.maxScrollX, 0, 1);

    ctx.save();
    ctx.fillStyle = "rgba(130, 216, 232, 0.22)";
    ctx.fillRect(x, y, w, h);
    ctx.shadowColor = "rgba(130, 228, 248, 0.72)";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#82e8fa";
    ctx.fillRect(x + (w - thumbW) * progress, y - 0.5, thumbW, h + 1);
    ctx.restore();
  }

  #drawPageButtons(ctx, m, state) {
    const drawBtn = (btn, dir, enabled) => {
      if (!enabled) return;
      const hoverT = state.hoverAmount ? state.hoverAmount(btn.id) : state.hoveredId === btn.id ? 1 : 0;
      ctx.save();
      chamferRectPath(ctx, btn.x, btn.y, btn.w, btn.h, 8);
      ctx.fillStyle = hoverT > 0.1 ? `rgba(18, 52, 72, ${(0.86 + hoverT * 0.1).toFixed(3)})` : "rgba(6, 22, 34, 0.82)";
      ctx.fill();
      ctx.strokeStyle = hoverT > 0.1 ? `rgba(218, 248, 255, ${(0.48 + hoverT * 0.42).toFixed(3)})` : "rgba(154, 218, 236, 0.36)";
      ctx.lineWidth = 1.1;
      ctx.stroke();

      const cx = btn.x + btn.w / 2;
      const cy = btn.y + btn.h / 2;
      ctx.strokeStyle = hoverT > 0.3 ? "#ffffff" : "#9fe0ee";
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(cx + dir * -3, cy - 6);
      ctx.lineTo(cx + dir * 3.5, cy);
      ctx.lineTo(cx + dir * -3, cy + 6);
      ctx.stroke();
      ctx.restore();
    };

    drawBtn(m.prevButton, -1, this.scrollX > 1);
    drawBtn(m.nextButton, 1, this.scrollX < m.maxScrollX - 1);
  }
}

function traceHex(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const angle = (i * Math.PI) / 3 - Math.PI / 2;
    const vx = cx + Math.cos(angle) * r;
    const vy = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
}

function isSpecialStage(level) {
  if (level.empty) return true;
  const text = `${level.badge || ""} ${level.id || ""} ${level.title || ""}`.toUpperCase();
  return text.includes("TR") || text.includes("TEST") || text.includes("SANDBOX") || text.includes("TUTORIAL");
}

function formatStageTag(level) {
  if (level.empty) return "SANDBOX";
  const badge = String(level.badge || "").toUpperCase();
  if (badge.includes("TR") || badge.includes("TUTORIAL")) return "TUTORIAL";
  return "OPERATION";
}

function formatStageCode(level, index) {
  const badge = String(level.badge || "").trim();
  const levelMatch = badge.match(/^LEVEL\s+(\d+)$/i);
  if (levelMatch) return `L-${levelMatch[1]}`;
  if (badge && badge.length <= 6) return badge.toUpperCase();
  return `0-${Number.isFinite(level.order) ? level.order : index + 1}`;
}

function hitRect(x, y, rect) {
  return x >= rect.x && y >= rect.y && x <= rect.x + rect.w && y <= rect.y + rect.h;
}

function truncateText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let value = String(text);
  while (value.length > 1 && ctx.measureText(`${value}…`).width > maxWidth) {
    value = value.slice(0, -1);
  }
  return `${value}…`;
}
