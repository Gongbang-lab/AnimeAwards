const crypto = require("node:crypto");
const { initializeApp } = require("firebase-admin/app");
const { getDatabase, ServerValue } = require("firebase-admin/database");
const { HttpsError, onCall } = require("firebase-functions/v2/https");
const voteOptions = require("./vote-options.json");

initializeApp({
  databaseURL: "https://animeaward-2c0b9-default-rtdb.asia-southeast1.firebasedatabase.app"
});
const database = getDatabase();

function firebaseKey(value) {
  const text = String(value ?? "");
  if (/[.#$/\[\]\u0000-\u001f\u007f]/.test(text)) {
    return `b64_${Buffer.from(text, "utf8").toString("base64url")}`;
  }
  return text;
}

function getCandidateId(item) {
  if (!item || typeof item !== "object") return "";
  const value = item.title || item.name || (item.name1 && item.name2 ? `${item.name1}_${item.name2}` : "");
  return typeof value === "string" ? value : "";
}

// Combination votes have their own counters and voter keys. Candidate eligibility
// is the union of trusted single-quarter catalogs, never client-provided data.
function getAllowedCandidates(seasonKey, awardName) {
  const match = /^(\d{4})_([1-4]분기(?:,[1-4]분기){1,2})$/.exec(seasonKey);
  if (!match) {
    const season = Object.hasOwn(voteOptions.seasons, seasonKey) ? voteOptions.seasons[seasonKey] : null;
    return season && Object.hasOwn(season.awards, awardName) ? season.awards[awardName] : null;
  }
  const quarters = match[2].split(",");
  if (new Set(quarters).size !== quarters.length || [...quarters].sort().join(",") !== match[2]) return null;
  const candidates = [];
  for (const quarter of quarters) {
    const season = voteOptions.seasons[`${match[1]}_${quarter}`];
    if (!season) return null;
    if (Object.hasOwn(season.awards, awardName)) candidates.push(...season.awards[awardName]);
  }
  return candidates.length ? [...new Set(candidates)] : null;
}

async function handleSubmitVote(request) {
  const uid = request.auth && request.auth.uid;
  if (!uid) throw new HttpsError("unauthenticated", "익명 사용자 인증이 필요합니다.");

  const { seasonKey, awardName, candidateIds } = request.data || {};
  const requestedStage = request.data?.stage;
  if (requestedStage !== undefined && !["stage1", "stage2"].includes(requestedStage)) {
    throw new HttpsError("invalid-argument", "투표 단계 값이 올바르지 않습니다.");
  }
  const stage = requestedStage || "stage2";
  if (typeof seasonKey !== "string" || typeof awardName !== "string" || !Array.isArray(candidateIds)) {
    throw new HttpsError("invalid-argument", "투표 정보 형식이 올바르지 않습니다.");
  }

  const allowedCandidates = getAllowedCandidates(seasonKey, awardName);
  if (!Array.isArray(allowedCandidates)) {
    throw new HttpsError("invalid-argument", "선택한 시즌 또는 시상 부문이 유효하지 않습니다.");
  }

  const maxCandidates = stage === "stage1" ? 2000 : 3;
  if (candidateIds.length < 1 || candidateIds.length > maxCandidates || candidateIds.some(id => typeof id !== "string" || !id.trim())) {
    throw new HttpsError("invalid-argument", "후보 수 또는 후보 ID가 올바르지 않습니다.");
  }

  const candidateKeys = candidateIds.map(firebaseKey);
  if (new Set(candidateKeys).size !== candidateKeys.length || candidateKeys.some(id =>
    ["_participants", "_voters", "__proto__", "constructor", "prototype"].includes(id) || !allowedCandidates.includes(id)
  )) {
    throw new HttpsError("invalid-argument", "해당 시즌·부문에 등록된 후보가 아닙니다.");
  }

  const voterKey = crypto.createHash("sha256")
    .update(`${seasonKey}\n${awardName}\n${stage}\n${uid}`)
    .digest("hex");
  const categoryPath = `${seasonKey}/${firebaseKey(awardName)}`;
  // 공개 집계(후보별 득표수, _participants)와 투표자 영수증을 분리한다.
  // votes/categories/** 는 누구나 읽을 수 있으므로 영수증은 읽기 규칙이 없는 votes/receipts/** 에 둔다.
  const countsRef = database.ref(`votes/categories/${categoryPath}/stages/${stage}`);
  const receiptRef = database.ref(`votes/receipts/${categoryPath}/${stage}/${voterKey}`);

  // 배포 이전에 공개 집계 노드 안(_voters)에 저장된 영수증도 인정한다. 성공 시 그 자리에서 지워 점진 이전한다.
  const legacySnap = await countsRef.child(`_voters/${voterKey}`).get();
  const legacyReceipt = legacySnap.exists() ? legacySnap.val() : null;

  let outcome = "new";
  let priorReceipt = null;
  const claim = await receiptRef.transaction(current => {
    priorReceipt = current ?? null;
    const previous = current ?? legacyReceipt;
    if (!previous) {
      outcome = "new";
      return stage === "stage1" ? candidateKeys : true;
    }
    // 2차는 1회만, 1차는 같은 선택의 재전송이면 중복 처리한다.
    if (stage !== "stage1" || !Array.isArray(previous) ||
        (previous.length === candidateKeys.length && previous.every(id => candidateKeys.includes(id)))) {
      outcome = "already";
      return;
    }
    outcome = "update";
    return candidateKeys;
  }, undefined, false);

  if (!claim.committed || outcome === "already") return { accepted: false, alreadyVoted: true };

  // 영수증을 선점한 뒤 집계만 원자적으로 증감한다. 집계 노드에는 이제 작은 숫자들만 있다.
  const updates = {};
  if (outcome === "new") {
    for (const id of candidateKeys) updates[id] = ServerValue.increment(1);
    updates._participants = ServerValue.increment(1);
  } else {
    const previous = priorReceipt ?? legacyReceipt;
    for (const id of previous) if (!candidateKeys.includes(id)) updates[id] = ServerValue.increment(-1);
    for (const id of candidateKeys) if (!previous.includes(id)) updates[id] = ServerValue.increment(1);
  }
  if (legacyReceipt !== null) updates[`_voters/${voterKey}`] = null;

  try {
    await countsRef.update(updates);
  } catch (error) {
    // 집계에 실패했으면 영수증을 되돌려 사용자가 다시 투표할 수 있게 한다.
    await receiptRef.set(priorReceipt).catch(rollbackError => console.error("receipt rollback failed", rollbackError));
    throw new HttpsError("internal", "투표 집계에 실패했습니다. 잠시 후 다시 시도해주세요.");
  }

  return { accepted: true, alreadyVoted: false, updated: outcome === "update" };
}

// Both nomination phases share validation but use distinct counters and voter locks.
exports.submitVote = onCall({ region: "asia-southeast1", maxInstances: 20 }, handleSubmitVote);
exports.submitAwardStageVote = onCall({ region: "asia-southeast1", maxInstances: 20 }, handleSubmitVote);
