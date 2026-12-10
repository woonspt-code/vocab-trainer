# 英语词汇学习工具

一个纯离线、无构建依赖的英语词汇学习工具，支持本地 PC 浏览器双击使用，以及 iPad / 手机端 PWA 主屏幕离线安装。

- **Mac / PC 原版**（根目录）：双击 `index.html` / `toefl.html` 直接使用，无需启动服务。
- **iPad / 手机离线版**（`ipad-pwa/`）：基于共享源码追加平板与手机竖屏单手交互样式、Web App Manifest 与 Service Worker 离线缓存，部署与排障见 [ipad-pwa/README.md](ipad-pwa/README.md)。
- **版本更新记录**：见 [CHANGELOG.md](CHANGELOG.md)。

## 快速开始

- **PC 端**：保持根目录文件完整，直接用浏览器（推荐 Chrome / Safari）打开 `index.html`（雅思核心词）或 `toefl.html`（TOEFL 乱序词）。
- **iPad / 手机端**：通过部署后的固定 HTTPS 网址访问并添加到主屏幕离线使用，详见 [ipad-pwa/README.md](ipad-pwa/README.md)。

## 词表规模与来源

| 页面 | 词表文件 | 全局变量 | 词数 | 页数 | 每页 |
| --- | --- | --- | ---: | ---: | ---: |
| 雅思核心词 | `core-words.js` | `window.IELTS_CORE_WORDS` | 3610 | 145 | 25 |
| TOEFL 乱序词 | `toefl-random-words.js` | `window.TOEFL_RANDOM_WORDS` | 10367 | 415 | 25 |

两份词表均已校验无空项、首尾空格、异常字符与重复项。

- **雅思核心词**（`core-words.js`）：来源于开源项目 [fanhongtao/IELTS](https://github.com/fanhongtao/IELTS)。
- **TOEFL 乱序词**（`toefl-random-words.js`）：整理自网络公开资源。

## 核心功能

### 学习状态

点击单词卡片按顺序循环切换：

```text
待复习 -> 重点 -> 已掌握 -> 待复习
```

- 顶部统计中的「待复习」只计算未标记的默认待复习词；
- 工具栏筛选「待复习」展示所有尚未掌握的词（包含「重点」词），当页全部掌握后提供「查看全部 / 进入下一页」引导。

### 通用功能（雅思 & TOEFL）

- 上一页 / 下一页、输入页码回车跳转、页面导航栏快速跳转与收起/展开。
- 重新洗牌当前页、清空当前页学习状态。
- 显示「全部」或只看「待复习」。
- 总体完成率、当前页完成率、重点词数与已完成页数统计。
- 深色 / 浅色主题切换。
- 学习进度 JSON 导出与导入（校验词表及顺序，覆盖前确认）。
- 同浏览器多标签页自动通过 `storage` 事件同步状态。

### 雅思页面专属功能

- **一键筛选（重点词汇总）**：汇总全本重点词，卡片左上角标注来源页码（如 `P2`），误点移出后支持一键撤销。
- **随机刷题**：从全部未掌握词中随机抽取最多 25 词，可重复点击换组或洗牌当前随机组。
- **独立生词本**：记录阅读/听力生词，支持搜索、普通/高亮筛选、排序、分页与独立导入导出。

## 数据存储与跨设备迁移

所有学习记录均保存在当前浏览器的 `localStorage` 中，无云端自动同步：

| 数据 | `localStorage` Key | 导出文件名 |
| --- | --- | --- |
| 雅思核心词进度 | `ielts-core-vocab-progress-v1` | `ielts-vocab-progress.json` |
| 雅思独立生词本 | `ielts-custom-vocab-v1` | `ielts-custom-vocab.json` |
| TOEFL 乱序词进度 | `toefl-random-vocab-progress-v1` | `toefl-random-vocab-progress.json` |

**Mac ↔ iPad 迁移步骤**：

1. 在最新学习的设备上分别导出需要的 JSON 文件（通过 iCloud 云盘等方式传到目标设备）。
2. 在目标设备打开对应词表页面，点击「导入进度」（生词本在其弹窗内点击「导入生词」）并确认覆盖。
3. 核对页码、重点词和已掌握数量后即可继续学习。

> 导入会整份覆盖目标设备的对应记录，暂不支持自动合并两边各自新增的进度。

## 目录结构与开发命令

```text
vocab/
├── README.md                 # 项目总览与日常使用说明
├── CHANGELOG.md              # 版本变更与优化记录
├── index.html                # 雅思核心词页面（PC 版）
├── toefl.html                # TOEFL 乱序词页面（PC 版）
├── vocab-core.js             # 共享核心逻辑（状态、稀疏存储、增量渲染、导入导出、多标签同步、自定义事件）
├── app.js                    # 雅思专属扩展（生词本、重点汇总、随机刷题）
├── toefl-app.js              # TOEFL 页面配置入口
├── styles/
│   ├── tokens.css            # 视觉变量与深浅主题色板（唯一设计 Token 源）
│   ├── base.css              # 跨端共享组件基础样式
│   ├── desktop.css           # 电脑端专属布局与桌面窄屏断点
│   ├── tablet.css            # 平板（iPad）专属触摸布局
│   └── mobile.css            # 手机端专属竖屏单手布局
├── core-words.js             # 雅思核心词表
├── toefl-random-words.js     # TOEFL 乱序词表
├── scripts/
│   ├── sync-ipad.mjs         # 从根目录单一真源与 ipad-pwa/ 装配 dist/ 并执行全项校验
│   └── preview-ipad.mjs      # PWA 无后缀路由本地预览服务
└── ipad-pwa/                 # PWA 专属入口、离线脚本与发布目录（详见 ipad-pwa/README.md）
```

常用维护命令（需本机安装 Node.js，零第三方依赖）：

```sh
# 修改根目录或 ipad-pwa/ 源码后，装配 dist/ 并做全项校验
node scripts/sync-ipad.mjs

# 仅执行只读校验（语法、DOM ID、资源引用、sw.js 清单、dist 一致性）
node scripts/sync-ipad.mjs --check

# 启动 iPad 版离线路由本地预览服务（默认 http://127.0.0.1:4173/）
node scripts/preview-ipad.mjs
```

## 注意事项

- 不要随意修改词表全局变量名（`window.IELTS_CORE_WORDS`、`window.TOEFL_RANDOM_WORDS`）。
- 学习进度以词表数组索引关联，增删或重排词表内容会导致旧进度错位或校验不通过，修改词表前请务必先导出备份。
