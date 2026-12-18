// --- 상태 관리 (다른 페이지의 charState/cinemaState/nominateState와 통일) ---
const coupleState = {
    nominees: [],
    selectedIndex: null,
    currentPopupCharacters: [],
    selectedPopupChars: [],
    stage1VotePromise: null
};

const SeasonFilteredAnimeList = SeasonFilter.filterAnimeList(AnimeList);

// --- DOM 요소 ---
const mainArea = document.getElementById('mainArea');
const animePickerSection = document.querySelector('.anime-picker-section');
const animePickerSidebar = document.getElementById('anime-picker-sidebar');
const animeCardGrid = document.getElementById('animeCardGrid');
const nomineeList = document.getElementById('nomineeList');
const params = new URLSearchParams(window.location.search);
const awardName = params.get("awardName");

const charModal = document.getElementById('charModal');
const closeCharModal = document.getElementById('closeCharModal');
const characterGrid = document.getElementById('characterGrid');
const modalAnimeTitle = document.getElementById('modalAnimeTitle');
const addCoupleBtn = document.getElementById('addCoupleBtn');

// 수상 관련 DOM
const awardModal = document.getElementById('awardModal');
const awardAnimeTitle = document.getElementById('awardAnimeTitle');
const awardImg1 = document.getElementById('awardImg1');
const awardName1 = document.getElementById('awardName1');
const awardImg2 = document.getElementById('awardImg2');
const awardName2 = document.getElementById('awardName2');
const finalConfirmBtn = document.getElementById('finalConfirmBtn');
const confettiCanvas = document.getElementById('confettiCanvas');

const infoModal = document.getElementById('infoModal');
const infoBtn = document.getElementById("info-btn");
const closeInfoModal = document.getElementById('closeInfoModal');
const goMainBtn = document.getElementById('goMainBtn');
const confirmAwardBtn = document.getElementById('confirmAwardBtn');

// --- 초기화 ---
AwardPage.onReady(() => {
    const stepTitleEl = document.getElementById("step-title");
    if (stepTitleEl) stepTitleEl.textContent = `${SeasonFilter.toDisplayAwardName(awardName)} 부문`;
    renderAnimeCards();
    NominateCommon.waitForFirebaseAndListen(() => awardName);

    // ✅ 중복 제거: closeCharModal.onclick 한 번만 정의
    if (closeCharModal) {
        closeCharModal.onclick = () => {
            charModal.classList.add('hidden');
            resetPopupSelection();
        };
    }

    // ✅ 중복 제거: infoModal 관련 요소는 최상단에서 이미 선언됨, 재선언 삭제
    if (closeInfoModal) closeInfoModal.onclick = () => infoModal.classList.add('hidden');
    if (infoBtn) infoBtn.onclick = () => infoModal.classList.remove('hidden');

    // 기능 버튼
    addCoupleBtn.onclick = registerCouple;
    goMainBtn.onclick = () => { window.location.href = AwardPage.homeUrl(); };
    confirmAwardBtn.onclick = showAwardModal;
    finalConfirmBtn.onclick = saveAndGoMain;
});

// --- 1. 작품 아코디언 및 텍스트 카드 ---
const QUARTER_ORDER = ['1분기', '2분기', '3분기', '4분기', '변칙 편성', '기타'];
const DAY_LABELS = {
    Mondays: '월요일', Tuesdays: '화요일', Wednesdays: '수요일', Thursdays: '목요일',
    Fridays: '금요일', Saturdays: '토요일', Sundays: '일요일',
    Anomaly: '변칙 편성', Web: '웹', Unknown: '기타', Cinema: '극장판'
};
const DAY_ORDER = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays', 'Anomaly', 'Web', 'Cinema', 'Unknown'];

