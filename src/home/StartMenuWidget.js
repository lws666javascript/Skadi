import { HOME_COPY } from "../content.js";
import { chamferRectPath } from "../ui/theme.js";
import { ActionButton } from "../ui/widgets.js";

const OPEN_DURATION = 0.26;

/**
 * 主页核心菜单：
 * - 主按钮「开始游戏」负责展开/收起二级菜单；
 * - 二级菜单里的「选择关卡」沿用原本的 levels 动作，由 GameApp 带去关卡选择页。
 */
export class StartMenuWidget {
  constructor() {
    this.startButton = new ActionButton({
      id: "start",
      label: HOME_COPY.start,
      icon: "spark",
      variant: "primary",
      eyebrow: "DEPLOY // 01",
    });
    this.levelsButton = new ActionButton({
      id: "levels",
      label: HOME_COPY.levels,
      icon: "levels",
      variant: "menu",
      meta: "01",
    });
    this.metrics = null;
    this.open = false;
    this.progress = 0;
  }

  get isOpen() {
    return this.open;
  }

  setOpen(open) {
    const next = Boolean(open);
    if (next === this.open) return false;
    this.open = next;
    return true;
  }

  layout(metrics) {
    this.metrics = metrics.menu;
    this.startButton.setRect(this.metrics.start);
    this.levelsButton.setRect(this.metrics.submenu.item);
  }

  update(deltaSeconds, reducedMotion) {
    const target = this.open ? 1 : 0;
    if (this.progress === target) return;
    if (reducedMotion) {
      this.progress = target;
      return;
    }
    const step = Math.max(0, deltaSeconds) / OPEN_DURATION;
    this.progress = this.open
      ? Math.min(1, this.progress + step)
      : Math.max(0, this.progress - step);
  }

  hitTest(x, y) {
    if (!this.metrics) return null;
    const startHit = this.startButton.hitTest(x, y);
    if (startHit) return startHit;
    if (this.open && this.progress > 0.55) {
      return this.levelsButton.hitTest(x, y);
    }
    return null;
  }

  containsPoint(x, y) {
    if (!this.metrics) return false;
    if (this.startButton.hitTest(x, y)) return true;
    if (!this.open) return false;
    const panel = this.metrics.submenu.panel;
    return x >= panel.x && y >= panel.y && x <= panel.x + panel.w && y <= panel.y + panel.h;
  }

  draw(ctx, now, state) {
    if (!this.metrics) return;
    const eased = smoothstep(this.progress);
    const { start, submenu } = this.metrics;

    this.startButton.draw(ctx, now, state);
    this.#drawDisclosure(ctx, start, eased, state);

    if (this.progress > 0.001) {
      const slideY = (1 - eased) * 10;
      ctx.save();
      ctx.globalAlpha = eased;
      ctx.translate(0, slideY);
      this.#drawConnectorRail(ctx, submenu.panel, start);
      this.#drawTray(ctx, submenu.panel);
      this.levelsButton.draw(ctx, now, state);
      ctx.restore();
    }
  }

  #drawConnectorRail(ctx, panel, start) {
    const railX = panel.x + 12.5;
    const bottomY = start.y - 1;
    const topY = panel.y + panel.h;
    if (bottomY <= topY) return;

    ctx.save();
    ctx.strokeStyle = "rgba(239, 96, 118, 0.58)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(railX, topY);
    ctx.lineTo(railX, bottomY);
    ctx.stroke();
    ctx.restore();
  }

  #drawTray(ctx, panel) {
    const cut = 9;
    const fill = ctx.createLinearGradient(0, panel.y, 0, panel.y + panel.h);
    fill.addColorStop(0, "rgba(11, 35, 50, 0.96)");
    fill.addColorStop(1, "rgba(4, 17, 27, 0.97)");

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.52)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 9;
    chamferRectPath(ctx, panel.x, panel.y, panel.w, panel.h, cut);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();

    const border = ctx.createLinearGradient(panel.x, panel.y, panel.x + panel.w, panel.y + panel.h);
    border.addColorStop(0, "rgba(216, 246, 255, 0.5)");
    border.addColorStop(0.55, "rgba(128, 204, 224, 0.28)");
    border.addColorStop(1, "rgba(239, 96, 118, 0.34)");
    chamferRectPath(ctx, panel.x + 0.5, panel.y + 0.5, panel.w - 1, panel.h - 1, Math.max(0, cut - 0.5));
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  #drawDisclosure(ctx, rect, progress, state) {
    const hovered = state.hoveredId === this.startButton.id;
    const pressed = state.pressedId === this.startButton.id;
    const hoverT = state.hoverAmount ? state.hoverAmount(this.startButton.id) : hovered ? 1 : 0;
    const offsetY = pressed ? 1.4 : -hoverT * 1.4;
    const cx = rect.x + rect.w - Math.min(27, rect.w * 0.09);
    const cy = rect.y + offsetY + rect.h / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI * progress);
    ctx.globalAlpha = 0.82 + hoverT * 0.18;
    ctx.strokeStyle = hoverT > 0.3 ? "#ffffff" : "#9fe0ee";
    ctx.lineWidth = 1.65;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-4.4, -2.3);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(4.4, -2.3);
    ctx.stroke();
    ctx.restore();
  }
}

function smoothstep(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}
