const fs = require('fs');
const path = require('path');
const os = require('os');

// === 模型上下文窗口 ===
const WINDOWS = {
  'deepseek-v4-flash': 131072, 'deepseek-v4-pro': 131072,
  'deepseek-v4-flash[1M]': 1048576, 'deepseek-v4-pro[1M]': 1048576,
  'haiku': 131072, 'sonnet': 131072, 'opus': 200000, 'default': 200000
};

// === 读取当前模型 ===
const HOME = process.env.USERPROFILE || os.homedir();

function getModel() {
  try {
    const sf = path.join(HOME, '.claude', 'settings.json');
    if (fs.existsSync(sf)) {
      const s = JSON.parse(fs.readFileSync(sf, 'utf-8'));
      const m = s.model || 'haiku';
      const e = s.env || {};
      if (m === 'sonnet') return e.ANTHROPIC_DEFAULT_SONNET_MODEL || 'sonnet';
      if (m === 'haiku') return e.ANTHROPIC_DEFAULT_HAIKU_MODEL || 'haiku';
      if (m === 'opus')  return e.ANTHROPIC_DEFAULT_OPUS_MODEL  || 'opus';
      return e.ANTHROPIC_MODEL || m;
    }
  } catch (_) {}
  return process.env.ANTHROPIC_MODEL || '?';
}

const model = getModel();
const maxT = WINDOWS[model] || WINDOWS.default;

// === 当前目录 ===
let cwd = process.cwd();
if (/^\/[a-z]\//.test(cwd)) cwd = cwd.slice(3);
const parts = cwd.split(/[/\\]/).filter(Boolean);
const dir = parts.slice(-2).join('/');

// === 模型简称 ===
const shortM = model.replace('deepseek-','DS-').replace('v4-','').replace('flash','FL').replace('pro','PR');

// === 查找 transcript ===
const sid = process.env.CLAUDE_CODE_SESSION_ID;
let pct = 100, totalTokens = 0;

if (sid && HOME) {
  const pd = path.join(HOME, '.claude', 'projects');
  try {
    if (fs.existsSync(pd)) {
      for (const d of fs.readdirSync(pd)) {
        const tf = path.join(pd, d, sid + '.jsonl');
        if (fs.existsSync(tf)) {
          const lines = fs.readFileSync(tf, 'utf-8').trim().split('\n');
          let lin = 0, lc = 0;
          for (let i = lines.length - 1; i >= 0; i--) {
            try {
              const u = JSON.parse(lines[i]).message?.usage;
              if (u && typeof u.input_tokens === 'number') {
                lin = u.input_tokens;
                lc = (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
                break;
              }
            } catch (_) {}
          }
          totalTokens = lin + lc;
          pct = Math.max(0, 100 - Math.round(totalTokens / maxT * 100));
          break;
        }
      }
    }
  } catch (_) {}
}

// === 炫酷进度条 (20段 + 1/8分块) — 剩余=填充, 已用=留空 ===
const used = Math.min(100, 100 - pct);
const remain = Math.max(0, 100 - used);
const segW = 5;
const fullSeg = Math.floor(remain / segW);
const remFrac = (remain / segW) - fullSeg;
const partIdx = Math.round(remFrac * 8);
const fullBars = Math.min(20, fullSeg);
const emptyBars = Math.max(0, 20 - fullBars - (partIdx > 0 ? 1 : 0));
const BLOCKS = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉', '█'];
const bar = '▰'.repeat(fullBars) + BLOCKS[partIdx] + '▱'.repeat(emptyBars);

// === 状态图标 (死亡系列 — 越满越鲜活) ===
const ICON_TABLE = [
  [ 1, '💀'], [10, '☠️'], [25, '🦴'],
  [50, '👻'], [80, '🧟'], [Infinity, '🧠']
];
const icon = ICON_TABLE.find(([t]) => pct < t)[1];

// === 百分比 ===
const pctStr = String(pct).padStart(2, ' ') + '%';

// === 剩余 Token ===
const remainT = Math.max(0, maxT - totalTokens);
const tokStr = remainT > 1000 ? Math.round(remainT/1000) + 'K' : String(remainT);

// === 输出 ===
console.log('⬢ ' + dir + '  │  [' + shortM + ']  │  ' + bar + '  ' + pctStr + '  ' + tokStr + '  ' + icon);
