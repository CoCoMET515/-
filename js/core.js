/* 공통: 정답표, 저장 상태, 알림·확인 창 */
const ANSWER_KEYS = {
1: "BDCBDDADABABACDCDBAADABADDCCCBDDABCABBACBCABDACBBCBDABADBBABACDCCDADBCADBCCBCCABADBCCCDBABDCABCACCDB",
2: "CCABDACDCDADCACAABBDCAACBBDDBBCADACCCABCACCDBAABADACABDCBDDBCDBDBACBDBDACADBBCDBADCCBCDABDBCADBDABCB",
3: "ACABDDBDCBAABDDCADBCCCAADBADCACDBABDCCAACBABDABCCDDCACBCDABDBCDCBDCBCDABCDBBDACBDACBABADACDBCDACBABD",
4: "CBABDCCBADDCCDAABACDDDCBDADABDCDABCBBACBCACDAAADDBCABCDBCCCACBDBBDCAADCBBADBDAABDBDBDCBDADDBCCDDABCD",
5: "DACBCBBCCABCDBAADADDDAABCCBDCDBCADBCCAADCBBDACBBCDDAADCBDACCBDABCADCBDCDBCDDCADBCCACDAADBBCAADCACBDA",
6: "BBCCBCCDAAAACCABDCCAADDDBADACABACBCACDBDCBADBBCBDCCDADBACCBBADCDABABDCCBAADBDAABBCBDDCDAABBADDAABDAB",
7: "ADACBCCCABBCDABACABACBBDDDACBDBAADDCDBCDBDDBADCBCDBCACDABBCBDADBDACBACBDCACBBACDCDABBCABDCDDCAACABBD",
8: "AABACDBDBCADBACACAAACCDADBCCBABDACCABDBCDCBADADCCBDABCCABCCADDCBDACABDCACCBCBDAACDCBDABDBCBDAADBDDAC",
9: "BBDBBDDCDACAAABACCACAADBADDDAACCBBDDBCCABAABCDADBDBACAABDBDBCBDBCBDABCADBDCDBCACBCBDDDABDCCBCBDCDBAA",
10: "BACDCCBCCABDADDBDCBADCDBBDCAAADBBADCACBCADDACBDACBDBABDDBACBCCAABBDDDCBDBCDBDADCCDADACABDCBBCADCCBAB"
};
const LC_ANSWER_KEYS = {
1: "ABBDCCBCCACCCBAAACBCABCACABACCBDBBACBACDCDACDBBCACDAABCCADBADCCADCBBDADACCBCBACABCABCDACABCABDBADCAD",
2: "ABCDCDAABBCCBABBACBCBABABCBACAABDCBACADCADDCBDBCAADACCACABBCABCBBCAADADCADBDBADDCDBAABCBDBADACABBCAB",
3: "DCDBBDAACBBACBAABBACCACABCBCCBCCBDBADDBDCBBDCDCADDCABDDDBACDABCCBCACBCCCAACBCCADBCCBDCAADCBDCAAACBCD",
4: "CDABCDABBACACCACBACCAACCCBCACBBACBBADCBCBDBBCACDADADCABABDBABBACDAACBBCABCADBDDADBCDDCDBBCBBCDCDDDCC",
5: "DACDABACCBBABCBABABCBABCCBCCAAACACCBABDAACBBDBDABADCDBCBCDCABBACBCBDBBACDBDBBDABCDDBCDBADBCCBBCDDACD",
6: "BADBCAAAACBCACABBBBCAACACBBAAAAABBBDCBADBACCCACBDBACCACCDBCADADBADCCBBADCCDABADCDABDBBDAABCBACDCACBD",
7: "DDABCCACBCAACBCCAAABAABBCAABBAACDCBACBCDBCDABBCDAADCBCCDCAABCCCBDCCCDCDCDCDDDBBCADCDBDBCAABCADBBCADB",
8: "DBDCBABABBCBBBACABCABCBBAACACCBACBBADDCABCBDAABCDDADBADCADCBABADBCBADDBACABCCADDBABCDCDCAABBDAACBBDC",
9: "CDCBACCABAACAABBACBACBAACBAAACCBADDCBCBACCADACBADCBACBCACCCDAADDCABDCDBADCBABCACABAACACBCCADBDCADDCD",
10: "DBCACAABCACCACCAAABBACBCCABCABCBCCCDBDBACDCCABCBACABACCCABADDABCABACDBBACAADCDBADBCAACCACABACDBADCAD"
};
const TEST_START_PAGES = {
1: 4, 2: 32, 3: 60, 4: 88, 5: 116,
6: 144, 7: 172, 8: 200, 9: 228, 10: 256
};
const PART_OFFSETS = {
all: 0,
p5: 0,
p6: 3,
p7: 7
};
const STORAGE_KEY = "toeic_rc_app_v1";
const CLOUD_TOKEN_KEY = "toeic_gist_token";
const CLOUD_GIST_ID_KEY = "toeic_gist_id";
const CLOUD_DIRTY_KEY = "toeic_cloud_dirty";
const CLOUD_FILENAME = "toeic_rc_sync_data.json";
const VOCAB_FILENAME = "vocab_sync_data.json";
const VOCAB_DIRTY_KEY = "vocab_cloud_dirty";
let appState = {
currentSection: "rc", // 'rc' | 'lc'
currentTest: 1,
partFilter: "all",
instantGrade: true,
autoSaveWrong: true,
hoverTranslate: true,
dragTranslate: true,
hideNoteAnswers: false,
answers: {},       // { "1": { "101": "B", ... }, ... }
gradedTests: {},   // { "1": true } (for exam mode)
wrongNotes: {}     // { "1-104": { test:1, q:104, myAnswer:"A", correctAnswer:"B", page:4, memo:"", updatedAt: ... } }
};
let activeQuestionNum = 101;
let noteResolveChoices = {}; // temporary re-solve choices when hideNoteAnswers is ON
let pdfDoc = null;
let pdfCurrentFile = null; // 현재 열려 있는 PDF (로컬/클라우드 저장용)
let pdfCurrentPage = 1;
let pdfTotalPages = 0;
let pdfScale = 1.25;
let pdfDefaultPageSize = { width: 595, height: 842 };
let pdfPageSizes = {};
let pdfPageSlots = [];
let pdfRenderTasks = {};
let pdfTextTasks = {};
let pdfRenderedScale = {};
let pdfRenderingPages = new Set();
let pdfRenderGen = 0;
let pdfScrollRaf = null;
const quickTransCache = {};
let hoverTimer = null;
let hoverSeq = 0;
let lastHoverWord = "";
let dragSeq = 0;
let lastDraggedSrc = "";
let lastDraggedKo = "";
let gtransTimer = null;
let gtransSeq = 0;
let gtransLastEng = "";
let gtransLastKor = "";
let gtransLastMain = "";
let gtransLastTargetLang = "ko";
let gtransDictExpanded = false;
let gtransLastDictGroups = [];
let gtransLastQuery = "";
let confirmCallback = null;
function safeGetStorage(key) {
try { return localStorage.getItem(key); } catch (e) { return null; }
}
function safeSetStorage(key, val) {
try { localStorage.setItem(key, val); } catch (e) {}
}
function safeRemoveStorage(key) {
try { localStorage.removeItem(key); } catch (e) {}
}
function loadState() {
const raw = safeGetStorage(STORAGE_KEY);
if (!raw) return;
try {
const parsed = JSON.parse(raw);
if (parsed && typeof parsed === "object") {
delete parsed.lcScripts;
appState = Object.assign({}, appState, parsed);
appState.partFilter = "all";
if (appState.currentSection !== "lc") appState.currentSection = "rc";
if (!appState.answers || typeof appState.answers !== "object") appState.answers = {};
if (!appState.gradedTests || typeof appState.gradedTests !== "object") appState.gradedTests = {};
if (!appState.wrongNotes || typeof appState.wrongNotes !== "object") appState.wrongNotes = {};
}
} catch (e) {}
}
function stateForSave() {
const copy = Object.assign({}, appState);
delete copy.lcScripts;
return copy;
}
function saveState(skipCloudDirty) {
const nextRaw = JSON.stringify(stateForSave());
const changed = safeGetStorage(STORAGE_KEY) !== nextRaw;
safeSetStorage(STORAGE_KEY, nextRaw);
if (changed && !skipCloudDirty) {
markCloudDirty();
}
}
function getCurrentSection() {
return appState.currentSection === "lc" ? "lc" : "rc";
}
function getTestStorageKey(section, testNum) {
return (section === "lc" ? "lc-" : "") + String(testNum);
}
function getWrongNoteKey(section, testNum, qNum) {
return (section === "lc" ? "lc-" : "") + testNum + "-" + qNum;
}
function getQuestionRange(section) {
return section === "lc" ? { start: 1, end: 100 } : { start: 101, end: 200 };
}
function getChoicesForQuestion(section, qNum) {
if (section === "lc" && qNum >= 7 && qNum <= 31) {
return ["A", "B", "C"];
}
return ["A", "B", "C", "D"];
}
function getCorrectAnswer(testNum, qNum, section) {
const sec = section || getCurrentSection();
if (sec === "lc") {
const keyStr = LC_ANSWER_KEYS[testNum] || "";
const idx = qNum - 1;
return (idx >= 0 && idx < keyStr.length) ? keyStr[idx] : "";
}
const keyStr = ANSWER_KEYS[testNum] || "";
const idx = qNum - 101;
return (idx >= 0 && idx < keyStr.length) ? keyStr[idx] : "";
}
function getPartName(qNum, section) {
const sec = section || (qNum <= 100 ? "lc" : "rc");
if (sec === "lc") {
if (qNum <= 6) return "Part 1";
if (qNum <= 31) return "Part 2";
if (qNum <= 70) return "Part 3";
return "Part 4";
}
if (qNum <= 130) return "Part 5";
if (qNum <= 146) return "Part 6";
return "Part 7";
}
function fmtFileSize(n) {
n = Number(n) || 0;
if (n < 1024) return n + " B";
if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
return (n / 1048576).toFixed(1) + " MB";
}
function fmtDateTime(iso) {
try {
const d = new Date(iso);
if (isNaN(d.getTime())) return "";
const p = (x) => String(x).padStart(2, "0");
return d.getFullYear() + "." + p(d.getMonth() + 1) + "." + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
} catch (e) { return ""; }
}
function showToast(msg, top) {
const container = document.getElementById("toastContainer");
container.textContent = "";
container.classList.toggle("toast-top", !!top);
const item = document.createElement("div");
item.className = "toast-item";
item.textContent = msg;
container.appendChild(item);
setTimeout(() => {
item.style.opacity = "0";
item.style.transition = "opacity 0.25s";
setTimeout(() => item.remove(), 260);
}, 2200);
}
let confirmModalChoice = true;
let confirmModalDanger = false;
function setConfirmModalChoice(val) {
confirmModalChoice = !!val;
const cancelBtn = document.getElementById("confirmModalCancelBtn");
const okBtn = document.getElementById("confirmModalOkBtn");
if (!cancelBtn || !okBtn) return;
const okRing = confirmModalDanger ? "ring-2 ring-offset-2 ring-red-500" : "ring-2 ring-offset-2 ring-[#1565c0]";
cancelBtn.className = "px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold" +
(!confirmModalChoice ? " ring-2 ring-offset-2 ring-slate-500" : "");
okBtn.className = (confirmModalDanger
? "px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-bold"
: "px-4 py-2 rounded-lg bg-[#1565c0] hover:bg-[#0d47a1] text-white text-sm font-bold") +
(confirmModalChoice ? " " + okRing : "");
if (confirmModalChoice) okBtn.focus();
else cancelBtn.focus();
}
function showConfirmModal(title, message, onConfirm, danger = false) {
document.getElementById("confirmModalTitle").textContent = title;
document.getElementById("confirmModalMessage").textContent = message;
confirmModalDanger = !!danger;
confirmCallback = onConfirm;
const modal = document.getElementById("confirmModal");
modal.classList.remove("hidden");
modal.classList.add("flex");
setTimeout(() => setConfirmModalChoice(true), 20);
}
function closeConfirmModal(confirmed) {
const modal = document.getElementById("confirmModal");
modal.classList.add("hidden");
modal.classList.remove("flex");
const cb = confirmCallback;
confirmCallback = null;
if (confirmed && typeof cb === "function") cb();
}
document.addEventListener("keydown", (e) => {
const modal = document.getElementById("confirmModal");
if (!modal || modal.classList.contains("hidden")) return;
if (e.key === "Escape") {
e.preventDefault();
e.stopImmediatePropagation();
closeConfirmModal(false);
} else if (e.key === "ArrowLeft") {
e.preventDefault();
e.stopImmediatePropagation();
setConfirmModalChoice(false);
} else if (e.key === "ArrowRight") {
e.preventDefault();
e.stopImmediatePropagation();
setConfirmModalChoice(true);
} else if (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "Tab") {
e.preventDefault();
e.stopImmediatePropagation();
setConfirmModalChoice(!confirmModalChoice);
} else if (e.key === "Enter" || e.key === " ") {
e.preventDefault();
e.stopImmediatePropagation();
closeConfirmModal(confirmModalChoice);
}
}, true);
function copyTextSafe(text) {
if (!text) return false;
try {
const ta = document.createElement("textarea");
ta.value = text;
ta.style.position = "fixed";
ta.style.left = "-9999px";
document.body.appendChild(ta);
ta.select();
const ok = document.execCommand("copy");
document.body.removeChild(ta);
return ok;
} catch (e) {
return false;
}
}
function speakText(text) {
if (!text) return;
try {
if ("speechSynthesis" in window) {
window.speechSynthesis.cancel();
const utter = new SpeechSynthesisUtterance(text);
utter.lang = "en-US";
utter.rate = 0.95;
window.speechSynthesis.speak(utter);
}
} catch (e) {}
}
function escapeHtml(str) {
return String(str || "")
.replace(/&/g, "&amp;")
.replace(/</g, "&lt;")
.replace(/>/g, "&gt;")
.replace(/"/g, "&quot;");
}
