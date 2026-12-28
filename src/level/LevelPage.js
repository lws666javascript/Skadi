import { CanvasUi } from "../ui/canvasUi.js";
import {
  chamferRectPath,
  clamp,
  COLORS,
  drawBladeDivider,
  drawChiseledSpacedText,
  drawCornerBrackets,
  drawEyebrowTag,
  drawHollowWatermark,
  drawTacticalHatch,
  FONTS,
  measureSpacedText,
} from "../ui/theme.js";
import { ActionButton } from "../ui/widgets.js";
import { createLevel, getLevelMetadata } from "./LevelRegistry.js";
import { drawLevelBackdrop } from "./levelBackdrop.js";

const TAU = Math.PI * 2;

/**
 * 关卡舞台：负责一个关卡的加载、进入、更新、绘制与退出清理。
 * 它和主页完全隔离，只通过 onAction 回调向上层请求页面切换。
 */
export class LevelPage {
  constructor({ levelId, onAction, onLevelStatus, onAnnounce, resourceLoader = null }) {
    this.kind = "level";
    this.levelId = levelId;
    this.metadata = getLevelMetadata(levelId);
    this.onAction = onAction ?? null;
    this.onLevelStatus = onLevelStatus ?? null;
    this.onAnnounce = onAnnounce ?? null;
    this.resourceLoader = resourceLoader;

    this.width = 0;
    this.height = 0;
    this.layout = null;
    this.status = "idle";
    this.error = null;
    this.level = null;
    this.started = false;
    this.destroyed = false;
    this.abortController = new AbortController();

    this.ui = new CanvasUi({
      onActivate: (id, source) => this.onAction?.(id, source),
    });
    this.backButton = new ActionButton({
      id: "level-back",
      label: "返回选关",
      icon: "back",
      variant: "utility",
    });
    this.ui.add(this.backButton);
  }

  getAccessibleMarkup() {
    const title = this.metadata?.title ?? this.levelId;
    const description = this.metadata?.description
      ? `<p>${escapeHtml(this.metadata.description)}</p>`
      : "";
    return `
      <h1>${escapeHtml(title)}</h1>
      ${description}
      <p data-scene-live role="status" aria-live="polite"></p>
      <button type="button" data-ui-action="level-back">返回选关</button>
    `;
  }

  async enter() {
    if (this.started) return;
    this.started = true;
    this.#setStatus("loading");

    try {
      // 初始化即生成：构造 Level0 时，关卡组件与接口占位已全部创建。
      const level = createLevel(this.levelId);
      if (this.destroyed) {
        level.destroy();
        return;
      }
      this.level = level;

      // 先完成资源加载，再允许进入地图，避免进入后临时加载造成卡顿。
      await level.loadResources(this.resourceLoader, {
        signal: this.abortController.signal,
      });
      if (this.destroyed) return;

      await level.enter({ signal: this.abortController.signal });
      if (this.destroyed) return;

      this.#setStatus("ready");
    } catch (error) {
      if (this.destroyed || error?.name === "AbortError") return;
      this.error = error;
      console.error(`[Skadi] 关卡「${this.levelId}」载入失败：`, error);
      this.#setStatus("error");
    }
  }

  resize(viewport) {
    this.width = viewport.width;
    this.height = viewport.height;
    this.layout = createLevelPageLayout(viewport.width, viewport.height);
    this.backButton.setRect(this.layout.backButton);
  }

  update(deltaSeconds, frame) {
    const level = this.level;
    if (!level) return;
    try {
      level.update(deltaSeconds, frame);
    } finally {
      // 清空只在当前帧有效的 wasPressed 标记；连续按键由 down 状态保留。
      level.getInterface?.("input")?.endFrame?.();
    }
  }

  render(ctx, frame) {
    drawLevelBackdrop(ctx, this.width, this.height);

    if (this.status === "ready" && this.level) {
      this.level.render(ctx, frame);
      if (this.metadata?.empty) this.#drawEmptyLevel(ctx, frame);
      else this.#drawStageBadge(ctx);
    } else if (this.status === "error") {
      this.#drawError(ctx);
    } else {
      this.#drawLoading(ctx, frame);
    }

    this.ui.draw(ctx, frame.now, { reducedMotion: frame.reducedMotion });
  }

  pointerMove(x, y) {
    this.ui.pointerMove(x, y);
  }

