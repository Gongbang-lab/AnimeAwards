// 상수 및 데이터
const DAY_MAP = { 
    Mondays: "월요일", Tuesdays: "화요일", Wednesdays: "수요일", 
    Thursdays: "목요일", Fridays: "금요일", Saturdays: "토요일", Sundays: "일요일",
    Anomaly: "변칙 편성", Web: "웹"
};

// ✅ 다른 파일들과 통일: state → episodeState, AwardName → awardName
const episodeState = {
    selectedList: {},
    awardName: "",
    winnerKey: null
};

const els = {
    step1: document.getElementById('step1-section'),
    step2: document.getElementById('step2-section'),
    accordion: document.getElementById('accordion-container'),
    previewList: document.getElementById('preview-list'),
    cardsContainer: document.getElementById('cards-container')
};

function init() {
    if (typeof TVAnimeList === 'undefined') {
        alert("AnimeList 데이터를 로드할 수 없습니다.");
        return;
    }
    const params = new URLSearchParams(window.location.search);
    episodeState.awardName = params.get("awardName");
    
    const stepTitleEl = document.getElementById("step-title-display");
    if (stepTitleEl) stepTitleEl.textContent = `${SeasonFilter.toDisplayAwardName("베스트 에피소드")} 부문`;

    const seasonFilteredList = SeasonFilter.filterAnimeList(TVAnimeList);
    const groupedData = groupData(seasonFilteredList);
    renderAccordion(groupedData);
    setupSearch();
    NominateCommon.waitForFirebaseAndListen(() => episodeState.awardName);
}

function groupData(list) {
    const grouped = {};
    list.forEach(item => {
        const q = item.quarter;
        const d = item.day;
        if (!grouped[q]) grouped[q] = {};
        if (!grouped[q][d]) grouped[q][d] = [];
        grouped[q][d].push(item);
    });
    return grouped;
}

// --- [ Step 1: 아코디언 렌더링 ] ---
function renderAccordion(data, searching = false) {
    els.accordion.innerHTML = '';
    const sortedQuarters = Object.keys(data).sort();
    
    const daysInOrder = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays", "Anomaly", "Web"];

    sortedQuarters.forEach(qKey => {
        const qDiv = document.createElement('div');
        qDiv.className = 'acc-level-1';
        
        const qHeader = createAccHeader(qKey, 'level-1-header');
        const qContent = document.createElement('div');
        qContent.className = 'acc-content level-1-content';

        daysInOrder.forEach(dayKey => {
            if (data[qKey][dayKey]) {
                const dDiv = document.createElement('div');
                dDiv.className = 'acc-level-2';
                
                const dHeader = createAccHeader(DAY_MAP[dayKey] || dayKey, 'level-2-header');
                const dContent = document.createElement('div');
                dContent.className = 'acc-content level-2-content';

                data[qKey][dayKey].forEach(anime => {
                    dContent.appendChild(createAnimeItem(anime));
                });

                dDiv.append(dHeader, dContent);
                qContent.appendChild(dDiv);
            }
        });

        NominateCommon.setupDayButtons(qContent, qKey, { searching });
        if (searching) { qContent.classList.add("open"); qContent.style.maxHeight = "none"; }
        if (SeasonFilter.showQuarterAccordion()) {
            qDiv.append(qHeader, qContent);
            els.accordion.appendChild(qDiv);
        } else {
            els.accordion.append(...qContent.children);
        }
    });
    NominateCommon.applyVoteBadges("stage1");
}

function createAccHeader(text, headerClass) {
    const header = document.createElement('div');
    header.className = `acc-header ${headerClass}`;
    header.innerHTML = `<span>${text}</span><i class="fas fa-chevron-down"></i>`;
    
    header.addEventListener('click', function(e) {
        e.stopPropagation();
        const content = this.nextElementSibling;
        const isOpen = content.classList.contains('open');

        if (isOpen) {
            content.classList.remove('open');
            content.style.maxHeight = null;
        } else {
            content.classList.add('open');
            if (content.classList.contains('level-2-content')) {
                content.style.maxHeight = 'none'; 
            } else {
                content.style.maxHeight = 'none';
            }
        }
        
        let parentContent = this.closest('.level-1-content');
        if (parentContent && !isOpen) {
            parentContent.style.maxHeight = 'none';
        }
    });
    return header;
}

