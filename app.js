/* Rotation Board UI — vanilla JS, no build step. */
(function () {
  "use strict";

  var STORAGE_KEY = "vball-rotation-board-v1";
  var state;
  var editingPlayerId = null;
  var rosterError = "";
  var svgSeq = 0;
  var navOpen = false;
  var navQuery = window.matchMedia("(min-width: 901px)");
  // Ad-hoc substitutions live only in this session. They override the active
  // lineup on the board but never touch the saved assignments.
  var substitutions = {};
  var subSlot = null;
  var sheetReturnFocus = null;
  var saveReturnFocus = null;

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[ch];
    });
  }

  function truncate(value, max) {
    var text = String(value == null ? "" : value);
    if (text.length <= max) {
      return text;
    }
    return text.slice(0, Math.max(0, max - 1)).trim() + "…";
  }

  function formatNumber(number) {
    return number ? String(number) : "—";
  }

  function roleBase(role) {
    return String(role || "").split(" ")[0];
  }

  function roleColor(role) {
    var meta = VB.ROLE_META[roleBase(role)] || VB.ROLE_META.L;
    return meta.color;
  }

  function roleName(role) {
    var meta = VB.ROLE_META[roleBase(role)] || VB.ROLE_META.L;
    return meta.name;
  }

  function sortPlayers(a, b) {
    var na = parseInt(a.number, 10);
    var nb = parseInt(b.number, 10);
    if (!isNaN(na) && !isNaN(nb) && na !== nb) {
      return na - nb;
    }
    if (isNaN(na) !== isNaN(nb)) {
      return isNaN(na) ? 1 : -1;
    }
    return a.name.localeCompare(b.name);
  }

  function lineupGroup() {
    return VB.getLineups(state, state.offense);
  }

  function activeLineup() {
    return VB.getActiveLineup(state);
  }

  function currentLineup() {
    var lineup = activeLineup();
    return lineup ? lineup.assignments : {};
  }

  function hasSubstitutions() {
    return Object.keys(substitutions).length > 0;
  }

  function clearSubstitutions() {
    substitutions = {};
  }

  function entitySlot(entity) {
    return entity.isLibero ? "L" : entity.role;
  }

  function markSubstitutions(court) {
    if (!hasSubstitutions()) {
      return court;
    }
    court.entities.forEach(function (entity) {
      if (substitutions[entitySlot(entity)]) {
        entity.isSubstitute = true;
      }
    });
    return court;
  }

  function displayCourt(rotation) {
    return markSubstitutions(
      VB.getCourtState(
        state,
        rotation,
        hasSubstitutions() ? substitutions : null
      )
    );
  }

  function benchPlayers() {
    var lineup = currentLineup();
    var used = {};
    Object.keys(lineup).forEach(function (slot) {
      used[lineup[slot]] = true;
    });
    return state.players
      .slice()
      .sort(sortPlayers)
      .filter(function (player) {
        return !used[player.id];
      });
  }

  function syncSheetClass() {
    var sub = $("#subSheet");
    var save = $("#subSaveSheet");
    var open = Boolean((sub && !sub.hidden) || (save && !save.hidden));
    document.body.classList.toggle("sheet-open", open);
  }

  function renderSubBanner() {
    var container = $("#subBanner");
    if (!container) {
      return;
    }
    if (!hasSubstitutions()) {
      container.hidden = true;
      container.innerHTML = "";
      return;
    }

    var order = VB.OFFENSE_META[state.offense].slots;
    var slots = Object.keys(substitutions).sort(function (a, b) {
      var ai = order.indexOf(a);
      var bi = order.indexOf(b);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });
    var chips = slots
      .map(function (slot) {
        var player = playerById(substitutions[slot]);
        return (
          '<span class="sub-chip" style="--role-color:' +
          roleColor(slot) +
          '">' +
          '<span class="sub-chip-role">' +
          esc(slot) +
          "</span>" +
          '<span class="sub-chip-name">' +
          (player
            ? "#" + esc(player.number) + " " + esc(player.name)
            : "Unassigned") +
          "</span>" +
          '<button class="sub-chip-undo" type="button" data-action="undo-sub" data-slot="' +
          esc(slot) +
          '" aria-label="Undo ' +
          esc(roleName(slot)) +
          ' substitution" title="Undo this substitution">×</button>' +
          "</span>"
        );
      })
      .join("");

    container.hidden = false;
    container.innerHTML =
      '<div class="sub-banner-main">' +
      '<div class="sub-banner-copy">' +
      "<strong>Ad-hoc substitutions</strong>" +
      "<span>" +
      slots.length +
      " temporary change" +
      (slots.length === 1 ? "" : "s") +
      " · saved lineup unchanged</span>" +
      "</div>" +
      '<div class="sub-banner-changes">' +
      chips +
      "</div>" +
      "</div>" +
      '<div class="sub-banner-actions">' +
      '<button class="btn btn-dark btn-small" type="button" data-action="open-save-subs">Save as lineup…</button>' +
      '<button class="btn btn-quiet btn-small" type="button" data-action="discard-subs">Discard</button>' +
      "</div>";
  }

  function renderSubSheet() {
    var sheet = $("#subSheet");
    var body = $("#subSheetBody");
    var title = $("#subSheetTitle");
    if (!sheet || !body) {
      return;
    }
    if (!subSlot) {
      sheet.hidden = true;
      syncSheetClass();
      return;
    }

    var slot = subSlot;
    var lineup = currentLineup();
    var starterId = lineup[slot] || "";
    var replacementId = substitutions[slot] || "";
    var shownId = replacementId || starterId;
    var shown = playerById(shownId);
    var starter = playerById(starterId);
    var bench = benchPlayers();
    var status = replacementId
      ? "Temporary substitute · saved starter is " +
        (starter ? "#" + starter.number + " " + starter.name : "unassigned")
      : starterId
        ? "From the saved lineup"
        : "Unassigned in the saved lineup";

    if (title) {
      title.textContent = "Substitute " + slot + " · " + roleName(slot);
    }

    var restore = replacementId
      ? '<button class="btn btn-quiet sub-restore" type="button" data-action="restore-sub" data-slot="' +
        esc(slot) +
        '">' +
        (starter
          ? "Restore #" + esc(starter.number) + " " + esc(starter.name)
          : "Clear this slot") +
        "</button>"
      : "";

    body.innerHTML =
      '<div class="sub-current" style="--role-color:' +
      roleColor(slot) +
      '">' +
      '<span class="jersey">' +
      esc(shown ? formatNumber(shown.number) : "—") +
      "</span>" +
      '<div class="sub-current-copy">' +
      "<strong>" +
      esc(shown ? shown.name : "Unassigned") +
      "</strong>" +
      "<span>" +
      esc(status) +
      "</span>" +
      "</div>" +
      "</div>" +
      '<p class="sheet-note">Choose a bench player. This changes the board only — the saved lineup stays the same.</p>' +
      '<div class="sub-bench-head"><span>Bench</span><span class="count">' +
      bench.length +
      "</span></div>" +
      (bench.length
        ? '<div class="sub-bench-list">' +
          bench
            .map(function (player) {
              return (
                '<button class="sub-player" type="button" data-action="apply-sub" data-player="' +
                esc(player.id) +
                '">' +
                '<span class="jersey" style="--role-color:#334155">' +
                esc(formatNumber(player.number)) +
                "</span>" +
                '<span class="sub-player-copy"><strong>' +
                esc(player.name) +
                "</strong><span>Bench</span></span>" +
                '<span class="sub-player-go" aria-hidden="true">→</span>' +
                "</button>"
              );
            })
            .join("") +
          "</div>"
        : '<p class="sub-empty">No bench players available. Everyone else is already in this lineup.</p>') +
      restore;

    sheet.hidden = false;
    syncSheetClass();
  }

  function openSub(slot, trigger) {
    if (!slot) {
      return;
    }
    subSlot = slot;
    sheetReturnFocus = trigger || document.activeElement;
    renderSubSheet();
    var sheet = $("#subSheet");
    if (!sheet || sheet.hidden) {
      return;
    }
    var panel = sheet.querySelector(".sheet-panel");
    if (panel) {
      panel.focus();
    }
  }

  function closeSub() {
    subSlot = null;
    var sheet = $("#subSheet");
    if (sheet) {
      sheet.hidden = true;
    }
    syncSheetClass();
    if (sheetReturnFocus && sheetReturnFocus.isConnected) {
      sheetReturnFocus.focus();
    }
    sheetReturnFocus = null;
  }

  function applySub(playerId) {
    if (!subSlot) {
      return;
    }
    var slot = subSlot;
    var player = playerById(playerId);
    if (!player) {
      return;
    }
    var lineup = currentLineup();
    if (lineup[slot] === playerId) {
      delete substitutions[slot];
    } else {
      Object.keys(substitutions).forEach(function (other) {
        if (other !== slot && substitutions[other] === playerId) {
          delete substitutions[other];
        }
      });
      substitutions[slot] = playerId;
    }
    closeSub();
    renderStage();
    animateStage();
    showToast(
      "Temporary sub: " + slot + " → #" + player.number + " " + player.name + "."
    );
  }

  function undoSub(slot) {
    if (!slot || !substitutions[slot]) {
      return;
    }
    delete substitutions[slot];
    renderStage();
    animateStage();
    showToast("Substitution removed.");
  }

  function discardSubstitutions() {
    if (!hasSubstitutions()) {
      return;
    }
    substitutions = {};
    closeSaveSubs();
    closeSub();
    renderStage();
    animateStage();
    showToast("Ad-hoc substitutions discarded.");
  }

  function mergedAssignments(base) {
    var merged = {};
    Object.keys(base || {}).forEach(function (slot) {
      merged[slot] = base[slot];
    });
    Object.keys(substitutions).forEach(function (slot) {
      var incoming = substitutions[slot];
      if (!incoming) {
        delete merged[slot];
        return;
      }
      var outgoing = merged[slot];
      var existingSlot = null;
      Object.keys(merged).forEach(function (other) {
        if (other !== slot && merged[other] === incoming) {
          existingSlot = other;
        }
      });
      merged[slot] = incoming;
      if (existingSlot) {
        // The incoming player already held another slot in the target lineup.
        // Swap the two players instead of creating a duplicate assignment.
        if (outgoing && outgoing !== incoming) {
          merged[existingSlot] = outgoing;
        } else {
          delete merged[existingSlot];
        }
      }
    });
    return merged;
  }

  function renderSaveSubs() {
    var body = $("#subSaveBody");
    if (!body) {
      return;
    }
    var group = lineupGroup();
    var active = activeLineup();
    var options = group
      .map(function (lineup) {
        return (
          '<option value="' +
          esc(lineup.id) +
          '"' +
          (active && active.id === lineup.id ? " selected" : "") +
          ">" +
          esc(lineup.name) +
          "</option>"
        );
      })
      .join("");

    body.innerHTML =
      '<p class="sheet-note">Keep these temporary changes by updating a saved lineup or creating a new one.</p>' +
      '<div class="save-block">' +
      '<label class="field-label" for="subSaveLineup">Update an existing lineup</label>' +
      '<div class="save-row">' +
      '<select id="subSaveLineup">' +
      options +
      "</select>" +
      '<button class="btn btn-dark" type="button" data-action="save-subs-existing">Save</button>' +
      "</div>" +
      '<p class="hint">Overwrites that lineup’s assignments with the current board.</p>' +
      "</div>" +
      '<div class="save-divider"><span>or</span></div>' +
      '<div class="save-block">' +
      '<label class="field-label" for="subSaveName">Save as a new lineup</label>' +
      '<div class="save-row">' +
      '<input id="subSaveName" type="text" maxlength="32" placeholder="' +
      esc(nextNewLineupName()) +
      '" autocomplete="off" />' +
      '<button class="btn btn-dark" type="button" data-action="save-subs-new">Create</button>' +
      "</div>" +
      "</div>" +
      '<p class="sheet-error" id="subSaveError" role="alert"></p>' +
      '<button class="btn btn-quiet" type="button" data-action="discard-subs">Discard substitutions</button>';
  }

  function openSaveSubs(trigger) {
    if (!hasSubstitutions()) {
      return;
    }
    saveReturnFocus = trigger || document.activeElement;
    renderSaveSubs();
    var sheet = $("#subSaveSheet");
    if (!sheet) {
      return;
    }
    sheet.hidden = false;
    syncSheetClass();
    var panel = sheet.querySelector(".sheet-panel");
    if (panel) {
      panel.focus();
    }
  }

  function closeSaveSubs() {
    var sheet = $("#subSaveSheet");
    if (sheet) {
      sheet.hidden = true;
    }
    syncSheetClass();
    if (saveReturnFocus && saveReturnFocus.isConnected) {
      saveReturnFocus.focus();
    }
    saveReturnFocus = null;
  }

  function acceptSubstitutions(lineup, message) {
    substitutions = {};
    state.activeLineupIds[state.offense] = lineup.id;
    save();
    closeSaveSubs();
    renderAll();
    animateStage();
    showToast(message);
  }

  function saveSubsExisting() {
    var select = $("#subSaveLineup");
    if (!select) {
      return;
    }
    var group = lineupGroup();
    var target = null;
    group.forEach(function (lineup) {
      if (lineup.id === select.value) {
        target = lineup;
      }
    });
    if (!target) {
      return;
    }
    target.assignments = mergedAssignments(target.assignments);
    acceptSubstitutions(target, 'Saved substitutions to "' + target.name + '".');
  }

  function saveSubsNew() {
    var input = $("#subSaveName");
    var error = $("#subSaveError");
    if (!input) {
      return;
    }
    var name = String(input.value || "").trim().slice(0, 32);
    if (!name) {
      if (error) {
        error.textContent = "Enter a name for the new lineup.";
      }
      input.focus();
      return;
    }
    if (lineupNameTaken(name)) {
      if (error) {
        error.textContent =
          'A lineup named "' + name + '" already exists for this offense.';
      }
      input.focus();
      return;
    }
    var lineup = {
      id: makeId(),
      name: name,
      assignments: mergedAssignments(currentLineup()),
    };
    lineupGroup().push(lineup);
    acceptSubstitutions(
      lineup,
      'Created "' + name + '" with the substitutions.'
    );
  }

  function slotForPlayer(playerId) {
    var lineup = currentLineup();
    var slots = VB.OFFENSE_META[state.offense].slots;
    for (var i = 0; i < slots.length; i += 1) {
      if (lineup[slots[i]] === playerId) {
        return slots[i];
      }
    }
    return null;
  }

  function playerById(id) {
    if (!id) {
      return null;
    }
    for (var i = 0; i < state.players.length; i += 1) {
      if (state.players[i].id === id) {
        return state.players[i];
      }
    }
    return null;
  }

  function makeId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "p-" + Date.now() + "-" + Math.random().toString(36).slice(2, 9);
  }

  function save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      // Private browsing or storage disabled: the app still works for this session.
    }
  }

  // The all-rotations grid needs a tablet-sized canvas to stay readable. Small
  // phones open on the single board; tablets and larger screens can show all
  // six at once.
  function defaultViewForScreen() {
    var wide = window.matchMedia("(min-width: 768px)").matches;
    var tall = window.matchMedia("(min-height: 700px)").matches;
    return wide && tall ? "grid" : "board";
  }

  function loadInitialState() {
    var loaded = null;
    var savedView = null;
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        loaded = VB.validateState(parsed);
        if (parsed && (parsed.view === "board" || parsed.view === "grid")) {
          savedView = parsed.view;
        }
      }
    } catch (error) {
      loaded = null;
      savedView = null;
    }

    var initial = loaded || VB.createDefaultState();
    var params = new URLSearchParams(window.location.search);

    if (params.get("demo") === "1") {
      initial = VB.createDemoState();
    }
    if (params.get("offense") === "5-1" || params.get("offense") === "6-2") {
      initial.offense = params.get("offense");
    }
    if (params.get("rotation")) {
      var rotation = Number(params.get("rotation"));
      if (rotation >= 1 && rotation <= 6) {
        initial.rotation = rotation;
      }
    }
    var phaseParam = params.get("phase");
    if (
      phaseParam === "home" ||
      phaseParam === "receive" ||
      phaseParam === "service" ||
      phaseParam === "serve" ||
      phaseParam === "defense"
    ) {
      initial.phase = VB.normalizePhase(phaseParam);
    }
    var optionParam = params.get("option") || params.get("receiveOption");
    if (optionParam === "1" || optionParam === "2") {
      initial.receiveOption = Number(optionParam);
    }
    var viewParam = params.get("view");
    if (viewParam === "board" || viewParam === "grid") {
      initial.view = viewParam;
    } else if (!savedView) {
      initial.view = defaultViewForScreen();
    }
    if (params.get("overlap") === "0" || params.get("moves") === "0") {
      initial.showOverlap = false;
    }

    return initial;
  }

  function animateStage() {
    var body = $("#stageBody");
    if (!body) {
      return;
    }
    body.classList.remove("stage-enter");
    void body.offsetWidth;
    body.classList.add("stage-enter");
  }

  function applyNav(open) {
    navOpen = Boolean(open);
    document.body.classList.toggle("nav-open", navOpen);
    var toggle = $("[data-action='toggle-nav']");
    if (toggle) {
      toggle.setAttribute("aria-expanded", navOpen ? "true" : "false");
      toggle.setAttribute(
        "aria-label",
        navOpen ? "Hide team setup and roster" : "Show team setup and roster"
      );
    }
  }

  function toggleNav() {
    applyNav(!navOpen);
  }

  function closeNav() {
    if (!navOpen) {
      return;
    }
    applyNav(false);
    var toggle = $("[data-action='toggle-nav']");
    if (toggle) {
      toggle.focus();
    }
  }

  function showToast(message) {
    var toast = $("#toast");
    if (!toast) {
      return;
    }
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(function () {
      toast.classList.remove("is-visible");
    }, 2400);
  }

  function showRosterError(message) {
    rosterError = message || "";
    var box = $("#rosterError");
    if (box) {
      box.textContent = rosterError;
      box.classList.toggle("is-visible", Boolean(rosterError));
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering: setup
  // ---------------------------------------------------------------------------

  function renderAll() {
    renderTeam();
    renderTopbar();
    renderRoster();
    renderLineup();
    renderStage();
    renderPrintHeader();
    document.body.dataset.view = state.view;
    document.body.dataset.phase = state.phase;
  }

  function renderTeam() {
    var teamInput = $("#teamName");
    if (teamInput && document.activeElement !== teamInput) {
      teamInput.value = state.teamName;
    }

    $$("[data-action='set-offense']").forEach(function (button) {
      var active = button.dataset.offense === state.offense;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });

    var hint = $("#offenseHint");
    if (hint) {
      hint.textContent = VB.OFFENSE_META[state.offense].description;
    }
  }

  function renderTopbar() {
    var display = $("#teamDisplay");
    if (display) {
      display.textContent = state.teamName || "My team";
    }
  }

  function renderRoster() {
    var list = $("#rosterList");
    var count = $("#rosterCount");
    var footer = $("#rosterFooter");
    if (!list) {
      return;
    }

    count.textContent = String(state.players.length);
    if (footer) {
      footer.style.display = state.players.length ? "none" : "flex";
    }

    if (editingPlayerId && !playerById(editingPlayerId)) {
      editingPlayerId = null;
    }

    if (!state.players.length) {
      list.innerHTML =
        '<li class="empty-roster">No players yet. Add a name and number above, or load an example team.</li>';
      return;
    }

    list.innerHTML = state.players
      .map(function (player) {
        if (editingPlayerId === player.id) {
          return (
            '<li class="player-row is-editing">' +
            '<form class="edit-form" data-action="save-player" data-id="' +
            esc(player.id) +
            '">' +
            '<input name="name" type="text" maxlength="24" value="' +
            esc(player.name) +
            '" aria-label="Player name" required />' +
            '<input name="number" type="text" maxlength="3" inputmode="numeric" value="' +
            esc(player.number) +
            '" aria-label="Jersey number" required />' +
            '<button class="btn btn-dark btn-small" type="submit">Save</button>' +
            '<button class="btn btn-quiet btn-small" type="button" data-action="cancel-edit">Cancel</button>' +
            "</form>" +
            "</li>"
          );
        }

        var slot = slotForPlayer(player.id);
        var color = slot ? roleColor(slot) : "#334155";
        return (
          '<li class="player-row">' +
          '<span class="jersey" style="--role-color:' +
          color +
          '">' +
          esc(formatNumber(player.number)) +
          "</span>" +
          '<div class="player-copy">' +
          '<span class="player-name">' +
          esc(player.name) +
          "</span>" +
          '<span class="player-role ' +
          (slot ? "" : "is-bench") +
          '" style="--role-color:' +
          color +
          '">' +
          esc(slot || "Bench") +
          "</span>" +
          "</div>" +
          '<div class="row-actions">' +
          '<button class="icon-btn" type="button" data-action="edit-player" data-id="' +
          esc(player.id) +
          '" aria-label="Edit ' +
          esc(player.name) +
          '" title="Edit player">' +
          '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m4.5 13.8-.8 2.5 2.5-.8 8.2-8.2-1.7-1.7-8.2 8.2Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="m12 6.3 1.7 1.7" stroke="currentColor" stroke-width="1.4"/></svg>' +
          "</button>" +
          '<button class="icon-btn danger" type="button" data-action="delete-player" data-id="' +
          esc(player.id) +
          '" aria-label="Delete ' +
          esc(player.name) +
          '" title="Delete player">' +
          '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4.5 6h11M8 6V4.3h4V6m-6 0 .6 9.2h6.8L14 6M8.5 8.5v4.2M11.5 8.5v4.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
          "</button>" +
          "</div>" +
          "</li>"
        );
      })
      .join("");

    if (editingPlayerId) {
      window.requestAnimationFrame(function () {
        var input = list.querySelector(".edit-form input[name='name']");
        if (input) {
          input.focus();
          input.select();
        }
      });
    }
  }

  function renderLineup() {
    var list = $("#lineupList");
    var filled = $("#lineupFilled");
    var hint = $("#lineupHint");
    if (!list) {
      return;
    }

    var group = lineupGroup();
    var active = activeLineup();
    var selector = $("#lineupSelect");
    if (selector && active) {
      selector.innerHTML = group
        .map(function (savedLineup) {
          return (
            '<option value="' +
            esc(savedLineup.id) +
            '">' +
            esc(savedLineup.name) +
            "</option>"
          );
        })
        .join("");
      selector.value = active.id;
    }

    var deleteButton = $("[data-action='delete-lineup']");
    if (deleteButton) {
      var locked = group.length <= 1;
      deleteButton.disabled = locked;
      deleteButton.setAttribute("aria-disabled", locked ? "true" : "false");
      deleteButton.title = locked
        ? "Each offense needs at least one lineup"
        : "Delete this lineup";
    }

    var slots = VB.OFFENSE_META[state.offense].slots;
    var lineup = currentLineup();
    var count = VB.countFilled(state);

    filled.textContent = count + "/" + slots.length;
    var missing = slots.length - count;
    var warning = "";
    if (state.players.length < slots.length) {
      warning =
        '<span class="lineup-warning">Add at least ' +
        slots.length +
        " players to fill the lineup.</span>";
    } else if (missing > 0) {
      warning =
        '<span class="lineup-warning">' +
        missing +
        " role" +
        (missing === 1 ? "" : "s") +
        " still unassigned.</span>";
    }
    hint.innerHTML = esc(VB.OFFENSE_META[state.offense].lineupNote) + warning;

    var used = {};
    slots.forEach(function (slot) {
      if (lineup[slot]) {
        used[lineup[slot]] = true;
      }
    });

    list.innerHTML = slots
      .map(function (slot) {
        var currentId = lineup[slot] || "";
        var usedByOthers = {};
        slots.forEach(function (other) {
          if (other !== slot && lineup[other]) {
            usedByOthers[lineup[other]] = true;
          }
        });

        var options = state.players
          .slice()
          .sort(sortPlayers)
          .filter(function (player) {
            return !usedByOthers[player.id] || player.id === currentId;
          })
          .map(function (player) {
            return (
              '<option value="' +
              esc(player.id) +
              '"' +
              (player.id === currentId ? " selected" : "") +
              ">" +
              esc("#" + player.number + " " + player.name) +
              "</option>"
            );
          })
          .join("");

        if (!options) {
          options =
            '<option value="">' +
            (state.players.length ? "No players available" : "Add players first") +
            "</option>";
        }

        return (
          '<div class="slot-row">' +
          '<span class="slot-role" style="--role-color:' +
          roleColor(slot) +
          '">' +
          esc(slot) +
          "</span>" +
          '<label class="select-wrap">' +
          '<span class="sr-only">' +
          esc(roleName(slot)) +
          "</span>" +
          '<select data-action="assign" data-slot="' +
          esc(slot) +
          '" id="slot-' +
          esc(slot) +
          '"' +
          (state.players.length ? "" : " disabled") +
          ">" +
          '<option value="">' +
          (state.players.length ? "— Select player —" : "Add players first") +
          "</option>" +
          options +
          "</select>" +
          "</label>" +
          "</div>"
        );
      })
      .join("");
  }

  // ---------------------------------------------------------------------------
  // Rendering: stage
  // ---------------------------------------------------------------------------

  function renderStage() {
    var court = displayCourt(state.rotation);
    var title = $("#stageTitle");
    var subtitle = $("#stageSubtitle");
    var eyebrow = $("#stageEyebrow");

    var isGrid = state.view === "grid";
    if (title) {
      title.textContent = isGrid ? "All rotations" : court.title;
    }
    if (subtitle) {
      subtitle.textContent = isGrid
        ? VB.PHASE_META[state.phase].label +
          " · " +
          state.offense +
          " offense" +
          (state.phase === "receive"
            ? " · Option " + (state.receiveOption === 2 ? 2 : 1)
            : "")
        : court.subtitle;
    }
    if (eyebrow) {
      eyebrow.textContent = state.offense + " offense";
    }

    document.body.dataset.view = state.view;
    document.body.dataset.phase = state.phase;

    $$("[data-action='set-view']").forEach(function (button) {
      var active = button.dataset.view === state.view;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });

    var picker = $("#rotationPicker");
    if (picker) {
      picker.innerHTML = [1, 2, 3, 4, 5, 6]
        .map(function (rotation) {
          var slots = VB.ROTATIONS[state.offense][rotation];
          var setter = VB.getSetterInfo(state.offense, slots);
          var active = rotation === state.rotation;
          return (
            '<button class="rotation-btn ' +
            (active ? "is-active" : "") +
            '" type="button" data-action="set-rotation" data-rotation="' +
            rotation +
            '" aria-pressed="' +
            (active ? "true" : "false") +
            '" title="Rotation ' +
            rotation +
            " · " +
            setter.primaryRole +
            " in zone " +
            setter.zone +
            '">' +
            '<span class="rot-num">' +
            rotation +
            "</span>" +
            '<span class="rot-sub">' +
            setter.primaryRole +
            "@" +
            setter.zone +
            "</span>" +
            "</button>"
          );
        })
        .join("");
    }

    var tabs = $("#phaseTabs");
    if (tabs) {
      tabs.innerHTML = VB.PHASES.map(function (phase) {
        var meta = VB.PHASE_META[phase];
        var active = phase === state.phase;
        return (
          '<button class="' +
          (active ? "is-active" : "") +
          '" type="button" data-action="set-phase" data-phase="' +
          phase +
          '" aria-pressed="' +
          (active ? "true" : "false") +
          '" title="' +
          esc(meta.description) +
          '">' +
          esc(meta.label) +
          "</button>"
        );
      }).join("");
    }

    var optionToggle = $("#receiveOptionToggle");
    if (optionToggle) {
      var activeOption = state.receiveOption === 2 ? 2 : 1;
      optionToggle.innerHTML = [1, 2]
        .map(function (option) {
          var active = option === activeOption;
          return (
            '<button class="' +
            (active ? "is-active" : "") +
            '" type="button" data-action="set-receive-option" data-option="' +
            option +
            '" aria-pressed="' +
            (active ? "true" : "false") +
            '" title="Option ' +
            option +
            ' serve-receive formation">Option ' +
            option +
            "</button>"
          );
        })
        .join("");
    }

    var body = $("#stageBody");
    if (body) {
      body.innerHTML =
        state.view === "grid" ? renderGrid(court) : renderBoard(court);
    }

    var footer = $("#stageFooter");
    if (footer) {
      footer.innerHTML =
        state.view === "grid" ? renderGridFooter() : renderBoardFooter(court);
    }

    renderSubBanner();
    renderPrintHeader();
  }

  function renderBoard(court) {
    var primary = VB.getPrimaryAction(state.rotation, state.phase);
    var phaseMeta = VB.PHASE_META[state.phase];
    var overlapLabel =
      "Dotted lines show side-to-side overlap rules; solid lines show front-to-back rules.";
    var overlapToggle =
      state.phase === "service"
        ? ""
        : '<label class="switch" title="' +
          esc(overlapLabel) +
          '">' +
          '<input type="checkbox" data-action="toggle-overlap"' +
          (state.showOverlap ? " checked" : "") +
          " />" +
          "<span>Overlap lines</span>" +
          "</label>";

    return (
      '<div class="board">' +
      '<div class="court-card">' +
      '<div class="court-toolbar">' +
      '<span class="phase-badge phase-' +
      state.phase +
      '">' +
      esc(phaseMeta.label) +
      "</span>" +
      '<span class="court-toolbar-note">' +
      esc(phaseMeta.description) +
      "</span>" +
      overlapToggle +
      "</div>" +
      renderCourtSVG(court, false) +
      "</div>" +
      '<button class="primary-action" type="button" data-action="advance" aria-label="' +
      esc(primary.label) +
      '">' +
      '<span class="primary-copy">' +
      '<span class="primary-kicker">' +
      (state.phase === "home" ? "Next" : "Next step") +
      "</span>" +
      '<span class="primary-label">' +
      esc(primary.label) +
      "</span>" +
      '<span class="primary-sub">' +
      esc(primary.sub) +
      "</span>" +
      "</span>" +
      '<span class="primary-side">' +
      '<span class="primary-arrow" aria-hidden="true">→</span>' +
      "<kbd>Space</kbd>" +
      "</span>" +
      "</button>" +
      '<p class="keyboard-hint">Keyboard: ←/→ rotation · 1–6 jump · H home · R receive · S service · G views · O receive option · M overlap lines</p>' +
      "</div>"
    );
  }

  function renderGrid() {
    var cards = [1, 2, 3, 4, 5, 6]
      .map(function (rotation) {
        var court = displayCourt(rotation);
        var active = rotation === state.rotation;
        var miniInfo;
        if (state.phase === "service") {
          var server = court.entities.filter(function (entity) {
            return entity.isServer;
          })[0];
          miniInfo =
            (server ? server.displayRole : "Zone 1") + " serving";
        } else if (state.phase === "home") {
          miniInfo =
            court.setter.primaryRole +
            " at zone " +
            court.setter.zone +
            (state.offense === "6-2"
              ? " · " + court.setter.frontRole + " front"
              : "");
        } else {
          miniInfo =
            court.setter.primaryRole +
            " setting" +
            (state.offense === "6-2"
              ? " · " + court.setter.frontRole + " front"
              : "");
        }
        return (
          '<button class="mini-court ' +
          (active ? "is-current" : "") +
          '" type="button" data-action="open-rotation" data-rotation="' +
          rotation +
          '" aria-label="Open rotation ' +
          rotation +
          " " +
          esc(VB.PHASE_META[state.phase].label) +
          '">' +
          '<div class="mini-head">' +
          '<span class="mini-title">Rotation ' +
          rotation +
          "</span>" +
          '<span class="mini-badge">' +
          court.setter.primaryRole +
          "@" +
          court.setter.zone +
          "</span>" +
          "</div>" +
          renderCourtSVG(court, true) +
          '<div class="mini-foot">' +
          '<span class="mini-phase phase-' +
          state.phase +
          '">' +
          esc(VB.PHASE_META[state.phase].short) +
          "</span>" +
          "<span>" +
          esc(miniInfo) +
          "</span>" +
          "</div>" +
          "</button>"
        );
      })
      .join("");

    return (
      '<div class="rotation-grid">' +
      cards +
      "</div>" +
      '<div class="grid-actions">' +
      "<p>Click any chart to open it on the board. Switch phases above to compare all six rotations.</p>" +
      '<button class="btn btn-dark" type="button" data-action="print">' +
      '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5.5 7V3.8h9V7M5.5 14.5H4a1.5 1.5 0 0 1-1.5-1.5v-4A1.5 1.5 0 0 1 4 7.5h12A1.5 1.5 0 0 1 17.5 9v4a1.5 1.5 0 0 1-1.5 1.5h-1.5M5.5 11.5h9v4.7h-9z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      "Print all six" +
      "</button>" +
      "</div>"
    );
  }

  function renderBoardFooter(court) {
    var chips = court.entities
      .slice()
      .sort(function (a, b) {
        return a.zone - b.zone;
      })
      .map(function (entity) {
        var player = entity.player;
        var colorRole = entity.isLibero ? entity.displayRole : entity.role;
        var color = roleColor(colorRole);
        var slot = entitySlot(entity);
        var substituted = Boolean(substitutions[slot]);
        var title =
          "Substitute " +
          slot +
          " — " +
          roleName(colorRole) +
          (player ? " · " + player.name + " #" + player.number : " · unassigned");
        if (entity.isLibero) {
          title += " · in for " + entity.subFor;
        }
        return (
          '<button class="player-chip' +
          (substituted ? " is-sub" : "") +
          '" type="button" data-action="substitute" data-slot="' +
          esc(slot) +
          '" style="--role-color:' +
          color +
          '" title="' +
          esc(title) +
          '">' +
          '<span class="chip-dot"></span>' +
          '<span class="chip-role">' +
          esc(entity.displayRole) +
          "</span>" +
          '<span class="chip-name">' +
          esc(player ? player.name : "Unassigned") +
          "</span>" +
          (player
            ? '<span class="chip-num">#' + esc(player.number) + "</span>"
            : "") +
          (entity.isLibero
            ? '<span class="chip-sub">for ' + esc(entity.subFor) + "</span>"
            : "") +
          (substituted ? '<span class="chip-tag">Sub</span>' : "") +
          (entity.isServer ? '<span class="chip-tag">Serving</span>' : "") +
          "</button>"
        );
      })
      .join("");

    var notes = court.notes
      .map(function (note) {
        return "<li>" + esc(note) + "</li>";
      })
      .join("");

    return (
      '<section class="footer-card">' +
      "<h3>On court</h3>" +
      '<div class="on-court">' +
      chips +
      "</div>" +
      '<div class="legend-wrap">' +
      legendHTML() +
      "</div>" +
      "</section>" +
      '<section class="footer-card">' +
      "<h3>Coach notes</h3>" +
      '<ul class="notes">' +
      notes +
      "</ul>" +
      "</section>"
    );
  }

  function renderGridFooter() {
    return (
      '<section class="footer-card footer-card-wide">' +
      "<h3>Legend</h3>" +
      legendHTML() +
      '<p class="hint">Home shows the logical rotation. Service shows the serving formation: the middle blocker holds the center of the net, the pins stagger around her, and the zone-1 player serves from behind the baseline. The middle blocker serves when she is in zone 1; otherwise the libero replaces her in the back row. Serve receive layouts follow the reference rotation diagrams; use the Option 1 / Option 2 toggle to compare both formations. In the 6-2, S1 and RS1 run rotations 1–3, then S2 and RS2 sub in for rotations 4–6.</p>' +
      "</section>"
    );
  }

  function legendHTML() {
    var groups = [
      ["OH", "Outside", "#2563eb"],
      ["MB", "Middle", "#047857"],
      ["S", "Setter", "#dc2626"],
      ["RS", "Opposite", "#7c3aed"],
      ["L", "Libero", "#b45309"],
    ];
    return (
      '<div class="legend">' +
      groups
        .map(function (group) {
          return (
            '<span class="legend-item">' +
            '<span class="legend-dot" style="--role-color:' +
            group[2] +
            '"></span>' +
            "<strong>" +
            group[0] +
            "</strong> " +
            group[1] +
            "</span>"
          );
        })
        .join("") +
      "</div>" +
      '<p class="legend-note">Front-row players are squares · back-row players are circles.</p>' +
      (state.phase === "service"
        ? ""
        : '<p class="legend-note">Dotted lines = side-to-side overlap · solid lines = front-to-back.</p>')
    );
  }

  function renderPrintHeader() {
    var header = $("#printHeader");
    if (!header) {
      return;
    }
    var date = new Date().toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
    var lineup = activeLineup();
    header.innerHTML =
      '<div class="print-title">' +
      esc(state.teamName || "Volleyball rotation board") +
      "</div>" +
      '<div class="print-meta">' +
      esc(state.offense) +
      " offense" +
      (lineup ? " · " + esc(lineup.name) : "") +
      " · " +
      esc(VB.PHASE_META[state.phase].label) +
      (state.phase === "receive"
        ? " · Option " + (state.receiveOption === 2 ? 2 : 1)
        : "") +
      (state.view === "grid"
        ? " · All rotations"
        : " · Rotation " + state.rotation) +
      "</div>" +
      '<div class="print-date">' +
      esc(date) +
      "</div>";
  }

  // ---------------------------------------------------------------------------
  // SVG court
  // ---------------------------------------------------------------------------

  function courtX(x) {
    return 70 + x * 500;
  }

  function courtY(y) {
    return 90 + y * 500;
  }

  // Overlap rules are tied to the rotational zones, not to where a player
  // happens to stand. Side-to-side pairs are dotted; front-to-back pairs are
  // solid.
  var OVERLAP_SIDE_PAIRS = [
    [4, 3],
    [3, 2],
    [5, 6],
    [6, 1],
  ];
  var OVERLAP_DEPTH_PAIRS = [
    [4, 5],
    [3, 6],
    [2, 1],
  ];

  function overlapLinesSVG(court, compact) {
    if (!state.showOverlap || court.phase === "service") {
      return "";
    }

    var byZone = {};
    court.entities.forEach(function (entity) {
      byZone[entity.zone] = entity;
    });

    var tokenR = compact ? 36 : 28;
    var gap = compact ? 5 : 4;

    function lineBetween(zoneA, zoneB, className) {
      var a = byZone[zoneA];
      var b = byZone[zoneB];
      if (!a || !b) {
        return "";
      }
      var x1 = courtX(a.x);
      var y1 = courtY(a.y);
      var x2 = courtX(b.x);
      var y2 = courtY(b.y);
      var dx = x2 - x1;
      var dy = y2 - y1;
      var length = Math.sqrt(dx * dx + dy * dy);
      var trim = tokenR + gap;
      if (length <= trim * 2) {
        return "";
      }
      var ux = dx / length;
      var uy = dy / length;
      return (
        '<line class="overlap-line ' +
        className +
        '" x1="' +
        (x1 + ux * trim).toFixed(1) +
        '" y1="' +
        (y1 + uy * trim).toFixed(1) +
        '" x2="' +
        (x2 - ux * trim).toFixed(1) +
        '" y2="' +
        (y2 - uy * trim).toFixed(1) +
        '" />'
      );
    }

    var lines = "";
    OVERLAP_DEPTH_PAIRS.forEach(function (pair) {
      lines += lineBetween(pair[0], pair[1], "overlap-depth");
    });
    OVERLAP_SIDE_PAIRS.forEach(function (pair) {
      lines += lineBetween(pair[0], pair[1], "overlap-side");
    });

    return '<g class="overlap-lines">' + lines + "</g>";
  }

  function renderCourtSVG(court, compact) {
    var uid = "court" + (svgSeq += 1);
    var tokenR = compact ? 36 : 28;
    var numberSize = compact ? 24 : 17;
    var roleSize = compact ? 13 : 10.5;
    var roleH = compact ? 21 : 18;
    var roleOffset = compact ? tokenR + 22 : tokenR + 16;
    var nameSize = compact ? 16 : 13;
    var nameOffset = compact ? tokenR + 22 : tokenR + 18;
    var zoneSize = compact ? 42 : 54;
    // The server stands behind the baseline, so service charts need a little
    // extra room below the court for the token and player name.
    var viewHeight = court.phase === "service" ? 690 : 630;

    var defs =
      "<defs>" +
      '<linearGradient id="surface-' +
      uid +
      '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#f9eedb"/>' +
      '<stop offset="1" stop-color="#f0ddc2"/>' +
      "</linearGradient>" +
      '<pattern id="net-' +
      uid +
      '" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
      '<path d="M0 0v9M0 0h9" stroke="#102033" stroke-width="1" opacity=".22"/>' +
      "</pattern>" +
      "</defs>";

    var courtBase =
      '<rect class="court-surface" x="70" y="90" width="500" height="500" rx="2" fill="url(#surface-' +
      uid +
      ')" />' +
      '<line class="attack-line" x1="70" y1="' +
      courtY(1 / 3) +
      '" x2="570" y2="' +
      courtY(1 / 3) +
      '" />' +
      '<rect x="70" y="82" width="500" height="9" fill="url(#net-' +
      uid +
      ')" />' +
      '<line class="net-line" x1="62" y1="90" x2="578" y2="90" />' +
      '<line class="net-post" x1="62" y1="72" x2="62" y2="108" />' +
      '<line class="net-post" x1="578" y1="72" x2="578" y2="108" />' +
      '<text class="net-label" x="320" y="64" text-anchor="middle">NET</text>';

    var zoneLabels =
      zoneNumber("4", 88, 148, "start", zoneSize) +
      zoneNumber("3", 320, 148, "middle", zoneSize) +
      zoneNumber("2", 552, 148, "end", zoneSize) +
      zoneNumber("5", 88, 578, "start", zoneSize) +
      zoneNumber("6", 320, 578, "middle", zoneSize) +
      zoneNumber("1", 552, 578, "end", zoneSize);

    var overlapLines = overlapLinesSVG(court, compact);

    var tokens = court.entities.map(function (entity) {
      return tokenSVG(
        entity,
        compact,
        tokenR,
        numberSize,
        roleSize,
        roleH,
        roleOffset,
        nameSize,
        nameOffset
      );
    }).join("");

    var description =
      court.title +
      ", " +
      court.phaseLabel +
      ". " +
      court.entities
        .map(function (entity) {
          return (
            entity.displayRole +
            " " +
            (entity.player ? entity.player.name : "unassigned")
          );
        })
        .join(", ");

    return (
      '<svg class="court-svg' +
      (compact ? " court-svg-compact" : "") +
      '" viewBox="0 0 640 ' +
      viewHeight +
      '" role="img" aria-label="' +
      esc(description) +
      '">' +
      defs +
      courtBase +
      zoneLabels +
      overlapLines +
      tokens +
      "</svg>"
    );
  }

  function zoneNumber(label, x, y, anchor, size) {
    return (
      '<text class="zone-num" x="' +
      x +
      '" y="' +
      y +
      '" text-anchor="' +
      anchor +
      '" font-size="' +
      size +
      '">' +
      label +
      "</text>"
    );
  }

  function tokenSVG(
    entity,
    compact,
    tokenR,
    numberSize,
    roleSize,
    roleH,
    roleOffset,
    nameSize,
    nameOffset
  ) {
    var player = entity.player;
    var colorRole = entity.isLibero ? entity.displayRole : entity.role;
    var color = roleColor(colorRole);
    var number = player ? formatNumber(player.number) : "—";
    var name = player ? truncate(player.name, compact ? 13 : 16) : "Unassigned";
    var roleText = entity.displayRole;
    var roleWidth = Math.max(
      compact ? 40 : 34,
      roleText.length * (compact ? 8 : 6.6) + (compact ? 16 : 12)
    );
    var slot = entity.isLibero ? "L" : entity.role;

    var title =
      roleName(colorRole) +
      (player ? " — " + player.name + " #" + player.number : " — unassigned");
    if (entity.isLibero) {
      title += " (in for " + entity.subFor + ")";
    }
    if (entity.isSubstitute) {
      title += " — ad-hoc substitute";
    }
    if (entity.isServer) {
      title += " — serving";
    }

    var interactiveAttrs = compact
      ? ""
      : ' data-action="substitute" data-slot="' +
        esc(slot) +
        '" role="button" tabindex="0" aria-label="Substitute ' +
        esc(slot) +
        ": " +
        esc(title) +
        '"';

    // Front-row players are squares; back-row players stay circles. The
    // distinction follows the rotational zone, not the current court depth.
    var isFrontRow =
      entity.zone === 2 || entity.zone === 3 || entity.zone === 4;
    var shapeClass = isFrontRow ? "token-square" : "token-circle";
    var tokenBody = "";
    if (player) {
      tokenBody = isFrontRow
        ? '<rect class="' +
          shapeClass +
          '" x="' +
          -tokenR +
          '" y="' +
          -tokenR +
          '" width="' +
          tokenR * 2 +
          '" height="' +
          tokenR * 2 +
          '" rx="' +
          (tokenR * 0.24).toFixed(1) +
          '" fill="' +
          color +
          '" stroke="#ffffff" stroke-width="3" />'
        : '<circle class="' +
          shapeClass +
          '" r="' +
          tokenR +
          '" fill="' +
          color +
          '" stroke="#ffffff" stroke-width="3" />';
      if (entity.isLibero) {
        tokenBody += isFrontRow
          ? '<rect x="' +
            (-tokenR + 5) +
            '" y="' +
            (-tokenR + 5) +
            '" width="' +
            (tokenR * 2 - 10) +
            '" height="' +
            (tokenR * 2 - 10) +
            '" rx="' +
            ((tokenR - 5) * 0.24).toFixed(1) +
            '" fill="none" stroke="rgba(255,255,255,.65)" stroke-width="1.5" stroke-dasharray="3 3" />'
          : '<circle r="' +
            (tokenR - 5) +
            '" fill="none" stroke="rgba(255,255,255,.65)" stroke-width="1.5" stroke-dasharray="3 3" />';
      }
    } else {
      tokenBody = isFrontRow
        ? '<rect class="' +
          shapeClass +
          ' token-empty" x="' +
          -tokenR +
          '" y="' +
          -tokenR +
          '" width="' +
          tokenR * 2 +
          '" height="' +
          tokenR * 2 +
          '" rx="' +
          (tokenR * 0.24).toFixed(1) +
          '" fill="rgba(255,255,255,.82)" stroke="' +
          color +
          '" stroke-width="2.5" stroke-dasharray="6 5" />'
        : '<circle class="' +
          shapeClass +
          ' token-empty" r="' +
          tokenR +
          '" fill="rgba(255,255,255,.82)" stroke="' +
          color +
          '" stroke-width="2.5" stroke-dasharray="6 5" />';
    }

    var serverRing = entity.isServer
      ? '<circle r="' +
        (tokenR + 5) +
        '" fill="none" stroke="#f59e0b" stroke-width="3" stroke-dasharray="2 4" />'
      : "";

    var subRing = entity.isSubstitute
      ? '<circle r="' +
        (tokenR + 9) +
        '" fill="none" stroke="#0f766e" stroke-width="2.5" stroke-dasharray="4 4" />'
      : "";

    var numberText =
      '<text class="token-number" y="0" dy=".36em" text-anchor="middle" font-size="' +
      numberSize +
      '" fill="' +
      (player ? "#ffffff" : color) +
      '">' +
      esc(number) +
      "</text>";

    var roleChip =
      '<g class="role-chip" transform="translate(0,-' +
      roleOffset +
      ')">' +
      '<rect x="' +
      (-roleWidth / 2).toFixed(1) +
      '" y="' +
      (-roleH / 2).toFixed(1) +
      '" width="' +
      roleWidth.toFixed(1) +
      '" height="' +
      roleH +
      '" rx="' +
      roleH / 2 +
      '" fill="#ffffff" stroke="' +
      color +
      '" stroke-width="1.5" />' +
      '<text x="0" y="0" dy=".36em" text-anchor="middle" font-size="' +
      roleSize +
      '" fill="' +
      color +
      '" font-weight="800">' +
      esc(roleText) +
      "</text>" +
      "</g>";

    var nameText =
      '<text class="token-name" y="' +
      nameOffset +
      '" text-anchor="middle" font-size="' +
      nameSize +
      '">' +
      esc(name) +
      "</text>";

    return (
      '<g class="token' +
      (entity.isLibero ? " is-libero" : "") +
      (player ? "" : " is-empty") +
      (entity.isSubstitute ? " is-substitute" : "") +
      (compact ? "" : " is-clickable") +
      '"' +
      interactiveAttrs +
      ' transform="translate(' +
      courtX(entity.x).toFixed(1) +
      "," +
      courtY(entity.y).toFixed(1) +
      ')">' +
      "<title>" +
      esc(title) +
      "</title>" +
      subRing +
      serverRing +
      tokenBody +
      numberText +
      roleChip +
      nameText +
      "</g>"
    );
  }

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------

  function setRotation(rotation) {
    if (rotation < 1 || rotation > 6) {
      return;
    }
    state.rotation = rotation;
    save();
    renderStage();
    animateStage();
  }

  function stepRotation(delta) {
    var next = state.rotation + (delta < 0 ? -1 : 1);
    if (next < 1) {
      next = 6;
    } else if (next > 6) {
      next = 1;
    }
    state.rotation = next;
    state.view = "board";
    save();
    renderStage();
    animateStage();
  }

  function setPhase(phase) {
    if (VB.PHASES.indexOf(phase) === -1) {
      return;
    }
    state.phase = phase;
    save();
    renderStage();
    animateStage();
  }

  function setView(view) {
    if (view !== "board" && view !== "grid") {
      return;
    }
    state.view = view;
    save();
    renderStage();
    animateStage();
  }

  function setReceiveOption(option) {
    state.receiveOption = option === 2 ? 2 : 1;
    save();
    renderStage();
    animateStage();
  }

  function advance() {
    var action = VB.getPrimaryAction(state.rotation, state.phase);
    state.rotation = action.nextRotation;
    state.phase = action.nextPhase;
    save();
    renderStage();
    animateStage();
  }

  function autofillLineup() {
    var lineup = currentLineup();
    var slots = VB.OFFENSE_META[state.offense].slots;
    var used = {};
    slots.forEach(function (slot) {
      if (lineup[slot]) {
        used[lineup[slot]] = true;
      }
    });

    var available = state.players
      .slice()
      .sort(sortPlayers)
      .filter(function (player) {
        return !used[player.id];
      });

    var assigned = 0;
    slots.forEach(function (slot) {
      if (!lineup[slot] && available.length) {
        var player = available.shift();
        lineup[slot] = player.id;
        assigned += 1;
      }
    });

    if (!assigned) {
      showToast(
        state.players.length
          ? "Every slot is already filled."
          : "Add players to your roster first."
      );
      return;
    }

    save();
    renderLineup();
    renderRoster();
    renderStage();
    renderPrintHeader();
    showToast("Filled " + assigned + " lineup slot" + (assigned === 1 ? "" : "s") + ".");
  }

  function clearLineup() {
    var lineup = activeLineup();
    if (!lineup) {
      return;
    }
    if (!window.confirm('Clear the lineup "' + lineup.name + '"?')) {
      return;
    }
    lineup.assignments = {};
    save();
    renderAll();
    showToast('"' + lineup.name + '" cleared.');
  }

  function lineupNameTaken(name, excludeId) {
    var group = lineupGroup();
    var lower = name.toLowerCase();
    for (var i = 0; i < group.length; i += 1) {
      if (group[i].id !== excludeId && group[i].name.toLowerCase() === lower) {
        return true;
      }
    }
    return false;
  }

  function promptLineupName(defaultName, excludeId) {
    var input = window.prompt("Name this lineup:", defaultName);
    if (input === null) {
      return null;
    }
    var name = String(input).trim().slice(0, 32);
    if (!name) {
      window.alert("Enter a lineup name.");
      return null;
    }
    if (lineupNameTaken(name, excludeId)) {
      window.alert(
        'A lineup named "' + name + '" already exists for this offense.'
      );
      return null;
    }
    return name;
  }

  function nextNewLineupName() {
    var name = "New lineup";
    var n = 2;
    while (lineupNameTaken(name)) {
      name = "New lineup " + n;
      n += 1;
    }
    return name;
  }

  function selectLineup(id) {
    var group = lineupGroup();
    for (var i = 0; i < group.length; i += 1) {
      if (group[i].id === id) {
        state.activeLineupIds[state.offense] = id;
        clearSubstitutions();
        save();
        renderAll();
        animateStage();
        showToast('Showing "' + group[i].name + '".');
        return;
      }
    }
  }

  function createLineup() {
    var name = promptLineupName(nextNewLineupName());
    if (!name) {
      return;
    }
    var lineup = {
      id: makeId(),
      name: name,
      assignments: {},
    };
    lineupGroup().push(lineup);
    state.activeLineupIds[state.offense] = lineup.id;
    clearSubstitutions();
    save();
    renderAll();
    animateStage();
    showToast('Created "' + name + '".');
  }

  function duplicateLineup() {
    var active = activeLineup();
    if (!active) {
      return;
    }
    var name = promptLineupName(active.name + " copy");
    if (!name) {
      return;
    }
    var copy = {
      id: makeId(),
      name: name,
      assignments: JSON.parse(JSON.stringify(active.assignments)),
    };
    var group = lineupGroup();
    var index = group.indexOf(active);
    group.splice(index + 1, 0, copy);
    state.activeLineupIds[state.offense] = copy.id;
    clearSubstitutions();
    save();
    renderAll();
    animateStage();
    showToast('Duplicated "' + active.name + '".');
  }

  function renameLineup() {
    var active = activeLineup();
    if (!active) {
      return;
    }
    var name = promptLineupName(active.name, active.id);
    if (!name || name === active.name) {
      return;
    }
    active.name = name;
    save();
    renderAll();
    showToast("Lineup renamed.");
  }

  function deleteLineup() {
    var active = activeLineup();
    if (!active) {
      return;
    }
    var group = lineupGroup();
    if (group.length <= 1) {
      window.alert("Each offense needs at least one lineup.");
      return;
    }
    if (!window.confirm('Delete the lineup "' + active.name + '"?')) {
      return;
    }
    var index = group.indexOf(active);
    group.splice(index, 1);
    var next = group[Math.min(index, group.length - 1)];
    state.activeLineupIds[state.offense] = next.id;
    clearSubstitutions();
    save();
    renderAll();
    animateStage();
    showToast('Deleted "' + active.name + '".');
  }

  function loadDemo() {
    if (
      state.players.length &&
      !window.confirm(
        "Replace your current roster and lineups with the example team?"
      )
    ) {
      return;
    }
    state = VB.createDemoState();
    editingPlayerId = null;
    showRosterError("");
    clearSubstitutions();
    save();
    renderAll();
    showToast("Example team loaded.");
  }

  function resetAll() {
    if (
      !window.confirm(
        "Erase the roster, lineups, and settings saved in this browser?"
      )
    ) {
      return;
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      // Ignore storage errors.
    }
    state = VB.createDefaultState();
    editingPlayerId = null;
    showRosterError("");
    clearSubstitutions();
    save();
    renderAll();
    showToast("All data reset.");
  }

  function slugify(value) {
    return (
      String(value || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || "rotation-board"
    );
  }

  function exportData() {
    var payload = {
      app: "vball-rotation-board",
      version: 1,
      exportedAt: new Date().toISOString(),
      state: state,
    };
    var text = JSON.stringify(payload, null, 2);
    var fileName =
      slugify(state.teamName) +
      "-" +
      new Date().toISOString().slice(0, 10) +
      ".json";

    try {
      var blob = new Blob([text], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1500);
      showToast("Exported roster, lineups, and settings.");
    } catch (error) {
      window.alert("Could not export the backup. Your browser may block downloads.");
    }
  }

  function readFileText(file, done, fail) {
    if (typeof file.text === "function") {
      file.text().then(done, fail);
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      done(String(reader.result));
    };
    reader.onerror = function () {
      fail(new Error("Could not read that file."));
    };
    reader.readAsText(file);
  }

  function importData(file) {
    if (!file) {
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      window.alert("That file is too large to be a Rotation Board backup.");
      return;
    }

    readFileText(
      file,
      function (text) {
        var payload;
        try {
          payload = JSON.parse(text);
        } catch (error) {
          window.alert("That file is not valid JSON.");
          return;
        }

        var candidate = payload && payload.state ? payload.state : payload;
        if (
          !candidate ||
          typeof candidate !== "object" ||
          !Array.isArray(candidate.players) ||
          !candidate.lineups ||
          typeof candidate.lineups !== "object"
        ) {
          window.alert(
            "That JSON file does not look like a Rotation Board backup."
          );
          return;
        }

        var lineupsAreArrays = ["5-1", "6-2"].every(function (offense) {
          return Array.isArray(candidate.lineups[offense]);
        });
        if (!lineupsAreArrays) {
          window.alert(
            "That backup uses an older lineup format. Export a new backup from this version and try again."
          );
          return;
        }

        var imported = VB.validateState(candidate);
        var lineupCount =
          imported.lineups["5-1"].length + imported.lineups["6-2"].length;
        if (
          !window.confirm(
            "Import " +
              imported.players.length +
              " player" +
              (imported.players.length === 1 ? "" : "s") +
              " and " +
              lineupCount +
              " lineup" +
              (lineupCount === 1 ? "" : "s") +
              "? This replaces the data saved in this browser."
          )
        ) {
          return;
        }

        state = imported;
        editingPlayerId = null;
        showRosterError("");
        clearSubstitutions();
        save();
        renderAll();
        showToast("Backup imported.");
      },
      function () {
        window.alert("Could not read that file.");
      }
    );
  }

  function validatePlayer(name, number, excludeId) {
    var cleanName = String(name || "").trim();
    var cleanNumber = String(number || "").trim();

    if (!cleanName) {
      return { error: "Enter a player name.", field: "name" };
    }
    if (cleanName.length > 24) {
      return { error: "Keep names to 24 characters or fewer.", field: "name" };
    }
    if (!/^\d{1,3}$/.test(cleanNumber)) {
      return {
        error: "Jersey number must be 1–3 digits.",
        field: "number",
      };
    }
    if (Number(cleanNumber) > 99) {
      return {
        error: "Jersey number must be between 0 and 99.",
        field: "number",
      };
    }

    for (var i = 0; i < state.players.length; i += 1) {
      var player = state.players[i];
      if (player.id !== excludeId && player.number === cleanNumber) {
        return {
          error:
            "Jersey #" +
            cleanNumber +
            " is already used by " +
            player.name +
            ".",
          field: "number",
        };
      }
    }

    return { name: cleanName, number: cleanNumber };
  }

  function addPlayer(form) {
    var nameInput = form.querySelector("input[name='name']");
    var numberInput = form.querySelector("input[name='number']");
    var result = validatePlayer(nameInput.value, numberInput.value, null);

    if (result.error) {
      showRosterError(result.error);
      (result.field === "number" ? numberInput : nameInput).focus();
      return;
    }

    state.players.push({
      id: makeId(),
      name: result.name,
      number: result.number,
    });
    showRosterError("");
    save();
    renderRoster();
    renderLineup();
    renderStage();
    renderPrintHeader();
    form.reset();
    nameInput.focus();
    showToast("Added #" + result.number + " " + result.name + ".");
  }

  function savePlayer(form) {
    var id = form.dataset.id;
    var player = playerById(id);
    if (!player) {
      return;
    }
    var nameInput = form.querySelector("input[name='name']");
    var numberInput = form.querySelector("input[name='number']");
    var result = validatePlayer(nameInput.value, numberInput.value, id);

    if (result.error) {
      showRosterError(result.error);
      (result.field === "number" ? numberInput : nameInput).focus();
      return;
    }

    player.name = result.name;
    player.number = result.number;
    editingPlayerId = null;
    showRosterError("");
    save();
    renderAll();
    showToast("Player updated.");
  }

  function deletePlayer(id) {
    var player = playerById(id);
    if (!player) {
      return;
    }
    if (
      !window.confirm(
        "Remove #" + player.number + " " + player.name + " from the roster?"
      )
    ) {
      return;
    }

    state.players = state.players.filter(function (p) {
      return p.id !== id;
    });
    ["5-1", "6-2"].forEach(function (offense) {
      VB.getLineups(state, offense).forEach(function (lineup) {
        Object.keys(lineup.assignments).forEach(function (slot) {
          if (lineup.assignments[slot] === id) {
            delete lineup.assignments[slot];
          }
        });
      });
    });
    if (editingPlayerId === id) {
      editingPlayerId = null;
    }
    Object.keys(substitutions).forEach(function (slot) {
      if (substitutions[slot] === id) {
        delete substitutions[slot];
      }
    });
    save();
    renderAll();
    showToast("Player removed.");
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------

  function bindEvents() {
    document.addEventListener("click", function (event) {
      var trigger = event.target.closest("[data-action]");
      if (!trigger) {
        return;
      }
      var action = trigger.dataset.action;

      if (action === "toggle-nav") {
        toggleNav();
        return;
      }
      if (action === "close-nav") {
        closeNav();
        return;
      }
      if (action === "print") {
        window.print();
        return;
      }
      if (action === "advance") {
        advance();
        return;
      }
      if (action === "prev-rotation") {
        stepRotation(-1);
        return;
      }
      if (action === "next-rotation") {
        stepRotation(1);
        return;
      }
      if (action === "set-rotation") {
        setRotation(Number(trigger.dataset.rotation));
        return;
      }
      if (action === "open-rotation") {
        state.rotation = Number(trigger.dataset.rotation);
        state.view = "board";
        save();
        renderStage();
        animateStage();
        var stage = $("#stage");
        if (stage) {
          stage.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
              ? "auto"
              : "smooth",
            block: "start",
          });
        }
        return;
      }
      if (action === "set-phase") {
        setPhase(trigger.dataset.phase);
        return;
      }
      if (action === "set-view") {
        setView(trigger.dataset.view);
        return;
      }
      if (action === "set-receive-option") {
        setReceiveOption(Number(trigger.dataset.option));
        return;
      }
      if (action === "set-offense") {
        state.offense = trigger.dataset.offense === "6-2" ? "6-2" : "5-1";
        showRosterError("");
        clearSubstitutions();
        save();
        renderTeam();
        renderLineup();
        renderRoster();
        renderStage();
        renderPrintHeader();
        animateStage();
        showToast(state.offense + " lineup loaded.");
        return;
      }
      if (action === "edit-player") {
        editingPlayerId = trigger.dataset.id;
        showRosterError("");
        renderRoster();
        return;
      }
      if (action === "cancel-edit") {
        editingPlayerId = null;
        showRosterError("");
        renderRoster();
        return;
      }
      if (action === "delete-player") {
        deletePlayer(trigger.dataset.id);
        return;
      }
      if (action === "autofill") {
        autofillLineup();
        return;
      }
      if (action === "clear-lineup") {
        clearLineup();
        return;
      }
      if (action === "new-lineup") {
        createLineup();
        return;
      }
      if (action === "duplicate-lineup") {
        duplicateLineup();
        return;
      }
      if (action === "rename-lineup") {
        renameLineup();
        return;
      }
      if (action === "delete-lineup") {
        deleteLineup();
        return;
      }
      if (action === "substitute") {
        openSub(trigger.dataset.slot, trigger);
        return;
      }
      if (action === "close-sub") {
        closeSub();
        return;
      }
      if (action === "apply-sub") {
        applySub(trigger.dataset.player);
        return;
      }
      if (action === "restore-sub") {
        var restoreSlot = trigger.dataset.slot;
        closeSub();
        undoSub(restoreSlot);
        return;
      }
      if (action === "undo-sub") {
        undoSub(trigger.dataset.slot);
        return;
      }
      if (action === "discard-subs") {
        discardSubstitutions();
        return;
      }
      if (action === "open-save-subs") {
        openSaveSubs(trigger);
        return;
      }
      if (action === "close-save-subs") {
        closeSaveSubs();
        return;
      }
      if (action === "save-subs-existing") {
        saveSubsExisting();
        return;
      }
      if (action === "save-subs-new") {
        saveSubsNew();
        return;
      }
      if (action === "demo") {
        loadDemo();
        return;
      }
      if (action === "export-data") {
        exportData();
        return;
      }
      if (action === "import-data") {
        var importInput = $("#importFile");
        if (importInput) {
          importInput.click();
        }
        return;
      }
      if (action === "reset") {
        resetAll();
      }
    });

    document.addEventListener("change", function (event) {
      var target = event.target;
      if (target.id === "lineupSelect") {
        selectLineup(target.value);
        return;
      }
      if (target.id === "importFile") {
        var file = target.files && target.files[0];
        target.value = "";
        importData(file);
        return;
      }
      if (target.matches("[data-action='assign']")) {
        var slot = target.dataset.slot;
        var lineup = currentLineup();
        if (target.value) {
          lineup[slot] = target.value;
        } else {
          delete lineup[slot];
        }
        save();
        renderLineup();
        renderRoster();
        renderStage();
        renderPrintHeader();
        var select = document.getElementById("slot-" + slot);
        if (select) {
          select.focus();
        }
        return;
      }

      if (target.matches("[data-action='toggle-overlap']")) {
        state.showOverlap = target.checked;
        save();
        renderStage();
        return;
      }
    });

    document.addEventListener("submit", function (event) {
      var form = event.target;
      if (form.id === "addPlayerForm") {
        event.preventDefault();
        addPlayer(form);
        return;
      }
      if (form.matches("form[data-action='save-player']")) {
        event.preventDefault();
        savePlayer(form);
      }
    });

    document.addEventListener("input", function (event) {
      if (event.target.id === "teamName") {
        state.teamName = event.target.value.slice(0, 40);
        save();
        renderTopbar();
        renderPrintHeader();
      }
      if (
        event.target.closest("#addPlayerForm") ||
        event.target.closest(".edit-form")
      ) {
        if (rosterError) {
          showRosterError("");
        }
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        var saveSheet = $("#subSaveSheet");
        if (saveSheet && !saveSheet.hidden) {
          closeSaveSubs();
          return;
        }
        var subSheet = $("#subSheet");
        if (subSheet && !subSheet.hidden) {
          closeSub();
          return;
        }
        if (navOpen) {
          closeNav();
          return;
        }
      }

      var tokenTrigger =
        typeof event.target.closest === "function"
          ? event.target.closest("[data-action='substitute']")
          : null;
      if (tokenTrigger && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        openSub(tokenTrigger.dataset.slot, tokenTrigger);
        return;
      }

      var tag = (event.target.tagName || "").toLowerCase();
      if (
        tag === "input" ||
        tag === "select" ||
        tag === "textarea" ||
        tag === "button" ||
        tag === "a" ||
        event.target.isContentEditable
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        state.rotation = state.rotation === 6 ? 1 : state.rotation + 1;
        save();
        renderStage();
        animateStage();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        state.rotation = state.rotation === 1 ? 6 : state.rotation - 1;
        save();
        renderStage();
        animateStage();
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        advance();
        return;
      }

      var key = event.key.toLowerCase();
      if (key === "g") {
        setView(state.view === "grid" ? "board" : "grid");
        return;
      }
      if (key === "m") {
        state.showOverlap = !state.showOverlap;
        save();
        renderStage();
        return;
      }
      if (key === "h") {
        setPhase("home");
        return;
      }
      if (key === "r") {
        setPhase("receive");
        return;
      }
      if (key === "s" || key === "d") {
        setPhase("service");
        return;
      }
      if (key === "o") {
        setReceiveOption(state.receiveOption === 2 ? 1 : 2);
        return;
      }
      if (key >= "1" && key <= "6") {
        setRotation(Number(key));
      }
    });

    function handleNavBreakpoint(event) {
      applyNav(event.matches);
    }
    if (typeof navQuery.addEventListener === "function") {
      navQuery.addEventListener("change", handleNavBreakpoint);
    } else if (typeof navQuery.addListener === "function") {
      navQuery.addListener(handleNavBreakpoint);
    }
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) {
      return;
    }
    if (location.protocol !== "http:" && location.protocol !== "https:") {
      return;
    }
    function register() {
      navigator.serviceWorker.register("sw.js").catch(function () {
        // Offline support is optional; the app still works without it.
      });
    }
    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register);
    }
  }

  function init() {
    state = loadInitialState();
    navOpen = navQuery.matches;
    applyNav(navOpen);
    bindEvents();
    renderAll();
    var teamInput = $("#teamName");
    if (teamInput) {
      teamInput.value = state.teamName;
    }
    registerServiceWorker();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
