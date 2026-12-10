(function () {
  "use strict";

  var MOBILE_QUERY = "(max-width: 600px)";
  var REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

  var panelToggle = document.getElementById("mobilePanelToggle");
  var mobilePageProgress = document.getElementById("mobilePageProgress");
  var mobileOverallProgress = document.getElementById("mobileOverallProgress");
  var pageProgressText = document.getElementById("pageProgressText");
  var overallProgressText = document.getElementById("overallProgressText");
  var pageInput = document.getElementById("pageInput");
  var pageNavList = document.getElementById("pageNavList");

  var mobileMedia = window.matchMedia ? window.matchMedia(MOBILE_QUERY) : null;
  var panelOpen = false;

  function isMobileViewport() {
    return mobileMedia ? mobileMedia.matches : window.innerWidth <= 600;
  }

  function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia(REDUCED_MOTION_QUERY).matches);
  }

  function setPanelOpen(nextOpen) {
    panelOpen = Boolean(nextOpen) && isMobileViewport();
    document.body.classList.toggle("mobile-panel-open", panelOpen);
    if (panelToggle) {
      panelToggle.textContent = panelOpen ? "收起工具" : "统计与工具";
      panelToggle.setAttribute("aria-expanded", String(panelOpen));
    }
  }

  function scrollToTopOnMobile() {
    if (!isMobileViewport() || window.scrollY <= 80) {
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

  function updateProgressBadge(pageText, overallText) {
    if (mobilePageProgress && pageText) {
      mobilePageProgress.textContent = "本页 " + pageText;
    }
    if (mobileOverallProgress && overallText) {
      mobileOverallProgress.textContent = "总 " + overallText;
    }
  }

  if (panelToggle) {
    panelToggle.addEventListener("click", function () {
      setPanelOpen(!panelOpen);
    });
  }

  if (mobileMedia) {
    var handleViewportChange = function (event) {
      if (!event.matches && panelOpen) {
        setPanelOpen(false);
      }
    };
    if (typeof mobileMedia.addEventListener === "function") {
      mobileMedia.addEventListener("change", handleViewportChange);
    } else if (typeof mobileMedia.addListener === "function") {
      mobileMedia.addListener(handleViewportChange);
    }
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

  if (pageNavList) {
    pageNavList.addEventListener("click", function (event) {
      if (!isMobileViewport()) {
        return;
      }
      if (event.target.closest("[data-page]")) {
        setPanelOpen(false);
        scrollToTopOnMobile();
      }
    });
  }

  document.addEventListener("vocab:stats", function (event) {
    var detail = event && event.detail;
    if (!detail) {
      return;
    }
    updateProgressBadge(
      detail.pageMasteredCount + " / " + detail.pageWordCount,
      detail.overallPercent + "%"
    );
  });

  document.addEventListener("vocab:pagechange", function () {
    scrollToTopOnMobile();
  });

  // Initial badge sync (VocabCore initializes before mobile.js executes).
  if (pageProgressText || overallProgressText) {
    updateProgressBadge(
      pageProgressText ? pageProgressText.textContent : "",
      overallProgressText ? overallProgressText.textContent : ""
    );
  }
}());
