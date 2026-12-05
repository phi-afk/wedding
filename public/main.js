// Lucy & Phi — page behaviour: phone menu, FAQ accordion, countdown, RSVP form.
(function () {
  'use strict';

  // ---------- phone menu ----------
  var menuBtn = document.querySelector('.menu-btn');
  var links = document.getElementById('nav-links');
  function setMenu(open) {
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuBtn.textContent = open ? 'Close' : 'Menu';
    links.classList.toggle('open', open);
  }
  menuBtn.addEventListener('click', function () {
    setMenu(menuBtn.getAttribute('aria-expanded') !== 'true');
  });
  links.addEventListener('click', function (e) {
    if (e.target.closest('a')) setMenu(false);
  });

  // ---------- FAQ accordion (first item starts open, set in the HTML) ----------
  document.querySelectorAll('.faq-q').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.querySelector('.icon').textContent = open ? '−' : '+';
      document.getElementById(btn.getAttribute('aria-controls')).hidden = !open;
    });
  });

  // ---------- countdown to Sunday, November 28, 2027 (guest's local midnight) ----------
  var target = new Date(2027, 10, 28);
  var days = Math.max(0, Math.ceil((target - new Date()) / 86400000));
  document.getElementById('days-to-go').textContent = days;
  document.getElementById('days-word').textContent = days === 1 ? 'day' : 'days';
  document.getElementById('countdown').hidden = days === 0;

  // ---------- RSVP ----------
  var form = document.getElementById('rsvp-form');
  var ifYes = document.getElementById('if-yes');
  var errorBox = document.getElementById('form-error');
  var thanks = document.getElementById('thanks');
  var sendBtn = form.querySelector('.send');
  var choiceBtns = form.querySelectorAll('[data-attending]');
  var attending = 'yes';
  var loadedAt = Date.now();
  function field(id) { return document.getElementById('rsvp-' + id); }

  function setAttending(value) {
    attending = value;
    choiceBtns.forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-attending') === value ? 'true' : 'false');
    });
    ifYes.hidden = value !== 'yes';
  }
  choiceBtns.forEach(function (b) {
    b.addEventListener('click', function () { setAttending(b.getAttribute('data-attending')); });
  });

  // One name field per guest: adults first (required), then kids (optional).
  // Lowering a number hides fields rather than deleting them, so a name typed
  // in isn't lost if the guest changes their mind and raises it again.
  var namesBox = document.getElementById('rsvp-names');
  function nameInputs(kind) { return namesBox.querySelectorAll('input[data-guest="' + kind + '"]'); }

  function addNameField(kind, n) {
    var id = 'rsvp-' + kind + '-' + n;
    var wrap = document.createElement('div');
    wrap.className = 'field';
    var label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = kind === 'adult' ? 'Adult ' + n + ' name (17+)' : 'Kid ' + n + ' name (optional)';
    var input = document.createElement('input');
    input.id = id;
    input.type = 'text';
    input.placeholder = 'First and last name';
    input.maxLength = 100;
    input.autocomplete = 'off';
    input.setAttribute('data-guest', kind);
    if (kind === 'adult') input.required = true;
    wrap.appendChild(label);
    wrap.appendChild(input);
    // adults stay above kids
    var firstKid = kind === 'adult' && nameInputs('kid')[0];
    namesBox.insertBefore(wrap, firstKid ? firstKid.parentNode : null);
  }

  function syncNames() {
    [['adult', 'adults'], ['kid', 'kids']].forEach(function (k) {
      var want = Number(field(k[1]).value);
      for (var n = nameInputs(k[0]).length + 1; n <= want; n++) addNameField(k[0], n);
      nameInputs(k[0]).forEach(function (input, i) { input.parentNode.hidden = i >= want; });
    });
  }
  field('adults').addEventListener('change', syncNames);
  field('kids').addEventListener('change', syncNames);
  syncNames(); // a browser may restore the numbers on Back

  function showError(msg, input) {
    errorBox.textContent = msg;
    errorBox.hidden = false;
    if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); }
  }
  form.addEventListener('input', function (e) {
    if (e.target.getAttribute('aria-invalid')) e.target.removeAttribute('aria-invalid');
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    errorBox.hidden = true;
    var adults = Number(field('adults').value);
    var kids = Number(field('kids').value);
    var adultInputs = nameInputs('adult');
    var adultNames = [];
    for (var i = 0; i < adults; i++) {
      var v = adultInputs[i].value.trim();
      if (!v) return showError(adults === 1 ? 'Please enter your name.' : 'Please enter a name for Adult ' + (i + 1) + '.', adultInputs[i]);
      adultNames.push(v);
    }
    var kidNames = [];
    nameInputs('kid').forEach(function (input, i) {
      if (i < kids && input.value.trim()) kidNames.push(input.value.trim());
    });
    var email = field('email').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError('Please enter a valid email address.', field('email'));

    var data = {
      adults: adults,
      kids: kids,
      adultNames: adultNames,
      kidNames: kidNames,
      email: email,
      attending: attending,
      note: field('note').value.trim(),
      website: field('website').value,          // honeypot
      elapsed: Date.now() - loadedAt     // bots submit instantly
    };
    if (attending === 'yes') {
      data.booked = field('booked').value;
      data.dietary = field('diet').value.trim();
      data.song = field('song').value.trim();
    }

    sendBtn.disabled = true;
    sendBtn.textContent = 'Sending…';

    // Opened straight from the folder (file://) there is no server: show the
    // thank-you panel so the flow can still be previewed.
    var request = location.protocol === 'file:'
      ? Promise.resolve({ ok: true, status: 200 })
      : fetch('/api/rsvp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
          credentials: 'same-origin'
        });

    request.then(function (res) {
      if (res.ok) return showThanks();
      if (res.status === 401) {
        showError('Your session has expired. Please reload the page, enter the password again, and resend.');
      } else if (res.status === 400 && res.json) {
        return res.json().then(function (j) { showError(j.error || 'Please check the form and try again.'); });
      } else {
        showError('Sorry, something went wrong sending your RSVP. Please try again in a few minutes.');
      }
    }).catch(function () {
      showError('We could not reach the server. Please check your connection and try again.');
    }).then(function () {
      sendBtn.disabled = false;
      sendBtn.textContent = 'Send RSVP';
    });
  });

  function showThanks() {
    var yes = attending === 'yes';
    document.getElementById('thanks-title').textContent = yes ? 'See you in Playa del Carmen!' : 'You’ll be missed';
    document.getElementById('thanks-body').textContent = yes
      ? 'Your RSVP is in. If you haven’t booked yet, please register through our Flight Centre page by January 13, 2027.'
      : 'Thank you for letting us know. We’ll be thinking of you on the beach.';
    document.getElementById('thanks-book').hidden = !yes;
    form.hidden = true;
    thanks.hidden = false;
    thanks.focus();
  }

  // "Edit my response" brings the form back with the answers still filled in;
  // resending adds a new, newer row to the spreadsheet.
  document.getElementById('edit-rsvp').addEventListener('click', function () {
    thanks.hidden = true;
    form.hidden = false;
    field('adult-1').focus();
  });
})();
