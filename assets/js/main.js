/* ═══════════════════════════════════════════════════════════
   NANOROUTES — motion layer
   GSAP + ScrollTrigger + Lenis. Everything degrades: if the
   CDN fails or reduced-motion is set, the page is fully
   readable and every element is visible.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var doc = document;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGSAP = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';

  doc.getElementById('yr').textContent = new Date().getFullYear();

  /* ── always-on UI (works without GSAP) ─────────────────── */
  initMenu(hasGSAP && !reduced);
  initTilt();

  /* ── no motion path: reveal everything, stop ───────────── */
  if (reduced || !hasGSAP) {
    doc.documentElement.classList.add('no-motion');
    each('[data-reveal]', function (el) { el.style.opacity = 1; el.style.transform = 'none'; });
    each('[data-morph="in"]', function (el) { el.style.opacity = 1; });
    each('[data-morph="out"]', function (el) { el.style.display = 'none'; });
    staticScenes();
    return;
  }

  /* Scene switching without animation — the story still advances,
     it just cuts instead of fading. */
  function staticScenes() {
    var steps = qsa('[data-scene-trigger]');
    if (!steps.length || !('IntersectionObserver' in window)) {
      each('[data-scene="1"]', function (el) { el.classList.add('is-on'); });
      each('.how__step', function (el) { el.classList.add('is-on'); });
      return;
    }
    doc.querySelector('[data-scene="1"]').classList.add('is-on');
    steps[0].classList.add('is-on');

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var id = e.target.getAttribute('data-scene-trigger');
        each('.how__scene', function (s) {
          s.classList.toggle('is-on', s.getAttribute('data-scene') === id);
        });
        steps.forEach(function (s) { s.classList.toggle('is-on', s === e.target); });
      });
    }, { rootMargin: '-45% 0px -45% 0px' });

    steps.forEach(function (s) { io.observe(s); });
  }

  var gsap = window.gsap;
  var ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);

  // On phones the URL bar collapsing changes viewport height, which would
  // otherwise fire a refresh mid-scroll and visibly jump every pinned scene.
  ScrollTrigger.config({ ignoreMobileResize: true });

  // Anything above this pins; anything below plays unpinned. Pinning against
  // a resizing mobile viewport is the single biggest source of scroll jank.
  var DESKTOP = '(min-width: 721px)';
  var MOBILE = '(max-width: 720px)';

  // Where mobile entry animations run. They used to start at 'top 92%' and
  // finish by 'top 42%', so everything had already played out while the
  // content was still near the bottom of the screen. This band keeps them
  // mid-flight as the content crosses the middle.
  var ENTER = { start: 'top 86%', end: 'top 26%' };

  initSmoothScroll();
  prepareStrokes();
  initHero();
  initReveals();
  initDrawScenes();
  initProblem();
  initMobileFlow();
  initParallax();
  initNIS();
  initHow();
  initVision();
  initSectionMotion();
  initNavAutohide();

  ScrollTrigger.refresh();
  // after the first refresh, so the document height already includes pin spacers
  initThread();
  window.addEventListener('load', function () {
    ScrollTrigger.refresh();
    if (rebuildThread) rebuildThread();
  });

  /* ═══════════════════════════════════════════════════════
     Smooth scroll — Lenis driven by the GSAP ticker so
     ScrollTrigger and the scroller never disagree.
     ═══════════════════════════════════════════════════════ */
  function initSmoothScroll() {
    var Lenis = window.Lenis;
    if (!Lenis) return;

    var lenis = new Lenis({
      duration: 1.15,
      easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
      smoothWheel: true,
      touchMultiplier: 1.6
    });

    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);

    // anchor links go through Lenis
    each('a[href^="#"]', function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href');
        if (id.length < 2) return;
        var target = doc.querySelector(id);
        if (!target) return;
        e.preventDefault();
        closeMenu();
        lenis.scrollTo(target, { offset: 0, duration: 1.3 });
      });
    });

    window.__lenis = lenis;
  }

  /* ═══════════════════════════════════════════════════════
     Stroke preparation — every [data-draw] gets its own
     dash length so it can be "drawn" rather than faded.
     ═══════════════════════════════════════════════════════ */
  function prepareStrokes() {
    each('[data-draw]', function (el) {
      var len = 0;
      try { len = el.getTotalLength(); } catch (err) { len = 0; }
      if (!len || !isFinite(len)) { el.removeAttribute('data-draw'); return; }
      el.__len = len;
      gsap.set(el, { strokeDasharray: len, strokeDashoffset: len });
    });
  }

  // draw a set of paths; returns a tween/timeline
  function draw(targets, opts) {
    opts = opts || {};
    return gsap.to(targets, Object.assign({
      strokeDashoffset: 0,
      duration: opts.duration || 1.4,
      ease: opts.ease || 'power2.out',
      stagger: opts.stagger === undefined ? 0.05 : opts.stagger
    }, opts.extra || {}));
  }

  // undraw (line retracts). Overshoot the length by a couple of units so the
  // round line-cap is pulled past the end too — at exactly __len it stays
  // behind as a stray dot.
  function undraw(targets, opts) {
    opts = opts || {};
    return gsap.to(targets, {
      strokeDashoffset: function (i, t) { return (t.__len || 0) + 3; },
      duration: opts.duration || 1,
      ease: opts.ease || 'power2.in',
      stagger: opts.stagger === undefined ? 0.03 : opts.stagger
    });
  }

  /* ═══════════════════════════════════════════════════════
     01 · Hero — headline lines rise, illustration draws in
     ═══════════════════════════════════════════════════════ */
  function initHero() {
    var lines = qsa('.hero__h1 .line');
    // the .line elements carry [data-reveal] (opacity 0) purely as a
    // no-JS guard — the words inside are what actually animate.
    gsap.set(lines, { opacity: 1, y: 0 });
    lines.forEach(function (l) { gsap.set(l.children, { yPercent: 115 }); });

    var tl = gsap.timeline({ delay: 0.15 });

    tl.to(lines[0] ? lines[0].children : [], {
      yPercent: 0, duration: 1.15, ease: 'expo.out', stagger: 0.06
    })
      .to(lines[1] ? lines[1].children : [], {
        yPercent: 0, duration: 1.15, ease: 'expo.out', stagger: 0.06
      }, '-=0.95');

    // the line arrives before the words settle
    tl.add(draw(qsa('.hero__art [data-draw]'), {
      duration: 2.2, stagger: 0.035, ease: 'power2.inOut'
    }), 0);

    // hero recedes as the page moves on
    gsap.to('.hero__art', {
      yPercent: 12, opacity: 0.25, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true }
    });
    gsap.to('.hero__body', {
      yPercent: -8, opacity: 0.15, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true }
    });
  }

  /* ═══════════════════════════════════════════════════════
     Generic reveals — text rises, illustrations draw
     ═══════════════════════════════════════════════════════ */
  function initReveals() {
    // Hero items are handled by the intro timeline, and the rows below are
    // driven by initSectionMotion's scrubbed tweens. Two tweens writing the
    // same opacity is how the "Inside the System" stranding bug happened;
    // each element gets exactly one owner.
    var SCRUBBED = '.track, .channel';
    var items = qsa('[data-reveal]').filter(function (el) {
      return !el.closest('.hero') && !el.matches(SCRUBBED);
    });

    var mmr = gsap.matchMedia();

    mmr.add(DESKTOP, function () {
      items.forEach(function (el) {
        gsap.to(el, {
          opacity: 1, y: 0, duration: 1, ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 88%', once: true }
        });
      });
    });

    // On mobile every element rising 24px from below — in every section, all
    // the way down — is what makes the page feel like one long scroll. Here
    // the reveal is opacity only; the movement and its DIRECTION come from
    // the section wrapper in initMobileFlow.
    mmr.add(MOBILE, function () {
      items.filter(function (el) {
        // written in by initProblem instead
        return !el.closest('.problem') || !el.matches('.steps li, .lead');
      }).forEach(function (el) {
        gsap.to(el, {
          opacity: 1, y: 0, duration: 0.6, ease: 'power2.out',
          scrollTrigger: { trigger: el, start: 'top 80%', once: true }
        });
      });
    });

  }

  /* ═══════════════════════════════════════════════════════
     Section 2, mobile: the points write themselves in.

     The section is held by CSS sticky (see the stylesheet) and each
     point is revealed left-to-right with a clip-path wipe across that
     travel, one after another — so the argument assembles itself while
     the page stays still, rather than the whole section sliding in as
     one finished block.
     ═══════════════════════════════════════════════════════ */
  function initProblem() {
    var sec = doc.querySelector('.problem');
    if (!sec) return;
    var pts = qsa('.problem .steps li, .problem .lead');
    if (!pts.length) return;

    var mm = gsap.matchMedia();
    mm.add(MOBILE, function () {
      gsap.set(pts, { clipPath: 'inset(0% 100% 0% 0%)', opacity: 0.12 });

      var tl = gsap.timeline({
        scrollTrigger: {
          trigger: sec, start: 'top top', end: 'bottom bottom', scrub: true
        }
      });

      pts.forEach(function (el, i) {
        tl.to(el, {
          clipPath: 'inset(0% 0% 0% 0%)', opacity: 1,
          duration: 1, ease: 'none'
        }, i * 1.15);            // each waits for the one before it
      });
      // a beat at the end so the last point is readable before release
      tl.to({}, { duration: 0.6 });
    });
  }

  /* ═══════════════════════════════════════════════════════
     Mobile section flow.

     The complaint this answers: on a phone the page read as one
     continuous downward scroll, because every section entered the same
     way (up from the bottom) and left the same way (straight off the
     top). Here each section ARRIVES from an assigned direction and
     RECEDES as it leaves — fading and scaling back rather than simply
     sliding away — so sections read as separate moments rather than as
     more of the same column.

     Directions alternate deliberately. -1 enters from the left,
     +1 from the right, 0 keeps the vertical rise (used where the
     section already owns a motion of its own).
     ═══════════════════════════════════════════════════════ */
  function initMobileFlow() {
    var mm = gsap.matchMedia();

    mm.add(MOBILE, function () {
      var DIR = {
        problem: -1,
        nis: 0,            // owns the tangle-to-route morph
        how: 0,            // owns the four-stage sequence
        research: 1,
        recognition: -1,
        internships: 1,
        collaborate: -1,
        investors: 1,
        contact: 0         // the closing statement arrives square
      };

      qsa('main > section').forEach(function (sec) {
        if (sec.classList.contains('hero')) return;   // has its own intro

        var dir = DIR[sec.id] || 0;
        var wrap = sec.querySelector('.wrap, .nis__pin');

        // ── arrival ──
        // .how has two wrappers and its own scrollytelling; .nis is pinned and
        // ScrollTrigger owns a pinned element's position — animating it here
        // as well would fight the pin.
        if (wrap && sec.id !== 'how' && sec.id !== 'nis' && sec.id !== 'problem') {
          gsap.fromTo(wrap,
            dir === 0 ? { y: 54, opacity: 0 } : { x: dir * 68, opacity: 0 },
            {
              x: 0, y: 0, opacity: 1, ease: 'none',
              scrollTrigger: {
                trigger: sec, start: ENTER.start, end: ENTER.end, scrub: true
              }
            });
        }

        // ── departure ──
        // Range is measured from the section BOTTOM, so for any section
        // shorter than the viewport a generous start fires while the section
        // is still fully on screen — NIS is 648px tall in an 844px viewport
        // and began fading the moment it was centred. Starting at 'bottom 40%'
        // means at least the lower half has already left before anything dims.
        gsap.fromTo(sec,
          { opacity: 1, scale: 1 },
          {
            opacity: 0.06, scale: 0.955, ease: 'power2.in',
            transformOrigin: '50% 20%',
            scrollTrigger: {
              trigger: sec, start: 'bottom 40%', end: 'bottom -10%', scrub: true
            }
          });
      });
    });
  }

  /* ═══════════════════════════════════════════════════════
     Illustration drawing.

     `.invest__art` was missing from this list, so its paths were
     prepared by prepareStrokes (dasharray set, fully offset) and then
     never drawn — the Investors drawing was invisible at every size.

     Desktop draws once on entry. Mobile draws on SCRUB: with parallax
     turned down on a phone, tying the drawing itself to the scroll is
     what makes the page feel responsive to the finger rather than like
     a stack of static blocks.
     ═══════════════════════════════════════════════════════ */
  function initDrawScenes() {
    var scenes = qsa([
      '.problem__art', '.collab__art', '.invest__art',
      '.card__ill', '.recog__mark', '.track__arrow', '.how__inline'
    ].join(','));
    if (!scenes.length) return;

    var mm = gsap.matchMedia();

    mm.add(DESKTOP, function () {
      scenes.forEach(function (scene) {
        var paths = scene.querySelectorAll('[data-draw]');
        if (!paths.length) return;
        ScrollTrigger.create({
          trigger: scene, start: 'top 85%', once: true,
          onEnter: function () { draw(paths, { duration: 1.5, stagger: 0.05 }); }
        });
      });
    });

    mm.add(MOBILE, function () {
      scenes.forEach(function (scene) {
        var paths = scene.querySelectorAll('[data-draw]');
        if (!paths.length) return;
        gsap.fromTo(paths,
          { strokeDashoffset: function (i, t) { return t.__len || 0; } },
          {
            strokeDashoffset: 0, ease: 'none', stagger: 0.1,
            scrollTrigger: {
              trigger: scene, start: ENTER.start, end: ENTER.end, scrub: true
            }
          });
      });
    });
  }

  /* ═══════════════════════════════════════════════════════
     Parallax — depth layers scrub at different rates.
     data-parallax="-120" → travels 120px against the scroll.
     ═══════════════════════════════════════════════════════ */
  function initParallax() {
    // Runs at both sizes, but not at the same rate. The reason it was
    // desktop-only before no longer holds: the phone illustrations are now
    // full-bleed rather than boxed inside a 20px gutter, so the depth layers
    // have room to travel and read as depth instead of jitter.
    var mm = gsap.matchMedia();

    mm.add(MOBILE, function () {
      each('[data-parallax]', function (el) {
        var dist = (parseFloat(el.getAttribute('data-parallax')) || 0) * 0.55;
        var host = el.closest('section') || el.parentElement;
        gsap.fromTo(el, { y: -dist * 0.5 }, {
          y: dist * 0.5, ease: 'none',
          // scrub:true, not a number — direct, so it tracks the finger 1:1
          // instead of easing toward the scroll position a beat behind it
          scrollTrigger: { trigger: host, start: 'top bottom', end: 'bottom top', scrub: true }
        });
      });
    });

    mm.add(DESKTOP, function () {
    each('[data-parallax]', function (el) {
      var dist = parseFloat(el.getAttribute('data-parallax')) || 0;
      var host = el.closest('section') || el.parentElement;
      gsap.fromTo(el,
        { y: -dist * 0.5 },
        {
          y: dist * 0.5, ease: 'none',
          scrollTrigger: {
            trigger: host,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true
          }
        }
      );
    });
    });
  }

  /* ═══════════════════════════════════════════════════════
     03 · NIS — pinned morph: the tangle retracts, the
     route draws in, and the copy changes with it.
     ═══════════════════════════════════════════════════════ */
  function initNIS() {
    var pin = doc.querySelector('.nis__pin');
    if (!pin) return;

    var outArt = pin.querySelectorAll('.nis__stage [data-morph="out"] [data-draw]');
    var inArt = pin.querySelectorAll('.nis__stage [data-morph="in"] [data-draw]');
    var outTxt = pin.querySelectorAll('.nis__copy [data-morph="out"]');
    var inTxt = pin.querySelectorAll('.nis__copy [data-morph="in"]');

    // the route group is present from the start; its paths are simply
    // undrawn, so nothing pops in — the line arrives by being drawn.
    gsap.set(pin.querySelector('.nis__stage [data-morph="in"]'), { opacity: 1 });
    gsap.set(inTxt, { y: 18 });

    // The tangle is the "before" state, so it starts fully drawn. It must NOT
    // get its own entrance tween: that tween and the scrubbed undraw below
    // both write strokeDashoffset, and whichever finishes last wins — which
    // left the tangle and the resolved route drawn on top of each other.
    gsap.set(outArt, { strokeDashoffset: 0 });

    // the morph itself, identical on both sizes — only the scroll range
    // and whether the section is pinned differ
    function morph(range) {
      var tl = gsap.timeline({ scrollTrigger: range });
      tl.to({}, { duration: 0.25 })                                // hold on the tangle
        .add(undraw(outArt, { duration: 1, stagger: 0.06 }), 0.25)
        .to(outTxt, { opacity: 0, y: -18, duration: 0.5 }, 0.35)
        .to(inTxt, { opacity: 1, y: 0, duration: 0.6 }, 0.75)
        .add(draw(inArt, { duration: 1.4, stagger: 0.07, ease: 'power2.out' }), 0.7)
        .to({}, { duration: 0.4 });
      return tl;
    }

    var mm = gsap.matchMedia();

    mm.add(DESKTOP, function () {
      morph({
        trigger: '.nis', start: 'top top', end: '+=180%',
        pin: pin, scrub: 0.8, anticipatePin: 1
      });
    });

    mm.add(MOBILE, function () {
      // No pin, so the morph plays across the section's own height. Two things
      // it needs on a phone: scrub:true (a numeric scrub eases via the ticker
      // and was leaving the morph parked at its end state, so all you ever saw
      // was "One system. One route."), and a range that starts once the section
      // is actually on screen — otherwise the whole tangle-to-route change is
      // spent before the reader arrives.
      // Range is '+=' rather than 'bottom …' so the morph's scroll distance
      // is independent of how tall the section happens to be — the section
      // no longer has to be padded out just to give the scrub room.
      // The tangle needs to still be on screen when the section is centred,
      // and the resolve needs to happen as it crosses the middle — hence a
      // start well after the section appears and a range set in viewport
      // units rather than tied to the section's own (short) height.
      // No JS pin here — .nis__pin is held by CSS position:sticky (see the
      // stylesheet). This range maps the morph exactly onto the sticky
      // travel: 'top top' is where the box starts holding, 'bottom bottom'
      // is where it lets go. The section stays visually still throughout,
      // as it does on desktop.
      morph({ trigger: '.nis', start: 'top top', end: 'bottom bottom', scrub: true });
    });
  }

  /* ═══════════════════════════════════════════════════════
     04 · How — sticky illustration, four scenes, each one
     drawn the first time its step becomes active.
     ═══════════════════════════════════════════════════════ */
  function initHow() {
    var steps = qsa('[data-scene-trigger]');
    if (!steps.length) return;

    // frame is permanent
    draw(qsa('.how__frame [data-draw]'), { duration: 1.6 });

    // Which step is "current" is decided by measuring, every scroll update,
    // which one straddles a reference line — not by enter/exit callbacks.
    // Callbacks are order-dependent and get skipped on a fast scroll or a
    // jump (anchor link, restored position), which left the illustration
    // showing one stage while a different stage was highlighted.
    var current = null;

    function pick() {
      // On mobile the sticky band occupies the top of the screen, so the line
      // a step must cross to become current sits lower down.
      var line = window.innerHeight *
        (window.matchMedia('(max-width: 1040px)').matches ? 0.68 : 0.5);
      var best = null, bestDist = Infinity;

      steps.forEach(function (step) {
        var r = step.getBoundingClientRect();
        // a step crossing the line always wins outright
        var d = (r.top <= line && r.bottom >= line)
          ? -1
          : Math.abs(r.top + r.height / 2 - line);
        if (d < bestDist) { bestDist = d; best = step; }
      });

      if (best && best !== current) {
        current = best;
        setScene(best, steps);
      }
    }

    var mmHow = gsap.matchMedia();

    // ── side by side: measure which step crosses the reference line ──
    mmHow.add('(min-width: 1041px)', function () {
      ScrollTrigger.create({
        trigger: '.how', start: 'top bottom', end: 'bottom top',
        onUpdate: pick, onRefresh: pick
      });
      pick();
    });

    // ── stacked: a carousel ──
    // The steps are stacked in one box (CSS), so their document positions are
    // identical and pick() cannot be used. Position and active stage both come
    // from a single scroll progress instead: the outgoing step leaves left,
    // the next arrives from the right, and the drawing swaps with them.
    mmHow.add('(max-width: 1040px)', function () {
      var n = steps.length;
      var shown = -1;

      function place(progress) {
        var pos = progress * (n - 1);               // 0 → n-1, one per step
        steps.forEach(function (step, i) {
          var off = i - pos;                        // 0 = centred
          var clamped = Math.max(-1.2, Math.min(1.2, off));
          gsap.set(step, {
            xPercent: clamped * 108,                // 108 clears the edge
            opacity: 1 - Math.min(1, Math.abs(off) * 1.25),
            pointerEvents: Math.abs(off) < 0.5 ? 'auto' : 'none'
          });
        });

        var active = Math.max(0, Math.min(n - 1, Math.round(pos)));
        if (active !== shown) {
          shown = active;
          setScene(steps[active], steps);
        }
      }

      var st = ScrollTrigger.create({
        trigger: '.how', start: 'top top', end: 'bottom bottom', scrub: true,
        onUpdate: function (self) { place(self.progress); },
        onRefresh: function (self) { place(self.progress); }
      });
      place(st.progress || 0);

      return function () {                          // matchMedia cleanup
        gsap.set(steps, { clearProps: 'transform,opacity,pointerEvents' });
      };
    });
  }

  // The active scene is expressed ONLY as a class, and CSS owns the fade.
  // Deliberately not a GSAP tween: a tween writes an inline opacity, so a
  // tick dropped mid-transition (fast scroll, background tab, restored
  // scroll position) strands the wrong inline value on top of the CSS and
  // two stages render at once. A class can't be stranded — whatever happens
  // to the animation, the end state is whatever the class says.
  function setScene(step, steps) {
    var id = step.getAttribute('data-scene-trigger');
    var scene = doc.querySelector('[data-scene="' + id + '"]');
    if (!scene) return;

    each('.how__scene', function (s) { s.classList.toggle('is-on', s === scene); });
    steps.forEach(function (s) { s.classList.toggle('is-on', s === step); });

    if (!scene.__drawn) {
      scene.__drawn = true;
      draw(scene.querySelectorAll('[data-draw]'), { duration: 1.2, stagger: 0.06 });
    }
  }

  /* ═══════════════════════════════════════════════════════
     09 · Vision — three fields converge into one trunk
     ═══════════════════════════════════════════════════════ */
  function initVision() {
    var pin = doc.querySelector('.vision__pin');
    if (!pin) return;

    var branches = pin.querySelectorAll('[data-conv]');
    var rest = [];
    each('.vision__art [data-draw]', function (el) {
      if (!el.hasAttribute('data-conv')) rest.push(el);
    });
    var tags = pin.querySelectorAll('.vision__tag');
    gsap.set(tags, { opacity: 0, x: -20 });
    gsap.set('.vision__copy .h1-alt, .vision__copy .lead', { opacity: 0, y: 34 });

    function converge(range) {
      var tl = gsap.timeline({ scrollTrigger: range });
      tl.to(tags, { opacity: 1, x: 0, duration: 0.5, stagger: 0.12 }, 0)
        .add(draw(branches, { duration: 1.2, stagger: 0.12, ease: 'power2.inOut' }), 0.1)
        .add(draw(rest, { duration: 1, stagger: 0.06, ease: 'power2.out' }), 1.0)
        .to('.vision__copy .h1-alt', { y: 0, opacity: 1, duration: 0.8 }, 0.9)
        .to('.vision__copy .lead', { y: 0, opacity: 1, duration: 0.8 }, 1.1)
        .to({}, { duration: 0.5 });
      return tl;
    }

    var mm = gsap.matchMedia();

    mm.add(DESKTOP, function () {
      converge({
        trigger: '.vision', start: 'top top', end: '+=140%',
        pin: pin, scrub: 0.8, anticipatePin: 1
      });
    });

    mm.add(MOBILE, function () {
      converge({ trigger: '.vision', start: 'top 72%', end: 'bottom 80%', scrub: 0.6 });
    });
  }

  /* ═══════════════════════════════════════════════════════
     Lower-half motion.

     Everything below "Inside the System" previously had only a
     one-shot fade-up, so the whole back half of the page felt
     inert next to the pinned scenes. These are scroll-LINKED
     (scrub) rather than fire-once, so the reader's scroll keeps
     driving something the entire way down.
     ═══════════════════════════════════════════════════════ */
  function initSectionMotion() {
    var mm = gsap.matchMedia();

    // Counter-drift effects are desktop-only for the same reason as
    // initParallax. Phones keep the draw-on-scroll and the per-row
    // reveals below, which read clearly at any size.
    mm.add(DESKTOP, function () {
    // Research: three planes inside every item, not one.
    // The illustration is the nearest and travels furthest, the title sits
    // behind it, the prose barely moves — which is what actually reads as
    // depth. The previous version moved the illustration ~26px across a
    // 2000px scroll, which is invisible.
    qsa('.card').forEach(function (card, i) {
      var range = {
        trigger: card, start: 'top bottom', end: 'bottom top', scrub: 0.55
      };
      // right-hand items are offset down, so they get a slightly different
      // rate — the whole grid then drifts on a diagonal instead of in tracks
      var lead = (i % 2 === 0) ? 1 : 0.78;

      var art = card.querySelector('.card__ill');
      if (art) {
        gsap.fromTo(art,
          { y: 130 * lead, scale: 1.06 },
          { y: -130 * lead, scale: 0.97, ease: 'none', scrollTrigger: range });
      }
      // Title and prose share ONE rate. Moving them at different rates makes
      // adjacent lines drift together and apart, which reads as a spacing bug
      // rather than as depth — the separation has to be between the
      // illustration and the text block, not inside the text block.
      var text = card.querySelectorAll('h3, p');
      if (text.length) {
        gsap.fromTo(text, { y: 42 * lead }, { y: -42 * lead, ease: 'none', scrollTrigger: range });
      }
    });

    // Background planes, driven explicitly rather than through the generic
    // [data-parallax] helper — that helper's range left them finishing their
    // travel around the middle of the section, so the backdrop sat still for
    // the second half. Pinned to the section's own full scroll span.
    // Travel per plane, back to front. All three stay BELOW the foreground
    // illustration's 260px, otherwise the backdrop races past the thing in
    // front of it and the depth cue inverts.
    [['.research__bg-far', 60], ['.research__bg-mid', 120], ['.research__bg-near', 190]]
      .forEach(function (pair) {
        var el = doc.querySelector(pair[0]);
        if (!el) return;
        gsap.fromTo(el, { y: pair[1] * 0.5 }, {
          y: -pair[1] * 0.5, ease: 'none',
          scrollTrigger: {
            trigger: '.research',
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.7,
            invalidateOnRefresh: true
          }
        });
      });

    // the heading block holds back against the items moving past it.
    // Targets the WRAPPER, never the children — they own their own reveal.
    var head = doc.querySelector('.research__head');
    if (head) {
      gsap.fromTo(head, { y: 46 }, {
        y: -46, ease: 'none',
        scrollTrigger: { trigger: '.research', start: 'top bottom', end: 'bottom top', scrub: 0.8 }
      });
    }

    // Recognition: the award mark holds back slightly against its card
    var mark = doc.querySelector('.recog__mark');
    if (mark) {
      gsap.fromTo(mark, { y: 22, rotate: -3 }, {
        y: -22, rotate: 3, ease: 'none',
        scrollTrigger: { trigger: '.recog__card', start: 'top bottom', end: 'bottom top', scrub: 0.6 }
      });
    }

    });

    /* ── mobile ──────────────────────────────────────────
       Phones get their own motion rather than a scaled-down copy of the
       desktop rig: the whole drawing block travels and breathes, on top of
       the inner depth layers from initParallax and the scrub-drawn strokes
       from initDrawScenes. Text is left alone — moving body copy on a small
       screen costs more in legibility than it returns in depth. */
    mm.add(MOBILE, function () {
      var art = qsa([
        '.problem__art', '.nis__stage', '.collab__art', '.invest__art',
        '.how__inline', '.card__ill', '.recog__mark'
      ].join(','));

      art.forEach(function (el, i) {
        var d = 44 + (i % 3) * 12;          // vary the rate so blocks don't move in lockstep
        gsap.fromTo(el,
          { y: d, scale: 1.045 },
          {
            y: -d, scale: 0.985, ease: 'none',
            scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true }
          });
      });

      // the section headings hold back a little against the art
      qsa('.research__head, .problem__text, .intern__cta').forEach(function (el) {
        gsap.fromTo(el, { y: 26 }, {
          y: -26, ease: 'none',
          scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true }
        });
      });
    });

    // Internship tracks and contact channels: each row resolves on its own
    // as it crosses the lower third, so the lists animate down rather than
    // arriving as one block.
    qsa('.track, .channel').forEach(function (row) {
      gsap.fromTo(row,
        { xPercent: -2, opacity: 0.45 },
        {
          xPercent: 0, opacity: 1, ease: 'none',
          scrollTrigger: { trigger: row, start: 'top 88%', end: 'top 46%', scrub: 0.5 }
        }
      );
    });

    // Collaboration art counter-drifts against its own section. Only
    // elements WITHOUT data-reveal belong here, for the same one-owner reason.
    mm.add(DESKTOP, function () {
      var el = doc.querySelector('.collab__art');
      if (!el) return;
      gsap.fromTo(el, { y: 34 }, {
        y: -34, ease: 'none',
        scrollTrigger: { trigger: el.closest('section') || el, start: 'top bottom', end: 'bottom top', scrub: 0.7 }
      });
    });

    // the closing mark draws itself as the page runs out
    var end = doc.querySelector('.contact__end');
    if (end) {
      var paths = end.querySelectorAll('[data-draw]');
      gsap.to(paths, {
        strokeDashoffset: 0, ease: 'none', stagger: 0.15,
        scrollTrigger: { trigger: end, start: 'top 95%', end: 'bottom 85%', scrub: 0.6 }
      });
    }
  }

  /* ═══════════════════════════════════════════════════════
     The routing — several continuous traces running the height
     of the document, drawn by scroll position.

     Built in JS at 1:1 pixel scale on purpose. A stretched viewBox
     with vector-effect:non-scaling-stroke makes the browser measure
     stroke-dasharray in screen space while getTotalLength() returns
     viewBox units; the two disagree and the "draw" renders as a
     dashed line instead of one continuous stroke.

     Geometry is orthogonal runs joined by 45-degree chamfers — the
     same language as the hero art — so it reads as routing, not as
     a stray hair. Every trace is a single unbroken subpath.
     ═══════════════════════════════════════════════════════ */
  var rebuildThread = null;

  function initThread() {
    var host = doc.querySelector('.thread');
    if (!host) return;
    var svg = host.querySelector('svg');
    if (!svg) return;

    var NS = 'http://www.w3.org/2000/svg';
    var live = [];

    // seeded, so the routing is identical on every rebuild and resize
    // rather than reshuffling itself under the reader
    function rng(seed) {
      return function () {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
      };
    }

    // where the text column actually starts and ends
    function textEdges(W) {
      var wrap = doc.querySelector('.wrap');
      if (!wrap) return { left: W * 0.08, right: W * 0.92 };
      var box = wrap.getBoundingClientRect();
      var cs = window.getComputedStyle(wrap);
      return {
        left: box.left + parseFloat(cs.paddingLeft),
        right: box.right - parseFloat(cs.paddingRight)
      };
    }

    // vertical run, 45-degree chamfer, vertical run, ... one subpath
    function trace(startX, yFrom, yTo, jogs) {
      var d = 'M' + startX.toFixed(1) + ' ' + yFrom.toFixed(1);
      var cx = startX;
      for (var i = 0; i < jogs.length; i++) {
        var nx = jogs[i].x, dx = nx - cx;
        d += ' V' + jogs[i].y.toFixed(1);
        d += ' L' + nx.toFixed(1) + ' ' + (jogs[i].y + Math.abs(dx)).toFixed(1);
        cx = nx;
      }
      return d + ' V' + yTo.toFixed(1);
    }

    function build() {
      live.forEach(function (t) {
        if (t.scrollTrigger) t.scrollTrigger.kill();
        t.kill();
      });
      live = [];
      while (svg.firstChild) svg.removeChild(svg.firstChild);

      var W = doc.documentElement.clientWidth;
      var H = Math.max(doc.body.scrollHeight, doc.documentElement.scrollHeight);
      if (!W || !H) return;

      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);

      // Corridors are derived from where the text column actually begins, so
      // a route can never end up underneath a paragraph. On a phone the gutter
      // is only ~20px, which collapses each band to a hairline rail hugging
      // the screen edge — correct: there genuinely is no room to wander there.
      var edge = textEdges(W);
      var inset = W > 900 ? 14 : 4;
      var bands = {
        l: { min: inset, max: Math.max(inset + 10, edge.left - 14) },
        r: { min: Math.min(W - inset - 10, edge.right + 14), max: W - inset }
      };
      var roomy = (bands.l.max - bands.l.min) > 40;

      var specs = roomy
        ? [{ b: 'l', seed: 7,  op: 0.26, from: 0.02, to: 1.00, n: 8, scrub: 0.5 },
           { b: 'r', seed: 23, op: 0.20, from: 0.09, to: 0.95, n: 7, scrub: 0.7 },
           { b: 'l', seed: 41, op: 0.11, from: 0.17, to: 0.88, n: 6, scrub: 0.9 },
           { b: 'r', seed: 59, op: 0.11, from: 0.24, to: 1.00, n: 7, scrub: 0.6 }]
        : [{ b: 'l', seed: 7,  op: 0.18, from: 0.04, to: 1.00, n: 6, scrub: 0.5 },
           { b: 'r', seed: 23, op: 0.13, from: 0.12, to: 0.93, n: 5, scrub: 0.8 }];

      specs.forEach(function (spec) {
        var band = bands[spec.b];
        // the phone bands are deliberately narrow (~10px); only bail if a
        // band has genuinely collapsed, or the routing vanishes on mobile
        if (band.max - band.min < 6) return;

        var rand = rng(spec.seed);
        var yFrom = H * spec.from, yTo = H * spec.to, span = yTo - yFrom;
        var jogs = [];
        for (var i = 1; i <= spec.n; i++) {
          jogs.push({
            y: yFrom + span * (i / (spec.n + 1)) + (rand() - 0.5) * span * 0.07,
            x: band.min + rand() * (band.max - band.min)
          });
        }

        var path = doc.createElementNS(NS, 'path');
        path.setAttribute('d', trace(band.min + rand() * (band.max - band.min), yFrom, yTo, jogs));
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', 'currentColor');
        path.setAttribute('stroke-width', '1');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        path.setAttribute('opacity', spec.op);
        svg.appendChild(path);

        var len = path.getTotalLength();
        gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
        live.push(gsap.to(path, {
          strokeDashoffset: 0,
          ease: 'none',
          scrollTrigger: { start: 0, end: 'max', scrub: spec.scrub }
        }));
      });
    }

    rebuildThread = build;
    build();

    var t = null;
    window.addEventListener('resize', function () {
      clearTimeout(t);
      t = setTimeout(function () { build(); ScrollTrigger.refresh(); }, 250);
    });
  }

  /* ═══════════════════════════════════════════════════════
     Nav — hides going down, returns going up
     ═══════════════════════════════════════════════════════ */
  function initNavAutohide() {
    var nav = doc.getElementById('nav');
    ScrollTrigger.create({
      start: 'top -120',
      end: 99999,
      onUpdate: function (self) {
        if (doc.body.classList.contains('is-locked')) { nav.classList.remove('is-hidden'); return; }
        nav.classList.toggle('is-hidden', self.direction === 1 && self.scroll() > 240);
      }
    });
  }

  /* ═══════════════════════════════════════════════════════
     Menu overlay
     ═══════════════════════════════════════════════════════ */
  function initMenu(animated) {
    var btn = doc.getElementById('menuToggle');
    var menu = doc.getElementById('menu');
    var closeBtn = doc.getElementById('menuClose');
    var scrim = doc.getElementById('menuScrim');
    // the bar is wordless, so the state lives in aria-label
    var clipPath = doc.getElementById('menuClipPath');
    var items = qsa('.menu__list a', menu);
    // The in-flight timeline, killed on any state change. Deliberately NOT a
    // "busy" flag gated on onComplete: if a timeline never completes the flag
    // sticks and the menu stops responding entirely. The .is-open class is the
    // single source of truth, exactly as with the scene state.
    var tl = null;
    var hideTimer = null;

    if (animated) doc.documentElement.classList.add('has-gsap');

    // Leading edge of the panel, in objectBoundingBox units.
    // The curve's TIP is pinned at x=0 — the panel's final left edge — for the
    // whole animation. Only the top and bottom corners travel, from x=1 (the
    // right edge) to x=0, and the edge flattens when they arrive. So the
    // outermost point of the curve lands first and never retreats.
    var bite = { v: 1 };
    function drawClip() {
      if (!clipPath) return;
      var b = bite.v.toFixed(4);
      clipPath.setAttribute('d', 'M' + b + ',0 Q0,0.5 ' + b + ',1 L1,1 L1,0 Z');
    }
    drawClip();

    function open() {
      if (menu.classList.contains('is-open')) return;
      if (tl) tl.kill();
      clearTimeout(hideTimer);
      menu.hidden = false;
      if (scrim) scrim.hidden = false;
      doc.documentElement.classList.add('menu-open');
      btn.setAttribute('aria-expanded', 'true');
      btn.setAttribute('aria-label', 'Close menu');
      doc.body.classList.add('is-locked');
      if (window.__lenis) window.__lenis.stop();

      // The CSS fallback needs a frame between display:flex and .is-open or
      // the transition has nothing to run from. GSAP does not — and making
      // the animated path wait on rAF meant it could simply never start.
      if (!animated) {
        requestAnimationFrame(function () {
          menu.classList.add('is-open');
          if (scrim) scrim.classList.add('is-on');
        });
        return;
      }

      menu.classList.add('is-open');
      if (scrim) scrim.classList.add('is-on');
      bite.v = 1; drawClip();

      tl = window.gsap.timeline()
          // a short travel so it still reads as arriving from the right,
          // while the clip does the actual opening
          .fromTo(menu, { xPercent: 12 }, { xPercent: 0, duration: 1, ease: 'expo.out' }, 0)
          .to(bite, { v: 0, duration: 1, ease: 'expo.out', onUpdate: drawClip }, 0)
          .fromTo(items,
            { x: 44, opacity: 0 },
            { x: 0, opacity: 1, duration: 0.55, stagger: 0.055, ease: 'power3.out' }, 0.22)
        // Hand the items back to CSS. GSAP leaves an inline transform, and an
        // inline transform outranks the :hover rule — which is why the menu
        // links had no hover effect once the open animation had run.
        .set(items, { clearProps: 'transform,opacity' });

      if (scrim) tl.fromTo(scrim, { opacity: 0 }, { opacity: 1, duration: 0.5 }, 0);
    }

    function close() {
      if (!menu.classList.contains('is-open')) return;
      if (tl) tl.kill();
      clearTimeout(hideTimer);
      menu.classList.remove('is-open');
      if (scrim) scrim.classList.remove('is-on');
      doc.documentElement.classList.remove('menu-open');
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-label', 'Open menu');
      doc.body.classList.remove('is-locked');
      if (window.__lenis) window.__lenis.start();

      function finish() {
        if (menu.classList.contains('is-open')) return;
        menu.hidden = true;
        if (scrim) scrim.hidden = true;
      }

      // belt and braces: hide even if the timeline never reports completion
      hideTimer = setTimeout(finish, 1100);

      if (!animated) return;

      tl = window.gsap.timeline({ onComplete: finish })
        // reverses: the corners retreat right and the tip is the last to go
        .to(bite, { v: 1, duration: 0.6, ease: 'power3.in', onUpdate: drawClip }, 0)
        .to(menu, { xPercent: 12, duration: 0.6, ease: 'power3.in' }, 0)
        .to(items, { x: 30, opacity: 0, duration: 0.28, ease: 'power2.in' }, 0);

      if (scrim) tl.to(scrim, { opacity: 0, duration: 0.45 }, 0);
    }

    btn.addEventListener('click', function () {
      menu.classList.contains('is-open') ? close() : open();
    });
    if (closeBtn) closeBtn.addEventListener('click', close);
    if (scrim) scrim.addEventListener('click', close);

    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.classList.contains('is-open')) close();
    });

    // close on navigation regardless of whether Lenis loaded — the smooth
    // scroll handler also calls this, and closing twice is harmless
    qsa('a[href^="#"]', menu).forEach(function (a) {
      a.addEventListener('click', function () { close(); });
    });

    window.__openMenu = open;
    window.__closeMenu = close;
  }

  function openMenu() { if (window.__openMenu) window.__openMenu(); }
  function closeMenu() { if (window.__closeMenu) window.__closeMenu(); }

  /* ═══════════════════════════════════════════════════════
     Pointer parallax on the hero illustration
     ═══════════════════════════════════════════════════════ */
  function initTilt() {
    var host = doc.querySelector('[data-tilt]');
    if (!host || reduced) return;
    if (window.matchMedia('(hover:none)').matches) return;

    var layers = host.querySelectorAll('[data-tilt-depth]');
    var tx = 0, ty = 0, cx = 0, cy = 0, raf = null;

    window.addEventListener('pointermove', function (e) {
      tx = (e.clientX / window.innerWidth - 0.5) * 2;
      ty = (e.clientY / window.innerHeight - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });

    function loop() {
      cx += (tx - cx) * 0.06;
      cy += (ty - cy) * 0.06;
      for (var i = 0; i < layers.length; i++) {
        var d = parseFloat(layers[i].getAttribute('data-tilt-depth')) || 0;
        layers[i].style.transform = 'translate(' + (cx * d).toFixed(2) + 'px,' + (cy * d).toFixed(2) + 'px)';
      }
      if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) {
        raf = requestAnimationFrame(loop);
      } else { raf = null; }
    }
  }

  /* ── helpers ───────────────────────────────────────────── */
  function qsa(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }
  function each(sel, fn) { qsa(sel).forEach(fn); }
})();
