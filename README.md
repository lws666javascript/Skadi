# Skadi · 斯卡蒂——进化！

基于 **Vite + Spine 3.8** 的小游戏项目。当前已完成游戏主页、关卡选择页、关卡生命周期架构与共享 Player 组合模块，并在「测试关卡」中接入了地图、角色与 WASD 移动。战斗、碰撞、关卡目标等玩法尚未实现。

## 技术栈

- **构建工具**：Vite 8，原生 JavaScript（ES Modules）
- **动画运行时**：官方 Spine Runtimes 3.8 Canvas 构建
- **主页模型**：`Model/Skadi/263_skadi/build_char_263_skadi.*`（Spine 3.8.99）
- **主页背景**：`public/assets/home/ocean-rain.webp`，由 dsh-imagegen（Qwen Image 3.0 Pro，16:9）生成的夜海暴雨场景，已转为 WebP

Spine 官方 npm 包从 4.0.1 才开始发布，3.8 没有对应的 npm 包，因此项目把官方 `3.8` 分支的 Canvas 构建作为 ES Module 放在 [src/vendor/spine-3.8](src/vendor/spine-3.8/README.md)，仅在文件末尾追加了 `export { spine }` 供 Vite 导入，许可证一并保留。

## 开始使用

要求 Node.js `^20.19.0 || >=22.12.0`。

```bash
npm install
npm run dev
```

默认打开 <http://127.0.0.1:5173/>。

```bash
npm run build     # 生产构建到 dist/
npm run preview   # 本地预览生产构建
npm test          # 关卡生命周期、Player 复用与 WASD 移动测试
```

## 页面与流程

1. **主页**：显示标题「斯卡蒂——进化！」、Spine 吉祥物与主入口。主界面只保留「开始游戏」按钮（右上角另有「设置」）。
2. 点击「开始游戏」会在按钮上方展开**二级菜单**，其中包含「选择关卡」入口；再次点击、点击菜单外或按 `Esc` 会收起菜单。
3. 点击二级菜单中的「选择关卡」进入**关卡选择页**，其中已加入「测试关卡」入口。
4. 点击「测试关卡」后，[LevelPage](src/level/LevelPage.js) 会先实例化 `Level0`（生成），调用资源加载函数，再调用进入函数，随后载入测试关卡的地图与角色，进入可操作的关卡页面。
5. 在关卡中可以用 `W / A / S / D` 移动角色；左上角「返回选关」回到关卡选择页，关卡选择页左上角「返回主页」回到主页。`Esc` 也可以逐级返回。

「设置」仍为占位入口，只保留视觉反馈、控制台日志与 `skadi:ui-action` 事件派发；「开始游戏」用于展开菜单。所有可见 UI 仍然全部绘制在同一张 Canvas 上，DOM 仅保留隐藏的语义按钮供键盘与读屏使用；开始按钮与二级菜单同步 `aria-expanded` / `aria-controls` / `hidden`，主页、关卡选择页、关卡页各自的语义层会随页面切换重建。

主页背景为生成的夜海暴雨图，[HomeBackdrop](src/home/backdrop.js) 负责按页面比例取景，并叠加可读性渐变、角色压暗椭圆、柔化的进化光环、暗角与动态粒子；标题、主按钮和菜单都有独立的深色承托区域。背景图加载失败时会自动回退到程序绘制背景，不影响主页使用。

## 页面隔离

- [src/app/GameApp.js](src/app/GameApp.js) 是唯一的页面宿主：持有 Canvas、主循环、输入、窗口尺寸、`prefers-reduced-motion` 与隐藏语义层，通过 `onAction` 回调切换页面。
- [src/home/](src/home/HomePage.js) 只包含主页相关代码，不导入任何关卡实现；它自己处理 `start` 的菜单展开，并把 `levels` 等动作上报给宿主。
- [src/level/](src/level/Level.js) 只包含关卡框架、关卡页面与关卡实现，不导入任何主页代码。
- [src/ui/](src/ui/canvasUi.js) 是两端共用的纯画布组件/主题工具，不包含任何主页或关卡业务。
- 页面之间互相不引用：`GameApp` 负责把主页的 `levels` 动作路由到关卡选择页，把关卡选择页的 `level:level-0` 动作路由到关卡页。

## 关卡架构

### Level 生命周期

所有关卡继承 [Level](src/level/Level.js) 抽象父类；[LevelRegistry](src/level/LevelRegistry.js) 在注册时会验证继承关系。

```text
new LevelClass()                         GENERATED（构造函数内调用 generate()，初始化即生成）
  └─ await level.loadResources(loader)   LOADED（并发调用复用同一个 Promise）
       └─ await level.enter(context)     ACTIVE（必须在资源加载完成后）
            ├─ level.update(dt, frame)
            ├─ level.render(ctx, frame)
            └─ level.destroy()           DESTROYED（可重复调用）
```

