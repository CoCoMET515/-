/* 단어장 */
let _customDialogResolver = null;
let _customDialogMode = "alert";
let _customDialogChoice = true;
function _setCustomDialogChoice(val) {
_customDialogChoice = !!val;
const cancelBtn = document.getElementById("customDialogCancelBtn");
const okBtn = document.getElementById("customDialogOkBtn");
if (!cancelBtn || !okBtn) return;
if (_customDialogMode === "confirm") {
cancelBtn.classList.toggle("dialog-btn-selected", !_customDialogChoice);
okBtn.classList.toggle("dialog-btn-selected", _customDialogChoice);
if (_customDialogChoice) okBtn.focus();
else cancelBtn.focus();
} else {
cancelBtn.classList.remove("dialog-btn-selected");
okBtn.classList.remove("dialog-btn-selected");
}
}
function _openCustomDialog(mode, message, defaultValue) {
return new Promise(function(resolve) {
if (_customDialogResolver) {
const prev = _customDialogResolver;
_customDialogResolver = null;
prev(_customDialogMode === "prompt" ? null : false);
}
_customDialogMode = mode;
_customDialogResolver = resolve;
_customDialogChoice = true;
const modal = document.getElementById("customDialogModal");
const titleEl = document.getElementById("customDialogTitle");
const msgEl = document.getElementById("customDialogMsg");
const inpEl = document.getElementById("customDialogInput");
const cancelBtn = document.getElementById("customDialogCancelBtn");
const okBtn = document.getElementById("customDialogOkBtn");
titleEl.textContent = mode === "confirm" ? "확인" : (mode === "prompt" ? "입력" : "알림");
msgEl.textContent = String(message == null ? "" : message);
cancelBtn.style.display = mode === "alert" ? "none" : "";
cancelBtn.classList.remove("dialog-btn-selected");
okBtn.classList.remove("dialog-btn-selected");
if (mode === "prompt") {
inpEl.style.display = "block";
inpEl.value = defaultValue == null ? "" : String(defaultValue);
} else {
inpEl.style.display = "none";
inpEl.value = "";
}
modal.style.display = "flex";
setTimeout(function() {
if (mode === "prompt") {
inpEl.focus();
inpEl.select();
} else if (mode === "confirm") {
_setCustomDialogChoice(true);
} else {
okBtn.focus();
}
}, 20);
});
}
function closeCustomDialog(confirmed) {
const modal = document.getElementById("customDialogModal");
const inpEl = document.getElementById("customDialogInput");
const cancelBtn = document.getElementById("customDialogCancelBtn");
const okBtn = document.getElementById("customDialogOkBtn");
if (cancelBtn) cancelBtn.classList.remove("dialog-btn-selected");
if (okBtn) okBtn.classList.remove("dialog-btn-selected");
if (modal) modal.style.display = "none";
const resolver = _customDialogResolver;
const mode = _customDialogMode;
_customDialogResolver = null;
if (!resolver) return;
if (mode === "alert") resolver(undefined);
else if (mode === "confirm") resolver(!!confirmed);
else resolver(confirmed ? inpEl.value : null);
}
function uiAlert(msg) { return _openCustomDialog("alert", msg); }
function uiConfirm(msg) { return _openCustomDialog("confirm", msg); }
function uiPrompt(msg, defaultVal) { return _openCustomDialog("prompt", msg, defaultVal); }
document.addEventListener("keydown", function(e) {
const modal = document.getElementById("customDialogModal");
if (!modal || modal.style.display !== "flex") return;
if (e.key === "Escape") {
e.preventDefault();
e.stopImmediatePropagation();
closeCustomDialog(false);
return;
}
if (_customDialogMode === "confirm") {
if (e.key === "ArrowLeft") {
e.preventDefault();
e.stopImmediatePropagation();
_setCustomDialogChoice(false);
} else if (e.key === "ArrowRight") {
e.preventDefault();
e.stopImmediatePropagation();
_setCustomDialogChoice(true);
} else if (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "Tab") {
e.preventDefault();
e.stopImmediatePropagation();
_setCustomDialogChoice(!_customDialogChoice);
} else if (e.key === "Enter" || e.key === " ") {
e.preventDefault();
e.stopImmediatePropagation();
closeCustomDialog(_customDialogChoice);
}
return;
}
if (e.key === "Enter") {
e.preventDefault();
e.stopImmediatePropagation();
closeCustomDialog(true);
}
}, true);
const INITIAL_DECKS = {"수능영어 필수단어 1800": {"superior": "우수한, 보다 나은, 상위의", "insightful": "통찰력있는", "shield": "보호하다, 막다, 방패", "burden": "부담, 무거운 짐, 부담을 지우다", "complaint": "항의, 불편, 불평", "loan": "대출, 대출금, 대출하다", "compensation": "보상, 배상, 벌충", "repay": "갚다, 상환하다", "precious": "귀중한, 가치있는, 값비싼", "rejection": "거부"}, "이공계대학 영단어": {}, "오답노트 1": {}, "오답노트 2": {}, "오답노트 이공계 1": {}};
const INITIAL_PROGRESS = {"_last_deck": "수능영어 필수단어 1800", "_target_deck": "오답노트 1", "수능영어 필수단어 1800": 558, "오답노트 1": 0, "이공계대학 영단어": 3, "오답노트 이공계 1": 0};
let decks = {};
let progress = {};
let currentDeck = "";
let targetDeck = "";
let currentQuestion = null;
let currentOptions = [];
let optionsVisible = false;
let inQuizMode = true;
let displayedKeys = [];
let selectedListIndices = new Set();
let pendingTargetChoice = "";
let autoSaveWrong = true;
let autoFetchExample = true;
let hideOptionsMode = true;
let autoNextOnCorrect = false;
let currentAnsweredCorrectly = false;
let editingExampleWord = null;
let currentDisplayedExample = "";
let pendingSpeakExampleWord = null;
let exampleRequestSeq = 0;
let currentExampleAbortController = null;
const lastShownExampleMap = {};  // wordKey -> last shown example string
const wordExampleHistoryMap = {}; // wordKey -> [ex1, ex2, ...] (표시된 예문 순서 기록)
const wordExampleCursorMap = {};  // wordKey -> 현재 보고 있는 인덱스
const aiShownHistoryMap = {};    // wordKey -> [prev example1, prev example2, ...]
const sessionExampleTransMap = {}; // exText -> koText (AI 생성 번역 즉시 캐시)
const prefetchedExampleMap = {};   // wordKey -> { example, translation } (다음 단어 미리 생성 캐시)
const prefetchInFlightSet = new Set();
let prefetchTimer = null;
let batchPrefetchRunning = false;
function safeGetStorage(key) {
try {
return localStorage.getItem(key);
} catch (e) {
return null;
}
}
function safeSetStorage(key, val) {
try {
localStorage.setItem(key, val);
} catch (e) {}
}
function safeRemoveStorage(key) {
try {
localStorage.removeItem(key);
} catch (e) {}
}
function initApp() {
const savedDecks = safeGetStorage("vocab_v72_decks");
const savedProgress = safeGetStorage("vocab_v72_progress");
if (savedDecks) {
try { decks = JSON.parse(savedDecks); } catch(e) { decks = JSON.parse(JSON.stringify(INITIAL_DECKS)); }
} else {
decks = JSON.parse(JSON.stringify(INITIAL_DECKS));
}
if (savedProgress) {
try { progress = JSON.parse(savedProgress); } catch(e) { progress = JSON.parse(JSON.stringify(INITIAL_PROGRESS)); }
} else {
progress = JSON.parse(JSON.stringify(INITIAL_PROGRESS));
}
const deckNames = Object.keys(decks);
if (deckNames.length === 0) {
decks = {"기본 단어장": {}, "오답노트 1": {}};
}
const lastDeck = progress["_last_deck"];
currentDeck = (lastDeck && decks[lastDeck]) ? lastDeck : Object.keys(decks)[0];
const savedTarget = progress["_target_deck"];
if (savedTarget && decks[savedTarget]) {
targetDeck = savedTarget;
} else if (decks["오답노트 1"]) {
targetDeck = "오답노트 1";
} else {
const keys = Object.keys(decks);
targetDeck = keys[keys.length - 1];
}
if (typeof progress["_auto_save_wrong"] === "boolean") {
autoSaveWrong = progress["_auto_save_wrong"];
} else {
autoSaveWrong = true;
}
autoFetchExample = true;
hideOptionsMode = true;
autoNextOnCorrect = false;
updateDeckSelectUI();
updateTargetUI();
updateSyncBanner();
if (Object.keys(decks[currentDeck] || {}).length > 0) {
showQuizScreen();
} else {
showManageScreen();
}
}
function saveAllState(decksChanged) {
progress["_last_deck"] = currentDeck;
progress["_target_deck"] = targetDeck;
progress["_auto_save_wrong"] = autoSaveWrong;
progress["_auto_fetch_example"] = autoFetchExample;
progress["_hide_options"] = hideOptionsMode;
progress["_auto_next_on_correct"] = autoNextOnCorrect;
let changed = false;
if (decksChanged !== false) {
const nextDecks = JSON.stringify(decks);
if (safeGetStorage("vocab_v72_decks") !== nextDecks) {
safeSetStorage("vocab_v72_decks", nextDecks);
changed = true;
}
}
const nextProgress = JSON.stringify(progress);
if (safeGetStorage("vocab_v72_progress") !== nextProgress) {
safeSetStorage("vocab_v72_progress", nextProgress);
changed = true;
}
if (changed) markCloudDirty();
}
function getCurrentIndex() {
const words = decks[currentDeck] || {};
const count = Object.keys(words).length;
if (count === 0) return 0;
let idx = progress[currentDeck];
if (typeof idx !== "number" || idx < 0 || idx >= count) {
idx = 0;
progress[currentDeck] = 0;
}
return idx;
}
function getExamplesMap() {
if (!progress["_examples"] || typeof progress["_examples"] !== "object") {
progress["_examples"] = {};
}
return progress["_examples"];
}
function getExample(eng) {
if (!eng) return "";
if (!isManualExample(eng)) return "";
const map = getExamplesMap();
return map[eng] || map[eng.toLowerCase()] || "";
}
function getManualExamplesMap() {
if (!progress["_manual_examples"] || typeof progress["_manual_examples"] !== "object") {
progress["_manual_examples"] = {};
}
return progress["_manual_examples"];
}
function isManualExample(eng) {
if (!eng) return false;
const m = getManualExamplesMap();
return !!(m[eng] || m[eng.toLowerCase()]);
}
function setExample(eng, exText, isManual) {
if (!eng) return;
const map = getExamplesMap();
const manualMap = getManualExamplesMap();
const trimmed = (exText || "").trim();
if (trimmed) {
map[eng] = trimmed;
if (isManual) manualMap[eng] = true;
} else {
delete map[eng];
delete map[eng.toLowerCase()];
delete manualMap[eng];
delete manualMap[eng.toLowerCase()];
}
}
function pickDifferentExample(wordKey, candidates) {
const unique = [];
const seen = new Set();
(candidates || []).forEach(function(item) {
const s = (item || "").trim();
if (s && !seen.has(s.toLowerCase())) {
seen.add(s.toLowerCase());
unique.push(s);
}
});
if (unique.length === 0) return "";
if (unique.length === 1) {
lastShownExampleMap[wordKey] = unique[0];
return unique[0];
}
const last = lastShownExampleMap[wordKey] || "";
const others = unique.filter(function(s) { return s !== last; });
const pool = others.length > 0 ? others : unique;
const picked = pool[Math.floor(Math.random() * pool.length)];
lastShownExampleMap[wordKey] = picked;
return picked;
}
const MAX_SAVED_AI_EXAMPLES = 4;
function getSavedAiExamplesMap() {
if (!progress["_ai_examples"] || typeof progress["_ai_examples"] !== "object") {
progress["_ai_examples"] = {};
}
return progress["_ai_examples"];
}
function getSavedAiExamples(word) {
if (!word) return [];
const wordKey = word.trim().toLowerCase();
const map = getSavedAiExamplesMap();
const list = map[wordKey];
if (!Array.isArray(list)) return [];
return list;
}
function addSavedAiExample(word, exText, koText) {
if (!word || !exText) return false;
const trimmedEx = exText.trim();
const trimmedKo = (koText || "").trim();
if (trimmedKo) {
sessionExampleTransMap[trimmedEx] = trimmedKo;
}
const wordKey = word.trim().toLowerCase();
const map = getSavedAiExamplesMap();
if (!Array.isArray(map[wordKey])) {
map[wordKey] = [];
}
if (map[wordKey].length >= MAX_SAVED_AI_EXAMPLES) {
return false;
}
const exists = map[wordKey].some(function(item) {
return item && item.ex && item.ex.toLowerCase() === trimmedEx.toLowerCase();
});
if (!exists) {
map[wordKey].push({ ex: trimmedEx, ko: trimmedKo });
return true;
}
return false;
}
function updateRefreshExampleBtnLabel(word) {
const btn = document.getElementById("btnRefreshExample");
const prevBtn = document.getElementById("btnPrevExample");
const savedCount = Math.min(getSavedAiExamples(word).length, MAX_SAVED_AI_EXAMPLES);
if (btn) {
if (savedCount > 0) {
btn.textContent = "다음 (" + savedCount + "/" + MAX_SAVED_AI_EXAMPLES + ") ▶\uFE0E";
} else {
btn.textContent = "다음 ▶\uFE0E";
}
}
if (prevBtn) {
const wordKey = word ? word.trim().toLowerCase() : "";
const cursor = wordKey && typeof wordExampleCursorMap[wordKey] === "number" ? wordExampleCursorMap[wordKey] : 0;
prevBtn.disabled = !(cursor > 0 || savedCount > 1);
}
}
function getExampleTransMap() {
if (!progress["_example_trans"] || typeof progress["_example_trans"] !== "object") {
progress["_example_trans"] = {};
}
return progress["_example_trans"];
}
function getExampleTranslation(exText) {
if (!exText) return "";
const key = exText.trim();
if (sessionExampleTransMap[key]) return sessionExampleTransMap[key];
if (currentQuestion) {
const savedList = getSavedAiExamples(currentQuestion);
for (let i = 0; i < savedList.length; i++) {
if (savedList[i] && savedList[i].ex === key && savedList[i].ko) {
return savedList[i].ko;
}
}
}
const map = getExampleTransMap();
return map[key] || "";
}
function setExampleTranslation(exText, koText) {
if (!exText) return;
const map = getExampleTransMap();
const key = exText.trim();
const val = (koText || "").trim();
if (val) {
map[key] = val;
} else {
delete map[key];
}
}
function fetchKoreanTranslation(text, ctx) { return EngTranslate.korean(text, ctx); }
function fetchTranslationDetailed(text, sl, tl) { return EngTranslate.detailed(text, sl, tl); }
async function autoTranslateToKorInput() {
const engEl = document.getElementById("engInput");
const korEl = document.getElementById("korInput");
const btn = document.getElementById("btnAutoTransWord");
const eng = engEl ? engEl.value.trim() : "";
if (!eng) {
await uiAlert("먼저 영단어를 입력해주세요.");
if (engEl) engEl.focus();
return;
}
const origText = btn.textContent;
btn.disabled = true;
btn.textContent = "⏳ 번역 중...";
try {
const res = await fetchTranslationDetailed(eng, "en", "ko");
if (res.main) {
let combined = res.main;
if (res.extra) {
const firstLine = res.extra.split("\n")[0].replace(/^\[[^\]]+\]\s*/, "").trim();
if (firstLine && firstLine.indexOf(res.main) !== -1) {
combined = firstLine.split(",").slice(0, 3).map(function(s) { return s.trim(); }).join(", ");
}
}
korEl.value = combined;
korEl.focus();
speakText(eng);
} else {
await uiAlert("뜻을 불러오지 못했습니다. 직접 입력해주세요.");
}
} finally {
btn.disabled = false;
btn.textContent = origText;
}
}
function getGeminiApiKey() {
return (safeGetStorage("vocab_gemini_api_key") || "").trim();
}
function getGeminiModel() {
return safeGetStorage("vocab_gemini_model") || "auto";
}
function ensureModelOptionInSelect(modelId) {
const modelSel = document.getElementById("geminiModelSelect");
if (!modelSel || !modelId) return;
const exists = Array.from(modelSel.options).some(function(opt) { return opt.value === modelId; });
if (!exists) {
const opt = document.createElement("option");
opt.value = modelId;
opt.textContent = modelId + " (자동 감지됨)";
modelSel.appendChild(opt);
}
modelSel.value = modelId;
}
function openAiModal() {
const keyInp = document.getElementById("geminiApiKeyInput");
const statusEl = document.getElementById("aiModalStatus");
if (keyInp) keyInp.value = getGeminiApiKey();
ensureModelOptionInSelect(getGeminiModel());
if (statusEl) {
if (getGeminiApiKey()) {
statusEl.textContent = "🟢 현재 Gemini AI 활성화됨 (모델: " + getGeminiModel() + ")";
statusEl.style.color = "#2e7d32";
} else {
statusEl.textContent = "";
}
}
document.getElementById("aiModal").style.display = "flex";
setTimeout(function() { if (keyInp) keyInp.focus(); }, 50);
}
function closeAiModal() {
document.getElementById("aiModal").style.display = "none";
}
async function disconnectAiConfig() {
safeRemoveStorage("vocab_gemini_api_key");
safeRemoveStorage("vocab_gemini_model");
closeAiModal();
await uiAlert("Gemini AI 연결이 해제되었습니다. (이미 저장된 AI 예문만 표시됩니다)");
}
function scoreGeminiModel(id) {
const s = id.toLowerCase();
if (s === "gemini-flash-lite-latest") return 1000;
if (s === "gemini-flash-latest") return 950;
let score = 0;
const verMatch = s.match(/gemini-(\d+)(?:\.(\d+))?/);
if (verMatch) {
score += parseInt(verMatch[1], 10) * 100 + (verMatch[2] ? parseInt(verMatch[2], 10) * 10 : 0);
}
if (s.includes("flash-lite")) score += 60;
else if (s.includes("flash")) score += 70;
else if (s.includes("pro")) score += 20;
if (s.includes("preview") || s.includes("exp")) score -= 5;
return score;
}
async function fetchAvailableGeminiModels(apiKey, signal) {
const url = "https://generativelanguage.googleapis.com/v1beta/models?key=" + encodeURIComponent(apiKey);
const res = await fetch(url, { signal: signal });
if (!res.ok) {
const errText = await res.text().catch(function() { return ""; });
throw new Error("모델 목록 조회 실패 (" + res.status + ")" + (errText ? ": " + errText.slice(0, 120) : ""));
}
const data = await res.json();
const models = Array.isArray(data && data.models) ? data.models : [];
const excluded = /(embedding|imagen|veo|tts|audio|robotics|computer-use|deep-research|lyria|aqa|bisheng|gemma)/i;
const usable = models
.filter(function(m) {
const methods = m.supportedGenerationMethods || [];
const name = (m.name || "").replace(/^models\//, "");
return methods.includes("generateContent") && /^gemini-/i.test(name) && !excluded.test(name);
})
.map(function(m) {
return (m.name || "").replace(/^models\//, "");
});
const unique = Array.from(new Set(usable));
unique.sort(function(a, b) { return scoreGeminiModel(b) - scoreGeminiModel(a); });
return unique;
}
async function loadAvailableModelsUI() {
const keyInp = document.getElementById("geminiApiKeyInput");
const modelSel = document.getElementById("geminiModelSelect");
const statusEl = document.getElementById("aiModalStatus");
const btn = document.getElementById("btnLoadModels");
const apiKey = keyInp ? keyInp.value.trim() : "";
if (!apiKey) {
await uiAlert("먼저 Gemini API Key를 입력해주세요.");
if (keyInp) keyInp.focus();
return;
}
btn.disabled = true;
btn.textContent = "⏳ 조회 중...";
statusEl.textContent = "🔄 이 API 키로 사용 가능한 모델 목록을 불러오는 중...";
statusEl.style.color = "#1565c0";
const controller = new AbortController();
const timer = setTimeout(function() { controller.abort(); }, 18000);
try {
const list = await fetchAvailableGeminiModels(apiKey, controller.signal);
clearTimeout(timer);
if (list.length === 0) {
statusEl.textContent = "⚠️ 사용 가능한 Gemini 텍스트 모델을 찾지 못했습니다.";
statusEl.style.color = "#c62828";
return;
}
const prevVal = modelSel.value;
modelSel.innerHTML = "";
const autoOpt = document.createElement("option");
autoOpt.value = "auto";
autoOpt.textContent = "✨ 자동 선택 (내 키에서 작동하는 최신 Flash 모델 자동 연결)";
modelSel.appendChild(autoOpt);
list.forEach(function(mId, idx) {
const opt = document.createElement("option");
opt.value = mId;
opt.textContent = mId + (idx === 0 ? " (추천)" : "");
modelSel.appendChild(opt);
});
if (list.includes(prevVal)) modelSel.value = prevVal;
else modelSel.value = list[0];
statusEl.textContent = "✔️ 사용 가능한 모델 " + list.length + "개를 불러왔습니다! [연결 테스트 및 저장]을 눌러주세요.";
statusEl.style.color = "#2e7d32";
} catch (err) {
clearTimeout(timer);
statusEl.textContent = "❌ 모델 목록 조회 실패: API 키를 확인해주세요. (" + (err.message || "오류") + ")";
statusEl.style.color = "#c62828";
} finally {
btn.disabled = false;
btn.textContent = "🔍 사용 가능한 모델 불러오기";
}
}
async function callGeminiExampleAPI(word, kor, prevList, apiKey, model, signal) {
const avoidText = (prevList && prevList.length > 0)
? "\nDo NOT repeat or closely paraphrase any of these previously shown sentences:\n- " + prevList.slice(-25).join("\n- ")
: "";
const promptText =
"Create ONE natural, practical, everyday or academic English example sentence using the exact English word/phrase \"" + word + "\" " +
"(meaning in Korean: \"" + (kor || "") + "\").\n" +
"Requirements:\n" +
"1. Length: 8 to 18 words, clear context that helps memorize the meaning.\n" +
"2. Use a fresh, varied topic/situation every time." + avoidText + "\n" +
"3. Return ONLY valid JSON with two keys: \"example\" (the English sentence) and \"translation\" (natural Korean translation).";
const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(apiKey);
const res = await fetch(url, {
method: "POST",
headers: { "Content-Type": "application/json" },
signal: signal,
body: JSON.stringify({
contents: [{ parts: [{ text: promptText }] }],
generationConfig: {
temperature: 1.05,
responseMimeType: "application/json"
}
})
});
if (!res.ok) {
const errText = await res.text().catch(function() { return ""; });
const err = new Error("API 오류 (" + res.status + ")" + (errText ? ": " + errText.slice(0, 140) : ""));
err.status = res.status;
throw err;
}
const data = await res.json();
const rawText = data && data.candidates && data.candidates[0] &&
data.candidates[0].content && data.candidates[0].content.parts &&
data.candidates[0].content.parts[0] ? data.candidates[0].content.parts[0].text : "";
if (!rawText) throw new Error("빈 응답");
let parsed = null;
try {
parsed = JSON.parse(rawText);
} catch (e) {
const match = rawText.match(/\{[\s\S]*\}/);
if (match) parsed = JSON.parse(match[0]);
}
if (!parsed || !parsed.example) throw new Error("JSON 파싱 실패");
return {
example: String(parsed.example).trim(),
translation: parsed.translation ? String(parsed.translation).trim() : ""
};
}
async function resolveAndCallGemini(word, kor, prevList, apiKey, preferredModel, signal, onProgress) {
if (preferredModel && preferredModel !== "auto") {
if (onProgress) onProgress("🔄 [" + preferredModel + "] 모델로 연결 시도 중...");
try {
const res = await callGeminiExampleAPI(word, kor, prevList, apiKey, preferredModel, signal);
return { res: res, usedModel: preferredModel };
} catch (err) {
if (err.status !== 404) throw err;
}
}
if (onProgress) onProgress("🔄 내 API 키에서 사용 가능한 모델 목록 조회 중...");
const available = await fetchAvailableGeminiModels(apiKey, signal);
const tryOrder = available.length > 0
? available.slice(0, 5)
: ["gemini-flash-lite-latest", "gemini-flash-latest", "gemini-2.5-flash-lite"];
let lastErr = new Error("사용 가능한 모델을 찾지 못했습니다.");
for (let i = 0; i < tryOrder.length; i++) {
const candidate = tryOrder[i];
if (candidate === preferredModel) continue;
if (onProgress) onProgress("🔄 [" + candidate + "] 모델 테스트 중... (" + (i + 1) + "/" + tryOrder.length + ")");
try {
const res = await callGeminiExampleAPI(word, kor, prevList, apiKey, candidate, signal);
return { res: res, usedModel: candidate };
} catch (err) {
lastErr = err;
if (err.name === "AbortError" || err.status === 401 || err.status === 403) throw err;
}
}
throw lastErr;
}
async function saveAiConfig() {
const keyInp = document.getElementById("geminiApiKeyInput");
const modelSel = document.getElementById("geminiModelSelect");
const statusEl = document.getElementById("aiModalStatus");
const btn = document.getElementById("btnSaveAiConfig");
const apiKey = keyInp ? keyInp.value.trim() : "";
const selectedModel = modelSel ? modelSel.value : "auto";
if (!apiKey) {
await uiAlert("Gemini API Key를 입력해주세요.");
if (keyInp) keyInp.focus();
return;
}
btn.disabled = true;
btn.textContent = "⏳ 연결 테스트 중...";
statusEl.textContent = "🔄 사용 가능한 Gemini 모델을 확인하는 중...";
statusEl.style.color = "#1565c0";
const controller = new AbortController();
const timer = setTimeout(function() { controller.abort(); }, 25000);
try {
const out = await resolveAndCallGemini("insightful", "통찰력있는", [], apiKey, selectedModel, controller.signal, function(msg) {
statusEl.textContent = msg;
});
clearTimeout(timer);
safeSetStorage("vocab_gemini_api_key", apiKey);
safeSetStorage("vocab_gemini_model", out.usedModel);
ensureModelOptionInSelect(out.usedModel);
statusEl.textContent = "✔️ 연결 성공! (연결된 모델: " + out.usedModel + ") 테스트 예문: " + out.res.example;
statusEl.style.color = "#2e7d32";
setTimeout(function() {
closeAiModal();
if (inQuizMode && currentQuestion && autoFetchExample) {
updateQuizExampleUI(true);
}
}, 1000);
} catch (err) {
clearTimeout(timer);
const errMsg = (err && err.name === "AbortError")
? "응답 시간 초과 (25초). [🔍 사용 가능한 모델 불러오기]를 눌러 빠른 Lite 모델을 직접 선택해보세요."
: (err && err.message ? err.message : "오류");
statusEl.textContent = "❌ 연결 실패: " + errMsg;
statusEl.style.color = "#c62828";
} finally {
btn.disabled = false;
btn.textContent = "연결 테스트 및 저장";
}
}
function isWordInTargetDeck(eng) {
if (!eng || !targetDeck || targetDeck === currentDeck) return false;
const tDeck = decks[targetDeck];
return !!(tDeck && Object.prototype.hasOwnProperty.call(tDeck, eng));
}
function updateQuizSaveBtnUI() {
const saveBtn = document.getElementById("quizSaveBtn");
if (!saveBtn) return;
const alreadySaved = isWordInTargetDeck(currentQuestion);
if (alreadySaved) {
saveBtn.textContent = "✔️ [" + targetDeck + "]에 세이브됨";
saveBtn.classList.add("is-saved");
} else {
saveBtn.textContent = "💾 [" + targetDeck + "]에 세이브";
saveBtn.classList.remove("is-saved");
}
}
let currentAudio = null;
let currentExampleWordStarts = [];
function renderClickableExampleText(exTextEl, text) {
cancelHoverWordTranslate();
currentExampleWordStarts = [];
exTextEl.innerHTML = "";
const frag = document.createDocumentFragment();
frag.appendChild(document.createTextNode("📝 "));
const regex = /(\S+|\s+)/g;
let match;
while ((match = regex.exec(text)) !== null) {
const token = match[0];
const startPos = match.index;
if (/^\s+$/.test(token)) {
frag.appendChild(document.createTextNode(token));
} else {
const wordIdx = currentExampleWordStarts.length;
const span = document.createElement("span");
span.className = "ex-word";
span.textContent = token;
span.onclick = function(e) {
e.stopPropagation();
const selText = window.getSelection ? window.getSelection().toString().trim() : "";
if (selText.length > 0 || (Date.now() - lastDragSelectTime < 250)) {
return;
}
hideDragTransPopup();
speakExampleFromWordIndex(wordIdx);
scheduleHoverWordTranslate(span, token);
};
frag.appendChild(span);
currentExampleWordStarts.push(startPos);
}
}
exTextEl.appendChild(frag);
}
function speakExampleFromWordIndex(startWordIdx) {
const fullText = currentDisplayedExample || getExample(currentQuestion);
if (!fullText) return;
const totalWords = currentExampleWordStarts.length;
if (totalWords === 0) {
speakText(fullText);
return;
}
const safeStart = Math.max(0, Math.min(startWordIdx || 0, totalWords - 1));
const charOffset = currentExampleWordStarts[safeStart] || 0;
speakText(fullText.slice(charOffset));
}
function speakText(text) {
if (!text) return;
cancelHoverWordTranslate();
try {
if ("speechSynthesis" in window) {
window.speechSynthesis.cancel();
const utter = new SpeechSynthesisUtterance(text);
utter.lang = "en-US";
var tv = getTtsVoice();
if (tv) { utter.voice = tv; utter.lang = tv.lang; }
utter.rate = 0.95;
window.speechSynthesis.speak(utter);
return;
}
} catch (e) {}
try {
if (currentAudio) {
currentAudio.pause();
currentAudio = null;
}
const url = "https://translate.google.com/translate_tts?ie=UTF-8&client=gtx&tl=en-US&q=" + encodeURIComponent(text);
currentAudio = new Audio(url);
currentAudio.play().catch(function(){});
} catch (e) {}
}
const quickTransCache = {};
let hoverTransTimer = null;
let hoverTransSeq = 0;
let dragTransSeq = 0;
let lastDragSelectTime = 0;
let lastDraggedEnglishText = "";
function cleanWordForLookup(rawToken) {
if (!rawToken) return "";
return rawToken.replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, "").trim();
}
function positionFixedBox(el, rect, preferAbove) {
el.style.visibility = "hidden";
el.style.display = el.classList.contains("drag-trans-popup") ? "flex" : "block";
const boxW = el.offsetWidth || 220;
const boxH = el.offsetHeight || 40;
const margin = 10;
let left = rect.left + (rect.width / 2) - (boxW / 2);
if (left < margin) left = margin;
if (left + boxW > window.innerWidth - margin) {
left = Math.max(margin, window.innerWidth - boxW - margin);
}
let top;
if (preferAbove) {
top = rect.top - boxH - 8;
if (top < margin) top = rect.bottom + 8;
} else {
top = rect.bottom + 8;
if (top + boxH > window.innerHeight - margin) {
top = Math.max(margin, rect.top - boxH - 8);
}
}
el.style.left = Math.round(left) + "px";
el.style.top = Math.round(top) + "px";
el.style.visibility = "visible";
}
function cancelHoverWordTranslate() {
if (hoverTransTimer) {
clearTimeout(hoverTransTimer);
hoverTransTimer = null;
}
hoverTransSeq++;
const tip = document.getElementById("hoverTransTooltip");
if (tip) tip.style.display = "none";
}
function scheduleHoverWordTranslate(spanEl, rawToken) {
const dragPopup = document.getElementById("dragTransPopup");
if (dragPopup && dragPopup.style.display === "flex") return;
const clean = cleanWordForLookup(rawToken);
if (!clean || clean.length < 2) return;
if (hoverTransTimer) clearTimeout(hoverTransTimer);
const mySeq = ++hoverTransSeq;
hoverTransTimer = setTimeout(async function() {
const tip = document.getElementById("hoverTransTooltip");
if (!tip || mySeq !== hoverTransSeq) return;
const cacheKey = "w:" + clean.toLowerCase();
const rect = spanEl.getBoundingClientRect();
if (quickTransCache[cacheKey]) {
tip.innerHTML = '<span class="hover-trans-word">' + escapeHtmlSimple(clean) + '</span>' + escapeHtmlSimple(quickTransCache[cacheKey]);
positionFixedBox(tip, rect, true);
return;
}
tip.innerHTML = '<span class="hover-trans-word">' + escapeHtmlSimple(clean) + '</span>⏳ 해석 중...';
positionFixedBox(tip, rect, true);
const res = await fetchTranslationDetailed(clean, "en", "ko");
let koText = res.main || "";
if (res.extra) {
const firstLine = res.extra.split("\n")[0].replace(/^\[[^\]]+\]\s*/, "").trim();
if (firstLine && firstLine.indexOf(koText) !== -1) {
koText = firstLine.split(",").slice(0, 3).map(function(s) { return s.trim(); }).join(", ");
}
}
if (!koText) {
koText = await fetchKoreanTranslation(clean);
}
if (koText) {
quickTransCache[cacheKey] = koText;
}
if (mySeq !== hoverTransSeq) return;
if (koText) {
tip.innerHTML = '<span class="hover-trans-word">' + escapeHtmlSimple(clean) + '</span>' + escapeHtmlSimple(koText);
positionFixedBox(tip, spanEl.getBoundingClientRect(), true);
} else {
tip.style.display = "none";
}
}, 180);
}
function escapeHtmlSimple(str) {
return String(str || "")
.replace(/&/g, "&amp;")
.replace(/</g, "&lt;")
.replace(/>/g, "&gt;")
.replace(/"/g, "&quot;");
}
function hideDragTransPopup() {
dragTransSeq++;
const popup = document.getElementById("dragTransPopup");
if (popup) popup.style.display = "none";
}
function speakDraggedSelection() {
if (lastDraggedEnglishText) {
speakText(lastDraggedEnglishText);
}
}
async function handleTextSelectionTranslate() {
const sel = window.getSelection ? window.getSelection() : null;
if (!sel || sel.isCollapsed) return;
const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : "";
if (activeTag === "input" || activeTag === "textarea") return;
const selectedText = sel.toString().replace(/\s+/g, " ").trim();
if (selectedText.length < 2 || selectedText.length > 400 || !/[a-zA-Z]/.test(selectedText)) {
return;
}
const popup = document.getElementById("dragTransPopup");
if (popup && sel.anchorNode && popup.contains(sel.anchorNode)) return;
let rect = null;
try {
rect = sel.getRangeAt(0).getBoundingClientRect();
} catch (e) {}
if (!rect || (rect.width === 0 && rect.height === 0)) return;
lastDragSelectTime = Date.now();
lastDraggedEnglishText = selectedText;
cancelHoverWordTranslate();
const srcEl = document.getElementById("dragTransSrc");
const koEl = document.getElementById("dragTransKo");
if (!popup || !srcEl || !koEl) return;
srcEl.textContent = selectedText;
const selCtx = EngTranslate.context(sel, selectedText);
const cacheKey = "s:" + selectedText.toLowerCase() + ((safeGetStorage("vocab_gemini_api_key") || "").trim() ? "|" + selCtx.slice(0, 80) : "");
const mySeq = ++dragTransSeq;
if (quickTransCache[cacheKey]) {
koEl.textContent = quickTransCache[cacheKey];
positionFixedBox(popup, rect, false);
return;
}
koEl.textContent = "⏳ 자동 해석 중...";
positionFixedBox(popup, rect, false);
const translated = await fetchKoreanTranslation(selectedText, selCtx);
if (translated) {
quickTransCache[cacheKey] = translated;
}
if (mySeq !== dragTransSeq) return;
if (translated) {
koEl.textContent = translated;
positionFixedBox(popup, rect, false);
} else {
koEl.textContent = "해석을 불러오지 못했습니다.";
}
}
document.addEventListener("mousedown", function(e) {
cancelHoverWordTranslate();
const popup = document.getElementById("dragTransPopup");
if (popup && popup.style.display === "flex" && !popup.contains(e.target)) {
hideDragTransPopup();
}
});
document.addEventListener("mouseup", function(e) {
const popup = document.getElementById("dragTransPopup");
if (popup && popup.contains(e.target)) return;
setTimeout(handleTextSelectionTranslate, 15);
});
document.addEventListener("touchend", function(e) {
const popup = document.getElementById("dragTransPopup");
if (popup && popup.contains(e.target)) return;
setTimeout(handleTextSelectionTranslate, 180);
});
function updateDeckSelectUI() {
const sel = document.getElementById("deckSelect");
sel.innerHTML = "";
Object.keys(decks).forEach(function(name) {
const opt = document.createElement("option");
opt.value = name;
const cnt = Object.keys(decks[name] || {}).length;
opt.textContent = name + " (" + cnt + "단어)";
if (name === currentDeck) opt.selected = true;
sel.appendChild(opt);
});
}
function updateTargetUI() {
document.getElementById("targetStatusLabel").textContent = "세이브할 노트: " + targetDeck;
updateQuizSaveBtnUI();
}
async function onDeckChange() {
const sel = document.getElementById("deckSelect");
currentDeck = sel.value;
saveAllState(false);
sel.blur();
if (inQuizMode) {
if (Object.keys(decks[currentDeck] || {}).length === 0) {
await uiAlert("[" + currentDeck + "]에 단어가 없습니다. 단어 관리 화면으로 이동합니다.");
showManageScreen();
} else {
showQuizScreen();
}
} else {
showManageScreen();
}
}
async function createDeck() {
const name = await uiPrompt("새로 만들 단어장(오답노트) 이름을 입력하세요:");
if (!name) return;
const trimmed = name.trim();
if (!trimmed) return;
if (decks[trimmed]) {
await uiAlert("이미 존재하는 노트 이름입니다.");
return;
}
decks[trimmed] = {};
progress[trimmed] = 0;
if (await uiConfirm("새로 만든 [" + trimmed + "] 노트를 세이브 전용 오답노트로 바로 지정할까요?")) {
targetDeck = trimmed;
}
saveAllState();
updateDeckSelectUI();
updateTargetUI();
if (inQuizMode && Object.keys(decks[currentDeck] || {}).length > 0) showQuizScreen();
else showManageScreen();
}
async function renameDeck() {
const oldName = currentDeck;
if (!oldName || !decks[oldName]) return;
const input = await uiPrompt("[" + oldName + "]의 새 이름을 입력하세요:", oldName);
if (input === null) return;
const newName = input.trim();
if (!newName || newName === oldName) return;
if (decks[newName]) {
await uiAlert("이미 존재하는 노트 이름입니다.");
return;
}
const newDecks = {};
Object.keys(decks).forEach(function(key) {
if (key === oldName) {
newDecks[newName] = decks[oldName];
} else {
newDecks[key] = decks[key];
}
});
decks = newDecks;
if (Object.prototype.hasOwnProperty.call(progress, oldName)) {
progress[newName] = progress[oldName];
delete progress[oldName];
}
currentDeck = newName;
if (targetDeck === oldName) {
targetDeck = newName;
}
saveAllState();
updateDeckSelectUI();
updateTargetUI();
if (inQuizMode) {
const engWords = Object.keys(decks[currentDeck] || {});
const idx = getCurrentIndex();
document.getElementById("quizInfoLabel").textContent = (idx + 1) + " / " + engWords.length;
} else {
document.getElementById("addBoxTitle").textContent = "[" + currentDeck + "]에 새 단어 등록";
}
}
async function deleteDeck() {
const keys = Object.keys(decks);
if (keys.length <= 1) {
await uiAlert("최소 1개의 단어장은 남겨두어야 합니다.");
return;
}
if (await uiConfirm("정말 [" + currentDeck + "] 뭉치와 그 안의 모든 단어를 삭제하시겠습니까?")) {
delete decks[currentDeck];
delete progress[currentDeck];
currentDeck = Object.keys(decks)[0];
if (!decks[targetDeck]) {
targetDeck = decks["오답노트 1"] ? "오답노트 1" : Object.keys(decks)[Object.keys(decks).length - 1];
}
saveAllState();
updateDeckSelectUI();
updateTargetUI();
showManageScreen();
}
}
function openTargetModal() {
const modal = document.getElementById("targetModal");
const listEl = document.getElementById("targetModalList");
listEl.innerHTML = "";
pendingTargetChoice = targetDeck;
Object.keys(decks).forEach(function(dName) {
const div = document.createElement("div");
const count = Object.keys(decks[dName] || {}).length;
div.className = "modal-list-item" + (dName === targetDeck ? " active" : "");
div.textContent = dName + " (" + count + "단어)";
div.onclick = function() {
pendingTargetChoice = dName;
Array.from(listEl.children).forEach(function(c) { c.classList.remove("active"); });
div.classList.add("active");
};
div.ondblclick = function() {
pendingTargetChoice = dName;
confirmTargetSelection();
};
listEl.appendChild(div);
});
modal.style.display = "flex";
}
function closeTargetModal() {
document.getElementById("targetModal").style.display = "none";
}
function confirmTargetSelection() {
if (!pendingTargetChoice || !decks[pendingTargetChoice]) return;
targetDeck = pendingTargetChoice;
saveAllState(false);
updateTargetUI();
if (!inQuizMode) refreshWordList();
closeTargetModal();
}
function showManageScreen() {
inQuizMode = false;
document.getElementById("quizInfoLabel").style.display = "none";
document.querySelector(".app-container").classList.remove("quiz-mode");
document.getElementById("manageScreen").style.display = "flex";
document.getElementById("quizScreen").style.display = "none";
document.getElementById("tabManageBtn").className = "tab-btn active-manage";
document.getElementById("tabQuizBtn").className = "tab-btn";
document.getElementById("addBoxTitle").textContent = "[" + currentDeck + "]에 새 단어 등록";
selectedListIndices.clear();
refreshWordList();
}
async function showQuizScreen() {
const words = decks[currentDeck] || {};
if (Object.keys(words).length < 1) {
await uiAlert("[" + currentDeck + "]에 단어가 하나도 없습니다. 먼저 단어를 추가해주세요.");
showManageScreen();
return;
}
inQuizMode = true;
document.getElementById("quizInfoLabel").style.display = "";
document.querySelector(".app-container").classList.add("quiz-mode");
document.getElementById("manageScreen").style.display = "none";
document.getElementById("quizScreen").style.display = "flex";
document.getElementById("tabManageBtn").className = "tab-btn";
document.getElementById("tabQuizBtn").className = "tab-btn active-quiz";
loadQuestionAtCurrentIndex();
}
async function checkAndFixSpelling(eng) {
const wLower = eng.toLowerCase().trim();
if (!/^[a-zA-Z]+$/.test(wLower)) return eng;
try {
const controller = new AbortController();
const timer = setTimeout(function() { controller.abort(); }, 1200);
const res = await fetch("https://api.datamuse.com/sug?s=" + encodeURIComponent(wLower), { signal: controller.signal });
clearTimeout(timer);
const data = await res.json();
if (Array.isArray(data) && data.length > 0) {
const topWords = data.slice(0, 5).map(function(item) { return item.word.toLowerCase(); });
if (topWords.includes(wLower)) return eng;
const suggestion = data[0].word;
if (suggestion && suggestion.toLowerCase() !== wLower) {
const msg = "입력하신 '" + eng + "'의 철자를 확인해주세요.\n\n추천 단어: '" + suggestion + "'\n\n[확인] '" + suggestion + "'(으)로 수정해서 저장\n[취소] 원래 입력한 '" + eng + "' 그대로 저장";
const useSug = await uiConfirm(msg);
return useSug ? suggestion : eng;
}
}
} catch (e) {}
return eng;
}
async function addWord() {
const engEl = document.getElementById("engInput");
const korEl = document.getElementById("korInput");
const exEl = document.getElementById("exInput");
let eng = engEl.value.trim();
let kor = korEl.value.trim();
let ex = exEl ? exEl.value.trim() : "";
if (!eng || !kor) {
await uiAlert("영단어와 뜻을 모두 입력해주세요.");
return;
}
eng = await checkAndFixSpelling(eng);
decks[currentDeck][eng] = kor;
if (ex) {
setExample(eng, ex, true);
}
saveAllState();
updateDeckSelectUI();
speakText(eng);
engEl.value = "";
korEl.value = "";
if (exEl) exEl.value = "";
engEl.focus();
refreshWordList();
}
let searchDebounceTimer = null;
let filteredWordItems = [];
let renderedWordCount = 0;
const WORD_LIST_PAGE_SIZE = 100;
function debouncedRefreshWordList() {
if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
searchDebounceTimer = setTimeout(function() {
searchDebounceTimer = null;
refreshWordList();
}, 180);
}
function appendWordListChunk() {
const container = document.getElementById("wordListContainer");
if (!container) return;
const oldMoreBtn = container.querySelector(".word-list-more-btn");
if (oldMoreBtn) oldMoreBtn.remove();
const end = Math.min(renderedWordCount + WORD_LIST_PAGE_SIZE, filteredWordItems.length);
const frag = document.createDocumentFragment();
for (let i = renderedWordCount; i < end; i++) {
const item = filteredWordItems[i];
const listIdx = i;
const row = document.createElement("div");
row.className = "word-item";
const cb = document.createElement("input");
cb.type = "checkbox";
cb.checked = selectedListIndices.has(listIdx);
if (cb.checked) row.classList.add("selected");
cb.onclick = function(e) {
e.stopPropagation();
toggleSelectRow(listIdx, row, cb.checked);
};
const contentDiv = document.createElement("div");
contentDiv.className = "word-item-content";
const textSpan = document.createElement("span");
textSpan.textContent = "[" + (item.origIdx + 1) + "]  " + item.eng + "  :  " + item.kor;
if (isWordInTargetDeck(item.eng)) {
const badge = document.createElement("span");
badge.className = "saved-badge";
badge.textContent = "✔️ 세이브됨";
textSpan.appendChild(badge);
}
contentDiv.appendChild(textSpan);
if (item.ex) {
const exSpan = document.createElement("span");
exSpan.className = "word-item-ex";
exSpan.textContent = "📝 " + item.ex;
contentDiv.appendChild(exSpan);
}
row.appendChild(cb);
row.appendChild(contentDiv);
row.onclick = function() {
cb.checked = !cb.checked;
toggleSelectRow(listIdx, row, cb.checked);
};
row.ondblclick = function() {
selectedListIndices.clear();
selectedListIndices.add(listIdx);
jumpToSelectedWord();
};
frag.appendChild(row);
}
renderedWordCount = end;
if (renderedWordCount < filteredWordItems.length) {
const moreBtn = document.createElement("button");
moreBtn.type = "button";
moreBtn.className = "word-list-more-btn btn-blue";
moreBtn.style.cssText = "width:100%; border-radius:0; padding:10px; border:none; border-top:1px solid #cfd8dc;";
moreBtn.textContent = "▼ 더 보기 (남은 " + (filteredWordItems.length - renderedWordCount) + "개)";
moreBtn.onclick = appendWordListChunk;
frag.appendChild(moreBtn);
}
container.appendChild(frag);
}
function refreshWordList() {
const container = document.getElementById("wordListContainer");
const keyword = (document.getElementById("searchInput").value || "").trim().toLowerCase();
const words = decks[currentDeck] || {};
const entries = Object.entries(words);
container.innerHTML = "";
displayedKeys = [];
filteredWordItems = [];
renderedWordCount = 0;
selectedListIndices.clear();
for (let idx = 0; idx < entries.length; idx++) {
const eng = entries[idx][0];
const kor = entries[idx][1];
const aiExList = getSavedAiExamples(eng);
const ex = getExample(eng) || (aiExList.length > 0 ? aiExList[aiExList.length - 1].ex : "");
if (!keyword || eng.toLowerCase().includes(keyword) || kor.toLowerCase().includes(keyword) || ex.toLowerCase().includes(keyword)) {
displayedKeys.push(eng);
filteredWordItems.push({ origIdx: idx, eng: eng, kor: kor, ex: ex });
}
}
appendWordListChunk();
container.onscroll = function() {
if (renderedWordCount < filteredWordItems.length &&
container.scrollTop + container.clientHeight >= container.scrollHeight - 80) {
appendWordListChunk();
}
};
const currIdx = getCurrentIndex();
const total = entries.length;
document.getElementById("countLabel").textContent = total > 0 ? "총 " + total + "개 (다음 출제: " + (currIdx + 1) + "번)" : "총 0개";
}
function toggleSelectRow(listIdx, rowEl, isSelected) {
if (isSelected) {
selectedListIndices.add(listIdx);
rowEl.classList.add("selected");
} else {
selectedListIndices.delete(listIdx);
rowEl.classList.remove("selected");
}
}
async function saveSelectedWordsFromList() {
if (selectedListIndices.size === 0) {
await uiAlert("오답노트에 세이브할 단어를 목록에서 먼저 클릭해 선택해주세요.");
return;
}
if (targetDeck === currentDeck) {
await uiAlert("현재 보고 있는 노트와 세이브 지정 노트가 같습니다!\n상단의 [📌 오답노트 지정 변경] 버튼을 눌러 다른 노트를 지정해주세요.");
return;
}
let count = 0;
selectedListIndices.forEach(function(idx) {
const eng = displayedKeys[idx];
if (eng && decks[currentDeck][eng]) {
decks[targetDeck][eng] = decks[currentDeck][eng];
count++;
}
});
saveAllState();
updateDeckSelectUI();
refreshWordList();
await uiAlert("선택한 " + count + "개의 단어가 [" + targetDeck + "]에 세이브되었습니다!");
}
async function deleteSelectedWords() {
if (selectedListIndices.size === 0) {
await uiAlert("목록에서 삭제할 단어를 먼저 클릭해 선택해주세요.");
return;
}
const targets = Array.from(selectedListIndices).map(function(idx) { return displayedKeys[idx]; });
const msg = targets.length === 1
? "정말 '" + targets[0] + "' 단어를 [" + currentDeck + "]에서 삭제하시겠습니까?"
: "정말 선택한 " + targets.length + "개의 단어를 [" + currentDeck + "]에서 삭제하시겠습니까?";
if (await uiConfirm(msg)) {
targets.forEach(function(eng) {
delete decks[currentDeck][eng];
});
getCurrentIndex();
saveAllState();
updateDeckSelectUI();
refreshWordList();
}
}
async function speakSelectedWord() {
if (selectedListIndices.size === 0) {
await uiAlert("발음을 들을 단어를 먼저 선택해주세요.");
return;
}
const firstIdx = Array.from(selectedListIndices)[0];
speakText(displayedKeys[firstIdx]);
}
async function jumpToSelectedWord() {
if (selectedListIndices.size === 0) {
await uiAlert("퀴즈를 시작할 단어를 목록에서 먼저 선택해주세요.");
return;
}
const firstIdx = Array.from(selectedListIndices)[0];
const targetEng = displayedKeys[firstIdx];
const allKeys = Object.keys(decks[currentDeck] || {});
const realIdx = allKeys.indexOf(targetEng);
if (realIdx !== -1) {
progress[currentDeck] = realIdx;
saveAllState(false);
showQuizScreen();
}
}
async function resetDeckWords() {
if (await uiConfirm("[" + currentDeck + "]의 모든 단어를 비우시겠습니까?")) {
decks[currentDeck] = {};
progress[currentDeck] = 0;
saveAllState();
updateDeckSelectUI();
refreshWordList();
}
}
function loadQuestionAtCurrentIndex() {
setQuizDeleteBtn(false);
cancelHoverWordTranslate();
hideDragTransPopup();
const feedbackEl = document.getElementById("feedbackLabel");
feedbackEl.textContent = "";
hideMeaningEditSlot();
optionsVisible = false;
currentAnsweredCorrectly = false;
pendingSpeakExampleWord = null;
const words = decks[currentDeck] || {};
const engWords = Object.keys(words);
if (engWords.length === 0) {
showManageScreen();
return;
}
const idx = getCurrentIndex();
saveAllState(false);
currentQuestion = engWords[idx];
const correctAnswer = words[currentQuestion];
document.getElementById("quizInfoLabel").textContent = (idx + 1) + " / " + engWords.length;
document.getElementById("questionLabel").textContent = currentQuestion;
updateQuizSaveBtnUI();
currentOptions = [correctAnswer];
if (hideOptionsMode) {
hideOptionsUI();
} else {
document.getElementById("optBtn0").style.background = "#ffffff";
(function() { const b = document.getElementById("optBtn0"); b.style.fontSize = "22px"; b.style.whiteSpace = ""; b.style.padding = "18px 16px"; })();
revealOptions(true);
}
updateQuizExampleUI();
speakText(currentQuestion);
}
function hideOptionsUI() {
optionsVisible = false;
const btn = document.getElementById("optBtn0");
btn.textContent = "[ ? ] 정답 보기";
btn.style.fontSize = "22px";
btn.style.whiteSpace = "";
btn.style.padding = "18px 16px";
btn.disabled = false;
btn.style.background = "#ffffff";
const transEl = document.getElementById("quizExampleTrans");
if (transEl) {
transEl.style.display = "none";
transEl.textContent = "";
}
}
function pressQuizSpace() {
if (!optionsVisible) revealOptions(true);
speakQuestionWord();
}
function speakQuestionWord() {
if (inQuizMode && currentQuestion) speakText(currentQuestion);
}
function onOptBtn0Click() {
if (!optionsVisible) {
revealOptions();
return;
}
if (!currentAnsweredCorrectly) checkAnswer(0);
if (currentDisplayedExample) speakExampleFromWordIndex(0);
}
function renderQuizExample(word, exText, isManual, fromHistoryNav) {
const exBox = document.getElementById("quizExampleBox");
const exTextEl = document.getElementById("quizExampleText");
const transEl = document.getElementById("quizExampleTrans");
if (!exBox || !exTextEl) return;
const trimmed = (exText || "").trim();
if (word && trimmed && !fromHistoryNav) {
const wordKey = word.trim().toLowerCase();
if (!Array.isArray(wordExampleHistoryMap[wordKey])) {
wordExampleHistoryMap[wordKey] = [];
wordExampleCursorMap[wordKey] = -1;
}
const hist = wordExampleHistoryMap[wordKey];
const cur = wordExampleCursorMap[wordKey];
if (cur < 0 || hist[cur] !== trimmed) {
if (cur >= 0 && cur < hist.length - 1) {
hist.splice(cur + 1);
}
hist.push(trimmed);
if (hist.length > 50) hist.shift();
wordExampleCursorMap[wordKey] = hist.length - 1;
}
lastShownExampleMap[wordKey] = trimmed;
}
updateRefreshExampleBtnLabel(word);
currentDisplayedExample = trimmed;
if (currentDisplayedExample) {
renderClickableExampleText(exTextEl, currentDisplayedExample);
exBox.style.display = "flex";
if (optionsVisible) {
updateQuizExampleTranslationUI();
if (pendingSpeakExampleWord === word) {
pendingSpeakExampleWord = null;
speakExampleFromWordIndex(0);
}
} else if (transEl) {
transEl.style.display = "none";
transEl.textContent = "";
}
} else {
exTextEl.textContent = "";
exBox.style.display = "none";
if (transEl) {
transEl.style.display = "none";
transEl.textContent = "";
}
}
}
function updateQuizExampleUI(forceDifferent) {
const exBox = document.getElementById("quizExampleBox");
const exTextEl = document.getElementById("quizExampleText");
const transEl = document.getElementById("quizExampleTrans");
if (!exBox || !exTextEl) return;
if (currentExampleAbortController) {
try { currentExampleAbortController.abort(); } catch (e) {}
currentExampleAbortController = null;
}
const reqId = ++exampleRequestSeq;
const word = currentQuestion;
if (!word) {
renderQuizExample("", "", false);
return;
}
const wordKey = word.trim().toLowerCase();
const kor = (decks[currentDeck] && decks[currentDeck][word]) ? decks[currentDeck][word] : "";
const savedManualEx = getExample(word);
const manual = isManualExample(word);
if (manual && savedManualEx && !forceDifferent) {
renderQuizExample(word, savedManualEx, true);
schedulePrefetchNextWord();
return;
}
if (!autoFetchExample) {
renderQuizExample(word, savedManualEx, manual);
return;
}
const savedAiList = getSavedAiExamples(word);
const geminiKey = getGeminiApiKey();
if (!forceDifferent && prefetchedExampleMap[wordKey]) {
const pre = prefetchedExampleMap[wordKey];
delete prefetchedExampleMap[wordKey];
if (pre.translation) {
sessionExampleTransMap[pre.example] = pre.translation;
}
lastShownExampleMap[wordKey] = pre.example;
renderQuizExample(word, pre.example, false);
schedulePrefetchNextWord();
return;
}
if (geminiKey) {
currentDisplayedExample = "";
if (transEl) {
transEl.style.display = "none";
transEl.textContent = "";
}
updateRefreshExampleBtnLabel(word);
exTextEl.textContent = savedAiList.length < MAX_SAVED_AI_EXAMPLES
? "✨ AI가 새로운 예문 생성 중... (" + (savedAiList.length + 1) + "/" + MAX_SAVED_AI_EXAMPLES + ")"
: "✨ AI가 새로운 예문 생성 중...";
exBox.style.display = "flex";
autoFetchGeminiExampleForWord(word, kor, reqId, geminiKey);
return;
}
if (savedAiList.length > 0) {
const candidates = savedAiList.map(function(item) { return item.ex; });
const picked = pickDifferentExample(wordKey, candidates);
renderQuizExample(word, picked, false);
return;
}
renderQuizExample(word, "", false);
}
async function autoFetchGeminiExampleForWord(word, kor, reqId, apiKey) {
const wordKey = word.trim().toLowerCase();
const savedAiList = getSavedAiExamples(word);
const recentShown = aiShownHistoryMap[wordKey] || [];
const prevList = Array.from(new Set(savedAiList.map(function(item) { return item.ex; }).concat(recentShown)));
const controller = new AbortController();
currentExampleAbortController = controller;
const timer = setTimeout(function() { controller.abort(); }, 18000);
try {
const out = await resolveAndCallGemini(word, kor, prevList, apiKey, getGeminiModel(), controller.signal);
clearTimeout(timer);
if (out.usedModel && out.usedModel !== getGeminiModel()) {
safeSetStorage("vocab_gemini_model", out.usedModel);
}
const res = out.res;
if (reqId !== exampleRequestSeq || !inQuizMode || currentQuestion !== word) return;
if (!Array.isArray(aiShownHistoryMap[wordKey])) aiShownHistoryMap[wordKey] = [];
aiShownHistoryMap[wordKey].push(res.example);
if (aiShownHistoryMap[wordKey].length > 25) aiShownHistoryMap[wordKey].shift();
const didSave = addSavedAiExample(word, res.example, res.translation);
if (didSave) {
saveAllState(false);
}
lastShownExampleMap[wordKey] = res.example;
renderQuizExample(word, res.example, false);
schedulePrefetchNextWord();
} catch (e) {
clearTimeout(timer);
if (reqId !== exampleRequestSeq || !inQuizMode || currentQuestion !== word) return;
if (savedAiList.length > 0) {
const candidates = savedAiList.map(function(item) { return item.ex; });
const picked = pickDifferentExample(wordKey, candidates);
renderQuizExample(word, picked, false);
} else {
renderQuizExample(word, "", false);
}
} finally {
if (currentExampleAbortController === controller) {
currentExampleAbortController = null;
}
}
}
const AI_BATCH_SIZE = 5;
async function callGeminiBatchExamplesAPI(items, apiKey, model, signal) {
const lines = items.map(function(it, i) {
const avoid = (it.prevList && it.prevList.length > 0)
? " | Avoid: " + it.prevList.slice(-4).join(" / ")
: "";
return (i + 1) + ". \"" + it.word + "\" (Korean: \"" + (it.kor || "") + "\")" + avoid;
}).join("\n");
const promptText =
"Create ONE natural, practical English example sentence (8 to 18 words) and its natural Korean translation for EACH word below.\n" +
"Each sentence must use the exact English word/phrase and vary in topic.\n" +
"Words:\n" + lines + "\n\n" +
"Return ONLY a valid JSON array of objects with keys: \"word\", \"example\", \"translation\".";
const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(apiKey);
const res = await fetch(url, {
method: "POST",
headers: { "Content-Type": "application/json" },
signal: signal,
body: JSON.stringify({
contents: [{ parts: [{ text: promptText }] }],
generationConfig: {
temperature: 1.0,
responseMimeType: "application/json"
}
})
});
if (!res.ok) {
const errText = await res.text().catch(function() { return ""; });
const err = new Error("API 오류 (" + res.status + ")" + (errText ? ": " + errText.slice(0, 140) : ""));
err.status = res.status;
throw err;
}
const data = await res.json();
const rawText = data && data.candidates && data.candidates[0] &&
data.candidates[0].content && data.candidates[0].content.parts &&
data.candidates[0].content.parts[0] ? data.candidates[0].content.parts[0].text : "";
if (!rawText) throw new Error("빈 응답");
let parsed = null;
try {
parsed = JSON.parse(rawText);
} catch (e) {
const match = rawText.match(/\[[\s\S]*\]/);
if (match) parsed = JSON.parse(match[0]);
}
if (!Array.isArray(parsed)) throw new Error("배열 JSON 파싱 실패");
return parsed;
}
async function resolveAndCallGeminiBatch(items, apiKey, preferredModel, signal) {
if (preferredModel && preferredModel !== "auto") {
try {
const list = await callGeminiBatchExamplesAPI(items, apiKey, preferredModel, signal);
return { list: list, usedModel: preferredModel };
} catch (err) {
if (err.status !== 404) throw err;
}
}
const available = await fetchAvailableGeminiModels(apiKey, signal);
const tryOrder = available.length > 0
? available.slice(0, 5)
: ["gemini-flash-lite-latest", "gemini-flash-latest", "gemini-2.5-flash-lite"];
let lastErr = new Error("사용 가능한 모델을 찾지 못했습니다.");
for (let i = 0; i < tryOrder.length; i++) {
const candidate = tryOrder[i];
if (candidate === preferredModel) continue;
try {
const list = await callGeminiBatchExamplesAPI(items, apiKey, candidate, signal);
return { list: list, usedModel: candidate };
} catch (err) {
lastErr = err;
if (err.name === "AbortError" || err.status === 401 || err.status === 403) throw err;
}
}
throw lastErr;
}
function findNextRoundPrefetchTargets(maxCount, includeCurrent) {
const words = decks[currentDeck] || {};
const engWords = Object.keys(words);
if (engWords.length === 0) return [];
const startIdx = getCurrentIndex();
const results = [];
const pickedKeys = new Set();
for (let targetLevel = 0; targetLevel < MAX_SAVED_AI_EXAMPLES && results.length < maxCount; targetLevel++) {
const startOffset = includeCurrent ? 0 : 1;
for (let offset = startOffset; offset < engWords.length + startOffset && results.length < maxCount; offset++) {
const idx = (startIdx + offset) % engWords.length;
const w = engWords[idx];
if (!w) continue;
if (!includeCurrent && w === currentQuestion && targetLevel === 0) continue;
if (isManualExample(w) && getExample(w)) continue;
const wKey = w.trim().toLowerCase();
if (pickedKeys.has(wKey) || prefetchInFlightSet.has(wKey)) continue;
const savedList = getSavedAiExamples(w);
if (savedList.length === targetLevel) {
pickedKeys.add(wKey);
const recentShown = aiShownHistoryMap[wKey] || [];
const prevList = Array.from(new Set(savedList.map(function(item) { return item.ex; }).concat(recentShown)));
results.push({ word: w, wordKey: wKey, kor: words[w] || "", savedCount: savedList.length, prevList: prevList });
}
}
}
return results;
}
function schedulePrefetchNextWord(delayMs) {
if (prefetchTimer) {
clearTimeout(prefetchTimer);
prefetchTimer = null;
}
if (!inQuizMode || !autoFetchExample || batchPrefetchRunning) return;
const apiKey = getGeminiApiKey();
if (!apiKey) return;
const wait = typeof delayMs === "number" ? delayMs : 2500;
prefetchTimer = setTimeout(async function() {
prefetchTimer = null;
if (!inQuizMode || !autoFetchExample || batchPrefetchRunning) return;
const targets = findNextRoundPrefetchTargets(AI_BATCH_SIZE, false);
if (targets.length === 0) return;
targets.forEach(function(t) { prefetchInFlightSet.add(t.wordKey); });
const targetByKey = {};
targets.forEach(function(t) { targetByKey[t.wordKey] = t; });
const controller = new AbortController();
const timer = setTimeout(function() { controller.abort(); }, 25000);
let nextDelay = 5000;
try {
const out = await resolveAndCallGeminiBatch(targets, apiKey, getGeminiModel(), controller.signal);
clearTimeout(timer);
if (out.usedModel && out.usedModel !== getGeminiModel()) {
safeSetStorage("vocab_gemini_model", out.usedModel);
}
let anySaved = false;
(out.list || []).forEach(function(item, idx) {
if (!item || !item.example) return;
const itemKey = item.word ? String(item.word).trim().toLowerCase() : "";
const target = targetByKey[itemKey] || targets[idx];
if (!target) return;
const exText = String(item.example).trim();
const koText = item.translation ? String(item.translation).trim() : "";
if (!Array.isArray(aiShownHistoryMap[target.wordKey])) aiShownHistoryMap[target.wordKey] = [];
aiShownHistoryMap[target.wordKey].push(exText);
if (aiShownHistoryMap[target.wordKey].length > 25) aiShownHistoryMap[target.wordKey].shift();
if (koText) sessionExampleTransMap[exText] = koText;
if (addSavedAiExample(target.word, exText, koText)) {
anySaved = true;
}
if (!prefetchedExampleMap[target.wordKey]) {
prefetchedExampleMap[target.wordKey] = { example: exText, translation: koText };
}
if (target.word === currentQuestion) {
updateRefreshExampleBtnLabel(currentQuestion);
}
});
if (anySaved) saveAllState(false);
} catch (e) {
clearTimeout(timer);
nextDelay = (e && e.status === 429) ? 60000 : 8000;
} finally {
targets.forEach(function(t) { prefetchInFlightSet.delete(t.wordKey); });
}
if (inQuizMode && autoFetchExample && !batchPrefetchRunning) {
schedulePrefetchNextWord(nextDelay);
}
}, wait);
}
async function toggleBatchPrefetchExamples() {
const btn = document.getElementById("btnBatchPrefetch");
if (batchPrefetchRunning) {
batchPrefetchRunning = false;
if (btn) btn.textContent = "⏳ 중지 중...";
return;
}
const apiKey = getGeminiApiKey();
if (!apiKey) {
await uiAlert("먼저 상단의 [✨ AI 키 설정]에서 Gemini API 키를 연결해주세요.");
return;
}
const words = decks[currentDeck] || {};
const engWords = Object.keys(words);
if (engWords.length === 0) {
await uiAlert("현재 단어장에 단어가 없습니다.");
return;
}
const startIdx = getCurrentIndex();
const countStr = await uiPrompt(
"[" + currentDeck + "]의 " + (startIdx + 1) + "번 단어부터 라운드 순서(1개씩 전체 → 2개씩 전체 → 3개 → 4개)로 " + AI_BATCH_SIZE + "개씩 묶어 예문을 미리 생성합니다.\n총 몇 개의 예문을 미리 생성할까요? (25~100개 권장)",
"30"
);
if (!countStr) return;
const targetCount = Math.max(1, Math.min(200, parseInt(countStr, 10) || 0));
if (!targetCount) return;
batchPrefetchRunning = true;
let created = 0;
let failed = 0;
while (batchPrefetchRunning && created < targetCount) {
const batchSize = Math.min(AI_BATCH_SIZE, targetCount - created);
const targets = findNextRoundPrefetchTargets(batchSize, true);
if (targets.length === 0) break;
const targetByKey = {};
targets.forEach(function(t) { targetByKey[t.wordKey] = t; });
if (btn) btn.textContent = "⏹️ 묶음 생성 중 (" + created + "/" + targetCount + ") · 클릭 시 중지";
const controller = new AbortController();
const timer = setTimeout(function() { controller.abort(); }, 25000);
try {
const out = await resolveAndCallGeminiBatch(targets, apiKey, getGeminiModel(), controller.signal);
clearTimeout(timer);
if (out.usedModel && out.usedModel !== getGeminiModel()) {
safeSetStorage("vocab_gemini_model", out.usedModel);
}
let anySaved = false;
(out.list || []).forEach(function(item, idx) {
if (!item || !item.example) return;
const itemKey = item.word ? String(item.word).trim().toLowerCase() : "";
const target = targetByKey[itemKey] || targets[idx];
if (!target) return;
const exText = String(item.example).trim();
const koText = item.translation ? String(item.translation).trim() : "";
if (addSavedAiExample(target.word, exText, koText)) {
anySaved = true;
created++;
}
});
if (anySaved) {
saveAllState(false);
if (!inQuizMode) refreshWordList();
}
} catch (err) {
clearTimeout(timer);
failed += targets.length;
if (err && err.status === 429) {
await uiAlert("⚠️ Gemini API 호출 한도(429)에 도달해 미리 생성을 일시 중단합니다. (" + created + "개 완료)");
batchPrefetchRunning = false;
break;
}
}
if (batchPrefetchRunning && created < targetCount) {
await new Promise(function(r) { setTimeout(r, 2500); });
}
}
batchPrefetchRunning = false;
if (btn) btn.textContent = "✨ 예문 미리 만들기";
if (!inQuizMode) refreshWordList();
await uiAlert("✨ 예문 미리 만들기 완료!\n새로 저장된 예문: " + created + "개" + (failed > 0 ? " (실패: " + failed + "개)" : ""));
}
function refreshAutoExample() {
if (!currentQuestion) return;
updateQuizExampleUI(true);
}
function prevAutoExample() {
const word = currentQuestion;
if (!word) return;
const wordKey = word.trim().toLowerCase();
const hist = wordExampleHistoryMap[wordKey] || [];
let cur = typeof wordExampleCursorMap[wordKey] === "number" ? wordExampleCursorMap[wordKey] : -1;
if (cur > 0 && hist[cur - 1]) {
cur -= 1;
wordExampleCursorMap[wordKey] = cur;
lastShownExampleMap[wordKey] = hist[cur];
renderQuizExample(word, hist[cur], false, true);
return;
}
const savedAiList = getSavedAiExamples(word);
if (savedAiList.length > 1) {
const list = savedAiList.map(function(item) { return item.ex; });
const idx = list.indexOf(currentDisplayedExample);
const prevIdx = idx > 0 ? idx - 1 : list.length - 1;
const prevEx = list[prevIdx];
wordExampleHistoryMap[wordKey] = [prevEx];
wordExampleCursorMap[wordKey] = 0;
lastShownExampleMap[wordKey] = prevEx;
renderQuizExample(word, prevEx, false, true);
}
}
function speakCurrentExample() {
const ex = currentDisplayedExample || getExample(currentQuestion);
if (ex) speakExampleFromWordIndex(0);
}
function openExampleModal(eng) {
if (!eng) return;
editingExampleWord = eng;
const kor = (decks[currentDeck] && decks[currentDeck][eng]) ? decks[currentDeck][eng] : "";
document.getElementById("exampleModalTitle").textContent = "📝 예문 추가 / 수정 : " + eng;
document.getElementById("exampleModalSub").textContent = kor ? "뜻: " + kor : "단어에 대한 예문을 직접 입력하거나 Gemini AI로 생성하세요.";
const ta = document.getElementById("exampleTextarea");
ta.value = (inQuizMode && eng === currentQuestion && currentDisplayedExample) ? currentDisplayedExample : getExample(eng);
document.getElementById("exampleModal").style.display = "flex";
setTimeout(function() { ta.focus(); }, 50);
}
async function openExampleModalForSelected() {
if (selectedListIndices.size === 0) {
await uiAlert("예문을 추가/수정할 단어를 목록에서 먼저 선택해주세요.");
return;
}
const firstIdx = Array.from(selectedListIndices)[0];
openExampleModal(displayedKeys[firstIdx]);
}
function closeExampleModal() {
document.getElementById("exampleModal").style.display = "none";
editingExampleWord = null;
}
function saveExampleFromModal() {
if (!editingExampleWord) return;
const exVal = document.getElementById("exampleTextarea").value.trim();
setExample(editingExampleWord, exVal, true);
saveAllState(false);
if (inQuizMode) {
updateQuizExampleUI(false);
showVocabToast(exVal ? "📝 '" + editingExampleWord + "' 예문이 저장되었습니다!" : "🗑️ 예문이 삭제되었습니다.");
} else {
refreshWordList();
}
closeExampleModal();
}
async function deleteExampleFromModal() {
if (!editingExampleWord) return;
const wordKey = editingExampleWord.trim().toLowerCase();
const hasManual = !!getExample(editingExampleWord);
const hasAi = getSavedAiExamples(editingExampleWord).length > 0;
if (!hasManual && !hasAi) {
document.getElementById("exampleTextarea").value = "";
closeExampleModal();
return;
}
if (await uiConfirm("'" + editingExampleWord + "'의 저장된 예문(AI 예문 포함)을 모두 삭제하시겠습니까?")) {
setExample(editingExampleWord, "", false);
const aiMap = getSavedAiExamplesMap();
delete aiMap[wordKey];
saveAllState(false);
if (inQuizMode) updateQuizExampleUI(false);
else refreshWordList();
closeExampleModal();
}
}
async function fetchDictionaryExample() {
if (!editingExampleWord) return;
const geminiKey = getGeminiApiKey();
if (!geminiKey) {
await uiAlert("먼저 상단의 [✨ AI 예문 설정]에서 Gemini API 키를 연결해주세요.");
return;
}
const btn = document.getElementById("btnFetchExample");
const ta = document.getElementById("exampleTextarea");
const origText = btn.textContent;
btn.disabled = true;
btn.textContent = "⏳ AI 예문 생성 중...";
try {
const word = editingExampleWord;
const kor = (decks[currentDeck] && decks[currentDeck][word]) ? decks[currentDeck][word] : "";
const prevList = getSavedAiExamples(word).map(function(item) { return item.ex; });
const controller = new AbortController();
const timer = setTimeout(function() { controller.abort(); }, 18000);
const out = await resolveAndCallGemini(word, kor, prevList, geminiKey, getGeminiModel(), controller.signal);
clearTimeout(timer);
if (out.usedModel && out.usedModel !== getGeminiModel()) {
safeSetStorage("vocab_gemini_model", out.usedModel);
}
const aiRes = out.res;
if (aiRes && aiRes.example) {
if (addSavedAiExample(word, aiRes.example, aiRes.translation)) {
saveAllState(false);
}
ta.value = aiRes.example;
speakText(aiRes.example);
}
} catch (e) {
await uiAlert("AI 예문 생성에 실패했습니다. API 키나 네트워크 상태를 확인해주세요.");
} finally {
btn.disabled = false;
btn.textContent = origText;
}
}
function revealOptions(fromInit) {
optionsVisible = true;
const btn = document.getElementById("optBtn0");
btn.textContent = currentOptions[0];
btn.disabled = false;
btn.style.background = "#e6f4ea";
fitMeaningText();
updateQuizExampleTranslationUI();
if (!fromInit) {
if (currentDisplayedExample) {
pendingSpeakExampleWord = null;
speakExampleFromWordIndex(0);
} else if (autoFetchExample && currentQuestion) {
pendingSpeakExampleWord = currentQuestion;
}
}
}
async function updateQuizExampleTranslationUI() {
const transEl = document.getElementById("quizExampleTrans");
if (!transEl) return;
const word = currentQuestion;
const ex = currentDisplayedExample || getExample(word);
if (!optionsVisible || !ex) {
transEl.style.display = "none";
transEl.textContent = "";
return;
}
const cached = getExampleTranslation(ex);
if (cached) {
transEl.textContent = "💬 " + cached;
transEl.style.display = "block";
return;
}
transEl.textContent = "⏳ 예문 번역 중...";
transEl.style.display = "block";
const translated = await fetchKoreanTranslation(ex);
if (translated) {
setExampleTranslation(ex, translated);
saveAllState(false);
if (inQuizMode && optionsVisible && currentQuestion === word && currentDisplayedExample === ex) {
transEl.textContent = "💬 " + translated;
transEl.style.display = "block";
}
} else {
if (inQuizMode && currentQuestion === word && currentDisplayedExample === ex) {
transEl.style.display = "none";
transEl.textContent = "";
}
}
}
function checkAnswer(idx) {
if (!currentQuestion) return;
const selected = currentOptions[idx];
const correct = decks[currentDeck][currentQuestion];
const feedbackEl = document.getElementById("feedbackLabel");
if (selected === correct) {
currentAnsweredCorrectly = true;
document.getElementById("optBtn0").style.background = "#e6f4ea";
if (autoNextOnCorrect) {
feedbackEl.textContent = "⭕ 확인 완료!";
feedbackEl.style.color = "#2e7d32";
setTimeout(function() {
advanceAndNext();
}, 220);
} else {
showMeaningEditButton();
}
} else {
document.getElementById("optBtn" + idx).style.background = "#ffcdd2";
if (autoSaveWrong && decks[targetDeck]) {
if (targetDeck !== currentDeck) {
const eng = currentQuestion;
const kor = decks[currentDeck][eng];
const alreadyExists = Object.prototype.hasOwnProperty.call(decks[targetDeck], eng);
decks[targetDeck][eng] = kor;
saveAllState();
updateDeckSelectUI();
const saveBtn = document.getElementById("quizSaveBtn");
saveBtn.textContent = "✔️ [" + targetDeck + "]에 자동 세이브 완료!";
saveBtn.classList.add("is-saved");
const totalInTarget = Object.keys(decks[targetDeck]).length;
feedbackEl.textContent = alreadyExists
? "❌ 오답입니다! (이미 [" + targetDeck + "]에 있음 · 총 " + totalInTarget + "단어) 발음을 다시 듣고 맞춰보세요."
: "❌ 오답입니다! 💾 [" + targetDeck + "]에 자동 세이브되었습니다! (총 " + totalInTarget + "단어)";
feedbackEl.style.color = "#c62828";
} else {
feedbackEl.textContent = "❌ 오답입니다! (현재 노트가 오답노트 지정과 같아 중복 저장 생략) 발음을 다시 듣고 맞춰보세요.";
feedbackEl.style.color = "#c62828";
}
} else {
feedbackEl.textContent = "❌ 오답입니다! 발음을 다시 듣고 맞춰보세요.";
feedbackEl.style.color = "#c62828";
}
speakText(currentQuestion);
}
}
function makeMeaningButton(label, className, onClick) {
const b = document.createElement("button");
b.type = "button";
b.className = className;
b.textContent = label;
b.style.cssText = "padding:9px 18px; font-size:15px;";
b.onclick = onClick;
return b;
}
function fitMeaningText() {
const btn = document.getElementById("optBtn0");
if (!btn || !optionsVisible) return;
const hasEdit = !!btn.querySelector(".meaning-edit-btn");
const side = (hasEdit ? 84 : 12) + "px";
btn.style.paddingLeft = side;
btn.style.paddingRight = side;
btn.style.whiteSpace = "nowrap";
let size = 22;
btn.style.fontSize = size + "px";
const tooWide = function() {
const r = document.createRange();
r.selectNodeContents(btn.firstChild);
return r.getBoundingClientRect().width > btn.clientWidth - 2 * parseFloat(side);
};
while (size > 13 && tooWide()) {
size -= 1;
btn.style.fontSize = size + "px";
}
if (tooWide()) btn.style.whiteSpace = "normal";
}
window.addEventListener("resize", function() { fitMeaningText(); });
function hideMeaningEditSlot() {
const old = document.querySelector("#optBtn0 .meaning-edit-btn");
if (old) { old.remove(); fitMeaningText(); }
}
function showMeaningEditButton() {
document.getElementById("feedbackLabel").textContent = "";
hideMeaningEditSlot();
const b = document.createElement("span");
b.className = "meaning-edit-btn";
b.setAttribute("role", "button");
b.textContent = "✏️ 수정";
b.onclick = function(e) { e.stopPropagation(); openMeaningEditor(); };
document.getElementById("optBtn0").appendChild(b);
fitMeaningText();
}
function openMeaningEditor() {
const word = currentQuestion;
const deck = currentDeck;
if (!word || !decks[deck]) return;
hideMeaningEditSlot();
const area = document.getElementById("feedbackLabel");
area.textContent = "";
const row = document.createElement("div");
row.style.cssText = "display:flex; flex-wrap:wrap; gap:6px; justify-content:center;";
const input = document.createElement("input");
input.type = "text";
input.id = "meaningEditInput";
input.className = "text-input";
input.style.cssText = "flex:1; min-width:180px; font-size:18px;";
input.value = decks[deck][word] || "";
const save = function() {
if (currentQuestion !== word || currentDeck !== deck) return;
const next = input.value.trim();
if (!next) { input.focus(); return; }
decks[deck][word] = next;
currentOptions = [next];
document.getElementById("optBtn0").textContent = next;
fitMeaningText();
saveAllState();
showMeaningEditButton();
};
input.onkeydown = function(e) {
if (e.isComposing || e.keyCode === 229) return;
if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); save(); }
else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); showMeaningEditButton(); }
};
row.appendChild(input);
row.appendChild(makeMeaningButton("💾 저장", "btn-blue", save));
row.appendChild(makeMeaningButton("취소", "", showMeaningEditButton));
area.appendChild(row);
input.focus();
}
function prevQuestion() {
const words = decks[currentDeck] || {};
const len = Object.keys(words).length;
if (len === 0) return;
const idx = getCurrentIndex();
progress[currentDeck] = (idx - 1 + len) % len;
saveAllState(false);
loadQuestionAtCurrentIndex();
}
async function advanceAndNext() {
const words = decks[currentDeck] || {};
const len = Object.keys(words).length;
if (len === 0) return;
const idx = getCurrentIndex();
if (idx + 1 >= len) {
showVocabToast("🎉 마지막 단어(" + len + "번)까지 모두 풀었습니다! 다시 1번 단어부터 시작합니다.", true);
progress[currentDeck] = 0;
} else {
progress[currentDeck] = idx + 1;
}
saveAllState(false);
loadQuestionAtCurrentIndex();
}
function showVocabToast(msg, top) {
parent.postMessage({ t: "vocab-toast", msg: msg, top: !!top }, "*");
}
function sendToDeck() {
if (!currentQuestion) return;
const feedbackEl = document.getElementById("feedbackLabel");
if (targetDeck === currentDeck) {
showVocabToast("⚠️ 현재 풀고 있는 노트와 저장할 노트가 같습니다!");
return;
}
const eng = currentQuestion;
const kor = decks[currentDeck][eng];
decks[targetDeck][eng] = kor;
saveAllState();
updateDeckSelectUI();
updateQuizSaveBtnUI();
feedbackEl.textContent = "";
}
let lastDeletedWord = null;
let quizRestoreMode = false;
function setQuizDeleteBtn(restore) {
quizRestoreMode = restore;
const btn = document.getElementById("quizDeleteBtn");
if (!btn) return;
btn.className = restore ? "btn-restore" : "btn-red";
btn.textContent = restore ? "↩️ 복구" : "🗑️ 삭제";
}
function onQuizDeleteBtnClick() {
if (quizRestoreMode) restoreDeletedWord();
else deleteCurrentQuizWord();
}
function restoreDeletedWord() {
const d = lastDeletedWord;
if (!d || !decks[d.deck]) return;
const entries = Object.entries(decks[d.deck]);
if (!(d.eng in decks[d.deck])) entries.splice(Math.min(d.idx, entries.length), 0, [d.eng, d.kor]);
Object.keys(decks[d.deck]).forEach(k => delete decks[d.deck][k]);
entries.forEach(([k, val]) => { decks[d.deck][k] = val; });
progress[d.deck] = Math.min(d.idx, entries.length - 1);
lastDeletedWord = null;
saveAllState();
updateDeckSelectUI();
loadQuestionAtCurrentIndex();
showVocabToast("↩️ '" + d.eng + "' 단어를 복구했어요.");
}
async function deleteCurrentQuizWord() {
if (!currentQuestion) return;
const eng = currentQuestion;
const kor = decks[currentDeck][eng] || "";
const delIdx = Object.keys(decks[currentDeck]).indexOf(eng);
if (await uiConfirm("현재 문제인 '" + eng + " (" + kor + ")' 단어를\n[" + currentDeck + "]에서 정말 삭제하시겠습니까?")) {
lastDeletedWord = { deck: currentDeck, eng: eng, kor: kor, idx: delIdx };
delete decks[currentDeck][eng];
const remaining = Object.keys(decks[currentDeck]).length;
if (remaining < 1) {
progress[currentDeck] = 0;
saveAllState();
updateDeckSelectUI();
await uiAlert("[" + currentDeck + "]의 모든 단어를 비웠습니다! 관리 화면으로 이동합니다.");
showManageScreen();
} else {
if ((progress[currentDeck] || 0) >= remaining) {
progress[currentDeck] = 0;
}
saveAllState();
updateDeckSelectUI();
loadQuestionAtCurrentIndex();
setQuizDeleteBtn(true);
}
}
}
function soloKeyKind(e) {
if (e.key === "Control" || e.code === "ControlLeft" || e.code === "ControlRight" || e.key === "HanjaMode") return "ctrl";
if (e.key === "Shift") return "shift";
return "";
}
let soloKey = "";
function trackSoloKeyDown(e) {
const kind = soloKeyKind(e);
if (e.repeat && kind) return;
const combined = e.altKey || e.metaKey || (kind === "ctrl" ? e.shiftKey : e.ctrlKey);
soloKey = kind && !combined ? kind : "";
}
function takeSoloKey(e) {
const kind = soloKeyKind(e);
if (!kind) return "";
const alone = soloKey === kind;
soloKey = "";
const el = document.activeElement;
if (!alone || (el && /^(input|textarea|select)$/i.test(el.tagName))) return "";
return kind;
}
window.addEventListener("mousedown", function() { soloKey = ""; }, true);
function pressQuizSoloKey(kind) {
const open = Array.prototype.some.call(document.querySelectorAll("#customDialogModal, #aiModal, #exampleModal, #targetModal"), function(el) { return el.style.display === "flex"; });
if (!inQuizMode || open) return;
if (kind === "ctrl") pressQuizSpace();
else speakCurrentExample();
}
window.addEventListener("keyup", function(e) {
const kind = takeSoloKey(e);
if (!kind) return;
e.preventDefault();
pressQuizSoloKey(kind);
});
window.addEventListener("keydown", function(e) {
trackSoloKeyDown(e);
if (soloKeyKind(e)) return;
const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : "";
if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;
if (document.getElementById("customDialogModal").style.display === "flex") return;
if (document.getElementById("aiModal").style.display === "flex") {
if (e.code === "Escape") {
e.preventDefault();
closeAiModal();
}
return;
}
if (document.getElementById("exampleModal").style.display === "flex") {
if (e.code === "Escape") {
e.preventDefault();
closeExampleModal();
}
return;
}
if (document.getElementById("targetModal").style.display === "flex") return;
if (e.code === "Escape") {
const dp = document.getElementById("dragTransPopup");
if (dp && dp.style.display === "flex") {
e.preventDefault();
hideDragTransPopup();
return;
}
}
if (e.key === "t" || e.key === "T" || e.key === "ㅅ" || e.code === "KeyT") {
e.preventDefault();
focusInlineTranslator();
return;
}
if (inQuizMode) {
if (e.code === "Space") {
e.preventDefault();
if (e.repeat) return;
pressQuizSpace();
} else if (e.code === "Enter") {
if (optionsVisible) {
e.preventDefault();
advanceAndNext();
}
} else if (e.code === "ArrowLeft") {
e.preventDefault();
prevQuestion();
} else if (e.code === "ArrowRight") {
e.preventDefault();
advanceAndNext();
} else if (e.code === "ArrowDown" || e.key === "s" || e.key === "S" || e.key === "ㄴ" || e.code === "KeyS") {
e.preventDefault();
sendToDeck();
} else if (e.code === "ArrowUp" || e.key === "w" || e.key === "W" || e.key === "ㅈ" || e.code === "KeyW") {
e.preventDefault();
deleteCurrentQuizWord();
} else if (e.key === "e" || e.key === "E" || e.key === "ㄷ" || e.code === "KeyE") {
e.preventDefault();
openExampleModal(currentQuestion);
} else if (e.key === "x" || e.key === "X" || e.key === "ㅌ" || e.code === "KeyX") {
e.preventDefault();
speakCurrentExample();
} else if (e.key === "z" || e.key === "Z" || e.key === "ㅋ" || e.code === "KeyZ") {
e.preventDefault();
prevAutoExample();
} else if (e.key === "c" || e.key === "C" || e.key === "ㅊ" || e.code === "KeyC") {
e.preventDefault();
refreshAutoExample();
} else if (e.key === "a" || e.key === "A" || e.key === "ㅁ" || e.code === "KeyA") {
e.preventDefault();
prevQuestion();
} else if (e.key === "d" || e.key === "D" || e.key === "ㅇ" || e.code === "KeyD") {
e.preventDefault();
advanceAndNext();
} else if (e.key === "1") {
e.preventDefault();
if (!optionsVisible) {
revealOptions();
} else {
onOptBtn0Click();
}
} else if (e.code === "Delete") {
e.preventDefault();
deleteCurrentQuizWord();
}
} else {
if (e.code === "Delete") {
e.preventDefault();
deleteSelectedWords();
}
}
});
function exportAllData() {
const backupObj = {
words: decks,
progress: progress,
exported_at: new Date().toISOString()
};
const blob = new Blob([JSON.stringify(backupObj, null, 2)], { type: "application/json;charset=utf-8" });
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
a.href = url;
a.download = "vocab_backup_" + new Date().toISOString().slice(0,10) + ".json";
a.click();
URL.revokeObjectURL(url);
}
function importJsonFiles(event) {
const files = Array.from(event.target.files || []);
if (files.length === 0) return;
let loadedCount = 0;
files.forEach(function(file) {
const reader = new FileReader();
reader.onload = function(e) {
try {
const data = JSON.parse(e.target.result);
if (data.words && data.progress) {
decks = data.words;
progress = data.progress;
} else if ("_last_deck" in data || "_target_deck" in data) {
progress = data;
} else {
decks = data;
}
loadedCount++;
if (loadedCount === files.length) {
const lastD = progress["_last_deck"];
if (lastD && decks[lastD]) currentDeck = lastD;
else currentDeck = Object.keys(decks)[0];
const targetD = progress["_target_deck"];
if (targetD && decks[targetD]) targetDeck = targetD;
if (typeof progress["_auto_save_wrong"] === "boolean") {
autoSaveWrong = progress["_auto_save_wrong"];
}
autoFetchExample = true;
hideOptionsMode = true;
autoNextOnCorrect = false;
saveAllState();
updateDeckSelectUI();
updateTargetUI();
if (inQuizMode) showQuizScreen(); else showManageScreen();
uiAlert("파일 불러오기가 완료되었습니다!");
}
} catch (err) {
uiAlert(file.name + " 파일 형식이 올바르지 않습니다.");
}
};
reader.readAsText(file, "utf-8");
});
event.target.value = "";
}
function isCloudConnected() {
return !!(safeGetStorage("toeic_gist_token") && safeGetStorage("toeic_gist_id"));
}
function markCloudDirty() {
if (!isCloudConnected()) return;
if (safeGetStorage("vocab_cloud_dirty") !== "1") {
safeSetStorage("vocab_cloud_dirty", "1");
updateSyncBanner();
parent.postMessage({ t: "vocab-dirty" }, "*");
}
}
function updateSyncBanner() {
const statusEl = document.getElementById("syncStatusText");
const connected = isCloudConnected();
const dirty = connected && (safeGetStorage("vocab_cloud_dirty") === "1" || safeGetStorage("toeic_cloud_dirty") === "1");
if (dirty) {
statusEl.textContent = "🟠 미동기화 변경사항 있음 ([☁️ 클라우드 동기화]에서 올리기)";
statusEl.style.color = "#e65100";
} else if (connected) {
statusEl.textContent = "☁️ 수동 동기화 연결됨 (ID: " + safeGetStorage("toeic_gist_id").slice(0, 6) + "...)";
statusEl.style.color = "#1565c0";
} else {
statusEl.textContent = "🟢 기기 내부 자동저장 작동 중 (진행상황 보존됨)";
statusEl.style.color = "#37474f";
}
}
window.addEventListener("message", function(e) {
if (e.source === parent && e.data && e.data.t === "vocab-sync") updateSyncBanner();
});
let gtransTimer = null;
let gtransSeq = 0;
let gtransLastEng = "";
let gtransLastKor = "";
let gtransLastMain = "";
let gtransLastTargetLang = "ko";
let gtransDictExpanded = false;
let gtransLastDictGroups = [];
let gtransLastQuery = "";
function toggleGtransBody() {
const body = document.getElementById("gtransBody");
const btn = document.getElementById("btnToggleGtrans");
if (!body || !btn) return;
const hidden = body.style.display === "none";
body.style.display = hidden ? "flex" : "none";
btn.textContent = hidden ? "접기 ▲" : "펼치기 ▼";
}
function focusInlineTranslator() {
const body = document.getElementById("gtransBody");
const btn = document.getElementById("btnToggleGtrans");
if (body && body.style.display === "none") {
body.style.display = "flex";
if (btn) btn.textContent = "접기 ▲";
}
const inp = document.getElementById("gtransInput");
if (inp) {
inp.scrollIntoView({ behavior: "smooth", block: "center" });
setTimeout(function() {
inp.focus();
inp.select();
}, 120);
}
}
function clearGtrans() {
const inp = document.getElementById("gtransInput");
const out = document.getElementById("gtransOutput");
const clr = document.getElementById("gtransClearBtn");
const spell = document.getElementById("gtransSpell");
const dict = document.getElementById("gtransDict");
const addBtn = document.getElementById("btnGtransAddDeck");
const badge = document.getElementById("gtransDetectedBadge");
if (gtransTimer) { clearTimeout(gtransTimer); gtransTimer = null; }
gtransSeq++;
if (inp) { inp.value = ""; inp.focus(); }
if (clr) clr.style.display = "none";
if (out) { out.textContent = "번역 결과"; out.className = "gtrans-output-text placeholder"; }
if (spell) { spell.style.display = "none"; spell.innerHTML = ""; }
if (dict) { dict.style.display = "none"; dict.innerHTML = ""; }
if (addBtn) addBtn.style.display = "none";
if (badge) badge.textContent = "단축키 [T]로 바로 입력";
gtransLastEng = "";
gtransLastKor = "";
gtransLastMain = "";
gtransLastDictGroups = [];
gtransLastQuery = "";
}
function onGtransLangChange() {
const slEl = document.getElementById("gtransSourceLang");
const tlEl = document.getElementById("gtransTargetLang");
if (slEl && tlEl && slEl.value !== "auto" && slEl.value === tlEl.value) {
tlEl.value = slEl.value === "en" ? "ko" : "en";
}
runGtransNow();
}
function swapGtransLangs() {
const slEl = document.getElementById("gtransSourceLang");
const tlEl = document.getElementById("gtransTargetLang");
const inp = document.getElementById("gtransInput");
if (!slEl || !tlEl) return;
const curSl = slEl.value === "auto" ? (gtransLastTargetLang === "ko" ? "en" : "ko") : slEl.value;
const curTl = tlEl.value;
slEl.value = curTl;
tlEl.value = curSl;
if (gtransLastMain && inp) {
inp.value = gtransLastMain;
}
runGtransNow();
}
function onGtransInput() {
const inp = document.getElementById("gtransInput");
const clr = document.getElementById("gtransClearBtn");
const val = inp ? inp.value.trim() : "";
if (clr) clr.style.display = val ? "inline-block" : "none";
if (!val) {
clearGtrans();
return;
}
if (gtransTimer) clearTimeout(gtransTimer);
gtransTimer = setTimeout(function() {
gtransTimer = null;
runGtransNow();
}, 300);
}
function renderGtransDict() {
const dictEl = document.getElementById("gtransDict");
if (!dictEl) return;
if (!gtransLastDictGroups || gtransLastDictGroups.length === 0) {
dictEl.style.display = "none";
dictEl.innerHTML = "";
return;
}
dictEl.innerHTML = "";
const title = document.createElement("div");
title.className = "gtrans-dict-title";
title.textContent = "'" + gtransLastQuery + "'의 번역";
dictEl.appendChild(title);
let hasHiddenMore = false;
const maxPerGroup = gtransDictExpanded ? 20 : 3;
gtransLastDictGroups.forEach(function(grp) {
const groupDiv = document.createElement("div");
groupDiv.className = "gtrans-pos-group";
const posEl = document.createElement("div");
posEl.className = "gtrans-pos-label";
posEl.textContent = grp.pos;
groupDiv.appendChild(posEl);
const visibleEntries = grp.entries.slice(0, maxPerGroup);
if (grp.entries.length > maxPerGroup) hasHiddenMore = true;
visibleEntries.forEach(function(entry, idx) {
const row = document.createElement("div");
row.className = "gtrans-dict-row" + (idx === 0 ? " first" : "");
const termEl = document.createElement("div");
termEl.className = "gtrans-dict-term";
termEl.textContent = entry.term;
termEl.title = "클릭하면 발음 듣기";
termEl.onclick = function() {
if (!/[가-힣]/.test(entry.term)) speakText(entry.term);
};
row.appendChild(termEl);
if (entry.rev) {
const revEl = document.createElement("div");
revEl.className = "gtrans-dict-rev";
revEl.textContent = entry.rev;
row.appendChild(revEl);
}
groupDiv.appendChild(row);
});
dictEl.appendChild(groupDiv);
});
if (hasHiddenMore || gtransDictExpanded) {
const moreBtn = document.createElement("button");
moreBtn.type = "button";
moreBtn.className = "gtrans-more-btn";
moreBtn.textContent = gtransDictExpanded ? "접기 ⌃" : "더보기 ⌄";
moreBtn.onclick = function() {
gtransDictExpanded = !gtransDictExpanded;
renderGtransDict();
};
dictEl.appendChild(moreBtn);
}
dictEl.style.display = "flex";
}
async function runGtransNow() {
const inp = document.getElementById("gtransInput");
const out = document.getElementById("gtransOutput");
const slEl = document.getElementById("gtransSourceLang");
const tlEl = document.getElementById("gtransTargetLang");
const spellEl = document.getElementById("gtransSpell");
const addBtn = document.getElementById("btnGtransAddDeck");
const badge = document.getElementById("gtransDetectedBadge");
const text = inp ? inp.value.trim() : "";
if (!text) return;
const isKorean = /[가-힣]/.test(text);
let sl = slEl ? slEl.value : "auto";
let tl = tlEl ? tlEl.value : "ko";
if (sl === "auto") {
sl = isKorean ? "ko" : "en";
tl = isKorean ? "en" : "ko";
if (tlEl) tlEl.value = tl;
}
gtransLastTargetLang = tl;
if (badge) badge.textContent = (sl === "ko" ? "한국어" : "영어") + " → " + (tl === "ko" ? "한국어" : "영어");
const mySeq = ++gtransSeq;
out.textContent = "⏳ 번역 중...";
out.className = "gtrans-output-text placeholder";
const [res, aiMain] = await Promise.all([EngTranslate.rich(text, sl, tl), EngTranslate.ai(text, sl, tl, "")]);
if (mySeq !== gtransSeq) return;
if (aiMain && res) res.main = aiMain;
if (res && res.main) {
out.textContent = res.main;
out.className = "gtrans-output-text";
gtransLastMain = res.main;
gtransLastQuery = text;
gtransDictExpanded = false;
gtransLastDictGroups = res.dictGroups || [];
if (sl === "ko") {
gtransLastKor = text;
gtransLastEng = res.main;
} else {
gtransLastEng = text;
gtransLastKor = res.main;
}
if (spellEl) {
if (res.spellSuggestion && res.spellSuggestion.toLowerCase() !== text.toLowerCase()) {
spellEl.innerHTML = '이것을 찾으셨나요? <a href="#" id="gtransSpellLink">' + escapeHtmlSimple(res.spellSuggestion) + '</a>';
spellEl.style.display = "block";
const link = document.getElementById("gtransSpellLink");
if (link) {
link.onclick = function(e) {
e.preventDefault();
inp.value = res.spellSuggestion;
runGtransNow();
};
}
} else {
spellEl.style.display = "none";
spellEl.innerHTML = "";
}
}
if (addBtn) {
addBtn.style.display = "inline-block";
addBtn.textContent = "➕ [" + currentDeck + "]에 등록";
}
renderGtransDict();
} else {
out.textContent = "번역에 실패했습니다. 잠시 후 다시 시도해주세요.";
out.className = "gtrans-output-text placeholder";
gtransLastMain = "";
gtransLastEng = "";
gtransLastKor = "";
gtransLastDictGroups = [];
renderGtransDict();
if (addBtn) addBtn.style.display = "none";
}
}
function speakGtransSource() {
const text = (document.getElementById("gtransInput").value || "").trim();
if (text && !/[가-힣]/.test(text)) speakText(text);
else if (gtransLastEng) speakText(gtransLastEng);
}
function speakGtransResult() {
if (gtransLastMain && !/[가-힣]/.test(gtransLastMain)) speakText(gtransLastMain);
else if (gtransLastEng) speakText(gtransLastEng);
}
function copyGtransResult() {
if (!gtransLastMain) return;
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(gtransLastMain).then(function() {
showVocabToast("📋 '" + gtransLastMain + "' 복사되었습니다.");
}).catch(function() {});
}
}
function addGtransToDeck() {
if (!gtransLastEng || !gtransLastKor) return;
const eng = gtransLastEng.trim();
const kor = gtransLastKor.trim();
decks[currentDeck][eng] = kor;
saveAllState();
updateDeckSelectUI();
if (!inQuizMode) refreshWordList();
showVocabToast("✔️ '" + eng + " : " + kor + "' 단어가 [" + currentDeck + "]에 등록되었습니다!");
}
document.addEventListener("DOMContentLoaded", initApp);
window.addEventListener("message", function(e) {
if (e.source !== parent) return;
var m = e.data || {};
if (m.t !== "vocab-add" || !m.word) return;
if (!decks[targetDeck]) return;
var eng = String(m.word).trim(), kor = String(m.meaning || "").trim();
var exists = Object.prototype.hasOwnProperty.call(decks[targetDeck], eng);
if (!exists) decks[targetDeck][eng] = kor;
saveAllState();
updateDeckSelectUI();
if (!inQuizMode) refreshWordList();
try { updateQuizSaveBtnUI(); } catch (err) {}
parent.postMessage({ t: "vocab-added", word: eng, deck: targetDeck, exists: exists, total: Object.keys(decks[targetDeck]).length }, "*");
});
document.addEventListener("DOMContentLoaded", function() {
setTimeout(function() { parent.postMessage({ t: "vocab-ready" }, "*"); }, 0);
});
var ttsVoiceURI = safeGetStorage("vocab_tts_voice") || "";
function fillTtsVoices() {
var sel = document.getElementById("ttsVoiceSelect");
if (!sel || !("speechSynthesis" in window)) return;
var all = window.speechSynthesis.getVoices();
var vs = all.filter(function(x) { return /^en/i.test(x.lang); });
if (!vs.length) vs = all;
sel.innerHTML = "";
var d = document.createElement("option");
d.value = "";
d.textContent = "기본 목소리";
sel.appendChild(d);
vs.forEach(function(x) {
var o = document.createElement("option");
o.value = x.voiceURI;
o.textContent = x.name + " (" + x.lang + ")";
sel.appendChild(o);
});
sel.value = ttsVoiceURI;
if (sel.value !== ttsVoiceURI) sel.value = "";
}
function getTtsVoice() {
if (!ttsVoiceURI || !("speechSynthesis" in window)) return null;
var vs = window.speechSynthesis.getVoices();
for (var i = 0; i < vs.length; i++) { if (vs[i].voiceURI === ttsVoiceURI) return vs[i]; }
return null;
}
document.addEventListener("DOMContentLoaded", function() {
var sel = document.getElementById("ttsVoiceSelect");
if (!sel) return;
if (!("speechSynthesis" in window)) { sel.parentNode.style.display = "none"; return; }
fillTtsVoices();
window.speechSynthesis.onvoiceschanged = fillTtsVoices;
sel.onchange = function() {
ttsVoiceURI = sel.value;
safeSetStorage("vocab_tts_voice", ttsVoiceURI);
speakText("This is how this voice sounds.");
};
});
document.addEventListener("mousedown", function() { cancelHoverWordTranslate(); });
window.addEventListener("message", function(e) {
if (e.source !== parent) return;
var m = e.data || {};
if (m.t === "vocab-solo-key") pressQuizSoloKey(m.kind);
else if (m.t === "vocab-space") {
var open = Array.prototype.some.call(document.querySelectorAll("#customDialogModal, #aiModal, #exampleModal, #targetModal"), function(el) { return el.style.display === "flex"; });
if (inQuizMode && !open) pressQuizSpace();
}
else if (m.t === "vocab-open-ai") { try { openAiModal(); } catch (err) {} }
else if (m.t === "vocab-tts") {
ttsVoiceURI = m.uri || "";
safeSetStorage("vocab_tts_voice", ttsVoiceURI);
try { speakText("This is how this voice sounds."); } catch (err) {}
}
});
document.addEventListener("DOMContentLoaded", function() {
setTimeout(function() { parent.postMessage({ t: "vocab-tts-state", uri: ttsVoiceURI }, "*"); }, 0);
});
(function() {
var smg = showManageScreen, sqz = showQuizScreen;
showManageScreen = function() { var r = smg.apply(this, arguments); var b = document.getElementById("shortcutBanner"); if (b) b.style.display = "none"; return r; };
showQuizScreen = function() { var r = sqz.apply(this, arguments); var b = document.getElementById("shortcutBanner"); if (b) b.style.display = ""; return r; };
})();

