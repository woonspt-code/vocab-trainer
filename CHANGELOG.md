# 更新记录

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
