/* 生物竞赛 · 遗传学复习 —— 单页应用（无依赖，可直接放到 GitHub Pages） */
(function () {
  'use strict';

  var D = window.GT_DATA || { sections: [], questions: [], cheatsheet: [], meta: {} };
  var SECTIONS = D.sections, QUESTIONS = D.questions, CHEAT = D.cheatsheet || [];
  var QMAP = {}, SMAP = {};
  QUESTIONS.forEach(function (q) { QMAP[q.id] = q; });
  SECTIONS.forEach(function (s) { SMAP[s.id] = s; });

  var app = document.getElementById('app');
  var tabbar = document.getElementById('tabbar');
  var toastEl = document.getElementById('toast');

  /* ---------- 运行环境与存储 ---------- */
  /* 同一份代码跑两种环境：
     · 小工具容器（存在 window.xhs）——按在线文档 §2.4 / §3.6 / §3.7：
       正常业务统一用容器 Storage（9.46.0+）；只有“取到有效版本且明确低于 9.46.0”
       才走浏览器存储兼容路径；版本未知、SDK/方法缺失、调用失败一律不回退。
     · 普通网页（GitHub Pages / 本地预览）——没有容器能力，直接用浏览器存储。 */
  var IN_CONTAINER = !!window.xhs;
  var STORE_KEY = 'gt.v1';
  var CLIENT_MIN_STORAGE = 9460;
  var CLIENT_MIN_VIBRATE = 9500;

  var runtime = {
    buildVersion: null,
    clientVersion: null,
    storage: 'pending', /* pending | platform | legacy | web | unavailable */
    miniTool: null
  };
  var store = { q: {}, wrong: {} };
  var saveWarned = false;

  function getMiniTool() {
    var xhs = window.xhs;
    return (xhs && xhs.miniTool) || null;
  }

  function readBuildVersion(launchOptions) {
    var env = launchOptions && launchOptions.miniToolEnv;
    var value = env && env.buildVersion;
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    if (!/^[1-9]\d{6,}$/.test(String(value))) return null;
    var version = Number(value);
    return isFinite(version) && Math.floor(version) === version ? version : null;
  }

  function getBuildVersion() {
    var sync = readBuildVersion(window.xhs && window.xhs.launchOptions);
    if (sync !== null) return Promise.resolve(sync);
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.getLaunchOptions !== 'function') return Promise.resolve(null);
    return Promise.resolve()
      .then(function () { return miniTool.getLaunchOptions(); })
      .then(function (lo) { return readBuildVersion(lo); })
      .catch(function () { return null; });
  }

  function clientVersionOf(buildVersion) {
    return buildVersion === null ? null : Math.floor(buildVersion / 1000);
  }

  function clientAtLeast(min) {
    return runtime.clientVersion !== null && runtime.clientVersion >= min;
  }

  function initStorage() {
    if (!IN_CONTAINER) {
      runtime.storage = 'web';             /* 普通网页：没有容器能力，直接用浏览器存储 */
      return Promise.resolve();
    }
    return getBuildVersion().then(function (bv) {
      runtime.buildVersion = bv;
      runtime.clientVersion = clientVersionOf(bv);
      runtime.miniTool = getMiniTool();
      var mt = runtime.miniTool;
      var hasStorage = !!(mt && typeof mt.setStorage === 'function' && typeof mt.getStorage === 'function');
      if (runtime.clientVersion !== null && runtime.clientVersion < CLIENT_MIN_STORAGE) {
        runtime.storage = 'legacy';        /* 唯一允许的浏览器存储兼容路径 */
      } else if (clientAtLeast(CLIENT_MIN_STORAGE) && hasStorage) {
        runtime.storage = 'platform';
      } else {
        runtime.storage = 'unavailable';   /* 版本未知或能力缺失：不回退 */
      }
    });
  }

  function normalizeStore(o) {
    if (!o || typeof o !== 'object') return null;
    o.q = o.q || {};
    o.wrong = o.wrong || {};
    return o;
  }

  /* ---------- 存储 ---------- */
  function loadStore() {
    var mt = runtime.miniTool;
    if (runtime.storage === 'platform') {
      return Promise.resolve()
        .then(function () { return mt.getStorage({ key: STORE_KEY }); })
        .then(function (res) {
          var raw = res && res.data;
          if (raw === null || raw === undefined || raw === '') return null;
          return JSON.parse(raw);
        })
        .then(normalizeStore)
        .catch(function () {
          /* 读取失败不代表没有历史数据：保留默认值并提示，不覆盖、不改读浏览器存储 */
          toast('读取本地记录失败，本次进度可能无法保存');
          return null;
        });
    }
    if (runtime.storage === 'legacy' || runtime.storage === 'web') {
      try {
        var raw = window.localStorage.getItem(STORE_KEY);
        return Promise.resolve(raw ? normalizeStore(JSON.parse(raw)) : null);
      } catch (e) {
        return Promise.resolve(null);
      }
    }
    return Promise.resolve(null);
  }

  function saveStore() {
    var payload;
    try { payload = JSON.stringify(store); } catch (e) { return; }
    if (runtime.storage === 'platform') {
      var mt = runtime.miniTool;
      Promise.resolve()
        .then(function () { return mt.setStorage({ key: STORE_KEY, data: payload }); })
        .then(function (res) {
          if (!res || res.errMsg !== 'setStorage:ok') throw new Error('write not confirmed');
        })
        .catch(function () {
          if (!saveWarned) { saveWarned = true; toast('进度保存失败，请稍后重试'); }
        });
    } else if (runtime.storage === 'legacy' || runtime.storage === 'web') {
      try { window.localStorage.setItem(STORE_KEY, payload); } catch (e) {}
    }
    /* unavailable：仅保存在内存，启动时已提示 */
  }

  function haptic(type) {
    if (!IN_CONTAINER) return;               /* 网页端不做振动，交给系统 */
    var mt = runtime.miniTool || getMiniTool();
    if (!mt || typeof mt.vibrateShort !== 'function') return;
    if (!clientAtLeast(CLIENT_MIN_VIBRATE)) return;
    try {
      var ret = mt.vibrateShort({ type: type });
      if (ret && typeof ret.catch === 'function') ret.catch(function () {});
    } catch (e) {}
  }

  function stat() {
    var ids = Object.keys(store.q), ok = 0;
    ids.forEach(function (id) { if (store.q[id].r === 'ok') ok++; });
    return { done: ids.length, ok: ok, total: QUESTIONS.length, rate: ids.length ? Math.round(ok / ids.length * 100) : 0 };
  }

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  /* 把 ^X、^{..}、^(..) 转上标；_X、_{..} 转下标 */
  function rich(t) {
    if (t == null) return '';
    var s = esc(t);
    s = s.replace(/\^\{([^}]*)\}|\^\(([^)]*)\)|\^([A-Za-z0-9])/g, function (m, a, b, c) {
      return '<sup>' + (a || b || c) + '</sup>';
    });
    s = s.replace(/_\{([^}]*)\}|_([A-Za-z0-9])/g, function (m, a, b) {
      return '<sub>' + (a || b) + '</sub>';
    });
    return s;
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('show'); }, 1800);
  }
  function kindTag(q) {
    var cls = q.kind === 'judge' ? 'k-judge' : (q.kind === 'multi' ? 'k-multi' : 'k-single');
    var label = q.kind === 'judge' ? '判断' : (q.kind === 'multi' ? '多选' : '单选');
    if (/原题已删除/.test(q.kindLabel)) label += '·删';
    return '<span class="tag ' + cls + '">' + label + '</span>';
  }
  function answerText(q) {
    var a = q.answer;
    if (q.kind === 'judge') return a.split('').join(' ');
    return a.split('').join('');
  }
  function qStatus(id) {
    var r = store.q[id];
    if (!r) return '';
    return r.r === 'ok' ? 'ok' : 'no';
  }

  /* ---------- 路由 ---------- */
  function parseHash() {
    var h = location.hash.replace(/^#/, '') || '/';
    var i = h.indexOf('?');
    var path = i >= 0 ? h.slice(0, i) : h;
    var qs = {};
    if (i >= 0) {
      h.slice(i + 1).split('&').forEach(function (kv) {
        if (!kv) return;
        var p = kv.split('=');
        qs[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
      });
    }
    return { path: path || '/', qs: qs };
  }

  function setTab(name) {
    Array.prototype.forEach.call(tabbar.querySelectorAll('.tab'), function (el) {
      el.classList.toggle('on', el.getAttribute('data-tab') === name);
    });
  }

  function route() {
    var r = parseHash(), p = r.path;
    window.scrollTo(0, 0);
    document.body.classList.toggle('practicing', p === '/p');
    if (p === '/' || p === '') { S = null; setTab('home'); viewHome(); }
    else if (p === '/sections') { S = null; setTab('sections'); viewSections(); }
    else if (p.indexOf('/s/') === 0) { S = null; setTab('sections'); viewSection(p.slice(3)); }
    else if (p === '/wrong') { S = null; setTab('wrong'); viewWrong(); }
    else if (p === '/cheat') { S = null; setTab('home'); viewCheat(); }
    else if (p === '/search') { S = null; setTab('home'); viewSearch(r.qs.q || ''); }
    else if (p === '/about') { S = null; setTab('home'); viewAbout(); }
    else if (p === '/p') { setTab('practice'); viewPractice(r.qs); }
    else { S = null; setTab('home'); viewHome(); }
  }

  /* ---------- 顶部栏 ---------- */
  function topbar(title, sub, right) {
    return '<div class="topbar"><div class="grow"><h1>' + esc(title) + '</h1>' +
      (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') + '</div>' +
      (right || '<a class="icon-btn" href="#/search" aria-label="搜索"><svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 4.99L20.49 19zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14z"/></svg></a>') +
      '</div>';
  }

  /* ---------- 首页 ---------- */
  var ICON = {
    dice: '<svg viewBox="0 0 24 24"><path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm2.5 4A1.5 1.5 0 1 0 9 8.5 1.5 1.5 0 0 0 7.5 7zm9 0A1.5 1.5 0 1 0 18 8.5 1.5 1.5 0 0 0 16.5 7zm-9 9A1.5 1.5 0 1 0 9 17.5 1.5 1.5 0 0 0 7.5 16zm9 0a1.5 1.5 0 1 0 1.5 1.5 1.5 1.5 0 0 0-1.5-1.5zm-4.5-4.5a1.5 1.5 0 1 0 1.5 1.5 1.5 1.5 0 0 0-1.5-1.5z"/></svg>',
    judge: '<svg viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>',
    book: '<svg viewBox="0 0 24 24"><path d="M4 4h7a2 2 0 0 1 2 2v13a3 3 0 0 0-2-1H4zm16 0h-7a2 2 0 0 0-2 2v13a3 3 0 0 1 2-1h7z"/></svg>',
    bolt: '<svg viewBox="0 0 24 24"><path d="M13 2 3 14h7l-1 8 11-13h-7z"/></svg>'
  };

  function viewHome() {
    var s = stat();
    var pct = Math.round(s.done / s.total * 100);
    var html = topbar(D.meta.title, D.meta.subtitle);
    html += '<div class="hero">' +
      '<div class="row">' +
        '<div><div class="big">' + s.done + '<small>/' + s.total + '</small></div><div class="label">已练题目</div></div>' +
        '<div class="divider"></div>' +
        '<div><div class="big">' + s.rate + '<small>%</small></div><div class="label">正确率</div></div>' +
        '<div class="divider"></div>' +
        '<div><div class="big">' + (s.done - s.ok) + '<small>题</small></div><div class="label">待巩固</div></div>' +
      '</div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="hint">' + (s.done === 0 ? '从任意板块开始，或直接来 10 道随机题' : '继续保持，错题会自动收进错题本') + '</div>' +
    '</div>';

    html += '<div class="quick">' +
      qi('dice', '随机 10 题', '全库随机抽题', '#/p?mode=random&n=10') +
      qi('judge', '判断题专项', '2026 新题型', '#/p?mode=judge') +
      qi('bolt', '错题重练', '只练做错的', '#/p?mode=wrong') +
      qi('book', '知识速查', '公式与结论', '#/cheat') +
    '</div>';

    html += '<div class="sec-title"><h2>按板块复习</h2><span class="more">' + SECTIONS.length + ' 个板块</span></div>';
    html += '<div class="sec-list">';
    SECTIONS.forEach(function (sec) {
      var done = 0;
      sec.subs.forEach(function (u) { u.qids.forEach(function (id) { if (store.q[id]) done++; }); });
      var p = sec.count ? Math.round(done / sec.count * 100) : 0;
      html += '<a class="sec-item" href="#/s/' + sec.id + '">' +
        '<div class="sec-num">' + esc(sec.num) + '</div>' +
        '<div class="sec-body">' +
          '<div class="sec-name">' + esc(sec.title) + '</div>' +
          '<div class="sec-meta">' + (sec.count ? sec.count + ' 道题 · 已完成 ' + done : '近三年未命题 · 仅要点') + '</div>' +
          (sec.count ? '<div class="mini-bar"><i style="width:' + p + '%"></i></div>' : '') +
        '</div>' +
        '<svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6z"/></svg>' +
      '</a>';
    });
    html += '</div>';

    html += '<div class="card flat" style="margin-top:16px">' +
      '<div style="font-size:12.5px;color:var(--ink3);line-height:1.8">' +
      '题库：2023 / 2024 / 2026 联赛真题 43 道，答案与官方答案表逐题核对。<br>' +
      '知识点：《遗传学 要点以及真题》《遗传学笔记》《遗传学期末知识点整理》。<br>' +
      '在浏览器菜单里选“添加到主屏幕”，可当离线 App 用。' +
      '</div>' +
      '<a href="#/about" style="display:inline-block;margin-top:8px;font-size:12.5px;color:var(--brand2);font-weight:600">关于与资料来源 ›</a>' +
    '</div>';

    app.innerHTML = html;
  }

  function qi(icon, t, d, href) {
    return '<a href="' + href + '"><span class="qi">' + ICON[icon] + '</span>' +
      '<span class="qbody"><span class="qt">' + esc(t) + '</span><span class="qd">' + esc(d) + '</span></span></a>';
  }

  /* ---------- 板块列表页 ---------- */
  function viewSections() {
    var html = topbar('全部板块', '共 ' + SECTIONS.length + ' 个板块 · ' + QUESTIONS.length + ' 道题');
    html += '<div class="sec-list">';
    SECTIONS.forEach(function (sec) {
      html += '<a class="sec-item" href="#/s/' + sec.id + '">' +
        '<div class="sec-num">' + esc(sec.num) + '</div>' +
        '<div class="sec-body"><div class="sec-name">' + esc(sec.title) + '</div>' +
        '<div class="sec-meta">' + (sec.count ? sec.count + ' 道题' : '暂无真题 · 仅要点') + '</div></div>' +
        '<svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6z"/></svg></a>';
    });
    html += '</div>';
    app.innerHTML = html;
  }

  /* ---------- 板块详情 ---------- */
  function viewSection(sid) {
    var sec = SMAP[sid];
    if (!sec) { location.hash = '#/sections'; return; }
    var tab = sectionTab[sid] || 'points';
    var html = topbar('板块' + sec.num, sec.title,
      '<a class="icon-btn" href="#/sections" aria-label="返回"><svg viewBox="0 0 24 24"><path d="M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z"/></svg></a>');
    html += '<a class="back" href="#/">‹ 首页</a>';
    html += '<div style="font-size:20px;font-weight:800;line-height:1.4;margin:2px 0 10px">' + esc(sec.title) + '</div>';
    if (sec.intro) html += '<div class="intro">' + rich(sec.intro) + '</div>';

    html += '<div class="segmented">' +
      '<button data-act="tab" data-tab="points" class="' + (tab === 'points' ? 'on' : '') + '">知识要点</button>' +
      '<button data-act="tab" data-tab="qs" class="' + (tab === 'qs' ? 'on' : '') + '">题目 · ' + sec.count + '</button>' +
      '</div>';

    if (tab === 'points') {
      sec.subs.forEach(function (u) {
        if (!u.points.length) return;
        html += '<div class="subhead"><span class="dot"></span><h3>' + esc(u.title) + '</h3></div>';
        html += '<div class="card" style="padding:6px 16px">';
        u.points.forEach(function (p) {
          html += '<div class="point"><span class="bd"></span><div>' + rich(p) + '</div></div>';
        });
        html += '</div>';
      });
      if (!sec.subs.some(function (u) { return u.points.length; })) {
        html += '<div class="empty"><p>本板块暂无要点</p></div>';
      }
    } else {
      if (!sec.count) {
        html += '<div class="empty"><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z"/></svg><p>本板块近三年没有出题</p><p class="sm">建议先看知识要点</p></div>';
      } else {
        html += '<div class="card" style="padding:2px 16px">';
        sec.subs.forEach(function (u) {
          u.qids.forEach(function (id) {
            var q = QMAP[id]; if (!q) return;
            html += '<a class="qrow" href="#/p?mode=one&qid=' + encodeURIComponent(id) + '">' +
              '<span class="tag k-year">' + esc(q.id) + '</span>' +
              '<span class="qt">' + rich(String(q.stem).slice(0, 110)) + '</span>' +
              '<span class="st ' + qStatus(id) + '"></span></a>';
          });
        });
        html += '</div>';
        html += '<a class="submit ghost" style="display:block;text-align:center;margin-top:12px" href="#/p?mode=section&sid=' + sid + '">按本板块顺序练（' + sec.count + ' 题）</a>';
      }
    }
    app.innerHTML = html;

    Array.prototype.forEach.call(app.querySelectorAll('[data-act="tab"]'), function (b) {
      b.onclick = function () { sectionTab[sid] = b.getAttribute('data-tab'); viewSection(sid); };
    });
  }
  var sectionTab = {};

  function stripOpts(s) {
    return String(s).length > 120 ? String(s).slice(0, 120) : String(s);
  }

  /* ---------- 练习 ---------- */
  var S = null; /* 会话 */

  function startPractice(cfg) {
    var ids = [];
    if (cfg.mode === 'random') ids = shuffle(QUESTIONS.map(function (q) { return q.id; })).slice(0, parseInt(cfg.n || 10, 10));
    else if (cfg.mode === 'judge') ids = shuffle(QUESTIONS.filter(function (q) { return q.kind === 'judge'; }).map(function (q) { return q.id; }));
    else if (cfg.mode === 'section') { var sec = SMAP[cfg.sid]; if (sec) sec.subs.forEach(function (u) { ids = ids.concat(u.qids); }); }
    else if (cfg.mode === 'wrong') ids = shuffle(Object.keys(store.wrong)).filter(function (id) { return QMAP[id]; });
    else if (cfg.mode === 'year') ids = QUESTIONS.filter(function (q) { return q.year === cfg.y; }).map(function (q) { return q.id; });
    else if (cfg.mode === 'one') ids = [cfg.qid];

    if (!ids.length) {
      app.innerHTML = topbar('练习', '') + emptyState('没有可练的题目', cfg.mode === 'wrong' ? '错题本是空的，先去练几道吧' : '换个入口试试');
      return;
    }
    S = { ids: ids, i: 0, right: 0, wrong: 0, sel: {}, submitted: false, cfg: cfg };
    renderPractice();
  }

  function emptyState(t, sub) {
    return '<div class="empty"><svg viewBox="0 0 24 24"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>' +
      '<p>' + esc(t) + '</p>' + (sub ? '<p class="sm">' + esc(sub) + '</p>' : '') + '</div>' +
      '<a class="submit ghost" style="display:block;text-align:center" href="#/">回到首页</a>';
  }

  function renderPractice() {
    if (!S) { location.hash = '#/'; return; }
    var q = QMAP[S.ids[S.i]];
    var total = S.ids.length;
    var html = '<div class="p-top">' +
      '<button class="close" data-act="quit" aria-label="退出"><svg viewBox="0 0 24 24"><path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"/></svg></button>' +
      '<div class="bar"><i style="width:' + Math.round((S.i + (S.submitted ? 1 : 0)) / total * 100) + '%"></i></div>' +
      '<div class="cnt">' + (S.i + 1) + '/' + total + '</div>' +
      '</div>';

    if (!q) { html += emptyState('题目不存在', ''); app.innerHTML = html; return; }

    html += '<div class="qcard">';
    html += '<div class="qhead">' + kindTag(q) + '<span class="tag k-year">' + esc(q.id) + '</span>' +
      (q.kind === 'multi' ? '<span style="font-size:11.5px;color:var(--ink3)">可多选</span>' : '') +
      (q.kind === 'judge' ? '<span style="font-size:11.5px;color:var(--ink3)">逐项判断</span>' : '') + '</div>';
    html += '<div class="qstem">' + rich(q.stem) + '</div>';

    if (q.fig) {
      html += '<figure class="qfig">' +
        '<img src="' + esc(q.fig) + '" alt="第 ' + esc(q.no) + ' 题配图" data-act="zoom" loading="lazy">' +
        '<figcaption>点图放大</figcaption></figure>';
    }

    if (q.kind === 'judge') {
      html += '<div class="judge-list">';
      q.opts.forEach(function (o, idx) {
        var letter = 'ABCD'[idx];
        var v = S.sel[letter];
        var cls = '';
        var correct = q.answer[idx];
        if (S.submitted) {
          cls = (v === correct) ? 'right' : 'wrong';
        }
        html += '<div class="jrow ' + cls + (S.submitted ? ' reveal' : '') + '" data-jrow="' + letter + '">' +
          '<div class="jt"><span class="k">' + letter + '</span><div>' + rich(o.replace(/^[A-D]．\s*/, '')) + '</div></div>' +
          (S.submitted
            ? '<div class="jverdict">你选 <b class="' + (v === correct ? 'ok' : 'no') + '">' + v + '</b>　·　正确 <b class="ok">' + correct + '</b></div>'
            : '<div class="jpills">' +
                '<button data-act="judge" data-l="' + letter + '" data-v="T" class="' + (v === 'T' ? 'on' : '') + '">正确 T</button>' +
                '<button data-act="judge" data-l="' + letter + '" data-v="F" class="' + (v === 'F' ? 'on' : '') + '">错误 F</button>' +
              '</div>') +
          '<div class="jd">' + judgeDetail(q, letter) + '</div>' +
        '</div>';
      });
      html += '</div>';
    } else {
      html += '<div class="opts">';
      q.opts.forEach(function (o, idx) {
        var letter = 'ABCD'[idx];
        var cls = '';
        var picked = q.kind === 'multi' ? (S.sel.multi && S.sel.multi[letter]) : (S.sel.one === letter);
        if (S.submitted) {
          if (q.answer.indexOf(letter) >= 0) cls = 'right';
          else if (picked) cls = 'wrong';
        } else if (picked) {
          cls = 'sel';
        }
        html += '<button class="opt ' + cls + '" data-act="opt" data-l="' + letter + '"' + (S.submitted ? ' disabled' : '') + '>' +
          '<span class="k">' + letter + '</span><span>' + rich(o.replace(/^[A-D]．\s*/, '')) + '</span></button>';
      });
      html += '</div>';
    }

    html += '</div>'; /* /qcard */

    var barBtn = '';
    if (!S.submitted) {
      var ready = q.kind === 'judge'
        ? 'ABCD'.split('').every(function (l) { return S.sel[l]; })
        : (q.kind === 'multi' ? Object.keys(S.sel.multi || {}).length > 0 : !!S.sel.one);
      var hint = q.kind === 'judge'
        ? '逐项选 T 或 F，四项都选完再提交'
        : (q.kind === 'multi' ? '可多选；答错会自动进错题本' : '选择后提交；答错会自动进错题本');
      html += '<div class="qhint">' + hint + '</div>';
      barBtn = '<button class="submit" data-act="submit"' + (ready ? '' : ' disabled') + '>' +
        (q.kind === 'judge' ? '提交判断' : '提交答案') + '</button>';
    } else {
      html += resultBlock(q);
      var last = S.i >= total - 1;
      barBtn = '<button class="submit" data-act="next">' + (last ? '完成练习' : '下一题 ›') + '</button>';
    }
    html += '<div class="pbar">' + barBtn + '</div>';

    app.innerHTML = html;
  }

  function judgeDetail(q, letter) {
    var idx = 'ABCD'.indexOf(letter);
    var d = q.detail || [];
    for (var i = 0; i < d.length; i++) {
      var m = d[i].match(/^([A-D])[．.]\s*([TF])/);
      if (m && m[1] === letter) {
        return '<b style="color:' + (m[2] === 'T' ? 'var(--ok)' : 'var(--accent)') + '">该选项为 ' + (m[2] === 'T' ? '正确 T' : '错误 F') + '</b>　' + rich(d[i].slice(m[0].length).replace(/^[—\-–\s]+/, ''));
      }
    }
    return '';
  }

  function renderDetailItem(item) {
    var m = item.match(/^([A-D])[．.]\s*([TF])\s*[—\-–]*\s*/);
    if (m) {
      return '<div class="detail-item"><span class="mk ' + (m[2] === 'T' ? 't' : 'f') + '">' + m[2] + '</span>' +
        '<b>' + m[1] + '．</b>' + rich(item.slice(m[0].length)) + '</div>';
    }
    var m2 = item.match(/^([A-D])[．.]\s*/);
    if (m2) {
      return '<div class="detail-item"><span class="mk">' + m2[1] + '</span>' + rich(item.slice(m2[0].length)) + '</div>';
    }
    return '<div class="detail-item">' + rich(item) + '</div>';
  }

  function resultBlock(q) {
    var ok = S.lastOk;
    var html = '<div class="result ' + (ok ? 'ok' : 'no') + '">';
    html += '<div class="rt">' + (ok ? '✓ 答对了' : '✕ 答错了') + '</div>';
    html += '<div class="ra">正确答案 <b>' + esc(answerText(q)) + '</b>';
    if (!ok) html += '　你的答案 <b>' + esc(S.lastUser || '—') + '</b>';
    html += '</div>';
    html += '</div>';

    if (q.detail && q.detail.length && q.kind !== 'judge') {
      html += '<div class="block-t">逐项判断</div>';
      q.detail.forEach(function (d) { html += renderDetailItem(d); });
    }
    if (q.kp && q.kp.length) {
      html += '<div class="block-t">考点</div><div class="chips">';
      q.kp.forEach(function (k) { html += '<span class="chip">' + esc(k) + '</span>'; });
      html += '</div>';
    }
    if (q.analysis && q.analysis.length) {
      html += '<div class="block-t">解析</div>';
      q.analysis.forEach(function (p) { html += '<div class="para">' + rich(p) + '</div>'; });
    }
    if (q.tip) {
      html += '<div class="tipbox"><b>易错提醒</b>　' + rich(q.tip) + '</div>';
    }
    return html;
  }

  function currentQuestion() { return QMAP[S.ids[S.i]]; }

  function submitAnswer() {
    var q = currentQuestion();
    var user, ok;
    if (q.kind === 'judge') {
      user = 'ABCD'.split('').map(function (l) { return S.sel[l]; }).join('');
      ok = user === q.answer;
    } else if (q.kind === 'multi') {
      user = Object.keys(S.sel.multi || {}).sort().join('');
      ok = user === q.answer;
    } else {
      user = S.sel.one;
      ok = user === q.answer;
    }
    S.submitted = true; S.lastOk = ok; S.lastUser = user;
    if (ok) { S.right++; if (store.wrong[q.id]) { delete store.wrong[q.id]; } }
    else { S.wrong++; store.wrong[q.id] = (store.wrong[q.id] || 0) + 1; }
    store.q[q.id] = { r: ok ? 'ok' : 'no', n: ((store.q[q.id] || {}).n || 0) + 1, t: Date.now() };
    haptic(ok ? 'light' : 'medium');
    saveStore();
    renderPractice();
  }

  function viewPractice(cfg) {
    if (!S || !S.cfg || JSON.stringify(S.cfg) !== JSON.stringify(cfg)) startPractice(cfg);
    else renderPractice();
  }

  /* ---------- 错题本 ---------- */
  function viewWrong() {
    var ids = Object.keys(store.wrong).filter(function (id) { return QMAP[id]; });
    var html = topbar('错题本', ids.length ? '共 ' + ids.length + ' 道待巩固' : '还没有错题');
    if (!ids.length) {
      html += emptyState('错题本是空的', '做错的题会自动收到这里');
      app.innerHTML = html; return;
    }
    html += '<a class="submit" style="display:block;text-align:center;margin:0 0 12px" href="#/p?mode=wrong">重练全部（' + ids.length + '）</a>';
    html += '<div class="card" style="padding:2px 16px">';
    ids.forEach(function (id) {
      var q = QMAP[id];
      var n = store.wrong[id] || 1;
      html += '<a class="qrow" href="#/p?mode=one&qid=' + encodeURIComponent(id) + '">' +
        '<span class="tag k-year">' + esc(q.id) + '</span>' +
        '<span class="qt">' + rich(String(q.stem).slice(0, 100)) + '</span>' +
        '<span class="st no" title="错过 ' + n + ' 次"></span></a>';
    });
    html += '</div>';
    html += '<button class="submit ghost" data-act="clearWrong" style="margin-top:12px">清空错题本</button>';
    app.innerHTML = html;
    app.querySelector('[data-act="clearWrong"]').onclick = function () {
      if (confirm('确定清空错题本？此操作不可撤销。')) {
        store.wrong = {}; saveStore(); viewWrong(); toast('已清空');
      }
    };
  }

  /* ---------- 速查 ---------- */
  function viewCheat() {
    var html = topbar('知识速查', '公式、比例与判据');
    html += '<a class="back" href="#/">‹ 首页</a>';
    CHEAT.forEach(function (g) {
      html += '<div class="cheat-group"><h3>' + esc(g.title) + '</h3><div class="card" style="padding:4px 16px">';
      g.items.forEach(function (it) {
        html += '<div class="point"><span class="bd"></span><div>' + rich(it) + '</div></div>';
      });
      html += '</div></div>';
    });
    app.innerHTML = html;
  }

  /* ---------- 搜索 ---------- */
  function viewSearch(kw) {
    var html = topbar('搜索', '题目、考点、要点');
    html += '<div class="searchbox"><svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 4.99L20.49 19zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14z"/></svg>' +
      '<input id="kw" placeholder="输入关键词，如 近交系数、Bombay、重组率" value="' + esc(kw) + '"></div>';
    var box = '<div id="results"></div>';
    app.innerHTML = html + box;

    var input = document.getElementById('kw');
    function doSearch() {
      var k = input.value.trim();
      var r = document.getElementById('results');
      if (!k) { r.innerHTML = '<div class="empty"><p>输入关键词开始搜索</p><p class="sm">支持题干、选项、解析、考点</p></div>'; return; }
      var qs = QUESTIONS.filter(function (q) {
        var hay = [q.id, q.stem, q.opts.join(' '), q.answer, (q.kp || []).join(' '), (q.analysis || []).join(' '), q.tip || ''].join(' ');
        return hay.indexOf(k) >= 0;
      });
      var pts = [];
      SECTIONS.forEach(function (s) {
        s.subs.forEach(function (u) {
          u.points.forEach(function (p) { if (p.indexOf(k) >= 0) pts.push({ s: s, u: u, p: p }); });
        });
      });
      var out = '';
      if (qs.length) {
        out += '<div class="sec-title"><h2>题目 · ' + qs.length + '</h2></div><div class="card" style="padding:2px 16px">';
        qs.forEach(function (q) {
          out += '<a class="qrow" href="#/p?mode=one&qid=' + encodeURIComponent(q.id) + '">' +
            '<span class="tag k-year">' + esc(q.id) + '</span>' +
            '<span class="qt">' + rich(String(q.stem).slice(0, 100)) + '</span></a>';
        });
        out += '</div>';
      }
      if (pts.length) {
        out += '<div class="sec-title"><h2>知识要点 · ' + pts.length + '</h2></div><div class="card" style="padding:4px 16px">';
        pts.forEach(function (x) {
          out += '<a class="qrow" href="#/s/' + x.s.id + '" style="display:flex">' +
            '<span class="tag">板块' + esc(x.s.num) + '</span>' +
            '<span class="qt" style="-webkit-line-clamp:3">' + rich(x.p) + '</span></a>';
        });
        out += '</div>';
      }
      if (!qs.length && !pts.length) out = '<div class="empty"><p>没有找到「' + esc(k) + '」</p><p class="sm">换个关键词试试</p></div>';
      r.innerHTML = out;
    }
    /* 输入防抖：43 条数据虽小，仍合并连续按键，只跑一次检索与渲染 */
    var debounce = null;
    input.addEventListener('input', function () {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(doSearch, 120);
    });
    doSearch();
    setTimeout(function () { input.focus(); }, 60);
  }

  /* ---------- 关于 ---------- */
  function viewAbout() {
    var html = topbar('关于', '资料来源与使用说明',
      '<a class="icon-btn" href="#/" aria-label="返回"><svg viewBox="0 0 24 24"><path d="M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z"/></svg></a>');
    html += '<div class="card">' +
      '<div class="block-t" style="margin-top:0">题库</div>' +
      '<div class="para">2023 年（第 76—84 题）、2024 年（第 78—85、90—95、99、101、105 题）、2026 年（第 55—71 题）全国中学生生物学联赛真题，共 43 道。答案与官方标准答案表逐题核对一致。</div>' +
      '<div class="block-t">知识点</div>' +
      '<div class="para">《遗传学 要点以及真题（1025 更新）》《遗传学笔记》《遗传学期末知识点整理》，并参照 302 页课程讲义（格致中学 赵浩杰）的章节结构整理。</div>' +
      '<div class="block-t">使用</div>' +
      '<div class="para">练习记录与错题本保存在小工具的本地缓存里（容器 Storage），不上传任何数据；清除小工具缓存会同时清空记录。</div>' +
      '<div class="block-t">免责</div>' +
      '<div class="para">题目版权归原命题方所有，本题库仅用于个人复习；如涉版权问题请联系删除。</div>' +
      '</div>';
    html += '<div class="card flat"><div style="font-size:12px;color:var(--ink3)">版本 ' + esc(D.meta.version || '1.0.0') + ' · 更新于 ' + esc(D.meta.updated || '') + '</div></div>';
    app.innerHTML = html;
  }

  /* ---------- 配图放大 ---------- */
  var zoomEl = null;
  function openZoom(src) {
    if (!zoomEl) {
      zoomEl = document.createElement('div');
      zoomEl.className = 'figzoom';
      zoomEl.innerHTML = '<img alt="题目配图">';
      zoomEl.addEventListener('click', function () { zoomEl.className = 'figzoom'; });
      document.body.appendChild(zoomEl);
    }
    zoomEl.querySelector('img').src = src;
    zoomEl.className = 'figzoom on';
  }

  /* ---------- 事件 ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var act = t.getAttribute('data-act');
    if (act === 'zoom') {
      openZoom(t.getAttribute('src'));
      return;
    }
    if (act === 'opt') {
      if (!S || S.submitted) return;
      var q = currentQuestion(), l = t.getAttribute('data-l');
      if (q.kind === 'multi') {
        S.sel.multi = S.sel.multi || {};
        if (S.sel.multi[l]) delete S.sel.multi[l]; else S.sel.multi[l] = true;
      } else {
        S.sel.one = l;
      }
      renderPractice();
    } else if (act === 'judge') {
      if (!S || S.submitted) return;
      var l2 = t.getAttribute('data-l'), v = t.getAttribute('data-v');
      S.sel[l2] = v;
      renderPractice();
    } else if (act === 'submit') {
      if (S && !S.submitted) submitAnswer();
    } else if (act === 'next') {
      if (!S) return;
      if (S.i >= S.ids.length - 1) {
        var done = S.right + S.wrong;
        toast('完成 ' + done + ' 题 · 正确 ' + S.right + ' 题');
        S = null;
        location.hash = '#/';
      } else {
        S.i++; S.sel = {}; S.submitted = false; S.lastOk = null; S.lastUser = '';
        renderPractice();
      }
    } else if (act === 'quit') {
      if (S && (S.right + S.wrong) > 0) {
        if (!confirm('退出练习？已作答的 ' + (S.right + S.wrong) + ' 题会保留记录。')) return;
      }
      S = null; location.hash = '#/';
    }
  });

  window.addEventListener('hashchange', route);

  /* 重复点击当前标签时重新进入（尤其是“练习”需要重新抽题） */
  tabbar.addEventListener('click', function (e) {
    var a = e.target.closest('a.tab');
    if (!a) return;
    var href = a.getAttribute('href');
    if (href === location.hash) {
      e.preventDefault();
      if (href.indexOf('#/p') === 0) { S = null; startPractice(parseHash().qs); }
      else { S = null; route(); }
    }
  });

  /* ---------- 启动：先取版本与本地记录，再渲染 ---------- */
  function hintText() {
    var s = stat();
    return s.done === 0 ? '从任意板块开始，或直接来 10 道随机题' : '继续保持，错题会自动收进错题本';
  }

  function boot() {
    initStorage()
      .then(function () { return loadStore(); })
      .then(function (loaded) {
        if (loaded) store = loaded;
        var hint = document.getElementById('boot-hint');
        if (hint) hint.textContent = hintText();
        route();
        if (runtime.storage === 'unavailable') {
          toast('当前客户端无法读取本地存储，本次进度不会保存');
        }
      })
      .catch(function () {
        /* 初始化失败也要让静态首屏可读、可用 */
        route();
        toast('初始化失败，进度可能不会保存');
      });
  }

  /* 网页版（GitHub Pages / 本地预览）才注册离线缓存；容器内不需要也不允许 Service Worker */
  if (!IN_CONTAINER && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  boot();
})();
