import assert from "node:assert/strict";
import test from "node:test";
import { Level0 } from "../src/level/levels/Level0.js";
import { Player } from "../src/player/Player.js";
import { PlayerModule } from "../src/player/modules/PlayerModule.js";
import {
  disposeSharedPlayer,
  getSharedPlayer,
  hasSharedPlayer,
  loadPlayer,
} from "../src/player/playerLoader.js";

function createFakeActor() {
  return {
    updates: 0,
    draws: 0,
    disposed: 0,
    update() {
      this.updates += 1;
    },
    draw() {
      this.draws += 1;
    },
    dispose() {
      this.disposed += 1;
    },
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test("loadPlayer 全局只加载一次，并发调用复用同一个 Promise", async () => {
  disposeSharedPlayer();
  let calls = 0;
  const gate = deferred();
  const actor = createFakeActor();

  const p1 = loadPlayer({
    actorLoader: async () => {
      calls += 1;
      return await gate.promise;
    },
  });
  const p2 = loadPlayer({
    actorLoader: async () => {
      calls += 1;
      return createFakeActor();
    },
  });

  assert.equal(calls, 1);
  gate.resolve(actor);
  const [player1, player2] = await Promise.all([p1, p2]);
  assert.equal(player1, player2);
  assert.equal(getSharedPlayer(), player1);
  assert.equal(hasSharedPlayer(), true);

  const player3 = await loadPlayer({
    actorLoader: async () => {
      calls += 1;
      return createFakeActor();
    },
  });
  assert.equal(player3, player1);
  assert.equal(calls, 1);

  disposeSharedPlayer();
  assert.equal(actor.disposed, 1);
  assert.equal(hasSharedPlayer(), false);
  assert.equal(getSharedPlayer(), null);
});

test("loadPlayer 失败后允许重试，外部 AbortSignal 不破坏全局加载", async () => {
  disposeSharedPlayer();
  let calls = 0;

  await assert.rejects(
    () =>
      loadPlayer({
        actorLoader: async () => {
          calls += 1;
          throw new Error("network down");
        },
      }),
    /network down/,
  );
  assert.equal(calls, 1);
  assert.equal(hasSharedPlayer(), false);

  const gate = deferred();
  const controller = new AbortController();
  const abortedCall = loadPlayer({
    signal: controller.signal,
    actorLoader: async () => {
      calls += 1;
      return await gate.promise;
    },
  });
  const normalCall = loadPlayer({
    actorLoader: async () => {
      calls += 1;
      return createFakeActor();
    },
  });

  controller.abort();
  await assert.rejects(abortedCall, (error) => error?.name === "AbortError");

  const actor = createFakeActor();
  gate.resolve(actor);
  const player = await normalCall;
  assert.equal(calls, 2);
  assert.equal(player.actor, actor);

  disposeSharedPlayer();
});

test("Player 支持组合模块注册、替换与生命周期分发", () => {
  const events = [];
  class ProbeModule extends PlayerModule {
    constructor(name) {
      super();
      this.name = name;
    }
    onAttach(_level, spawn) {
      events.push(`${this.name}:attach:${spawn.mapX ?? ""}`);
    }
    onDetach() {
      events.push(`${this.name}:detach`);
    }
    update(dt) {
      events.push(`${this.name}:update:${dt}`);
    }
    render() {
      events.push(`${this.name}:render`);
    }
    destroy() {
      events.push(`${this.name}:destroy`);
      super.destroy();
    }
  }

  const actor = createFakeActor();
  const player = new Player({ actor });
  assert.equal(player.hasModule("transform"), true);
  assert.equal(player.hasModule("state"), true);
  assert.equal(player.hasModule("animation"), true);
  assert.equal(player.hasModule("render"), true);

  const probe1 = new ProbeModule("p1");
  player.registerModule("probe", probe1);
  assert.equal(player.getModule("probe"), probe1);

  const fakeLevel = { id: "lvl-a" };
  player.attach(fakeLevel, { mapX: 0.5, mapY: 0.6, tileScale: 2, facing: -1 });
  assert.equal(player.getModule("transform").mapX, 0.5);
  assert.equal(player.getModule("transform").facing, -1);

  const state = player.getModule("state");
  state.setFlag("boost");
  assert.equal(state.hasFlag("boost"), true);

  player.update(0.25, { reducedMotion: false });
  player.render({}, { width: 800, height: 600 });
  assert.equal(actor.updates, 1);

  // detach 会复位临时状态但不会销毁全局 actor。
  player.detach(fakeLevel);
  assert.equal(state.hasFlag("boost"), false);
  assert.equal(player.level, null);
  assert.equal(actor.disposed, 0);

  // 替换模块时会清理旧模块。
  const probe2 = new ProbeModule("p2");
  player.registerModule("probe", probe2);
  assert.equal(probe1.destroyed, true);
  assert.equal(player.getModule("probe"), probe2);

  player.dispose();
  assert.equal(actor.disposed, 1);
  assert.ok(events.includes("p1:attach:0.5"));
  assert.ok(events.includes("p1:detach"));
  assert.ok(events.includes("p1:update:0.25"));
  assert.ok(events.includes("p1:render"));
  assert.ok(events.includes("p1:destroy"));
  assert.ok(events.includes("p2:destroy"));
});

test("切换 Level0 实例时复用同一个全局 Player，关卡 destroy 不销毁全局 Player", async () => {
  disposeSharedPlayer();

  const levelA = new Level0();
  await levelA.loadResources();
  await levelA.enter();
  const playerA = levelA.getComponent("player").player;
  assert.ok(playerA instanceof Player);
  assert.equal(playerA.level, levelA);
  playerA.getModule("state").setFlag("temp");

  levelA.destroy();
  assert.equal(playerA.disposed, false);
  assert.equal(playerA.level, null);
  assert.equal(playerA.getModule("state").hasFlag("temp"), false);

  const levelB = new Level0();
  await levelB.loadResources();
  await levelB.enter();
  const playerB = levelB.getComponent("player").player;
  assert.equal(playerB, playerA);
  assert.equal(playerB.level, levelB);

  levelB.destroy();
  disposeSharedPlayer();
});
