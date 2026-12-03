/* app.js — 两个视图：
   本月在征：读 data/contests.json，按截止日排好，能筛、能标记。
   全年惯例：读 data/calendar.json，按往届截止月份排成一年，从本月开始往后数。
   标记只存在这台设备的 localStorage 里，按比赛 id 记。
*/

const SOON_DAYS = 21;
const MARKS = ["想投", "已投", "不投"];
const MARK_KEY = "zhengwen-marks";
const FILTER_KEY = "zhengwen-filters";

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let data = null;
let cal = { items: [] };
let jr = { items: [] };
let view = load("zhengwen-view", "now");
let marks = load(MARK_KEY, {});
let filters = Object.assign({ lang: "全部", region: "全部", genre: "全部", mark: "全部", hideNo: true, showPast: false }, load(FILTER_KEY, {}));
const open = new Set();

const langOf = c => c.lang || "中文";

function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }
function save(k, v) { localStorage.setItem(k, JSON.stringify(v)); }

function today() {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}
function daysLeft(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round((new Date(y, m - 1, d) - today()) / 864e5);
}
function leftText(n) {
  if (n < 0) return "已截止";
  if (n === 0) return "今天截止";
  return `还剩 ${n} 天`;
}

async function init() {
  try {
    const r = await fetch("data/contests.json", { cache: "no-cache" });
    data = await r.json();
  } catch {
    $("#meta").textContent = "数据读不到，检查网络后刷新。";
    $("#list").innerHTML = "";
    return;
  }
  try {
    const r = await fetch("data/calendar.json", { cache: "no-cache" });
    if (r.ok) cal = await r.json();
  } catch { /* 年历读不到就只显示本月 */ }
  try {
    const r = await fetch("data/journals.json", { cache: "no-cache" });
    if (r.ok) jr = await r.json();
  } catch { /* 刊物读不到就空着 */ }
  data.contests.forEach(c => { c._left = daysLeft(c.deadline); });
  data.contests.sort((a, b) => a.deadline.localeCompare(b.deadline) || a.name.localeCompare(b.name));
  renderViews();
  renderFilters();
  render();
  renderExtras();
}

function renderViews() {
  document.querySelectorAll("#views .view").forEach(b => {
    b.setAttribute("aria-pressed", b.dataset.view === view);
    b.onclick = () => { view = b.dataset.view; save("zhengwen-view", view); renderViews(); renderFilters(); render(); };
  });
  document.body.dataset.view = view;
}

function renderFilters() {
  const pool = view === "year" ? cal.items : view === "journals" ? jr.items : data.contests;
  const regions = [...new Set(pool.map(c => c.region).filter(Boolean))];
  const genres = [...new Set(pool.flatMap(c => c.genres))];
  const langs = [...new Set(pool.map(langOf))];
  const rows = {
    lang: ["全部", ...langs],
    region: ["全部", ...regions],
    genre: ["全部", ...genres],
    mark: ["全部", "未标记", ...MARKS]
  };
  $('.row[data-key="lang"]').hidden = langs.length < 2;
  for (const [key, opts] of Object.entries(rows)) {
    if (!opts.includes(filters[key])) filters[key] = "全部";
    const row = $(`.row[data-key="${key}"]`);
    row.querySelectorAll(".chip").forEach(b => b.remove());
    for (const o of opts) {
      const b = document.createElement("button");
      b.className = "chip";
      b.textContent = o;
      b.setAttribute("aria-pressed", filters[key] === o);
      b.onclick = () => { filters[key] = o; save(FILTER_KEY, filters); renderFilters(); render(); };
      row.append(b);
    }
  }
  const opts = $('.row[data-key="opts"]');
  opts.querySelectorAll(".chip").forEach(b => b.remove());
  for (const [k, label] of [["hideNo", "隐藏不投"], ["showPast", "显示已截止"]]) {
    const b = document.createElement("button");
    b.className = "chip";
    b.textContent = label;
    b.setAttribute("aria-pressed", !!filters[k]);
    b.onclick = () => { filters[k] = !filters[k]; save(FILTER_KEY, filters); renderFilters(); render(); };
    opts.append(b);
  }
}

