(function (global) {
  "use strict";

  var PAGE_SIZE = 25;
  var STATUS_PENDING = 0;
  var STATUS_FOCUS = 1;
  var STATUS_MASTERED = 2;
  var STATUS_LABELS = ["待复习", "重点", "已掌握"];
  var BLOB_REVOKE_DELAY_MS = 60000;

  function clampNumber(value, min, max) {
    var number = Number(value);
    if (!Number.isFinite(number)) {
      return min;
    }
    return Math.min(Math.max(Math.floor(number), min), max);
  }

  function shuffleArray(items) {
    var result = items.slice();
    for (var index = result.length - 1; index > 0; index -= 1) {
      var randomIndex = Math.floor(Math.random() * (index + 1));
      var temp = result[index];
      result[index] = result[randomIndex];
      result[randomIndex] = temp;
    }
    return result;
  }

  function computeWordListHash(words) {
    var h1 = 0x811c9dc5;
    var h2 = 0x01000193;
    for (var i = 0; i < words.length; i += 1) {
      var word = String(words[i]);
      for (var j = 0; j < word.length; j += 1) {
        var code = word.charCodeAt(j);
        h1 ^= code;
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= code + ((i + 1) & 0xff);
        h2 = Math.imul(h2, 0x85ebca6b);
      }
      h1 ^= 0x1f;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= 0x1f;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
  }

  function wordListsEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    for (var i = 0; i < a.length; i += 1) {
      if (a[i] !== b[i]) {
        return false;
      }
    }
    return true;
  }

  function downloadJson(filename, payload) {
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, BLOB_REVOKE_DELAY_MS);
  }

  function safeWriteRecovery(storageKey, rawValue) {
    if (rawValue === null || rawValue === undefined) {
      return;
    }
    try {
      localStorage.setItem(storageKey + "-recovery-latest", rawValue);
    } catch (ignored) {
      // Do not block recovery import if storage quota is full.
    }
  }

  function getPreferredTheme() {
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
    return "light";
  }

  function getDefaultNavCollapsed(config) {
    if (typeof config.defaultNavCollapsed === "boolean") {
      return config.defaultNavCollapsed;
    }
    return Boolean(document.body && document.body.dataset.defaultNavCollapsed === "true");
  }

  function getLengthClass(word) {
    var text = String(word || "");
    var parts = text.split(/[\s\-\/]+/);
    var maxPart = 0;
    for (var i = 0; i < parts.length; i += 1) {
      if (parts[i].length > maxPart) {
        maxPart = parts[i].length;
      }
    }
    if (maxPart >= 15 || text.length >= 18) {
      return " xlong";
    }
    if (maxPart >= 12 || text.length >= 15) {
      return " long";
    }
    return "";
  }

  function getStatusClass(status) {
    if (status === STATUS_FOCUS) {
      return "focus";
    }
    if (status === STATUS_MASTERED) {
      return "mastered";
    }
    return "pending";
  }

  function getPercent(value, total) {
    if (!total) {
      return 0;
    }
    return Math.round((value / total) * 100);
  }

  function setText(el, value) {
    if (el) {
      el.textContent = String(value);
    }
  }

  function readThemeColor(theme) {
    if (typeof window.getComputedStyle === "function" && document.documentElement) {
      var computed = window.getComputedStyle(document.documentElement);
      var value = String(
        computed.getPropertyValue("--theme-color") ||
        computed.getPropertyValue("--bg") ||
        ""
      ).trim();
      if (value) {
        return value;
      }
    }
    return theme === "dark" ? "#11151b" : "#f2f4f7";
  }

  function emitEvent(name, detail) {
    if (typeof document.dispatchEvent !== "function" || typeof CustomEvent !== "function") {
      return;
    }
    document.dispatchEvent(new CustomEvent(name, { detail: detail }));
  }

  function createApp(config) {
    var WORDS = Array.isArray(config.words) ? config.words : [];
    var TOTAL_PAGES = Math.ceil(WORDS.length / PAGE_SIZE);
    var WORD_LIST_HASH = computeWordListHash(WORDS);
    var STORAGE_KEY = config.storageKey;
    var APP_ID = config.appId;
    var EXPORT_FILENAME = config.exportFilename;
    var IMPORT_CONFIRM_TEXT = config.importConfirmText || "导入会覆盖当前学习进度，确定继续吗？";
    var IMPORT_ERROR_TEXT = config.importErrorText || "导入失败：请选择有效的 JSON 进度文件。";
    var DEFAULT_NAV_COLLAPSED = getDefaultNavCollapsed(config);

    var elements = {
      totalCount: document.getElementById("totalCount"),
      pendingCount: document.getElementById("pendingCount"),
      topFocusCount: document.getElementById("topFocusCount"),
      familiarCount: document.getElementById("familiarCount"),
      prevPage: document.getElementById("prevPage"),
      nextPage: document.getElementById("nextPage"),
      pageInput: document.getElementById("pageInput"),
      pageTotalText: document.getElementById("pageTotalText"),
      pageNav: document.getElementById("pageNav"),
      pageNavCurrent: document.getElementById("pageNavCurrent"),
      pageNavTotal: document.getElementById("pageNavTotal"),
      pageNavToggle: document.getElementById("pageNavToggle"),
      pageNavStatus: document.getElementById("pageNavStatus"),
      pageNavFill: document.getElementById("pageNavFill"),
      pageNavList: document.getElementById("pageNavList"),
      filterAll: document.getElementById("filterAll"),
      filterReview: document.getElementById("filterReview"),
      shufflePage: document.getElementById("shufflePage"),
      clearPage: document.getElementById("clearPage"),
      exportData: document.getElementById("exportData"),
      importData: document.getElementById("importData"),
      importFile: document.getElementById("importFile"),
      themeToggle: document.getElementById("themeToggle"),
      themeText: document.getElementById("themeText"),
      overallProgressText: document.getElementById("overallProgressText"),
      overallProgressFill: document.getElementById("overallProgressFill"),
      pageProgressText: document.getElementById("pageProgressText"),
      pageProgressFill: document.getElementById("pageProgressFill"),
      focusCount: document.getElementById("focusCount"),
      completedPagesCount: document.getElementById("completedPagesCount"),
      wordGrid: document.getElementById("wordGrid"),
      message: document.getElementById("message")
    };

    var storageReadFailed = false;
    var storageError = "";
    var state = loadState();
    var messageTimer = null;

    var pageNavButtons = [];
    var lastActiveNavPage = -1;
    var pageMasteredCounts = new Uint8Array(TOTAL_PAGES);
    var pageFocusCounts = new Uint8Array(TOTAL_PAGES);
    var totalMastered = 0;
    var totalFocus = 0;
    var completedPagesCount = 0;

    var api = {
      WORDS: WORDS,
      PAGE_SIZE: PAGE_SIZE,
      TOTAL_PAGES: TOTAL_PAGES,
      WORD_LIST_HASH: WORD_LIST_HASH,
      STATUS_PENDING: STATUS_PENDING,
      STATUS_FOCUS: STATUS_FOCUS,
      STATUS_MASTERED: STATUS_MASTERED,
      STATUS_LABELS: STATUS_LABELS,
      elements: elements,
      clampNumber: clampNumber,
      shuffleArray: shuffleArray,
      downloadJson: downloadJson,
      safeWriteRecovery: safeWriteRecovery,
      getState: function () {
        return state;
      },
      getStatus: getStatus,
      getStatusClass: getStatusClass,
      getPageForWord: getPageForWord,
      getCurrentOrder: getCurrentOrder,
      getVisibleWordsForPage: getVisibleWordsForPage,
      getReviewableWordIds: getReviewableWordIds,
      getFocusWordIds: getFocusWordIds,
      setWordStatus: setWordStatus,
      saveState: saveState,
      render: render,
      renderGrid: renderGrid,
      showMessage: showMessage,
      emitPageChange: emitPageChange
    };

    function getPageBounds(page) {
      var start = page * PAGE_SIZE;
      var end = Math.min(start + PAGE_SIZE, WORDS.length);
      return { start: start, end: end, size: Math.max(end - start, 0) };
    }

    function getPageSize(page) {
      if (page < 0 || page >= TOTAL_PAGES) {
        return 0;
      }
      var start = page * PAGE_SIZE;
      return Math.min(PAGE_SIZE, WORDS.length - start);
    }

    function getPageForWord(wordId) {
      return Math.floor(wordId / PAGE_SIZE);
    }

    function buildDefaultOrder(page) {
      var bounds = getPageBounds(page);
      var order = [];
      for (var id = bounds.start; id < bounds.end; id += 1) {
        order.push(id);
      }
      return order;
    }

    function isDefaultOrder(page, order) {
      var bounds = getPageBounds(page);
      if (!Array.isArray(order) || order.length !== bounds.size) {
        return false;
      }
      for (var index = 0; index < bounds.size; index += 1) {
        if (order[index] !== bounds.start + index) {
          return false;
        }
      }
      return true;
    }

    function createDefaultState() {
      return {
        version: 1,
        theme: getPreferredTheme(),
        currentPage: 0,
        filter: "all",
        navCollapsed: DEFAULT_NAV_COLLAPSED,
        statuses: {},
        pageOrders: {}
      };
    }

    function loadState() {
      var fallback = createDefaultState();
      try {
        var raw = localStorage.getItem(STORAGE_KEY);
        if (raw === null) {
          storageReadFailed = false;
          storageError = "";
          return fallback;
        }
        var parsed = JSON.parse(raw);
        validateProgressState(parsed);
        storageReadFailed = false;
        storageError = "";
        return normalizeState(parsed, fallback);
      } catch (error) {
        storageReadFailed = true;
        storageError = "学习记录读取异常，已暂停写入以保留原数据。请导入有效备份恢复。";
        return fallback;
      }
    }

    function normalizeState(value, fallback) {
      var normalized = Object.assign({}, fallback, value || {});
      normalized.currentPage = clampNumber(normalized.currentPage, 0, Math.max(TOTAL_PAGES - 1, 0));
      normalized.filter = normalized.filter === "review" ? "review" : "all";
      normalized.theme = normalized.theme === "dark" ? "dark" : "light";
      normalized.navCollapsed = normalized.navCollapsed === true;
      normalized.statuses = normalizeStatuses(normalized.statuses);
      normalized.pageOrders = normalizeOrders(normalized.pageOrders);
      return normalized;
    }

    function normalizeStatuses(statuses) {
      var output = {};
      if (!statuses || typeof statuses !== "object") {
        return output;
      }
      Object.keys(statuses).forEach(function (key) {
        var id = Number(key);
        var value = Number(statuses[key]);
        if (Number.isInteger(id) && id >= 0 && id < WORDS.length &&
            (value === STATUS_FOCUS || value === STATUS_MASTERED)) {
          output[id] = value;
        }
      });
      return output;
    }

    // Sparse storage: only persist pages whose order differs from the default sequence.
    function normalizeOrders(orders) {
      var sparse = {};
      if (!orders || typeof orders !== "object") {
        return sparse;
      }

      Object.keys(orders).forEach(function (key) {
        var page = Number(key);
        if (!Number.isInteger(page) || String(page) !== key || page < 0 || page >= TOTAL_PAGES) {
          return;
        }
        var imported = orders[key];
        if (!Array.isArray(imported)) {
          return;
        }
        var bounds = getPageBounds(page);
        var seen = Object.create(null);
        var clean = [];
        for (var i = 0; i < imported.length; i += 1) {
          var numericId = Number(imported[i]);
          if (Number.isInteger(numericId) && numericId >= bounds.start && numericId < bounds.end && !seen[numericId]) {
            seen[numericId] = true;
            clean.push(numericId);
          }
        }
        for (var id = bounds.start; id < bounds.end; id += 1) {
          if (!seen[id]) {
            clean.push(id);
          }
        }
        if (!isDefaultOrder(page, clean)) {
          sparse[page] = clean;
        }
      });

      return sparse;
    }

    function saveState(importedState) {
      if (storageReadFailed && !importedState) {
        showMessage(storageError);
        return false;
      }
      try {
        if (storageReadFailed) {
          var original = localStorage.getItem(STORAGE_KEY);
          safeWriteRecovery(STORAGE_KEY, original);
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(importedState || state));
        storageReadFailed = false;
        storageError = "";
        return true;
      } catch (error) {
        storageError = "学习记录未能保存，请立即导出进度备份，并检查浏览器存储设置。";
        showMessage(storageError);
        return false;
      }
    }

    function recomputeStatsCache() {
      pageMasteredCounts.fill(0);
      pageFocusCounts.fill(0);
      totalMastered = 0;
      totalFocus = 0;
      completedPagesCount = 0;

      Object.keys(state.statuses).forEach(function (key) {
        var wordId = Number(key);
        var status = state.statuses[key];
        var page = getPageForWord(wordId);
        if (status === STATUS_MASTERED) {
          totalMastered += 1;
          pageMasteredCounts[page] += 1;
        } else if (status === STATUS_FOCUS) {
          totalFocus += 1;
          pageFocusCounts[page] += 1;
        }
      });

      for (var page = 0; page < TOTAL_PAGES; page += 1) {
        var size = getPageSize(page);
        if (size > 0 && pageMasteredCounts[page] === size) {
          completedPagesCount += 1;
        }
      }
    }

    function applyStatusDeltaToStats(wordId, prevStatus, nextStatus) {
      if (prevStatus === nextStatus) {
        return;
      }
      var page = getPageForWord(wordId);
      var size = getPageSize(page);
      var wasCompleted = size > 0 && pageMasteredCounts[page] === size;

      if (prevStatus === STATUS_MASTERED) {
        totalMastered -= 1;
        pageMasteredCounts[page] -= 1;
      } else if (prevStatus === STATUS_FOCUS) {
        totalFocus -= 1;
        pageFocusCounts[page] -= 1;
      }

      if (nextStatus === STATUS_MASTERED) {
        totalMastered += 1;
        pageMasteredCounts[page] += 1;
      } else if (nextStatus === STATUS_FOCUS) {
        totalFocus += 1;
        pageFocusCounts[page] += 1;
      }

      var isCompleted = size > 0 && pageMasteredCounts[page] === size;
      if (isCompleted && !wasCompleted) {
        completedPagesCount += 1;
      } else if (!isCompleted && wasCompleted) {
        completedPagesCount -= 1;
      }
    }

    function bindEvents() {
      elements.prevPage.addEventListener("click", function () {
        setPage(state.currentPage - 1);
      });

      elements.nextPage.addEventListener("click", function () {
        setPage(state.currentPage + 1);
      });

      elements.pageInput.addEventListener("change", commitPageInput);

      elements.pageInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          event.preventDefault();
          commitPageInput();
          elements.pageInput.blur();
        }
      });

      if (elements.pageNavList) {
        elements.pageNavList.addEventListener("click", function (event) {
          var button = event.target.closest("[data-page]");
          if (button) {
            setPage(Number(button.dataset.page));
          }
        });
      }

      if (elements.pageNavToggle) {
        elements.pageNavToggle.addEventListener("click", togglePageNavigation);
      }

      elements.filterAll.addEventListener("click", function () {
        setFilter("all");
      });

      elements.filterReview.addEventListener("click", function () {
        setFilter("review");
      });

      elements.shufflePage.addEventListener("click", shuffleCurrentPage);
      elements.clearPage.addEventListener("click", clearCurrentPage);
      elements.exportData.addEventListener("click", exportProgress);
      elements.importData.addEventListener("click", function () {
        elements.importFile.click();
      });
      elements.importFile.addEventListener("change", importProgress);
      elements.themeToggle.addEventListener("click", toggleTheme);

      elements.wordGrid.addEventListener("click", function (event) {
        var card = event.target.closest("button.word-card[data-word-id]");
        if (card) {
          cycleWordStatus(Number(card.dataset.wordId), card);
        }
      });

      elements.wordGrid.addEventListener("contextmenu", function (event) {
        var card = event.target.closest("button.word-card[data-word-id]");
        if (!card) {
          return;
        }
        event.preventDefault();
        var wordId = Number(card.dataset.wordId);
        var nextStatus = getStatus(wordId) === STATUS_MASTERED ? STATUS_PENDING : STATUS_MASTERED;
        applyWordStatusTransition(wordId, nextStatus, card);
      });

      var moreMenu = document.querySelector("details.menu");
      if (moreMenu) {
        document.addEventListener("click", function (event) {
          if (moreMenu.open && !moreMenu.contains(event.target)) {
            moreMenu.open = false;
          }
        });
        moreMenu.addEventListener("click", function (event) {
          if (event.target.closest(".menu-item")) {
            moreMenu.open = false;
          }
        });
      }

      document.addEventListener("keydown", handleGlobalKeydown);
      window.addEventListener("storage", handleStorageEvent);
    }

    function isEditableTarget(target) {
      if (!target || typeof target.tagName !== "string") {
        return false;
      }
      var tag = target.tagName.toUpperCase();
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target.isContentEditable);
    }

    function handleGlobalKeydown(event) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (document.querySelector && document.querySelector("dialog[open]")) {
        return;
      }
      var moreMenu = document.querySelector("details.menu");
      if (event.key === "Escape") {
        if (moreMenu && moreMenu.open) {
          moreMenu.open = false;
        }
        return;
      }
      if (isEditableTarget(event.target)) {
        return;
      }

      var key = event.key;
      var focusedCard = document.activeElement && document.activeElement.closest
        ? document.activeElement.closest("button.word-card[data-word-id]")
        : null;

      if (focusedCard && (key === "0" || key === "1" || key === "2")) {
        event.preventDefault();
        applyWordStatusTransition(Number(focusedCard.dataset.wordId), Number(key), focusedCard);
        return;
      }

      if (key === "ArrowLeft" || key === "[") {
        if (state.currentPage > 0) {
          event.preventDefault();
          setPage(state.currentPage - 1);
        }
        return;
      }
      if (key === "ArrowRight" || key === "]") {
        if (state.currentPage < TOTAL_PAGES - 1) {
          event.preventDefault();
          setPage(state.currentPage + 1);
        }
        return;
      }

      var lower = key.toLowerCase();
      if (lower === "r") {
        event.preventDefault();
        setFilter(state.filter === "review" ? "all" : "review");
        return;
      }
      if (lower === "s") {
        if (!elements.shufflePage.disabled) {
          event.preventDefault();
          shuffleCurrentPage();
        }
        return;
      }
      if (lower === "g") {
        event.preventDefault();
        elements.pageInput.focus();
        elements.pageInput.select();
        return;
      }
      if (lower === "t") {
        event.preventDefault();
        toggleTheme();
        return;
      }

      if (typeof config.onKeyDown === "function") {
        config.onKeyDown(event, api);
      }
    }

    function handleStorageEvent(event) {
      if (event.key !== null && event.key !== STORAGE_KEY) {
        return;
      }
      var prevPage = state.currentPage;
      state = loadState();
      recomputeStatsCache();
      if (typeof config.onStorageSync === "function") {
        config.onStorageSync(api);
      }
      applyTheme();
      render({ syncAllNav: true, scrollNav: state.currentPage !== prevPage });
      if (storageError) {
        showMessage(storageError);
      } else {
        showMessage("检测到其他标签页已更新进度，已自动同步。");
      }
    }

    function commitPageInput() {
      var raw = String(elements.pageInput.value || "").trim();
      if (!raw) {
        elements.pageInput.value = String(state.currentPage + 1);
        return;
      }
      var parsed = Number(raw);
      if (!Number.isFinite(parsed)) {
        elements.pageInput.value = String(state.currentPage + 1);
        return;
      }
      var targetPage = clampNumber(parsed - 1, 0, Math.max(TOTAL_PAGES - 1, 0));
      var inSpecialMode = typeof config.isSpecialMode === "function" && config.isSpecialMode();
      if (targetPage === state.currentPage && !inSpecialMode) {
        elements.pageInput.value = String(state.currentPage + 1);
        return;
      }
      setPage(targetPage);
    }

    function emitPageChange(reason) {
      emitEvent("vocab:pagechange", {
        appId: APP_ID,
        currentPage: state.currentPage,
        totalPages: TOTAL_PAGES,
        reason: reason || "page"
      });
    }

    function setPage(page) {
      if (typeof config.onBeforePageChange === "function") {
        config.onBeforePageChange();
      }
      var prevPage = state.currentPage;
      state.currentPage = clampNumber(page, 0, Math.max(TOTAL_PAGES - 1, 0));
      saveState();
      render({ scrollNav: state.currentPage !== prevPage });
      emitPageChange("page");
    }

    function setFilter(filter) {
      if (typeof config.onBeforeFilterChange === "function") {
        config.onBeforeFilterChange();
      }
      state.filter = filter === "review" ? "review" : "all";
      saveState();
      render();
    }

    function toggleTheme() {
      state.theme = state.theme === "dark" ? "light" : "dark";
      applyTheme();
      saveState();
    }

    function applyTheme() {
      document.documentElement.dataset.theme = state.theme;
      setText(elements.themeText, state.theme === "dark" ? "浅色" : "深色");
      if (typeof document.querySelector === "function") {
        var themeColorMeta = document.querySelector("meta[name=\"theme-color\"]");
        if (themeColorMeta) {
          themeColorMeta.setAttribute("content", readThemeColor(state.theme));
        }
      }
    }

    function togglePageNavigation() {
      state.navCollapsed = !state.navCollapsed;
      applyPageNavigationState();
      if (!state.navCollapsed) {
        scrollPageNavTo(state.currentPage);
      }
      saveState();
    }

    function applyPageNavigationState() {
      document.body.classList.toggle("nav-collapsed", state.navCollapsed);
      if (elements.pageNav) {
        elements.pageNav.classList.toggle("collapsed", state.navCollapsed);
      }
      if (elements.pageNavToggle) {
        elements.pageNavToggle.textContent = state.navCollapsed ? "›" : "‹";
        elements.pageNavToggle.title = state.navCollapsed ? "展开页面导航" : "收起页面导航";
        elements.pageNavToggle.setAttribute("aria-label", state.navCollapsed ? "展开页面导航" : "收起页面导航");
        elements.pageNavToggle.setAttribute("aria-expanded", String(!state.navCollapsed));
      }
    }

    function shuffleCurrentPage() {
      if (typeof config.onShuffle === "function" && config.onShuffle(api) === true) {
        return;
      }
      if (typeof config.isSpecialMode === "function" && config.isSpecialMode()) {
        return;
      }
      var shuffled = shuffleArray(getCurrentOrder());
      if (isDefaultOrder(state.currentPage, shuffled)) {
        delete state.pageOrders[state.currentPage];
      } else {
        state.pageOrders[state.currentPage] = shuffled;
      }
      saveState();
      renderGrid();
      showMessage("已打乱本页顺序");
    }

    function clearCurrentPage() {
      if (typeof config.isSpecialMode === "function" && config.isSpecialMode()) {
        return;
      }
      if (!window.confirm("确定要清空当前页的学习状态吗？")) {
        return;
      }

      getCurrentOrder().forEach(function (wordId) {
        var prevStatus = getStatus(wordId);
        if (prevStatus !== STATUS_PENDING) {
          delete state.statuses[wordId];
          applyStatusDeltaToStats(wordId, prevStatus, STATUS_PENDING);
        }
      });
      saveState();
      renderStats();
      updatePageNavButton(state.currentPage);
      renderGrid();
      showMessage("已清空本页状态");
    }

    function getReviewableWordIds() {
      var ids = [];
      for (var wordId = 0; wordId < WORDS.length; wordId += 1) {
        if (getStatus(wordId) !== STATUS_MASTERED) {
          ids.push(wordId);
        }
      }
      return ids;
    }

    function getFocusWordIds() {
      var ids = [];
      for (var wordId = 0; wordId < WORDS.length; wordId += 1) {
        if (getStatus(wordId) === STATUS_FOCUS) {
          ids.push(wordId);
        }
      }
      return ids;
    }

    function exportProgress() {
      var payload = {
        app: APP_ID,
        exportedAt: new Date().toISOString(),
        wordCount: WORDS.length,
        wordListHash: WORD_LIST_HASH,
        state: state
      };
      downloadJson(EXPORT_FILENAME, payload);
      showMessage("进度已导出");
    }

    function importProgress(event) {
      var file = event.target.files && event.target.files[0];
      if (!file) {
        return;
      }

      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result));
          var incomingState = getImportableState(parsed);
          if (!window.confirm(IMPORT_CONFIRM_TEXT)) {
            elements.importFile.value = "";
            return;
          }

          var importedState = normalizeState(incomingState, createDefaultState());
          if (!saveState(importedState)) {
            return;
          }
          state = importedState;
          recomputeStatsCache();
          if (typeof config.onAfterImport === "function") {
            config.onAfterImport();
          }
          applyTheme();
          render({ syncAllNav: true, scrollNav: true });
          emitPageChange("import");
          showMessage("进度已导入。");
        } catch (error) {
          showMessage(IMPORT_ERROR_TEXT);
        } finally {
          elements.importFile.value = "";
        }
      };
      reader.onerror = function () {
        showMessage("读取文件失败。");
        elements.importFile.value = "";
      };
      reader.readAsText(file, "utf-8");
    }

    function getImportableState(parsed) {
      if (!parsed || typeof parsed !== "object") {
        throw new Error("Invalid progress file.");
      }

      if (parsed.app !== APP_ID || parsed.wordCount !== WORDS.length) {
        throw new Error("Progress file does not match this word list.");
      }

      if (!parsed.state || typeof parsed.state !== "object") {
        throw new Error("Progress file is missing state.");
      }

      if (parsed.wordList !== undefined && !wordListsEqual(parsed.wordList, WORDS)) {
        throw new Error("Progress word list or order does not match.");
      }

      if (parsed.wordListHash !== undefined && parsed.wordListHash !== WORD_LIST_HASH) {
        throw new Error("Progress word list checksum does not match.");
      }

      validateProgressState(parsed.state);
      return parsed.state;
    }

    function validateProgressState(value) {
      if (!value || typeof value !== "object" || Array.isArray(value) ||
          (value.version !== undefined && value.version !== 1) ||
          !value.statuses || typeof value.statuses !== "object" || Array.isArray(value.statuses)) {
        throw new Error("Invalid progress state.");
      }
      Object.keys(value.statuses).forEach(function (key) {
        var id = Number(key);
        var status = value.statuses[key];
        if (!Number.isInteger(id) || String(id) !== key || id < 0 || id >= WORDS.length ||
            !Number.isInteger(status) || status < STATUS_PENDING || status > STATUS_MASTERED) {
          throw new Error("Invalid word status.");
        }
      });
    }

    function render(options) {
      var opts = options || {};
      renderStats();
      renderControls();
      syncPageNavigation(opts.syncAllNav === true, opts.scrollNav === true);
      renderGrid();
    }

    function renderStats() {
      var pageWordCount = getPageSize(state.currentPage);
      var pageMasteredCount = state.currentPage < TOTAL_PAGES ? pageMasteredCounts[state.currentPage] : 0;
      var pendingCount = WORDS.length - totalMastered - totalFocus;
      var pagePercent = getPercent(pageMasteredCount, pageWordCount);
      var overallPercent = getPercent(totalMastered, WORDS.length);

      setText(elements.totalCount, WORDS.length);
      setText(elements.pendingCount, pendingCount);
      setText(elements.topFocusCount, totalFocus);
      setText(elements.familiarCount, totalMastered);
      setText(elements.overallProgressText, overallPercent + "%");
      if (elements.overallProgressFill) {
        elements.overallProgressFill.style.width = overallPercent + "%";
      }
      setText(elements.pageProgressText, pageMasteredCount + " / " + pageWordCount);
      if (elements.pageProgressFill) {
        elements.pageProgressFill.style.width = pagePercent + "%";
      }
      setText(elements.focusCount, totalFocus);
      setText(elements.completedPagesCount, completedPagesCount + " / " + TOTAL_PAGES);
      setText(elements.pageNavStatus, pageMasteredCount + " / " + pageWordCount);
      if (elements.pageNavFill) {
        elements.pageNavFill.style.width = pagePercent + "%";
      }

      emitEvent("vocab:stats", {
        appId: APP_ID,
        currentPage: state.currentPage,
        totalPages: TOTAL_PAGES,
        totalWords: WORDS.length,
        pendingCount: pendingCount,
        focusCount: totalFocus,
        masteredCount: totalMastered,
        completedPagesCount: completedPagesCount,
        pageWordCount: pageWordCount,
        pageMasteredCount: pageMasteredCount,
        pagePercent: pagePercent,
        overallPercent: overallPercent
      });
    }

    function renderControls() {
      elements.pageInput.value = String(state.currentPage + 1);
      setText(elements.pageNavCurrent, state.currentPage + 1);
      elements.prevPage.disabled = state.currentPage <= 0;
      elements.nextPage.disabled = state.currentPage >= TOTAL_PAGES - 1;
      elements.filterAll.classList.toggle("active", state.filter === "all");
      elements.filterReview.classList.toggle("active", state.filter === "review");
      if (typeof config.onRenderControls === "function") {
        config.onRenderControls(api);
      }
      applyPageNavigationState();
    }

    function buildPageNavigation() {
      if (!elements.pageNavList) {
        pageNavButtons = [];
        return;
      }
      var fragment = document.createDocumentFragment();
      pageNavButtons = new Array(TOTAL_PAGES);

      for (var page = 0; page < TOTAL_PAGES; page += 1) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "page-nav-button";
        button.textContent = String(page + 1);
        button.dataset.page = String(page);
        button.setAttribute("role", "listitem");
        pageNavButtons[page] = button;
        updatePageNavButton(page);
        fragment.appendChild(button);
      }

      lastActiveNavPage = state.currentPage;
      elements.pageNavList.replaceChildren(fragment);
    }

    function syncPageNavigation(syncAll, shouldScroll) {
      if (syncAll) {
        for (var page = 0; page < TOTAL_PAGES; page += 1) {
          updatePageNavButton(page);
        }
        lastActiveNavPage = state.currentPage;
      } else if (lastActiveNavPage !== state.currentPage) {
        if (lastActiveNavPage >= 0 && lastActiveNavPage < TOTAL_PAGES) {
          updatePageNavButton(lastActiveNavPage);
        }
        if (state.currentPage >= 0 && state.currentPage < TOTAL_PAGES) {
          updatePageNavButton(state.currentPage);
        }
        lastActiveNavPage = state.currentPage;
      }

      if (shouldScroll) {
        scrollPageNavTo(state.currentPage);
      }
    }

    function updatePageNavButton(page) {
      var button = pageNavButtons[page];
      if (!button) {
        return;
      }
      var totalCount = getPageSize(page);
      var masteredCount = pageMasteredCounts[page];
      var hasFocus = pageFocusCounts[page] > 0;
      var isCompleted = totalCount > 0 && masteredCount === totalCount;
      var isActive = page === state.currentPage;
      var label = getPageProgressLabel(page, masteredCount, totalCount, isCompleted, hasFocus);

      button.setAttribute("title", label);
      button.setAttribute("aria-label", label);
      button.classList.toggle("active", isActive);
      if (isActive) {
        button.setAttribute("aria-current", "page");
      } else {
        button.removeAttribute("aria-current");
      }
      button.classList.toggle("completed", isCompleted);
      button.classList.toggle("has-focus", !isCompleted && hasFocus);
    }

    function scrollPageNavTo(page) {
      var list = elements.pageNavList;
      var button = pageNavButtons[page];
      if (!list || !button || state.navCollapsed) {
        return;
      }
      if (typeof list.scrollTop !== "number" || typeof button.offsetTop !== "number") {
        return;
      }
      var top = button.offsetTop;
      var bottom = top + (button.offsetHeight || 0);
      var viewTop = list.scrollTop;
      var viewBottom = viewTop + (list.clientHeight || 0);
      if (viewBottom <= viewTop) {
        return;
      }
      if (top < viewTop) {
        list.scrollTop = top;
      } else if (bottom > viewBottom) {
        list.scrollTop = bottom - list.clientHeight;
      }
    }

    function getPageProgressLabel(page, masteredCount, totalCount, isCompleted, hasFocus) {
      var label = "第 " + (page + 1) + " 页：" + masteredCount + " / " + totalCount;
      if (isCompleted) {
        return label + "，已完成";
      }
      if (hasFocus) {
        return label + "，有重点词";
      }
      return label;
    }

    function renderGrid(focusSlotIndex) {
      var fragment = document.createDocumentFragment();
      var spec = typeof config.getGridSpec === "function"
        ? config.getGridSpec(api)
        : {
          wordIds: getVisibleWordsForPage(),
          slotCount: PAGE_SIZE,
          isSpecialMode: false,
          emptyMessage: ""
        };
      var wordIds = spec.wordIds;
      var slotCount = spec.slotCount;

      if (typeof config.onRenderGridNotice === "function") {
        config.onRenderGridNotice(wordIds, api);
      }

      if (spec.isSpecialMode && wordIds.length === 0) {
        var emptyState = document.createElement("div");
        emptyState.className = "empty-state";
        emptyState.textContent = spec.emptyMessage;
        elements.wordGrid.replaceChildren(emptyState);
        return;
      }

      if (!spec.isSpecialMode && state.filter === "review" && wordIds.length === 0 && getPageSize(state.currentPage) > 0) {
        var pageDoneState = document.createElement("div");
        pageDoneState.className = "empty-state";

        var doneText = document.createElement("p");
        doneText.textContent = "当前页单词已全部掌握。";

        var doneActions = document.createElement("div");
        doneActions.className = "empty-state-actions";

        var showAllBtn = document.createElement("button");
        showAllBtn.type = "button";
        showAllBtn.textContent = "查看全部";
        showAllBtn.addEventListener("click", function () {
          setFilter("all");
        });
        doneActions.appendChild(showAllBtn);

        if (state.currentPage < TOTAL_PAGES - 1) {
          var nextBtn = document.createElement("button");
          nextBtn.type = "button";
          nextBtn.className = "primary-action";
          nextBtn.textContent = "进入下一页";
          nextBtn.addEventListener("click", function () {
            setPage(state.currentPage + 1);
          });
          doneActions.appendChild(nextBtn);
        }

        pageDoneState.append(doneText, doneActions);
        elements.wordGrid.replaceChildren(pageDoneState);
        return;
      }

      var renderedCards = [];
      for (var slot = 0; slot < slotCount; slot += 1) {
        var wordId = wordIds[slot];
        if (typeof wordId === "number") {
          var card = createWordCard(wordId, spec);
          renderedCards.push(card);
          fragment.appendChild(card);
        } else {
          var empty = document.createElement("div");
          empty.className = "empty-cell";
          empty.setAttribute("aria-hidden", "true");
          fragment.appendChild(empty);
        }
      }

      elements.wordGrid.replaceChildren(fragment);

      if (typeof focusSlotIndex === "number" && renderedCards.length > 0) {
        var nextFocusIndex = Math.min(focusSlotIndex, renderedCards.length - 1);
        renderedCards[nextFocusIndex].focus();
      }
    }

    function updateWordCardElement(button, wordId, status, showPageBadge) {
      button.className = "word-card " + getStatusClass(status) + getLengthClass(WORDS[wordId]);
      button.dataset.stateLabel = STATUS_LABELS[status];
      var pageNumber = getPageForWord(wordId) + 1;
      if (showPageBadge) {
        button.dataset.pageLabel = "P" + pageNumber;
        button.setAttribute("aria-label", WORDS[wordId] + "，第 " + pageNumber + " 页，当前状态：" + STATUS_LABELS[status]);
      } else {
        delete button.dataset.pageLabel;
        button.setAttribute("aria-label", WORDS[wordId] + "，当前状态：" + STATUS_LABELS[status]);
      }
    }

    function createWordCard(wordId, spec) {
      var status = getStatus(wordId);
      var button = document.createElement("button");
      button.type = "button";
      button.textContent = WORDS[wordId];
      button.dataset.wordId = String(wordId);
      updateWordCardElement(button, wordId, status, Boolean(spec && spec.showPageBadge));
      return button;
    }

    function setWordStatus(wordId, nextStatus) {
      if (!Number.isInteger(wordId) || wordId < 0 || wordId >= WORDS.length) {
        return;
      }
      var prevStatus = getStatus(wordId);
      if (nextStatus === STATUS_PENDING) {
        delete state.statuses[wordId];
      } else {
        state.statuses[wordId] = nextStatus;
      }
      applyStatusDeltaToStats(wordId, prevStatus, nextStatus);
      saveState();
      renderStats();
      updatePageNavButton(getPageForWord(wordId));
    }

    function cycleWordStatus(wordId, cardElement) {
      var prevStatus = getStatus(wordId);
      var nextStatus = (prevStatus + 1) % 3;
      applyWordStatusTransition(wordId, nextStatus, cardElement);
    }

    function applyWordStatusTransition(wordId, nextStatus, cardElement) {
      var prevStatus = getStatus(wordId);
      if (prevStatus === nextStatus) {
        return;
      }
      setWordStatus(wordId, nextStatus);

      if (typeof config.onAfterCycleWordStatus === "function") {
        config.onAfterCycleWordStatus(wordId, nextStatus, api, prevStatus);
      }

      var inSpecialMode = typeof config.isSpecialMode === "function" && config.isSpecialMode();
      var shouldKeepCard = typeof config.shouldKeepCardOnCycle === "function"
        ? config.shouldKeepCardOnCycle(wordId, nextStatus, api)
        : (state.filter !== "review" || nextStatus !== STATUS_MASTERED);

      if (!inSpecialMode && state.filter === "review" && nextStatus === STATUS_MASTERED) {
        showMessage("已掌握「" + WORDS[wordId] + "」", {
          label: "撤销",
          onClick: function () {
            setWordStatus(wordId, prevStatus);
            renderGrid();
            showMessage("已撤销「" + WORDS[wordId] + "」");
          }
        });
      } else if (!inSpecialMode && state.filter === "all" && nextStatus === STATUS_MASTERED) {
        var pageSize = getPageSize(state.currentPage);
        if (pageSize > 0 && pageMasteredCounts[state.currentPage] === pageSize && state.currentPage < TOTAL_PAGES - 1) {
          showMessage("本页 " + pageSize + " 词已全部掌握", {
            label: "进入下一页",
            onClick: function () {
              setPage(state.currentPage + 1);
            }
          });
        }
      }

      if (shouldKeepCard && cardElement && cardElement.parentNode === elements.wordGrid) {
        updateWordCardElement(cardElement, wordId, nextStatus, Boolean(cardElement.dataset.pageLabel));
        return;
      }

      var focusSlotIndex;
      if (cardElement && document.activeElement === cardElement) {
        var cards = elements.wordGrid.querySelectorAll("button.word-card");
        for (var i = 0; i < cards.length; i += 1) {
          if (cards[i] === cardElement) {
            focusSlotIndex = i;
            break;
          }
        }
      }
      renderGrid(focusSlotIndex);
    }

    function getVisibleWordsForPage() {
      var order = getCurrentOrder();
      if (state.filter === "review") {
        return order.filter(function (wordId) {
          return getStatus(wordId) !== STATUS_MASTERED;
        });
      }
      return order;
    }

    function getCurrentOrder() {
      if (state.currentPage < 0 || state.currentPage >= TOTAL_PAGES) {
        return [];
      }
      return state.pageOrders[state.currentPage] || buildDefaultOrder(state.currentPage);
    }

    function getStatus(wordId) {
      return Number(state.statuses[wordId]) || STATUS_PENDING;
    }

    function showMessage(text, action) {
      text = storageError || text;
      window.clearTimeout(messageTimer);
      if (!elements.message) {
        return;
      }
      elements.message.replaceChildren();
      if (!text) {
        return;
      }
      var span = document.createElement("span");
      span.textContent = text;
      elements.message.appendChild(span);

      var hasAction = !storageError && action && typeof action.onClick === "function" && action.label;
      if (hasAction) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "message-action";
        btn.textContent = action.label;
        btn.addEventListener("click", function () {
          window.clearTimeout(messageTimer);
          elements.message.replaceChildren();
          action.onClick();
        });
        elements.message.appendChild(btn);
      }

      if (storageError) {
        return;
      }
      messageTimer = window.setTimeout(function () {
        if (elements.message.firstChild === span) {
          elements.message.replaceChildren();
        }
      }, hasAction ? 4200 : 2400);
    }

    function init() {
      recomputeStatsCache();
      elements.pageInput.max = String(Math.max(TOTAL_PAGES, 1));
      setText(elements.pageTotalText, "/ " + TOTAL_PAGES + " 页");
      setText(elements.pageNavTotal, TOTAL_PAGES);
      applyTheme();
      buildPageNavigation();
      bindEvents();
      if (typeof config.onInit === "function") {
        config.onInit(api);
      }
      render({ scrollNav: true });
      if (storageError) {
        showMessage(storageError);
      }
      if (typeof config.onAfterInit === "function") {
        config.onAfterInit(api);
      }
    }

    init();
    return api;
  }

  global.VocabCore = {
    PAGE_SIZE: PAGE_SIZE,
    STATUS_PENDING: STATUS_PENDING,
    STATUS_FOCUS: STATUS_FOCUS,
    STATUS_MASTERED: STATUS_MASTERED,
    STATUS_LABELS: STATUS_LABELS,
    clampNumber: clampNumber,
    shuffleArray: shuffleArray,
    computeWordListHash: computeWordListHash,
    downloadJson: downloadJson,
    safeWriteRecovery: safeWriteRecovery,
    createApp: createApp
  };
}(window));
