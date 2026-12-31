/* OMR 채점과 오답노트 */
function updateSectionButtonsUI() {
const sec = getCurrentSection();
const rcBtn = document.getElementById("secBtnRc");
const lcBtn = document.getElementById("secBtnLc");
if (rcBtn && lcBtn) {
if (sec === "rc") {
rcBtn.className = "py-1.5 rounded-lg text-xs sm:text-sm font-bold transition bg-[#1565c0] text-white shadow-sm cursor-pointer";
lcBtn.className = "py-1.5 rounded-lg text-xs sm:text-sm font-bold transition bg-transparent text-slate-600 hover:bg-white cursor-pointer";
} else {
rcBtn.className = "py-1.5 rounded-lg text-xs sm:text-sm font-bold transition bg-transparent text-slate-600 hover:bg-white cursor-pointer";
lcBtn.className = "py-1.5 rounded-lg text-xs sm:text-sm font-bold transition bg-[#1565c0] text-white shadow-sm cursor-pointer";
}
}
}
function switchSection(sec) {
const next = sec === "lc" ? "lc" : "rc";
if (appState.currentSection === next) return;
appState.currentSection = next;
const range = getQuestionRange(next);
activeQuestionNum = range.start;
saveState();
updateSectionButtonsUI();
populateTestSelects();
renderOmrList();
const omrList = document.getElementById("omrListContainer");
if (omrList) omrList.scrollTop = 0;
setLeftMode(next === "lc" ? "lc" : "pdf");
}
function populateTestSelects() {
const testSel = document.getElementById("testSelect");
const filterSel = document.getElementById("notesTestFilter");
const prevFilterVal = filterSel ? filterSel.value : "all";
const sec = getCurrentSection();
const rangeLabel = sec === "lc" ? "1~100번" : "101~200번";
const secPrefix = sec.toUpperCase() + " 기출 TEST ";
testSel.innerHTML = "";
filterSel.innerHTML = '<option value="all">전체 회차</option>';
for (let t = 1; t <= 10; t++) {
const opt1 = document.createElement("option");
opt1.value = String(t);
opt1.textContent = secPrefix + t + " (" + rangeLabel + ")";
if (t === Number(appState.currentTest)) opt1.selected = true;
testSel.appendChild(opt1);
const opt2 = document.createElement("option");
opt2.value = String(t);
opt2.textContent = "TEST " + t;
if (prevFilterVal === String(t)) opt2.selected = true;
filterSel.appendChild(opt2);
}
}
function syncToggleUIs() {
document.getElementById("chkInstantGrade").checked = !!appState.instantGrade;
document.getElementById("chkAutoSaveWrong").checked = !!appState.autoSaveWrong;
document.getElementById("chkHideNoteAnswers").checked = !!appState.hideNoteAnswers;
const gradeBtn = document.getElementById("btnGradeAll");
if (gradeBtn) gradeBtn.classList.toggle("hidden", !!appState.instantGrade);
updateTranslateToggleButtons();
}
function openSettingsModal() {
document.getElementById("chkInstantGrade").checked = !!appState.instantGrade;
document.getElementById("chkAutoSaveWrong").checked = !!appState.autoSaveWrong;
const modal = document.getElementById("settingsModal");
modal.classList.remove("hidden");
modal.classList.add("flex");
}
function closeSettingsModal() {
const modal = document.getElementById("settingsModal");
modal.classList.add("hidden");
modal.classList.remove("flex");
}
function switchRightTab(tab) {
if (tab !== "omr" && tab !== "notes") tab = "omr";
const panels = {
omr: document.getElementById("panelOmr"),
notes: document.getElementById("panelNotes")
};
const btns = {
omr: document.getElementById("tabBtnOmr"),
notes: document.getElementById("tabBtnNotes")
};
Object.keys(panels).forEach((k) => {
if (k === tab) {
panels[k].classList.remove("hidden");
panels[k].classList.add("flex");
btns[k].className = "py-2 px-2 rounded-lg text-xs sm:text-sm font-bold transition bg-[#1565c0] text-white shadow-sm flex items-center justify-center gap-1";
} else {
panels[k].classList.add("hidden");
panels[k].classList.remove("flex");
btns[k].className = "py-2 px-2 rounded-lg text-xs sm:text-sm font-bold transition bg-white text-slate-700 hover:bg-slate-100 border border-slate-200 flex items-center justify-center gap-1";
}
});
if (tab === "notes") renderWrongNotes();
}
function onTestChange() {
const sec = getCurrentSection();
appState.currentTest = parseInt(document.getElementById("testSelect").value, 10) || 1;
activeQuestionNum = getQuestionRange(sec).start;
saveState();
renderOmrList();
if (pdfDoc && sec === "rc") {
const targetPage = getMappedPageForTestAndPart(appState.currentTest, "all");
if (targetPage <= pdfTotalPages) jumpToPdfPage(targetPage);
}
}
function toggleInstantGrade() {
appState.instantGrade = document.getElementById("chkInstantGrade").checked;
const gradeBtn = document.getElementById("btnGradeAll");
if (gradeBtn) gradeBtn.classList.toggle("hidden", !!appState.instantGrade);
saveState();
renderOmrList();
}
function toggleAutoSaveWrong() {
appState.autoSaveWrong = document.getElementById("chkAutoSaveWrong").checked;
saveState();
}
function gradeCurrentTestExamMode() {
const sec = getCurrentSection();
const t = Number(appState.currentTest);
const tKey = getTestStorageKey(sec, t);
appState.gradedTests[tKey] = true;
const testAns = appState.answers[tKey] || {};
let addedCount = 0;
if (appState.autoSaveWrong) {
Object.keys(testAns).forEach((qStr) => {
const qNum = parseInt(qStr, 10);
const myAns = testAns[qStr];
const correct = getCorrectAnswer(t, qNum, sec);
if (myAns && myAns !== correct) {
const added = ensureWrongNoteSaved(t, qNum, myAns, correct, false, sec);
if (added) addedCount++;
}
});
}
saveState();
renderOmrList();
renderWrongNotes();
showToast(sec.toUpperCase() + " TEST " + t + " 채점 완료!" + (addedCount > 0 ? " (오답 " + addedCount + "문제 자동 저장)" : ""));
}
function confirmResetCurrentTest() {
const sec = getCurrentSection();
const t = Number(appState.currentTest);
const tKey = getTestStorageKey(sec, t);
const label = sec.toUpperCase() + " TEST " + t;
showConfirmModal(
label + " 풀이 초기화",
label + "의 OMR 답안 기록을 모두 초기화할까요?\n(오답노트에 저장된 메모는 그대로 유지됩니다.)",
() => {
delete appState.answers[tKey];
delete appState.gradedTests[tKey];
saveState();
renderOmrList();
showToast(label + " 답안이 초기화되었습니다.");
},
true
);
}
function onSelectOmrAnswer(qNum, choice) {
const sec = getCurrentSection();
const t = Number(appState.currentTest);
const tKey = getTestStorageKey(sec, t);
const noteKey = getWrongNoteKey(sec, t, qNum);
if (!appState.answers[tKey]) appState.answers[tKey] = {};
activeQuestionNum = qNum;
const qKey = String(qNum);
if (appState.answers[tKey][qKey] === choice) {
delete appState.answers[tKey][qKey];
if (appState.wrongNotes[noteKey]) {
appState.wrongNotes[noteKey].myAnswer = "";
}
saveState();
renderOmrList();
updateNotesBadge();
return;
}
appState.answers[tKey][qKey] = choice;
const correct = getCorrectAnswer(t, qNum, sec);
const isGraded = appState.instantGrade || !!appState.gradedTests[tKey];
if (isGraded && choice !== correct && appState.autoSaveWrong) {
ensureWrongNoteSaved(t, qNum, choice, correct, true, sec);
} else if (appState.wrongNotes[noteKey]) {
appState.wrongNotes[noteKey].myAnswer = choice;
}
saveState();
renderOmrList();
updateNotesBadge();
}
function ensureWrongNoteSaved(testNum, qNum, myAns, correctAns, updatePage, section) {
const sec = section || getCurrentSection();
const key = getWrongNoteKey(sec, testNum, qNum);
const fallbackPage = sec === "rc" ? getMappedPageForTestAndPart(testNum, getPartFilterFromQ(qNum)) : 1;
const pageNum = pdfDoc ? pdfCurrentPage : fallbackPage;
if (!appState.wrongNotes[key]) {
appState.wrongNotes[key] = {
section: sec,
test: testNum,
q: qNum,
myAnswer: myAns || "",
correctAnswer: correctAns,
page: pageNum,
memo: "",
updatedAt: Date.now()
};
return true;
} else {
appState.wrongNotes[key].myAnswer = myAns || appState.wrongNotes[key].myAnswer;
if (updatePage && pdfDoc) appState.wrongNotes[key].page = pdfCurrentPage;
appState.wrongNotes[key].updatedAt = Date.now();
return false;
}
}
function getPartFilterFromQ(qNum) {
if (qNum <= 130) return "p5";
if (qNum <= 146) return "p6";
return "p7";
}
function toggleManualBookmark(qNum) {
const sec = getCurrentSection();
const t = Number(appState.currentTest);
const tKey = getTestStorageKey(sec, t);
const key = getWrongNoteKey(sec, t, qNum);
activeQuestionNum = qNum;
if (appState.wrongNotes[key]) {
delete appState.wrongNotes[key];
showToast(sec.toUpperCase() + " TEST " + t + " - " + qNum + "번을 오답노트에서 제거했습니다.");
} else {
const testAns = appState.answers[tKey] || {};
const myAns = testAns[String(qNum)] || "";
const correct = getCorrectAnswer(t, qNum, sec);
ensureWrongNoteSaved(t, qNum, myAns, correct, true, sec);
showToast("💾 " + sec.toUpperCase() + " TEST " + t + " - " + qNum + "번이 오답노트에 저장되었습니다!");
}
saveState();
renderOmrList();
renderWrongNotes();
}
function renderOmrList() {
const container = document.getElementById("omrListContainer");
const sec = getCurrentSection();
const t = Number(appState.currentTest);
const tKey = getTestStorageKey(sec, t);
const testAns = appState.answers[tKey] || {};
const showGrade = appState.instantGrade || !!appState.gradedTests[tKey];
const range = getQuestionRange(sec);
const frag = document.createDocumentFragment();
for (let q = range.start; q <= range.end; q++) {
const myAns = testAns[String(q)] || "";
const correctAns = getCorrectAnswer(t, q, sec);
const isSaved = !!appState.wrongNotes[getWrongNoteKey(sec, t, q)];
const isActive = (q === activeQuestionNum);
const choices = getChoicesForQuestion(sec, q);
const row = document.createElement("div");
row.className = "omr-row flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white border border-slate-200 transition " +
(isActive ? "active-row" : "hover:border-slate-300");
row.onclick = () => {
if (activeQuestionNum !== q) {
activeQuestionNum = q;
document.querySelectorAll(".omr-row.active-row").forEach((el) => el.classList.remove("active-row"));
row.classList.add("active-row");
}
};
const numWrap = document.createElement("div");
numWrap.className = "w-11 shrink-0 font-bold text-sm text-slate-700";
numWrap.textContent = q + ".";
row.appendChild(numWrap);
const btnGroup = document.createElement("div");
btnGroup.className = "flex items-center gap-1.5";
choices.forEach((ch) => {
const btn = document.createElement("button");
btn.type = "button";
btn.textContent = ch;
let cls = "omr-btn";
if (myAns) {
if (showGrade) {
if (ch === myAns && myAns === correctAns) {
cls += " selected-correct";
} else if (ch === myAns && myAns !== correctAns) {
cls += " selected-wrong";
} else if (ch === correctAns && myAns !== correctAns) {
cls += " reveal-correct";
}
} else if (ch === myAns) {
cls += " selected-neutral";
}
}
btn.className = cls;
btn.onclick = (e) => {
e.stopPropagation();
onSelectOmrAnswer(q, ch);
};
btnGroup.appendChild(btn);
});
row.appendChild(btnGroup);
const statusWrap = document.createElement("div");
statusWrap.className = "flex-1 flex items-center justify-end min-w-[28px]";
if (myAns && showGrade) {
if (myAns === correctAns) {
statusWrap.innerHTML = '<span class="text-base leading-none" title="정답">⭕</span>';
} else {
statusWrap.innerHTML = '<span class="text-base leading-none" title="오답 (정답: ' + correctAns + ')">❌</span>';
}
} else if (myAns) {
statusWrap.innerHTML = '<span class="text-xs font-semibold text-blue-600">선택됨</span>';
}
row.appendChild(statusWrap);
const saveBtn = document.createElement("button");
saveBtn.type = "button";
saveBtn.title = isSaved ? "오답노트에 저장됨 (클릭 시 해제)" : "오답노트에 저장";
saveBtn.textContent = isSaved ? "✔️" : "💾";
saveBtn.className = isSaved
? "w-8 h-8 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-xs flex items-center justify-center shrink-0 transition"
: "w-8 h-8 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs flex items-center justify-center shrink-0 transition";
saveBtn.onclick = (e) => {
e.stopPropagation();
toggleManualBookmark(q);
};
row.appendChild(saveBtn);
frag.appendChild(row);
}
container.innerHTML = "";
container.appendChild(frag);
}
function updateNotesBadge() {
const count = Object.keys(appState.wrongNotes || {}).length;
const badge = document.getElementById("notesCountBadge");
if (badge) badge.textContent = String(count);
}
function toggleHideNoteAnswers() {
appState.hideNoteAnswers = document.getElementById("chkHideNoteAnswers").checked;
noteResolveChoices = {};
saveState();
renderWrongNotes();
}
function deleteWrongNote(key) {
delete appState.wrongNotes[key];
delete noteResolveChoices[key];
saveState();
renderWrongNotes();
renderOmrList();
showToast("오답노트 항목을 삭제했습니다.");
}
function updateWrongNoteMemo(key, value) {
if (appState.wrongNotes[key]) {
appState.wrongNotes[key].memo = value;
appState.wrongNotes[key].updatedAt = Date.now();
saveState();
}
}
function renderWrongNotes() {
updateNotesBadge();
const container = document.getElementById("wrongNotesContainer");
const secFilterEl = document.getElementById("notesSectionFilter");
const filterSection = secFilterEl ? secFilterEl.value : "all";
const filterTest = document.getElementById("notesTestFilter").value;
const keyword = (document.getElementById("notesSearchInput").value || "").trim().toLowerCase();
const allItems = Object.entries(appState.wrongNotes || {}).map(([key, item]) => {
const sec = item.section || (key.startsWith("lc-") || Number(item.q) <= 100 ? "lc" : "rc");
return Object.assign({ key, section: sec }, item);
});
allItems.sort((a, b) => (a.section.localeCompare(b.section)) || (a.test - b.test) || (a.q - b.q));
const filtered = allItems.filter((item) => {
if (filterSection !== "all" && item.section !== filterSection) return false;
if (filterTest !== "all" && String(item.test) !== filterTest) return false;
if (keyword) {
const hay = (item.section + " test " + item.test + " " + item.q + " " + (item.memo || "")).toLowerCase();
if (!hay.includes(keyword)) return false;
}
return true;
});
document.getElementById("notesFilterCount").textContent = "총 " + filtered.length + "문제";
if (filtered.length === 0) {
container.innerHTML = `
          <div class="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500 space-y-2">
            <div class="text-3xl">📌</div>
            <div class="text-sm font-bold text-slate-700">저장된 오답노트 문제가 없습니다</div>
            <p class="text-xs text-slate-500">OMR에서 틀린 문제를 자동으로 저장하거나<br>문제 옆의 💾 버튼을 눌러 저장해보세요.</p>
          </div>`;
return;
}
const frag = document.createDocumentFragment();
const hideAns = !!appState.hideNoteAnswers;
filtered.forEach((item) => {
const card = document.createElement("div");
card.className = "bg-white rounded-xl border border-slate-200 p-3 shadow-sm space-y-2.5";
const header = document.createElement("div");
header.className = "flex items-center justify-between gap-2 flex-wrap";
const secLabel = item.section.toUpperCase();
const badgeBg = item.section === "lc" ? "bg-[#1565c0]" : "bg-[#1565c0]";
const titleWrap = document.createElement("div");
titleWrap.className = "flex items-center gap-1.5";
titleWrap.innerHTML =
'<span class="px-2 py-0.5 rounded-md ' + badgeBg + ' text-white text-xs font-bold">' + secLabel + ' TEST ' + item.test + ' - ' + item.q + '번</span>' +
'<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-semibold">' + getPartName(item.q, item.section) + '</span>';
const actionWrap = document.createElement("div");
actionWrap.className = "flex items-center gap-1.5";
const fallbackPage = item.section === "rc" ? (TEST_START_PAGES[item.test] || 1) : 1;
const targetPage = item.page || fallbackPage;
const pageBtn = document.createElement("button");
pageBtn.type = "button";
pageBtn.className = "px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#1565c0] border border-blue-200 text-xs font-bold transition";
pageBtn.textContent = "📄 문제 위치로 이동 (p." + targetPage + ")";
pageBtn.onclick = () => {
appState.currentSection = item.section;
appState.currentTest = item.test;
activeQuestionNum = item.q;
updateSectionButtonsUI();
populateTestSelects();
renderOmrList();
jumpToPdfPage(targetPage);
};
const delBtn = document.createElement("button");
delBtn.type = "button";
delBtn.title = "삭제";
delBtn.className = "px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold transition";
delBtn.textContent = "🗑️";
delBtn.onclick = () => deleteWrongNote(item.key);
actionWrap.appendChild(pageBtn);
actionWrap.appendChild(delBtn);
header.appendChild(titleWrap);
header.appendChild(actionWrap);
card.appendChild(header);
const ansRow = document.createElement("div");
if (!hideAns) {
ansRow.className = "flex items-center gap-2 text-xs bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200/80";
const myTxt = item.myAnswer ? "(" + item.myAnswer + ")" : "미선택";
ansRow.innerHTML =
'<span class="font-bold text-red-600">내 답: ' + escapeHtml(myTxt) + '</span>' +
'<span class="text-slate-300">|</span>' +
'<span class="font-bold text-emerald-700">정답: (' + escapeHtml(item.correctAnswer) + ')</span>';
} else {
ansRow.className = "flex items-center justify-between gap-2 bg-amber-50/70 px-2.5 py-2 rounded-lg border border-amber-200";
const chosen = noteResolveChoices[item.key] || "";
const btnRow = document.createElement("div");
btnRow.className = "flex items-center gap-1.5";
getChoicesForQuestion(item.section, item.q).forEach((ch) => {
const b = document.createElement("button");
b.type = "button";
b.textContent = ch;
let cls = "omr-btn";
if (chosen) {
if (ch === chosen && chosen === item.correctAnswer) cls += " selected-correct";
else if (ch === chosen && chosen !== item.correctAnswer) cls += " selected-wrong";
else if (ch === item.correctAnswer && chosen !== item.correctAnswer) cls += " reveal-correct";
}
b.className = cls;
b.onclick = () => {
if (noteResolveChoices[item.key] === ch) {
delete noteResolveChoices[item.key];
} else {
noteResolveChoices[item.key] = ch;
}
renderWrongNotes();
};
btnRow.appendChild(b);
});
const resBadge = document.createElement("div");
resBadge.className = "text-xs font-bold";
if (chosen) {
resBadge.innerHTML = chosen === item.correctAnswer
? '<span class="text-emerald-700">⭕ 맞았습니다!</span>'
: '<span class="text-red-600">❌ 정답: (' + item.correctAnswer + ')</span>';
} else {
resBadge.innerHTML = '<span class="text-amber-800">다시 풀어보세요</span>';
}
ansRow.appendChild(btnRow);
ansRow.appendChild(resBadge);
}
card.appendChild(ansRow);
const ta = document.createElement("textarea");
ta.rows = 3;
ta.value = item.memo || "";
ta.placeholder = "문제 내용, 오답 이유, 모르는 단어/해석을 자유롭게 메모하세요 (자동 저장)";
ta.className = "w-full rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-[#1565c0] focus:outline-none p-2 text-xs text-slate-700 leading-relaxed resize-y";
ta.oninput = (e) => updateWrongNoteMemo(item.key, e.target.value);
card.appendChild(ta);
frag.appendChild(card);
});
container.innerHTML = "";
container.appendChild(frag);
}
