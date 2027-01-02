// RealDays, static site behaviour. Set your address here (used by the contact form and call link).
var CONTACT_EMAIL = 'rowena@getrealdays.com';

// Formspree form endpoint, e.g. 'https://formspree.io/f/abcdwxyz'. Empty means the form falls back to a mail draft.
var FORM_ENDPOINT = '';

// Microsoft Clarity session recordings and heatmaps (Ro, 16 Nov 2026, project zecr8yet32).
// Masking is set to Strict in the Clarity dashboard, so typed text is never recorded.
// Live site only: not on local previews, Cloudflare previews, team visits (?team=1,
// remembered for the session) or the internal design system and demo pages.
// Disclosed on /privacy/ ("Recordings of how the site is used").
(function () {
  if (location.hostname !== 'getrealdays.com') return;
  if (/^\/(design-system|demo|sitev2|preview-local)\//.test(location.pathname)) return;
  var q = new URLSearchParams(location.search), team = q.get('team') === '1';
  try { if (team) sessionStorage.setItem('th_team', '1'); team = team || sessionStorage.getItem('th_team') === '1'; } catch (e) {}
  if (team) return;
  (function (c, l, a, r, i, t, y) {
    c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
    t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
    y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
  })(window, document, 'clarity', 'script', 'zecr8yet32');
  var page = location.pathname === '/' ? 'home' : location.pathname.split('/')[1] || 'other';
  window.clarity('set', 'page_area', page);
})();

// Google Analytics 4 (Ro, 16 Nov 2026, stream G-DDPRJVFBYG). Live site only, as above;
// team visits are still sent but marked traffic_type=internal so GA4 can filter them.
// Events: booking_click (Book / Check dates / Book now: the A/B test win metric) and
// experience_click (an experience card), and filter_category (a What category turned on in
// the homepage filters, Ro, 1 Dec 2026; sent from the browse block below, read by the dashboard
// as demand by category). When the edge Worker runs an A/B test it puts
// window.RD_EXP = { <test id>: 'a' | 'b' } and <html data-rd-<id>> on the page; each
// test's arm goes on every event and as a user property, and experience_impression is
// sent on pages where the test is shown. Disclosed on /privacy/ ("Google Analytics").
(function () {
  var GA_ID = 'G-DDPRJVFBYG';
  if (location.hostname !== 'getrealdays.com') return;
  if (/^\/(design-system|demo|sitev2|preview-local)\//.test(location.pathname)) return;
  var q = new URLSearchParams(location.search), team = q.get('team') === '1', qa = false;
  try { if (team) sessionStorage.setItem('th_team', '1'); team = team || sessionStorage.getItem('th_team') === '1'; } catch (e) {}
  var exp = window.RD_EXP || {}, props = {}, id;
  for (id in exp) { props['rd_' + id] = exp[id]; if (q.get('rd_' + id)) qa = true; }
  var s = document.createElement('script');
  s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;
  gtag('js', new Date());
  var cfg = { user_properties: props };
  if (team || qa) cfg.traffic_type = 'internal';
  gtag('config', GA_ID, cfg);
  for (id in exp) {
    if (document.documentElement.hasAttribute('data-rd-' + id)) gtag('event', 'experience_impression', { exp_variant_string: 'RD-' + id + '-' + exp[id] });
  }
  var BOOK = '#bookingCta,#stickyCta,.pop-book,[data-book-cta]';
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    var a = t.closest(BOOK), c = a ? null : t.closest('a.card');
    if (!a && !c) return;
    var p = { link_url: (a || c).href || '', page_path: location.pathname };
    for (var k in exp) p['rd_' + k] = exp[k];
    if (a) { p.cta = a.id || (a.className || '').split(' ')[0] || 'link'; gtag('event', 'booking_click', p); }
    else { p.experience = c.getAttribute('data-title') || ''; gtag('event', 'experience_click', p); }
  }, true);
})();

// Site-wide currency toggle. All experience prices are sourced in IDR; this converts
// them to AUD using a live rate (frankfurter.app, free, no key) cached in localStorage,
// with a fixed fallback rate if the fetch fails or hasn't run yet. The chosen currency
// and any element marked data-price-idr are kept in sync across every page via
// localStorage, since this is a static multi-page site with no shared app state.
// Prices set in AUD (the business demos) use data-price-aud and convert the same way.
window.ThCurrency = (function () {
  var CURRENCY_KEY = 'th_currency';
  var RATE_KEYS = { AUD: 'th_idr_aud_rate', USD: 'th_idr_usd_rate' };
  var RATE_TS_KEY = 'th_idr_rate_ts';
  // Fallback rates, used only until the live fetch below succeeds or if it
  // fails. AUD matches the rate already shipped; USD was pulled from the
  // same source (frankfurter.app) on 2026-10-18 (1 IDR = 0.000055 USD) and
  // shown to Ro rather than invented, per her brief.
  var FALLBACK_RATES = { AUD: 0.0001, USD: 0.000055 };
  var DEFAULT_CURRENCY = 'AUD';
  var RATE_MAX_AGE = 1000 * 60 * 60 * 6; // refetch at most every 6 hours

  // Australian dollars only (Ro, 15 Nov 2026): the currency menu is gone, so an old
  // USD or IDR choice saved in the browser is ignored.
  function getCurrency() { return DEFAULT_CURRENCY; }
  function setCurrency(c) {
    try { localStorage.setItem(CURRENCY_KEY, c); } catch (e) { /* ignore */ }
    render();
  }
  function getCachedRates() {
    try {
      var ts = Number(localStorage.getItem(RATE_TS_KEY) || 0);
      if (Date.now() - ts >= RATE_MAX_AGE) return null;
      var aud = Number(localStorage.getItem(RATE_KEYS.AUD));
      var usd = Number(localStorage.getItem(RATE_KEYS.USD));
      if (aud && usd) return { AUD: aud, USD: usd };
    } catch (e) { /* ignore */ }
    return null;
  }
  function cacheRates(rates) {
    try {
      localStorage.setItem(RATE_KEYS.AUD, String(rates.AUD));
      localStorage.setItem(RATE_KEYS.USD, String(rates.USD));
      localStorage.setItem(RATE_TS_KEY, String(Date.now()));
    } catch (e) { /* ignore */ }
  }

  var rates = getCachedRates() || FALLBACK_RATES;

  function fetchRate() {
    fetch('https://api.frankfurter.app/latest?from=IDR&to=AUD,USD')
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r); })
      .then(function (data) {
        var live = data && data.rates;
        if (live && live.AUD && live.USD) {
          rates = { AUD: live.AUD, USD: live.USD };
          cacheRates(rates);
          render();
        }
      })
      .catch(function () { /* keep the fallback rates */ });
  }

  function formatIDR(amount) {
    return 'IDR ' + Math.round(amount).toLocaleString('en-US');
  }
  function formatConverted(amount, code) {
    var n = amount >= 100 ? Math.round(amount) : Math.round(amount * 100) / 100;
    return '$' + n.toLocaleString('en-US') + ' ' + code;
  }

  function format(idrAmount, opts) {
    opts = opts || {};
    var currency = getCurrency();
    var text = currency === 'IDR' ? formatIDR(idrAmount) : formatConverted(idrAmount * rates[currency], currency);
    return (opts.prefix ? opts.prefix + ' ' : '') + text + (opts.suffix || '');
  }
  function formatAUD(audAmount, opts) {
    opts = opts || {};
    var currency = getCurrency();
    var text = currency === 'AUD' ? formatConverted(audAmount, 'AUD')
      : currency === 'IDR' ? formatIDR(audAmount / rates.AUD)
      : formatConverted(audAmount * rates[currency] / rates.AUD, currency);
    return (opts.prefix ? opts.prefix + ' ' : '') + text + (opts.suffix || '');
  }

  function render() {
    var currency = getCurrency();
    document.querySelectorAll('[data-price-idr]').forEach(function (el) {
      var idr = Number(el.getAttribute('data-price-idr'));
      if (!idr) return;
      el.textContent = format(idr, {
        prefix: el.getAttribute('data-price-prefix') || '',
        suffix: el.getAttribute('data-price-suffix') || ''
      });
    });
    document.querySelectorAll('[data-price-aud]').forEach(function (el) {
      var aud = Number(el.getAttribute('data-price-aud'));
      if (!aud) return;
      el.textContent = formatAUD(aud, {
        prefix: el.getAttribute('data-price-prefix') || '',
        suffix: el.getAttribute('data-price-suffix') || ''
      });
    });
    document.querySelectorAll('.currency-select').forEach(function (sel) {
      sel.value = currency;
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.currency-select').forEach(function (sel) {
      sel.addEventListener('change', function () { setCurrency(sel.value); });
    });
    render();
    fetchRate();
  });

  return { format: format, formatAUD: formatAUD, getCurrency: getCurrency, setCurrency: setCurrency, render: render };
})();