function createAnimeItem(anime) {
    const div = document.createElement('div');
    div.className = 'anime-item';
    div.dataset.title = anime.title.toLowerCase();

    // ✅ 수정: animeEPData_2026 하드코딩 → resolveYear.js가 만든 별칭 animeEPData 사용
    const epList = (typeof animeEPData !== 'undefined' && animeEPData[String(anime.id)]) 
        ? animeEPData[String(anime.id)] 
        : [];

    const options = epList.length > 0
        ? epList.map((ep, i) => `<option value="${i}">${ep["episode no"]} : ${ep["episode title"]}</option>`).join('')
        : `<option value="" disabled>에피소드 없음</option>`;

    div.innerHTML = `
        <img src="../${anime.thumbnail}" class="anime-thumb-small">
        <div class="anime-info">
            <span class="anime-title">${anime.title}</span>
        </div>
        <select class="episode-select">
            <option value="" disabled selected>에피소드 선택</option>
            ${options}
        </select>
    `;

    const select = div.querySelector('.episode-select');
    select.addEventListener('change', (e) => {
        const idx = e.target.value;
        if (idx === '') return;
        const epObj = epList[idx];
        const key = `${anime.id}_${idx}`;
        episodeState.selectedList[key] = {
            id: anime.id,
            uniqueKey: key,
            title: anime.title,
            thumbnail: anime.thumbnail,
            quarter: anime.quarter,
            studio: anime.studio,
            episodeNo: epObj["episode no"],
            episodeTitle: epObj["episode title"],
            storyboard: (epObj.storyboard?.staff || []).join(', '),
            episodeDirector: (epObj["episode director"]?.staff || []).join(', ')
        };
        updatePreview();
        e.target.selectedIndex = 0;
    });

    return div;
}

function updatePreview() {
    const pBox = document.getElementById("preview-list");
    const nextBtn = document.getElementById("next-btn");
    if (!pBox) return;
    pBox.innerHTML = "";

    const list = Object.values(episodeState.selectedList);
    if (list.length === 0) {
        pBox.innerHTML = `<div class="ui-empty">후보를 선택해주세요</div>`;
        if (nextBtn) nextBtn.disabled = true;
        return;
    }

    list.forEach(item => {
        const div = document.createElement("div");
        div.className = "preview-item";
        const removeButton = NominateCommon.setupPreviewItem(div, `${item.title} · ${item.episodeNo} — ${item.episodeTitle}`);
        removeButton.onclick = () => {
            delete episodeState.selectedList[item.uniqueKey];
            updatePreview();
        };
        pBox.appendChild(div);
    });

    if (nextBtn) nextBtn.disabled = list.length === 0;
}

// --- [ 검색 기능 연동 ] ---
function setupSearch() {
    document.getElementById('search-input').addEventListener('input', (e) => {
        const keyword = e.target.value.toLowerCase().trim();
        const isSearching = keyword.length > 0;

        const matches = SeasonFilter.filterAnimeList(TVAnimeList)
            .filter(anime => anime.title.toLowerCase().includes(keyword));
        renderAccordion(groupData(matches), isSearching);
        if (!matches.length) {
            const empty = document.createElement('p');
            empty.textContent = '검색 결과가 없습니다.';
            empty.className = 'candidate-empty';
            els.accordion.appendChild(empty);
        }

    });
}

// --- [ Step 이동 ] ---
function proceedToStep2() {
    if (Object.keys(episodeState.selectedList).length === 0) { 
        alert("후보를 선택해주세요."); 
        return; 
    }
    const voteIds = Object.values(episodeState.selectedList).map(item => `episode:${item.id}:${item.episodeNo}`);
    window.submitNominationStageToDB?.(episodeState.awardName, voteIds);

    els.step1.classList.add('hidden');
    els.step2.classList.remove('hidden');

    const searchArea = document.querySelector('.search-container');
    if (searchArea) searchArea.classList.add('hidden');

    document.getElementById('step-title-display').textContent = `${SeasonFilter.toDisplayAwardName("베스트 에피소드")} 상 부문`;
    document.getElementById('next-btn').classList.add('hidden');
    document.getElementById('final-btn').classList.remove('hidden');

    const navBtn = document.getElementById('nav-btn');
    navBtn.textContent = "이전 단계"; 
    navBtn.onclick = backToStep1;
    
    const previewBox = document.querySelector('.status-indicator');
    if (previewBox) previewBox.classList.add('hidden');

    renderStep2Cards();
}

