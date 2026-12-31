/* PDF 뷰어 */
/* PDF 뷰어는 PDF를 처음 열 때만 불러옵니다. */
let pdfJsLoading = null;
function ensurePdfJs() {
if (window.pdfjsLib) return Promise.resolve();
if (!pdfJsLoading) {
pdfJsLoading = new Promise((resolve, reject) => {
const s = document.createElement("script");
s.src = "vendor/pdfjs/pdf.min.js";
s.onload = () => {
pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdfjs/pdf.worker.min.js";
resolve();
};
s.onerror = () => { pdfJsLoading = null; s.remove(); reject(new Error("pdf.js")); };
document.head.appendChild(s);
});
}
return pdfJsLoading;
}
function initSplitter() {
const divider = document.getElementById("splitDivider");
const left = document.getElementById("leftPdfPanel");
const workspace = document.getElementById("workspaceContainer");
const MIN_RIGHT = 340; // 오른쪽(OMR) 패널이 찌그러지지 않는 최소 너비(px)
const KEY = "toeic_split_right_px";
let isDragging = false;
const saved = parseInt(safeGetStorage(KEY) || "", 10);
let rightPx = isFinite(saved) ? saved : MIN_RIGHT; // 기본값: 경계선을 가장 오른쪽에
function apply() {
if (window.innerWidth < 768) { left.style.width = ""; return; }
if (leftMode === "vocab") { left.style.width = "100%"; return; }
const total = workspace.getBoundingClientRect().width;
if (!total) return;
const r = Math.max(MIN_RIGHT, Math.min(rightPx, total * 0.72));
left.style.width = (100 - (r / total) * 100) + "%";
}
apply();
window.addEventListener("resize", apply);
divider.addEventListener("mousedown", (e) => {
isDragging = true;
divider.classList.add("dragging");
document.body.style.cursor = "col-resize";
e.preventDefault();
});
document.addEventListener("mousemove", (e) => {
if (!isDragging) return;
const rect = workspace.getBoundingClientRect();
rightPx = rect.right - e.clientX;
apply();
});
document.addEventListener("mouseup", () => {
if (!isDragging) return;
isDragging = false;
divider.classList.remove("dragging");
document.body.style.cursor = "";
safeSetStorage(KEY, String(Math.round(Math.max(MIN_RIGHT, rightPx))));
});
}
function initPdfDropzone() {
const zone = document.getElementById("pdfScrollArea");
["dragenter", "dragover"].forEach((ev) => {
zone.addEventListener(ev, (e) => {
e.preventDefault();
e.stopPropagation();
zone.classList.add("drop-active");
});
});
["dragleave", "drop"].forEach((ev) => {
zone.addEventListener(ev, (e) => {
e.preventDefault();
e.stopPropagation();
zone.classList.remove("drop-active");
});
});
zone.addEventListener("drop", (e) => {
const files = e.dataTransfer && e.dataTransfer.files;
if (files && files.length > 0) {
const file = files[0];
if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
loadPdfFromFile(file);
} else {
showToast("PDF 파일(.pdf)만 열 수 있습니다.");
}
}
});
}
function handlePdfFileSelect(event) {
const file = event.target.files && event.target.files[0];
if (file) loadPdfFromFile(file);
event.target.value = "";
}
function cancelAllPdfTasks() {
pdfRenderGen++;
Object.keys(pdfRenderTasks).forEach((k) => {
try { pdfRenderTasks[k].cancel(); } catch (e) {}
});
Object.keys(pdfTextTasks).forEach((k) => {
try { pdfTextTasks[k].cancel(); } catch (e) {}
});
pdfRenderTasks = {};
pdfTextTasks = {};
pdfRenderingPages.clear();
}
function buildPdfPageSlots() {
const container = document.getElementById("pdfPagesContainer");
container.innerHTML = "";
pdfPageSlots = new Array(pdfTotalPages + 1);
pdfRenderedScale = {};
const frag = document.createDocumentFragment();
for (let p = 1; p <= pdfTotalPages; p++) {
const baseSize = pdfPageSizes[p] || pdfDefaultPageSize;
const w = Math.floor(baseSize.width * pdfScale);
const h = Math.floor(baseSize.height * pdfScale);
const slot = document.createElement("div");
slot.className = "pdf-page-slot";
slot.dataset.page = String(p);
slot.style.width = w + "px";
slot.style.height = h + "px";
const ph = document.createElement("div");
ph.className = "pdf-page-placeholder";
ph.textContent = "p." + p;
const canvas = document.createElement("canvas");
const textLayer = document.createElement("div");
textLayer.className = "pdf-text-layer textLayer";
slot.appendChild(ph);
slot.appendChild(canvas);
slot.appendChild(textLayer);
pdfPageSlots[p] = slot;
frag.appendChild(slot);
}
container.appendChild(frag);
}
async function loadPdfFromFile(file) {
try { await ensurePdfJs(); } catch (e) {
showToast("PDF 뷰어를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.");
return;
}
try {
showToast("PDF 파일을 불러오는 중...");
cancelAllPdfTasks();
const arrayBuffer = await file.arrayBuffer();
const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
pdfDoc = await loadingTask.promise;
pdfCurrentFile = file;
pdfTotalPages = pdfDoc.numPages;
pdfPageSizes = {};
const firstPage = await pdfDoc.getPage(1);
const unscaled1 = firstPage.getViewport({ scale: 1.0 });
pdfDefaultPageSize = { width: unscaled1.width, height: unscaled1.height };
pdfPageSizes[1] = pdfDefaultPageSize;
const scrollArea = document.getElementById("pdfScrollArea");
const availWidth = Math.max(280, scrollArea.clientWidth - 44);
pdfScale = Math.max(0.5, Math.min(2.4, availWidth / pdfDefaultPageSize.width));
document.getElementById("pdfTotalPages").textContent = String(pdfTotalPages);
document.getElementById("pdfPageInput").max = String(pdfTotalPages);
document.getElementById("pdfZoomLabel").textContent = Math.round(pdfScale * 100) + "%";
document.getElementById("pdfEmptyState").classList.add("hidden");
document.getElementById("pdfPagesContainer").classList.remove("hidden");
buildPdfPageSlots();
const startPage = getCurrentSection() === "rc" ? getMappedPageForTestAndPart(appState.currentTest, "all") : 1;
const initialPage = (startPage <= pdfTotalPages) ? startPage : 1;
scrollToPdfPage(initialPage);
showToast("PDF 로드 완료! (총 " + pdfTotalPages + "페이지 · 스크롤 이동 지원)");
} catch (err) {
console.error(err);
showToast("PDF를 여는 중 오류가 발생했습니다.");
}
}
function getMappedPageForTestAndPart(testNum, partFilter) {
const base = TEST_START_PAGES[testNum] || 1;
const offset = PART_OFFSETS[partFilter] || 0;
return base + offset;
}
function findPageAtScrollTop(scrollTop, viewportHeight) {
if (!pdfTotalPages || pdfPageSlots.length <= 1) return 1;
const focusY = scrollTop + Math.min(140, viewportHeight * 0.25);
let lo = 1, hi = pdfTotalPages, best = 1;
while (lo <= hi) {
const mid = (lo + hi) >> 1;
const slot = pdfPageSlots[mid];
if (!slot) break;
const top = slot.offsetTop;
const bottom = top + slot.offsetHeight;
if (focusY < top) {
hi = mid - 1;
} else if (focusY > bottom) {
best = mid;
lo = mid + 1;
} else {
return mid;
}
}
return Math.max(1, Math.min(pdfTotalPages, best));
}
function initPdfScrollListener() {
const scrollArea = document.getElementById("pdfScrollArea");
scrollArea.addEventListener("scroll", () => {
if (!pdfDoc) return;
cancelHoverTranslate();
if (pdfScrollRaf) return;
pdfScrollRaf = requestAnimationFrame(() => {
pdfScrollRaf = null;
if (!pdfDoc) return;
const detected = findPageAtScrollTop(scrollArea.scrollTop, scrollArea.clientHeight);
if (detected !== pdfCurrentPage) {
pdfCurrentPage = detected;
const inp = document.getElementById("pdfPageInput");
if (inp && document.activeElement !== inp) {
inp.value = String(detected);
}
}
renderNearbyPages(pdfCurrentPage);
});
}, { passive: true });
}
function unloadPdfPage(pageNum) {
if (pdfRenderTasks[pageNum]) {
try { pdfRenderTasks[pageNum].cancel(); } catch (e) {}
delete pdfRenderTasks[pageNum];
}
if (pdfTextTasks[pageNum]) {
try { pdfTextTasks[pageNum].cancel(); } catch (e) {}
delete pdfTextTasks[pageNum];
}
pdfRenderingPages.delete(pageNum);
delete pdfRenderedScale[pageNum];
const slot = pdfPageSlots[pageNum];
if (!slot) return;
const canvas = slot.querySelector("canvas");
const textLayer = slot.querySelector(".pdf-text-layer");
const ph = slot.querySelector(".pdf-page-placeholder");
if (canvas) {
canvas.width = 0;
canvas.height = 0;
canvas.style.width = "";
canvas.style.height = "";
}
if (textLayer) textLayer.innerHTML = "";
if (ph) ph.style.display = "flex";
}
function renderNearbyPages(centerPage) {
if (!pdfDoc || !pdfTotalPages) return;
const gen = pdfRenderGen;
const offsets = [0, 1, -1, 2, -2];
offsets.forEach((off) => {
const p = centerPage + off;
if (p >= 1 && p <= pdfTotalPages) {
renderSinglePdfPage(p, gen);
}
});
const keepRadius = 6;
Object.keys(pdfRenderedScale).forEach((pStr) => {
const p = parseInt(pStr, 10);
if (Math.abs(p - centerPage) > keepRadius) {
unloadPdfPage(p);
}
});
}
async function renderSinglePdfPage(pageNum, gen) {
if (!pdfDoc || gen !== pdfRenderGen) return;
if (pdfRenderedScale[pageNum] === pdfScale) return;
if (pdfRenderingPages.has(pageNum)) return;
const slot = pdfPageSlots[pageNum];
if (!slot) return;
pdfRenderingPages.add(pageNum);
try {
const page = await pdfDoc.getPage(pageNum);
if (gen !== pdfRenderGen) return;
const unscaled = page.getViewport({ scale: 1.0 });
pdfPageSizes[pageNum] = { width: unscaled.width, height: unscaled.height };
const viewport = page.getViewport({ scale: pdfScale });
const dpr = window.devicePixelRatio || 1;
const w = Math.floor(viewport.width);
const h = Math.floor(viewport.height);
slot.style.width = w + "px";
slot.style.height = h + "px";
const canvas = slot.querySelector("canvas");
const textLayerDiv = slot.querySelector(".pdf-text-layer");
const ph = slot.querySelector(".pdf-page-placeholder");
const ctx = canvas.getContext("2d");
canvas.width = Math.floor(viewport.width * dpr);
canvas.height = Math.floor(viewport.height * dpr);
canvas.style.width = w + "px";
canvas.style.height = h + "px";
const renderContext = {
canvasContext: ctx,
viewport: viewport,
transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null
};
const renderTask = page.render(renderContext);
pdfRenderTasks[pageNum] = renderTask;
await renderTask.promise;
delete pdfRenderTasks[pageNum];
if (gen !== pdfRenderGen) return;
if (ph) ph.style.display = "none";
textLayerDiv.innerHTML = "";
textLayerDiv.style.setProperty("--scale-factor", viewport.scale);
textLayerDiv.style.width = w + "px";
textLayerDiv.style.height = h + "px";
const textContent = await page.getTextContent();
if (gen !== pdfRenderGen) return;
const textTask = pdfjsLib.renderTextLayer({
textContentSource: textContent,
container: textLayerDiv,
viewport: viewport,
textDivs: []
});
pdfTextTasks[pageNum] = textTask;
await textTask.promise;
delete pdfTextTasks[pageNum];
if (gen === pdfRenderGen) {
pdfRenderedScale[pageNum] = pdfScale;
}
} catch (err) {
if (err && err.name !== "RenderingCancelledException") {
console.error("PDF render error (p." + pageNum + "):", err);
}
} finally {
pdfRenderingPages.delete(pageNum);
}
}
function scrollToPdfPage(pageNum) {
if (!pdfDoc || !pdfTotalPages) return;
const safePage = Math.max(1, Math.min(pdfTotalPages, pageNum));
pdfCurrentPage = safePage;
document.getElementById("pdfPageInput").value = String(safePage);
cancelHoverTranslate();
hideDragTransPopup();
const scrollArea = document.getElementById("pdfScrollArea");
const slot = pdfPageSlots[safePage];
if (slot && scrollArea) {
scrollArea.scrollTop = Math.max(0, slot.offsetTop - 12);
}
renderNearbyPages(safePage);
}
function changePdfPage(delta) {
if (!pdfDoc) return;
const next = pdfCurrentPage + delta;
if (next >= 1 && next <= pdfTotalPages) {
scrollToPdfPage(next);
}
}
function jumpToInputPage() {
if (!pdfDoc) return;
const val = parseInt(document.getElementById("pdfPageInput").value, 10);
if (!isNaN(val)) {
scrollToPdfPage(val);
}
}
function jumpToPdfPage(pageNum) {
if (!pdfDoc) {
showToast("먼저 PDF 파일을 열어주세요.");
return;
}
if (pageNum >= 1 && pageNum <= pdfTotalPages) {
scrollToPdfPage(pageNum);
}
}
function applyPdfScale(newScale) {
if (!pdfDoc) return;
const scrollArea = document.getElementById("pdfScrollArea");
const curSlot = pdfPageSlots[pdfCurrentPage];
let relOffset = 0;
if (curSlot && curSlot.offsetHeight > 0) {
relOffset = Math.max(0, Math.min(1, (scrollArea.scrollTop - curSlot.offsetTop) / curSlot.offsetHeight));
}
pdfScale = newScale;
document.getElementById("pdfZoomLabel").textContent = Math.round(pdfScale * 100) + "%";
cancelAllPdfTasks();
pdfRenderedScale = {};
for (let p = 1; p <= pdfTotalPages; p++) {
const slot = pdfPageSlots[p];
if (!slot) continue;
const baseSize = pdfPageSizes[p] || pdfDefaultPageSize;
slot.style.width = Math.floor(baseSize.width * pdfScale) + "px";
slot.style.height = Math.floor(baseSize.height * pdfScale) + "px";
const canvas = slot.querySelector("canvas");
const textLayer = slot.querySelector(".pdf-text-layer");
const ph = slot.querySelector(".pdf-page-placeholder");
if (canvas) {
canvas.width = 0;
canvas.height = 0;
canvas.style.width = "";
canvas.style.height = "";
}
if (textLayer) textLayer.innerHTML = "";
if (ph) ph.style.display = "flex";
}
if (curSlot) {
scrollArea.scrollTop = Math.max(0, curSlot.offsetTop + relOffset * curSlot.offsetHeight);
}
renderNearbyPages(pdfCurrentPage);
}
function adjustZoom(delta) {
if (!pdfDoc) return;
const nextScale = Math.max(0.5, Math.min(3.0, +(pdfScale + delta).toFixed(2)));
applyPdfScale(nextScale);
}
async function fitPdfWidth() {
if (!pdfDoc) return;
const scrollArea = document.getElementById("pdfScrollArea");
const availWidth = Math.max(280, scrollArea.clientWidth - 44);
try {
let baseSize = pdfPageSizes[pdfCurrentPage];
if (!baseSize) {
const page = await pdfDoc.getPage(pdfCurrentPage);
const unscaled = page.getViewport({ scale: 1.0 });
baseSize = { width: unscaled.width, height: unscaled.height };
pdfPageSizes[pdfCurrentPage] = baseSize;
}
const nextScale = Math.max(0.5, Math.min(2.4, availWidth / baseSize.width));
applyPdfScale(nextScale);
} catch (e) {}
}