// Explore map (Leaflet, vendored in assets/leaflet/), in the homepage's "View on map"
// panel (mapPanel, below). One pin per business location; each pin shows that business's activities one
// at a time, read from the homepage cards (#browseGrid), so a new card shows up on the
// map without touching this list. The map follows the browse filters (only pins with a
// matching card, and only the matching cards in each pin). It is built the first time
// the panel opens, so Leaflet measures a visible box. Pins sit on the business's
// address, or the suburb when the address is private or not confirmed.
var exploreMap = (function () {
  var mapEl = document.getElementById('exploreMap');
  if (!mapEl || typeof L === 'undefined') return null;

  // business: the cards' data-business. emoji: shown in the pin, for the activity.
  // only: card ?x= keys, when one business has activities in two places.
  var pins = [
    { business: 'Indigo Woodworks', emoji: '🪵', place: 'Indigo Valley', region: 'mornington', lat: -36.0860, lng: 146.8480 },
    { business: 'Adventure Flight Co', emoji: '✈️', place: 'Moorabbin Airport', region: 'mornington', lat: -37.9758, lng: 145.1022 },
    { business: 'Dash Finishing School', emoji: '🍫', place: 'Malvern', region: 'mornington', lat: -37.8570, lng: 145.0340 },
    { business: 'Elizabeth Peddey School of Cookery', emoji: '🍋', place: 'Elwood', region: 'mornington', lat: -37.8830, lng: 144.9880 },
    { business: 'Suigeneris Atelier', emoji: '🧵', place: 'Mulgrave', region: 'mornington', lat: -37.9280, lng: 145.1740 }, // Mulgrave's centre: the studio address is private
    { business: 'Peachy Keen Ceramics', emoji: '🏺', place: 'Mount Eliza', region: 'mornington', lat: -38.1890, lng: 145.0920 },
    { business: 'Aysha Hansen', emoji: '🧴', place: 'Newtown, Geelong', region: 'mornington', lat: -38.1560, lng: 144.3370 },
    { business: 'StudioMade by Darren McGinn', emoji: '🏺', place: 'Newtown, Geelong', region: 'mornington', lat: -38.1505, lng: 144.3295 } // Newtown, near Holyrood Ave: suburb level until confirmed
  ];

  // Activities per pin, from the cards in the results grid (each card is there once).
  var cards = [].slice.call(document.querySelectorAll('#browseGrid .card[data-business]'));
  var match = function () { return true; }, region = '';
  function activities(pin) {
    return cards.filter(function (c) {
      if (c.getAttribute('data-business') !== pin.business) return false;
      if (pin.only) {
        var x = (c.getAttribute('href') || '').match(/[?&]x=([a-z0-9-]+)/);
        if (!x || pin.only.indexOf(x[1]) < 0) return false;
      }
      return match(c);
    });
  }

  function pinIcon(active, emoji) {
    return L.divIcon({
      className: 'th-pin' + (active ? ' is-active' : ''),
      html: '<span class="th-pin__in"><svg viewBox="0 0 28 36" width="34" height="44" aria-hidden="true"><path d="M14 35s12-12.3 12-21A12 12 0 0 0 2 14c0 8.7 12 21 12 21z" fill="currentColor"/><circle cx="14" cy="14" r="9" fill="#f3f2ee"/></svg>' +
        (emoji ? '<span class="th-pin__emoji" aria-hidden="true">' + emoji + '</span>' : '') + '</span>',
      iconSize: [34, 44],
      iconAnchor: [17, 43],
      popupAnchor: [0, -37]
    });
  }

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

  // One activity at a time: photo, title and place as one link, then the price and a
  // "Book now" button to the same page, with arrows and "1 / 2" when the business has more. Built when opened, so prices filled in by the
  // currency switcher are current. Used for the desktop popup and the phone sheet.
  function slides(pin) {
    var list = activities(pin), i = 0;
    var box = el('div', 'pop'), card = el('a', 'pop-card');
    var media = el('div', 'pop-media'), body = el('div', 'pop-body');
    var title = el('p', 'pop-title'), meta = el('p', 'pop-meta', pin.place), price = el('p', 'card__price pop-amount');
    var foot = el('div', 'pop-foot'), book = el('a', 'btn--primary pop-book', 'Book now');
    card.appendChild(media); card.appendChild(body);
    body.appendChild(title); body.appendChild(meta);
    foot.appendChild(price); foot.appendChild(book);
    box.appendChild(card); box.appendChild(foot);

    var count;
    function go(n) {
      i = (n + list.length) % list.length;
      var c = list[i], src = c.querySelector('.card__media picture') || c.querySelector('.card__media img');
      card.href = book.href = c.getAttribute('href');
      book.setAttribute('aria-label', 'Book now, ' + (c.getAttribute('data-title') || ''));
      card.setAttribute('aria-label', (c.getAttribute('data-title') || '') + ', ' + pin.business + ', ' + pin.place);
      title.textContent = c.getAttribute('data-title') || '';
      var p = c.querySelector('.card__price');
      price.textContent = p ? p.textContent.trim() : '';
      media.textContent = '';
      if (src) {
        var img = src.cloneNode(true), tag = img.tagName === 'IMG' ? img : img.querySelector('img');
        if (tag) { tag.removeAttribute('loading'); tag.removeAttribute('style'); }
        if (img.tagName !== 'IMG') img.removeAttribute('style');
        media.appendChild(img);
      }
      if (count) count.textContent = (i + 1) + ' / ' + list.length;
    }
    if (list.length > 1) {
      var nav = el('div', 'pop-nav');
      var prev = el('button', 'pop-arrow', '\u2039'), next = el('button', 'pop-arrow', '\u203A');
      prev.type = next.type = 'button';
      prev.setAttribute('aria-label', 'Previous experience');
      next.setAttribute('aria-label', 'Next experience');
      count = el('span', 'pop-count');
      count.setAttribute('aria-live', 'polite');
      prev.addEventListener('click', function () { go(i - 1); });
      next.addEventListener('click', function () { go(i + 1); });
      nav.appendChild(prev); nav.appendChild(count); nav.appendChild(next);
      box.appendChild(nav);
    }
    go(0);
    return box;
  }

  var map = null, markers = [], active = null, pop, sheet, sheetBody, sheetClose;
  var useSheet = window.matchMedia('(max-width:820px)');

  function setActive(m) {
    if (active && active !== m) { active.setIcon(pinIcon(false, active.options.emoji)); active.setZIndexOffset(0); }
    active = m;
    if (m) { m.setIcon(pinIcon(true, m.options.emoji)); m.setZIndexOffset(1000); }
  }
  function closeSheet() {
    if (!sheet || sheet.hidden) return;
    sheet.hidden = true;
    setActive(null);
  }
  function openSheet(m, p) {
    setActive(m);
    sheetBody.textContent = '';
    sheetBody.appendChild(slides(p));
    sheet.setAttribute('aria-label', p.business);
    sheet.hidden = false;
    // The map sits in the fixed map panel: keep the pin in the part above the sheet.
    var rect = mapEl.getBoundingClientRect(), pt = map.latLngToContainerPoint(m.getLatLng());
    var to = Math.min(rect.height, sheet.getBoundingClientRect().top - rect.top);
    map.panBy([pt.x - rect.width / 2, pt.y - to / 2]);
    sheetClose.focus({ preventScroll: true });
  }
  function close() { if (map) map.closePopup(); closeSheet(); }

  function build() {
    // The map has its own panel now, so dragging and wheel zoom are on everywhere.
    map = L.map(mapEl, { scrollWheelZoom: true, zoomControl: false, zoomSnap: 0.25, wheelPxPerZoomLevel: 90 });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    // One host (OpenStreetMap's advice since its servers moved to HTTP/2): one connection,
    // made early by the preconnect in the page head, instead of three.
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    // Phones and tablets: a sheet along the bottom of the screen instead of a popup, so
    // the other pins stay in view.
    sheet = el('div', 'map-sheet'); sheetBody = el('div'); sheetClose = el('button', 'map-sheet__close');
    sheet.setAttribute('role', 'dialog');
    sheet.hidden = true;
    sheetClose.type = 'button';
    sheetClose.setAttribute('aria-label', 'Close');
    sheetClose.appendChild(el('span', '', '\u00D7'));
    sheet.appendChild(sheetBody); sheet.appendChild(sheetClose);
    document.body.appendChild(sheet);
    sheetClose.addEventListener('click', closeSheet);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
    map.on('click', closeSheet);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { if (!es[0].isIntersecting) closeSheet(); }).observe(mapEl);
    }

    // Desktop: one popup, about 300px wide, opened on the clicked pin.
    pop = L.popup({ className: 'th-pop', closeButton: true, minWidth: 300, maxWidth: 300, offset: [0, -23], autoPanPadding: [20, 20] });
    map.on('popupclose', function (e) { if (e.popup === pop) setActive(null); });

    markers = pins.map(function (p) {
      var m = L.marker([p.lat, p.lng], { icon: pinIcon(false, p.emoji), emoji: p.emoji, title: p.business + ', ' + p.place, keyboard: true });
      m.on('click', function () {
        if (useSheet.matches) { map.closePopup(); openSheet(m, p); return; }
        closeSheet();
        pop.setLatLng(m.getLatLng()).setContent(slides(p));
        map.openPopup(pop);
        setActive(m);
      });
      return { pin: p, marker: m };
    });

    window.addEventListener('resize', function () { map.invalidateSize(); });
  }

  // Only pins with a matching card, fitted to them; Victoria when none match. (Bali came
  // off the site, Ro, 14 Nov 2026.)
  function draw() {
    if (!map || !mapEl.offsetWidth) return;
    close();
    var shown = [];
    markers.forEach(function (o) {
      var on = activities(o.pin).length > 0;
      if (on) { o.marker.addTo(map); shown.push(o.pin); } else o.marker.remove();
    });
    var r = region || 'mornington';
    var points = shown.filter(function (p) { return p.region === r; }).map(function (p) { return [p.lat, p.lng]; });
    if (points.length === 1) map.setView(points[0], 10);
    else if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [30, 30], maxZoom: 10 });
    else map.setView([-37.8, 145.0], 8);
  }

  return {
    // Called by the browse filters: which cards match, and the chosen location.
    filter: function (fn, r) { match = fn; region = r || ''; draw(); },
    // Called when the map panel opens, and again once it has slid in or changed size.
    open: function () {
      if (!map) build();
      map.invalidateSize();
      draw();
    },
    resize: function () { if (map) { map.invalidateSize(); draw(); } },
    close: close
  };
})();

// Mobile menu (640px and under): the same full-screen panel on every page, built here
// so generated pages get it too. Two links since the one-pager (Ro, 4 Dec 2026): Get
// last-minute spots and List a last-minute spot. It goes inside #siteNav, which the hamburger opens as the
// overlay; the desktop links in #siteNav are hidden while it's open (styles.css).
// Runs before the currency code binds its pickers on DOMContentLoaded.
(function () {
  var nav = document.getElementById('siteNav');
  if (!nav || nav.querySelector('.menu-panel')) return;
  var groups = [
    [null, [['Get last-minute spots', '/#join'], ['List a last-minute spot', '/#list']]]
  ];
  var here = location.pathname.replace(/index\.html$/, '');
  var panel = document.createElement('div');
  panel.className = 'menu-panel';
  groups.forEach(function (g, n) {
    var box = document.createElement('div'), label = document.createElement('p'), ul = document.createElement('ul');
    box.className = 'menu-group';
    label.className = 'menu-group__label';
    label.id = 'menuGroup' + n;
    label.textContent = g[0] || '';
    if (g[0]) ul.setAttribute('aria-labelledby', label.id); else ul.setAttribute('aria-label', 'Menu');
    g[1].forEach(function (l) {
      var li = document.createElement('li'), a = document.createElement('a');
      a.href = l[1];
      a.textContent = l[0];
      if (l[1].indexOf('#') < 0 && l[1] === here) a.setAttribute('aria-current', 'page');
      li.appendChild(a);
      ul.appendChild(li);
    });
    if (g[0]) box.appendChild(label);
    box.appendChild(ul);
    panel.appendChild(box);
  });
  nav.appendChild(panel);
})();

// Sort by, for the homepage results: one list, so the options are easy to change (a
// proposal for Ro to confirm). No "Soonest available": no experience has dates yet.
var SORT_OPTIONS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'price-asc', label: '$ (low to high)' },
  { value: 'price-desc', label: '$ (high to low)' }
];
(function () {
  var select = document.getElementById('sortSelect');
  if (!select) return;
  select.textContent = '';
  SORT_OPTIONS.forEach(function (o) { select.add(new Option(o.label, o.value)); });
})();

// One dropdown open at a time across the page: each one announces itself on opening with
// "rd:dropdown-open" and closes when another does. "rd:dropdowns-close" closes them all
// (the map opening, the filter nav un-sticking).
function closeDropdowns() { document.dispatchEvent(new CustomEvent('rd:dropdowns-close')); }

// Site-styled dropdowns: the Experiences filters (Where, How long, Sort by), the hero
// search and the header's currency picker. The real
// <select> stays in the page, hidden, and still fires "change", so the filters and the
// URL work as before; a button and a listbox in the site's style sit on top. Setting
// select.value from code updates the button too. Phones (coarse pointers) keep the
// built-in picker, which is easier to use there.
(function () {
  if (!window.matchMedia || !window.matchMedia('(pointer:fine)').matches) return;
  var selects = [].slice.call(document.querySelectorAll('#browse select.location-select, #sortSelect, #top select.location-select, .site-header select.currency-select'));
  var desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');

  selects.forEach(function (select, n) {
    var wrap = document.createElement('div'), btn = document.createElement('button'), list = document.createElement('ul');
    var label = document.querySelector('label[for="' + select.id + '"]');
    var id = select.id + 'Menu', active = -1;
    wrap.className = 'th-select';
    btn.type = 'button';
    btn.id = select.id + 'Button';
    btn.className = select.className + ' th-select__button';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', id);
    list.className = 'th-select__list';
    list.id = id;
    list.setAttribute('role', 'listbox');
    list.tabIndex = -1;
    list.hidden = true;
    if (label) {
      if (!label.id) label.id = select.id + 'Label';
      label.htmlFor = btn.id;
      btn.setAttribute('aria-labelledby', label.id + ' ' + btn.id);
      list.setAttribute('aria-labelledby', label.id);
    }
    var opts = [].map.call(select.options, function (o, i) {
      var li = document.createElement('li');
      li.id = id + '-' + i;
      li.setAttribute('role', 'option');
      li.textContent = o.textContent;
      li.addEventListener('mousedown', function (e) { e.preventDefault(); });
      li.addEventListener('click', function () { choose(i); });
      li.addEventListener('mousemove', function () { highlight(i); });
      list.appendChild(li);
      return li;
    });
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    wrap.appendChild(btn);
    wrap.appendChild(list);
    select.classList.add('th-select__native');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');

    function sync() {
      var i = select.selectedIndex;
      btn.textContent = select.options[i] ? select.options[i].textContent : '';
      opts.forEach(function (li, k) { li.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
    }
    // Keep the button in step when the filters set the value from code.
    Object.defineProperty(select, 'value', {
      get: function () { return desc.get.call(select); },
      set: function (v) { desc.set.call(select, v); sync(); }
    });
    select.addEventListener('change', sync);

    // Scrolls only the list, never the page.
    function highlight(i) {
      active = i;
      opts.forEach(function (li, k) { li.classList.toggle('is-active', k === i); });
      if (i < 0) return;
      var li = opts[i];
      list.setAttribute('aria-activedescendant', li.id);
      if (li.offsetTop < list.scrollTop) list.scrollTop = li.offsetTop;
      else if (li.offsetTop + li.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = li.offsetTop + li.offsetHeight - list.clientHeight;
    }
    // Opens under the button, or above it if it would cross the bottom of the hero (or
    // of the screen elsewhere).
    function open() {
      document.dispatchEvent(new CustomEvent('rd:dropdown-open', { detail: list }));
      list.classList.remove('is-up');
      list.hidden = false;
      var hero = wrap.closest('#top'), r = list.getBoundingClientRect();
      var limit = hero ? hero.getBoundingClientRect().bottom : window.innerHeight;
      if (r.bottom > limit && btn.getBoundingClientRect().top - r.height - 6 > 0) list.classList.add('is-up');
      btn.setAttribute('aria-expanded', 'true');
      highlight(select.selectedIndex);
      list.focus({ preventScroll: true });
    }
    function close(refocus) {
      if (list.hidden) return;
      list.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (refocus) btn.focus({ preventScroll: true });
    }
    document.addEventListener('rd:dropdown-open', function (e) { if (e.detail !== list) close(false); });
    document.addEventListener('rd:dropdowns-close', function () { close(false); });
    function choose(i) {
      var changed = i !== select.selectedIndex;
      desc.set.call(select, select.options[i].value);
      sync();
      close(true);
      if (changed) select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    btn.addEventListener('click', function () { if (list.hidden) open(); else close(true); });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); }
    });
    var typed = '', typedAt = 0;
    list.addEventListener('keydown', function (e) {
      var last = opts.length - 1;
      if (e.key === 'ArrowDown') { e.preventDefault(); highlight(Math.min(last, active + 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); highlight(Math.max(0, active - 1)); }
      else if (e.key === 'Home') { e.preventDefault(); highlight(0); }
      else if (e.key === 'End') { e.preventDefault(); highlight(last); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (active >= 0) choose(active); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (e.key === 'Tab') { close(false); }
      else if (e.key.length === 1) {
        typed = (Date.now() - typedAt > 600 ? '' : typed) + e.key.toLowerCase(); typedAt = Date.now();
        for (var k = 0; k < opts.length; k++) if (opts[k].textContent.toLowerCase().indexOf(typed) === 0) { highlight(k); break; }
      }
    });
    list.addEventListener('blur', function () { setTimeout(function () { if (!wrap.contains(document.activeElement)) close(false); }, 0); });
    document.addEventListener('mousedown', function (e) { if (!wrap.contains(e.target)) close(false); });
    sync();
  });
})();

// Touch screens keep the built-in picker for the Experiences filters, but a select needs
// 16px text or iOS zooms in when it opens. So the select, at 16px, is laid invisibly over
// a copy of its value set at the pills' size; tapping still opens the native picker.
(function () {
  if (!window.matchMedia || window.matchMedia('(pointer:fine)').matches) return;
  var desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  [].forEach.call(document.querySelectorAll('#browse select.location-select, #sortSelect'), function (select) {
    var wrap = document.createElement('span'), value = document.createElement('span');
    wrap.className = 'th-native';
    value.className = select.className + ' th-native__value';
    value.setAttribute('aria-hidden', 'true');
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(value);
    wrap.appendChild(select);
    select.classList.add('th-native__select');
    function sync() { var o = select.options[select.selectedIndex]; value.textContent = o ? o.textContent : ''; }
    // Keep the copy in step when the filters set the value from code.
    Object.defineProperty(select, 'value', {
      get: function () { return desc.get.call(select); },
      set: function (v) { desc.set.call(select, v); sync(); }
    });
    select.addEventListener('change', sync);
    sync();
  });
})();

// "View on map" panel (#mapPanel) around the explore map. From 1024px it docks on the
// right half, from under the header to the bottom of the screen, and the filter nav and
// list reflow into the left half (a region, no focus trap);
// from 768px it slides over the list with a scrim; on phones it's a full-screen sheet
// with the page locked behind it (both modal, focus kept inside). Slides in over 250ms,
// or just appears with reduced motion. Esc, the close button and the scrim close it.
// The browse code drives show/hide (and the map=1 address); it sets onRequestClose.
var mapPanel = (function () {
  var panel = document.getElementById('mapPanel'), toggle = document.getElementById('mapToggle');
  if (!panel || !toggle) return null;
  var closeBtn = document.getElementById('mapClose'), scrim = document.getElementById('mapScrim');
  var docked = window.matchMedia('(min-width:1024px)');
  var mobile = window.matchMedia('(max-width:767px)');
  var open = false, timer, api;

  function durMs() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur')) || 0; }
  function headerH() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0; }
  // Scrolls the full filters up behind the header, so the compact bar sticks and the
  // list starts just under it. Never scrolls back up.
  function alignResults() {
    var slot = document.getElementById('filterSlot'), nav = document.getElementById('filterNav');
    if (!slot || !nav) return;
    var over = slot.getBoundingClientRect().bottom - (headerH() + (+nav.getAttribute('data-stuck-h') || 56));
    if (over > 0) window.scrollBy({ top: over + 1, behavior: 'instant' });
  }
  function setMode() {
    var modal = !docked.matches;
    panel.setAttribute('role', modal ? 'dialog' : 'region');
    if (modal) panel.setAttribute('aria-modal', 'true'); else panel.removeAttribute('aria-modal');
    if (scrim) scrim.hidden = !(open && modal && !mobile.matches);
    document.body.classList.toggle('map-docked', open && docked.matches);
    document.documentElement.classList.toggle('is-map-locked', open && mobile.matches);
  }
  function refit() { if (exploreMap) exploreMap.resize(); }

  function show(focus) {
    if (open) return;
    open = true;
    clearTimeout(timer);
    closeDropdowns();
    panel.classList.remove('is-warming');
    panel.hidden = false;
    setMode();
    // Beside or over the list: once the list has reflowed (next frames), bring it up
    // under the compact filter bar.
    if (!mobile.matches) requestAnimationFrame(function () { requestAnimationFrame(alignResults); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { panel.classList.add('is-open'); }); });
    toggle.setAttribute('aria-expanded', 'true');
    if (exploreMap) exploreMap.open();
    timer = setTimeout(refit, durMs() + 30);
    if (focus && closeBtn) closeBtn.focus({ preventScroll: true });
  }
  function hide(focus) {
    if (!open) return;
    open = false;
    panel.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    setMode();
    if (exploreMap) exploreMap.close();
    clearTimeout(timer);
    timer = setTimeout(function () { if (!open) panel.hidden = true; }, durMs() + 30);
    if (focus) toggle.focus({ preventScroll: true });
  }
  function requestClose() { if (api.onRequestClose) api.onRequestClose(); else hide(true); }

  // Head start: when someone points at, focuses or touches "View on map", the panel is
  // laid out off screen (unseen, out of the accessibility tree) and the map built there,
  // so the tiles are already downloading by the time the click lands.
  function warm() {
    if (open || !exploreMap || !panel.hidden) return;
    clearTimeout(timer);
    panel.classList.add('is-warming');
    panel.hidden = false;
    exploreMap.open();
    timer = setTimeout(function () { if (!open) { panel.hidden = true; panel.classList.remove('is-warming'); } }, 10000);
  }
  ['pointerenter', 'focus', 'touchstart'].forEach(function (type) { toggle.addEventListener(type, warm, { passive: true }); });

  if (closeBtn) closeBtn.addEventListener('click', requestClose);
  if (scrim) scrim.addEventListener('click', requestClose);
  // Docked (1024px and up): a click anywhere outside the panel closes it, except in the
  // filter nav, where changing filters updates the map. The modal sizes use the scrim.
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!open || !docked.matches || !t.isConnected || panel.contains(t) || toggle.contains(t) || t.closest('#filterNav')) return;
    requestClose();
  });
  document.addEventListener('keydown', function (e) {
    if (!open) return;
    // A pin's sheet closes first (its own Esc handler).
    if (e.key === 'Escape' && !document.querySelector('.map-sheet:not([hidden])')) { requestClose(); return; }
    // Modal modes keep Tab inside the panel.
    if (e.key !== 'Tab' || docked.matches) return;
    var f = [].filter.call(panel.querySelectorAll('a[href],button,input,select,[tabindex]:not([tabindex="-1"])'), function (el) { return el.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  });
  function onChange() { if (!open) return; setMode(); refit(); }
  [docked, mobile].forEach(function (mq) { if (mq.addEventListener) mq.addEventListener('change', onChange); });
  var resizeTimer;
  window.addEventListener('resize', function () { if (!open) return; clearTimeout(resizeTimer); resizeTimer = setTimeout(refit, 100); });
  document.addEventListener('filternav:change', function () { if (open) setTimeout(refit, 0); });

  api = { show: show, hide: hide, isOpen: function () { return open; }, onRequestClose: null };
  return api;
})();

