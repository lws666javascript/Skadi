import { clamp } from "../ui/theme.js";

const TAU = Math.PI * 2;

function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function wrap01(value) {
  return ((value % 1) + 1) % 1;
}

/**
 * 主页深海氛围背景：
 * - 有生成背景图时，以 cover 方式铺满并按页面比例选择取景，再叠加可读性遮罩；
 * - 图片加载失败时自动回退到完整的程序绘制背景；
 * - 静态图层（图片、光环、暗角和可读性渐变）预渲染到离屏 Canvas，每帧只贴一次；
 * - 动态部分仅限于低成本的潮汐涟漪、微粒与轻雨，全部在 Canvas 内完成。
 */
export class HomeBackdrop {
  constructor({ backgroundUrl = null } = {}) {
    this.layer = document.createElement("canvas");
    this.metrics = null;
    this.dpr = 1;
    this.motes = createMotes();
    this.destroyed = false;
    this.backgroundImage = null;
    this.backgroundReady = false;
    this.backgroundFailed = false;

    if (backgroundUrl) {
      const image = new Image();
      image.decoding = "async";
      this.backgroundImage = image;
      image.onload = () => {
        if (this.destroyed) return;
        this.backgroundReady = true;
        this.#rebuildLayer();
      };
      image.onerror = () => {
        if (this.destroyed) return;
        this.backgroundFailed = true;
        console.warn("[Skadi] 主页背景图加载失败，已回退到程序绘制背景。");
      };
      image.src = backgroundUrl;
    }
  }

