#!/usr/bin/env node
"use strict";

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, "..", "ipad-pwa", "dist");
const PORT = Number(process.env.PORT || process.argv[2] || 4173);
const HOST = "127.0.0.1";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png"
};

export function createPreviewServer() {
  return http.createServer((req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Method Not Allowed");
      return;
    }

    const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
    const pathname = decodeURIComponent(url.pathname);

    // 模拟 Sites 平台的规范路径 307 重定向
    if (pathname === "/index.html") {
      res.writeHead(307, { Location: "/" + url.search });
      res.end();
      return;
    }
    if (pathname === "/toefl.html") {
      res.writeHead(307, { Location: "/toefl" + url.search });
      res.end();
      return;
    }

    let relPath;
    if (pathname === "/") {
      relPath = "index.html";
    } else if (pathname === "/toefl") {
      relPath = "toefl.html";
    } else {
      relPath = pathname.replace(/^\/+/, "");
    }

    const resolved = path.resolve(DIST_DIR, relPath);
    if (!resolved.startsWith(DIST_DIR + path.sep) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const headers = {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Cache-Control": relPath === "sw.js" ? "no-store" : "no-cache"
    };
    res.writeHead(200, headers);
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(resolved).pipe(res);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createPreviewServer();
  server.listen(PORT, HOST, () => {
    console.log(`iPad PWA 本地预览服务已启动：http://${HOST}:${PORT}/`);
    console.log(`  雅思核心词：http://${HOST}:${PORT}/`);
    console.log(`  TOEFL 乱序词：http://${HOST}:${PORT}/toefl`);
  });
}