// Homepage browse (#browse): the filter nav (What and Situation chips, horse sub-chips,
// Where, How long and Sort by), the Last-minute spots, Melbourne and regional Victoria rails and the grid below them. Filters
// combine with AND logic on the cards in #browseGrid, never navigate, and live in the URL
// (?cat=&sub=&who=&location=&duration=&sort=&map=1), so a refresh or the back button
// brings them back. With any filter on, the rails hide and only matching cards show.
// The hero search sets the same filters. The map (exploreMap, in the "View on map"
// panel) follows them.
(function () {
  var grid = document.getElementById('browseGrid');
  if (!grid) return;
  var $ = function (id) { return document.getElementById(id); };
  var rails = $('browseRails');
  var chipRow = $('chipRow'), horseSub = $('horseSub');
  var locationSelect = $('locationSelect'), durationSelect = $('durationSelect'), sortSelect = $('sortSelect');
  var allTitle = $('allTitle');
  var resultsEl = grid.closest('.results');
  var resetBtn = $('resetFilters');
  var countEl = $('browseCount'), statusEl = $('browseStatus'), emptyEl = $('browseEmpty'), clearBtn = $('clearFilters');
  var capBtn = document.querySelector('.card-cap-more[aria-controls="browseGrid"]');
  var heroForm = $('heroSearch'), heroWhat = $('heroWhat'), heroWhere = $('heroWhere'), heroWho = $('heroWho');

  var cards = [].slice.call(grid.querySelectorAll('.card'));
  cards.forEach(function (c, i) { c._order = i; });
  var catChips = chipRow ? [].slice.call(chipRow.querySelectorAll('.cat-chip')) : [];
  var horseChip = catChips.filter(function (c) { return c.getAttribute('data-cat') === 'horse'; })[0];
  var subChips = horseSub ? [].slice.call(horseSub.querySelectorAll('.sub-chip')) : [];
  var whoChips = [].slice.call(document.querySelectorAll('#situationRow .who-chip'));

  // Hide any What chip with no live listings yet, worked out from the cards, so a chip
  // appears on its own once the first business in that category is listed.
  (function () {
    var live = {};
    cards.forEach(function (card) {
      (card.getAttribute('data-cat') || '').split(/\s+/).forEach(function (c) { if (c) live[c] = true; });
    });
    catChips.forEach(function (chip) {
      var cat = chip.getAttribute('data-cat');
      if (cat && !live[cat]) chip.hidden = true;
    });
  })();

  // state.cat: the selected What chips (OR'd together); empty means Anything.
  var state = { cat: [], sub: '', who: '', region: '', duration: '', sort: 'recommended', map: false };
  var LOCATIONS = { victoria: 'mornington' };
  var DURATIONS = ['1h', '1-5h', 'full-day', 'multi-day'];
  var WHO = ['solo', 'duo', 'group'];
  var SORTS = (window.SORT_OPTIONS || []).map(function (o) { return o.value; });

  function readURL() {
    var params = new URLSearchParams(window.location.search);
    var cat = params.get('cat') || '';
    // Only categories that still have a chip, so an old link (e.g. cat=adrenaline) shows everything.
    var known = catChips.map(function (c) { return c.getAttribute('data-cat'); });
    state.cat = cat ? cat.split(',').filter(function (c) { return c && known.indexOf(c) >= 0; }) : [];
    state.sub = params.get('sub') || '';
    state.who = WHO.indexOf(params.get('who')) >= 0 ? params.get('who') : '';
    state.region = LOCATIONS[params.get('location') || ''] || '';
    state.duration = DURATIONS.indexOf(params.get('duration')) >= 0 ? params.get('duration') : '';
    state.sort = SORTS.indexOf(params.get('sort')) > 0 ? params.get('sort') : 'recommended';
    // view=map is the old Map tab's address; it opens the map panel now.
    state.map = params.get('map') === '1' || params.get('view') === 'map';
  }

  // push: a new history entry (location, duration, map), so the back button steps back
  // through them. Chip and sort changes replace the current entry.
  function writeURL(push, mark) {
    var params = new URLSearchParams(window.location.search);
    function put(k, v) { if (v) params.set(k, v); else params.delete(k); }
    put('cat', state.cat.join(','));
    put('sub', state.sub);
    put('who', state.who);
    put('location', Object.keys(LOCATIONS).filter(function (k) { return LOCATIONS[k] === state.region; })[0]);
    put('duration', state.duration);
    put('sort', state.sort === 'recommended' ? '' : state.sort);
    put('map', state.map ? '1' : '');
    params.delete('view');
    params.delete('region');
    var qs = params.toString();
    var url = window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
    if (url === window.location.pathname + window.location.search + window.location.hash) return;
    if (push) history.pushState(mark || null, '', url); else history.replaceState(history.state, '', url);
  }

  // Buckets: 60 minutes or less; 61 to 300; over 300 on a single day; two days or more.
  function durationBucket(card) {
    var days = parseInt(card.getAttribute('data-days'), 10) || 1;
    var mins = parseInt(card.getAttribute('data-duration'), 10);
    if (days >= 2) return 'multi-day';
    if (!mins) return '';
    if (mins <= 60) return '1h';
    if (mins <= 300) return '1-5h';
    return 'full-day';
  }
  function has(card, attr, v) { return (card.getAttribute(attr) || '').split(/\s+/).indexOf(v) !== -1; }

  function cardMatches(card, opts) {
    opts = opts || {};
    if (!opts.ignoreCat && state.cat.length && !state.cat.some(function (c) { return has(card, 'data-cat', c); })) return false;
    if (!opts.ignoreSub && state.sub && has(card, 'data-cat', 'horse') && card.getAttribute('data-type') !== state.sub) return false;
    if (state.who && !has(card, 'data-situation', state.who)) return false;
    if (state.region && card.getAttribute('data-region') !== state.region) return false;
    if (state.duration && durationBucket(card) !== state.duration) return false;
    return true;
  }
  function hasActiveFilters() {
    return !!(state.cat.length || state.sub || state.who || state.region || state.duration);
  }

  // Sub-chip counts: the horse cards left by the other filters.
  function updateSubCounts() {
    var horse = cards.filter(function (c) { return has(c, 'data-cat', 'horse') && cardMatches(c, { ignoreCat: true, ignoreSub: true }); });
    subChips.forEach(function (chip) {
      var type = chip.getAttribute('data-type');
      var n = type ? horse.filter(function (c) { return c.getAttribute('data-type') === type; }).length : horse.length;
      var base = chip.getAttribute('data-label') || chip.textContent.replace(/\s*\(\d+\)\s*$/, '');
      chip.setAttribute('data-label', base);
      chip.textContent = base + ' (' + n + ')';
    });
  }

  // [Reset] is live only when a filter or a non-default sort is on.
  function syncReset() {
    if (resetBtn) resetBtn.disabled = !(hasActiveFilters() || state.sort !== 'recommended');
  }

  function countLabel(n) {
    var label = n === 1 ? '1 experience' : n + ' experiences';
    if (state.region === 'mornington') label += ' in Victoria, Australia';
    return label;
  }

  var shown = cards.length;
  function render() {
    // A price sort counts as active too: the rails hide and every card joins the one sorted list,
    // otherwise the rail cards (most of the priced ones) never move.
    var active = hasActiveFilters() || state.sort !== 'recommended';
    if (rails) rails.hidden = active;
    shown = 0;
    cards.forEach(function (card) {
      var match = cardMatches(card);
      // Cards in the rails (data-live) leave the grid until a filter is on.
      var inRail = !active && card.hasAttribute('data-live');
      card.hidden = !match || inRail;
      if (match && !inRail) shown++;
    });
    syncReset();
    // With every card in a rail, the grid below has nothing to show until a filter is on.
    if (resultsEl) resultsEl.hidden = !active && shown === 0;
    if (allTitle) allTitle.textContent = active ? 'All experiences' : 'New experiences loading...';
    if (countEl) countEl.textContent = countLabel(shown);
    if (emptyEl) emptyEl.hidden = !(active && shown === 0);
    // Phones show the first 12 of the full list, then "See all"; never while filtering.
    if (active) grid.removeAttribute('data-mobile-cap'); else grid.setAttribute('data-mobile-cap', '');
    if (capBtn) capBtn.hidden = active || grid.classList.contains('is-expanded');
    updateSubCounts();
    if (exploreMap) exploreMap.filter(cardMatches, state.region);
  }

  // Sort: re-orders the cards in "All experiences" (the rails keep their own order).
  // Ties keep the recommended order; cards with no price go last.
  function applySort(announce) {
    var dir = state.sort === 'price-asc' ? 1 : state.sort === 'price-desc' ? -1 : 0;
    var price = function (c) { var v = parseFloat(c.getAttribute('data-sort-aud')); return isNaN(v) ? null : v; };
    cards.slice().sort(function (a, b) {
      if (dir) {
        var pa = price(a), pb = price(b);
        if (pa === null && pb !== null) return 1;
        if (pb === null && pa !== null) return -1;
        if (pa !== pb && pa !== null) return dir * (pa - pb);
      }
      return a._order - b._order;
    }).forEach(function (c) { grid.appendChild(c); });
    if (announce && statusEl) {
      var o = (window.SORT_OPTIONS || []).filter(function (x) { return x.value === state.sort; })[0];
      var said = state.sort === 'price-asc' ? 'Sorted by price, low to high' : state.sort === 'price-desc' ? 'Sorted by price, high to low' : 'Sorted by ' + (o ? o.label : 'recommended').toLowerCase();
      statusEl.textContent = said + '. ' + countLabel(shown) + '.';
    }
  }

  // Situation helper: one line under the chips. With a mouse or trackpad, hovering or
  // focusing a chip shows its line, otherwise the chosen chip's; on touch it changes on
  // select. The line is aria-hidden; each chip has its own description (aria-describedby).
  var helpEl = $('situationHelp'), helpTimer, hoverWho = '';
  var canHover = window.matchMedia && window.matchMedia('(hover:hover) and (pointer:fine)').matches;
  function helpFor(who) {
    var chip = whoChips.filter(function (c) { return c.getAttribute('data-who') === who; })[0];
    return chip ? chip.getAttribute('data-help') || '' : '';
  }
  // Fades out, swaps the text, fades back in; instant with reduced motion (--dur is 0).
  function syncHelp() {
    var text = helpFor(hoverWho || state.who);
    if (!helpEl || helpEl.getAttribute('data-text') === text) return;
    helpEl.setAttribute('data-text', text);
    var half = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur')) || 0) / 2;
    clearTimeout(helpTimer);
    if (!half) { helpEl.textContent = text; placeHelp(); return; }
    helpEl.classList.add('is-fading');
    helpTimer = setTimeout(function () { helpEl.textContent = text; placeHelp(); helpEl.classList.remove('is-fading'); }, half);
  }
  // Centred under the chips, but nudged back inside the container when the line is wider
  // than the chips and they sit near an edge (phones, narrow windows).
  function placeHelp() {
    if (!helpEl) return;
    helpEl.style.transform = '';
    var box = helpEl.closest('.container');
    if (!box || !helpEl.textContent) return;
    var r = helpEl.getBoundingClientRect(), b = box.getBoundingClientRect(), cs = getComputedStyle(box);
    var left = b.left + parseFloat(cs.paddingLeft), right = b.right - parseFloat(cs.paddingRight), dx = 0;
    if (r.left < left) dx = left - r.left;
    else if (r.right > right) dx = right - r.right;
    if (dx) helpEl.style.transform = 'translateX(calc(-50% + ' + Math.round(dx) + 'px))';
  }
  window.addEventListener('resize', placeHelp);
  if (canHover) whoChips.forEach(function (chip) {
    function on() { hoverWho = chip.getAttribute('data-who'); syncHelp(); }
    function off() { hoverWho = chip === document.activeElement ? hoverWho : ''; syncHelp(); }
    chip.addEventListener('mouseenter', on);
    chip.addEventListener('focus', on);
    chip.addEventListener('mouseleave', off);
    chip.addEventListener('blur', function () { hoverWho = ''; syncHelp(); });
  });

  // Stuck filter nav (768px and up): What, Situation, Where and How long become
  // dropdowns in one row, built here with the same options as the expanded bar and
  // driven by the same state. What stays multi-select (checkboxes); the others close on
  // a choice. Esc closes and returns focus to the button; Tab or a click outside closes.
  function makeDropdown(box, key, name, options, multi, selected, pick) {
    var wrap = document.createElement('div'), btn = document.createElement('button'), list = document.createElement('ul');
    var id = 'fnDd' + key, active = -1;
    wrap.className = 'dd';
    btn.type = 'button';
    btn.className = 'dd__btn';
    btn.id = id + 'Button';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', id);
    var nameEl = document.createElement('span'), valueEl = document.createElement('span');
    nameEl.className = 'dd__label';
    nameEl.textContent = name + ':';
    valueEl.className = 'dd__value';
    btn.appendChild(nameEl);
    btn.appendChild(document.createTextNode(' '));
    btn.appendChild(valueEl);
    list.className = 'dd__list';
    list.id = id;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', name);
    if (multi) list.setAttribute('aria-multiselectable', 'true');
    list.tabIndex = -1;
    list.hidden = true;
    var items = options.map(function (o, i) {
      var li = document.createElement('li'), mark = document.createElement('span'), text = document.createElement('span'), main = document.createElement('span');
      li.id = id + '-' + i;
      li.setAttribute('role', 'option');
      mark.className = multi ? 'dd__check' : 'dd__tick';
      mark.setAttribute('aria-hidden', 'true');
      text.className = 'dd__text';
      main.textContent = o.label;
      text.appendChild(main);
      if (o.sub) { var sub = document.createElement('span'); sub.className = 'dd__sub'; sub.textContent = o.sub; text.appendChild(sub); }
      li.appendChild(mark);
      li.appendChild(text);
      li.addEventListener('mousedown', function (e) { e.preventDefault(); });
      li.addEventListener('click', function () { choose(i); });
      li.addEventListener('mousemove', function () { highlight(i); });
      list.appendChild(li);
      return li;
    });
    wrap.appendChild(btn);
    wrap.appendChild(list);
    box.appendChild(wrap);

    function sync() {
      var sel = selected();
      var labels = options.filter(function (o) { return sel.indexOf(o.value) !== -1; }).map(function (o) { return o.label; });
      items.forEach(function (li, k) { li.setAttribute('aria-selected', sel.indexOf(options[k].value) !== -1 ? 'true' : 'false'); });
      valueEl.textContent = labels.length ? labels[0] + (labels.length > 1 ? ' +' + (labels.length - 1) : '') : options[0].label;
    }
    function highlight(i) {
      active = i;
      items.forEach(function (li, k) { li.classList.toggle('is-active', k === i); });
      if (i < 0) return;
      var li = items[i];
      list.setAttribute('aria-activedescendant', li.id);
      if (li.offsetTop < list.scrollTop) list.scrollTop = li.offsetTop;
      else if (li.offsetTop + li.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = li.offsetTop + li.offsetHeight - list.clientHeight;
    }
    // Left aligned under the button; right aligned if it would pass the container's edge.
    function open() {
      document.dispatchEvent(new CustomEvent('rd:dropdown-open', { detail: list }));
      list.classList.remove('is-right');
      list.hidden = false;
      var c = wrap.closest('.container');
      var edge = c ? c.getBoundingClientRect().right - (parseFloat(getComputedStyle(c).paddingRight) || 0) : window.innerWidth;
      if (list.getBoundingClientRect().right > edge) list.classList.add('is-right');
      btn.setAttribute('aria-expanded', 'true');
      var sel = selected(), first = 0;
      for (var k = 0; k < options.length; k++) if (sel.indexOf(options[k].value) !== -1) { first = k; break; }
      highlight(first);
      list.focus({ preventScroll: true });
    }
    function close(refocus) {
      if (list.hidden) return;
      list.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (refocus) btn.focus({ preventScroll: true });
    }
    function choose(i) {
      pick(options[i].value);
      if (!multi) close(true);
    }
    btn.addEventListener('click', function () { if (list.hidden) open(); else close(true); });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); }
    });
    list.addEventListener('keydown', function (e) {
      var last = items.length - 1;
      if (e.key === 'ArrowDown') { e.preventDefault(); highlight(Math.min(last, active + 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); highlight(Math.max(0, active - 1)); }
      else if (e.key === 'Home') { e.preventDefault(); highlight(0); }
      else if (e.key === 'End') { e.preventDefault(); highlight(last); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (active >= 0) choose(active); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (e.key === 'Tab') { close(false); }
    });
    list.addEventListener('blur', function () { setTimeout(function () { if (!wrap.contains(document.activeElement)) close(false); }, 0); });
    document.addEventListener('mousedown', function (e) { if (!wrap.contains(e.target)) close(false); });
    document.addEventListener('rd:dropdown-open', function (e) { if (e.detail !== list) close(false); });
    document.addEventListener('rd:dropdowns-close', function () { close(false); });
    return { sync: sync };
  }
  var compact = [];
  (function () {
    var row = document.querySelector('#filterNav .fn-row--bottom');
    if (!row) return;
    var box = document.createElement('div');
    box.className = 'fn-compact';
    row.insertBefore(box, row.querySelector('.fn-where'));
    function fromSelect(sel) { return sel ? [].map.call(sel.options, function (o) { return { value: o.value, label: o.textContent }; }) : []; }
    var what = catChips.filter(function (c) { return !c.hidden; }).map(function (c) { return { value: c.getAttribute('data-cat'), label: c.textContent }; });
    var who = [{ value: '', label: 'Anyone' }].concat(whoChips.map(function (c) { return { value: c.getAttribute('data-who'), label: c.textContent, sub: c.getAttribute('data-help') }; }));
    compact.push(makeDropdown(box, 'What', 'What', what, true,
      function () { return state.cat.length ? state.cat : ['']; },
      function (v) {
        var before = state.cat.slice();
        if (!v) state.cat = [];
        else { var i = state.cat.indexOf(v); if (i === -1) state.cat.push(v); else state.cat.splice(i, 1); }
        update();
        trackCats(before, 'dropdown');
      }));
    compact.push(makeDropdown(box, 'Who', 'Situation', who, false,
      function () { return [state.who]; }, function (v) { state.who = v; update(); }));
    compact.push(makeDropdown(box, 'Where', 'Where', fromSelect(locationSelect), false,
      function () { return [state.region]; }, function (v) { state.region = v; update(true); }));
    compact.push(makeDropdown(box, 'Long', 'How long', fromSelect(durationSelect), false,
      function () { return [state.duration]; }, function (v) { state.duration = v; update(true); }));
  })();
  // Sticking or un-sticking closes any open list.
  document.addEventListener('filternav:change', closeDropdowns);

  // Everything that shows the state: chips, selects and the hero search.
  function syncControls() {
    catChips.forEach(function (chip) {
      var c = chip.getAttribute('data-cat');
      chip.setAttribute('aria-pressed', c ? state.cat.indexOf(c) !== -1 : state.cat.length === 0);
    });
    var horseOn = state.cat.indexOf('horse') !== -1;
    if (horseSub) horseSub.hidden = !horseOn;
    if (horseChip) horseChip.setAttribute('aria-expanded', horseOn ? 'true' : 'false');
    if (!horseOn) state.sub = '';
    subChips.forEach(function (chip) { chip.setAttribute('aria-pressed', chip.getAttribute('data-type') === state.sub ? 'true' : 'false'); });
    whoChips.forEach(function (chip) { chip.setAttribute('aria-pressed', chip.getAttribute('data-who') === state.who ? 'true' : 'false'); });
    if (locationSelect) locationSelect.value = state.region;
    if (durationSelect) durationSelect.value = state.duration;
    if (sortSelect) sortSelect.value = state.sort;
    if (heroWhat) heroWhat.value = state.cat.length === 1 ? state.cat[0] : '';
    if (heroWhere) heroWhere.value = state.region;
    if (heroWho) heroWho.value = state.who;
    compact.forEach(function (d) { d.sync(); });
    syncHelp();
  }

  function update(push) { syncControls(); writeURL(push); render(); }

  // GA4 (Ro, 1 Dec 2026): which categories people look for, so the dashboard can set demand against the businesses
  // live in each one. One filter_category event each time a What category is turned on (not off), after the cards
  // are filtered, with how it was chosen (chip, dropdown, hero or link) and how many experiences then matched
  // (0 means they wanted something RealDays doesn't have with those filters). Only on the live site: window.gtag
  // exists only there (see the Google Analytics block at the top).
  function trackCats(before, method) {
    if (typeof window.gtag !== 'function') return;
    state.cat.filter(function (c) { return before.indexOf(c) === -1; }).forEach(function (c) {
      window.gtag('event', 'filter_category', {
        filter_category: c, filter_method: method, filter_results: shown,
        filter_count: state.cat.length, page_path: location.pathname
      });
    });
  }

  catChips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var cat = chip.getAttribute('data-cat'), before = state.cat.slice();
      if (!cat) state.cat = [];
      else {
        var i = state.cat.indexOf(cat);
        if (i === -1) state.cat.push(cat); else state.cat.splice(i, 1);
      }
      update();
      trackCats(before, 'chip');
    });
  });
  subChips.forEach(function (chip) {
    chip.addEventListener('click', function () { state.sub = chip.getAttribute('data-type') || ''; update(); });
  });
  // Situation: one at a time; pressing the chosen one again clears it.
  whoChips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var who = chip.getAttribute('data-who');
      state.who = state.who === who ? '' : who;
      update();
    });
  });
  if (locationSelect) locationSelect.addEventListener('change', function () { state.region = locationSelect.value; update(true); });
  if (durationSelect) durationSelect.addEventListener('change', function () { state.duration = durationSelect.value; update(true); });
  if (sortSelect) sortSelect.addEventListener('change', function () {
    state.sort = SORTS.indexOf(sortSelect.value) >= 0 ? sortSelect.value : 'recommended';
    writeURL(false);
    render();
    applySort(true);
  });
  // [Reset] clears every filter and puts Sort by back to Recommended.
  if (resetBtn) resetBtn.addEventListener('click', function () {
    state.cat = []; state.sub = ''; state.who = ''; state.region = ''; state.duration = ''; state.sort = 'recommended';
    applySort(false);
    update(true);
    if (statusEl) statusEl.textContent = 'Filters reset. ' + countLabel(shown) + '.';
    if (countEl) countEl.focus({ preventScroll: true });
  });
  if (clearBtn) clearBtn.addEventListener('click', function () {
    state.cat = []; state.sub = ''; state.who = ''; state.region = ''; state.duration = '';
    update(true);
  });

  // The filter nav's top, as a page position, so the page can scroll to it.
  var slot = $('filterSlot');
  function headerH() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0; }
  function scrollToFilters() {
    if (!slot) return;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: slot.getBoundingClientRect().top + window.pageYOffset - headerH(), behavior: reduce ? 'auto' : 'smooth' });
  }

  // Hero search: sets the same filters, writes the URL and scrolls to the results.
  if (heroForm) heroForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var before = state.cat.slice();
    state.cat = heroWhat && heroWhat.value ? [heroWhat.value] : [];
    state.region = heroWhere ? heroWhere.value : '';
    state.who = heroWho ? heroWho.value : '';
    update(true);
    trackCats(before, 'hero');
    scrollToFilters();
    if (countEl) countEl.focus({ preventScroll: true });
  });
  // Phones (Ro, 17 Nov 2026): the filters start collapsed to one row; "Filters" opens and
  // closes the rest, and counts the filters that are on ("Filters (2)").
  var filtersBtn = $('filtersBtn'), filterNavEl = $('filterNav'), filtersCount = $('filtersCount');
  if (filtersBtn && filterNavEl) {
    filtersBtn.addEventListener('click', function () {
      var open = !filterNavEl.classList.contains('is-open');
      filterNavEl.classList.toggle('is-open', open);
      filtersBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    var countFilters = function () {
      var n = filterNavEl.querySelectorAll('.cat-chip[aria-pressed="true"]:not([data-cat=""]), .who-chip[aria-pressed="true"]').length;
      ['locationSelect', 'durationSelect'].forEach(function (id) { var el = $(id); if (el && el.value) n++; });
      if (filtersCount) filtersCount.textContent = n ? ' (' + n + ')' : '';
    };
    // Chips change aria-pressed however they're set (a tap, the hero search, the address),
    // and the dropdowns fire change.
    if (window.MutationObserver) new MutationObserver(countFilters).observe(filterNavEl, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
    filterNavEl.addEventListener('change', countFilters);
    window.addEventListener('popstate', function () { setTimeout(countFilters, 0); });
    countFilters();
    setTimeout(countFilters, 0);
  }

  // "View on map": opens the panel and adds map=1 to the address, so the back button
  // closes it. Closing pops that entry when it's the one we added.
  var mapToggle = $('mapToggle');
  function setMap(on, focus) {
    if (!mapPanel) return;
    if (on) mapPanel.show(focus); else mapPanel.hide(focus);
  }
  if (mapToggle && mapPanel) {
    mapToggle.addEventListener('click', function () {
      if (mapPanel.isOpen()) { closeMap(); return; }
      state.map = true;
      writeURL(true, { rdMap: true });
      setMap(true, true);
    });
    mapPanel.onRequestClose = closeMap;
  }
  function closeMap() {
    state.map = false;
    if (history.state && history.state.rdMap) { history.back(); setMap(false, true); return; }
    writeURL(false);
    setMap(false, true);
  }

  if (countEl) countEl.setAttribute('tabindex', '-1');
  function fromURL() {
    readURL();
    syncControls();
    render();
    applySort(false);
    setMap(state.map, false);
  }
  fromURL();
  trackCats([], 'link');   // arrived with ?cat= (an ad or a shared link); not on back and forward
  window.addEventListener('popstate', fromURL);
})();

// Filter nav: once the full filters have scrolled up behind the header, it's fixed there
// in its compact form (.is-stuck: labels hidden, tighter padding, a shadow; one row on
// phones), until the results end. The slot keeps the full height, so the page never jumps.
(function () {
  var slot = document.getElementById('filterSlot'), nav = document.getElementById('filterNav');
  var results = document.getElementById('browseResults');
  if (!slot || !nav || !results) return;
  // From 768px the bar is always compact (Ro, 16 Nov 2026); phones keep the full filters
  // until they scroll. .is-stuck is the compact look, .is-fixed pins it under the header.
  var wide = window.matchMedia('(min-width:768px)');
  var fixed = false, compact = null, ticking = false, stuckH = 56;
  function headerH() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0; }
  function set(on) {
    var c = on || wide.matches;
    if (on === fixed && c === compact) return;
    if (on && !fixed) slot.style.height = slot.offsetHeight + 'px';
    nav.classList.toggle('is-stuck', c);
    nav.classList.toggle('is-fixed', on);
    if (!on) slot.style.height = '';
    if (c) { stuckH = nav.offsetHeight; nav.setAttribute('data-stuck-h', stuckH); }
    fixed = on; compact = c;
    document.dispatchEvent(new CustomEvent('filternav:change'));
  }
  // The full filters are taller than the compact bar, so the bar only sticks once
  // they've scrolled up behind it; sticking at their top left an empty gap.
  function check() {
    ticking = false;
    var h = headerH();
    var past = slot.getBoundingClientRect().bottom < h + stuckH;
    set(past && results.getBoundingClientRect().bottom > h + nav.offsetHeight);
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(check); } }, { passive: true });
  window.addEventListener('resize', function () { set(false); check(); });
  check();
})();

