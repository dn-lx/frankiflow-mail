// Download page: the token is in the #fragment (never sent to a server by the browser). It is posted
// in the body to the same origin, the file arrives in parts of at most 3 MiB, is joined here and saved.
(function () {
  'use strict';
  var MAX_PART = 3 * 1024 * 1024;
  var TOKEN = /^[A-Za-z0-9_-]{43}$/;
  var TEXT = {
    de: {
      title: 'Datei herunterladen', download: 'Herunterladen', retry: 'Erneut versuchen', loading: 'Link wird geprüft …',
      preparing: 'Datei wird vorbereitet …', progress: 'Wird heruntergeladen: ', done: 'Fertig. Die Datei wurde gespeichert.',
      invalid: 'Dieser Link ist ungültig.', expired: 'Dieser Link ist abgelaufen. Bitten Sie den Absender um einen neuen.',
      error: 'Der Download ist fehlgeschlagen. Bitte versuchen Sie es erneut.', unavailable: 'Die Datei ist nicht verfügbar.'
    },
    en: {
      title: 'Download file', download: 'Download', retry: 'Try again', loading: 'Checking link …',
      preparing: 'Preparing the file …', progress: 'Downloading: ', done: 'Done. The file was saved.',
      invalid: 'This link is not valid.', expired: 'This link has expired. Ask the sender for a new one.',
      error: 'The download failed. Please try again.', unavailable: 'The file is not available.'
    }
  };
  var lang = /^de\b/i.test(navigator.language || '') ? 'de' : 'en';
  var t = TEXT[lang];
  var $ = function (id) { return document.getElementById(id); };
  var name = $('name'), size = $('size'), bar = $('progress'), status = $('status'), button = $('action');
  var token = (location.hash || '').slice(1);
  var info = null, parts = [], busy = false;

  document.documentElement.lang = lang;
  document.title = t.title + ' – FrankiFlow Mail';
  $('title').textContent = t.title;

  function say(text, isError) {
    status.textContent = text;
    if (isError) status.setAttribute('data-error', ''); else status.removeAttribute('data-error');
  }
  function formatSize(bytes) {
    var units = ['B', 'KB', 'MB', 'GB'], i = 0, n = bytes;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return (i ? n.toFixed(1) : String(n)) + ' ' + units[i];
  }
  function fail(code) {
    bar.hidden = true;
    say(t[code] || t.error, true);
    if (code === 'invalid' || code === 'expired' || code === 'unavailable') button.hidden = true;
    else { button.textContent = t.retry; button.hidden = false; button.disabled = false; }
  }

  // Posts {token[, part]}; resolves to the Response, or rejects with an error code from the server.
  function call(part) {
    var body = { token: token };
    if (part !== undefined) body.part = part;
    return fetch('/api/file-download', {
      method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' },
      cache: 'no-store', credentials: 'omit', mode: 'same-origin', referrerPolicy: 'no-referrer'
    }).then(function (response) {
      if (response.ok) return response;
      return response.json().catch(function () { return {}; }).then(function (data) {
        var code = response.status === 410 ? 'expired' : response.status === 404 ? (data.error === 'unavailable' ? 'unavailable' : 'invalid') : 'error';
        throw code;
      });
    });
  }

  function loadInfo() {
    say(t.loading);
    return call().then(function (response) { return response.json(); }).then(function (data) {
      if (!data || typeof data.filename !== 'string' || !Number.isSafeInteger(data.size) || !Number.isSafeInteger(data.parts)
        || data.parts !== Math.ceil(data.size / MAX_PART)) throw 'error';
      info = data;
      name.textContent = data.filename;
      size.textContent = formatSize(data.size);
      say('');
      button.textContent = t.download;
      button.hidden = false;
    }).catch(function (code) { fail(typeof code === 'string' ? code : 'error'); });
  }

  function fetchPart(index, attempt) {
    return call(index).then(function (response) { return response.arrayBuffer(); }).then(function (buffer) {
      var expected = Math.min(MAX_PART, info.size - index * MAX_PART);
      if (buffer.byteLength !== expected) throw 'error';
      return buffer;
    }).catch(function (code) {
      if (!['invalid', 'expired', 'unavailable'].includes(code) && attempt < 2) {
        return new Promise(function (resolve) { setTimeout(resolve, 500 * (attempt + 1)); })
          .then(function () { return fetchPart(index, attempt + 1); });
      }
      throw code;
    });
  }

  function save() {
    var blob = new Blob(parts, { type: 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = info.filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  function run() {
    if (busy || !info) return;
    busy = true;
    button.disabled = true;
    bar.hidden = false;
    var chain = Promise.resolve();
    // parts already received stay in memory, so "try again" continues where it stopped
    for (var i = parts.length; i < info.parts; i++) {
      chain = chain.then((function (index) {
        return function () {
          return fetchPart(index, 0).then(function (buffer) {
            parts.push(buffer);
            var percent = Math.round(parts.length / info.parts * 100);
            bar.value = percent;
            say(t.progress + percent + ' %');
          });
        };
      })(i));
    }
    chain.then(function () {
      save();
      bar.value = 100;
      say(t.done);
      button.hidden = true;
      parts = [];
    }).catch(function (code) { fail(typeof code === 'string' ? code : 'error'); })
      .then(function () { busy = false; });
    say(t.preparing);
  }

  button.addEventListener('click', function () {
    if (info) { run(); return; }
    button.hidden = true;
    loadInfo();
  });
  if (!TOKEN.test(token)) fail('invalid'); else loadInfo();
})();
