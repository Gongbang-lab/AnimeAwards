// firebase_service.js

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getDatabase, ref, onValue } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
import { getAuth, onAuthStateChanged, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-functions.js";

// [주의] 본인의 파이어베이스 설정값으로 변경하세요
const firebaseConfig = {
  apiKey: "AIzaSyDOlykUCpXEaIxXTeAyNFn0543kTpz5h1U",
  authDomain: "animeaward-2c0b9.firebaseapp.com",
  projectId: "animeaward-2c0b9",
  storageBucket: "animeaward-2c0b9.firebasestorage.app",
  messagingSenderId: "163140332642",
  appId: "1:163140332642:web:9943146886109fbf71353b",
  measurementId: "G-YCVLEXHVBE",
  databaseURL: "https://animeaward-2c0b9-default-rtdb.asia-southeast1.firebasedatabase.app"
};

// 1. Firebase 초기화 및 전역 변수 등록
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);
const functions = getFunctions(app, "asia-southeast1");
const submitVoteCallable = httpsCallable(functions, "submitAwardStageVote");
const pendingNominationVotes = new Map();

window.fbDB = db;
window.fbRef = ref;
window.fbOnValue = onValue;

// 사용자 화면에 로그인 절차를 노출하지 않고 익명 UID를 확보한다.
const anonymousUserReady = new Promise((resolve, reject) => {
  let unsubscribe = () => {};
  unsubscribe = onAuthStateChanged(auth, user => {
    unsubscribe();
    if (user) {
      resolve(user);
      return;
    }
    signInAnonymously(auth).then(result => resolve(result.user), reject);
  }, error => {
    unsubscribe();
    reject(error);
  });
});
anonymousUserReady.catch(err => console.error("익명 인증 실패:", err));

// 2. 데이터 식별 및 정제 유틸 함수
window.sanitizeKey = function(key) {
  return window.getVoteCandidateKey(key);
};