function visible(c) {
  const m = marks[c.id] || "";
  if (!filters.showPast && c._left < 0) return false;
  if (filters.hideNo && m === "不投" && filters.mark !== "不投") return false;
  if (filters.lang !== "全部" && langOf(c) !== filters.lang) return false;
  if (filters.region !== "全部" && c.region !== filters.region) return false;
  if (filters.genre !== "全部" && !c.genres.includes(filters.genre)) return false;
  if (filters.mark === "未标记" && m) return false;
  if (MARKS.includes(filters.mark) && m !== filters.mark) return false;
  return true;
}

function render() {
  if (view === "year") return renderYear();
  if (view === "journals") return renderJournals();
  const all = data.contests;
  const live = all.filter(c => c._left >= 0);
  const soon = live.filter(c => c._left <= SOON_DAYS).length;
  const past = all.length - live.length;
  const upd = data.updated ? `${data.updated} 整理` : "还没整理过";
  $("#meta").innerHTML = `${upd} · 在征 <span class="n">${live.length}</span> 个 · 三周内截止 <span class="${soon ? "soon" : "n"}">${soon}</span> 个` + (past ? ` · 已截止 ${past} 个` : "");

  const shown = all.filter(visible);
  const list = $("#list");
  list.innerHTML = shown.map((c, i) => card(c, i)).join("");
  const empty = $("#empty");
  empty.hidden = shown.length > 0;
  empty.textContent = all.length ? "这组筛选下没有比赛。" : (data.summary || "还没有数据。");

  list.querySelectorAll(".head").forEach(h => h.onclick = () => {
    const id = h.closest(".item").dataset.id;
    open.has(id) ? open.delete(id) : open.add(id);
    h.closest(".item").classList.toggle("open");
    h.setAttribute("aria-expanded", open.has(id));
  });
  list.querySelectorAll(".marks .chip").forEach(b => b.onclick = () => {
    const id = b.closest(".item").dataset.id;
    marks[id] === b.textContent ? delete marks[id] : (marks[id] = b.textContent);
    save(MARK_KEY, marks);
    render();
  });
}

function card(c, i) {
  const m = marks[c.id] || "";
  const tags = [];
  const isSoon = c._left >= 0 && c._left <= SOON_DAYS;
  if (isSoon) tags.push(`<span class="tag soon">即将截止</span>`);
  if (c.status === "待确认") tags.push(`<span class="tag">待确认</span>`);
  if (c.essay_style) tags.push(`<span class="tag">命题/现场</span>`);
  if (m) tags.push(`<span class="tag">${esc(m)}</span>`);
  const [y, mo, d] = c.deadline.split("-");

  const rows = [
    ["截止", `${esc(c.deadline)}（${esc(c.deadline_tz)}）`],
    ["主办", esc(c.organizer)],
    ["资格", esc(c.eligibility)],
    c.status === "待确认" ? ["待确认", `<span class="warn">${esc(c.pending_reason)}</span>`] : null,
    ["文类字数", esc(c.length)],
    ["文字", esc(c.script)],
    ["投稿", esc(c.submit)],
    ["奖金", esc(c.prize)],
    c.fee ? ["报名费", esc(c.fee)] : null,
    ["AI", esc(c.ai)],
    c.essay_style ? ["注意", `<span class="warn">${esc(c.essay_note || "命题作文或限时现场写作")}</span>`] : null,
    c.notes ? ["备注", esc(c.notes)] : null,
    ["链接", `<a href="${esc(c.link)}" target="_blank" rel="noopener">${esc(c.link)}</a>`]
  ].filter(Boolean);

  return `<li class="item${open.has(c.id) ? " open" : ""}${m === "不投" ? " dim" : ""}${isSoon ? " soon" : ""}" data-id="${esc(c.id)}" style="--i:${Math.min(i, 12)}">
    <button class="head" aria-expanded="${open.has(c.id)}">
      <span class="date"><span class="md">${+mo}.${+d}</span><span class="y">${y}</span></span>
      <span>
        <span class="name">${esc(c.name)}<span class="tags">${tags.join("")}</span></span>
        <span class="line"><span class="left">${leftText(c._left)}</span> · ${esc(c.region)} · ${esc(c.genres.join("、"))} · ${esc(c.script)}</span>
      </span>
    </button>
    <div class="body"><div><div class="body-in">
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
      <div class="marks">${MARKS.map(x => `<button class="chip" aria-pressed="${m === x}">${x}</button>`).join("")}</div>
    </div></div></div>
  </li>`;
}

