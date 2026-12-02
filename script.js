// Complete Speech Therapy Resource Kit: two carousels with real PDF pages (never cropped or stretched),
// countdown timer, dynamic "today only" date, lightbox viewer, and checkout links + tracking with URL param forwarding.
const PAGE = window.PAGE_DATA || {};
const names = PAGE.previews || [];
const mapTitles = PAGE.previewTitles || [];

function fill(box, list, cls) {
  if (!box || !list.length) return;
  [...list, ...list].forEach((src, index) => {
    const item = document.createElement('div');
    item.className = cls;
    if (index >= list.length) item.setAttribute('aria-hidden', 'true');
    const n = Number((src.match(/map-(\d+)/) || [0, 0])[1]) - 1;
    item.innerHTML = '<a target="_blank" rel="noopener"><img decoding="async" loading="eager"></a>';
    const link = item.querySelector('a');
    link.href = src;
    if (index >= list.length) link.tabIndex = -1;
    const img = item.querySelector('img');
    img.src = src;
    img.alt = (mapTitles[n] || '') + ' — ' + (PAGE.previewAltSuffix || 'preview');
    link.setAttribute('aria-label', (PAGE.openLabel || 'Open') + ': ' + img.alt);
    box.appendChild(item);
  });
}

// Two carousels, never the same pages: even picks on top, odd picks on bottom, so both display every module
fill(document.querySelector('[data-cards="top"]'), names.filter((_, i) => i % 2 === 0), 'marquee-item');
fill(document.querySelector('[data-cards="bottom"]'), names.filter((_, i) => i % 2 === 1).length ? names.filter((_, i) => i % 2 === 1) : names, 'learn-marquee-item');

// Top bar 15:00 countdown timer, persisted across visits
(function () {
  const key = 'offer_countdown_time', full = 900;
  let left = 0;
  try { left = parseInt(localStorage.getItem(key), 10); } catch (error) {}
  if (isNaN(left) || left <= 0) left = full;
  const box = document.getElementById('topTimer');
  const show = () => {
    if (box) box.textContent = String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0');
  };
  show();
  setInterval(() => {
    left -= 1;
    if (left <= 0) left = full;
    try { localStorage.setItem(key, left); } catch (error) {}
    show();
  }, 1000);
})();

// Dynamic "today only" date formatted in page language
const dateBox = document.getElementById('current-date');
if (dateBox) {
  try {
    dateBox.textContent = new Date().toLocaleDateString(window.PAGE_LANG || 'en-US', {day: 'numeric', month: 'long', year: 'numeric'});
  } catch (error) {
    dateBox.remove();
  }
}

// Tracking & redirects: GTM + Meta Pixel, redirecting via window.location.href with window.location.search params forwarded.
const INITIAL_SEARCH = window.location.search || '';
const PREVIEW_IMG_RE = /\.(webp|png|jpe?g|gif|avif)(\?.*)?$/i;

function isCheckoutUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const url = new URL(value.trim());
    return (url.protocol === 'https:' || url.protocol === 'http:') && !!url.hostname;
  } catch (error) {
    return false;
  }
}

function isNavigableRedirectHref(href) {
  if (typeof href !== 'string') return false;
  const trimmed = href.trim();
  if (!trimmed || trimmed === '#' || trimmed.startsWith('#')) return false;
  if (/^(javascript|mailto|tel|data|blob):/i.test(trimmed)) return false;
  if (PREVIEW_IMG_RE.test(trimmed)) return false;
  return true;
}

function buildUrlWithSearchParams(destination) {
  if (!isNavigableRedirectHref(destination)) return destination;
  const currentSearch = window.location.search || INITIAL_SEARCH;
  if (!currentSearch || currentSearch === '?') return destination.trim();
  try {
    const targetUrl = new URL(destination.trim(), window.location.href);
    const currentParams = new URLSearchParams(currentSearch);
    const protectedKeys = new Set(['checkoutMode', 'off']);
    const seenIncoming = new Set();
    currentParams.forEach((value, key) => {
      if (protectedKeys.has(key) && targetUrl.searchParams.has(key)) return;
      if (!seenIncoming.has(key)) {
        targetUrl.searchParams.delete(key);
        seenIncoming.add(key);
      }
      targetUrl.searchParams.append(key, value);
    });
    return targetUrl.toString();
  } catch (error) {
    const cleanSearch = currentSearch.replace(/^\?/, '');
    if (!cleanSearch) return destination.trim();
    const trimmed = destination.trim();
    const hashIndex = trimmed.indexOf('#');
    const base = hashIndex === -1 ? trimmed : trimmed.slice(0, hashIndex);
    const hash = hashIndex === -1 ? '' : trimmed.slice(hashIndex);
    const separator = base.indexOf('?') === -1 ? '?' : '&';
    return base + separator + cleanSearch + hash;
  }
}

