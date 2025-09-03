/*
    PMO Focus
    Objective: Help students focus using the Pomodoro technique with a timer.
    Features:
    - Work / Short Break / Long Break modes with custom durations
    - Auto long break every N focus sessions
    - Start, Pause, Reset, Skip; keyboard shortcuts
    - Circular progress ring; status; tab title updates
    - Tasks list with completion and current-focus marker
    - Daily minutes + session count tracking; export/import JSON
    - Sound chime;
    - LocalStorage persistence
*/

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const state = {
  mode: "work", // 'work' | 'short' | 'long'
  remaining: 25 * 60,
  running: false,
  sessionCount: 0,
  todayMins: 0,
  longEvery: 4,
  durations: { work: 25 * 60, short: 5 * 60, long: 15 * 60 },
  timerId: null,
  lastTick: null,
  sound: true,
  tasks: [],
  currentTaskId: null,
};

const els = {
  chips: $$(".chip"),
  ring: $("#ring"),
  time: $("#time"),
  status: $("#status"),
  start: $("#startBtn"),
  pause: $("#pauseBtn"),
  reset: $("#resetBtn"),
  skip: $("#skipBtn"),
  workMin: $("#workMin"),
  shortMin: $("#shortMin"),
  longMin: $("#longMin"),
  longEvery: $("#longEvery"),
  soundToggle: $("#soundToggle"),
  sessionCount: $("#sessionCount"),
  todayMins: $("#todayMins"),
  taskInput: $("#taskInput"),
  addTaskBtn: $("#addTaskBtn"),
  tasks: $("#tasks"),
  dialog: $("#settingsDialog"),
  openSettings: $("#openSettings"),
  clearData: $("#clearData"),
  importData: $("#importData"),
  exportData: $("#exportData"),
  quote: $("#quote"),
};

const QUOTES = [
  "Small steps, big gains.",
  "Focus is a muscle—train it.",
  "Study the minutes; the hours will follow.",
  "Breaks aren’t quitting; they’re fueling.",
  "Deep work. Shallow distractions.",
  "Consistency beats intensity.",
];

function setMode(mode) {
  state.mode = mode;
  state.remaining = state.durations[mode];
  updateUI();
  updateChips();
  setStatus(`Ready • ${labelFor(mode)}`);
}

function labelFor(mode) {
  return mode === "work"
    ? "Focus"
    : mode === "short"
    ? "Short Break"
    : "Long Break";
}

function updateChips() {
  els.chips.forEach((c) => {
    const is = c.dataset.mode === state.mode;
    c.classList.toggle("active", is);
    c.setAttribute("aria-selected", String(is));
  });
}

