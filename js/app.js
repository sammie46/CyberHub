(function () {
  'use strict';

  var SERIES = window.SERIES || [];
  var articles = (window.ARTICLES || []).slice();
  var SITE = window.SITE || {};
  var author = SITE.author || {};
  var social = SITE.social || SITE.links || {};
  var about = SITE.about || {};
  var LANGS = ['bg', 'en'];
  var lang = 'bg';

  try {
    var saved = localStorage.getItem('lang');
    if (LANGS.indexOf(saved) !== -1) lang = saved;
    else if ((navigator.language || '').toLowerCase().indexOf('bg') !== 0) lang = 'en';
  } catch (e) { /* localStorage може да е недостъпен */ }

  var root = document.getElementById('app');
  var main = document.getElementById('main');
  var nav = document.getElementById('site-nav');
  var toggle = document.getElementById('menu-toggle');

  /* Състояние на търсенето/филтрите: пази се при смяна на езика, нулира се при навигация */
  var state;
  function resetState() { state = { art: { q: '', series: 'all', sort: 'new' }, ser: { q: '', status: 'all' }, inner: { q: '' } }; }
  resetState();

  function t(key) { return window.I18N[lang][key]; }
  function fmt(s, o) { return s.replace(/\{(\w+)\}/g, function (m, k) { return o[k]; }); }

  /* Безопасно създаване на елементи: само textContent, без innerHTML */
  function el(tag, props, children) {
    var node = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === 'class') node.className = props[k];
      else if (k === 'text') node.textContent = props[k];
      else node.setAttribute(k, props[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }
  function txt(s) { return document.createTextNode(s); }
  function link(href, cls, children) { return el('a', { href: href, 'class': cls }, children); }
  function safeUrl(u) {
    if (typeof u !== 'string' || u.indexOf('https://') !== 0) return null;
    try { return new URL(u).protocol === 'https:' ? u : null; } catch (e) { return null; }
  }
  function extLink(url, label, cls) {
    return el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', 'class': cls || '' }, [txt(label)]);
  }
  /* Cyber (бяло) + Hub (розово), без градиент */
  function brandName() { return el('span', { 'class': 'brand-name' }, [txt('Cyber'), el('span', { 'class': 'hub', text: 'Hub' })]); }
  function logoImg(size) { return el('img', { 'class': 'logo', src: 'images/logo.png', alt: '', width: size, height: size }); }

  function inline(text, parent) {
    text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).forEach(function (part) {
      if (!part) return;
      if (part.slice(0, 2) === '**') parent.appendChild(el('strong', { text: part.slice(2, -2) }));
      else if (part[0] === '*') parent.appendChild(el('em', { text: part.slice(1, -1) }));
      else parent.appendChild(txt(part));
    });
    return parent;
  }
  function plain(text) { return text.replace(/\*/g, ''); }

  function bodyText(a) {
    var out = [];
    a.body[lang].forEach(function (b) { if (b[0] !== 'img') [].concat(b[1]).forEach(function (s) { out.push(plain(s)); }); });
    return out.join(' ');
  }
  function readMinutes(a) { return Math.max(1, Math.round(bodyText(a).split(/\s+/).filter(Boolean).length / 200)); }
  var hayCache = {};
  function haystack(a) {
    var k = a.id + lang;
    if (!hayCache[k]) {
      var kw = (a.keywords && a.keywords[lang]) || [];
      hayCache[k] = [a.title[lang], a.subtitle[lang], kw.join(' '), bodyText(a)].join(' ').toLowerCase();
    }
    return hayCache[k];
  }

  function dateEl(iso) {
    var p = iso.split('-');
    var label = new Intl.DateTimeFormat(t('locale'), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])));
    return el('time', { datetime: iso, text: label });
  }

  /* ---------- Данни ---------- */
  function seriesById(id) { return SERIES.filter(function (s) { return s.id === id; })[0] || null; }
  function seriesArticles(id) {
    var s = seriesById(id);
    var list = articles.filter(function (a) { return a.seriesId === id; });
    return list.sort(function (a, b) {
      if (s && s.type === 'alphabet') {
        var la = a.letter || '', lb = b.letter || '';
        if (la !== lb) return la < lb ? -1 : 1;
      }
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
    });
  }
  function byDate(list, dir) { return list.slice().sort(function (a, b) { return (a.date < b.date ? -1 : 1) * dir; }); }
  function seriesCount(s) {
    var list = seriesArticles(s.id);
    var n = list.length;
    if (s.type === 'alphabet' && s.total) {
      var seen = {}, letters = 0;
      list.forEach(function (a) {
        if (a.letter && !seen[a.letter]) { seen[a.letter] = true; letters++; }
      });
      var base = fmt(t('letterCount'), { n: letters, t: s.total });
      if (n > letters) return base + ' (' + fmt(t('articleMany'), { n: n }) + ')';
      return base;
    }
    return n === 1 ? t('articleOne') : fmt(t('articleMany'), { n: n });
  }
  function seriesHay(s) {
    var tags = (s.tags && s.tags[lang]) || [];
    var arts = seriesArticles(s.id).map(haystack).join(' ');
    return [s.title[lang], s.description[lang], tags.join(' '), arts].join(' ').toLowerCase();
  }

  /* ---------- Споделени части ---------- */
  function alphabetStrip(seriesId, activeLetter) {
    var published = {};
    seriesArticles(seriesId).forEach(function (a) {
      if (!a.letter) return;
      if (!published[a.letter]) published[a.letter] = [];
      published[a.letter].push(a);
    });
    var strip = el('ul', { 'class': 'alphabet', 'aria-label': t('published') });
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(function (ch) {
      var list = published[ch], li = el('li');
      if (list && list.length) {
        var href = list.length === 1 ? '#' + list[0].id : '#series/' + seriesId + '/' + ch;
        var l = link(href, 'on', [txt(ch)]);
        if (list.length === 1) {
          l.setAttribute('aria-label', t('letter') + ' ' + ch + ': ' + list[0].title[lang]);
        } else {
          l.setAttribute('aria-label', t('letter') + ' ' + ch + ': ' + fmt(t('articleMany'), { n: list.length }));
          l.setAttribute('title', list.map(function (x) { return x.title[lang]; }).join(' • '));
        }
        if (activeLetter && activeLetter === ch) l.setAttribute('aria-current', 'true');
        li.appendChild(l);
      } else li.appendChild(el('span', { text: ch }));
      strip.appendChild(li);
    });
    return strip;
  }

  function card(a) {
    var s = a.seriesId ? seriesById(a.seriesId) : null;
    var badge = s ? s.title[lang] + (a.letter ? ', ' + t('letter') + ' ' + a.letter : '') : t('standalone');
    return el('article', { 'class': 'card' }, [
      el('div', { 'class': 'card-img' }, [el('img', { src: a.cover, alt: '', loading: 'lazy' })]),
      el('div', { 'class': 'card-body' }, [
        el('p', { 'class': 'badge', text: badge }),
        el('h3', {}, [link('#' + a.id, 'card-link', [txt(a.title[lang])])]),
        el('p', { 'class': 'excerpt', text: a.subtitle[lang] }),
        el('p', { 'class': 'meta' }, [dateEl(a.date), el('span', { text: readMinutes(a) + ' ' + t('minRead') })])
      ])
    ]);
  }
  function seriesCard(s) {
    var img = s.cover ? el('img', { src: s.cover, alt: '', loading: 'lazy' }) : logoImg(64);
    return el('article', { 'class': 'card' }, [
      el('div', { 'class': s.cover ? 'card-img' : 'card-img noimg' }, [img]),
      el('div', { 'class': 'card-body' }, [
        el('p', { 'class': 'badge', text: s.status === 'completed' ? t('statusCompleted') : t('statusOngoing') }),
        el('h3', {}, [link('#series/' + s.id, 'card-link', [txt(s.title[lang])])]),
        el('p', { 'class': 'excerpt', text: s.description[lang] }),
        el('p', { 'class': 'meta' }, [el('span', { text: seriesCount(s) })])
      ])
    ]);
  }
  function grid(nodes) { return el('div', { 'class': 'cards' }, nodes); }

  function pageHead(title, text) {
    return el('div', { 'class': 'wrap page-head' }, [el('h1', { text: title }), text ? el('p', { 'class': 'lede', text: text }) : null]);
  }
  function section(id, title, children) {
    return el('section', { 'class': 'wrap', 'aria-labelledby': id }, [el('h2', { id: id, 'class': 'section-title', text: title })].concat(children));
  }

  /* Контроли за търсене/филтри */
  function field(id, label, control) { return el('div', { 'class': 'field' }, [el('label', { 'for': id, text: label }), control]); }
  function searchInput(id, value, onInput) {
    var i = el('input', { type: 'search', id: id, autocomplete: 'off' });
    i.value = value;
    i.addEventListener('input', function () { onInput(i.value); });
    return i;
  }
  function selectBox(id, opts, value, onChange) {
    var s = el('select', { id: id });
    opts.forEach(function (o) { s.appendChild(el('option', { value: o[0], text: o[1] })); });
    s.value = value;
    s.addEventListener('change', function () { onChange(s.value); });
    return s;
  }
  function statusBits() {
    return {
      count: el('p', { 'class': 'count', 'aria-live': 'polite', 'aria-atomic': 'true' }),
      empty: el('p', { 'class': 'empty', text: t('noResults') }),
      clear: el('button', { type: 'button', 'class': 'btn-clear', text: t('clear') })
    };
  }

  /* ---------- Страници ---------- */
  function renderHome() {
    var f = document.createDocumentFragment();
    f.appendChild(el('section', { 'class': 'wrap hero' }, [
      el('h1', { text: t('heroTitle') }),
      el('p', { 'class': 'lede', text: t('heroText') }),
      el('div', { 'class': 'actions' }, [link('#articles', 'btn btn-primary', [txt(t('ctaArticles'))])])
    ]));
    var feat = SERIES.filter(function (s) { return s.type === 'alphabet'; })[0];
    if (feat) {
      f.appendChild(el('section', { 'class': 'wrap', 'aria-labelledby': 'feat-h' }, [
        el('div', { 'class': 'feature' }, [
          el('h2', { id: 'feat-h', text: feat.title[lang] }),
          el('p', { text: feat.description[lang] }),
          alphabetStrip(feat.id),
          link('#series/' + feat.id, 'text-link', [txt(t('toSeries'))])
        ])
      ]));
    }
    f.appendChild(section('latest-h', t('latest'), [grid(byDate(articles, -1).slice(0, 6).map(card))]));
    f.appendChild(el('p', { 'class': 'wrap more-link' }, [link('#articles', 'text-link', [txt(t('allArticlesLink'))])]));
    document.title = t('brand') + ' | ' + t('heroTitle');
    return f;
  }

  function renderArticles() {
    var st = state.art, f = document.createDocumentFragment();
    var results = el('div'), bits = statusBits();
    var qIn = searchInput('art-q', st.q, function (v) { st.q = v; update(); });
    var serOpts = [['all', t('all')]].concat(SERIES.map(function (s) { return [s.id, s.title[lang]]; })).concat([['standalone', t('standaloneOpt')]]);
    var serSel = selectBox('art-series', serOpts, st.series, function (v) { st.series = v; update(); });
    var sortSel = selectBox('art-sort', [['new', t('sortNew')], ['old', t('sortOld')], ['az', t('sortAz')]], st.sort, function (v) { st.sort = v; update(); });

    function update() {
      var q = st.q.trim().toLowerCase();
      var list = articles.filter(function (a) {
        if (st.series === 'standalone') { if (a.seriesId) return false; }
        else if (st.series !== 'all' && a.seriesId !== st.series) return false;
        return !q || haystack(a).indexOf(q) !== -1;
      });
      if (st.sort === 'az') list.sort(function (a, b) { return a.title[lang].localeCompare(b.title[lang], lang); });
      else list = byDate(list, st.sort === 'old' ? 1 : -1);
      results.textContent = '';
      if (list.length) results.appendChild(grid(list.map(card)));
      bits.empty.hidden = list.length > 0;
      bits.count.textContent = fmt(t('results'), { n: list.length });
      bits.clear.hidden = !(st.q || st.series !== 'all' || st.sort !== 'new');
    }
    bits.clear.addEventListener('click', function () {
      st.q = ''; st.series = 'all'; st.sort = 'new';
      qIn.value = ''; serSel.value = 'all'; sortSel.value = 'new';
      update(); qIn.focus();
    });

    f.appendChild(pageHead(t('navArticles'), t('articlesText')));
    f.appendChild(el('div', { 'class': 'wrap' }, [
      el('div', { 'class': 'controls', role: 'search' }, [
        field('art-q', t('searchArticles'), qIn), field('art-series', t('filterSeries'), serSel), field('art-sort', t('sort'), sortSel)
      ]),
      el('div', { 'class': 'status-row' }, [bits.count, bits.clear]),
      bits.empty, results
    ]));
    update();
    document.title = t('navArticles') + ' | ' + t('brand');
    return f;
  }

  function renderSeriesCatalog() {
    var st = state.ser, f = document.createDocumentFragment();
    var results = el('div'), bits = statusBits();
    var qIn = searchInput('ser-q', st.q, function (v) { st.q = v; update(); });
    var statSel = selectBox('ser-status', [['all', t('all')], ['ongoing', t('ongoing')], ['completed', t('completed')]], st.status, function (v) { st.status = v; update(); });

    function update() {
      var q = st.q.trim().toLowerCase();
      var list = SERIES.filter(function (s) {
        if (st.status !== 'all' && (s.status || 'ongoing') !== st.status) return false;
        return !q || seriesHay(s).indexOf(q) !== -1;
      });
      results.textContent = '';
      if (list.length) results.appendChild(grid(list.map(seriesCard)));
      bits.empty.hidden = list.length > 0;
      bits.count.textContent = fmt(t('results'), { n: list.length });
      bits.clear.hidden = !(st.q || st.status !== 'all');
    }
    bits.clear.addEventListener('click', function () {
      st.q = ''; st.status = 'all'; qIn.value = ''; statSel.value = 'all'; update(); qIn.focus();
    });

    f.appendChild(pageHead(t('navSeries'), t('seriesCatalogText')));
    f.appendChild(el('div', { 'class': 'wrap' }, [
      el('div', { 'class': 'controls', role: 'search' }, [field('ser-q', t('searchSeries'), qIn), field('ser-status', t('status'), statSel)]),
      el('div', { 'class': 'status-row' }, [bits.count, bits.clear]),
      bits.empty, results
    ]));
    update();
    document.title = t('navSeries') + ' | ' + t('brand');
    return f;
  }

  function renderSeriesDetail(s, activeLetter) {
    var st = state.inner, f = document.createDocumentFragment();
    var all = seriesArticles(s.id), results = el('div'), bits = statusBits();
    var qIn = searchInput('in-q', st.q, function (v) { st.q = v; update(); });

    function update() {
      var q = st.q.trim().toLowerCase();
      var list = all.filter(function (a) {
        if (activeLetter && a.letter !== activeLetter) return false;
        return !q || haystack(a).indexOf(q) !== -1;
      });
      results.textContent = '';
      if (list.length) results.appendChild(grid(list.map(card)));
      bits.empty.hidden = list.length > 0;
      bits.count.textContent = (activeLetter ? t('letter') + ' ' + activeLetter + ' · ' : '') + fmt(t('results'), { n: list.length });
      bits.clear.hidden = !(st.q || activeLetter);
    }
    bits.clear.addEventListener('click', function () {
      st.q = ''; qIn.value = '';
      if (activeLetter) { location.hash = '#series/' + s.id; return; }
      update(); qIn.focus();
    });

    f.appendChild(el('div', { 'class': 'wrap page-head' }, [
      link('#series', 'back-link', [txt(t('backSeries'))]),
      el('h1', { text: s.title[lang] }),
      el('p', { 'class': 'lede', text: s.description[lang] }),
      el('p', { 'class': 'count-line', text: seriesCount(s) })
    ]));
    if (s.type === 'alphabet') f.appendChild(el('div', { 'class': 'wrap series-strip' }, [alphabetStrip(s.id, activeLetter)]));
    f.appendChild(el('div', { 'class': 'wrap' }, [
      el('h2', { 'class': 'section-title', text: t('seriesIn') }),
      el('div', { 'class': 'controls', role: 'search' }, [field('in-q', t('searchInSeries'), qIn)]),
      el('div', { 'class': 'status-row' }, [bits.count, bits.clear]),
      bits.empty, results
    ]));
    update();
    document.title = s.title[lang] + ' | ' + t('brand');
    return f;
  }

  function renderAbout() {
    var f = document.createDocumentFragment();
    var h1 = el('h1', {}, [brandName()]);
    f.appendChild(el('section', { 'class': 'wrap page-head about-hero' }, [h1, el('p', { 'class': 'lede', text: (about.mission && about.mission[lang]) || '' })]));

    var feats = el('div', { 'class': 'feat-grid' });
    (about.features || []).forEach(function (x) {
      feats.appendChild(el('div', { 'class': 'feat' }, [el('h3', { text: x.title[lang] }), el('p', { text: x.text[lang] })]));
    });
    f.appendChild(section('what-h', t('whatYouFind'), [feats]));

    if (about.grow) {
      f.appendChild(el('section', { 'class': 'wrap', 'aria-labelledby': 'grow-h' }, [
        el('div', { 'class': 'feature' }, [el('h2', { id: 'grow-h', text: t('howGrows') }), el('p', { text: about.grow[lang] })])
      ]));
    }

    var name = author.name && author.name[lang], bio = author.bio && author.bio[lang];
    var avatar = author.photo ? el('img', { 'class': 'avatar', src: author.photo, alt: '' })
      : name ? el('span', { 'class': 'avatar', 'aria-hidden': 'true', text: name.trim().charAt(0).toUpperCase() })
      : logoImg(56);
    var btns = el('div', { 'class': 'actions' });
    var li = safeUrl(social.linkedin), gh = safeUrl(social.github);
    if (li) btns.appendChild(extLink(li, t('followLinkedIn'), 'btn btn-primary'));
    if (gh) btns.appendChild(extLink(gh, t('github'), 'btn btn-ghost'));
    f.appendChild(section('author-h', t('aboutAuthor'), [
      el('div', { 'class': 'author-card' }, [
        avatar,
        el('div', { 'class': 'author-text' }, [
          name ? el('h3', { text: name }) : el('h3', {}, [brandName()]),
          el('p', { text: name ? (bio || '') : t('authorGeneric') }),
          btns.children.length ? btns : null
        ])
      ])
    ]));
    document.title = t('navAbout') + ' | ' + t('brand');
    return f;
  }

  function renderNotFound() {
    document.title = t('brand');
    return el('div', { 'class': 'wrap page-head' }, [el('h1', { text: t('notFound') }), link('#', 'text-link', [txt(t('navHome'))])]);
  }

  /* ---------- Статия ---------- */
  function renderBlock(b) {
    var type = b[0], c = b[1];
    if (type === 'h') return inline(c, el('h2'));
    if (type === 'p') return inline(c, el('p'));
    if (type === 'q') return inline(c, el('blockquote'));
    if (type === 'ul' || type === 'ol') {
      var list = el(type);
      c.forEach(function (s) { list.appendChild(inline(s, el('li'))); });
      return list;
    }
    if (type === 'img') return el('figure', {}, [el('img', { src: c, alt: b[2] || '', loading: 'lazy' })]);
    return null;
  }

  function authorLine(a) {
    var name = author.name && author.name[lang], bio = author.bio && author.bio[lang];
    var avatar = author.photo ? el('img', { 'class': 'avatar', src: author.photo, alt: '' })
      : name ? el('span', { 'class': 'avatar', 'aria-hidden': 'true', text: name.trim().charAt(0).toUpperCase() })
      : logoImg(48);
    var who = el('div', { 'class': 'who' }, [
      name ? el('strong', { text: name }) : el('strong', {}, [brandName()]),
      bio ? el('span', { 'class': 'bio', text: bio }) : null,
      el('span', { 'class': 'meta' }, [dateEl(a.date), el('span', { text: readMinutes(a) + ' ' + t('minRead') })])
    ]);
    return el('div', { 'class': 'byline' }, [avatar, who]);
  }

  function sourceItem(s) {
    var li = el('li');
    if (typeof s === 'string') { li.textContent = s; return li; }
    var url = safeUrl(s.url);
    if (url) li.appendChild(extLink(url, s.label)); else li.textContent = s.label;
    return li;
  }

  function pagerLink(a, label, cls) {
    return link('#' + a.id, 'pager-' + cls, [
      el('span', { 'class': 'pager-label', text: label }),
      el('span', { 'class': 'pager-title', text: (a.letter ? t('letter') + ' ' + a.letter + ': ' : '') + a.title[lang] })
    ]);
  }

  function renderArticle(a) {
    var s = a.seriesId ? seriesById(a.seriesId) : null;
    var f = document.createDocumentFragment();
    f.appendChild(el('div', { 'class': 'cover' }, [el('img', { src: a.cover, alt: '' })]));

    var body = el('div', { 'class': 'prose' });
    a.body[lang].forEach(function (b) { var n = renderBlock(b); if (n) body.appendChild(n); });

    var head = el('header', { 'class': 'article-head' }, [
      s ? el('p', { 'class': 'series' }, [txt(t('series') + ': '), link('#series/' + s.id, '', [txt(s.title[lang])]), txt(a.letter ? ', ' + t('letter') + ' ' + a.letter : '')])
        : el('p', { 'class': 'series', text: t('standalone') }),
      el('h1', { text: a.title[lang] }),
      el('p', { 'class': 'subtitle', text: a.subtitle[lang] }),
      authorLine(a)
    ]);

    var src = el('section', { 'class': 'sources', 'aria-labelledby': 'src-h' }, [el('h2', { id: 'src-h', text: t('sources') })]);
    var ul = el('ul');
    a.sources[lang].forEach(function (x) { ul.appendChild(sourceItem(x)); });
    src.appendChild(ul);

    var parts = [head, body, src];
    if (s) {
      var sib = seriesArticles(s.id), i = sib.indexOf(a);
      var pn = el('nav', { 'class': 'pager', 'aria-label': t('more') });
      if (sib[i - 1]) pn.appendChild(pagerLink(sib[i - 1], t('prev'), 'prev'));
      if (sib[i + 1]) pn.appendChild(pagerLink(sib[i + 1], t('next'), 'next'));
      if (pn.children.length) parts.push(pn);
    }
    f.appendChild(el('article', { 'class': 'column' }, parts));

    var others = articles.filter(function (x) { return x !== a; });
    if (others.length) f.appendChild(section('more-h', t('more'), [grid(others.map(card))]));
    f.appendChild(el('p', { 'class': 'wrap more-link' }, [link('#articles', 'text-link', [txt(t('back'))])]));
    document.title = a.title[lang] + ' | ' + t('brand');
    return f;
  }

  /* ---------- Footer ---------- */
  function renderFooter() {
    var f = document.getElementById('footer');
    f.textContent = '';
    var quick = el('ul');
    [['', 'navHome'], ['articles', 'navArticles'], ['series', 'navSeries'], ['about', 'navAbout']].forEach(function (r) {
      quick.appendChild(el('li', {}, [link('#' + r[0], '', [txt(t(r[1]))])]));
    });
    var cols = [
      el('div', { 'class': 'foot-col' }, [
        el('p', { 'class': 'foot-brand' }, [logoImg(30), brandName()]),
        el('p', { 'class': 'foot-desc', text: t('footerDesc') })
      ]),
      el('div', { 'class': 'foot-col' }, [el('h2', { 'class': 'foot-h', text: t('quick') }), quick])
    ];
    var ext = el('ul');
    [['linkedin', 'LinkedIn'], ['github', 'GitHub']].forEach(function (p) {
      var url = safeUrl(social[p[0]]);
      if (url) ext.appendChild(el('li', {}, [extLink(url, p[1])]));
    });
    if (ext.children.length) cols.push(el('div', { 'class': 'foot-col' }, [el('h2', { 'class': 'foot-h', text: t('connect') }), ext]));
    f.appendChild(el('div', { 'class': 'foot-in' }, cols));
    f.appendChild(el('p', { 'class': 'foot-bottom', text: '© ' + new Date().getFullYear() + ' ' + t('brand') + '. ' + t('rights') }));
  }

  /* ---------- Хедър, роутер ---------- */
  function applyChrome(active) {
    document.documentElement.lang = lang;
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (n) { n.textContent = t(n.getAttribute('data-i18n')); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-aria]'), function (n) { n.setAttribute('aria-label', t(n.getAttribute('data-i18n-aria'))); });
    Array.prototype.forEach.call(nav.querySelectorAll('a'), function (a) {
      if (a.getAttribute('data-route') === active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    Array.prototype.forEach.call(document.querySelectorAll('#lang-switch button'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-lang') === lang ? 'true' : 'false');
    });
  }
  function closeMenu() { nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }

  function route(scrollTop) {
    var id = '';
    try { id = decodeURIComponent(location.hash.replace(/^#/, '')); } catch (e) { id = null; } /* повреден URL */
    var active = null, view = null, parts = id ? id.split('/') : [];
    if (id === null) view = renderNotFound();
    else if (id === '') { active = ''; view = renderHome(); }
    else if (id === 'articles') { active = 'articles'; view = renderArticles(); }
    else if (id === 'series') { active = 'series'; view = renderSeriesCatalog(); }
    else if (parts[0] === 'series' && parts.length === 2 && seriesById(parts[1])) { active = 'series'; view = renderSeriesDetail(seriesById(parts[1]), ''); }
    else if (parts[0] === 'series' && parts.length === 3 && seriesById(parts[1]) && /^[A-Za-z]$/.test(parts[2])) { active = 'series'; view = renderSeriesDetail(seriesById(parts[1]), parts[2].toUpperCase()); }
    else if (id === 'about') { active = 'about'; view = renderAbout(); }
    else {
      var a = articles.filter(function (x) { return x.id === id; })[0];
      if (a) { active = 'articles'; view = renderArticle(a); } else view = renderNotFound();
    }
    applyChrome(active);
    renderFooter();
    root.textContent = '';
    root.appendChild(view);
    closeMenu();
    if (scrollTop) window.scrollTo(0, 0);
  }

  document.querySelector('.skip').addEventListener('click', function (e) {
    e.preventDefault(); main.focus(); main.scrollIntoView();
  });
  toggle.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && nav.classList.contains('open')) { closeMenu(); toggle.focus(); }
  });
  document.getElementById('lang-switch').addEventListener('click', function (e) {
    var btn = e.target.closest('button');
    if (!btn || LANGS.indexOf(btn.getAttribute('data-lang')) === -1) return;
    lang = btn.getAttribute('data-lang');
    try { localStorage.setItem('lang', lang); } catch (err) { /* ignore */ }
    var y = window.scrollY;
    route(false);
    window.scrollTo(0, y);
  });
  window.addEventListener('hashchange', function () { resetState(); route(true); });
  route(false);
})();
