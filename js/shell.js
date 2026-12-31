/* 화면 전환, 단어장·받아쓰기 연결, 시작 */
let leftMode = "pdf";
function setLeftMode(mode) {
leftMode = mode === "lc" ? "lc" : mode === "vocab" ? "vocab" : "pdf";
const isPdf = leftMode === "pdf";
const isLc = leftMode === "lc";
const isVocab = leftMode === "vocab";
const tb = document.getElementById("pdfToolbar");
const sa = document.getElementById("pdfScrollArea");
const host = document.getElementById("lcScriptHost");
const vhost = document.getElementById("vocabHost");
if (tb) tb.style.display = isPdf ? "" : "none";
if (sa) sa.style.display = isPdf ? "" : "none";
if (host) host.style.display = isLc ? "block" : "none";
if (vhost) vhost.style.display = isVocab ? "block" : "none";
const right = document.getElementById("rightStudyPanel");
const divider = document.getElementById("splitDivider");
const left = document.getElementById("leftPdfPanel");
if (right) {
if (isVocab) { right.style.setProperty("display", "none", "important"); right.classList.add("hidden"); }
else { right.style.removeProperty("display"); right.classList.remove("hidden"); }
}
if (divider) divider.style.display = isVocab ? "none" : "";
if (sa) sa.style.setProperty("display", isPdf ? "" : "none", "important");
if (tb) tb.style.setProperty("display", isPdf ? "" : "none", "important");
if (left) left.style.width = isVocab ? "100%" : "";
if (left) left.style.height = isVocab ? "100%" : "";
const tools = document.getElementById("vocabHeaderTools");
if (tools) tools.style.display = isVocab ? "flex" : "none";
if (!isVocab) toggleTtsPanel(true);
[["leftTabPdf", isPdf], ["leftTabLc", isLc], ["leftTabVocab", isVocab]].forEach(([id, on]) => {
const b = document.getElementById(id);
b.classList.toggle("is-active", on);
b.setAttribute("aria-pressed", String(on));
});
if (isLc) ensureLcFrame();
if (isVocab) ensureVocabFrame();
window.dispatchEvent(new Event("resize"));
}
function toggleFullscreen() {
const doc = document;
const el = doc.documentElement;
const isFs = doc.fullscreenElement || doc.webkitFullscreenElement;
try {
if (!isFs) {
const req = el.requestFullscreen || el.webkitRequestFullscreen;
if (req) req.call(el);
} else {
const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
if (exit) exit.call(doc);
}
} catch (e) {
console.warn("전체화면 전환 실패", e);
}
}
/* 태블릿 전체화면: 맨 위에서 아래로 끄는 동작이 전체화면 해제로 이어지지 않게 막기 */
function guardFullscreenSwipe(doc) {
if (!doc || doc.__fsGuard) return;
doc.__fsGuard = true;
let x = 0, y = 0;
doc.addEventListener("touchstart", (e) => { x = e.touches[0].clientX; y = e.touches[0].clientY; }, { capture: true, passive: true });
doc.addEventListener("touchmove", (e) => {
if (!(document.fullscreenElement || document.webkitFullscreenElement) || e.touches.length !== 1 || !e.cancelable) return;
const dx = e.touches[0].clientX - x, dy = e.touches[0].clientY - y;
x += dx; y += dy;
if (dy <= 0 || dy < Math.abs(dx)) return;
for (let el = e.target; el && el.nodeType === 1; el = el.parentElement) {
if (el.scrollTop > 0) return;
}
if (doc.scrollingElement && doc.scrollingElement.scrollTop > 0) return;
e.preventDefault();
}, { capture: true, passive: false });
}
guardFullscreenSwipe(document);
document.addEventListener("load", (e) => {
if (e.target.tagName !== "IFRAME") return;
try { guardFullscreenSwipe(e.target.contentDocument); } catch (err) {}
}, true);
function updateFullscreenBtn() {
const b = document.getElementById("btnFullscreen");
if (!b) return;
const isFs = document.fullscreenElement || document.webkitFullscreenElement;
b.classList.toggle("is-active", !!isFs);
b.querySelector("span").textContent = isFs ? "나가기" : "전체화면";
applyFsMobile();
setTimeout(() => window.dispatchEvent(new Event("resize")), 50);
}
function applyFsMobile() {
const isFs = document.fullscreenElement || document.webkitFullscreenElement;
const on = !!(isFs && window.innerWidth < 768);
document.documentElement.classList.toggle("fs-mobile", on);
/* 단어장 제목 줄이 나가기 버튼에 가리지 않게 알려 줍니다. */
const doc = document.getElementById("vocabFrame").contentDocument;
if (doc) doc.documentElement.classList.toggle("fs-mobile", on);
}
window.addEventListener("resize", applyFsMobile);
document.addEventListener("fullscreenchange", updateFullscreenBtn);
document.addEventListener("webkitfullscreenchange", updateFullscreenBtn);
function ensureLcFrame() {
const f = document.getElementById("lcScriptFrame");
if (!f || f.dataset.ready) return;
f.dataset.ready = "1";
f.src = "lc.html";
}
window.addEventListener("message", (e) => {
const f = document.getElementById("lcScriptFrame");
if (!f || e.source !== f.contentWindow) return;
const m = e.data || {};
if (m.t === "lc-cloud") {
if (!isCloudConnected()) { openCloudModal(); return; }
if (m.op === "pull") cloudPull(true); else cloudPush(true);
}
});
let vocabReady = false;
const vocabQueue = [];
function ensureVocabFrame() {
const f = document.getElementById("vocabFrame");
if (!f || f.dataset.ready) return f;
f.dataset.ready = "1";
f.src = "vocab.html";
return f;
}
function reloadVocabFrame() {
const f = document.getElementById("vocabFrame");
if (!f || !f.dataset.ready) return;
delete f.dataset.ready;
vocabReady = false;
ensureVocabFrame();
}
function openVocab() {
ensureVocabFrame();
setLeftMode("vocab");
}
let vocabTtsUri = safeGetStorage("vocab_tts_voice") || "";
function vocabPost(msg) {
const f = document.getElementById("vocabFrame");
if (f && f.contentWindow) f.contentWindow.postMessage(msg, "*");
}
window.addEventListener("keydown", (e) => {
if (e.code !== "Space" || leftMode !== "vocab" || e.defaultPrevented) return;
const el = document.activeElement;
if (el && /^(input|textarea|select)$/i.test(el.tagName)) return;
if (Array.from(document.querySelectorAll("#settingsModal, #cloudModal, #quickTransModal, #confirmModal, #scModal, #pdfCloudModal")).some((m) => !m.classList.contains("hidden") && m.style.display !== "none")) return;
e.preventDefault();
if (!e.repeat) vocabPost({ t: "vocab-space" });
});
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
window.addEventListener("keydown", trackSoloKeyDown);
window.addEventListener("keyup", (e) => {
const kind = takeSoloKey(e);
if (!kind || leftMode !== "vocab") return;
if (Array.from(document.querySelectorAll("#settingsModal, #cloudModal, #quickTransModal, #confirmModal, #scModal, #pdfCloudModal")).some((m) => !m.classList.contains("hidden") && m.style.display !== "none")) return;
vocabPost({ t: "vocab-solo-key", kind: kind });
});
function vocabOpenAiKey() {
ensureVocabFrame();
vocabPost({ t: "vocab-open-ai" });
}
function fillHeaderTts() {
const sel = document.getElementById("ttsHeaderSelect");
if (!sel || !("speechSynthesis" in window)) return;
const all = window.speechSynthesis.getVoices();
let vs = all.filter((x) => /^en/i.test(x.lang));
if (!vs.length) vs = all;
sel.innerHTML = "";
const d = document.createElement("option");
d.value = "";
d.textContent = "기본 목소리";
sel.appendChild(d);
vs.forEach((x) => {
const o = document.createElement("option");
o.value = x.voiceURI;
o.textContent = x.name + " (" + x.lang + ")";
sel.appendChild(o);
});
sel.value = vocabTtsUri;
if (sel.value !== vocabTtsUri) sel.value = "";
}
function toggleTtsPanel(forceClose) {
const p = document.getElementById("ttsPanel");
if (!p) return;
const open = !forceClose && p.style.display === "none";
p.style.display = open ? "block" : "none";
if (open) fillHeaderTts();
}
if ("speechSynthesis" in window) window.speechSynthesis.onvoiceschanged = fillHeaderTts;
document.addEventListener("mousedown", (e) => {
const p = document.getElementById("ttsPanel");
if (p && p.style.display !== "none" && !e.target.closest("#ttsPanel") && !e.target.closest("#btnTtsSet")) p.style.display = "none";
});
document.addEventListener("change", (e) => {
if (e.target && e.target.id === "ttsHeaderSelect") {
vocabTtsUri = e.target.value;
vocabPost({ t: "vocab-tts", uri: vocabTtsUri });
}
});
function flushVocab() {
const f = document.getElementById("vocabFrame");
if (!vocabReady || !f || !f.contentWindow) return;
while (vocabQueue.length) {
const q = vocabQueue.shift();
f.contentWindow.postMessage({ t: "vocab-add", word: q.word, meaning: q.meaning }, "*");
}
}
function addVocabWord(word, meaning) {
let w = String(word || "").replace(/\s+/g, " ").trim().replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
if (!w) return;
if (w.length > 60 || w.split(" ").length > 6) {
showToast("단어나 짧은 표현만 단어 오답노트에 담을 수 있어요.");
return;
}
if (w.indexOf(" ") < 0) w = w.toLowerCase();
vocabQueue.push({ word: w, meaning: String(meaning || "").trim() });
ensureVocabFrame();
flushVocab();
}
function addDraggedToVocab() {
addVocabWord(lastDraggedSrc, lastDraggedKo);
hideDragTransPopup();
}
function pushLcPrefs() {
const lf = document.getElementById("lcScriptFrame");
if (lf && lf.contentWindow) {
lf.contentWindow.postMessage({ t: "lc-prefs", hover: !!appState.hoverTranslate, drag: !!appState.dragTranslate }, "*");
}
}
const _origUpdateToggleBtns = updateTranslateToggleButtons;
updateTranslateToggleButtons = function () { _origUpdateToggleBtns(); pushLcPrefs(); };
window.addEventListener("message", (e) => {
const lf = document.getElementById("lcScriptFrame");
const vf = document.getElementById("vocabFrame");
const m = e.data || {};
if (lf && e.source === lf.contentWindow) {
if (m.t === "lc-ready") pushLcPrefs();
else if (m.t === "lc-toggle") { if (m.which === "hover") toggleHoverTranslate(); else toggleDragTranslate(); }
else if (m.t === "lc-quick") {
if (m.text) {
openQuickTransModal();
const inp = document.getElementById("gtransInput");
if (inp) {
inp.value = m.text;
inp.dispatchEvent(new Event("input", { bubbles: true }));
try { runGtransNow(); } catch (err) {}
}
} else {
toggleQuickTransModal();
}
}
else if (m.t === "vocab-add") addVocabWord(m.word, m.meaning);
else if (m.t === "sc-push") openScModal("save", { name: m.name, data: m.data });
else if (m.t === "sc-list") openScModal("load");
} else if (vf && e.source === vf.contentWindow) {
if (m.t === "vocab-ready") { vocabReady = true; flushVocab(); }
else if (m.t === "vocab-tts-state") { vocabTtsUri = m.uri || ""; }
else if (m.t === "vocab-dirty") updateSyncBanner();
else if (m.t === "vocab-toast") showToast(m.msg, m.top);
else if (m.t === "vocab-added") {
showToast("📚 '" + m.word + "' " + (m.exists ? "은(는) 이미 [" : "→ [") + m.deck + "]" + (m.exists ? "에 있어요" : "에 추가했어요") + " (총 " + m.total + "단어)");
}
}
});
const WORKSPACE_MIN_H = 760;
function fitWorkspaceHeight() {
const main = document.getElementById("workspaceContainer");
if (!main) return;
let others = 0;
const tabs = document.getElementById("modeTabs");
if (tabs && getComputedStyle(tabs).position === "fixed") others += tabs.offsetHeight;
Array.from(document.body.children).forEach((el) => {
if (el === main || el.tagName === "SCRIPT") return;
const cs = getComputedStyle(el);
if (cs.display === "none" || cs.position === "fixed" || cs.position === "absolute") return;
others += el.offsetHeight;
});
main.style.height = Math.max(window.innerHeight - others, leftMode === "vocab" ? 0 : WORKSPACE_MIN_H) + "px";
}
window.addEventListener("resize", fitWorkspaceHeight);
if (window.ResizeObserver) {
const hdr = document.querySelector("body > header");
if (hdr) new ResizeObserver(fitWorkspaceHeight).observe(hdr);
}
window.addEventListener("keydown", (e) => {
if (e.code === "Escape") {
closeQuickTransModal();
closeCloudModal();
closeSettingsModal();
closeConfirmModal(false);
hideDragTransPopup();
cancelHoverTranslate();
return;
}
const tag = document.activeElement ? document.activeElement.tagName.toLowerCase() : "";
if (tag === "input" || tag === "textarea" || tag === "select") return;
if (e.key === "t" || e.key === "T" || e.key === "ㅅ" || e.code === "KeyT") {
e.preventDefault();
focusQuickTranslator();
} else if (e.code === "ArrowLeft" && pdfDoc) {
changePdfPage(-1);
} else if (e.code === "ArrowRight" && pdfDoc) {
changePdfPage(1);
}
});
/* ===== PDF 저장/불러오기 팝업 메뉴 ===== */
function closePdfSaveMenu() {
const m = document.getElementById("pdfSaveMenu");
const b = document.getElementById("btnPdfSaveMenu");
if (m) m.style.display = "none";
if (b) b.setAttribute("aria-expanded", "false");
}
function togglePdfSaveMenu(ev) {
if (ev) ev.stopPropagation();
const m = document.getElementById("pdfSaveMenu");
const b = document.getElementById("btnPdfSaveMenu");
if (!m || !b) return;
if (m.style.display !== "none") { closePdfSaveMenu(); return; }
m.style.display = "flex";
const r = b.getBoundingClientRect();
const w = m.offsetWidth || 180;
let left = Math.min(r.left, window.innerWidth - w - 8);
if (left < 8) left = 8;
m.style.left = left + "px";
m.style.top = (r.bottom + 4) + "px";
b.setAttribute("aria-expanded", "true");
}
document.addEventListener("click", function (e) {
const m = document.getElementById("pdfSaveMenu");
if (m && m.style.display !== "none" && !m.contains(e.target)) closePdfSaveMenu();
});
document.addEventListener("keydown", function (e) { if (e.key === "Escape") closePdfSaveMenu(); });
window.addEventListener("resize", closePdfSaveMenu);
/* ===== 상단 저장/불러오기 팝업 메뉴 (v34.2) ===== */
function closeHeaderSaveMenu() {
const m = document.getElementById("headerSaveMenu");
const b = document.getElementById("btnHeaderSaveMenu");
if (m) m.style.display = "none";
if (b) b.setAttribute("aria-expanded", "false");
}
function toggleHeaderSaveMenu(ev) {
if (ev) ev.stopPropagation();
const m = document.getElementById("headerSaveMenu");
const b = document.getElementById("btnHeaderSaveMenu");
if (!m || !b) return;
if (m.style.display !== "none") { closeHeaderSaveMenu(); return; }
m.style.display = "flex";
const r = b.getBoundingClientRect();
const w = m.offsetWidth || 180;
let left = Math.min(r.left, window.innerWidth - w - 8);
if (left < 8) left = 8;
m.style.left = left + "px";
m.style.top = (r.bottom + 4) + "px";
b.setAttribute("aria-expanded", "true");
}
function headerCloudAction(op) {
if (!isCloudConnected()) { openCloudModal(); return; }
if (op === "pull") cloudPull(true); else cloudPush(true);
}
function setHeaderCloudState(dirty) {
const main = document.getElementById("btnHeaderSaveMenu");
if (main) {
main.classList.toggle("is-dirty", dirty);
main.textContent = dirty ? "💾 저장/불러오기 * ▾" : "💾 저장/불러오기 ▾";
}
const saveItem = document.getElementById("btnCloudSaveItem");
if (saveItem) saveItem.textContent = dirty ? "☁️ 클라우드 저장 *" : "☁️ 클라우드 저장";
}
document.addEventListener("click", function (e) {
const m = document.getElementById("headerSaveMenu");
if (m && m.style.display !== "none" && !m.contains(e.target)) closeHeaderSaveMenu();
});
document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeHeaderSaveMenu(); });
window.addEventListener("resize", closeHeaderSaveMenu);
document.addEventListener("DOMContentLoaded", initApp);
function initApp() {
fitWorkspaceHeight();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
loadState();
migrateVocabCloudSettings();
activeQuestionNum = getQuestionRange(getCurrentSection()).start;
updateSectionButtonsUI();
populateTestSelects();
syncToggleUIs();
updateSyncBanner();
renderOmrList();
renderWrongNotes();
initSplitter();
initPdfDropzone();
initPdfScrollListener();
initPdfHoverListener();
initQuickTransDrag();
openVocab(); // v34.10: 첫 화면은 단어장
}
/* 오프라인에서도 열리도록 앱 파일을 기기에 저장 (sw.js) */
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
}
