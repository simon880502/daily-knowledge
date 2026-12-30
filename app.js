(function () {
  'use strict';
  var app = document.getElementById('app');
  var FAV_KEY = 'dk-fav';
  var EXPAND_KEY = 'dk-expand';
  var SET_KEY = 'dk-set';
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
  // 設定只存在這支裝置。hide：不看的分類；order：daily / fixed / pin；pin：置頂分類（依點選順序）
  function settings() {
    var s = {};
    try { s = JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch (e) { /* 用預設值 */ }
    return {
      hide: Array.isArray(s.hide) ? s.hide : [], pin: Array.isArray(s.pin) ? s.pin : [],
      order: s.order || 'daily', size: s.size || 'm', theme: s.theme || 'auto'
    };
  }
  function saveSettings(s) {
    try { localStorage.setItem(SET_KEY, JSON.stringify(s)); } catch (e) { toast('這個瀏覽器無法儲存設定'); }
    window.dkApply();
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
    var song = '';
    if (it.song) {
      var sg = it.song;
      song = '<div class="song">' + (sg.artwork ? '<img class="song-art" src="' + esc(sg.artwork) + '" alt="' + esc(sg.title) + ' 封面" loading="lazy" onerror="this.remove()">' : '') +
        '<div class="song-info"><b>' + esc(sg.title) + '</b><span>' + esc(sg.artist) + '</span>' + (sg.album ? '<span class="song-album">' + esc(sg.album) + '</span>' : '') +
        (sg.preview ? '<audio controls preload="none" src="' + esc(sg.preview) + '"></audio>' : '') +
        '<a class="apple" href="' + esc(sg.apple) + '" target="_blank" rel="noopener">在 Apple Music 聆聽 ↗</a></div></div>';
    }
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
      flag + hex + pic + song +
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

  function arranged(all, date, keep) {
    var s = settings();
    var list = s.order === 'fixed' ? all.slice() : shuffled(all, date);
    if (s.order === 'pin') {
      var rank = function (it) { var i = s.pin.indexOf(it.cat); return i < 0 ? s.pin.length : i; };
      list = list.map(function (it, i) { return [it, i]; })
        .sort(function (a, b) { return rank(a[0]) - rank(b[0]) || a[1] - b[1]; })
        .map(function (x) { return x[0]; });
    }
    // 從回顧或預告點進來的那張，就算分類已關閉也要看得到
    return list.filter(function (it) { return s.hide.indexOf(it.cat) < 0 || it.cat === keep; });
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
      var items = arranged(d.items, date, sessionStorage.getItem('dk-jump'));
      var hidden = d.items.length - items.length;
      var toc = items.map(function (it) {
        return '<a href="#/day/' + date + '" data-jump="' + esc(it.cat) + '">' + esc(it.emoji) + ' ' + esc(it.cat_name) + '</a>';
      }).join('');
      app.innerHTML =
        '<section class="hero"><p class="date">' + esc(d.date) + '</p><h1>' + fmtDate(d.date) + '</h1>' +
        (st ? '<p class="term">節氣：<b>' + esc(st.name) + '</b>　下一個 ' + esc(st.next) + '（' + esc(st.next_date.slice(5).replace('-', '/')) + '）</p>' : '') +
        '<div class="pager">' + (older ? '<a href="#/day/' + older + '">‹ 前一天</a>' : '<span></span>') +
        (newer ? '<a href="#/day/' + newer + '">後一天 ›</a>' : '<span></span>') + '</div></section>' +
        '<nav class="toc">' + toc + '</nav>' +
        (items.length ? '' : '<p class="empty">所有分類都關閉了。</p>') +
        items.map(function (it) { return card(it, date); }).join('') +
        (hidden ? '<p class="hid">有 ' + hidden + ' 個分類沒有顯示・<a href="#/settings">調整設定</a></p>' : '');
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

  function seg(key, now, opts) {
    return '<div class="seg" role="group">' + opts.map(function (o) {
      return '<button type="button" data-set="' + key + '" data-val="' + o[0] + '" aria-pressed="' + (now === o[0]) + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }

  var SUGGEST_API = 'https://daily-knowledge-suggest.daytrade-lab-cron.workers.dev';
  var suggestCat = 'any';

  function shortDate(d) { return d ? d.slice(5).replace('-', '/') : ''; }

  function suggestView() {
    setNav('suggest');
    var names = catNames();
    return Promise.all([loadIndex(), fetch(SUGGEST_API + '/suggestions', { cache: 'no-store' }).then(function (r) { return r.json(); })]).then(function (res) {
      var idx = res[0], j = res[1];
      var have = {};
      idx.forEach(function (d) { have[d.date] = true; });
      var chips = j.cats.map(function (c) {
        var label = c === 'any' ? '✨ 不限' : (names[c] || c);
        return '<button type="button" class="chip' + (c === suggestCat ? ' on' : '') + '" data-scat="' + esc(c) + '">' + esc(label) + '</button>';
      }).join('');
      var left = Math.max(0, j.limit - j.today);
      var pend = j.pending.map(function (x, i) {
        return '<li><span class="sq">' + (i + 1) + '</span><div><span class="sc">' + esc(x.cat === 'any' ? '不限' : (names[x.cat] || x.cat)) + '</span>' + esc(x.text) + '</div></li>';
      }).join('');
      var done = j.adopted.map(function (x) {
        var label = (names[x.used_cat] || x.used_cat) + '・' + shortDate(x.used_date);
        var link = have[x.used_date] ? '<a class="sdone" href="#/card/' + esc(x.used_date) + '/' + esc(x.used_cat) + '">' + esc(label) + ' ›</a>'
          : '<span class="sdone">' + esc(label) + ' 登場</span>';
        return '<li><div>' + esc(x.text) + link + '</div></li>';
      }).join('');
      app.innerHTML = '<section class="hero small"><h1>建議主題</h1><p class="term">想知道什麼？寫下來，AI 每天最多挑 2 則，排進隔天的卡片。</p></section>' +
        '<form class="suggest" id="sform"><h2>分類</h2><div class="chips">' + chips + '</div>' +
        '<p class="hint">世界國家、易經、塔羅是固定輪替，不開放建議。</p>' +
        '<textarea id="stext" maxlength="100" rows="3" placeholder="例如：為什麼貓咪喜歡鑽紙箱？"></textarea>' +
        '<div class="srow"><span id="scount">0 / 100</span><span>今天還能收 ' + left + ' 則</span></div>' +
        '<button class="send" type="submit"' + (left ? '' : ' disabled') + '>送出建議</button></form>' +
        '<h3 class="month">待採用（' + j.pending.length + '）</h3>' + (pend ? '<ol class="slist">' + pend + '</ol>' : '<p class="empty small">目前沒有待採用的建議</p>') +
        '<h3 class="month">已採用（' + j.adopted.length + '）</h3>' + (done ? '<ul class="slist">' + done + '</ul>' : '<p class="empty small">還沒有採用過的建議</p>');
      var ta = document.getElementById('stext');
      ta.addEventListener('input', function () { document.getElementById('scount').textContent = [...ta.value].length + ' / 100'; });
      document.getElementById('sform').addEventListener('submit', function (e) {
        e.preventDefault();
        var text = ta.value.trim();
        if (!text) { toast('先寫下想知道的主題'); return; }
        var btn = e.target.querySelector('.send');
        btn.disabled = true;
        fetch(SUGGEST_API + '/suggestions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cat: suggestCat, text: text }) })
          .then(function (r) { return r.json().then(function (b) { return [r.ok, b]; }); })
          .then(function (x) {
            if (!x[0]) { toast(x[1].error || '送出失敗'); btn.disabled = false; return; }
            toast('收到了，會排進之後的卡片');
            suggestView();
          }, function () { toast('連不上，稍後再試'); btn.disabled = false; });
      });
    }, function () {
      app.innerHTML = '<section class="hero small"><h1>建議主題</h1></section><p class="empty">建議服務暫時連不上，稍後再試。</p>';
    });
  }

  function settingsView(keepScroll) {
    setNav('settings');
    var s = settings(), names = catNames(), y = window.scrollY;
    var cats = Object.keys(names);
    app.innerHTML = '<section class="hero small"><h1>設定</h1><p class="term">只存在這台裝置，改了馬上生效</p></section>' +
      '<section class="set" id="pushset"><h2>通知</h2><p id="pushmsg">檢查中…</p><div class="links" id="pushbtns"></div></section>' +
      '<section class="set"><h2>字體大小</h2>' + seg('size', s.size, [['s', '小'], ['m', '中'], ['l', '大'], ['xl', '特大']]) + '</section>' +
      '<section class="set"><h2>深淺色</h2>' + seg('theme', s.theme, [['auto', '跟隨手機'], ['light', '淺色'], ['dark', '深色']]) + '</section>' +
      '<section class="set"><h2>卡片順序</h2>' + seg('order', s.order, [['daily', '每天洗牌'], ['fixed', '固定順序'], ['pin', '置頂優先']]) +
      '<p style="margin:10px 0 0">' + { daily: '每天的順序不同，同一天不會變。', fixed: '每天都照下面的分類順序。', pin: '在下面按「置頂」，照你按的順序排在最前面，其他的每天洗牌。' }[s.order] + '</p></section>' +
      '<section class="set"><h2>要看的分類</h2><p>關閉後每天的頁面不會顯示，回顧裡還是找得到。</p>' +
      '<div class="links"><button type="button" data-set="hide" data-val="none">全部打開</button><button type="button" data-set="hide" data-val="all">全部關閉</button></div>' +
      cats.map(function (c) {
        var off = s.hide.indexOf(c) >= 0, n = s.pin.indexOf(c);
        return '<div class="crow' + (off ? ' off' : '') + '"><span>' + esc(names[c]) + '</span>' +
          (s.order === 'pin' && !off ? '<button type="button" class="pin" data-set="pin" data-val="' + c + '" aria-pressed="' + (n >= 0) + '">' + (n >= 0 ? '第 ' + (n + 1) : '置頂') + '</button>' : '') +
          '<label class="switch"><input type="checkbox" role="switch" data-cat="' + c + '" aria-label="' + esc(names[c]) + '"' + (off ? '' : ' checked') + '><i></i></label></div>';
      }).join('') + '</section>';
    window.scrollTo({ top: keepScroll === true ? y : 0, behavior: 'instant' });
    initPush();
    return Promise.resolve();
  }

  var VAPID_PUBLIC = 'BC6rE3HQn1nGWqwIZh7WJSfrcYPPYbI7dRTXl2lELFo-yzcZPs9QdFkbHmSExpRT_FrIi4wZ5RkUmKXNNprkTnU';

  function b64urlToBytes(s) {
    var b = atob((s + '==='.slice((s.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
    return out;
  }

  function initPush() {
    var msg = document.getElementById('pushmsg'), box = document.getElementById('pushbtns');
    if (!msg) return;
    function show(text, buttons) {
      msg.textContent = text;
      box.innerHTML = '';
      (buttons || []).forEach(function (b) {
        var el = document.createElement('button');
        el.type = 'button'; el.textContent = b[0]; el.onclick = b[1];
        box.appendChild(el);
      });
    }
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    var standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      show(ios && !standalone ? 'iPhone 要先在 Safari 按「分享」→「加入主畫面」，從主畫面打開「每日常識」後，再回到這裡開啟通知。' : '這個瀏覽器不支援推播通知。');
      return;
    }
    if (Notification.permission === 'denied') {
      show('通知被關掉了。到手機的「設定 → 通知 → 每日常識」重新允許，再回來這裡。');
      return;
    }
    navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) {
        if (sub) {
          show('已開啟：每天早上 6 點推一則當天精選。', [['關閉通知', function () { disable(reg, sub); }]]);
          // 每次都向伺服器補登記一次，避免手機有訂閱、伺服器卻沒有
          register(sub).catch(function (e) {
            show('手機已開啟，但伺服器登記失敗（' + e.message + '）。', [['重新登記', function () { initPush(); }], ['關閉通知', function () { disable(reg, sub); }]]);
          });
        } else {
          show('開啟後，每天早上 6 點會推一則當天精選，點了直接打開。', [['開啟通知', function () { enable(reg); }]]);
        }
      });
    });
    function enable(reg) {
      msg.textContent = '設定中…';
      Notification.requestPermission().then(function (perm) {
        if (perm !== 'granted') { initPush(); return; }
        return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(VAPID_PUBLIC) }).then(function (sub) {
          return register(sub).then(function () {
              reg.showNotification('通知開好了', { body: '明天早上 6 點見。', icon: 'icons/icon-192.png', tag: 'hello' });
              initPush();
            });
        });
      }).catch(function (e) { show('開啟失敗（' + (e && e.message || e) + '），稍後再試一次。', [['再試一次', function () { enable(reg); }]]); });
    }
    function register(sub) {
      return fetch(SUGGEST_API + '/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub.toJSON()) })
        .then(function (r) {
          if (r.ok) return;
          return r.json().catch(function () { return {}; }).then(function (b) { throw new Error((b.error || 'HTTP') + ' ' + r.status); });
        });
    }
    function disable(reg, sub) {
      fetch(SUGGEST_API + '/push/unsubscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) })
        .catch(function () {}).then(function () { return sub.unsubscribe(); }).then(initPush);
    }
  }

  function flip(list, x) {
    var i = list.indexOf(x);
    if (i < 0) list.push(x); else list.splice(i, 1);
  }
  app.addEventListener('click', function (e) {
    var b = e.target.closest('[data-set]');
    if (!b) return;
    var key = b.getAttribute('data-set'), val = b.getAttribute('data-val'), s = settings();
    if (key === 'hide') { s.hide = val === 'all' ? Object.keys(catNames()) : []; if (val === 'all') s.pin = []; }
    else if (key === 'pin') flip(s.pin, val);
    else s[key] = val;
    saveSettings(s);
    settingsView(true);
    var again = app.querySelector('[data-set="' + key + '"][data-val="' + val + '"]');
    if (again) again.focus({ preventScroll: true });
  });
  app.addEventListener('change', function (e) {
    var c = e.target.getAttribute('data-cat');
    if (!c) return;
    var s = settings();
    flip(s.hide, c);
    if (s.hide.indexOf(c) >= 0) s.pin = s.pin.filter(function (x) { return x !== c; });
    saveSettings(s);
    settingsView(true);
    app.querySelector('[data-cat="' + c + '"]').focus({ preventScroll: true });
  });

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
    else if (h === '/settings') p = settingsView();
    else if (h === '/suggest') p = suggestView();
    else p = todayView();
    p.catch(function () { app.innerHTML = '<p class="empty">找不到這天的內容。</p>'; });
  }

  app.addEventListener('click', function (e) {
    var sc = e.target.closest('[data-scat]');
    if (sc) {
      suggestCat = sc.getAttribute('data-scat');
      document.querySelectorAll('[data-scat]').forEach(function (b) { b.classList.toggle('on', b === sc); });
      return;
    }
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
