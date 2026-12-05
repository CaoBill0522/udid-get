<?php
declare(strict_types=1);

// 不把 PHP 警告输出到响应里，否则会混进描述文件或跳转响应
ini_set("display_errors", "0");

function udid_config(): array
{
    static $config = null;
    if ($config === null) {
        $defaults = [
            'base_url' => '', 'display_name' => '获取设备 UDID', 'organization' => 'UDID 查询',
            'description' => '', 'identifier' => 'com.example.udid',
            'sign_cert' => '', 'sign_key' => '', 'sign_chain' => '',
            'data_dir' => '', 'link_ttl_hours' => 24, 'keep_days' => 7,
            'max_devices' => 20, 'max_sessions' => 5000,
        ];
        $config = array_merge($defaults, (array) require __DIR__ . '/config.php');
    }
    return $config;
}

/**
 * 站点根地址，例如 https://udid.example.com 或 https://example.com/udid
 */
function udid_base_url(): string
{
    $configured = trim((string) (udid_config()['base_url'] ?? ''));
    if ($configured !== '') {
        return rtrim($configured, '/');
    }

    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
        || (($_SERVER['SERVER_PORT'] ?? '') === '443');
    $scheme = $https ? 'https' : 'http';

    $host = (string) ($_SERVER['HTTP_HOST'] ?? 'localhost');
    // 只接受合法的主机名/端口，防止 Host 头被篡改成奇怪的值
    if (!preg_match('/^[A-Za-z0-9.\-]+(:\d{1,5})?$|^\[[0-9A-Fa-f:]+\](:\d{1,5})?$/', $host)) {
        $host = 'localhost';
    }

    $dir = str_replace('\\', '/', dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/')));
    $dir = $dir === '/' || $dir === '.' ? '' : rtrim($dir, '/');

    return $scheme . '://' . $host . $dir;
}

function xml_escape(string $value): string
{
    return htmlspecialchars($value, ENT_XML1 | ENT_QUOTES, 'UTF-8');
}

function uuid_v4(): string
{
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
}

function b64url_encode(string $bin): string
{
    return rtrim(strtr(base64_encode($bin), '+/', '-_'), '=');
}

function b64url_decode(string $str): string|false
{
    $str = strtr($str, '-_', '+/');
    $pad = strlen($str) % 4;
    if ($pad) {
        $str .= str_repeat('=', 4 - $pad);
    }
    return base64_decode($str, true);
}

// ====================== 商家代客获取：存储 ======================
//
// 每个代客链接是 data_dir 下的一个 JSON 文件，文件名就是链接 id。
// 文件里只有：商家公钥、管理密钥的哈希、时间、以及用商家公钥加密后的设备信息。
// 服务器没有商家私钥，解不开这些数据。

/** 链接 id：16 字节随机数的 base64url，22 位 */
function session_id_valid(string $id): bool
{
    return (bool) preg_match('/^[A-Za-z0-9_-]{22}$/', $id);
}

function session_dir(): string
{
    $dir = trim((string) udid_config()['data_dir']);
    if ($dir === '') {
        $dir = __DIR__ . '/data';
    }
    $dir = rtrim($dir, '/');
    if (!is_dir($dir)) {
        @mkdir($dir, 0700, true);
    }
    return $dir;
}

function session_path(string $id): string
{
    return session_dir() . '/' . $id . '.json';
}

/**
 * 加锁读写一个已存在的记录。$fn 收到当前记录，返回新记录（null 表示删除，false 表示不改）。
 * 返回值是 $fn 处理后的记录。
 */
function session_update(string $id, callable $fn): array|null
{
    $path = session_path($id);
    if (!is_file($path)) {
        return null;
    }
    $fp = fopen($path, 'c+');
    if ($fp === false) {
        return null;
    }
    try {
        flock($fp, LOCK_EX);
        $raw = stream_get_contents($fp);
        $cur = json_decode((string) $raw, true);
        $cur = is_array($cur) ? $cur : null;
        $new = $fn($cur);
        if ($new === null) {
            ftruncate($fp, 0);
            flock($fp, LOCK_UN);
            fclose($fp);
            $fp = null;
            @unlink($path);
            return null;
        }
        if ($new === false) {
            return $cur;
        }
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, (string) json_encode($new, JSON_UNESCAPED_SLASHES));
        fflush($fp);
        return $new;
    } finally {
        if ($fp) {
            flock($fp, LOCK_UN);
            fclose($fp);
        }
    }
}

