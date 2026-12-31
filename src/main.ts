import "./styles.css";
import { trackTitleAlpha, type TrackTitleNotice } from "./render/trackTitle";
import { MUSIC_TRACKS, PiezoAudio, nextMusicVolume } from "./audio/piezo";
import { shuffleAfterMiss, shuffleToggleTrack, type MusicStyle } from "./audio/musicLibrary";
import { EggEngine } from "./game/engine";
import { isChuteId, type ChuteId, type Side } from "./game/types";
import { loadImage } from "./personalization/crop";
import { defaultProfile, resolveProfile, type ResolvedProfile } from "./personalization/profile";
import {
  loadBest,
  loadMusicTrack,
  saveBest,
  saveBestScore,
  loadBestScore,
  saveMusicTrack,
  loadAudioMode,
  saveAudioMode,
  loadMusicVolume,
  saveMusicVolume,
  loadMusicStyle,
  saveMusicStyle,
  loadMusicShuffle,
  saveMusicShuffle,
} from "./personalization/storage";
import { drawLcd, santaHatReady, type FaceDrawState } from "./render/lcd";
import { mountGiftModal } from "./ui/giftModal";
import { isIosDevice, shouldShowFullscreenButton, supportsFullscreen } from "./ui/fullscreen";
import { mountFullscreenHint } from "./ui/fullscreenHint";
import { needsRotatePrompt } from "./ui/orientation";
import { formatGreeting, loadLang, saveLang, STRINGS, type Lang } from "./i18n";

const app = document.querySelector<HTMLDivElement>("#app")!;

app.innerHTML = `
  <div class="device">
    <div class="top-bar">
      <p class="luxury-edition" id="luxury-edition" translate="no">Kuzyaevo luxury edition</p>
      <button class="gift-fab" id="gift-fab" aria-label="Custom photo & name" title="Custom photo & name">🎁</button>
      <div class="svc-group svc-left" aria-label="Game selection and pause">
        <div class="small-key" data-key="gameA"><button class="small-btn" data-key="gameA" aria-label="Game A"></button><span id="gameA-label">GAME A</span></div>
        <div class="small-key" data-key="gameB"><button class="small-btn" data-key="gameB" aria-label="Game B"></button><span id="gameB-label">GAME B</span></div>
        <div class="small-key" data-key="pause"><button class="small-btn" data-key="pause" aria-label="Pause" title="Pause"></button><span id="pause-label">PAUSE</span></div>
      </div>
      <div class="svc-group svc-right" aria-label="Volume, sound and melody">
        <div class="small-key" data-key="shuffle"><button class="small-btn" data-key="shuffle" aria-label="Random melodies: on (change after a broken bauble)" title="Random melodies: on (change after a broken bauble)" aria-pressed="true"></button><span id="shuffle-label">RAND: ON</span></div>
        <div class="small-key" data-key="style"><button class="small-btn" data-key="style" aria-label="Style: 8-bit" title="Style: 8-bit"></button><span id="style-label">8-BIT</span></div>
        <div class="small-key" data-key="volume"><button class="small-btn" data-key="volume" aria-label="Music volume: 100%" title="Music volume: 100%"></button><span id="volume-label">VOL: 100%</span></div>
        <div class="small-key" data-key="sound"><button class="small-btn" data-key="sound" aria-label="Sound: music and effects" title="Sound: music and effects"></button><span id="sound-label">SOUND: ALL</span></div>
        <div class="small-key" data-key="music"><button class="small-btn" data-key="music" aria-label="Music track"></button><span id="music-label">TRACK</span></div>
      </div>
      <button class="fs-fab hidden" id="fs-fab" type="button" title="Fullscreen" aria-label="Fullscreen"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/></svg></button>
    </div>
    <div class="stage">
      <div class="left-rail">
        <div class="pad">
          <div class="catch-key"><button class="big-btn" data-chute="leftUp" aria-label="Left upper branch"></button></div>
          <div class="catch-key"><button class="big-btn" data-chute="leftMid" aria-label="Left middle branch"></button></div>
          <div class="catch-key"><button class="big-btn" data-chute="leftDown" aria-label="Left lower branch"></button></div>
        </div>
      </div>
      <div class="screen-column">
        <div class="screen-frame">
          <h1 class="title" id="greeting">Happy New Year!</h1>
          <div class="screen-wrap">
            <img class="lcd-bg" id="lcd-bg" src="./assets/lcd_clean_bg.png" alt="" />
            <canvas id="lcd"></canvas>
          </div>
          <p class="screen-caption" id="screen-caption">ELEKTRONIKA 2027</p>
          <button type="button" class="lang-switch" id="lang-switch" aria-label="Switch language: Russian / English"><span class="lang-opt" data-lang="ru">RU</span><span class="lang-sep">/</span><span class="lang-opt active" data-lang="en">EN</span></button>
        </div>
      </div>
      <div class="right-rail">
        <div class="pad">
          <div class="catch-key"><button class="big-btn" data-chute="rightUp" aria-label="Right upper branch"></button></div>
          <div class="catch-key"><button class="big-btn" data-chute="rightMid" aria-label="Right middle branch"></button></div>
          <div class="catch-key"><button class="big-btn" data-chute="rightDown" aria-label="Right lower branch"></button></div>
        </div>
      </div>
    </div>
  </div>
  <div class="portrait-prompt" id="portrait" role="dialog" aria-modal="true" aria-labelledby="portrait-title">
    <div class="portrait-card">
      <div class="brand-badge" aria-hidden="true">
        <span class="brand-mark">ELEKTRONIKA</span>
      </div>
      <div class="rotate-icon" aria-hidden="true">
        <span class="rotate-phone"></span>
        <span class="rotate-arrow"></span>
      </div>
      <h2 id="portrait-title">Rotate your phone sideways</h2>
      <p id="portrait-body">Elektronika 2027 needs landscape mode and steady nerves</p>
      <img class="portrait-santa" src="./assets/santa_panic.png" alt="Furious Santa with a game console" />
    </div>
  </div>
`;

