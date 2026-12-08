(function () {
  const $ = (id) => document.getElementById(id);
  const SITE = location.host || 'chek-kaspi.vercel.app';
  const C = { em: '#0c3a2c', emDeep: '#062018', mint: '#e8f1e4', mint2: '#d5e5d0', gold: '#dcb85e', goldDeep: '#9c7a2c', ink: '#10201a', soft: '#4b5e54', wine: '#7a1634' };
  let S = null;

  // ───── форматирование ─────
  const fmt = (n) => Math.round(n).toLocaleString('ru-RU').replace(/[\s  ]/g, ' ');
  const tg = (n) => `${fmt(n)} ₸`;
  const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const dayStr = (d) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  const dShort = (d) => `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${String(d.getUTCFullYear()).slice(2)}`;
  const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // длинные слова (например, «самообслуживания») — шрифт поменьше, чтобы не вылезали за экран
  const wcls = (t) => (Math.max(...String(t).split(/\s+/).map((w) => w.length)) > 10 ? 'num word longword' : 'num word');
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const periodWord = (s) => (s.days >= 360 ? 'за год' : `за ${fmt(s.days)} ${plural(s.days, 'день', 'дня', 'дней')}`);

  // ───── гильош, как на купюрах: тонкие волны ─────
  function guilloche(g, w, h, color, alpha, step = 14) {
    g.save(); g.strokeStyle = color; g.globalAlpha = alpha; g.lineWidth = 1;
    for (const [p1, p2, ph] of [[52, 23, 0.42], [61, 17, -0.31]]) {
      for (let k = -4; k < h / step + 4; k++) {
        g.beginPath();
        for (let x = 0; x <= w + 6; x += 6) {
          const y = k * step + 9 * Math.sin(x / p1 + k * ph) + 4 * Math.sin(x / p2 - k * ph * 0.7);
          x ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
    }
    g.restore();
  }
  function linesURL(w, h, color, alpha, step) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    guilloche(c.getContext('2d'), w, h, color, alpha, step);
    return `url(${c.toDataURL()})`;
  }
  const root = document.documentElement.style;
  root.setProperty('--paper-lines', linesURL(1000, 1600, '#2f6b52', 0.13, 16));
  root.setProperty('--bg-lines', linesURL(900, 900, C.gold, 0.05, 22));
  const SLIDE_LINES = linesURL(900, 1600, C.gold, 0.09, 20);

  // ───── что сказать про человека ─────
  const catOf = (s, k) => s.cats.find((c) => c.key === k) || { sum: 0, n: 0 };
  function diagnosis(s) {
    const share = (k) => catOf(s, k).sum / Math.max(1, s.spent);
    if (catOf(s, 'vending').n >= 50) return 'Лучший клиент автоматов';
    if (s.sent > s.spent * 1.5) return 'Банк для друзей';
    if (share('delivery') >= 0.2) return 'Король доставки';
    if (share('fastfood') >= 0.2) return 'Живёт на донерах';
    if (share('digital') >= 0.15) return 'Донатер года';
    if (share('online') >= 0.25) return 'Ждёт посылки';
    if (share('taxi') >= 0.1) return 'Пешком — не вариант';
    if (catOf(s, 'transit').n >= 120) return 'Человек-автобус';
    if (s.small.n / Math.max(1, s.buys) >= 0.7) return 'Мастер мелких покупок';
    return 'Тратит со вкусом';
  }
  const DONER = 2000, IPHONE = 600000;
  function conversion(s) {
    if (s.spent >= IPHONE * 2) return { n: Math.round(s.spent / IPHONE * 10) / 10, unit: 'айфона', note: `если считать айфон за ${tg(IPHONE)}` };
    const n = Math.round(s.spent / DONER);
    return { n, unit: plural(n, 'донер', 'донера', 'донеров'), note: `по ${tg(DONER)} за штуку. Это ${fmt(Math.round(n / (s.days / 7)))} в неделю` };
  }
  // лучшая «настоящая» категория: «прочее» и проезд по копейке не так интересны
  const topCat = (s) => s.cats.find((c) => c.key !== 'other') || s.cats[0];

  // ───── данные чека: одни и те же для экрана и картинки ─────
  function chequeData(s) {
    const shops = s.fav ? [s.fav.pretty] : [];
    return {
      no: String(s.ops).padStart(6, '0').replace(/(\d{3})(\d{3})/, '$1 $2'),
      period: `${dShort(s.from)} – ${dShort(s.to)}`,
      to: shops.length ? `${shops[0]}${s.merchantsCount > 1 ? ` и ещё ${fmt(s.merchantsCount - 1)} ${plural(s.merchantsCount - 1, 'месту', 'местам', 'местам')}` : ''}` : 'магазинам',
      amount: tg(s.spent),
      words: `${cap(KaspiParse.words(s.spent))} ${plural(s.spent, 'тенге', 'тенге', 'тенге')}`,
      rows: s.cats.slice(0, 5).map((c) => [`${c.emoji} ${c.name}`, tg(c.sum)]),
      extra: [
        s.sent ? ['Переводы друзьям', tg(s.sent)] : null,
        s.fav ? ['Любимое место', s.fav.pretty] : null,
        s.topDay ? ['Самый дорогой день', dayStr(s.topDay)] : null,
      ].filter(Boolean),
      stamp: diagnosis(s),
    };
  }
  const SIGN_D = 'M4 26 C 14 4, 22 4, 24 20 S 34 34, 40 14 S 52 2, 56 22 S 70 30, 78 12 C 84 2, 90 26, 98 18 S 110 8, 116 16';

  function renderCheque(d) {
    const el = $('cheque');
    const row = ([a, b]) => `<div class="c-row"><span>${esc(a)}</span><b>${esc(b)}</b></div>`;
    el.innerHTML = `
      <div class="c-head"><span class="c-title">Чек</span><span class="c-no">№ ${d.no}<br>${d.period}</span></div>
      <div class="c-label">Выдан</div><div class="c-to">${esc(d.to)}</div>
      <div class="c-amount">${d.amount}</div>
      <div class="c-words">${esc(d.words)}</div>
      ${d.rows.map(row).join('')}
      <div class="c-rule"></div>
      ${d.extra.map(row).join('')}
      <div class="c-sign">Подпись <svg viewBox="0 0 120 34" aria-hidden="true"><path d="${SIGN_D}" fill="none" stroke="${C.ink}" stroke-width="2" stroke-linecap="round"/></svg><i></i><div class="c-stamp">${esc(d.stamp)}</div></div>
      <div class="c-site">Сделай свой чек: ${esc(SITE)}</div>`;
    el.classList.remove('fresh'); void el.offsetWidth; el.classList.add('fresh');
  }

  // ───── картинка 1080×1920 для сторис ─────
  const F = (w, size, fam = 'Manrope') => `${w} ${size}px ${fam === 'Prata' ? '"Prata", serif' : '"Manrope", sans-serif'}`;
  function wrap(g, text, max) {
    const out = []; let line = '';
    for (const w of text.split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; }
    if (line) out.push(line);
    return out;
  }
  function fitFont(g, text, max, w, size, fam, min = 20) { let z = size; g.font = F(w, z, fam); while (g.measureText(text).width > max && z > min) { z -= 2; g.font = F(w, z, fam); } return z; }

  async function chequePNG(d) {
    await document.fonts.ready;
    const W = 1080, H = 1920, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = C.em; g.fillRect(0, 0, W, H);
    guilloche(g, W, H, C.gold, 0.06, 26);
    const X = 90, CW = W - 180, P = 64, L = X + P, R = X + CW - P, TW = R - L;
    g.textBaseline = 'alphabetic';

    // сначала меряем высоту, потом рисуем по центру
    const layout = (draw, top) => {
      let y = top + P + 20;
      const text = (t, x, yy, align = 'left', color = C.ink) => { if (draw) { g.fillStyle = color; g.textAlign = align; g.fillText(t, x, yy); } };
      g.font = F(400, 112, 'Prata'); text('Чек', L, y + 92);
      g.font = F(600, 30); text(`№ ${d.no}`, R, y + 40, 'right', C.soft);
      g.font = F(400, 28); text(d.period, R, y + 80, 'right', C.soft);
      y += 150;
      g.font = F(400, 28); text('Выдан', L, y, 'left', C.soft); y += 46;
      g.font = F(600, 36); for (const l of wrap(g, d.to, TW)) { text(l, L, y); y += 46; }
      y += 18;
      if (draw) { g.fillStyle = C.mint2; g.fillRect(L - 10, y, TW + 20, 150); g.fillStyle = C.goldDeep; g.fillRect(L - 10, y, 7, 150); }
      fitFont(g, d.amount, TW - 40, 400, 110, 'Prata'); text(d.amount, L + 20, y + 112);
      y += 150 + 52;
      g.font = `italic ${F(400, 30)}`; for (const l of wrap(g, d.words, TW)) { text(l, L, y, 'left', C.ink); y += 40; }
      if (draw) { g.fillStyle = C.soft; g.fillRect(L, y - 18, TW, 2); }
      y += 30;
      const row = ([a, b]) => {
        y += 62;
        fitFont(g, b, TW * 0.58, 800, 36); const bw = g.measureText(b).width; text(b, R, y, 'right');
        const az = fitFont(g, a, TW - bw - 50, 400, 34); text(a, L, y);
        if (draw) { const aw = g.measureText(a).width; g.fillStyle = '#8fa596'; for (let x = L + aw + 16; x < R - bw - 14; x += 12) g.fillRect(x, y - 8, 4, 4); }
        return az;
      };
      d.rows.forEach(row);
      y += 34; if (draw) { g.fillStyle = C.goldDeep; g.fillRect(L, y, TW, 2); }
      d.extra.forEach(row);
      y += 150;
      g.font = F(400, 28); text('Подпись', L, y, 'left', C.soft);
      if (draw) {
        g.save(); g.translate(L + 140, y - 62); g.scale(2.2, 2.2); g.strokeStyle = C.ink; g.lineWidth = 2; g.lineCap = 'round'; g.stroke(new Path2D(SIGN_D)); g.restore();
        g.fillStyle = C.soft; g.fillRect(L + 140, y + 6, TW - 140, 2);
      }
      const signY = y;
      y += P + 10;
      if (draw) {
        // штамп с диагнозом
        g.save(); g.translate(R - 180, signY - 34); g.rotate(-0.12);
        g.font = F(800, 30); const lines = wrap(g, d.stamp.toUpperCase(), 360), sw = Math.max(...lines.map((l) => g.measureText(l).width)) + 56, sh = lines.length * 40 + 34;
        g.globalAlpha = 0.88; g.strokeStyle = C.wine; g.lineWidth = 5; g.strokeRect(-sw / 2, -sh / 2, sw, sh); g.lineWidth = 2; g.strokeRect(-sw / 2 + 9, -sh / 2 + 9, sw - 18, sh - 18);
        g.fillStyle = C.wine; g.textAlign = 'center'; lines.forEach((l, i) => g.fillText(l, 0, -sh / 2 + 52 + i * 40));
        g.restore();
      }
      return y - top;
    };
    const ch = layout(false, 0);
    const scale = Math.min(1, (H - 260) / ch);
    const top = (H - 110 - ch * scale) / 2;
    g.save(); g.translate(W / 2, top); g.scale(scale, scale); g.translate(-W / 2, 0);
    g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 70; g.shadowOffsetY = 30;
    g.fillStyle = C.mint; g.fillRect(X, 0, CW, ch); g.shadowColor = 'transparent';
    g.save(); g.beginPath(); g.rect(X, 0, CW, ch); g.clip(); g.translate(X, 0); guilloche(g, CW, ch, '#2f6b52', 0.12, 18); g.restore();
    g.strokeStyle = C.goldDeep; g.lineWidth = 3; g.strokeRect(X + 18, 18, CW - 36, ch - 36); g.lineWidth = 1.5; g.strokeRect(X + 28, 28, CW - 56, ch - 56);
    layout(true, 0);
    g.restore();
    g.fillStyle = C.gold; g.textAlign = 'center'; g.font = F(600, 34); g.fillText(`Сделай свой чек: ${SITE}`, W / 2, H - 90);
    return new Promise((res) => c.toBlob(res, 'image/png'));
  }

  // ───── батл: в ссылке только итоговые цифры ─────
  const b64e = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64d = (t) => JSON.parse(decodeURIComponent(escape(atob(t.replace(/-/g, '+').replace(/_/g, '/')))));
  const cleanName = (n) => String(n || '').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);
  function readChallenge() {
    const m = /[#&]b=([\w-]+)/.exec(location.hash);
    if (!m) return null;
    try {
      const o = b64d(m[1]);
      const num = (x) => (Number.isFinite(+x) && +x >= 0 ? Math.round(+x) : 0);
      return { n: cleanName(o.n) || 'друг', s: num(o.s), b: num(o.b), f: num(o.f), t: num(o.t), m: num(o.m) };
    } catch (_) { return null; }
  }
  const CH = readChallenge();
  const mine = (s) => ({ n: cleanName($('nick').value) || 'ты', s: s.spent, b: s.buys, f: catOf(s, 'delivery').sum + catOf(s, 'fastfood').sum, t: catOf(s, 'taxi').sum + catOf(s, 'transit').sum, m: s.small.n });
  const challengeUrl = (s) => `${location.origin}${location.pathname}#b=${b64e(mine(s))}`;
  const BATTLE_ROWS = [['s', 'Потрачено, ₸'], ['b', 'Покупок'], ['f', 'На еду, ₸'], ['t', 'На дорогу, ₸'], ['m', 'Покупок до 1 000 ₸']];
  function battleVerdict(me, op) {
    const a = me.s || 0, b = op.s || 0;
    if (Math.max(a, b) === 0 || Math.abs(a - b) <= Math.max(a, b) * 0.05) return 'Ничья. Тратите одинаково 🤝';
    const k = (Math.max(a, b) / Math.max(1, Math.min(a, b))).toFixed(1).replace('.', ',').replace(',0', '');
    return a > b ? `Ты тратишь в ${k} раза больше, чем ${op.n} 💸` : `${op.n} тратит в ${k} раза больше. Ты экономишь 🧠`;
  }

  // ───── карточки ─────
  function slides(s) {
    const perDay = Math.round(s.spent / s.days);
    const conv = conversion(s);
    const tc = topCat(s);
    const out = [];
    out.push({ bg: C.em, lines: true, html: `<div class="glyph">₸</div><div class="kicker">Твои деньги ${periodWord(s)}</div><p class="punch">${dShort(s.from)} – ${dShort(s.to)}. Мы сложили ${fmt(s.ops)} ${plural(s.ops, 'операцию', 'операции', 'операций')}. Некоторые цифры будет больно видеть.</p>` });
    out.push({ bg: C.gold, fg: C.ink, html: `<div class="kicker">На покупки ушло</div><div class="num" data-to="${s.spent}" data-suffix=" ₸">0</div><p class="punch">Это <b>${tg(perDay)}</b> каждый день.${s.sent ? ` И ещё <b>${tg(s.sent)}</b> ушло переводами.` : ''}</p>` });
    out.push({ bg: C.wine, fg: C.mint, html: `<div class="kicker">Это примерно</div><div class="num" ${Number.isInteger(conv.n) ? `data-to="${conv.n}"` : ''}>${Number.isInteger(conv.n) ? 0 : String(conv.n).replace('.', ',')}</div><div class="unit">${conv.unit}</div><p class="punch">${esc(conv.note)}.</p>` });
    if (tc) out.push({ bg: C.mint, fg: C.ink, html: `<div class="big-emoji">${tc.emoji}</div><div class="kicker">Больше всего денег ушло на</div><div class="${wcls(tc.name)}">${esc(tc.name)}</div><p class="punch"><b>${tg(tc.sum)}</b>, это ${Math.max(1, Math.round(tc.sum / s.spent * 100))}% всех покупок.</p>` });
    if (s.fav) out.push({ bg: C.emDeep, html: `<div class="kicker">Твоё место силы</div><div class="${wcls(s.fav.pretty)}">${esc(s.fav.pretty)}</div><p class="punch"><b>${fmt(s.fav.n)}</b> ${plural(s.fav.n, 'раз', 'раза', 'раз')} за ${s.days >= 360 ? 'год' : 'период'}, в сумме <b>${tg(s.fav.sum)}</b>.</p>` });
    if (s.small.n >= 10) out.push({ bg: C.gold, fg: C.ink, html: `<div class="kicker">Покупок дешевле 1&nbsp;000&nbsp;₸</div><div class="num" data-to="${s.small.n}">0</div><p class="punch">По чуть-чуть, а вместе <b>${tg(s.small.sum)}</b>.</p>` });
    if (s.topDay) out.push({ bg: C.wine, fg: C.mint, html: `<div class="kicker">Самый дорогой день</div><div class="num word">${dayStr(s.topDay)}</div><p class="punch"><b>${tg(s.topDaySum)}</b> за один день.${s.topDayWhat.length ? ` Главные траты: ${esc(s.topDayWhat.join(', '))}.` : ''}</p>` });
    if (s.topPerson) out.push({ bg: C.em, html: `<div class="kicker">Больше всех ты скидываешь</div><div class="${wcls(s.topPerson.name)}">${esc(s.topPerson.name)}</div><p class="punch"><b>${tg(s.topPerson.sum)}</b> за ${fmt(s.topPerson.n)} ${plural(s.topPerson.n, 'перевод', 'перевода', 'переводов')}.${s.sponsor ? ` Главный спонсор: ${esc(s.sponsor.name)}, <b>${tg(s.sponsor.sum)}</b> тебе за ${s.days >= 360 ? 'год' : 'период'}.` : ''}</p>` });
    if (CH) {
      const me = mine(s);
      const rows = BATTLE_ROWS.map(([k, label]) => { const a = me[k] || 0, b = CH[k] || 0; return `<div class="b-row"><span class="${a > b ? 'win' : ''}">${fmt(a)}</span><em>${label}</em><span class="${b > a ? 'win' : ''}">${fmt(b)}</span></div>`; }).join('');
      out.push({ bg: C.emDeep, html: `<div class="kicker">Батл</div><div class="b-head"><b>ты</b><b>${esc(CH.n)}</b></div>${rows}<p class="punch"><b>${esc(battleVerdict(me, CH))}</b></p>` });
    }
    out.push({ bg: C.ink, fg: C.gold, lines: true, html: `<div class="kicker">Диагноз</div><div class="${wcls(diagnosis(s))}">${esc(diagnosis(s))}</div><p class="punch" style="color:#e3eee7">Дальше твой чек. Покажи его друзьям и узнай, кто тратит больше.</p><button class="btn primary cta" data-cheque>Смотреть чек</button>` });
    return out;
  }

  let cur = 0, timer = null, list = [];
  const DUR = 5500;
  function countUp(el) {
    const to = +el.dataset.to, suf = el.dataset.suffix || '';
    if ((fmt(to) + suf).length > 7) el.classList.add('long');
    const t0 = performance.now(), d = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1100;
    const tick = (t) => { const k = d ? Math.min(1, (t - t0) / d) : 1; el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - k, 3)))) + suf; if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  function go(i) {
    if (i < 0) i = 0;
    if (i >= list.length) return openCheque();
    cur = i;
    [...$('slides').children].forEach((el, k) => el.classList.toggle('on', k === i));
    [...$('bars').children].forEach((el, k) => { el.className = k < i ? 'done' : k === i ? 'now' : ''; });
    $('story').style.color = list[i].fg || '#fff';
    $('slides').children[i].querySelectorAll('[data-to]').forEach(countUp);
    clearTimeout(timer);
    if (i < list.length - 1) timer = setTimeout(() => go(cur + 1), DUR);
  }
  function startStory(s) {
    list = slides(s);
    $('slides').innerHTML = list.map((x) => `<section class="slide" style="--bg:${x.bg};--fg:${x.fg || '#fff'};${x.lines ? `--lines:${SLIDE_LINES}` : ''}">${x.html}</section>`).join('');
    $('bars').innerHTML = list.map(() => '<i><b></b></i>').join('');
    $('bars').style.setProperty('--dur', DUR + 'ms');
    $('home').hidden = true; $('result').hidden = true; $('story').hidden = false;
    go(0);
  }
  function openCheque() {
    clearTimeout(timer);
    $('story').hidden = true; $('home').hidden = true; $('result').hidden = false;
    window.scrollTo(0, 0);
    renderCheque(chequeData(S));
    $('battleBox').hidden = !CH;
    if (CH) $('battleVerdict').textContent = battleVerdict(mine(S), CH);
  }
  $('skip').addEventListener('click', (e) => { e.stopPropagation(); openCheque(); });
  $('replay').addEventListener('click', () => startStory(S));
  let downAt = 0;
  $('slides').addEventListener('pointerdown', () => { downAt = Date.now(); $('story').classList.add('paused'); clearTimeout(timer); });
  $('slides').addEventListener('pointerup', (e) => {
    $('story').classList.remove('paused');
    if (e.target.closest('[data-cheque]')) return openCheque();
    if (Date.now() - downAt > 400) { if (cur < list.length - 1) timer = setTimeout(() => go(cur + 1), DUR / 2); return; } // долгое нажатие = пауза
    go(e.clientX < innerWidth * 0.3 ? cur - 1 : cur + 1);
  });
  document.addEventListener('keydown', (e) => {
    if ($('story').hidden) return;
    if (e.key === 'ArrowRight' || e.key === ' ') go(cur + 1);
    if (e.key === 'ArrowLeft') go(cur - 1);
    if (e.key === 'Escape') openCheque();
  });

  // ───── загрузка PDF ─────
  let pdfjsP = null;
  const loadPdfjs = () => (pdfjsP ||= import('./vendor/pdf.min.mjs').then((m) => { m.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', location.href).href; return m; }));
  function showError(msg) { const e = $('error'); e.textContent = msg; e.hidden = !msg; }

  async function handle(file) {
    showError('');
    const drop = $('drop');
    drop.classList.add('busy');
    drop.querySelector('.drop-title').textContent = 'Считаю...';
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      if (String.fromCharCode(...buf.slice(0, 4)) !== '%PDF') throw new Error('notpdf');
      const pdfjs = await loadPdfjs();
      let pdf;
      try { pdf = await pdfjs.getDocument({ data: buf, isEvalSupported: false }).promise; } catch (_) { throw new Error('badpdf'); }
      const s = KaspiParse.stats(await KaspiParse.linesFromPdf(pdf));
      pdf.destroy();
      if (s.error) throw new Error(s.error);
      S = s;
      startStory(S);
    } catch (e) {
      const m = e.message;
      showError(
        m === 'notpdf' ? 'Это не PDF. Скачай выписку в приложении Kaspi.kz и загрузи её сюда.' :
        m === 'notkaspi' ? 'Это не похоже на выписку Kaspi Gold. Загрузи выписку по карте из приложения Kaspi.kz.' :
        m === 'noops' ? 'В выписке нет операций. Выбери период побольше, лучше за год.' :
        'Не получилось открыть PDF. Скачай выписку заново и попробуй ещё раз.'
      );
    } finally {
      drop.classList.remove('busy');
      drop.querySelector('.drop-title').textContent = 'Загрузить выписку';
      $('file').value = '';
    }
  }
  $('file').addEventListener('change', (e) => e.target.files[0] && handle(e.target.files[0]));
  const drop = $('drop');
  ['dragover', 'dragenter'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
  drop.addEventListener('drop', (e) => { e.preventDefault(); e.dataTransfer.files[0] && handle(e.dataTransfer.files[0]); });
  $('again').addEventListener('click', () => { $('result').hidden = true; $('home').hidden = false; S = null; });

  // ───── поделиться ─────
  function download(b, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function shareFile(b, name, text) {
    const f = new File([b], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], text }); } catch (_) {} }
    else download(b, name);
  }
  $('save').addEventListener('click', async () => download(await chequePNG(chequeData(S)), 'chek-kaspi.png'));
  $('share').addEventListener('click', async () => shareFile(await chequePNG(chequeData(S)), 'chek-kaspi.png', `Мой чек за год. Сделай свой: ${SITE}`));

  async function battlePNG() {
    await document.fonts.ready;
    const me = mine(S), W = 1080, H = 1920, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = C.emDeep; g.fillRect(0, 0, W, H);
    guilloche(g, W, H, C.gold, 0.07, 24);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = C.gold; g.font = F(400, 150, 'Prata'); g.fillText('Батл', W / 2, 300);
    g.fillStyle = C.mint; g.font = F(600, 38); g.fillText(`кто больше тратит ${periodWord(S)}`, W / 2, 380);
    const nameA = me.n, nameB = CH.n;
    fitFont(g, nameA, 400, 800, 52); g.fillText(nameA, 290, 530);
    fitFont(g, nameB, 400, 800, 52); g.fillText(nameB, 790, 530);
    let y = 660;
    for (const [k, label] of BATTLE_ROWS) {
      const a = me[k] || 0, b = CH[k] || 0;
      g.fillStyle = 'rgba(232,241,228,.07)'; g.fillRect(70, y - 90, W - 140, 176);
      g.font = F(400, 30); g.fillStyle = '#cfe0d6'; g.fillText(label, W / 2, y - 52);
      for (const [v, x, win] of [[a, 290, a > b], [b, 790, b > a]]) {
        g.fillStyle = win ? C.gold : 'rgba(232,241,228,.6)';
        fitFont(g, fmt(v), 400, 400, win ? 84 : 68, 'Prata'); g.fillText(fmt(v), x, y + 58);
      }
      y += 190;
    }
    g.fillStyle = C.mint; g.fillRect(70, y - 50, W - 140, 190);
    g.fillStyle = C.wine; const v = battleVerdict(me, CH); fitFont(g, v, W - 220, 800, 46); g.fillText(v, W / 2, y + 62);
    g.fillStyle = C.gold; g.font = F(600, 34); g.fillText(`Устрой свой батл: ${SITE}`, W / 2, H - 90);
    return new Promise((res) => c.toBlob(res, 'image/png'));
  }
  $('shareBattle').addEventListener('click', async () => shareFile(await battlePNG(), 'batl-kaspi.png', `Батл трат: ${battleVerdict(mine(S), CH)}`));
  $('challenge').addEventListener('click', async () => {
    const url = challengeUrl(S);
    const text = `Я потратил(а) ${tg(S.spent)} ${periodWord(S)}. Слабо больше? Батл:`;
    if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text} ${url}`); $('challenge').textContent = 'Ссылка скопирована ✓'; setTimeout(() => ($('challenge').textContent = 'Вызвать друга на батл'), 2500); }
    catch (_) { prompt('Скопируй ссылку и отправь другу:', url); }
  });
  $('nick').addEventListener('input', () => { if (CH && S && !$('result').hidden) $('battleVerdict').textContent = battleVerdict(mine(S), CH); });

  if (CH) {
    $('challengeBanner').hidden = false;
    $('challengeText').textContent = `${CH.n} потратил(а) ${tg(CH.s)} на покупки. Загрузи свою выписку и узнай, кто тратит больше.`;
  }

  // ───── демо-данные: для проверки и промо, без чьей-либо выписки ─────
  function demo() {
    const D = (s) => { const [d, m, y] = s.split('.'); return new Date(Date.UTC(2000 + +y, +m - 1, +d)); };
    return {
      from: D('08.12.25'), to: D('08.12.26'), days: 366, ops: 812, spent: 412380, buys: 486, sent: 158200, sends: 61, cash: 0, received: 240000, selfTopups: 12,
      cats: [
        { key: 'delivery', name: 'Доставка еды', emoji: '🛵', sum: 96400, n: 38 },
        { key: 'fastfood', name: 'Фастфуд и кафе', emoji: '🌯', sum: 71250, n: 64 },
        { key: 'grocery', name: 'Продукты и маркеты', emoji: '🛒', sum: 68900, n: 121 },
        { key: 'other', name: 'Магазины и прочее', emoji: '🧾', sum: 61330, n: 70 },
        { key: 'taxi', name: 'Такси', emoji: '🚕', sum: 44800, n: 29 },
        { key: 'digital', name: 'Подписки и игры', emoji: '🎮', sum: 31700, n: 14 },
        { key: 'transit', name: 'Проезд', emoji: '🚌', sum: 9800, n: 98 },
      ],
      fav: { name: 'Wolt', pretty: 'Wolt', n: 38, sum: 96400, cat: 'delivery' }, merchantsCount: 74,
      topPerson: { name: 'Алихан Б.', n: 17, sum: 42500 }, people: 23, sponsor: { name: 'Мама', n: 30, sum: 180000 },
      topDay: D('14.02.26'), topDaySum: 38900, topDayWhat: ['Flowers Bar', 'Wolt'],
      small: { n: 214, sum: 112600 }, topWeekday: 4, biggest: null,
    };
  }

  window.__chek = { chequeData, chequePNG, battlePNG, handle, go, startStory: (s) => { S = s; startStory(s); }, openCheque: (s) => { S = s; openCheque(); }, demo, challengeUrl: () => challengeUrl(S) };
})();
