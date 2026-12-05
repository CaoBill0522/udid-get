// 客户页和商家页共用：设备信息格式化、复制、提示。
window.UDID = (function () {
  'use strict';

  var ua = navigator.userAgent;
  var isIPad = /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isIOS = /iPhone|iPod/.test(ua) || isIPad;

  var FIELDS = [
    { key: 'model',       label: '设备型号' },
    { key: 'version',     label: '系统版本' },
    { key: 'udid',        label: 'UDID',   mono: true },
    { key: 'serial',      label: '序列号', mono: true },
    { key: 'imei',        label: 'IMEI',   mono: true },
    { key: 'meid',        label: 'MEID',   mono: true },
    { key: 'device_name', label: '设备名称' }
  ];

  function modelName(product) {
    return (window.DEVICE_NAMES || {})[product] || '';
  }

  // 设备返回的 VERSION 是内部版本号（如 22F76），由前缀推出主版本（22 → 18，23 → 26，24 → 27）。
  // useUA：本页就在这台设备的 Safari 上打开时，用 Safari 版本号补全小版本。
  function describeVersion(build, product, useUA) {
    var m = /^(\d+)[A-Z]/.exec(build || '');
    if (!m) return { text: build || '', sub: '' };
    var prefix = parseInt(m[1], 10);
    var major = prefix <= 22 ? prefix - 4 : prefix + 3;
    var full = String(major);
    var sv = /Version\/(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(ua);
    if (useUA && isIOS && sv && parseInt(sv[1], 10) === major) {
      full = sv[1] + (sv[2] ? '.' + sv[2] : '') + (sv[3] ? '.' + sv[3] : '');
    }
    var os = product ? (/^iPad/.test(product) ? 'iPadOS' : 'iOS') : (useUA && isIPad ? 'iPadOS' : 'iOS');
    return { text: os + ' ' + full, sub: '内部版本 ' + build };
  }

  // 返回 [{label, text, sub, copy, mono}]
  function rows(data, useUA) {
    var map = {};
    if (data.product) {
      var name = modelName(data.product);
      map.model = name ? { text: name, sub: data.product, copy: name + '（' + data.product + '）' }
                       : { text: data.product, copy: data.product };
    }
    if (data.version) {
      var v = describeVersion(data.version, data.product, useUA);
      map.version = { text: v.text, sub: v.sub, copy: v.text + (v.sub ? '（' + v.sub + '）' : '') };
    }
    ['udid', 'serial', 'imei', 'meid', 'device_name'].forEach(function (k) {
      if (data[k]) map[k] = { text: data[k], copy: data[k] };
    });
    var out = [];
    FIELDS.forEach(function (f) {
      var r = map[f.key];
      if (r) out.push({ label: f.label, text: r.text, sub: r.sub, copy: r.copy, mono: !!f.mono });
    });
    return out;
  }

  // 把字段渲染进 <dl>，返回“复制全部”用的文本
  function renderFields(dl, data, useUA) {
    dl.textContent = '';
    var lines = [];
    rows(data, useUA).forEach(function (row) {
      lines.push(row.label + '：' + row.copy);

      var wrap = document.createElement('div');
      wrap.className = 'field';
      var dt = document.createElement('dt');
      dt.textContent = row.label;
      var dd = document.createElement('dd');
      if (row.mono) dd.className = 'mono';
      dd.appendChild(document.createTextNode(row.text));
      if (row.sub) {
        var small = document.createElement('small');
        small.textContent = row.sub;
        dd.appendChild(small);
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'link copy';
      btn.textContent = '复制';
      btn.addEventListener('click', function () { copy(row.text); });

      wrap.appendChild(dt);
      wrap.appendChild(dd);
      wrap.appendChild(btn);
      dl.appendChild(wrap);
    });
    return lines.join('\n');
  }

  var toastTimer;
  function toast(msg) {
    var el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1400);
  }

  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast('已复制'); }, function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    toast(ok ? '已复制' : '请长按手动复制');
  }

  function b64urlToBytes(str) {
    var b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function bytesToB64url(buf) {
    var bytes = new Uint8Array(buf);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function parseHash() {
    var params = {};
    location.hash.slice(1).split('&').forEach(function (p) {
      var i = p.indexOf('=');
      if (i > 0) params[p.slice(0, i)] = p.slice(i + 1);
    });
    return params;
  }

  function api(body) {
    return fetch('api.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store'
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        data._status = r.status;
        return data;
      });
    });
  }

  return {
    ua: ua, isIOS: isIOS, isIPad: isIPad,
    rows: rows, renderFields: renderFields, modelName: modelName, describeVersion: describeVersion,
    copy: copy, toast: toast,
    b64urlToBytes: b64urlToBytes, bytesToB64url: bytesToB64url,
    parseHash: parseHash, api: api,
    TOKEN_RE: /^[A-Za-z0-9_-]{22}$/
  };
})();
