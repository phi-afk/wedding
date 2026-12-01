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
    var name = field('name').value.trim();
    var email = field('email').value.trim();
    if (!name) return showError('Please enter your name(s) as on the invitation.', field('name'));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError('Please enter a valid email address.', field('email'));

    var data = {
      name: name,
      email: email,
      attending: attending,
      note: field('note').value.trim(),
      website: field('website').value,          // honeypot
      elapsed: Date.now() - loadedAt     // bots submit instantly
    };
    if (attending === 'yes') {
      data.adults = Number(field('adults').value);
      data.kids = Number(field('kids').value);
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
    document.getElementById('thanks-title').textContent = yes ? 'See you in Playa!' : 'You’ll be missed';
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
    field('name').focus();
  });
})();
