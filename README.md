# 牌型构筑原型（Cocos Creator 3.x + TypeScript）

> 在线试玩（GitHub Pages）：https://ela0li.github.io/poker-roguelike-demo/

一个基于 **Cocos Creator 3.x + TypeScript** 开发的轻量德州扑克牌型判定与肉鸽构筑原型，核心聚焦于 **核心玩法闭环、逻辑与表现分离、交互手感反馈与平台 SDK 封装**。

## 核心玩法与工程亮点

1. **发 7 选 5 核心计分循环**：每局 3 手出牌 + 限量 3 次重抽，选满 5 张即触发 **0 毫秒实时牌型与预计得分预览**，支持 3 种被动构筑加成叠加（对子/两对 ×2、同花类 +60、尾手 ×1.5）。
2. **逻辑与表现分离**：[Cards.ts](assets/scripts/Cards.ts) 零 `cc` / `wx` 依赖，覆盖全部 10 种牌型（含 `A2345` 与 `10JQKA` 边界及 `AA234` 防误判），可在 Node.js 中独立跑通 15 项单元测试，未来拓展联机可直接复用到服务端权威算分。
3. **交互手感与自定义 Shader**：
   - 选中状态按牌 `id`（`Set<number>`）维护，避免重排错位；`tween` 上浮 +26px 防手机拇指遮挡。
   - 总分在 `update(dt)` 中按帧平滑滚动，避免 `setInterval` 切后台漂移。
   - [TableBg.effect.effect](assets/Shaders/TableBg.effect.effect) 以 0 KB 贴图体积绘制动态暗绿丝绒牌桌，并使用 `gl_FragCoord.xy / cc_screenSize.xy` 规避运行时动态合图对小图 `uv0` 的改写。
4. **微信平台适配封装**：[WxSdk.ts](assets/scripts/WxSdk.ts) 统一通过 `typeof wx !== 'undefined'` 做多环境兼容降级，将 `wx.login` Promise 化，并在激励视频回调中做好 `offClose` 解绑与 `await` 后 `this.isValid` 安全拦截。

## 目录结构

```text
assets/
├── Shaders/     # 动态牌桌着色器与材质（0 贴图体积）
├── prefabs/     # Card 牌面预制体
├── scripts/
│   ├── Cards.ts # 纯逻辑：发牌、牌型判定、构筑算分
│   ├── Game.ts  # 表现层：交互、动画、状态与流程控制
│   └── WxSdk.ts # 微信平台 SDK 适配层
└── scene.scene  # 主场景
docs/            # GitHub Pages 静态发布目录（Web 构建产物）
```