  pointerDown(x, y) {
    return this.ui.pointerDown(x, y);
  }

  pointerUp(x, y) {
    this.ui.pointerUp(x, y);
  }

  pointerCancel() {
    this.ui.cancelPointer();
  }

  pointerLeave() {
    this.ui.pointerMove(-1, -1);
  }

  get cursor() {
    return this.ui.cursor;
  }

  setFocus(id) {
    this.ui.setFocus(id || null);
  }

  activateControl(id) {
    this.ui.activate(id, "keyboard");
  }

  handleEscape() {
    this.onAction?.("level-back", "keyboard");
    return true;
  }

  handleKeyDown(event) {
    if (this.status !== "ready") return false;
    return this.level?.getInterface?.("input")?.handleKeyDown?.(event) ?? false;
  }

  handleKeyUp(event) {
    return this.level?.getInterface?.("input")?.handleKeyUp?.(event) ?? false;
  }

  clearInput() {
    this.level?.getInterface?.("input")?.reset?.();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.abortController.abort();

    const level = this.level;
    this.level = null;
    try {
      level?.destroy();
    } catch (error) {
      console.error("[Skadi] 关卡析构失败：", error);
    }

    this.ui?.cancelPointer();
    this.ui = null;
    this.backButton = null;
    this.layout = null;
  }

