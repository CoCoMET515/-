/* PDF 화면 해석 팝업과 빠른 번역기 */
async function fetchKoreanTranslation(text, ctx) {
const q = (text || "").trim();
if (!q) return "";
const cacheKey = "en2ko:" + q.toLowerCase() + (EngTranslate.hasAi() ? "|" + (ctx || "").slice(0, 80) : "");
if (!quickTransCache[cacheKey]) quickTransCache[cacheKey] = await EngTranslate.korean(q, ctx);
return quickTransCache[cacheKey];
}
async function fetchWordHoverMeaning(word) {
const clean = (word || "").trim();
if (!clean) return "";
const cacheKey = "w:" + clean.toLowerCase();
if (!quickTransCache[cacheKey]) quickTransCache[cacheKey] = (await EngTranslate.word(clean)) || (await fetchKoreanTranslation(clean));
return quickTransCache[cacheKey];
}
function updateTranslateToggleButtons() {
const hBtn = document.getElementById("btnToggleHoverTrans");
const dBtn = document.getElementById("btnToggleDragTrans");
if (appState.hoverTranslate) {
hBtn.textContent = "단어 클릭 해석 ON";
hBtn.className = "px-2.5 py-1 rounded-full text-xs font-bold border transition bg-[#e3f2fd] text-[#0d47a1] border-[#90caf9]";
} else {
hBtn.textContent = "단어 클릭 해석 OFF";
hBtn.className = "px-2.5 py-1 rounded-full text-xs font-bold border transition bg-slate-100 text-slate-500 border-slate-300";
}
if (appState.dragTranslate) {
dBtn.textContent = "드래그 문장 해석 ON";
dBtn.className = "px-2.5 py-1 rounded-full text-xs font-bold border transition bg-[#e3f2fd] text-[#0d47a1] border-[#90caf9]";
} else {
dBtn.textContent = "드래그 문장 해석 OFF";
dBtn.className = "px-2.5 py-1 rounded-full text-xs font-bold border transition bg-slate-100 text-slate-500 border-slate-300";
}
}
function toggleHoverTranslate() {
appState.hoverTranslate = !appState.hoverTranslate;
if (!appState.hoverTranslate) cancelHoverTranslate();
updateTranslateToggleButtons();
saveState();
}
function toggleDragTranslate() {
appState.dragTranslate = !appState.dragTranslate;
if (!appState.dragTranslate) hideDragTransPopup();
updateTranslateToggleButtons();
saveState();
}
function extractWordAtPoint(clientX, clientY) {
let node = null;
let offset = 0;
if (document.caretRangeFromPoint) {
const range = document.caretRangeFromPoint(clientX, clientY);
if (!range) return null;
node = range.startContainer;
offset = range.startOffset;
} else if (document.caretPositionFromPoint) {
const pos = document.caretPositionFromPoint(clientX, clientY);
if (!pos) return null;
node = pos.offsetNode;
offset = pos.offset;
} else {
return null;
}
if (!node || node.nodeType !== Node.TEXT_NODE) return null;
const text = node.textContent || "";
if (!text || offset < 0 || offset > text.length) return null;
const isWordChar = (ch) => /[a-zA-Z'-]/.test(ch);
let start = offset;
let end = offset;
if (start > 0 && !isWordChar(text[start]) && isWordChar(text[start - 1])) {
start--;
end = start;
}
if (!isWordChar(text[start])) return null;
while (start > 0 && isWordChar(text[start - 1])) start--;
while (end < text.length && isWordChar(text[end])) end++;
const word = text.slice(start, end).replace(/^['-]+|['-]+$/g, "");
if (word.length < 2 || !/[a-zA-Z]{2,}/.test(word)) return null;
return word;
}
function positionFloatingEl(el, x, y, preferAbove = true) {
el.style.visibility = "hidden";
el.style.display = el.classList.contains("drag-trans-popup") ? "flex" : "block";
const w = el.offsetWidth || 220;
const h = el.offsetHeight || 44;
const margin = 12;
let left = x - w / 2;
if (left < margin) left = margin;
if (left + w > window.innerWidth - margin) {
left = Math.max(margin, window.innerWidth - w - margin);
}
let top;
if (preferAbove) {
top = y - h - 14;
if (top < margin) top = y + 18;
} else {
top = y + 14;
if (top + h > window.innerHeight - margin) {
top = Math.max(margin, y - h - 14);
}
}
el.style.left = Math.round(left) + "px";
el.style.top = Math.round(top) + "px";
el.style.visibility = "visible";
}
function cancelHoverTranslate() {
if (hoverTimer) {
clearTimeout(hoverTimer);
hoverTimer = null;
}
hoverSeq++;
lastHoverWord = "";
const tip = document.getElementById("hoverTransTooltip");
if (tip) tip.style.display = "none";
}
function initPdfHoverListener() {
const container = document.getElementById("pdfPagesContainer");
container.addEventListener("mousedown", () => {
cancelHoverTranslate();
});
const scrollArea = document.getElementById("pdfScrollArea");
if (scrollArea) scrollArea.addEventListener("scroll", () => cancelHoverTranslate(), { passive: true });
container.addEventListener("click", async (e) => {
if (!appState.hoverTranslate) return;
if (!e.target || !e.target.closest(".pdf-text-layer")) {
cancelHoverTranslate();
return;
}
const dragPopup = document.getElementById("dragTransPopup");
if (dragPopup && dragPopup.style.display === "flex") return;
const sel = window.getSelection ? window.getSelection().toString().trim() : "";
if (sel.length > 0) return;
const word = extractWordAtPoint(e.clientX, e.clientY);
if (!word) {
cancelHoverTranslate();
return;
}
const lower = word.toLowerCase();
const tip = document.getElementById("hoverTransTooltip");
const cx = e.clientX;
const cy = e.clientY;
cancelHoverTranslate();
lastHoverWord = lower;
const mySeq = ++hoverSeq;
const cached = quickTransCache["w:" + lower];
if (cached) {
tip.innerHTML = '<span class="hover-trans-word">' + escapeHtml(word) + '</span>' + escapeHtml(cached);
positionFloatingEl(tip, cx, cy, true);
return;
}
tip.innerHTML = '<span class="hover-trans-word">' + escapeHtml(word) + '</span><span class="text-slate-300">해석 중...</span>';
positionFloatingEl(tip, cx, cy, true);
const meaning = await fetchWordHoverMeaning(word);
if (mySeq !== hoverSeq) return;
if (meaning) {
tip.innerHTML = '<span class="hover-trans-word">' + escapeHtml(word) + '</span>' + escapeHtml(meaning);
positionFloatingEl(tip, cx, cy, true);
} else {
tip.style.display = "none";
}
});
}
function hideDragTransPopup() {
dragSeq++;
const popup = document.getElementById("dragTransPopup");
if (popup) popup.style.display = "none";
}
function speakDraggedSelection() {
if (lastDraggedSrc) speakText(lastDraggedSrc);
}
function copyDraggedTranslation() {
if (!lastDraggedKo) return;
const ok = copyTextSafe(lastDraggedKo);
if (ok) showToast("해석이 클립보드에 복사되었습니다.");
}
async function handleTextSelectionTranslate() {
if (!appState.dragTranslate) return;
const sel = window.getSelection ? window.getSelection() : null;
if (!sel || sel.isCollapsed) return;
const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : "";
if (activeTag === "input" || activeTag === "textarea") return;
const selectedText = sel.toString().replace(/\s+/g, " ").trim();
if (selectedText.length < 2 || selectedText.length > 500 || !/[a-zA-Z]/.test(selectedText)) return;
const popup = document.getElementById("dragTransPopup");
if (popup && sel.anchorNode && popup.contains(sel.anchorNode)) return;
const quickTrans = document.getElementById("quickTransModal");
if (quickTrans && sel.anchorNode && quickTrans.contains(sel.anchorNode)) return;
let rect = null;
try { rect = sel.getRangeAt(0).getBoundingClientRect(); } catch (e) {}
if (!rect || (rect.width === 0 && rect.height === 0)) return;
lastDraggedSrc = selectedText;
lastDraggedKo = "";
cancelHoverTranslate();
const srcEl = document.getElementById("dragTransSrc");
const koEl = document.getElementById("dragTransKo");
srcEl.textContent = selectedText;
const mySeq = ++dragSeq;
const centerX = rect.left + rect.width / 2;
const bottomY = rect.bottom;
const selCtx = EngTranslate.context(sel, selectedText);
const cached = quickTransCache["en2ko:" + selectedText.toLowerCase() + ((safeGetStorage("vocab_gemini_api_key") || "").trim() ? "|" + selCtx.slice(0, 80) : "")];
if (cached) {
lastDraggedKo = cached;
koEl.textContent = cached;
positionFloatingEl(popup, centerX, bottomY, false);
return;
}
koEl.textContent = "⏳ 문장을 해석하는 중...";
positionFloatingEl(popup, centerX, bottomY, false);
const translated = await fetchKoreanTranslation(selectedText, selCtx);
if (mySeq !== dragSeq) return;
if (translated) {
lastDraggedKo = translated;
koEl.textContent = translated;
positionFloatingEl(popup, centerX, bottomY, false);
} else {
koEl.textContent = "해석을 불러오지 못했습니다. 네트워크를 확인해주세요.";
}
}
function appendDraggedToCurrentNote() {
if (!lastDraggedSrc) return;
const snippet = lastDraggedSrc + (lastDraggedKo ? "\n→ " + lastDraggedKo : "");
appendTextToActiveWrongNote(snippet);
hideDragTransPopup();
}
function appendTextToActiveWrongNote(snippet) {
const sec = getCurrentSection();
const t = Number(appState.currentTest);
const range = getQuestionRange(sec);
const q = Number(activeQuestionNum) || range.start;
const key = getWrongNoteKey(sec, t, q);
const tKey = getTestStorageKey(sec, t);
const testAnswers = appState.answers[tKey] || {};
const myAns = testAnswers[String(q)] || "";
const correctAns = getCorrectAnswer(t, q, sec);
if (!appState.wrongNotes[key]) {
appState.wrongNotes[key] = {
section: sec,
test: t,
q: q,
myAnswer: myAns,
correctAnswer: correctAns,
page: pdfDoc ? pdfCurrentPage : (sec === "rc" ? getMappedPageForTestAndPart(t, "all") : 1),
memo: snippet,
updatedAt: Date.now()
};
} else {
const existing = appState.wrongNotes[key].memo || "";
appState.wrongNotes[key].memo = existing ? (existing + "\n\n" + snippet) : snippet;
appState.wrongNotes[key].updatedAt = Date.now();
}
saveState();
renderWrongNotes();
renderOmrList();
showToast("📝 " + sec.toUpperCase() + " TEST " + t + " - " + q + "번 오답노트 메모에 추가되었습니다!");
}
document.addEventListener("mousedown", (e) => {
cancelHoverTranslate();
const popup = document.getElementById("dragTransPopup");
if (popup && popup.style.display === "flex" && !popup.contains(e.target)) {
hideDragTransPopup();
}
});
document.addEventListener("mouseup", (e) => {
const popup = document.getElementById("dragTransPopup");
if (popup && popup.contains(e.target)) return;
setTimeout(handleTextSelectionTranslate, 20);
});
document.addEventListener("touchend", (e) => {
const popup = document.getElementById("dragTransPopup");
if (popup && popup.contains(e.target)) return;
setTimeout(handleTextSelectionTranslate, 180);
});
let quickTransPositioned = false;
function clampQuickTransPosition() {
const modal = document.getElementById("quickTransModal");
if (!modal || modal.classList.contains("hidden")) return;
const w = modal.offsetWidth || 440;
const maxLeft = Math.max(8, window.innerWidth - w - 8);
const maxTop = Math.max(8, window.innerHeight - 64);
const curLeft = parseFloat(modal.style.left);
const curTop = parseFloat(modal.style.top);
if (!isNaN(curLeft)) {
modal.style.left = Math.max(8, Math.min(maxLeft, curLeft)) + "px";
}
if (!isNaN(curTop)) {
modal.style.top = Math.max(8, Math.min(maxTop, curTop)) + "px";
}
}
function initQuickTransDrag() {
const modal = document.getElementById("quickTransModal");
const header = document.getElementById("quickTransDragHeader");
if (!modal || !header) return;
let isDragging = false;
let startX = 0;
let startY = 0;
let origLeft = 0;
let origTop = 0;
function startDrag(clientX, clientY) {
isDragging = true;
const rect = modal.getBoundingClientRect();
origLeft = rect.left;
origTop = rect.top;
startX = clientX;
startY = clientY;
modal.style.left = Math.round(origLeft) + "px";
modal.style.top = Math.round(origTop) + "px";
quickTransPositioned = true;
document.body.style.userSelect = "none";
}
function moveDrag(clientX, clientY) {
if (!isDragging) return;
const w = modal.offsetWidth || 440;
const maxLeft = Math.max(8, window.innerWidth - w - 8);
const maxTop = Math.max(8, window.innerHeight - 64);
const nextLeft = Math.max(8, Math.min(maxLeft, origLeft + (clientX - startX)));
const nextTop = Math.max(8, Math.min(maxTop, origTop + (clientY - startY)));
modal.style.left = Math.round(nextLeft) + "px";
modal.style.top = Math.round(nextTop) + "px";
}
function endDrag() {
if (!isDragging) return;
isDragging = false;
document.body.style.userSelect = "";
}
header.addEventListener("mousedown", (e) => {
if (e.button !== 0 || e.target.closest("button")) return;
e.preventDefault();
startDrag(e.clientX, e.clientY);
});
document.addEventListener("mousemove", (e) => {
if (isDragging) moveDrag(e.clientX, e.clientY);
});
document.addEventListener("mouseup", endDrag);
header.addEventListener("touchstart", (e) => {
if (e.target.closest("button") || !e.touches || e.touches.length === 0) return;
const t = e.touches[0];
startDrag(t.clientX, t.clientY);
}, { passive: true });
document.addEventListener("touchmove", (e) => {
if (!isDragging || !e.touches || e.touches.length === 0) return;
e.preventDefault();
const t = e.touches[0];
moveDrag(t.clientX, t.clientY);
}, { passive: false });
document.addEventListener("touchend", endDrag);
window.addEventListener("resize", clampQuickTransPosition);
}
function toggleQuickTransModal() {
const modal = document.getElementById("quickTransModal");
if (!modal) return;
if (modal.classList.contains("hidden")) {
openQuickTransModal();
} else {
closeQuickTransModal();
}
}
function openQuickTransModal() {
cancelHoverTranslate();
hideDragTransPopup();
const modal = document.getElementById("quickTransModal");
if (modal) {
modal.classList.remove("hidden");
modal.classList.add("flex");
if (!quickTransPositioned) {
const w = modal.offsetWidth || 440;
const h = modal.offsetHeight || 380;
const left = Math.max(12, Math.round((window.innerWidth - w) / 2));
const top = Math.max(68, Math.round((window.innerHeight - h) * 0.25));
modal.style.left = left + "px";
modal.style.top = top + "px";
quickTransPositioned = true;
} else {
clampQuickTransPosition();
}
}
const inp = document.getElementById("gtransInput");
if (inp) {
setTimeout(() => {
inp.focus();
inp.select();
}, 40);
}
}
function closeQuickTransModal() {
const modal = document.getElementById("quickTransModal");
if (modal) {
modal.classList.add("hidden");
modal.classList.remove("flex");
}
}
function focusQuickTranslator() {
openQuickTransModal();
}
function clearGtrans() {
if (gtransTimer) { clearTimeout(gtransTimer); gtransTimer = null; }
gtransSeq++;
const inp = document.getElementById("gtransInput");
const out = document.getElementById("gtransOutput");
const clr = document.getElementById("gtransClearBtn");
const spell = document.getElementById("gtransSpell");
const dict = document.getElementById("gtransDict");
const addBtn = document.getElementById("btnGtransAddMemo");
const badge = document.getElementById("gtransDetectedBadge");
inp.value = "";
inp.focus();
clr.classList.add("hidden");
out.textContent = "번역 결과가 여기에 표시됩니다.";
out.className = "text-base font-semibold text-slate-400 min-h-[68px] whitespace-pre-wrap break-words leading-relaxed";
spell.classList.add("hidden");
spell.innerHTML = "";
dict.classList.add("hidden");
dict.innerHTML = "";
addBtn.classList.add("hidden");
badge.textContent = "Enter: 즉시 번역 · Esc: 닫기";
gtransLastEng = "";
gtransLastKor = "";
gtransLastMain = "";
gtransLastDictGroups = [];
gtransLastQuery = "";
}
function onGtransLangChange() {
const slEl = document.getElementById("gtransSourceLang");
const tlEl = document.getElementById("gtransTargetLang");
if (slEl.value !== "auto" && slEl.value === tlEl.value) {
tlEl.value = slEl.value === "en" ? "ko" : "en";
}
runGtransNow();
}
function swapGtransLangs() {
const slEl = document.getElementById("gtransSourceLang");
const tlEl = document.getElementById("gtransTargetLang");
const inp = document.getElementById("gtransInput");
const curSl = slEl.value === "auto" ? (gtransLastTargetLang === "ko" ? "en" : "ko") : slEl.value;
const curTl = tlEl.value;
slEl.value = curTl;
tlEl.value = curSl;
if (gtransLastMain) inp.value = gtransLastMain;
runGtransNow();
}
function onGtransInput() {
const val = (document.getElementById("gtransInput").value || "").trim();
document.getElementById("gtransClearBtn").classList.toggle("hidden", !val);
if (!val) {
clearGtrans();
return;
}
if (gtransTimer) clearTimeout(gtransTimer);
gtransTimer = setTimeout(() => {
gtransTimer = null;
runGtransNow();
}, 300);
}
function renderGtransDict() {
const dictEl = document.getElementById("gtransDict");
if (!gtransLastDictGroups || gtransLastDictGroups.length === 0) {
dictEl.classList.add("hidden");
dictEl.classList.remove("flex");
dictEl.innerHTML = "";
return;
}
dictEl.innerHTML = "";
const title = document.createElement("div");
title.className = "text-xs font-bold text-slate-700";
title.textContent = "'" + gtransLastQuery + "'의 품사별 사전 뜻";
dictEl.appendChild(title);
let hasMore = false;
const maxPerGroup = gtransDictExpanded ? 20 : 3;
gtransLastDictGroups.forEach((grp) => {
const gDiv = document.createElement("div");
gDiv.className = "space-y-1";
const posEl = document.createElement("div");
posEl.className = "text-xs font-bold text-[#1565c0]";
posEl.textContent = grp.pos;
gDiv.appendChild(posEl);
const visible = grp.entries.slice(0, maxPerGroup);
if (grp.entries.length > maxPerGroup) hasMore = true;
visible.forEach((entry, idx) => {
const row = document.createElement("div");
row.className = "px-2.5 py-1.5 rounded-lg border-l-3 " +
(idx === 0 ? "bg-blue-50/70 border-l-4 border-[#1565c0]" : "bg-slate-50 border-l-4 border-transparent");
const termEl = document.createElement("div");
termEl.className = "text-sm font-bold text-slate-800 cursor-pointer hover:text-[#1565c0]";
termEl.textContent = entry.term;
termEl.title = "클릭하면 영어 발음 듣기";
termEl.onclick = () => {
if (!/[가-힣]/.test(entry.term)) speakText(entry.term);
};
row.appendChild(termEl);
if (entry.rev) {
const revEl = document.createElement("div");
revEl.className = "text-xs text-slate-500 mt-0.5";
revEl.textContent = entry.rev;
row.appendChild(revEl);
}
gDiv.appendChild(row);
});
dictEl.appendChild(gDiv);
});
if (hasMore || gtransDictExpanded) {
const moreBtn = document.createElement("button");
moreBtn.type = "button";
moreBtn.className = "self-center px-4 py-1 rounded-full border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-600 mt-1";
moreBtn.textContent = gtransDictExpanded ? "접기 ▲" : "더보기 ▼";
moreBtn.onclick = () => {
gtransDictExpanded = !gtransDictExpanded;
renderGtransDict();
};
dictEl.appendChild(moreBtn);
}
dictEl.classList.remove("hidden");
dictEl.classList.add("flex");
}
async function runGtransNow() {
const inp = document.getElementById("gtransInput");
const out = document.getElementById("gtransOutput");
const slEl = document.getElementById("gtransSourceLang");
const tlEl = document.getElementById("gtransTargetLang");
const spellEl = document.getElementById("gtransSpell");
const addBtn = document.getElementById("btnGtransAddMemo");
const badge = document.getElementById("gtransDetectedBadge");
const text = (inp.value || "").trim();
if (!text) return;
const isKorean = /[가-힣]/.test(text);
let sl = slEl.value;
let tl = tlEl.value;
if (sl === "auto") {
sl = isKorean ? "ko" : "en";
tl = isKorean ? "en" : "ko";
tlEl.value = tl;
}
gtransLastTargetLang = tl;
badge.textContent = (sl === "ko" ? "한국어" : "영어") + " → " + (tl === "ko" ? "한국어" : "영어");
const mySeq = ++gtransSeq;
out.textContent = "⏳ 번역 중...";
out.className = "text-sm font-medium text-slate-400 min-h-[68px]";
const res = await EngTranslate.rich(text, sl, tl);
if (mySeq !== gtransSeq) return;
if (res && res.main) {
out.textContent = res.main;
out.className = "text-base font-bold text-slate-800 min-h-[68px] whitespace-pre-wrap break-words leading-relaxed";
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
if (res.spellSuggestion && res.spellSuggestion.toLowerCase() !== text.toLowerCase()) {
spellEl.innerHTML = '이것을 찾으셨나요? <a href="#" id="gtransSpellLink" class="text-[#1565c0] font-bold underline">' +
escapeHtml(res.spellSuggestion) + '</a>';
spellEl.classList.remove("hidden");
document.getElementById("gtransSpellLink").onclick = (e) => {
e.preventDefault();
inp.value = res.spellSuggestion;
runGtransNow();
};
} else {
spellEl.classList.add("hidden");
spellEl.innerHTML = "";
}
addBtn.classList.remove("hidden");
renderGtransDict();
} else {
out.textContent = "번역에 실패했습니다. 잠시 후 다시 시도해주세요.";
out.className = "text-sm font-semibold text-red-600 min-h-[68px]";
gtransLastMain = "";
gtransLastDictGroups = [];
renderGtransDict();
addBtn.classList.add("hidden");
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
if (copyTextSafe(gtransLastMain)) {
showToast("번역 결과가 복사되었습니다.");
}
}
function addGtransToActiveNote() {
if (!gtransLastEng || !gtransLastKor) return;
appendTextToActiveWrongNote(gtransLastEng + " : " + gtransLastKor);
}
