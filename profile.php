<?php
/**
 * 生成 Profile Service 描述文件（.mobileconfig）。
 * iOS 安装时会把设备信息 POST 到 receive.php。
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

$config = udid_config();
$base   = udid_base_url();
$e      = fn ($v): string => xml_escape((string) $v); // 供下方 heredoc 内插调用

// 商家代客获取：把链接 id 带给 receive.php
$receiveUrl = $base . '/receive.php';
$token = (string) ($_GET['t'] ?? '');
if ($token !== '' && session_id_valid($token)) {
    $receiveUrl .= '?t=' . $token;
}

// 需要设备返回的字段。DEVICE_NAME 是用户给手机起的名字，例如“小明的 iPhone”。
$attributes = ['UDID', 'PRODUCT', 'VERSION', 'SERIAL', 'IMEI', 'MEID', 'DEVICE_NAME'];
$attrXml = implode("\n", array_map(
    fn (string $a) => '            <string>' . xml_escape($a) . '</string>',
    $attributes
));

$plist = <<<XML
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>PayloadContent</key>
    <dict>
        <key>URL</key>
        <string>{$e($receiveUrl)}</string>
        <key>DeviceAttributes</key>
        <array>
{$attrXml}
        </array>
    </dict>
    <key>PayloadOrganization</key>
    <string>{$e($config['organization'])}</string>
    <key>PayloadDisplayName</key>
    <string>{$e($config['display_name'])}</string>
    <key>PayloadDescription</key>
    <string>{$e($config['description'])}</string>
    <key>PayloadIdentifier</key>
    <string>{$e($config['identifier'])}</string>
    <key>PayloadUUID</key>
    <string>{$e(strtoupper(uuid_v4()))}</string>
    <key>PayloadVersion</key>
    <integer>1</integer>
    <key>PayloadType</key>
    <string>Profile Service</string>
</dict>
</plist>

XML;

$body = sign_profile($plist, $config) ?? $plist;

header('Content-Type: application/x-apple-aspen-config');
header('Content-Disposition: attachment; filename="udid.mobileconfig"');
header('Cache-Control: no-store');
header('Content-Length: ' . strlen($body));
echo $body;

/**
 * 用网站证书给描述文件签名，返回 DER 格式。未配置或失败时返回 null（发送未签名版本）。
 */
function sign_profile(string $plist, array $config): ?string
{
    $cert  = trim((string) ($config['sign_cert'] ?? ''));
    $key   = trim((string) ($config['sign_key'] ?? ''));
    $chain = trim((string) ($config['sign_chain'] ?? ''));
    if ($cert === '' || $key === '' || !function_exists('openssl_cms_sign')) {
        return null;
    }
    if (!is_readable($cert) || !is_readable($key)) {
        error_log('udid: 签名证书或私钥不可读，已发送未签名的描述文件');
        return null;
    }

    // fullchain.pem 里第一张是网站证书，后面是中间证书。拆开传，避免 OpenSSL 3 报“certificate already present”。
    $pemRe = '/-----BEGIN CERTIFICATE-----.+?-----END CERTIFICATE-----/s';
    preg_match_all($pemRe, (string) file_get_contents($cert), $m1);
    $chainPem = ($chain !== '' && is_readable($chain)) ? (string) file_get_contents($chain) : '';
    preg_match_all($pemRe, $chainPem, $m2);
    $certs = array_values(array_unique(array_merge($m1[0], $m2[0])));
    if (!$certs) {
        error_log('udid: 签名证书文件中没有找到证书');
        return null;
    }
    $signer = array_shift($certs);

    $tmp    = sys_get_temp_dir();
    $in     = tempnam($tmp, 'udid_in_');
    $out    = tempnam($tmp, 'udid_out_');
    $sigTmp = tempnam($tmp, 'udid_crt_');
    $extTmp = $certs ? tempnam($tmp, 'udid_ext_') : null;
    try {
        file_put_contents($in, $plist);
        file_put_contents($sigTmp, $signer . "\n");
        if ($extTmp !== null) {
            file_put_contents($extTmp, implode("\n", $certs) . "\n");
        }
        $ok = openssl_cms_sign(
            $in,
            $out,
            'file://' . $sigTmp,
            'file://' . $key,
            null,
            OPENSSL_CMS_BINARY,
            OPENSSL_ENCODING_DER,
            $extTmp
        );
        if (!$ok) {
            error_log('udid: 描述文件签名失败 ' . (string) openssl_error_string());
            return null;
        }
        $der = file_get_contents($out);
        return ($der === false || $der === '') ? null : $der;
    } finally {
        @unlink($in);
        @unlink($out);
        @unlink($sigTmp);
        if ($extTmp !== null) {
            @unlink($extTmp);
        }
    }
}
