import { drawLevelBackdrop } from "./levelBackdrop.js";

const LEVEL_BACKGROUND_VIDEO_FILE = "assets/level/bg_img.mp4";
const LEVEL_BACKGROUND_AUDIO_FILE = "assets/level/bg_img.m4a";

/**
 * 选关页音视频分离背景层：
 * - 视频：public/assets/level/bg_img.mp4（静音、压缩、faststart），确保画面在任何浏览器都能立即自动播放；
 * - 音频：public/assets/level/bg_img.m4a（无损分离 AAC 音轨），与视频同步循环播放；
 * - 若浏览器策略拦截有声自动播放，视频仍正常播放，并在下一次点击/按键时自动解锁并同步音频；
 * - 视频加载中或失败时自动回退到程序深海背景；
 * - prefers-reduced-motion 开启或页面不可见时自动暂停画面与声音。
 */
export class LevelVideoBackdrop {
  constructor(
    videoUrl = new URL(LEVEL_BACKGROUND_VIDEO_FILE, document.baseURI).href,
    audioUrl = new URL(LEVEL_BACKGROUND_AUDIO_FILE, document.baseURI).href,
  ) {
    this.videoUrl = videoUrl;
    this.audioUrl = audioUrl;
    this.video = null;
    this.audio = null;
    this.ready = false;
    this.failed = false;
    this.audioFailed = false;
    this.destroyed = false;
    this.wantPlay = false;
    this.awaitingUnlock = false;

    this.onCanPlay = () => {
      if (this.destroyed) return;
      this.ready = true;
      if (this.wantPlay && this.video?.paused) {
        this.#playVideo();
      }
    };
    this.onError = () => {
      if (this.destroyed) return;
      this.failed = true;
      console.warn("[Skadi] 选关页背景视频加载失败，已回退到深海背景。");
    };
    this.onAudioError = () => {
      if (this.destroyed) return;
      this.audioFailed = true;
      this.#clearUnlockListeners();
      console.warn("[Skadi] 选关页背景音频加载失败，将继续播放静音画面。");
    };
    this.onVideoSeeked = () => {
      this.#alignAudioToVideo();
    };
    this.onUnlockAudio = () => {
      if (this.destroyed || this.audioFailed || !this.audio) return;
      this.#clearUnlockListeners();
      if (this.wantPlay) {
        this.#playAudio();
      }
    };

    if (typeof document !== "undefined" && typeof document.createElement === "function") {
      // 视频轨已分离静音，始终静音自动播放，避免策略拦截导致黑屏。
      const video = document.createElement("video");
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "auto";
      video.setAttribute("muted", "");
      video.setAttribute("playsinline", "");
      video.addEventListener("canplay", this.onCanPlay);
      video.addEventListener("loadeddata", this.onCanPlay);
      video.addEventListener("seeked", this.onVideoSeeked);
      video.addEventListener("error", this.onError);
      video.src = videoUrl;
      video.load();
      this.video = video;

      // 分离出来的独立 AAC 音轨，与视频同步循环播放。
      if (audioUrl) {
        const audio = document.createElement("audio");
        audio.loop = true;
        audio.preload = "auto";
        audio.volume = 1;
        audio.addEventListener("error", this.onAudioError);
        audio.src = audioUrl;
        audio.load();
        this.audio = audio;
      }
    }
  }

  sync(reducedMotion) {
    const shouldPlay = !reducedMotion && !this.destroyed && !document.hidden;
    if (shouldPlay === this.wantPlay) return;
    this.wantPlay = shouldPlay;
    this.#applyPlayback();
  }

