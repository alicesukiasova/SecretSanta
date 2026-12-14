(function () {
  'use strict';

  var API = window.SECRET_SANTA_API || '';
  var TOKEN_KEY = 'secretSantaToken';
  var POLL_MS = 15000;

  // ---------- texts (Georgian) ----------
  var T = {
    name: 'შენი სახელი',
    namePh: 'მაგ.: ნინო',
    who: 'შენ ხარ…',
    girl: 'გოგო',
    boy: 'ბიჭი',
    giftQ: 'რა საჩუქარი გიყვარს?',
    manyOk: 'შეგიძლია რამდენიმე მონიშნო ✅',
    pickGender: 'ჯერ აირჩიე: გოგო ხარ თუ ბიჭი 🙂',
    other: 'სხვა — ჩავწერ თვითონ ✏️',
    otherPh: 'ჩაწერე, რა გინდა',
    register: 'დარეგისტრირება 🎅',
    hello: 'გამარჯობა, ',
    registered: 'შენ დარეგისტრირდი! ✅',
    wait: 'დაელოდე, სანამ წამყვანი თამაშს დაიწყებს. შემდეგ ისევ გახსენი ეს გვერდი.',
    yourGift: 'შენ გიყვარს: ',
    hostTitle: 'შენ ხარ წამყვანი 👑',
    count: 'დარეგისტრირებულია: ',
    players: 'მოთამაშეები:',
    needMore: 'დასაწყებად საჭიროა მინიმუმ 3 მოთამაშე',
    start: 'სტარტი! 🚀',
    sure: 'დარწმუნებული ხარ? ამის შემდეგ ახალი მოთამაშეები ვეღარ დარეგისტრირდებიან.',
    yes: 'დიახ, დავიწყოთ! 🎉',
    no: 'ჯერ არა',
    youAreSanta: 'შენ ხარ საიდუმლო სანტა 🎅 ამ ადამიანისთვის:',
    likes: 'უყვარს: ',
    secret: '🤫 ეს საიდუმლოა! არავის უთხრა.',
    refresh: 'განახლება 🔄',
    myLink: 'შეინახე შენი პირადი ბმული — მისით შენს სანტას სხვა ბრაუზერიდანაც ნახავ:',
    copy: 'ბმულის კოპირება 📋',
    copied: 'დაკოპირდა! ✅',
    shareTitle: 'ეს ბმული გაუგზავნე ყველა მოთამაშეს:',
    started: 'თამაში დაიწყო! 🎉',
    errors: {
      fields: 'შეავსე ყველა ველი 🙂',
      nameTaken: 'ეს სახელი უკვე დაკავებულია. ჩაწერე სხვა სახელი.',
      started: 'თამაში უკვე დაიწყო, რეგისტრაცია დასრულდა 🎄',
      tooFew: 'საჭიროა მინიმუმ 3 მოთამაშე',
      notHost: 'მხოლოდ წამყვანს შეუძლია თამაშის დაწყება',
      network: 'კავშირის შეცდომა. სცადე თავიდან 🔄',
      server: 'რაღაც შეცდომა მოხდა. სცადე თავიდან 🔄',
      notReady: 'თამაში ჯერ არ არის მომზადებული ⚙️'
    }
  };

  var GIFTS = {
    girl: [
      'თოჯინები 🪆',
      'საბავშვო კოსმეტიკა და სამკაულები 💄',
      'ხატვისა და შემოქმედების ნაკრები 🎨',
      'რბილი სათამაშოები 🧸',
      'წიგნები 📚',
      'ტკბილეული 🍫',
      'თმის სამაგრები და რეზინები 🎀',
      'სლაიმი 🫧'
    ],
    boy: [
      'სათამაშო მანქანები 🚗',
      'კონსტრუქტორი (LEGO) 🧱',
      'ბურთები და სპორტი ⚽',
      'სამაგიდო თამაშები 🎲',
      'წიგნები 📚',
      'ტკბილეული 🍫',
      'რობოტები და პულტიანი სათამაშოები 🤖',
      'ექსპერიმენტების ნაკრები 🔬'
    ]
  };

  var app = document.getElementById('app');
  var pollTimer = null;

  // ---------- helpers ----------
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (k === 'text') el.textContent = attrs[k];
        else if (k === 'class') el.className = attrs[k];
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
        else el.setAttribute(k, attrs[k]);
      }
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return el;
  }

  function show() {
    app.innerHTML = '';
    for (var i = 0; i < arguments.length; i++) {
      if (arguments[i]) app.appendChild(arguments[i]);
    }
  }

  function api(data) {
    if (!API) return Promise.resolve({ ok: false, error: 'notReady' });
    return fetch(API, { method: 'POST', body: JSON.stringify(data) })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'network' }; });
  }

  function errText(code) { return T.errors[code] || T.errors.server; }

  function getToken() {
    var fromUrl = new URLSearchParams(location.search).get('me');
    if (fromUrl) {
      localStorage.setItem(TOKEN_KEY, fromUrl);
      return fromUrl;
    }
    return localStorage.getItem(TOKEN_KEY);
  }

  function saveToken(token) {
    localStorage.setItem(TOKEN_KEY, token);
    history.replaceState(null, '', location.pathname + '?me=' + encodeURIComponent(token));
  }

  function forgetToken() {
    localStorage.removeItem(TOKEN_KEY);
    history.replaceState(null, '', location.pathname);
  }

  function gameLink() { return location.origin + location.pathname; }
  function myLink(token) { return gameLink() + '?me=' + encodeURIComponent(token); }

  function copyBox(label, link) {
    var btn = h('button', { class: 'btn small gold', type: 'button', text: T.copy });
    btn.addEventListener('click', function () {
      var done = function () {
        btn.textContent = T.copied;
        setTimeout(function () { btn.textContent = T.copy; }, 2000);
      };
      if (navigator.clipboard) navigator.clipboard.writeText(link).then(done, function () { input.select(); });
      else { input.select(); document.execCommand('copy'); done(); }
    });
    var input = h('input', { class: 'link', readonly: 'readonly', value: link, onfocus: function () { this.select(); } });
    return h('div', { class: 'linkbox' }, h('p', { class: 'small-text', text: label }), input, btn);
  }

  // The host's name is shown in Georgian (an older server version sends it in Russian).
  function shownName(n) { return n === 'Алиса' ? 'ალისა' : n; }

  function genderIcon(g) { return g === 'girl' ? '👧' : '👦'; }

  // ---------- screens ----------
  function showRegister(errorCode) {
    stopPolling();
    var state = { gender: '', gifts: [], other: false };

    var nameInput = h('input', { id: 'name', type: 'text', maxlength: '40', placeholder: T.namePh, autocomplete: 'off' });
    var giftArea = h('div', { class: 'gifts' }, h('p', { class: 'muted', text: T.pickGender }));
    var otherInput = h('input', { type: 'text', maxlength: '150', placeholder: T.otherPh, class: 'hidden' });
    var error = h('p', { class: 'error', role: 'alert', text: errorCode ? errText(errorCode) : '' });

    function genderBtn(g) {
      return h('button', {
        type: 'button', class: 'choice gender', 'data-g': g,
        onclick: function () {
          state.gender = g; state.gifts = []; state.other = false;
          otherInput.classList.add('hidden');
          var all = genderRow.querySelectorAll('.choice');
          for (var i = 0; i < all.length; i++) all[i].classList.toggle('on', all[i].getAttribute('data-g') === g);
          drawGifts();
        }
      }, h('span', { class: 'big', text: genderIcon(g) }), T[g]);
    }
    var genderRow = h('div', { class: 'row' }, genderBtn('girl'), genderBtn('boy'));

    function drawGifts() {
      giftArea.innerHTML = '';
      giftArea.appendChild(h('p', { class: 'small-text', text: T.manyOk }));
      var items = GIFTS[state.gender].concat([null]);
      items.forEach(function (item) {
        var b = h('button', {
          type: 'button', class: 'choice gift', 'aria-pressed': 'false', text: item || T.other,
          onclick: function () {
            var on = !b.classList.contains('on');
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', String(on));
            if (!item) {
              state.other = on;
              otherInput.classList.toggle('hidden', !on);
              if (on) otherInput.focus();
            } else if (on) {
              state.gifts.push(item);
            } else {
              state.gifts = state.gifts.filter(function (x) { return x !== item; });
            }
          }
        });
        giftArea.appendChild(b);
      });
    }

    var submit = h('button', { type: 'submit', class: 'btn red', text: T.register });
    var form = h('form', {
      onsubmit: function (e) {
        e.preventDefault();
        var chosen = state.gifts.slice();
        var own = otherInput.value.trim();
        if (state.other && own) chosen.push(own);
        var gift = chosen.join(', ');
        var name = nameInput.value.trim();
        if (!name || !state.gender || !gift) { error.textContent = errText('fields'); return; }
        submit.disabled = true; error.textContent = '';
        api({ action: 'register', name: name, gender: state.gender, gift: gift }).then(function (res) {
          submit.disabled = false;
          if (!res.ok) { error.textContent = errText(res.error); return; }
          saveToken(res.token);
          loadStatus();
        });
      }
    },
      h('label', { for: 'name', text: T.name }), nameInput,
      h('p', { class: 'label', text: T.who }), genderRow,
      h('p', { class: 'label', text: T.giftQ }), giftArea, otherInput,
      error, submit
    );
    show(form);
  }

  function showStatus(s, token) {
    var me = s.me;
    var parts = [];

    parts.push(h('h2', { text: T.hello + shownName(me.name) + '! ' + genderIcon(me.gender) }));

    if (s.started && s.receiver) {
      parts.push(h('div', { class: 'result' },
        h('p', { text: T.youAreSanta }),
        h('div', { class: 'receiver' },
          h('span', { class: 'big', text: genderIcon(s.receiver.gender) }),
          h('strong', { text: shownName(s.receiver.name) })),
        h('p', { class: 'likes' }, h('span', { text: T.likes }), h('strong', { text: s.receiver.gift })),
        h('p', { class: 'secret', text: T.secret })
      ));
    } else if (!me.isHost) {
      parts.push(h('p', { class: 'ok', text: T.registered }));
      parts.push(h('p', { text: T.wait }));
      parts.push(h('p', { class: 'muted' }, h('span', { text: T.yourGift }), h('strong', { text: me.gift })));
    }

    if (me.isHost) parts.push(hostPanel(s));

    parts.push(h('button', { type: 'button', class: 'btn small green', text: T.refresh, onclick: loadStatus }));
    parts.push(copyBox(T.myLink, myLink(token)));

    show.apply(null, parts);

    if (!s.started) startPolling(); else stopPolling();
  }

  function hostPanel(s) {
    var panel = h('div', { class: 'host' }, h('h3', { text: T.hostTitle }));
    if (s.started) {
      panel.appendChild(h('p', { class: 'ok', text: T.started }));
      panel.appendChild(h('p', { text: T.count + s.count }));
      return panel;
    }
    panel.appendChild(copyBox(T.shareTitle, gameLink()));
    panel.appendChild(h('p', { class: 'count' }, h('span', { text: T.count }), h('strong', { text: String(s.count) })));
    var list = h('ul', { class: 'names' });
    s.names.forEach(function (n) { list.appendChild(h('li', { text: '🎅 ' + shownName(n) })); });
    panel.appendChild(h('p', { class: 'label', text: T.players }));
    panel.appendChild(list);

    var error = h('p', { class: 'error', role: 'alert' });
    var area = h('div', { class: 'start-area' });
    function drawStart() {
      area.innerHTML = '';
      if (s.count < s.minPlayers) {
        area.appendChild(h('p', { class: 'muted', text: T.needMore }));
        area.appendChild(h('button', { type: 'button', class: 'btn red', disabled: 'disabled', text: T.start }));
        return;
      }
      area.appendChild(h('button', {
        type: 'button', class: 'btn red pulse', text: T.start,
        onclick: function () {
          stopPolling();
          area.innerHTML = '';
          area.appendChild(h('p', { class: 'sure', text: T.sure }));
          var yes = h('button', {
            type: 'button', class: 'btn red', text: T.yes,
            onclick: function () {
              yes.disabled = true;
              api({ action: 'start', token: localStorage.getItem(TOKEN_KEY) }).then(function (res) {
                if (!res.ok) { error.textContent = errText(res.error); yes.disabled = false; return; }
                celebrate();
                loadStatus();
              });
            }
          });
          area.appendChild(h('div', { class: 'row' }, yes,
            h('button', { type: 'button', class: 'btn green', text: T.no, onclick: function () { drawStart(); startPolling(); } })));
        }
      }));
    }
    drawStart();
    panel.appendChild(area);
    panel.appendChild(error);
    return panel;
  }

  function showMessage(text) {
    stopPolling();
    show(h('p', { class: 'center', text: text }),
      h('button', { type: 'button', class: 'btn small green', text: T.refresh, onclick: boot }));
  }

  // ---------- flow ----------
  function loadStatus() {
    var token = localStorage.getItem(TOKEN_KEY);
    if (!token) { showRegister(); return; }
    api({ action: 'status', token: token }).then(function (res) {
      if (res.ok) { showStatus(res, token); return; }
      if (res.error === 'notFound') { forgetToken(); showRegister(); return; }
      showMessage(errText(res.error));
    });
  }

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      if (app.querySelector('.sure')) return;  // host is deciding, don't redraw
      var token = localStorage.getItem(TOKEN_KEY);
      api({ action: 'status', token: token }).then(function (res) {
        if (res.ok && !app.querySelector('.sure')) showStatus(res, token);
      });
    }, POLL_MS);
  }
  function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }

  function celebrate() {
    var icons = ['🎁', '⭐', '🎄', '❄️', '🎅'];
    for (var i = 0; i < 30; i++) {
      var s = h('span', { class: 'confetti', text: icons[i % icons.length] });
      s.style.left = Math.random() * 100 + 'vw';
      s.style.animationDelay = Math.random() * 0.8 + 's';
      document.body.appendChild(s);
      setTimeout(function (el) { el.remove(); }, 3500, s);
    }
  }

  function boot() {
    if (!API) { showMessage(T.errors.notReady); return; }
    if (getToken()) loadStatus(); else showRegister();
  }

  // a few falling snowflakes
  var snow = document.querySelector('.snow');
  for (var i = 0; i < 24; i++) {
    var f = h('span', { text: '❄' });
    f.style.left = Math.random() * 100 + '%';
    f.style.animationDuration = 8 + Math.random() * 10 + 's';
    f.style.animationDelay = -Math.random() * 18 + 's';
    f.style.fontSize = 10 + Math.random() * 14 + 'px';
    snow.appendChild(f);
  }

  boot();
})();
