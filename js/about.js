/* =====================================================================
   about.js — мастера и история на странице «О нас».
   Данные в about-data.js. Без фото вместо портрета рисуется рабочая куртка
   с нашивкой: это заглушка, а не изображение человека.
   ===================================================================== */
(function () {
  'use strict';

  const list = document.getElementById('masters-list'), DATA = window.STO_ABOUT;
  if (!list || !DATA) return;
  const { SITE } = window.STO;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

  // Инструмент торчит из кармана: нижняя часть закрыта тканью
  const TOOLS = {
    pen: '<path d="M88 214v-52l6-12 6 12v52z" fill="#FF6A00"/><path d="M94 150v-8" stroke="#C9CFD5" stroke-width="3"/><path d="M112 214v-46h34v46z" fill="#ECEEF0"/><path d="M118 180h22M118 189h22M118 198h14" stroke="#7D868F" stroke-width="2.500"/><circle cx="129" cy="172" r="2.500" fill="#1A1E24"/>',
    tester: '<rect x="86" y="146" width="56" height="70" rx="6" fill="#FF6A00"/><rect x="93" y="153" width="42" height="24" rx="2" fill="#0B1A26"/><path d="M96 166h8l4-8 6 14 4-6h14" fill="none" stroke="#3FA9F5" stroke-width="2.200"/><circle cx="114" cy="194" r="9" fill="#1A1E24"/><path d="M114 194l5-6" stroke="#ECEEF0" stroke-width="2.200"/>',
    wrench: '<path d="M104 216v-50a19 19 0 0 1-9-27l11 11h10l4-9-9-11a19 19 0 0 1 14 33v53z" fill="#C9CFD5"/><path d="M138 216v-58h9v58z" fill="#7D868F"/><path d="M134 160v-24h17v24z" fill="#FF6A00"/>',
    gauge: '<circle cx="116" cy="166" r="25" fill="#ECEEF0" stroke="#7D868F" stroke-width="5"/><path d="M116 166l11-12" stroke="#FF6A00" stroke-width="4"/><path d="M100 174a18 18 0 0 1 4-21M132 174a18 18 0 0 0-2-19" fill="none" stroke="#1A1E24" stroke-width="2.500"/><path d="M110 192h12v24h-12z" fill="#7D868F"/>'
  };
  const jacket = (tool, n) => `<svg viewBox="0 0 320 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><pattern id="twill${n}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(58)"><rect width="7" height="7" fill="#2A3139"/><path d="M0 0h7" stroke="#343C46" stroke-width="3"/></pattern></defs>
    <rect width="320" height="380" fill="url(#twill${n})"/>
    <path d="M0 0h320v44L236 66 196 0h-72L84 66 0 44z" fill="#14181C" opacity=".55"/>
    <path d="M108-6l56 96 56-96z" fill="#0F1215"/><path d="M96-6l66 112-46 34L40 6zM232-6l-66 112 46 34L288 6z" fill="#232930" stroke="#434D58" stroke-width="2"/>
    <path d="M164 100v284" stroke="#0F1215" stroke-width="9"/><path d="M164 104v280" stroke="#9AA3AD" stroke-width="3.500" stroke-dasharray="3 4"/>
    <path d="M0 322h320v26H0z" fill="#ECEEF0" opacity=".9"/><path d="M0 318h320M0 352h320" stroke="#FF6A00" stroke-width="7"/>
    ${TOOLS[tool] || ''}
    <path d="M66 206h100v84l-12 12H78l-12-12z" fill="url(#twill${n})" stroke="#4A5561" stroke-width="2"/><path d="M66 206h100v17H66z" fill="#323A44"/><path d="M71 212v74l10 10h70l10-10v-74" fill="none" stroke="#6A7683" stroke-width="1.500" stroke-dasharray="5 4"/>
  </svg>`;

  DATA.masters.forEach((m, i) => {
    const li = el('li', 'master'), pic = el('div', 'master__pic');
    if (m.photo) { const img = el('img'); img.src = m.photo; img.alt = m.name + ', ' + m.role.toLowerCase(); img.loading = 'lazy'; pic.append(img); } else pic.innerHTML = jacket(m.tool, i);
    pic.append(el('h3', 'master__patch', m.name));
    li.append(pic, el('p', 'master__role', m.role), el('p', 'master__text', m.text));
    list.append(li);
  });

  // История: пока текста нет, место под неё видно только в демо-режиме
  const text = DATA.story || (SITE.demo ? STO.say('Тут буде ваша розповідь: хто відкрив сервіс, коли це було і якою була перша машина. Впишіть її в js/about-data.js.') : '');
  document.getElementById('story-text').textContent = text;
  document.getElementById('story-text').classList.toggle('is-empty', !DATA.story);
  document.getElementById('story').hidden = !text;
})();