function renderAnimeCards() {
    if (!animeCardGrid) return;
    animeCardGrid.replaceChildren();

    const animeByQuarter = SeasonFilteredAnimeList.reduce((groups, anime) => {
        const quarter = anime.quarter || '기타';
        (groups[quarter] ||= []).push(anime);
        return groups;
    }, {});
    const quarterOrder = [...QUARTER_ORDER, ...Object.keys(animeByQuarter).filter(q => !QUARTER_ORDER.includes(q))];
    const selectedQuarter = SeasonFilter.getSelectedSeason().quarter;
    const showQuarterAccordion = SeasonFilter.showQuarterAccordion();

    quarterOrder.forEach(quarter => {
        const quarterAnime = animeByQuarter[quarter];
        if (!quarterAnime?.length) return;

        let quarterSection = null;
        let quarterContent = animeCardGrid;
        if (showQuarterAccordion) {
            quarterSection = document.createElement('section');
            quarterSection.className = 'quarter-section';
            const quarterButton = document.createElement('button');
            quarterButton.type = 'button';
            quarterButton.className = 'quarter-btn';
            quarterButton.innerHTML = `<span>${quarter}</span><span>▼</span>`;
            quarterContent = document.createElement('div');
            quarterContent.className = 'quarter-content hidden';
            quarterButton.addEventListener('click', () => {
                const willOpen = quarterContent.classList.contains('hidden');
                quarterContent.classList.toggle('hidden', !willOpen);
                quarterButton.classList.toggle('active', willOpen);
            });
            quarterSection.append(quarterButton, quarterContent);
        }

        const animeByDay = quarterAnime.reduce((groups, anime) => {
            const day = anime.day || 'Unknown';
            (groups[day] ||= []).push(anime);
            return groups;
        }, {});
        const dayOrder = [...DAY_ORDER, ...Object.keys(animeByDay).filter(day => !DAY_ORDER.includes(day))];

        dayOrder.forEach(day => {
            const dayAnime = animeByDay[day];
            if (!dayAnime?.length) return;
            const daySection = document.createElement('div');
            const dayButton = document.createElement('button');
            dayButton.type = 'button';
            dayButton.className = 'day-btn';
            dayButton.innerHTML = `<span>${DAY_LABELS[day] || day}</span><span>▼</span>`;
            const dayContent = document.createElement('div');
            dayContent.className = 'day-content hidden';
            dayButton.addEventListener('click', () => {
                const willOpen = dayContent.classList.contains('hidden');
                dayContent.classList.toggle('hidden', !willOpen);
                dayButton.classList.toggle('active', willOpen);
            });

            dayAnime.forEach(anime => {
                const card = document.createElement('button');
                card.type = 'button';
                card.className = 'anime-title-card';
                card.textContent = anime.title;
                card.title = `${anime.title} 캐릭터 선택`;
                card.addEventListener('click', () => openCharacterPopup(anime.id, anime.title));
                dayContent.appendChild(card);
            });
            daySection.append(dayButton, dayContent);
            quarterContent.appendChild(daySection);
        });
        NominateCommon.setupDayButtons(quarterContent, quarter);
        if (showQuarterAccordion) animeCardGrid.appendChild(quarterSection);
    });

    if (!SeasonFilteredAnimeList.length) {
        const emptyMessage = document.createElement('p');
        emptyMessage.className = 'anime-picker-empty';
        emptyMessage.textContent = '표시할 애니메이션이 없습니다.';
        animeCardGrid.appendChild(emptyMessage);
    }
}

function moveAnimePickerToSidebar() {
    if (coupleState.nominees.length > 0) {
        animePickerSidebar.appendChild(animePickerSection);
    } else {
        mainArea.insertBefore(animePickerSection, nomineeList);
    }
}

// --- 2. 캐릭터 팝업 로직 ---

function openCharacterPopup(animeId, animeTitle) {
    // ✅ 수정: CharacterData_2026 하드코딩 → resolveYear.js가 만든 별칭 CharacterData 사용
    const animeEntry = CharacterData.find(entry => entry.id === animeId);

    if (!animeEntry || !animeEntry.characters || animeEntry.characters.length === 0) {
        console.warn(`캐릭터 데이터를 찾을 수 없음: ID ${animeId}`);
        alert("해당 애니메이션의 캐릭터 정보가 등록되지 않았습니다.");
        return;
    }

    const targetCharacters = animeEntry.characters;

    modalAnimeTitle.textContent = animeTitle;
    coupleState.currentPopupCharacters = targetCharacters;
    resetPopupSelection();

    renderCharacterCards(targetCharacters);

    charModal.classList.remove('hidden');
}

