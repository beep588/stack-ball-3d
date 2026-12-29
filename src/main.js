import { SoundEngine } from './audio.js';
import { StackBallGame } from './game.js';
import { PALETTES } from './palettes.js';

const appEl = document.getElementById('app');
const canvasContainer = document.getElementById('canvas-container');

// HUD elements
const scoreEl = document.getElementById('score-value');
const bestEl = document.getElementById('best-value');
const levelEl = document.getElementById('level-value');
const progCurrEl = document.getElementById('prog-curr');
const progNextEl = document.getElementById('prog-next');
const progressFillEl = document.getElementById('progress-fill');

// Mute, Tutorial & Level Menu buttons
const muteBtn = document.getElementById('mute-btn');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');
const tutorialBtn = document.getElementById('tutorial-btn');
const tutorialOverlay = document.getElementById('tutorial-overlay');
const closeTutorialBtn = document.getElementById('close-tutorial-btn');
const tutorialPlayBtn = document.getElementById('tutorial-play-btn');
const levelMenuBtn = document.getElementById('level-menu-btn');
const levelsIconBtn = document.getElementById('levels-icon-btn');
const levelSelectOverlay = document.getElementById('level-select-overlay');
const closeLevelMenuBtn = document.getElementById('close-level-menu-btn');
const infinityModeBtn = document.getElementById('infinity-mode-btn');
const levelGridEl = document.getElementById('level-grid');

// Fireball radial meter & badge
const fireballMeterEl = document.getElementById('fireball-meter');
const meterArcEl = document.getElementById('meter-arc');
const fireballBadgeEl = document.getElementById('fireball-badge');
const controlHintEl = document.getElementById('control-hint');

// Overlays
const gameoverOverlay = document.getElementById('gameover-overlay');
const goScoreEl = document.getElementById('go-score');
const goBestEl = document.getElementById('go-best');
const retryBtn = document.getElementById('retry-btn');

const levelclearOverlay = document.getElementById('levelclear-overlay');
const lcTitleEl = document.getElementById('lc-title');
const lcScoreEl = document.getElementById('lc-score');
const lcBestEl = document.getElementById('lc-best');
const nextLevelBtn = document.getElementById('next-level-btn');

const METER_CIRCUMFERENCE = 2 * Math.PI * 42; // r = 42 -> ~263.89

const audio = new SoundEngine();

function syncMuteIcon() {
  iconSoundOn.classList.toggle('hidden', audio.muted);
  iconSoundOff.classList.toggle('hidden', !audio.muted);
  muteBtn.setAttribute('aria-pressed', String(audio.muted));
}
syncMuteIcon();

muteBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
});
muteBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.toggleMute();
  syncMuteIcon();
});