// 데이터에 Firebase에서 금지하는 문자가 있을 때만 충돌 가능성이 낮은 안전 키로 변환한다.
window.getVoteCandidateKey = function(value) {
  const text = String(value ?? "");
  if (!/[.#$/\[\]\u0000-\u001f\u007f]/.test(text)) return text;
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return `b64_${btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")}`;
};

window.getWinnerIdentifier = function(awardData) {
  if (!awardData || typeof awardData !== "object") return "";
  return awardData.voteId || awardData.title || awardData.name || awardData.director || awardData.studio || awardData.composer ||
    (awardData.name1 && awardData.name2 ? `${awardData.name1}_${awardData.name2}` :
      (awardData.char1?.name && awardData.char2?.name ? `${awardData.char1.name}_${awardData.char2.name}` : "unknown"));
};

// ✅ [신규] 시즌(연도+분기) 키 생성 — 모든 Firebase 경로에서 이걸 통해서만 시즌을 조합
window.getSeasonPathKey = function() {
  return window.SeasonFilter.getSeasonKey();
};

// ✅ [신규] 특정 상(awardName)의 투표 카테고리 경로를 만드는 공통 함수
// 각 nominate.js의 listenToVoteRates()에서 이 함수로 경로를 통일해서 씀
window.getVotesCategoryPath = function(awardName, stage = "stage2") {
  const voteStage = stage === "stage1" ? "stage1" : "stage2";
  return `votes/categories/${window.getSeasonPathKey()}/${window.getVoteCandidateKey(awardName)}/stages/${voteStage}`;
};

async function submitAwardStageToDB(awardName, stage, candidateIds) {
  try {
    if (typeof awardName !== "string" || !awardName.trim()) return { ok: false, reason: "invalid-award" };
    const seasonKey = window.getSeasonPathKey();
    const normalizedStage = stage === "stage1" ? "stage1" : "stage2";
    const uniqueCandidateIds = [...new Set((Array.isArray(candidateIds) ? candidateIds : [])
      .map(value => String(value ?? "").trim()).filter(Boolean))];
    if (!uniqueCandidateIds.length || uniqueCandidateIds.some(id => id === "unknown")) {
      return { ok: false, reason: "invalid-candidate" };
    }

    await anonymousUserReady;
    const response = await submitVoteCallable({ seasonKey, awardName, stage: normalizedStage, candidateIds: uniqueCandidateIds });
    if (response.data?.alreadyVoted) {
      console.info(`[Firebase] 이 익명 계정은 ${awardName} ${normalizedStage} 투표를 이미 제출했습니다.`);
      return { ok: true, alreadyVoted: true };
    }
    return { ok: true, alreadyVoted: false, updated: Boolean(response.data?.updated) };
  } catch (error) {
    console.error(`Firebase ${stage} 투표 제출 실패:`, error);
    if (window.SeasonFilter.getSelectedSeason().quarter.includes(",")) {
      let notice = document.getElementById("season-vote-error");
      if (!notice) {
        notice = document.createElement("div");
        notice.id = "season-vote-error";
        notice.setAttribute("role", "alert");
        Object.assign(notice.style, {
          position: "fixed", bottom: "20px", left: "50%", transform: "translateX(-50%)",
          width: "min(90vw, 560px)", padding: "14px 18px", background: "#282018",
          color: "#fff", border: "1px solid #d4af37", borderRadius: "10px", zIndex: "100000"
        });
        document.body.appendChild(notice);
      }
      notice.textContent = "투표가 Firebase 집계에 반영되지 않았습니다. 연결 상태와 서버 함수 배포 상태를 확인해주세요.";
      clearTimeout(window.seasonVoteErrorTimer);
      window.seasonVoteErrorTimer = setTimeout(() => notice.remove(), 12000);
    }
    return { ok: false, error };
  }
}

// Step 1의 후보 묶음을 제출한다. 같은 익명 UID의 재전송은 서버에서 중복 처리한다.
window.submitNominationStageToDB = function(awardName, candidates) {
  const items = Array.isArray(candidates) ? candidates : [];
  if (items.some(item => item?.isPersonal || item?.personalMemeId)) {
    return Promise.resolve({ ok: false, reason: "personal-meme-excluded" });
  }
  const candidateIds = items.map(item => typeof item === "string" ? item : window.getWinnerIdentifier(item));
  const task = submitAwardStageToDB(awardName, "stage1", candidateIds);
  pendingNominationVotes.set(`${window.getSeasonPathKey()}\n${awardName}`, task);
  return task;
};

// 3. 결과 저장소의 최종 수상자/순위 후보를 Step 2 투표로 제출한다.
window.submitSingleAwardToDB = async function(awardName) {
  try {
    const pendingStage1 = pendingNominationVotes.get(`${window.getSeasonPathKey()}\n${awardName}`);
    if (pendingStage1) await pendingStage1;
    const savedData = window.ResultStorage ? window.ResultStorage.getResults() : null;
    if (!savedData) return { ok: false, reason: "missing-results" };

    let winnerData = savedData[awardName];
    if (!winnerData && ["대상", "최우수상", "우수상"].includes(awardName)) {
      winnerData = (savedData.TOP3_Awards || savedData["올해의 애니메이션"] || []).find(item => item.rank === awardName);
    }
    if (!winnerData) return { ok: false, reason: "missing-winner" };

    const winners = Array.isArray(winnerData) ? winnerData : [winnerData];
    if (winners.some(winner => winner?.isPersonal || winner?.personalMemeId)) {
      return { ok: false, reason: "personal-meme-excluded" };
    }
    return submitAwardStageToDB(awardName, "stage2", winners.map(window.getWinnerIdentifier));
  } catch (error) {
    console.error("Firebase 최종 투표 제출 준비 실패:", error);
    return { ok: false, error };
  }
};