  #setStatus(status) {
    this.status = status;
    this.onLevelStatus?.(status, this.levelId);
    if (status === "loading") this.onAnnounce?.("正在载入关卡。");
    else if (status === "ready") this.onAnnounce?.("已进入关卡。");
    else if (status === "error") this.onAnnounce?.("关卡加载失败。");
  }

  #drawLoading(ctx, frame) {
    const m = this.layout;
    if (!m) return;
    const { centerX, centerY, compact } = m;
    const reduce = frame.reducedMotion;
    const time = reduce ? 0 : frame.elapsed;

    ctx.save();
    const radius = compact ? 24 : 28;
    const iconY = centerY - (compact ? 14 : 18);

    // 战术双环准星加载指示器。
    ctx.strokeStyle = "rgba(126, 198, 218, 0.2)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(centerX, iconY, radius, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = "rgba(167, 232, 244, 0.94)";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "butt";
    ctx.shadowColor = "rgba(93, 197, 222, 0.65)";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(centerX, iconY, radius, time * 1.9, time * 1.9 + Math.PI * 0.58);
    ctx.stroke();

    ctx.strokeStyle = COLORS.crimson;
    ctx.lineWidth = 1.8;
    ctx.shadowColor = "rgba(239, 96, 118, 0.72)";
    ctx.beginPath();
    ctx.arc(centerX, iconY, radius - 6, -time * 1.3, -time * 1.3 + Math.PI * 0.36);
    ctx.stroke();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;

    drawEyebrowTag(ctx, "LOADING // DEPLOYING", centerX, centerY + (compact ? 26 : 30), {
      fontSize: compact ? 9 : 10,
      spacing: 1.8,
      tickLength: 8,
      tickGap: 6,
    });

    const statusSize = compact ? 18 : 22;
    ctx.font = `700 ${statusSize}px ${FONTS.display}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const statusM = measureSpacedText(ctx, "正在载入关卡", statusSize * 0.14);
    drawChiseledSpacedText(
      ctx,
      statusM.glyphs,
      statusM.widths,
      centerX - statusM.total / 2,
      centerY + (compact ? 58 : 66),
      statusSize * 0.14,
      { fontSize: statusSize, shadowBlur: 10, shadowOffsetY: 3, bevelWidth: 2.2 },
    );

    if (this.metadata?.title) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(162, 208, 222, 0.8)";
      ctx.font = `400 ${compact ? 12 : 14}px ${FONTS.ui}`;
      ctx.fillText(this.metadata.title, centerX, centerY + (compact ? 84 : 96));
    }
    ctx.restore();
  }

  #drawError(ctx) {
    const m = this.layout;
    if (!m) return;
    const { centerX, centerY, compact } = m;
    const panelWidth = Math.min(this.width - 40, compact ? 324 : 436);
    const panelHeight = compact ? 162 : 178;
    const x = centerX - panelWidth / 2;
    const y = centerY - panelHeight / 2;

    ctx.save();
    chamferRectPath(ctx, x, y, panelWidth, panelHeight, 14);
    ctx.fillStyle = "rgba(6, 22, 34, 0.86)";
    ctx.fill();
    ctx.strokeStyle = "rgba(239, 96, 118, 0.48)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    chamferRectPath(ctx, x + 4.5, y + 4.5, panelWidth - 9, panelHeight - 9, 10);
    ctx.strokeStyle = "rgba(239, 96, 118, 0.16)";
    ctx.lineWidth = 0.8;
    ctx.stroke();

    drawCornerBrackets(ctx, x, y, panelWidth, panelHeight, 5, 11, "rgba(239, 130, 148, 0.65)", 1.35);
    ctx.fillStyle = COLORS.crimson;
    ctx.fillRect(x + 1, y + 26, 3, panelHeight - 52);

    drawEyebrowTag(ctx, "ERROR // ABORTED", centerX, y + 30, {
      fontSize: 9.5,
      spacing: 2,
      color: "rgba(244, 150, 166, 0.9)",
      tickColor: "rgba(239, 96, 118, 0.72)",
      tickLength: 9,
      tickGap: 7,
    });

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffe6eb";
    ctx.font = `700 ${compact ? 19 : 22}px ${FONTS.display}`;
    ctx.fillText("关卡加载失败", centerX, y + 66);
    ctx.fillStyle = "rgba(182, 216, 228, 0.84)";
    ctx.font = `400 ${compact ? 12 : 13.5}px ${FONTS.ui}`;
    ctx.fillText("请检查关卡配置后返回选关重试", centerX, y + 100);
    if (this.error?.message) {
      ctx.fillStyle = "rgba(143, 186, 200, 0.76)";
      ctx.font = `400 ${compact ? 11 : 12}px ${FONTS.mono}`;
      ctx.fillText(truncateText(ctx, this.error.message, panelWidth - 44), centerX, y + 132);
    }
    ctx.restore();
  }

  #drawEmptyLevel(ctx) {
    const m = this.layout;
    if (!m) return;
    const { centerX, panel, compact } = m;
    const { x, y, w, h } = panel;
    const meta = this.metadata;
    const cut = compact ? 14 : 18;

    ctx.save();
    chamferRectPath(ctx, x, y, w, h, cut);
    const fill = ctx.createLinearGradient(x, y, x + w, y + h);
    fill.addColorStop(0, "rgba(10, 34, 48, 0.62)");
    fill.addColorStop(1, "rgba(3, 14, 24, 0.74)");
    ctx.fillStyle = fill;
    ctx.fill();

    // 战术斜纹与超大空心水印。
    ctx.save();
    chamferRectPath(ctx, x, y, w, h, cut);
    ctx.clip();
    drawTacticalHatch(ctx, x, y, w, h, { count: 6, step: 12, color: "rgba(130, 216, 232, 0.045)" });
    drawHollowWatermark(ctx, (meta.badge || "STAGE 00").toUpperCase(), centerX, y + h * 0.5, {
      fontSize: clamp(w * 0.145, 42, 86),
      spacing: clamp(w * 0.018, 6, 12),
      color: "rgba(130, 216, 232, 0.075)",
      lineWidth: 1,
    });
    ctx.restore();

    // 双色斜切边框 + 内层细线画框。
    const border = ctx.createLinearGradient(x, y, x + w, y + h);
    border.addColorStop(0, "rgba(218, 247, 255, 0.44)");
    border.addColorStop(0.55, "rgba(116, 206, 228, 0.24)");
    border.addColorStop(1, "rgba(239, 96, 118, 0.34)");
    chamferRectPath(ctx, x + 0.6, y + 0.6, w - 1.2, h - 1.2, Math.max(0, cut - 0.6));
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.15;
    ctx.stroke();

    chamferRectPath(ctx, x + 5, y + 5, w - 10, h - 10, Math.max(0, cut - 4.5));
    ctx.strokeStyle = "rgba(155, 222, 238, 0.14)";
    ctx.lineWidth = 0.8;
    ctx.stroke();

    drawCornerBrackets(ctx, x, y, w, h, 5, compact ? 11 : 15, "rgba(218, 248, 255, 0.46)", 1.4);

    // 左侧绯红强调条。
    ctx.save();
    ctx.fillStyle = COLORS.crimson;
    ctx.shadowColor = "rgba(239, 96, 118, 0.72)";
    ctx.shadowBlur = 10;
    const barH = Math.max(28, h * 0.32);
    ctx.fillRect(x + 1, y + (h - barH) / 2, 3, barH);
    ctx.restore();

    // 等宽英文眉标。
    const badgeTag = `${(meta.badge || "LEVEL").toUpperCase()} // SANDBOX`;
    drawEyebrowTag(ctx, badgeTag, centerX, y + h * 0.22, {
      fontSize: compact ? 9.5 : 11,
      spacing: compact ? 1.4 : 2.2,
      tickLength: compact ? 8 : 12,
      tickGap: compact ? 6 : 8,
    });

    // T1 铭刻金属关卡标题。
    const titleSize = clamp(w * 0.095, compact ? 28 : 36, compact ? 38 : 54);
    ctx.font = `700 ${titleSize}px ${FONTS.display}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const titleM = measureSpacedText(ctx, meta.title, titleSize * 0.12);
    drawChiseledSpacedText(
      ctx,
      titleM.glyphs,
      titleM.widths,
      centerX - titleM.total / 2,
      y + h * 0.54,
      titleSize * 0.12,
      {
        fontSize: titleSize,
        shadowBlur: 14,
        shadowOffsetY: 4,
      },
    );

    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(182, 218, 230, 0.84)";
    ctx.font = `400 ${compact ? 13 : 15}px ${FONTS.ui}`;
    ctx.fillText(meta.description, centerX, y + h * 0.69);

    drawBladeDivider(ctx, centerX, y + h * 0.77, compact ? 52 : 76, compact ? 2.6 : 3.2, 8, 1.1);

    if (!compact) {
      ctx.fillStyle = "rgba(149, 200, 214, 0.72)";
      ctx.font = `400 11.5px ${FONTS.mono}`;
      ctx.fillText("// 空关卡已进入 · 当前没有可交互内容", centerX, y + h * 0.9);
    }
    ctx.restore();
  }

  #drawStageBadge(ctx) {
    const m = this.layout;
    if (!m || !this.metadata) return;
    const { backButton, compact, side } = m;
    const badgeW = compact ? 154 : 186;
    const badgeH = backButton.h;
    const x = this.width - side - badgeW;
    const y = backButton.y;
    if (x < backButton.x + backButton.w + 12) return;

    ctx.save();
    chamferRectPath(ctx, x, y, badgeW, badgeH, 8);
    ctx.fillStyle = "rgba(6, 22, 34, 0.84)";
    ctx.fill();
    ctx.strokeStyle = "rgba(154, 218, 236, 0.38)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = COLORS.crimson;
    ctx.fillRect(x + badgeW - 3.5, y + 10, 2.5, Math.max(12, badgeH - 20));

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${compact ? 8.5 : 9.5}px ${FONTS.mono}`;
    ctx.fillStyle = "rgba(130, 216, 232, 0.86)";
    ctx.fillText(
      (this.metadata.badge || "LEVEL").toUpperCase(),
      x + badgeW - 14,
      y + badgeH * 0.31,
    );

    ctx.font = `700 ${compact ? 12.5 : 14}px ${FONTS.ui}`;
    ctx.fillStyle = "#f2fcff";
    ctx.fillText(
      truncateText(ctx, this.metadata.title || this.levelId, badgeW - 26),
      x + badgeW - 14,
      y + badgeH * 0.69,
    );
    ctx.restore();
  }
}

function createLevelPageLayout(width, height) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const compact = w < 720 || h < 600;
  const side = compact ? 20 : clamp(w * 0.035, 36, 56);
  const backButton = {
    x: side,
    y: compact ? 16 : clamp(h * 0.038, 26, 44),
    w: compact ? 122 : 132,
    h: compact ? 42 : 46,
  };

  const centerX = w / 2;
  const centerY = h * 0.545;
  const panelWidth = Math.min(w - (compact ? 32 : 96), compact ? 360 : 620);
  const panelHeight = compact ? clamp(h * 0.3, 196, 248) : clamp(h * 0.36, 236, 300);
  const panel = {
    x: centerX - panelWidth / 2,
    y: centerY - panelHeight / 2,
    w: panelWidth,
    h: panelHeight,
  };

  return { width: w, height: h, compact, side, backButton, centerX, centerY, panel };
}

function truncateText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let value = text;
  while (value.length > 1 && ctx.measureText(`${value}…`).width > maxWidth) {
    value = value.slice(0, -1);
  }
  return `${value}…`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
