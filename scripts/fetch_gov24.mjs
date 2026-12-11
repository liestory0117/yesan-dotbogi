// 행정안전부_대한민국 공공서비스(혜택) 정보(공공데이터포털 15113968)를 받아
// data/services.json(사업 목록)과 data/meta.json(기준 시각·건수)으로 저장합니다.
// 인증키는 GitHub 비밀값 DATA_GO_KR_KEY에서 읽고, 화면이나 로그에 찍지 않습니다.
import { writeFile, mkdir } from "node:fs/promises";

const KEY = (process.env.DATA_GO_KR_KEY || "").trim();
if (!KEY) { console.error("DATA_GO_KR_KEY 비밀값이 없습니다. 저장소 Settings → Secrets and variables → Actions에서 등록하세요."); process.exit(1); }

const BASE = "https://api.odcloud.kr/api/gov24/v3/serviceList";
const PER = 1000;
const MIN_ROWS = 100; // 이보다 적게 받으면 이상한 것으로 보고 기존 데이터를 덮어쓰지 않음
const KEEP = { "서비스ID": 40, "서비스명": 120, "소관기관명": 60, "소관기관유형": 30, "부서명": 60, "서비스분야": 40,
  "서비스목적요약": 400, "지원대상": 400, "선정기준": 300, "지원내용": 400, "지원유형": 40, "신청기한": 100, "상세조회URL": 300, "수정일시": 30 };
const cut = (s, n) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n) + "…" : s; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getPage(page, key) {
  const url = `${BASE}?page=${page}&perPage=${PER}&returnType=JSON&serviceKey=${key}`;
  for (let t = 1; t <= 3; t++) {
    let r, text;
    try { r = await fetch(url, { headers: { Accept: "application/json" } }); text = await r.text(); }
    catch (e) { console.warn(`${page}쪽 ${t}번째 시도: 연결 실패(${e.message})`); await sleep(3000 * t); continue; }
    if (r.ok) {
      try { return JSON.parse(text); }
      catch { throw new Error(`${page}쪽 응답이 JSON이 아닙니다: ${text.slice(0, 200)}`); }
    }
    if (r.status === 401 || r.status === 403) { const e = new Error(`인증 실패 HTTP ${r.status}: ${text.slice(0, 200)}`); e.auth = true; throw e; }
    console.warn(`${page}쪽 ${t}번째 시도: HTTP ${r.status} ${text.slice(0, 120)}`);
    await sleep(3000 * t);
  }
  throw new Error(`${page}쪽을 받지 못했습니다`);
}

// 공공데이터포털은 Decoding 키를 주소용으로 바꿔 보내야 합니다. 실패하면 Encoding 키로 보고 그대로 다시 보냅니다.
let key = encodeURIComponent(KEY), first;
try { first = await getPage(1, key); }
catch (e) {
  if (!e.auth) throw e;
  console.warn("Decoding 키 방식이 거절되어 Encoding 키 방식으로 다시 시도합니다.");
  key = KEY;
  try { first = await getPage(1, key); }
  catch (e2) { console.error(e2.message + "\n→ 활용신청 승인 여부와 비밀값에 넣은 키를 확인하세요."); process.exit(1); }
}

const total = Number(first.totalCount ?? first.matchCount ?? 0);
const rows = [...(first.data || [])];
const pages = Math.ceil(total / PER);
console.log(`전체 ${total}건, ${pages}쪽`);
for (let p = 2; p <= pages; p++) {
  const j = await getPage(p, key);
  if (!j.data?.length) break;
  rows.push(...j.data);
  console.log(`${p}/${pages}쪽 받음 (누적 ${rows.length}건)`);
  await sleep(300);
}

if (rows.length < MIN_ROWS) { console.error(`받은 건수가 ${rows.length}건으로 너무 적어 저장하지 않습니다.`); process.exit(1); }

const seen = new Set();
const out = [];
for (const r of rows) {
  const id = r["서비스ID"] || r["서비스명"] + "|" + r["소관기관명"];
  if (seen.has(id)) continue; seen.add(id);
  const o = {}; for (const [k, n] of Object.entries(KEEP)) if (r[k] != null && r[k] !== "") o[k] = cut(r[k], n);
  out.push(o);
}
const byType = {}; for (const o of out) byType[o["소관기관유형"] || "미상"] = (byType[o["소관기관유형"] || "미상"] || 0) + 1;

await mkdir("data", { recursive: true });
await writeFile("data/services.json", JSON.stringify(out));
await writeFile("data/meta.json", JSON.stringify({ source: "행정안전부_대한민국 공공서비스(혜택) 정보(공공데이터포털 15113968)", fetchedAt: new Date().toISOString(), total, count: out.length, byType }, null, 2));
console.log(`저장 완료: ${out.length}건`, byType);
