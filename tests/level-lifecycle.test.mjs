import assert from "node:assert/strict";
import test from "node:test";
import { Level, LevelState } from "../src/level/Level.js";
import { Level0 } from "../src/level/levels/Level0.js";
import {
  createLevel,
  getLevelClass,
  getLevelMetadata,
  hasLevel,
  listLevels,
  registerLevel,
} from "../src/level/LevelRegistry.js";

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

class AbortablePreloadLevel extends Level {
  static id = "test-preload";
  static title = "Preload Test";
  static description = "测试资源加载";
  static order = 100;

  static reset() {
    AbortablePreloadLevel.preloadCalls = 0;
    AbortablePreloadLevel.disposed = 0;
  }

  generate() {
    this.loadGate = deferred();
  }

  async preload(_loader, { signal }) {
    AbortablePreloadLevel.preloadCalls += 1;
    if (signal.aborted) throw signal.reason;
    signal.addEventListener(
      "abort",
      () => this.loadGate.reject(signal.reason ?? new DOMException("Aborted", "AbortError")),
      { once: true },
    );
    return await this.loadGate.promise;
  }
}

AbortablePreloadLevel.preloadCalls = 0;
AbortablePreloadLevel.disposed = 0;
registerLevel(AbortablePreloadLevel);

test("Level 是抽象父类，不能直接实例化", () => {
  assert.throws(() => new Level(), /抽象父类/);
});

test("注册表只接受继承 Level 的关卡，并暴露测试关卡元数据", () => {
  assert.throws(() => registerLevel(class NotALevel {}), /继承自 Level/);
  assert.throws(() => registerLevel(Level), /继承自 Level/);
  assert.equal(hasLevel("level-0"), true);
  assert.equal(getLevelClass("level-0"), Level0);
  assert.equal(getLevelMetadata("level-0").title, "测试关卡");
  assert.equal(getLevelMetadata("level-0").empty, false);
  assert.throws(() => createLevel("missing-level"), /未注册/);

  const builtInFirst = listLevels().findIndex((level) => level.id === "level-0");
  const testLevelIndex = listLevels().findIndex((level) => level.id === "test-preload");
  assert.ok(builtInFirst >= 0 && builtInFirst < testLevelIndex, "order=0 的内置关卡排在测试关卡之前");
});

test("new Level0() 即完成生成，组件与接口占位齐全", () => {
  const level = createLevel("level-0");
  assert.ok(level instanceof Level);
  assert.ok(level instanceof Level0);
  assert.equal(level.state, LevelState.GENERATED);
  assert.equal(level.generated, true);
  assert.equal(level.loaded, false);
  assert.equal(level.entered, false);
  assert.equal(level.destroyed, false);
  assert.deepEqual([...level.components.keys()], ["map", "player", "camera", "hud"]);
  assert.deepEqual(Object.keys(level.interfaces).sort(), ["audio", "input", "render", "storage"]);

  for (const component of level.components.values()) {
    assert.equal(component.level, level);
    for (const method of ["loadResources", "enter", "exit", "update", "render", "destroy"]) {
      assert.equal(typeof component[method], "function");
    }
  }
  for (const iface of Object.values(level.interfaces)) assert.equal(iface.level, level);
  level.destroy();
});

