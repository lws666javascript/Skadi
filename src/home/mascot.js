import { MASCOT_ASSET } from "../content.js";
import { spine } from "../vendor/spine-3.8/spine-canvas.js";
import { buildActionSequence } from "./actionSequence.js";
import { MASCOT_FRAME, MASCOT_FRAME_CENTER } from "./layout.js";

/**
 * 主页吉祥物：Model/Skadi/263_skadi 的 Spine 3.8 角色。
 * 按照动作编排表随时间轮换模型自带的动作（频率由 config/home.json 控制）；
 * 动作之间做姿态混合，并为坐、躺等姿势平滑调整取景。
 */
export class Mascot {
  constructor({ ctx, skeletonData }) {
    this.skeletonData = skeletonData;
    this.skeleton = new spine.Skeleton(skeletonData);
    this.skeleton.setToSetupPose();

    // 每个动作的可视包围框只测量一次，用来让坐、睡等姿势保持在光环与地面内。
    this.actionBounds = measureAnimationBounds(skeletonData);
    this.sequence = buildActionSequence(skeletonData);

    const anchorName =
      this.sequence.find((step) => step.name === MASCOT_ASSET.fallbackAnimation)?.name ??
      this.sequence[0]?.name;
    this.anchorBounds = this.actionBounds.get(anchorName) ?? null;

    const stateData = new spine.AnimationStateData(skeletonData);
    stateData.defaultMix = 0.3;
    this.animationState = new spine.AnimationState(stateData);

    this.renderer = new spine.canvas.SkeletonRenderer(ctx);
    this.renderer.triangleRendering = true;

    this.actionIndex = -1;
    this.currentAction = null;
    this.actionElapsed = 0;
    this.actionDuration = 0;

    this.onActionChange = null;

    this.centerX = 0;
    this.centerY = 0;
    this.scale = 1;
    this.opacity = 0;

    this.viewport = null;
    this.viewReady = false;
    this.viewFrom = null;
    this.viewTo = null;
    this.viewElapsed = 0;
    this.viewDuration = 0;

    if (this.sequence.length > 0) {
      this.#enterAction(0, 0, 0);
    }
    this.animationState.update(0);
    this.animationState.apply(this.skeleton);
    this.skeleton.updateWorldTransform();
    this.skeleton.color.a = 0;
  }

  setViewport({ cx, cy, scale }) {
    const anchorMinY = this.anchorBounds?.minY ?? MASCOT_FRAME.minY;
    this.viewport = {
      cx,
      bottomY: cy + (MASCOT_FRAME_CENTER.y - anchorMinY) * scale,
      scale,
    };

    const target = this.currentAction
      ? this.#targetView(this.currentAction.name)
      : { x: cx, y: cy, scale };
    this.centerX = target.x;
    this.centerY = target.y;
    this.scale = target.scale;
    this.viewFrom = target;
    this.viewTo = target;
    this.viewElapsed = 1;
    this.viewDuration = 1;
    this.viewReady = true;
  }

  update(deltaSeconds, reducedMotion) {
    const dt = Math.max(0, deltaSeconds);

    if (!reducedMotion && this.sequence.length > 0) {
      this.actionElapsed += dt;
      let guard = 0;
      while (this.actionElapsed >= this.actionDuration && guard < this.sequence.length * 2) {
        const overflow = this.actionElapsed - this.actionDuration;
        this.#enterAction((this.actionIndex + 1) % this.sequence.length, undefined, overflow);
        guard += 1;
      }
      this.animationState.update(dt);
      this.#advanceView(dt);
    }

    this.animationState.apply(this.skeleton);
    this.skeleton.updateWorldTransform();

    if (reducedMotion) this.opacity = 1;
    else this.opacity = Math.min(1, this.opacity + dt * 2.4);
    this.skeleton.color.a = this.opacity;
  }

  draw(ctx) {
    if (this.opacity <= 0) return;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.translate(this.centerX, this.centerY);
    // Spine 的世界坐标 Y 轴向上，Canvas 向下，这里做一次镜像。
    ctx.scale(this.scale, -this.scale);
    ctx.translate(-MASCOT_FRAME_CENTER.x, -MASCOT_FRAME_CENTER.y);
    this.renderer.draw(this.skeleton);
    ctx.restore();
  }

  /**
   * 切换到轮换表中的下一条动作，并启动姿态与取景的过渡。
   */
  #enterAction(index, mixOverride, elapsed = 0) {
    const step = this.sequence[index];
    if (!step) return;

    const mix = Math.max(0, mixOverride ?? step.fade);
    const entry = this.animationState.setAnimation(0, step.name, step.loop);
    if (entry) entry.mixDuration = mix;

