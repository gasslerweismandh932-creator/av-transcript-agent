// 音视频转录整理 Agent 展示页 —— 纯前端模拟，不发起任何真实网络请求
"use strict";

const STEPS = [
  { n: 1, must: true,  title: "输入识别与来源分类",  desc: "识别链接域名 / 路径特征，映射到已知来源（播客 / 视频 / 会议录音 / 本地文件）。" },
  { n: 2, must: true,  title: "可访问性与合规性验证", desc: "跟随跳转检查状态码；坏链 vs 受限分类；受限先尝试用户已有访问方式，仍不行则停下询问。" },
  { n: 3, should: true, title: "优先查找现成字幕 / 逐字稿", desc: "有稿先验证可用性：覆盖时长缺失 ≤10%、错字 ≤20 处才可用；错误集中只重转对应段落。" },
  { n: 4, must: true,  title: "获取音频",             desc: "yt-dlp 下载音频；每 2 分钟检查一次进度，卡住则中断重试一次，仍卡则上报。" },
  { n: 5, must: true,  title: "语音识别转录",         desc: "faster-whisper 中文转录（默认 large-v3）；先试转 30-60 秒判断音质再决定是否降档。" },
  { n: 6, must: true,  title: "清洗与 ASR 修正",      desc: "删时间戳、口水话；修错词；保留逻辑连接词、程度限定词、关键案例 / 数字 / 原话。" },
  { n: 7, must: true,  title: "话题分段与标题",       desc: "通读全文识别话题边界，一段一个完整主题；标题来自段内真实关键词 / 人名 / 数字。" },
  { n: 8, must: true,  title: "质量自检",             desc: "交付前逐条对照成功标准：扫描时间戳 / 说话人标签、核对案例数字原话、检查【待确认】。" },
  { n: 9, must: true,  title: "创建文档并交付",       desc: "lark-cli 创建飞书文档，标题含来源 / 时长 / 日期，开启目录，设置组织内可阅读分享，读回验证。" },
  { n: 10, must: true, title: "交付说明与收尾自查",   desc: "交付链接并附来源、整理范围、待确认项说明；自查是否发生越界动作。" },
];

const tl = document.getElementById("timeline");
tl.innerHTML = STEPS.map(s => `
  <div class="tl-item">
    <div class="tl-num">${s.n}</div>
    <div class="tl-body">
      <h4>${s.title}
        ${s.must ? '<span class="tl-tag must">MUST</span>' : ""}
        ${s.should ? '<span class="tl-tag should">SHOULD</span>' : ""}
      </h4>
      <p>${s.desc}</p>
    </div>
  </div>`).join("");

// ---------- Demo 模拟 ----------
const urlInput = document.getElementById("demo-url");
const startBtn = document.getElementById("demo-start");
const sourceEl = document.getElementById("demo-source");
const consoleEl = document.getElementById("demo-console");
const progressEl = document.getElementById("demo-progress");
const barEl = document.getElementById("demo-progress-bar");
const resultEl = document.getElementById("demo-result");
const resetBtn = document.getElementById("demo-reset");
const openDocBtn = document.getElementById("demo-open-doc");
const toastEl = document.getElementById("demo-toast");

let running = false;
let timer = null;

function detectSource(url) {
  const u = String(url || "").trim();
  if (!u) return { type: "unknown", label: "等待输入…" };
  if (/(bilibili\.com|b23\.tv)/i.test(u)) return { type: "bilibili", label: "B站视频" };
  if (/(youtube\.com|youtu\.be)/i.test(u)) return { type: "youtube", label: "YouTube 视频" };
  if (/xiaoyuzhoufm\.com/i.test(u)) return { type: "xiaoyuzhou", label: "小宇宙播客" };
  if (/(douyin\.com|iesdouyin\.com)/i.test(u)) return { type: "douyin", label: "抖音视频" };
  if (/\.(mp3|m4a|wav|aac|flac)$/i.test(u)) return { type: "local", label: "本地音频文件" };
  return { type: "other", label: "其它来源（按通用流程处理）" };
}

function log(line, cls) {
  const div = document.createElement("div");
  div.className = "console-line " + (cls || "");
  div.textContent = line;
  consoleEl.appendChild(div);
  consoleEl.scrollTop = consoleEl.scrollHeight;
}

function setProgress(pct) {
  barEl.style.width = pct + "%";
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function showToast() {
  toastEl.classList.remove("hidden");
  clearTimeout(timer);
  timer = setTimeout(() => toastEl.classList.add("hidden"), 2600);
}

async function runDemo() {
  if (running) return;
  const url = urlInput.value.trim();
  if (!url) {
    urlInput.focus();
    log("请先粘贴一个链接（任何链接都可以，演示不会真的访问它）", "warn");
    return;
  }

  running = true;
  startBtn.disabled = true;
  resultEl.classList.add("hidden");
  consoleEl.innerHTML = "";
  sourceEl.textContent = "来源识别：--";
  progressEl.classList.remove("hidden");
  setProgress(0);

  const src = detectSource(url);
  sourceEl.textContent = "来源识别：" + src.label;

  log("收到链接：" + url, "info");
  await sleep(500);
  log("来源识别 → " + src.label + " ✓", "ok");
  await sleep(500);
  log("可访问性验证 → 200 OK（演示模式：未真实请求网络）", "ok");
  await sleep(500);
  log("查找现成字幕 / 逐字稿 → 未找到可用底稿，转入下载", "warn");

  const phases = [
    ["yt-dlp 下载音频…", 0, 18],
    ["音频下载完成（16:47 · mp3）✓", 18, 30],
    ["faster-whisper large-v3 转录中（中文，约 2-4 倍实时）…", 30, 78],
    ["转录完成：原始文本 4,382 字 ✓", 78, 84],
    ["清洗修正：删除时间戳 / 口水话，修正 ASR 错词 2 处（人名、术语）", 84, 90],
    ["话题分段：15 个段落，标题来自真实内容 ✓", 90, 95],
    ["质量自检：9/9 通过（无时间戳 · 案例数字原话保留 · 无未说明待确认）", 95, 100],
  ];
  for (const [msg, from, to] of phases) {
    log(msg, msg.endsWith("✓") ? "ok" : "info");
    const ticks = 8;
    for (let i = 1; i <= ticks; i++) {
      setProgress(from + ((to - from) * i) / ticks);
      await sleep(90);
    }
  }

  await sleep(300);
  log("创建飞书文档：标题含来源 / 时长 / 日期 · 组织内可阅读 · 读回验证 ✓", "ok");
  log("交付链接 ✓（演示）", "ok");
  progressEl.classList.add("hidden");
  resultEl.classList.remove("hidden");
  running = false;
  startBtn.disabled = false;
}

startBtn.addEventListener("click", runDemo);
urlInput.addEventListener("keydown", e => { if (e.key === "Enter") runDemo(); });
resetBtn.addEventListener("click", () => {
  consoleEl.innerHTML = '<div class="console-line muted">等待输入…（演示不会真的请求网络）</div>';
  sourceEl.textContent = "—";
  setProgress(0);
  resultEl.classList.add("hidden");
  urlInput.value = "";
});
openDocBtn.addEventListener("click", showToast);