function session_load(string $id): ?array
{
    if (!session_id_valid($id)) {
        return null;
    }
    $raw = @file_get_contents(session_path($id));
    $data = $raw === false ? null : json_decode($raw, true);
    return is_array($data) ? $data : null;
}

function session_create(string $pubB64): array
{
    $cfg = udid_config();
    $now = time();
    $id = b64url_encode(random_bytes(16));
    $secret = b64url_encode(random_bytes(32));
    $record = [
        'v'       => 1,
        'id'      => $id,
        'sh'      => hash('sha256', $secret),
        'pub'     => $pubB64,
        'created' => $now,
        'expires' => $now + (int) $cfg['link_ttl_hours'] * 3600,
        'closed'  => false,
        'devices' => [],
    ];
    $path = session_path($id);
    file_put_contents($path, json_encode($record, JSON_UNESCAPED_SLASHES), LOCK_EX);
    @chmod($path, 0600);
    return [$record, $secret];
}

/** 链接当前状态：open / closed / expired / full / missing */
function session_state(?array $s): string
{
    if ($s === null) {
        return 'missing';
    }
    if (!empty($s['closed'])) {
        return 'closed';
    }
    if (time() > (int) $s['expires']) {
        return 'expired';
    }
    if (count($s['devices'] ?? []) >= (int) udid_config()['max_devices']) {
        return 'full';
    }
    return 'open';
}

function session_auth(?array $s, string $secret): bool
{
    return $s !== null && $secret !== '' && hash_equals((string) $s['sh'], hash('sha256', $secret));
}

/** 删除超过保留期的记录。返回现存记录数。 */
function session_purge(): int
{
    $keep = (int) udid_config()['keep_days'] * 86400;
    $now = time();
    $count = 0;
    foreach (glob(session_dir() . '/*.json') ?: [] as $file) {
        $mtime = @filemtime($file);
        if ($mtime !== false && $now - $mtime > $keep) {
            @unlink($file);
        } else {
            $count++;
        }
    }
    return $count;
}

// ====================== 商家代客获取：加密 ======================
//
// ECIES：P-256 ECDH（临时密钥）→ HKDF-SHA256 → AES-256-GCM。
// 商家浏览器用 WebCrypto 的同一套算法解密。

const UDID_HKDF_INFO = 'udid-get v1';

function der_to_pem(string $der, string $label): string
{
    return "-----BEGIN {$label}-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END {$label}-----\n";
}

function pem_to_der(string $pem): string
{
    $b64 = preg_replace('/-----[^-]+-----|\s+/', '', $pem);
    return (string) base64_decode((string) $b64);
}

/** 校验商家公钥：必须是 P-256 的 SPKI。 */
function merchant_pubkey_valid(string $pubB64): bool
{
    $der = b64url_decode($pubB64);
    if ($der === false || strlen($der) < 60 || strlen($der) > 200) {
        return false;
    }
    $key = openssl_pkey_get_public(der_to_pem($der, 'PUBLIC KEY'));
    if ($key === false) {
        return false;
    }
    $d = openssl_pkey_get_details($key);
    return ($d['type'] ?? null) === OPENSSL_KEYTYPE_EC && ($d['ec']['curve_name'] ?? '') === 'prime256v1';
}

function encrypt_for_merchant(string $pubB64, string $plaintext): ?array
{
    $der = b64url_decode($pubB64);
    $peer = $der === false ? false : openssl_pkey_get_public(der_to_pem($der, 'PUBLIC KEY'));
    $opts = ['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1'];
    $eph = openssl_pkey_new($opts);
    if ($eph === false) {
        // 系统缺少 openssl.cnf 时用自带的最小配置
        $eph = openssl_pkey_new($opts + ['config' => __DIR__ . '/openssl.cnf']);
    }
    if ($peer === false || $eph === false) {
        return null;
    }
    $shared = openssl_pkey_derive($peer, $eph);
    if ($shared === false || strlen($shared) !== 32) {
        return null;
    }
    $key = hash_hkdf('sha256', $shared, 32, UDID_HKDF_INFO, '');
    $iv = random_bytes(12);
    $tag = '';
    $ct = openssl_encrypt($plaintext, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, '', 16);
    if ($ct === false) {
        return null;
    }
    $ephPub = pem_to_der((string) openssl_pkey_get_details($eph)['key']);
    return [
        'eph' => b64url_encode($ephPub),
        'iv'  => b64url_encode($iv),
        'ct'  => b64url_encode($ct . $tag),
    ];
}
