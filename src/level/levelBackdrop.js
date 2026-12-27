const TAU = Math.PI * 2;

/**
 * 关卡页面共用的深海背景（关卡选择页与关卡内页面共用，与主页代码隔离）。
 * 只画氛围底色、地面透视网格与少量星尘，不承载任何玩法。
 */
export function drawLevelBackdrop(ctx, width, height) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  ctx.save();

  const base = ctx.createLinearGradient(0, 0, w * 0.85, h);
  base.addColorStop(0, "#04141f");
  base.addColorStop(0.4, "#082432");
  base.addColorStop(0.74, "#04141d");
  base.addColorStop(1, "#02090f");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  let glow = ctx.createRadialGradient(w * 0.08, -h * 0.08, 0, w * 0.08, -h * 0.08, Math.max(w * 0.62, h * 0.8));
  glow.addColorStop(0, "rgba(61, 152, 176, 0.22)");
  glow.addColorStop(0.48, "rgba(32, 101, 124, 0.08)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  glow = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.42, Math.min(w, h) * 0.48);
  glow.addColorStop(0, "rgba(65, 158, 183, 0.12)");
  glow.addColorStop(0.52, "rgba(38, 106, 131, 0.05)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  glow = ctx.createRadialGradient(w * 0.96, h * 0.98, 0, w * 0.96, h * 0.98, Math.max(w * 0.5, h * 0.64));
  glow.addColorStop(0, "rgba(78, 37, 62, 0.22)");
  glow.addColorStop(0.46, "rgba(26, 40, 69, 0.10)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // 低处的透视地面：让它看起来像一块尚未放置内容的空场。
  const horizonY = h * 0.69;
  const vanishX = w * 0.5;
  ctx.save();
  const gridFade = ctx.createLinearGradient(0, horizonY, 0, h);
  gridFade.addColorStop(0, "rgba(108, 190, 212, 0)");
  gridFade.addColorStop(0.18, "rgba(108, 190, 212, 0.14)");
  gridFade.addColorStop(1, "rgba(108, 190, 212, 0.06)");
  ctx.strokeStyle = gridFade;
  ctx.lineWidth = 1;
  for (let i = -8; i <= 8; i += 1) {
    const bottomX = vanishX + i * w * 0.13;
    ctx.beginPath();
    ctx.moveTo(vanishX, horizonY);
    ctx.lineTo(bottomX, h);
    ctx.stroke();
  }
  for (let i = 1; i <= 7; i += 1) {
    const t = i / 7;
    const y = horizonY + (h - horizonY) * t * t;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();

  // 一小段地平线光带。
  const horizon = ctx.createLinearGradient(0, 0, w, 0);
  horizon.addColorStop(0, "rgba(137, 213, 229, 0)");
  horizon.addColorStop(0.5, "rgba(137, 213, 229, 0.22)");
  horizon.addColorStop(1, "rgba(137, 213, 229, 0)");
  ctx.strokeStyle = horizon;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(w, horizonY);
  ctx.stroke();

  // 稀疏星尘：用确定性函数生成，避免每次 resize 改变画面分布。
  ctx.save();
  for (let i = 0; i < 46; i += 1) {
    const fx = fract(Math.sin(i * 127.1 + 3.7) * 43758.5453);
    const fy = Math.pow(fract(Math.sin(i * 311.7 + 17.3) * 24634.6345), 1.25) * 0.68;
    const alpha = 0.08 + fract(Math.sin(i * 74.7 + 9.1) * 19473.163) * 0.25;
    ctx.fillStyle = i % 13 === 0
      ? `rgba(238, 112, 131, ${alpha.toFixed(3)})`
      : `rgba(201, 234, 243, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(fx * w, fy * h, 0.45 + (i % 3) * 0.32, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  const vignette = ctx.createRadialGradient(
    w * 0.5,
    h * 0.46,
    Math.min(w, h) * 0.32,
    w * 0.5,
    h * 0.46,
    Math.max(w, h) * 0.78,
  );
  vignette.addColorStop(0, "rgba(0, 2, 5, 0)");
  vignette.addColorStop(0.68, "rgba(0, 3, 6, 0.16)");
  vignette.addColorStop(1, "rgba(0, 2, 5, 0.68)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  ctx.restore();
}

function fract(value) {
  return value - Math.floor(value);
}
