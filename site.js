/* Guia Sant Andreu de Palomar — JS compartit de les pàgines estàtiques.
   Selector d'idioma (CA/ES/EN, recordat entre pàgines i amb la portada),
   barra de progrés de lectura i botó per tornar a dalt. Sense dependències. */
(function () {
  'use strict';
  var KEY = 'sa-lang';
  var LANGS = ['ca', 'es', 'en'];

  function getLang() {
    try { var l = localStorage.getItem(KEY); if (LANGS.indexOf(l) > -1) return l; } catch (e) {}
    return 'ca';
  }
  function setLang(l, save) {
    if (LANGS.indexOf(l) < 0) l = 'ca';
    document.querySelectorAll('[data-' + l + ']').forEach(function (el) {
      el.innerHTML = el.getAttribute('data-' + l);
    });
    document.documentElement.lang = l;
    document.querySelectorAll('.sg-lang button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-lang') === l ? 'true' : 'false');
    });
    if (save) { try { localStorage.setItem(KEY, l); } catch (e) {} }
  }

  function init() {
    // El selector només té sentit si la pàgina té contingut traduït
    var fixed = document.documentElement.hasAttribute('data-sg-fixed'); // pàgina ja traduïda (/es/…, /en/…)
    var translatable = fixed || document.querySelectorAll('[data-es]:not(.sg-i18n)').length > 0;
    var declared = (document.documentElement.getAttribute('lang') || 'ca').slice(0, 2);
    // Versions de la mateixa pàgina en altres llengües (hreflang)
    var alt = {};
    document.querySelectorAll('link[rel="alternate"][hreflang]').forEach(function (l) {
      alt[l.getAttribute('hreflang')] = l.getAttribute('href');
    });
    var box = document.querySelector('.sg-lang');
    if (box && translatable) {
      box.hidden = false;
      box.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-lang]');
        if (!b) return;
        var l = b.getAttribute('data-lang');
        try { localStorage.setItem(KEY, l); } catch (err) {}
        if (alt[l] && l !== declared) { location.href = alt[l].replace(/^https?:\/\/[^/]+/, ''); return; }
        setLang(l, true);
      });
    }
    if (fixed) {
      try { localStorage.setItem(KEY, declared); } catch (e) {}
      document.querySelectorAll('.sg-lang button').forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-lang') === declared ? 'true' : 'false');
      });
    } else if (translatable) {
      var l = getLang();
      if (l !== 'ca') setLang(l, false); else setLang('ca', false);
    } else {
      // Pàgina en una sola llengua (p. ex. /es/ o /en/): la navegació la segueix
      // i, si és ES/EN, la recordem perquè la resta de la guia s'obri en aquesta llengua
      setLang(declared, false);
      if (declared === 'es' || declared === 'en') { try { localStorage.setItem(KEY, declared); } catch (e) {} }
    }

    // Marca l'enllaç actiu de la navegació
    document.querySelectorAll('.sg-nav a').forEach(function (a) {
      if (a.getAttribute('href') === location.pathname) a.setAttribute('aria-current', 'page');
    });

    // Barra de progrés + botó «tornar a dalt»
    var bar = document.createElement('div'); bar.className = 'sg-progress'; bar.setAttribute('aria-hidden', 'true');
    var top = document.createElement('button'); top.className = 'sg-totop sg-i18n'; top.type = 'button';
    top.innerHTML = '↑';
    top.setAttribute('aria-label', 'Tornar a dalt');
    top.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
    document.body.appendChild(bar); document.body.appendChild(top);
    var ticking = false;
    function onScroll() {
      if (ticking) return; ticking = true;
      requestAnimationFrame(function () {
        var h = document.documentElement.scrollHeight - window.innerHeight;
        var y = window.pageYOffset || 0;
        bar.style.width = (h > 0 ? Math.min(100, (y / h) * 100) : 0) + '%';
        top.classList.toggle('visible', y > 700);
        ticking = false;
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