const canvas = document.querySelector<HTMLCanvasElement>("#lcd")!;
const ctx = canvas.getContext("2d")!;
const greeting = document.querySelector<HTMLHeadingElement>("#greeting")!;
const giftFab = document.querySelector<HTMLButtonElement>("#gift-fab")!;
const fsFab = document.querySelector<HTMLButtonElement>("#fs-fab")!;
const portrait = document.querySelector<HTMLDivElement>("#portrait")!;
const musicLabel = document.querySelector<HTMLSpanElement>("#music-label")!;
const shuffleLabel = document.querySelector<HTMLSpanElement>("#shuffle-label")!;
const shuffleButton = document.querySelector<HTMLButtonElement>('.small-btn[data-key="shuffle"]')!;
const styleLabel = document.querySelector<HTMLSpanElement>("#style-label")!;
const styleButton = document.querySelector<HTMLButtonElement>('.small-btn[data-key="style"]')!;
const gameALabel = document.querySelector<HTMLSpanElement>("#gameA-label")!;
const gameBLabel = document.querySelector<HTMLSpanElement>("#gameB-label")!;
const pauseLabel = document.querySelector<HTMLSpanElement>("#pause-label")!;
const screenCaption = document.querySelector<HTMLParagraphElement>("#screen-caption")!;
const langSwitch = document.querySelector<HTMLButtonElement>("#lang-switch")!;
const portraitTitle = document.querySelector<HTMLHeadingElement>("#portrait-title")!;
const portraitBody = document.querySelector<HTMLParagraphElement>("#portrait-body")!;

const audio = new PiezoAudio();
const engine = new EggEngine({
  events: {
    onChuteTick: (chute) => audio.chuteTick(chute),
    onCatch: () => {
      audio.catchChirp();
      persistScores();
    },
    onMissStart: () => {
      audio.baubleBreak();
      void shuffleOnMiss();
    },
    onSantaPeek: () => audio.santaAppear(),
    onReindeerPeek: () => audio.playReindeerPeek(),
    onSnegurochkaPeek: () => audio.playSnegurochkaPeek(),
    onCatPeek: () => audio.playCatPeek(),
    onBlizzardStart: () => audio.playBlizzardStart(),
    onGoldenCatch: () => audio.playGoldenCatch(),
    onCrackerDodge: () => audio.playCrackerDodge(),
    onCrackerBoom: () => audio.playCrackerBoom(),
    onHundred: (milestone) => audio.hundredFanfare(milestone),
    onBonusClear: () => audio.bonusChime(),
    onHalfHeal: () => audio.healBauble(),
    onFrostCatch: () => audio.playFrostCatch(),
    onGameOver: () => {
      audio.finale();
      persistScores();
    },
  },
});