/* v34.2: 출제 단어장 박스 접기/펴기 */
function refreshDeckBoxSummary() {
const sel = document.getElementById("deckSelect");
const sum = document.getElementById("deckBoxSummary");
if (!sel || !sum) return;
const opt = sel.options[sel.selectedIndex];
sum.textContent = opt ? opt.text : "";
}
function applyDeckBoxState(collapsed) {
const body = document.getElementById("deckBoxBody");
const arrow = document.getElementById("deckBoxArrow");
const sum = document.getElementById("deckBoxSummary");
const title = document.getElementById("deckBoxToggle");
if (!body) return;
body.style.display = collapsed ? "none" : "";
if (arrow) arrow.innerHTML = (collapsed ? "▼" : "▲") + '<span class="deck-arrow-word"> ' + (collapsed ? "펼치기" : "접기") + "</span>";
if (sum) sum.style.display = collapsed ? "inline" : "none";
document.getElementById("deckBoxLabel").style.display = collapsed ? "none" : "";
if (title) title.style.marginBottom = collapsed ? "0" : "";
if (collapsed) refreshDeckBoxSummary();
}
function toggleDeckBox() {
const body = document.getElementById("deckBoxBody");
if (!body) return;
const collapsed = body.style.display !== "none";
applyDeckBoxState(collapsed);
try { safeSetStorage("vocab_deckbox_collapsed", collapsed ? "1" : "0"); } catch (e) {}
}
(function () {
if (typeof updateDeckSelectUI === "function") {
const orig = updateDeckSelectUI;
updateDeckSelectUI = function () {
const r = orig.apply(this, arguments);
refreshDeckBoxSummary();
return r;
};
}
let saved = "0";
try { saved = safeGetStorage("vocab_deckbox_collapsed") || "0"; } catch (e) {}
applyDeckBoxState(saved === "1");
})();