// Card rails: Previous / Next step one screenful of cards, and each hides at its end.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  [].forEach.call(document.querySelectorAll('.card-rail'), function (rail) {
    var btns = [].slice.call(document.querySelectorAll('.rail-btn[data-rail="' + rail.id + '"]'));
    function stepWidth() {
      var first = rail.children[0], cs = getComputedStyle(rail);
      if (!first) return rail.clientWidth;
      var gap = parseFloat(cs.columnGap) || 0, w = first.getBoundingClientRect().width + gap;
      var view = rail.clientWidth - (parseFloat(cs.paddingRight) || 0);
      return Math.max(1, Math.floor((view + gap) / w)) * w;
    }
    function update() {
      var max = rail.scrollWidth - rail.clientWidth - 2;
      var had = btns.filter(function (b) { return b === document.activeElement; })[0];
      btns.forEach(function (b) { b.hidden = +b.getAttribute('data-dir') < 0 ? rail.scrollLeft <= 2 : rail.scrollLeft >= max; });
      if (had && had.hidden) { var other = btns.filter(function (b) { return !b.hidden; })[0]; if (other) other.focus(); }
    }
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        rail.scrollBy({ left: +b.getAttribute('data-dir') * stepWidth(), behavior: reduce ? 'auto' : 'smooth' });
      });
    });
    var t = false;
    rail.addEventListener('scroll', function () { if (!t) { t = true; requestAnimationFrame(function () { t = false; update(); }); } }, { passive: true });
    window.addEventListener('resize', update);
    update();
  });
})();