    this.actionIndex = index;
    this.currentAction = step;
    this.actionDuration = step.seconds;
    this.actionElapsed = elapsed;

    if (this.viewReady) {
      const target = this.#targetView(step.name);
      if (mix > 0) {
        this.viewFrom = { x: this.centerX, y: this.centerY, scale: this.scale };
        this.viewTo = target;
        this.viewElapsed = 0;
        this.viewDuration = mix;
      } else {
        this.#snapView(target);
      }
    }

    this.onActionChange?.(step.name);
  }

  #targetView(actionName) {
    const bounds = this.actionBounds.get(actionName) ?? this.anchorBounds;
    if (!bounds || !this.viewport) {
      return { x: this.centerX, y: this.centerY, scale: this.scale };
    }

    const { cx, bottomY, scale } = this.viewport;
    return {
      // 让当前动作的包围框水平居中，脚底（包围框下缘）落在同一条基线上。
      x: cx - ((bounds.minX + bounds.maxX) / 2 - MASCOT_FRAME_CENTER.x) * scale,
      y: bottomY + (bounds.minY - MASCOT_FRAME_CENTER.y) * scale,
      scale,
    };
  }

  #advanceView(dt) {
    if (!this.viewFrom || !this.viewTo) return;
    if (this.viewElapsed < this.viewDuration) {
      this.viewElapsed = Math.min(this.viewDuration, this.viewElapsed + dt);
    }
    const progress = this.viewDuration > 0 ? this.viewElapsed / this.viewDuration : 1;
    const eased = progress * progress * (3 - 2 * progress);
    this.centerX = this.viewFrom.x + (this.viewTo.x - this.viewFrom.x) * eased;
    this.centerY = this.viewFrom.y + (this.viewTo.y - this.viewFrom.y) * eased;
    this.scale = this.viewFrom.scale + (this.viewTo.scale - this.viewFrom.scale) * eased;
  }

  #snapView(target) {
    this.centerX = target.x;
    this.centerY = target.y;
    this.scale = target.scale;
    this.viewFrom = target;
    this.viewTo = target;
    this.viewElapsed = 1;
    this.viewDuration = 1;
  }
}

/**
 * 对一个动作按时间采样，得到整段动作的包围框。
 * 用独立骨架和独立 AnimationState 探测，不影响主页正在播放的实例。
 */
function measureAnimationBounds(skeletonData) {
  const boundsByName = new Map();
  if (skeletonData.animations.length === 0) return boundsByName;

  const probe = new spine.Skeleton(skeletonData);
  const state = new spine.AnimationState(new spine.AnimationStateData(skeletonData));
  const offset = new spine.Vector2();
  const size = new spine.Vector2();

  for (const animation of skeletonData.animations) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const steps = Math.max(8, Math.ceil(animation.duration / 0.1));

    for (let i = 0; i <= steps; i += 1) {
      state.clearTracks();
      probe.setToSetupPose();
      const entry = state.setAnimation(0, animation.name, false);
      if (entry) entry.mixDuration = 0;

      const time = animation.duration === 0 ? 0 : (i / steps) * animation.duration;
      if (time > 0) state.update(time);
      state.apply(probe);
      probe.updateWorldTransform();
      probe.getBounds(offset, size, []);

      minX = Math.min(minX, offset.x);
      minY = Math.min(minY, offset.y);
      maxX = Math.max(maxX, offset.x + size.x);
      maxY = Math.max(maxY, offset.y + size.y);
    }

    boundsByName.set(animation.name, { minX, minY, maxX, maxY });
  }

  return boundsByName;
}

/**
 * 直接读取 263_skadi 模型的三件资源：
 * build_char_263_skadi.atlas / .png / .skel。
 * 不依赖 AssetManager 内置的 XHR 轮询，fetch + Image 可以更明确地处理错误与取消。
 */
export async function loadMascot({ ctx, baseUrl, signal }) {
  const atlasUrl = new URL(MASCOT_ASSET.atlas, baseUrl).href;
  const skeletonUrl = new URL(MASCOT_ASSET.skeleton, baseUrl).href;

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

  // 第一次解析只需要拿到图集里的页面名，用临时纹理解析后丢弃结果。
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

  const skeletonData = new spine.SkeletonBinary(new spine.AtlasAttachmentLoader(atlas)).readSkeletonData(
    new Uint8Array(skeletonBuffer),
  );

  return new Mascot({ ctx, skeletonData });
}

function loadImage(url, signal) {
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
      reject(new Error(`角色贴图加载失败：${url}`));
    };
    image.src = url;
  });
}