let profile: ResolvedProfile = defaultProfile();
const face: FaceDrawState = { profile, image: null };
let lcdBackground: HTMLImageElement | null = null;
let lastTs = performance.now();
let sceneFrozen = false;
let orientationPaused = false;
let userPaused = false;
let landscapeLockTried = false;
let musicTrack = loadMusicTrack();
let musicStyle: MusicStyle = loadMusicStyle();
let musicShuffle = loadMusicShuffle();
let currentLang: Lang = loadLang();

const modal = mountGiftModal(app, face, (next, image) => {
  profile = next;
  face.profile = next;
  face.image = image;
  greeting.textContent = next.title;
});

async function boot(): Promise<void> {
  profile = await resolveProfile();
  face.profile = profile;
  greeting.textContent = profile.title;
  document.title = profile.title;
  if (profile.faceUrl) {
    try {
      face.image = await loadImage(profile.faceUrl);
    } catch {
      face.image = null;
    }
  }
  if (profile.giftMode) giftFab.classList.add("hidden");
  audio.setMode(loadAudioMode());
audio.setMusicVolume(loadMusicVolume());
volumeDirection = audio.getMusicVolume() <= 0 ? 1 : -1;
  updateVolumeLabel();
updateSoundLabel();
  void audio.setStyle(musicStyle);
  audio.setTrack(musicTrack);
  applyLang(currentLang);
  engine.setBests(loadBest(profile.id, "A"), loadBest(profile.id, "B"));
  engine.bestScore = Math.max(engine.bestScore, loadBestScore());
  try {
    lcdBackground = await loadImage("./assets/lcd_clean_bg.png");
  } catch {
    lcdBackground = null;
  }
  await santaHatReady;
  resizeCanvas();
  requestAnimationFrame(loop);
  registerPwa();
  updatePortraitPrompt();
  updateFullscreenButton();
}

function persistScores(): void {
  if (engine.game === "A") saveBest(profile.id, "A", engine.bestA);
  if (engine.game === "B") saveBest(profile.id, "B", engine.bestB);
  saveBestScore(engine.bestScore);
}

function loop(ts: number): void {
  const dt = Math.max(0, Math.min(48, ts - lastTs));
  lastTs = ts;
  if (!sceneFrozen && !orientationPaused && !userPaused) engine.update(dt);
  if (userPaused && (engine.phase === "idle" || engine.phase === "gameover")) setUserPaused(false);
  drawLcd(ctx, canvas.clientWidth, canvas.clientHeight, engine.snapshot(), face, ts, lcdBackground, userPaused, currentLang, musicModeBadge(), trackTitleNotice());
  requestAnimationFrame(loop);
}

function resizeCanvas(): void {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

async function unlockAudio(): Promise<void> {
  await audio.unlock();
}

function unlockAudioInBackground(): void {
  // Movement must never wait for the audio context or music to start.
  void unlockAudio().catch(() => undefined);
}

async function lockLandscape(): Promise<void> {
  if (landscapeLockTried) return;
  landscapeLockTried = true;
  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
    };
    await orientation?.lock?.("landscape");
  } catch {
    // Orientation lock is unavailable in iOS Safari and some desktop browsers.
  }
}

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenEnabled?: boolean;
};

type FullscreenRoot = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function fullscreenElement(): Element | null {
  const doc = document as FullscreenDocument;
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

const iosFullscreenHint = mountFullscreenHint(document.body, fsFab);

function fullscreenSupported(): boolean {
  return supportsFullscreen(document as FullscreenDocument, document.documentElement as FullscreenRoot);
}

function isInstalledDisplay(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches ||
    nav.standalone === true
  );
}

