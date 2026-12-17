"use strict";

const storageKey = "habit-rpg-board-v1";
const xpPerLevel = 100;
const goldPerHabit = 5;
const defaults = [
  { id: "sport", name: "运动 30 分钟", xp: 30, icon: "sport" },
  { id: "book", name: "阅读 20 分钟", xp: 20, icon: "book" },
  { id: "focus", name: "专注工作 1 小时", xp: 35, icon: "focus" },
  { id: "sleep", name: "早睡不刷手机", xp: 25, icon: "sleep" },
];

const equipment = {
  sword: { name: "光剑", cost: 5 },
  hat: { name: "法师帽", cost: 10 },
  shield: { name: "护盾", cost: 5 },
};

function localDay(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const dayOfMonth = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${dayOfMonth}`;
}

function shiftDay(day, offset) {
  const date = new Date(day + "T12:00:00");
  date.setDate(date.getDate() + offset);
  return localDay(date);
}

function readSave(raw, today) {
  const saved = raw === null ? { habits: defaults, checks: {} } : JSON.parse(raw);
  if (!Array.isArray(saved?.habits) || !saved.checks || typeof saved.checks !== "object") {
    throw new Error("无法识别的存档");
  }
  const ids = new Set(saved.habits.map((habit) => habit.id));
  if (!saved.habits.every((habit) => typeof habit.name === "string" && Number.isInteger(habit.xp))) {
    throw new Error("习惯数据不完整");
  }
  const checks = {};
  for (const [date, done] of Object.entries(saved.checks)) {
    if (!Array.isArray(done)) throw new Error("打卡数据不完整");
    checks[date] = [...new Set(done.filter((id) => ids.has(id)))];
  }
  const owned = [...new Set(saved.owned ?? [])].filter((id) => Object.hasOwn(equipment, id));
  return {
    habits: saved.habits,
    checks,
    owned,
    equipped: owned.includes(saved.equipped) ? saved.equipped : null,
    showExamples: saved.showExamples ?? true,
    // Demonstration cells stay before the first real day, even after midnight.
    startedOn: saved.startedOn ?? [today, ...Object.keys(checks)].sort()[0],
  };
}

function stats(state, day) {
  const rewards = new Map(state.habits.map(({ id, xp }) => [id, xp]));
  let totalXp = 0;
  let gold = 0;
  for (const ids of Object.values(state.checks)) {
    for (const id of ids) {
      totalXp += rewards.get(id);
      gold += goldPerHabit;
    }
  }
  for (const id of state.owned) gold -= equipment[id].cost;

  let streak = 0;
  let date = state.checks[day]?.length ? day : shiftDay(day, -1);
  while (state.checks[date]?.length) {
    streak++;
    date = shiftDay(date, -1);
  }
  return { level: 1 + Math.floor(totalXp / xpPerLevel), xp: totalXp % xpPerLevel, gold, streak };
}

function historyDays(state, today) {
  const samples = [3, 4, 2, 1, 3, 0, 4, 2, 1, 0, 3, 1, 2, 4];
  const examples = new Map(samples.map((count, index) => [shiftDay(state.startedOn, -1 - index), count]));
  return Array.from({ length: 30 }, (_, index) => {
    const date = shiftDay(today, index - 29);
    const example = date < today && !state.checks[date] && !!examples.get(date);
    const count = example && state.showExamples ? examples.get(date) : state.checks[date]?.length ?? 0;
    return { date, count, example };
  });
}

const byId = (id) => document.getElementById(id);
const list = byId("habit-list");
const shop = byId("shop-list");
const heatmap = byId("heatmap");
const dayTip = byId("day-tip");
const examples = byId("examples");
const notice = byId("notice");
const celebration = byId("celebration");
const undoDialog = byId("undo-dialog");
const habitDialog = byId("habit-dialog");
const form = byId("habit-form");
const nameInput = byId("habit-name");
const formError = byId("form-error");
const calendar = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric", month: "long", day: "numeric", weekday: "long",
});
let day = localDay();
let state;
let lastSave;
let midnightTimer;
let noticeTimer;
let celebrationTimer;

function notify(message, silent = false) {
  clearTimeout(noticeTimer);
  if (habitDialog.open && !silent) {
    formError.textContent = message;
    return;
  }
  notice.classList.toggle("visually-hidden", silent);
  notice.textContent = message;
  noticeTimer = setTimeout(() => { notice.textContent = ""; }, 2500);
}

function storageError(message) {
  byId("save-status").textContent = "存档不可用";
  byId("save-status").classList.add("error");
  notify(message);
}

function loadState() {
  try {
    const raw = localStorage.getItem(storageKey);
    state = readSave(raw, day);
    lastSave = raw;
    if (raw !== JSON.stringify(state)) saveState(state);
  } catch {
    lastSave = undefined;
    state ??= readSave(null, day);
    storageError("无法读取本地存档，请检查浏览器存储设置。");
  }
}

function saveState(next) {
  try {
    if (lastSave === undefined) throw new Error("存档不可用");
    // An older tab must not overwrite a purchase or a check-in from another tab.
    if (localStorage.getItem(storageKey) !== lastSave) {
      syncBoard();
      notify("其他页面已更新存档，请重试。");
      return false;
    }
    const serialized = JSON.stringify(next);
    localStorage.setItem(storageKey, serialized);
    lastSave = serialized;
    state = next;
    byId("save-status").textContent = "本地自动存档";
    byId("save-status").classList.remove("error");
    return true;
  } catch {
    storageError("保存失败，请检查浏览器的本地存储空间和权限。");
    return false;
  }
}

function renderHabits() {
  const template = byId("habit-template");
  list.replaceChildren(...state.habits.map((habit) => {
    const row = template.content.firstElementChild.cloneNode(true);
    drawSprite(row.querySelector(".habit-icon"), habit.icon);
    drawSprite(row.querySelector(".reward-coins canvas"), "coin");
    row.querySelector(".habit-name").textContent = habit.name;
    row.querySelector(".reward-xp").textContent = `+${habit.xp} XP`;
    row.querySelector(".reward-coins span").textContent = `+${goldPerHabit}`;
    const box = row.querySelector("input");
    box.value = habit.id;
    box.setAttribute("aria-label", habit.name);
    box.addEventListener("change", () => toggleHabit(habit, box));
    return row;
  }));
}

function createShop() {
  const template = byId("item-template");
  for (const [id, item] of Object.entries(equipment)) {
    const row = template.content.firstElementChild.cloneNode(true);
    row.dataset.item = id;
    row.querySelector("img").src = `assets/${id}.png`;
    row.querySelector("h3").textContent = item.name;
    drawSprite(row.querySelector("canvas"), "coin");
    row.querySelector("button").addEventListener("click", (event) => useItem(id, event.currentTarget));
    shop.append(row);
  }
}

function renderShop() {
  for (const row of shop.children) {
    const id = row.dataset.item;
    const { name, cost } = equipment[id];
    const active = state.equipped === id;
    const owned = state.owned.includes(id);
    const button = row.querySelector("button");
    row.classList.toggle("owned", owned);
    row.classList.toggle("equipped", active);
    row.querySelector("canvas").hidden = owned;
    row.querySelector(".price span").textContent = owned ? (active ? "已装备" : "已拥有") : cost;
    button.textContent = owned ? (active ? "卸下" : "装备") : "购买";
    button.setAttribute("aria-label", owned ? button.textContent + name : `购买${name}，${cost} 枚金币`);
  }
  const gear = byId("gear");
  gear.hidden = !state.equipped;
  byId("portrait").dataset.gear = state.equipped ?? "";
  if (state.equipped) {
    gear.src = `assets/${state.equipped}.png`;
    gear.alt = `已装备${equipment[state.equipped].name}`;
  }
}

function renderHistory() {
  const days = historyDays(state, day);
  examples.checked = state.showExamples;
  examples.parentElement.hidden = !days.some((entry) => entry.example);
  const shortDate = (date) => date.slice(5).replace("-", "/");
  byId("start-date").textContent = shortDate(days[0].date);
  byId("mid-date").textContent = shortDate(days[14].date);
  days.forEach(({ date, count, example }, index) => {
    const cell = heatmap.children[index];
    const dateLabel = date === day ? "今天" : shortDate(date);
    const suffix = example && state.showExamples ? "（示例）" : "";
    cell.dataset.grade = Math.min(count, 4);
    cell.dataset.date = date;
    cell.setAttribute("aria-label", `${dateLabel} · 完成 ${count} 项${suffix}`);
    if (date === day) cell.setAttribute("aria-current", "date");
  });
  dayTip.hidden = true;
}

function refresh() {
  const { level, xp, gold, streak } = stats(state, day);
  const done = new Set(state.checks[day] ?? []);
  byId("today").dateTime = day;
  byId("today").textContent = calendar.format(new Date(day + "T12:00:00")).replace(/\s*星期/, " 星期");
  byId("level").textContent = `Lv.${level}`;
  byId("xp").value = xp;
  byId("xp-text").textContent = `${xp} / ${xpPerLevel}`;
  byId("gold").textContent = gold;
  byId("balance").textContent = gold;
  byId("streak").textContent = streak;
  byId("quest-count").textContent = `${done.size} / ${state.habits.length}`;
  for (const box of list.querySelectorAll("input")) box.checked = done.has(box.value);
  renderShop();
  renderHistory();
}

function syncBoard() {
  undoDialog.close();
  clearEffects();
  loadState();
  renderHabits();
  refresh();
}

function clearEffects() {
  clearTimeout(celebrationTimer);
  celebration.hidden = true;
  document.querySelectorAll(".reward-pop").forEach((reward) => reward.remove());
}

function floatReward(habit, box, leveledUp) {
  const reward = document.createElement("div");
  reward.className = "reward-pop";
  reward.setAttribute("aria-hidden", "true");
  const xp = document.createElement("span");
  const coins = document.createElement("span");
  xp.textContent = `+${habit.xp} XP`;
  coins.textContent = `+${goldPerHabit} 金币`;
  reward.append(xp, coins);
  if (leveledUp) {
    celebration.querySelector(".level-banner").append(reward);
  } else {
    const rect = box.closest(".habit").getBoundingClientRect();
    reward.style.top = `${Math.max(88, Math.min(innerHeight - 28, rect.top + rect.height / 2))}px`;
    reward.style.left = `${rect.left + rect.width / 2}px`;
    document.body.append(reward);
  }
  setTimeout(() => reward.remove(), leveledUp ? 1900 : 1300);
}

function celebrate(level) {
  byId("new-level").textContent = `Lv.${level}`;
  if (!celebration.querySelector("i")) {
    for (let i = 0; i < 38; i++) {
      const spark = document.createElement("i");
      spark.style.left = Math.random() * 100 + "%";
      spark.style.animationDelay = Math.random() * 0.45 + "s";
      spark.style.setProperty("--drift", Math.round(Math.random() * 160 - 80) + "px");
      celebration.append(spark);
    }
  }
  celebration.hidden = false;
  celebration.getAnimations({ subtree: true }).forEach((motion) => { motion.currentTime = 0; });
  celebrationTimer = setTimeout(() => { celebration.hidden = true; }, 1900);
}

function toggleHabit(habit, box) {
  const checked = box.checked;
  const today = localDay();
  if (today !== day) {
    refreshDay();
    notify("新的一天开始了，请重新打卡。");
    return;
  }
  const done = new Set(state.checks[day] ?? []);
  if (done.has(habit.id) === checked) return;
  const previous = stats(state, day);
  if (checked) done.add(habit.id);
  else done.delete(habit.id);

  const next = { ...state, checks: { ...state.checks, [day]: [...done] } };
  if (done.size === 0) delete next.checks[day];

  function commit() {
    if (!saveState(next)) {
      box.checked = !checked;
      return;
    }
    refresh();
    const { level } = stats(state, day);
    const leveledUp = level > previous.level;
    if (!checked || leveledUp || !celebration.hidden) clearEffects();
    if (!checked) {
      notify(`已撤销「${habit.name}」的打卡。`);
      return;
    }
    floatReward(habit, box, leveledUp);
    if (leveledUp) celebrate(level);
    const gain = `获得 ${habit.xp} XP 和 ${goldPerHabit} 金币。`;
    notify(leveledUp ? gain + `已升至 Lv.${level}！` : gain, true);
  }

  if (!checked && previous.gold < goldPerHabit) {
    // A single purchase always covers at least one check-in.
    const last = state.owned.at(-1);
    const item = equipment[last];
    box.checked = true;
    next.owned = state.owned.slice(0, -1);
    if (next.equipped === last) next.equipped = null;
    byId("undo-message").textContent =
      `金币已使用。撤销「${habit.name}」将退回最近购买的${item.name}，返还 ${item.cost} 枚金币，再扣回打卡奖励 ${goldPerHabit} 枚金币和 ${habit.xp} XP。`;
    byId("confirm-undo").onclick = () => {
      undoDialog.close();
      commit();
    };
    undoDialog.showModal();
    return;
  }
  commit();
}

function useItem(id, button) {
  const item = equipment[id];
  const owned = state.owned.includes(id);
  const equipped = state.equipped === id ? null : id;
  const shortage = item.cost - stats(state, day).gold;
  if (!owned && shortage > 0) {
    notify(`还差 ${shortage} 枚金币，完成 ${Math.ceil(shortage / goldPerHabit)} 项习惯即可购买${item.name}。`);
    return;
  }
  const inventory = owned ? state.owned : [...state.owned, id];
  if (!saveState({ ...state, owned: inventory, equipped })) return;
  refresh();
  const action = owned ? (equipped ? "已装备" : "已卸下") : "已购买并装备";
  notify(action + item.name);
  const portrait = byId("portrait");
  if (portrait.getBoundingClientRect().top < 0) {
    const preview = portrait.cloneNode(true);
    preview.removeAttribute("id");
    preview.querySelector(".gear").removeAttribute("id");
    preview.setAttribute("aria-hidden", "true");
    preview.classList.toggle("above", button.getBoundingClientRect().top > innerHeight / 2);
    notice.prepend(preview);
  }
}

byId("open-habit").addEventListener("click", () => {
  form.reset();
  formError.textContent = "";
  form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
  notice.textContent = "";
  nameInput.setCustomValidity("");
  habitDialog.showModal();
});
for (const button of document.querySelectorAll("[data-cancel]")) {
  button.addEventListener("click", () => button.closest("dialog").close());
}
form.addEventListener("invalid", (event) => {
  event.preventDefault();
  const field = event.target;
  if (field !== form.querySelector(":invalid")) return;
  field.setAttribute("aria-invalid", "true");
  formError.textContent = field === nameInput ? "请输入习惯名称。" : "经验奖励需填写 1 到 100 之间的整数。";
  field.focus();
}, true);
form.addEventListener("input", (event) => {
  event.target.setCustomValidity("");
  event.target.removeAttribute("aria-invalid");
  formError.textContent = "";
}, true);
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = nameInput.value.trim();
  if (!name) {
    nameInput.setCustomValidity("请输入习惯名称。");
    nameInput.reportValidity();
    return;
  }
  const habit = { id: crypto.randomUUID(), name, xp: byId("habit-xp").valueAsNumber, icon: "custom" };
  if (!saveState({ ...state, habits: [...state.habits, habit] })) return;
  habitDialog.close();
  renderHabits();
  refresh();
  const added = list.lastElementChild;
  added.querySelector("input").focus({ preventScroll: true });
  added.scrollIntoView({ block: "nearest" });
  notify(`已添加「${name}」。`);
});

function showDay(cell) {
  const rect = cell.getBoundingClientRect();
  dayTip.textContent = cell.getAttribute("aria-label");
  dayTip.hidden = false;
  const edge = dayTip.offsetWidth / 2 + 8;
  const x = Math.min(innerWidth - edge, Math.max(edge, rect.left + rect.width / 2));
  dayTip.style.left = `${x}px`;
  const above = rect.top - 9;
  dayTip.style.top = `${above >= dayTip.offsetHeight ? above : rect.bottom + 9 + dayTip.offsetHeight}px`;
}

for (let index = 0; index < 30; index++) {
  const cell = document.createElement("button");
  cell.type = "button";
  cell.tabIndex = index === 29 ? 0 : -1;
  cell.addEventListener("pointerenter", () => showDay(cell));
  cell.addEventListener("focus", () => {
    heatmap.querySelector('[tabindex="0"]').tabIndex = -1;
    cell.tabIndex = 0;
    showDay(cell);
  });
  cell.addEventListener("click", () => showDay(cell));
  heatmap.append(cell);
}
heatmap.addEventListener("keydown", (event) => {
  const index = [...heatmap.children].indexOf(event.target);
  const columns = getComputedStyle(heatmap).gridTemplateColumns.split(" ").length;
  const moves = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
  if (event.key === "Escape") dayTip.hidden = true;
  if (!Object.hasOwn(moves, event.key)) return;
  event.preventDefault();
  const target = heatmap.children[index + moves[event.key]];
  if (target) target.focus();
});
function hideTip() {
  dayTip.hidden = true;
}
heatmap.addEventListener("pointerleave", (event) => {
  if (event.pointerType !== "touch") hideTip();
});
heatmap.addEventListener("focusout", hideTip);
window.addEventListener("scroll", hideTip, { passive: true });
window.addEventListener("resize", hideTip);
document.addEventListener("pointerdown", (event) => {
  if (!heatmap.contains(event.target)) hideTip();
});
examples.addEventListener("change", () => {
  saveState({ ...state, showExamples: examples.checked });
  renderHistory();
});

function refreshDay() {
  const now = new Date();
  const today = localDay(now);
  if (today !== day) {
    day = today;
    undoDialog.close();
    clearEffects();
    refresh();
  }
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  clearTimeout(midnightTimer);
  midnightTimer = setTimeout(refreshDay, tomorrow - now);
}

window.addEventListener("focus", refreshDay);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshDay();
});
window.addEventListener("storage", (event) => {
  if (event.key === storageKey || event.key === null) syncBoard();
});
createShop();
syncBoard();
refreshDay();