// Wires a lead/sign-up form generically: every named field becomes a line (checkboxes
// with the same name are grouped onto one line), posted to Formspree when FORM_ENDPOINT
// is set, falling back to a mail draft to CONTACT_EMAIL otherwise.
function wireLeadForm(form) {
  if (!form) return;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    var btn = f.querySelector('button[type=submit]');
    var status = f.querySelector('.form-status');
    var subjectBase = f.getAttribute('data-subject') || 'RealDays enquiry';
    var titleField = f.elements['business'] || f.elements['name'];
    var subject = subjectBase + (titleField && titleField.value ? ', ' + titleField.value : '');
    var lines = [], grouped = {}, order = [];
    [].forEach.call(f.elements, function (el) {
      if (!el.name || el.name === '_gotcha' || el.type === 'submit' || el.type === 'button') return;
      var label = el.getAttribute('data-label') || el.name;
      if (el.type === 'checkbox') {
        if (!el.checked) return;
        if (!(label in grouped)) { grouped[label] = []; order.push(label); }
        grouped[label].push(el.value);
        return;
      }
      var v = (el.value || '').trim();
      if (v) lines.push(label + ': ' + v);
    });
    order.forEach(function (label) { lines.push(label + ': ' + grouped[label].join(', ')); });
    var body = lines.join('\n');
    function mailDraft() {
      window.location.href = 'mailto:' + CONTACT_EMAIL +
        '?subject=' + encodeURIComponent(subject) +
        '&body=' + encodeURIComponent(body);
    }
    if (!FORM_ENDPOINT) return mailDraft();
    if (f._gotcha && f._gotcha.value) return; // spam bots fill the hidden field
    var data = new FormData(f);
    data.append('_subject', subject);
    if (f.elements['email']) data.append('_replyto', f.elements['email'].value);
    btn.disabled = true;
    if (status) status.textContent = 'Sending...';
    fetch(FORM_ENDPOINT, { method: 'POST', body: data, headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); })
      .then(function () {
        f.reset();
        if (status) status.textContent = f.getAttribute('data-success') || 'Thanks, that has reached us. We will reply by email.';
      })
      .catch(function () {
        if (status) status.textContent = 'That did not send, so we have opened an email for you instead.';
        mailDraft();
      })
      .then(function () { btn.disabled = false; });
  });
}
wireLeadForm(document.getElementById('lead'));
wireLeadForm(document.getElementById('bizSignup'));

document.querySelectorAll('a[href^="mailto:hello@example.com"]').forEach(function (a) {
  a.href = a.href.replace('hello@example.com', CONTACT_EMAIL);
});

// Homepage rows capped at 12 cards on mobile (styles.css): "See all" shows the rest.
document.querySelectorAll('.card-cap-more').forEach(function (btn) {
  var row = document.getElementById(btn.getAttribute('aria-controls'));
  if (!row || row.children.length <= 12) { btn.hidden = true; return; }
  btn.textContent = 'See all ' + row.children.length + ' experiences';
  btn.addEventListener('click', function () {
    row.classList.add('is-expanded');
    btn.setAttribute('aria-expanded', 'true');
    btn.hidden = true;
    var next = row.children[12] && row.children[12].querySelector('a') || row.children[12];
    if (next && next.focus) next.focus();
  });
});

// Homepage background video: loads and plays only when motion is allowed, fades in
// over its still once frames arrive, and the Pause button stops and restarts it.
(function () {
  var video = document.getElementById('heroVideo'), btn = document.getElementById('heroPause');
  if (!video) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  video.addEventListener('playing', function () { video.classList.add('is-playing'); });
  video.preload = 'auto';
  var started = video.play();
  if (started && started.catch) started.catch(function () { /* autoplay refused: the still stays */ });
  if (!btn) return;
  btn.hidden = false;
  btn.addEventListener('click', function () {
    var pause = !video.paused;
    if (pause) video.pause(); else video.play();
    btn.textContent = pause ? 'Play video' : 'Pause video';
  });
})();

// Mobile hamburger nav: toggles the full-width menu, swaps the icon via aria-expanded,
// and closes on a link tap or Escape. Same markup and behaviour on every page.
(function () {
  var toggle = document.getElementById('navToggle');
  var nav = toggle && document.getElementById(toggle.getAttribute('aria-controls'));
  if (!toggle || !nav) return;
  var main = document.getElementById('main');
  var footerEl = document.querySelector('footer');
  function close() {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Menu');
    nav.classList.remove('is-open');
    document.documentElement.classList.remove('is-menu-open');
    if (main) main.removeAttribute('inert');
    if (footerEl) footerEl.removeAttribute('inert');
    toggle.focus();
  }
  function open() {
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Close menu');
    nav.classList.add('is-open');
    document.documentElement.classList.add('is-menu-open');
    if (main) main.setAttribute('inert', '');
    if (footerEl) footerEl.setAttribute('inert', '');
    var firstLink = nav.querySelector('.menu-panel a') || nav.querySelector('a');
    if (firstLink) firstLink.focus();
  }
  toggle.addEventListener('click', function () {
    if (nav.classList.contains('is-open')) close(); else open();
  });
  nav.addEventListener('click', function (e) {
    if (e.target.closest('a')) close();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) close();
  });
})();

var siteHeader = document.querySelector('.site-header');
function setHeaderOffset() {
  if (siteHeader) {
    document.documentElement.style.setProperty('--header-h', siteHeader.offsetHeight + 'px');
  }
}
setHeaderOffset();
window.addEventListener('resize', setHeaderOffset);


// Hero animation: people step up to the threshold one at a time, and the calendar
// shows only the slots that fit each of them before one is booked.
(function () {
  var svg = document.getElementById('heroAnim');
  if (!svg) return;
  var figs = [].slice.call(svg.querySelectorAll('.ha-fig'));
  var slots = [].slice.call(svg.querySelectorAll('.ha-slot'));
  var count = document.getElementById('haCount');
  var picks = [3, 8, 5]; // the slot each person books, in queue order
  var QUEUE = [146, 82, 18], DOOR = 238, GROUND = 384;
  var timers = [];
  function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
  function place(f, x, instant) {
    if (instant) f.style.transition = 'none';
    f.style.transform = 'translate(' + x + 'px,' + GROUND + 'px)';
    if (instant) { f.getBoundingClientRect(); f.style.transition = ''; }
  }
  function walk(f, x) { f.classList.add('walking'); place(f, x); setTimeout(function () { f.classList.remove('walking'); }, 1000); }
  function screen(level) {
    var fit = 0;
    slots.forEach(function (s, i) {
      if (s.classList.contains('is-booked')) return;
      var ok = level >= +s.getAttribute('data-req');
      if (ok) fit++;
      setTimeout(function () { s.classList.toggle('is-open', ok); s.classList.toggle('is-closed', !ok); }, i * 45);
    });
    count.textContent = fit + ' FIT';
  }
  function settle() {
    slots.forEach(function (s) { s.classList.remove('is-open', 'is-closed'); });
    count.textContent = slots.filter(function (s) { return !s.classList.contains('is-booked'); }).length + ' SLOTS';
  }
  function reset() {
    slots.forEach(function (s) { s.classList.remove('is-open', 'is-closed', 'is-booked'); });
    settle();
    figs.forEach(function (f, i) { f.classList.remove('walking'); f.style.opacity = 1; place(f, -70 - i * 66, true); });
  }
  function cycle() {
    timers = [];
    reset();
    at(60, function () { figs.forEach(function (f, i) { walk(f, QUEUE[i]); }); });
    figs.forEach(function (f, n) {
      var t = 1300 + n * 3900;
      at(t, function () {
        walk(f, DOOR);
        figs.forEach(function (g, i) { if (i > n) walk(g, QUEUE[i - n - 1]); });
      });
      at(t + 1050, function () { svg.classList.add('scan'); screen(+f.getAttribute('data-level')); });
      at(t + 2300, function () { slots[picks[n]].classList.remove('is-open'); slots[picks[n]].classList.add('is-booked'); });
      at(t + 3100, function () { svg.classList.remove('scan'); settle(); f.classList.add('walking'); place(f, DOOR + 30); f.style.opacity = 0; });
    });
    at(1300 + figs.length * 3900 + 1400, cycle);
  }
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // One still frame: the second person at the door, their slots shown, one booked.
    figs.forEach(function (f, i) { place(f, i === 1 ? DOOR : i === 0 ? -200 : QUEUE[0], true); });
    svg.classList.add('scan');
    screen(3);
    slots[picks[1]].classList.remove('is-open');
    slots[picks[1]].classList.add('is-booked');
    return;
  }
  cycle();
})();