function renderExtras() {
  const up = $("#upcoming");
  if (data.upcoming.length) {
    up.hidden = false;
    up.querySelector("ul").innerHTML = data.upcoming.map(u =>
      `<li>${u.link ? `<a href="${esc(u.link)}" target="_blank" rel="noopener">${esc(u.name)}</a>` : esc(u.name)}
        <span class="line">${esc(u.expected)} · ${esc(u.basis)}</span></li>`).join("");
  }
  const ex = $("#excluded");
  if (data.excluded?.length) {
    ex.hidden = false;
    ex.querySelector("ul").innerHTML = data.excluded.map(e =>
      `<li>${esc(e.name)}<span class="line">${esc(e.reason)}</span></li>`).join("");
  }
  const src = $("#sources");
  if (data.sources.length) {
    src.hidden = false;
    src.querySelector("ul").innerHTML = data.sources.map(s => {
      const url = typeof s === "string" ? s : s.url;
      const title = typeof s === "string" ? s : (s.title || s.url);
      return `<li><a href="${esc(url)}" target="_blank" rel="noopener">${esc(title)}</a></li>`;
    }).join("");
  }
}

/* ---------- 全年惯例 ---------- */

const MONTHS = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];

function inWindow(c, m) {
  if (!c.open_month || !c.close_month) return false;
  return c.open_month <= c.close_month
    ? m >= c.open_month && m <= c.close_month
    : m >= c.open_month || m <= c.close_month;
}

function renderYear() {
  const now = new Date().getMonth() + 1;
  const items = cal.items.filter(c =>
    (filters.lang === "全部" || langOf(c) === filters.lang) &&
    (filters.region === "全部" || c.region === filters.region) &&
    (filters.genre === "全部" || c.genres.includes(filters.genre)));
  const live = cal.items.filter(c => inWindow(c, now)).length;
  $("#meta").innerHTML = `每年固定的比赛 <span class="n">${cal.items.length}</span> 个 · 按往届截止月份排，从本月往后数 · 现在在征 <span class="${live ? "soon" : "n"}">${live}</span> 个`;

  const order = Array.from({ length: 12 }, (_, i) => ((now - 1 + i) % 12) + 1);
  const groups = order.map(m => [m, items.filter(c => c.close_month === m)]).filter(([, g]) => g.length);
  const unknown = items.filter(c => !c.close_month);
  let i = 0;
  const html = groups.map(([m, g]) => `
    <li class="month${m === now ? " current" : ""}"><span>${MONTHS[m - 1]}截止</span>${m === now ? '<span class="hint">本月</span>' : ""}</li>
    ${g.map(c => yearCard(c, now, i++)).join("")}`).join("")
    + (unknown.length ? `<li class="month"><span>时间未定</span></li>${unknown.map(c => yearCard(c, now, i++)).join("")}` : "");

  const list = $("#list");
  list.innerHTML = html;
  const empty = $("#empty");
  empty.hidden = items.length > 0;
  empty.textContent = cal.items.length ? "这组筛选下没有比赛。" : "年历还没有数据。";
  list.querySelectorAll(".head").forEach(h => h.onclick = () => {
    const id = h.closest(".item").dataset.id;
    open.has(id) ? open.delete(id) : open.add(id);
    h.closest(".item").classList.toggle("open");
    h.setAttribute("aria-expanded", open.has(id));
  });
}

