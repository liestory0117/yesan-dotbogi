// 실데이터 연결: data/services.json(GitHub Actions가 매일 공공데이터포털에서 받아 둔 파일)이 있으면
// 모의데이터 대신 그 데이터로 화면 전체를 다시 분석합니다. 파일이 없거나 PC에서 index.html을 바로 열면 모의데이터를 그대로 씁니다.
(async () => {
  try {
    const r = await fetch("data/services.json", { cache: "no-cache" });
    if (!r.ok) return;
    const arr = await r.json();
    if (!Array.isArray(arr) || arr.length < 2) return;
    let meta = {};
    try { const m = await fetch("data/meta.json", { cache: "no-cache" }); if (m.ok) meta = await m.json(); } catch {}

    // 시도 전체 이름 → 짧은 이름(경기도 → 경기). 새로 생긴 시도(예: 전남광주통합특별시)도 자동 처리
    const FULL2SHORT = Object.fromEntries(Object.entries(SIDO_FULL).map(([k, v]) => [v, k]));
    const shortOf = full => FULL2SHORT[full] || full.replace(/(특별자치도|특별자치시|통합특별시|특별시|광역시|도)$/, "");
    // 시도 이름은 실데이터의 「광역시도」 기관명에서 가져옴. 긴 이름부터 맞춰 봄(전남광주통합특별시 > 전남)
    const fulls = [...new Set([...Object.values(SIDO_FULL), ...arr.filter(o => o["소관기관유형"] === "광역시도").map(o => (o["소관기관명"] || "").trim())])].filter(Boolean);
    const keys = [...fulls.map(f => [f, f]), ...fulls.map(f => [shortOf(f), f])].sort((a, b) => b[0].length - a[0].length);
    const sidoHit = org => keys.find(([k]) => org.startsWith(k)) || ["", ""];
    const sidoIn = org => sidoHit(org)[1];
    const T = s => String(s || "").slice(0, 160); // 긴 설명은 앞부분만 비교(속도·정확도)

    const P = arr.filter(o => o["서비스명"]).map(o => {
      const kind = o["소관기관유형"] || "", name0 = (o["소관기관명"] || "").trim();
      let type, org = name0, sido = "", sigungu = "";
      if (kind === "중앙행정기관") type = "국가";
      else if (kind === "공공기관") type = "공공기관";
      else if (kind === "광역시도" || kind === "교육청") { type = "광역"; const f = sidoIn(name0); sido = f ? shortOf(f) : ""; }
      else if (kind === "시군구") { type = "기초"; const [k, f] = sidoHit(name0); sido = f ? shortOf(f) : ""; sigungu = f ? name0.slice(k.length).trim() : name0; org = sido ? `${sido} ${sigungu}` : name0; }
      else { // 지방출자·출연기관, 지방공기업: 이름에 시도가 보이면 그 시도의 광역 기관으로, 아니면 지역 미상 기관으로
        const f = sidoIn(name0.replace(/^\(?재\)?|^재단법인/, ""));
        if (f) { type = "광역"; sido = shortOf(f); } else type = "기초";
      }
      return { type, org, sido, sigungu, name: o["서비스명"], field: o["서비스분야"] || "기타", purpose: T(o["서비스목적요약"]), target: T(o["지원대상"]), content: T(o["지원내용"]),
        budget: 0, start: "", end: "", exec: [], perf: [], ext: 0, url: o["상세조회URL"] || "" };
    });

    // 실데이터 기준으로 시도·시군구 목록을 다시 만듦(필터·시도별 시행률 표에 사용)
    const reg = {};
    for (const p of P) if (p.sido) { reg[p.sido] ||= new Set(); if (p.sigungu) reg[p.sido].add(p.sigungu); }
    for (const k of Object.keys(REGIONS)) delete REGIONS[k];
    for (const k of Object.keys(reg).sort()) REGIONS[k] = [...reg[k]].sort();
    for (const k of Object.keys(reg)) if (!SIDO_FULL[k]) SIDO_FULL[k] = k;
    SIDOS.length = 0; SIDOS.push(...Object.keys(REGIONS));
    const gi = new Set(P.filter(p => p.type === "기초" && p.sido).map(p => p.org)).size;

    const day = meta.fetchedAt ? new Date(meta.fetchedAt).toLocaleDateString("ko-KR") : "";
    withLoading(() => {
      PROJ = P;
      SOURCE = `공공데이터포털 보조금24 실데이터 ${fmt(P.length)}건${day ? " (" + day + " 기준)" : ""}`;
      analyzeAll();
      document.querySelectorAll("#t-dash .note").forEach(n => n.textContent = n.textContent.replace("226곳", gi + "곳"));
    });
    const b = document.querySelector("header .mock");
    if (b) { b.textContent = `실데이터 ${fmt(P.length)}건${day ? " · " + day : ""}`; b.style.background = "#b8f0c8"; b.style.color = "#0d4a22"; }
    const f = document.querySelector("footer");
    if (f) f.textContent = "사업 목록은 행정안전부 「대한민국 공공서비스(혜택) 정보」(공공데이터포털) 실데이터입니다. 이 데이터에는 예산·집행률이 없어 예산·일몰 관련 수치는 예산서 자료를 추가로 올려야 나옵니다. 판정은 문장 유사도 기반 참고자료이며 최종 판단은 담당자·심의위원회가 합니다.";
  } catch (e) {
    console.warn("실데이터를 읽지 못해 모의데이터를 씁니다:", e);
  }
})();