async function enterFullscreen(): Promise<void> {
  const root = document.documentElement as FullscreenRoot;
  try {
    if (root.requestFullscreen) await root.requestFullscreen();
    else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
  } catch {
    // Fullscreen can be blocked; the edge-to-edge layout still fills the viewport.
    if (isIosDevice()) iosFullscreenHint.open(currentLang);
  }
  updateFullscreenButton();
}

async function exitFullscreen(): Promise<void> {
  const doc = document as FullscreenDocument;
  try {
    if (document.exitFullscreen && document.fullscreenElement) await document.exitFullscreen();
    else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
  } catch {
    // Exit can fail if the browser already left fullscreen.
  }
  updateFullscreenButton();
}

async function toggleFullscreen(): Promise<void> {
  if (!fullscreenSupported() && isIosDevice()) {
    iosFullscreenHint.open(currentLang);
    return;
  }
  if (fullscreenElement()) await exitFullscreen();
  else await enterFullscreen();
}

function updateFullscreenButton(): void {
  const show = shouldShowFullscreenButton(fullscreenSupported(), isIosDevice(), isInstalledDisplay());
  fsFab.classList.toggle("hidden", !show);
  const active = Boolean(fullscreenElement());
  const tr = STRINGS[currentLang];
  const label = active ? tr.fsExit : tr.fsEnter;
  fsFab.title = label;
  fsFab.setAttribute("aria-label", label);
  fsFab.innerHTML = active
    ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 4l-6 6M14 5v5h5M4 20l6-6M10 19v-5H5"/></svg>'
    : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 10l6-6M15 4h5v5M10 14l-6 6M9 20H4v-5"/></svg>';
}

function pressVisual(button: HTMLElement): void {
  button.classList.add("pressed");
  window.setTimeout(() => button.classList.remove("pressed"), 90);
}

function goToChute(chute: ChuteId): void {
  engine.setBasket(chute);
}

/** During a bonus mini-scene any control tap/key continues the game (after ~1.2 s). */
function consumeBonusInput(): boolean {
  if (!engine.bonusActive) return false;
  if (engine.skipBonus()) audio.stopBonusJingle();
  return true;
}

const pauseButton = document.querySelector<HTMLButtonElement>('.small-btn[data-key="pause"]')!;
const volumeLabel = document.querySelector<HTMLSpanElement>("#volume-label")!;

function setUserPaused(paused: boolean): void {
  userPaused = paused;
  if (paused) audio.stopBonusJingle();
  pauseButton.classList.toggle("is-paused", paused);
  pauseButton.setAttribute("aria-pressed", String(paused));
  const tr = STRINGS[currentLang];
  const title = paused ? tr.resumeTitle : tr.pauseTitle;
  pauseButton.title = title;
  pauseButton.setAttribute("aria-label", title);
  if (!paused) lastTs = performance.now();
}

function toggleUserPause(): void {
  if (engine.phase === "idle" || engine.phase === "gameover") return;
  setUserPaused(!userPaused);
}

function startGameIfAllowed(kind: "A" | "B"): void {
  if (engine.phase !== "idle" && engine.phase !== "gameover") return;
  setUserPaused(false);
  persistScores();
  audio.cancelFinale();
  engine.start(kind);
}
const volumeButton = document.querySelector<HTMLButtonElement>('.small-btn[data-key="volume"]')!;
const soundLabel = document.querySelector<HTMLSpanElement>("#sound-label")!;
const soundButton = document.querySelector<HTMLButtonElement>('.small-btn[data-key="sound"]')!;

function updateSoundLabel(): void {
  const mode = audio.getMode();
  const text = STRINGS[currentLang].soundMode[mode];
  soundLabel.textContent = text.label;
  soundLabel.title = text.title;
  soundButton.title = text.title;
  soundButton.setAttribute("aria-label", text.title);
  engine.setSound(mode !== "off");
}

let volumeDirection: -1 | 1 = -1;

function updateVolumeLabel(): void {
  const vol = audio.getMusicVolume();
  const tr = STRINGS[currentLang];
  volumeLabel.textContent = `${tr.volPrefix}: ${vol}%`;
  const title = tr.volTitle(vol);
  volumeButton.title = title;
  volumeButton.setAttribute("aria-label", title);
}

