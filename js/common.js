/* =====================================================================
   common.js — общее для всех страниц: данные сервиса, шапка, меню, подвал,
   плавная прокрутка, шторка между страницами, появление блоков, счётчики.
   ===================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
     1. ДАННЫЕ СЕРВИСА — меняются только здесь, подставляются везде
     ------------------------------------------------------------------ */
  const SITE = {
    name: 'ТАКТ',                 // название, город, адрес и телефон вымышлены: замените на свои
    city: 'Вінниця',
    address: 'вул. Гаражна, 12',
    phone: '+380 40 000 12 34',          // как показывать: +380 00 000 00 00
    hours: ['Пн–Пт: 9:00–18:00', 'Сб: 10:00–15:00', 'Нд: вихідний'],
    // Часы приёма для календаря записи: 0 — воскресенье, 6 — суббота, null — выходной
    schedule: { 0: null, 1: [9, 18], 2: [9, 18], 3: [9, 18], 4: [9, 18], 5: [9, 18], 6: [10, 15] },
    // Куда уходит заявка. endpoint: адрес, который примет POST с JSON.
    // telegram: имя аккаунта без @ (человек, не канал: в канал клиент написать не может).
    // Пусто и там и там: заявка никуда не отправляется. Сейчас стоит контакт для показа, замените на аккаунт сервиса
    booking: { endpoint: '', telegram: 'Robingey' },
    // Для страницы privacy.html. owner: ФОП или компания с кодом, keep: сколько храните заявки
    legal: { owner: '[ФОП АБО КОМПАНІЯ, КОД]', email: '[EMAIL]', keep: '[СТРОК]', hosting: 'GitHub', updated: '22 грудня 2026' },
    stats: { cars: 4800, years: 12, masters: 9 }, // демо-цифры
    demo: true                   // false — убрать пометки «демо» со страницы
  };

  const PAGES = [ // тексты пишутся на украинском, русский перевод лежит в js/ru.js
    ['index', 'Головна'],
    ['services', 'Послуги'],
    ['prices', 'Ціни'],
    ['works', 'Роботи'],
    ['about', 'Про нас'],
    ['contacts', 'Контакти']
  ];

  /* ------------------------------------------------------------------
     2. ОКРУЖЕНИЕ
     ------------------------------------------------------------------ */
  const root = document.documentElement;
  const page = document.body.dataset.page || 'index';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  if (hasGsap) {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true }); // адресная строка телефона не дёргает сцену
  }

  /* ------------------------------------------------------------------
     2а. ЯЗЫК. Основной украинский: он написан прямо в страницах и скриптах.
     Русский берётся из js/ru.js, выбор ставит ранний скрипт в <head>.
     Нет перевода в словаре — остаётся украинский текст.
     ------------------------------------------------------------------ */
  const ru = root.lang === 'ru', RU = window.STO_RU || {};
  const locale = ru ? 'ru-RU' : 'uk-UA';
  function say(text) {
    if (!ru) return text;
    const key = text.replace(/\s+/g, ' ').trim();
    return key in RU ? text.match(/^\s*/)[0] + RU[key] + text.match(/\s*$/)[0] : text;
  }
  function sayAll(data) { // переводит все строки внутри объекта с данными
    Object.keys(data).forEach((k) => {
      if (typeof data[k] === 'string') data[k] = say(data[k]);
      else if (data[k] && typeof data[k] === 'object') sayAll(data[k]);
    });
    return data;
  }
  if (ru) {
    sayAll(SITE); sayAll(PAGES);
    const walk = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) { const n = walk.currentNode; if (n.data.trim() && !/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) n.data = say(n.data); }
    ['aria-label', 'placeholder', 'alt', 'title', 'content'].forEach((a) => $$('[' + a + ']').forEach((el) => el.setAttribute(a, say(el.getAttribute(a)))));
  }
  const langButton = (cls) => `<button type="button" class="${cls}" data-lang="${ru ? 'uk' : 'ru'}" lang="${ru ? 'uk' : 'ru'}" aria-label="${ru ? 'Українська версія' : 'Русская версия'}">${ru ? 'УКР' : 'РУС'}</button>`;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lang]');
    if (!b) return;
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    try { localStorage.setItem('lang', b.dataset.lang); } catch (err) { url.searchParams.set('lang', b.dataset.lang); }
    if (url.href === location.href) location.reload(); else location.replace(url.href);
  });

  /* ------------------------------------------------------------------
     3. ШАПКА, МЕНЮ, ПОДВАЛ
     ------------------------------------------------------------------ */
  const links = (cls) => PAGES.map(([id, label]) =>
    `<a class="${cls}" href="${id}.html"${id === page ? ' aria-current="page"' : ''}>${label}</a>`).join('');

  const bookLink = page === 'contacts' ? '#booking' : 'contacts.html';
  const header = $('[data-site-header]');
  if (header) {
    header.innerHTML = `
      <a class="logo" href="index.html" data-site="name"></a>
      <nav class="site-nav" aria-label="${say('Головне меню')}">${links('site-nav__link')}</nav>
      <div class="site-header__side">
        ${langButton('site-header__lang')}
        <a class="site-header__phone" data-site-phone href="#"></a>
        <a class="btn btn--small" href="${bookLink}">${say('Записатися')}</a>
        <button class="burger" type="button" aria-expanded="false" aria-controls="mobile-menu" aria-label="${say('Відкрити меню')}"><i></i><i></i></button>
      </div>`;

    const menu = document.createElement('div');
    menu.className = 'mobile-menu';
    menu.id = 'mobile-menu';
    menu.inert = true;
    menu.innerHTML = `
      <nav aria-label="${say('Мобільне меню')}">${links('mobile-menu__link')}</nav>
      <div class="mobile-menu__foot">
        <a data-site-phone href="#"></a>
        ${langButton('mobile-menu__lang')}
        <a class="btn" href="${bookLink}">${say('Записатися')}</a>
      </div>`;
    header.after(menu);
    $$('.mobile-menu__link', menu).forEach((el, i) => el.style.setProperty('--i', i));
  }

  const footer = $('[data-site-footer]');
  if (footer) {
    footer.innerHTML = `
      <div class="wrap site-footer__grid">
        <p class="site-footer__name" data-site="name"></p>
        <address>
          <p><span data-site="city"></span>, <span data-site="address"></span></p>
          <p><a data-site-phone href="#"></a></p>
        </address>
        <div data-site-hours></div>
        <nav aria-label="${say('Меню в підвалі сайту')}">${links('site-footer__link')}</nav>
      </div>
      <p class="wrap site-footer__legal"><a href="privacy.html"${page === 'privacy' ? ' aria-current="page"' : ''}>${say('Персональні дані')}</a></p>
      <p class="wrap demo-note" data-demo>${say('Демо: назву, адресу й телефон вигадано.')}</p>${page === 'index' || page === 'about' ? `
      <p class="wrap site-footer__credit">${say('3D-модель авто:')} <a href="https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept" target="_blank" rel="noopener">Car Concept</a>, © 2024 Darmstadt Graphics Group, Eric Chadwick, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>${say(', зі змінами')}</p>` : ''}`;
  }

  /* Подстановка данных в разметку, заголовок вкладки и описание */
  $$('[data-site]').forEach((el) => { el.textContent = el.dataset.site.split('.').reduce((o, k) => o[k], SITE); }); // legal.email → SITE.legal.email
  $$('[data-site-phone]').forEach((el) => {
    const digits = SITE.phone.replace(/[^\d+]/g, '');
    el.textContent = SITE.phone;
    el.href = digits ? 'tel:' + digits : 'contacts.html';
  });
  $$('[data-site-hours]').forEach((el) => { el.innerHTML = SITE.hours.map((h) => `<p>${h}</p>`).join(''); });
  const fill = (s) => s.replaceAll('[НАЗВА]', SITE.name).replaceAll('[МІСТО]', SITE.city);
  document.title = fill(document.title);
  const description = $('meta[name="description"]');
  if (description) description.content = fill(description.content);
  // Текст о заявках зависит от способа отправки: data-booking="telegram | endpoint | none"
  const way = SITE.booking.endpoint ? 'endpoint' : SITE.booking.telegram ? 'telegram' : 'none';
  $$('[data-booking]').forEach((el) => { if (el.dataset.booking !== way) el.remove(); });
  $$('[data-mail]').forEach((el) => { el.textContent = SITE.legal.email; if (SITE.legal.email.includes('@')) el.href = 'mailto:' + SITE.legal.email; else el.removeAttribute('href'); });
  root.classList.remove('lang-wait'); // перевод готов, страницу можно показать
  if (!SITE.demo) $$('[data-demo]').forEach((el) => el.remove());

  /* ------------------------------------------------------------------
     4. ПЛАВНАЯ ПРОКРУТКА (Lenis + ScrollTrigger)
     ------------------------------------------------------------------ */
  let lenis = null;
  if (!reduced && hasGsap && typeof window.Lenis !== 'undefined') {
    lenis = new Lenis({ lerp: 0.11 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  const scrollTo = (target, opts = {}) => {
    if (lenis) return lenis.scrollTo(target, opts);
    const y = typeof target === 'number' ? target : target.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(target).scrollMarginTop) || 0);
    window.scrollTo({ top: y, behavior: 'auto' });
  };

  /* ------------------------------------------------------------------
     5. ПОВЕДЕНИЕ ШАПКИ: вниз — прячется, вверх — возвращается
     ------------------------------------------------------------------ */
  let menuOpen = false;
  if (header) {
    let last = window.scrollY;
    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      header.classList.toggle('is-solid', y > 40);
      if (Math.abs(y - last) > 6) {
        header.classList.toggle('is-hidden', y > last && y > 120 && !menuOpen);
        last = y;
      }
    }, { passive: true });
    header.addEventListener('focusin', () => header.classList.remove('is-hidden'));
  }

  /* ------------------------------------------------------------------
     6. МОБИЛЬНОЕ МЕНЮ
     ------------------------------------------------------------------ */
  const burger = $('.burger');
  const mobileMenu = $('.mobile-menu');
  function setMenu(open) {
    if (!burger) return;
    menuOpen = open;
    root.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? say('Закрити меню') : say('Відкрити меню'));
    mobileMenu.inert = !open;
    $$('main, .story, .site-footer').forEach((el) => { el.inert = open; });
    if (lenis) open ? lenis.stop() : lenis.start();
  }
  if (burger) {
    burger.addEventListener('click', () => setMenu(!menuOpen));
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuOpen) { setMenu(false); burger.focus(); }
    });
    window.matchMedia('(min-width: 1080px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });
  }

  /* ------------------------------------------------------------------
     7. ПЕРЕХОД МЕЖДУ СТРАНИЦАМИ: оранжевая шторка
        Класс curtain-in ставит ранний скрипт в <head> новой страницы.
     ------------------------------------------------------------------ */
  const CURTAIN_MS = 620;
  const store = {
    set(v) { try { v ? sessionStorage.setItem('curtain', '1') : sessionStorage.removeItem('curtain'); } catch (e) { /* хранилище закрыто */ } }
  };

  if (root.classList.contains('curtain-in')) {
    store.set(false);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      root.classList.add('curtain-out');
      root.classList.remove('curtain-in');
      setTimeout(() => root.classList.remove('curtain-out'), CURTAIN_MS + 200);
    }));
  }
  // Возврат кнопкой «Назад»: страница достаётся из кэша уже закрытой шторкой
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) { root.classList.remove('curtain-cover', 'curtain-in'); store.set(false); setMenu(false); }
  });

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
    const url = new URL(a.href, location.href);

    // Якорь на этой же странице
    if (url.pathname === location.pathname && url.hash) {
      const target = document.getElementById(url.hash.slice(1));
      if (!target) return;
      e.preventDefault();
      setMenu(false);
      scrollTo(target, { duration: 1.2 });
      target.focus({ preventScroll: true });
      return;
    }
    // Ссылка на текущую страницу: просто наверх
    if (url.pathname === location.pathname && url.protocol === location.protocol) {
      e.preventDefault();
      setMenu(false);
      scrollTo(0, { duration: 1.2 });
      return;
    }
    // Другая страница сайта
    if (reduced || url.protocol !== location.protocol || url.host !== location.host || !/\.html$/.test(url.pathname)) return;
    e.preventDefault();
    store.set(true);
    root.classList.add('curtain-cover');
    setTimeout(() => { location.href = url.href; }, CURTAIN_MS);
  });

  /* ------------------------------------------------------------------
     8. ПОЯВЛЕНИЕ БЛОКОВ (data-animate="fade-up") И СЧЁТЧИКИ
     ------------------------------------------------------------------ */
  const format = (n) => Math.round(n).toLocaleString(locale);
  function runCounter(el) {
    const to = SITE.stats[el.dataset.count] || 0;
    if (reduced) { el.textContent = format(to); return; }
    const start = performance.now();
    (function tick(now) {
      const t = Math.min(1, Math.max(0, now - start) / 1600);
      el.textContent = format(to * (1 - Math.pow(1 - t, 4)));
      if (t < 1) requestAnimationFrame(tick);
    })(start);
  }

  const seen = new IntersectionObserver((entries) => {
    entries.filter((en) => en.isIntersecting).forEach((en, i) => {
      en.target.style.setProperty('--delay', i * 70 + 'ms'); // соседние блоки идут волной
      en.target.classList.add('is-visible');
      $$('[data-count]', en.target).forEach(runCounter);
      seen.unobserve(en.target);
    });
  }, { rootMargin: '0px 0px -12% 0px' });
  $$('[data-animate]').forEach((el) => seen.observe(el));

  /* ------------------------------------------------------------------
     9. КАРУСЕЛЬ ОТЗЫВОВ: кнопки, стрелки, перетаскивание мышью
     ------------------------------------------------------------------ */
  const track = $('#reviews-track');
  if (track && !track.children.length) track.closest('section').remove(); // настоящих отзывов ещё нет
  else if (track) {
    const step = () => track.children[0].offsetWidth + (parseFloat(getComputedStyle(track).columnGap) || 0);
    const buttons = $$('[data-reviews]');
    const sync = () => {
      const max = track.scrollWidth - track.clientWidth - 2;
      buttons.forEach((b) => { b.disabled = b.dataset.reviews === '1' ? track.scrollLeft >= max : track.scrollLeft <= 2; });
    };
    buttons.forEach((b) => b.addEventListener('click', () =>
      track.scrollBy({ left: step() * Number(b.dataset.reviews), behavior: reduced ? 'auto' : 'smooth' })));
    track.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    sync();

    let drag = null;
    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button) return;
      drag = { x: e.clientX, left: track.scrollLeft };
      track.setPointerCapture(e.pointerId);
      track.classList.add('is-dragging');
    });
    track.addEventListener('pointermove', (e) => { if (drag) track.scrollLeft = drag.left - (e.clientX - drag.x); });
    const drop = () => { drag = null; track.classList.remove('is-dragging'); };
    track.addEventListener('pointerup', drop);
    track.addEventListener('pointercancel', drop);
  }

  /* ------------------------------------------------------------------
     10. КУРСОР: круг догоняет указатель и растёт на ссылках
     ------------------------------------------------------------------ */
  if (finePointer && !reduced && hasGsap) {
    const ring = document.createElement('div');
    ring.className = 'cursor';
    ring.setAttribute('aria-hidden', 'true');
    document.body.append(ring);
    const x = gsap.quickTo(ring, 'x', { duration: 0.28, ease: 'power3' });
    const y = gsap.quickTo(ring, 'y', { duration: 0.28, ease: 'power3' });
    window.addEventListener('pointermove', (e) => {
      ring.classList.add('is-on');
      ring.classList.toggle('is-link', !!(e.target.closest && e.target.closest('a, button')));
      x(e.clientX); y(e.clientY);
    }, { passive: true });
    root.addEventListener('pointerleave', () => ring.classList.remove('is-on'));
  }

  /* ------------------------------------------------------------------
     11. ОБЩИЙ ДОСТУП ДЛЯ ДРУГИХ СКРИПТОВ
     ------------------------------------------------------------------ */
  // Приход по ссылке вида prices.html#brakes на страницу, где высоты ещё меняются
  // (догружаются шрифты): держим якорь на месте, пока посетитель ничего не трогал
  function holdAnchor(find) {
    const go = () => {
      const t = find();
      if (!t) return;
      if (lenis) lenis.resize(); // иначе Lenis помнит прежнюю высоту и не пускает дальше неё
      scrollTo(t, { immediate: true, force: true });
    };
    const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    const watch = new ResizeObserver(go);
    const stop = () => { watch.disconnect(); events.forEach((e) => window.removeEventListener(e, stop)); };
    events.forEach((e) => window.addEventListener(e, stop, { passive: true }));
    watch.observe(document.body);
    setTimeout(stop, 6000);
    go();
  }

  window.STO = { SITE, reduced, hasGsap, scrollTo, holdAnchor, say, sayAll, locale };
})();
