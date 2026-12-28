(function () {
  'use strict';
  var app = document.getElementById('app');
  var FAV_KEY = 'dk-fav';
  var EXPAND_KEY = 'dk-expand';
  var BATCH = 10;
  var WEEK = ['日', '一', '二', '三', '四', '五', '六'];
  var indexCache = null;
  var dayCache = {};

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function getJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    });
  }
  function loadIndex() {
    if (indexCache) return Promise.resolve(indexCache);
    return getJSON('data/index.json').then(function (j) { indexCache = j.days || []; return indexCache; })
      .catch(function () { indexCache = []; return indexCache; });
  }
  function loadDay(date) {
    if (dayCache[date]) return Promise.resolve(dayCache[date]);
    return getJSON('data/' + date + '.json').then(function (j) { dayCache[date] = j; return j; });
  }
  function favs() {
    try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch (e) { return []; }
  }
  function toggleFav(id) {
    var f = favs(), i = f.indexOf(id);
    if (i < 0) f.unshift(id); else f.splice(i, 1);
    localStorage.setItem(FAV_KEY, JSON.stringify(f));
    return i < 0;
  }
  function fmtDate(d) {
    var t = new Date(d + 'T00:00:00');
    return (t.getMonth() + 1) + ' 月 ' + t.getDate() + ' 日・星期' + WEEK[t.getDay()];
  }
  function setNav(name) {
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      a.classList.toggle('on', a.getAttribute('data-nav') === name);
    });
  }

  var SHARE_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>';

  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.setAttribute('role', 'status');
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }

  // 手機用系統分享選單；不支援時改成複製文字與連結
  function shareCard(btn) {
    var url = location.origin + location.pathname + '#/card/' + btn.getAttribute('data-share');
    var title = btn.getAttribute('data-title');
    var take = btn.getAttribute('data-take');
    var text = title + (take ? '\n' + take : '');
    function copy() {
      var full = text + '\n' + url;
      var p = navigator.clipboard ? navigator.clipboard.writeText(full) : Promise.reject();
      p.then(function () { toast('已複製，可以貼給朋友'); }, function () { window.prompt('複製這個連結來分享', url); });
    }
    if (!navigator.share) { copy(); return; }
    navigator.share({ title: title, text: text, url: url }).catch(function (e) {
      if (e.name !== 'AbortError') copy(); // AbortError 是使用者自己取消
    });
  }

  function card(it, date, noId) {
    var id = date + '|' + it.cat;
    var on = favs().indexOf(id) >= 0;
    var flag = it.code ? '<img class="flag" src="https://flagcdn.com/w320/' + esc(it.code) + '.png" alt="' + esc(it.subtitle) + ' 國旗" loading="lazy">' : '';
    var body = String(it.body || '').split(/\n\s*\n/).map(function (p) {
      return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>';
    }).join('');
    var kws = (it.keywords || []).map(function (k) { return '<a class="kw" href="#/archive?q=' + encodeURIComponent(k) + '">#' + esc(k) + '</a>'; }).join('');
    var hex = '';
    if (it.hexagram) {
      var h = it.hexagram, bars = '';
      for (var li = 5; li >= 0; li--) bars += h.lines.charAt(li) === '1' ? '<i class="yang"></i>' : '<i class="yin"><b></b><b></b></i>';
      hex = '<div class="hex"><div class="hex-lines">' + bars + '</div><div class="hex-name"><b>' + esc(h.name) + '</b><span>第 ' + h.no + ' 卦・' + esc(h.full) + '</span><span>上' + esc(h.upper) + '・下' + esc(h.lower) + '</span></div></div>';
    }
    var pic = it.image ? '<figure class="pic' + (it.tarot ? ' tarot' : '') + '"><img src="' + esc(it.image) + '" alt="' + esc(it.title) + '" loading="lazy" onerror="this.parentNode.remove()">' +
      (it.image_credit ? '<figcaption><a href="' + esc(it.image_credit) + '" target="_blank" rel="noopener">圖片：Wikimedia Commons</a></figcaption>' : '') + '</figure>' : '';
    var nextHtml = '';
    if (it.next_hint) {
      var nd = new Date(date + 'T00:00:00'); nd.setDate(nd.getDate() + 1);
      var ns = nd.getFullYear() + '-' + String(nd.getMonth() + 1).padStart(2, '0') + '-' + String(nd.getDate()).padStart(2, '0');
      var has = (indexCache || []).some(function (x) { return x.date === ns; });
      var inner = '<span class="nl">明日預告' + (it.next_sub && it.next_sub !== it.sub ? '・' + esc(it.next_sub) : '') + '</span>' + esc(it.next_hint);
      nextHtml = has ? '<a class="next" href="#/day/' + ns + '" data-jump="' + esc(it.cat) + '">' + inner + ' ›</a>' : '<p class="next">' + inner + '</p>';
    }
    var wiki = it.wiki ? '<a class="wiki" href="' + esc(it.wiki) + '" target="_blank" rel="noopener">維基百科 ↗</a>' : '';
    return '<article class="card c-' + esc(it.cat) + '"' + (noId ? '' : ' id="' + esc(it.cat) + '"') + '>' +
      '<div class="meta"><a class="cat" href="#/cat/' + esc(it.cat) + '">' + esc(it.emoji) + ' ' + esc(it.cat_name) + '</a>' +
      '<span class="sub">' + esc(it.sub) + '</span>' +
      '<button class="share" data-share="' + esc(date + '/' + it.cat) + '" data-title="' + esc(it.title) + '" data-take="' + esc(it.takeaway) + '" aria-label="分享這張卡片">' + SHARE_ICON + '</button>' +
      '<button class="star' + (on ? ' on' : '') + '" data-fav="' + esc(id) + '" aria-label="收藏">' + (on ? '★' : '☆') + '</button></div>' +
      flag + hex + pic +
      '<h2>' + esc(it.title) + '</h2>' +
      (it.subtitle ? '<p class="subtitle">' + esc(it.subtitle) + '</p>' : '') +
      '<p class="take">' + esc(it.takeaway) + '</p>' +
      '<div class="body">' + body + '</div>' +
      '<div class="kws">' + kws + wiki + '</div>' + nextHtml + '</article>';
  }

  // 用日期當種子洗牌：每天順序不同，但同一天每次打開都一樣
  function shuffled(list, date) {
    var a = list.slice(), seed = 2166136261;
    for (var k = 0; k < date.length; k++) seed = Math.imul(seed ^ date.charCodeAt(k), 16777619);
    function rand() { // mulberry32
      seed = (seed + 0x6D2B79F5) | 0;
      var x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    }
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // 直接跳到某張卡片。上方圖片晚一步載入會把版面往下推，
  // 所以在使用者自己開始捲動之前，每載入一張圖就重新對準一次
  var stopPin = null;
  function jumpTo(id) {
    if (stopPin) stopPin();
    function align() {
      var el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' }); else stop();
    }
    function later() { requestAnimationFrame(function () { if (stopPin === stop) align(); }); }
    var userEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    var timer = setTimeout(stop, 8000);
    function stop() {
      clearTimeout(timer);
      app.removeEventListener('load', later, true);
      app.removeEventListener('error', later, true);
      userEvents.forEach(function (n) { window.removeEventListener(n, stop); });
      window.removeEventListener('hashchange', stop);
      if (stopPin === stop) stopPin = null;
    }
    stopPin = stop;
    app.addEventListener('load', later, true);
    app.addEventListener('error', later, true);
    userEvents.forEach(function (n) { window.addEventListener(n, stop, { passive: true }); });
    window.addEventListener('hashchange', stop);
    align();
  }

  function dayView(date, idx) {
    return loadDay(date).then(function (d) {
      var pos = idx.findIndex(function (x) { return x.date === date; });
      var newer = pos > 0 ? idx[pos - 1].date : null;
      var older = pos >= 0 && pos < idx.length - 1 ? idx[pos + 1].date : null;
      var st = d.solar_term;
      var items = shuffled(d.items, date);
      var toc = items.map(function (it) {
        return '<a href="#/day/' + date + '" data-jump="' + esc(it.cat) + '">' + esc(it.emoji) + ' ' + esc(it.cat_name) + '</a>';
      }).join('');
      app.innerHTML =
        '<section class="hero"><p class="date">' + esc(d.date) + '</p><h1>' + fmtDate(d.date) + '</h1>' +
        (st ? '<p class="term">節氣：<b>' + esc(st.name) + '</b>　下一個 ' + esc(st.next) + '（' + esc(st.next_date.slice(5).replace('-', '/')) + '）</p>' : '') +
        '<div class="pager">' + (older ? '<a href="#/day/' + older + '">‹ 前一天</a>' : '<span></span>') +
        (newer ? '<a href="#/day/' + newer + '">後一天 ›</a>' : '<span></span>') + '</div></section>' +
        '<nav class="toc">' + toc + '</nav>' +
        items.map(function (it) { return card(it, date); }).join('');
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  }

  // 分享連結打開的單卡頁
  function cardView(date, cat) {
    setNav('');
    return loadIndex().then(function () { return loadDay(date); }).then(function (d) {
      var it = d.items.find(function (x) { return x.cat === cat; });
      if (!it) throw new Error('no card');
      app.innerHTML = '<p class="favdate">' + esc(d.date) + '　' + fmtDate(d.date) + '</p>' + card(it, date) +
        '<p class="more-day"><a href="#/day/' + esc(date) + '">看這天的全部 ' + d.items.length + ' 則 ›</a></p>';
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  }

  function todayView() {
    setNav('today');
    return loadIndex().then(function (idx) {
      if (!idx.length) { app.innerHTML = '<p class="empty">還沒有內容，明天早上 6 點見。</p>'; return; }
      return dayView(idx[0].date, idx);
    });
  }

  function isExpanded() {
    try { return localStorage.getItem(EXPAND_KEY) === '1'; } catch (e) { return false; }
  }

  // 回顧展開模式：由新到舊，一次載入 BATCH 天，接近底部再載入下一批
  function fillCards(box, rows) {
    var pos = 0, busy = false;
    var more = document.createElement('p');
    more.className = 'more';
    box.after(more);
    var io = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) next();
    }, { rootMargin: '1000px' });
    function next() {
      if (!box.isConnected) { io.disconnect(); return; }
      if (busy) return;
      busy = true;
      more.textContent = '載入中…';
      var batch = rows.slice(pos, pos + BATCH);
      Promise.all(batch.map(function (r) { return loadDay(r.date).catch(function () { return null; }); })).then(function (docs) {
        if (!box.isConnected) { io.disconnect(); return; }
        box.insertAdjacentHTML('beforeend', batch.map(function (r, i) {
          var head = '<p class="favdate"><a href="#/day/' + r.date + '" data-jump="' + esc(r.cat) + '">' + r.date + '　' + fmtDate(r.date) + '</a></p>';
          var it = docs[i] && docs[i].items.find(function (x) { return x.cat === r.cat; });
          return head + (it ? card(it, r.date, true) : '<p class="empty">這天的內容載入失敗，請重新整理再試。</p>');
        }).join(''));
        pos += batch.length;
        busy = false;
        io.disconnect();
        if (pos < rows.length) { more.textContent = ''; io.observe(more); } else more.remove();
      });
    }
    next();
  }

  function archiveView(q, cat) {
    setNav('archive');
    return loadIndex().then(function (idx) {
      var cats = [];
      idx.forEach(function (d) { d.items.forEach(function (it) { if (cats.indexOf(it.cat) < 0) cats.push(it.cat); }); });
      var names = catNames();
      var ql = (q || '').toLowerCase();
      var months = {};
      var count = 0;
      var rows = [];
      var expand = !!cat && isExpanded();
      idx.forEach(function (d) {
        var items = d.items.filter(function (it) {
          if (cat && it.cat !== cat) return false;
          if (!ql) return true;
          return (it.title + ' ' + (it.keywords || []).join(' ')).toLowerCase().indexOf(ql) >= 0;
        });
        if (!items.length) return;
        count += items.length;
        if (cat) rows.push({ date: d.date, cat: cat });
        var m = d.date.slice(0, 7);
        (months[m] = months[m] || []).push({ d: d, items: items });
      });
      var chips = '<a class="chip' + (!cat ? ' on' : '') + '" href="#/archive' + (q ? '?q=' + encodeURIComponent(q) : '') + '">全部</a>' +
        cats.map(function (c) {
          return '<a class="chip' + (cat === c ? ' on' : '') + '" href="#/cat/' + c + '">' + esc(names[c] || c) + '</a>';
        }).join('');
      var html = '<section class="hero small"><h1>' + (cat ? esc(names[cat] || cat) : '回顧') + '</h1>' +
        '<p class="term">共 ' + idx.length + ' 天・' + count + ' 則</p>' +
        '<input id="q" type="search" placeholder="搜尋標題或關鍵詞" value="' + esc(q || '') + '"></section>' +
        '<div class="chips">' + chips + '</div>' +
        (cat ? '<label class="switch"><input id="expand" type="checkbox" role="switch"' + (expand ? ' checked' : '') + '><i></i>展開卡片</label>' : '');
      if (expand) html += '<div id="cards"></div>';
      else Object.keys(months).forEach(function (m) {
        html += '<h3 class="month">' + m.replace('-', ' 年 ') + ' 月</h3><ul class="list">';
        months[m].forEach(function (row) {
          html += '<li><a class="day" href="#/day/' + row.d.date + '">' + row.d.date.slice(5).replace('-', '/') + '</a><div>' +
            row.items.map(function (it) {
              return '<a class="ln" href="#/day/' + row.d.date + '" data-jump="' + esc(it.cat) + '"><span>' + esc(names[it.cat] || it.cat) + '</span>' + esc(it.title) + '</a>';
            }).join('') + '</div></li>';
        });
        html += '</ul>';
      });
      if (!count) html += '<p class="empty">找不到符合的內容。</p>';
      app.innerHTML = html;
      if (expand && rows.length) fillCards(document.getElementById('cards'), rows);
      var sw = document.getElementById('expand');
      if (sw) sw.addEventListener('change', function () {
        try { localStorage.setItem(EXPAND_KEY, sw.checked ? '1' : '0'); } catch (e) { /* 無法儲存就只影響這次 */ }
        archiveView(input.value, cat);
      });
      var input = document.getElementById('q');
      input.addEventListener('change', function () {
        location.hash = (cat ? '#/cat/' + cat : '#/archive') + (input.value ? '?q=' + encodeURIComponent(input.value) : '');
      });
    });
  }

  var CAT_NAMES = null;
  function catNames() { return CAT_NAMES || {}; }

  function favView() {
    setNav('fav');
    var f = favs();
    if (!f.length) { app.innerHTML = '<section class="hero small"><h1>收藏</h1></section><p class="empty">點卡片右上角的 ☆ 就能收藏。</p>'; return Promise.resolve(); }
    var dates = [];
    f.forEach(function (id) { var d = id.split('|')[0]; if (dates.indexOf(d) < 0) dates.push(d); });
    return Promise.all(dates.map(function (d) { return loadDay(d).catch(function () { return null; }); })).then(function (docs) {
      var map = {};
      docs.forEach(function (doc) { if (doc) map[doc.date] = doc; });
      app.innerHTML = '<section class="hero small"><h1>收藏</h1><p class="term">' + f.length + ' 則</p></section>' +
        f.map(function (id) {
          var p = id.split('|'), doc = map[p[0]];
          var it = doc && doc.items.find(function (x) { return x.cat === p[1]; });
          return it ? '<p class="favdate"><a href="#/day/' + p[0] + '">' + p[0] + '</a></p>' + card(it, p[0]) : '';
        }).join('');
    });
  }

  function route() {
    var h = location.hash.replace(/^#/, '') || '/';
    var qs = '';
    var qi = h.indexOf('?');
    if (qi >= 0) { qs = h.slice(qi + 1); h = h.slice(0, qi); }
    var q = new URLSearchParams(qs).get('q') || '';
    var m;
    var p;
    if ((m = h.match(/^\/day\/(\d{4}-\d{2}-\d{2})$/))) {
      setNav('');
      p = loadIndex().then(function (idx) { return dayView(m[1], idx); });
    } else if ((m = h.match(/^\/card\/(\d{4}-\d{2}-\d{2})\/(\w+)$/))) p = cardView(m[1], m[2]);
    else if ((m = h.match(/^\/cat\/(\w+)$/))) p = archiveView(q, m[1]);
    else if (h === '/archive') p = archiveView(q, '');
    else if (h === '/fav') p = favView();
    else p = todayView();
    p.catch(function () { app.innerHTML = '<p class="empty">找不到這天的內容。</p>'; });
  }

  app.addEventListener('click', function (e) {
    var share = e.target.closest('[data-share]');
    if (share) { shareCard(share); return; }
    var star = e.target.closest('[data-fav]');
    if (star) {
      var on = toggleFav(star.getAttribute('data-fav'));
      star.classList.toggle('on', on);
      star.textContent = on ? '★' : '☆';
      return;
    }
    var jump = e.target.closest('[data-jump]');
    if (jump) {
      var target = jump.getAttribute('data-jump');
      var href = jump.getAttribute('href');
      var here = location.hash || '#/';
      var latest = indexCache && indexCache[0] && '#/day/' + indexCache[0].date;
      if (here === href || (here === '#/' && href === latest)) {
        e.preventDefault();
        jumpTo(target);
      } else {
        sessionStorage.setItem('dk-jump', target);
      }
    }
  });

  var origDayView = dayView;
  dayView = function (date, idx) {
    return origDayView(date, idx).then(function () {
      var t = sessionStorage.getItem('dk-jump');
      if (t) {
        sessionStorage.removeItem('dk-jump');
        jumpTo(t);
      }
    });
  };

  getJSON('categories.json').then(function (j) { CAT_NAMES = j; }).catch(function () { CAT_NAMES = {}; }).then(function () {
    window.addEventListener('hashchange', route);
    route();
  });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