function applyLang(lang: Lang): void {
  currentLang = lang;
  document.documentElement.lang = lang;
  const tr = STRINGS[lang];
  gameALabel.textContent = tr.gameA;
  gameBLabel.textContent = tr.gameB;
  pauseLabel.textContent = tr.pause;
  screenCaption.textContent = tr.caption;
  const brand = document.querySelector<HTMLElement>(".brand-mark");
  if (brand) brand.textContent = lang === "ru" ? "ЭЛЕКТРОНИКА" : "ELEKTRONIKA";
  const portraitSanta = document.querySelector<HTMLImageElement>(".portrait-santa");
  if (portraitSanta) portraitSanta.alt = lang === "ru" ? "Дед Мороз в бешенстве с консолью" : "Furious Santa with a game console";
  giftFab.title = tr.giftTitle;
  giftFab.setAttribute("aria-label", tr.giftTitle);
  portraitTitle.textContent = tr.portraitTitle;
  portraitBody.textContent = tr.portraitBody;
  langSwitch.title = tr.langSwitchTitle;
  langSwitch.setAttribute("aria-label", tr.langSwitchTitle);
  langSwitch.querySelectorAll<HTMLElement>(".lang-opt").forEach((el) => {
    el.classList.toggle("active", el.dataset.lang === lang);
  });
  const pauseTitle = userPaused ? tr.resumeTitle : tr.pauseTitle;
  pauseButton.title = pauseTitle;
  pauseButton.setAttribute("aria-label", pauseTitle);
  if (profile.source === "default" || profile.source === "local") {
    const nextTitle = formatGreeting(profile.name, lang);
    greeting.textContent = nextTitle;
    document.title = nextTitle;
  }
  updateVolumeLabel();
  updateSoundLabel();
  updateMusicLabel();
  updateMusicControlLabels();
  updateFullscreenButton();
  modal.setLang(lang);
  iosFullscreenHint.setLang(lang);
}

function cycleVolume(): void {
  const next = nextMusicVolume(audio.getMusicVolume(), volumeDirection);
  volumeDirection = next.direction;
  audio.setMusicVolume(next.percent);
  saveMusicVolume(next.percent);
  updateVolumeLabel();
}

function cycleSound(): void {
  saveAudioMode(audio.cycleMode());
  updateSoundLabel();
}

let trackTitleShownAt: number | null = null;

function showTrackTitle(): void {
  trackTitleShownAt = performance.now();
}

function trackTitleNotice(): TrackTitleNotice | null {
  if (trackTitleShownAt === null) return null;
  const alpha = trackTitleAlpha(Math.max(0, performance.now() - trackTitleShownAt));
  if (alpha <= 0) {
    trackTitleShownAt = null;
    return null;
  }
  return { text: MUSIC_TRACKS[musicTrack]!.title, alpha };
}

/** Subtle LCD badge: current style, plus a quiet shuffle mark when «Случайный» is on. */
function musicModeBadge(): string {
  const tr = STRINGS[currentLang];
  const style = tr.styleLabel[musicStyle];
  return musicShuffle ? `${style} · ${tr.shuffleBadge}` : style;
}

function updateMusicLabel(): void {
  const track = MUSIC_TRACKS[musicTrack]!;
  const title = track.title;
  // Fixed label; the full title is shown briefly on the LCD and in the tooltip.
  musicLabel.textContent = STRINGS[currentLang].trackLabel;
  const hint = STRINGS[currentLang].musicTitle(title, musicTrack + 1, MUSIC_TRACKS.length);
  musicLabel.title = hint;
  const btn = document.querySelector<HTMLButtonElement>('.small-btn[data-key="music"]');
  if (btn) {
    btn.title = hint;
    btn.setAttribute("aria-label", hint);
  }
}

function updateMusicControlLabels(): void {
  const tr = STRINGS[currentLang];
  const state = musicShuffle ? "on" : "off";
  shuffleLabel.textContent = tr.shuffleLabel[state];
  shuffleLabel.title = tr.shuffleTitle[state];
  shuffleButton.title = tr.shuffleTitle[state];
  shuffleButton.setAttribute("aria-label", tr.shuffleTitle[state]);
  shuffleButton.setAttribute("aria-pressed", String(musicShuffle));
  styleLabel.textContent = tr.styleLabel[musicStyle];
  styleLabel.title = tr.styleTitle[musicStyle];
  styleButton.title = tr.styleTitle[musicStyle];
  styleButton.setAttribute("aria-label", tr.styleTitle[musicStyle]);
}

