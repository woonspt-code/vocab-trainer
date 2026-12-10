(function () {
  "use strict";

  var MOBILE_QUERY = "(max-width: 600px)";
  var REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

  var toolsDialog = document.getElementById("toolsDialog");
  var toolsOpen = document.getElementById("toolsSheetOpen");
  var toolsClose = document.getElementById("toolsSheetClose");
  var shuffleProxy = document.getElementById("sheetShuffleProxy");
  var shufflePage = document.getElementById("shufflePage");
  var clearPage = document.getElementById("clearPage");
  var exportData = document.getElementById("exportData");
  var pageInput = document.getElementById("pageInput");
  var pageNavList = document.getElementById("pageNavList");

  var mobileMedia = window.matchMedia ? window.matchMedia(MOBILE_QUERY) : null;
  var backdropPointerDown = false;

  function isMobileViewport() {
    return mobileMedia ? mobileMedia.matches : window.innerWidth <= 600;
  }

  function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia(REDUCED_MOTION_QUERY).matches);
  }

  function scrollToTopOnMobile() {
    if (!isMobileViewport() || window.scrollY <= 60) {
      return;
    }
    try {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion() ? "auto" : "smooth"
      });
    } catch (error) {
      window.scrollTo(0, 0);
    }
  }

  function syncShuffleProxy() {
    if (shuffleProxy && shufflePage) {
      shuffleProxy.disabled = Boolean(shufflePage.disabled);
      shuffleProxy.title = shufflePage.title || "";
    }
  }

  function scrollActivePageIntoView() {
    if (!pageNavList) {
      return;
    }
    var active = pageNavList.querySelector(".page-nav-button.active");
    if (!active) {
      return;
    }
    var targetTop = active.offsetTop - Math.max((pageNavList.clientHeight - active.offsetHeight) / 2, 0);
    pageNavList.scrollTop = Math.max(targetTop, 0);
  }

  function openToolsSheet() {
    if (!toolsDialog) {
      return;
    }
    syncShuffleProxy();
    if (!toolsDialog.open) {
      toolsDialog.showModal();
    }
    window.requestAnimationFrame(scrollActivePageIntoView);
  }

  function closeToolsSheet() {
    if (toolsDialog && toolsDialog.open) {
      toolsDialog.close();
    }
  }

  if (toolsOpen) {
    toolsOpen.addEventListener("click", openToolsSheet);
  }

  if (toolsClose) {
    toolsClose.addEventListener("click", closeToolsSheet);
  }

  if (toolsDialog) {
    toolsDialog.addEventListener("pointerdown", function (event) {
      backdropPointerDown = event.target === toolsDialog;
    });
    toolsDialog.addEventListener("click", function (event) {
      if (backdropPointerDown && event.target === toolsDialog) {
        closeToolsSheet();
      }
      backdropPointerDown = false;
    });
  }

  if (shuffleProxy && shufflePage) {
    shuffleProxy.addEventListener("click", function () {
      if (shufflePage.disabled) {
        return;
      }
      closeToolsSheet();
      shufflePage.click();
    });
  }

  if (clearPage) {
    clearPage.addEventListener("click", function () {
      closeToolsSheet();
    });
  }

  if (exportData) {
    exportData.addEventListener("click", function () {
      closeToolsSheet();
    });
  }

  if (pageNavList) {
    pageNavList.addEventListener("click", function (event) {
      if (event.target.closest("[data-page]")) {
        closeToolsSheet();
        scrollToTopOnMobile();
      }
    });
  }

  if (pageInput) {
    pageInput.addEventListener("focus", function () {
      if (!isMobileViewport()) {
        return;
      }
      window.setTimeout(function () {
        try {
          pageInput.select();
        } catch (ignored) {
          // Ignore browsers that reject selection on numeric inputs.
        }
      }, 0);
    });
  }

  document.addEventListener("vocab:pagechange", function () {
    scrollToTopOnMobile();
  });
}());