function redirectWithSearchParams(destination) {
  const finalUrl = buildUrlWithSearchParams(destination);
  if (finalUrl && isNavigableRedirectHref(finalUrl)) {
    window.location.href = finalUrl;
  }
}

window.buildUrlWithSearchParams = buildUrlWithSearchParams;
window.redirectWithSearchParams = redirectWithSearchParams;

const checkoutButtons = [...document.querySelectorAll('[data-checkout]')];
checkoutButtons.forEach(a => {
  const configured = window.CHECKOUT_LINKS && window.CHECKOUT_LINKS[a.dataset.checkout];
  // Empty values and placeholders must not overwrite a real link edited in HTML.
  const baseHref = isCheckoutUrl(configured) ? configured.trim() : (a.getAttribute('href') || '').trim();
  if (isCheckoutUrl(baseHref)) {
    a.href = buildUrlWithSearchParams(baseHref);
  }
  a.removeAttribute('target');
  a.removeAttribute('rel');
});

document.querySelectorAll('a[href]').forEach(a => {
  if (a.hasAttribute('data-checkout') || a.hasAttribute('download')) return;
  const rawHref = a.getAttribute('href') || '';
  if (!isNavigableRedirectHref(rawHref)) return;
  a.href = buildUrlWithSearchParams(rawHref);
  a.removeAttribute('target');
  a.removeAttribute('rel');
});