async function cycleMusic(): Promise<void> {
  musicTrack = (musicTrack + 1) % MUSIC_TRACKS.length;
  saveMusicTrack(musicTrack);
  updateMusicLabel();
  showTrackTitle();
  await audio.setTrack(musicTrack);
}

/** «Случайный» toggle: ON picks a new random melody now and after every broken bauble. */
async function toggleShuffle(): Promise<void> {
  musicShuffle = !musicShuffle;
  saveMusicShuffle(musicShuffle);
  updateMusicControlLabels();
  const next = shuffleToggleTrack(musicShuffle, musicTrack);
  if (next !== musicTrack) {
    musicTrack = next;
    saveMusicTrack(musicTrack);
    updateMusicLabel();
    showTrackTitle();
    await audio.setTrack(musicTrack);
  }
}

async function shuffleOnMiss(): Promise<void> {
  const next = shuffleAfterMiss(musicShuffle, audio.musicEnabled, musicTrack);
  if (next === musicTrack) return;
  musicTrack = next;
  saveMusicTrack(musicTrack);
  updateMusicLabel();
  showTrackTitle();
  await audio.setTrack(musicTrack);
}

async function toggleMusicStyle(): Promise<void> {
  showTrackTitle();
  musicStyle = await audio.toggleStyle();
  saveMusicStyle(musicStyle);
  updateMusicControlLabels();
}

app.addEventListener("pointerdown", async (event) => {
  const target = event.target as HTMLElement;
  void lockLandscape();
  const movementHost = target.closest<HTMLElement>("[data-chute]");
  if (movementHost && isChuteId(movementHost.dataset.chute)) {
    unlockAudioInBackground();
  } else {
    await unlockAudio();
  }
  if (orientationPaused && !target.closest("#gift-fab") && !target.closest("#fs-fab") && !target.closest(".modal-backdrop")) return;
  if (engine.bonusActive && !userPaused && !target.closest(".modal-backdrop") && !target.closest("#gift-fab") && !target.closest("#fs-fab") && !target.closest("#lang-switch") && !target.closest('[data-key="pause"]')) {
    consumeBonusInput();
    return;
  }
  const chuteHost = target.closest<HTMLElement>("[data-chute]");
  const chute = chuteHost?.dataset.chute;
  if (chuteHost && isChuteId(chute)) {
    if (userPaused) return;
    const button = chuteHost.matches("button") ? chuteHost : chuteHost.querySelector<HTMLElement>(".big-btn") ?? chuteHost;
    pressVisual(button);
    audio.buttonClick();
    goToChute(chute);
    return;
  }
  const keyHost = target.closest<HTMLElement>("[data-key]");
  const key = keyHost?.dataset.key;
  const keyButton = keyHost?.matches("button") ? keyHost : keyHost?.querySelector<HTMLElement>(".small-btn") ?? keyHost;
  if (key === "gameA" && keyButton) {
    pressVisual(keyButton);
    startGameIfAllowed("A");
  } else if (key === "gameB" && keyButton) {
    pressVisual(keyButton);
    startGameIfAllowed("B");
  } else if (key === "pause" && keyButton) {
    pressVisual(keyButton);
    toggleUserPause();
  } else if (key === "volume" && keyButton) {
    pressVisual(keyButton);
    cycleVolume();
  } else if (key === "sound" && keyButton) {
    pressVisual(keyButton);
    cycleSound();
  } else if (key === "music" && keyButton) {
    pressVisual(keyButton);
    await cycleMusic();
  } else if (key === "shuffle" && keyButton) {
    pressVisual(keyButton);
    await toggleShuffle();
  } else if (key === "style" && keyButton) {
    pressVisual(keyButton);
    await toggleMusicStyle();
  }
});

canvas.addEventListener("pointerdown", async (event) => {
  void lockLandscape();
  if (orientationPaused || userPaused) return;
  unlockAudioInBackground();
  if (consumeBonusInput()) return;
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const side = x < rect.width / 2 ? "left" : "right";
  const band = y < rect.height / 3 ? "Up" : y < rect.height * 2 / 3 ? "Mid" : "Down";
  goToChute((side + band) as ChuteId);
});

