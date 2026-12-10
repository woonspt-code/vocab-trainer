(function () {
  "use strict";

  var INSPECT_TIMEOUT_MS = 25000;
  var status = document.getElementById("offlineStatus");
  var checkButton = document.getElementById("checkOffline");
  var registration;
  var checking = false;
  var inspectPromise = null;
  var watchedWorkers = typeof WeakSet === "function" ? new WeakSet() : null;

  function setStatus(text, state, detail) {
    status.textContent = text;
    status.dataset.state = state;
    checkButton.dataset.state = state;
    checkButton.title = detail || text;
    checkButton.setAttribute("aria-label", detail || text);
  }

  function inspectCache() {
    if (!registration || !registration.active) {
      return Promise.resolve(false);
    }
    if (inspectPromise) {
      return inspectPromise;
    }

    inspectPromise = new Promise(function (resolve) {
      var settled = false;
      var channel = new MessageChannel();

      function finish(result) {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        channel.port1.close();
        inspectPromise = null;
        resolve(result);
      }

      var timer = window.setTimeout(function () {
        setStatus("离线状态未确认，点击重试", "error", "离线状态未确认，点此重试检查");
        finish(false);
      }, INSPECT_TIMEOUT_MS);

      channel.port1.onmessage = function (event) {
        var data = event && event.data ? event.data : {};
        if (!data.ready) {
          setStatus("离线资源不完整", "error", "离线资源不完整，点此联网补全");
          finish(false);
        } else if (registration.waiting) {
          setStatus("离线可用 · 新版待启用", "ready", "离线可用；新版已就绪，关闭全部窗口重开生效");
          finish(true);
        } else {
          var version = typeof data.version === "string"
            ? data.version.replace("vocab-ipad-", "")
            : "";
          var label = version ? "已可离线使用 · " + version : "已可离线使用";
          setStatus(label, "ready", label);
          finish(true);
        }
      };

      try {
        registration.active.postMessage("OFFLINE_STATUS", [channel.port2]);
      } catch (error) {
        setStatus("离线状态检查失败，点击重试", "error", "离线状态检查失败，点此重试");
        finish(false);
      }
    });

    return inspectPromise;
  }

  function watchWorker(worker) {
    if (!worker) return;
    if (watchedWorkers) {
      if (watchedWorkers.has(worker)) return;
      watchedWorkers.add(worker);
    }
    worker.addEventListener("statechange", function () {
      if (worker.state === "installed" || worker.state === "activated") {
        inspectCache();
      }
      if (worker.state === "redundant") {
        if (registration && registration.active) inspectCache();
        else setStatus("下载未完成，联网后重试", "error");
      }
    });
  }

  async function connect() {
    if (checking) return;
    checking = true;
    checkButton.disabled = true;
    try {
      if (!registration) {
        registration = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
        registration.addEventListener("updatefound", function () {
          watchWorker(registration.installing);
        });
      }
      watchWorker(registration.installing);
      watchWorker(registration.waiting);

      if (registration.active) {
        await inspectCache();
        // An unavailable network must not replace a working offline status.
        registration.update().catch(function () {});
      } else if (registration.waiting) {
        setStatus("新版已就绪，请关闭全部窗口重开", "loading");
      } else {
        setStatus("正在下载离线资源", "loading");
        if (!registration.installing) {
          await registration.update();
          watchWorker(registration.installing);
          watchWorker(registration.waiting);
        }
      }
    } catch (error) {
      setStatus("离线准备失败，点击重试", "error");
    } finally {
      checking = false;
      checkButton.disabled = false;
    }
  }

  checkButton.addEventListener("click", connect);
  window.addEventListener("online", connect);
  navigator.serviceWorker && navigator.serviceWorker.addEventListener("controllerchange", function () {
    inspectCache();
  });

  if (location.protocol === "file:" || !window.isSecureContext || !("serviceWorker" in navigator)) {
    setStatus("离线安装需要 HTTPS 网址", "error");
    checkButton.disabled = true;
    return;
  }
  connect();
}());