function fmt(t) {
  const m = Math.floor(t / 60)
    .toString()
    .padStart(2, "0");
  const s = Math.floor(t % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

function updateRing() {
  const total = state.durations[state.mode];
  const frac = 1 - state.remaining / total;
  const deg = Math.max(0, Math.min(360, frac * 360));
  els.ring.style.setProperty("--prog", `${deg}deg`);
}

function setStatus(text) {
  els.status.textContent = text;
}

function updateTitle() {
  document.title = `${fmt(state.remaining)} — ${labelFor(
    state.mode
  )} | Pomodoro`;
}

function updateUI() {
  els.time.textContent = fmt(state.remaining);
  updateRing();
  els.sessionCount.textContent = state.sessionCount;
  els.todayMins.textContent = state.todayMins;
  updateTitle();
  localStorage.setItem("pomodoro-state", JSON.stringify(saveState()));
}

function saveState() {
  return {
    mode: state.mode,
    remaining: state.remaining,
    running: state.running,
    sessionCount: state.sessionCount,
    todayMins: state.todayMins,
    longEvery: state.longEvery,
    durations: state.durations,
    sound: state.sound,
    tasks: state.tasks,
    currentTaskId: state.currentTaskId,
    dayKey: dayKey(),
  };
}

function loadState() {
  const raw = localStorage.getItem("pomodoro-state");
  if (!raw) return;
  try {
    const data = JSON.parse(raw);
    // reset daily totals if new day
    if (data.dayKey !== dayKey()) {
      data.todayMins = 0;
    }
    Object.assign(state, data);
  } catch (e) {
    console.warn("Failed to load state", e);
  }
}

function dayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

// Timer mechanics
function start() {
  if (state.running) return;
  state.running = true;
  state.lastTick = performance.now();
  tick();
  setStatus(`Running • ${labelFor(state.mode)}`);
}

function pause() {
  state.running = false;
  if (state.timerId) {
    cancelAnimationFrame(state.timerId);
    state.timerId = null;
  }
  setStatus(`Paused • ${labelFor(state.mode)}`);
  updateUI();
}

function reset() {
  state.remaining = state.durations[state.mode];
  pause();
  setStatus(`Ready • ${labelFor(state.mode)}`);
  updateUI();
}

function tick(ts) {
  if (!state.running) return;
  const now = ts || performance.now();
  const dt = (now - state.lastTick) / 1000; // seconds
  state.lastTick = now;
  state.remaining -= dt;
  if (state.remaining <= 0) {
    state.remaining = 0;
    finishSession();
    return;
  }
  updateUI();
  state.timerId = requestAnimationFrame(tick);
}

function finishSession() {
  vibrate();
  chime();
  // accumulate minutes if focus session
  if (state.mode === "work") {
    state.sessionCount += 1;
    state.todayMins += Math.round(state.durations.work / 60);
  }
  updateUI();
  // Auto-switch
  if (state.mode === "work") {
    const next = state.sessionCount % state.longEvery === 0 ? "long" : "short";
    switchMode(next);
  } else {
    switchMode("work");
  }
  setStatus(`Ready • ${labelFor(state.mode)}`);
}

function switchMode(next) {
  state.mode = next;
  state.remaining = state.durations[next];
  state.running = false;
  updateChips();
  updateUI();
}

function skip() {
  pause();
  finishSession();
}

// Notifications
function vibrate() {
  if ("vibrate" in navigator) navigator.vibrate([120, 60, 120]);
}

function chime() {
  if (!state.sound) return;
  try {
    tone(880, 0.07);
    setTimeout(() => tone(660, 0.12), 120);
  } catch (_) {}
}

function tone(freq, duration) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = "sine";
  o.frequency.value = freq;
  o.connect(g);
  g.connect(ctx.destination);
  g.gain.setValueAtTime(0.001, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  o.start();
  o.stop(ctx.currentTime + duration + 0.02);
}

// Tasks
function renderTasks() {
  els.tasks.innerHTML = "";
  state.tasks.forEach((t) => {
    const div = document.createElement("div");
    div.className = "task" + (t.done ? " done" : "");
    div.innerHTML = `
          <input type="checkbox" ${
            t.done ? "checked" : ""
          } aria-label="Mark done">
          <div style="display:grid">
            <div style="font-weight:600">${escapeHtml(t.title)}</div>
            ${
              state.currentTaskId === t.id
                ? '<div class="small">Currently focusing</div>'
                : ""
            }
          </div>
          <div class="kebab" title="Options" aria-label="Task options">⋯</div>
        `;
    const [cb, titleEl, kebab] = [
      div.children[0],
      div.children[1],
      div.children[2],
    ];
    cb.addEventListener("change", () => {
      t.done = cb.checked;
      updateUI();
      renderTasks();
    });
    titleEl.addEventListener("click", () => {
      state.currentTaskId = state.currentTaskId === t.id ? null : t.id;
      renderTasks();
      updateUI();
    });
    kebab.addEventListener("click", (e) => openTaskMenu(e.currentTarget, t));
    els.tasks.appendChild(div);
  });
}

function openTaskMenu(anchor, task) {
  const menu = document.createElement("div");
  Object.assign(menu.style, {
    position: "absolute",
    background: "var(--panel)",
    border: "1px solid rgba(255,255,255,.14)",
    padding: "6px",
    borderRadius: "10px",
    boxShadow: "var(--shadow)",
    zIndex: 1000,
  });
  menu.innerHTML = `
        <button class="btn" style="display:block; width:180px; margin:4px 0">Rename</button>
        <button class="btn" style="display:block; width:180px; margin:4px 0">Delete</button>
      `;
  document.body.appendChild(menu);
  const rect = anchor.getBoundingClientRect();
  menu.style.left = rect.left - 150 + "px";
  menu.style.top = rect.bottom + 6 + window.scrollY + "px";
  const [renameBtn, delBtn] = menu.querySelectorAll("button");
  renameBtn.onclick = () => {
    const t = prompt("Rename task", task.title);
    if (t) {
      task.title = t;
      updateUI();
      renderTasks();
    }
    close();
  };
  delBtn.onclick = () => {
    state.tasks = state.tasks.filter((x) => x.id !== task.id);
    if (state.currentTaskId === task.id) state.currentTaskId = null;
    updateUI();
    renderTasks();
    close();
  };
  function close() {
    document.body.removeChild(menu);
  }
  setTimeout(() => {
    document.addEventListener("click", function onDoc(e) {
      if (!menu.contains(e.target)) {
        close();
        document.removeEventListener("click", onDoc);
      }
    });
  }, 0);
}

function addTask(title) {
  if (!title.trim()) return;
  state.tasks.push({
    id: crypto.randomUUID(),
    title: title.trim(),
    done: false,
  });
  renderTasks();
  updateUI();
}

function escapeHtml(s) {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[c])
  );
}

