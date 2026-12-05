(function () {
  'use strict';

  var U = window.UDID;
  var $ = function (id) { return document.getElementById(id); };
  var ua = U.ua;

  var inApp = /MicroMessenger|QQ\/|Weibo|DingTalk|AlipayClient|Lark|Feishu|baiduboxapp|Douyin|aweme/i.test(ua);
  var otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|UCBrowser|MQQBrowser|Quark|baidubrowser/i.test(ua);

  // 商家代客链接：?t=<链接 id>
  var token = new URLSearchParams(location.search).get('t') || '';
  if (!U.TOKEN_RE.test(token)) token = '';
  var tokenChecked = false;

  var SYNC_TEXT = {
    ok:      '已同步给商家。',
    expired: '没有同步给商家：代客链接已过期。',
    closed:  '没有同步给商家：商家已停止收集。',
    full:    '没有同步给商家：这个链接接收的设备数已满。',
    missing: '没有同步给商家：代客链接不存在或已被删除。',
    error:   '没有同步给商家：服务器出错。'
  };
  var STATE_TEXT = {
    expired: '这个代客链接已过期',
    closed:  '商家已停止通过这个链接收集信息',
    full:    '这个代客链接接收的设备数已满',
    missing: '这个代客链接不存在或已被删除'
  };

  // ---------- 结果 ----------

  var copyAllText = '';

  function renderResult(data, sync) {
    copyAllText = U.renderFields($('fields'), data, true);

    var name = U.modelName(data.product) || data.product || 'iOS 设备';
    var ver = data.version ? U.describeVersion(data.version, data.product, true).text : '';
    $('result-model').textContent = name;
    $('result-sub').textContent = [ver, data.product && data.product !== name ? data.product : ''].filter(Boolean).join(' · ');

    var note = $('sync-note');
    if (sync && SYNC_TEXT[sync]) {
      note.textContent = SYNC_TEXT[sync] + (sync === 'ok' ? '' : '可以点“复制全部”手动发给商家。');
      note.className = 'sync-note ' + (sync === 'ok' ? 'ok' : 'fail');
      note.hidden = false;
    } else {
      note.hidden = true;
    }
    $('result-hint').textContent = sync === 'ok'
      ? '信息已加密发送给商家，只有商家能查看。'
      : '信息只显示在你的浏览器里，服务器不保存。';

    $('result').hidden = false;
    $('start').hidden = true;
    $('guide').hidden = true;
  }

  function clearResult() {
    history.replaceState(null, '', location.pathname + location.search);
    $('fields').textContent = '';
    copyAllText = '';
    $('result').hidden = true;
    $('error').hidden = true;
    $('start').hidden = false;
    $('guide').hidden = false;
    showEntryState();
  }

  // ---------- 环境与流程 ----------

  function checkEnv() {
    var env = $('env');
    var get = $('get');
    var html = '';
    get.disabled = false;
    if (inApp) {
      html = '<strong>请在 Safari 中打开</strong>' +
             '<p>点右上角“···”，选择“在 Safari 中打开”。</p>';
      get.disabled = true;
    } else if (!U.isIOS) {
      html = '<strong>请用 iPhone 或 iPad 打开</strong>' +
             '<p>用 Safari 访问 <code></code></p>';
      get.disabled = true;
    } else if (otherBrowser) {
      html = '<strong>建议使用 Safari</strong>' +
             '<p>其他浏览器可能无法下载描述文件。</p>';
    }
    env.innerHTML = html;
    var code = env.querySelector('code');
    if (code) code.textContent = location.href.split('#')[0];
    env.hidden = !html;
  }

  function checkToken() {
    if (!token || tokenChecked) return;
    tokenChecked = true;
    var invite = $('invite');
    U.api({ action: 'check', id: token }).then(function (r) {
      if (r.state === 'open') {
        invite.className = 'callout invite';
        $('invite-title').textContent = '商家代客获取';
        $('invite-text').textContent = '安装完成后，设备信息会自动发送给商家，你不用再手动发送。';
      } else {
        token = '';
        invite.className = 'callout notice';
        $('invite-title').textContent = STATE_TEXT[r.state] || '代客链接不可用';
        $('invite-text').textContent = '你仍然可以获取 UDID，但信息不会发送给商家。';
      }
      if ($('result').hidden) invite.hidden = false;
    }).catch(function () { tokenChecked = false; });
  }

  function showEntryState() {
    checkEnv();
    if (token || tokenChecked) {
      checkToken();
      $('invite').hidden = !tokenChecked || !$('invite-title').textContent;
      $('merchant-entry').hidden = true;
    } else {
      $('merchant-entry').hidden = false;
    }
  }

  function markStep(n) {
    var items = document.querySelectorAll('.steps li');
    for (var i = 0; i < items.length; i++) {
      var s = parseInt(items[i].getAttribute('data-step'), 10);
      items[i].classList.toggle('done', s < n);
      items[i].classList.toggle('current', s === n);
    }
  }

  function startDownload() {
    location.href = 'profile.php' + (token ? '?t=' + encodeURIComponent(token) : '');
    markStep(2);
    $('get').textContent = '重新下载描述文件';
    $('stuck').hidden = false;
    waitingReturn = true;
  }

  // 用户去“设置”装完回来却没有结果时，直接把步骤滚到眼前
  var waitingReturn = false;
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !waitingReturn || !$('result').hidden) return;
    waitingReturn = false;
    $('guide').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('get').addEventListener('click', startDownload);
  $('copy-all').addEventListener('click', function () { if (copyAllText) U.copy(copyAllText); });
  $('clear').addEventListener('click', clearResult);
  $('again').addEventListener('click', function () { clearResult(); startDownload(); });
  $('error-retry').addEventListener('click', function () { clearResult(); });

  // ---------- 入口 ----------
  // iOS 安装完会打开 https://域名/#d=...。如果 Safari 复用了已经打开的本页标签，
  // 只有 # 后面变了，页面不会重新加载，所以还要监听 hashchange / pageshow。

  function route() {
    var params = U.parseHash();
    $('error').hidden = true;
    if (params.d) {
      try {
        var json = new TextDecoder('utf-8').decode(U.b64urlToBytes(params.d));
        renderResult(JSON.parse(json), params.sync);
        window.scrollTo(0, 0);
        return;
      } catch (e) {
        $('error').hidden = false;
      }
    } else if (params.error) {
      $('error').hidden = false;
    }
    showEntryState();
  }

  window.addEventListener('hashchange', route);
  window.addEventListener('pageshow', function (e) { if (e.persisted) route(); });
  route();
})();
