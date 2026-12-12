const soundBtn = document.getElementById("soundBtn");
const alertBox = document.getElementById("alertBox");

const SOUND_KEY = "farkiya_sound";
let soundOn = false;
try { soundOn = localStorage.getItem(SOUND_KEY) === "1"; } catch (e) {}

let audioCtx = null, wakeLock = null, flashTimer = null;
const baseTitle = document.title;

function saveSound() {
  try { localStorage.setItem(SOUND_KEY, soundOn ? "1" : "0"); } catch (e) {}
}

function isRunning() {
  return !!audioCtx && audioCtx.state === "running";
}

function drawSoundBtn() {
  const running = isRunning();
  soundBtn.classList.toggle("on", soundOn && running);
  soundBtn.classList.toggle("wait", soundOn && !running);
  soundBtn.textContent = !soundOn
    ? "🔔 Sound ON karein (naye order par beep)"
    : running
      ? "🔔 Sound ON hai (band karne ke liye dabayein)"
      : "🔔 Sound ON hai — chalu karne ke liye yahan ek baar tap karein";
}

function ensureAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  if (!audioCtx) {
    audioCtx = new AC();
    audioCtx.onstatechange = drawSoundBtn;
  }
  return true;
}

async function unlockAudio() {
  if (!ensureAudio()) return;
  try { await audioCtx.resume(); } catch (e) {}
  drawSoundBtn();
}

/* Page naya khulne par browser ek tap maangta hai: screen par kahin bhi tap karo */
async function unlockHandler() {
  await unlockAudio();
  if (isRunning()) {
    ["pointerdown", "touchend", "click", "keydown"].forEach(ev =>
      document.removeEventListener(ev, unlockHandler, true)
    );
  }
}
function armUnlock() {
  ["pointerdown", "touchend", "click", "keydown"].forEach(ev =>
    document.addEventListener(ev, unlockHandler, true)
  );
}

function beep() {
  if (!audioCtx) return;
  const play = () => {
    const t = audioCtx.currentTime;
    [0, 0.35, 0.7].forEach(off => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = "sine";
      o.frequency.value = 880;
      o.connect(g);
      g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.exponentialRampToValueAtTime(0.5, t + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.28);
      o.start(t + off);
      o.stop(t + off + 0.3);
    });
  };
  if (isRunning()) play();
  else audioCtx.resume().then(() => { if (isRunning()) play(); }).catch(() => {});
}

async function keepAwake() {
  try {
    if ("wakeLock" in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; });
    }
  } catch (e) {}
}
function releaseWake() {
  try { wakeLock && wakeLock.release(); } catch (e) {}
  wakeLock = null;
}

export function initSound() {
  drawSoundBtn();
  if (soundOn) {
    if (ensureAudio()) {
      audioCtx.resume().then(drawSoundBtn).catch(() => {});
    }
    armUnlock();
    keepAwake();
  }
}

soundBtn.addEventListener("click", async () => {
  if (soundOn && !isRunning()) {
    await unlockAudio();
    if (isRunning()) beep();
    keepAwake();
    return;
  }
  if (!soundOn) {
    soundOn = true;
    saveSound();
    await unlockAudio();
    beep();
    keepAwake();
  } else {
    soundOn = false;
    saveSound();
    releaseWake();
  }
  drawSoundBtn();
});

function flashTitle() {
  if (flashTimer) return;
  let on = false;
  flashTimer = setInterval(() => {
    on = !on;
    document.title = on ? "🔔 Naya Order!" : baseTitle;
  }, 1000);
}
function stopFlash() {
  clearInterval(flashTimer);
  flashTimer = null;
  document.title = baseTitle;
  alertBox.classList.add("hidden");
}
alertBox.addEventListener("click", stopFlash);

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    stopFlash();
    if (soundOn) {
      unlockAudio();
      armUnlock();
      keepAwake();
    }
  }
});

export function notifyNew(n) {
  alertBox.textContent = "🔔 " + n + " naya order aaya! (dabakar band karein)";
  alertBox.classList.remove("hidden");
  if (soundOn) beep();
  if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
  flashTitle();
      }
