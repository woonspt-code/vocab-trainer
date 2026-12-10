#!/usr/bin/env node
"use strict";

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const IPAD_DIR = path.join(ROOT_DIR, "ipad-pwa");
const DIST_DIR = path.join(IPAD_DIR, "dist");

const CHECK_ONLY = process.argv.includes("--check");

// 根目录单一真源：共享逻辑、词表与 PWA 所需样式层（直接装配到 ipad-pwa/dist/）
const SHARED_FILES = [
  "vocab-core.js",
  "app.js",
  "toefl-app.js",
  "core-words.js",
  "toefl-random-words.js",
  "styles/tokens.css",
  "styles/base.css",
  "styles/tablet.css",
  "styles/mobile.css"
];

// ipad-pwa/ 专属源文件（直接装配到 ipad-pwa/dist/）
const PWA_FILES = [
  "index.html",
  "toefl.html",
  "mobile.js",
  "pwa.js",
  "sw.js",
  "manifest.webmanifest",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png"
];

const DIST_FILES = [...PWA_FILES, ...SHARED_FILES];

const JS_FILES_TO_SYNTAX_CHECK = [
  "vocab-core.js",
  "app.js",
  "toefl-app.js",
  "ipad-pwa/mobile.js",
  "ipad-pwa/pwa.js",
  "ipad-pwa/sw.js",
  "ipad-pwa/dist/vocab-core.js",
  "ipad-pwa/dist/app.js",
  "ipad-pwa/dist/toefl-app.js",
  "ipad-pwa/dist/mobile.js",
  "ipad-pwa/dist/pwa.js",
  "ipad-pwa/dist/sw.js"
];

const errors = [];
const warnings = [];
let copiedCount = 0;

function filesEqual(src, dst) {
  if (!fs.existsSync(dst)) {
    return false;
  }
  return fs.readFileSync(src).equals(fs.readFileSync(dst));
}

function syncFile(src, dst, label) {
  if (!fs.existsSync(src)) {
    errors.push(`源文件缺失：${label} (${src})`);
    return;
  }
  if (filesEqual(src, dst)) {
    return;
  }
  if (CHECK_ONLY) {
    errors.push(`文件不同步：${label}`);
    return;
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  copiedCount += 1;
}

function walkFiles(dir, prefix = "") {
  const result = [];
  if (!fs.existsSync(dir)) {
    return result;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".DS_Store") {
      continue;
    }
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...walkFiles(full, rel));
    } else {
      result.push(rel);
    }
  }
  return result;
}

function checkNoDuplicateSharedCopies() {
  for (const rel of SHARED_FILES) {
    const duplicatePath = path.join(IPAD_DIR, rel);
    if (fs.existsSync(duplicatePath)) {
      errors.push(`发现重复的共享文件副本：ipad-pwa/${rel}（请仅维护根目录真源）`);
    }
  }
}

function checkSyntax() {
  for (const rel of JS_FILES_TO_SYNTAX_CHECK) {
    const full = path.join(ROOT_DIR, rel);
    if (!fs.existsSync(full)) {
      errors.push(`缺少待检查脚本：${rel}`);
      continue;
    }
    try {
      execFileSync(process.execPath, ["--check", full], { stdio: "pipe" });
    } catch (error) {
      errors.push(`语法检查失败：${rel}\n${error.stderr ? error.stderr.toString() : error.message}`);
    }
  }
}

// 允许端专属布局按需省略的可选展示节点（核心逻辑均已做空值保护）
const OPTIONAL_UI_IDS = new Set([
  "totalCount",
  "pendingCount",
  "topFocusCount",
  "familiarCount",
  "overallProgressText",
  "overallProgressFill",
  "pageProgressText",
  "pageProgressFill",
  "focusCount",
  "completedPagesCount",
  "pageNav",
  "pageNavCurrent",
  "pageNavTotal",
  "pageNavToggle",
  "pageNavStatus",
  "pageNavFill",
  "pageNavList",
  "themeText"
]);

