/* 백업 파일, 클라우드 동기화와 설정 */
async function refreshCloudFileList() {
const box = document.getElementById("cloudFileList");
if (!box) return;
const token = safeGetStorage(CLOUD_TOKEN_KEY);
const gid = safeGetStorage(CLOUD_GIST_ID_KEY);
if (!token || !gid) { box.textContent = "연결하면 클라우드 폴더의 파일이 여기에 표시돼요."; return; }
box.textContent = "불러오는 중...";
try {
const g = await fetchGist(token, gid);
const labels = {};
labels[CLOUD_FILENAME] = "OMR 풀이 기록 · 오답노트";
labels[VOCAB_FILENAME] = "단어장";
const names = Object.keys(g.files || {}).sort();
box.textContent = "";
if (!names.length) { box.textContent = "폴더가 비어 있어요."; return; }
names.forEach((n) => {
const row = document.createElement("div");
row.className = "flex items-center justify-between gap-2 border border-slate-200 rounded-lg px-2.5 py-1.5";
const l = document.createElement("div");
l.className = "min-w-0";
const a = document.createElement("div");
a.className = "text-xs font-semibold text-slate-700 break-all";
a.textContent = "📄 " + (labels[n] || n);
const b = document.createElement("div");
b.className = "text-[11px] text-slate-400 break-all";
b.textContent = n;
l.appendChild(a);
l.appendChild(b);
const r = document.createElement("div");
r.className = "shrink-0 text-[11px] text-slate-500 text-right";
r.textContent = fmtFileSize(g.files[n].size) + (g.updated_at ? " · " + fmtDateTime(g.updated_at) : "");
row.appendChild(l);
row.appendChild(r);
box.appendChild(row);
});
} catch (e) {
box.textContent = "목록을 가져오지 못했어요. (" + (e.message || e) + ")";
}
}
function exportBackupJson() {
const payload = {
app: "toeic_rc_studio",
version: 1,
exportedAt: new Date().toISOString(),
state: stateForSave()
};
const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
a.href = url;
a.download = "toeic_rc_backup_" + new Date().toISOString().slice(0, 10) + ".json";
document.body.appendChild(a);
a.click();
document.body.removeChild(a);
URL.revokeObjectURL(url);
showToast("📤 백업 JSON 파일을 다운로드했습니다.");
}
function importBackupJson(event) {
const file = event.target.files && event.target.files[0];
event.target.value = "";
if (!file) return;
const reader = new FileReader();
reader.onload = (e) => {
try {
const parsed = JSON.parse(e.target.result);
const importedState = parsed.state || parsed;
if (!importedState || typeof importedState !== "object" || (!importedState.answers && !importedState.wrongNotes)) {
showToast("올바른 토익 RC 백업 파일이 아닙니다.");
return;
}
showConfirmModal(
"백업 데이터 불러오기",
"현재 저장된 풀이 기록과 오답노트를 불러온 파일의 데이터로 덮어쓸까요?",
() => {
{ const _lc = appState.lcScripts || {}; appState = Object.assign({}, appState, importedState); appState.lcScripts = Object.assign({}, _lc, importedState.lcScripts || {}); }
appState.partFilter = "all";
if (appState.currentSection !== "lc") appState.currentSection = "rc";
saveState();
updateSectionButtonsUI();
populateTestSelects();
syncToggleUIs();
renderOmrList();
renderWrongNotes();
showToast("📥 백업 데이터를 성공적으로 불러왔습니다!");
}
);
} catch (err) {
showToast("JSON 파일을 읽는 중 오류가 발생했습니다.");
}
};
reader.readAsText(file, "utf-8");
}
function isCloudConnected() {
return !!(safeGetStorage(CLOUD_TOKEN_KEY) && safeGetStorage(CLOUD_GIST_ID_KEY));
}
function isCloudDirty() {
return safeGetStorage(CLOUD_DIRTY_KEY) === "1" || safeGetStorage(VOCAB_DIRTY_KEY) === "1";
}
function markCloudDirty() {
if (!isCloudConnected()) return;
if (safeGetStorage(CLOUD_DIRTY_KEY) !== "1") {
safeSetStorage(CLOUD_DIRTY_KEY, "1");
updateSyncBanner();
}
}
function clearCloudDirty() {
safeRemoveStorage(CLOUD_DIRTY_KEY);
safeRemoveStorage(VOCAB_DIRTY_KEY);
}
function removeCloudSettings() {
[CLOUD_TOKEN_KEY, CLOUD_GIST_ID_KEY, "vocab_gist_token", "vocab_gist_id"].forEach(safeRemoveStorage);
clearCloudDirty();
}
function migrateVocabCloudSettings() {
if (isCloudConnected()) return;
const token = safeGetStorage("vocab_gist_token");
const gistId = safeGetStorage("vocab_gist_id");
if (token && gistId) {
safeSetStorage(CLOUD_TOKEN_KEY, token);
safeSetStorage(CLOUD_GIST_ID_KEY, gistId);
}
}
function notifyVocabSync() {
const f = document.getElementById("vocabFrame");
if (f && f.contentWindow) f.contentWindow.postMessage({ t: "vocab-sync" }, "*");
}
function readLocalVocab() {
try {
const decks = JSON.parse(safeGetStorage("vocab_v72_decks"));
const progress = JSON.parse(safeGetStorage("vocab_v72_progress"));
return decks && progress ? { decks: decks, progress: progress } : null;
} catch (e) { return null; }
}
async function fetchGist(token, gistId) {
const res = await fetch("https://api.github.com/gists/" + encodeURIComponent(gistId), {
cache: "no-store",
headers: {
"Authorization": "token " + token,
"Accept": "application/vnd.github.v3+json"
}
});
if (!res.ok) {
throw new Error("클라우드 데이터를 찾을 수 없습니다. (HTTP " + res.status + ")");
}
return res.json();
}
async function readGistFile(fileObj) {
let content = fileObj.content || "";
if (fileObj.truncated && fileObj.raw_url) {
const rawRes = await fetch(fileObj.raw_url);
if (!rawRes.ok) throw new Error("큰 백업 파일을 내려받지 못했습니다. (HTTP " + rawRes.status + ")");
content = await rawRes.text();
}
if (!content) throw new Error("백업 파일 내용이 비어 있습니다.");
return JSON.parse(content);
}
function updateSyncBanner() {
notifyVocabSync();
const connected = safeGetStorage(CLOUD_TOKEN_KEY) && safeGetStorage(CLOUD_GIST_ID_KEY);
if (document.getElementById("btnCloudOpen")) setHeaderCloudState(!!(connected && isCloudDirty()));
}
function setCloudModalStatus(message, type) {
const box = document.getElementById("cloudModalStatus");
if (!box) return;
if (!message) {
box.classList.add("hidden");
box.textContent = "";
return;
}
box.classList.remove("hidden");
if (type === "success") {
box.className = "text-xs font-semibold rounded-xl px-3 py-2.5 border leading-relaxed break-all bg-emerald-50 text-emerald-800 border-emerald-200";
} else if (type === "error") {
box.className = "text-xs font-semibold rounded-xl px-3 py-2.5 border leading-relaxed break-all bg-red-50 text-red-700 border-red-200";
} else {
box.className = "text-xs font-semibold rounded-xl px-3 py-2.5 border leading-relaxed break-all bg-blue-50 text-[#1565c0] border-blue-200";
}
box.textContent = message;
}
function openCloudModal() {
const savedToken = safeGetStorage(CLOUD_TOKEN_KEY) || safeGetStorage("vocab_gist_token") || "";
const savedGistId = safeGetStorage(CLOUD_GIST_ID_KEY) || "";
document.getElementById("gistTokenInput").value = savedToken;
document.getElementById("gistIdInput").value = savedGistId;
document.getElementById("pdfcRepo").value = safeGetStorage(PDFC_REPO_KEY) || "";
document.getElementById("pdfcDir").value = safeGetStorage(PDFC_DIR_KEY) || "pdf";
/* 공통 토큰과 다른 토큰을 쓰고 있을 때만 '따로 쓰기' 칸에 보여 줍니다. */
const own = (key) => { const v = safeGetStorage(key) || ""; return v === savedToken ? "" : v; };
document.getElementById("pdfcToken").value = own(PDFC_TOKEN_KEY);
document.getElementById("scTokenInput").value = own(SC_TOKEN_KEY);
document.getElementById("cloudOwnTokens").open = !!(own(PDFC_TOKEN_KEY) || own(SC_TOKEN_KEY));
if (safeGetStorage(CLOUD_TOKEN_KEY) && savedGistId) {
setCloudModalStatus(
isCloudDirty()
? "🟠 아직 클라우드에 올리지 않은 변경사항이 있습니다. [⬆️ 올리기]를 눌러 반영하세요."
: "☁️ 클라우드와 연결되어 있습니다. (Gist ID: " + savedGistId + ")",
isCloudDirty() ? "info" : "success"
);
} else {
setCloudModalStatus("", "info");
}
const modal = document.getElementById("cloudModal");
modal.classList.remove("hidden");
modal.classList.add("flex");
refreshCloudFileList();
}
function saveCloudSettings() {
const val = (id) => document.getElementById(id).value.trim();
const put = (key, v) => { if (v) safeSetStorage(key, v); else safeRemoveStorage(key); };
const token = val("gistTokenInput");
const repo = val("pdfcRepo").replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/\/+$/, "");
if (!token && !val("pdfcToken") && !val("scTokenInput")) { setCloudModalStatus("GitHub 토큰을 입력해 주세요.", "error"); return false; }
if (repo && !/^[\w.-]+\/[\w.-]+$/.test(repo)) { setCloudModalStatus("PDF 저장소는 '아이디/저장소이름' 형식으로 입력해 주세요.", "error"); return false; }
if (token) safeSetStorage(CLOUD_TOKEN_KEY, token);
const gistId = val("gistIdInput");
if (gistId && gistId !== safeGetStorage(CLOUD_GIST_ID_KEY)) {
/* 새로 연결한 폴더에는 이 기기의 내용이 아직 없으므로 '올리지 않음'으로 표시 */
safeSetStorage(CLOUD_GIST_ID_KEY, gistId);
safeSetStorage(CLOUD_DIRTY_KEY, "1");
safeSetStorage(VOCAB_DIRTY_KEY, "1");
}
put(PDFC_REPO_KEY, repo);
safeSetStorage(PDFC_DIR_KEY, val("pdfcDir").replace(/^\/+|\/+$/g, "") || "pdf");
put(PDFC_TOKEN_KEY, val("pdfcToken"));
put(SC_TOKEN_KEY, val("scTokenInput"));
document.getElementById("pdfcRepo").value = repo;
setCloudModalStatus("설정을 저장했어요. 이 브라우저에만 보관돼요.", "success");
updateSyncBanner();
refreshCloudFileList();
return true;
}
function closeCloudModal() {
const modal = document.getElementById("cloudModal");
modal.classList.add("hidden");
modal.classList.remove("flex");
}
function copyGistId() {
const val = (document.getElementById("gistIdInput").value || "").trim();
if (!val) {
showToast("복사할 Gist ID가 없습니다.");
return;
}
if (copyTextSafe(val)) {
showToast("📋 Gist ID가 클립보드에 복사되었습니다.");
}
}
function disconnectCloud() {
if (!isCloudConnected()) {
removeCloudSettings();
document.getElementById("gistTokenInput").value = "";
document.getElementById("gistIdInput").value = "";
setCloudModalStatus("", "info");
updateSyncBanner();
closeCloudModal();
showToast("클라우드 설정을 초기화했습니다.");
return;
}
showConfirmModal(
"클라우드 연결 해제",
"클라우드 동기화 연결을 해제할까요?\n(기기 내부의 풀이 기록·오답노트·단어장은 그대로 유지됩니다.)",
() => {
removeCloudSettings();
updateSyncBanner();
closeCloudModal();
showToast("클라우드 연결이 해제되었습니다.");
},
true
);
}
async function cloudPush(showFeedback) {
const tokenInp = document.getElementById("gistTokenInput");
const gistInp = document.getElementById("gistIdInput");
const token = (tokenInp ? tokenInp.value.trim() : "") || safeGetStorage(CLOUD_TOKEN_KEY) || "";
const gistId = (gistInp ? gistInp.value.trim() : "") || safeGetStorage(CLOUD_GIST_ID_KEY) || "";
if (!token) {
setCloudModalStatus("⚠️ GitHub Personal Access Token을 입력해주세요.", "error");
if (tokenInp) tokenInp.focus();
return;
}
const pushBtn = document.getElementById("btnCloudPush");
const pullBtn = document.getElementById("btnCloudPull");
if (pushBtn) {
pushBtn.disabled = true;
pushBtn.textContent = "⏳ 올리는 중...";
}
if (pullBtn) pullBtn.disabled = true;
setCloudModalStatus("🔄 클라우드에 풀이 기록·오답노트·단어장을 업로드하는 중...", "info");
updateSyncBanner();
const isNewGist = !gistId;
try {
const wasConnected = !!gistId && gistId === safeGetStorage(CLOUD_GIST_ID_KEY);
const remoteFiles = isNewGist ? {} : ((await fetchGist(token, gistId)).files || {});
const needs = (name, dirtyKey) => !wasConnected || !remoteFiles[name] || safeGetStorage(dirtyKey) === "1";
const sentState = JSON.stringify(stateForSave());
const sentVocab = readLocalVocab();
const filesObj = {};
if (needs(CLOUD_FILENAME, CLOUD_DIRTY_KEY)) {
filesObj[CLOUD_FILENAME] = {
content: JSON.stringify({
app: "toeic_rc_studio",
version: 1,
state: stateForSave(),
updated_at: new Date().toISOString()
}, null, 2)
};
}
if (sentVocab && needs(VOCAB_FILENAME, VOCAB_DIRTY_KEY)) {
filesObj[VOCAB_FILENAME] = {
content: JSON.stringify({ decks: sentVocab.decks, progress: sentVocab.progress, updated_at: new Date().toISOString() })
};
}
let data = { id: gistId };
if (Object.keys(filesObj).length > 0) {
const url = isNewGist
? "https://api.github.com/gists"
: "https://api.github.com/gists/" + encodeURIComponent(gistId);
const res = await fetch(url, {
method: isNewGist ? "POST" : "PATCH",
headers: {
"Authorization": "token " + token,
"Accept": "application/vnd.github.v3+json",
"Content-Type": "application/json"
},
body: JSON.stringify({
description: "TOEIC RC Studio Cloud Sync Data",
public: false,
files: filesObj
})
});
if (!res.ok) {
throw new Error("GitHub API 인증 또는 Gist ID를 확인해주세요. (HTTP " + res.status + ")");
}
data = await res.json();
}
safeSetStorage(CLOUD_TOKEN_KEY, token);
safeSetStorage(CLOUD_GIST_ID_KEY, data.id);
if (gistInp) gistInp.value = data.id;
clearCloudDirty();
if (JSON.stringify(stateForSave()) !== sentState) safeSetStorage(CLOUD_DIRTY_KEY, "1");
if (JSON.stringify(readLocalVocab()) !== JSON.stringify(sentVocab)) safeSetStorage(VOCAB_DIRTY_KEY, "1");
updateSyncBanner();
if (showFeedback) {
if (isNewGist) {
setCloudModalStatus(
"✔️ 새 클라우드 저장소 생성 및 업로드 완료! Gist ID: " + data.id +
" (아래 [복사] 버튼으로 ID를 복사해 다른 기기에 입력하세요.)",
"success"
);
showToast("☁️ 새 Gist 생성 및 업로드 완료!");
} else {
showToast("☁️ 클라우드에 최신 데이터를 업로드했습니다!");
closeCloudModal();
}
}
} catch (err) {
updateSyncBanner();
setCloudModalStatus("❌ 업로드 실패: " + (err && err.message ? err.message : "네트워크 오류"), "error");
if (showFeedback) showToast("클라우드 업로드에 실패했습니다.");
} finally {
if (pushBtn) {
pushBtn.disabled = false;
pushBtn.textContent = "⬆️ 올리기";
}
if (pullBtn) pullBtn.disabled = false;
}
}
function cloudPull(showFeedback) {
const tokenInp = document.getElementById("gistTokenInput");
const gistInp = document.getElementById("gistIdInput");
const token = (tokenInp ? tokenInp.value.trim() : "") || safeGetStorage(CLOUD_TOKEN_KEY) || "";
const gistId = (gistInp ? gistInp.value.trim() : "") || safeGetStorage(CLOUD_GIST_ID_KEY) || "";
if (!token || !gistId) {
setCloudModalStatus("⚠️ 먼저 Token과 Gist ID를 모두 입력해주세요.", "error");
return;
}
if (showFeedback && isCloudDirty()) {
showConfirmModal(
"클라우드 데이터 불러오기",
"현재 기기에 아직 클라우드에 올리지 않은 변경사항이 있습니다.\n클라우드 데이터로 덮어쓰시겠습니까?",
() => executeCloudPull(token, gistId, showFeedback)
);
return;
}
executeCloudPull(token, gistId, showFeedback);
}
async function executeCloudPull(token, gistId, showFeedback) {
const pushBtn = document.getElementById("btnCloudPush");
const pullBtn = document.getElementById("btnCloudPull");
if (pullBtn) {
pullBtn.disabled = true;
pullBtn.textContent = "⏳ 불러오는 중...";
}
if (pushBtn) pushBtn.disabled = true;
setCloudModalStatus("🔄 클라우드에서 최신 데이터를 불러오는 중...", "info");
updateSyncBanner();
try {
const files = (await fetchGist(token, gistId)).files || {};
const stateFile = files[CLOUD_FILENAME];
let vocabFile = files[VOCAB_FILENAME];
const oldVocabId = safeGetStorage("vocab_gist_id");
let fromOldVocab = false;
if (!vocabFile && oldVocabId && oldVocabId !== gistId) {
try {
const old = await fetchGist(safeGetStorage("vocab_gist_token") || token, oldVocabId);
vocabFile = old.files && old.files[VOCAB_FILENAME];
fromOldVocab = !!vocabFile;
} catch (e) {}
}
if (!stateFile && !vocabFile) {
throw new Error("해당 Gist에 백업 파일이 없습니다.");
}
let importedState = null;
if (stateFile) {
const parsed = await readGistFile(stateFile);
importedState = parsed.state || parsed;
if (!importedState || typeof importedState !== "object" || (!importedState.answers && !importedState.wrongNotes)) {
throw new Error("올바른 토익 RC 동기화 데이터 형식이 아닙니다.");
}
}
let importedVocab = null;
if (vocabFile) {
importedVocab = await readGistFile(vocabFile);
if (!importedVocab || !importedVocab.decks || !importedVocab.progress) {
throw new Error("올바른 단어장 동기화 데이터 형식이 아닙니다.");
}
}
safeSetStorage(CLOUD_TOKEN_KEY, token);
safeSetStorage(CLOUD_GIST_ID_KEY, gistId);
if (importedState) {
const _lc = appState.lcScripts || {};
appState = Object.assign({}, appState, importedState);
appState.lcScripts = Object.assign({}, _lc, importedState.lcScripts || {});
appState.partFilter = "all";
if (appState.currentSection !== "lc") appState.currentSection = "rc";
if (!appState.answers || typeof appState.answers !== "object") appState.answers = {};
if (!appState.gradedTests || typeof appState.gradedTests !== "object") appState.gradedTests = {};
if (!appState.wrongNotes || typeof appState.wrongNotes !== "object") appState.wrongNotes = {};
safeRemoveStorage(CLOUD_DIRTY_KEY);
saveState(true);
updateSectionButtonsUI();
populateTestSelects();
syncToggleUIs();
renderOmrList();
renderWrongNotes();
}
if (importedVocab) {
safeSetStorage("vocab_v72_decks", JSON.stringify(importedVocab.decks));
safeSetStorage("vocab_v72_progress", JSON.stringify(importedVocab.progress));
safeRemoveStorage(VOCAB_DIRTY_KEY);
reloadVocabFrame();
if (fromOldVocab) safeSetStorage(VOCAB_DIRTY_KEY, "1");
}
updateSyncBanner();
if (showFeedback) {
showToast("☁️ 클라우드에서 최신 풀이 기록·오답노트·단어장을 불러왔습니다!");
closeCloudModal();
}
} catch (err) {
updateSyncBanner();
setCloudModalStatus("❌ 불러오기 실패: " + (err && err.message ? err.message : "네트워크 오류"), "error");
if (showFeedback) showToast("클라우드 불러오기에 실패했습니다.");
} finally {
if (pullBtn) {
pullBtn.disabled = false;
pullBtn.textContent = "⬇️ 불러오기";
}
if (pushBtn) pushBtn.disabled = false;
}
}
