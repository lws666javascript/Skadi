import { spine } from "../vendor/spine-3.8/spine-canvas.js";

const PREFERRED_IDLE_ANIMATIONS = ["Idle", "idle", "Relax", "relax", "Stand", "Default"];

/**
 * 关卡层独立的 Spine 3.8 Canvas 角色封装（不依赖主页代码）。
 * - 测量默认待机动作的视觉包围框，并把脚底中点对齐到局部坐标 (0, 0)；
 * - 支持按目标像素高度动态缩放（例如 1.5 个场景格子高）；
 * - 渲染器在首次 draw(ctx) 时懒创建，便于在纯 Node 环境下测试关卡生命周期。
 */
export class SpineActor {
  constructor({ skeletonData, preferredAnimations = PREFERRED_IDLE_ANIMATIONS }) {
    this.skeletonData = skeletonData;
    this.skeleton = new spine.Skeleton(skeletonData);
    this.skeleton.setToSetupPose();

    const stateData = new spine.AnimationStateData(skeletonData);
    stateData.defaultMix = 0.2;
    this.animationState = new spine.AnimationState(stateData);

    const animName = pickAnimationName(skeletonData, preferredAnimations);
    this.animationName = animName;
    if (animName) {
      this.animationState.setAnimation(0, animName, true);
    }

    this.bounds = measureAnimationBounds(skeletonData, animName);
    this.renderer = null;

    this.animationState.update(0);
    this.animationState.apply(this.skeleton);
    this.skeleton.updateWorldTransform();
  }

  get visualHeight() {
    return Math.max(1, this.bounds.maxY - this.bounds.minY);
  }

  get visualWidth() {
    return Math.max(1, this.bounds.maxX - this.bounds.minX);
  }

  update(deltaSeconds, reducedMotion) {
    if (!reducedMotion && this.animationName) {
      this.animationState.update(Math.max(0, deltaSeconds));
    }
    this.animationState.apply(this.skeleton);
    this.skeleton.updateWorldTransform();
  }

  /**
   * 在指定脚底世界坐标 (footX, footY) 绘制角色，总视觉高度约为 targetHeight。
   */
  draw(ctx, footX, footY, targetHeight, { facing = 1 } = {}) {
    if (!this.renderer) {
      this.renderer = new spine.canvas.SkeletonRenderer(ctx);
      this.renderer.triangleRendering = true;
    }

    const scale = targetHeight / this.visualHeight;
    const anchorX = (this.bounds.minX + this.bounds.maxX) / 2;
    const anchorY = this.bounds.minY;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.translate(footX, footY);
    // Spine 世界坐标 Y 轴向上，Canvas Y 轴向下。
    ctx.scale(scale * (facing < 0 ? -1 : 1), -scale);
    ctx.translate(-anchorX, -anchorY);
    this.renderer.draw(this.skeleton);
    ctx.restore();
  }

  dispose() {
    this.renderer = null;
    this.animationState?.clearTracks?.();
  }
}

export async function loadSpineActor({ baseUrl, atlasFile, skeletonFile, signal }) {
  const atlasUrl = new URL(atlasFile, baseUrl).href;
  const skeletonUrl = new URL(skeletonFile, baseUrl).href;

  const [atlasResponse, skeletonResponse] = await Promise.all([
    fetch(atlasUrl, { signal }),
    fetch(skeletonUrl, { signal }),
  ]);

  if (!atlasResponse.ok) {
    throw new Error(`角色图集加载失败（HTTP ${atlasResponse.status}）：${atlasUrl}`);
  }
  if (!skeletonResponse.ok) {
    throw new Error(`角色骨架加载失败（HTTP ${skeletonResponse.status}）：${skeletonUrl}`);
  }

  const [atlasText, skeletonBuffer] = await Promise.all([
    atlasResponse.text(),
    skeletonResponse.arrayBuffer(),
  ]);

  const pageNames = [];
  new spine.TextureAtlas(atlasText, (pagePath) => {
    pageNames.push(pagePath);
    return new spine.FakeTexture({ width: 1, height: 1 });
  });

  const textures = new Map(
    await Promise.all(
      pageNames.map(async (pagePath) => {
        const imageUrl = new URL(pagePath, atlasUrl).href;
        const image = await loadImage(imageUrl, signal);
        return [pagePath, new spine.canvas.CanvasTexture(image)];
      }),
    ),
  );

  const atlas = new spine.TextureAtlas(atlasText, (pagePath) => {
    const texture = textures.get(pagePath);
    if (!texture) throw new Error(`图集纹理尚未加载：${pagePath}`);
    return texture;
  });

  const skeletonData = new spine.SkeletonBinary(
    new spine.AtlasAttachmentLoader(atlas),
  ).readSkeletonData(new Uint8Array(skeletonBuffer));

  return new SpineActor({ skeletonData });
}

export function loadImage(url, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }

    const image = new Image();
    image.decoding = "async";

    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
      image.onload = null;
      image.onerror = null;
    };
    const onAbort = () => {
      cleanup();
      image.src = "";
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    };

    signal?.addEventListener("abort", onAbort, { once: true });
    image.onload = () => {
      cleanup();
      resolve(image);
    };
    image.onerror = () => {
      cleanup();
      reject(new Error(`图片资源加载失败：${url}`));
    };
    image.src = url;
  });
}

function pickAnimationName(skeletonData, preferred) {
  const names = skeletonData.animations.map((anim) => anim.name);
  for (const candidate of preferred) {
    if (names.includes(candidate)) return candidate;
  }
  return names[0] ?? null;
}

function measureAnimationBounds(skeletonData, animationName) {
  const fallback = { minX: -60, minY: 0, maxX: 60, maxY: 160 };
  if (!animationName) return fallback;

  const probe = new spine.Skeleton(skeletonData);
  const state = new spine.AnimationState(new spine.AnimationStateData(skeletonData));
  const animation = skeletonData.findAnimation(animationName);
  if (!animation) return fallback;

  const offset = new spine.Vector2();
  const size = new spine.Vector2();
  const steps = Math.max(8, Math.ceil(animation.duration / 0.1));

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i <= steps; i += 1) {
    state.clearTracks();
    probe.setToSetupPose();
    const entry = state.setAnimation(0, animationName, false);
    if (entry) entry.mixDuration = 0;

    const time = animation.duration === 0 ? 0 : (i / steps) * animation.duration;
    if (time > 0) state.update(time);
    state.apply(probe);
    probe.updateWorldTransform();
    probe.getBounds(offset, size, []);

    if (size.x > 0 && size.y > 0) {
      minX = Math.min(minX, offset.x);
      minY = Math.min(minY, offset.y);
      maxX = Math.max(maxX, offset.x + size.x);
      maxY = Math.max(maxY, offset.y + size.y);
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return fallback;
  return { minX, minY, maxX, maxY };
}
