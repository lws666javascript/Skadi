import { HOME_BACKGROUND_FILE, HOME_COPY, MASCOT_ASSET } from "../content.js";
import { CanvasUi } from "../ui/canvasUi.js";
import {
  chamferRectPath,
  COLORS,
  drawCornerBrackets,
  drawEyebrowTag,
  FONTS,
} from "../ui/theme.js";
import { ActionButton, TitleWidget, UtilityStack } from "../ui/widgets.js";
import { HomeBackdrop } from "./backdrop.js";
import { createHomeLayout } from "./layout.js";
import { loadMascot as loadMascotAsset } from "./mascot.js";
import { StartMenuWidget } from "./StartMenuWidget.js";

/**
 * 游戏主页场景。
 * 只负责主页自身的画面与交互；画布、主循环、输入与无障碍容器由 GameApp 提供。
 * 它不导入任何关卡实现，只通过 onAction 回调请求页面切换。
 */
export class HomePage {
  constructor({
    ctx,
    mascotBaseUrl,
    onAction,
    onModelStatus,
    onMascotAction,
    onStartMenuChange,
  }) {
    this.kind = "home";
    this.ctx = ctx;
    this.mascotBaseUrl = mascotBaseUrl;
    this.onAction = onAction ?? null;
    this.onModelStatus = onModelStatus ?? null;
    this.onMascotAction = onMascotAction ?? null;
    this.onStartMenuChange = onStartMenuChange ?? null;

    const backgroundUrl = new URL(HOME_BACKGROUND_FILE, document.baseURI).href;
    this.backdrop = new HomeBackdrop({ backgroundUrl });
    this.ui = new CanvasUi({
      onActivate: (id, source) => this.#handleUiAction(id, source),
    });

    // 核心区域：标题 + 可展开的开始菜单；工具栏：右上角设置入口。
    this.startMenu = new StartMenuWidget();
    this.ui.add(new TitleWidget());
    this.ui.add(this.startMenu);
    this.ui.add(
      new UtilityStack({
        id: "utility",
        children: [
          new ActionButton({
            id: "settings",
            label: HOME_COPY.settings,
            icon: "settings",
            variant: "utility",
          }),
        ],
      }),
    );

    this.layout = null;
    this.width = 0;
    this.height = 0;
    this.mascot = null;
    this.modelStatus = "loading";
    this.modelError = null;
    this.loadController = null;
    this.started = false;
    this.destroyed = false;
  }

  getAccessibleMarkup() {
    const expanded = Boolean(this.startMenu?.isOpen);
    return `
      <h1>${HOME_COPY.title}</h1>
      <div role="group" aria-label="核心功能">
        <button type="button" data-ui-action="start" aria-expanded="${expanded}" aria-controls="home-start-submenu">${HOME_COPY.start}</button>
        <div id="home-start-submenu" role="group" aria-label="开始游戏选项"${expanded ? "" : " hidden"}>
          <button type="button" data-ui-action="levels">${HOME_COPY.levels}</button>
        </div>
      </div>
      <button type="button" data-ui-action="settings">${HOME_COPY.settings}</button>
    `;
  }

  enter() {
    if (this.started) return;
    this.started = true;
    this.loadMascot(this.mascotBaseUrl);
  }

  async loadMascot(baseUrl = this.mascotBaseUrl) {
    if (this.destroyed) return null;
    this.loadController?.abort();
    const controller = new AbortController();
    this.loadController = controller;
    this.modelError = null;
    this.onMascotAction?.("");
    this.#setModelStatus("loading");

    try {
      const mascot = await loadMascotAsset({
        ctx: this.ctx,
        baseUrl,
        signal: controller.signal,
      });
      if (controller.signal.aborted || this.destroyed) return null;

      if (this.layout) mascot.setViewport(this.layout.mascot);
      mascot.onActionChange = (name) => {
        this.onMascotAction?.(name);
      };
      this.mascot = mascot;
      this.onMascotAction?.(mascot.currentAction?.name ?? "");
      this.#setModelStatus("ready");
      console.info(
        `[Skadi] 主页吉祥物已加载：${MASCOT_ASSET.directory}${MASCOT_ASSET.skeleton}（Spine 3.8）。`,
      );
      return mascot;
    } catch (error) {
      if (error?.name === "AbortError" || this.destroyed) return null;
      this.mascot = null;
      this.modelError = error;
      this.#setModelStatus("error");
      console.error("[Skadi] 主页吉祥物加载失败：", error);
      return null;
    } finally {
      if (this.loadController === controller) this.loadController = null;
    }
  }