function trackInitiateCheckout(button, onComplete) {
  const eventId = window.crypto && typeof window.crypto.randomUUID === 'function'
    ? window.crypto.randomUUID()
    : `checkout_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const payload = {
    content_name: PAGE.productName || document.title,
    content_ids: [`${PAGE.productId || 'product'}_${button.dataset.checkout}`],
    content_type: 'product',
    num_items: 1,
    value: Number(button.dataset.value),
    currency: button.dataset.currency || 'USD',
    plan: button.dataset.checkout,
    plan_name: button.dataset.planName
  };
  let pixelFired = false;
  if (typeof window.fbq === 'function' && (!window.TRACKING_CONFIG || window.TRACKING_CONFIG.sendMetaDirect !== false)) {
    try {
      window.fbq('track', 'InitiateCheckout', {
        content_name: payload.content_name,
        content_ids: payload.content_ids,
        content_type: payload.content_type,
        num_items: payload.num_items,
        value: payload.value,
        currency: payload.currency
      }, {eventID: eventId});
      pixelFired = true;
    } catch (error) {}
  }
  const finishNavigation = typeof onComplete === 'function'
    ? () => {
        if (pixelFired) {
          window.setTimeout(onComplete, 250);
        } else {
          onComplete();
        }
      }
    : undefined;
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: 'initiate_checkout',
      event_id: eventId,
      ...payload,
      eventCallback: finishNavigation,
      eventTimeout: 700
    });
  } catch (error) {
    // Fallback timer handles navigation when GTM is unavailable.
  }
  try {
    window.dispatchEvent(new CustomEvent('initiate_checkout', {detail: {...payload, event_id: eventId}}));
  } catch (error) {}
  return eventId;
}
window.trackInitiateCheckout = trackInitiateCheckout;

const lastCheckoutClick = new WeakMap();
document.addEventListener('click', event => {
  const link = event.target.closest && event.target.closest('a');
  if (!link) return;
  const href = (link.getAttribute('href') || '').trim();
  if (link.hasAttribute('data-checkout')) {
    const now = Date.now();
    const last = lastCheckoutClick.get(link);
    if (last !== undefined && now - last < 600) {
      event.preventDefault();
      return;
    }
    lastCheckoutClick.set(link, now);
    const configured = window.CHECKOUT_LINKS && window.CHECKOUT_LINKS[link.dataset.checkout];
    const baseHref = isCheckoutUrl(configured) ? configured.trim() : href;
    const finalHref = isNavigableRedirectHref(baseHref) ? buildUrlWithSearchParams(baseHref) : '';
    if (finalHref) {
      link.href = finalHref;
    } else {
      event.preventDefault();
    }
    const normalClick = !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0;
    let navigate;
    if (normalClick && finalHref && !link.hasAttribute('download')) {
      event.preventDefault();
      let navigated = false;
      navigate = () => {
        if (navigated) return;
        navigated = true;
        window.location.href = buildUrlWithSearchParams(finalHref);
      };
      window.setTimeout(navigate, 700);
    }
    trackInitiateCheckout(link, navigate);
    return;
  }
  if (href.startsWith('#')) {
    event.preventDefault();
    const target = document.getElementById(href.slice(1));
    if (target) target.scrollIntoView({behavior: 'smooth'});
    return;
  }
  if (!event.defaultPrevented && !link.hasAttribute('download') && isNavigableRedirectHref(href)) {
    const finalHref = buildUrlWithSearchParams(href);
    link.href = finalHref;
    const normalClick = !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0;
    if (normalClick) {
      event.preventDefault();
      window.location.href = finalHref;
    }
  }
});

// ===== Carousels & same-page lightbox viewer (consistent across desktop & mobile) =====
(function () {
  const IMG = /\.(webp|png|jpe?g|gif|avif)(\?.*)?$/i;
  const boxes = new Set();
  const add = el => { if (el && el.nodeType === 1 && el !== document.body && el !== document.documentElement) boxes.add(el); };
  document.querySelectorAll('.marquee,.learn-marquee,.dep-marquee,.car-outer,.gallery-track,[data-cards]').forEach(el => add(el.matches('[data-cards]') ? el.parentElement : el));
  document.querySelectorAll('*').forEach(el => {
    const name = getComputedStyle(el).animationName;
    if (name && name !== 'none' && /marquee|scroll|loop/i.test(name) && el.parentElement && !/^(HTML|BODY)$/.test(el.parentElement.tagName)) add(el.parentElement);
  });
  [...boxes].forEach(b => { if ([...boxes].some(o => o !== b && o.contains(b))) boxes.delete(b); });

  const states = [];
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { e.target._ltfVisible = e.isIntersecting; }), {rootMargin: '200px'}) : null;
  boxes.forEach(box => {
    const anim = [...box.querySelectorAll('*')].find(el => { const n = getComputedStyle(el).animationName; return n && n !== 'none'; });
    const reverse = !!box.querySelector('.reverse,.animate-marquee-reverse') ||
      (anim && /reverse/i.test(getComputedStyle(anim).animationName + ' ' + getComputedStyle(anim).animationDirection));
    box.classList.add('ltf-marquee');
    box.querySelectorAll('img').forEach(img => { img.loading = 'eager'; img.decoding = 'async'; });
    box.querySelectorAll('[class*="track"],[class*="marquee"],.flex').forEach(t => { t.style.animation = 'none'; t.style.transform = 'none'; });
    const track = [...box.children].find(c => c.children.length > 1) || box;
    if (track !== box) { track.style.animation = 'none'; track.style.transform = 'none'; track.style.width = 'max-content'; track.style.maxWidth = 'none'; }
    const kids = [...track.children];
    const sig = el => (el.querySelector('img') ? el.querySelector('img').getAttribute('src') : '') || el.textContent.trim().slice(0, 80);
    const n = kids.length;
    const dup = n > 2 && n % 2 === 0 && sig(kids[0]) === sig(kids[n / 2]) && sig(kids[1]) === sig(kids[n / 2 + 1]);
    const st = {box, reverse, dup, pos: null, ours: 0, until: 0, dir: reverse ? -1 : 1};
    const hold = ms => { st.until = Date.now() + ms; };
    box.addEventListener('touchstart', () => hold(60000), {passive: true});
    box.addEventListener('touchend', () => hold(1800), {passive: true});
    box.addEventListener('touchcancel', () => hold(1800), {passive: true});
    box.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') hold(60000); }, {passive: true});
    box.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') hold(1500); }, {passive: true});
    box.addEventListener('mouseenter', () => hold(60000));
    box.addEventListener('mouseleave', () => hold(800));
    box.addEventListener('wheel', () => hold(1800), {passive: true});
    box.addEventListener('scroll', () => { if (Math.abs(box.scrollLeft - st.ours) > 2.5) { st.pos = box.scrollLeft; hold(1800); } }, {passive: true});
    box._ltfVisible = true;
    if (io) io.observe(box);
    states.push(st);
  });

  let last = null;
  const tick = now => {
    const dt = last === null ? 0 : Math.min(now - last, 64);
    last = now;
    const t = Date.now();
    states.forEach(st => {
      const box = st.box;
      const max = box.scrollWidth - box.clientWidth;
      if (max <= 4) return;
      const half = st.dup ? box.scrollWidth / 2 : 0;
      if (st.pos === null) st.pos = st.reverse && half ? half : box.scrollLeft;
      if (!box._ltfVisible || t < st.until || document.hidden || document.querySelector('.ltf-lb')) { st.pos = box.scrollLeft; return; }
      st.pos += st.dir * dt * 0.04;
      if (half) { if (st.pos >= half) st.pos -= half; if (st.pos < 0) st.pos += half; }
      else if (st.pos >= max) { st.pos = max; st.dir = -1; } else if (st.pos <= 0) { st.pos = 0; st.dir = 1; }
      st.ours = st.pos;
      box.scrollLeft = st.pos;
    });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  // Preview images open in an inline lightbox, never in another tab
  const isPreview = a => a && a.getAttribute && IMG.test(a.getAttribute('href') || '') &&
    (a.closest('.ltf-marquee') || a.matches('.map-link,.ipad-item') || a.getAttribute('target') === '_blank');
  const strip = () => document.querySelectorAll('a[target="_blank"]').forEach(a => { if (IMG.test(a.getAttribute('href') || '')) { a.removeAttribute('target'); a.removeAttribute('rel'); } });
  strip();
  let lb = null, list = [], at = 0, back = null;
  function show(i) {
    at = (i + list.length) % list.length;
    lb.querySelector('img').src = list[at].href;
    lb.querySelector('img').alt = list[at].alt;
    lb.querySelector('.ltf-lb-count').textContent = (at + 1) + ' / ' + list.length;
  }
  function close() { if (lb) { lb.remove(); lb = null; document.documentElement.style.overflow = ''; if (back) back.focus({preventScroll: true}); } }
  function open(a) {
    const seen = new Map();
    document.querySelectorAll('a[href]').forEach(x => {
      if (!isPreview(x)) return;
      const h = x.href;
      if (!seen.has(h)) seen.set(h, {href: h, alt: (x.querySelector('img') || {}).alt || ''});
    });
    list = [...seen.values()];
    const i = list.findIndex(x => x.href === a.href);
    back = a;
    lb = document.createElement('div');
    lb.className = 'ltf-lb';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.innerHTML = '<button type="button" class="ltf-lb-x" aria-label="Close">&times;</button>' +
      (list.length > 1 ? '<button type="button" class="ltf-lb-p" aria-label="Previous">&#10094;</button><button type="button" class="ltf-lb-n" aria-label="Next">&#10095;</button>' : '') +
      '<img alt=""><span class="ltf-lb-count"></span>';
    document.body.appendChild(lb);
    document.documentElement.style.overflow = 'hidden';
    show(Math.max(0, i));
    lb.addEventListener('click', e => {
      if (e.target.closest('.ltf-lb-p')) show(at - 1);
      else if (e.target.closest('.ltf-lb-n')) show(at + 1);
      else if (e.target.tagName !== 'IMG') close();
      else if (e.target.tagName === 'IMG' && list.length > 1) show(at + 1);
    });
    let x0 = null;
    lb.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, {passive: true});
    lb.addEventListener('touchend', e => {
      if (x0 === null || list.length < 2) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 50) show(at + (dx < 0 ? 1 : -1));
      x0 = null;
    }, {passive: true});
    lb.querySelector('.ltf-lb-x').focus();
  }
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!isPreview(a) || e.defaultPrevented && !a.closest('.ltf-marquee')) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) { e.preventDefault(); open(a); return; }
    e.preventDefault();
    open(a);
  }, true);
  document.addEventListener('keydown', e => {
    if (!lb) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(at - 1);
    if (e.key === 'ArrowRight') show(at + 1);
  });
})();