window.addEventListener("keydown", async (event) => {
  void lockLandscape();
  if (orientationPaused) return;
  const target = event.target as HTMLElement | null;
  if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
  const key = event.key;
  if (key === " ") {
    event.preventDefault();
    toggleUserPause();
    return;
  }
  if (userPaused) {
    if (key === "F1" || key === "[") {
      await unlockAudio();
      startGameIfAllowed("A");
    } else if (key === "F2" || key === "]") {
      await unlockAudio();
      startGameIfAllowed("B");
    } else if (key === "0" || key === "u" || key === "U") {
      cycleSound();
    } else if (key === "n" || key === "N") {
      await unlockAudio();
      await cycleMusic();
    }
    return;
  }
  if (engine.bonusActive) {
    event.preventDefault();
    consumeBonusInput();
    return;
  }
  const lower = key.length === 1 ? key.toLowerCase() : key;
  const direct: Record<string, ChuteId> = {
    q: "leftUp",
    a: "leftMid",
    z: "leftDown",
    p: "rightUp",
    e: "rightUp",
    l: "rightMid",
    d: "rightMid",
    m: "rightDown",
    c: "rightDown",
    "7": "leftUp",
    "4": "leftMid",
    "1": "leftDown",
    "9": "rightUp",
    "6": "rightMid",
    "3": "rightDown",
  };
  const rowOf = (chute: ChuteId): number => (chute.endsWith("Up") ? 0 : chute.endsWith("Mid") ? 1 : 2);
  const at = (side: Side, row: number): ChuteId =>
    (side + (row <= 0 ? "Up" : row === 1 ? "Mid" : "Down")) as ChuteId;
  let next: ChuteId | null = direct[lower] ?? null;
  const side: Side = engine.basket.startsWith("left") ? "left" : "right";
  const row = rowOf(engine.basket);
  if (!next && key === "ArrowUp") next = at(side, Math.max(0, row - 1));
  if (!next && key === "ArrowDown") next = at(side, Math.min(2, row + 1));
  if (!next && key === "ArrowLeft") next = at("left", row);
  if (!next && key === "ArrowRight") next = at("right", row);
  if (next) {
    event.preventDefault();
    unlockAudioInBackground();
    goToChute(next);
    return;
  }
  if (key === "F1" || key === "[") {
    await unlockAudio();
    startGameIfAllowed("A");
  } else if (key === "F2" || key === "]") {
    await unlockAudio();
    startGameIfAllowed("B");
  } else if (key === "0" || key === "u" || key === "U") {
    cycleSound();
  } else if (key === "n" || key === "N") {
    await unlockAudio();
    await cycleMusic();
  }
});

giftFab.addEventListener("click", () => {
  void lockLandscape();
  modal.open();
});
fsFab.addEventListener("click", () => {
  void toggleFullscreen();
});
langSwitch.addEventListener("click", () => {
  const next: Lang = currentLang === "ru" ? "en" : "ru";
  saveLang(next);
  applyLang(next);
});
document.addEventListener("fullscreenchange", updateFullscreenButton);
document.addEventListener("webkitfullscreenchange", updateFullscreenButton);

window.addEventListener("resize", () => {
  resizeCanvas();
  updatePortraitPrompt();
  updateFullscreenButton();
});
window.addEventListener("orientationchange", () => {
  updatePortraitPrompt();
  updateFullscreenButton();
});

function updatePortraitPrompt(): void {
  const shouldPause = needsRotatePrompt(window.innerWidth, window.innerHeight);
  portrait.classList.toggle("open", shouldPause);
  document.body.classList.toggle("portrait-locked", shouldPause);
  if (shouldPause === orientationPaused) return;
  orientationPaused = shouldPause;
  lastTs = performance.now();
  if (shouldPause) audio.pausePlayback();
  else void audio.resumePlayback();
  if (!shouldPause) resizeCanvas();
}

function registerPwa(): void {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => undefined);
  }
}

// Render the default or saved language before the asynchronous boot.
applyLang(currentLang);
void boot();
