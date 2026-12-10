# 更新记录

## v7（2026-12-10）

在不改变现有视觉风格与布局的前提下，择优合入两个设计分支中的全部功能、交互、无障碍与缺陷修复（共 15 项）。

### 功能增强
- **PC 端词表直切**：`index.html` 与 `toefl.html` 顶栏新增两本词书相对路径互切导航（兼容 `file://` 本地直接打开）。
- **全局键盘快捷键**：支持 `←`/`→`（及 `[`/`]`）翻页、`R` 切筛选、`S` 洗牌、`G` 聚焦页码、`T` 切主题、聚焦词卡按 `0/1/2` 直设状态，以及雅思页 `B` 开生词本 / `F` 切重点汇总（自动避开输入框、弹窗与修饰键）。
- **右键直切「已掌握」**：PC 端右键单词卡片直接切换「已掌握 ↔ 待复习」，提升大批量过词效率。
- **可操作消息条与防误触撤销**：普通「待复习」筛选下误点掌握词卡、生词本删除生词均支持内联一键撤销（取消生词本删除弹窗打断）；「全部」视图下本页全部掌握后提供一键「进入下一页」引导。

### 交互与无障碍优化
- **触屏与排版细节**：将悬停样式包裹于 `@media (hover: hover)` 消除触屏悬停粘滞；统计与页码启用等宽数字（`tabular-nums`）；英文词区标注 `lang="en"` 配合 `hyphens: auto` 与超长词字号收敛（`.long` / `.xlong`）；展开页码导航时自动居中当前页；长列表补充 `overscroll-behavior: contain` 防止滚动穿透。
- **无障碍完善**：`pwa.js` 同步维护离线按钮的 `data-state`、`title` 与 `aria-label`；补全 `a:focus-visible` 焦点环；支持系统 `prefers-contrast: more` 与 `prefers-reduced-transparency: reduce` 辅助功能偏好。
- **Bug 修复与缓存升级**：修复 macOS 桌面端字体回退 Arial 的问题；修复 `#pageNavList` 缺少 `position: relative` 导致平板/手机端页码自动滚动偏移的问题；加固 `showMessage` / `showCustomBookMessage` 空值保护与节点引用定时比对；`sw.js` 缓存版本升级至 `v7`（17 项资源）。

---

## v6（2026-12-10）

三端（PC / iPad / 手机）零视觉变化架构重构，为后续多分支独立 UI 设计与统一维护打好基础。

### CSS 分层隔离
- 将原 `styles.css` 与 `ipad-pwa/ipad.css` 拆分为 `styles/tokens.css`、`styles/base.css`、`styles/desktop.css`、`styles/tablet.css` 与 `styles/mobile.css` 五层原生样式表，三端布局物理隔离、互不穿透。

### 单一真源同步机制
- 移除 `ipad-pwa/` 目录中被 Git 重复追踪的共享源码、词表与样式副本，由根目录作为唯一真源。
- 升级 `scripts/sync-ipad.mjs`，直接从根目录与 `ipad-pwa/` 装配 `ipad-pwa/dist/`，新增重复副本拦截、`CACHE_PREFIX` 兼容守卫与缓存版本号变更提醒；`sw.js` 同步升级至 `v6`（17 项离线资源）。

### 核心逻辑轻量解耦
- `vocab-core.js` 改由 CSS 变量（`--theme-color` / `--bg`）动态驱动 `<meta name="theme-color">`，移除色值硬编码。
- 新增 `vocab:stats` 与 `vocab:pagechange` 轻量原生事件，`ipad-pwa/mobile.js` 改为事件订阅并移除 `MutationObserver` 与重复按钮监听。
- 为非核心展示 DOM 节点补充空值保护，并在 `scripts/sync-ipad.mjs` 中区分必选核心 ID 与可选展示节点，允许三端独立裁剪冗余展示元素。

---

## v5（2026-12-09）

面向 iPhone / 手机竖屏重构 PWA 界面与单手交互基础，同时完整保留 iPad 与 PC 端既有布局与离线机制。

### 手机端界面与交互（`<= 600px`）
- **首屏直达单词卡片**：精简顶部栏并默认收起统计卡片、详细进度、低频操作与页面导航至「统计与工具」面板，配以轻量进度胶囊（`本页 x / 25 · 总 x%`），打开即可直接刷词。
- **2 列卡片与触控手感**：手机端默认改为 2 列展示（减少长词折行）、隐藏多余虚线空位格、禁止快速连点误触发文字选中、消除点击高亮延迟并增加轻按缩放反馈。
- **单手吸底翻页与消息浮层**：分页控制固定至底部安全区（大拇指区），翻页或跳页自动平滑回到顶部，页码输入框支持聚焦全选与 `enterkeyhint="go"`；状态提示改为吸底栏上方悬浮 Toast。
- **底部抽屉生词本**：生词本弹窗在手机端改为底部抽屉布局，单行展示词条与操作，打开时不自动弹起键盘遮挡列表。
- **状态栏与离线缓存升级**：浅色主题 `theme-color` 与背景色统一（`#f6f4ef`），新增 `mobile.js` 并将 Service Worker 缓存清单升级至 `v5`（15 项资源）。

