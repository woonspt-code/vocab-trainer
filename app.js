(function () {
  "use strict";

  var Core = window.VocabCore;
  var CUSTOM_STORAGE_KEY = "ielts-custom-vocab-v1";
  var CUSTOM_PAGE_SIZE = 50;
  var VIEW_PAGE = "page";
  var VIEW_FOCUS = "focus";
  var VIEW_RANDOM = "random";

  var elements = {
    customBookOpen: document.getElementById("customBookOpen"),
    customBookDialog: document.getElementById("customBookDialog"),
    customBookClose: document.getElementById("customBookClose"),
    customWordForm: document.getElementById("customWordForm"),
    customWordInput: document.getElementById("customWordInput"),
    customTotalCount: document.getElementById("customTotalCount"),
    customNormalCount: document.getElementById("customNormalCount"),
    customHighlightCount: document.getElementById("customHighlightCount"),
    customSearchInput: document.getElementById("customSearchInput"),
    customFilterAll: document.getElementById("customFilterAll"),
    customFilterNormal: document.getElementById("customFilterNormal"),
    customFilterHighlight: document.getElementById("customFilterHighlight"),
    customSortSelect: document.getElementById("customSortSelect"),
    customExport: document.getElementById("customExport"),
    customImport: document.getElementById("customImport"),
    customImportFile: document.getElementById("customImportFile"),
    customWordList: document.getElementById("customWordList"),
    customPrevPage: document.getElementById("customPrevPage"),
    customNextPage: document.getElementById("customNextPage"),
    customPageInfo: document.getElementById("customPageInfo"),
    customBookMessage: document.getElementById("customBookMessage"),
    focusModeButton: document.getElementById("focusModeButton"),
    randomModeButton: document.getElementById("randomModeButton"),
    exitSpecialModeButton: document.getElementById("exitSpecialModeButton"),
    specialModeNotice: document.getElementById("specialModeNotice"),
    specialModeTitle: document.getElementById("specialModeTitle"),
    specialModeCount: document.getElementById("specialModeCount"),
    specialModeDescription: document.getElementById("specialModeDescription"),
    specialModeUndo: document.getElementById("specialModeUndo")
  };

  var customStorageReadFailed = false;
  var customStorageError = "";
  var customBookState = loadCustomBookState();
  var viewMode = VIEW_PAGE;
  var randomWordIds = [];
  var lastRemovedFocusWord = null;
  var dialogBackdropPointerDown = false;
  var app = null;

  app = Core.createApp({
    words: window.IELTS_CORE_WORDS,
    storageKey: "ielts-core-vocab-progress-v1",
    appId: "ielts-core-vocab",
    exportFilename: "ielts-vocab-progress.json",
    importConfirmText: "导入会覆盖当前学习进度，确定继续吗？",
    importErrorText: "导入失败：请选择有效的 JSON 进度文件。",
    onInit: function (api) {
      app = api;
      bindIeltsEvents();
    },
    onKeyDown: function (event) {
      var lower = event.key.toLowerCase();
      if (lower === "b") {
        event.preventDefault();
        openCustomBook();
      } else if (lower === "f") {
        event.preventDefault();
        if (viewMode === VIEW_FOCUS) {
          exitSpecialMode();
        } else {
          enterFocusMode();
        }
      }
    },
    onAfterInit: function (api) {
      if (customStorageError) {
        showCustomBookMessage(customStorageError);
        api.showMessage(customStorageError);
      }
    },
    isSpecialMode: function () {
      return viewMode !== VIEW_PAGE;
    },
    onBeforePageChange: function () {
      viewMode = VIEW_PAGE;
      randomWordIds = [];
      lastRemovedFocusWord = null;
    },
    onBeforeFilterChange: function () {
      viewMode = VIEW_PAGE;
      randomWordIds = [];
      lastRemovedFocusWord = null;
    },
    onAfterImport: function () {
      viewMode = VIEW_PAGE;
      randomWordIds = [];
      lastRemovedFocusWord = null;
    },
    onStorageSync: function () {
      lastRemovedFocusWord = null;
    },
    onShuffle: function (api) {
      if (viewMode === VIEW_RANDOM) {
        randomWordIds = Core.shuffleArray(randomWordIds);
        api.renderGrid();
        api.showMessage("当前随机刷题已重新洗牌。");
        return true;
      }
      return false;
    },
    onRenderControls: function (api) {
      var inSpecialMode = viewMode !== VIEW_PAGE;
      elements.focusModeButton.classList.toggle("active", viewMode === VIEW_FOCUS);
      elements.randomModeButton.classList.toggle("active", viewMode === VIEW_RANDOM);
      elements.exitSpecialModeButton.hidden = !inSpecialMode;

      api.elements.clearPage.disabled = inSpecialMode;
      api.elements.clearPage.title = inSpecialMode ? "仅在分页模式下可用" : "";

      var disableShuffle = viewMode === VIEW_FOCUS || (viewMode === VIEW_RANDOM && randomWordIds.length <= 1);
      api.elements.shufflePage.disabled = disableShuffle;
      api.elements.shufflePage.title = viewMode === VIEW_FOCUS ? "重点汇总模式按页序展示，不支持洗牌" : "";
    },
    getGridSpec: function (api) {
      if (viewMode === VIEW_FOCUS) {
        var focusIds = api.getFocusWordIds();
        return {
          wordIds: focusIds,
          slotCount: focusIds.length,
          isSpecialMode: true,
          showPageBadge: true,
          emptyMessage: "暂无重点单词。"
        };
      }
      if (viewMode === VIEW_RANDOM) {
        return {
          wordIds: randomWordIds,
          slotCount: api.PAGE_SIZE,
          isSpecialMode: true,
          showPageBadge: false,
          emptyMessage: "暂无可随机抽取的待复习或重点单词。"
        };
      }
      return {
        wordIds: api.getVisibleWordsForPage(),
        slotCount: api.PAGE_SIZE,
        isSpecialMode: false,
        showPageBadge: false,
        emptyMessage: ""
      };
    },
    onRenderGridNotice: function (wordIds, api) {
      renderSpecialModeNotice(wordIds, api);
    },
    onAfterCycleWordStatus: function (wordId, nextStatus, api) {
      if (viewMode === VIEW_FOCUS && nextStatus !== api.STATUS_FOCUS) {
        lastRemovedFocusWord = {
          wordId: wordId,
          word: api.WORDS[wordId],
          pageNumber: api.getPageForWord(wordId) + 1
        };
        api.showMessage("「" + api.WORDS[wordId] + "」（第 " + lastRemovedFocusWord.pageNumber + " 页）已离开重点汇总。");
      }
    },
    shouldKeepCardOnCycle: function (wordId, nextStatus, api) {
      if (viewMode === VIEW_FOCUS) {
        return nextStatus === api.STATUS_FOCUS;
      }
      if (viewMode === VIEW_RANDOM) {
        return true;
      }
      return api.getState().filter !== "review" || nextStatus !== api.STATUS_MASTERED;
    }
  });

  function bindIeltsEvents() {
    elements.focusModeButton.addEventListener("click", enterFocusMode);
    elements.randomModeButton.addEventListener("click", enterRandomMode);
    elements.exitSpecialModeButton.addEventListener("click", exitSpecialMode);
    elements.specialModeUndo.addEventListener("click", undoLastFocusRemoval);
    elements.customBookOpen.addEventListener("click", openCustomBook);
    elements.customBookClose.addEventListener("click", closeCustomBook);
    elements.customBookDialog.addEventListener("pointerdown", function (event) {
      dialogBackdropPointerDown = event.target === elements.customBookDialog;
    });
    elements.customBookDialog.addEventListener("click", function (event) {
      if (dialogBackdropPointerDown && event.target === elements.customBookDialog) {
        closeCustomBook();
      }
      dialogBackdropPointerDown = false;
    });
    elements.customWordForm.addEventListener("submit", addCustomWord);
    elements.customSearchInput.addEventListener("input", function () {
      customBookState.page = 0;
      renderCustomBook();
    });
    elements.customFilterAll.addEventListener("click", function () {
      setCustomFilter("all");
    });
    elements.customFilterNormal.addEventListener("click", function () {
      setCustomFilter("normal");
    });
    elements.customFilterHighlight.addEventListener("click", function () {
      setCustomFilter("highlight");
    });
    elements.customSortSelect.addEventListener("change", function () {
      setCustomSort(elements.customSortSelect.value);
    });
    elements.customWordList.addEventListener("click", handleCustomWordAction);
    elements.customPrevPage.addEventListener("click", function () {
      setCustomPage(customBookState.page - 1);
    });
    elements.customNextPage.addEventListener("click", function () {
      setCustomPage(customBookState.page + 1);
    });
    elements.customExport.addEventListener("click", exportCustomBook);
    elements.customImport.addEventListener("click", function () {
      elements.customImportFile.click();
    });
    elements.customImportFile.addEventListener("change", importCustomBook);
    window.addEventListener("storage", handleCustomStorageEvent);
  }

  function handleCustomStorageEvent(event) {
    if (event.key !== null && event.key !== CUSTOM_STORAGE_KEY) {
      return;
    }
    customBookState = loadCustomBookState();
    if (elements.customBookDialog.open) {
      renderCustomBook();
      if (customStorageError) {
        showCustomBookMessage(customStorageError);
      } else {
        showCustomBookMessage("检测到其他标签页已更新生词本，已自动同步。");
      }
    }
  }

  function enterFocusMode() {
    viewMode = VIEW_FOCUS;
    lastRemovedFocusWord = null;
    app.render();
    app.emitPageChange("mode");
  }

  function enterRandomMode() {
    viewMode = VIEW_RANDOM;
    lastRemovedFocusWord = null;
    randomWordIds = Core.shuffleArray(app.getReviewableWordIds()).slice(0, app.PAGE_SIZE);
    app.render();
    app.emitPageChange("mode");
  }

  function exitSpecialMode() {
    viewMode = VIEW_PAGE;
    randomWordIds = [];
    lastRemovedFocusWord = null;
    app.render();
    app.emitPageChange("mode");
  }

  function undoLastFocusRemoval() {
    if (viewMode !== VIEW_FOCUS || !lastRemovedFocusWord) {
      return;
    }
    var removed = lastRemovedFocusWord;
    lastRemovedFocusWord = null;
    app.setWordStatus(removed.wordId, app.STATUS_FOCUS);
    app.renderGrid();
    app.showMessage("已撤销，「" + removed.word + "」已恢复为重点。");
  }

  function renderSpecialModeNotice(wordIds, api) {
    var isSpecialMode = viewMode !== VIEW_PAGE;
    elements.specialModeNotice.hidden = !isSpecialMode;
    api.elements.wordGrid.classList.toggle("special-grid", viewMode === VIEW_FOCUS);

    if (!isSpecialMode) {
      elements.specialModeUndo.hidden = true;
      return;
    }

    if (viewMode === VIEW_FOCUS) {
      elements.specialModeTitle.textContent = "重点词汇总";
      elements.specialModeCount.textContent = wordIds.length + " 个单词";
      elements.specialModeDescription.textContent = "集中展示全本所有标记为重点的单词，左上角标注所属页码。";
      if (lastRemovedFocusWord) {
        elements.specialModeUndo.hidden = false;
        elements.specialModeUndo.textContent = "撤销「" + lastRemovedFocusWord.word + "」";
      } else {
        elements.specialModeUndo.hidden = true;
      }
    } else {
      elements.specialModeTitle.textContent = "随机刷题";
      elements.specialModeCount.textContent = wordIds.length + " / " + api.PAGE_SIZE;
      elements.specialModeDescription.textContent = "从全部待复习和重点单词中随机抽取，重新点击可换一组。";
      elements.specialModeUndo.hidden = true;
    }
  }

  function createDefaultCustomBookState() {
    return {
      version: 1,
      filter: "all",
      sort: "recent",
      page: 0,
      entries: []
    };
  }

  function loadCustomBookState() {
    var fallback = createDefaultCustomBookState();
    try {
      var raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
      if (raw === null) {
        customStorageReadFailed = false;
        customStorageError = "";
        return fallback;
      }
      var parsed = JSON.parse(raw);
      validateCustomBookState(parsed);
      customStorageReadFailed = false;
      customStorageError = "";
      return normalizeCustomBookState(parsed, fallback);
    } catch (error) {
      customStorageReadFailed = true;
      customStorageError = "生词本读取异常，已暂停写入以保留原数据。请导入有效生词本备份恢复。";
      return fallback;
    }
  }

  function normalizeCustomBookState(value, fallback) {
    var normalized = Object.assign({}, fallback, value || {});
    var seen = Object.create(null);
    normalized.filter = ["all", "normal", "highlight"].indexOf(normalized.filter) === -1 ? "all" : normalized.filter;
    normalized.sort = ["recent", "alpha", "highlight"].indexOf(normalized.sort) === -1 ? "recent" : normalized.sort;
    normalized.page = Core.clampNumber(normalized.page, 0, Number.MAX_SAFE_INTEGER);
    normalized.entries = Array.isArray(normalized.entries) ? normalized.entries.reduce(function (entries, item) {
      var text = normalizeCustomWordText(item && item.text);
      var key = getCustomWordKey(text);
      if (!text || seen[key]) {
        return entries;
      }
      seen[key] = true;
      entries.push({
        text: text,
        highlighted: item && item.highlighted === true,
        createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now() - entries.length
      });
      return entries;
    }, []) : [];
    return normalized;
  }

  function saveCustomBookState(importedState) {
    if (customStorageReadFailed && !importedState) {
      showCustomBookMessage(customStorageError);
      return false;
    }
    try {
      if (customStorageReadFailed) {
        var original = localStorage.getItem(CUSTOM_STORAGE_KEY);
        Core.safeWriteRecovery(CUSTOM_STORAGE_KEY, original);
      }
      localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(importedState || customBookState));
      customStorageReadFailed = false;
      customStorageError = "";
      return true;
    } catch (error) {
      customStorageError = "生词本未能保存，请立即导出生词备份，并检查浏览器存储设置。";
      showCustomBookMessage(customStorageError);
      return false;
    }
  }

  function openCustomBook() {
    renderCustomBook();
    if (!elements.customBookDialog.open) {
      elements.customBookDialog.showModal();
    }
    var isCompactMobile = window.matchMedia && window.matchMedia("(max-width: 600px)").matches;
    if (!isCompactMobile) {
      elements.customWordInput.focus();
    }
  }

  function closeCustomBook() {
    elements.customBookDialog.close();
  }

  function addCustomWord(event) {
    event.preventDefault();
    var text = normalizeCustomWordText(elements.customWordInput.value);
    if (!text) {
      showCustomBookMessage("请输入要记录的生词。");
      return;
    }

    var existingIndex = findCustomWordIndex(text);
    if (existingIndex !== -1) {
      var existingEntry = customBookState.entries.splice(existingIndex, 1)[0];
      existingEntry.createdAt = Date.now();
      customBookState.entries.unshift(existingEntry);
      customBookState.page = 0;
      elements.customWordInput.value = "";
      saveCustomBookState();
      renderCustomBook();
      if (isCustomEntryHiddenByCurrentView(existingEntry)) {
        showCustomBookMessage("这个生词已存在，已移到顶部（当前筛选或搜索条件下未显示）。");
      } else {
        showCustomBookMessage("这个生词已存在，已移到顶部。");
      }
      return;
    }

    var newEntry = {
      text: text,
      highlighted: false,
      createdAt: Date.now()
    };
    customBookState.entries.unshift(newEntry);
    customBookState.page = 0;
    elements.customWordInput.value = "";
    saveCustomBookState();
    renderCustomBook();
    if (isCustomEntryHiddenByCurrentView(newEntry)) {
      showCustomBookMessage("已添加「" + text + "」（当前筛选或搜索条件下未显示，可切回「全部」查看）。");
    } else {
      showCustomBookMessage("已添加生词「" + text + "」。");
    }
  }

  function isCustomEntryHiddenByCurrentView(entry) {
    var query = normalizeCustomWordText(elements.customSearchInput.value).toLowerCase();
    if (customBookState.filter === "highlight" && !entry.highlighted) {
      return true;
    }
    if (customBookState.filter === "normal" && entry.highlighted) {
      return true;
    }
    return Boolean(query && entry.text.toLowerCase().indexOf(query) === -1);
  }

  function setCustomFilter(filter) {
    customBookState.filter = ["all", "normal", "highlight"].indexOf(filter) === -1 ? "all" : filter;
    customBookState.page = 0;
    saveCustomBookState();
    renderCustomBook();
  }

  function setCustomSort(sort) {
    customBookState.sort = ["recent", "alpha", "highlight"].indexOf(sort) === -1 ? "recent" : sort;
    customBookState.page = 0;
    saveCustomBookState();
    renderCustomBook();
  }

  function setCustomPage(page) {
    customBookState.page = page;
    saveCustomBookState();
    renderCustomBook();
  }

  function handleCustomWordAction(event) {
    var button = event.target.closest("[data-custom-action]");
    if (!button) {
      return;
    }

    var index = findCustomWordIndexByKey(button.dataset.key);
    if (index === -1) {
      return;
    }

    if (button.dataset.customAction === "toggle") {
      customBookState.entries[index].highlighted = !customBookState.entries[index].highlighted;
      saveCustomBookState();
      renderCustomBook();
      return;
    }

    if (button.dataset.customAction === "delete") {
      var removed = customBookState.entries.splice(index, 1)[0];
      saveCustomBookState();
      renderCustomBook();
      showCustomBookMessage("已删除「" + removed.text + "」", {
        label: "撤销",
        onClick: function () {
          var insertAt = Math.min(index, customBookState.entries.length);
          customBookState.entries.splice(insertAt, 0, removed);
          saveCustomBookState();
          renderCustomBook();
          showCustomBookMessage("已恢复「" + removed.text + "」");
        }
      });
    }
  }

  function renderCustomBook() {
    var visibleEntries = getVisibleCustomEntries();
    var highlightCount = customBookState.entries.filter(function (entry) {
      return entry.highlighted;
    }).length;
    var totalPages = Math.max(Math.ceil(visibleEntries.length / CUSTOM_PAGE_SIZE), 1);
    customBookState.page = Core.clampNumber(customBookState.page, 0, totalPages - 1);
    var pageEntries = visibleEntries.slice(customBookState.page * CUSTOM_PAGE_SIZE, (customBookState.page + 1) * CUSTOM_PAGE_SIZE);
    var fragment = document.createDocumentFragment();

    elements.customTotalCount.textContent = String(customBookState.entries.length);
    elements.customHighlightCount.textContent = String(highlightCount);
    elements.customNormalCount.textContent = String(customBookState.entries.length - highlightCount);
    elements.customFilterAll.classList.toggle("active", customBookState.filter === "all");
    elements.customFilterNormal.classList.toggle("active", customBookState.filter === "normal");
    elements.customFilterHighlight.classList.toggle("active", customBookState.filter === "highlight");
    elements.customSortSelect.value = customBookState.sort;
    elements.customPrevPage.disabled = customBookState.page <= 0;
    elements.customNextPage.disabled = customBookState.page >= totalPages - 1;
    elements.customPageInfo.textContent = "第 " + (customBookState.page + 1) + " / " + totalPages + " 页，共 " + visibleEntries.length + " 个";

    if (visibleEntries.length === 0) {
      var empty = document.createElement("div");
      empty.className = "custom-empty";
      empty.textContent = customBookState.entries.length === 0 ? "还没有记录生词。" : "没有匹配的生词。";
      elements.customWordList.replaceChildren(empty);
      return;
    }

    pageEntries.forEach(function (entry) {
      fragment.appendChild(createCustomWordItem(entry));
    });
    elements.customWordList.replaceChildren(fragment);
  }

  function createCustomWordItem(entry) {
    var item = document.createElement("article");
    var key = getCustomWordKey(entry.text);
    item.className = "custom-word-item" + (entry.highlighted ? " highlighted" : "");

    var word = document.createElement("strong");
    word.textContent = entry.text;

    var actions = document.createElement("div");
    actions.className = "custom-word-actions";

    var toggleButton = document.createElement("button");
    toggleButton.type = "button";
    toggleButton.dataset.customAction = "toggle";
    toggleButton.dataset.key = key;
    toggleButton.textContent = entry.highlighted ? "取消高亮" : "高亮";

    var deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.dataset.customAction = "delete";
    deleteButton.dataset.key = key;
    deleteButton.textContent = "删除";

    actions.append(toggleButton, deleteButton);
    item.append(word, actions);
    return item;
  }

  function getVisibleCustomEntries() {
    var query = normalizeCustomWordText(elements.customSearchInput.value).toLowerCase();
    return customBookState.entries.filter(function (entry) {
      if (customBookState.filter === "highlight" && !entry.highlighted) {
        return false;
      }
      if (customBookState.filter === "normal" && entry.highlighted) {
        return false;
      }
      return !query || entry.text.toLowerCase().indexOf(query) !== -1;
    }).sort(compareCustomEntries);
  }

  function compareCustomEntries(a, b) {
    if (customBookState.sort === "alpha") {
      return a.text.localeCompare(b.text, "en", { sensitivity: "base" });
    }
    if (customBookState.sort === "highlight") {
      if (a.highlighted !== b.highlighted) {
        return a.highlighted ? -1 : 1;
      }
    }
    return (b.createdAt || 0) - (a.createdAt || 0);
  }

  function exportCustomBook() {
    var payload = {
      app: "ielts-custom-vocab",
      exportedAt: new Date().toISOString(),
      entries: customBookState.entries
    };
    Core.downloadJson("ielts-custom-vocab.json", payload);
    showCustomBookMessage("生词本已导出。");
  }

  function importCustomBook(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) {
      return;
    }

    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        var incomingState = getImportableCustomBook(parsed);
        if (!window.confirm("导入会覆盖当前生词本，确定继续吗？")) {
          elements.customImportFile.value = "";
          return;
        }
        var importedState = normalizeCustomBookState(incomingState, createDefaultCustomBookState());
        if (!saveCustomBookState(importedState)) {
          return;
        }
        customBookState = importedState;
        app.showMessage("生词本已导入。");
        renderCustomBook();
        showCustomBookMessage("生词本已导入。");
      } catch (error) {
        showCustomBookMessage("导入失败：请选择有效的生词本 JSON 文件。");
      } finally {
        elements.customImportFile.value = "";
      }
    };
    reader.onerror = function () {
      showCustomBookMessage("读取生词本文件失败。");
      elements.customImportFile.value = "";
    };
    reader.readAsText(file, "utf-8");
  }

  function getImportableCustomBook(parsed) {
    if (!parsed || typeof parsed !== "object" || parsed.app !== "ielts-custom-vocab" || !Array.isArray(parsed.entries)) {
      throw new Error("Invalid custom vocab file.");
    }
    validateCustomBookState(parsed);
    return {
      version: 1,
      filter: "all",
      sort: "recent",
      page: 0,
      entries: parsed.entries
    };
  }

  function validateCustomBookState(value) {
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        (value.version !== undefined && value.version !== 1) || !Array.isArray(value.entries)) {
      throw new Error("Invalid custom vocab state.");
    }
    value.entries.forEach(function (entry) {
      if (!entry || typeof entry.text !== "string" || !entry.text.trim() ||
          (entry.highlighted !== undefined && typeof entry.highlighted !== "boolean") ||
          (entry.createdAt !== undefined && !Number.isFinite(entry.createdAt))) {
        throw new Error("Invalid custom vocab entry.");
      }
    });
  }

  function findCustomWordIndex(text) {
    return findCustomWordIndexByKey(getCustomWordKey(text));
  }

  function findCustomWordIndexByKey(key) {
    return customBookState.entries.findIndex(function (entry) {
      return getCustomWordKey(entry.text) === key;
    });
  }

  function normalizeCustomWordText(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }

  function getCustomWordKey(text) {
    return normalizeCustomWordText(text).toLowerCase();
  }

  function showCustomBookMessage(text, action) {
    text = customStorageError || text;
    window.clearTimeout(showCustomBookMessage.timer);
    if (!elements.customBookMessage) {
      return;
    }
    elements.customBookMessage.replaceChildren();
    if (!text) {
      return;
    }
    var span = document.createElement("span");
    span.textContent = text;
    elements.customBookMessage.appendChild(span);

    var hasAction = !customStorageError && action && typeof action.onClick === "function" && action.label;
    if (hasAction) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "message-action";
      btn.textContent = action.label;
      btn.addEventListener("click", function () {
        window.clearTimeout(showCustomBookMessage.timer);
        elements.customBookMessage.replaceChildren();
        action.onClick();
      });
      elements.customBookMessage.appendChild(btn);
    }

    if (customStorageError) {
      return;
    }
    showCustomBookMessage.timer = window.setTimeout(function () {
      if (elements.customBookMessage.firstChild === span) {
        elements.customBookMessage.replaceChildren();
      }
    }, hasAction ? 4200 : 2400);
  }
}());
