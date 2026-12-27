import { Level } from "./Level.js";
import { Level0 } from "./levels/Level0.js";

const registry = new Map();

/**
 * 注册关卡类。所有关卡必须直接或间接继承 Level。
 * 新增关卡时：创建 levels/LevelX.js（extends Level），再在这里 registerLevel(LevelX)。
 */
export function registerLevel(LevelClass) {
  if (typeof LevelClass !== "function" || !(LevelClass.prototype instanceof Level)) {
    throw new TypeError("只能注册继承自 Level 的关卡类。");
  }
  if (typeof LevelClass.id !== "string" || LevelClass.id.trim().length === 0) {
    throw new TypeError("关卡类必须声明非空的静态 id。");
  }
  if (registry.has(LevelClass.id)) {
    throw new Error(`关卡 id 重复：${LevelClass.id}`);
  }
  registry.set(LevelClass.id, LevelClass);
  return LevelClass;
}

export function hasLevel(id) {
  return registry.has(id);
}

export function getLevelClass(id) {
  return registry.get(id) ?? null;
}

export function getLevelMetadata(id) {
  const LevelClass = getLevelClass(id);
  return LevelClass ? toMetadata(LevelClass) : null;
}

export function listLevels() {
  return [...registry.values()]
    .slice()
    .sort(
      (a, b) =>
        orderOf(a) - orderOf(b) ||
        String(a.title).localeCompare(String(b.title)),
    )
    .map(toMetadata);
}

/**
 * 关卡工厂：实例化的瞬间就是关卡生成。
 */
export function createLevel(id, options = {}) {
  const LevelClass = getLevelClass(id);
  if (!LevelClass) throw new Error(`未注册的关卡：${id}`);
  return new LevelClass(options);
}

function toMetadata(LevelClass) {
  return {
    id: LevelClass.id,
    title: LevelClass.title || LevelClass.id,
    description: LevelClass.description || "",
    badge: LevelClass.badge || "",
    order: orderOf(LevelClass),
    empty: Boolean(LevelClass.empty),
  };
}

function orderOf(LevelClass) {
  const value = Number(LevelClass.order);
  return Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER;
}

// 内置关卡列表：后续增加关卡只需要在此追加一行注册。
registerLevel(Level0);