function renderCharacterCards(characters) {
    characterGrid.innerHTML = '';

    characters.forEach((char) => {
        if (!char) return;

        const card = document.createElement('div');
        card.className = 'char-card';

        const img = document.createElement('img');
        img.src = `../${char.img}`;
        img.alt = char.name;

        const name = document.createElement('div');
        name.className = 'char-name';
        name.innerText = char.name;
        name.title = char.name;

        card.appendChild(img);
        card.appendChild(name);

        card.addEventListener('click', () => toggleCharSelection(card, char));
        characterGrid.appendChild(card);
    });
}

function toggleCharSelection(cardElement, charObj) {
    const isSelected = coupleState.selectedPopupChars.some(c => c.name === charObj.name);

    if (isSelected) {
        coupleState.selectedPopupChars = coupleState.selectedPopupChars.filter(c => c.name !== charObj.name);
        cardElement.classList.remove('selected');
    } else {
        if (coupleState.selectedPopupChars.length < 2) {
            coupleState.selectedPopupChars.push(charObj);
            cardElement.classList.add('selected');
        } else {
            alert("2명까지만 선택 가능합니다.");
        }
    }
    updateAddButtonState();
}

function updateAddButtonState() {
    const count = coupleState.selectedPopupChars.length;
    addCoupleBtn.innerText = count === 2 ? "후보 등록 완료" : `후보 등록 (${count}/2)`;
    addCoupleBtn.disabled = (count !== 2);
}

function resetPopupSelection() {
    coupleState.selectedPopupChars = [];
    updateAddButtonState();
}

function registerCouple() {
    if (coupleState.selectedPopupChars.length !== 2) return;

    const newCouple = {
        id: Date.now(),
        char1: coupleState.selectedPopupChars[0],
        char2: coupleState.selectedPopupChars[1],
        animeTitle: modalAnimeTitle.textContent
    };

    coupleState.nominees.push(newCouple);
    charModal.classList.add('hidden');
    moveAnimePickerToSidebar();
    renderNominees();

}

function renderNominees() {
    nomineeList.innerHTML = '';
    const confirmBtn = document.getElementById('confirmAwardBtn');

    coupleState.nominees.forEach((couple, index) => {
        const card = document.createElement('div');
        card.className = `couple-card ${index === coupleState.selectedIndex ? 'selected' : ''}`;
        card.dataset.category = awardName;
        card.dataset.animeId = `${couple.char1.name}_${couple.char2.name}`;
        card.innerHTML = `
            <div class="card-selection-rate" style="display:none;">0/0</div>
            <div class="couple-imgs">
                <div class="couple-img-wrap"><img src="../${couple.char1.img}"></div>
                <div class="couple-img-wrap"><img src="../${couple.char2.img}"></div>
            </div>
            <div class="couple-info">
                <div class="couple-names">${couple.char1.name} ♥ ${couple.char2.name}</div>
                <div class="anime-title">${couple.animeTitle}</div>
            </div>
        `;
        card.onclick = () => {
            coupleState.selectedIndex = (coupleState.selectedIndex === index) ? null : index;
            confirmBtn.disabled = (coupleState.selectedIndex === null);
            renderNominees();
        };
        nomineeList.appendChild(card);
    });
    NominateCommon.applyVoteBadges("stage1");
}

// --- 3. 수상 및 폭죽 로직 ---