function checkDomBindings() {
  const pairs = [
    ["index.html", ["vocab-core.js", "app.js"]],
    ["toefl.html", ["vocab-core.js", "toefl-app.js"]],
    ["ipad-pwa/dist/index.html", ["ipad-pwa/dist/vocab-core.js", "ipad-pwa/dist/app.js", "ipad-pwa/dist/mobile.js", "ipad-pwa/dist/pwa.js"]],
    ["ipad-pwa/dist/toefl.html", ["ipad-pwa/dist/vocab-core.js", "ipad-pwa/dist/toefl-app.js", "ipad-pwa/dist/mobile.js", "ipad-pwa/dist/pwa.js"]]
  ];

  for (const [htmlRel, scripts] of pairs) {
    const htmlFull = path.join(ROOT_DIR, htmlRel);
    if (!fs.existsSync(htmlFull)) {
      errors.push(`HTML 文件缺失：${htmlRel}`);
      continue;
    }
    const html = fs.readFileSync(htmlFull, "utf8");
    const ids = new Set();
    for (const match of html.matchAll(/\bid="([^"]+)"/g)) {
      if (ids.has(match[1])) {
        errors.push(`HTML 存在重复 id：${htmlRel} -> #${match[1]}`);
      }
      ids.add(match[1]);
    }

    for (const scriptRel of scripts) {
      const scriptFull = path.join(ROOT_DIR, scriptRel);
      if (!fs.existsSync(scriptFull)) {
        errors.push(`脚本缺失：${scriptRel}`);
        continue;
      }
      const js = fs.readFileSync(scriptFull, "utf8");
      for (const match of js.matchAll(/getElementById\("([^"]+)"\)/g)) {
        const id = match[1];
        if (!ids.has(id) && !OPTIONAL_UI_IDS.has(id)) {
          errors.push(`核心 DOM id 缺失：${scriptRel} 引用 #${id}，但 ${htmlRel} 中未定义`);
        }
      }
    }

    // 检查 HTML 中的 <script src="..."> 与 <link href="..."> 均存在
    const htmlDir = path.dirname(htmlFull);
    for (const match of html.matchAll(/<(?:script|link)\b[^>]+(?:src|href)="([^"]+)"/g)) {
      const ref = match[1];
      if (/^(https?:|data:|#)/.test(ref)) {
        continue;
      }
      if (!fs.existsSync(path.join(htmlDir, ref))) {
        errors.push(`资源引用缺失：${htmlRel} -> ${ref}`);
      }
    }
  }
}

function checkServiceWorkerAndManifest() {
  const swPath = path.join(DIST_DIR, "sw.js");
  if (!fs.existsSync(swPath)) {
    errors.push("缺少 ipad-pwa/dist/sw.js");
    return "(未识别)";
  }
  const swCode = fs.readFileSync(swPath, "utf8");

  const prefixMatch = swCode.match(/const\s+CACHE_PREFIX\s*=\s*"([^"]+)"/);
  if (!prefixMatch || prefixMatch[1] !== "vocab-ipad-") {
    errors.push('ipad-pwa/sw.js 的 CACHE_PREFIX 必须保持为 "vocab-ipad-" 以兼容旧版离线缓存清理');
  }

  const versionMatch = swCode.match(/const\s+CACHE_NAME\s*=\s*CACHE_PREFIX\s*\+\s*"([^"]+)"/);
  const cacheVersion = versionMatch ? versionMatch[1] : "(未识别)";

  const assetsMatch = swCode.match(/const\s+ASSETS\s*=\s*\[([\s\S]*?)\];/);
  if (!assetsMatch) {
    errors.push("无法解析 ipad-pwa/dist/sw.js 中的 ASSETS 数组");
    return cacheVersion;
  }

  const assets = [...assetsMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const mappedDistFiles = new Set();

  for (const asset of assets) {
    let rel;
    if (asset === "./") {
      rel = "index.html";
    } else if (asset === "./toefl") {
      rel = "toefl.html";
    } else {
      rel = asset.replace(/^\.\//, "");
    }
    mappedDistFiles.add(rel);
    if (!fs.existsSync(path.join(DIST_DIR, rel))) {
      errors.push(`sw.js ASSETS 指向不存在的文件：${asset} -> dist/${rel}`);
    }
  }

  for (const rel of DIST_FILES) {
    if (rel === "sw.js") {
      continue;
    }
    if (!mappedDistFiles.has(rel)) {
      errors.push(`dist/${rel} 未加入 sw.js ASSETS 缓存清单`);
    }
  }

  // 检查 dist 中是否存在多余文件
  const actualDistFiles = walkFiles(DIST_DIR);
  const expectedSet = new Set(DIST_FILES);
  for (const rel of actualDistFiles) {
    if (!expectedSet.has(rel)) {
      errors.push(`dist/ 存在多余文件：${rel}`);
    }
  }

  // 检查 manifest.webmanifest
  const manifestPath = path.join(DIST_DIR, "manifest.webmanifest");
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    if (Array.isArray(manifest.icons)) {
      for (const icon of manifest.icons) {
        if (!icon.src || !fs.existsSync(path.join(DIST_DIR, icon.src))) {
          errors.push(`manifest 图标文件缺失：${icon.src}`);
        }
      }
    }
  } catch (error) {
    errors.push(`manifest.webmanifest 解析失败：${error.message}`);
  }

  // 检查 hosting.json 存在
  const hostingPath = path.join(IPAD_DIR, ".openai", "hosting.json");
  if (!fs.existsSync(hostingPath)) {
    errors.push("缺少 ipad-pwa/.openai/hosting.json");
  }

  return cacheVersion;
}