- **生成**：构造函数调用 `generate(options)`。子类在这里注册组件与接口占位，`generate()` 必须是同步方法。
- **资源加载函数**：`loadResources(loader, { signal })`。子类覆盖 `preload(loader, { signal })` 返回资源对象；成功后可重复调用，返回同一份资源；失败后可重试；外部 `AbortSignal` 可取消加载。
- **入口函数**：`enter(context)`。未加载资源时会拒绝进入；加载进行中会等待同一个加载 Promise；成功进入后可重复调用；`onEnter` 与组件的 `enter` 完成前状态为 `entering`。
- **析构**：`destroy()`。可重复调用；中止进行中的资源加载，依次通知组件退出/销毁与 `onDestroy`，调用接口的 `dispose()`，递归释放带 `dispose()` 的资源，清空组件与接口容器；即使单项清理抛错也会继续完成其余清理。构造过程中抛错也会先清理已注册内容再抛出原始错误。
- **运行**：`update` / `render` 仅在 `active` 状态执行；[Level0](src/level/levels/Level0.js) 当前接入了地图与 PlayerComponent。

### Level0：测试关卡

`Level0` 静态 id 为 `level-0`，构造时注册：

- **地图**：[MapComponent](src/level/components/MapComponent.js) 按 cover 绘制 `public/assets/level/level-0-bg.jpg`，并向 Player 提供归一化地图坐标与单格尺寸。
- **玩家**：[PlayerComponent](src/level/components/PlayerComponent.js) 是薄适配层：进入时绑定全局共享的 Player 并应用出生点，离开时只 detach；不会在关卡销毁时销毁全局角色资源。
- **其它组件**：`CameraComponent`、`HudComponent` 仍为占位。
- **接口**（位于 `src/level/interfaces/`）：[InputInterface](src/level/interfaces/InputInterface.js) 已接入 WASD；`RenderInterface`、`AudioInterface`、`StorageInterface` 仍为占位。

关卡页 [LevelPage](src/level/LevelPage.js) 负责调用生命周期、显示加载/错误状态、转发 `update` / `render`，并把键盘事件转发给关卡的 InputInterface。关卡页每一帧结束时会清空 `wasPressed` 的边沿状态。

### Player 与 WASD 移动

[Player](src/player/Player.js) 是全局复用的组合式角色，默认按以下顺序注册模块：

```text
transform → state → input → movement → animation → render
```

- **输入链路**：`GameApp` 的 `keydown / keyup` → `LevelPage.handleKeyDown / handleKeyUp` → `Level0` 的 `InputInterface` → `PlayerInputModule` → `PlayerMovementModule` → `PlayerTransformModule`。
- **键位**：`W` 向上、`S` 向下、`A` 向左、`D` 向右。斜向输入会归一化，不会比直行更快；水平移动会同步 `PlayerTransformModule.facing` 以翻转朝向。
- **状态**：移动时 `PlayerStateModule.moving = true`、`action = "move"`；停止、失焦或离开关卡后恢复为待机状态。
- **速度与边界**：在 [playerConfig.js](src/player/playerConfig.js) 的 `DEFAULT_PLAYER_MOVEMENT` 中调整。默认 `2.2` 格/秒，活动范围 `x: 0.07–0.93`、`y: 0.23–0.85`；移动模块还会结合当前 `MapComponent` 的 cover 绘制矩形与角色尺寸收紧到可见屏幕范围，避免走出画面。
- **输入保护**：只有关卡处于 `ready` 状态时才接收 WASD；带 `Ctrl / Alt / Meta` 的组合键和 `input / textarea / select` 中的按键会被忽略；窗口失焦或标签隐藏时会清空按键状态，防止卡键。
- **键盘层次**：`Esc` 逐级返回仍优先于角色输入；按 `W / A / S / D` 不会触发页面滚动。
- **动画说明**：当前 `263_skadi_front` 骨架提供 `Idle / Attack / Die / Default / Start` 等动作，没有独立走路动画；移动时角色仍播放待机循环，位置、朝向与 `state.action = "move"` 已为后续移动动画接入做好准备。
- **操作范围**：本阶段只处理地图可见边界，不含障碍物碰撞或寻路；角色可以在地图地板上自由移动。

### 新增关卡

1. 在 `src/level/levels/` 新建继承 `Level` 的类，声明静态 `id` / `title` / `description` / `badge` / `order`，在 `generate()` 中注册组件与接口，在 `preload()` 中加载资源。
2. 在 [LevelRegistry](src/level/LevelRegistry.js) 中调用 `registerLevel(LevelX)`。
3. 关卡选择页会自动读取注册表并渲染对应卡片，无需修改主页代码。

## 动画切换频率

修改 [config/home.json](config/home.json) 即可调整主页吉祥物动作的切换频率：

```json
{
  "animationSwitchFrequency": 3
}
```