function backToStep1() {
    els.step2.classList.add('hidden');
    els.step1.classList.remove('hidden');

    const searchArea = document.querySelector('.search-container');
    if (searchArea) searchArea.classList.remove('hidden');

    document.getElementById('step-title-display').textContent = `${SeasonFilter.toDisplayAwardName("베스트 에피소드")} 후보 선정`;
    document.getElementById('next-btn').classList.remove('hidden');
    document.getElementById('final-btn').classList.add('hidden');

    const navBtn = document.getElementById('nav-btn');
    navBtn.textContent = "메인으로"; 
    navBtn.onclick = () => { location.href = AwardPage.homeUrl(); };

    const previewBox = document.querySelector('.status-indicator');
    if (previewBox) previewBox.classList.remove('hidden');

    episodeState.winnerKey = null;
}

function renderStep2Cards() {
    els.cardsContainer.innerHTML = '';
    const list = Object.values(episodeState.selectedList);

    const existingTitle = els.step2.querySelector('.step2-title');
    if (existingTitle) existingTitle.remove();

    const titleH2 = NominateCommon.createStepHeading();
    titleH2.classList.add("step2-title");
    els.step2.insertBefore(titleH2, els.cardsContainer);

    list.forEach(item => {
        const card = document.createElement('div');
        card.className = 'anime-card';
        card.dataset.category = episodeState.awardName;
        card.dataset.animeId = `episode:${item.id}:${item.episodeNo}`;
        const thumbPath = `../${item.thumbnail}`;

        card.innerHTML = `
            <div class="card-selection-rate" style="display:none;">0/0</div>
            <div class="card-badge">${item.episodeNo}</div>
            <div class="card-thumb-wrapper">
                <img src="${thumbPath}" class="card-thumb">
            </div>
            <div class="card-info-area">
                <div class="card-title">${item.title}</div>
                <div class="card-ep-label">${item.episodeNo} - ${item.episodeTitle}</div>
            </div>
        `;

        const badge = card.querySelector('.card-badge');
        badge.addEventListener('click', (e) => {
            e.stopPropagation();
            showEpisodePreview(item);
        });

        card.addEventListener('click', () => {
            document.querySelectorAll('.anime-card').forEach(c => c.classList.remove('selected'));
            card.classList.add('selected');
            episodeState.winnerKey = item.uniqueKey;
            document.getElementById('final-btn').disabled = false;
        });

        els.cardsContainer.appendChild(card);
    });
    NominateCommon.applyVoteBadges("stage2");
}

function showEpisodePreview(item) {
    document.getElementById('ep-preview-img').src = `../${item.thumbnail}`;
    document.getElementById('ep-preview-title').textContent = item.title;
    document.getElementById('ep-preview-no').textContent = item.episodeNo || "-";
    document.getElementById('ep-preview-ep-title').textContent = item.episodeTitle || "-";
    document.getElementById('ep-preview-storyboard').textContent = item.storyboard || "-";
    document.getElementById('ep-preview-director').textContent = item.episodeDirector || "-";
    document.getElementById('ep-preview-modal').classList.remove('hidden');
}

function closeEpisodePreview() {
    document.getElementById('ep-preview-modal').classList.add('hidden');
}

// --- [ 모달 표시 및 데이터 저장 ] ---
function confirmFinalWinner() {
    if (!episodeState.winnerKey) {
        alert("최종 수상 에피소드를 선택해주세요!");
        return;
    }

    const winner = episodeState.selectedList[episodeState.winnerKey];

    document.getElementById('modal-img').src = `../${winner.thumbnail}`;
    document.getElementById('modal-title').textContent = winner.title;

    document.getElementById('modal-episode-no').textContent = winner.episodeNo || "-";
    document.getElementById('modal-episode-title').textContent = winner.episodeTitle || "-";
    document.getElementById('modal-storyboard').textContent = winner.storyboard || "-";
    document.getElementById('modal-episode-director').textContent = winner.episodeDirector || "-";

    document.getElementById('winner-modal').classList.remove('hidden');
    window.NominateCommon.fireConfetti();
    saveData(winner);
}

// ✅ 예전 방식 대신 ResultStorage를 사용하고, 1차 후보 집계와 최종 수상 집계를 분리한다.
function saveData(winner) {
    ResultStorage.saveOne(episodeState.awardName, { 
        voteId: `episode:${winner.id}:${winner.episodeNo}`,
        title: winner.title, 
        thumbnail: winner.thumbnail, 
        episodeNo: winner.episodeNo,      
        episodeTitle: winner.episodeTitle, 
        date: new Date().toISOString() 
    });

    if (window.submitSingleAwardToDB) {
        window.submitSingleAwardToDB(episodeState.awardName);
    }
}

function goToMain() { location.href = AwardPage.homeUrl(); }

// 앱 초기화
init();
