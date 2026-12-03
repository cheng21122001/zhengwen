/* check-data.mjs — 检查 data/contests.json 的格式。
   routine 写完数据先跑它，GitHub Actions 发布前也跑它；不过关就不发布，
   线上保留上一份能用的数据。

   用法：node tools/check-data.mjs [文件路径]
*/

import { readFileSync } from "node:fs";

const file = process.argv[2] || new URL("../data/contests.json", import.meta.url);
const errs = [];
let d;
try {
  d = JSON.parse(readFileSync(file, "utf8"));
} catch (e) {
  console.error("JSON 解析失败：" + e.message);
  process.exit(1);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const REGIONS = ["台湾", "香港", "新加坡", "马来西亚", "中国大陆", "国际", "其他"];
const LANGS = ["中文", "英文"];  // lang 可省略，省略按中文
const STATUS = ["可投", "待确认"];
const GENRES = ["小说", "散文", "新诗", "剧本", "评论", "其他"];
const AI = ["禁止", "限制使用", "未提及", "允许"];

const need = (o, k, where) => {
  if (o[k] === undefined || o[k] === null || o[k] === "") errs.push(`${where} 缺少 ${k}`);
};

if (d.updated && !DATE.test(d.updated)) errs.push("updated 不是 YYYY-MM-DD");
if (!Array.isArray(d.contests)) errs.push("contests 必须是数组");
if (!Array.isArray(d.upcoming)) errs.push("upcoming 必须是数组");
if (!Array.isArray(d.sources)) errs.push("sources 必须是数组");

const ids = new Set();
(d.contests || []).forEach((c, i) => {
  const w = `contests[${i}]（${c.name || "无名"}）`;
  for (const k of ["id", "name", "organizer", "region", "deadline", "deadline_tz", "status",
                   "eligibility", "genres", "length", "script", "submit", "prize", "ai", "link"]) need(c, k, w);
  if (c.id && ids.has(c.id)) errs.push(`${w} id 重复：${c.id}`);
  ids.add(c.id);
  if (c.deadline && !DATE.test(c.deadline)) errs.push(`${w} deadline 不是 YYYY-MM-DD`);
  if (c.region && !REGIONS.includes(c.region)) errs.push(`${w} region 只能是 ${REGIONS.join("/")}`);
  if (c.status && !STATUS.includes(c.status)) errs.push(`${w} status 只能是 ${STATUS.join("/")}`);
  if (c.status === "待确认" && !c.pending_reason) errs.push(`${w} 待确认但没写 pending_reason`);
  if (!Array.isArray(c.genres) || c.genres.some(g => !GENRES.includes(g)))
    errs.push(`${w} genres 必须是数组，取值 ${GENRES.join("/")}`);
  if (c.ai && !AI.includes(c.ai)) errs.push(`${w} ai 只能是 ${AI.join("/")}`);
  if (c.lang && !LANGS.includes(c.lang)) errs.push(`${w} lang 只能是 ${LANGS.join("/")}`);
  if (typeof c.essay_style !== "boolean") errs.push(`${w} essay_style 必须是 true/false`);
  if (c.link && !/^https?:\/\//.test(c.link)) errs.push(`${w} link 不是网址`);
});

(d.upcoming || []).forEach((u, i) => {
  for (const k of ["name", "expected", "basis"]) need(u, k, `upcoming[${i}]`);
});

if (errs.length) {
  console.error(errs.join("\n"));
  process.exit(1);
}
console.log(`通过：${d.contests.length} 个比赛，${d.upcoming.length} 条预计开征`);

/* ---------- data/calendar.json：每年惯例比赛 ---------- */
const calFile = process.argv[3] || new URL("../data/calendar.json", import.meta.url);
let cal;
try {
  cal = JSON.parse(readFileSync(calFile, "utf8"));
} catch (e) {
  console.error("calendar.json 解析失败：" + e.message);
  process.exit(1);
}
const cerrs = [];
const MONTH = m => m === null || (Number.isInteger(m) && m >= 1 && m <= 12);
if (!Array.isArray(cal.items)) cerrs.push("calendar.items 必须是数组");
const cids = new Set();
(cal.items || []).forEach((c, i) => {
  const w = `calendar.items[${i}]（${c.name || "无名"}）`;
  for (const k of ["id", "name", "organizer", "region", "window", "status", "eligibility", "genres", "link"]) need(c, k, w);
  if (cids.has(c.id)) cerrs.push(`${w} id 重复`);
  cids.add(c.id);
  if (!MONTH(c.open_month) || !MONTH(c.close_month)) cerrs.push(`${w} open_month/close_month 须是 1–12 或 null`);
  if (!Number.isInteger(c.last_seen)) cerrs.push(`${w} last_seen 须是年份整数`);
  if (c.region && !REGIONS.includes(c.region)) cerrs.push(`${w} region 取值不对`);
  if (c.status && !STATUS.includes(c.status)) cerrs.push(`${w} status 取值不对`);
  if (!Array.isArray(c.genres) || c.genres.some(g => !GENRES.includes(g))) cerrs.push(`${w} genres 取值不对`);
  if (c.ai && !AI.includes(c.ai)) cerrs.push(`${w} ai 取值不对`);
  if (c.lang && !LANGS.includes(c.lang)) cerrs.push(`${w} lang 取值不对`);
});
cerrs.push(...errs.splice(0));
if (cerrs.length) { console.error(cerrs.join("\n")); process.exit(1); }
console.log(`通过：年历 ${cal.items.length} 项`);
