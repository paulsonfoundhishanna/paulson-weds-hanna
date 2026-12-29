// ================= CONFIG =================
// After setting up the Google Sheet (see SETUP.md), paste the Apps Script web-app URL here.
const RSVP_SHEET_URL = "https://script.google.com/macros/s/AKfycbyZ0tI-mKvD_uqm8EVnaaFFJv0fEKM-iNxKbEqPO9Hh04jEV5HtYhso-kGhL6wol16a/exec";
// RSVP fallback (used if the sheet URL is empty or fails): WhatsApp to the groom
const RSVP_WHATSAPP = "353894441938";
// Which invitation this is — shown in the RSVP sheet's "Site" column
const SITE_NAME = "Friends";
const WEDDING = new Date("2027-02-06T11:00:00+05:30");

// ================= OPENER + MUSIC =================
const opener = document.getElementById("opener");
const audio = document.getElementById("bgm");
const musicBtn = document.getElementById("musicBtn");

function fadeTo(target, ms = 1500) {
  const start = audio.volume, t0 = performance.now();
  return new Promise(res => {
    (function step(t) {
      const k = Math.min(1, (t - t0) / ms);
      audio.volume = start + (target - start) * k;
      k < 1 ? requestAnimationFrame(step) : res();
    })(t0);
  });
}
async function playMusic() {
  try {
    audio.volume = 0;
    await audio.play();
    musicBtn.classList.add("playing");
    fadeTo(1, 2500);
  } catch (e) { /* autoplay blocked — user can tap the button */ }
}
async function pauseMusic() {
  await fadeTo(0, 600);
  audio.pause();
  musicBtn.classList.remove("playing");
}

// always start at the top: don't restore an old scroll position behind the opener
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
window.scrollTo(0, 0);

document.getElementById("openBtn").addEventListener("click", () => {
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  window.scrollTo(0, 0);
  opener.classList.add("gone");
  document.body.classList.remove("locked");
  document.body.classList.add("opened");
  playMusic();
  startLeaves();
});
musicBtn.addEventListener("click", () => audio.paused ? playMusic() : pauseMusic());
document.addEventListener("visibilitychange", () => {
  if (document.hidden && !audio.paused) { audio.pause(); audio.dataset.resume = "1"; }
  else if (!document.hidden && audio.dataset.resume) { audio.play().catch(() => {}); delete audio.dataset.resume; }
});

// ================= FALLING LEAVES =================
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const leafColors = ["#C49A5A", "#B5651D", "#8E2C3A", "#D9A441", "#A0522D", "#E3C892"];
function spawnLeaf() {
  const box = document.querySelector(".leaves");
  const l = document.createElement("span");
  l.className = "leaf";
  const size = 8 + Math.random() * 12;
  const dur = 9 + Math.random() * 8;
  l.style.cssText = `left:${Math.random() * 100}vw;width:${size}px;height:${size}px;background:${leafColors[(Math.random() * leafColors.length) | 0]};` +
    `--drift:${(Math.random() - .5) * 220}px;--spin:${(Math.random() - .5) * 900}deg;animation-duration:${dur}s;opacity:${.45 + Math.random() * .4}`;
  box.appendChild(l);
  setTimeout(() => l.remove(), dur * 1000);
}
function startLeaves() {
  if (reduceMotion) return;
  for (let i = 0; i < 6; i++) setTimeout(spawnLeaf, i * 400);
  setInterval(spawnLeaf, 1600);
}

// ================= COUNTDOWN =================
const pad = n => String(n).padStart(2, "0");
function tick() {
  let diff = WEDDING - new Date();
  if (diff <= 0) {
    document.getElementById("countdown").hidden = true;
    document.getElementById("cd-done").hidden = false;
    return;
  }
  const d = Math.floor(diff / 864e5); diff -= d * 864e5;
  const h = Math.floor(diff / 36e5); diff -= h * 36e5;
  const m = Math.floor(diff / 6e4); diff -= m * 6e4;
  const s = Math.floor(diff / 1e3);
  document.getElementById("cd-d").textContent = d;
  document.getElementById("cd-h").textContent = pad(h);
  document.getElementById("cd-m").textContent = pad(m);
  document.getElementById("cd-s").textContent = pad(s);
}
tick(); setInterval(tick, 1000);

// ================= REVEAL ON SCROLL =================
const io = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
}, { threshold: 0.15 });
document.querySelectorAll(".reveal").forEach(el => io.observe(el));