test("Level0 必须按 loadResources → enter 的顺序运行，否则安全拒绝", async () => {
  const level = createLevel("level-0");

  await assert.rejects(() => level.enter(), /尚未完成资源加载/);
  assert.equal(level.state, LevelState.GENERATED);

  const resources = await level.loadResources();
  assert.equal(level.state, LevelState.LOADED);
  assert.equal(level.loaded, true);
  assert.equal(await level.loadResources(), resources);

  await Promise.all([level.enter(), level.enter()]);
  assert.equal(level.state, LevelState.ACTIVE);
  assert.equal(level.entered, true);
  assert.equal(await level.enter(), level);

  level.update(1 / 60, { now: 0, reducedMotion: false });
  level.render({}, { now: 0, reducedMotion: false });

  level.destroy();
  assert.equal(level.state, LevelState.DESTROYED);
  assert.equal(level.destroyed, true);
  assert.equal(level.generated, false);
  assert.equal(level.loaded, false);
  assert.equal(level.entered, false);
  assert.equal(level.components.size, 0);
  assert.equal(Object.keys(level.interfaces).length, 0);

  level.destroy();
  assert.throws(() => level.registerComponent("late", {}), /已经销毁/);
  await assert.rejects(() => level.loadResources(), /已经销毁/);
  await assert.rejects(() => level.enter(), /已经销毁/);
});

test("并发 loadResources 只执行一次 preload；destroy 中止加载并释放资源", async () => {
  AbortablePreloadLevel.reset();
  const level = createLevel("test-preload");
  const firstLoad = level.loadResources();
  const secondLoad = level.loadResources();
  await Promise.resolve();
  assert.equal(AbortablePreloadLevel.preloadCalls, 1);
  assert.equal(level.state, LevelState.LOADING);

  const resource = {
    texture: {
      dispose() {
        AbortablePreloadLevel.disposed += 1;
      },
    },
  };
  level.loadGate.resolve(resource);
  assert.equal(await firstLoad, resource);
  assert.equal(await secondLoad, resource);
  assert.equal(level.state, LevelState.LOADED);
  assert.equal(level.resources, resource);

  level.destroy();
  assert.equal(level.state, LevelState.DESTROYED);
  assert.equal(AbortablePreloadLevel.disposed, 1);

  const abortedLevel = createLevel("test-preload");
  const abortedLoad = abortedLevel.loadResources();
  await Promise.resolve();
  abortedLevel.destroy();
  await assert.rejects(abortedLoad, (error) => error?.name === "AbortError");
  assert.equal(abortedLevel.state, LevelState.DESTROYED);
  assert.equal(abortedLevel.components.size, 0);
});

test("enter 被 destroy 打断时不会错误地回到 active 状态", async () => {
  const events = [];
  class EnterGateLevel extends Level {
    static id = "test-enter-gate";
    static title = "Entry Test";
    generate() {
      this.enterGate = deferred();
      this.registerComponent("probe", {
        enter() {
          events.push("component.enter");
        },
        exit() {
          events.push("component.exit");
        },
        destroy() {
          events.push("component.destroy");
        },
      });
    }
    async onEnter() {
      events.push("level.onEnter");
      await this.enterGate.promise;
    }
    onDestroy() {
      events.push("level.onDestroy");
    }
  }
  registerLevel(EnterGateLevel);

  const level = createLevel("test-enter-gate");
  await level.loadResources();
  const entering = level.enter();
  assert.equal(level.state, LevelState.ENTERING);
  level.destroy();
  level.enterGate.resolve();
  await assert.rejects(entering, (error) => error?.name === "AbortError");
  assert.equal(level.state, LevelState.DESTROYED);
  assert.equal(level.entered, false);
  assert.ok(events.includes("level.onEnter"));
  assert.ok(events.includes("level.onDestroy"));
  assert.ok(events.includes("component.exit"));
  assert.ok(events.includes("component.destroy"));
});

test("构造失败也会清理已经注册的组件，并抛出原始错误", () => {
  let component = null;
  class BrokenLevel extends Level {
    static id = "test-broken";
    generate() {
      component = { destroy() { this.cleaned = true; } };
      this.registerComponent("probe", component);
      throw new Error("generation failed");
    }
  }
  assert.throws(() => new BrokenLevel(), /generation failed/);
  assert.equal(component.cleaned, true);

  class AsyncGenerateLevel extends Level {
    static id = "test-async-generate";
    async generate() {}
  }
  assert.throws(() => new AsyncGenerateLevel(), /必须是同步方法/);
});
