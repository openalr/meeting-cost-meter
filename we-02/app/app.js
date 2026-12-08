"use strict";

(function () {
  var MS_PER_HOUR = 3600 * 1000;

  function $(id) {
    return document.getElementById(id);
  }

  var meter = $("meter");
  var statusText = $("status-text");
  var costLabel = $("cost-label");
  var cost = $("cost");
  var clock = $("clock");
  var toggle = $("toggle");
  var form = $("inputs");
  var roleList = $("role-list");
  var roleTemplate = $("role-template");
  var rolesEmpty = $("roles-empty");
  var addRole = $("add-role");
  var teamRate = $("team-rate");
  var summary = $("summary");
  var sumDuration = $("sum-duration");
  var sumPeople = $("sum-people");
  var sumCost = $("sum-cost");
  var announce = $("announce");
  var purposeInput = $("purpose");
  var purposeError = $("purpose-error");
  var purposeText = $("purpose-text");
  var agendaList = $("agenda-list");
  var agendaTemplate = $("agenda-template");
  var addItem = $("add-item");
  var agendaTotal = $("agenda-total");
  var agendaError = $("agenda-error");
  var nowCard = $("now");
  var nowLabel = $("now-label");
  var nowTitle = $("now-title");
  var nowTime = $("now-time");
  var nextItem = $("next-item");
  var sidebarOpen = $("sidebar-open");
  var sidebarCard = $("sidebar-card");
  var sidebarTime = $("sidebar-time");
  var sidebarWhat = $("sidebar-what");
  var sidebarEnd = $("sidebar-end");
  var sidebarsSection = $("sidebars");
  var sidebarList = $("sidebar-list");
  var sumSidebars = $("sum-sidebars");

  var money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  var wholeMoney = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0
  });

  // The rows a fresh page starts with; everything stays in this page.
  var DEFAULT_ROLES = [
    { name: "Designer", count: 2, rate: 80 },
    { name: "Lead", count: 1, rate: 110 }
  ];
  var NEW_ROLE_RATE = 75; // the old single average, as a starting guess
  var NEW_ITEM_MINUTES = 10;
  var MS_PER_MINUTE = 60 * 1000;

  // The agenda as it was when the meeting started, or null with no agenda:
  // { items: [{ title, limitMs }], index, itemStart (meeting ms), overAnnounced }.
  // index === items.length once the last item is done.
  var plan = null;

  // Sidebars this meeting: { what, earned ("yes", "no" or null), ms, costEl }.
  var sidebars = [];
  var sidebarStart = null; // meeting ms when the open sidebar began, or null

  var startedAt = null; // Date.now() when the meeting started, or null when stopped
  var stoppedElapsed = 0; // elapsed ms frozen at the last Stop
  var hasRun = false; // true once a meeting has been stopped: the summary shows
  var tickId = null;

  // Minutes keep counting past 59 (e.g. 75:03): a meeting is rarely days long.
  function formatClock(ms) {
    var totalSeconds = Math.floor(ms / 1000);
    var minutes = Math.floor(totalSeconds / 60);
    var seconds = totalSeconds % 60;
    return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
  }

  // "45 s", "32 min 5 s", "1 h 15 min": the summary reads as words, not a clock.
  function formatDuration(ms) {
    var totalSeconds = Math.floor(ms / 1000);
    var hours = Math.floor(totalSeconds / 3600);
    var minutes = Math.floor((totalSeconds % 3600) / 60);
    var seconds = totalSeconds % 60;
    if (hours > 0) {
      return hours + " h " + minutes + " min";
    }
    if (minutes > 0) {
      return minutes + " min " + seconds + " s";
    }
    return seconds + " s";
  }

  // $75 rather than $75.00 for a whole rate; $72.50 when it has cents.
  function formatRate(value) {
    return Number.isInteger(value) ? wholeMoney.format(value) : money.format(value);
  }

  // An empty, negative or unreadable field counts as 0 and is marked invalid.
  function readNumber(input, wholeNumber) {
    var value = Number(input.value);
    var ok = input.value.trim() !== "" && isFinite(value) && value >= 0 &&
      (!wholeNumber || Number.isInteger(value));
    input.setAttribute("aria-invalid", ok ? "false" : "true");
    return ok ? value : 0;
  }

  function roleRows() {
    return Array.prototype.slice.call(roleList.children);
  }

  // Each row counts as count x rate; an invalid count or rate counts as 0.
  function readRoles() {
    return roleRows().map(function (row) {
      return {
        count: readNumber(row.querySelector(".role-count"), true),
        rate: readNumber(row.querySelector(".role-rate"), false)
      };
    });
  }

  // Screen-reader names follow the row's role name, or its position if unnamed.
  function relabel() {
    roleRows().forEach(function (row, i) {
      var name = row.querySelector(".role-name").value.trim() || "role " + (i + 1);
      row.querySelector(".role-name").setAttribute("aria-label", "Role " + (i + 1) + " name");
      row.querySelector(".role-count").setAttribute("aria-label", "Number of " + name);
      row.querySelector(".role-rate").setAttribute("aria-label", "Hourly rate per " + name + ", dollars");
      row.querySelector(".remove-role").setAttribute("aria-label", "Remove " + name);
    });
    rolesEmpty.hidden = roleList.children.length > 0;
  }

  function addRoleRow(role) {
    var row = roleTemplate.content.firstElementChild.cloneNode(true);
    row.querySelector(".role-name").value = role.name;
    row.querySelector(".role-count").value = role.count;
    row.querySelector(".role-rate").value = role.rate;
    roleList.appendChild(row);
    return row;
  }

  function agendaRows() {
    return Array.prototype.slice.call(agendaList.children);
  }

  // A time limit is whole minutes, 1 or more; anything else is marked invalid.
  function readMinutes(input) {
    var value = Number(input.value);
    var ok = input.value.trim() !== "" && Number.isInteger(value) && value >= 1;
    input.setAttribute("aria-invalid", ok ? "false" : "true");
    return ok ? value : 0;
  }

  // An untitled item is called by its number.
  function itemTitle(row, i) {
    return row.querySelector(".item-title").value.replace(/\s+/g, " ").trim() || "Item " + (i + 1);
  }

  function readAgenda() {
    return agendaRows().map(function (row, i) {
      var input = row.querySelector(".item-minutes");
      return { title: itemTitle(row, i), minutes: readMinutes(input), input: input };
    });
  }

  function relabelAgenda() {
    var minutes = 0;
    var items = readAgenda();
    agendaRows().forEach(function (row, i) {
      var title = items[i].title;
      row.querySelector(".item-title").setAttribute("aria-label", "Agenda item " + (i + 1) + " title");
      row.querySelector(".item-minutes").setAttribute("aria-label", "Minutes for " + title);
      row.querySelector(".remove-role").setAttribute("aria-label", "Remove " + title);
      minutes += items[i].minutes;
    });
    agendaTotal.textContent = items.length === 0 ? "No items" :
      (items.length === 1 ? "1 item, " : items.length + " items, ") + minutes + " min";
    if (items.every(function (item) { return item.minutes > 0; })) {
      agendaError.hidden = true;
    }
  }

  function addAgendaRow() {
    var row = agendaTemplate.content.firstElementChild.cloneNode(true);
    row.querySelector(".item-minutes").value = NEW_ITEM_MINUTES;
    agendaList.appendChild(row);
    return row;
  }

  // Elapsed time comes from timestamps, not from counting ticks, so the clock
  // and the cost stay right even when a background tab throttles timers.
  function elapsed() {
    return startedAt === null ? stoppedElapsed : Date.now() - startedAt;
  }

  // Cost = sum of (count x hourly rate) x elapsed hours, using the current
  // rows, so a role added or changed during the meeting applies to the whole
  // meeting. Truncated to the cent, so the shown cost only climbs while running.
  function snapshot() {
    var ms = elapsed();
    var people = 0;
    var rate = 0;
    readRoles().forEach(function (r) {
      people += r.count;
      rate += r.count * r.rate;
    });
    rate = Math.round(rate * 100) / 100; // drop float dust like 0.30000000000000004
    var cents = Math.floor(rate * ms / MS_PER_HOUR * 100 + 1e-6);
    return { ms: ms, people: people, rate: rate, cost: cents / 100 };
  }

  function describePeople(s) {
    var who = s.people === 1 ? "1 person" : s.people + " people";
    return who + ", " + formatRate(s.rate) + "/h";
  }

  // "04:12 left", counting down by whole seconds so it starts on the limit,
  // then "+01:30 over" with the card in red. Word and colour both say it.
  function renderNow(ms) {
    if (plan === null || startedAt === null) {
      return;
    }
    var items = plan.items;
    var item = items[plan.index];
    if (!item) {
      nowLabel.textContent = "Agenda";
      nowTitle.textContent = "All items done";
      nowTime.textContent = "";
      nextItem.hidden = true;
      nowCard.classList.remove("is-over");
      return;
    }
    var used = ms - plan.itemStart;
    var over = used > item.limitMs;
    nowLabel.textContent = "Item " + (plan.index + 1) + " of " + items.length;
    nowTitle.textContent = item.title;
    nowTime.textContent = over ?
      "+" + formatClock(used - item.limitMs) + " over" :
      formatClock(Math.ceil((item.limitMs - used) / 1000) * 1000) + " left";
    nowCard.classList.toggle("is-over", over);
    var last = plan.index === items.length - 1;
    nextItem.hidden = false;
    nextItem.textContent = last ? "Done" : "Next";
    nextItem.setAttribute("aria-label", last ? "Finish the agenda" : "Next item: " + items[plan.index + 1].title);
    if (over && !plan.overAnnounced) {
      plan.overAnnounced = true;
      announce.textContent = "Time is up for " + item.title + ".";
    }
  }

  // A sidebar costs the team rate for its time, truncated to the cent like the
  // meter. The rate is the current one, so an edited role updates these too.
  function sidebarCost(ms, rate) {
    return Math.floor(rate * ms / MS_PER_HOUR * 100 + 1e-6) / 100;
  }

  function renderSidebars(rate) {
    if (sidebarStart !== null) {
      sidebarTime.textContent = formatClock(elapsed() - sidebarStart);
    }
    sidebars.forEach(function (sb) {
      var text = money.format(sidebarCost(sb.ms, rate));
      if (sb.costEl.textContent !== text) {
        sb.costEl.textContent = text;
      }
    });
  }

  function sidebarsTotalMs() {
    return sidebars.reduce(function (sum, sb) { return sum + sb.ms; }, 0);
  }

  // "None", or "2, 7 min 30 s".
  function describeSidebars() {
    return sidebars.length === 0 ? "None" :
      sidebars.length + ", " + formatDuration(sidebarsTotalMs());
  }

  function render() {
    var s = snapshot();
    renderNow(s.ms);
    renderSidebars(s.rate);
    clock.textContent = formatClock(s.ms);
    cost.textContent = money.format(s.cost);
    teamRate.textContent = describePeople(s);

    // Editing a field after Stop corrects the summary too.
    if (hasRun && startedAt === null) {
      sumDuration.textContent = formatDuration(s.ms);
      sumPeople.textContent = describePeople(s);
      sumCost.textContent = money.format(s.cost);
      sumSidebars.textContent = describeSidebars();
    }
    return s;
  }

  function setState(state) {
    meter.dataset.state = state;
    var running = state === "running";
    toggle.dataset.running = String(running);
    toggle.textContent = running ? "Stop" : state === "ended" ? "New meeting" : "Start";
    statusText.textContent = running ? "Meeting running" : state === "ended" ? "Meeting ended" : "Ready";
    costLabel.textContent = state === "ended" ? "Total cost" : "Cost so far";
    summary.hidden = state !== "ended";
    nowCard.hidden = !running || plan === null;
    sidebarCard.hidden = !running || sidebarStart === null;
    sidebarOpen.hidden = !running || sidebarStart !== null;
    sidebarsSection.hidden = state === "ready" || sidebars.length === 0;
  }

  function sidebarChoice() {
    var checked = sidebarCard.querySelector('input[name="sidebar-earned"]:checked');
    return checked ? checked.value : null;
  }

  var EARNED_TEXT = { yes: "Earned its time", no: "Didn't earn its time" };

  function earnedText(earned) {
    return EARNED_TEXT[earned] || "Not rated";
  }

  // One finished sidebar: its note, then time, cost and verdict on one line.
  function addSidebarRow(sb) {
    var li = document.createElement("li");
    li.className = "sidebar-item";
    var what = document.createElement("p");
    what.className = "sidebar-what";
    what.textContent = sb.what;
    var meta = document.createElement("p");
    meta.className = "sidebar-meta";
    var took = document.createElement("span");
    took.textContent = formatDuration(sb.ms);
    sb.costEl = document.createElement("span");
    var verdict = document.createElement("span");
    verdict.className = "sidebar-verdict" + (sb.earned ? " is-" + sb.earned : "");
    verdict.textContent = earnedText(sb.earned);
    meta.append(took, " \u00b7 ", sb.costEl, " \u00b7 ", verdict);
    li.append(what, meta);
    sidebarList.appendChild(li);
  }

  // The meeting clock and the agenda item's clock keep running in a sidebar:
  // it is meeting time either way. Only its own clock is new.
  function beginSidebar() {
    if (startedAt === null || sidebarStart !== null) {
      return;
    }
    sidebarStart = elapsed();
    sidebarWhat.value = "";
    sidebarCard.querySelectorAll('input[name="sidebar-earned"]').forEach(function (input) {
      input.checked = false;
    });
    setState(meter.dataset.state);
    render();
    sidebarWhat.focus();
    announce.textContent = "Sidebar started.";
  }

  // The note is quick, not required: an empty one is called by its number,
  // an unanswered yes/no shows as "Not rated".
  function endSidebar() {
    if (sidebarStart === null) {
      return null;
    }
    var sb = {
      what: sidebarWhat.value.replace(/\s+/g, " ").trim() || "Sidebar " + (sidebars.length + 1),
      earned: sidebarChoice(),
      ms: elapsed() - sidebarStart,
      costEl: null
    };
    sidebarStart = null;
    sidebars.push(sb);
    addSidebarRow(sb);
    return sb;
  }

  // One line: runs of spaces, tabs or pasted line breaks become one space.
  function readPurpose() {
    return purposeInput.value.replace(/\s+/g, " ").trim();
  }

  function showPurposeError(show) {
    purposeError.hidden = !show;
    purposeInput.setAttribute("aria-invalid", show ? "true" : "false");
  }

  // A meeting can't start without a purpose: say so and put the cursor there.
  function start() {
    var purpose = readPurpose();
    if (purpose === "") {
      showPurposeError(true);
      purposeInput.focus();
      return;
    }
    showPurposeError(false);

    // Every agenda item needs a time limit; titles are optional.
    var items = readAgenda();
    var bad = items.filter(function (item) { return item.minutes === 0; })[0];
    agendaError.hidden = !bad;
    if (bad) {
      bad.input.focus();
      return;
    }
    plan = items.length === 0 ? null : {
      items: items.map(function (item) {
        return { title: item.title, limitMs: item.minutes * MS_PER_MINUTE };
      }),
      index: 0,
      itemStart: 0,
      overAnnounced: false
    };

    purposeText.textContent = purpose;
    startedAt = Date.now();
    stoppedElapsed = 0;
    hasRun = false;
    announce.textContent = "Meeting started: " + purpose + "." +
      (plan ? " " + describeItem() : "");
    setState("running");
    render();
    tickId = setInterval(render, 100);
  }

  function stop() {
    stoppedElapsed = Date.now() - startedAt; // freeze on the final time
    startedAt = null;
    clearInterval(tickId);
    tickId = null;
    hasRun = true;
    endSidebar(); // an open sidebar ends with the meeting
    setState("ended");
    var s = render();
    announce.textContent = "Meeting ended. Ran for " + formatDuration(s.ms) + ", " +
      describePeople(s).replace("/h", " an hour combined") + ". Cost " + money.format(s.cost) + "." +
      (sidebars.length ? " Sidebars: " + describeSidebars() + "." : "");
  }

  // "Item 2 of 3: Budget, 10 minutes."
  function describeItem() {
    var item = plan.items[plan.index];
    if (!item) {
      return "Agenda done.";
    }
    var minutes = item.limitMs / MS_PER_MINUTE;
    return "Item " + (plan.index + 1) + " of " + plan.items.length + ": " + item.title + ", " +
      minutes + (minutes === 1 ? " minute." : " minutes.");
  }

  // The next item's clock starts now, whatever the last one used.
  nextItem.addEventListener("click", function () {
    if (plan === null || startedAt === null || plan.index >= plan.items.length) {
      return;
    }
    plan.index += 1;
    plan.itemStart = elapsed();
    plan.overAnnounced = false;
    render();
    announce.textContent = describeItem();
    if (nextItem.hidden) {
      nowCard.focus(); // the button is gone; keep focus on the card
    }
  });

  // After a meeting, go back to Ready with an empty purpose: the next
  // meeting needs its own. The roles stay as they were.
  function reset() {
    stoppedElapsed = 0;
    hasRun = false;
    announce.textContent = "";
    purposeInput.value = "";
    showPurposeError(false);
    plan = null;
    sidebars = [];
    sidebarStart = null;
    sidebarList.textContent = "";
    nowCard.classList.remove("is-over");
    setState("ready");
    render();
    purposeInput.focus();
  }

  sidebarOpen.addEventListener("click", beginSidebar);

  sidebarEnd.addEventListener("click", function () {
    var sb = endSidebar();
    if (!sb) {
      return;
    }
    setState(meter.dataset.state);
    render();
    sidebarOpen.focus();
    announce.textContent = "Sidebar ended after " + formatDuration(sb.ms) + ": " + sb.what + ". " +
      earnedText(sb.earned) + ".";
  });

  // Same as the form: a tap on the field's padding edits it, and Enter (the
  // keyboard's Done key) closes the keyboard.
  sidebarCard.addEventListener("click", function (event) {
    if (event.target.classList.contains("field-box")) {
      sidebarWhat.focus();
    }
  });
  sidebarWhat.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      sidebarWhat.blur();
    }
  });
  sidebarWhat.addEventListener("blur", function () {
    sidebarWhat.setSelectionRange(0, 0);
  });

  toggle.addEventListener("click", function () {
    if (startedAt !== null) {
      stop();
    } else if (hasRun) {
      reset();
    } else {
      start();
    }
  });

  addRole.addEventListener("click", function () {
    var row = addRoleRow({ name: "", count: 1, rate: NEW_ROLE_RATE });
    relabel();
    render();
    row.querySelector(".role-name").focus();
  });

  addItem.addEventListener("click", function () {
    var row = addAgendaRow();
    relabelAgenda();
    row.querySelector(".item-title").focus();
  });

  // Remove a row, then put focus on the row that took its place, the one
  // above it, or the Add button, so keyboard and screen-reader users keep
  // their place.
  function onRemove(list, addButton, after) {
    list.addEventListener("click", function (event) {
      var button = event.target.closest(".remove-role");
      if (!button) {
        return;
      }
      var row = button.closest("li");
      var next = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      after();
      (next ? next.querySelector(".remove-role") : addButton).focus();
    });
  }
  onRemove(roleList, addRole, function () { relabel(); render(); });
  onRemove(agendaList, addItem, relabelAgenda);

  // A tap on a field's padding, $ or /h edits that field.
  form.addEventListener("click", function (event) {
    var box = event.target.closest(".field-box");
    if (box && event.target.tagName !== "INPUT") {
      box.querySelector("input").focus();
    }
  });

  // Firefox leaves a long title scrolled to its end after typing; show the
  // start again once the field loses focus.
  form.addEventListener("focusout", function (event) {
    if (event.target.type === "text") {
      event.target.setSelectionRange(0, 0);
    }
  });

  // Editing any field updates the cost at once, running or stopped.
  form.addEventListener("input", function (event) {
    if (event.target === purposeInput) {
      if (readPurpose() !== "") {
        showPurposeError(false);
      }
      return;
    }
    if (event.target.closest(".agenda-item")) {
      relabelAgenda();
      return;
    }
    if (event.target.classList.contains("role-name")) {
      relabel();
    }
    render();
  });
  // Enter (the keyboard's Done key) closes the keyboard and never reloads the
  // page. Buttons keep their own Enter.
  form.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && event.target.tagName === "INPUT") {
      event.preventDefault();
      event.target.blur();
    }
  });
  form.addEventListener("submit", function (event) {
    event.preventDefault();
  });

  DEFAULT_ROLES.forEach(addRoleRow);
  relabel();
  relabelAgenda();
  setState("ready");
  render();
})();
