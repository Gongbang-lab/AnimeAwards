// 1. 초기 상태 설정
const nominateState = {
    step: 1,
    selectedItems: [],
    selectedWinner: null,
    awardName: "베스트 각색상"
};

const QUARTER_MAP = {
    "Q1": "1분기", "Q2": "2분기", "Q3": "3분기", "Q4": "4분기",
    "Anomaly": "변칙 편성", "Web": "웹", "Cinema": "극장판"
};

const DAY_LABELS = {
    "Mondays": "월요일", "Tuesdays": "화요일", "Wednesdays": "수요일", "Thursdays": "목요일",
    "Fridays": "금요일", "Saturdays": "토요일", "Sundays": "일요일",
    "Anomaly": "변칙 편성", "Web": "웹", "Cinema": "극장판"
};

const DAY_KEYS = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays", "Anomaly", "Web", "Cinema"];

const sourceData = (typeof AnimeAdaptorData !== 'undefined')
    ? SeasonFilter.filterAnimeList(AnimeAdaptorData)
    : [];

// 각색상 후보는 전체 작품이 아니라 adaptor 데이터에 추출된 작품만 사용한다.
const SeasonFilteredList = sourceData;

const AnimeByQuarter = SeasonFilteredList.reduce((acc, anime) => {
    const q = anime.quarter || "기타";
    if (!acc[q]) acc[q] = [];
    acc[q].push(anime);
    return acc;
}, {});

AwardPage.onReady(() => {
    const params = new URLSearchParams(window.location.search);
    nominateState.theme = params.get("theme");
    const urlAwardName = params.get("awardName");
    if (urlAwardName) nominateState.awardName = urlAwardName;

    // ✅ 수정: 표시용 이름은 toDisplayAwardName()으로 변환 (저장용 원본은 nominateState.awardName 그대로 유지)
    const modalAwardNameEl = document.getElementById("modal-award-name");
    if (modalAwardNameEl) modalAwardNameEl.textContent = SeasonFilter.toDisplayAwardName(nominateState.awardName);

    const stepTitleEl = document.getElementById("step-title");
    if (stepTitleEl) stepTitleEl.textContent = `${SeasonFilter.toDisplayAwardName(nominateState.awardName)} 부문`;

    document.getElementById("step1-next-btn").onclick = goStep2;
    document.getElementById("step2-back-btn").onclick = goStep1;
    document.getElementById("step2-award-btn").onclick = openAwardPopup;
    document.getElementById("nav-home-btn").onclick = () => location.href = AwardPage.homeUrl();
    document.getElementById("go-main-btn").onclick = () => location.href = AwardPage.homeUrl();

    renderStep1();
    NominateCommon.waitForFirebaseAndListen(() => nominateState.awardName);
});

// ──────────────────────────────────────────────────────────
// 2. Step 1: 렌더링
// ──────────────────────────────────────────────────────────
function renderStep1(filterText = "") {
    const leftArea = document.getElementById("left-area");
    if (!leftArea) return;
    leftArea.innerHTML = "";

    const isSearching = filterText.length > 0;
    const selectedQuarter = SeasonFilter.getSelectedSeason().quarter;
    const showQuarterAccordion = SeasonFilter.showQuarterAccordion();

    Object.keys(AnimeByQuarter).sort().forEach(qKey => {
        const animeList = AnimeByQuarter[qKey];
        const filteredList = animeList.filter(a => a.title.toLowerCase().includes(filterText.toLowerCase()));
        if (filteredList.length === 0 && isSearching) return;

        const targetList = isSearching ? filteredList : animeList;

        let qSection = null;
        let qContent = leftArea;
        if (showQuarterAccordion) {
            qSection = document.createElement("div");
            qSection.className = "quarter-section";
            const qBtn = document.createElement("button");
            qBtn.className = `quarter-btn ${isSearching ? 'active' : ''}`;
            qBtn.innerHTML = `<span>${QUARTER_MAP[qKey] || qKey}</span> <span>▼</span>`;
            qContent = document.createElement("div");
            qContent.className = "quarter-content";
            qContent.style.display = isSearching ? "block" : "none";
            qBtn.onclick = () => {
                const isVisible = qContent.style.display === "block";
                qContent.style.display = isVisible ? "none" : "block";
                qBtn.classList.toggle("active", !isVisible);
            };
            qSection.append(qBtn, qContent);
        }

        DAY_KEYS.forEach(dKey => {
            const dayAnimes = targetList.filter(a => a.day === dKey);
            if (dayAnimes.length === 0) return;

            const dayDiv = document.createElement("div");

            const dBtn = document.createElement("button");
            dBtn.className = `day-btn ${isSearching ? 'active' : ''}`;
            dBtn.innerHTML = `${DAY_LABELS[dKey] || dKey} <span>▼</span>`;

            const dContent = document.createElement("div");
            dContent.className = "day-content";
            dContent.style.display = isSearching ? "grid" : "none";

            dBtn.onclick = () => {
                const isGrid = dContent.style.display === "grid";
                dContent.style.display = isGrid ? "none" : "grid";
                dBtn.classList.toggle("active", !isGrid);
            };

            dayAnimes.forEach(anime => {
                dContent.appendChild(createCard(anime));
            });

            dayDiv.appendChild(dBtn);
            dayDiv.appendChild(dContent);
            qContent.appendChild(dayDiv);
        });

        NominateCommon.setupDayButtons(qContent, qKey, { searching: isSearching });
        if (showQuarterAccordion) leftArea.appendChild(qSection);
    });

    NominateCommon.applyVoteBadges(nominateState.step === 2 ? "stage2" : "stage1");
}