---

## v4（2026-12-01）

全项目巡检重构、缺陷清零与性能优化，已同步发布至 iPad OpenAI Sites 并在真机运行验证。

### 架构与工程
- 抽离公共核心模块 `vocab-core.js`（兼容 `file://` 直接双击运行），消除 `app.js` 与 `toefl-app.js` 约 600 行重复代码；通过 `<body data-default-nav-collapsed="true">` 区分 PC 与 iPad 默认导航收起状态，两套环境共享源码字节级一致。
- 新增零依赖脚本 `scripts/sync-ipad.mjs`（自动同步共享文件到 `ipad-pwa/` 与 `dist/`，并校验语法、DOM ID、资源引用、`sw.js` `ASSETS` 覆盖率、`manifest.webmanifest` 与 `.openai/hosting.json`）。
- 新增本地预览脚本 `scripts/preview-ipad.mjs`（模拟线上 `/`、`/toefl` 无后缀路径与 307 重定向）。

### 性能与存储
- **增量 DOM 更新与事件委托**：初始化构建一次页码导航并用 `Uint8Array` 缓存每页统计，点击词卡改为 `#wordGrid` 事件委托 + O(1) 增量计数 + 单页码按钮刷新 + 卡片原地更新，大幅降低 TOEFL 10,367 词页面的点击开销。
- **稀疏存储与精简导出**：`pageOrders` 仅持久化洗牌过的页，`normalizeStatuses` 跳过默认 `0` 项；导出 JSON 改用 64 位 `wordListHash` 替代整本 `wordList`（TOEFL 导出体积从 >350KB 降至 <1KB，导入向下兼容旧版带 `wordList` 备份）。
- 新增同浏览器多标签页 `storage` 事件自动同步，避免多窗口互相覆盖进度。

### Bug 修复与体验优化
- **iPad 点卡不再跳顶**：移除渲染页码导航时牵动外层视口的 `scrollIntoView`，改为仅在切页或展开导航时局部调整 `#pageNavList.scrollTop`。
- **PC 收起侧栏页码修复**：收窄 `.page-nav.collapsed .page-nav-head > div > span` 选择器，修复页码数字被误隐藏只剩 `/` 的问题，并放宽收起宽度避免 3 位数页码截断。
- **特殊模式防护**：雅思「一键筛选 / 随机刷题」下禁用「清空当前页」并阻止后台误清；「重点汇总」禁用洗牌，「随机刷题」改为重排当前随机组。
- **PWA 离线检查加固**：`pwa.js` 修正 `inspectCache()` 异步等待与在途去重、将超时从 5 秒延至 25 秒、补全 `waiting` 状态处理；`sw.js` 合并并发缓存补全调用并升级缓存至 `v4`（14 项资源）。
- **页码与生词本细节**：页码框清空/非法输入恢复原页码而非跳回第 1 页；生词本筛选/搜索下加词给出明确提示，遮罩关闭改用 `pointerdown` 防拖选误关。
- **导出与恢复容错**：Blob URL 释放延迟从 1 秒延至 60 秒以适配 iOS 下载确认；解耦主进度与生词本报错；恢复备份键改为固定 `-recovery-latest` 并用独立 `try/catch` 兜底，避免配额满时阻塞导入。
- **交互与视觉完善**：点击卡片保留/平滑迁移键盘焦点；分页「待复习」全页掌握后展示空状态引导；重点汇总卡片左上角标注来源页码（如 `P2`）并支持一键撤销；统一“已掌握”文案；修复 PC 侧栏纵横向裁切、3 位数页码圆点压字、桌面词卡留白、`button:disabled` 与 `select` 样式；补充 PC 端 `viewport` 与窄屏断点；iPad 深浅主题同步更新 `theme-color`；`manifest.webmanifest` 512 图标 `purpose` 改为 `"any"`。

---

## v3（2026-11-24）

- 修复 OpenAI Sites 将 `/index.html`、`/toefl.html` 以 HTTP 307 重定向到规范路径 `/`、`/toefl` 后，导致 iPad 主屏幕应用飞行模式无法离线启动的问题。
- 将 `manifest.webmanifest` 与 `sw.js` 启动/缓存路径统一为规范路径，下载资源时启用 `redirect: "error"` 拒绝重定向，同时在 `fetch` 拦截中兼容旧主屏幕图标路径，并在状态栏显示缓存版本号。

---

## 早期版本（2026-05）

- 完成雅思核心词（3610 词）与 TOEFL 乱序词（10367 词）离线 5×5 卡片学习工具（Mac / PC 原版），包含分页导航、洗牌、筛选、深浅主题、JSON 备份恢复及雅思独立生词本与强化练习。
- 建立 `ipad-pwa/` 独立离线版本，增加 iPad 响应式布局、主屏幕图标与 Service Worker 离线能力。