// Live demo carousel: the arrows step through the phones one at a time.
(function () {
  var track = document.getElementById('phoneTrack');
  if (!track) return;
  var prev = document.getElementById('phonePrev'), next = document.getElementById('phoneNext');
  function step() { return track.children[0].getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 0); }
  function update() {
    var atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    prev.disabled = track.scrollLeft < 4;
    next.disabled = atEnd;
  }
  // Each phone holds a real 390px-wide booking page, scaled down to fit its frame.
  function fit() {
    [].forEach.call(track.querySelectorAll('.phone-frame'), function (f) { f.style.transform = 'scale(' + f.parentNode.clientWidth / 390 + ')'; });
  }
  fit();
  window.addEventListener('resize', fit);
  prev.addEventListener('click', function () { track.scrollBy({ left: -step(), behavior: 'smooth' }); });
  next.addEventListener('click', function () { track.scrollBy({ left: step(), behavior: 'smooth' }); });
  track.addEventListener('scroll', function () { window.requestAnimationFrame(update); });
  window.addEventListener('resize', update);
  update();
})();

// Floating "Book a free call" button: on once the hero is scrolled past, off while the contact form is on screen.
(function () {
  var btn = document.getElementById('floatCta');
  var hero = document.getElementById('top');
  var form = document.getElementById('interested') || document.getElementById('signup') || document.querySelector('footer');
  if (!btn || !hero || !form || !('IntersectionObserver' in window)) return;
  var heroIn = true, formIn = false;
  function sync() { btn.classList.toggle('on', !heroIn && !formIn); }
  new IntersectionObserver(function (e) { heroIn = e[0].isIntersecting; sync(); }).observe(hero);
  new IntersectionObserver(function (e) { formIn = e[0].isIntersecting; sync(); }).observe(form);
})();

// Hand-drawn hero: redraws each shape of #heroAnim with rough.js as pencil strokes and hatching,
// hides the clean originals, then lets the lines boil gently. Without rough.js the clean vector stays.
(function () {
  var svg = document.getElementById('heroAnim');
  if (!svg || !window.rough) return;
  var rc = rough.svg(svg), seed = 7;
  var NS = 'http://www.w3.org/2000/svg';
  function rr(x, y, w, h, r) {
    return 'M' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) +
      'V' + (y + h - r) + 'Q' + (x + w) + ' ' + (y + h) + ' ' + (x + w - r) + ' ' + (y + h) +
      'H' + (x + r) + 'Q' + x + ' ' + (y + h) + ' ' + x + ' ' + (y + h - r) + 'V' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'Z';
  }
  // One pencil layer. colour is a CSS colour the layer inherits as currentColor, so tokens work.
  function draw(d, o, colour, cls) {
    var g = rc.path(d, Object.assign({ roughness: 1.1, bowing: 1.3, stroke: 'currentColor', strokeWidth: 2, seed: seed++ }, o));
    if (colour) g.style.color = colour;
    if (cls) g.setAttribute('class', cls);
    return g;
  }
  function circle(cx, cy, r) { return 'M' + (cx - r) + ' ' + cy + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0Z'; }
  function swap(orig, layers) {
    layers.forEach(function (l) { orig.parentNode.insertBefore(l, orig); });
    orig.classList.add('ha-orig');
  }
  var q = function (s, r) { return (r || svg).querySelector(s); };
  var PAPER = 'var(--paper)', PANEL = 'var(--panel)', INK = 'var(--ink)';
  var hatch = { stroke: 'none', fill: 'currentColor', fillStyle: 'hachure', hachureGap: 6, fillWeight: 1.1, hachureAngle: -41 };
  var solid = { stroke: 'none', fill: 'currentColor', fillStyle: 'solid' };

  swap(q('.ha-ground'), [draw('M8 384H632', { strokeWidth: 2.2, roughness: 1.4 })]);
  swap(q('.ha-doorfill'), [draw('M203 117H273V384H203Z', Object.assign({}, hatch, { hachureGap: 8 }), null, 'ha-r-doorfill')]);
  swap(q('.ha-door'), [draw('M200 384V122Q200 114 208 114H268Q276 114 276 122V384', { strokeWidth: 3, fill: 'none' }, null, 'ha-r-door')]);
  swap(q('.ha-step'), [draw('M186 384H290V393H186Z', Object.assign({}, hatch, { hachureGap: 2.5, stroke: 'currentColor', strokeWidth: 1.5 }))]);
  swap(q('.ha-shadow'), [draw(rr(364, 132, 250, 250, 14), Object.assign({}, hatch, { hachureGap: 7 }), null, 'ha-r-shadow')]);
  swap(q('.ha-card'), [draw(rr(356, 122, 250, 250, 14), solid, PANEL), draw(rr(356, 122, 250, 250, 14), { strokeWidth: 2 })]);

  [].forEach.call(svg.querySelectorAll('.ha-slot'), function (slot) {
    var box = rr(0, 0, 64, 38, 8);
    swap(q('.ha-slot-bg', slot), [
      draw(box, Object.assign({}, hatch, { hachureGap: 5, fillWeight: 1 }), null, 'ha-r-closed'),
      draw(box, Object.assign({}, solid, { roughness: 1.4 }), 'var(--ink)', 'ha-r-booked'),
      draw(box, { strokeWidth: 1.6, roughness: 1 }, null, 'ha-r-line')
    ]);
  });

  [].forEach.call(svg.querySelectorAll('.ha-fig'), function (fig) {
    var art = q('g[transform]', fig);
    var level = fig.getAttribute('data-level');
    var parts = art.children;
    var legs = parts[0], body = parts[1], head = parts[2], badge = parts[3];
    var bodyD = 'M-17 -20C-17 -64 17 -64 17 -20Z';
    swap(legs, [draw('M-6 0V-24M6 0V-24', { strokeWidth: 2.4, roughness: 1.2 })]);
    var fill = level === '1' ? [] :
      level === '3' ? [draw(bodyD, { stroke: 'none', fill: 'currentColor', fillStyle: 'zigzag', hachureGap: 2.2, fillWeight: 1.4 })] :
      [draw(bodyD, Object.assign({}, hatch, { hachureGap: 4, fillWeight: .9 }))];
    swap(body, [draw(bodyD, solid, PAPER)].concat(fill, [draw(bodyD, { strokeWidth: 2 })]));
    swap(head, [draw(circle(0, -78, 13), solid, PAPER), draw(circle(0, -78, 13), { strokeWidth: 2 })]);
    swap(badge, [draw(rr(-22, -121, 44, 18, 9), solid, PAPER), draw(rr(-22, -121, 44, 18, 9), { strokeWidth: 1.3, roughness: .9 })]);
  });

  svg.classList.add('sketch');
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var noise = document.getElementById('ha-noise'), n = 1;
  setInterval(function () { n = n % 3 + 1; noise.setAttribute('seed', n); }, 180);
})();

// Verticals scroller: moves only while the page itself is being scrolled, in the
// same direction as the scroll. Static whenever the user isn't scrolling, and
// static under reduced motion. Runs once per .vert-scroll instance (hero and
// /for-business/).
(function () {
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.querySelectorAll('.vert-scroll').forEach(function (scroll) {
    var track = scroll.querySelector('.vert-track');
    if (!track) return;

    var sets = track.querySelectorAll('.vert-set');
    if (sets[1]) sets[1].setAttribute('aria-hidden', 'true');

    if (reduceMotion) return;

    var halfWidth = 0;
    function measure() { halfWidth = track.scrollWidth / 2; }
    measure();
    window.addEventListener('resize', measure);

    var pos = 0, lastY = window.scrollY, queued = false;

    function render() {
      queued = false;
      track.style.transform = 'translateX(' + (-pos) + 'px)';
    }

    window.addEventListener('scroll', function () {
      var y = window.scrollY;
      if (halfWidth > 0) {
        pos += (y - lastY) * 0.5;
        pos = ((pos % halfWidth) + halfWidth) % halfWidth;
      }
      lastY = y;
      if (!queued) {
        queued = true;
        requestAnimationFrame(render);
      }
    }, { passive: true });
  });
})();

// Phase 4: Salty Cowboy card image carousels. Dots and prev/next scroll one slide each,
// stopPropagation so the controls don't trigger the card's own link, and the sr-only
// live text announces "Photo X of N" for screen readers. No autoplay.
(function () {
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.querySelectorAll('.card__carousel').forEach(function (carousel) {
    var track = carousel.querySelector('.card__track');
    var slides = track ? Array.prototype.slice.call(track.querySelectorAll('.card__slide')) : [];
    if (slides.length < 2) return; // one image means no controls

    var prev = carousel.querySelector('.card__nav--prev');
    var next = carousel.querySelector('.card__nav--next');
    var dotsWrap = carousel.querySelector('.card__dots');
    var srText = carousel.querySelector('.sr-only');
    var dots = slides.map(function (_, i) {
      var d = document.createElement('span');
      if (i === 0) d.className = 'is-active';
      dotsWrap.appendChild(d);
      return d;
    });

    function activeIndex() {
      var scrollLeft = track.scrollLeft, width = track.clientWidth || 1;
      return Math.round(scrollLeft / width);
    }
    function updateActive() {
      var i = Math.max(0, Math.min(slides.length - 1, activeIndex()));
      dots.forEach(function (d, j) { d.className = j === i ? 'is-active' : ''; });
      if (srText) srText.textContent = 'Photo ' + (i + 1) + ' of ' + slides.length;
    }
    function goTo(i) {
      i = Math.max(0, Math.min(slides.length - 1, i));
      track.scrollTo({ left: i * track.clientWidth, behavior: reduceMotion ? 'auto' : 'smooth' });
    }

    if (prev) prev.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      goTo(activeIndex() - 1);
    });
    if (next) next.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      goTo(activeIndex() + 1);
    });
    dots.forEach(function (d, i) {
      d.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); goTo(i); });
    });
    track.addEventListener('click', function (e) { e.stopPropagation(); });
    track.addEventListener('scroll', function () {
      clearTimeout(track._thScrollTimer);
      track._thScrollTimer = setTimeout(updateActive, 80);
    }, { passive: true });

    updateActive();
  });
})();

// Sticky "Get listed" bar on /for-business/: hidden until the hero scrolls
// out of view, hidden again once the signup form is in view or a field in it
// is focused, same show/hide pattern as the experience-page booking bar.
(function () {
  var bar = document.getElementById('businessStickyBar');
  var hero = document.getElementById('intro');
  if (!bar || !hero) return;

  var target = document.getElementById('interested');
  var heroVisible = true, targetVisible = false, fieldFocused = false;

  function syncPadding() {
    var hidden = bar.classList.contains('is-hidden');
    document.body.style.paddingBottom = hidden ? '0px' : bar.getBoundingClientRect().height + 'px';
  }
  function render() {
    bar.classList.toggle('is-hidden', heroVisible || targetVisible || fieldFocused);
    syncPadding();
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      heroVisible = entries[0].isIntersecting;
      render();
    }, { threshold: 0 }).observe(hero);
    if (target) {
      new IntersectionObserver(function (entries) {
        targetVisible = entries[0].isIntersecting;
        render();
      }, { threshold: 0.01 }).observe(target);
    }
  }

  document.addEventListener('focusin', function (e) {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) { fieldFocused = true; render(); }
  });
  document.addEventListener('focusout', function (e) {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) { fieldFocused = false; render(); }
  });

  window.addEventListener('resize', syncPadding);
  render();
})();

// /for-business/ "Jump to" links: the browser scrolls to the section (smoothly, unless
// reduced motion is on) and updates the address; its heading takes focus, so keyboard
// and screen reader users carry on from there.
(function () {
  [].forEach.call(document.querySelectorAll('.jump a[href^="#"]'), function (a) {
    a.addEventListener('click', function () {
      var section = document.getElementById(a.getAttribute('href').slice(1));
      var heading = section && section.querySelector('h2[tabindex="-1"]');
      // After the browser's own jump, which would otherwise reset focus.
      if (heading) setTimeout(function () { heading.focus({ preventScroll: true }); }, 0);
    });
  });
})();

// The booking service for last-minute spots and the list (Ro, 15 Nov 2026): this Mac's
// local service when previewing, the test service on Cloudflare previews or with
// ?spots_test=1, the live one everywhere else.
function realdaysSpotsApi() {
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return 'http://127.0.0.1:8787';
  if (/\.(pages|workers)\.dev$/.test(location.hostname) || /[?&]spots_test=1(&|$)/.test(location.search)) return 'https://api-test.getrealdays.com';
  return 'https://api.getrealdays.com';
}

