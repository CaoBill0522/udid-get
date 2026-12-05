<?php
/**
 * 接收设备在安装描述文件时 POST 过来的信息，然后 301 跳回首页显示。
 *
 * 隐私说明：
 *  - 普通获取：不写数据库、不写文件、不写日志，只在内存中解析一次。
 *  - 商家代客获取（网址带 ?t=链接id）：用商家公钥加密后存进该链接的记录，
 *    服务器没有私钥，存下的只有密文。
 *  - 结果放在跳转地址的 # 片段里。浏览器不会把 # 后面的内容发给服务器，
 *    所以结果也不会出现在服务器的访问日志里。
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

$home = udid_base_url() . '/';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    redirect($home);
}

// 设备发来的是 PKCS#7 签名数据（application/pkcs7-signature），
// 里面以明文嵌着一份 XML plist。限制大小，防止被塞超大请求。
$raw = (string) file_get_contents('php://input', false, null, 0, 256 * 1024);

$info = parse_device_plist($raw);
if ($info === null || empty($info['UDID'])) {
    redirect($home . '#error=parse');
}

$allowed = ['UDID', 'PRODUCT', 'VERSION', 'SERIAL', 'IMEI', 'MEID', 'DEVICE_NAME'];
$result  = [];
foreach ($allowed as $key) {
    if (isset($info[$key]) && $info[$key] !== '') {
        $result[strtolower($key)] = function_exists('mb_substr') ? mb_substr($info[$key], 0, 128) : substr($info[$key], 0, 128);
    }
}

$json = (string) json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
$hash = '#d=' . b64url_encode($json);

// 商家代客获取：加密后同步给商家
$token = (string) ($_GET['t'] ?? '');
if ($token !== '') {
    $hash .= '&sync=' . sync_to_merchant($token, $result, $json);
}

redirect($home . $hash);

/**
 * 返回 ok / expired / closed / full / missing / error
 */
function sync_to_merchant(string $token, array $result, string $json): string
{
    if (!session_id_valid($token)) {
        return 'missing';
    }
    $status = 'error';
    session_update($token, function (?array $s) use ($token, $result, $json, &$status) {
        // 同一台设备重复安装时覆盖旧记录，不占名额
        $dedupe = hash_hmac('sha256', $result['udid'], $token);
        $existing = null;
        foreach ($s['devices'] ?? [] as $i => $d) {
            if (hash_equals((string) ($d['k'] ?? ''), $dedupe)) {
                $existing = $i;
            }
        }
        $state = session_state($s);
        if ($state !== 'open' && !($state === 'full' && $existing !== null)) {
            $status = $state;
            return false;
        }
        $enc = encrypt_for_merchant((string) $s['pub'], $json);
        if ($enc === null) {
            return false;
        }
        $entry = ['at' => time(), 'k' => $dedupe] + $enc;
        if ($existing !== null) {
            $s['devices'][$existing] = $entry;
        } else {
            $s['devices'][] = $entry;
        }
        $status = 'ok';
        return $s;
    });
    if ($status === 'error' && session_load($token) === null) {
        $status = 'missing';
    }
    return $status;
}

/**
 * 从请求体中取出 plist 并解析成 [key => string]。
 */
function parse_device_plist(string $raw): ?array
{
    $start = strpos($raw, '<?xml');
    $end   = strpos($raw, '</plist>');
    if ($start === false || $end === false || $end < $start) {
        return null;
    }
    $xml = substr($raw, $start, $end - $start + strlen('</plist>'));

    // 禁止外部实体等网络访问
    $prev = libxml_use_internal_errors(true);
    $doc  = new DOMDocument();
    $ok   = $doc->loadXML($xml, LIBXML_NONET | LIBXML_NOBLANKS);
    libxml_clear_errors();
    libxml_use_internal_errors($prev);
    if (!$ok) {
        return null;
    }

    $dict = null;
    foreach ($doc->getElementsByTagName('dict') as $node) {
        $dict = $node; // 取第一层 dict
        break;
    }
    if ($dict === null) {
        return null;
    }

    $out = [];
    $key = null;
    foreach ($dict->childNodes as $child) {
        if (!$child instanceof DOMElement) {
            continue;
        }
        if ($child->tagName === 'key') {
            $key = trim($child->textContent);
        } elseif ($key !== null) {
            if (in_array($child->tagName, ['string', 'integer', 'real'], true)) {
                $out[$key] = trim($child->textContent);
            }
            $key = null;
        }
    }
    return $out;
}

function redirect(string $url): never
{
    // iOS 要求用 301，302 在部分系统版本上不会打开 Safari
    header('Cache-Control: no-store');
    header('Location: ' . $url, true, 301);
    exit;
}