function createCard(anime) {
    const card = document.createElement("div");
    card.dataset.selectionId = String(anime.id);
    const isSelected = nominateState.step === 1
        ? nominateState.selectedItems.some(a => a.id === anime.id)
        : (nominateState.selectedWinner && nominateState.selectedWinner.id === anime.id);

    card.className = `card ${isSelected ? 'selected' : ''}`;

    // ⚠️ data-category는 Firebase/ResultStorage 매칭 키라서 원본 그대로 유지 (표시명으로 바꾸면 안 됨)
    card.setAttribute('data-category', nominateState.awardName);
    card.setAttribute('data-anime-id', anime.title);

    card.innerHTML = `
        <div class="card-selection-rate" style="display:none;">0/0</div>
        <div class="card-badge">${QUARTER_MAP[anime.quarter] || anime.quarter}</div>
        <img src="../${anime.thumbnail}" onerror="this.onerror=null;this.src='../image/no-image.svg'">
        <div class="card-info">
            <div class="card-title">${anime.title}</div>
            <div class="card-studio">${anime.studio || ''}</div>
        </div>
    `;

    card.onclick = () => handleCardClick(anime, card);
    return card;
}

function handleCardClick(anime, cardElement) {
    if (nominateState.step === 1) {
        const idx = nominateState.selectedItems.findIndex(a => a.id === anime.id);
        if (idx > -1) {
            nominateState.selectedItems.splice(idx, 1);
            cardElement.classList.remove('selected');
        } else {
            nominateState.selectedItems.push(anime);
            cardElement.classList.add('selected');
        }
        updatePreview();
    } else {
        document.querySelectorAll('.card').forEach(c => c.classList.remove('selected'));
        cardElement.classList.add('selected');
        nominateState.selectedWinner = anime;
        document.getElementById("step2-award-btn").disabled = false;
    }
}

function updatePreview() {
    if (nominateState.step === 1) NominateCommon.syncCandidateSelection(nominateState.selectedItems);
    const pBox = document.getElementById("preview-box");
    const nextBtn = document.getElementById("step1-next-btn");

    if (!pBox) return;
    pBox.innerHTML = "";

    if (nominateState.selectedItems.length === 0) {
        pBox.innerHTML = `<div class="ui-empty">선택된 후보가 없습니다.</div>`;
        nextBtn.disabled = true;
        return;
    }

    nextBtn.disabled = false;
    nominateState.selectedItems.forEach(anime => {
        const item = document.createElement("div");
        item.className = "preview-item";
        const removeButton = NominateCommon.setupPreviewItem(item, anime.title);
        removeButton.onclick = () => {
            nominateState.selectedItems = nominateState.selectedItems.filter(a => a.id !== anime.id);
            renderStep1(document.getElementById('search-input').value);
            updatePreview();
        };
        pBox.appendChild(item);
    });
}