// Last-minute spots (Ro, 15 Nov 2026): the first rail on the homepage, from the booking
// service's public feed, GET /spots/live.json (soonest first, at most 12). The rail shows
// the live spots first, then the recurring discounts waiting for their next date (KEPT
// below, Ro, 22 Dec 2026), which also show with no live spots or no answer within 5 seconds. Each card opens the spot's own page on the booking service.
// Businesses type the class names, so every value goes in as text. Like the other rails it
// sits in #browseRails, so it hides while a filter is on.
// Ro, 15 Nov 2026: a "Last minute deal" pill on the photo, only when the business has
// cut the price (usual price above the spot price), and "3 places left" on each card
// (the business sets how many places it offers).
var SPOT_PILL = true;
var SPOT_PLACES_LEFT = true;
(function () {
  var section = document.getElementById('railSpotsSection'), grid = document.getElementById('railSpots');
  if (!section || !grid || !window.fetch || !window.URL) return;
  var api = realdaysSpotsApi(), origin = new URL(api).origin;
  // Links and photos only from the booking service itself.
  function own(u) {
    try { var x = new URL(u); return x.origin === origin ? x.href : null; } catch (e) { return null; }
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  // "$130" and "$170" become 130 and 170; anything unreadable counts as no discount.
  function amount(t) { var n = parseFloat(String(t || '').replace(/[^0-9.]/g, '')); return isFinite(n) ? n : null; }
  function discounted(s) { var p = amount(s.price), u = amount(s.usual_price); return p != null && u != null && u > p; }
  function card(s) {
    var href = own(s.url);
    if (!href || !s.class_name) return null;
    var a = el('a', 'card sc-card spot-card');
    a.href = s.kept ? '#join' : href;
    a.setAttribute('aria-label', s.class_name + (s.business_name ? ', ' + s.business_name : '') + (s.kept ? ', join the list to hear when booking opens' : ', last-minute spot'));
    var media = el('div', 'card__media');
    // The pill carries the session's date and time too (Ro, 15 Dec 2026).
    // The pill shows the session's date and time, not "Last minute deal" (Ro, 15 Dec 2026).
    var when0 = [s.day, s.time].filter(Boolean).join(', ');
    // A small discount icon sits before the date when the price is cut (Ro, 15 Dec 2026: "just put a little discount icon in them").
    if (SPOT_PILL && when0) {
      var pills = el('div', 'spot-pills'), pill = el('span', 'tag spot-pill');
      if (discounted(s)) pill.insertAdjacentHTML('afterbegin', '<svg class="spot-pill__icon" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="m15 9-6 6M9 9h.01M15 15h.01" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>');
      pill.appendChild(document.createTextNode(s.day || s.time));
      // The time drops off the pill on narrow cards, where "Save $X" needs the room; the line under the title still has it.
      if (s.day && s.time) pill.appendChild(el('span', 'spot-pill__time', ', ' + s.time));
      pills.appendChild(pill); media.appendChild(pills);
    }
    // What you save, top right on the photo (Ro, 27 Dec 2026).
    if (discounted(s)) media.appendChild(el('span', 'tag spot-save', 'Save $' + Math.round((amount(s.usual_price) - amount(s.price)) * 100) / 100));
    var photo = s.photo_url && own(s.photo_url);
    if (photo) {
      var img = el('img');
      img.src = photo; img.alt = s.class_name; img.loading = 'lazy'; img.decoding = 'async';
      img.style.cssText = 'display:block;width:100%;height:100%;object-fit:cover;';
      media.appendChild(img);
    }
    a.appendChild(media);
    var body = el('div', 'card__body');
    // No business name on the card: the title drops "at <business>", and the line under it is date, time and suburb (Ro, 15 Dec 2026).
    var title = s.business_name ? s.class_name.replace(new RegExp('\\s+(at|with)\\s+' + s.business_name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'), '') : s.class_name;
    body.appendChild(el('h3', 'card__title', title));
    body.appendChild(el('p', 'card__loc', [[s.day, s.time].filter(Boolean).join(', '), s.suburb].filter(Boolean).join(' · ')));
    if (s.opens) body.appendChild(el('p', 'label spot-left', s.opens));
    if (SPOT_PLACES_LEFT && s.places_left > 0) body.appendChild(el('p', 'label spot-left', s.places_left === 1 ? '1 place left' : s.places_left + ' places left'));
    var row = el('div', 'card__meta card__row'), price = el('p', 'card__price');
    // Price on the left, a Book button on the right, like Airbnb Experiences cards (Ro, 15 Dec 2026). The whole card is
    // the link, so the button is a styled span, not a second link.
    if (s.price) {
      price.appendChild(el('b', null, s.price));
      if (s.usual_price && s.usual_price !== s.price) { price.appendChild(document.createTextNode(' ')); price.appendChild(el('s', null, s.usual_price)); }
      price.appendChild(el('span', 'spot-card__per', ' per person'));
    }
    row.appendChild(price);
    row.appendChild(el('span', 'btn--primary spot-card__book', s.kept ? 'Join the list' : 'Book'));
    body.appendChild(row);
    // Staggered prices (Ro, 16 Nov 2026): the feed's price is the one in force now, and
    // next_drop is a short line such as "Drops to $110 at 8am Sat" (null when no drop is to come).
    if (s.next_drop) {
      var drop = el('p', 'card__loc spot-drop', s.next_drop);
      drop.style.cssText = 'text-align:right;margin-top:4px;';
      body.appendChild(drop);
    }
    a.appendChild(body);
    return a;
  }

  // Recurring discounts stay up between dates (Ro, 22 Dec 2026: "all of last weeks last min discounts need to be kept up
  // on the website", "these are reoccuring"). Each one shows its next date and when booking opens; the card opens the
  // list sign-up, because that date can't be booked yet. As soon as the date is live in the feed, the live card with
  // its Book button takes its place (same business, same weekday). The dates match the weekly sessions waiting in the
  // booking service (scheduled_spots), which go on sale KEPT_OPENS_HOURS before the start: if a business stops, changes
  // or adds dates there, change them here too. With no first date, the card says the next date is to be announced.
  var KEPT_OPENS_HOURS = 176; // a week and 8 hours ahead, so the next date opens before this week's closes (Ro, 22 Dec 2026: "keep them always on")
  var KEPT = [
    { business: 'Polly Bar', name: 'Cocktail Making Class', suburb: 'Fitzroy', price: '$70', usual: '$85', photo: '6/dlkRUmcVXfzPPdpG3k0g.jpg', first: '2027-01-07T18:00+11:00', last: '2027-03-11T18:00+11:00' },
    { business: 'Polly Bar', name: 'Cocktail Making Class', suburb: 'Fitzroy', price: '$70', usual: '$85', photo: '6/26dxwc8nnRflzwF8SpFE.webp', first: '2027-01-09T17:00+11:00', last: '2027-03-13T17:00+11:00' },
    { business: 'Diana Ceramic', name: 'Mud and Merlot: beginners wheel throwing', suburb: 'Brunswick', price: '$113', usual: '$134', photo: '12/I29Ug7hWezNH5C2mx55V.jpg', first: '2027-01-01T18:30+11:00', last: '2027-03-12T18:30+11:00' },
    { business: 'Diana Ceramic', name: 'Mud and Merlot: beginners wheel throwing', suburb: 'Burwood', price: '$113', usual: '$134', photo: '12/O31mIHASBxtSa0bqYh6Y.jpg', first: '2027-01-02T16:00+11:00', last: '2027-03-13T16:00+11:00' },
    { business: 'House of Windsor Studios', name: 'Sculpt, Cast & Wear: two-day silver jewellery workshop', suburb: 'Windsor', price: '$396', usual: '$495', photo: '11/SFjrGIFGIEfnXpUGucLn.jpg' }
  ];
  function melb(ms, o) {
    o.timeZone = 'Australia/Melbourne';
    var out = {};
    new Intl.DateTimeFormat('en-AU', o).formatToParts(ms).forEach(function (x) { out[x.type] = x.value; });
    return out;
  }
  function keptDay(ms) { var d = melb(ms, { weekday: 'short', day: 'numeric', month: 'short' }); return d.weekday.slice(0, 3) + ' ' + d.day + ' ' + d.month.slice(0, 3); }
  function keptTime(ms) { var d = melb(ms, { hour: 'numeric', minute: '2-digit', hour12: true }); return d.hour + (d.minute === '00' ? '' : ':' + d.minute) + d.dayPeriod.toLowerCase().replace(/[^apm]/g, ''); }
  // The recurring discounts with no live date, soonest first. A date whose booking has already opened belongs to the
  // feed (it is live, full or closed), so the card moves on to the date after it.
  function keptSpots(live, now) {
    var WEEK = 7 * 864e5;
    return KEPT.map(function (k) {
      var start = k.first ? Date.parse(k.first) : null, last = k.last ? Date.parse(k.last) : null, opens = KEPT_OPENS_HOURS * 36e5;
      var weekday = start ? keptDay(start).slice(0, 3) : null;
      if (live.some(function (s) { return s.business_name === k.business && (!weekday || String(s.day || '').slice(0, 3) === weekday); })) return null;
      while (start && start - opens <= now) start += WEEK;
      if (start && start > last) start = null;
      return {
        kept: true, at: start || Infinity, class_name: k.name, business_name: k.business, suburb: k.suburb, price: k.price, usual_price: k.usual,
        url: api + '/', photo_url: api + '/spots/photo/' + k.photo, day: start ? keptDay(start) : null, time: start ? keptTime(start) : null,
        opens: start ? 'Booking opens ' + keptTime(start - opens) + ' ' + keptDay(start - opens) : 'Next date to be announced'
      };
    }).filter(Boolean).sort(function (a, b) { return a.at === b.at ? 0 : a.at - b.at; });
  }

  function show(data) {
    var biz = section.getAttribute('data-business');
    var live = data.spots.filter(function (s) { return !biz || s.business_name === biz; });
    var kept = keptSpots(data.spots, Date.now()).filter(function (s) { return !biz || s.business_name === biz; });
    var cards = live.map(card).filter(Boolean), keptCards = kept.map(card).filter(Boolean);
    // Nothing to book right now: the sign-up box takes the spots' place, and the recurring cards lead to it (Ro, 22 Dec 2026).
    var box = document.getElementById('spotsJoin');
    if (!cards.length && !keptCards.length && (!box || biz)) return;
    if (box && !cards.length && !biz) {
      box.hidden = false;
      keptCards.forEach(function (c) { c.setAttribute('href', '#spotsJoin'); });
    }
    cards.concat(keptCards).forEach(function (c) { grid.appendChild(c); });
    var total = biz ? cards.length : Math.max(+data.count || 0, cards.length);
    var countEl = document.getElementById('railSpotsCount');
    // Only a page with this element shows a count, and only when every card can be booked (no "to book now": Ro, 27 Dec 2026).
    if (countEl) countEl.textContent = !total || keptCards.length ? '' : total === 1 ? '1 spot' : total + ' spots';
    var all = document.getElementById('railSpotsAll'), list = own(data.list_url);
    if (all && list && total > cards.length) { all.href = list; all.hidden = false; }
    section.hidden = false;
    var soon = document.getElementById('railSoonSection'); if (soon) soon.hidden = true;
  }

  // No answer in 5 seconds, or a failed fetch: the recurring discounts still show.
  var done = false;
  var ctrl = window.AbortController ? new AbortController() : null;
  function finish(data) {
    if (done) return;
    done = true;
    clearTimeout(timer);
    show(data && Array.isArray(data.spots) ? data : { spots: [], count: 0 });
  }
  var timer = setTimeout(function () { finish(null); if (ctrl) ctrl.abort(); }, 5000);
  fetch(api + '/spots/live.json', ctrl ? { signal: ctrl.signal } : {})
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(finish, function () { finish(null); });
})();

// "Get last-minute spots first" (Ro, 15 Nov 2026): posts the email to the booking
// service's list, POST /subscribe with { email }. Without JavaScript the form posts as a
// normal form and the booking service answers with its own page.
// Meta (Ro, 17 Nov 2026): when someone new joins, the Pixel sends Subscribe and the booking
// service sends the same event (same id) through the Conversions API, so the list ads can
// optimise for sign-ups. Only real visitors on getrealdays.com (not team visits); the browser
// sends Meta no email, only the event id and Meta's own cookies go to the booking service.
(function () {
  var forms = document.querySelectorAll('form[data-subscribe]');
  if (!forms.length || !window.fetch) return;
  var api = realdaysSpotsApi();
  function listEventId() {
    var team = false;
    try { team = new URLSearchParams(location.search).get('team') === '1' || sessionStorage.getItem('th_team') === '1'; } catch (e) {}
    if (team || !/(^|\.)getrealdays\.com$/.test(location.hostname)) return null;
    var r = window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
    return 'subscribe-' + r.replace(/[^A-Za-z0-9-]/g, '');
  }
  // The ad's tags (Ro, 17 Nov 2026), kept for the visit so a sign-up on a later page still
  // counts for the ad that brought the visitor; the booking service saves them with a new member.
  function adTags() {
    var here = new URLSearchParams(location.search), t = {}, got = false;
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'].forEach(function (k) { var x = here.get(k); if (x) { t[k] = x.slice(0, 200); got = true; } });
    try {
      if (got) sessionStorage.setItem('rd_list_src', JSON.stringify(t));
      else t = JSON.parse(sessionStorage.getItem('rd_list_src') || 'null');
    } catch (e) {}
    return t && typeof t === 'object' && Object.keys(t).length ? t : null;
  }
  var tags = adTags();
  function cookie(name) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : null;
  }
  function pixel() {
    var a = [].slice.call(arguments);
    if (window.RealDaysPixel) window.RealDaysPixel.apply(null, a);
    else (window._rdpx = window._rdpx || []).push(a);
  }
  [].forEach.call(forms, function (form) {
    form.action = api + '/subscribe';
    var input = form.querySelector('input[type="email"]'), status = form.querySelector('.form-status'), btn = form.querySelector('button[type="submit"]');
    function say(t) { if (status) status.textContent = t; }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = (input.value || '').trim();
      if (!email || !input.checkValidity()) { say('Check the email address and try again.'); input.focus(); return; }
      btn.disabled = true;
      say('Sending...');
      var payload = { email: email }, eventId = listEventId();
      if (tags) payload.source = tags;
      if (eventId) {
        payload.event_id = eventId;
        payload.page = location.origin + location.pathname;
        var fbp = cookie('_fbp'), fbc = cookie('_fbc');
        if (fbp) payload.fbp = fbp;
        if (fbc) payload.fbc = fbc;
      }
      fetch(api + '/subscribe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
        .then(function (r) {
          if (r.status === 200 || r.status === 201) {
            say("You're on the list."); input.value = '';
            // Meta Subscribe (Ro, 17 Nov 2026), only for someone new to the list (201, not 200).
            if (r.status === 201 && eventId) pixel('track', 'Subscribe', { content_name: 'last-minute-list' }, eventId);
          }
          else if (r.status === 400) say('Check the email address and try again.');
          else if (r.status === 429) say('Please try again in a few minutes.');
          else say("That didn't send. Try again.");
        })
        .catch(function () { say("That didn't send. Try again."); })
        .then(function () { btn.disabled = false; });
    });
  });
})();


// Last-minute spots sign-up on /for-business/ (Ro, 16 Nov 2026): posts the business's
// details to the booking service's POST /auth/signup with spots: true and plan: 'lite', the
// same short sign-up as /dashboard/signup?lite=1 (Ro, 17 Nov 2026), and the booking service
// emails a login link. The ad tags on this page (or "getrealdays / site / for-business" when
// there are none) go with it, so sign-ups from this page can be counted. When the booking
// service asks for its person check (Turnstile, which only runs on its own pages) or can't
// be reached, the business carries on there with the form filled in. The details go after
// the # so they never reach a server log, and the dashboard clears them on arrival.
(function () {
  var form = document.querySelector('form[data-spots-signup]');
  if (!form || !window.fetch) return;
  var api = realdaysSpotsApi();
  var here = new URLSearchParams(location.search), source = {};
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'].forEach(function (k) { var x = here.get(k); if (x) source[k] = x.slice(0, 200); });
  if (!source.utm_source) source = { utm_source: 'getrealdays', utm_medium: 'site', utm_campaign: 'for-business' };
  var pageQ = new URLSearchParams(source);
  pageQ.set('lite', '1');
  var signupPage = api + '/dashboard/signup?' + pageQ.toString();
  form.action = api + '/dashboard/signup';
  var login = form.querySelector('[data-spots-login]');
  if (login) login.href = api + '/dashboard/login';
  var status = form.querySelector('.form-status'), btn = form.querySelector('button[type="submit"]');
  var fields = form.querySelectorAll('[data-field]');
  // Each step of the sign-up (Ro, 1 Jan 2027: "Can you implement some analytics on this sign-up process?"): told to
  // Google Analytics and Clarity as biz_form_*, and kept in the booking service's own records (POST /signup/track)
  // under a random visitor id, so a business that stops can be found later. Only the step's name and one short
  // word go (which field, which answer), never anything typed. Nothing for team visits or previews.
  var stepTeam = false, stepVisitor = null, stepsSent = {};
  try { stepTeam = here.get('team') === '1' || sessionStorage.getItem('th_team') === '1'; } catch (e) {}
  stepTeam = stepTeam || /\.(pages|workers)\.dev$/.test(location.hostname);
  try { stepVisitor = localStorage.getItem('th_demo_visitor'); } catch (e) {}
  if (!stepVisitor || !/^[A-Za-z0-9-]{8,64}$/.test(stepVisitor)) {
    stepVisitor = (window.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^A-Za-z0-9-]/g, '');
    try { localStorage.setItem('th_demo_visitor', stepVisitor); } catch (e) {}
  }
  function step(name, detail, once) {
    if (stepTeam || (once && stepsSent[name])) return;
    stepsSent[name] = true;
    detail = String(detail || '').replace(/[^a-z0-9._-]/gi, '').slice(0, 60);
    try { if (window.gtag) window.gtag('event', 'biz_' + name, detail ? { detail: detail } : {}); } catch (e) {}
    try { if (window.clarity) window.clarity('event', 'biz_' + name); } catch (e) {}
    try {
      fetch(api + '/signup/track', { method: 'POST', headers: { 'content-type': 'text/plain;charset=UTF-8' }, keepalive: true,
        body: JSON.stringify({ step: name, detail: detail, visitor: stepVisitor, source: source.utm_campaign || source.utm_source || '' }) }).catch(function () {});
    } catch (e) {}
  }
  step('form_view', location.pathname === '/for-business/' ? 'for-business' : 'home', true);
  if (window.IntersectionObserver) {
    var seen = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { step('form_seen', '', true); seen.disconnect(); } }, { threshold: 0.5 });
    seen.observe(form);
  }
  form.addEventListener('focusin', function (e) { var f = e.target && e.target.getAttribute && e.target.getAttribute('data-field'); if (f && f !== 'company_url') step('form_start', f, true); });
  function say(t) { status.textContent = t; }
  function clearErrors() { [].forEach.call(form.querySelectorAll('[data-err]'), function (el) { el.textContent = ''; }); }
  function values() {
    var v = {};
    [].forEach.call(fields, function (el) { v[el.getAttribute('data-field')] = (el.value || '').trim(); });
    return v;
  }
  function carryOn(v, why) {
    step('form_handoff');
    var q = new URLSearchParams();
    ['business_name', 'name', 'email', 'website', 'auto_hours', 'auto_off'].forEach(function (k) { if (v[k]) q.set(k, v[k]); });
    say(why);
    setTimeout(function () { location.href = signupPage + '#' + q.toString(); }, 1200);
  }
  var autoWhen = form.querySelector('[data-field="auto_hours"]'), autoOff = form.querySelector('[data-field="auto_off"]');
  if (autoWhen && autoOff) {
    var syncAuto = function () { autoOff.disabled = autoWhen.value === 'off'; };
    autoWhen.addEventListener('change', syncAuto);
    syncAuto();
  }
  // A message goes as soon as its field is filled or ticked, typed or autofilled (Ro's screenshot, 2 Jan 2027:
  // both messages still showed over a filled email and a ticked box).
  function clearOne(e) {
    var el = e.target, f = el && el.getAttribute && el.getAttribute('data-field');
    if (!f) return;
    var err = form.querySelector('[data-err="' + f + '"]');
    if (err) err.textContent = '';
    if (el.type === 'checkbox') el.style.outline = '';
  }
  form.addEventListener('input', clearOne);
  form.addEventListener('change', clearOne);
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    clearErrors();
    var v = values();
    var first = null;
    [].forEach.call(fields, function (el) {
      if (el.required && !el.checkValidity()) {
        var err = form.querySelector('[data-err="' + el.getAttribute('data-field') + '"]');
        if (err) err.textContent = el.validity.typeMismatch ? 'Check this and try again.' : el.type === 'checkbox' ? '' : el.tagName === 'SELECT' ? 'Choose one to sign up.' : 'Add this to sign up.';
        // The terms tick gets an outline, no words (Ro, 2 Jan 2027: "You don't need to say tick this to sign up").
        if (el.type === 'checkbox') el.style.outline = '2px solid currentColor', el.style.outlineOffset = '2px';
        first = first || el;
      }
    });
    // The website (one-pager, Ro, 4 Dec 2026): the booking service keeps it and the dashboard
    // fills in the business's details from it. It needs at least a dot, like yourbusiness.com.au.
    var site = form.querySelector('[data-field="website"]');
    if (!first && site && site.required && !/\S+\.\S+/.test(v.website || '')) {
      var siteErr = form.querySelector('[data-err="website"]');
      if (siteErr) siteErr.textContent = 'Add your website, like yourbusiness.com.au.';
      first = site;
    }
    if (first) { step('form_invalid', first.getAttribute('data-field')); say(''); first.focus(); return; }
    var body = { business_name: v.business_name, name: v.name, email: v.email, company_url: v.company_url, spots: true, plan: 'lite', source: source };
    if (!stepTeam) body.visitor = stepVisitor;
    // The hidden field only a bot should fill (company_url): a phone's autofill can fill it too, and the booking
    // service then answers as if it worked and does nothing (Ro's own sign-up, 2 Jan 2027: no email). A real press
    // of the button is a trusted event, so its hidden field is not sent; a script's submit still is.
    var trapFilled = !!v.company_url;
    if (e.isTrusted && trapFilled) body.company_url = '';
    step('form_submit', trapFilled ? (e.isTrusted ? 'autofill' : 'trap') : '');
    // The short form on /for-business/ (Ro, 31 Dec 2026) asks only for the website, the booking link and an email: the
    // booking service's quick sign-up names the business from its website, to fix on the next screen.
    // Pressing the button agrees to the business terms, as the line beside it says, so no later screen asks.
    if (!form.querySelector('[data-field="business_name"]')) { body.quick = true; body.agree = true; delete body.business_name; delete body.name; }
    // The terms tick above the button (1 Jan 2027): required, so a sign-up that gets here has agreed.
    var tickBox = form.querySelector('[data-field="agree"]');
    if (tickBox) body.agree = tickBox.checked === true;
    if (v.website) body.website = v.website;
    // An optional calendar link (Ro, 13 Dec 2026): read for classes instead of the website.
    if (v.calendar) body.calendar = v.calendar;
    // Fill spare places automatically (Ro, 9 Dec 2026): a standing rule, sent as auto_list. The booking service stores and runs it once its side is built.
    if (v.auto_hours === 'off') body.auto_list = null;
    else if (v.auto_hours) body.auto_list = { hours_before: Number(v.auto_hours), percent_off: Number(v.auto_off) };
    btn.disabled = true;
    say('Sending...');
    fetch(api + '/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { status: r.status, data: d }; }); })
      .then(function (r) {
        btn.disabled = false;
        var d = r.data || {};
        step(r.status === 201 ? 'form_ok' : r.status === 200 ? 'form_known' : 'form_failed', r.status === 201 || r.status === 200 ? '' : (d.error || String(r.status)));
        // A new business (201) may get a one-time continue_url that logs them straight into
        // their class page, the confirm email arriving in the background (Business platform,
        // 17 Nov 2026). Only follow it to the booking service's own address.
        if (r.status === 201 && typeof d.continue_url === 'string') {
          try {
            if (new URL(d.continue_url).origin === new URL(api).origin) { say('Signed up. Taking you to add your class...'); location.href = d.continue_url; return; }
          } catch (e) {}
        }
        if (r.status === 200 || r.status === 201) {
          form.classList.add('is-sent');
          // 201: a new business. 200: the email already has an account, so the booking service
          // sent a login link and says so in its own careful words.
          say(r.status === 201 ? "You're signed up. Check your email for a link to log in and add your class. It works for 24 hours." : "Check your inbox and spam for sign up verification. If that address has a RealDays account, you can use this link to login. It works for 15 minutes."); // Ro's words, 2 Jan 2027
          status.setAttribute('tabindex', '-1');
          status.focus();
          return;
        }
        if (d.error === 'check_failed') return carryOn(v, 'One more step. Taking you to our sign-up page to finish...');
        if (r.status === 400 && d.problems) {
          var firstBad = null;
          Object.keys(d.problems).forEach(function (k) {
            var err = form.querySelector('[data-err="' + k + '"]');
            if (err) err.textContent = d.problems[k];
            firstBad = firstBad || form.querySelector('[data-field="' + k + '"]');
          });
          say('Please check the form.');
          if (firstBad) firstBad.focus();
          return;
        }
        if (r.status === 429) return say('Too many tries. Please try again in a few minutes.');
        say(d.message || "That didn't send. Please try again.");
      })
      .catch(function () { btn.disabled = false; step('form_failed', 'no_answer'); carryOn(v, "We couldn't reach our sign-up. Taking you to the sign-up page..."); });
  });
})();