const game = new StackBallGame({
  container: canvasContainer,
  audio,
  callbacks: {
    onPaletteChange(palette) {
      document.documentElement.style.setProperty('--bg-top', palette.bgTop);
      document.documentElement.style.setProperty('--bg-mid', palette.bgMid);
      document.documentElement.style.setProperty('--bg-bottom', palette.bgBottom);
      document.documentElement.style.setProperty('--accent', palette.accent);
    },

    onHudUpdate(hud) {
      scoreEl.textContent = String(hud.score);
      bestEl.textContent = String(hud.bestScore);
      if (hud.isInfinity) {
        levelEl.textContent = '∞';
        progCurrEl.textContent = '∞';
        progNextEl.textContent = '∞';
        progressFillEl.style.width = '100%';
      } else {
        levelEl.textContent = `${hud.level} / ${hud.totalLevels}`;
        progCurrEl.textContent = String(hud.level);
        progNextEl.textContent = hud.level >= hud.totalLevels ? '★' : String(hud.level + 1);
        progressFillEl.style.width = `${Math.round(hud.progress * 100)}%`;
      }
    },

    onFirstInteraction() {
      controlHintEl.classList.add('fade-out');
    },

    onFireballMeterUpdate({ x, y, ratio, active, visible }) {
      fireballMeterEl.classList.toggle('visible', visible);
      fireballMeterEl.classList.toggle('active', active);
      fireballBadgeEl.classList.toggle('hidden', !active);

      if (visible) {
        fireballMeterEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${active ? 1.12 : 1})`;
        const offset = METER_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, ratio)));
        meterArcEl.style.strokeDashoffset = String(offset);
      }
    },

    onStateChange(state, hud) {
      gameoverOverlay.classList.toggle('hidden', state !== 'gameover');
      levelclearOverlay.classList.toggle('hidden', state !== 'levelclear');

      if (state === 'gameover') {
        goScoreEl.textContent = String(hud.score);
        goBestEl.textContent = String(hud.bestScore);
      } else if (state === 'levelclear') {
        const isFinal = hud.level >= hud.totalLevels;
        lcTitleEl.textContent = isFinal
          ? `All ${hud.totalLevels} Levels Cleared!`
          : `Level ${hud.level} Complete`;
        nextLevelBtn.textContent = isFinal ? 'Play Again (Level 1)' : 'Next Level';
        lcScoreEl.textContent = String(hud.score);
        lcBestEl.textContent = String(hud.bestScore);
      }
    },
  },
});

let isLevelMenuOpen = false;
let isTutorialOpen = false;
const levelTileButtons = [];

function isAnyModalOpen() {
  return isLevelMenuOpen || isTutorialOpen;
}

function syncLevelMenuActive(currentLevel, isInfinity = false) {
  infinityModeBtn.classList.toggle('current', isInfinity);
  infinityModeBtn.setAttribute('aria-current', isInfinity ? 'true' : 'false');
  levelTileButtons.forEach((btn, idx) => {
    const isCurrent = !isInfinity && idx + 1 === currentLevel;
    btn.classList.toggle('current', isCurrent);
    btn.setAttribute('aria-current', isCurrent ? 'true' : 'false');
  });
}

function openLevelMenu() {
  if (isTutorialOpen) closeTutorial();
  isLevelMenuOpen = true;
  game.setHolding(false);
  syncLevelMenuActive(game.level, game.isInfinity);
  levelSelectOverlay.classList.remove('hidden');
}

function closeLevelMenu() {
  isLevelMenuOpen = false;
  levelSelectOverlay.classList.add('hidden');
}

function openTutorial() {
  if (isLevelMenuOpen) closeLevelMenu();
  isTutorialOpen = true;
  game.setHolding(false);
  tutorialOverlay.classList.remove('hidden');
}

function closeTutorial() {
  isTutorialOpen = false;
  tutorialOverlay.classList.add('hidden');
  try {
    localStorage.setItem('stackball_tutorial_seen', 'true');
  } catch {
    // ignore storage errors
  }
}

tutorialBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
tutorialBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.ensureContext();
  if (isTutorialOpen) closeTutorial();
  else openTutorial();
});

[closeTutorialBtn, tutorialPlayBtn].forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.ensureContext();
    closeTutorial();
  });
});

tutorialOverlay.addEventListener('click', (e) => {
  if (e.target === tutorialOverlay) {
    closeTutorial();
  }
});

// Auto-show tutorial on first visit
try {
  if (!localStorage.getItem('stackball_tutorial_seen')) {
    openTutorial();
  }
} catch {
  // ignore
}

infinityModeBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.ensureContext();
  closeLevelMenu();
  game.startInfinityMode({ resetScore: false });
});

// Build 25-level selector grid
PALETTES.forEach((palette, idx) => {
  const lvl = idx + 1;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'level-tile';
  btn.style.background = `linear-gradient(145deg, ${palette.tileColor} 0%, ${palette.bgBottom} 100%)`;
  btn.setAttribute('aria-label', `Level ${lvl} - ${palette.name}`);
  btn.title = `Level ${lvl}: ${palette.name}`;
  btn.innerHTML =
    lvl === 1
      ? `<span>${lvl}</span><span class="level-tile-tag">EASY</span>`
      : `<span>${lvl}</span>`;

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.ensureContext();
    closeLevelMenu();
    game.startLevel(lvl, { resetScore: false });
  });

  levelGridEl.appendChild(btn);
  levelTileButtons.push(btn);
});

[levelMenuBtn, levelsIconBtn].forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => e.stopPropagation());
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.ensureContext();
    if (isLevelMenuOpen) closeLevelMenu();
    else openLevelMenu();
  });
});

closeLevelMenuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  closeLevelMenu();
});

levelSelectOverlay.addEventListener('click', (e) => {
  if (e.target === levelSelectOverlay) {
    closeLevelMenu();
  }
});

// Pointer (Mouse + Touch) controls
function handlePressStart(e) {
  if (isAnyModalOpen()) return;
  if (e.target.closest('button')) return;
  if (e.button !== undefined && e.button !== 0) return;

  audio.ensureContext();
  if (game.state === 'playing') {
    game.setHolding(true);
  }
}

function handlePressEnd() {
  game.setHolding(false);
}

canvasContainer.addEventListener('pointerdown', handlePressStart);
window.addEventListener('pointerup', handlePressEnd);
window.addEventListener('pointercancel', handlePressEnd);
window.addEventListener('blur', handlePressEnd);

// Keyboard controls (Spacebar + Escape)
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && isAnyModalOpen()) {
    e.preventDefault();
    if (isTutorialOpen) closeTutorial();
    if (isLevelMenuOpen) closeLevelMenu();
    return;
  }
  if (isAnyModalOpen()) return;

  if (e.code === 'Space') {
    e.preventDefault();
    audio.ensureContext();
    if (game.state === 'playing') {
      if (!e.repeat) game.setHolding(true);
    } else if (game.state === 'gameover') {
      game.retryLevel();
    } else if (game.state === 'levelclear') {
      game.nextLevel();
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    game.setHolding(false);
  }
});

// Overlay button & quick-tap actions
retryBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.ensureContext();
  game.retryLevel();
});

gameoverOverlay.addEventListener('click', () => {
  audio.ensureContext();
  game.retryLevel();
});

nextLevelBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.ensureContext();
  game.nextLevel();
});

levelclearOverlay.addEventListener('click', () => {
  audio.ensureContext();
  game.nextLevel();
});

// Prevent context menu on long press on mobile
appEl.addEventListener('contextmenu', (e) => e.preventDefault());
