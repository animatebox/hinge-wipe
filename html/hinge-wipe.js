/**
 * AnimateBox.dev — Hinge Wipe (HTML/JS)
 * https://animatebox.dev
 *
 * Nested square blocks hinge open beside a loading label, then a
 * conic mask wipes the cover away to reveal the page beneath.
 *
 * © AnimateBox.dev — free / licensed use per product terms.
 */

/* Classic script — expects window.gsap from vendor/gsap/dist/gsap.min.js (file:// safe). */
const gsap = globalThis.gsap;
if (!gsap) {
  throw new Error(
    "createHingeWipe: window.gsap missing — load ../vendor/gsap/dist/gsap.min.js first",
  );
}

const DEFAULTS = {
  /** Solid cover fill behind the hinge mark */
  coverColor: "#0b0b0c",
  /** Nested square fill */
  blockColor: "#f3f1ec",
  /** Loading label color */
  textColor: "#f3f1ec",
  /** Loading label copy */
  label: "Loading",
  /** How many nested hinge squares (2–6) */
  blockCount: 4,
  /** Square edge length (CSS length) */
  blockSize: "16px",
  /** Gap between nested squares (CSS length) */
  blockGap: "2px",
  /** Delay before the intro timeline starts (seconds) */
  startDelay: 0.35,
  /** Char fade stagger (seconds) */
  charStagger: 0.1,
  /** Nested hinge rotation duration (seconds) */
  hingeDuration: 0.65,
  /** Stagger between nested hinges (seconds) */
  hingeStagger: 0.75,
  /** Cover wipe duration (seconds) */
  wipeDuration: 1,
  /** Minimum time the cover stays up (ms) — raised to cover hinge stagger */
  minDuration: 3400,
  /** Hard cap waiting for tracked images (ms) */
  maxWait: 4200,
  /**
   * Root used to query images for real progress.
   * Element | selector | null. When null, timing is duration-based.
   */
  imageRoot: null,
  /** Skip after first complete in this browser tab session */
  oncePerSession: false,
  /** sessionStorage key when oncePerSession is true */
  sessionKey: "ab-hinge-wipe-done",
  /** Called after the overlay has finished and detached */
  onComplete: null,
  /** Force full motion even when reduced-motion is on (record harness) */
  forceMotion: false,
};

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)
  );
}

function markSessionDone(key) {
  try {
    sessionStorage.setItem(key, "1");
  } catch {
    /* private mode / blocked storage */
  }
}