- `animationSwitchFrequency` 必须是 **1-10 的整数**，数值越大切换越快；`1` 最慢，`10` 最快，默认 `3`。超出范围、小数或非数字会回退到默认值 `3`。
- 循环类动作（Relax / Sit / Sleep）的目标停留秒数如下，实际时长会向上取整到完整循环，不会在循环中途切走；Interact 和 Move 仍只完整播放一遍，随后短暂停留。睡醒后的那一次 Sit 固定播放一个完整循环。

| 档位 | 1 | 2 | 3（默认） | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 循环段目标停留（秒） | 10 | 8.5 | 7 | 6 | 5 | 4 | 3 | 2 | 1.5 | 1 |

- 默认档 `3` 下完整一轮约 43 秒；慢档 `1` 约 51 秒，快档 `10` 约 20 秒。
- **loop 保证**：循环段时长始终是动画完整循环时长的整数倍（或固定整数个循环）。
- **fade 保证**：每次淡入淡出不超过单个循环时长的 60% 且不超过 0.75 秒；每段在淡入结束后至少保留 0.2 秒清晰播放时间，因此下一次淡入开始时上一次过渡已经结束，两次 fade 不会重叠。
- 时长与安全检查位于 [src/home/actionSequence.js](src/home/actionSequence.js)。配置会在 Vite 构建时打包；生产环境修改配置后需要重新执行 `npm run build`（开发模式下修改会触发热更新）。
- `prefers-reduced-motion` 开启时吉祥物动作轮换暂停并保持静态姿势。

## 目录结构

```text
.
├─ index.html                       页面入口
├─ vite.config.js                   Vite 配置（构建时复制 Model/ 到 dist/Model/）
├─ config/
│  └─ home.json                     吉祥物动画切换频率（1-10 整数）
├─ public/
│  ├─ assets/home/
│  │  └─ ocean-rain.webp            主页生成背景（2688×1536）
│  ├─ assets/level/
│  │  ├─ level-0-bg.jpg             测试关卡地图背景（1280×720）
│  │  └─ bg_img.mp4 / bg_img.m4a    选关页背景视频与音频
│  ├─ favicon.svg                   站点图标
├─ src/
│  ├─ main.js                       只负责创建 GameApp
│  ├─ style.css                     Canvas 铺满视口与隐藏语义层样式
│  ├─ content.js                    主页文案、背景与模型资源路径
│  ├─ app/
│  │  └─ GameApp.js                 画布宿主、主循环、输入与页面路由
│  ├─ home/
│  │  ├─ HomePage.js                主页场景
│  │  ├─ layout.js                  主页响应式布局指标
│  │  ├─ backdrop.js                主页背景、光环与粒子
│  │  ├─ mascot.js                  Spine 模型读取、驱动与绘制
│  │  ├─ StartMenuWidget.js         开始按钮与展开的二级菜单
│  │  └─ actionSequence.js          频率换算、loop/fade 约束与播放表
│  ├─ level/
│  │  ├─ Level.js                   所有关卡的抽象父类与生命周期
│  │  ├─ LevelRegistry.js           关卡注册、元数据与工厂
│  │  ├─ LevelPage.js               关卡页：加载、进入、占位画面、返回
│  │  ├─ LevelSelectPage.js         关卡选择页与返回
│  │  ├─ LevelSelectView.js         关卡卡片绘制与布局
│  │  ├─ levelBackdrop.js           关卡页面共用背景
│  │  ├─ levelVideoBackdrop.js      关卡选择页视频背景
│  │  ├─ components/                LevelComponent、MapComponent、PlayerComponent 等
│  │  ├─ interfaces/                InputInterface（WASD）与其它关卡接口
│  │  └─ levels/Level0.js           测试关卡：地图与角色
│  ├─ player/
│  │  ├─ Player.js                  组合式 Player 核心与模块生命周期
│  │  ├─ playerConfig.js            模型、出生点与移动配置
│  │  ├─ playerLoader.js            全局唯一的 Player 加载入口
│  │  ├─ spineActor.js              Spine Actor 加载、更新与绘制
│  │  └─ modules/                   transform / state / input / movement / animation / render
│  ├─ ui/
│  │  ├─ canvasUi.js                UI 状态、命中测试与激活事件
│  │  ├─ widgets.js                 标题、按钮、分组等画布组件
│  │  └─ theme.js                   字体、色板与基础绘制工具
│  └─ vendor/spine-3.8/             官方 Spine 3.8 Canvas 运行时与许可证
├─ tests/
│  ├─ level-lifecycle.test.mjs      Level 构造、加载、进入、析构与注册表测试
│  ├─ player-reuse.test.mjs         Player 单例复用、模块生命周期与关卡解绑测试
│  └─ player-movement.test.mjs      InputInterface、WASD 移动、归一化、边界与关卡集成测试
└─ Model/Skadi/                     角色骨架、图集与贴图资源
```