// ================= LIGHTBOX =================
const imgs = [...document.querySelectorAll("#gallery-grid img")];
const lb = document.getElementById("lightbox");
const lbImg = lb.querySelector("img");
let idx = 0;
const show = i => { idx = (i + imgs.length) % imgs.length; lbImg.src = imgs[idx].src; };
imgs.forEach((im, i) => im.addEventListener("click", () => { show(i); lb.hidden = false; }));
lb.querySelector(".lb-close").onclick = () => lb.hidden = true;
lb.querySelector(".lb-prev").onclick = e => { e.stopPropagation(); show(idx - 1); };
lb.querySelector(".lb-next").onclick = e => { e.stopPropagation(); show(idx + 1); };
lb.addEventListener("click", e => { if (e.target === lb) lb.hidden = true; });
document.addEventListener("keydown", e => {
  if (lb.hidden) return;
  if (e.key === "Escape") lb.hidden = true;
  if (e.key === "ArrowLeft") show(idx - 1);
  if (e.key === "ArrowRight") show(idx + 1);
});
let tx = 0;
lb.addEventListener("touchstart", e => tx = e.touches[0].clientX, { passive: true });
lb.addEventListener("touchend", e => {
  const dx = e.changedTouches[0].clientX - tx;
  if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1));
});

// ================= RSVP =================
const form = document.getElementById("rsvpForm");
const status = document.getElementById("formStatus");
form.addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  if (!data.name.trim()) { status.textContent = "Please enter your name 🙏"; form.name.focus(); return; }
  data.site = SITE_NAME;

  // 1) save to the Google Sheet (keepalive lets it finish even while WhatsApp opens)
  if (RSVP_SHEET_URL) {
    try {
      fetch(RSVP_SHEET_URL, { method: "POST", mode: "no-cors", keepalive: true,
        body: new URLSearchParams({ ...data, submittedAt: new Date().toISOString() }) }).catch(() => {});
    } catch (err) { /* WhatsApp below still sends the RSVP */ }
  }

  // 2) always send the WhatsApp message too (opened right away so phones don't block it)
  const msg = `RSVP – Paulson & Hanna's Wedding\nName: ${data.name}\nPhone: ${data.phone || "-"}\nAttending: ${data.attending}\nGuests: ${data.guests}\nWishes: ${data.message || "-"}`;
  window.open(`https://wa.me/${RSVP_WHATSAPP}?text=${encodeURIComponent(msg)}`, "_blank");

  status.textContent = data.attending === "Unable to attend"
    ? "Thank you for letting us know — we'll miss you! 🤍 Please tap Send in WhatsApp."
    : "Thank you! We can't wait to celebrate with you 🤍 Please tap Send in WhatsApp.";
  form.reset();
});

// ================= AUTO SCROLL =================
// After "Open", the page glides down on its own, resting at each section,
// and stops at the RSVP form. Any touch/scroll/key hands control to the guest;
// it carries on after 10 s of no activity. Off for "reduce motion" users.
(function () {
  const SPEED = 40, PAUSE = 3000, IDLE = 10000, DELAY = 3000, RETRY = 500;
  const sc = document.scrollingElement || document.documentElement;
  let running = false, done = false, raf = 0, last = 0, acc = 0, pauseUntil = 0, timer = 0, panels = [];

  const topOf = el => Math.round(el.getBoundingClientRect().top + sc.scrollTop);
  function stopY() {
    const max = sc.scrollHeight - sc.clientHeight, r = document.getElementById("rsvp");
    return r ? Math.min(topOf(r), max) : max;
  }
  function blocked() {
    const a = document.activeElement, lbx = document.getElementById("lightbox");
    return document.hidden || document.body.classList.contains("locked") ||
      (lbx && !lbx.hidden) || (a && a.matches && a.matches("input,select,textarea"));
  }
  function step(t) {
    if (!running) return;
    if (!last) last = t;
    const dt = Math.min(100, t - last); last = t;
    if (t < pauseUntil) { raf = requestAnimationFrame(step); return; }
    const pos = sc.scrollTop, end = stopY();
    if (pos >= end - 1) { done = true; stop(); return; }
    acc += SPEED * dt / 1000;
    const move = Math.floor(acc);
    if (move >= 1) {
      acc -= move;
      let y = Math.min(end, pos + move), hit = null;
      for (const p of panels) {
        if (p._rested) continue;
        const top = topOf(p);
        if (top > pos && top <= y) { hit = p; y = top; break; }
      }
      sc.scrollTop = y;
      if (hit) { hit._rested = true; pauseUntil = t + PAUSE; }
    }
    raf = requestAnimationFrame(step);
  }
  function start() {
    clearTimeout(timer);
    if (done || running) return;
    if (blocked()) { timer = setTimeout(start, RETRY); return; }
    panels = [...document.querySelectorAll("main > section")].filter(s => s.offsetHeight > 0);
    sc.style.scrollBehavior = "auto";
    running = true; last = 0;
    raf = requestAnimationFrame(step);
  }
  function stop() {
    clearTimeout(timer);
    if (!running) return;
    running = false; cancelAnimationFrame(raf);
    sc.style.scrollBehavior = "";
  }
  function guestTook() {
    stop();
    if (!done) timer = setTimeout(start, IDLE);
  }
  document.getElementById("openBtn").addEventListener("click", () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setTimeout(() => {
      ["touchstart", "wheel", "mousedown", "keydown"].forEach(ev => addEventListener(ev, guestTook, { passive: true }));
    }, 0);
    timer = setTimeout(start, DELAY);
  }, { once: true });
})();