function goStep2() {
    window.submitNominationStageToDB?.(nominateState.awardName, nominateState.selectedItems);
    nominateState.step = 2;

    // ✅ 수정: 표시명 변환 적용
    document.getElementById("step-title").textContent = `${SeasonFilter.toDisplayAwardName(nominateState.awardName)} 부문`;

    toggleElement("nav-home-btn", false);
    toggleElement("step1-next-btn", false);
    toggleElement("step2-back-btn", true);
    toggleElement("step2-award-btn", true);

    const searchArea = document.querySelector('.search-container');
    const previewArea = document.getElementById("preview-box");
    if (searchArea) searchArea.classList.add("hidden");
    if (previewArea) previewArea.classList.add("hidden");

    const leftArea = document.getElementById("left-area");
    leftArea.innerHTML = `
        <div id="step2-grid"></div>
    `;
    leftArea.prepend(NominateCommon.createStepHeading());

    const gridDiv = document.getElementById("step2-grid");
    nominateState.selectedItems.forEach(anime => {
        gridDiv.appendChild(createCard(anime));
    });

    NominateCommon.applyVoteBadges("stage2");
}

function goStep1() {
    nominateState.step = 1;
    nominateState.selectedWinner = null;

    toggleElement("nav-home-btn", true);
    toggleElement("step1-next-btn", true);
    toggleElement("step2-back-btn", false);
    toggleElement("step2-award-btn", false);

    const searchArea = document.querySelector('.search-container');
    const previewArea = document.getElementById("preview-box");
    if (searchArea) searchArea.classList.remove("hidden");
    if (previewArea) previewArea.classList.remove("hidden");

    const awardBtn = document.getElementById("step2-award-btn");
    if (awardBtn) awardBtn.disabled = true;

    renderStep1();
}

function toggleElement(id, show) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle("hidden", !show);
}

const searchInput = document.getElementById('search-input');
const autocompleteList = document.getElementById('autocomplete-list');
if (searchInput) {
    searchInput.oninput = function() {
        const val = this.value;
        renderStep1(val);
        if (!autocompleteList) return;

        autocompleteList.innerHTML = '';
        if (!val) return;

        sourceData.filter(a => a.title.toLowerCase().includes(val.toLowerCase())).slice(0, 5).forEach(match => {
            const div = document.createElement("div");
            div.textContent = match.title;
            div.onclick = () => {
                searchInput.value = match.title;
                autocompleteList.innerHTML = '';
                renderStep1(match.title);
            };
            autocompleteList.appendChild(div);
        });
    };
}

function openAwardPopup() {
    const winner = nominateState.selectedWinner;
    if (!winner) return;

    document.getElementById("modal-img").src = `../${winner.thumbnail}`;
    document.getElementById("modal-title").textContent = winner.title;
    document.getElementById("modal-quarter").textContent = QUARTER_MAP[winner.quarter] || winner.quarter;
    document.getElementById("modal-studio").textContent = winner.studio || "-";
    document.getElementById("modal-adaptor").textContent = winner.adaptor ? winner.adaptor.join(", ") : "-";
    document.getElementById("winner-modal").classList.remove("hidden");

    // 수상 결과는 애니메이션과 독립적으로 먼저 저장한다.
    // URL에 awardName이 없더라도 기본 awardName을 유지하도록 위에서 방어한다.
    const savedWinner = {
        id: winner.id,
        title: winner.title,
        thumbnail: winner.thumbnail,
        year: winner.year,
        quarter: winner.quarter,
        adaptor: winner.adaptor,
        studio: winner.studio
    };

    try {
        ResultStorage.saveOne(nominateState.awardName, savedWinner);
        console.log("[adaptorNominate] 수상 결과 저장 완료:",
            ResultStorage.getSeasonKey(), nominateState.awardName, savedWinner);
    } catch (error) {
        console.error("[adaptorNominate] 수상 결과 저장 실패:", error);
    }

    // 저장 이후 축하 애니메이션을 실행한다.
    NominateCommon.fireConfetti();

    if (window.submitSingleAwardToDB) {
        window.submitSingleAwardToDB(nominateState.awardName);
    } else {
        console.error("submitSingleAwardToDB 없음 - firebase_service.js 로드 확인 필요");
    }
}


renderStep1();