  resize(viewport) {
    if (this.destroyed) return;
    this.width = viewport.width;
    this.height = viewport.height;
    this.layout = createHomeLayout(viewport.width, viewport.height);
    this.ui.layout(this.layout);
    this.backdrop.resize(this.layout, viewport.dpr);
    this.mascot?.setViewport(this.layout.mascot);
    this.ui.pointerMove(-1, -1);
  }

  update(deltaSeconds, frame) {
    this.startMenu?.update(deltaSeconds, frame.reducedMotion);
    this.mascot?.update(deltaSeconds, frame.reducedMotion);
  }

  render(ctx, frame) {
    const layout = this.layout;
    if (!layout) return;

    // 背景 → 水面动效 → 角色 → 尘光 → UI。所有内容都在同一张画布上完成。
    this.backdrop.drawBase(ctx);
    this.backdrop.drawTide(ctx, layout, frame.elapsed, frame.reducedMotion);
    if (this.mascot) this.mascot.draw(ctx);
    else if (this.modelStatus === "error") this.#drawModelError(ctx, layout);
    this.backdrop.drawDust(ctx, layout, frame.elapsed, frame.reducedMotion);
    this.ui.draw(ctx, frame.now, { reducedMotion: frame.reducedMotion });
  }

  pointerMove(x, y) {
    this.ui.pointerMove(x, y);
  }

  pointerDown(x, y) {
    if (this.startMenu?.isOpen && !this.startMenu.containsPoint(x, y)) {
      this.setStartMenuOpen(false);
      this.ui.pointerMove(-1, -1);
    }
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

  setStartMenuOpen(open) {
    if (!this.startMenu?.setOpen(open)) return false;
    this.onStartMenuChange?.(this.startMenu.isOpen);
    return true;
  }

  handleEscape() {
    if (!this.startMenu?.isOpen) return false;
    this.setStartMenuOpen(false);
    this.ui.pointerMove(-1, -1);
    return true;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.loadController?.abort();
    this.loadController = null;
    this.ui?.cancelPointer();
    this.mascot = null;
    this.modelError = null;
    this.startMenu = null;
    this.ui = null;
    this.backdrop?.destroy();
    this.backdrop = null;
    this.layout = null;
  }

  #drawModelError(ctx, layout) {
    const cx = layout.mascot.cx;
    const cy = layout.mascot.cy - 4;
    const boxWidth = Math.min(316, layout.width - 40);
    const boxHeight = 104;
    const x = cx - boxWidth / 2;
    const y = cy - boxHeight / 2;

    ctx.save();
    chamferRectPath(ctx, x, y, boxWidth, boxHeight, 12);
    ctx.fillStyle = "rgba(6, 22, 34, 0.84)";
    ctx.fill();
    ctx.strokeStyle = "rgba(239, 96, 118, 0.46)";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    drawCornerBrackets(ctx, x, y, boxWidth, boxHeight, 4, 9, "rgba(239, 130, 148, 0.62)", 1.3);
    ctx.fillStyle = COLORS.crimson;
    ctx.fillRect(x + 1, y + 18, 2.5, boxHeight - 36);

    drawEyebrowTag(ctx, "ALERT // 263", cx, y + 22, {
      fontSize: 9.5,
      spacing: 1.8,
      color: "rgba(244, 150, 166, 0.88)",
      tickColor: "rgba(239, 96, 118, 0.72)",
      tickLength: 8,
      tickGap: 6,
    });

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffe6eb";
    ctx.font = `700 16px ${FONTS.ui}`;
    ctx.fillText("角色加载失败", cx, cy + 4);
    ctx.fillStyle = "rgba(181, 212, 223, 0.82)";
    ctx.font = `400 11.5px ${FONTS.mono}`;
    ctx.fillText("CHECK 263_SKADI MODEL ASSET", cx, cy + 28);
    ctx.restore();
  }

  #setModelStatus(status) {
    this.modelStatus = status;
    this.onModelStatus?.(status);
  }

  #handleUiAction(id, source) {
    if (id === "start") {
      this.setStartMenuOpen(!this.startMenu.isOpen);
    }
    // 统一向 GameApp 上报（包括 start 的展开事件）；levels 会路由到关卡选择页。
    this.onAction?.(id, source);
  }
}
