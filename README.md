# agh-status-rotator

把工作台状态行变成一台会换梗的文案机：按回合阶段挑选短语、打字机式逐字显现、彩虹渐变着色，还能在预览区放 bilibili 风格的滚动 / 顶部 / 底部弹幕。设置页可实时调整轮换间隔、打字速度、色板、弹幕密度与词库包。

本包由 npm 上游 `status-rotator@0.39.0`（MIT，作者 01Virex）转换而来，保留 14 个词库包、1670 条短语与原有占位符语义。

![状态轮播](assets/status-preview.png)

## 安装

```sh
agh plugins add ./agh-status-rotator-0.39.0.tgz --yes
```

安装后在工作台首页出现「状态轮播」入口；插件同时把 `status.line` 槽位接到同一套引擎，因此不打开设置页也能看到轮换文案。

## 功能

- **阶段感知**：`thinking`（回合刚开始）、`running`（进行中）、`long`（超过 `longAfterMs`）各有一套短语。
- **占位符**：`{elapsed}` `{phase}` `{phaseLabel}` `{locale}` `{date}` `{time}` `{count}`，实时刷新。
- **打字机**：按 `typeSpeedMs` 逐字显现；设为 0 时整句直接出现。
- **彩虹渐变**：7 色默认色板，可改任意颜色；用 `background-clip: text` 上色，不动宿主结构。
- **弹幕预览**：滚动 / 顶部 / 底部三类，白字黑描边、可调不透明度与同屏上限。
- **词库包**：`reverse-proxy`、`deepseek`、`western-ai`、`china-ai`、`coding`、`sysadmin`、`math-physics`、`slacking`、`internet-memes`、`daily`、`community`、`ads`、`star-ask`、`star-route`；默认启用前 10 个，面板里可逐包开关。
- **标题模板 / 空闲文案**：开启后在状态行旁显示 `⏳ {phaseLabel} {elapsed}`，空闲时显示「💤 状态轮播待命」。

![弹幕](assets/danmaku-preview.png)
![主题](assets/appearance-themes.png)

## 工具

四个只读工具，全部返回文字结果，便于在会话里复核或复现面板所见：

| 工具 | 作用 |
| --- | --- |
| `status_rotator_packs` | 列出 14 个词库包的标签、各阶段词条数与默认启用状态 |
| `status_rotator_phrases` | 按 `phase`/`locale` 从启用包中无放回抽取短语，`seed` 可复现 |
| `status_rotator_preview` | 渲染一帧：占位符展开后的文案、渐变样式、打字机字数、弹幕切片 |
| `status_rotator_settings` | 默认设置、数值区间、占位符列表与随包样式表大小 |

示例：

```text
status_rotator_preview { "phase": "running", "locale": "zh", "elapsedMs": 42000, "seed": 7 }
```

## 设置与数据

- 设置保存在工作台客户端存储 `agh-status-rotator:settings`，升级插件不会丢失。
- `client/agnes.client.json` 的 `publicConfig.settings` 只是首次安装的种子值。
- 词库随包发布在 `lib/bank.json`（宿主工具用）与 `client/bank.js`（面板用），内容一致。
- 插件不写文件、不读环境变量、不发起网络请求。

## 从上游转换时的取舍

- 上游把短语文件放在宿主的 JSON 配置路径并通过 HTTP 路由下发；AGH 插件没有可写的宿主配置路由，所以词库改为随包发布，设置改存客户端存储。
- 上游直接改写宿主聊天 DOM 里的状态标签；AGH 对应面是 `status.line` 槽位与一个工作台页面，因此轮播文案走槽位，完整控制面板走 `homeEntries`。
- 上游的 14 套外观主题收敛为同一面板里的色板 / 字重 / 弹幕控制，行为语义保持一致。
- 二进制预览图沿用上游 MIT 资产，仅用于文档展示。

## 许可

MIT，见 [LICENSE](LICENSE)。上游版权归 01Virex 所有。