// Settings bindings
function bindSettings() {
  // quick inputs
  ["workMin", "shortMin", "longMin", "longEvery"].forEach((id) => {
    els[id].addEventListener("input", () => {
      state.durations.work = +els.workMin.value * 60;
      state.durations.short = +els.shortMin.value * 60;
      state.durations.long = +els.longMin.value * 60;
      state.longEvery = Math.max(2, Math.min(12, +els.longEvery.value || 4));
      // If current mode changed duration, update remaining proportionally if running, else reset to full
      if (state.running) {
        const total = state.durations[state.mode];
        state.remaining = Math.min(state.remaining, total);
      } else {
        state.remaining = state.durations[state.mode];
      }
      updateUI();
    });
  });

  els.soundToggle.addEventListener("change", () => {
    state.sound = els.soundToggle.checked;
    updateUI();
  });

  // dialog
  els.openSettings.addEventListener("click", () => {
    els.dialog.showModal();
  });

  els.clearData.addEventListener("click", () => {
    if (confirm("Reset all settings, tasks, and stats?")) {
      localStorage.removeItem("pomodoro-state");
      location.reload();
    }
  });

  els.importData.addEventListener("click", () => {
    const text = prompt("Paste previously exported JSON:");
    if (!text) return;
    try {
      const data = JSON.parse(text);
      localStorage.setItem("pomodoro-state", JSON.stringify(data));
      location.reload();
    } catch (e) {
      alert("Invalid JSON.");
    }
  });

  els.exportData.addEventListener("click", (e) => {
    e.preventDefault();
    const data =
      localStorage.getItem("pomodoro-state") || JSON.stringify(saveState());
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pomodoro-stats.json";
    a.click();
    URL.revokeObjectURL(url);
  });
}

// Quotes
function rotateQuote() {
  els.quote.textContent = QUOTES[Math.floor(Math.random() * QUOTES.length)];
}

// Init
function init() {
  loadState();
  // apply to inputs
  els.workMin.value = Math.round(state.durations.work / 60);
  els.shortMin.value = Math.round(state.durations.short / 60);
  els.longMin.value = Math.round(state.durations.long / 60);
  els.longEvery.value = state.longEvery;
  els.soundToggle.checked = state.sound;
  updateUI();
  updateChips();
  renderTasks();
  rotateQuote();
  setInterval(rotateQuote, 12000);
  bindSettings();
  // mode chip clicks
  els.chips.forEach((c) =>
    c.addEventListener("click", () => {
      switchMode(c.dataset.mode);
      setStatus(`Ready • ${labelFor(state.mode)}`);
    })
  );
  // controls
  els.start.addEventListener("click", start);
  els.pause.addEventListener("click", pause);
  els.reset.addEventListener("click", reset);
  els.skip.addEventListener("click", skip);
  // tasks
  els.addTaskBtn.addEventListener("click", () => addTask(els.taskInput.value));
  els.taskInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      addTask(els.taskInput.value);
      els.taskInput.value = "";
    }
  });
  // keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
    if (e.code === "Space") {
      e.preventDefault();
      state.running ? pause() : start();
    }
    if (e.key === "r" || e.key === "R") {
      reset();
    }
    if (e.key === "n" || e.key === "N") {
      skip();
    }
    if (["1", "2", "3"].includes(e.key)) {
      switchMode(["work", "short", "long"][+e.key - 1]);
      setStatus(`Ready • ${labelFor(state.mode)}`);
    }
  });
  // visibility: reduce timer drift when tab hidden
  document.addEventListener("visibilitychange", () => {
    if (state.running) state.lastTick = performance.now();
  });
}

init();
