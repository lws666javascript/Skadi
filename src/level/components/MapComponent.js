import { LevelComponent } from "./LevelComponent.js";

/**
 * 地图组件：负责关卡背景图按 cover 方式适配绘制，并向角色等组件提供统一的地图坐标系与格子尺寸。
 */
export class MapComponent extends LevelComponent {
  constructor(level, options = {}) {
    super(level, options);
    this.tileHeightRatio = options.tileHeightRatio ?? 0.142;
    this.lastFrame = null;
  }

  get image() {
    return this.level?.resources?.backgroundImage ?? null;
  }

  /**
   * 计算背景图在当前视口上的 cover 绘制矩形与单格基准像素高度。
   */
  getMapFrame(viewportWidth, viewportHeight) {
    const w = Math.max(1, viewportWidth);
    const h = Math.max(1, viewportHeight);
    const image = this.image;
    const sourceW = image?.naturalWidth || image?.width || 1280;
    const sourceH = image?.naturalHeight || image?.height || 720;

    const scale = Math.max(w / sourceW, h / sourceH);
    const drawW = sourceW * scale;
    const drawH = sourceH * scale;
    const drawX = (w - drawW) / 2;
    const drawY = (h - drawH) / 2;
    const tileSize = drawH * this.tileHeightRatio;

    return { drawX, drawY, drawW, drawH, tileSize, viewportW: w, viewportH: h };
  }

  /**
   * 把地图归一化坐标 (0..1, 0..1) 转换为屏幕像素坐标。
   */
  mapToScreen(nx, ny, viewportWidth, viewportHeight) {
    const frame = this.getMapFrame(viewportWidth, viewportHeight);
    return {
      x: frame.drawX + frame.drawW * nx,
      y: frame.drawY + frame.drawH * ny,
      tileSize: frame.tileSize,
    };
  }

  render(ctx, frame) {
    if (!ctx || !frame || !Number.isFinite(frame.width) || !Number.isFinite(frame.height)) return;
    const image = this.image;
    const mapFrame = this.getMapFrame(frame.width, frame.height);
    this.lastFrame = mapFrame;

    if (image && (image.naturalWidth || image.width) > 0) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, mapFrame.drawX, mapFrame.drawY, mapFrame.drawW, mapFrame.drawH);

      // 轻微暗角与顶部压暗，让退出按钮和关卡徽标更清晰。
      const topScrim = ctx.createLinearGradient(0, 0, 0, Math.min(120, frame.height * 0.18));
      topScrim.addColorStop(0, "rgba(2, 10, 16, 0.52)");
      topScrim.addColorStop(1, "rgba(2, 10, 16, 0)");
      ctx.fillStyle = topScrim;
      ctx.fillRect(0, 0, frame.width, Math.min(120, frame.height * 0.18));

      const vignette = ctx.createRadialGradient(
        frame.width * 0.5,
        frame.height * 0.5,
        Math.min(frame.width, frame.height) * 0.36,
        frame.width * 0.5,
        frame.height * 0.5,
        Math.max(frame.width, frame.height) * 0.84,
      );
      vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
      vignette.addColorStop(1, "rgba(1, 6, 12, 0.36)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, frame.width, frame.height);
      ctx.restore();
    }
  }
}