function hasSeenThisSession(key) {
  try {
    return sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function resolveEl(value, fallback) {
  if (!value) return fallback || null;
  if (typeof value === "string") return document.querySelector(value);
  return value;
}

function applyTheme(root, opts) {
  const count = Math.max(
    2,
    Math.min(6, Math.round(Number(opts.blockCount) || DEFAULTS.blockCount)),
  );
  root.style.setProperty("--ab-hw-bg", opts.coverColor);
  root.style.setProperty("--ab-hw-block", opts.blockColor);
  root.style.setProperty("--ab-hw-fg", opts.textColor);
  root.style.setProperty("--ab-hw-block-size", opts.blockSize);
  root.style.setProperty("--ab-hw-gap", opts.blockGap);
  root.style.setProperty("--ab-hw-count", String(count));
}

function splitChars(labelEl, text) {
  labelEl.textContent = "";
  const chars = [];
  const raw = String(text || "");
  for (let i = 0; i < raw.length; i += 1) {
    const span = document.createElement("span");
    span.className = "ab-hinge-wipe__char";
    span.textContent = raw[i] === " " ? "\u00a0" : raw[i];
    labelEl.appendChild(span);
    chars.push(span);
  }
  return chars;
}

function buildBlocks(stack, count) {
  let parent = stack;
  const blocks = [];
  for (let i = 0; i < count; i += 1) {
    const block = document.createElement("div");
    block.className = "ab-hinge-wipe__block";
    block.setAttribute("aria-hidden", "true");
    parent.appendChild(block);
    blocks.push(block);
    parent = block;
  }
  return blocks;
}

/**
 * @param {HTMLElement | string} target Host element or selector
 * @param {Partial<typeof DEFAULTS>} options
 * @returns {{ destroy: () => void; setOptions: (next: object) => void; replay: () => void }}
 */
function createHingeWipe(target, options = {}) {
  const host =
    typeof target === "string" ? document.querySelector(target) : target;
  if (!host) throw new Error("createHingeWipe: root element not found");

  const opts = { ...DEFAULTS, ...options };
  let disposed = false;
  let finished = false;
  let runId = 0;
  let holdTimer = 0;
  let tl = null;
  let blocks = [];
  let chars = [];
  let stack = null;
  let label = null;

  const root = document.createElement("div");
  root.className = "ab-hinge-wipe";
  root.dataset.animatebox = "hinge-wipe";
  root.dataset.abBrand = "AnimateBox.dev";
  root.setAttribute("role", "status");
  root.setAttribute("aria-live", "polite");
  root.setAttribute("aria-label", "Loading");
  if (opts.forceMotion) root.dataset.forceMotion = "true";
  applyTheme(root, opts);

  const live = document.createElement("p");
  live.className = "ab-hinge-wipe__live";
  live.dataset.live = "";
  live.textContent = "Loading";

  function mountShell() {
    while (root.firstChild) root.removeChild(root.firstChild);

    const count = Math.max(
      2,
      Math.min(6, Math.round(Number(opts.blockCount) || DEFAULTS.blockCount)),
    );
    applyTheme(root, opts);

    stack = document.createElement("div");
    stack.className = "ab-hinge-wipe__stack";
    stack.setAttribute("aria-hidden", "true");
    blocks = buildBlocks(stack, count);

    label = document.createElement("p");
    label.className = "ab-hinge-wipe__label";
    label.setAttribute("aria-hidden", "true");
    chars = splitChars(label, opts.label);

    root.appendChild(stack);
    root.appendChild(label);
    root.appendChild(live);

    if (!root.parentNode) host.appendChild(root);
  }

  function teardownDom() {
    root.dataset.abDone = "true";
    root.classList.remove("is-fading", "is-snap");
    root.style.setProperty("--ab-hw-wipe", "0deg");
    if (root.parentNode) root.parentNode.removeChild(root);
  }

  function killTweens() {
    if (tl) {
      tl.kill();
      tl = null;
    }
    gsap.killTweensOf([root, ...blocks, ...chars, label].filter(Boolean));
  }

  function clearTimers() {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = 0;
    }
  }

  function finishExit() {
    if (disposed) return;
    finished = true;
    clearTimers();
    killTweens();
    if (opts.oncePerSession) markSessionDone(opts.sessionKey);
    teardownDom();
    if (typeof opts.onComplete === "function") opts.onComplete();
  }

  function beginExit(id) {
    if (id !== runId || finished || disposed) return;

    const reduced = prefersReducedMotion() && !opts.forceMotion;
    live.textContent = "Page ready";
    root.setAttribute("aria-label", "Page ready");

    if (tl) {
      tl.kill();
      tl = null;
    }

    const nested = blocks.slice(1);
    if (nested.length) gsap.set(nested, { rotation: 0 });
    gsap.set(chars, { opacity: 1 });
    gsap.set(blocks, { opacity: 1 });
    if (stack) gsap.set(stack, { scale: 1 });

    if (reduced) {
      root.classList.add("is-fading");
      holdTimer = window.setTimeout(() => {
        holdTimer = 0;
        if (id !== runId || disposed) return;
        finishExit();
      }, 400);
      return;
    }

    const wipeDur = Math.max(0.35, Number(opts.wipeDuration) || DEFAULTS.wipeDuration);

    tl = gsap.timeline({
      onComplete() {
        if (id !== runId || disposed) return;
        finishExit();
      },
    });

    tl.to([label, ...blocks], {
      opacity: 0,
      duration: 0.45,
      ease: "power2.out",
    });

    tl.to(
      root,
      {
        "--ab-hw-wipe": "90deg",
        duration: wipeDur,
        ease: "power3.inOut",
      },
      "-=0.1",
    );
  }

  function waitForImages() {
    const scope = resolveEl(opts.imageRoot, null);
    if (!scope) return Promise.resolve();

    const imgs = Array.from(scope.querySelectorAll("img"));
    if (!imgs.length) return Promise.resolve();

    const cap = Math.max(
      Number(opts.minDuration) || DEFAULTS.minDuration,
      Number(opts.maxWait) || DEFAULTS.maxWait,
    );

    return new Promise((resolve) => {
      let settled = 0;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };

      const timer = window.setTimeout(finish, cap);

      imgs.forEach((img) => {
        const hit = () => {
          settled += 1;
          if (settled >= imgs.length) {
            clearTimeout(timer);
            finish();
          }
        };
        if (img.complete) hit();
        else {
          img.addEventListener("load", hit, { once: true });
          img.addEventListener("error", hit, { once: true });
        }
      });
    });
  }

  function runSequence() {
    if (disposed) return;
    const id = ++runId;
    finished = false;
    clearTimers();
    killTweens();

    root.classList.add("is-snap");
    root.classList.remove("is-fading");
    root.dataset.abDone = "false";
    root.style.setProperty("--ab-hw-wipe", "0deg");
    mountShell();
    void root.offsetWidth;
    root.classList.remove("is-snap");

    live.textContent = "Loading";
    root.setAttribute("aria-label", "Loading");

    const nested = blocks.slice(1);
    const reduced = prefersReducedMotion() && !opts.forceMotion;
    const startDelay = Math.max(0, Number(opts.startDelay) || DEFAULTS.startDelay);
    const charStagger = Math.max(0, Number(opts.charStagger) || DEFAULTS.charStagger);
    const hingeDur = Math.max(0.2, Number(opts.hingeDuration) || DEFAULTS.hingeDuration);
    const hingeStagger = Math.max(0, Number(opts.hingeStagger) || DEFAULTS.hingeStagger);

    gsap.set(chars, { opacity: 0 });
    gsap.set(blocks, { opacity: 1 });
    gsap.set(stack, { scale: 1, transformOrigin: "25% center" });
    if (nested.length) {
      gsap.set(nested, { rotation: -180, transformOrigin: "left center" });
    }

    if (!reduced) {
      tl = gsap.timeline({ delay: startDelay });

      tl.to(chars, {
        opacity: 1,
        duration: 0.15,
        stagger: charStagger,
        ease: "none",
      });

      tl.from(
        stack,
        {
          scale: 0,
          duration: 0.35,
          ease: "back.out(1.8)",
          transformOrigin: "25% center",
        },
        "<",
      );

      if (nested.length) {
        tl.to(
          nested,
          {
            rotation: 0,
            duration: hingeDur,
            ease: "power3.inOut",
            stagger: hingeStagger,
          },
          "<0.25",
        );
      }
    } else {
      gsap.set(chars, { opacity: 1 });
      if (nested.length) gsap.set(nested, { rotation: 0 });
    }

    const nestedCount = nested.length;
    const introMs = reduced
      ? 0
      : Math.round(
          (startDelay +
            Math.max(chars.length * charStagger + 0.15, 0.35) +
            0.25 +
            hingeDur +
            hingeStagger * Math.max(0, nestedCount - 1) +
            0.2) *
            1000,
        );
    const min = Math.max(
      introMs,
      Math.max(0, Number(opts.minDuration) || DEFAULTS.minDuration),
    );
    const t0 = performance.now();

    Promise.resolve(waitForImages()).then(() => {
      if (id !== runId || disposed || finished) return;
      const elapsed = performance.now() - t0;
      const remain = Math.max(0, min - elapsed);
      holdTimer = window.setTimeout(() => {
        holdTimer = 0;
        if (id !== runId || disposed || finished) return;
        beginExit(id);
      }, remain);
    });
  }

  if (opts.oncePerSession && hasSeenThisSession(opts.sessionKey)) {
    markSessionDone(opts.sessionKey);
    if (typeof opts.onComplete === "function") opts.onComplete();
  } else {
    runSequence();
  }

  return {
    setOptions(next = {}) {
      if (disposed) return;
      Object.assign(opts, next);
      if (opts.forceMotion) root.dataset.forceMotion = "true";
      else delete root.dataset.forceMotion;
      applyTheme(root, opts);
      if (label) chars = splitChars(label, opts.label);
    },
    replay() {
      if (disposed) return;
      try {
        sessionStorage.removeItem(opts.sessionKey);
      } catch {
        /* ignore */
      }
      runSequence();
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      finished = true;
      clearTimers();
      killTweens();
      if (root.parentNode) root.parentNode.removeChild(root);
    },
  };
}

/* Classic script — works under file:// (ES modules do not). */
globalThis.createHingeWipe = createHingeWipe;
globalThis.hingeWipeDefaults = DEFAULTS;