  resize(metrics, dpr) {
    this.metrics = metrics;
    this.dpr = dpr;
    this.#rebuildLayer();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.backgroundImage) {
      this.backgroundImage.onload = null;
      this.backgroundImage.onerror = null;
    }
    this.backgroundImage = null;
    this.backgroundReady = false;
    this.metrics = null;
    this.layer.width = 0;
    this.layer.height = 0;
  }

  #rebuildLayer() {
    if (this.destroyed || !this.metrics) return;
    const metrics = this.metrics;
    const pixelWidth = Math.max(1, Math.round(metrics.width * this.dpr));
    const pixelHeight = Math.max(1, Math.round(metrics.height * this.dpr));
    this.layer.width = pixelWidth;
    this.layer.height = pixelHeight;
    const ctx = this.layer.getContext("2d");
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, metrics.width, metrics.height);
    this.#paint(ctx, metrics);
  }

  drawBase(ctx) {
    if (!this.metrics) return;
    ctx.drawImage(this.layer, 0, 0, this.metrics.width, this.metrics.height);
  }

  drawTide(ctx, metrics, time, reducedMotion) {
    const { cx, floorY } = metrics.mascot;
    const haloRadius = metrics.halo.radius;
    const baseRadius = Math.min(haloRadius * 0.88, metrics.mascot.region.w * 0.34);

    ctx.save();
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i += 1) {
      const progress = reducedMotion ? i * 0.26 : wrap01(time * 0.055 + i / 3);
      const radiusX = baseRadius * (0.85 + progress * 0.98);
      const radiusY = Math.max(5, radiusX * 0.15);
      const alpha =
        (1 - progress) * (reducedMotion ? 0.12 : 0.19) * (this.backgroundReady ? 0.62 : 1);
      ctx.strokeStyle = `rgba(139, 215, 231, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(cx, floorY + radiusY * 0.12, radiusX, radiusY, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawDust(ctx, metrics, time, reducedMotion) {
    const { width, height } = metrics;
    const t = reducedMotion ? 0 : time;

    ctx.save();
    for (const mote of this.motes) {
      const y = wrap01(mote.y - t * mote.speed);
      const x = wrap01(
        mote.x + Math.sin(t * mote.sway + mote.phase) * mote.swayAmp + t * 0.0012,
      );
      const edge = clamp(Math.min(y * 9, (1 - y) * 9, x * 9, (1 - x) * 9), 0, 1);
      const twinkle = reducedMotion
        ? 0.88
        : 0.68 + 0.32 * Math.sin(t * mote.twinkle + mote.phase);
      ctx.globalAlpha = mote.alpha * edge * twinkle * (this.backgroundReady ? 0.78 : 1);
      ctx.fillStyle = mote.tint;
      ctx.beginPath();
      ctx.arc(x * width, y * height, mote.r, 0, TAU);
      ctx.fill();
      if (mote.r > 1.35) {
        ctx.globalAlpha *= 0.22;
        ctx.beginPath();
        ctx.arc(x * width, y * height, mote.r * 2.25, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /**
   * 生成背景图 + 可读性遮罩。
   * 取景不是简单居中裁切：竖屏会偏向右侧的虎鲸剪影，横屏保留海平线。
   */
  #paintGeneratedBackdrop(ctx, metrics) {
    const { width: w, height: h, mascot } = metrics;
    const image = this.backgroundImage;
    if (!image) return;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    drawCoverImage(ctx, image, w, h);

    // 统一成偏冷的深海色调。
    let overlay = ctx.createLinearGradient(0, 0, w * 0.8, h);
    overlay.addColorStop(0, "rgba(3, 15, 25, 0.2)");
    overlay.addColorStop(0.48, "rgba(3, 17, 28, 0.07)");
    overlay.addColorStop(1, "rgba(2, 9, 16, 0.18)");
    ctx.fillStyle = overlay;
    ctx.fillRect(0, 0, w, h);

    // 顶部压暗：标题与设置按钮的对比度来自这里。
    overlay = ctx.createLinearGradient(0, 0, 0, h * 0.38);
    overlay.addColorStop(0, "rgba(1, 7, 12, 0.66)");
    overlay.addColorStop(0.55, "rgba(1, 8, 14, 0.3)");
    overlay.addColorStop(1, "rgba(1, 8, 14, 0)");
    ctx.fillStyle = overlay;
    ctx.fillRect(0, 0, w, h * 0.38);

    // 底部压暗：托住主按钮与展开的二级菜单，同时保留两侧的海面亮点。
    overlay = ctx.createLinearGradient(0, h * 0.4, 0, h);
    overlay.addColorStop(0, "rgba(1, 7, 13, 0)");
    overlay.addColorStop(0.42, "rgba(1, 7, 13, 0.28)");
    overlay.addColorStop(0.76, "rgba(1, 7, 13, 0.65)");
    overlay.addColorStop(1, "rgba(1, 5, 9, 0.92)");
    ctx.fillStyle = overlay;
    ctx.fillRect(0, h * 0.4, w, h * 0.6);

    // 左右渐暗，把视线拉回中央。
    overlay = ctx.createLinearGradient(0, 0, w, 0);
    overlay.addColorStop(0, "rgba(1, 7, 12, 0.4)");
    overlay.addColorStop(0.14, "rgba(1, 7, 12, 0.12)");
    overlay.addColorStop(0.5, "rgba(1, 7, 12, 0)");
    overlay.addColorStop(0.86, "rgba(1, 7, 12, 0.12)");
    overlay.addColorStop(1, "rgba(1, 7, 12, 0.42)");
    ctx.fillStyle = overlay;
    ctx.fillRect(0, 0, w, h);

    // 角色身后的椭圆压暗层：让深色衣服和银发从海浪高光里分离出来。
    const rx = Math.min(Math.max(mascot.region.w * 0.52, 230), w * 0.62);
    const ry = Math.min(Math.max(mascot.region.h * 0.62, 260), h * 0.62);
    ctx.save();
    ctx.translate(mascot.cx, mascot.cy);
    ctx.scale(rx, ry);
    const focus = ctx.createRadialGradient(0, 0, 0.12, 0, 0, 1);
    focus.addColorStop(0, "rgba(1, 9, 16, 0.38)");
    focus.addColorStop(0.58, "rgba(1, 9, 16, 0.18)");
    focus.addColorStop(1, "rgba(1, 9, 16, 0)");
    ctx.fillStyle = focus;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  #paint(ctx, metrics) {
    const { width: w, height: h, halo, mascot } = metrics;

    let gradient;
    if (this.backgroundReady) {
      this.#paintGeneratedBackdrop(ctx, metrics);
    } else {
      // 1. 深海底色：从偏青的上缘过渡到近乎墨黑的下缘。
      gradient = ctx.createLinearGradient(0, 0, w * 0.22, h);
      gradient.addColorStop(0, "#061722");
      gradient.addColorStop(0.33, "#082130");
      gradient.addColorStop(0.65, "#051824");
      gradient.addColorStop(1, "#020a10");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);

      // 2. 左上冷光。
      gradient = ctx.createRadialGradient(
        w * 0.08,
        -h * 0.07,
        0,
        w * 0.08,
        -h * 0.07,
        Math.max(w * 0.62, h * 0.82),
      );
      gradient.addColorStop(0, "rgba(57, 145, 169, 0.24)");
      gradient.addColorStop(0.46, "rgba(31, 94, 117, 0.09)");
      gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);

      // 3. 右下一点点紫红与靛蓝，回应角色的红瞳与深海蓝。
      gradient = ctx.createRadialGradient(
        w * 0.96,
        h * 1.02,
        0,
        w * 0.96,
        h * 1.02,
        Math.max(w * 0.52, h * 0.64),
      );
      gradient.addColorStop(0, "rgba(83, 37, 64, 0.22)");
      gradient.addColorStop(0.46, "rgba(26, 40, 69, 0.12)");
      gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);

      // 4. 背景深处的星尘与几颗十字微光。
      const random = createRandom(0xc0ffee);
      ctx.save();
      for (let i = 0; i < 92; i += 1) {
        const x = random() * w;
        const y = Math.pow(random(), 1.18) * h * 0.88;
        const radius = 0.35 + random() * 1.15;
        const warm = random() < 0.07;
        const alpha = 0.08 + random() * 0.26;
        ctx.fillStyle = warm
          ? `rgba(242, 151, 166, ${alpha.toFixed(3)})`
          : `rgba(195, 230, 240, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, TAU);
        ctx.fill();
      }
      for (let i = 0; i < 6; i += 1) {
        const x = w * (0.12 + random() * 0.76);
        const y = h * (0.07 + random() * 0.5);
        const arm = 2.2 + random() * 3.2;
        ctx.strokeStyle = "rgba(208, 239, 247, 0.28)";
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(x - arm, y);
        ctx.lineTo(x + arm, y);
        ctx.moveTo(x, y - arm);
        ctx.lineTo(x, y + arm);
        ctx.stroke();
      }
      ctx.restore();

      // 5. 右上洒下的两束极淡冷光。
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      paintShaft(ctx, w, h, 0.93, -0.06, 0.58, 0.8, 0.105, 0.23, 0.05);
      paintShaft(ctx, w, h, 0.73, -0.1, 0.4, 0.82, 0.05, 0.12, 0.04);
      ctx.restore();
    }

    // 6. 角色身后的潮汐光环。生成图上降低存在感，避免遮住海面质感。
    ctx.save();
    if (this.backgroundReady) ctx.globalAlpha = 0.62;
    const { cx, cy, radius } = halo;
    gradient = ctx.createRadialGradient(cx, cy, radius * 0.58, cx, cy, radius * 1.75);
    gradient.addColorStop(0, "rgba(74, 169, 193, 0.17)");
    gradient.addColorStop(0.5, "rgba(42, 116, 140, 0.075)");
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.75, 0, TAU);
    ctx.fill();

    gradient = ctx.createRadialGradient(
      cx - radius * 0.3,
      cy - radius * 0.35,
      radius * 0.04,
      cx,
      cy,
      radius,
    );
    gradient.addColorStop(0, "rgba(128, 198, 213, 0.14)");
    gradient.addColorStop(0.48, "rgba(32, 90, 110, 0.13)");
    gradient.addColorStop(0.86, "rgba(8, 29, 41, 0.23)");
    gradient.addColorStop(1, "rgba(5, 22, 33, 0.07)");
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.fillStyle = gradient;
    ctx.fill();

    // 圆盘内部极淡的雾带与水纹，给光环一点“深海月面”的质感。
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 1, 0, TAU);
    ctx.clip();
    gradient = ctx.createLinearGradient(0, cy - radius * 0.28, 0, cy + radius * 0.36);
    gradient.addColorStop(0, "rgba(150, 217, 231, 0)");
    gradient.addColorStop(0.52, "rgba(150, 217, 231, 0.065)");
    gradient.addColorStop(1, "rgba(150, 217, 231, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(cx - radius, cy - radius * 0.32, radius * 2, radius * 0.72);
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.ellipse(
        cx,
        cy + radius * (0.08 + i * 0.16),
        radius * (0.82 - i * 0.12),
        radius * (0.16 + i * 0.025),
        -0.1,
        0.06,
        Math.PI - 0.06,
      );
      ctx.strokeStyle = `rgba(151, 216, 230, ${0.085 - i * 0.02})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    // 刻度和同心环：像一枚安静的进化刻度盘。
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(123, 193, 211, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 8, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = "rgba(143, 210, 226, 0.26)";
    ctx.setLineDash([1.4, 7.2]);
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.91, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    const tickCount = radius > 190 ? 72 : 48;
    const tickStart = radius + 12;
    for (let i = 0; i < tickCount; i += 1) {
      const angle = (i / tickCount) * TAU - Math.PI / 2;
      const major = i % (tickCount / 8) === 0;
      const inner = tickStart;
      const outer = tickStart + (major ? (radius > 190 ? 8 : 6) : radius > 190 ? 4.5 : 3.5);
      ctx.strokeStyle = major
        ? "rgba(180, 226, 238, 0.42)"
        : "rgba(132, 200, 217, 0.18)";
      ctx.lineWidth = major ? 1.15 : 0.9;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.stroke();
    }
    ctx.restore();

    const rim = ctx.createLinearGradient(cx - radius * 0.8, cy - radius, cx + radius * 0.8, cy + radius);
    rim.addColorStop(0, "rgba(237, 251, 255, 0.76)");
    rim.addColorStop(0.3, "rgba(143, 219, 234, 0.42)");
    rim.addColorStop(0.62, "rgba(57, 118, 137, 0.22)");
    rim.addColorStop(0.87, "rgba(224, 82, 104, 0.34)");
    rim.addColorStop(1, "rgba(239, 107, 126, 0.44)");
    ctx.save();
    ctx.shadowColor = "rgba(105, 204, 224, 0.45)";
    ctx.shadowBlur = 16;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.shadowColor = "rgba(183, 238, 249, 0.7)";
    ctx.shadowBlur = 9;
    ctx.strokeStyle = "rgba(241, 252, 255, 0.64)";
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -2.72, -2.03);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = "rgba(239, 103, 125, 0.56)";
    ctx.lineWidth = 1.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 20, 0.36, 0.77);
    ctx.stroke();
    const markerSize = Math.max(1.9, radius * 0.012);
    // 菱形只落在红色弧线的两端，避免与标题下的装饰菱形重复。
    const markerAngles = [0.36, 0.77, Math.PI + 0.36, Math.PI + 0.77];
    for (let i = 0; i < markerAngles.length; i += 1) {
      const angle = markerAngles[i];
      const distance = radius + 20;
      const x = cx + Math.cos(angle) * distance;
      const y = cy + Math.sin(angle) * distance;
      ctx.globalAlpha = i < 2 ? 0.86 : 0.42;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "rgba(243, 127, 145, 0.9)";
      ctx.fillRect(-markerSize, -markerSize, markerSize * 2, markerSize * 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.restore();

    // 7. 下半部的细浪线。
    ctx.save();
    if (this.backgroundReady) ctx.globalAlpha = 0.58;
    const waveStart = Math.max(mascot.floorY - radius * 0.08, 12);
    for (let i = 0; i < 7; i += 1) {
      const baseY = waveStart + (h + 18 - waveStart) * (i / 6);
      const amplitude = 2.5 + i * 1.15;
      const phase = 0.7 + i * 1.32;
      const alpha = 0.125 - i * 0.012;
      const wave = ctx.createLinearGradient(0, 0, w, 0);
      wave.addColorStop(0, "rgba(125, 198, 217, 0)");
      wave.addColorStop(0.15, `rgba(125, 198, 217, ${(alpha * 0.74).toFixed(3)})`);
      wave.addColorStop(0.5, `rgba(142, 218, 233, ${alpha.toFixed(3)})`);
      wave.addColorStop(0.85, `rgba(125, 198, 217, ${(alpha * 0.74).toFixed(3)})`);
      wave.addColorStop(1, "rgba(125, 198, 217, 0)");
      ctx.strokeStyle = wave;
      ctx.lineWidth = i === 0 ? 1.25 : 1;
      ctx.beginPath();
      for (let step = 0; step <= 72; step += 1) {
        const x = (step / 72) * w;
        const y =
          baseY +
          Math.sin((x / w) * TAU * 1.1 + phase + i * 0.35) * amplitude +
          Math.sin((x / w) * TAU * 2.7 + phase * 0.6) * amplitude * 0.34;
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 8. 脚下柔和的水影。
    ctx.save();
    ctx.translate(mascot.cx, mascot.floorY + 2);
    ctx.scale(1, 0.22);
    const shadowRadius = Math.min(radius * 0.92, mascot.width * 0.44);
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, shadowRadius);
    shadow.addColorStop(0, "rgba(0, 4, 8, 0.66)");
    shadow.addColorStop(0.58, "rgba(0, 5, 10, 0.34)");
    shadow.addColorStop(1, "rgba(0, 5, 10, 0)");
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(0, 0, shadowRadius, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 9. 边缘暗角，把注意力收回到中央角色与操作区。
    const vignette = ctx.createRadialGradient(
      w * 0.5,
      h * 0.46,
      Math.min(w, h) * 0.3,
      w * 0.5,
      h * 0.46,
      Math.max(w, h) * 0.78,
    );
    vignette.addColorStop(0, "rgba(0, 2, 5, 0)");
    vignette.addColorStop(0.66, "rgba(0, 3, 6, 0.17)");
    vignette.addColorStop(1, "rgba(0, 2, 5, 0.7)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawCoverImage(ctx, image, width, height) {
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  if (!sourceWidth || !sourceHeight) return;

  const viewportRatio = width / height;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  // 窄竖屏留出左侧的月光水路；小平板保留一些虎鲸；超宽屏多留海面。
  const anchorX = viewportRatio < 0.62 ? 0.34 : viewportRatio < 0.95 ? 0.42 : 0.5;
  const anchorY = viewportRatio > 2.05 ? 0.56 : 0.52;
  const offsetX = (width - drawWidth) * anchorX;
  const offsetY = (height - drawHeight) * anchorY;
  ctx.drawImage(image, offsetX, offsetY, drawWidth, drawHeight);
}

function paintShaft(ctx, w, h, sx, sy, ex, ey, topWidth, bottomWidth, alpha) {
  const startX = sx * w;
  const startY = sy * h;
  const endX = ex * w;
  const endY = ey * h;
  const dx = endX - startX;
  const dy = endY - startY;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;

  ctx.beginPath();
  ctx.moveTo(startX + nx * w * topWidth * 0.5, startY + ny * w * topWidth * 0.5);
  ctx.lineTo(startX - nx * w * topWidth * 0.5, startY - ny * w * topWidth * 0.5);
  ctx.lineTo(endX - nx * w * bottomWidth * 0.5, endY - ny * w * bottomWidth * 0.5);
  ctx.lineTo(endX + nx * w * bottomWidth * 0.5, endY + ny * w * bottomWidth * 0.5);
  ctx.closePath();

  const gradient = ctx.createLinearGradient(startX, startY, endX, endY);
  gradient.addColorStop(0, `rgba(135, 217, 236, ${alpha})`);
  gradient.addColorStop(0.55, `rgba(103, 186, 211, ${(alpha * 0.34).toFixed(3)})`);
  gradient.addColorStop(1, "rgba(103, 186, 211, 0)");
  ctx.fillStyle = gradient;
  ctx.fill();
}

function createMotes() {
  const random = createRandom(0x5ca571);
  const motes = [];
  for (let i = 0; i < 34; i += 1) {
    const roll = random();
    const tint =
      roll < 0.1
        ? "rgb(239, 112, 130)"
        : roll < 0.55
          ? "rgb(223, 245, 251)"
          : "rgb(137, 221, 238)";
    motes.push({
      x: random(),
      y: random(),
      r: 0.55 + Math.pow(random(), 2.1) * 1.7,
      speed: 0.004 + random() * 0.016,
      sway: 0.22 + random() * 0.6,
      swayAmp: 0.004 + random() * 0.012,
      phase: random() * TAU,
      alpha: 0.13 + random() * 0.34,
      twinkle: 0.5 + random() * 1.3,
      tint,
    });
  }
  return motes;
}
