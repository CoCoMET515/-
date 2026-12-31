/* 번역 공통 모듈: PDF 화면, 받아쓰기, 단어장이 함께 씁니다.
   Gemini 키가 있으면 문맥을 보고 번역하고, 없거나 실패하면 구글 번역 → MyMemory 순서로 시도합니다. */
const EngTranslate = (() => {
  const read = (key) => { try { return (localStorage.getItem(key) || "").trim(); } catch (e) { return ""; } };
  const hasAi = () => !!read("vocab_gemini_api_key");
  let workingModel = "";

  async function request(url, options, ms) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      const res = await fetch(url, Object.assign({ signal: controller.signal }, options));
      return { status: res.status, data: res.ok ? await res.json() : null };
    } catch (e) {
      return { status: 0, data: null };
    } finally {
      clearTimeout(timer);
    }
  }

  async function google(text, sl, tl, parts, ms) {
    const url = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=" + sl + "&tl=" + tl +
      parts.map((p) => "&dt=" + p).join("") + "&q=" + encodeURIComponent(text);
    const { data } = await request(url, {}, ms || 3500);
    return Array.isArray(data) ? data : null;
  }
  const mainText = (data) => (data && Array.isArray(data[0]) ? data[0].map((p) => (p && p[0]) || "").join("").trim() : "");

  async function myMemory(text, sl, tl) {
    const { data } = await request("https://api.mymemory.translated.net/get?q=" + encodeURIComponent(text) + "&langpair=" + sl + "|" + tl, {}, 3500);
    return ((data && data.responseData && data.responseData.translatedText) || "").trim();
  }

  async function ai(text, sl, tl, ctx) {
    const apiKey = read("vocab_gemini_api_key");
    const q = (text || "").trim();
    if (!apiKey || !q) return "";
    const lang = (c) => (c === "ko" ? "Korean" : "English");
    let prompt = "Translate the " + lang(sl) + " text below into natural " + lang(tl) + ", the way Google Translate does.\n" +
      "Output ONLY the translation, with no quotes, notes or explanations.\n";
    if (q.split(/\s+/).length <= 4 && q.length <= 40) {
      prompt += "The text is a single word or short phrase (it may be a phrasal verb or idiom). Give its most common meaning(s) as concise dictionary-style entries, at most 3 separated by \", \", most common first. Do not translate phrasal verbs word by word.\n";
    }
    if (ctx && ctx !== q) prompt += "It appears in this sentence, so put the meaning that fits it first: \"" + ctx + "\"\n";
    prompt += "\nText: " + q;
    const stored = read("vocab_gemini_model");
    const models = [workingModel, stored !== "auto" ? stored : "", "gemini-flash-lite-latest", "gemini-flash-latest"]
      .filter((m, i, a) => m && a.indexOf(m) === i);
    for (const model of models) {
      const { status, data } = await request(
        "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(apiKey),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0 } })
        }, 9000);
      if (status === 404) continue;
      const part = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
      const out = part && part[0] && part[0].text ? part[0].text.trim().replace(/^["'“”]+|["'“”]+$/g, "") : "";
      if (out) workingModel = model;
      return out;
    }
    return "";
  }

  /* 영어 → 한국어 (문장·표현) */
  async function korean(text, ctx) {
    const q = (text || "").trim();
    if (!q) return "";
    return (await ai(q, "en", "ko", ctx)) || mainText(await google(q, "en", "ko", ["t"])) || (await myMemory(q, "en", "ko"));
  }

  /* 단어 뜻: 대표 뜻 + 사전 뜻을 최대 3개 */
  async function word(text) {
    const data = await google(text, "en", "ko", ["t", "bd"]);
    const main = mainText(data);
    const group = data && Array.isArray(data[1]) && data[1][0];
    const terms = group && Array.isArray(group[1]) ? group[1].slice(0, 3).map((s) => String(s).trim()).filter(Boolean) : [];
    if (!terms.length) return main;
    return main && !terms.includes(main) ? main + ", " + terms.slice(0, 2).join(", ") : terms.join(", ");
  }

  /* 번역 + 품사별 뜻 목록(글) */
  async function detailed(text, sl, tl) {
    const q = (text || "").trim();
    if (!q) return { main: "", extra: "" };
    const data = await google(q, sl, tl, ["t", "bd"]);
    const main = mainText(data);
    if (!main) return { main: await myMemory(q, sl, tl), extra: "" };
    const extra = (Array.isArray(data[1]) ? data[1] : [])
      .filter((g) => Array.isArray(g) && g[0] && Array.isArray(g[1]) && g[1].length)
      .map((g) => "[" + g[0] + "] " + g[1].slice(0, 6).join(", ")).join("\n");
    return { main, extra };
  }

  /* 빠른 번역기용: 번역, 철자 제안, 사전 */
  async function rich(text, sl, tl) {
    const q = (text || "").trim();
    if (!q) return null;
    const data = await google(q, sl, tl, ["t", "bd", "qca"], 4000);
    if (!data) return null;
    const dictGroups = [];
    (Array.isArray(data[1]) ? data[1] : []).forEach((g) => {
      if (!Array.isArray(g) || !g[0]) return;
      const entries = Array.isArray(g[2])
        ? g[2].filter((e) => Array.isArray(e) && e[0]).map((e) => ({ term: String(e[0]), rev: Array.isArray(e[1]) ? e[1].join(", ") : "" }))
        : (Array.isArray(g[1]) ? g[1] : []).filter(Boolean).map((t) => ({ term: String(t), rev: "" }));
      if (entries.length) dictGroups.push({ pos: String(g[0]), entries });
    });
    const spell = Array.isArray(data[7]) && typeof data[7][1] === "string" ? data[7][1].trim() : "";
    return { main: mainText(data), detectedLang: typeof data[2] === "string" ? data[2] : sl, spellSuggestion: spell, dictGroups };
  }

  /* 선택한 글자 앞뒤 문맥 */
  function context(sel, text) {
    try {
      const base = ((sel.anchorNode && sel.anchorNode.parentElement && sel.anchorNode.parentElement.textContent) || "").replace(/\s+/g, " ");
      const at = base.indexOf(text);
      if (at < 0 || base.length <= text.length + 8) return "";
      return base.slice(Math.max(0, at - 160), at + text.length + 160).trim();
    } catch (e) { return ""; }
  }

  return { hasAi, ai, korean, word, detailed, rich, context };
})();