function showAwardModal() {
    if (coupleState.selectedIndex === null) return;
    coupleState.stage1VotePromise = window.submitNominationStageToDB?.(awardName, coupleState.nominees);
    const winner = coupleState.nominees[coupleState.selectedIndex];

    awardAnimeTitle.textContent = winner.animeTitle;
    awardImg1.src = `../${winner.char1.img}`;
    awardName1.textContent = winner.char1.name;
    awardImg2.src = `../${winner.char2.img}`;
    awardName2.textContent = winner.char2.name;

    awardModal.classList.remove('hidden');

    window.NominateCommon.fireConfetti();
}

async function saveAndGoMain() {
    if (coupleState.selectedIndex === null) {
        alert("수상할 커플을 선택해주세요!");
        return;
    }

    const confirmBtn = document.getElementById('finalConfirmBtn');
    confirmBtn.innerText = "이미지 처리 중...";
    confirmBtn.disabled = true;

    try {
        if (coupleState.stage1VotePromise) await coupleState.stage1VotePromise;
        const winner = coupleState.nominees[coupleState.selectedIndex];
        const path1 = winner.char1.img.startsWith('../') ? winner.char1.img : `../${winner.char1.img}`;
        const path2 = winner.char2.img.startsWith('../') ? winner.char2.img : `../${winner.char2.img}`;

        const combinedImageBase64 = await createCombinedImage(path1, path2);

        // ✅ 삭제: 예전 방식(anime_awards_result 직접 읽고쓰기) 완전히 제거, ResultStorage로 일원화
        ResultStorage.saveOne(awardName, {
            name1: winner.char1.name,
            name2: winner.char2.name,
            animeTitle: winner.animeTitle,
            img: combinedImageBase64
        });

        if (window.submitSingleAwardToDB) {
            await window.submitSingleAwardToDB(awardName);
        }

        window.location.href = AwardPage.homeUrl();

    } catch (error) {
        console.error("저장 실패:", error);
        alert("데이터 저장 중 오류가 발생했습니다.");
        confirmBtn.innerText = "확인 및 메인으로";
        confirmBtn.disabled = false;
    }
}

function createCombinedImage(src1, src2) {
    return new Promise((resolve, reject) => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        const targetWidth = 260;
        const targetHeight = 378;
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const halfWidth = targetWidth / 2;

        const img1 = new Image();
        const img2 = new Image();

        img1.crossOrigin = "Anonymous";
        img2.crossOrigin = "Anonymous";

        let loadedCount = 0;

        const checkLoad = () => {
            loadedCount++;
            if (loadedCount === 2) {
                try {
                    ctx.fillStyle = "#000";
                    ctx.fillRect(0, 0, targetWidth, targetHeight);

                    drawImageCenterCover(ctx, img1, 0, 0, halfWidth, targetHeight);
                    drawImageCenterCover(ctx, img2, halfWidth, 0, halfWidth, targetHeight);

                    ctx.beginPath();
                    ctx.moveTo(halfWidth, 0);
                    ctx.lineTo(halfWidth, targetHeight);
                    ctx.strokeStyle = "#d4af37";
                    ctx.lineWidth = 2;
                    ctx.stroke();

                    const dataURL = canvas.toDataURL("image/jpeg", 0.9);
                    resolve(dataURL);
                } catch (e) {
                    reject(e);
                }
            }
        };

        img1.onload = checkLoad;
        img2.onload = checkLoad;
        img1.onerror = () => reject(new Error(`Image 1 로드 실패: ${src1}`));
        img2.onerror = () => reject(new Error(`Image 2 로드 실패: ${src2}`));

        img1.src = src1;
        img2.src = src2;
    });
}

function drawImageCenterCover(ctx, img, x, y, w, h) {
    const imgRatio = img.width / img.height;
    const targetRatio = w / h;

    let sx, sy, sWidth, sHeight;

    if (imgRatio > targetRatio) {
        sHeight = img.height;
        sWidth = img.height * targetRatio;
        sy = 0;
        sx = (img.width - sWidth) / 2;
    } else {
        sWidth = img.width;
        sHeight = img.width / targetRatio;
        sx = 0;
        sy = (img.height - sHeight) / 2;
    }

    ctx.drawImage(img, sx, sy, sWidth, sHeight, x, y, w, h);
}
