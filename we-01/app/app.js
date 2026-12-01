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
  var peopleInput = $("people");
  var rateInput = $("rate");
  var summary = $("summary");
  var sumDuration = $("sum-duration");
  var sumPeople = $("sum-people");
  var sumCost = $("sum-cost");
  var announce = $("announce");

  var money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  var wholeMoney = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0
  });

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

  // Elapsed time comes from timestamps, not from counting ticks, so the clock
  // and the cost stay right even when a background tab throttles timers.
  function elapsed() {
    return startedAt === null ? stoppedElapsed : Date.now() - startedAt;
  }

  // Cost = people x hourly rate x elapsed hours, using the current values, so
  // a head count or rate set during the meeting applies to the whole meeting.
  // Truncated to the cent, so the shown cost only ever climbs while running.
  function snapshot() {
    var ms = elapsed();
    var people = readNumber(peopleInput, true);
    var rate = readNumber(rateInput, false);
    var cents = Math.floor(people * rate * ms / MS_PER_HOUR * 100 + 1e-6);
    return { ms: ms, people: people, rate: rate, cost: cents / 100 };
  }

  function describePeople(s) {
    var who = s.people === 1 ? "1 person" : s.people + " people";
    return who + " at " + formatRate(s.rate) + "/h";
  }

  function render() {
    var s = snapshot();
    clock.textContent = formatClock(s.ms);
    cost.textContent = money.format(s.cost);

    // Editing a field after Stop corrects the summary too.
    if (hasRun && startedAt === null) {
      sumDuration.textContent = formatDuration(s.ms);
      sumPeople.textContent = describePeople(s);
      sumCost.textContent = money.format(s.cost);
    }
    return s;
  }

  function setState(state) {
    meter.dataset.state = state;
    var running = state === "running";
    toggle.dataset.running = String(running);
    toggle.textContent = running ? "Stop" : state === "ended" ? "Start new meeting" : "Start";
    statusText.textContent = running ? "Meeting running" : state === "ended" ? "Meeting ended" : "Ready";
    costLabel.textContent = state === "ended" ? "Total cost" : "Cost so far";
    summary.hidden = state !== "ended";
  }

  function start() {
    startedAt = Date.now();
    stoppedElapsed = 0;
    hasRun = false;
    announce.textContent = "";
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
    setState("ended");
    var s = render();
    announce.textContent = "Meeting ended. Ran for " + formatDuration(s.ms) + ", " +
      describePeople(s).replace("/h", " an hour") + ". Cost " + money.format(s.cost) + ".";
  }

  toggle.addEventListener("click", function () {
    if (startedAt === null) {
      start();
    } else {
      stop();
    }
  });

  // Editing either field updates the cost at once, running or stopped.
  form.addEventListener("input", render);
  // Enter (the keyboard's Done key) closes the keyboard and never reloads the page.
  form.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      event.target.blur();
    }
  });
  form.addEventListener("submit", function (event) {
    event.preventDefault();
  });

  setState("ready");
  render();
})();