  #applyPlayback() {
    if (this.destroyed) return;
    if (!this.wantPlay) {
      this.video?.pause?.();
      this.audio?.pause?.();
      return;
    }
    this.#playVideo();
    if (!this.awaitingUnlock) {
      this.#playAudio();
    }
  }

  #playVideo() {
    const video = this.video;
    if (!video || this.destroyed || this.failed) return;
    const playPromise = video.play?.();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        // 浏览器阻止播放时保留首帧或程序回退背景，不抛未捕获异常。
      });
    }
  }

  #playAudio() {
    const audio = this.audio;
    if (!audio || this.destroyed || this.audioFailed) return;
    this.#alignAudioToVideo();
    const playPromise = audio.play?.();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch((error) => {
        if (this.destroyed || !this.audio || !this.wantPlay) return;
        if (error?.name === "NotAllowedError") {
          this.#bindUnlockListeners();
        }
      });
    }
  }

  #alignAudioToVideo() {
    const video = this.video;
    const audio = this.audio;
    if (!video || !audio || this.audioFailed) return;
    if (Number.isFinite(video.currentTime) && Number.isFinite(audio.duration) && audio.duration > 0) {
      const target = video.currentTime % audio.duration;
      if (Math.abs(audio.currentTime - target) > 0.25) {
        try {
          audio.currentTime = target;
        } catch {
          // 音频尚未准备好 seek 时忽略，后续循环会自动对齐。
        }
      }
    }
  }

  #bindUnlockListeners() {
    if (this.awaitingUnlock || typeof window === "undefined") return;
    this.awaitingUnlock = true;
    window.addEventListener("pointerdown", this.onUnlockAudio, { capture: true });
    window.addEventListener("keydown", this.onUnlockAudio, { capture: true });
  }

  #clearUnlockListeners() {
    if (!this.awaitingUnlock || typeof window === "undefined") return;
    this.awaitingUnlock = false;
    window.removeEventListener("pointerdown", this.onUnlockAudio, { capture: true });
    window.removeEventListener("keydown", this.onUnlockAudio, { capture: true });
  }

  draw(ctx, width, height) {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    const video = this.video;

    if (
      video &&
      !this.failed &&
      video.readyState >= 2 &&
      video.videoWidth > 0 &&
      video.videoHeight > 0
    ) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      drawCoverVideo(ctx, video, w, h);

      // 轻微冷海色调与顶部/底部压暗，保证前景节点和文字的对比度。
      const tint = ctx.createLinearGradient(0, 0, w, h);
      tint.addColorStop(0, "rgba(3, 15, 25, 0.28)");
      tint.addColorStop(0.5, "rgba(3, 14, 24, 0.16)");
      tint.addColorStop(1, "rgba(2, 10, 18, 0.3)");
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, w, h);

      const band = ctx.createLinearGradient(0, 0, 0, h);
      band.addColorStop(0, "rgba(2, 10, 16, 0.62)");
      band.addColorStop(0.22, "rgba(2, 10, 16, 0.1)");
      band.addColorStop(0.76, "rgba(2, 10, 16, 0.12)");
      band.addColorStop(1, "rgba(2, 10, 16, 0.72)");
      ctx.fillStyle = band;
      ctx.fillRect(0, 0, w, h);

      const vignette = ctx.createRadialGradient(
        w * 0.5,
        h * 0.48,
        Math.min(w, h) * 0.34,
        w * 0.5,
        h * 0.48,
        Math.max(w, h) * 0.82,
      );
      vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
      vignette.addColorStop(1, "rgba(1, 6, 12, 0.48)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);

      ctx.restore();
      return true;
    }

    drawLevelBackdrop(ctx, w, h);
    return false;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.wantPlay = false;
    this.#clearUnlockListeners();

    const video = this.video;
    this.video = null;
    if (video) {
      video.pause?.();
      video.removeEventListener("canplay", this.onCanPlay);
      video.removeEventListener("loadeddata", this.onCanPlay);
      video.removeEventListener("seeked", this.onVideoSeeked);
      video.removeEventListener("error", this.onError);
      video.removeAttribute("src");
      video.load?.();
    }

    const audio = this.audio;
    this.audio = null;
    if (audio) {
      audio.pause?.();
      audio.removeEventListener("error", this.onAudioError);
      audio.removeAttribute("src");
      audio.load?.();
    }
  }
}

function drawCoverVideo(ctx, video, width, height) {
  const sourceWidth = video.videoWidth;
  const sourceHeight = video.videoHeight;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  const offsetX = (width - drawWidth) / 2;
  const offsetY = (height - drawHeight) / 2;
  ctx.drawImage(video, offsetX, offsetY, drawWidth, drawHeight);
}
