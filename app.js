(() => {
  "use strict";

  const C = window.AARNA_CONTENT;
  const app = document.getElementById("app");
  const topbar = document.getElementById("topbar");
  const progressEl = document.getElementById("journeyProgress");
  const travellers = document.getElementById("travellers");
  const travellerPair = document.getElementById("travellerPair");
  const travellerBubble = document.getElementById("travellerBubble");
  const dock = document.getElementById("musicDock");
  const audio = document.getElementById("persistentAudio");
  const voiceAudio = document.getElementById("voiceAudio");
  const toastEl = document.getElementById("toast");

  const planets = C.planets;

  const initialState = {
    entered: false,
    completed: [],
    openWorld: false,
    musicVisited: false,
    mapIntroSeen: false,
    wrongTries: 0,
    failedQuizAttempts: 0,
    likedPoems: []
  };
  let state = readState();
  let route = "login";
  let currentTrack = 0;
  let isMuted = false;
  let audioWasPlaying = false;
  let ducked = false;
  let toastTimer = 0;
  let quizTimer = 0;
  let quizState = null;
  let reasonIndex = 0;
  let reasonOrder = [];
  let suppressMapClick = false;
  let focusSiriusMap = false;
  let currentModal = null;
  let mapIntroIndex = 0;
  let lastTravellerRoute = "";
  let travellerBubbleTimer = 0;
  let overlayCollisionFrame = 0;
  let finalStage = "intro";
  let finalPartIndex = 0;
  let reasonClosingShown = false;
  let birthdayRevealTimer = 0;
  let birthdayRevealReady = false;

  function readState() {
    try {
      const raw = localStorage.getItem("aarna-universe-progress-v1");
      if (!raw) return { ...initialState };
      const saved = JSON.parse(raw);
      return {
        ...initialState,
        ...saved,
        failedQuizAttempts: Math.max(0, Number(saved.failedQuizAttempts) || 0),
        completed: Array.isArray(saved.completed) ? saved.completed.filter(id => planets.some(p => p.id === id)) : [],
        likedPoems: Array.isArray(saved.likedPoems) ? saved.likedPoems.filter(id => C.poems.some(poem => poem.id === id)).slice(0, 1) : []
      };
    } catch (_) {
      return { ...initialState };
    }
  }

  function saveState() {
    try { localStorage.setItem("aarna-universe-progress-v1", JSON.stringify(state)); } catch (_) { /* Private browsing or storage limits: this visit still works. */ }
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  }

  function copyBlock(text, extra = "") {
    const isPrompt = /^\[.*\]$/.test(String(text ?? "").trim());
    if (isPrompt) return "";
    const label = "";
    let safeText = esc(text);
    if (extra.includes("paper-copy") && !isPrompt) safeText = safeText.replace(/\b(Radha Rani|My Sirius|Your Sirius|I promise|Always|Thank you)\b/gi, "<strong>$1</strong>");
    return `<p class="${isPrompt ? "placeholder-copy " : ""}${extra}">${label}${label ? "<br>" : ""}${safeText}</p>`;
  }

  function itemAt(id) { return planets.find(item => item.id === id); }
  function isDone(id) { return state.completed.includes(id); }
  function isUnlocked(id) {
    if (state.openWorld) return true;
    const index = planets.findIndex(item => item.id === id);
    return index >= 0 && index <= state.completed.length;
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 2900);
  }

  function setRoute(next) {
    if (next !== "planet:game") {
      window.clearInterval(quizTimer);
      quizTimer = 0;
    }
    route = next;
    render();
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function initShell() {
    const enteredRoute = "map";
    if (state.entered) route = enteredRoute;
    topbar.hidden = !state.entered;
    dock.hidden = !state.entered || (!state.musicVisited && route !== "map");
    const dockButtons = ["previousTrack", "playToggle", "nextTrack"].map(id => document.getElementById(id));
    dockButtons.forEach(button => { if (button) button.disabled = !C.tracks?.length; });
    if (!C.tracks?.length) {
      document.getElementById("dockTitle").textContent = "Choose a song";
      document.getElementById("dockArtist").textContent = "A little soundtrack for us";
    }
    travellers.hidden = !state.entered;
    if (state.entered) {
      refreshProgress();
      if (state.musicVisited) loadTrack(currentTrack, false);
    }
  }

  function showLoading() {
    app.innerHTML = `<section class="screen login-screen" aria-label="Loading our universe"><div class="login-orbit"></div><div class="login-content"><span class="screen-kicker">A LITTLE UNIVERSE · MADE FOR YOU</span><h1 class="display">A Universe just for You</h1><div class="traveller-pair loading-pair" aria-hidden="true"><div class="traveller"><span class="traveller-art">✦</span></div><div class="traveller girl-traveller"><span class="traveller-art">✧</span></div></div><p class="body-copy">Gathering a few stars for you…</p></div></section>`;
  }

  function render() {
    const hasEntered = state.entered;
    topbar.hidden = !hasEntered;
    dock.hidden = !hasEntered || (!state.musicVisited && route !== "map");
    const dockButtons = ["previousTrack", "playToggle", "nextTrack"].map(id => document.getElementById(id));
    dockButtons.forEach(button => { if (button) button.disabled = !C.tracks?.length || !state.musicVisited; });
    travellers.hidden = !hasEntered;
    if (hasEntered) refreshProgress();
    if (hasEntered) updateTravellers();
    if (route === "login") renderLogin();
    else if (route === "intro") renderIntro();
    else if (route === "map") renderMap();
    else if (route.startsWith("planet:")) renderPlanet(route.slice(7));
    else renderLogin();
    scheduleOverlayCollisionCheck();
  }

  function updateTravellers() {
    const routeChanged = route !== lastTravellerRoute;
    lastTravellerRoute = route;
    const standing = route === "map";
    const boySrc = standing ? C.travellers.boyStanding : C.travellers.boySitting;
    const girlSrc = standing ? C.travellers.girlStanding : C.travellers.girlSitting;
    const art = (src, symbol, label) => src
      ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" title="${label}">`
      : `<span class="traveller-art">${symbol}</span>`;
    travellerPair.innerHTML = `<button class="traveller boy-traveller ${boySrc ? "has-image" : ""}" type="button" data-action="traveller-pop" aria-label="Show character"><span>${art(boySrc, "✦", "Boy traveller")}</span></button><button class="traveller girl-traveller ${girlSrc ? "has-image" : ""}" type="button" data-action="traveller-pop" aria-label="Show character"><span>${art(girlSrc, "✧", "Girl traveller")}</span></button>`;
    travellerPair.classList.remove("traveller-intro-active", "traveller-intro-boy", "traveller-intro-girl", "traveller-intro-both");
    if (route === "map" && !state.mapIntroSeen) {
      const introStage = ["boy", "girl", "both"][mapIntroIndex] || "both";
      travellerPair.classList.add("traveller-intro-active", `traveller-intro-${introStage}`);
      travellerBubble.innerHTML = `<button class="traveller-intro-line" type="button" data-action="map-intro-next">${esc(C.mapIntroLines[mapIntroIndex])}<small>Tap to continue</small></button>`;
      window.clearTimeout(travellerBubbleTimer);
      travellers.classList.remove("traveller-bubble-hidden");
    } else {
      travellerPair.classList.remove("traveller-intro-active");
      const mapLine = route === "map" ? (state.openWorld ? C.travellerBubbles.mapOpen : C.travellerBubbles.map) : "";
      travellerBubble.innerHTML = `<span>${esc(mapLine || C.travellerBubbles[route] || "I’m right here with you.")}</span>`;
      const mapBubbleDuration = route === "map" && state.mapIntroSeen && matchMedia("(max-width: 680px)").matches ? 4200 : 0;
      showTravellerBubble(route.startsWith("planet:") ? 4200 : mapBubbleDuration);
    }
    if (routeChanged && !(route === "map" && !state.mapIntroSeen)) {
      travellerPair.classList.remove("traveller-arriving");
      void travellerPair.offsetWidth;
      travellerPair.classList.add("traveller-arriving");
      window.setTimeout(() => travellerPair.classList.remove("traveller-arriving"), 1050);
    }
  }

  function showTravellerBubble(duration = 5000) {
    window.clearTimeout(travellerBubbleTimer);
    travellers.classList.remove("traveller-bubble-hidden");
    travellerBubble.classList.remove("traveller-bubble-enter");
    void travellerBubble.offsetWidth;
    travellerBubble.classList.add("traveller-bubble-enter");
    if (duration > 0) {
      travellerBubbleTimer = window.setTimeout(() => {
        travellerBubble.classList.remove("traveller-bubble-enter");
        travellers.classList.add("traveller-bubble-hidden");
      }, duration);
    }
    scheduleOverlayCollisionCheck();
  }

  function dismissTravellerBubble() {
    window.clearTimeout(travellerBubbleTimer);
    travellerBubble.classList.remove("traveller-bubble-enter");
    travellers.classList.add("traveller-bubble-hidden");
  }

  function overlaps(first, second, margin = 5) {
    return first.left < second.right + margin && first.right > second.left - margin &&
      first.top < second.bottom + margin && first.bottom > second.top - margin;
  }

  function scheduleOverlayCollisionCheck() {
    if (overlayCollisionFrame) return;
    overlayCollisionFrame = window.requestAnimationFrame(() => {
      overlayCollisionFrame = 0;
      const controls = Array.from(app.querySelectorAll("button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]"))
        .map(element => ({ element, rect: element.getBoundingClientRect() }))
        .filter(({ rect }) => rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth);
      const dockRect = dock.getBoundingClientRect();
      const dockBlocked = !dock.hidden && route !== "map" && controls.some(({ rect }) => overlaps(dockRect, rect));
      dock.classList.toggle("overlay-collision-hidden", dockBlocked);

      if (travellers.hidden || travellers.classList.contains("traveller-bubble-hidden")) return;
      const bubbleRect = travellerBubble.getBoundingClientRect();
      const completionReached = controls.some(({ element }) => element.closest(".completion-row"));
      if (completionReached || controls.some(({ rect }) => overlaps(bubbleRect, rect))) dismissTravellerBubble();
    });
  }

  function refreshProgress() {
    const currentId = route.startsWith("planet:") ? route.slice(7) : "";
    progressEl.innerHTML = planets.map((item, index) => {
      const done = isDone(item.id);
      const unlocked = isUnlocked(item.id) || done;
      const current = currentId === item.id;
      return `<button class="progress-star ${done ? "done" : ""} ${current ? "current" : ""}" type="button" aria-label="${esc(item.name)}${done ? ", complete" : unlocked ? "" : ", coming up"}" title="${esc(item.name)}" ${unlocked ? `data-action="progress-go" data-id="${item.id}"` : "disabled"}>✦</button>`;
    }).join("");
  }

  function renderLogin() {
    app.innerHTML = `<section class="screen login-screen no-dock">
      <div class="login-orbit" aria-hidden="true"><i class="login-star one"></i><i class="login-star two"></i><i class="login-star three"></i></div>
      <div class="login-content">
        <span class="screen-kicker">A LITTLE UNIVERSE · MADE FOR YOU</span>
        <h1 class="display">A Universe just for You</h1>
        <div class="gold-rule"></div>
        <p class="login-question">Who's the Sweetest?</p>
        <div class="login-entry" role="group" aria-label="Enter your answer">
          <input id="answerInput" class="answer-input" type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="You know the answer" aria-label="Your answer">
          <button id="answerButton" class="primary-button" type="button" data-action="login">Come on in</button>
        </div>
        <p class="login-message" id="loginMessage" aria-live="polite"></p>
        <p class="login-foot">13 December · A little sky of your own</p>
      </div>
    </section>`;
    const input = document.getElementById("answerInput");
    input?.addEventListener("keydown", event => { if (event.key === "Enter") checkLogin(); });
    input?.addEventListener("focus", () => window.setTimeout(() => input.scrollIntoView({ block: "center", behavior: "smooth" }), 250), { once: true });
    input?.focus({ preventScroll: true });
    if (/Instagram|FBAN|FBAV|Messenger|Line\/|Twitter|TikTok|Telegram/i.test(navigator.userAgent)) {
      const note = document.createElement("p"); note.className = "in-app-browser-note";
      note.textContent = "Best opened in Safari: tap ••• then Open in Browser.";
      document.querySelector(".login-content")?.append(note);
    }
  }

  function normalizeAnswer(value) {
    return String(value).normalize("NFKD").toLowerCase().replace(/[\s\p{P}\p{S}\p{M}]/gu, "");
  }

  function checkLogin() {
    const input = document.getElementById("answerInput");
    const message = document.getElementById("loginMessage");
    if (!input || !message) return;
    const answer = normalizeAnswer(input.value);
    if (answer === "aarna") { message.textContent = "Who's gonna put the 'My'"; input.value = ""; return; }
    if (answer === "myaarna") { message.textContent = "Voh to Hai hi, but today's your day, answer again"; input.value = ""; return; }
    if (answer === "radha") { message.textContent = "You missing something"; input.value = ""; return; }
    if (["radharani", "radharaani", "radherani", "radhrani", "radharanii"].includes(answer)) {
      state.entered = true;
      saveState();
      setRoute("intro");
      return;
    }
    state.wrongTries += 1;
    saveState();
    input.classList.remove("shake");
    void input.offsetWidth;
    input.classList.add("shake");
    message.textContent = state.wrongTries >= 3 ? "Hint: the name I gave you. Do words ka." : "Not quite. Try again.";
    input.select();
  }

  function renderIntro() {
    const video = C.introVideo ? `<video id="introVideo" controls playsinline preload="metadata" ${C.introPoster ? `poster="${esc(C.introPoster)}"` : ""}><source src="${esc(C.introVideo)}" type="video/mp4"></video>` : "";
    app.innerHTML = `<section class="screen intro-screen">
      <div class="content-wrap">
        <span class="screen-kicker">MADE WITH LOVE · ${esc(C.birthdayDate.toUpperCase())}</span>
        <h1 class="display">${esc(C.intro.title)}</h1>
        <p class="body-copy intro-note">${esc(C.intro.note)}</p>
        <div class="video-frame" aria-label="A little video for you">${video}</div>
        <div class="button-row"><button class="primary-button" type="button" data-action="journey">Start our journey <span aria-hidden="true">→</span></button></div>
        <p class="small-note">${esc(C.intro.foot)}</p>
      </div>
    </section>`;
    bindMediaDucking();
  }

  const mapPositions = [
    { x: 190, y: 175 }, { x: 900, y: 365 }, { x: 340, y: 575 }, { x: 965, y: 790 },
    { x: 625, y: 1085 }, { x: 965, y: 1280 }, { x: 255, y: 1500 }, { x: 930, y: 1740 },
    { x: 475, y: 1975 }
  ];

  // J2000 sky positions (right ascension in hours, declination in degrees),
  // laid out as the traditional stick figures shown in IAU constellation charts.
  const constellationDefs = [
    { name: "Ursa Major · Big Dipper", center: [420, 385, 16, 12.4, 55.7], stars: [
      ["Dubhe",11.0621,61.7508,1.8],["Merak",11.0307,56.3824,2.4],["Phecda",11.8972,53.6948,2.4],
      ["Megrez",12.2571,57.0326,3.3],["Alioth",12.9005,55.9598,1.8],["Mizar",13.3987,54.9254,2.2],["Alkaid",13.7923,49.3133,1.9]
    ], lines: [[0,1,2,3,0],[3,4,5,6]], lit: () => isDone("first") },
    { name: "Orion", center: [175, 867, 19, 5.605, -1.15], stars: [
      ["Betelgeuse",5.9195,7.4071,0.5],["Bellatrix",5.4183,6.3497,1.6],["Meissa",5.5856,9.9342,3.4],
      ["Alnitak",5.6793,-1.9435,1.8],["Alnilam",5.6036,-1.2019,1.7],["Mintaka",5.5334,-0.2991,2.2],
      ["Rigel",5.2428,-8.2016,0.1],["Saiph",5.7959,-9.6696,2.1],["Hatysa",5.5906,-5.91,2.8]
    ], lines: [[2,0,3,4,5,1,2],[3,7,6,5],[4,8]], lit: () => isDone("music") },
    { name: "Cassiopeia", center: [850, 520, 18, 1.0, 60], stars: [
      ["Caph",0.1529,59.1498,2.3],["Schedar",0.6751,56.5373,2.2],["Gamma Cassiopeiae",0.9451,60.7167,2.2],
      ["Ruchbah",1.4303,60.2353,2.7],["Segin",1.9066,63.6701,3.4]
    ], lines: [[0,1,2,3,4]], lit: () => isDone("jokes") },
    { name: "Scorpius", center: [190, 1325, 11.5, 16.55, -31.5], stars: [
      ["Graffias",16.0906,-19.8054,2.6],["Dschubba",16.0056,-22.6217,2.3],["Pi Scorpii",15.9809,-26.1141,2.9],
      ["Antares",16.4901,-26.432,1.1],["Sigma Scorpii",16.3531,-25.5928,2.9],["Tau Scorpii",16.5981,-28.216,2.8],
      ["Epsilon Scorpii",16.8361,-34.2932,2.3],["Mu Scorpii",16.8645,-38.0474,3.0],["Zeta Scorpii",17.5127,-42.9978,3.6],
      ["Eta Scorpii",17.2028,-43.2392,3.3],["Sargas",17.6219,-42.9978,1.9],["Shaula",17.5601,-37.1038,1.6],["Lesath",17.5131,-37.2958,2.7]
    ], lines: [[1,0,2,4,3,5,6,7,8,9,10,11,12]], lit: () => isDone("gallery") },
    { name: "Cygnus · Northern Cross", center: [810, 965, 14, 20.3, 37], stars: [
      ["Deneb",20.6905,45.2803,1.3],["Sadr",20.3705,40.2567,2.2],["Gienah",20.7701,33.9703,2.5],
      ["Albireo",19.512,27.9597,3.1],["Delta Cygni",19.7496,45.1308,2.9]
    ], lines: [[0,1,3],[1,2],[1,4]], lit: () => isDone("game") },
    { name: "Sagittarius · Teapot", center: [900, 1510, 19, 18.65, -29], stars: [
      ["Kaus Borealis",18.4662,-25.4217,2.8],["Nunki",18.9211,-26.2967,2.0],["Tau Sagittarii",19.1157,-27.67,3.3],
      ["Ascella",19.0435,-29.88,2.6],["Kaus Australis",18.4029,-34.3846,1.8],["Kaus Media",18.3499,-29.828,2.7],
      ["Alnasl",18.0968,-30.424,3.0]
    ], lines: [[0,1,2,3,4,5,6,0],[1,3]], lit: () => isDone("why") },
    { name: "Gemini", center: [525, 1775, 16, 7.0, 24], stars: [
      ["Castor",7.5767,31.8883,1.6],["Pollux",7.7553,28.0262,1.2],["Mebsuta",6.7322,25.1311,3.1],
      ["Alhena",6.6285,16.3993,1.9],["Wasat",7.3354,21.9823,3.5],["Tejat",6.3827,22.5136,2.9],["Propus",6.247,22.5068,3.3]
    ], lines: [[0,2,4,3],[1,4,5,6],[0,1]], lit: () => isDone("letters") },
    { name: "Lyra", center: [610, 1335, 22, 18.8, 36], stars: [
      ["Vega",18.6156,38.7837,0.0],["Zeta Lyrae",18.746,37.605,4.3],["Sheliak",18.8347,33.3627,3.5],
      ["Sulafat",18.9824,32.6896,3.2],["Delta Lyrae",18.908,36.898,4.2],["Epsilon Lyrae",18.738,39.67,4.7]
    ], lines: [[0,5,4,1,2,3,4]], lit: () => isDone("mushaira") }
  ];

  function constellationMarkup(group) {
    const [centerX, centerY, scale, centerRa, centerDec] = group.center;
    const raScale = 15 * Math.cos(centerDec * Math.PI / 180);
    const projected = group.stars.map(([name, ra, dec, magnitude]) => ({
      name, magnitude,
      x: centerX - (ra - centerRa) * raScale * scale,
      y: centerY - (dec - centerDec) * scale
    }));
    const paths = group.lines.map(indices => `<polyline points="${indices.map(index => `${projected[index].x.toFixed(1)},${projected[index].y.toFixed(1)}`).join(" ")}"/>`).join("");
    const dots = projected.map(star => `<circle cx="${star.x.toFixed(1)}" cy="${star.y.toFixed(1)}" r="${Math.max(1.3, Math.min(2.35, 2.7 - star.magnitude * .35)).toFixed(1)}"><title>${star.name}</title></circle>`).join("");
    return `<g class="local-constellation ${group.lit() ? "lit" : ""}" aria-label="${group.name}">${paths}${dots}</g>`;
  }

  function mapBackgroundStars() {
    let seed = 8675309;
    const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    return Array.from({ length: 190 }, () => {
      const x = 24 + random() * 1050;
      const y = 36 + random() * 1975;
      const radius = .65 + random() * .85;
      const opacity = .12 + random() * .19;
      return `<circle class="map-background-star" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius.toFixed(1)}" opacity="${opacity.toFixed(2)}"/>`;
    }).join("");
  }

  function renderMap() {
    const pts = mapPositions;
    const path = pts.slice(1).reduce((route, point, index) => {
      const previous = pts[index];
      const middleX = (previous.x + point.x) / 2;
      const deltaY = point.y - previous.y;
      const bends = [215, -280, 310, -210, 250, -315, 300, -245];
      const bend = bends[index];
      return `${route} C ${middleX + bend} ${previous.y + deltaY * .3} ${middleX + bend} ${previous.y + deltaY * .7} ${point.x} ${point.y}`;
    }, `M ${pts[0].x} ${pts[0].y}`);
    const lastIndex = planets.length - 1;
    const litSegments = Math.min(state.completed.length + (state.openWorld ? 1 : 0), lastIndex);
    const routePercent = Math.max(0, Math.min(100, (litSegments / lastIndex) * 100));
    const nodes = planets.map((item, index) => {
      const unlocked = isUnlocked(item.id);
      const done = isDone(item.id);
      const current = !state.openWorld && index === Math.min(state.completed.length, lastIndex) && unlocked;
      const lockText = done ? "Journey complete" : unlocked ? item.id === "final" ? "A few words for you" : "Your next little stop" : "Coming up";
      const ring = ["music", "letters", "mushaira"].includes(item.id) ? '<i class="sphere-ring"></i>' : "";
      const moon = item.id === "jokes" ? '<i class="planet-moon"></i>' : "";
      const cloud = ["first", "gallery", "why"].includes(item.id) ? '<i class="sphere-clouds"></i>' : "";
      return `<button type="button" class="map-node ${unlocked ? "unlocked" : "locked"} ${done ? "done" : ""} ${current ? "current" : ""}" style="left:${pts[index].x}px;top:${pts[index].y}px" data-action="open-node" data-id="${item.id}" ${unlocked ? "" : "disabled"} aria-label="${esc(item.name)}${unlocked ? "" : ", coming up"}">
        <span class="planet-sphere ${item.type}">${cloud}${ring}${moon}</span><span class="node-label">${esc(item.name)}</span><span class="node-subtitle">${esc(item.subtitle)}</span><span class="node-state">${esc(lockText)}</span>
      </button>`;
    }).join("");
    const stars = pts.map((p, i) => `<circle cx="${p.x}" cy="${p.y}" r="${i === lastIndex ? 3.5 : 2.5}" class="constellation-dot ${state.completed.length >= i + 1 || state.openWorld ? "lit" : ""}"/>`).join("");
    const constellationShapes = constellationDefs.map(constellationMarkup).join("");
    const alignment = '<path class="orion-sirius-alignment" d="M 175 867 L 557 867"/>';
    app.innerHTML = `<section class="screen map-screen">
      <div class="map-heading"><h1 class="section-heading">${esc(C.mapTitle)}</h1><p>${state.openWorld ? "The whole sky is yours to wander." : esc(C.mapSubtitle)}</p></div>
      <div class="map-viewport" id="mapViewport" aria-label="A map of a universe just for you">
        <div class="map-world" id="mapWorld">
          <svg class="map-route" viewBox="0 0 1100 2050" aria-hidden="true"><defs><linearGradient id="routeGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#efd8ad"/><stop offset="1" stop-color="#bd9b73"/></linearGradient></defs><path class="route-base" d="${path}" pathLength="1000"/><path class="route-lit" d="${path}" pathLength="1000" stroke-dasharray="${routePercent * 10} 1000"/><g class="map-constellation">${mapBackgroundStars()}${stars}${alignment}${constellationShapes}</g></svg>
          ${nodes}
          ${state.openWorld ? '<button class="secret-star" type="button" data-action="secret" style="left:540px;top:850px" aria-label="A bright star: Your Sirius, always">✦</button><button class="secret-star extra-secret" type="button" data-action="secret-line" data-index="0" style="left:165px;top:1110px" aria-label="A little hidden star">✧</button><button class="secret-star extra-secret" type="button" data-action="secret-line" data-index="1" style="left:890px;top:610px" aria-label="A little hidden star">✧</button>' : ""}
        </div>
        ${state.openWorld ? '<button class="shooting-star" type="button" data-action="shooting" aria-label="A shooting star">✦</button>' : ""}
        <div class="map-controls"><button type="button" class="map-control" data-action="zoom-in" aria-label="Zoom in">+</button><button type="button" class="map-control" data-action="zoom-out" aria-label="Zoom out">−</button><button type="button" class="map-control" data-action="recenter" aria-label="Recenter map">⌖</button></div>
      </div>
    </section>`;
    bindMapCamera();
  }

  function bindMapCamera() {
    const viewport = document.getElementById("mapViewport");
    const world = document.getElementById("mapWorld");
    if (!viewport || !world) return;
    const size = () => ({ w: viewport.clientWidth, h: viewport.clientHeight });
    const preferred = Math.min(state.completed.length, planets.length - 1);
    let scale = Math.min(size().w / 700, 0.61);
    scale = Math.max(0.39, scale);
    const focusPoint = focusSiriusMap ? { x: 557, y: 867 } : mapPositions[preferred];
    focusSiriusMap = false;
    let offsetX = size().w / 2 - focusPoint.x * scale;
    let offsetY = size().h * .38 - focusPoint.y * scale;
    const apply = () => { world.style.transform = `translate(${offsetX}px,${offsetY}px) scale(${scale})`; };
    apply();
    const pointers = new Map();
    let drag = null;
    let pinch = null;
    const midpoint = (first, second) => ({ x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 });
    const pointerDistance = (first, second) => Math.hypot(second.x - first.x, second.y - first.y);
    const setManualPan = active => {
      viewport.classList.toggle("dragging", active);
      world.classList.toggle("manual-pan", active);
    };
    const beginDrag = (pointerId, point) => {
      drag = { pointerId, x: point.x, y: point.y, ox: offsetX, oy: offsetY };
      pinch = null;
      setManualPan(true);
    };
    const beginPinch = () => {
      const [first, second] = Array.from(pointers.values());
      const center = midpoint(first, second);
      pinch = {
        distance: Math.max(pointerDistance(first, second), 1),
        scale,
        worldX: (center.x - offsetX) / scale,
        worldY: (center.y - offsetY) / scale
      };
      drag = null;
      suppressMapClick = true;
      setManualPan(true);
    };
    viewport.addEventListener("pointerdown", event => {
      if (pointers.size === 0 && event.target.closest("button")) return;
      if (pointers.size >= 2) return;
      const bounds = viewport.getBoundingClientRect();
      const point = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      pointers.set(event.pointerId, point);
      viewport.setPointerCapture(event.pointerId);
      if (pointers.size === 1) beginDrag(event.pointerId, point);
      else beginPinch();
    });
    viewport.addEventListener("pointermove", event => {
      if (!pointers.has(event.pointerId)) return;
      const bounds = viewport.getBoundingClientRect();
      const point = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      pointers.set(event.pointerId, point);
      if (pinch && pointers.size === 2) {
        const [first, second] = Array.from(pointers.values());
        const center = midpoint(first, second);
        const nextScale = Math.max(.3, Math.min(.85, pinch.scale * pointerDistance(first, second) / pinch.distance));
        scale = nextScale;
        offsetX = center.x - pinch.worldX * scale;
        offsetY = center.y - pinch.worldY * scale;
        suppressMapClick = true;
        apply();
        return;
      }
      if (!drag || drag.pointerId !== event.pointerId) return;
      const dx = point.x - drag.x;
      const dy = point.y - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) suppressMapClick = true;
      offsetX = drag.ox + dx;
      offsetY = drag.oy + dy;
      apply();
    });
    const endPointer = event => {
      if (!pointers.has(event.pointerId)) return;
      pointers.delete(event.pointerId);
      if (pointers.size === 1) {
        const [pointerId, point] = Array.from(pointers.entries())[0];
        beginDrag(pointerId, point);
        return;
      }
      if (pointers.size === 0) {
        drag = null;
        pinch = null;
        setManualPan(false);
        window.setTimeout(() => { suppressMapClick = false; }, 100);
      }
    };
    viewport.addEventListener("pointerup", endPointer);
    viewport.addEventListener("pointercancel", endPointer);
    viewport.dataset.camera = "ready";
    window.mapZoom = direction => {
      const old = scale;
      scale = Math.max(.3, Math.min(.85, scale + direction * .08));
      const center = size();
      const ratio = scale / old;
      offsetX = center.w / 2 - (center.w / 2 - offsetX) * ratio;
      offsetY = center.h / 2 - (center.h / 2 - offsetY) * ratio;
      apply();
    };
    window.mapRecenter = () => {
      const target = Math.min(state.completed.length, planets.length - 1);
      offsetX = size().w / 2 - mapPositions[target].x * scale;
      offsetY = size().h * .38 - mapPositions[target].y * scale;
      apply();
    };
  }

  function planetIntro(id) {
    return C.planetIntros[id] || "";
  }

  function renderPlanet(id) {
    const item = itemAt(id);
    if (!item) return setRoute("map");
    if (!isUnlocked(id)) return setRoute("map");
    if (id === "why") { reasonIndex = 0; reasonClosingShown = false; reasonOrder = Array.from({ length: C.reasons.length }, (_, index) => index).sort(() => Math.random() - .5); }
    if (id === "music" && !state.musicVisited) {
      state.musicVisited = true;
      saveState();
      dock.hidden = false;
    }
    let content = "";
    if (id === "first") content = `<div class="timeline">${C.timeline.map(event => `<article class="timeline-item"><span class="timeline-date">${esc(event.date)}</span><h3>${esc(event.title)}</h3>${copyBlock(event.text)}</article>`).join("")}</div>`;
    if (id === "music") content = `<div class="track-layout"><div class="album-art" id="albumArt" aria-label="Track ${currentTrack + 1}"><span class="album-number" id="albumTrackNumber">${currentTrack + 1}</span><span class="album-title">NOW PLAYING</span></div><div>${C.tracks.length ? `<div class="track-list">${C.tracks.map((track, index) => `<button class="track-row ${index === 2 ? "featured" : ""} ${index === currentTrack ? "selected" : ""}" type="button" data-action="select-track" data-index="${index}" aria-pressed="${index === currentTrack}" aria-label="Play track ${index + 1}: ${esc(track.title)}"><span class="track-number"><span>${index + 1}</span></span><span class="track-copy"><span class="track-title">${esc(track.title)}</span>${index === 2 ? '<span class="featured-tag">Our First Song</span>' : ""}<span class="track-note">${esc(track.artist)}</span></span><span class="track-indicator" aria-hidden="true">${index === currentTrack && !audio.paused ? "♫" : "▶"}</span></button>`).join("")}</div><p class="small-note">Choose any song to play it. The player stays with you as you explore.</p>` : ""}</div></div>`;
    if (id === "jokes") content = `<div class="joke-grid">${C.jokes.map(joke => `<article class="joke-card"><h3>${esc(joke.title)}</h3>${copyBlock(joke.text)}</article>`).join("")}</div><article class="radha-moon-card"><span class="radha-moon" aria-hidden="true"></span><h3>${esc(C.radhaStoryTitle)}</h3>${copyBlock(C.radhaStory)}</article>`;
    if (id === "gallery") { const order = [3, 1, 5, 0, 6, 2, 4]; content = `<div class="gallery-field">${order.map(index => ({ photo: C.gallery[index], index })).map(({ photo, index }) => `<button class="gallery-card" style="--tilt:${index % 2 ? "2.1deg" : "-2.4deg"}" type="button" data-action="photo" data-index="${index}" aria-label="Open photo: ${esc(photo.caption)}"><span class="photo-placeholder ${esc(photo.tone || "rose")}">${photo.image ? `<img loading="lazy" width="800" height="960" src="${esc(photo.image)}" alt="" decoding="async">` : `<span class="placeholder-symbol">✧</span>`}</span><span class="gallery-caption">${esc(photo.caption)}</span></button>`).join("")}</div>`; }
    if (id === "game") content = `<section class="quiz-card card-glass" id="quizCard" aria-live="polite"></section><p class="game-status" id="gameStatus" aria-live="polite">Your quiz is waiting.</p>`;
    if (id === "why") content = `<div class="reasons-list" id="reasonsList"><span class="reason-counter" id="reasonCounter">1 / ${C.reasons.length} · One of the little things I love about you</span><p class="reason-text" id="reasonText">${esc(C.reasons[reasonOrder[0]])}</p><button type="button" class="secondary-button" data-action="next-reason">One more reason →</button><p class="reason-closing" id="reasonClosing" hidden>${esc(C.reasonsClosing)}</p></div>`;
    if (id === "letters") content = `<div class="letter-grid paper-letter-grid">${C.letters.map(letter => paperLetter(letter.title, letter.text)).join("")}</div>`;
    if (id === "mushaira") content = `<div class="poetry-grid">${C.poems.map(poem => `<article class="paper-letter poem-paper"><span class="paper-date">A PIECE FOR YOU</span><h3>${esc(poem.title)}</h3>${copyBlock(poem.text, "paper-copy poem-copy")}<p class="paper-signoff">${esc(poem.signoff)}</p><button class="poem-like ${state.likedPoems.includes(poem.id) ? "liked" : ""}" type="button" data-action="like-poem" data-id="${esc(poem.id)}" aria-pressed="${state.likedPoems.includes(poem.id)}">${state.likedPoems.includes(poem.id) ? "♥ Her favorite" : "♡ Make this a favorite"}</button></article>`).join("")}</div>`;
    if (id === "final") content = renderFinalContent();
    const done = isDone(id);
    const completion = id === "game" || (id === "final" && finalStage !== "letters") ? "" : `<div class="completion-row"><button class="${id === "final" || !done ? "primary-button" : "secondary-button"}" type="button" data-action="complete" data-id="${id}">${id === "final" ? "Finish This Journey" : done ? "Return to the map" : "Keep this memory ✦"}</button></div>`;
    app.innerHTML = `<section class="screen planet-screen"><div class="content-wrap"><header class="content-head"><span class="screen-kicker">${esc(item.subtitle.toUpperCase())} · ${String(planets.findIndex(p=>p.id===id)+1).padStart(2,"0")} / ${String(planets.length).padStart(2,"0")}</span><h1 class="section-heading">${esc(item.name)}</h1>${planetIntro(id) && id !== "game" ? `<p class="section-lede">${esc(planetIntro(id))}</p>` : ""}</header><div>${content}</div>${completion}</div></section>`;
    if (id === "game") {
      quizState = { index: 0, score: 0, timeLeft: C.quizSeconds, locked: false, started: false };
      renderQuizIntro();
    }
    if (id === "music") { loadTrack(currentTrack, false); updateAlbumArt(); }
    document.querySelectorAll(".gallery-card img").forEach(image => image.addEventListener("error", () => image.closest(".gallery-card")?.remove(), { once: true }));
    bindMediaDucking();
  }

  function renderFinalContent() {
    if (finalStage === "intro") return `<section class="final-intro card-glass"><p>${esc(C.finalIntro)}</p><button class="primary-button" type="button" data-action="final-begin">Continue →</button></section>`;
    if (finalStage === "thanks") {
      const part = esc(C.thankYouParts[finalPartIndex]).replace(/\b(Thank you|Always|Radha Rani)\b/gi, "<strong>$1</strong>");
      return `<section class="thank-you-message card-glass"><p class="thank-you-part">${part}</p><button class="primary-button" type="button" data-action="final-next">${finalPartIndex < C.thankYouParts.length - 1 ? "Next →" : "Read your letters →"}</button></section>`;
    }
    return `<div class="conclusion-grid">${C.conclusion.map(section => paperLetter(section.title, section.text, "conclusion-paper")).join("")}</div><div class="final-replay"><div class="button-row"><button class="secondary-button" type="button" data-action="map">Back to the map</button><button class="primary-button" type="button" data-action="restart-story">Go Through This Journey Again</button></div></div>`;
  }

  function advanceFinal() {
    if (finalStage === "intro") finalStage = "thanks";
    else if (finalStage === "thanks" && finalPartIndex < C.thankYouParts.length - 1) finalPartIndex += 1;
    else finalStage = "letters";
    render();
  }

  function updateAlbumArt() {
    const art = document.getElementById("albumArt");
    if (!art) return;
    art.setAttribute("aria-label", `Track ${currentTrack + 1}: ${C.tracks?.[currentTrack]?.title || ""}`);
    const number = art.querySelector(".album-number");
    if (number) number.textContent = String(currentTrack + 1);
  }

  function paperLetter(title, text, extraClass = "") {
    return `<article class="paper-letter ${extraClass}"><span class="paper-date">A LETTER FOR YOU</span><h3>${esc(title)}</h3>${copyBlock(text, "paper-copy")}<span class="paper-signature">With love,</span></article>`;
  }

  function completePlanet(id) {
    if (!isUnlocked(id)) return;
    if (!state.completed.includes(id)) state.completed.push(id);
    state.completed.sort((a,b) => planets.findIndex(p=>p.id===a) - planets.findIndex(p=>p.id===b));
    if (id === "final") state.openWorld = true;
    saveState();
    setRoute("map");
    travellerPair.classList.remove("traveller-celebrating");
    void travellerPair.offsetWidth;
    travellerPair.classList.add("traveller-celebrating");
    window.setTimeout(() => travellerPair.classList.remove("traveller-celebrating"), 1350);
    if (id === "final") showBirthdayReveal();
    else showToast(`${itemAt(id).name} is now part of our sky. ✦`);
  }

  function showBirthdayReveal() {
    dismissBirthdayReveal();
    birthdayRevealReady = false;
    const reveal = document.createElement("div");
    reveal.className = "birthday-reveal";
    reveal.id = "birthdayReveal";
    reveal.setAttribute("role", "button");
    reveal.setAttribute("tabindex", "0");
    reveal.setAttribute("aria-label", "Happiest Birthday Radha Rani. Tap anywhere to enter the universe.");
    reveal.innerHTML = `<div class="birthday-sky" aria-hidden="true"></div><div class="birthday-message"><span class="birthday-kicker">A little universe, just for you</span><h1>Happiest Birthday<br><em>Radha Rani</em></h1><span class="birthday-signoff">Love, Aarna</span><span class="birthday-enter" aria-hidden="true">Tap anywhere to enter your universe</span></div>`;
    document.body.append(reveal);
    reveal.addEventListener("click", () => { if (birthdayRevealReady) dismissBirthdayReveal(); });
    reveal.addEventListener("keydown", event => {
      if (birthdayRevealReady && ["Enter", " "].includes(event.key)) { event.preventDefault(); dismissBirthdayReveal(); }
    });
    birthdayRevealTimer = window.setTimeout(() => {
      birthdayRevealReady = true;
      reveal.classList.add("ready");
      reveal.focus({ preventScroll: true });
    }, 2600);
  }

  function dismissBirthdayReveal() {
    window.clearTimeout(birthdayRevealTimer);
    birthdayRevealReady = false;
    document.getElementById("birthdayReveal")?.remove();
  }

  function renderSiriusFolders() {
    const content = currentModal?.querySelector(".sirius-content");
    if (!content) return;
    content.innerHTML = `<svg class="sirius-ornament" width="128" height="86" viewBox="0 0 250 180" role="img" aria-label="A small constellation"><path d="M35 127 91 47 130 109 195 36 218 132" fill="none" stroke="#e9c890" stroke-width="1.4"/><circle cx="35" cy="127" r="3" fill="#f0d8a7"/><circle cx="91" cy="47" r="4" fill="#f0d8a7"/><circle cx="130" cy="109" r="3" fill="#f0d8a7"/><circle cx="195" cy="36" r="4" fill="#f0d8a7"/><circle cx="218" cy="132" r="3" fill="#f0d8a7"/></svg><h2>Your Sirius, always</h2><p class="sirius-letter-heading">For Whenever You Need Your Sirius</p><div class="sirius-folders">${C.openWhen.map((letter, index) => `<button class="sirius-folder" type="button" data-open-when="${index}" aria-label="Open When ${esc(letter.label)}"><span class="folder-page"><span>${esc(letter.label)}</span></span><span class="folder-front"><span>Open When</span><span aria-hidden="true">✉</span></span></button>`).join("")}</div><p class="small-note">A little note for every kind of day.</p>`;
  }

  function openSiriusLetter(index) {
    const letter = C.openWhen[index];
    const content = currentModal?.querySelector(".sirius-content");
    if (!letter || !content) return;
    content.innerHTML = `<button class="sirius-back" type="button" data-sirius-back>← All your letters</button><article class="paper-letter sirius-paper"><span class="paper-date">OPEN WHEN · ${esc(letter.label.toUpperCase())}</span><h2>For a ${esc(letter.label.toLowerCase())} day</h2>${copyBlock(letter.text, "paper-copy")}<span class="paper-signature">With love,</span></article>`;
  }

  function showSiriusLetters() {
    currentModal = document.createElement("div");
    currentModal.className = "photo-modal secret-modal";
    currentModal.innerHTML = `<button class="modal-close" type="button" aria-label="Close">×</button><section class="sirius-note"><div class="sirius-content"></div></section>`;
    renderSiriusFolders();
    document.body.appendChild(currentModal);
    currentModal.addEventListener("click", event => {
      if (event.target === currentModal || event.target.closest(".modal-close")) {
        currentModal.remove();
        currentModal = null;
        return;
      }
      const folder = event.target.closest("[data-open-when]");
      if (folder) openSiriusLetter(Number(folder.dataset.openWhen));
      if (event.target.closest("[data-sirius-back]")) renderSiriusFolders();
    });
  }

  function openPhoto(index) {
    const photo = C.gallery[index];
    if (!photo) return;
    currentModal = document.createElement("div");
    currentModal.className = "photo-modal";
    currentModal.innerHTML = `<button class="modal-close" type="button" aria-label="Close photo">×</button>${photo.image ? `<img src="${esc(photo.image)}" alt="${esc(photo.caption)}">` : `<div class="photo-placeholder ${esc(photo.tone || "rose")}" style="width:min(80vw,400px);aspect-ratio:.83"><span class="placeholder-symbol">✧</span></div>`}<p>${esc(photo.caption)}</p>`;
    document.body.appendChild(currentModal);
    currentModal.querySelector(".modal-close").addEventListener("click", () => { currentModal?.remove(); currentModal = null; });
    currentModal.addEventListener("click", event => { if (event.target === currentModal) { currentModal.remove(); currentModal = null; } });
  }

  function nextReason() {
    if (reasonClosingShown) { completePlanet("why"); return; }
    reasonIndex += 1;
    if (reasonIndex >= C.reasons.length) reasonIndex = C.reasons.length - 1;
    const counter = document.getElementById("reasonCounter");
    const text = document.getElementById("reasonText");
    const button = document.querySelector('[data-action="next-reason"]');
    if (counter) counter.textContent = `${reasonIndex + 1} / ${C.reasons.length} · One of the little things I love about you`;
    if (text) { text.textContent = C.reasons[reasonOrder[reasonIndex]]; text.classList.remove("reason-text"); void text.offsetWidth; text.classList.add("reason-text"); }
    if (button && reasonIndex === C.reasons.length - 1) {
      button.textContent = "Read them all ✦";
    }
    if (button && reasonIndex === C.reasons.length - 1) {
      button.dataset.action = "reveal-reasons-closing";
    }
  }

  function renderQuizIntro() {
    const card = document.getElementById("quizCard");
    if (!card) return;
    card.innerHTML = `<span class="quiz-kicker">QUESTION TIME</span><h2>${esc(C.quizTitle)}</h2><p>${esc(C.planetIntros.game)}</p><div class="quiz-rules"><span>✦ ${C.quiz.length} questions</span><span>◷ ${C.quizSeconds} seconds each</span><span>♡ No pressure</span></div><div class="button-row"><button class="primary-button" type="button" data-action="quiz-start">Start the quiz</button></div>`;
    const status = document.getElementById("gameStatus");
    if (status) status.textContent = "Take a breath. Your first question is ready when you are.";
  }

  function startQuiz() {
    dismissTravellerBubble();
    quizState = { index: 0, score: 0, timeLeft: C.quizSeconds, locked: false, started: true };
    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const card = document.getElementById("quizCard");
    if (!card || !quizState) return;
    if (quizState.index >= C.quiz.length) return renderQuizResult();
    window.clearInterval(quizTimer);
    quizState.timeLeft = C.quizSeconds;
    quizState.locked = false;
    const question = C.quiz[quizState.index];
    card.innerHTML = `<div class="quiz-topline"><span>QUESTION ${quizState.index + 1} OF ${C.quiz.length}</span><span class="quiz-clock" id="quizClock" aria-live="off">${C.quizSeconds} sec</span></div><div class="quiz-timer" aria-hidden="true"><span id="quizTimerBar"></span></div><h2>${esc(question.question)}</h2><div class="quiz-options" role="group" aria-label="Answer options">${question.options.map((option,index)=>`<button class="quiz-option" type="button" data-action="quiz-answer" data-index="${index}"><span class="quiz-option-letter">${String.fromCharCode(65+index)}</span><span>${esc(option)}</span></button>`).join("")}</div><div class="quiz-feedback" id="quizFeedback" aria-live="polite"></div><div class="quiz-controls" id="quizControls"></div>`;
    updateQuizTimer();
    quizTimer = window.setInterval(() => {
      if (!quizState || quizState.locked) return;
      quizState.timeLeft -= 1;
      if (quizState.timeLeft <= 0) { quizState.timeLeft = 0; updateQuizTimer(); lockQuiz(null, true); }
      else updateQuizTimer();
    }, 1000);
    const status = document.getElementById("gameStatus");
    if (status) status.textContent = `Your score: ${quizState.score} / ${C.quiz.length}`;
  }

  function updateQuizTimer() {
    const clock = document.getElementById("quizClock");
    const bar = document.getElementById("quizTimerBar");
    if (clock) {
      clock.textContent = `${quizState.timeLeft} sec`;
      clock.classList.toggle("urgent", quizState.timeLeft <= 5);
    }
    if (bar) {
      bar.style.width = `${(quizState.timeLeft / C.quizSeconds) * 100}%`;
      bar.classList.toggle("urgent", quizState.timeLeft <= 5);
    }
  }

  function lockQuiz(selectedIndex, timedOut = false) {
    if (!quizState || quizState.locked) return;
    quizState.locked = true;
    window.clearInterval(quizTimer);
    const question = C.quiz[quizState.index];
    const correct = selectedIndex === question.answer;
    if (correct) quizState.score += 1;
    document.querySelectorAll("[data-action='quiz-answer']").forEach((option, index) => {
      option.disabled = true;
      if (index === question.answer) option.classList.add("correct");
      else if (index === selectedIndex) option.classList.add("incorrect");
    });
    const feedback = document.getElementById("quizFeedback");
    if (feedback) {
      const opening = timedOut ? "Time’s up!" : correct ? "That’s right!" : "Not quite!";
      feedback.innerHTML = `<strong>${opening}</strong><span>${esc(question.reveal)}</span>`;
    }
    const controls = document.getElementById("quizControls");
    if (controls) controls.innerHTML = `<button class="primary-button" type="button" data-action="quiz-next">${quizState.index === C.quiz.length - 1 ? "See my score" : "Next question →"}</button>`;
    const status = document.getElementById("gameStatus");
    if (status) status.textContent = `Your score: ${quizState.score} / ${C.quiz.length}`;
  }

  function advanceQuiz() {
    if (!quizState?.locked) return;
    quizState.index += 1;
    renderQuizQuestion();
  }

  function renderQuizResult() {
    window.clearInterval(quizTimer);
    const card = document.getElementById("quizCard");
    if (!card || !quizState) return;
    const score = quizState.score;
    const passed = score >= C.quizPassScore;
    if (!passed) { state.failedQuizAttempts = (state.failedQuizAttempts || 0) + 1; saveState(); }
    const letThrough = !passed && state.failedQuizAttempts >= 2;
    const note = passed ? "You passed! The stars are very impressed." : letThrough ? "Dumbo, you can go forward, but very Sad Radha, I was thinking tum kar loge atleast 6 out of 8. Hmph. Aaram se, merse saare puch lena baad mai" : `You need ${C.quizPassScore} right answers to pass. Take a breath and try again.`;
    card.innerHTML = `<span class="quiz-kicker">QUIZ COMPLETE</span><h2>${score} out of ${C.quiz.length}</h2><p>${note}</p><div class="quiz-result-stars" aria-hidden="true">${"✦ ".repeat(score)}${"✧ ".repeat(C.quiz.length - score)}</div><div class="button-row">${passed ? `<button class="primary-button" type="button" data-action="quiz-finish">Finish Question Time</button>` : letThrough ? `<button class="primary-button" type="button" data-action="quiz-continue">Continue</button>` : `<button class="primary-button" type="button" data-action="quiz-restart">Try again</button>`}</div>`;
    const status = document.getElementById("gameStatus");
    if (status) status.textContent = passed ? "A little more starlight, earned." : "Try again when you're ready.";
  }

  function loadTrack(index, shouldPlay) {
    if (!C.tracks?.length) return;
    currentTrack = (index + C.tracks.length) % C.tracks.length;
    const track = C.tracks[currentTrack];
    document.getElementById("dockTitle").textContent = track.title;
    document.getElementById("dockArtist").textContent = track.artist;
    const dockArt = document.getElementById("dockArt");
    dockArt.style.backgroundImage = "";
    dockArt.querySelector("span").textContent = String(currentTrack + 1);
    dockArt.setAttribute("aria-label", `Track ${currentTrack + 1}: ${track.title}`);
    document.getElementById("dockFeatured").hidden = currentTrack !== 2 || audio.paused;
    document.querySelectorAll(".track-row").forEach((button, buttonIndex) => {
      const selected = buttonIndex === currentTrack;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
      button.setAttribute("aria-label", `Play track ${buttonIndex + 1}: ${C.tracks[buttonIndex].title}`);
    });
    updateAlbumArt();
    if (audio.src !== new URL(track.src || "", document.baseURI).href) {
      audio.pause();
      audio.removeAttribute("src");
      if (track.src) { audio.preload = "metadata"; audio.src = track.src; }
      audio.load();
      document.getElementById("audioSeek").value = "0";
      document.getElementById("audioCurrent").textContent = "0:00";
      document.getElementById("audioDuration").textContent = "0:00";
    }
    if (shouldPlay) {
      if (!track.src) return;
      audio.play().then(() => updatePlayButton()).catch(() => {});
    }
    updatePlayButton();
    updateMediaSession();
  }

  function toggleTrack() {
    const track = C.tracks?.[currentTrack];
    if (!track?.src) return;
    if (audio.paused) audio.play().then(updatePlayButton).catch(() => {});
    else { audio.pause(); updatePlayButton(); }
  }

  function updateMediaSession() {
    if (!("mediaSession" in navigator)) return;
    const track = C.tracks?.[currentTrack];
    if (track && "MediaMetadata" in window) navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artist, album: "A Universe just for You" });
    const handlers = { play: () => { if (audio.paused) toggleTrack(); }, pause: () => { if (!audio.paused) toggleTrack(); }, previoustrack: () => loadTrack(currentTrack - 1, true), nexttrack: () => loadTrack(currentTrack + 1, true) };
    for (const [action, handler] of Object.entries(handlers)) { try { navigator.mediaSession.setActionHandler(action, handler); } catch (_) {} }
    if (navigator.mediaSession.setPositionState && Number.isFinite(audio.duration) && audio.duration > 0) {
      try { navigator.mediaSession.setPositionState({ duration: audio.duration, playbackRate: audio.playbackRate, position: Math.min(audio.currentTime, audio.duration) }); } catch (_) {}
    }
  }

  function updatePlayButton() {
    const playing = !audio.paused;
    document.getElementById("playToggle").textContent = playing ? "Ⅱ" : "▶";
    document.getElementById("playToggle").setAttribute("aria-label", playing ? "Pause song" : "Play song");
    document.getElementById("dockFeatured").hidden = currentTrack !== 2 || !playing;
    document.querySelectorAll(".track-row").forEach((row, index) => {
      const active = index === currentTrack;
      row.classList.toggle("selected", active);
      const indicator = row.querySelector(".track-indicator");
      if (indicator) indicator.textContent = active && playing ? "♫" : "▶";
      indicator?.classList.toggle("playing", active && playing);
    });
    updateMediaSession();
    document.querySelectorAll(".track-row").forEach((row, index) => {
      const active = index === currentTrack;
      row.classList.toggle("selected", active);
      const indicator = row.querySelector(".track-indicator");
      if (indicator) indicator.textContent = active && playing ? "♫" : "▶";
      indicator?.classList.toggle("playing", active && playing);
    });
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const minutes = Math.floor(seconds / 60);
    const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
    return `${minutes}:${remainder}`;
  }

  function updateAudioTimeline() {
    const seek = document.getElementById("audioSeek");
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    document.getElementById("audioCurrent").textContent = formatTime(audio.currentTime);
    document.getElementById("audioDuration").textContent = formatTime(duration);
    if (seek) seek.value = duration ? String(Math.round((audio.currentTime / duration) * 1000)) : "0";
  }

  function toggleMute() {
    isMuted = !isMuted;
    audio.muted = isMuted;
    document.getElementById("soundState").textContent = isMuted ? "Muted" : "Mute";
    document.getElementById("soundToggle").setAttribute("aria-label", isMuted ? "Turn music on" : "Mute music");
  }

  function playVoice(src) {
    if (!src) return;
    audioWasPlaying = !audio.paused;
    if (audioWasPlaying) audio.pause();
    voiceAudio.src = src;
    voiceAudio.currentTime = 0;
    voiceAudio.play().catch(() => { if (audioWasPlaying && !isMuted) audio.play().catch(() => {}); showToast("Tap once more to play the voice note."); });
  }

  function bindMediaDucking() {
    document.querySelectorAll("video").forEach(video => {
      video.addEventListener("play", duckMusic);
      video.addEventListener("pause", resumeMusic);
      video.addEventListener("ended", resumeMusic);
    });
  }

  function duckMusic(event) {
    ducked = true;
    if (event?.currentTarget !== voiceAudio) audioWasPlaying = !audio.paused;
    if (audioWasPlaying && !audio.paused) audio.pause();
  }

  function resumeMusic() {
    ducked = false;
    if (audioWasPlaying && !isMuted) audio.play().catch(() => {});
    audioWasPlaying = false;
  }

  function startStarfield() {
    const canvas = document.getElementById("starfield");
    const context = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !context) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const layers = [0, 1, 2].map(layer => Array.from({ length: [230, 135, 60][layer] }, () => ({
      x: Math.random(), y: Math.random(), radius: [.38, .7, 1.12][layer] * (.6 + Math.random() * .8),
      phase: Math.random() * Math.PI * 2, speed: .0003 + Math.random() * .00065, alpha: .2 + Math.random() * .6
    })));
    let width = 1;
    let height = 1;
    let pixelRatio = 1;
    let pointerX = 0;
    let pointerY = 0;
    let frame = 0;
    let previous = 0;
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      if (reduced) paint(0);
    };
    const paint = time => {
      context.clearRect(0, 0, width, height);
      layers.forEach((stars, layer) => {
        const depth = (layer + 1) * .38;
        stars.forEach(star => {
          const driftX = pointerX * depth * 13 + Math.sin(time * star.speed + star.phase) * depth * 1.7;
          const driftY = pointerY * depth * 11 + Math.cos(time * star.speed * .8 + star.phase) * depth * 1.2;
          const x = (star.x * width + driftX + width) % width;
          const y = (star.y * height + driftY + height) % height;
          const alpha = star.alpha * (.66 + Math.sin(time * .0011 + star.phase) * .27);
          context.beginPath();
          context.fillStyle = `rgba(${layer === 1 ? "207,209,237" : "230,222,208"},${alpha})`;
          context.arc(x, y, star.radius, 0, Math.PI * 2);
          context.fill();
        });
      });
      if (!reduced && !document.hidden) frame = requestAnimationFrame(paint);
    };
    const animate = timestamp => {
      if (timestamp - previous >= 30) { previous = timestamp; paint(timestamp); }
      else if (!document.hidden) frame = requestAnimationFrame(animate);
    };
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", event => {
      pointerX = (event.clientX / Math.max(width, 1) - .5) * 2;
      pointerY = (event.clientY / Math.max(height, 1) - .5) * 2;
    }, { passive: true });
    document.addEventListener("visibilitychange", () => {
      cancelAnimationFrame(frame);
      if (!document.hidden && !reduced) frame = requestAnimationFrame(animate);
    });
    resize();
    if (!reduced) frame = requestAnimationFrame(animate);
  }

  function goToNode(id) {
    if (!isUnlocked(id)) return;
    if (id === "final") { finalStage = "intro"; finalPartIndex = 0; }
    if (id === "music" && !state.musicVisited) {
      state.musicVisited = true;
      saveState();
    }
    setRoute(`planet:${id}`);
  }

  app.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    if (action === "login") checkLogin();
    else if (action === "journey") setRoute("map");
    else if (action === "map") setRoute("map");
    else if (action === "find-sirius") { focusSiriusMap = true; setRoute("map"); }
    else if (action === "open-node") { if (!suppressMapClick) goToNode(button.dataset.id); }
    else if (action === "progress-go") goToNode(button.dataset.id);
    else if (action === "complete") completePlanet(button.dataset.id);
    else if (action === "final-begin" || action === "final-next") advanceFinal();
    else if (action === "reveal-reasons-closing") {
      reasonClosingShown = true;
      const closing = document.getElementById("reasonClosing");
      if (closing) closing.hidden = false;
      button.textContent = "Finish this section ✦";
      button.dataset.action = "next-reason";
    }
    else if (action === "select-track") loadTrack(Number(button.dataset.index), true);
    else if (action === "voice") playVoice(button.dataset.src);
    else if (action === "photo") openPhoto(Number(button.dataset.index));
    else if (action === "quiz-start") startQuiz();
    else if (action === "quiz-answer") lockQuiz(Number(button.dataset.index));
    else if (action === "quiz-next") advanceQuiz();
    else if (action === "quiz-restart") startQuiz();
    else if (action === "quiz-finish" || action === "quiz-continue") completePlanet("game");
    else if (action === "next-reason") nextReason();
    else if (action === "like-poem") togglePoemLike(button.dataset.id);
    else if (action === "secret") showSiriusLetters();
    else if (action === "secret-line") { const lines = [C.reasons[0], C.quiz[1]?.reveal, C.jokes[0]?.text].filter(Boolean); showToast(lines[Number(button.dataset.index) % lines.length] || "✦"); }
    else if (action === "restart-story") restartPlaythrough();
    else if (action === "shooting") showToast("A little reminder: home is wherever we find each other. ✦");
    else if (action === "zoom-in") window.mapZoom?.(1);
    else if (action === "zoom-out") window.mapZoom?.(-1);
    else if (action === "recenter") window.mapRecenter?.();
  });

  travellers.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    if (button.dataset.action === "map-intro-next") {
      mapIntroIndex += 1;
      if (mapIntroIndex >= C.mapIntroLines.length) {
        state.mapIntroSeen = true;
        saveState();
        mapIntroIndex = 0;
      }
      updateTravellers();
    } else if (button.dataset.action === "traveller-pop") {
      const avatar = button;
      avatar.classList.add("traveller-pop");
      window.clearTimeout(avatar._popTimer);
      avatar._popTimer = window.setTimeout(() => avatar.classList.remove("traveller-pop"), 950);
      if (route.startsWith("planet:")) showTravellerBubble(5000);
    }
  });

  function togglePoemLike(id) {
    if (!C.poems.some(poem => poem.id === id)) return;
    state.likedPoems = state.likedPoems.includes(id) ? [] : [id];
    saveState();
    render();
  }

  function restartPlaythrough() {
    audio.pause();
    voiceAudio.pause();
    audio.removeAttribute("src");
    audio.load();
    isMuted = false;
    audio.muted = false;
    audioWasPlaying = false;
    currentTrack = 0;
    mapIntroIndex = 0;
    state = { ...initialState, completed: [] };
    saveState();
    setRoute("login");
  }

  document.addEventListener("scroll", event => {
    if (event.target instanceof Element && event.target.closest(".planet-screen")) dismissTravellerBubble();
    scheduleOverlayCollisionCheck();
  }, true);
  document.addEventListener("focusin", event => {
    if (event.target instanceof Element && event.target.closest(".planet-screen")) dismissTravellerBubble();
    scheduleOverlayCollisionCheck();
  }, true);
  window.addEventListener("resize", scheduleOverlayCollisionCheck, { passive: true });
  app.addEventListener("click", scheduleOverlayCollisionCheck, true);

  document.getElementById("homeButton").addEventListener("click", () => setRoute("map"));
  progressEl.addEventListener("click", event => {
    const button = event.target.closest('button[data-action="progress-go"]');
    if (button) goToNode(button.dataset.id);
  });
  document.getElementById("openMusicPlanet").addEventListener("click", () => goToNode("music"));
  document.getElementById("soundToggle").addEventListener("click", toggleMute);
  document.getElementById("playToggle").addEventListener("click", toggleTrack);
  document.getElementById("previousTrack").addEventListener("click", () => loadTrack(currentTrack - 1, true));
  document.getElementById("nextTrack").addEventListener("click", () => loadTrack(currentTrack + 1, true));
  audio.addEventListener("play", updatePlayButton);
  audio.addEventListener("pause", updatePlayButton);
  audio.addEventListener("timeupdate", () => { updateAudioTimeline(); updateMediaSession(); });
  audio.addEventListener("loadedmetadata", () => { updateAudioTimeline(); updateMediaSession(); });
  audio.addEventListener("ended", () => loadTrack(currentTrack + 1, true));
  document.getElementById("audioSeek").addEventListener("input", event => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) audio.currentTime = (Number(event.target.value) / 1000) * audio.duration;
  });
  voiceAudio.addEventListener("play", duckMusic);
  voiceAudio.addEventListener("ended", resumeMusic);
  voiceAudio.addEventListener("pause", () => { if (!voiceAudio.ended) resumeMusic(); });
  window.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      if (currentModal) { currentModal.remove(); currentModal = null; }
    }
  });

  // The visit choice is the only gate. The answer is client-side and is inspectable in this file.
  startStarfield();
  initShell();
  if (state.entered) render();
  else {
    showLoading();
    window.setTimeout(() => { route = "login"; render(); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 160 : 650);
  }
})();