// Homepage visits, one per page load, sent to the Worker's count (POST /site/track). No
// personal data: a random id and a host name. Nothing for team visits (?team=1, remembered
// for the session), the same rule and the same visitor id as the listing pages.
(function () {
  if (location.pathname !== '/' && location.pathname !== '/index.html') return;
  var q = new URLSearchParams(location.search);
  var team = q.get('team') === '1';
  try { if (team) sessionStorage.setItem('th_team', '1'); team = team || sessionStorage.getItem('th_team') === '1'; } catch (e) {}
  // Cloudflare previews (*.pages.dev, *.workers.dev) are team visits too.
  if (team || /\.(pages|workers)\.dev$/.test(location.hostname)) return;
  var visitor = null;
  try { visitor = localStorage.getItem('th_demo_visitor'); } catch (e) {}
  if (!visitor || !/^[A-Za-z0-9-]{8,64}$/.test(visitor)) {
    visitor = (window.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^A-Za-z0-9-]/g, '');
    try { localStorage.setItem('th_demo_visitor', visitor); } catch (e) {}
  }
  var source = q.get('utm_source');
  if (!source || !/^[a-z0-9._-]{1,100}$/i.test(source)) {
    source = 'direct';
    try { if (document.referrer) { var h = new URL(document.referrer).hostname; if (h && h !== location.hostname) source = h; } } catch (e) {}
  }
  var api = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://127.0.0.1:8787' : 'https://api-test.getrealdays.com';
  try {
    fetch(api + '/site/track', { method: 'POST', headers: { 'content-type': 'text/plain;charset=UTF-8' }, keepalive: true,
      body: JSON.stringify({ page: 'home', visitor: visitor, source: source.toLowerCase() }) }).catch(function () {});
  } catch (e) {}
})();

// Meta Pixel (Ro, 13 Nov 2026): assets/meta-pixel.js decides whether it runs (real visitors,
// customer pages on getrealdays.com only) and sends the events. Loaded once, after the page.
(function () {
  if (window.RealDaysPixel || document.querySelector('script[data-rd-pixel]')) return;
  var s = document.createElement('script');
  s.src = '/assets/meta-pixel.js?v=1';
  s.async = true;
  s.setAttribute('data-rd-pixel', '');
  document.head.appendChild(s);
})();
