/* ==========================================================================
   CineScope — bootstrap
   --------------------------------------------------------------------------
   Wires the persistent chrome (nav, theme, search, overlays) to the store and
   router, then starts routing. Listeners are attached once here rather than
   re-bound on every render.
   ========================================================================== */

(function (global) {
  "use strict";

  var store = global.CineScopeStore;
  var ui = global.CineScopeUI;
  var views = global.CineScopeViews;
  var router = global.CineScopeRouter;

  /* --------------------------------------------------------------- theme */

  function syncThemeButton() {
    var button = document.getElementById("theme-toggle");
    var iconNode = document.getElementById("theme-icon");
    if (!button || !iconNode) return;

    var isDark = store.getTheme() === "dark";
    // The control shows the theme you'd switch *to*.
    iconNode.textContent = isDark ? "dark_mode" : "light_mode";
    button.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
    button.setAttribute("aria-pressed", isDark ? "false" : "true");

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isDark ? "#0a0a0b" : "#f9fafb");
  }

  function initTheme() {
    var button = document.getElementById("theme-toggle");
    if (!button) return;

    button.addEventListener("click", function () {
      store.toggleTheme();
    });

    store.on("theme:change", syncThemeButton);
    syncThemeButton();
  }

  /* -------------------------------------------------------------- search */

  function initSearch() {
    var form = document.getElementById("nav-search-form");
    var input = document.getElementById("nav-search-input");
    var mobileButton = document.getElementById("mobile-search-btn");

    if (form && input) {
      var suggestBox = document.createElement("div");
      suggestBox.className = "cs-suggest";
      suggestBox.hidden = true;
      form.appendChild(suggestBox);

      var suggestTimer = null;
      var suggestSeq = 0;

      function hideSuggestions() {
        suggestBox.hidden = true;
        suggestBox.innerHTML = "";
      }

      function renderSuggestions(items) {
        suggestBox.innerHTML = "";
        if (!items || !items.length) {
          hideSuggestions();
          return;
        }
        items.slice(0, 5).forEach(function (movie) {
          var posterUrl = global.CineScopeApi.posterUrl(movie, false);
          var link = document.createElement("a");
          link.className = "cs-suggest__item";
          link.href = "#/movie/" + movie.id;

          if (posterUrl) {
            var img = document.createElement("img");
            img.className = "cs-suggest__poster";
            img.src = posterUrl;
            img.alt = "";
            img.loading = "lazy";
            link.appendChild(img);
          } else {
            var ph = document.createElement("span");
            ph.className = "cs-suggest__poster cs-suggest__poster--empty";
            link.appendChild(ph);
          }

          var info = document.createElement("span");
          info.className = "cs-suggest__info";
          var titleEl = document.createElement("span");
          titleEl.className = "cs-suggest__title";
          titleEl.textContent = movie.title;
          var metaEl = document.createElement("span");
          metaEl.className = "cs-suggest__meta";
          var parts = [];
          if (movie.year) parts.push(movie.year);
          if (movie.rating > 0) parts.push("★ " + movie.rating.toFixed(1));
          metaEl.textContent = parts.join(" · ");
          info.appendChild(titleEl);
          info.appendChild(metaEl);
          link.appendChild(info);

          link.addEventListener("click", function () {
            hideSuggestions();
          });

          suggestBox.appendChild(link);
        });
        suggestBox.hidden = false;
      }

      input.addEventListener("input", function () {
        var term = input.value.trim();
        if (suggestTimer) clearTimeout(suggestTimer);
        if (term.length < 2) {
          hideSuggestions();
          return;
        }
        var mySeq = (suggestSeq += 1);
        suggestTimer = setTimeout(function () {
          global.CineScopeApi.search(term, 1)
            .then(function (result) {
              if (mySeq !== suggestSeq) return;
              renderSuggestions(result && result.items ? result.items : []);
            })
            .catch(function () {
              if (mySeq === suggestSeq) hideSuggestions();
            });
        }, 280);
      });

      document.addEventListener("click", function (event) {
        if (!form.contains(event.target)) hideSuggestions();
      });

      input.addEventListener("keydown", function (event) {
        if (event.key === "Escape") hideSuggestions();
      });

      form.addEventListener("submit", function (event) {
        event.preventDefault();
        hideSuggestions();
        var term = input.value.trim();
        if (!term) {
          input.focus();
          return;
        }
        router.navigate("#/search", { q: term });
        input.blur();
      });
    }

    if (mobileButton) {
      mobileButton.addEventListener("click", function () {
        // On desktop the field is already visible; just focus it.
        if (input && input.offsetParent !== null) {
          input.focus();
          return;
        }
        router.navigate("#/search", {});
      });
    }

    // Keep the field showing whatever the URL is actually searching for.
    function syncSearchInput() {
      if (!input) return;
      var route = router.parseHash(global.location.hash);
      input.value = route.segments[0] === "search" ? (route.query.q || "").trim() : "";
    }

    global.addEventListener("hashchange", syncSearchInput);

    // hashchange does not fire for the initial URL, so a deep link into
    // #/search would otherwise land with an empty nav field.
    syncSearchInput();
  }

  /* ---------------------------------------------------------- nav scroll */

  function initNavScroll() {
    var nav = document.getElementById("topnav");
    if (!nav) return;

    var ticking = false;

    function update() {
      nav.classList.toggle("topnav--scrolled", global.scrollY > 50);
      ticking = false;
    }

    global.addEventListener(
      "scroll",
      function () {
        if (ticking) return;
        ticking = true;
        global.requestAnimationFrame(update);
      },
      { passive: true }
    );

    update();
  }

  /* ------------------------------------------------------------ overlays */

  function initOverlays() {
    var modal = document.getElementById("trailer-modal");
    var closeButton = document.getElementById("trailer-close");
    var drawer = document.getElementById("filter-drawer");
    var drawerClose = document.getElementById("filter-drawer-close");

    if (closeButton) closeButton.addEventListener("click", views.closeTrailer);

    if (modal) {
      modal.addEventListener("click", function (event) {
        // Backdrop click only — never a click inside the dialog.
        if (event.target === modal) views.closeTrailer();
      });
    }

    if (drawerClose) drawerClose.addEventListener("click", views.closeFilterDrawer);

    if (drawer) {
      drawer.addEventListener("click", function (event) {
        if (event.target.hasAttribute("data-drawer-dismiss")) views.closeFilterDrawer();
      });
    }

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      views.closeTrailer();
      views.closeFilterDrawer();
      if (global.CineScopeCommunity) global.CineScopeCommunity.closeAuthModal();
    });
  }

  /* ------------------------------------------------------------- toasts */

  function initWatchlistFeedback() {
    // One subscriber covers every add/remove in the app, so no view has to
    // remember to announce its own change.
    store.on("watchlist:change", function (change) {
      if (change && change.fromServer) return;
      ui.toast(change.saved ? "Added to My List" : "Removed from My List");
    });
  }

  /* ------------------------------------------------------ drag-to-scroll */

  function initDragScroll() {
    var active = null;
    var startX = 0;
    var startScrollLeft = 0;
    var moved = false;

    document.addEventListener("pointerdown", function (event) {
      if (event.button !== 0 || event.pointerType !== "mouse") return;
      var scroller = event.target.closest(".castrail, .rail");
      if (!scroller) return;
      active = scroller;
      startX = event.clientX;
      startScrollLeft = scroller.scrollLeft;
      moved = false;
      scroller.classList.add("is-dragging");
    });

    document.addEventListener("pointermove", function (event) {
      if (!active) return;
      var dx = event.clientX - startX;
      if (Math.abs(dx) > 4) moved = true;
      if (moved) {
        active.scrollLeft = startScrollLeft - dx;
        event.preventDefault();
      }
    });

    function stopDrag() {
      if (!active) return;
      active.classList.remove("is-dragging");
      active = null;
    }

    document.addEventListener("pointerup", stopDrag);
    document.addEventListener("pointercancel", stopDrag);

    // Prevent accidental click-through on movie cards when user was dragging
    document.addEventListener(
      "click",
      function (event) {
        if (moved && event.target.closest(".castrail, .rail")) {
          event.preventDefault();
          event.stopPropagation();
          moved = false;
        }
      },
      true
    );
  }

  /* ---------------------------------------------------------------- boot */

  function boot() {
    var main = document.getElementById("main");

    initTheme();
    initSearch();
    initNavScroll();
    initOverlays();
    initDragScroll();
    initWatchlistFeedback();
    if (global.CineScopeCommunity) global.CineScopeCommunity.init();

    router.start(main);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window);