function yearCard(c, now, i) {
  const live = inWindow(c, now);
  const tags = [];
  if (live) tags.push(`<span class="tag soon">现在在征</span>`);
  if (c.status === "待确认") tags.push(`<span class="tag">待确认</span>`);
  if (c.essay_style) tags.push(`<span class="tag">限定主题</span>`);
  const span = c.open_month && c.close_month ? `${c.open_month}–${c.close_month}月` : "未定";
  const rows = [
    ["往届", esc(c.window)],
    ["主办", esc(c.organizer)],
    ["资格", esc(c.eligibility)],
    ["主题", esc(c.theme || "未说明")],
    ["文字", esc(c.script || "未说明")],
    c.fee ? ["报名费", esc(c.fee)] : null,
    ["AI", esc(c.ai || "未提及")],
    c.notes ? ["备注", esc(c.notes)] : null,
    ["核实", `${c.last_seen} 届`],
    ["链接", `<a href="${esc(c.link)}" target="_blank" rel="noopener">${esc(c.link)}</a>`]
  ].filter(Boolean);
  return `<li class="item${open.has(c.id) ? " open" : ""}${live ? " soon" : ""}" data-id="${esc(c.id)}" style="--i:${Math.min(i, 12)}">
    <button class="head" aria-expanded="${open.has(c.id)}">
      <span class="date"><span class="md span">${span}</span></span>
      <span>
        <span class="name">${esc(c.name)}<span class="tags">${tags.join("")}</span></span>
        <span class="line">${esc(c.region)} · ${esc(c.genres.join("、"))} · ${esc(c.script || "未说明")}</span>
      </span>
    </button>
    <div class="body"><div><div class="body-in">
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
    </div></div></div>
  </li>`;
}

/* ---------- 常年收稿 ---------- */

function renderJournals() {
  const items = jr.items.filter(c => {
    const m = marks["j:" + c.id] || "";
    if (filters.lang !== "全部" && langOf(c) !== filters.lang) return false;
    if (filters.genre !== "全部" && !c.genres.includes(filters.genre)) return false;
    if (filters.hideNo && m === "不投" && filters.mark !== "不投") return false;
    if (filters.mark === "未标记" && m) return false;
    if (MARKS.includes(filters.mark) && m !== filters.mark) return false;
    return true;
  });
  $("#meta").innerHTML = `常年收稿 <span class="n">${jr.items.length}</span> 家 · 没有截止日，写好就能投` + (jr.updated ? ` · ${jr.updated} 整理` : "");

  const list = $("#list");
  list.innerHTML = (jr.note ? `<li class="month"><span>${esc(jr.note)}</span></li>` : "") + items.map((c, i) => journalCard(c, i)).join("");
  const empty = $("#empty");
  empty.hidden = items.length > 0;
  empty.textContent = jr.items.length ? "这组筛选下没有刊物。" : "还没有刊物数据。";

  list.querySelectorAll(".head").forEach(h => h.onclick = () => {
    const id = h.closest(".item").dataset.id;
    open.has(id) ? open.delete(id) : open.add(id);
    h.closest(".item").classList.toggle("open");
    h.setAttribute("aria-expanded", open.has(id));
  });
  list.querySelectorAll(".marks .chip").forEach(b => b.onclick = () => {
    const id = b.closest(".item").dataset.id;
    marks[id] === b.textContent ? delete marks[id] : (marks[id] = b.textContent);
    save(MARK_KEY, marks);
    render();
  });
}

function journalCard(c, i) {
  const id = "j:" + c.id;
  const m = marks[id] || "";
  const tags = [];
  if (/第三方|没打开|网友|可能已经变/.test(c.verified)) tags.push(`<span class="tag">未核实</span>`);
  if (m) tags.push(`<span class="tag">${esc(m)}</span>`);
  const rows = [
    ["偏好", esc(c.taste)],
    ["字数", esc(c.length)],
    ["稿费", esc(c.pay)],
    ["投稿", esc(c.submit)],
    ["核实", esc(c.verified)],
    c.notes ? ["备注", esc(c.notes)] : null,
    ["链接", `<a href="${esc(c.link)}" target="_blank" rel="noopener">${esc(c.link)}</a>`]
  ].filter(Boolean);
  return `<li class="item${open.has(id) ? " open" : ""}${m === "不投" ? " dim" : ""}" data-id="${esc(id)}" style="--i:${Math.min(i, 12)}">
    <button class="head" aria-expanded="${open.has(id)}">
      <span class="date"><span class="md span">${esc(c.kind)}</span></span>
      <span>
        <span class="name">${esc(c.name)}<span class="tags">${tags.join("")}</span></span>
        <span class="line">${esc(c.taste)} · ${esc(c.genres.join("、"))}</span>
      </span>
    </button>
    <div class="body"><div><div class="body-in">
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
      <div class="marks">${MARKS.map(x => `<button class="chip" aria-pressed="${m === x}">${x}</button>`).join("")}</div>
    </div></div></div>
  </li>`;
}

init();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js");
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded || !navigator.serviceWorker.controller) return;
    reloaded = true;
    location.reload();
  });
}
