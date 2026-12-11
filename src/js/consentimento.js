/*
  Nivium: aviso de cookies e consentimento (LGPD).
  O Meta Pixel só carrega depois que a pessoa clica em "Aceitar".
  A escolha fica no localStorage ("nivium-cookies") por 12 meses; depois, perguntamos de novo.
  Para reabrir o aviso: qualquer elemento com [data-cookie-prefs] ou window.niviumConsent.open().
*/
(function () {
  'use strict';
  var KEY = 'nivium-cookies';
  var VERSION = 1;
  var MAX_AGE = 365 * 24 * 60 * 60 * 1000;
  var PIXEL_ID = '1662759838639966';
  // resolve a política a partir do próprio script, para funcionar também em subpastas (ex.: /edificio-nivium/)
  var SELF = document.currentScript && document.currentScript.src;
  var POLICY = SELF ? new URL('../../privacidade.html#cookies', SELF).href : 'privacidade.html#cookies';

  function read() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!s || s.v !== VERSION || !s.at) return null;
      if (Date.now() - new Date(s.at).getTime() > MAX_AGE) return null;
      return s;
    } catch (e) { return null; }
  }
  function write(marketing) {
    var s = { v: VERSION, marketing: !!marketing, at: new Date().toISOString() };
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
    return s;
  }

  /* ---------- Meta Pixel, só com consentimento ---------- */
  var pixelOn = false;
  function loadPixel() {
    if (pixelOn) { if (window.fbq) window.fbq('consent', 'grant'); return; }
    pixelOn = true;
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', PIXEL_ID);
    window.fbq('track', 'PageView');
  }
  function revokePixel() {
    if (window.fbq) { try { window.fbq('consent', 'revoke'); } catch (e) {} }
    // apaga o cookie primário do Pixel neste domínio
    var host = location.hostname.replace(/^www\./, '');
    ['_fbp', '_fbc'].forEach(function (n) {
      document.cookie = n + '=; Max-Age=0; path=/';
      document.cookie = n + '=; Max-Age=0; path=/; domain=.' + host;
    });
  }

  /* ---------- aviso ---------- */
  var css = '' +
    '.nvc{position:fixed;left:clamp(12px,2.4vw,28px);bottom:clamp(12px,2.4vw,28px);z-index:2147483000;width:min(440px,calc(100vw - 24px));' +
    'background:#121210;color:#ece7de;border:1px solid rgba(236,231,222,.16);box-shadow:0 24px 60px -20px rgba(0,0,0,.6);' +
    'font:400 14px/1.55 "Helvetica Neue",Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;' +
    'opacity:0;transform:translateY(16px);transition:opacity .5s,transform .7s cubic-bezier(.16,1,.3,1)}' +
    '.nvc.on{opacity:1;transform:none}' +
    '.nvc *{box-sizing:border-box}' +
    // páginas com cursor customizado escondem a seta (cursor:none); dentro do aviso ela volta
    'html body .nvc,html body .nvc *{cursor:default!important}' +
    'html body .nvc a,html body .nvc button{cursor:pointer!important}' +
    '.nvc-in{padding:22px 22px 20px}' +
    '.nvc-k{display:flex;align-items:center;gap:10px;margin:0 0 10px;font-size:11px;font-weight:500;letter-spacing:.12em;text-transform:uppercase;color:#b89a6a}' +
    '.nvc-k::before{content:"";width:18px;height:1px;background:currentColor}' +
    '.nvc h2{margin:0 0 8px;font-weight:500;font-size:17px;line-height:1.25;letter-spacing:-.01em;color:#ece7de}' +
    '.nvc p{margin:0;color:rgba(236,231,222,.72)}' +
    '.nvc a{color:#ece7de;text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(236,231,222,.4)}' +
    '.nvc a:hover{text-decoration-color:#b89a6a}' +
    '.nvc-act{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:18px}' +
    '.nvc button{appearance:none;height:44px;padding:0 16px;border:0;cursor:pointer;font:500 14px/1 "Helvetica Neue",Helvetica,Arial,sans-serif;letter-spacing:.01em;transition:background-color .3s,color .3s,box-shadow .3s}' +
    '.nvc .nvc-yes{background:#ece7de;color:#0b0b0a}' +
    '.nvc .nvc-yes:hover{background:#fff}' +
    '.nvc .nvc-no{background:transparent;color:#ece7de;box-shadow:inset 0 0 0 1px rgba(236,231,222,.45)}' +
    '.nvc .nvc-no:hover{box-shadow:inset 0 0 0 1px #ece7de}' +
    '.nvc button:focus-visible,.nvc a:focus-visible{outline:2px solid #b89a6a;outline-offset:3px}' +
    '@media (max-width:560px){.nvc{left:12px;right:12px;bottom:12px;width:auto}.nvc-in{padding:18px 18px 16px}}' +
    '@media (prefers-reduced-motion:reduce){.nvc{transition:opacity .2s;transform:none}}';

  var box = null, lastFocus = null;
  function build() {
    if (box) return box;
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
    box = document.createElement('section');
    box.className = 'nvc';
    box.setAttribute('role', 'region');
    box.setAttribute('aria-labelledby', 'nvc-t');
    box.innerHTML =
      '<div class="nvc-in">' +
        '<span class="nvc-k">Privacidade</span>' +
        '<h2 id="nvc-t">Cookies só com a sua permissão</h2>' +
        '<p>Com o seu aceite, usamos o Meta Pixel para saber quais anúncios trazem visitas ao site. Recusar não muda nada na navegação. ' +
        '<a href="' + POLICY + '">Ler a política</a>.</p>' +
        '<div class="nvc-act">' +
          '<button type="button" class="nvc-no" data-nvc="0">Recusar</button>' +
          '<button type="button" class="nvc-yes" data-nvc="1">Aceitar</button>' +
        '</div>' +
      '</div>';
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-nvc]');
      if (b) choose(b.getAttribute('data-nvc') === '1');
    });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && read()) close();
    });
    document.body.appendChild(box);
    return box;
  }
  function open(focus) {
    build();
    box.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { box.classList.add('on'); }); });
    if (focus) {
      lastFocus = document.activeElement;
      var s = read();
      var b = box.querySelector(s && s.marketing ? '.nvc-yes' : '.nvc-no');
      if (b) b.focus({ preventScroll: true });
    }
  }
  function close() {
    if (!box) return;
    box.classList.remove('on');
    setTimeout(function () { if (box && !box.classList.contains('on')) box.hidden = true; }, 500);
    if (lastFocus && document.contains(lastFocus)) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
    lastFocus = null;
  }
  function choose(marketing) {
    var before = read();
    write(marketing);
    if (marketing) loadPixel();
    else if (before && before.marketing) revokePixel();
    close();
    document.dispatchEvent(new CustomEvent('nivium:consent', { detail: { marketing: marketing } }));
  }

  /* ---------- início ---------- */
  var saved = read();
  if (saved && saved.marketing) loadPixel();

  function init() {
    if (!saved) open(false);
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-cookie-prefs]');
      if (!t) return;
      e.preventDefault();
      open(true);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.niviumConsent = {
    open: function () { open(true); },
    get: function () { var s = read(); return s ? { marketing: s.marketing, at: s.at } : null; }
  };
})();
