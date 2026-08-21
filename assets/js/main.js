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

  // The stacked breakpoint. Sections 2, 3 and 4 switch to their held/sticky
  // layout at 1040px in the stylesheet, so their motion has to switch at the
  // same width. Driving them off MOBILE meant that between 721 and 1040 the
  // CSS made .nis__pin sticky while the JS was ALSO pinning it, and .problem
  // was held with nothing to write into it.
  var STACKED = '(max-width: 1040px)';
  var SIDE_BY_SIDE = '(min-width: 1041px)';

  // How much of a held section's scroll is spent settling before its inner
  // animation starts, and holding on the finished state before it releases.
  // Without a lead-in the animation begins the instant the section's top
  // touches the viewport top, so a normal flick had step 01 of the carousel
  // most of the way off screen before the reader had finished arriving.
  var LEAD = 0.16;
  var TAIL = 0.10;

  // The sections that stop and hold while something happens inside them.
  // Several places need to treat these differently from a section that just
  // scrolls past, so the list lives in one spot rather than being spelled out
  // as an id comparison at each of them.
  var HELD = { problem: 1, nis: 1, how: 1, research: 1 };

  /* Where mobile entry animations run.

     WHERE: the band is measured against the trigger's own box. Ending at
     'top 26%' meant a full-height section finished animating while its
     centre was still three quarters of the way down the screen. Ending on
     the element's own centre puts the finish where the reader is looking.
     Anything taller than the viewport crosses that point before it has
     finished entering, so those keep a top-relative end.

     LAG: scrub is a NUMBER, not `true`. A 1:1 scrub plays in exactly the time
     the finger takes, so a flick renders the whole animation in two frames
     and the reader only ever sees the end state. A third of a second of
     catch-up means fast scrolling still shows the movement arrive, and it
     smooths the motion at any speed. */
  var ENTER = {
    start: 'top 84%',
    end: function (self) {
      var vh = window.innerHeight || 800;
      var el = self && self.trigger;
      var h = el ? el.getBoundingClientRect().height : 0;
      return (h && h < vh * 1.1) ? 'center 58%' : 'top 24%';
    },
    scrub: 0.35
  };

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
  initResearch();
  initVision();
  initSectionMotion();
  initNavAutohide();

  ScrollTrigger.refresh();
  // after the first refresh, so the document height already includes pin spacers
  initThread();
  window.addEventListener('load', function () {
    // Fonts and images are in, so the illustrations are finally at their
    // real size — which is what the dash lengths are measured against.
    remeasureStrokes();
    ScrollTrigger.refresh();
    if (rebuildThread) rebuildThread();
  });

  var rsz = null, lastW = window.innerWidth;
  window.addEventListener('resize', function () {
    // WIDTH only. On a phone the URL bar collapsing fires resize constantly
    // and changes the height alone — that is what ScrollTrigger's
    // ignoreMobileResize is for, and re-measuring every stroke on each of
    // those would undo the point of it. The screen scale of an svg follows
    // its width, so a height-only change cannot have moved it.
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    clearTimeout(rsz);
    rsz = setTimeout(function () {
      remeasureStrokes();          // the screen scale moved; the dashes must follow
      ScrollTrigger.refresh();
    }, 260);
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
  /* How long a stroke is, in the units stroke-dasharray will be read in.

     Those are not always the same units. Every illustration carries
     vector-effect:non-scaling-stroke so the line stays hairline-thin whatever
     size the svg is drawn at — and that is exactly what the design asks for.
     The side effect is that the browser then evaluates stroke-dasharray in
     SCREEN space, while getTotalLength() keeps answering in viewBox units.

     Wherever an svg renders larger than its viewBox the two disagree and the
     shortfall is invisible until you look for it. The four-stages circle is
     1350 viewBox units long and 1508px on screen at 1440px wide, so a dash of
     1350 leaves 10.5% of the ring permanently unpainted: the circle never
     closes, and the connectors between the waveform and the crosshair never
     reach. It is not a rounding error, it is a fixed fraction — and it scales
     with the window, which is why it shows on a desktop (svgs drawn bigger
     than their viewBox) and not on a phone (drawn smaller, so the dash is
     longer than the path and the drawing simply completes early).

     Multiplying by the element's own screen scale puts both sides in screen
     units. getScreenCTM() returns null inside a display:none subtree — the
     phone-only hero layer, .how__inline on a phone — and there the raw length
     is kept; those elements are not visible at that size anyway, and a
     re-measure follows if the layout ever brings them back. */
  /* Slack on top of the measured length.

     The screen length is not a constant. Several scroll-driven tweens SCALE
     an ancestor of these strokes — the research glyphs breathe 1.06 → 0.97
     across their section, the phone art rig 1.045 → 0.985, a departing
     section 1 → 0.955 — and with non-scaling-stroke a scale change moves the
     screen length the dash array is being read against. Measured once, the
     drawing then comes apart progressively AS YOU SCROLL: the circle opens,
     the connectors pull back, and it all shifts again on the next scroll.

     Overshooting the dash so it is always longer than the path can ever get
     costs nothing visible. A dash longer than the path is still a single
     unbroken dash — the only effect is that the draw completes fractionally
     before the tween ends, which at 15% of an already sub-second animation is
     not perceptible. Correcting the scale per frame instead would mean
     re-measuring every stroke on every scroll tick.

     SLACK is declared INSIDE the function on purpose. As a module-level `var`
     it sat below the init calls at the top of this file, and `var` hoists the
     declaration without the value — so prepareStrokes() ran while it was
     still undefined, every length came out NaN, and every single [data-draw]
     was stripped as unmeasurable. Nothing on the page drew at all. */
  function strokeLen(el) {
    var SLACK = 1.15;
    var len = 0;
    try { len = el.getTotalLength(); } catch (err) { return 0; }
    if (!len || !isFinite(len)) return 0;

    if (window.getComputedStyle(el).vectorEffect === 'non-scaling-stroke') {
      var m = null;
      try { m = el.getScreenCTM(); } catch (err) { m = null; }
      if (m) {
        var sc = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
        if (sc && isFinite(sc)) len *= sc;
      }
      len *= SLACK;
    }
    // never hand back NaN: the caller reads a falsy length as "unmeasurable"
    // and drops the element from the drawing system entirely
    return isFinite(len) && len > 0 ? len : 0;
  }

  function prepareStrokes() {
    each('[data-draw]', function (el) {
      var len = strokeLen(el);
      if (!len) { el.removeAttribute('data-draw'); return; }
      el.__len = len;
      gsap.set(el, { strokeDasharray: len, strokeDashoffset: len });
    });
  }

  /* Re-measure after a resize. The screen scale moved, so every stored length
     is stale — but a stroke that was fully drawn has to STAY fully drawn, and
     one mid-draw has to keep its position, or the page visibly re-animates
     under a reader who only turned their phone. The drawn fraction is carried
     across rather than the absolute offset. */
  function remeasureStrokes() {
    each('[data-draw]', function (el) {
      var was = el.__len;
      var frac = 1;
      if (was) {
        var off = parseFloat(window.getComputedStyle(el).strokeDashoffset);
        if (isFinite(off)) frac = Math.min(1, Math.max(0, off / was));
      }
      var len = strokeLen(el);
      if (!len) return;
      el.__len = len;
      gsap.set(el, { strokeDasharray: len, strokeDashoffset: len * frac });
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
    // Written in by initProblem's timeline, which owns their opacity for the
    // whole of the section's hold — at every width. Pulled out of the generic
    // list so nothing else touches them.
    var WRITTEN_IN = '.problem .steps li, .problem .lead';
    // initResearch owns these completely, at every width — position, scale
    // and opacity all come from one place, because the card is standing up
    // off a floor rather than fading in where it already sits.
    var STOOD_UP = '.research .card';

    var items = qsa('[data-reveal]').filter(function (el) {
      return !el.closest('.hero') && !el.matches(SCRUBBED) &&
             !el.matches(WRITTEN_IN) && !el.matches(STOOD_UP);
    });

    var mmr = gsap.matchMedia();

    function reveal(list, dur, ease) {
      list.forEach(function (el) {
        gsap.to(el, {
          opacity: 1, y: 0, duration: dur, ease: ease,
          scrollTrigger: { trigger: el, start: 'top 88%', once: true }
        });
      });
    }

    mmr.add(DESKTOP, function () { reveal(items, 1, 'power3.out'); });
    // nothing here for the written-in points: initProblem owns them at every
    // width, and two owners on one opacity is the oldest bug on this page

    // On mobile every element rising 24px from below — in every section, all
    // the way down — is what makes the page feel like one long scroll. Here
    // the reveal is opacity only; the movement and its DIRECTION come from
    // the section wrapper in initMobileFlow.
    mmr.add(MOBILE, function () {
      items.forEach(function (el) {
        gsap.to(el, {
          opacity: 1, y: 0, duration: 0.6, ease: 'power2.out',
          // 'top 80%' fired while the element was still near the foot of the
          // screen. 'top 72%' holds it back until it is properly on screen,
          // and the tween itself carries the motion into the middle.
          scrollTrigger: { trigger: el, start: 'top 72%', once: true }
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

    /* No matchMedia. The section is held at every width now, so the write-in
       is the same animation everywhere; what differs with width is only how
       the .wrap lays its two columns out, which is CSS. */
    (function () {
      gsap.set(pts, { clipPath: 'inset(0% 100% 0% 0%)', opacity: 0.12 });

      var art = sec.querySelectorAll('.problem__art [data-draw]');
      var span = (pts.length - 1) * 1.15 + 1;      // the write-in itself
      var lead = span * (LEAD / (1 - LEAD - TAIL));
      var tail = span * (TAIL / (1 - LEAD - TAIL));

      var tl = gsap.timeline({
        scrollTrigger: {
          trigger: sec, start: 'top top', end: 'bottom bottom',
          // ~0.3s of catch-up. With a 1:1 scrub a fast flick wrote all four
          // points in the two frames the flick lasted; now the writing is
          // still visibly running when the finger stops.
          scrub: 0.3
        }
      });

      // Lead-in: held, but nothing writes yet, so the section arrives and
      // settles in the middle of the screen before the first point moves.
      // The backdrop draws through it, so the hold is not dead time.
      tl.to({}, { duration: lead });
      // Drawn across the WHOLE write-in, not just the lead-in. Finishing it
      // during the lead meant the illustration was complete before a single
      // line of the argument had appeared — fine when it was a faint backdrop
      // on a phone, wrong when it is half the composition on a wide screen.
      if (art.length) tl.add(draw(art, { duration: lead + span * 0.8, stagger: 0.05 }), 0);

      pts.forEach(function (el, i) {
        tl.to(el, {
          clipPath: 'inset(0% 0% 0% 0%)', opacity: 1,
          duration: 1, ease: 'none'
        }, lead + i * 1.15);     // each waits for the one before it
      });
      // a beat at the end so the last point is readable before release
      tl.to({}, { duration: tail }, lead + span);
    }());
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
        research: 0,       // owns the floor, the route and the standing cards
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
        // Every HELD section is left alone here: ScrollTrigger and CSS sticky
        // both own the position of a held box, and a second tween on the same
        // wrapper fights whichever one is holding it.
        if (wrap && !HELD[sec.id]) {
          gsap.fromTo(wrap,
            dir === 0 ? { y: 54, opacity: 0 } : { x: dir * 68, opacity: 0 },
            {
              x: 0, y: 0, opacity: 1, ease: 'none',
              scrollTrigger: {
                trigger: sec,
                start: ENTER.start, end: ENTER.end, scrub: ENTER.scrub
              }
            });
        }

        // ── departure ──
        // Range is measured from the section BOTTOM, so for any section
        // shorter than the viewport a generous start fires while the section
        // is still fully on screen — NIS is 648px tall in an 844px viewport
        // and began fading the moment it was centred. Starting at 'bottom 40%'
        // means at least the lower half has already left before anything dims.
        //
        // The three HELD sections recede on opacity alone. Scaling them was a
        // visible glitch: .how is 430svh, so a 0.955 scale about an origin 20%
        // down the box drags its far end through about 130px — the section
        // slides while it fades, and any sticky child slides with it. Short
        // sections are a fraction of that and read as intended.
        var held = !!HELD[sec.id];

        gsap.fromTo(sec,
          held ? { opacity: 1 } : { opacity: 1, scale: 1 },
          held
            ? {
                opacity: 0.06, ease: 'power2.in',
                scrollTrigger: {
                  trigger: sec, start: 'bottom 34%', end: 'bottom -10%', scrub: 0.3
                }
              }
            : {
                opacity: 0.06, scale: 0.955, ease: 'power2.in',
                transformOrigin: '50% 20%',
                scrollTrigger: {
                  trigger: sec, start: 'bottom 40%', end: 'bottom -10%', scrub: 0.3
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
      '.collab__art', '.invest__art',
      '.card__ill', '.recog__mark', '.track__arrow', '.how__inline'
    ].join(','));

    // .problem__art is deliberately NOT in that list. Below 1040px it lives
    // inside a sticky box, so ScrollTrigger resolves its range against its
    // UNSTUCK position near the top of the section and the drawing finished
    // long before the section was ever held. There it is drawn by the problem
    // timeline instead (initProblem), which is the one thing that knows when
    // the section is actually on screen. Only the side-by-side layout, where
    // it sits in normal flow, draws it from here.
    if (!scenes.length) return;

    var mm = gsap.matchMedia();

    function once(list) {
      list.forEach(function (scene) {
        var paths = scene.querySelectorAll('[data-draw]');
        if (!paths.length) return;
        ScrollTrigger.create({
          trigger: scene, start: 'top 85%', once: true,
          onEnter: function () { draw(paths, { duration: 1.5, stagger: 0.05 }); }
        });
      });
    }

    mm.add(DESKTOP, function () { once(scenes); });

    mm.add(MOBILE, function () {
      scenes.forEach(function (scene) {
        if (scene.matches('.how__inline')) return;   // display:none at this size

        var paths = scene.querySelectorAll('[data-draw]');
        if (!paths.length) return;
        gsap.fromTo(paths,
          { strokeDashoffset: function (i, t) { return t.__len || 0; } },
          {
            strokeDashoffset: 0, ease: 'none', stagger: 0.1,
            scrollTrigger: {
              trigger: scene,
              start: ENTER.start, end: ENTER.end, scrub: ENTER.scrub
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

    /* Nothing inside a HELD section gets a depth layer.

       The travel is measured across the section's whole scroll span, and a
       held section's span is two to five viewports — so an illustration
       standing still on screen had its layers dragged hundreds of pixels
       apart while it sat there. In section 2 that is exactly the reported
       fault: the drawing completes, then visibly comes apart and rides up,
       because its two [data-parallax] groups travel at -30 and -80 across
       220svh instead of across one screen.
       A held section's contents must not drift; that is what holding means. */
    function drifts(el) {
      var sec = el.closest('section');
      return !(sec && HELD[sec.id]);
    }

    mm.add(MOBILE, function () {
      qsa('[data-parallax]').filter(drifts).forEach(function (el) {
        var dist = (parseFloat(el.getAttribute('data-parallax')) || 0) * 0.55;
        var host = el.closest('section') || el.parentElement;
        gsap.fromTo(el, { y: -dist * 0.5 }, {
          y: dist * 0.5, ease: 'none',
          // A fifth of a second of catch-up. Enough to take the stepping out
          // of a coarse touch scroll, short enough that the layers never look
          // like they are sliding on after the finger has stopped.
          scrollTrigger: {
            trigger: host, start: 'top bottom', end: 'bottom top', scrub: 0.2
          }
        });
      });
    });

    mm.add(DESKTOP, function () {
    qsa('[data-parallax]').filter(drifts).forEach(function (el) {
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

    // The morph itself, identical on both sizes — only the scroll range, the
    // lead-in and whether the section is pinned differ.
    //
    // `lead` is extra dead time in front of the whole sequence. On a phone the
    // reader arrives at the section and needs a beat to see the tangle as a
    // tangle before it starts dissolving; without it the undraw was already
    // running while the section was still settling into place.
    function morph(range, lead) {
      var L = lead || 0;
      var tl = gsap.timeline({ scrollTrigger: range });
      if (L) tl.to({}, { duration: L });                       // settle first
      tl.to({}, { duration: 0.25 }, L)                         // hold on the tangle
        .add(undraw(outArt, { duration: 1, stagger: 0.06 }), L + 0.25)
        .to(outTxt, { opacity: 0, y: -18, duration: 0.5 }, L + 0.35)
        .to(inTxt, { opacity: 1, y: 0, duration: 0.6 }, L + 0.75)
        .add(draw(inArt, { duration: 1.4, stagger: 0.07, ease: 'power2.out' }), L + 0.7)
        .to({}, { duration: 0.4 });
      return tl;
    }

    var mm = gsap.matchMedia();

    mm.add(SIDE_BY_SIDE, function () {
      morph({
        trigger: '.nis', start: 'top top', end: '+=180%',
        pin: pin, scrub: 0.8, anticipatePin: 1
      }, 0);
    });

    mm.add(STACKED, function () {
      // No JS pin here — .nis__pin is held by CSS position:sticky (see the
      // stylesheet). A JS pin inserts a spacer and re-measures the document,
      // which is the classic source of URL-bar jank on a phone. This range
      // maps the morph exactly onto the sticky travel: 'top top' is where the
      // box starts holding, 'bottom bottom' is where it lets go — and because
      // the section's own padding-block is now zero at this width, those two
      // points really are the ends of the hold rather than --sec-y either
      // side of it. The section stays visually still throughout, as it does
      // in the side-by-side layout.
      //
      // The lead is what stops the tangle dissolving on arrival: the first
      // ~16% of the hold is spent doing nothing at all, so the section reaches
      // the middle and sits there before the undraw starts.
      //
      // scrub is a number rather than `true` for the same reason: at 1:1 a
      // normal flick spent the entire morph in the time the flick lasted, so
      // the tangle "already got scrolled and animated away". Half a second of
      // catch-up keeps it resolving after the finger has stopped.
      var span = 3.05;                                   // the morph's own length
      morph({
        trigger: '.nis', start: 'top top', end: 'bottom bottom', scrub: 0.45
      }, span * (LEAD / (1 - LEAD)));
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
    mmHow.add(SIDE_BY_SIDE, function () {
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
    mmHow.add(STACKED, function () {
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

      /* The carousel is driven by a scrubbed TIMELINE rather than by a bare
         ScrollTrigger's onUpdate, and that is the whole fix for "step 01 is
         already halfway off screen before I get there".

         Two things a bare ScrollTrigger could not give it:

         1. A LEAD-IN. Its progress is 0 at the exact instant the section's
            top touches the viewport top and rises from there, so the slide
            began on the first pixel of the section — the reader was still
            arriving while step 01 was leaving. Here the first LEAD of the
            travel moves the playhead but not `drive.p`, so the section
            reaches the middle and holds, and only then does the carousel
            start. The TAIL does the same at the far end for step 04.

         2. LAG. `scrub` only eases an attached ANIMATION; on a trigger that
            merely calls onUpdate it does nothing, which is why the slide
            tracked the finger 1:1 and a flick teleported through all four
            stages. Driving a proxy value through a timeline means the number
            place() reads is the eased one. */
      var drive = { p: 0 };

      var tl = gsap.timeline({
        scrollTrigger: {
          trigger: '.how', start: 'top top', end: 'bottom bottom', scrub: 0.4
        },
        onUpdate: function () { place(drive.p); }
      });
      tl.to({}, { duration: LEAD })                              // settle first
        .to(drive, { p: 1, duration: 1 - LEAD - TAIL, ease: 'none' })
        .to({}, { duration: TAIL });                             // hold on 04

      place(0);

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

    drawOnce(scene.querySelectorAll('[data-draw]'), { duration: 1.2, stagger: 0.06 });
  }

  /* Draw a group the first time it is needed — but decided from the STROKES
     THEMSELVES, not from a "have I done this yet" flag on the element.

     A flag can outlive the drawing it was recording. Stage 01 is drawn the
     moment the carousel initialises, long before the reader arrives; if that
     tween is ever reverted — a gsap.matchMedia context re-evaluating, a
     resize, a scrub re-measure — the strokes go back to fully offset while
     the flag still says drawn, and the stage stays permanently blank. Reading
     the live dash offset cannot go stale: undrawn means draw it. */
  function drawOnce(paths, opts) {
    if (!paths || !paths.length) return;
    var off = parseFloat(window.getComputedStyle(paths[0]).strokeDashoffset);
    if (!isFinite(off) || off <= 1) return;      // already on screen
    draw(paths, opts);
  }

  /* ── The road: a shape lying on a fixed floor ──────────────────────
     The camera does not move. It sits still, looking at a ground plane, and
     what animates is the ROAD being revealed along it — near end first, tip
     travelling away into the distance.

     This replaced a first-person camera that drove along the path. That model
     was seductive and wrong, and the reference site does not use it: with the
     camera ON the road and turning to follow it, the road is by definition
     always pointing away from you, so it projects to a near-vertical line no
     matter how hard it is actually turning. Every attempt to make the curve
     visible meant aiming the camera off the road; every attempt to keep the
     road in frame meant widening the lens until the perspective went flat.
     A fixed camera has neither problem — the whole curve lies in front of you
     as a shape, which is the thing that reads as a snake.

     The road is defined in SCREEN terms and given depth by the projection,
     rather than the other way round:

         y  comes from the perspective divide, so it lies on the floor;
         x  is a sine in screen space, so its bends are evenly spaced across
            the frame and its sweep is the same width at any depth.

     A sine in WORLD units cannot do that: lateral offset is divided by depth,
     so the same swing runs off screen at the near end and shrinks to nothing
     at the far end. In screen terms it snakes cleanly the whole way. */
  function initResearchScene(host) {
    var canvas = host.querySelector('canvas');
    if (!canvas || !canvas.getContext) return null;
    var ctx = canvas.getContext('2d');

    var BENDS = 5;              // four areas plus the start the road leaves from
    var LANE = 0.66;            // sweep, as a fraction of half the frame
    var V_NEAR = 1.06;          // just past the bottom edge, so the road runs off it
    var V_FAR = 0.22;           // and the far end short of the horizon
    var SPAN_P = 1.6;           // how many bends are on screen at once
    var LEADP = 0.6;            // how far ahead of the active bend the tip runs

    var GRID_Z = 0.4;           // rung spacing, in depth
    var GRID_X = 0.62;          // lane spacing, across
    var FLOOR_FAR = 6.5;        // the floor is drawn no further than this
    var NEARZ = 1;
    var DRIFT = 1.1;            // how far the rungs creep over the whole hold

    var W = 0, H = 0, cx = 0, HOR = 0, DEPTH = 0, KX = 1;

    function measure() {
      var b = host.getBoundingClientRect();
      W = Math.round(b.width); H = Math.round(b.height);
      if (W < 60 || H < 60) return false;

      var dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cx = W / 2;
      // the horizon goes just under the heading, whatever height that is
      HOR = H * 0.17;
      var head = doc.querySelector('.research__head');
      if (head) {
        var hb = head.getBoundingClientRect().bottom - b.top;
        HOR = Math.max(H * 0.13, Math.min(H * 0.5, hb + H * 0.05));
      }
      DEPTH = H - HOR;
      // one focal length for both axes, so the floor reads as a plane
      KX = (W * 0.5) / (DEPTH * 1.35);
      return true;
    }

    function project(xc, zc) {
      var z = NEARZ + zc;
      if (z < 0.2) return null;
      return { x: cx + (DEPTH * KX) * xc / z, y: HOR + (DEPTH * NEARZ) / z, z: z };
    }

    /* The road is measured in BENDS, and the screen shows a window of them.

       p is position along the road, one unit per bend. The window [back,
       back+SPAN_P] is what the screen shows, back mapping to the bottom edge
       and back+SPAN_P to the far end — so anything with p below `back` falls
       past the bottom of the frame and is simply gone.

       That window is what lets the road FLOW rather than merely lengthen.
       Anchored at the road's start, the whole line stayed on screen and just
       got longer, so after two bends the frame was full of road that had
       already been travelled. Sliding the window sends the oldest part off
       the bottom, which is also where it belongs — it is the part nearest
       the reader, and near things leave the frame at the near edge. */
    function windowBack(pTip) {
      // held at the start until the tip has run a full window: that first
      // stretch is where the tip travels away from the reader, and the road
      // should not start sliding until there is something to slide
      return Math.max(0, pTip - SPAN_P);
    }

    function roadAt(p, back) {
      var v = V_NEAR + (V_FAR - V_NEAR) * ((p - back) / SPAN_P);
      return {
        x: cx + (W * 0.5) * LANE * Math.sin(Math.PI * (0.5 + p)),
        y: HOR + DEPTH * v,
        z: NEARZ / Math.max(0.05, v)
      };
    }

    function fadeFloor(z, base) {
      var f = 1 - (z - NEARZ) / FLOOR_FAR;
      f = Math.max(0, Math.min(1, f));
      return base * f * f;
    }

    function gridLine(ax, az, bx, bz, base) {
      var N = 8, run = null;
      for (var i = 0; i <= N; i++) {
        var t = i / N;
        var p = project(ax + (bx - ax) * t, az + (bz - az) * t);
        if (!p) { run = null; continue; }
        if (!run) { run = p; continue; }
        var a = fadeFloor(Math.max(run.z, p.z), base);
        if (a > 0.004) {
          ctx.globalAlpha = a;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(run.x, run.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        run = p;
      }
    }

    function render(pos) {
      if (!W || !H) return;
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = '#000';
      ctx.fillStyle = '#000';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // pos runs -1 .. n-1 for n areas, and there are BENDS-1 gaps between
      // bends — so this is the divisor that puts the tip exactly at the last
      // bend when the last area stands
      var prog = Math.max(0, Math.min(1, (pos + 1) / (BENDS - 1)));

      /* The floor is fixed. Only the rungs creep toward the reader, and only
         a little — enough that the ground is alive rather than a backdrop,
         far short of implying the camera is travelling. */
      var zPhase = ((prog * DRIFT) % GRID_Z + GRID_Z) % GRID_Z;
      var maxX = (W * 0.5) / (DEPTH * KX) * (NEARZ + FLOOR_FAR) * 1.25;
      var lanes = Math.ceil(maxX / GRID_X);

      for (var zc = -zPhase; zc <= FLOOR_FAR; zc += GRID_Z) {
        gridLine(-maxX, zc, maxX, zc, 0.34);
      }
      for (var k = -lanes; k <= lanes; k++) {
        gridLine(k * GRID_X, -0.25, k * GRID_X, FLOOR_FAR, 0.34);
      }

      // nothing at all before the journey starts
      if (prog <= 0.002) { ctx.globalAlpha = 1; return; }

      var pTip = Math.max(0, (pos + 1) + LEADP);
      var back = windowBack(pTip);
      // a little below the window's foot, so the line is cut off by the edge
      // of the frame rather than appearing to stop there
      var pFrom = Math.max(0, back - 0.25);

      var N = 120, pts = [];
      for (var i = 0; i <= N; i++) {
        pts.push(roadAt(pFrom + (pTip - pFrom) * (i / N), back));
      }

      /* Filled as a ribbon, in chunks. A stroke with a per-segment width
         steps visibly at every joint; a road needs a continuous edge that
         narrows with distance. One weight throughout — the drawing language
         here is even black line, and depth is carried by the taper. */
      var CH = 8;
      for (var c = 0; c < CH; c++) {
        var i0 = Math.floor(N * c / CH), i1 = Math.floor(N * (c + 1) / CH);
        var lft = [], rgt = [];
        for (var q = i0; q <= i1; q++) {
          var p = pts[q], nx = pts[q + 1] || pts[q - 1];
          if (!p || !nx) continue;
          var ddx = nx.x - p.x, ddy = nx.y - p.y;
          var mm = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
          var hw = Math.max(1.1, Math.min(4.6, 5 / p.z));
          lft.push([p.x - ddy / mm * hw, p.y + ddx / mm * hw]);
          rgt.push([p.x + ddy / mm * hw, p.y - ddx / mm * hw]);
        }
        if (lft.length < 2) continue;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.moveTo(lft[0][0], lft[0][1]);
        for (var a2 = 1; a2 < lft.length; a2++) ctx.lineTo(lft[a2][0], lft[a2][1]);
        for (var b2 = rgt.length - 1; b2 >= 0; b2--) ctx.lineTo(rgt[b2][0], rgt[b2][1]);
        ctx.closePath();
        ctx.fill();
      }

      // the travelling tip
      var tip = pts[N];
      if (tip) {
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, Math.max(1.6, 5 / Math.sqrt(tip.z)), 0, Math.PI * 2);
        ctx.fill();
      }

      // the bends. Bend 0 is where the road leaves from, not a stop.
      var active = Math.round(pos);
      for (var m = 1; m < BENDS; m++) {
        if (m > pTip + 0.02 || m < pFrom) continue;   // not reached, or gone past
        var wp = roadAt(m, back);
        ctx.globalAlpha = (m - 1) === active ? 1 : 0.34;
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, Math.max(2.2, 7 / Math.sqrt(wp.z)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    /* Where a bend sits, and where the road runs. Both are FIXED now — the
       camera does not move, so a card is placed once and never has to chase
       anything across the frame. */
    /* Where area i's bend sits AT THE MOMENT that area is active.

       Because the window is anchored to the tip and the tip keeps a fixed
       lead over the active bend, that position is the same every time — one
       height, alternating sides. So the text can be put on its dot and stay
       there, which is what makes it read as belonging to that point on the
       road rather than to the section in general. */
    function waypointScreen(i) {
      var pTip = (i + 1) + LEADP;
      var back = windowBack(pTip);
      var at = roadAt(i + 1, back);
      var out = { x: at.x, y: at.y, z: at.z, roadX: at.x, road: [] };
      for (var k = 0; k <= 40; k++) {
        var p = roadAt(back - 0.25 + (pTip - back + 0.25) * (k / 40), back);
        out.road.push({ x: p.x, y: p.y });
      }
      return out;
    }

    if (!measure()) return null;

    return {
      render: render,
      waypointScreen: waypointScreen,
      remeasure: measure,
      get W() { return W; },
      get H() { return H; },
      get horizon() { return HOR; }
    };
  }

  /* ═══════════════════════════════════════════════════════
     05 · Research — "Where the line splits."

     On a phone this was the one section that gave up and became a list of
     four stacked cards. It now does what its heading says.

     The section is held, and inside the hold there is a floor with a
     horizon, a route arriving out of the distance, and four branches. Each
     research area stands UP off the floor as its branch reaches the front,
     and sinks back as the next one comes forward.

     The motion is deliberately in DEPTH rather than across the screen: the
     four-stages carousel one section earlier already owns sideways, and two
     horizontal carousels in a row would read as the same trick twice.
     ═══════════════════════════════════════════════════════ */
  function initResearch() {
    var sec = doc.querySelector('.research');
    if (!sec) return;

    var cards = qsa('.research .card');
    var host = sec.querySelector('.research__scene');
    if (!cards.length || !host) return;

    var scene = initResearchScene(host);

    /* Each area is placed against its own waypoint, at the position that
       waypoint holds AT THE MOMENT the area is standing. Because the camera
       drives at the waypoint, that position is near the middle of the screen
       — so an area is centred on the point it belongs to, and sits above it,
       where the road has already turned away.

       Placed once per area rather than tracked per frame: the dot moves
       continuously as the camera advances, and text that slides while you are
       reading it is worse than text that is a few pixels off. */
    function placeCards() {
      if (!scene) return;

      var gut = 20;
      var wrapEl = sec.querySelector('.wrap');
      if (wrapEl) gut = parseFloat(window.getComputedStyle(wrapEl).paddingLeft) || 20;

      var headBottom = 0;
      var headEl = sec.querySelector('.research__head');
      if (headEl) {
        headBottom = headEl.getBoundingClientRect().bottom -
                     host.getBoundingClientRect().top;
      }

      cards.forEach(function (card, i) {
        var p = scene.waypointScreen(i);
        if (!p) return;

        var w = card.offsetWidth, h = card.offsetHeight;

        /* On its own dot. An area belongs to one point on the road, and the
           clearest way to say so is to put it there: centred on the bend,
           sitting just above it so the dot reads as the thing the text is
           labelling.

           This replaces a rule that pushed each block to whichever half of
           the frame the road was NOT on. That kept the line off the words,
           but it also broke the link between them — the text ended up on the
           far side of the screen from the point it described. The white field
           behind the text is what handles the overlap now: the road passes
           behind the words and comes out the other side.

           The position is the same for every area — one height, alternating
           sides — because the window follows the tip and the tip keeps a
           fixed lead on the active bend. */
        var x = Math.max(gut, Math.min(scene.W - gut - w, p.x - w / 2));
        var y = Math.max(headBottom + 44, p.y - 30 - h);

        gsap.set(card, { left: Math.round(x), top: Math.round(y) });
      });
    }

    placeCards();

    // the projection is built to the box, so a size change means a re-measure
    // and a re-place, not a stretch
    var rb = null;
    window.addEventListener('resize', function () {
      clearTimeout(rb);
      rb = setTimeout(function () {
        if (!scene || !scene.remeasure()) return;
        placeCards();
        ScrollTrigger.refresh();
      }, 280);
    });

    /* One behaviour at every width. The layout used to fork at 1040px —
       held below, a four-up grid above — and every fork of that kind on this
       page has cost a bug where two owners wrote the same property from
       opposite sides of the breakpoint. There is no matchMedia here at all;
       what changes with width is CSS placement, not motion. */
    var n = cards.length;
    var shown = -1;

    gsap.set(cards, { transformOrigin: '50% 100%' });

    /* Scroll progress is linear; the sequence should not be. Mapped straight
       through, every area spends as long half-faded as it does readable —
       and side by side on a wide screen that is two ghosts on the floor
       rather than one area at a time. Easing the FRACTIONAL part makes the
       playhead dwell on each whole number and cross between them quickly, so
       an area arrives, stays put to be read, and then leaves. */
    function dwell(pos) {
      var i = Math.floor(pos), f = pos - i;
      if (f <= 0) return pos;
      /* 1.55. The exponent trades dwell against PEAK speed: a steep curve
         parks longer on each area but has to cover the ground between them
         faster, and it is the fast part that reads as the line whipping past.
         Flatter here, with the extra hold taken back by making the section
         itself longer — which slows everything evenly instead. */
      var e = f < 0.5
        ? 0.5 * Math.pow(f * 2, 1.55)
        : 1 - 0.5 * Math.pow((1 - f) * 2, 1.55);
      return i + e;
    }

    /* `pos` is in areas: 0 is the first standing at the front, n-1 the last.
       It starts at -1, one whole step BEFORE the first area, so that while the
       line is still travelling from the bottom of the screen to its first bend
       there is no area on screen at all. Mapping 0→n-1 instead left area one
       sitting at full opacity for the whole lead-in, which is the section
       arriving with its answer already given. */
    function place(pos) {
      pos = dwell(pos);
      if (scene) scene.render(pos);      // the camera moves with the sequence
      cards.forEach(function (card, i) {
        var off = i - pos;                   // 0 = standing at the front
        var a = Math.min(1.3, Math.abs(off));
        gsap.set(card, {
          // Ahead of the front it is still down on the floor and small;
          // behind it, it lifts and drifts away rather than dropping back
          // the way it came, so arriving and leaving never look alike.
          yPercent: off > 0 ? 40 * a : -30 * a,
          scale: 1 - 0.09 * a,
          opacity: 1 - Math.min(1, Math.abs(off) * 1.9),
          pointerEvents: a < 0.5 ? 'auto' : 'none'
        });
      });

      // -1 is a real state here, not an underflow: the line is under way and
      // no area has been reached yet.
      var active = Math.max(-1, Math.min(n - 1, Math.round(pos)));
      if (active !== shown) {
        shown = active;
        if (active >= 0) {
          // each glyph draws the first time its card reaches the front
          var ill = cards[active].querySelector('.card__ill');
          if (ill) drawOnce(ill.querySelectorAll('[data-draw]'), { duration: 1, stagger: 0.05 });
        }
      }
    }

    /* This section keeps its own lead and tail rather than the shared ones,
       because here the two clocks have to agree exactly.

       The pathway is drawn over LEAD+SPAN and now has FIVE bends; area i has
       to stand at the moment the line reaches bend i+1, never bend 0. With
       four gaps in the draw and three between the areas, that lines up on
       every beat — not just at the ends — when SPAN is three LEADs. */
    var LEAD_R = 0.22;
    var SPAN_R = LEAD_R * 3;
    var TAIL_R = 1 - LEAD_R - SPAN_R;

    var drive = { pos: -1 };

    var tl = gsap.timeline({
      scrollTrigger: {
        trigger: sec, start: 'top top', end: 'bottom bottom',
        // 0.7: nearly a second of catch-up. This is a camera, not a value
        // being dragged — it should carry a little momentum and settle,
        // rather than stopping dead the instant the wheel does.
        scrub: 0.7
      },
      onUpdate: function () { place(drive.pos); }
    });

    /* No separate tween for the road. It is not drawn in any more — the
       camera moving along it IS the animation, and place() renders the view
       for whatever position the sequence is at. One clock, one owner. */

    /* One tween, the same duration as the draw and starting at the same
       instant. That is what keeps the two in step: the line covers n bends
       while the sequence covers n area-steps (from -1 to n-1), so area i
       stands exactly as the line reaches bend i+1 — on every beat, not just
       at the ends, and without either clock having to know about the other. */
    tl.to(drive, { pos: n - 1, duration: LEAD_R + SPAN_R, ease: 'none' }, 0);
    tl.to({}, { duration: TAIL_R }, LEAD_R + SPAN_R);   // hold on the last area

    place(-1);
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
    /* The research section has NO internal parallax rig any more — no card
       depth planes, no backdrop planes, no heading hold-back. It is a held
       section now: the pathway drawing itself across the floor is the motion,
       and drifting the contents at four different rates on top of that just
       muddied it. What used to live here is deleted rather than disabled,
       because a disabled rig is a thing the next reader has to rule out. */

    // Recognition is not part of the research rig and is not held at any
    // width, so it keeps the wider desktop range.
    mm.add(DESKTOP, function () {
      var mark = doc.querySelector('.recog__mark');
      if (!mark) return;
      gsap.fromTo(mark, { y: 22, rotate: -3 }, {
        y: -22, rotate: 3, ease: 'none',
        scrollTrigger: { trigger: '.recog__card', start: 'top bottom', end: 'bottom top', scrub: 0.6 }
      });
    });

    /* ── mobile ──────────────────────────────────────────
       Phones get their own motion rather than a scaled-down copy of the
       desktop rig: the whole drawing block travels and breathes, on top of
       the inner depth layers from initParallax and the scrub-drawn strokes
       from initDrawScenes. Text is left alone — moving body copy on a small
       screen costs more in legibility than it returns in depth. */
    mm.add(MOBILE, function () {
      // .problem__art, .problem__text and .nis__stage are NOT in these lists.
      // They live inside sections that are HELD by a sticky box, and this
      // tween ran off the element's unstuck position — so while the section
      // was standing still for a full viewport of scroll, its contents were
      // being dragged through 88px of travel and breathed through a scale.
      // That is exactly the "the page still looks like it is scrolling"
      // symptom those sections were made sticky to remove. Their internal
      // depth comes from the much smaller [data-parallax] layers instead.
      // .how__inline is display:none at this size.
      // .card__ill is out too — the research cards are held now, and their
      // glyphs travel with the card that carries them.
      var art = qsa([
        '.collab__art', '.invest__art', '.recog__mark'
      ].join(','));

      art.forEach(function (el, i) {
        var d = 44 + (i % 3) * 12;          // vary the rate so blocks don't move in lockstep
        gsap.fromTo(el,
          { y: d, scale: 1.045 },
          {
            y: -d, scale: 0.985, ease: 'none',
            scrollTrigger: {
              trigger: el, start: 'top bottom', end: 'bottom top', scrub: 0.3
            }
          });
      });

      // the section headings hold back a little against the art
      // (.research__head is not here: it sits inside a held box now)
      qsa('.intern__cta').forEach(function (el) {
        gsap.fromTo(el, { y: 26 }, {
          y: -26, ease: 'none',
          scrollTrigger: {
            trigger: el, start: 'top bottom', end: 'bottom top', scrub: 0.3
          }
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

    /* vertical run, corner, vertical run, ... one subpath.

       A corner is a 45-degree chamfer, which costs exactly as much VERTICAL
       room as it covers horizontally. That is the right figure for a small
       sidestep, and it is what the corridors on a wide screen use throughout.

       It is the wrong figure for crossing open space on a phone: reaching
       250px sideways would need 250px of clear height, so the gaps around a
       centred block of type could only ever buy a ~110px nudge. Passing a
       `cham` caps the diagonal and finishes the move as a straight horizontal
       run, so the cost is the chamfer rather than the whole distance. Still
       orthogonal routing, still 45-degree corners — just able to actually
       cross the screen. */
    function trace(startX, yFrom, yTo, jogs) {
      var d = 'M' + startX.toFixed(1) + ' ' + yFrom.toFixed(1);
      var cx = startX;
      for (var i = 0; i < jogs.length; i++) {
        var nx = jogs[i].x, dx = nx - cx, adx = Math.abs(dx);
        var cham = jogs[i].cham == null ? adx : Math.min(jogs[i].cham, adx);
        d += ' V' + jogs[i].y.toFixed(1);
        d += ' L' + (cx + (dx < 0 ? -cham : cham)).toFixed(1) +
             ' ' + (jogs[i].y + cham).toFixed(1);
        if (adx > cham) d += ' H' + nx.toFixed(1);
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

      /* Fade the routing out across the research section.
         That section draws its own perspective floor edge to edge, and two
         faint vertical rails running down the sides of a grid that is busy
         converging somewhere else read as a mistake — two line systems with
         different vanishing points in the same frame. The traces are single
         continuous paths so they cannot simply skip a stretch; masking the
         host is how the line stays unbroken while going quiet where it would
         otherwise argue with the floor. */
      var quiet = doc.querySelector('.research');
      if (quiet) {
        var qr = quiet.getBoundingClientRect();
        var q0 = (qr.top + window.scrollY) / H;
        var q1 = (qr.bottom + window.scrollY) / H;
        var fade = Math.min(0.02, (q1 - q0) * 0.14);
        var stops = 'linear-gradient(to bottom,#000 ' + ((q0 - fade) * 100).toFixed(2) + '%,' +
                    'transparent ' + (q0 * 100).toFixed(2) + '%,' +
                    'transparent ' + (q1 * 100).toFixed(2) + '%,' +
                    '#000 ' + ((q1 + fade) * 100).toFixed(2) + '%)';
        host.style.webkitMaskImage = stops;
        host.style.maskImage = stops;
      }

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

      /* ── the open bands ──────────────────────────────────────
         Sideways room is what the corridors above measure, and on a phone
         there is none: the text column runs to within 20px of both edges, so
         each corridor collapses to a ~10px rail and the routing is two
         hairlines stuck to the screen edges — invisible, and nothing like the
         deliberate routing it is on a wide screen.

         But a phone has plenty of room; it is just vertical. Every section
         centres a short block of type in a tall box, which leaves a clear
         band above it and another below — the hero alone has about a third of
         a screen doing nothing at each end. These are the y ranges a trace is
         allowed to leave its rail and swing across.

         The three HELD sections are treated as solid all the way through. A
         sticky element reports its UNSTUCK position here, but during the hold
         its text sweeps down the whole section, so any gap measured from the
         natural position is a gap the type will later occupy. */
      function openBands() {
        var pad = 26;
        var boxes = [];

        qsa('h1,h2,h3,p,li,.eyebrow,.btn,.card__meta,.foot__in').forEach(function (el) {
          if (el.closest('.menu, .nav')) return;
          var r = el.getBoundingClientRect();
          if (r.height < 4) return;
          boxes.push([r.top + window.scrollY - pad, r.bottom + window.scrollY + pad]);
        });
        qsa('.problem, .nis, .how, .research').forEach(function (sec) {
          var r = sec.getBoundingClientRect();
          boxes.push([r.top + window.scrollY, r.bottom + window.scrollY]);
        });

        boxes.sort(function (a, b) { return a[0] - b[0]; });

        var used = [];
        boxes.forEach(function (b) {
          var last = used[used.length - 1];
          if (last && b[0] <= last[1]) last[1] = Math.max(last[1], b[1]);
          else used.push([b[0], b[1]]);
        });

        var open = [], y = 0;
        used.forEach(function (u) {
          if (u[0] > y) open.push([y, u[0]]);
          y = Math.max(y, u[1]);
        });
        if (H > y) open.push([y, H]);
        return open;
      }

      var open = roomy ? [] : openBands();

      var specs = roomy
        ? [{ b: 'l', seed: 7,  op: 0.26, from: 0.02, to: 1.00, n: 8, scrub: 0.5 },
           { b: 'r', seed: 23, op: 0.20, from: 0.09, to: 0.95, n: 7, scrub: 0.7 },
           { b: 'l', seed: 41, op: 0.11, from: 0.17, to: 0.88, n: 6, scrub: 0.9 },
           { b: 'r', seed: 59, op: 0.11, from: 0.24, to: 1.00, n: 7, scrub: 0.6 }]
        // `take` is how often a trace uses an open band it passes through.
        // Below 1 the three traces cross in different gaps instead of moving
        // as one thick braid, and some gaps are left alone entirely.
        : [{ b: 'l', seed: 7,  op: 0.20, from: 0.01, to: 1.00, n: 7, scrub: 0.5, take: 0.85, deep: 0.72 },
           { b: 'r', seed: 23, op: 0.15, from: 0.05, to: 0.96, n: 6, scrub: 0.8, take: 0.60, deep: 0.60 },
           { b: 'l', seed: 47, op: 0.10, from: 0.13, to: 0.90, n: 6, scrub: 1.0, take: 0.45, deep: 0.44 }];

      specs.forEach(function (spec) {
        var band = bands[spec.b];
        // the phone bands are deliberately narrow (~10px); only bail if a
        // band has genuinely collapsed, or the routing vanishes on mobile
        if (band.max - band.min < 6) return;

        var rand = rng(spec.seed);
        var yFrom = H * spec.from, yTo = H * spec.to, span = yTo - yFrom;
        var jogs = [];

        // The pen's position has to be tracked while the jogs are generated,
        // not just while they are drawn: a chamfer costs |dx| of VERTICAL
        // travel, so how far a trace may reach sideways depends on where it
        // currently is and how much clear height is left below it.
        var startX = band.min + rand() * (band.max - band.min);
        var cx = startX, cy = yFrom;

        function push(y, x, cham) {
          y = Math.max(y, cy);
          var adx = Math.abs(x - cx);
          jogs.push({ y: y, x: x, cham: cham });
          cy = y + (cham == null ? adx : Math.min(cham, adx));
          cx = x;
        }

        // The plan is assembled first and then sorted, because the two kinds
        // of move are found in different ways: the rail wander is spread
        // evenly down the document, while a swing has to be placed AT an open
        // band. Generating them in one pass meant a jog only ever crossed if
        // it happened to land in a gap, which almost none of them did.
        var plan = [];
        for (var i = 1; i <= spec.n; i++) {
          plan.push({
            y: yFrom + span * (i / (spec.n + 1)) + (rand() - 0.5) * span * 0.07
          });
        }
        open.forEach(function (ob) {
          var top = Math.max(ob[0], yFrom), bot = Math.min(ob[1], yTo);
          var room = bot - top;
          if (room < 140) return;                 // no room to leave and return
          if (rand() > spec.take) return;         // this trace sits this one out
          plan.push({ y: top + room * 0.16, room: room, swing: true });
        });
        plan.sort(function (a, b) { return a.y - b.y; });

        plan.forEach(function (j) {
          var rail = band.min + rand() * (band.max - band.min);

          // A swing leaves the rail, runs across the clear space and comes
          // back inside the SAME band. Its vertical cost is the two chamfers
          // plus the gap between them, so how far it reaches is a question of
          // width, not of height — which is the whole reason the horizontal
          // run exists. `deep` keeps the three traces at different depths so
          // they read as separate routes rather than one thick braid.
          if (j.swing && j.y >= cy) {
            var cham = Math.max(20, Math.min(38, j.room * 0.16));
            var gap = Math.max(16, j.room * 0.14);
            if (j.room > cham * 2 + gap + 24) {
              var reach = (W - inset * 2) * spec.deep * (0.72 + rand() * 0.28);
              var far = spec.b === 'l'
                ? Math.min(W - inset, inset + reach)
                : Math.max(inset, W - inset - reach);
              push(j.y, far, cham);
              push(cy + gap, rail, cham);
              return;
            }
          }
          push(j.y, rail);
        });

        var path = doc.createElementNS(NS, 'path');
        path.setAttribute('d', trace(startX, yFrom, yTo, jogs));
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
    var hosts = qsa('[data-tilt]');
    if (!hosts.length || reduced) return;
    if (window.matchMedia('(hover:none)').matches) return;

    // every tilt host, not just the first — the hero carries a second,
    // phone-only art layer that also wants the pointer
    var layers = [];
    hosts.forEach(function (h) {
      var found = h.querySelectorAll('[data-tilt-depth]');
      for (var i = 0; i < found.length; i++) layers.push(found[i]);
    });
    if (!layers.length) return;

    var hero = hosts[0].closest('section') || hosts[0];
    var tx = 0, ty = 0, cx = 0, cy = 0, raf = null;

    // The pointer is measured against the window, but the drawing should only
    // ANSWER to it while the pointer is over the hero. Without this the layers
    // simply kept whatever lean the pointer last left them at: move down the
    // page, or off the window onto the browser chrome or another screen, and
    // the hero stayed frozen mid-tilt instead of settling back to rest.
    var bounds = { top: 0, bottom: 0 };
    function measure() {
      var b = hero.getBoundingClientRect();
      bounds.top = b.top; bounds.bottom = b.bottom;
    }
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true });

    function start() { if (!raf) raf = requestAnimationFrame(loop); }
    function rest() { tx = 0; ty = 0; start(); }

    window.addEventListener('pointermove', function (e) {
      if (e.clientY < bounds.top || e.clientY > bounds.bottom) { rest(); return; }
      tx = (e.clientX / window.innerWidth - 0.5) * 2;
      ty = (e.clientY / window.innerHeight - 0.5) * 2;
      start();
    }, { passive: true });

    // pointer left the window entirely, or the tab lost focus
    doc.documentElement.addEventListener('pointerleave', rest);
    window.addEventListener('blur', rest);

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
