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
    const H = [...new Set(arr.flatMap(o => Object.keys(o)))];
    const P = mapRows([H, ...arr.map(o => H.map(h => o[h] ?? ""))]);
    const day = meta.fetchedAt ? new Date(meta.fetchedAt).toLocaleDateString("ko-KR") : "";
    withLoading(() => {
      PROJ = P;
      SOURCE = `공공데이터포털 보조금24 실데이터 ${fmt(P.length)}건${day ? " (" + day + " 기준)" : ""}`;
      analyzeAll();
    });
    const b = document.querySelector("header .mock");
    if (b) { b.textContent = `실데이터 ${fmt(P.length)}건${day ? " · " + day : ""}`; b.style.background = "#b8f0c8"; b.style.color = "#0d4a22"; }
    const f = document.querySelector("footer");
    if (f) f.textContent = "사업 목록은 행정안전부 「대한민국 공공서비스(혜택) 정보」(공공데이터포털) 실데이터입니다. 이 데이터에는 예산·집행률이 없어 예산·일몰 관련 수치는 예산서 자료를 추가로 올려야 나옵니다. 판정은 문장 유사도 기반 참고자료이며 최종 판단은 담당자·심의위원회가 합니다.";
  } catch (e) {
    console.warn("실데이터를 읽지 못해 모의데이터를 씁니다:", e);
  }
})();
