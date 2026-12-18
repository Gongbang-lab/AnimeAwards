(function (global) {
    const cachedVoteData = { stage1: null, stage2: null };
    let activeVoteStage = 'stage1';
    let firebaseRetryTimer = null;
    let showVoteCounts = false;
    let voteBadgeTimer = null;
    const MIN_PARTICIPANTS_FOR_VOTE_BADGE = 100;

    let celebrationTimer = null;
    function fireConfetti() {
        if (!global.WinnerStage) return launchConfetti();
        clearTimeout(celebrationTimer);
        requestAnimationFrame(() => {
            const shown = global.WinnerStage.present();
            if (global.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            celebrationTimer = setTimeout(() => {
                if (shown && !document.querySelector('.single-award-modal:not(.hidden):not(.modal-overlay), .single-award-modal.modal-overlay.active')) return;
                launchConfetti();
            }, shown ? 650 : 0);
        });
    }

    function launchConfetti() {
        const canvas = document.getElementById("confettiCanvas");
        if (canvas && global.WinnerStage) {
            Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '9999' });
        }
        if (!canvas || typeof global.confetti !== "function") {
            // cinemaNominate historically used the document-level confetti API.
            // Keep a fallback so pages without a dedicated canvas still celebrate.
            if (typeof global.confetti === "function") {
                const duration = global.WinnerStage ? 1500 : 3000;
                const end = Date.now() + duration;
                (function frame() {
                    global.confetti({ particleCount: 3, angle: 60, spread: 55, origin: { x: 0, y: 0.6 }, zIndex: 9999, colors: ["#d4af37", "#ffffff"] });
                    global.confetti({ particleCount: 3, angle: 120, spread: 55, origin: { x: 1, y: 0.6 }, zIndex: 9999, colors: ["#d4af37", "#ffffff"] });
                    if (Date.now() < end) requestAnimationFrame(frame);
                }());
            }
            return;
        }

        try {
            const myConfetti = global.confetti.create(canvas, { resize: true, useWorker: true });
            const animationEnd = Date.now() + (global.WinnerStage ? 1500 : 3000);
            (function frame() {
                if (Date.now() >= animationEnd) return;
                myConfetti({ particleCount: 3, angle: 60, spread: 55, origin: { x: 0, y: 0.8 }, colors: ["#d4af37", "#ffffff", "#aa8a2e"] });
                myConfetti({ particleCount: 3, angle: 120, spread: 55, origin: { x: 1, y: 0.8 }, colors: ["#d4af37", "#ffffff", "#aa8a2e"] });
                requestAnimationFrame(frame);
            }());
        } catch (error) {
            console.error("[NominateCommon] confetti 실행 실패:", error);
        }
    }

    function applyVoteBadges(stage = activeVoteStage) {
        activeVoteStage = stage === 'stage2' ? 'stage2' : 'stage1';
        const voteData = cachedVoteData[activeVoteStage] || {};

        if (!voteBadgeTimer) {
            voteBadgeTimer = global.setInterval(() => {
                showVoteCounts = !showVoteCounts;
                applyVoteBadges();
            }, 2200);
        }
        const participantCount = Number(voteData._participants) || 0;
        // Both steps expose the vote identifier, independently of their card design.
        document.querySelectorAll('[data-anime-id]').forEach(card => {
            const rawIdentifier = card.getAttribute('data-vote-id') || card.getAttribute('data-anime-id');
            const identifier = typeof global.getVoteCandidateKey === "function"
                ? global.getVoteCandidateKey(rawIdentifier)
                : rawIdentifier;
            const rateBadge = card.querySelector('.card-selection-rate');
            if (!rateBadge || !identifier) return;
            if (participantCount < MIN_PARTICIPANTS_FOR_VOTE_BADGE) {
                rateBadge.style.display = "none";
                return;
            }

            const count = Number(voteData[identifier]) || 0;
            const percent = participantCount > 0 ? Math.round((count / participantCount) * 100) : 0;
            rateBadge.innerText = showVoteCounts
                ? `${count} / ${participantCount}`
                : `${percent}%`;
            rateBadge.style.display = "block";
        });
    }

    function listenToVoteRates(awardName) {
        if (!global.fbOnValue || !global.fbDB || !global.fbRef || !global.getVotesCategoryPath) return;
        ['stage1', 'stage2'].forEach(stage => {
            const categoryRef = global.fbRef(global.fbDB, global.getVotesCategoryPath(awardName, stage));
            global.fbOnValue(categoryRef, snapshot => {
                cachedVoteData[stage] = snapshot.val() || {};
                applyVoteBadges(activeVoteStage);
            });
        });
    }

    function waitForFirebaseAndListen(awardNameGetter) {
        if (global.fbOnValue && global.fbDB && global.fbRef && global.getVotesCategoryPath) {
            if (firebaseRetryTimer) clearTimeout(firebaseRetryTimer);
            listenToVoteRates(awardNameGetter());
            return;
        }
        firebaseRetryTimer = setTimeout(() => waitForFirebaseAndListen(awardNameGetter), 300);
    }

    function syncCandidateSelection(items, key = "id") {
        const selected = new Set(items.map(item => String(item[key])));
        document.querySelectorAll('[data-selection-id]').forEach(card => {
            card.classList.toggle('selected', selected.has(card.dataset.selectionId));
        });
    }

    const fallbackImage = new URL("image/no-image.svg", document.currentScript.src).href;
    let imageFallbackInstalled = false;

    function imageSource(path) {
        const value = String(path ?? "").trim();
        if (!value || value === "null" || value === "undefined") return fallbackImage;
        return /^(https?:|data:|blob:|\/)/i.test(value) || value.startsWith("../")
            ? value : `../${value.replace(/^\.\//, "")}`;
    }

    function installImageFallback() {
        if (imageFallbackInstalled) return;
        imageFallbackInstalled = true;
        // 캡처 단계에서 처리하여 동적으로 추가된 카드/모달 이미지에도 적용한다.
        document.addEventListener("error", event => {
            const image = event.target;
            if (!(image instanceof HTMLImageElement) || image.src === fallbackImage) return;
            image.onerror = null;
            image.src = fallbackImage;
        }, true);
    }

    function setupPreviewItem(item, label) {
        item.classList.add('preview-item', 'compact-preview-item');
        const title = document.createElement('span');
        title.className = 'preview-title';
        title.textContent = label;
        title.title = label;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'preview-remove';
        remove.textContent = '×';
        remove.setAttribute('aria-label', `${label} 선택 해제`);
        item.replaceChildren(title, remove);
        return remove;
    }

    const selectedDays = new Map();
    let dayPanelSequence = 0;
    function setupDayButtons(container, key, { searching = false, display = 'grid' } = {}) {
        const oldButtons = [...container.querySelectorAll('.day-btn, .level-2-header')];
        if (!oldButtons.length) return;
        const toolbar = document.createElement('div');
        toolbar.className = 'nominate-day-buttons';
        toolbar.setAttribute('role', 'group');
        toolbar.setAttribute('aria-label', `${key} 요일 선택`);
        const entries = oldButtons.map(old => {
            const panel = old.nextElementSibling;
            const wrapper = old.parentElement;
            // 요일이 텍스트 노드인 페이지와 span 안에 있는 페이지를 모두 지원한다.
            // 펼침 화살표만 있는 span을 요일 이름으로 사용하지 않는다.
            const cleanLabel = value => String(value || '').replace(/[▼▲▾▴▶▷►▸⌄⌃]/g, '').trim();
            const directText = [...old.childNodes]
                .filter(node => node.nodeType === 3)
                .map(node => node.textContent).join(' ');
            const label = cleanLabel(old.dataset.dayLabel)
                || cleanLabel(directText)
                || [...old.querySelectorAll('span')].map(node => cleanLabel(node.textContent)).find(Boolean)
                || cleanLabel(old.textContent);
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'nominate-day-button';
            button.textContent = label;
            panel.id = `nominate-day-panel-${++dayPanelSequence}`;
            button.setAttribute('aria-controls', panel.id);
            panel.classList.remove('hidden');
            panel.classList.add('nominate-day-panel');
            old.remove();
            container.appendChild(panel);
            if (wrapper !== container && !wrapper.children.length) wrapper.remove();
            toolbar.appendChild(button);
            return { button, panel, label };
        });
        container.prepend(toolbar);
        const choose = entry => {
            entries.forEach(item => {
                const active = item === entry;
                item.button.classList.toggle('active', active);
                item.button.setAttribute('aria-pressed', String(active));
                item.panel.hidden = !active;
                item.panel.style.display = active ? display : 'none';
                item.panel.style.maxHeight = active ? 'none' : '';
                item.panel.classList.toggle('active', active);
                item.panel.classList.toggle('open', active);
            });
        };
        entries.forEach(entry => entry.button.onclick = () => {
            selectedDays.set(key, entry.label);
            choose(entry);
        });
        choose((!searching && entries.find(entry => entry.label === selectedDays.get(key))) || entries[0]);
    }

    function createStepHeading(text = '최종 수상 후보를 선택하세요') {
        const heading = document.createElement('h2');
        heading.className = 'nominate-step-heading';
        heading.textContent = text;
        return heading;
    }

    global.NominateCommon = {
        createStepHeading,
        setupDayButtons,
        setupPreviewItem,
        imageSource,
        installImageFallback,
        syncCandidateSelection,
        fireConfetti,
        applyVoteBadges,
        listenToVoteRates,
        waitForFirebaseAndListen
    };
    if (document.body?.classList.contains('nominate-ui')) installImageFallback();
})(window);



