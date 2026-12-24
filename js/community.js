/* ==========================================================================
   CineScope — Authentication, Community Ratings, Reviews, Comments & Profile
   --------------------------------------------------------------------------
   Built with the same createElement + textContent pattern as js/ui.js so
   user-generated content is never interpolated as HTML.
   ========================================================================== */

(function (global) {
  "use strict";

  var ui = global.CineScopeUI;
  var store = global.CineScopeStore;
  var el = ui.el;
  var icon = ui.icon;

  var TOKEN_KEY = "cinescope:auth-token";
  var currentUser = null;
  var authListeners = [];
  var authMode = "login";
  var releaseAuthFocus = null;

  /* --------------------------------------------------------------- auth */

  function getToken() {
    try {
      return global.localStorage.getItem(TOKEN_KEY) || "";
    } catch (e) {
      return "";
    }
  }

  function setToken(token) {
    try {
      if (token) {
        global.localStorage.setItem(TOKEN_KEY, token);
      } else {
        global.localStorage.removeItem(TOKEN_KEY);
      }
    } catch (e) {
      /* ignore storage errors */
    }
  }

  function getUser() {
    return currentUser;
  }

  function isLoggedIn() {
    return Boolean(currentUser && getToken());
  }

  function onAuthChange(fn) {
    authListeners.push(fn);
  }

  function emitAuth() {
    renderAuthNav();
    authListeners.forEach(function (fn) {
      try {
        fn(currentUser);
      } catch (e) {
        console.error("[cinescope] auth listener failed", e);
      }
    });
  }

  function apiFetch(path, options) {
    var opts = Object.assign({}, options || {});
    var headers = Object.assign({ Accept: "application/json" }, opts.headers || {});
    var token = getToken();
    if (token) headers.Authorization = "Bearer " + token;
    if (opts.body && typeof opts.body === "object") {
      headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(opts.body);
    }
    opts.headers = headers;

    return fetch(path, opts).then(function (res) {
      return res
        .json()
        .catch(function () {
          return {};
        })
        .then(function (data) {
          if (!res.ok) {
            var err = new Error((data && data.error) || "Request failed.");
            err.status = res.status;
            throw err;
          }
          return data;
        });
    });
  }

  /* ---------------------------------------------------------- formatters */

  function timeAgo(iso) {
    if (!iso) return "";
    var date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    var diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSec < 60) return "just now";
    if (diffSec < 3600) return Math.floor(diffSec / 60) + "m ago";
    if (diffSec < 86400) return Math.floor(diffSec / 3600) + "h ago";
    if (diffSec < 604800) return Math.floor(diffSec / 86400) + "d ago";
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  }

  function isSafeAvatarSrc(url) {
    return (
      typeof url === "string" &&
      (/^https?:\/\//i.test(url) || /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(url))
    );
  }

  function resizeImageFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) {
        return reject(new Error("Please select a valid image file."));
      }
      var reader = new FileReader();
      reader.onerror = function () {
        reject(new Error("Could not read image file."));
      };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () {
          reject(new Error("Invalid image file."));
        };
        img.onload = function () {
          var size = 200;
          var canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          var ctx = canvas.getContext("2d");
          var scale = Math.max(size / img.width, size / img.height);
          var w = img.width * scale;
          var h = img.height * scale;
          ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function avatarNode(user, sizeClass) {
    var cls = "cs-avatar" + (sizeClass ? " " + sizeClass : "");
    var name = (user && user.username) || "?";
    var url = user && typeof user.avatarUrl === "string" ? user.avatarUrl.trim() : "";

    if (url && isSafeAvatarSrc(url)) {
      return el("img", {
        class: cls,
        src: url,
        alt: name + "'s avatar",
        loading: "lazy"
      });
    }

    return el("span", { class: cls + " cs-avatar--fallback", "aria-hidden": "true" }, [
      name.slice(0, 1).toUpperCase()
    ]);
  }

  /* --------------------------------------------------------- nav & modal */

  function renderAuthNav() {
    var slot = document.getElementById("auth-nav-slot");
    if (!slot) return;
    ui.clear(slot);

    if (isLoggedIn()) {
      slot.appendChild(
        el("a", { class: "cs-nav-user", href: "#/profile", "aria-label": "View profile" }, [
          avatarNode(currentUser, "cs-avatar--sm"),
          el("span", { class: "cs-nav-user__name", text: currentUser.username })
        ])
      );
      return;
    }

    slot.appendChild(
      el(
        "button",
        {
          class: "btn btn--ghost btn--sm cs-signin-btn",
          type: "button",
          onclick: function () {
            openAuthModal("login");
          }
        },
        ["Sign in"]
      )
    );
  }

  function openAuthModal(mode) {
    var modal = document.getElementById("auth-modal");
    var body = document.getElementById("auth-modal-body");
    var title = document.getElementById("auth-modal-title");
    if (!modal || !body || !title) return;

    authMode = mode === "register" ? "register" : "login";
    title.textContent = authMode === "register" ? "Create Account" : "Sign In";
    ui.clear(body);

    var errorBox = el("p", { class: "cs-form-error", role: "alert", hidden: true });
    var usernameInput = el("input", {
      class: "input cs-input",
      type: "text",
      name: "username",
      placeholder: "movie_buff",
      autocomplete: "username",
      required: authMode === "register"
    });
    var emailInput = el("input", {
      class: "input cs-input",
      type: "email",
      name: "email",
      placeholder: "you@example.com",
      autocomplete: "email",
      required: true
    });
    var passwordInput = el("input", {
      class: "input cs-input",
      type: "password",
      name: "password",
      placeholder: authMode === "register" ? "At least 6 characters" : "Your password",
      autocomplete: authMode === "register" ? "new-password" : "current-password",
      required: true
    });
    var selectedAvatarData = "";
    var avatarPreview = el("div", {}, [
      avatarNode({ username: "?", avatarUrl: "" }, "cs-avatar--sm")
    ]);
    var avatarFileInput = el("input", {
      class: "cs-file-input",
      type: "file",
      accept: "image/png,image/jpeg,image/webp,image/gif"
    });
    avatarFileInput.addEventListener("change", function () {
      var file = avatarFileInput.files && avatarFileInput.files[0];
      if (!file) return;
      resizeImageFile(file)
        .then(function (dataUrl) {
          selectedAvatarData = dataUrl;
          ui.clear(avatarPreview);
          avatarPreview.appendChild(
            avatarNode({ username: usernameInput.value.trim() || "?", avatarUrl: dataUrl }, "cs-avatar--sm")
          );
        })
        .catch(function (err) {
          ui.toast(err.message || "Could not load image.");
        });
    });
    var avatarRemoveBtn = el(
      "button",
      {
        class: "cs-link-btn t-body-sm",
        type: "button",
        onclick: function () {
          selectedAvatarData = "";
          avatarFileInput.value = "";
          ui.clear(avatarPreview);
          avatarPreview.appendChild(
            avatarNode({ username: usernameInput.value.trim() || "?", avatarUrl: "" }, "cs-avatar--sm")
          );
        }
      },
      ["Remove"]
    );
    var submitBtn = el(
      "button",
      { class: "btn btn--primary btn--full", type: "submit" },
      [authMode === "register" ? "Create Account" : "Sign In"]
    );

    var form = el("form", { class: "cs-auth-form" }, [
      errorBox,
      authMode === "register"
        ? el("label", { class: "cs-field" }, [
            el("span", { class: "t-body-sm", text: "Username" }),
            usernameInput
          ])
        : null,
      el("label", { class: "cs-field" }, [
        el("span", { class: "t-body-sm", text: "Email" }),
        emailInput
      ]),
      el("label", { class: "cs-field" }, [
        el("span", { class: "t-body-sm", text: "Password" }),
        passwordInput
      ]),
      authMode === "register"
        ? el("div", { class: "cs-field" }, [
            el("span", { class: "t-body-sm", text: "Profile picture (optional)" }),
            el("div", { class: "cs-inline-actions" }, [
              avatarPreview,
              el("label", { class: "btn btn--ghost btn--sm", style: "cursor:pointer" }, [
                "Choose Photo",
                avatarFileInput
              ]),
              avatarRemoveBtn
            ])
          ])
        : null,
      submitBtn
    ]);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      errorBox.hidden = true;
      submitBtn.disabled = true;

      var endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
      var payload =
        authMode === "register"
          ? {
              username: usernameInput.value.trim(),
              email: emailInput.value.trim(),
              password: passwordInput.value,
              avatarUrl: selectedAvatarData
            }
          : {
              email: emailInput.value.trim(),
              password: passwordInput.value
            };

      apiFetch(endpoint, { method: "POST", body: payload })
        .then(function (data) {
          setToken(data.token);
          currentUser = data.user;
          closeAuthModal();
          ui.toast(
            authMode === "register"
              ? "Welcome to CineScope, " + currentUser.username + "!"
              : "Signed in as " + currentUser.username
          );
          emitAuth();
          syncWatchlistFromServer(true);
        })
        .catch(function (err) {
          errorBox.textContent = err.message || "Authentication failed.";
          errorBox.hidden = false;
        })
        .finally(function () {
          submitBtn.disabled = false;
        });
    });

    var switcher = el("p", { class: "t-body-sm cs-auth-switch" }, [
      authMode === "register" ? "Already have an account? " : "New to CineScope? ",
      el(
        "button",
        {
          class: "cs-link-btn",
          type: "button",
          onclick: function () {
            openAuthModal(authMode === "register" ? "login" : "register");
          }
        },
        [authMode === "register" ? "Sign in" : "Create one"]
      )
    ]);

    body.appendChild(form);
    body.appendChild(switcher);

    modal.hidden = false;
    modal.dataset.open = "true";
    document.body.dataset.modalOpen = "true";
    releaseAuthFocus = ui.trapFocus(document.getElementById("auth-dialog"));
  }

  function closeAuthModal() {
    var modal = document.getElementById("auth-modal");
    if (!modal || modal.dataset.open !== "true") return;

    modal.dataset.open = "false";
    modal.hidden = true;
    var trailerOpen = document.getElementById("trailer-modal");
    var drawerOpen = document.getElementById("filter-drawer");
    if (
      (!trailerOpen || trailerOpen.dataset.open !== "true") &&
      (!drawerOpen || drawerOpen.dataset.open !== "true")
    ) {
      delete document.body.dataset.modalOpen;
    }

    if (releaseAuthFocus) {
      releaseAuthFocus();
      releaseAuthFocus = null;
    }
  }

  function logout() {
    setToken("");
    currentUser = null;
    emitAuth();
    ui.toast("Signed out");
  }

  /* ------------------------------------------------------ watchlist sync */

  function syncWatchlistFromServer(mergeLocal) {
    if (!isLoggedIn()) return Promise.resolve();
    var localItems = mergeLocal ? store.getWatchlist() : [];
    return apiFetch("/api/watchlist")
      .then(function (data) {
        var serverItems = Array.isArray(data.items) ? data.items : [];
        if (localItems.length) {
          var serverIds = new Set(serverItems.map(function (it) { return Number(it.id); }));
          var toPush = localItems.filter(function (it) { return !serverIds.has(Number(it.id)); });
          if (toPush.length) {
            return Promise.all(
              toPush.map(function (entry) {
                return apiFetch("/api/watchlist", { method: "POST", body: entry }).catch(function () {});
              })
            ).then(function () {
              return apiFetch("/api/watchlist");
            });
          }
        }
        return { items: serverItems };
      })
      .then(function (data) {
        if (data && Array.isArray(data.items) && typeof store.replaceWatchlist === "function") {
          store.replaceWatchlist(data.items);
        }
      })
      .catch(function (err) {
        console.warn("[cinescope] watchlist sync failed:", err.message);
      });
  }

  function pushWatchlistAdd(entry) {
    if (!isLoggedIn()) return;
    apiFetch("/api/watchlist", { method: "POST", body: entry }).catch(function (err) {
      ui.toast(err.message || "Could not sync watchlist.");
    });
  }

  function pushWatchlistRemove(movieId) {
    if (!isLoggedIn()) return;
    apiFetch("/api/watchlist/" + Number(movieId), { method: "DELETE" }).catch(function (err) {
      ui.toast(err.message || "Could not sync watchlist.");
    });
  }

  /* -------------------------------------------------- star rating widget */

  function starRow(value, options) {
    var opts = options || {};
    var interactive = Boolean(opts.interactive);
    var current = Number(value) || 0;
    var buttons = [];
    var wrap = el("div", {
      class: "cs-stars" + (interactive ? " cs-stars--interactive" : ""),
      role: interactive ? "radiogroup" : "img",
      "aria-label": interactive
        ? "Rate this movie from 1 to 5 stars"
        : "Rating: " + current + " out of 5 stars"
    });

    function paint(level) {
      buttons.forEach(function (btn, idx) {
        btn.classList.toggle("is-active", idx + 1 <= level);
      });
    }

    for (var i = 1; i <= 5; i += 1) {
      (function (score) {
        if (!interactive) {
          wrap.appendChild(
            el("span", {
              class: "cs-star" + (score <= Math.round(current) ? " is-active" : ""),
              text: "★",
              "aria-hidden": "true"
            })
          );
          return;
        }

        var btn = el(
          "button",
          {
            class: "cs-star cs-star--btn" + (score <= current ? " is-active" : ""),
            type: "button",
            role: "radio",
            "aria-checked": score === current ? "true" : "false",
            "aria-label": score + (score === 1 ? " star" : " stars"),
            onmouseenter: function () { paint(score); },
            onfocus: function () { paint(score); },
            onclick: function () {
              if (typeof opts.onSelect === "function") opts.onSelect(score);
            }
          },
          ["★"]
        );
        buttons.push(btn);
        wrap.appendChild(btn);
      })(i);
    }

    if (interactive) {
      wrap.addEventListener("mouseleave", function () { paint(current); });
      wrap.addEventListener("focusout", function () { paint(current); });
    }

    return wrap;
  }

  /* -------------------------------------------------- comments component */

  function buildCommentsBlock(review, onCountChange) {
    var listHost = el("div", { class: "cs-comments__list" });
    var wrap = el("div", { class: "cs-comments", hidden: true }, [listHost]);
    var loaded = false;

    function renderComments(comments) {
      ui.clear(listHost);

      if (!comments.length) {
        listHost.appendChild(
          el("p", { class: "t-body-sm muted", text: "No comments yet. Start the discussion!" })
        );
      } else {
        comments.forEach(function (comment) {
          listHost.appendChild(renderCommentItem(comment, comments, renderComments, onCountChange));
        });
      }

      // Composer
      var existingForm = wrap.querySelector(".cs-comment-form");
      if (existingForm) existingForm.remove();

      if (!isLoggedIn()) {
        wrap.appendChild(
          el("div", { class: "cs-comment-form cs-muted-cta t-body-sm" }, [
            el(
              "button",
              {
                class: "cs-link-btn",
                type: "button",
                onclick: function () {
                  openAuthModal("login");
                }
              },
              ["Sign in"]
            ),
            " to add a comment."
          ])
        );
        return;
      }

      var input = el("input", {
        class: "input cs-input cs-input--sm",
        type: "text",
        placeholder: "Write a comment…",
        maxlength: "800"
      });
      var sendBtn = el("button", { class: "btn btn--primary btn--sm", type: "submit" }, ["Post"]);
      var form = el("form", { class: "cs-comment-form" }, [input, sendBtn]);

      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var text = input.value.trim();
        if (!text) return;
        sendBtn.disabled = true;

        apiFetch("/api/reviews/" + review.id + "/comments", {
          method: "POST",
          body: { body: text }
        })
          .then(function (data) {
            comments.push(data.comment);
            onCountChange(data.commentCount);
            renderComments(comments);
            ui.toast("Comment posted");
          })
          .catch(function (err) {
            ui.toast(err.message || "Could not post comment.");
          })
          .finally(function () {
            sendBtn.disabled = false;
          });
      });

      wrap.appendChild(form);
    }

    function renderCommentItem(comment, comments, rerender, updateCount) {
      var bodyNode = el("p", { class: "t-body-sm cs-comment__body", text: comment.body });
      var meta = el("div", { class: "cs-comment__meta" }, [
        el("strong", { class: "cs-comment__author", text: comment.user.username }),
        comment.user.isDemo || comment.isDemo
          ? el("span", { class: "cs-demo-badge", text: "Demo" })
          : null,
        el("span", { class: "cs-time", text: timeAgo(comment.createdAt) })
      ]);

      var actions = null;
      if (comment.isOwner) {
        actions = el("div", { class: "cs-inline-actions" }, [
          el(
            "button",
            {
              class: "cs-link-btn t-body-sm",
              type: "button",
              onclick: function () {
                var editInput = el("input", {
                  class: "input cs-input cs-input--sm",
                  type: "text",
                  value: comment.body,
                  maxlength: "800"
                });
                var editForm = el("form", { class: "cs-comment-form" }, [
                  editInput,
                  el("button", { class: "btn btn--primary btn--sm", type: "submit" }, ["Save"]),
                  el(
                    "button",
                    {
                      class: "btn btn--ghost btn--sm",
                      type: "button",
                      onclick: function () {
                        rerender(comments);
                      }
                    },
                    ["Cancel"]
                  )
                ]);
                editForm.addEventListener("submit", function (e) {
                  e.preventDefault();
                  var nextBody = editInput.value.trim();
                  if (!nextBody) return;
                  apiFetch("/api/comments/" + comment.id, {
                    method: "PATCH",
                    body: { body: nextBody }
                  })
                    .then(function (data) {
                      comment.body = data.comment.body;
                      rerender(comments);
                      ui.toast("Comment updated");
                    })
                    .catch(function (err) {
                      ui.toast(err.message || "Could not update comment.");
                    });
                });
                bodyNode.replaceWith(editForm);
                editInput.focus();
              }
            },
            ["Edit"]
          ),
          el(
            "button",
            {
              class: "cs-link-btn cs-link-btn--danger t-body-sm",
              type: "button",
              onclick: function () {
                apiFetch("/api/comments/" + comment.id, { method: "DELETE" })
                  .then(function (data) {
                    var idx = comments.indexOf(comment);
                    if (idx !== -1) comments.splice(idx, 1);
                    updateCount(data.commentCount);
                    rerender(comments);
                    ui.toast("Comment deleted");
                  })
                  .catch(function (err) {
                    ui.toast(err.message || "Could not delete comment.");
                  });
              }
            },
            ["Delete"]
          )
        ]);
      }

      return el("div", { class: "cs-comment" }, [
        avatarNode(comment.user, "cs-avatar--xs"),
        el("div", { class: "cs-comment__content" }, [meta, bodyNode, actions])
      ]);
    }

    function toggle() {
      var willOpen = wrap.hidden;
      wrap.hidden = !willOpen;
      if (willOpen && !loaded) {
        loaded = true;
        ui.clear(listHost);
        listHost.appendChild(el("p", { class: "t-body-sm muted", text: "Loading comments…" }));
        apiFetch("/api/reviews/" + review.id + "/comments")
          .then(function (data) {
            renderComments(data.comments || []);
          })
          .catch(function (err) {
            loaded = false;
            ui.clear(listHost);
            listHost.appendChild(
              el("p", { class: "t-body-sm cs-form-error", text: err.message || "Failed to load comments." })
            );
          });
      }
    }

    return { node: wrap, toggle: toggle };
  }

  /* -------------------------------------------- movie community section */

  function mountCommunitySection(parentEl, movie) {
    var section = el("section", { class: "cs-community", id: "community-section" }, [
      el("div", { class: "section__head" }, [
        el("h2", { class: "t-headline", text: "Community Ratings & Reviews" }),
        el("span", {
          class: "t-body-sm muted",
          text: "CineScope community scores (separate from TMDB)"
        })
      ]),
      el("div", { class: "sk", style: "height:96px;border-radius:14px" }),
      el("div", { class: "sk", style: "height:120px;border-radius:14px" })
    ]);

    parentEl.appendChild(section);

    var state = {
      ratings: { average: 0, total: 0, userRating: null },
      reviews: [],
      omdb: null,
      providers: null,
      sortBy: "newest"
    };

    function loadProviders() {
      if (!global.CineScopeApi || typeof global.CineScopeApi.watchProviders !== "function") return;
      global.CineScopeApi.watchProviders(movie.id)
        .then(function (data) {
          state.providers = data;
          if (document.body.contains(section)) render();
        })
        .catch(function () {
          state.providers = null;
        });
    }

    function loadOmdb() {
      var query = movie.imdbId
        ? "?i=" + encodeURIComponent(movie.imdbId)
        : "?t=" + encodeURIComponent(movie.title || "") + (movie.year ? "&y=" + encodeURIComponent(movie.year) : "");
      apiFetch("/api/omdb" + query)
        .then(function (data) {
          state.omdb = data;
          if (document.body.contains(section)) render();
        })
        .catch(function () {
          state.omdb = null;
        });
    }

    function omdbSourceLabel(source) {
      if (source === "Internet Movie Database") return "IMDb";
      if (source === "Rotten Tomatoes") return "Rotten Tomatoes";
      if (source === "Metacritic") return "Metacritic";
      return source;
    }

    function omdbBadge(source, value) {
      var svgNS = "http://www.w3.org/2000/svg";
      function mk(tag, attrs) {
        var node = document.createElementNS(svgNS, tag);
        Object.keys(attrs || {}).forEach(function (k) {
          node.setAttribute(k, String(attrs[k]));
        });
        return node;
      }

      if (source === "Internet Movie Database") {
        return el("span", { class: "cs-brand cs-brand--imdb", "aria-hidden": "true", text: "IMDb" });
      }

      if (source === "Rotten Tomatoes") {
        var pct = parseInt(String(value || ""), 10);
        var fresh = Number.isNaN(pct) || pct >= 60;
        var svg = mk("svg", { viewBox: "0 0 24 24", width: "26", height: "26", "aria-hidden": "true" });
        if (fresh) {
          svg.appendChild(mk("circle", { cx: "12", cy: "13", r: "9", fill: "#fa320a" }));
          svg.appendChild(mk("path", { d: "M12 4c1 2 3 2.5 5 2-2 1.5-3 2.5-3 4-1-1-2-1-2-1s-1 0-2 1c0-1.5-1-2.5-3-4 2 .5 4 0 5-2z", fill: "#2e8b57" }));
          svg.appendChild(mk("circle", { cx: "9", cy: "11", r: "2", fill: "#ff7b5f", opacity: "0.7" }));
        } else {
          svg.appendChild(mk("path", { d: "M12 3l2.5 4.2 4.8-.6-1.9 4.5 3.6 3.3-4.6 1.2.4 4.8-4.8-2-4.8 2 .4-4.8-4.6-1.2 3.6-3.3-1.9-4.5 4.8.6z", fill: "#4caf50" }));
        }
        return el("span", { class: "cs-brand cs-brand--icon" }, [svg]);
      }

      if (source === "Metacritic") {
        var score = parseInt(String(value || ""), 10);
        var color = score >= 61 ? "#66cc33" : score >= 40 ? "#ffcc33" : "#ff0000";
        var box = el("span", { class: "cs-brand cs-brand--meta", "aria-hidden": "true", text: "M" });
        box.style.backgroundColor = color;
        return box;
      }

      if (source === "Rated") {
        return el("span", { class: "cs-brand cs-brand--rated", "aria-hidden": "true", text: value || "NR" });
      }

      return null;
    }

    function buildOmdbStrip() {
      if (!state.omdb || !Array.isArray(state.omdb.ratings) || !state.omdb.ratings.length) {
        return null;
      }

      var pills = state.omdb.ratings.map(function (item) {
        return el("div", { class: "cs-omdb-pill" }, [
          omdbBadge(item.source, item.value),
          el("div", { class: "cs-omdb-pill__text" }, [
            el("span", { class: "cs-omdb-pill__source t-label", text: omdbSourceLabel(item.source) }),
            el("span", { class: "cs-omdb-pill__value", text: item.value })
          ])
        ]);
      });

      if (state.omdb.rated) {
        pills.push(
          el("div", { class: "cs-omdb-pill cs-omdb-pill--subtle" }, [
            omdbBadge("Rated", state.omdb.rated),
            el("div", { class: "cs-omdb-pill__text" }, [
              el("span", { class: "cs-omdb-pill__source t-label", text: "Rated" }),
              el("span", { class: "cs-omdb-pill__value", text: state.omdb.rated })
            ])
          ])
        );
      }

      return el("div", { class: "panel cs-omdb-strip" }, [
        el("div", { class: "cs-omdb-strip__head" }, [
          el("span", { class: "t-title", text: "Ratings Across Sites" }),
          el("span", { class: "t-body-sm muted", text: "Powered by OMDb" })
        ]),
        el("div", { class: "cs-omdb-strip__grid" }, pills),
        state.omdb.awards
          ? el("p", { class: "t-body-sm muted cs-omdb-awards", text: "🏆 " + state.omdb.awards })
          : null
      ]);
    }

    function load() {
      apiFetch("/api/movies/" + movie.id + "/community")
        .then(function (data) {
          state.ratings = data.ratings || state.ratings;
          state.reviews = Array.isArray(data.reviews) ? data.reviews : [];
          render();
        })
        .catch(function (err) {
          ui.clear(section);
          section.appendChild(
            el("div", { class: "panel" }, [
              el("p", { class: "t-title", text: "Community features unavailable" }),
              el("p", {
                class: "t-body-sm muted",
                text: err.message || "Connect MongoDB to load community ratings and reviews."
              })
            ])
          );
        });
    }

    /* ------------------------------------------- tickets & vibe chart */

    var VIBE_COLORS = {
      Action: "#dc0814",
      Adventure: "#e85d04",
      Animation: "#f59e0b",
      Comedy: "#facc15",
      Crime: "#7f5539",
      Documentary: "#64748b",
      Drama: "#8b5a42",
      Family: "#22c55e",
      Fantasy: "#a855f7",
      History: "#a16207",
      Horror: "#52525b",
      Music: "#ec4899",
      Mystery: "#6d28d9",
      Romance: "#f43f5e",
      "Science Fiction": "#00b4d8",
      "Sci-Fi": "#00b4d8",
      Thriller: "#0050d8",
      War: "#475569",
      Western: "#b45309"
    };

    var FALLBACK_VIBE_COLORS = ["#dc0814", "#8b5a42", "#00b4d8", "#6d28d9", "#facc15", "#0050d8", "#3f3f46"];

    function computeVibeBreakdown(movie) {
      var genres = Array.isArray(movie.genres) && movie.genres.length ? movie.genres.slice(0, 5) : [];
      if (!genres.length) return [];

      var weights = [
        [100],
        [65, 35],
        [45, 32, 23],
        [40, 26, 20, 14],
        [36, 24, 18, 13, 9]
      ][genres.length - 1];

      return genres.map(function (g, i) {
        var name = g.name === "Science Fiction" ? "Sci-Fi" : g.name;
        return {
          id: g.id,
          name: name,
          percent: weights[i],
          color: VIBE_COLORS[g.name] || VIBE_COLORS[name] || FALLBACK_VIBE_COLORS[i % FALLBACK_VIBE_COLORS.length]
        };
      });
    }

    function buildVibeDonut(items) {
      var svgNS = "http://www.w3.org/2000/svg";
      function mk(tag, attrs) {
        var node = document.createElementNS(svgNS, tag);
        Object.keys(attrs || {}).forEach(function (k) {
          node.setAttribute(k, String(attrs[k]));
        });
        return node;
      }

      var size = 180;
      var cx = size / 2;
      var cy = size / 2;
      var r = 68;
      var circumference = 2 * Math.PI * r;
      var svg = mk("svg", {
        viewBox: "0 0 " + size + " " + size,
        class: "cs-vibe-svg",
        role: "img",
        "aria-label": "Movie genre vibe breakdown"
      });

      var offset = 0;
      var gap = items.length > 1 ? 5 : 0;

      items.forEach(function (item) {
        var segLen = (item.percent / 100) * circumference;
        var drawLen = Math.max(segLen - gap, 2);
        var circle = mk("circle", {
          cx: cx,
          cy: cy,
          r: r,
          fill: "none",
          stroke: item.color,
          "stroke-width": "20",
          "stroke-linecap": "butt",
          "stroke-dasharray": drawLen + " " + circumference,
          "stroke-dashoffset": String(-offset),
          transform: "rotate(-90 " + cx + " " + cy + ")"
        });
        svg.appendChild(circle);
        offset += segLen;
      });

      return svg;
    }

    function buildTicketsAndVibeCard() {
      var encoded = encodeURIComponent(movie.title || "");
      var tickets = el("div", { class: "panel cs-tickets-card" }, [
        el("h3", { class: "t-title cs-card-heading", text: "Tickets On" }),
        el(
          "a",
          {
            class: "cs-ticket-row",
            href: "https://www.district.in/search?q=" + encoded,
            target: "_blank",
            rel: "noopener noreferrer"
          },
          [
            el("span", { class: "cs-ticket-logo cs-ticket-logo--district", "aria-hidden": "true", text: "district" }),
            el("div", { class: "cs-ticket-info" }, [
              el("strong", { text: "District" }),
              el("span", { class: "t-body-sm muted", text: "Upto ₹150 off on first booking" })
            ]),
            el("span", { class: "cs-ticket-arrow", "aria-hidden": "true", text: "↗" })
          ]
        ),
        el(
          "a",
          {
            class: "cs-ticket-row",
            href: "https://in.bookmyshow.com/explore/movies",
            target: "_blank",
            rel: "noopener noreferrer"
          },
          [
            el("span", { class: "cs-ticket-logo cs-ticket-logo--bms", "aria-hidden": "true", text: "my" }),
            el("div", { class: "cs-ticket-info" }, [
              el("strong", { text: "BookMyShow" }),
              el("span", { class: "t-body-sm muted", text: "Check showtimes near you" })
            ]),
            el("span", { class: "cs-ticket-arrow", "aria-hidden": "true", text: "↗" })
          ]
        )
      ]);

      if (state.providers) {
        var provList = (state.providers.flatrate && state.providers.flatrate.length)
          ? state.providers.flatrate
          : (state.providers.rent && state.providers.rent.length)
            ? state.providers.rent
            : [];
        if (provList.length) {
          tickets.appendChild(
            el("div", { class: "cs-providers" }, [
              el("span", {
                class: "t-label muted",
                text: state.providers.flatrate && state.providers.flatrate.length ? "Streaming On" : "Rent / Buy On"
              }),
              el(
                "div",
                { class: "cs-providers__list" },
                provList.map(function (p) {
                  var logoUrl = p.logoPath
                    ? global.CineScopeApi.imageUrl(p.logoPath, "w92")
                    : "";
                  return el("span", { class: "cs-provider-badge" }, [
                    logoUrl ? el("img", { src: logoUrl, alt: p.name, loading: "lazy" }) : null,
                    p.name
                  ]);
                })
              )
            ])
          );
        }
      }

      var items = computeVibeBreakdown(movie);
      if (!items.length) return tickets;

      var legend = el(
        "div",
        { class: "cs-vibe-legend" },
        items.map(function (item) {
          var dot = el("span", { class: "cs-vibe-dot", "aria-hidden": "true" });
          dot.style.backgroundColor = item.color;
          return el("div", { class: "cs-vibe-row" }, [
            el("div", { class: "cs-vibe-label" }, [dot, el("span", { text: item.name })]),
            el("strong", { class: "cs-vibe-pct", text: item.percent + "%" })
          ]);
        })
      );

      var topGenreId = items[0] && items[0].id;
      var vibeDots = el("span", { class: "cs-vibe-btn-dots", "aria-hidden": "true" }, [
        items.slice(0, 2).map(function (it) {
          var d = el("span", { class: "cs-vibe-dot" });
          d.style.backgroundColor = it.color;
          return d;
        })
      ]);

      var vibeCard = el("div", { class: "panel cs-vibe-card" }, [
        el("h3", { class: "t-title cs-card-heading", text: "Vibe Chart" }),
        el("div", { class: "cs-vibe-chart-wrap" }, [buildVibeDonut(items)]),
        legend,
        topGenreId
          ? el("a", { class: "cs-vibe-btn", href: "#/discover?genre=" + encodeURIComponent(topGenreId) }, [
              vibeDots,
              "Find Similar Vibes →"
            ])
          : null
      ]);

      return el("div", { class: "cs-extras-grid" }, [tickets, vibeCard]);
    }

    function render() {
      ui.clear(section);

      section.appendChild(
        el("div", { class: "section__head" }, [
          el("h2", { class: "t-headline", text: "Community Ratings & Reviews" }),
          el("span", {
            class: "t-body-sm muted",
            text: "Separate from TMDB rating"
          })
        ])
      );

      /* Ratings summary + user rating card */
      var avgDisplay = state.ratings.total > 0 ? state.ratings.average.toFixed(1) + " / 5" : "No ratings yet";
      var totalLabel =
        state.ratings.total + (state.ratings.total === 1 ? " community rating" : " community ratings");

      var tmdbScore = Number(movie.rating) > 0 ? Number(movie.rating).toFixed(1) + " / 10" : "—";

      var ratingCard = el("div", { class: "panel cs-rating-card" }, [
        el("div", { class: "cs-rating-summary" }, [
          el("div", { class: "cs-score-block" }, [
            el("span", { class: "cs-score-label t-label", text: "Community Rating" }),
            el("span", { class: "cs-score-value", text: avgDisplay }),
            el("span", { class: "t-body-sm muted", text: totalLabel })
          ]),
          el("div", { class: "cs-score-divider", "aria-hidden": "true" }),
          el("div", { class: "cs-score-block" }, [
            el("span", { class: "cs-score-label t-label", text: "TMDB Rating" }),
            el("span", { class: "cs-score-value cs-score-value--muted", text: tmdbScore }),
            el("span", { class: "t-body-sm muted", text: "From The Movie Database" })
          ])
        ]),
        el("div", { class: "cs-your-rating" }, [
          el("span", {
            class: "t-body-sm",
            text: state.ratings.userRating
              ? "Your rating: " + state.ratings.userRating + "/5 (click to update)"
              : isLoggedIn()
                ? "Rate this movie:"
                : "Sign in to rate this movie:"
          }),
          starRow(state.ratings.userRating || 0, {
            interactive: true,
            onSelect: function (score) {
              if (!isLoggedIn()) {
                openAuthModal("login");
                return;
              }
              apiFetch("/api/movies/" + movie.id + "/rating", {
                method: "PUT",
                body: { score: score }
              })
                .then(function (data) {
                  state.ratings = data.ratings;
                  state.reviews.forEach(function (r) {
                    if (r.isOwner) r.userRating = score;
                  });
                  render();
                  ui.toast("Saved your " + score + "-star rating");
                })
                .catch(function (err) {
                  ui.toast(err.message || "Could not save rating.");
                });
            }
          })
        ])
      ]);

      section.appendChild(ratingCard);

      var omdbStrip = buildOmdbStrip();
      if (omdbStrip) section.appendChild(omdbStrip);

      section.appendChild(buildTicketsAndVibeCard());

      /* Review composer */
      if (isLoggedIn()) {
        var textarea = el("textarea", {
          class: "cs-textarea",
          rows: "3",
          maxlength: "2000",
          placeholder: "Share your thoughts on " + movie.title + "…"
        });
        var counter = el("span", { class: "t-body-sm muted", text: "0 / 2000" });
        textarea.addEventListener("input", function () {
          counter.textContent = textarea.value.length + " / 2000";
        });
        var postBtn = el("button", { class: "btn btn--primary btn--sm", type: "submit" }, [
          "Post Review"
        ]);
        var composer = el("form", { class: "panel cs-review-composer" }, [
          el("div", { class: "cs-review-composer__head" }, [
            avatarNode(currentUser, "cs-avatar--sm"),
            el("span", { class: "t-title", text: "Write a review" })
          ]),
          textarea,
          el("div", { class: "cs-review-composer__foot" }, [
            counter,
            postBtn
          ])
        ]);

        composer.addEventListener("submit", function (event) {
          event.preventDefault();
          var text = textarea.value.trim();
          if (text.length < 3) {
            ui.toast("Review must be at least 3 characters.");
            return;
          }
          postBtn.disabled = true;

          apiFetch("/api/movies/" + movie.id + "/reviews", {
            method: "POST",
            body: { body: text }
          })
            .then(function (data) {
              state.reviews.unshift(data.review);
              render();
              ui.toast("Review published");
            })
            .catch(function (err) {
              ui.toast(err.message || "Could not publish review.");
            })
            .finally(function () {
              postBtn.disabled = false;
            });
        });

        section.appendChild(composer);
      } else {
        section.appendChild(
          el("div", { class: "panel cs-muted-cta" }, [
            el("p", { class: "t-body" }, [
              el(
                "button",
                {
                  class: "cs-link-btn",
                  type: "button",
                  onclick: function () {
                    openAuthModal("login");
                  }
                },
                ["Sign in"]
              ),
              " or ",
              el(
                "button",
                {
                  class: "cs-link-btn",
                  type: "button",
                  onclick: function () {
                    openAuthModal("register");
                  }
                },
                ["create an account"]
              ),
              " to rate this movie, write reviews, like posts, and comment."
            ])
          ])
        );
      }

      /* Reviews list */
      var hasDemo = state.reviews.some(function (r) {
        return r.isDemo;
      });
      if (hasDemo) {
        section.appendChild(
          el("p", {
            class: "t-body-sm muted cs-demo-note",
            text: "Entries marked Demo are fictional sample reviews seeded to demonstrate community features."
          })
        );
      }

      if (!state.reviews.length) {
        section.appendChild(
          el("div", { class: "panel cs-empty" }, [
            el("p", { class: "t-title", text: "No reviews yet" }),
            el("p", { class: "t-body-sm muted", text: "Be the first to share what you thought." })
          ])
        );
        return;
      }

      var list = el("div", { class: "cs-reviews" });
      var sorted = state.reviews.slice().sort(function (a, b) {
        if (state.sortBy === "likes") return (b.likeCount || 0) - (a.likeCount || 0);
        if (state.sortBy === "rating") return (b.userRating || 0) - (a.userRating || 0);
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

      var sortBar = el("div", { class: "cs-sort-bar" }, [
        el("span", { class: "t-body-sm muted", text: sorted.length + (sorted.length === 1 ? " review" : " reviews") }),
        el("div", { class: "cs-sort-pills", role: "group", "aria-label": "Sort reviews" }, [
          ["newest", "Newest"],
          ["likes", "Most Liked"],
          ["rating", "Highest Rated"]
        ].map(function (pair) {
          return el("button", {
            class: "cs-sort-pill" + (state.sortBy === pair[0] ? " is-active" : ""),
            type: "button",
            onclick: function () {
              state.sortBy = pair[0];
              render();
            }
          }, [pair[1]]);
        }))
      ]);
      section.appendChild(sortBar);

      sorted.forEach(function (review) {
        list.appendChild(renderReviewCard(review));
      });
      section.appendChild(list);
    }

    function renderReviewCard(review) {
      var bodyNode = el("p", { class: "t-body cs-review__body", text: review.body });

      var likeCountNode = el("span", { text: String(review.likeCount) });
      var likeBtn = el(
        "button",
        {
          class: "cs-action-btn" + (review.likedByMe ? " is-active" : ""),
          type: "button",
          "aria-pressed": review.likedByMe ? "true" : "false",
          onclick: function () {
            if (!isLoggedIn()) {
              openAuthModal("login");
              return;
            }
            apiFetch("/api/reviews/" + review.id + "/like", { method: "POST" })
              .then(function (data) {
                review.likedByMe = data.likedByMe;
                review.likeCount = data.likeCount;
                likeBtn.classList.toggle("is-active", data.likedByMe);
                likeBtn.setAttribute("aria-pressed", data.likedByMe ? "true" : "false");
                likeCountNode.textContent = String(data.likeCount);
              })
              .catch(function (err) {
                ui.toast(err.message || "Could not update like.");
              });
          }
        },
        [el("span", { "aria-hidden": "true", text: review.likedByMe ? "♥" : "♡" }), likeCountNode]
      );

      var commentCountText = el("span", {
        text: review.commentCount + (review.commentCount === 1 ? " comment" : " comments")
      });

      var comments = buildCommentsBlock(review, function (nextCount) {
        review.commentCount = nextCount;
        commentCountText.textContent = nextCount + (nextCount === 1 ? " comment" : " comments");
      });

      var commentsBtn = el(
        "button",
        {
          class: "cs-action-btn",
          type: "button",
          onclick: comments.toggle
        },
        [commentCountText]
      );

      var ownerActions = null;
      if (review.isOwner) {
        ownerActions = el("div", { class: "cs-inline-actions" }, [
          el(
            "button",
            {
              class: "cs-link-btn t-body-sm",
              type: "button",
              onclick: function () {
                var editArea = el("textarea", {
                  class: "cs-textarea",
                  rows: "3",
                  maxlength: "2000",
                  value: review.body
                });
                editArea.value = review.body;
                var editForm = el("form", { class: "cs-edit-form" }, [
                  editArea,
                  el("div", { class: "cs-inline-actions" }, [
                    el("button", { class: "btn btn--primary btn--sm", type: "submit" }, ["Save"]),
                    el(
                      "button",
                      {
                        class: "btn btn--ghost btn--sm",
                        type: "button",
                        onclick: render
                      },
                      ["Cancel"]
                    )
                  ])
                ]);
                editForm.addEventListener("submit", function (e) {
                  e.preventDefault();
                  var nextBody = editArea.value.trim();
                  if (nextBody.length < 3) {
                    ui.toast("Review must be at least 3 characters.");
                    return;
                  }
                  apiFetch("/api/reviews/" + review.id, {
                    method: "PATCH",
                    body: { body: nextBody }
                  })
                    .then(function (data) {
                      review.body = data.review.body;
                      render();
                      ui.toast("Review updated");
                    })
                    .catch(function (err) {
                      ui.toast(err.message || "Could not update review.");
                    });
                });
                bodyNode.replaceWith(editForm);
                editArea.focus();
              }
            },
            ["Edit"]
          ),
          el(
            "button",
            {
              class: "cs-link-btn cs-link-btn--danger t-body-sm",
              type: "button",
              onclick: function () {
                apiFetch("/api/reviews/" + review.id, { method: "DELETE" })
                  .then(function () {
                    state.reviews = state.reviews.filter(function (r) {
                      return r.id !== review.id;
                    });
                    render();
                    ui.toast("Review deleted");
                  })
                  .catch(function (err) {
                    ui.toast(err.message || "Could not delete review.");
                  });
              }
            },
            ["Delete"]
          )
        ]);
      }

      return el("article", { class: "panel cs-review" }, [
        el("header", { class: "cs-review__head" }, [
          avatarNode(review.user, "cs-avatar--sm"),
          el("div", { class: "cs-review__identity" }, [
            el("div", { class: "cs-review__name-row" }, [
              el("strong", { text: review.user.username }),
              review.isDemo || review.user.isDemo
                ? el("span", { class: "cs-demo-badge", text: "Demo" })
                : null,
              review.userRating
                ? el("span", { class: "cs-review__rating", text: "★ " + review.userRating + "/5" })
                : null
            ]),
            el("span", { class: "cs-time", text: timeAgo(review.createdAt) })
          ])
        ]),
        bodyNode,
        el("footer", { class: "cs-review__foot" }, [
          el("div", { class: "cs-review__actions" }, [likeBtn, commentsBtn]),
          ownerActions
        ]),
        comments.node
      ]);
    }

    // Re-load when auth state changes while viewing this movie page
    var listener = function () {
      if (document.body.contains(section)) load();
    };
    onAuthChange(listener);

    load();
    loadOmdb();
    loadProviders();
  }

  /* -------------------------------------------------------- profile view */

  function profileView(container) {
    ui.clear(container);

    if (!isLoggedIn()) {
      container.appendChild(
        el("div", { class: "wrap wrap--narrow stack", style: "padding-top:32px" }, [
          el("header", { class: "pagehead" }, [
            el("h1", { class: "t-display", text: "Your Profile" }),
            el("p", {
              class: "t-body",
              text: "Sign in to manage your username, profile picture, ratings, and synced watchlist."
            })
          ]),
          el("div", { class: "panel cs-empty" }, [
            el(
              "button",
              {
                class: "btn btn--primary",
                type: "button",
                onclick: function () {
                  openAuthModal("login");
                }
              },
              ["Sign in"]
            ),
            el(
              "button",
              {
                class: "btn btn--ghost",
                type: "button",
                style: "margin-left:12px",
                onclick: function () {
                  openAuthModal("register");
                }
              },
              ["Create Account"]
            )
          ])
        ])
      );
      return;
    }

    var usernameInput = el("input", {
      class: "input cs-input",
      type: "text",
      value: currentUser.username,
      required: true
    });
    var selectedAvatarData = currentUser.avatarUrl || "";
    var previewWrap = el("div", {}, [avatarNode(currentUser, "cs-avatar--lg")]);
    var fileInput = el("input", {
      class: "cs-file-input",
      type: "file",
      accept: "image/png,image/jpeg,image/webp,image/gif"
    });
    fileInput.addEventListener("change", function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;
      resizeImageFile(file)
        .then(function (dataUrl) {
          selectedAvatarData = dataUrl;
          ui.clear(previewWrap);
          previewWrap.appendChild(avatarNode({ username: currentUser.username, avatarUrl: dataUrl }, "cs-avatar--lg"));
        })
        .catch(function (err) {
          ui.toast(err.message || "Could not load image.");
        });
    });

    var removePhotoBtn = el(
      "button",
      {
        class: "cs-link-btn t-body-sm",
        type: "button",
        onclick: function () {
          selectedAvatarData = "";
          fileInput.value = "";
          ui.clear(previewWrap);
          previewWrap.appendChild(avatarNode({ username: currentUser.username, avatarUrl: "" }, "cs-avatar--lg"));
        }
      },
      ["Remove photo"]
    );

    var bioInput = el("textarea", {
      class: "cs-textarea",
      rows: "3",
      maxlength: "240",
      placeholder: "Tell the community what kind of films you love…"
    });
    bioInput.value = currentUser.bio || "";

    var errorBox = el("p", { class: "cs-form-error", role: "alert", hidden: true });
    var saveBtn = el("button", { class: "btn btn--primary", type: "submit" }, ["Save Profile"]);

    var form = el("form", { class: "panel cs-profile-form" }, [
      el("div", { class: "cs-profile-header" }, [
        previewWrap,
        el("div", {}, [
          el("h2", { class: "t-headline", text: currentUser.username }),
          el("p", { class: "t-body-sm muted", text: currentUser.email }),
          el("div", { class: "cs-inline-actions", style: "margin-top:8px" }, [
            el("label", { class: "btn btn--ghost btn--sm", style: "cursor:pointer" }, [
              "Choose Photo",
              fileInput
            ]),
            removePhotoBtn
          ])
        ])
      ]),
      errorBox,
      el("label", { class: "cs-field" }, [
        el("span", { class: "t-body-sm", text: "Username" }),
        usernameInput
      ]),
      el("label", { class: "cs-field" }, [
        el("span", { class: "t-body-sm", text: "Bio" }),
        bioInput
      ]),
      el("div", { class: "cs-profile-actions" }, [
        saveBtn,
        el(
          "button",
          {
            class: "btn btn--ghost",
            type: "button",
            onclick: function () {
              logout();
              global.CineScopeRouter.navigate("#/");
            }
          },
          ["Sign out"]
        )
      ])
    ]);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      errorBox.hidden = true;
      saveBtn.disabled = true;

      apiFetch("/api/auth/me", {
        method: "PATCH",
        body: {
          username: usernameInput.value.trim(),
          avatarUrl: selectedAvatarData,
          bio: bioInput.value.trim()
        }
      })
        .then(function (data) {
          currentUser = data.user;
          emitAuth();
          ui.toast("Profile updated");
          profileView(container);
        })
        .catch(function (err) {
          errorBox.textContent = err.message || "Could not update profile.";
          errorBox.hidden = false;
        })
        .finally(function () {
          saveBtn.disabled = false;
        });
    });

    var activityHost = el("div", { class: "panel stack", style: "gap:14px" }, [
      el("h2", { class: "t-headline", text: "Your Activity" }),
      el("p", { class: "t-body-sm muted", text: "Loading activity…" })
    ]);

    container.appendChild(
      el("div", { class: "wrap wrap--narrow stack", style: "padding-top:32px" }, [
        el("header", { class: "pagehead" }, [
          el("h1", { class: "t-display", text: "Your Profile" }),
          el("p", { class: "t-body", text: "Manage your Cineverse account." })
        ]),
        form,
        activityHost
      ])
    );

    apiFetch("/api/auth/activity")
      .then(function (data) {
        if (!document.body.contains(activityHost)) return;
        ui.clear(activityHost);

        var ratings = Array.isArray(data.ratings) ? data.ratings : [];
        var reviews = Array.isArray(data.reviews) ? data.reviews : [];
        var wlCount = Number(data.watchlistCount) || 0;

        activityHost.appendChild(el("h2", { class: "t-headline", text: "Your Activity" }));
        activityHost.appendChild(
          el("div", { class: "cs-activity-stats" }, [
            el("a", { class: "cs-stat-tile", href: "#/my-list" }, [
              el("span", { class: "cs-stat-tile__value", text: String(wlCount) }),
              el("span", { class: "t-body-sm muted", text: "Watchlist" })
            ]),
            el("div", { class: "cs-stat-tile" }, [
              el("span", { class: "cs-stat-tile__value", text: String(ratings.length) }),
              el("span", { class: "t-body-sm muted", text: "Ratings" })
            ]),
            el("div", { class: "cs-stat-tile" }, [
              el("span", { class: "cs-stat-tile__value", text: String(reviews.length) }),
              el("span", { class: "t-body-sm muted", text: "Reviews" })
            ])
          ])
        );

        if (ratings.length) {
          var ratList = el("div", { class: "cs-activity-list" });
          ratings.slice(0, 12).forEach(function (rat) {
            var titleNode = el("span", { class: "t-body-sm", text: "Movie #" + rat.movieId });
            var row = el("a", { class: "cs-activity-item", href: "#/movie/" + rat.movieId }, [
              titleNode,
              el("span", { class: "cs-review__rating", text: "★ " + rat.score + "/5" })
            ]);
            ratList.appendChild(row);
            if (global.CineScopeApi && typeof global.CineScopeApi.movie === "function") {
              global.CineScopeApi.movie(rat.movieId)
                .then(function (m) {
                  if (m && m.title) {
                    titleNode.textContent = m.title + (m.year ? " (" + m.year + ")" : "");
                  }
                })
                .catch(function () {});
            }
          });
          activityHost.appendChild(el("h3", { class: "t-title", text: "Your Ratings" }));
          activityHost.appendChild(ratList);
        }

        if (reviews.length) {
          var revList = el("div", { class: "cs-activity-list" });
          reviews.slice(0, 6).forEach(function (rev) {
            revList.appendChild(
              el("a", { class: "cs-activity-item", href: "#/movie/" + rev.movieId }, [
                el("span", { class: "t-body-sm", text: rev.body.length > 110 ? rev.body.slice(0, 110) + "…" : rev.body }),
                el("span", { class: "t-body-sm muted", text: "♥ " + rev.likeCount })
              ])
            );
          });
          activityHost.appendChild(el("h3", { class: "t-title", text: "Recent Reviews" }));
          activityHost.appendChild(revList);
        } else {
          activityHost.appendChild(
            el("p", { class: "t-body-sm muted", text: "No reviews yet. Visit any movie page to share your thoughts." })
          );
        }
      })
      .catch(function () {
        if (!document.body.contains(activityHost)) return;
        ui.clear(activityHost);
        activityHost.appendChild(el("p", { class: "t-body-sm muted", text: "Could not load activity right now." }));
      });
  }

  /* --------------------------------------------------------------- init */

  function init() {
    var closeBtn = document.getElementById("auth-close");
    var modal = document.getElementById("auth-modal");
    if (closeBtn) closeBtn.addEventListener("click", closeAuthModal);
    if (modal) {
      modal.addEventListener("click", function (event) {
        if (event.target === modal) closeAuthModal();
      });
    }

    renderAuthNav();

    // Sync local watchlist additions/removals to MongoDB when signed in
    store.on("watchlist:change", function (change) {
      if (change && change.fromServer) return;
      if (!isLoggedIn()) return;
      if (change.saved) {
        var entry = store.getWatchlist().find(function (item) {
          return item.id === change.id;
        });
        if (entry) pushWatchlistAdd(entry);
      } else {
        pushWatchlistRemove(change.id);
      }
    });

    if (getToken()) {
      apiFetch("/api/auth/me")
        .then(function (data) {
          currentUser = data.user;
          emitAuth();
          syncWatchlistFromServer(true);
        })
        .catch(function () {
          setToken("");
          currentUser = null;
          renderAuthNav();
        });
    }
  }

  global.CineScopeCommunity = {
    init: init,
    getUser: getUser,
    isLoggedIn: isLoggedIn,
    openAuthModal: openAuthModal,
    closeAuthModal: closeAuthModal,
    logout: logout,
    onAuthChange: onAuthChange,
    mountCommunitySection: mountCommunitySection,
    profileView: profileView
  };
})(window);
