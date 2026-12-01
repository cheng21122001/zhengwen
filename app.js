/* app.js — 读 data/contests.json，按截止日排好，能筛、能标记。
   标记只存在这台设备的 localStorage 里，按比赛 id 记。
*/

const SOON_DAYS = 21;
const MARKS = ["想投", "已投", "不投"];
const MARK_KEY = "zhengwen-marks";
const FILTER_KEY = "zhengwen-filters";

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let data = null;
let marks = load(MARK_KEY, {});
let filters = Object.assign({ region: "全部", genre: "全部", mark: "全部", hideNo: true, showPast: false }, load(FILTER_KEY, {}));
const open = new Set();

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
  data.contests.forEach(c => { c._left = daysLeft(c.deadline); });
  data.contests.sort((a, b) => a.deadline.localeCompare(b.deadline) || a.name.localeCompare(b.name));
  renderFilters();
  render();
  renderExtras();
}

function renderFilters() {
  const regions = [...new Set(data.contests.map(c => c.region))];
  const genres = [...new Set(data.contests.flatMap(c => c.genres))];
  const rows = {
    region: ["全部", ...regions],
    genre: ["全部", ...genres],
    mark: ["全部", "未标记", ...MARKS]
  };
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
  if (filters.region !== "全部" && c.region !== filters.region) return false;
  if (filters.genre !== "全部" && !c.genres.includes(filters.genre)) return false;
  if (filters.mark === "未标记" && m) return false;
  if (MARKS.includes(filters.mark) && m !== filters.mark) return false;
  return true;
}

function render() {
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
    ["繁简", esc(c.script)],
    ["投稿", esc(c.submit)],
    ["奖金", esc(c.prize)],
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
