(function () {
  'use strict';

  var U = window.UDID;
  var $ = function (id) { return document.getElementById(id); };
  var subtle = window.crypto && window.crypto.subtle;
  var STORE = 'udid_merchant_links';
  var POLL_MS = 4000;
  var HKDF_INFO = new TextEncoder().encode('udid-get v1');
  var ECDH = { name: 'ECDH', namedCurve: 'P-256' };

  if (!subtle) {
    $('create').hidden = true;
    $('unsupported').hidden = false;
    return;
  }

  // ---------- 本机记录（仅保存在这台电脑的浏览器里） ----------

  function loadRecent() {
    try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch (e) { return []; }
  }
  function saveRecent(list) {
    try { localStorage.setItem(STORE, JSON.stringify(list.slice(0, 20))); } catch (e) { /* 隐私模式 */ }
  }
  function rememberLink(item) {
    var list = loadRecent().filter(function (x) { return x.id !== item.id; });
    list.unshift(item);
    saveRecent(list);
  }
  function forgetLink(id) {
    saveRecent(loadRecent().filter(function (x) { return x.id !== id; }));
  }

  function fmtTime(sec) {
    var d = new Date(sec * 1000);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function merchantUrl(s) {
    return location.origin + location.pathname + '#id=' + s.id + '&s=' + s.secret + '&k=' + s.key;
  }
  function customerUrl(id) {
    return location.origin + location.pathname.replace(/merchant\.html$/, '') + '?t=' + id;
  }

  // ---------- 生成 ----------

  function createLink() {
    var btn = $('new');
    btn.disabled = true;
    btn.textContent = '正在生成…';
    $('create-error').hidden = true;

    var keyPair;
    subtle.generateKey(ECDH, true, ['deriveBits']).then(function (kp) {
      keyPair = kp;
      return subtle.exportKey('spki', kp.publicKey);
    }).then(function (spki) {
      return U.api({ action: 'create', pub: U.bytesToB64url(spki) });
    }).then(function (r) {
      if (!r.id) throw new Error(r.error === 'busy' ? '服务器繁忙，请稍后再试。' : '生成失败，请重试。');
      return subtle.exportKey('pkcs8', keyPair.privateKey).then(function (pk) {
        var s = { id: r.id, secret: r.secret, key: U.bytesToB64url(pk) };
        rememberLink({ id: s.id, secret: s.secret, key: s.key, created: Math.floor(Date.now() / 1000), expires: r.expires });
        location.hash = 'id=' + s.id + '&s=' + s.secret + '&k=' + s.key;
      });
    }).catch(function (e) {
      $('create-error').textContent = e && e.message && /[一-龥]/.test(e.message) ? e.message : '生成失败，请检查网络后重试。';
      $('create-error').hidden = false;
    }).then(function () {
      btn.disabled = false;
      btn.textContent = '生成代客链接';
    });
  }

  function showCreate() {
    stopPolling();
    $('session').hidden = true;
    $('gone').hidden = true;
    $('create').hidden = false;
    document.title = '代客获取 UDID';

    var list = loadRecent();
    var ul = $('recent-list');
    ul.textContent = '';
    list.forEach(function (item) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = '#id=' + item.id + '&s=' + item.secret + '&k=' + item.key;
      a.textContent = fmtTime(item.created) + ' 生成';
      var span = document.createElement('span');
      span.className = 'hint-inline';
      span.textContent = Date.now() / 1000 > item.expires ? '已过期' : '有效至 ' + fmtTime(item.expires);
      li.appendChild(a);
      li.appendChild(span);
      ul.appendChild(li);
    });
    $('recent').hidden = list.length === 0;
  }

  // ---------- 查看某个链接 ----------

  var session = null;     // {id, secret, key}
  var privKey = null;
  var decrypted = {};     // ct → data
  var lastCount = 0;
  var pollTimer = null;
  var copyAllText = '';
  var currentDevices = [];

  var STATE_LABEL = {
    open: '等待客户安装 · 自动刷新',
    closed: '已停止收集',
    expired: '链接已过期，不再接收新设备',
    full: '已达到设备上限，不再接收新设备'
  };

  function openSession(s) {
    session = s;
    decrypted = {};
    lastCount = 0;
    $('create').hidden = true;
    $('recent').hidden = true;
    $('gone').hidden = true;
    $('session').hidden = false;
    $('devices').textContent = '';
    $('dev-actions').hidden = true;
    $('empty').hidden = false;
    $('count').textContent = '';
    $('cust-link').value = customerUrl(s.id);
    $('poll-status').textContent = '正在读取…';

    subtle.importKey('pkcs8', U.b64urlToBytes(s.key), ECDH, false, ['deriveBits']).then(function (k) {
      privKey = k;
      poll();
    }).catch(function () {
      $('session').hidden = true;
      $('gone').hidden = false;
      $('gone').querySelector('p').textContent = '本页地址不完整，无法解密。请使用生成链接时保存的完整地址。';
    });
  }

  function decryptDevice(d) {
    if (decrypted[d.ct]) return Promise.resolve(decrypted[d.ct]);
    return subtle.importKey('spki', U.b64urlToBytes(d.eph), ECDH, false, []).then(function (eph) {
      return subtle.deriveBits({ name: 'ECDH', public: eph }, privKey, 256);
    }).then(function (bits) {
      return subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    }).then(function (hk) {
      return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: HKDF_INFO },
        hk, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    }).then(function (aes) {
      return subtle.decrypt({ name: 'AES-GCM', iv: U.b64urlToBytes(d.iv) }, aes, U.b64urlToBytes(d.ct));
    }).then(function (pt) {
      var data = JSON.parse(new TextDecoder().decode(pt));
      data._at = d.at;
      decrypted[d.ct] = data;
      return data;
    }, function () {
      return { _at: d.at, _bad: true };
    });
  }

  function poll() {
    if (!session) return;
    var s = session;
    U.api({ action: 'status', id: s.id, secret: s.secret }).then(function (r) {
      if (session !== s) return;
      if (r.error === 'not_found') {
        forgetLink(s.id);
        stopPolling();
        $('session').hidden = true;
        $('gone').hidden = false;
        return;
      }
      if (!r.devices) throw new Error('bad');

      $('link-meta').textContent = '有效期至 ' + fmtTime(r.expires) + ' · 最多 ' + r.max_devices +
        ' 台设备 · 请客户用 Safari 打开，微信内无法安装';
      $('retention').textContent = '记录在最后一次更新 7 天后自动删除。';
      $('poll-status').textContent = STATE_LABEL[r.state] || '';
      $('close').hidden = r.state !== 'open';

      return Promise.all(r.devices.map(decryptDevice)).then(function (list) {
        renderDevices(list);
        schedule(r.state);
      });
    }).catch(function () {
      if (session !== s) return;
      $('poll-status').textContent = '网络异常，稍后重试';
      schedule('open');
    });
  }

  function schedule(state) {
    clearTimeout(pollTimer);
    pollTimer = null;
    // 已停止 / 过期的链接不会再有新设备，不再轮询
    if (state === 'open' && !document.hidden) {
      pollTimer = setTimeout(poll, POLL_MS);
    }
  }

  function stopPolling() {
    clearTimeout(pollTimer);
    pollTimer = null;
    session = null;
  }

  function renderDevices(list) {
    currentDevices = list;
    var box = $('devices');
    box.textContent = '';
    var all = [];

    list.forEach(function (data, i) {
      var block = document.createElement('div');
      block.className = 'device';
      var head = document.createElement('div');
      head.className = 'device-head';
      var title = data._bad ? '无法解密' : (U.modelName(data.product) || data.product || '设备');
      head.textContent = '设备 ' + (i + 1) + ' · ' + title;
      var time = document.createElement('span');
      time.textContent = fmtTime(data._at);
      head.appendChild(time);
      block.appendChild(head);

      if (data._bad) {
        var p = document.createElement('p');
        p.className = 'hint first';
        p.textContent = '密钥与这条记录不匹配。';
        block.appendChild(p);
      } else {
        var dl = document.createElement('dl');
        dl.className = 'fields';
        all.push('设备 ' + (i + 1) + '\n' + U.renderFields(dl, data, false));
        block.appendChild(dl);
      }
      box.appendChild(block);
    });

    copyAllText = all.join('\n\n');
    $('count').textContent = list.length ? '（' + list.length + '）' : '';
    $('empty').hidden = list.length > 0;
    $('dev-actions').hidden = all.length === 0;

    // 切到别的标签页时，在标题上提示新设备
    if (list.length > lastCount && document.hidden) {
      document.title = '（' + list.length + '）收到新设备 - 代客获取';
    }
    lastCount = list.length;
  }

  // Apple 开发者后台“批量注册设备”的文件格式
  function exportApple() {
    var lines = ['Device ID\tDevice Name\tDevice Platform'];
    currentDevices.forEach(function (d) {
      if (d._bad || !d.udid) return;
      var name = d.device_name || ((U.modelName(d.product) || d.product || 'iPhone') + ' ' + (d.serial || '').slice(-4));
      name = name.replace(/[\t\r\n]/g, ' ').trim().slice(0, 50);
      lines.push(d.udid + '\t' + name + '\tios');
    });
    var blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'devices.txt';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ---------- 事件 ----------

  $('new').addEventListener('click', createLink);
  $('forget').addEventListener('click', function () {
    if (confirm('只清除这台电脑上的链接列表，不会删除服务器上的记录。继续？')) {
      saveRecent([]);
      showCreate();
    }
  });
  $('copy-link').addEventListener('click', function () { U.copy($('cust-link').value); });
  $('cust-link').addEventListener('focus', function () { this.select(); });
  $('copy-self').addEventListener('click', function () { if (session) U.copy(merchantUrl(session)); });
  $('copy-all').addEventListener('click', function () { if (copyAllText) U.copy(copyAllText); });
  $('export').addEventListener('click', exportApple);

  $('close').addEventListener('click', function () {
    if (!session || !confirm('停止后，客户再通过这个链接安装，信息不会发送给你。已收到的设备不受影响。')) return;
    U.api({ action: 'close', id: session.id, secret: session.secret }).then(poll);
  });

  $('delete').addEventListener('click', function () {
    if (!session || !confirm('删除后服务器上的记录和已收到的设备信息都会清除，无法恢复。确定删除？')) return;
    var s = session;
    U.api({ action: 'delete', id: s.id, secret: s.secret }).then(function () {
      forgetLink(s.id);
      stopPolling();
      $('session').hidden = true;
      $('gone').hidden = false;
      $('gone').querySelector('p').textContent = '记录已删除。';
    });
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      document.title = '代客获取 UDID';
      if (session && !pollTimer) poll();
    }
  });

  // ---------- 入口 ----------

  function route() {
    var h = U.parseHash();
    if (h.id && h.s && h.k && U.TOKEN_RE.test(h.id)) {
      if (!session || session.id !== h.id) {
        stopPolling();
        openSession({ id: h.id, secret: h.s, key: h.k });
      }
    } else {
      showCreate();
    }
  }

  window.addEventListener('hashchange', route);
  route();
})();