function checkCacheVersionReminder(currentVersion) {
  try {
    const changed = execFileSync("git", ["status", "--porcelain"], {
      cwd: ROOT_DIR,
      stdio: ["ignore", "pipe", "ignore"]
    }).toString("utf8");
    const watchedSources = new Set([
      ...SHARED_FILES,
      ...PWA_FILES.filter((f) => f !== "sw.js").map((f) => `ipad-pwa/${f}`)
    ]);
    const hasRuntimeChanges = changed.split("\n").some((line) => {
      const file = line.slice(3).trim();
      return watchedSources.has(file);
    });
    if (!hasRuntimeChanges) {
      return;
    }
    const headSw = execFileSync("git", ["show", "HEAD:ipad-pwa/sw.js"], {
      cwd: ROOT_DIR,
      stdio: ["ignore", "pipe", "ignore"]
    }).toString("utf8");
    const headVersionMatch = headSw.match(/const\s+CACHE_NAME\s*=\s*CACHE_PREFIX\s*\+\s*"([^"]+)"/);
    if (headVersionMatch && headVersionMatch[1] === currentVersion) {
      warnings.push(`检测到离线运行资源相对 HEAD 有改动，但 sw.js 缓存版本仍为 ${currentVersion}；正式发布前请确认是否需要递增版本号。`);
    }
  } catch (ignored) {
    // Skip reminder when git is unavailable or repository has no HEAD.
  }
}

// 1. 根目录共享真源 -> ipad-pwa/dist/
for (const rel of SHARED_FILES) {
  syncFile(path.join(ROOT_DIR, rel), path.join(DIST_DIR, rel), `${rel} -> ipad-pwa/dist/${rel}`);
}

// 2. ipad-pwa/ 专属文件 -> ipad-pwa/dist/
for (const rel of PWA_FILES) {
  syncFile(path.join(IPAD_DIR, rel), path.join(DIST_DIR, rel), `ipad-pwa/${rel} -> ipad-pwa/dist/${rel}`);
}

// 3. 执行各项校验
checkNoDuplicateSharedCopies();
checkSyntax();
checkDomBindings();
const cacheVersion = checkServiceWorkerAndManifest();
checkCacheVersionReminder(cacheVersion);

if (errors.length > 0) {
  console.error("校验失败：");
  for (const err of errors) {
    console.error("  - " + err);
  }
  process.exit(1);
}

console.log(CHECK_ONLY
  ? `校验通过（只读检查，未修改文件）。当前 SW 缓存版本：${cacheVersion}`
  : `同步与校验完成（更新了 ${copiedCount} 个文件）。当前 SW 缓存版本：${cacheVersion}`
);

for (const warn of warnings) {
  console.log("提示：" + warn);
}
