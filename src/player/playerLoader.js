import { Player } from "./Player.js";
import { DEFAULT_PLAYER_ASSET } from "./playerConfig.js";
import { loadSpineActor } from "./spineActor.js";

let sharedPlayer = null;
let loadPromise = null;

/**
 * 全局唯一的 Player 加载入口（供所有 Level / PlayerComponent 调用）。
 * - 全局只加载一次并缓存复用；
 * - 并发调用共享同一个 Promise；
 * - 外部传入的 AbortSignal 仅取消当前调用方的等待，不中断全局加载过程；
 * - 若加载失败，会清空 loadPromise，允许下次调用重试。
 */
export async function loadPlayer({
  signal = null,
  asset = DEFAULT_PLAYER_ASSET,
  actorLoader = null,
} = {}) {
  if (sharedPlayer && !sharedPlayer.disposed) {
    return sharedPlayer;
  }

  if (signal?.aborted) {
    throw toAbortError(signal.reason);
  }

  if (!loadPromise) {
    const startLoad = async () => {
      try {
        const actor = await resolvePlayerActor({ asset, actorLoader });
        const player = new Player({ actor });
        sharedPlayer = player;
        return player;
      } catch (error) {
        loadPromise = null;
        throw error;
      }
    };
    loadPromise = startLoad();
  }

  return await withAbortSignal(loadPromise, signal);
}

/** 同步获取已缓存的全局 Player 实例（未完成加载时返回 null）。 */
export function getSharedPlayer() {
  return sharedPlayer && !sharedPlayer.disposed ? sharedPlayer : null;
}

export function hasSharedPlayer() {
  return Boolean(sharedPlayer && !sharedPlayer.disposed);
}

/** 彻底释放全局复用的 Player 实例与底层模型资源。 */
export function disposeSharedPlayer() {
  const player = sharedPlayer;
  sharedPlayer = null;
  loadPromise = null;
  player?.dispose?.();
}

async function resolvePlayerActor({ asset, actorLoader }) {
  if (typeof actorLoader === "function") {
    return await actorLoader({ asset });
  }

  // 纯 Node 单元测试环境下没有 DOM / Image，返回空角色占位以验证生命周期与复用逻辑。
  if (typeof document === "undefined" || typeof Image === "undefined") {
    return null;
  }

  const baseUrl = new URL(asset.directory, document.baseURI).href;
  return await loadSpineActor({
    baseUrl,
    atlasFile: asset.atlas,
    skeletonFile: asset.skeleton,
  });
}

function withAbortSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(toAbortError(signal.reason));

  return new Promise((resolve, reject) => {
    const onAbort = () => reject(toAbortError(signal.reason));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

function toAbortError(reason) {
  if (reason instanceof Error && reason.name === "AbortError") return reason;
  const message =
    typeof reason === "string" ? reason : reason?.message || "Player loading was aborted.";
  if (typeof DOMException === "function") {
    return new DOMException(message, "AbortError");
  }
  const error = new Error(message);
  error.name = "AbortError";
  return error;
}
