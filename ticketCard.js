(function (global) {
  "use strict";

  const CATEGORY_CONFIG = {
    default: { orientation: "portrait", ratio: "2 / 3", animated: false },
    opening: { orientation: "landscape", ratio: "16 / 9", animated: false },
    ending: { orientation: "landscape", ratio: "16 / 9", animated: false },
    meme: { orientation: "landscape", ratio: "16 / 9", animated: true },
    ost: { orientation: "portrait", ratio: "1 / 1", animated: false },
    studio: { orientation: "portrait", ratio: "1 / 1", animated: false },
    couple: { orientation: "portrait", ratio: "4 / 3", animated: false }
  };
  function createTicketCard(data, options = {}) {
    const candidate = data || {};
    const category = String(candidate.category ?? options.category ?? "default").toLowerCase();
    const config = CATEGORY_CONFIG[category] ?? CATEGORY_CONFIG.default;
    const name = String(candidate.name ?? candidate.title ?? "");
    const selected = Boolean(options.selected);
    const id = options.id ?? candidate.id ?? options.candidateNumber ?? candidate.candidateNumber ?? candidate.number ?? candidate.rank ?? options.index ?? 1;
    const voteIdentifier = options.voteIdentifier ?? candidate.voteIdentifier ?? candidate.animeTitle ?? candidate.title ?? candidate.name ?? candidate.id;
    const rawImage = String(candidate.image ?? "").trim();
    const sourceImage = isPlaceholderImage(rawImage) ? "" : rawImage;
    const animatedImage = config.animated ? String(candidate.animatedImage ?? "").trim() : "";
    const youtubeId = ["opening", "ending"].includes(category) ? extractYoutubeId(sourceImage) : "";

    const shell = document.createElement("div");
    shell.className = "ticket-card-shell";
    const card = document.createElement("div");
    card.className = "card ticket-card";
    card.setAttribute("role", "button");
    card.tabIndex = 0;
    card.dataset.category = category;
    card.dataset.ticketCategory = category;
    card.dataset.orientation = config.orientation;
    card.dataset.selectionId = String(candidate.id ?? id);
    card.style.setProperty("--media-ratio", config.ratio);
    if (voteIdentifier != null) card.dataset.animeId = String(voteIdentifier);
    card.setAttribute("aria-label", `${name}${selected ? " · 선택됨" : " · 후보 선택"}`);
    card.setAttribute("aria-pressed", String(selected));
    shell.appendChild(card);

    const makeElement = (tagName, className, text) => {
      const element = document.createElement(tagName);
      element.className = className;
      if (text != null) element.textContent = String(text);
      return element;
    };

    let media = null;
    let image = null;
    let playButton = null;
    let stamp = null;
    let titleBlock = null;
    let titleElement = null;
    let isPlaying = false;
    let stillImageSource = youtubeId
      ? `https://img.youtube.com/vi/${youtubeId}/maxresdefault.jpg`
      : sourceImage;
    let youtubeFallbackTried = false;

    if (sourceImage) {
      media = makeElement("div", "ticket-card__media");
      image = makeElement("img", "ticket-card__image");
      image.alt = name ? `${name} 후보 이미지` : "후보 이미지";
      image.loading = "lazy";
      image.decoding = "async";
      image.draggable = false;
      media.appendChild(image);

      image.addEventListener("error", () => {
        if (youtubeId && !youtubeFallbackTried && image.src.includes("maxresdefault.jpg")) {
          youtubeFallbackTried = true;
          stillImageSource = `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`;
          if (!isPlaying) image.src = stillImageSource;
          return;
        }
        if (isPlaying) {
          setPlaying(false);
          return;
        }
        media.remove();
        media = null;
        image = null;
        card.classList.remove("ticket-card--has-image");
        card.classList.add("ticket-card--no-image");
        if (titleBlock) titleBlock.classList.remove("ticket-card__title-strip");
        if (titleElement) {
          titleElement.classList.remove("ticket-card__image-title");
          titleElement.classList.add("ticket-card__name");
        }
        if (playButton) playButton.remove();
        syncCutPosition();
      });

      image.src = stillImageSource;
      card.appendChild(media);
      card.classList.add("ticket-card--has-image");
    } else {
      card.classList.add("ticket-card--no-image");
    }

    const perforation = makeElement("div", "ticket-card__perforation");
    const stub = makeElement("div", "ticket-card__stub ticket-stub");
    titleBlock = makeElement("div", `ticket-card__main${sourceImage ? " ticket-card__title-strip" : ""}`);
    titleElement = makeElement("span", sourceImage ? "ticket-card__image-title" : "ticket-card__name", name);
    if (name) titleElement.title = name;
    titleBlock.appendChild(titleElement);
    stub.appendChild(titleBlock);
    const workCount = candidate.workCount ?? (Array.isArray(candidate.works) ? candidate.works.length : null);
    const badgeText = options.badgeText ?? (workCount == null ? candidate.badge ?? "" : `${workCount}작품`);
    if (config.orientation === "portrait" && String(badgeText).trim()) {
      stub.appendChild(makeElement("span", "card-badge ticket-card__work-count", badgeText));
    }

    const rateValue = options.selectionRate ?? candidate.selectionRate;
    const hasRate = rateValue != null && String(rateValue).trim() !== "";
    if (hasRate || options.enableVoteBadge === true) {
      const rate = makeElement("span", "card-selection-rate", hasRate ? formatSelectionRate(rateValue) : "");
      if (!hasRate) rate.style.display = "none";
      stub.appendChild(rate);
    }

    stamp = makeElement("div", "ticket-card__info");
    stamp.setAttribute("aria-hidden", "true");
    const stampInner = makeElement("div", "ticket-card__stamp-inner");
    stampInner.append(makeElement("span", "ticket-card__stamp-voted", options.stampText ?? candidate.stampText ?? "VOTED"));
    stamp.appendChild(stampInner);
    card.append(perforation, stub);
    card.appendChild(stamp);

    const innerBorder = makeElement("span", "ticket-card__inner-border");
    innerBorder.setAttribute("aria-hidden", "true");
    card.appendChild(innerBorder);

    if (config.animated && animatedImage && media && image) {
      playButton = makeElement("button", "ticket-card__play", "▶");
      playButton.type = "button";
      playButton.setAttribute("aria-label", "움직이는 이미지 재생");
      playButton.setAttribute("aria-pressed", "false");
      shell.appendChild(playButton);
    }

    let pointerInside = false;
    let focusInside = false;
    let manualPlayback = null;

    function prefersReducedMotion() {
      return Boolean(global.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    }

    function setPlaying(playing) {
      if (!image || !animatedImage || isPlaying === playing) return;
      isPlaying = playing;
      image.src = isPlaying ? animatedImage : stillImageSource;
      if (playButton) {
        playButton.textContent = isPlaying ? "Ⅱ" : "▶";
        playButton.setAttribute("aria-label", isPlaying ? "움직이는 이미지 정지" : "움직이는 이미지 재생");
        playButton.setAttribute("aria-pressed", String(isPlaying));
      }
    }

    function syncPlayback() {
      if (!playButton) return;
      const autoPlay = !prefersReducedMotion() && (pointerInside || focusInside);
      setPlaying(manualPlayback == null ? autoPlay : manualPlayback);
    }

    if (playButton) {
      playButton.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        manualPlayback = !isPlaying;
        syncPlayback();
      });

      shell.addEventListener("pointerenter", event => {
        if (event.pointerType !== "mouse" || prefersReducedMotion()) return;
        pointerInside = true;
        syncPlayback();
      });
      shell.addEventListener("pointerleave", event => {
        if (event.pointerType !== "mouse") return;
        pointerInside = false;
        focusInside = false;
        manualPlayback = null;
        syncPlayback();
      });
      shell.addEventListener("focusin", event => {
        if (event.target === playButton || prefersReducedMotion()) return;
        focusInside = true;
        syncPlayback();
      });
      shell.addEventListener("focusout", event => {
        if (shell.contains(event.relatedTarget)) return;
        focusInside = false;
        syncPlayback();
      });

      const reducedMotionQuery = global.matchMedia?.("(prefers-reduced-motion: reduce)");
      reducedMotionQuery?.addEventListener?.("change", syncPlayback);
    }

    card.setSelected = isSelected => setSelected(isSelected, true);
    card.addEventListener("click", event => {
      const nextSelected = !card.classList.contains("ticket-card--selected");
      setSelected(nextSelected, true);
      if (typeof options.onSelect === "function") options.onSelect(candidate, nextSelected, card, event);
    });
    card.addEventListener("keydown", event => {
      if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      card.click();
    });
    setSelected(selected, false);
    shell.setSelected = card.setSelected;
    shell.cardElement = card;

    if (typeof global.ResizeObserver === "function") {
      const cutObserver = new global.ResizeObserver(syncCutPosition);
      cutObserver.observe(card);
      if (media) cutObserver.observe(media);
      cutObserver.observe(stub);
      shell.cutObserver = cutObserver;
    }
    global.requestAnimationFrame?.(syncCutPosition);
    return shell;

    function setSelected(isSelected, animateStamp) {
      const active = Boolean(isSelected);
      card.classList.toggle("selected", active);
      card.classList.toggle("ticket-card--selected", active);
      card.setAttribute("aria-pressed", String(active));
      card.setAttribute("aria-label", `${name}${active ? " · 선택됨" : " · 후보 선택"}`);
      global.clearTimeout(card.stampAnimationTimer);
      card.classList.remove("ticket-card--stamp-animate");
      if (active && animateStamp && !prefersReducedMotion()) {
        void stamp.offsetWidth;
        card.classList.add("ticket-card--stamp-animate");
        card.stampAnimationTimer = global.setTimeout(() => card.classList.remove("ticket-card--stamp-animate"), 260);
      }
    }

    function syncCutPosition() {
      if (!card.isConnected) return;
      const cardRect = card.getBoundingClientRect();
      const cutRect = perforation.getBoundingClientRect();
      if (cardRect.height && cutRect.top >= cardRect.top) {
        card.style.setProperty("--ticket-cut-y", `${cutRect.top - cardRect.top}px`);
      }
    }
  }

  function extractYoutubeId(value) {
    const source = String(value ?? "").trim();
    if (/^[\w-]{11}$/.test(source)) return source;
    try {
      const url = new URL(source, global.location.href);
      const host = url.hostname.replace(/^www\./, "");
      if (host === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] ?? "";
      if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
        const queryId = url.searchParams.get("v");
        if (queryId) return queryId;
        return url.pathname.match(/\/(?:embed|shorts|live|vi)\/([\w-]{11})/)?.[1] ?? "";
      }
      return url.pathname.match(/\/vi\/([\w-]{11})\//)?.[1] ?? "";
    } catch {
      return "";
    }
  }

  function isPlaceholderImage(value) {
    return /(?:no[-_\s]?image|placeholder)/i.test(String(value ?? ""));
  }

  function formatSelectionRate(value) {
    if (typeof value === "number") {
      const percent = value >= 0 && value <= 1 ? value * 100 : value;
      return `${Math.round(percent)}%`;
    }
    const text = String(value).trim();
    return /[%/]/.test(text) ? text : `${text}%`;
  }

  function inferCategory(card) {
    if (CATEGORY_CONFIG[card.dataset.ticketCategory]) return card.dataset.ticketCategory;
    const path = global.location.pathname.toLowerCase();
    if (card.classList.contains("couple-card")) return "couple";
    if (card.classList.contains("meme-card") || path.includes("memenominate")) return "meme";
    if (card.classList.contains("ost-nominee-card") || path.includes("ostnominate")) return "ost";
    if (path.includes("studionominate")) return "studio";
    if (path.includes("songnominate")) {
      const award = String(card.dataset.ticketCategory || card.dataset.category || "").toLowerCase();
      return /ed|엔딩/.test(award) ? "ending" : "opening";
    }
    return "default";
  }

  function decorateExistingTicketCard(card) {
    if (!(card instanceof HTMLElement) || card.dataset.ticketReady === "true" || card.classList.contains("ticket-card-shell")) return card;
    if (card.closest(".modal, .modal-overlay, dialog")) return card;

    const category = inferCategory(card);
    const config = CATEGORY_CONFIG[category] ?? CATEGORY_CONFIG.default;
    [...card.querySelectorAll("img")].forEach(image => {
      if (isPlaceholderImage(image.getAttribute("src") || image.src)) image.remove();
    });
    const originalChildren = [...card.children];
    const rate = card.querySelector(".card-selection-rate");
    const path = global.location.pathname.toLowerCase();
    const isEpisodeCard = path.includes("episodenominate") && card.classList.contains("anime-item");
    const info = card.querySelector(".card-info, .step2-card-info, .card-info-area, .couple-info, .anime-info");
    const badges = [...card.querySelectorAll(".card-badge")].filter(badge => !info?.contains(badge));
    const personalActions = info?.querySelector(".personal-card-actions") ?? null;
    if (personalActions) personalActions.remove();
    const mediaNodes = originalChildren.filter(child => {
      if (child === rate || child === info || info?.contains(child) || child.matches(".card-badge")) return false;
      if (child.matches(".rank-overlay")) return false;
      return child.matches("img, video") || Boolean(child.querySelector("img, video"));
    });
    const extraActions = originalChildren.filter(child => child.matches("button, .pv-track-button, .pv-card-badge, .ost-listen-badge, .zoom-btn")
      && child !== rate && child !== info && !mediaNodes.includes(child) && !badges.includes(child));
    const used = new Set([rate, info, personalActions, ...badges, ...mediaNodes, ...extraActions].filter(Boolean));
    const extras = originalChildren.filter(child => !used.has(child));

    card.dataset.ticketReady = "true";
    card.dataset.ticketCategory = category;
    card.dataset.orientation = config.orientation;
    card.style.setProperty("--media-ratio", config.ratio);
    card.classList.add("ticket-card");
    card.setAttribute("role", "button");
    card.tabIndex = 0;

    const titleNode = info?.querySelector(".song-title") || info?.querySelector(".couple-names")
      || info?.querySelector(".card-title") || info?.querySelector(".card-ep-label") || info?.querySelector(".anime-title");
    const episodeDetailNode = info?.querySelector(".card-ep-label");
    const episodeDetail = episodeDetailNode && episodeDetailNode !== titleNode ? episodeDetailNode : null;
    const name = titleNode?.textContent?.trim()
      || card.getAttribute("aria-label") || "후보";
    card.dataset.ticketName = name;
    card.setAttribute("aria-label", `${name}${card.classList.contains("selected") ? " · 선택됨" : " · 후보 선택"}`);
    card.setAttribute("aria-pressed", String(card.classList.contains("selected")));

    if (info) {
      if (titleNode) {
        titleNode.title = titleNode.textContent.trim();
      }
      info.replaceChildren();
      info.remove();
    }

    const media = document.createElement("div");
    media.className = "ticket-card__media";
    mediaNodes.forEach(node => media.appendChild(node));

    const hasMedia = mediaNodes.length > 0;
    const preserveBadgeActions = /director|rookie|cvnominate|episodenominate/.test(path);
    const detailActions = badges.filter(badge => {
      return badge instanceof HTMLButtonElement || typeof badge.onclick === "function"
        || Boolean(badge.getAttribute("onclick")) || badge.matches(".pv-card-badge, .ost-listen-badge") || preserveBadgeActions;
    });
    const stubBadges = [];
    const mediaBadges = [];
    badges.forEach(badge => {
      const text = badge.textContent.trim();
      const workCount = /(?:\d+\s*작품|작품\s*\d+)/.test(text);
      if (detailActions.includes(badge) && hasMedia) {
        mediaBadges.push(badge);
      } else if (detailActions.includes(badge) || workCount) {
        stubBadges.push(badge);
      } else {
        badge.remove();
      }
    });
    const mediaActions = extraActions.filter(action => action.matches(".zoom-btn, .play-overlay"));
    const stubActions = extraActions.filter(action => !mediaActions.includes(action));
    mediaActions.forEach(action => {
      if (action.matches(".zoom-btn")) action.classList.add("ticket-card__zoom-action");
      media.appendChild(action);
    });
    mediaBadges.forEach(badge => {
      badge.classList.add("ticket-card__action-badge");
      media.appendChild(badge);
    });

    card.replaceChildren();
    if (hasMedia) {
      card.appendChild(media);
    } else {
      card.classList.add("ticket-card--no-image");
    }

    const perforation = document.createElement("div");
    perforation.className = "ticket-card__perforation";
    const stub = document.createElement("div");
    stub.className = "ticket-card__stub ticket-stub";
    const titleBlock = document.createElement("div");
    titleBlock.className = `ticket-card__main${hasMedia ? " ticket-card__title-strip" : ""}`;
    if (!isEpisodeCard) {
      const imageTitle = titleNode ?? document.createElement("span");
      if (!titleNode) imageTitle.textContent = name;
      imageTitle.title = imageTitle.textContent.trim();
      imageTitle.classList.remove("ticket-card__image-title", "ticket-card__name", "ticket-card__main", "ticket-card__title-strip");
      imageTitle.classList.add(hasMedia ? "ticket-card__image-title" : "ticket-card__name");
      titleBlock.appendChild(imageTitle);
    }
    stub.appendChild(titleBlock);
    if (episodeDetail) {
      episodeDetail.classList.add("ticket-card__detail");
      stub.appendChild(episodeDetail);
    }
    if (rate) stub.appendChild(rate);
    stubBadges.forEach(badge => stub.appendChild(badge));
    stubActions.forEach(action => {
      action.classList.add("ticket-card__stub-action");
      stub.appendChild(action);
    });
    const stamp = document.createElement("div");
    stamp.className = "ticket-card__info";
    stamp.setAttribute("aria-hidden", "true");
    const stampInner = document.createElement("div");
    stampInner.className = "ticket-card__stamp-inner";
    stampInner.append(createStampText("ticket-card__stamp-voted", "VOTED"));
    stamp.appendChild(stampInner);
    if (personalActions) stub.appendChild(personalActions);
    extras.forEach(node => stub.appendChild(node));
    card.append(perforation, stub);
    card.appendChild(stamp);

    const innerBorder = document.createElement("span");
    innerBorder.className = "ticket-card__inner-border";
    innerBorder.setAttribute("aria-hidden", "true");
    card.appendChild(innerBorder);

    card.setSelected = selected => {
      card.classList.toggle("selected", Boolean(selected));
      card.classList.toggle("ticket-card--selected", Boolean(selected));
      card.setAttribute("aria-pressed", String(Boolean(selected)));
    };
    legacySelectionState.set(card, card.classList.contains("selected"));
    card.addEventListener("click", () => Promise.resolve().then(() => syncLegacySelection(card, name, false)));
    card.addEventListener("keydown", event => {
      if (event.target !== card || event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      card.click();
    });
    observeCutPosition(card, perforation);
    return card;
  }

  const legacySelectionState = new WeakMap();

  function syncLegacySelection(card, name, animate) {
    const selected = card.classList.contains("selected");
    const wasSelected = legacySelectionState.get(card);
    card.classList.toggle("ticket-card--selected", selected);
    card.setAttribute("aria-pressed", String(selected));
    card.setAttribute("aria-label", `${name}${selected ? " · 선택됨" : " · 후보 선택"}`);
    if (animate && selected && wasSelected === false && !global.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      card.classList.remove("ticket-card--stamp-animate");
      void card.offsetWidth;
      card.classList.add("ticket-card--stamp-animate");
      global.setTimeout(() => card.classList.remove("ticket-card--stamp-animate"), 260);
    }
    legacySelectionState.set(card, selected);
  }

  function createStampText(className, text) {
    const node = document.createElement("span");
    node.className = className;
    node.textContent = String(text ?? "");
    return node;
  }

  function observeCutPosition(card, perforation) {
    const sync = () => {
      if (!card.isConnected) return;
      const cardRect = card.getBoundingClientRect();
      const cutRect = perforation.getBoundingClientRect();
      if (cardRect.height && cutRect.top >= cardRect.top) {
        card.style.setProperty("--ticket-cut-y", `${cutRect.top - cardRect.top}px`);
      }
    };
    if (typeof global.ResizeObserver === "function") {
      const observer = new global.ResizeObserver(sync);
      observer.observe(card);
      observer.observe(perforation);
      card.ticketCutObserver = observer;
    }
    global.requestAnimationFrame?.(sync);
  }

  function installTicketCardObserver() {
    if (!document.body?.classList.contains("nominate-ui") || typeof global.MutationObserver !== "function") return;
    document.body.dataset.ticketPage = global.location.pathname.split("/").filter(Boolean).at(-1)?.replace(/\.html$/i, "").toLowerCase() || "nominate";
    const selector = ".card:not(.ticket-card), .song-card:not(.ticket-card), .step2-song-card:not(.ticket-card), .step2-original-card:not(.ticket-card), .step2-char-card:not(.ticket-card), .step2-cv-card:not(.ticket-card), .step2-director-card:not(.ticket-card), .anime-item:not(.ticket-card), .anime-card:not(.ticket-card), .couple-card:not(.ticket-card), .ost-nominee-card:not(.ticket-card), .meme-card:not(.ticket-card)";
    const process = root => {
      if (!(root instanceof Element)) return;
      if (root.matches(selector)) decorateExistingTicketCard(root);
      root.querySelectorAll(selector).forEach(decorateExistingTicketCard);
    };
    process(document.body);
    const observer = new global.MutationObserver(records => {
      records.forEach(record => {
        if (record.type === "attributes" && record.target instanceof HTMLElement && record.target.dataset.ticketReady === "true") {
          syncLegacySelection(record.target, record.target.dataset.ticketName || record.target.getAttribute("aria-label")?.replace(/ · (?:선택됨|후보 선택)$/, "") || "후보", true);
          return;
        }
        record.addedNodes.forEach(process);
      });
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  global.CATEGORY_CONFIG = CATEGORY_CONFIG;
  global.createTicketCard = createTicketCard;
  global.decorateExistingTicketCard = decorateExistingTicketCard;
  installTicketCardObserver();
})(window);
