// Разбор выписки Kaspi Gold (PDF). Работает в браузере и в Node (для тестов).
// Ничего не отправляет в сеть: на вход — уже открытый pdf.js-документ.
(function (root) {
  const NBSP = /[   ]/g;

  // Собираем строки страницы: текстовые куски с одной высотой → одна строка
  async function linesFromPdf(pdf) {
    const out = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const rows = [];
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) continue;
        const y = it.transform[5], x = it.transform[4];
        let r = rows.find((r) => Math.abs(r.y - y) < 2.5);
        if (!r) rows.push((r = { y, items: [] }));
        r.items.push({ x, s: it.str.replace(NBSP, ' ') });
      }
      rows.sort((a, b) => b.y - a.y);
      for (const r of rows) {
        r.items.sort((a, b) => a.x - b.x);
        out.push({ page: p, items: r.items, text: r.items.map((i) => i.s.trim()).join(' ').replace(/\s+/g, ' ').trim() });
      }
    }
    return out;
  }

  const ROW = /^(\d{2})\.(\d{2})\.(\d{2})\s+([+-])\s*([\d ]+,\d{2})\s*₸\s+(\S+)\s*(.*)$/;

  // Категории покупок: по названию продавца
  const CATS = [
    ['delivery', 'Доставка еды', '🛵', /wolt|glovo|yandex\s*eda|яндекс\s*еда|chocofood|choco\s*food|delivery|доставк/i],
    ['taxi', 'Такси', '🚕', /yandex\.?\s*go|яндекс\s*go|indrive|uber|maxim|bolt|такси|taxi/i],
    ['transit', 'Проезд', '🚌', /оплата проезда|onay|avtobys|alempay|alta\b|метро|metro almaty|автобус/i],
    ['vending', 'Автоматы', '🥤', /аппарат самообслуживания|вендинг|vending/i],
    ['fastfood', 'Фастфуд и кафе', '🌯', /doner|донер|kfc|burger|бургер|mcdonald|макдон|hardee|salam bro|pizza|пицц|papa john|dodo|додо|sushi|суши|шаурм|shawarma|lavash|лаваш|coffee|кофе|starbucks|caf[eé]|кафе|кофейн|food|tandyr|тандыр|chicken|wings|bahandi|qazaq doner|gippo|grill|гриль|столовая|чайхан|ресторан|restaurant|bar\b|бар\b/i],
    ['grocery', 'Продукты и маркеты', '🛒', /magnum|small|galmart|anvar|ramstore|toimart|metro|супермаркет|supermarket|минимаркет|маркет|market|магазин|express|азык|azyk|продукт|дукен|дүкен|astykzhan|arbuz|вода|water|su\b/i],
    ['online', 'Онлайн-шопинг', '📦', /ozon|wildberries|\bwb\b|aliexpress|temu|lamoda|shein|kaspi\s*магазин|kaspi\s*shop/i],
    ['digital', 'Подписки и игры', '🎮', /steam|playstation|\bpsn\b|xbox|nintendo|apple\.com|itunes|app\s*store|google|spotify|yandex\s*plus|яндекс\s*плюс|netflix|youtube|ivi\b|kinopoisk|кинопоиск|anthropic|openai|chatgpt|discord|telegram|roblox|supercell|pubg|midasbuy|codashop|epic\s*games|riot|valve|tiktok|boosty|twitch/i],
    ['mobile', 'Связь', '📱', /tele2|beeline|билайн|activ|kcell|altel|izi\b|\bmobile\b/i],
    ['fun', 'Развлечения', '🎟️', /кино|cinema|kino|chaplin|kinopark|боулинг|bowling|караоке|marathon|марафон|парк|park|клуб|club|sport|спорт|fitness|фитнес/i],
  ];
  const OTHER = ['other', 'Магазины и прочее', '🧾'];
  function categorize(name) {
    for (const c of CATS) if (c[3].test(name)) return c;
    return OTHER;
  }

  // Как продавец называется на карточке: «ИП "RAKHAT GROUP"» → «RAKHAT GROUP»
  function prettyMerchant(n) {
    let s = n.replace(/^(ИП|ТОО|АО)\s+/i, '').replace(/^["«]|["»]$/g, '').replace(/["«»]/g, '').trim();
    if (/^билет\s+/i.test(s)) s = s.replace(/^билет\s+/i, '').replace(/\.\s*оплата проезда/i, '').trim() + ' (проезд)';
    return s || n;
  }

  function stats(lines, opts = {}) {
    // Владелец счёта: в шапке фамилия стоит в строке «Номер карты», имя — в строке «Номер счета».
    // Нужен только чтобы не считать «пополнил сам себе» спонсорством. Никуда не сохраняется.
    let self = null;
    const cardRow = lines.find((l) => /Номер карты/.test(l.text));
    const accRow = lines.find((l) => /Номер сч[её]та/.test(l.text));
    if (cardRow && accRow && cardRow.items[0] && accRow.items[0] && !/Номер/.test(cardRow.items[0].s) && !/Номер/.test(accRow.items[0].s)) {
      const sur = cardRow.items[0].s.trim(), first = accRow.items[0].s.trim().split(/\s+/)[0];
      if (sur && first) self = `${first} ${sur[0]}.`.toLowerCase();
    }
    const periodM = lines.map((l) => /за период с (\d\d\.\d\d\.\d\d) по (\d\d\.\d\d\.\d\d)/.exec(l.text)).find(Boolean);
    const isKaspi = lines.some((l) => /Kaspi Gold/i.test(l.text));

    const ops = [];
    for (const l of lines) {
      const m = ROW.exec(l.text);
      if (!m) continue;
      const d = new Date(Date.UTC(2000 + +m[3], +m[2] - 1, +m[1]));
      const amount = Math.round(parseFloat(m[5].replace(/ /g, '').replace(',', '.')));
      ops.push({ d, sign: m[4], amount, type: m[6], who: m[7].trim() });
    }
    if (!ops.length) return { error: isKaspi ? 'noops' : 'notkaspi' };

    const sum = (a) => a.reduce((s, o) => s + o.amount, 0);
    const buys = ops.filter((o) => o.sign === '-' && /^Покупка/i.test(o.type));
    // «+ Покупка» — возврат: вычитаем из трат, продавца и категории, но не считаем покупкой
    const refunds = ops.filter((o) => o.sign === '+' && /^Покупка/i.test(o.type));
    const sends = ops.filter((o) => o.sign === '-' && /^Перевод/i.test(o.type));
    const cashout = ops.filter((o) => o.sign === '-' && /^Снятие/i.test(o.type));
    const ins = ops.filter((o) => o.sign === '+' && /^Пополнение/i.test(o.type));
    const isSelf = (n) => self && n.toLowerCase() === self;

    // категории
    const cats = {};
    for (const o of [...buys, ...refunds]) {
      const c = categorize(o.who);
      const k = c[0], back = o.sign === '+';
      if (!cats[k]) cats[k] = { key: k, name: c[1], emoji: c[2], sum: 0, n: 0 };
      cats[k].sum += back ? -o.amount : o.amount; if (!back) cats[k].n++;
    }
    for (const k in cats) if (cats[k].sum <= 0) delete cats[k];
    const catList = Object.values(cats).sort((a, b) => b.sum - a.sum);

    // продавцы (EXPRESS и Express — одно и то же)
    const group = (arr, keyFn) => {
      const m = new Map();
      for (const o of arr) {
        const k = keyFn(o).toLowerCase();
        const e = m.get(k) || { name: keyFn(o), n: 0, sum: 0 };
        e.n++; e.sum += o.amount; m.set(k, e);
      }
      return [...m.values()];
    };
    const merchants = group(buys, (o) => o.who);
    for (const r of refunds) { const m = merchants.find((x) => x.name.toLowerCase() === r.who.toLowerCase()); if (m) m.sum -= r.amount; }
    merchants.sort((a, b) => b.n - a.n || b.sum - a.sum);
    const fav = merchants[0] ? { ...merchants[0], pretty: prettyMerchant(merchants[0].name), cat: categorize(merchants[0].name)[0] } : null;

    const people = group(sends.filter((o) => !isSelf(o.who)), (o) => o.who).sort((a, b) => b.sum - a.sum);
    const sponsors = group(ins.filter((o) => !isSelf(o.who)), (o) => o.who).sort((a, b) => b.sum - a.sum);
    const selfTopups = ins.filter((o) => isSelf(o.who));

    // дни
    const byDay = new Map();
    for (const o of [...buys, ...sends, ...cashout]) {
      const k = o.d.getTime();
      byDay.set(k, (byDay.get(k) || 0) + o.amount);
    }
    let topDay = null, topDaySum = 0;
    for (const [k, v] of byDay) if (v > topDaySum) { topDaySum = v; topDay = new Date(k); }
    const dayBuys = topDay ? buys.filter((o) => o.d.getTime() === topDay.getTime()).sort((a, b) => b.amount - a.amount) : [];

    // мелочь: покупки дешевле 1000 ₸
    const small = buys.filter((o) => o.amount < 1000);

    // дни недели (0 = понедельник)
    const wd = [0, 0, 0, 0, 0, 0, 0];
    for (const o of buys) wd[(o.d.getUTCDay() + 6) % 7] += o.amount;
    const topWeekday = wd.indexOf(Math.max(...wd));

    const first = ops.reduce((a, o) => (o.d < a ? o.d : a), ops[0].d);
    const last = ops.reduce((a, o) => (o.d > a ? o.d : a), ops[0].d);
    const parseD = (t) => { const [dd, mm, yy] = t.split('.'); return new Date(Date.UTC(2000 + +yy, +mm - 1, +dd)); };
    const from = periodM ? parseD(periodM[1]) : first, to = periodM ? parseD(periodM[2]) : last;
    const days = Math.max(1, Math.round((to - from) / 864e5) + 1);

    return {
      from, to, days,
      ops: ops.length,
      spent: sum(buys) - sum(refunds), buys: buys.length,
      // переводы самому себе (на свои карты в других банках) не считаем «друзьям»
      sent: sum(sends.filter((o) => !isSelf(o.who))), sends: sends.filter((o) => !isSelf(o.who)).length,
      cash: sum(cashout),
      received: sum(ins.filter((o) => !isSelf(o.who))), selfTopups: selfTopups.length,
      cats: catList,
      fav, merchantsCount: merchants.length,
      topPerson: people[0] || null, people: people.length,
      sponsor: sponsors[0] || null,
      topDay, topDaySum, topDayWhat: dayBuys.slice(0, 2).map((o) => prettyMerchant(o.who)),
      small: { n: small.length, sum: sum(small) },
      topWeekday,
      biggest: buys.reduce((a, o) => (!a || o.amount > a.amount ? o : a), null),
    };
  }

  // Сумма прописью: 365476 → «триста шестьдесят пять тысяч четыреста семьдесят шесть»
  function words(n) {
    n = Math.floor(n);
    if (n === 0) return 'ноль';
    const U = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
    const UF = ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
    const T = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
    const D = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
    const H = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
    const pl = (x, a, b, c) => { const k = x % 10, kk = x % 100; return k === 1 && kk !== 11 ? a : k >= 2 && k <= 4 && (kk < 12 || kk > 14) ? b : c; };
    const tri = (x, fem) => {
      const r = [H[Math.floor(x / 100)]], t = x % 100;
      if (t >= 10 && t < 20) r.push(T[t - 10]); else { r.push(D[Math.floor(t / 10)]); r.push((fem ? UF : U)[t % 10]); }
      return r.filter(Boolean).join(' ');
    };
    const parts = [];
    const bil = Math.floor(n / 1e9), mil = Math.floor(n / 1e6) % 1000, th = Math.floor(n / 1000) % 1000, rest = n % 1000;
    if (bil) parts.push(tri(bil) + ' ' + pl(bil, 'миллиард', 'миллиарда', 'миллиардов'));
    if (mil) parts.push(tri(mil) + ' ' + pl(mil, 'миллион', 'миллиона', 'миллионов'));
    if (th) parts.push(tri(th, true) + ' ' + pl(th, 'тысяча', 'тысячи', 'тысяч'));
    if (rest) parts.push(tri(rest));
    return parts.join(' ');
  }

  root.KaspiParse = { linesFromPdf, stats, words, categorize, prettyMerchant };
})(typeof window !== 'undefined' ? window : globalThis);
