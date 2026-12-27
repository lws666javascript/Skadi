import homeConfig from "../../config/home.json" with { type: "json" };
import { MASCOT_ASSET } from "../content.js";

export const FREQUENCY_MIN = 1;
export const FREQUENCY_MAX = 10;
export const DEFAULT_ANIMATION_FREQUENCY = 3;

/**
 * 频率档位 → 循环类动作的目标停留秒数。
 * 数值越大，切换越快；实际时长会向上取整到完整动画循环。
 */
export const FREQUENCY_DWELL_SECONDS = Object.freeze({
  1: 10,
  2: 8.5,
  3: 7,
  4: 6,
  5: 5,
  6: 4,
  7: 3,
  8: 2,
  9: 1.5,
  10: 1,
});

const MAX_FADE_SECONDS = 0.75;
const MAX_FADE_RATIO = 0.6;
const MIN_CLEAR_SECONDS = 0.2;

/**
 * 主页动作编排：
 * - loop=true 的段落必须由整数个完整循环组成；
 * - 一次性动作只完整播放一遍再短暂停留，不会反复眨眼或原地走；
 * - dwellScale 控制该循环段相对目标停留时长的比例；
 * - fixedLoops 用于固定循环次数的睡醒过渡。
 */
const ACTION_DIRECTIVE = Object.freeze([
  { name: "Relax", loop: true, dwellScale: 1, fade: 0.5 },
  { name: "Interact", loop: false, hold: 0.35, fade: 0.24 },
  { name: "Relax", loop: true, dwellScale: 0.5, fade: 0.28 },
  { name: "Move", loop: false, hold: 0.2, fade: 0.28 },
  { name: "Relax", loop: true, dwellScale: 0.5, fade: 0.28 },
  { name: "Sit", loop: true, dwellScale: 1, fade: 0.5 },
  { name: "Sleep", loop: true, dwellScale: 1, fade: 0.65 },
  { name: "Sit", loop: true, fixedLoops: 1, fade: 0.6 },
]);

export function isAnimationFrequency(value) {
  return (
    Number.isInteger(value) &&
    value >= FREQUENCY_MIN &&
    value <= FREQUENCY_MAX
  );
}

export function normalizeAnimationFrequency(value) {
  return isAnimationFrequency(value) ? value : DEFAULT_ANIMATION_FREQUENCY;
}

const configuredFrequency = homeConfig.animationSwitchFrequency;
export const ANIMATION_SWITCH_FREQUENCY = normalizeAnimationFrequency(configuredFrequency);

if (configuredFrequency !== ANIMATION_SWITCH_FREQUENCY) {
  console.warn(
    `[Skadi] config/home.json 的 animationSwitchFrequency 必须是 ${FREQUENCY_MIN}-${FREQUENCY_MAX} 的整数，已回退到 ${DEFAULT_ANIMATION_FREQUENCY}。`,
  );
}

/**
 * 根据模型里实际存在的动作和配置的频率，生成一份安全的播放表。
 *
 * 安全约束：
 * 1. 循环段 seconds 永远是动画时长的整数倍（或整数个循环），不会在循环中段切走；
 * 2. fade 被限制在循环时长的 60% 以内且不超过 0.75s；
 * 3. 每段在 fade 结束后仍至少保留 0.2s 的清晰播放时间，因此两次 fade 不会重叠。
 */
export function buildActionSequence(skeletonData, frequency = ANIMATION_SWITCH_FREQUENCY) {
  const normalizedFrequency = normalizeAnimationFrequency(frequency);
  const targetDwell = FREQUENCY_DWELL_SECONDS[normalizedFrequency];
  const animations = new Map(
    skeletonData.animations.map((animation) => [animation.name, animation]),
  );
  const steps = [];

  for (const directive of ACTION_DIRECTIVE) {
    const animation = animations.get(directive.name);
    if (!animation) continue;

    const cycle = Math.max(0.05, Number(animation.duration) || 0.05);
    const fade = Math.min(
      Math.max(0, Number(directive.fade) || 0),
      MAX_FADE_SECONDS,
      cycle * MAX_FADE_RATIO,
    );
    const minimumLoopsForClearance = Math.max(
      1,
      Math.ceil((fade + MIN_CLEAR_SECONDS) / cycle),
    );

    if (directive.loop) {
      const fixedLoops = Number.isInteger(directive.fixedLoops)
        ? Math.max(1, directive.fixedLoops)
        : null;
      const targetLoops = Math.ceil(
        (targetDwell * (directive.dwellScale ?? 1)) / cycle,
      );
      const loops = Math.max(
        minimumLoopsForClearance,
        fixedLoops ?? targetLoops,
        1,
      );

      steps.push({
        name: animation.name,
        loop: true,
        fade,
        cycles: loops,
        seconds: loops * cycle,
      });
    } else {
      // 一次性动作完整播放一遍，再保留一小段停驻；
      // 停驻时长不随频率增大，避免非循环动作长时间停在静止末帧。
      const hold = Math.max(
        Number(directive.hold) || 0,
        fade + MIN_CLEAR_SECONDS - cycle,
        0,
      );
      steps.push({
        name: animation.name,
        loop: false,
        fade,
        cycles: 1,
        seconds: cycle + hold,
      });
    }
  }

  if (steps.length > 0) return steps;

  // 模型若缺少编排表中的全部动作，仍给出一个满足同样安全约束的待机循环。
  const fallback =
    animations.get(MASCOT_ASSET.fallbackAnimation) ?? skeletonData.animations[0] ?? null;
  if (!fallback) return [];

  const cycle = Math.max(0.05, Number(fallback.duration) || 0.05);
  const fade = Math.min(MAX_FADE_SECONDS, cycle * MAX_FADE_RATIO);
  const loop = cycle > 0.05;
  if (loop) {
    const loops = Math.max(
      1,
      Math.ceil(targetDwell / cycle),
      Math.ceil((fade + MIN_CLEAR_SECONDS) / cycle),
    );
    return [
      {
        name: fallback.name,
        loop: true,
        fade,
        cycles: loops,
        seconds: loops * cycle,
      },
    ];
  }

  return [
    {
      name: fallback.name,
      loop: false,
      fade,
      cycles: 1,
      seconds: cycle + Math.max(0, fade + MIN_CLEAR_SECONDS - cycle),
    },
  ];
}
