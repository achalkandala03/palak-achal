(function () {
  'use strict';
  const W = window.WEDDING;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // For testing, add ?now=2027-06-02 (or any date/time) to the address to pretend it's that moment.
  const fakeNow = (() => {
    const p = new URLSearchParams(location.search).get('now');
    const d = p ? new Date(p) : null;
    return d && !isNaN(d) ? d : null;
  })();
  const now = () => fakeNow || new Date();

  // ---------- invite links: which days this guest sees ----------
  // The code after # in the link picks the days (see `invites` in event-data.js).
  const ALL_DAYS = W.days;
  const invite = (() => {
    const codes = W.invites || {};
    const fromLink = decodeURIComponent(location.hash.slice(1));
    const code = codes[fromLink] ? fromLink : (codes[W.defaultInvite] ? W.defaultInvite : '');
    const days = code ? codes[code].days : ALL_DAYS.map((d) => d.id);
    return { code, days };
  })();
  W.days = ALL_DAYS.filter((d) => invite.days.includes(d.id));

  // "August 26–27, 2027" for the days this guest is invited to
  (() => {
    const year = W.weddingDateLabel.slice(-4);
    const parts = W.days.map((d) => d.dateLabel.split(' ')); // ['August', '26']
    const nums = [...new Set(parts.map((x) => +x[1]))]; // Haldi and Sangeet share a date
    const contiguous = nums.every((n, i) => i === 0 || n === nums[i - 1] + 1);
    let label;
    if (nums.length === 1) label = `${parts[0][0]} ${nums[0]}, ${year}`;
    else if (contiguous) label = `${parts[0][0]} ${nums[0]}–${nums[nums.length - 1]}, ${year}`;
    else label = `${parts[0][0]} ${nums.slice(0, -1).join(', ')} & ${nums[nums.length - 1]}, ${year}`;
    $('#invite-dates').textContent = label;
  })();

  // In-page links scroll without replacing the invite code in the address.
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented) return;
    const t = document.getElementById(a.getAttribute('href').slice(1));
    if (!t) return;
    e.preventDefault();
    t.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  });

  // ---------- fill text and art from event-data.js ----------
  $$('[data-bind]').forEach((el) => {
    const v = el.dataset.bind.split('.').reduce((o, k) => (o == null ? o : o[k]), W);
    if (v != null) el.textContent = v;
  });
  $$('[data-initial]').forEach((el) => { el.textContent = (W.couple[el.dataset.initial] || '').charAt(0); });
  $$('[data-art]').forEach((el) => {
    const src = W.art[el.dataset.art];
    if (src && el.getAttribute('src') !== src) el.src = src;
  });

  // ---------- our story ----------
  $('#story').hidden = !(W.showStory && W.story && W.story.length);
  $('#story-list').innerHTML = (W.story || []).map((m) =>
    `<li class="reveal"><p class="when">${esc(m.when)}</p><p class="what">${esc(m.text)}` +
    `${m.quote ? ` <em>“${esc(m.quote)}”</em>` : ''}</p></li>`).join('');

  // ---------- maps + calendar helpers ----------
  const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const mapsUrl = (q) =>
    isApple ? 'https://maps.apple.com/?q=' + encodeURIComponent(q) : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);

  const stamp = (local) => local.replace(/[-:]/g, '') + '00'; // 2027-08-26T19:00 → 20270826T190000
  const icsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  function icsUrl(day) {
    const c = day.calendar;
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Palak and Achal//Wedding Weekend//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VTIMEZONE', 'TZID:America/New_York',
      'BEGIN:DAYLIGHT', 'TZOFFSETFROM:-0500', 'TZOFFSETTO:-0400', 'TZNAME:EDT', 'DTSTART:19700308T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT',
      'BEGIN:STANDARD', 'TZOFFSETFROM:-0400', 'TZOFFSETTO:-0500', 'TZNAME:EST', 'DTSTART:19701101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD',
      'END:VTIMEZONE',
      'BEGIN:VEVENT',
      'UID:' + day.id + '@palak-achal-wedding',
      'DTSTAMP:20261111T000000Z',
      'DTSTART;TZID=America/New_York:' + stamp(c.start),
      'DTEND;TZID=America/New_York:' + stamp(c.end),
      'SUMMARY:' + icsText(c.title),
      'LOCATION:' + icsText(c.location),
      'DESCRIPTION:' + icsText(c.description),
      'END:VEVENT', 'END:VCALENDAR',
    ];
    return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(lines.join('\r\n'));
  }
  function googleCalUrl(day) {
    const c = day.calendar;
    const p = new URLSearchParams({
      action: 'TEMPLATE', text: c.title, dates: stamp(c.start) + '/' + stamp(c.end),
      ctz: 'America/New_York', location: c.location, details: c.description,
    });
    return 'https://calendar.google.com/calendar/render?' + p.toString();
  }

  // ---------- weekend at a glance ----------
  $('#glance').hidden = W.days.length < 2;
  $('#glance-cards').style.setProperty('--n', String(W.days.length === 4 ? 2 : W.days.length)); // four cards sit 2 × 2
  // Layout: 'cards' (arches), 'ribbon' (gold line with a pearl per event) or 'calendar' (one column per day).
  // ?glance=ribbon or ?glance=calendar in the address previews another layout without changing the site.
  const glanceStyle = new URLSearchParams(location.search).get('glance') || W.glanceStyle || 'cards';
  const nav = $('#glance-cards');
  if (glanceStyle === 'ribbon') {
    nav.className = 'ribbon reveal';
    nav.innerHTML = W.days.map((d) =>
      `<a class="stop" href="#${d.id}"><span class="r-pearl" aria-hidden="true"></span>` +
      `<span class="r-date">${esc(d.shortDate)}</span><span class="r-when">${esc(d.glanceWhen || d.when)}</span>` +
      `<span class="r-title">${esc(d.glance)}</span></a>`).join('');
  } else if (glanceStyle === 'calendar') {
    nav.className = 'programme reveal';
    const byDay = [];
    W.days.forEach((d) => {
      const last = byDay[byDay.length - 1];
      if (last && last.date === d.dateLabel) last.items.push(d); else byDay.push({ weekday: d.weekday, date: d.dateLabel, items: [d] });
    });
    nav.innerHTML = byDay.map((g) =>
      `<div class="p-day"><p class="p-weekday">${esc(g.weekday)}</p><p class="p-date">${esc(g.date)}</p><ul>` +
      g.items.flatMap((d) => (d.glanceItems || [{ when: d.glanceWhen || d.when, name: d.glance }]).map((it) =>
        `<li><span class="p-when">${esc(it.when)}</span><a href="#${d.id}">${esc(it.name)}</a></li>`)).join('') +
      `</ul></div>`).join('');
  } else {
    nav.innerHTML = W.days.map((d) =>
      `<a href="#${d.id}"><span class="g-day">${esc(d.shortDate)}</span><span class="g-date">${esc(d.glanceWhen || d.when)}</span>` +
      `<span class="g-title">${esc(d.glance)}</span>${d.optional ? '<span class="g-opt">Optional</span>' : ''}</a>`).join('');
  }

  // ---------- day sections ----------
  function schedule(d) {
    if (d.timeline) {
      return `<ol class="timeline" data-timeline><span class="pearl" aria-hidden="true"></span>` +
        d.events.map((e) =>
          `<li>${e.icon ? `<img src="${esc(e.icon)}" width="420" height="420" alt="">` : '<span class="t-icon" aria-hidden="true"></span>'}<div><p class="time">${esc(e.time)}</p><p class="name">${esc(e.name)}</p></div></li>`).join('') +
        `</ol>`;
    }
    return `<ul class="schedule">` +
      d.events.map((e) =>
        `<li><p class="time">${esc(e.time)}</p><p class="name">${esc(e.name)}</p>${e.place ? `<p class="place">${esc(e.place)}</p>` : ''}</li>`).join('') +
      `</ul>`;
  }
  $('#days').innerHTML = W.days.map((d, i) => {
    const venue = d.venueUrl
      ? `<a href="${esc(d.venueUrl)}" target="_blank" rel="noopener">${esc(d.venue)}</a>`
      : `<strong>${esc(d.venue)}</strong>`;
    return `
    <section class="section day${i % 2 ? ' panel' : ''}" id="${d.id}">
      ${d.scene ? `<div class="day-media"><img class="scene" src="${esc(d.scene)}" width="1280" height="704" loading="lazy" alt="${esc(d.sceneAlt)}"></div>` : ''}
      <div class="day-body">
      <p class="label reveal"><span class="nw">${esc(d.weekday)}, ${esc(d.dateLabel)}</span> · <span class="nw">${esc(d.when)}</span></p>
      <h2 class="reveal">${esc(d.title)}</h2>
      ${d.timeline ? `<p class="venue-line reveal">at ${esc(d.venue)}</p>` : ''}
      ${d.optional ? `<p class="reveal"><span class="tag">Optional</span></p>` : ''}
      <div class="reveal">${schedule(d)}</div>
      ${!d.dressCode && d.dressArt ? `<div class="dress solo reveal"><img src="${esc(d.dressArt)}" width="480" height="480" loading="lazy" alt="${esc(d.dressAlt || '')}"></div>` : ''}
      ${d.dressCode ? `<div class="dress reveal">
        ${d.dressArt ? `<img src="${esc(d.dressArt)}" width="800" height="560" loading="lazy" alt="Embroidered illustration of two guests dressed in ${esc(d.dressCode)} attire, with their goldendoodle Luca">` : ''}
        <div><p class="label">Dress code</p><p class="dress-name">${esc(d.dressCode)}</p></div>
      </div>` : ''}
      <p class="venue reveal">${venue}${d.address ? `<br>${esc(d.address)}` : ''}</p>
      ${d.note ? `<p class="note reveal">${esc(d.note)}</p>` : ''}
      <div class="actions reveal">
        ${d.mapsQuery ? `<a class="btn" href="${esc(mapsUrl(d.mapsQuery))}" target="_blank" rel="noopener">Open in Maps</a>` : ''}
        <div class="cal">
          <button class="btn" type="button" aria-expanded="false" aria-controls="cal-${d.id}">Add to Calendar</button>
          <div class="cal-menu" id="cal-${d.id}" hidden>
            <a href="${esc(icsUrl(d))}" download="${d.id}-palak-achal.ics">Apple / Outlook</a>
            <a href="${esc(googleCalUrl(d))}" target="_blank" rel="noopener">Google Calendar</a>
          </div>
        </div>
      </div>
      </div>
    </section>`;
  }).join('');

  // calendar menus
  function closeMenus(except) {
    $$('.cal button').forEach((b) => {
      if (b === except) return;
      b.setAttribute('aria-expanded', 'false');
      b.nextElementSibling.hidden = true;
    });
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.cal button');
    if (btn) {
      const open = btn.getAttribute('aria-expanded') === 'true';
      closeMenus(btn);
      btn.setAttribute('aria-expanded', String(!open));
      btn.nextElementSibling.hidden = open;
    } else {
      closeMenus();
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });

  // ---------- stay ----------
  const H = W.hotel;
  const hotelLink = $('#hotel-link');
  hotelLink.textContent = H.name;
  hotelLink.href = H.url;
  $('#hotel-address').textContent = H.address;
  $('#hotel-note').textContent = H.locationNote;
  $('#hotel-rate').textContent = H.rateNote || '';
  $('#hotel-rate').hidden = !H.rateNote;
  $('#hotel-actions').innerHTML = H.bookingUrl
    ? `<a class="btn" href="${esc(H.bookingUrl)}" target="_blank" rel="noopener">Book in our room block</a>`
    : `<button class="btn" type="button" disabled>Booking link coming soon</button>`;
  if (W.contact) $('#contact').textContent = W.contact;

  // ---------- opening ----------
  // Build the closed curtains from thin strips (see "the curtain reveal" in styles.css).
  // DRAPE maps height down the stage (0-1) to how far the tied-back drape drawn in the hero scene
  // reaches in from the side (fraction of the stage width). Measured from art/scene-hero.webp.
  const DRAPE = [[0, .22], [.10, .22], [.12, .219], [.14, .213], [.18, .21], [.20, .204], [.22, .19],
    [.25, .185], [.28, .17], [.31, .159], [.34, .133], [.37, .106], [.40, .087], [.42, .103],
    [.44, .101], [.46, .115], [.50, .117], [.55, .114], [1, .112]];
  const TIE = 0.40; // tie-back height
  const drapeAt = (y) => {
    for (let i = 1; i < DRAPE.length; i++) {
      const [y0, w0] = DRAPE[i - 1], [y1, w1] = DRAPE[i];
      if (y <= y1) return w0 + (w1 - w0) * ((y - y0) / (y1 - y0));
    }
    return DRAPE[DRAPE.length - 1][1];
  };
  // Wide screens get a landscape opening: the scene has no drawn drapes, so the curtains stay as the
  // frame, gathering to this shape (fraction of the stage width) and caught by a gold tie-back.
  const wide = window.matchMedia('(min-width: 1024px)').matches;
  const DRAPE_WIDE = [[0, .16], [.2, .152], [.35, .128], [.5, .104], [.6, .116], [.8, .138], [1, .15]];
  if (wide) {
    DRAPE.length = 0; DRAPE.push(...DRAPE_WIDE);
    $('#hero').classList.add('wide');
    $$('.hero-scene').forEach((im) => { im.src = W.art.sceneHeroWide; im.width = 1920; im.height = 1080; });
    $$('.valance').forEach((im) => { im.src = W.art.curtainsWide; im.width = 1920; im.height = 1080; });
    $$('[data-curtain="curtainLeft"]').forEach((el) => { el.dataset.curtain = 'curtainWideLeft'; });
    $$('[data-curtain="curtainRight"]').forEach((el) => { el.dataset.curtain = 'curtainWideRight'; });
  }
  const STRIPS = 64, TOP = wide ? 0.105 : 0.045; // strips start just under the valance, which never moves
  $$('[data-curtain]').forEach((side) => {
    const src = W.art[side.dataset.curtain];
    // Styles are set through el.style rather than a style="" attribute: hosts with a strict
    // content-security policy (like claude.ai's) silently drop style attributes.
    const frag = document.createDocumentFragment();
    for (let i = 0; i < STRIPS; i++) {
      const y0 = TOP + (1 - TOP) * (i / STRIPS), h = (1 - TOP) / STRIPS, mid = y0 + h / 2;
      const scale = Math.min(1, (drapeAt(mid) + 0.004) / 0.5);
      const lag = 0.15 * Math.min(1, Math.abs(mid - (wide ? 0.5 : TIE)) / 0.55); // tie-back leads, top and hem follow
      const el = document.createElement('div');
      el.className = 'curtain-strip';
      const st = el.style;
      st.setProperty('top', `calc(${(y0 * 100).toFixed(3)}% - 0.5px)`);
      st.setProperty('height', `calc(${(h * 100).toFixed(3)}% + 1px)`);
      st.setProperty('background-image', `url("${new URL(src, document.baseURI).href}")`);
      st.setProperty('background-size', '100% var(--sh)');
      st.setProperty('background-position', `0 calc(var(--sh) * ${(-y0).toFixed(5)} + 0.5px)`);
      st.setProperty('--s', scale.toFixed(4));
      st.setProperty('--lag', `${lag.toFixed(3)}s`);
      frag.appendChild(el);
    }
    side.replaceChildren(frag);
  });

  const hero = $('#hero');
  const root = document.documentElement;
  let opened = false;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);
  // ?go=rsvp (from the Travel and FAQ pages) jumps to that section once the page is open
  const goTo = new URLSearchParams(location.search).get('go');
  const store = (k, v) => { try { return v === undefined ? sessionStorage.getItem(k) : sessionStorage.setItem(k, v); } catch (e) { return null; } };
  function finish() {
    hero.classList.add('done');
    root.classList.remove('locked');
    root.classList.add('opened'); // shows the menu bar
    store('opened', '1');
    const id = goTo || (location.hash && location.hash.slice(1));
    // wait until the rest of the page (days, RSVP form) is built before jumping
    setTimeout(() => {
      const t = id && id !== 'hero' && document.getElementById(id);
      if (t) t.scrollIntoView({ behavior: 'auto' });
    }, 60);
  }
  function openDoors() {
    if (opened) return;
    opened = true;
    hero.classList.add('open');
    setTimeout(finish, reduceMotion ? 1800 : 4000);
  }
  if (store('opened')) {
    // already watched the opening this visit (e.g. back from the Travel page): skip it
    opened = true;
    hero.classList.add('open', 'skip');
    finish();
  } else {
    $('#doors').addEventListener('click', openDoors);
    setTimeout(openDoors, 4500); // open on their own if nobody taps
  }

  // wide screens: keep the menu bar off the front page so the curtains and valance stay clear
  if (wide) {
    const past = () => root.classList.toggle('past-hero', window.scrollY > window.innerHeight * 0.6);
    window.addEventListener('scroll', past, { passive: true });
    past();
  }

  // links to the other pages carry the invite code along
  $$('a[data-keep-hash]').forEach((a) => { a.href = a.getAttribute('href') + location.hash; });

  // ---------- countdown ----------
  const target = new Date(W.countdownTarget);
  function tick() {
    const diff = target - now();
    if (diff <= 0) {
      $('#medallions').hidden = true;
      $('.clock-hint').hidden = true;
      $('#cd-today').hidden = false;
      return;
    }
    const secs = Math.floor(diff / 1000);
    const two = (n) => String(n).padStart(2, '0');
    $('#cd-days').textContent = Math.floor(secs / 86400);
    $('#cd-hours').textContent = two(Math.floor((secs % 86400) / 3600));
    $('#cd-mins').textContent = two(Math.floor((secs % 3600) / 60));
    $('#cd-secs').textContent = two(secs % 60);
  }
  tick();
  if (!fakeNow) setInterval(tick, 1000);

  // ---------- haptics (a light tap under the finger) ----------
  // Android buzzes through navigator.vibrate. iPhones have no vibrate API; Safari 18+ gives a tick when a
  // switch-style checkbox is toggled, which only works while the guest's finger is on the screen.
  const haptic = (() => {
    if (navigator.vibrate) return (ms) => navigator.vibrate(ms);
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-9px;top:0';
    label.innerHTML = '<input type="checkbox" switch tabindex="-1">';
    document.body.append(label);
    return (ms, fingerDown) => { if (fingerDown) label.click(); };
  })();

  // ---------- the flower ring spins like a fidget spinner ----------
  // Drag it round, or flick it: it keeps the speed you gave it and slows back down to a gentle drift.
  (() => {
    const clock = $('#medallions');
    const ring = $('.clock-ring', clock);
    if (!ring) return;
    const DRIFT = reduceMotion ? 0 : 360 / 90000; // one turn every 90 s, in degrees per millisecond
    const FRICTION = 0.9992;                       // per millisecond: a hard flick spins for about 5 s
    const MAX = 2.6;                               // about 7 turns a second at most
    let angle = 0, vel = DRIFT, drag = null, last = 0, running = false, visible = true;
    let touched = false, lastNotch = 0;

    // A light click each time a flower passes the top (every 30°), like the bearing of a real spinner.
    const NOTCH = 30;
    const tickHaptic = (strength) => { if (touched) haptic(strength, !!drag); }
    function notches() {
      const n = Math.floor(angle / NOTCH);
      if (n !== lastNotch) {
        const speed = Math.abs(drag ? 0 : vel);
        const coasting = !drag && Math.abs(vel - DRIFT) > .03; // still spinning from a flick, not the idle drift
        // fast spins buzz shorter so the clicks stay crisp instead of becoming one long hum
        if ((drag || coasting) && speed < 1.2) tickHaptic(speed > .4 ? 4 : 7);
        lastNotch = n;
      }
    }

    const at = (e) => {
      const r = ring.getBoundingClientRect();
      return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
    };
    const wrap = (d) => ((d + 540) % 360) - 180;

    function frame(t) {
      const dt = Math.min(t - (last || t), 50);
      last = t;
      if (!drag) {
        angle += vel * dt;
        vel = DRIFT + (vel - DRIFT) * Math.pow(FRICTION, dt);
      }
      ring.style.transform = `rotate(${angle % 360}deg)`;
      notches();
      if (visible && !document.hidden && (drag || vel !== 0)) requestAnimationFrame(frame);
      else running = false;
    }
    function start() { if (!running) { running = true; last = 0; requestAnimationFrame(frame); } }

    ring.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      try { ring.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
      drag = { a: at(e), moves: [] };
      touched = true;
      lastNotch = Math.floor(angle / NOTCH);
      clock.classList.add('spinning');
      start();
    });
    ring.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const a = at(e), d = wrap(a - drag.a);
      drag.a = a;
      angle += d;
      drag.moves.push([e.timeStamp, d]);
      notches(); // ticks follow the finger straight away, not on the next frame
      while (drag.moves.length && e.timeStamp - drag.moves[0][0] > 90) drag.moves.shift();
    });
    const release = (e) => {
      if (!drag) return;
      const m = drag.moves.filter(([t]) => e.timeStamp - t < 90);
      const span = m.length > 1 ? Math.max(e.timeStamp - m[0][0], 16) : 0;
      if (span) vel = Math.max(-MAX, Math.min(MAX, m.reduce((s, [, d]) => s + d, 0) / span));
      else vel = DRIFT; // a tap without a flick just lets go
      if (Math.abs(vel) > .3) tickHaptic(12); // a firmer pulse as it's flicked away
      drag = null;
      clock.classList.remove('spinning');
      start();
    };
    ring.addEventListener('pointerup', release);
    ring.addEventListener('pointercancel', release);

    // only animate while the countdown is on screen
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) start(); }).observe(clock);
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
    start();
  })();

  // ---------- scratch to reveal: a linen coat over the couple's photo ----------
  (() => {
    const box = $('#scratch');
    const canvas = $('.scratch-coat', box);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, dpr = 1, done = false, down = false, lastPt = null, strokes = 0, travelled = 0;

    function paint() {
      const r = canvas.getBoundingClientRect();
      if (!r.width) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      // warm linen with a soft sheen and a fine woven texture
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#F3E7D6'); g.addColorStop(.5, '#EBDCC6'); g.addColorStop(1, '#F1E3CF');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // flecks of slub in the weave, like real linen (fixed seed, so it looks the same every visit)
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      ctx.fillStyle = '#8A6A3E';
      for (let i = 0; i < w * h / 9; i++) {
        ctx.globalAlpha = .025 + rnd() * .05;
        ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1);
      }
      ctx.globalAlpha = 1;
      // gold wording in the middle
      ctx.fillStyle = '#8A6A33'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `italic 400 ${Math.round(w * .11)}px "Cormorant Garamond", Georgia, serif`;
      ctx.fillText('Scratch', w / 2, h * .5 - w * .07);
      ctx.fillText('here', w / 2, h * .5 + w * .07);
      ctx.font = `600 ${Math.round(w * .045)}px "Cormorant SC", Georgia, serif`;
      ctx.fillText('✦  ✦  ✦', w / 2, h * .5 + w * .2);
    }
    function scratchTo(x, y) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(34, w * .17);
      ctx.beginPath();
      ctx.moveTo(lastPt ? lastPt[0] : x, lastPt ? lastPt[1] : y);
      ctx.lineTo(x, y);
      ctx.stroke();
      if (lastPt) travelled += Math.hypot(x - lastPt[0], y - lastPt[1]);
      if (travelled > 26) { haptic(3, true); travelled = 0; } // a soft grain under the finger
      lastPt = [x, y];
      if (++strokes % 12 === 0) checkCleared();
    }
    function checkCleared() {
      const step = 8 * dpr, data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let clear = 0, all = 0;
      for (let y = 0; y < canvas.height; y += step) for (let x = 0; x < canvas.width; x += step) {
        all++; if (data[(Math.floor(y) * canvas.width + Math.floor(x)) * 4 + 3] < 40) clear++;
      }
      if (clear / all > .5) reveal();
    }
    function reveal() {
      if (done) return;
      done = true;
      box.classList.add('revealed');
      haptic(20, down);
      canvas.setAttribute('aria-hidden', 'true');
      canvas.tabIndex = -1;
    }
    const pt = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointerdown', (e) => {
      if (done || e.button > 0) return;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
      down = true; lastPt = null; scratchTo(...pt(e));
    });
    canvas.addEventListener('pointermove', (e) => { if (down && !done) scratchTo(...pt(e)); });
    const up = () => { if (down && !done) checkCleared(); down = false; lastPt = null; };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); reveal(); } });

    paint();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!done && !strokes) paint(); });
    // the card can change size (phone turned, window resized): repaint only while it is untouched
    if ('ResizeObserver' in window) new ResizeObserver(() => { if (!done && !strokes) paint(); }).observe(canvas);
  })();

  // ---------- scroll effects ----------
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });
    $$('.reveal').forEach((el) => io.observe(el));
  } else {
    $$('.reveal').forEach((el) => el.classList.add('in'));
  }

  const timeline = $('[data-timeline]');
  if (timeline) {
    const pearl = $('.pearl', timeline);
    const stops = $$('li', timeline);
    let queued = false;
    const place = () => {
      queued = false;
      const r = timeline.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (window.innerHeight * 0.55 - r.top) / r.height));
      const y = p * r.height;
      pearl.style.transform = `translateY(${y.toFixed(1)}px)`;
      stops.forEach((li) => li.classList.toggle('passed', li.offsetTop + li.offsetHeight / 2 <= y + 1));
    };
    const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(place); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    place();
  }

  // ---------- RSVP ----------
  const form = $('#rsvp-form');
  const done = $('#rsvp-done');
  const closed = now() > new Date(W.rsvp.closesAt);

  $('#rsvp-days').innerHTML = W.days.map((d) => `
    <fieldset class="choice" id="fs-${d.id}">
      <legend>${esc(d.rsvpLabel)}<small>${esc(d.rsvpDate)}</small></legend>
      <div class="pills">
        <label><input type="radio" name="${d.id}" value="Yes"><span>Yes</span></label>
        <label><input type="radio" name="${d.id}" value="No"><span>No</span></label>
      </div>
      <p class="error" id="e-${d.id}" hidden>Please choose Yes or No.</p>
    </fieldset>`).join('');

  if (closed) {
    form.hidden = true;
    $('#rsvp-closed').hidden = false;
    $('#rsvp .deadline').hidden = true;
  }

  const val = (name) => { const el = form.elements[name]; return el ? String(el.value || '').trim() : ''; };
  const declinedAll = () => W.days.every((d) => val(d.id) === 'No');
  const familyList = $('#family-list');
  const familyAdd = $('#family-add');
  let invited = null; // what the guest list allows this name: { name, allow, maxGuests }
  const familyInputs = () => $$('input', familyList);
  const familyNames = () => familyInputs().map((el) => el.value.trim()).filter(Boolean);

  function numberFamily() {
    const rows = familyInputs();
    rows.forEach((el, i) => {
      el.setAttribute('aria-label', `Family member ${i + 1}, full name`);
      el.placeholder = `Full name ${i + 1}`;
      const remove = el.nextElementSibling;
      remove.hidden = rows.length === 1;
      remove.setAttribute('aria-label', `Remove family member ${i + 1}`);
    });
    familyAdd.hidden = rows.length >= (invited ? invited.maxGuests : 1);
  }
  function addFamily(focus) {
    const row = document.createElement('div');
    row.className = 'person';
    row.innerHTML = '<input type="text" maxlength="80" autocomplete="off"><button type="button" class="remove-person">×</button>';
    familyList.append(row);
    numberFamily();
    if (focus) row.firstElementChild.focus();
  }
  familyAdd.addEventListener('click', () => addFamily(true));
  familyList.addEventListener('click', (e) => {
    const btn = e.target.closest('.remove-person');
    if (!btn) return;
    btn.parentElement.remove();
    numberFamily();
    familyInputs().pop().focus();
  });
  addFamily(false);

  function syncParty() {
    $('#plus-one-name').hidden = val('party') !== 'Plus-one';
    $('#family-block').hidden = val('party') !== 'Family';
  }
  form.addEventListener('change', syncParty);
  syncParty();

  // ----- step 1: the guest searches the guest list as they type, picks their name, and sees only the
  // choices their invitation allows. The Sheet does the searching, so the list itself never ships with the page.
  const rest = $('#rsvp-rest');
  const nameBox = form.elements.name;
  const list = $('#name-matches');
  const nameHint = $('#name-hint');
  const nameErr = $('#e-name');
  const HINT = nameHint.textContent;
  const firstName = (n) => n.split(/\s+/)[0];
  function showInvite(g) {
    invited = g;
    const choices = { Alone: [], 'Plus-one': ['Just me', 'Plus-one'], Family: ['Just me', 'Family'] }[g.allow];
    $('#fs-party').hidden = !choices.length;
    $('#party-pills').innerHTML = choices.map((c) =>
      `<label><input type="radio" name="party" value="${c}"><span>${c === 'Family' ? 'With family' : c}</span></label>`).join('');
    const more = g.maxGuests === 1 ? '1 more person' : `up to ${g.maxGuests} more people`;
    $('#found-note').textContent = g.allow === 'Family' ? `Welcome, ${firstName(g.name)}! Your invitation includes your family (${more}).`
      : g.allow === 'Plus-one' ? `Welcome, ${firstName(g.name)}! Your invitation includes a plus-one.`
      : `Welcome, ${firstName(g.name)}! We’ve found your invitation.`;
    $('#family-hint').textContent = `Add everyone except yourself, children included (${more}). They join you on every day you’re attending.`;
    while (familyInputs().length > g.maxGuests && familyInputs().length > 1) familyList.lastElementChild.remove();
    numberFamily();
    syncParty();
    rest.hidden = false;
  }
  function resetInvite() {
    if (!invited && rest.hidden) return;
    invited = null;
    rest.hidden = true;
  }

  // the suggestion list (a combobox: arrow keys move, Enter picks, Escape closes)
  let matches = [], active = -1, seq = 0, timer = 0;
  const cache = new Map();
  const qKey = (q) => q.trim().toLowerCase().replace(/\s+/g, ' ');
  function render() {
    list.innerHTML = matches.map((g, i) =>
      `<li role="option" id="nm-${i}" aria-selected="${i === active}">${esc(g.name)}</li>`).join('');
    const open = matches.length > 0;
    list.hidden = !open;
    nameBox.setAttribute('aria-expanded', String(open));
    if (active >= 0) nameBox.setAttribute('aria-activedescendant', `nm-${active}`);
    else nameBox.removeAttribute('aria-activedescendant');
  }
  function closeList() { matches = []; active = -1; render(); }
  function choose(g) {
    nameBox.value = g.name;
    closeList();
    nameErr.hidden = true;
    nameHint.textContent = 'Not you? Type your name again to search.';
    showInvite(g);
    $('#found-note').focus();
  }
  const notFound = () => 'We can’t find that name on our guest list. Try your first or last name on its own' +
    (W.contact ? `, or ${W.contact.charAt(0).toLowerCase() + W.contact.slice(1)}` : ', or get in touch with us') + '.';
  async function search(q) {
    const key = qKey(q);
    const mine = ++seq;
    let found = cache.get(key);
    if (!found) {
      if (!W.rsvp.endpoint) found = [{ name: q.trim(), allow: 'Family', maxGuests: 10 }]; // preview mode: every option
      else {
        nameHint.textContent = 'Searching the guest list…';
        try {
          const res = await fetch(W.rsvp.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'search', q }) });
          const out = await res.json();
          if (!out.ok || !Array.isArray(out.matches)) throw new Error(out.error || 'failed');
          found = out.matches;
          cache.set(key, found);
        } catch (err) {
          if (mine !== seq) return;
          closeList();
          nameHint.textContent = 'Sorry, we couldn’t search the guest list. Please check your connection and keep typing to try again.';
          return;
        }
      }
    }
    if (mine !== seq || qKey(nameBox.value) !== key) return; // the guest kept typing: a newer search will answer
    matches = found; active = found.length === 1 ? 0 : -1;
    render();
    nameHint.textContent = found.length ? (found.length === 1 ? '1 match: tap your name to continue.' : `${found.length} matches: tap your name to continue.`) : notFound();
  }
  nameBox.addEventListener('input', () => {
    resetInvite(); // a different name needs a fresh match
    nameErr.hidden = true;
    clearTimeout(timer);
    const q = nameBox.value;
    if (q.replace(/[^\p{L}\p{N}]/gu, '').length < 2) { seq++; closeList(); nameHint.textContent = HINT; return; }
    timer = setTimeout(() => search(q), cache.has(qKey(q)) ? 0 : 280);
  });
  nameBox.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!matches.length) return;
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
      render();
    } else if (e.key === 'Enter') {
      e.preventDefault(); // Enter here never submits the form
      if (matches.length) choose(matches[Math.max(active, 0)]);
    } else if (e.key === 'Escape' && matches.length) {
      e.preventDefault();
      closeList();
    }
  });
  // pointerdown, not click: picks the name before the box loses focus and the list closes
  list.addEventListener('pointerdown', (e) => {
    const li = e.target.closest('li');
    if (!li) return;
    e.preventDefault();
    choose(matches[Number(li.id.slice(3))]);
  });
  nameBox.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== nameBox) closeList(); }, 150));
  nameBox.addEventListener('focus', () => { if (!invited && nameBox.value.trim().length >= 2) nameBox.dispatchEvent(new Event('input')); });
  function findInvite() { // submitting before choosing a name
    nameErr.textContent = nameBox.value.trim().length < 2 ? 'Please type your name and choose it from the list.' : 'Please choose your name from the list.';
    nameErr.hidden = false;
    nameBox.focus();
  }

  function setError(id, show, input) {
    $('#e-' + id).hidden = !show;
    if (input) input.setAttribute('aria-invalid', String(show));
    return show;
  }
  function validate() {
    let first = null;
    const flag = (bad, id, focusEl) => { if (setError(id, bad, focusEl && focusEl.matches('input[type=text],input[type=email]') ? focusEl : null) && !first) first = focusEl; };
    flag(val('name').length < 2, 'name', form.elements.name);
    flag(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val('email')), 'email', form.elements.email);
    const allNo = declinedAll(); // a guest who can't come doesn't need to say who they'd bring
    flag(!allNo && invited.allow !== 'Alone' && !val('party'), 'party', $('input[name="party"]', form));
    flag(!allNo && val('party') === 'Plus-one' && val('plusOneName').length < 2, 'plusOneName', form.elements.plusOneName);
    flag(!allNo && val('party') === 'Family' && !familyNames().some((n) => n.length > 1), 'family', familyInputs()[0]);
    W.days.forEach((d) => flag(!val(d.id), d.id, $(`input[name="${d.id}"]`, form)));
    if (first) first.focus();
    return !first;
  }

  function showDone(data, saved) {
    $('#done-name').textContent = data.name.split(/\s+/)[0];
    const coming = W.days.some((d) => data[d.id] === 'Yes');
    $('#done-lede').textContent = coming ? 'We can’t wait to celebrate with you. Here’s what we have for you:' : 'We’ll miss you. Here’s what we have for you:';
    const rows = W.days.map((d) => [d.rsvpLabel, data[d.id]]);
    if (coming) rows.push(data.guests.length ? [data.party, data.guests.join(', ')] : ['Coming with you', 'Just me']);
    $('#done-summary').innerHTML = rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    $('#done-note').textContent = saved
      ? 'Need to change something? Send the form again with the same email and your newest answer will count.'
      : 'Preview mode: the Google Sheet isn’t connected yet, so this response was not saved.';
    form.hidden = true;
    done.hidden = false;
    done.focus();
    done.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formError = $('#e-form');
    formError.hidden = true;
    if (!invited) return findInvite(); // Enter in the name box looks the name up first
    if (!validate()) return;
    const party = declinedAll() || invited.allow === 'Alone' ? 'Just me' : val('party');
    const data = { name: val('name'), email: val('email').toLowerCase(), website: val('website') };
    ALL_DAYS.forEach((d) => { data[d.id] = invite.days.includes(d.id) ? val(d.id) : 'Not invited'; });
    data.day3 = 'Not invited'; // Park Day was cancelled; the sheet keeps its column
    data.invite = invite.code;
    data.party = party;
    data.guests = party === 'Plus-one' ? [val('plusOneName')] : party === 'Family' ? familyNames() : [];

    if (!W.rsvp.endpoint) return showDone(data, false);

    const btn = $('#rsvp-submit');
    btn.disabled = true;
    btn.textContent = 'Sending…';
    try {
      // text/plain keeps this a "simple" request, which Google Apps Script accepts from any page.
      const res = await fetch(W.rsvp.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) });
      const out = await res.json();
      if (!out.ok) throw new Error(out.error || 'failed');
      showDone(data, true);
    } catch (err) {
      const why = String(err.message);
      formError.textContent = why === 'closed' ? 'RSVPs are closed. Please contact us directly.'
        : why === 'not_found' || why === 'not_allowed' ? 'Your invitation details have changed. Please reload the page and try again.'
        : 'Sorry, we couldn’t send your RSVP. Please check your connection and try again.';
      formError.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Send RSVP';
    }
  });

  $('#rsvp-again').addEventListener('click', () => {
    done.hidden = true;
    form.hidden = false;
    form.elements.name.focus();
  });
})();
