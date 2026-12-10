# iPad / 手机离线版（PWA）

本目录是项目面向 iPad 与手机（iOS / Android）的 PWA 专属源码与发布目录（当前缓存版本 **`v7`**），直接复用根目录的单一真源（`vocab-core.js`、`app.js`、`toefl-app.js`、`styles/` 与两份词表），额外提供 PWA 页面入口、手机端交互增强、Web App Manifest 与 Service Worker 离线缓存。

核心功能、快捷键、撤销机制、词表规模与三端手动数据迁移步骤见 [../README.md](../README.md)，版本历史见 [../CHANGELOG.md](../CHANGELOG.md)。

## 首次安装与离线验收

1. 在 iPad 或手机的浏览器（iOS 推荐 Safari，Android 推荐 Chrome）中打开部署后的固定 HTTPS 网址，并完成网站登录。
2. 等待右上角状态显示 **「已可离线使用 · v7」**（表示全部 17 项运行资源已缓存）。
3. 点击浏览器分享/菜单按钮，选择 **「添加到主屏幕」**（或安装应用）。
4. 从主屏幕打开一次，确认仍显示「已可离线使用 · v7」。
5. 开启飞行模式，划掉应用后重新打开，检查雅思与 TOEFL 两个词表均可正常离线使用。

> 电脑本地版、浏览器网页版与主屏幕 PWA 应用各自拥有独立的浏览器存储。安装完成后请按 [../README.md](../README.md#数据存储与跨设备迁移) 通过 JSON 备份手动导入最新进度。

## 离线机制与更新方式

- **安装与缓存**（`sw.js`）：一次性拉取全部 17 项运行资源（`cache: "reload"`、`redirect: "error"`），任一文件失败则中止安装并保留当前可用版本。
- **路由与旧图标兼容**：在线上托管使用规范无后缀路径（`/` 对应 `index.html`，`/toefl` 对应 `toefl.html`）；旧书签或主屏幕图标访问 `/index.html`、`/toefl.html` 时会由 Service Worker 映射到对应缓存。
- **状态检查与自愈**（`pwa.js`）：页面通过 `MessageChannel` 检查缓存完整性，并同步更新右上角按钮的 `data-state`、`title` 与 `aria-label`；若系统回收了部分缓存，联网点击该按钮会自动补全下载（并发去重、超时 25 秒）。
- **版本更新**：新版本在后台下载，出现 **「离线可用 · 新版待启用」** 后，关闭该网址的所有浏览器标签页及主屏幕应用再重开即可生效。更新只清理旧资源缓存（`vocab-ipad-*`），不会清理 `localStorage` 中的学习记录。

## 专属文件说明

| 文件 | 作用 |
| --- | --- |
| `index.html` / `toefl.html` | PWA 页面入口（加载 `styles/tokens.css`、`base.css`、`tablet.css`、`mobile.css`，含词表切换栏、PWA 元信息、`data-default-nav-collapsed="true"`） |
| `mobile.js` | 手机端交互增强（订阅 `vocab:stats` / `vocab:pagechange` 事件同步进度胶囊与翻页回顶、控制「统计与工具」折叠、展开页码导航时自动居中当前页、聚焦全选页码） |
| `manifest.webmanifest` | 主屏幕应用名称、图标、浅色主题色（`#f6f4ef`）与 `standalone` 启动配置 |
| `pwa.js` | 注册 Service Worker、监听更新、检查离线缓存状态与维护按钮无障碍属性 |
| `sw.js` | 离线资源缓存与请求拦截（`CACHE_PREFIX = "vocab-ipad-"`，当前版本 `v7`，17 项资源） |
| `icons/` | 180 / 192 / 512 像素应用图标 |
| `.openai/hosting.json` | OpenAI Sites 托管项目 ID 与 `dist` 目录配置（勿随意改动） |
| `dist/` | 由 `scripts/sync-ipad.mjs` 装配生成的静态发布目录（Git 忽略） |

## 修改、预览与发布流程

1. 先在正在使用的设备上导出最新 JSON 备份。
2. 修改源码（共享逻辑、词表与各端 `styles/*.css` 均在根目录修改；PWA 专属页面与离线脚本改本目录文件）。
3. 若改动了任意离线运行文件，**必须递增 `sw.js` 中的 `CACHE_NAME` 版本号**（如 `v7` → `v8`，但保持 `CACHE_PREFIX = "vocab-ipad-"` 不变）。
4. 在项目根目录执行装配与全项校验：
   ```sh
   node scripts/sync-ipad.mjs
   ```
5. 本地预览验证（普通静态服务不支持 `/toefl` 无后缀映射会导致 404，请使用内置预览脚本）：
   ```sh
   node scripts/preview-ipad.mjs
   # 访问 http://127.0.0.1:4173/ 与 http://127.0.0.1:4173/toefl
   ```
6. 通过 OpenAI Sites（保持 `.openai/hosting.json` 中的同一个项目和固定网址，避免 `localStorage` 来源变化）重新部署 `dist/`。
7. 在 iPad / 手机联网打开应用，等待「新版待启用」后划掉后台重开，确认新版本号并做飞行模式验证。

## 常见问题排查

| 现象 | 排查与处理 |
| --- | --- |
| 提示「离线安装需要 HTTPS 网址」 | 双击本地 HTML（`file://`）无法注册 Service Worker，需通过 localhost 预览脚本或 HTTPS 网址访问 |
| 首次访问要求登录 | 私有 Sites 站点需联网使用有权限的账号登录 |
| 状态显示「离线资源不完整」或「未确认」 | 保持联网，点击右上角状态按钮重试补全下载 |
| 下载更新后版本号未变化 | 关闭该网站全部浏览器标签页及主屏幕应用后重新打开 |
| 飞行模式重启提示未联网 | 先联网确认主屏幕应用已更新至最新版本并显示「已可离线使用」，重开后再测 |
| 显示「学习记录读取异常」或「未能保存」 | 立即导出当前进度备份，检查浏览器存储空间或隐私模式设置，再通过有效备份恢复 |
| 导入备份失败 | 确认文件与当前词表页面匹配（雅思/TOEFL/生词本各自独立），且词表未被改动 |
