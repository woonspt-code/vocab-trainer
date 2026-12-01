(function () {
  "use strict";

  window.VocabCore.createApp({
    words: window.TOEFL_RANDOM_WORDS,
    storageKey: "toefl-random-vocab-progress-v1",
    appId: "toefl-random-vocab",
    exportFilename: "toefl-random-vocab-progress.json",
    importConfirmText: "导入会覆盖当前 TOEFL 学习进度，确定继续吗？",
    importErrorText: "导入失败：请选择有效的 TOEFL 进度 JSON 文件。"
  });
}());
