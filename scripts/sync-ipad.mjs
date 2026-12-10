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

// 根目录与 ipad-pwa 共享的源文件
const SHARED_FILES = [
  "vocab-core.js",
  "app.js",
  "toefl-app.js",
  "styles/tokens.css",
  "styles/base.css",
  "styles/tablet.css",
  "styles/mobile.css",
  "core-words.js",
  "toefl-random-words.js"
];

// ipad-pwa 部署到 dist/ 的全部运行文件
const DIST_FILES = [
  "index.html",
  "toefl.html",
  "styles/tokens.css",
  "styles/base.css",
  "styles/tablet.css",
  "styles/mobile.css",
  "vocab-core.js",
  "app.js",
  "toefl-app.js",
  "core-words.js",
  "toefl-random-words.js",
  "mobile.js",
  "pwa.js",
  "sw.js",
  "manifest.webmanifest",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png"
];

const JS_FILES_TO_SYNTAX_CHECK = [
  "vocab-core.js",
  "app.js",
  "toefl-app.js",
  "ipad-pwa/vocab-core.js",
  "ipad-pwa/app.js",
  "ipad-pwa/toefl-app.js",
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

function checkDomBindings() {
  const pairs = [
    ["index.html", ["vocab-core.js", "app.js"]],
    ["toefl.html", ["vocab-core.js", "toefl-app.js"]],
    ["ipad-pwa/index.html", ["ipad-pwa/vocab-core.js", "ipad-pwa/app.js", "ipad-pwa/mobile.js", "ipad-pwa/pwa.js"]],
    ["ipad-pwa/toefl.html", ["ipad-pwa/vocab-core.js", "ipad-pwa/toefl-app.js", "ipad-pwa/mobile.js", "ipad-pwa/pwa.js"]]
  ];

  for (const [htmlRel, scripts] of pairs) {
    const html = fs.readFileSync(path.join(ROOT_DIR, htmlRel), "utf8");
    const ids = new Set();
    for (const match of html.matchAll(/\bid="([^"]+)"/g)) {
      if (ids.has(match[1])) {
        errors.push(`HTML 存在重复 id：${htmlRel} -> #${match[1]}`);
      }
      ids.add(match[1]);
    }

    for (const scriptRel of scripts) {
      const js = fs.readFileSync(path.join(ROOT_DIR, scriptRel), "utf8");
      for (const match of js.matchAll(/getElementById\("([^"]+)"\)/g)) {
        if (!ids.has(match[1])) {
          errors.push(`DOM id 缺失：${scriptRel} 引用 #${match[1]}，但 ${htmlRel} 中未定义`);
        }
      }
    }

    // 检查 HTML 中的 <script src="..."> 与 <link href="..."> 均存在
    const htmlDir = path.dirname(path.join(ROOT_DIR, htmlRel));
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
  const swCode = fs.readFileSync(swPath, "utf8");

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

// 1. 同步根目录共享文件 -> ipad-pwa/
for (const rel of SHARED_FILES) {
  syncFile(path.join(ROOT_DIR, rel), path.join(IPAD_DIR, rel), `${rel} -> ipad-pwa/${rel}`);
}

// 2. 同步 ipad-pwa/ 运行文件 -> ipad-pwa/dist/
for (const rel of DIST_FILES) {
  syncFile(path.join(IPAD_DIR, rel), path.join(DIST_DIR, rel), `ipad-pwa/${rel} -> ipad-pwa/dist/${rel}`);
}

// 3. 执行各项校验
checkSyntax();
checkDomBindings();
const cacheVersion = checkServiceWorkerAndManifest();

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
