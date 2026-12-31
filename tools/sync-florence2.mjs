// 把 index.html 目前的規則寫進 Florence-2.html 的「內建規則」。
// 用法（在專案資料夾執行，需要 Node.js）：
//   node tools/sync-florence2.mjs          更新 Florence-2.html
//   node tools/sync-florence2.mjs --check  只檢查有沒有同步，不寫檔（沒同步時結束碼是 1）
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const INDEX = fileURLToPath(new URL('index.html', root)), TESTER = fileURLToPath(new URL('Florence-2.html', root));
// 測試頁會直接執行的 index.html 宣告。這些函式用到的新輔助函式也要加進來，否則沒連結 index.html 時會無法執行。
const NAMES = ['sanitizeCustomPromptText', 'NOTE_PRODUCT', 'NOTE_RULES', 'analyzeCustomNotes', 'scopedNotes', 'getSceneText', 'getStyleRefText', 'STYLE_LIB_URL', 'CAPTIONER_WORKER_SRC',
  'applyCaptionToCustomScene', 'styleRefDownloadName', 'genBackgroundPrompt', 'productZone', 'getPurposeText', 'purposes', 'PODIUM_OPTIONS', 'PODIUM_TEXT', 'effectivePodium', 'getSafeZone', 'getOutputSize',
  'clamp', 'lights', 'keyLightText', 'keyLightValue', 'KEY_LIGHT_TEXT', 'customLightAngle', 'lightTextFromAngle', 'lightSector', 'KEY_LIGHT_SECTORS', 'SLAB_IMAGE_URL',
  'styleSceneActive', 'styleSceneSelected', 'styleSurfaceText', 'styleCloseOn', 'styleCloseText', 'styleLayoutText', 'styleSimilar', 'stylePlateReady', 'styleAttachOn', 'styleArtOn', 'styleArtText', 'STYLE_LABEL_ZH'];
const SELECTS = ['lens', 'angle']; // 鏡頭和視角的選單，測試頁取第一個選項當預設值

function fail(message) { console.error('沒有更新：' + message); process.exit(1); }

const index = fs.readFileSync(INDEX, 'utf8'), tester = fs.readFileSync(TESTER, 'utf8');

// 用測試頁自己的 extractDecl，兩邊的讀法才會一致
const from = tester.indexOf('function parses('), to = tester.indexOf('const STEP_CODE');
if (from < 0 || to < from) fail('在 Florence-2.html 找不到 extractDecl');
const extractDecl = new Function(tester.slice(from, to) + '\nreturn extractDecl;')();

const found = NAMES.map((name) => [name, extractDecl(index, name)]);
const missing = found.filter(([, decl]) => !decl).map(([name]) => name);
if (missing.length) fail('index.html 裡找不到 ' + missing.join('、') + '。如果改了名稱，請同步修改這份工具和 Florence-2.html。');
const selects = SELECTS.map((id) => {
  const m = new RegExp('<select id="' + id + '"[\\s\\S]*?</select>').exec(index);
  if (!m) fail('index.html 裡找不到選單 ' + id);
  return m[0];
});
const source = [...found.map(([, decl]) => decl).sort((a, b) => a.pos - b.pos).map((decl) => decl.code), ...selects].join('\n');

const block = /(<script id="snapshot" type="application\/json">)([\s\S]*?)(<\/script>)/, m = block.exec(tester);
if (!m) fail('在 Florence-2.html 找不到內建規則的區塊');
if (JSON.parse(m[2]).source === source) {
  console.log('已經同步，不用更新。');
} else if (process.argv.includes('--check')) {
  fail('Florence-2.html 的內建規則和 index.html 不同，請執行 node tools/sync-florence2.mjs');
} else {
  const now = new Date(), date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const json = JSON.stringify({ date, source }).replace(/</g, '\\u003c');
  fs.writeFileSync(TESTER, tester.replace(block, (_, open, __, close) => open + json + close));
  console.log('已更新 Florence-2.html 的內建規則（' + date + '）。');
}
