<?php
/**
 * 商家代客获取接口。所有请求都是 POST JSON，管理密钥放在请求体里，不会出现在访问日志中。
 *
 *  create  {pub}            → {id, secret, expires}       生成代客链接
 *  status  {id, secret}     → {state, expires, devices}   商家查询（devices 为密文）
 *  close   {id, secret}     → {state}                     停止收集
 *  delete  {id, secret}     → {}                          删除记录
 *  check   {id}             → {state}                     客户页面检查链接是否可用
 *
 * 出错时返回 {error: ...}。HTTP 状态码统一用 200：宝塔的 nginx 会把 4xx/5xx 替换成自己的错误页。
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    reply(200, ['error' => 'method']);
}

$in = json_decode((string) file_get_contents('php://input', false, null, 0, 8192), true);
if (!is_array($in)) {
    reply(200, ['error' => 'bad_request']);
}

$action = (string) ($in['action'] ?? '');
$id     = (string) ($in['id'] ?? '');
$secret = (string) ($in['secret'] ?? '');

switch ($action) {
    case 'create':
        $pub = (string) ($in['pub'] ?? '');
        if (!merchant_pubkey_valid($pub)) {
            reply(200, ['error' => 'bad_key']);
        }
        if (session_purge() >= (int) udid_config()['max_sessions']) {
            reply(200, ['error' => 'busy']);
        }
        [$record, $secret] = session_create($pub);
        reply(200, [
            'id'          => $record['id'],
            'secret'      => $secret,
            'expires'     => $record['expires'],
            'max_devices' => (int) udid_config()['max_devices'],
        ]);

    case 'check':
        $s = session_load($id);
        reply(200, ['state' => session_state($s)]);

    case 'status':
        $s = session_load($id);
        if (!session_auth($s, $secret)) {
            reply(200, ['error' => 'not_found']);
        }
        reply(200, [
            'state'       => session_state($s),
            'created'     => $s['created'],
            'expires'     => $s['expires'],
            'max_devices' => (int) udid_config()['max_devices'],
            'devices'     => array_map(fn ($d) => [
                'at'  => $d['at'],
                'eph' => $d['eph'],
                'iv'  => $d['iv'],
                'ct'  => $d['ct'],
            ], $s['devices']),
        ]);

    case 'close':
        if (!session_auth(session_load($id), $secret)) {
            reply(200, ['error' => 'not_found']);
        }
        $s = session_update($id, function (?array $s) {
            if ($s === null) {
                return false;
            }
            $s['closed'] = true;
            return $s;
        });
        reply(200, ['state' => session_state($s)]);

    case 'delete':
        if (!session_auth(session_load($id), $secret)) {
            reply(200, ['error' => 'not_found']);
        }
        session_update($id, fn () => null);
        reply(200, []);

    default:
        reply(200, ['error' => 'bad_action']);
}

function reply(int $code, array $body): never
{
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
