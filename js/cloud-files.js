/* 받아쓰기 스크립트·PDF 클라우드 폴더 */
const SC_TOKEN_KEY = "toeic_script_gist_token";
const SC_GIST_KEY = "toeic_script_gist_id";
const SC_PREFIX = "lc_script_";
let scPending = null;
let scMode = "load";
let scFilesCache = {};
/* 따로 저장한 토큰이 없으면 공통 토큰(클라우드 설정)을 씁니다. */
function scToken() { return (safeGetStorage(SC_TOKEN_KEY) || safeGetStorage(CLOUD_TOKEN_KEY) || "").trim(); }
function scFetch(path, method, body) {
return fetch("https://api.github.com" + path, {
method: method || "GET",
cache: "no-store",
headers: {
"Authorization": "token " + scToken(),
"Accept": "application/vnd.github.v3+json",
"Content-Type": "application/json"
},
body: body ? JSON.stringify(body) : undefined
});
}
function scStatus(msg, bad) {
const el = document.getElementById("scStatus");
if (!el) return;
el.textContent = msg || "";
el.className = "text-xs " + (bad ? "text-red-600" : "text-slate-500");
}
function openScModal(mode, pending) {
scMode = mode === "save" ? "save" : "load";
scPending = pending || null;
document.getElementById("scTitle").textContent = scMode === "save" ? "☁️ 스크립트 클라우드 저장" : "☁️ 스크립트 클라우드 불러오기";
const saveBox = document.getElementById("scSaveBox");
saveBox.style.display = scMode === "save" ? "block" : "none";
if (scMode === "save") {
const base = pending && pending.name ? String(pending.name).replace(/\.[^.]+$/, "") : "script";
document.getElementById("scNameInput").value = base;
}
scStatus(scToken() ? "" : "[클라우드 설정]에서 GitHub 토큰을 먼저 저장해 주세요. 스크립트는 단어장·풀이 기록과 별도의 Gist에 저장돼요.");
document.getElementById("scModal").style.display = "flex";
scRefreshList();
}
function closeScModal() {
document.getElementById("scModal").style.display = "none";
scPending = null;
}
function scFileName(name) {
return SC_PREFIX + String(name || "script").replace(/\.[^.]+$/, "").replace(/[^\w가-힣.\-]+/g, "_") + ".json";
}
function scLabel(fname) { return fname.slice(SC_PREFIX.length).replace(/\.json$/, ""); }
async function scRefreshList() {
const list = document.getElementById("scList");
const meta = document.getElementById("scListMeta");
meta.textContent = "";
scFilesCache = {};
if (!scToken()) { list.textContent = "토큰을 저장하면 클라우드 폴더의 파일이 보여요."; return; }
const gid = safeGetStorage(SC_GIST_KEY) || "";
if (!gid) { list.textContent = "아직 올려 둔 스크립트가 없어요. (처음 올리면 폴더가 자동으로 만들어져요)"; return; }
list.textContent = "불러오는 중...";
try {
const res = await scFetch("/gists/" + encodeURIComponent(gid));
if (res.status === 404) { list.textContent = "클라우드 폴더를 찾을 수 없어요. 새로 올리면 다시 만들어져요."; return; }
if (!res.ok) throw new Error("HTTP " + res.status);
const g = await res.json();
scFilesCache = g.files || {};
const names = Object.keys(scFilesCache).filter((n) => n.indexOf(SC_PREFIX) === 0).sort();
meta.textContent = "· " + names.length + "개" + (g.updated_at ? " · 마지막 수정 " + fmtDateTime(g.updated_at) : "");
list.textContent = "";
if (!names.length) { list.textContent = "폴더가 비어 있어요."; return; }
names.forEach((n) => {
const f = scFilesCache[n];
const row = document.createElement("div");
row.className = "flex items-center justify-between gap-2 border border-slate-200 rounded-lg px-3 py-2";
const left = document.createElement("div");
left.className = "min-w-0";
const label = document.createElement("div");
label.className = "text-sm text-slate-800 break-all font-semibold";
label.textContent = "📄 " + scLabel(n);
const sub = document.createElement("div");
sub.className = "text-[11px] text-slate-400";
sub.textContent = fmtFileSize(f.size);
left.appendChild(label);
left.appendChild(sub);
const btns = document.createElement("div");
btns.className = "shrink-0 flex items-center gap-1.5";
const main = document.createElement("button");
main.type = "button";
main.className = "px-3 py-1 rounded-lg bg-[#1565c0] hover:bg-[#0d47a1] text-white text-xs font-bold cursor-pointer";
if (scMode === "save") {
main.textContent = "이 이름 쓰기";
main.onclick = () => { document.getElementById("scNameInput").value = scLabel(n); };
} else {
main.textContent = "불러오기";
main.onclick = () => scLoad(f);
}
const del = document.createElement("button");
del.type = "button";
del.title = "삭제";
del.className = "px-2 py-1 rounded-lg bg-white hover:bg-red-50 text-red-600 border border-red-200 text-xs font-bold cursor-pointer";
del.textContent = "🗑";
del.onclick = () => scDelete(n);
btns.appendChild(main);
btns.appendChild(del);
row.appendChild(left);
row.appendChild(btns);
list.appendChild(row);
});
} catch (e) {
list.textContent = "목록을 가져오지 못했어요. 토큰(gist 권한)과 인터넷을 확인해 주세요. (" + (e.message || e) + ")";
}
}
async function scPush(name, data) {
const fname = scFileName(name);
const files = {};
files[fname] = { content: JSON.stringify(data) };
try {
let gid = safeGetStorage(SC_GIST_KEY) || "";
let res = null;
if (gid) {
res = await scFetch("/gists/" + encodeURIComponent(gid), "PATCH", { files: files });
if (res.status === 404) { gid = ""; safeSetStorage(SC_GIST_KEY, ""); }
}
if (!gid) {
res = await scFetch("/gists", "POST", { description: "TOEIC LC Script Cloud", public: false, files: files });
}
if (!res.ok) throw new Error("HTTP " + res.status);
const j = await res.json();
if (j && j.id) safeSetStorage(SC_GIST_KEY, j.id);
showToast("☁️ 스크립트를 올렸어요: " + scLabel(fname));
return true;
} catch (e) {
scStatus("스크립트 올리기에 실패했어요. 토큰(gist 권한)과 인터넷을 확인해 주세요. (" + (e.message || e) + ")", true);
return false;
}
}
async function scPushNow(name) {
if (!scPending) return;
scStatus("올리는 중...");
const ok = await scPush(name, scPending.data);
if (ok) {
scStatus("올렸어요: " + scLabel(scFileName(name)));
await scRefreshList();
}
}
function scDoSave() {
if (!scPending) { scStatus("올릴 스크립트가 없어요.", true); return; }
if (!scToken()) {
scStatus("먼저 GitHub 토큰을 저장해 주세요.", true);
return;
}
const name = document.getElementById("scNameInput").value.trim() || "script";
const fname = scFileName(name);
if (scFilesCache[fname]) {
showConfirmModal("스크립트 덮어쓰기", "'" + scLabel(fname) + "' 스크립트가 이미 클라우드에 있어요. 덮어쓸까요?", () => scPushNow(name));
} else {
scPushNow(name);
}
}
function scDelete(fname) {
showConfirmModal("스크립트 삭제", "'" + scLabel(fname) + "' 스크립트를 클라우드에서 삭제할까요?", async () => {
try {
const gid = safeGetStorage(SC_GIST_KEY) || "";
const files = {};
files[fname] = null;
const res = await scFetch("/gists/" + encodeURIComponent(gid), "PATCH", { files: files });
if (!res.ok) throw new Error("HTTP " + res.status + (res.status === 422 ? " · 마지막 파일은 삭제할 수 없어요" : ""));
showToast("🗑 삭제했어요: " + scLabel(fname));
scRefreshList();
} catch (e) {
scStatus("삭제에 실패했어요. (" + (e.message || e) + ")", true);
}
}, true);
}
async function scLoad(fileObj) {
try {
const data = await readGistFile(fileObj);
const f = document.getElementById("lcScriptFrame");
if (f && f.contentWindow) f.contentWindow.postMessage({ t: "sc-load", data: data }, "*");
closeScModal();
} catch (e) {
scStatus("불러오기에 실패했어요. (" + (e.message || e) + ")", true);
}
}
const PDFC_TOKEN_KEY = "toeic_pdf_repo_token";
const PDFC_REPO_KEY = "toeic_pdf_repo";
const PDFC_DIR_KEY = "toeic_pdf_repo_dir";
const PDFC_MAX_BYTES = 90 * 1024 * 1024;
let pdfcMode = "load";
let pdfcCache = {};
function pdfcCfg() {
return {
token: (safeGetStorage(PDFC_TOKEN_KEY) || safeGetStorage(CLOUD_TOKEN_KEY) || "").trim(),
repo: (safeGetStorage(PDFC_REPO_KEY) || "").trim(),
dir: (safeGetStorage(PDFC_DIR_KEY) || "pdf").replace(/^\/+|\/+$/g, "")
};
}
function pdfcReady() { const c = pdfcCfg(); return !!(c.token && c.repo); }
function pdfcPath(name) {
const c = pdfcCfg();
return ((c.dir ? c.dir + "/" : "") + name).split("/").map(encodeURIComponent).join("/");
}
function pdfcFetch(path, opt) {
const c = pdfcCfg();
opt = opt || {};
return fetch("https://api.github.com" + path, {
method: opt.method || "GET",
cache: "no-store",
headers: Object.assign({
"Authorization": "token " + c.token,
"Accept": "application/vnd.github+json"
}, opt.headers || {}),
body: opt.body
});
}
async function pdfcErr(res) {
let msg = "";
try { const j = await res.json(); msg = j && j.message ? j.message : ""; } catch (e) {}
return "HTTP " + res.status + (msg ? " · " + msg : "");
}
function pdfcStatus(msg, bad) {
const el = document.getElementById("pdfcStatus");
if (!el) return;
el.textContent = msg || "";
el.className = "text-xs " + (bad ? "text-red-600" : "text-slate-500");
}
function blobToBase64(blob) {
return new Promise((resolve, reject) => {
const r = new FileReader();
r.onload = () => resolve(String(r.result).split(",")[1] || "");
r.onerror = () => reject(new Error("파일을 읽지 못했어요."));
r.readAsDataURL(blob);
});
}
function pdfLocalSave() {
if (!pdfCurrentFile) { showToast("저장할 PDF가 없어요. 먼저 PDF를 열어 주세요."); return; }
const url = URL.createObjectURL(pdfCurrentFile);
const a = document.createElement("a");
a.href = url;
a.download = pdfCurrentFile.name || "document.pdf";
document.body.appendChild(a);
a.click();
document.body.removeChild(a);
setTimeout(() => URL.revokeObjectURL(url), 2000);
showToast("💾 PDF를 내 기기에 저장했어요: " + (pdfCurrentFile.name || "document.pdf"));
}
function openPdfCloud(mode) {
pdfcMode = mode === "save" ? "save" : "load";
document.getElementById("pdfcTitle").textContent = pdfcMode === "save" ? "☁️ PDF 클라우드 저장" : "☁️ PDF 클라우드 불러오기";
document.getElementById("pdfcSaveBox").style.display = pdfcMode === "save" ? "block" : "none";
if (pdfcMode === "save") {
const nameInp = document.getElementById("pdfcNameInput");
const btn = document.getElementById("pdfcUploadBtn");
const hint = document.getElementById("pdfcSaveHint");
if (pdfCurrentFile) {
nameInp.value = pdfCurrentFile.name || "document.pdf";
btn.disabled = false;
btn.style.opacity = "";
hint.textContent = "열려 있는 PDF (" + fmtFileSize(pdfCurrentFile.size) + ")를 올려요. 같은 이름이 있으면 덮어쓸지 먼저 물어봐요.";
} else {
nameInp.value = "";
btn.disabled = true;
btn.style.opacity = "0.5";
hint.textContent = "열려 있는 PDF가 없어요. 먼저 PDF를 연 다음 올려 주세요.";
}
}
pdfcStatus(pdfcReady() ? "" : "[클라우드 설정]에서 토큰과 PDF 저장소를 먼저 저장해 주세요.");
document.getElementById("pdfCloudModal").style.display = "flex";
pdfcRefresh();
}
function closePdfCloud() {
document.getElementById("pdfCloudModal").style.display = "none";
}
async function pdfcCreateRepo() {
const token = document.getElementById("pdfcToken").value.trim() || document.getElementById("gistTokenInput").value.trim();
const name = document.getElementById("pdfcRepo").value.trim().split("/").pop().replace(/[^\w.-]+/g, "-");
if (!token) { setCloudModalStatus("토큰을 먼저 입력해 주세요.", "error"); return; }
if (!name) { setCloudModalStatus("저장소 칸에 만들 이름을 적어 주세요. (예: toeic-pdf)", "error"); return; }
setCloudModalStatus("저장소를 만드는 중...", "info");
try {
const res = await fetch("https://api.github.com/user/repos", {
method: "POST",
headers: { "Authorization": "token " + token, "Accept": "application/vnd.github+json", "Content-Type": "application/json" },
body: JSON.stringify({ name: name, private: true, auto_init: true, description: "TOEIC PDF Cloud" })
});
if (!res.ok) {
if (res.status === 422) throw new Error("이미 같은 이름의 저장소가 있어요. '아이디/저장소이름'으로 적고 [설정 저장]을 눌러 주세요.");
throw new Error(await pdfcErr(res));
}
const j = await res.json();
document.getElementById("pdfcRepo").value = j.full_name;
if (saveCloudSettings()) showToast("☁️ 비공개 저장소를 만들었어요: " + j.full_name);
} catch (e) {
setCloudModalStatus("저장소를 만들지 못했어요. (" + (e.message || e) + ")", "error");
}
}
async function pdfcRefresh() {
const list = document.getElementById("pdfcList");
const meta = document.getElementById("pdfcListMeta");
meta.textContent = "";
pdfcCache = {};
if (!pdfcReady()) { list.textContent = "저장소를 연결하면 클라우드 폴더의 PDF가 보여요."; return; }
const c = pdfcCfg();
list.textContent = "불러오는 중...";
try {
const res = await pdfcFetch("/repos/" + c.repo + "/contents/" + (c.dir ? c.dir.split("/").map(encodeURIComponent).join("/") : ""));
if (res.status === 404) {
const chk = await pdfcFetch("/repos/" + c.repo);
if (!chk.ok) throw new Error("저장소를 찾을 수 없어요. 이름과 토큰 권한을 확인해 주세요. (HTTP " + chk.status + ")");
meta.textContent = "· " + c.repo + "/" + c.dir;
list.textContent = "폴더가 비어 있어요. (처음 올리면 '" + c.dir + "' 폴더가 자동으로 만들어져요)";
return;
}
if (!res.ok) throw new Error(await pdfcErr(res));
const arr = await res.json();
const files = (Array.isArray(arr) ? arr : []).filter((f) => f.type === "file" && /\.pdf$/i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
files.forEach((f) => { pdfcCache[f.name] = f; });
meta.textContent = "· " + c.repo + "/" + c.dir + " · " + files.length + "개";
list.textContent = "";
if (!files.length) { list.textContent = "폴더가 비어 있어요."; return; }
files.forEach((f) => {
const row = document.createElement("div");
row.className = "flex items-center justify-between gap-2 border border-slate-200 rounded-lg px-3 py-2";
const left = document.createElement("div");
left.className = "min-w-0";
const label = document.createElement("div");
label.className = "text-sm text-slate-800 break-all font-semibold";
label.textContent = "📄 " + f.name;
const sub = document.createElement("div");
sub.className = "text-[11px] text-slate-400";
sub.textContent = fmtFileSize(f.size);
left.appendChild(label);
left.appendChild(sub);
const btns = document.createElement("div");
btns.className = "shrink-0 flex items-center gap-1.5";
const main = document.createElement("button");
main.type = "button";
main.className = "px-3 py-1 rounded-lg bg-[#1565c0] hover:bg-[#0d47a1] text-white text-xs font-bold cursor-pointer";
if (pdfcMode === "save") {
main.textContent = "이 이름 쓰기";
main.onclick = () => { document.getElementById("pdfcNameInput").value = f.name; };
} else {
main.textContent = "열기";
main.onclick = () => pdfcOpen(f.name);
}
const del = document.createElement("button");
del.type = "button";
del.title = "삭제";
del.className = "px-2 py-1 rounded-lg bg-white hover:bg-red-50 text-red-600 border border-red-200 text-xs font-bold cursor-pointer";
del.textContent = "🗑";
del.onclick = () => pdfcDelete(f.name);
btns.appendChild(main);
btns.appendChild(del);
row.appendChild(left);
row.appendChild(btns);
list.appendChild(row);
});
} catch (e) {
list.textContent = "목록을 가져오지 못했어요. (" + (e.message || e) + ")";
}
}
function pdfcUpload() {
if (!pdfCurrentFile) { pdfcStatus("열려 있는 PDF가 없어요.", true); return; }
if (!pdfcReady()) {
pdfcStatus("먼저 저장소 연결 정보를 입력하고 [연결 저장]을 눌러 주세요.", true);
return;
}
if (pdfCurrentFile.size > PDFC_MAX_BYTES) { pdfcStatus("파일이 너무 커요. (" + fmtFileSize(pdfCurrentFile.size) + " · 최대 90MB)", true); return; }
let name = document.getElementById("pdfcNameInput").value.trim() || pdfCurrentFile.name || "document.pdf";
name = name.replace(/[\\/:*?"<>|]+/g, "_");
if (!/\.pdf$/i.test(name)) name += ".pdf";
document.getElementById("pdfcNameInput").value = name;
const ex = pdfcCache[name];
if (ex) {
showConfirmModal("PDF 덮어쓰기", "'" + name + "' 파일이 이미 클라우드에 있어요. 덮어쓸까요?", () => pdfcDoUpload(name, ex.sha));
} else {
pdfcDoUpload(name, "");
}
}
async function pdfcDoUpload(name, sha) {
const c = pdfcCfg();
try {
pdfcStatus("올리는 중... (" + fmtFileSize(pdfCurrentFile.size) + ")");
const b64 = await blobToBase64(pdfCurrentFile);
const body = { message: "Upload " + name, content: b64 };
if (sha) body.sha = sha;
const res = await pdfcFetch("/repos/" + c.repo + "/contents/" + pdfcPath(name), {
method: "PUT",
headers: { "Content-Type": "application/json" },
body: JSON.stringify(body)
});
if (!res.ok) throw new Error(await pdfcErr(res));
showToast("☁️ PDF를 올렸어요: " + name);
pdfcStatus("올렸어요: " + name);
await pdfcRefresh();
} catch (e) {
pdfcStatus("올리기에 실패했어요. 토큰(repo 권한)·저장소 이름·인터넷을 확인해 주세요. (" + (e.message || e) + ")", true);
}
}
async function pdfcOpen(name) {
try {
pdfcStatus("내려받는 중... " + name);
const res = await pdfcFetch("/repos/" + pdfcCfg().repo + "/contents/" + pdfcPath(name), {
headers: { "Accept": "application/vnd.github.raw" }
});
if (!res.ok) throw new Error(await pdfcErr(res));
const blob = await res.blob();
const file = new File([blob], name, { type: "application/pdf" });
closePdfCloud();
await loadPdfFromFile(file);
} catch (e) {
pdfcStatus("불러오기에 실패했어요. (" + (e.message || e) + ")", true);
}
}
function pdfcDelete(name) {
const ex = pdfcCache[name];
if (!ex) return;
showConfirmModal("PDF 삭제", "'" + name + "' 파일을 클라우드에서 삭제할까요?", async () => {
try {
const res = await pdfcFetch("/repos/" + pdfcCfg().repo + "/contents/" + pdfcPath(name), {
method: "DELETE",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({ message: "Delete " + name, sha: ex.sha })
});
if (!res.ok) throw new Error(await pdfcErr(res));
showToast("🗑 삭제했어요: " + name);
pdfcRefresh();
} catch (e) {
pdfcStatus("삭제에 실패했어요. (" + (e.message || e) + ")", true);
}
}, true);
}
