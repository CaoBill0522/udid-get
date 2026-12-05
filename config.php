<?php
/**
 * 站点配置。所有项都是可选的，留空即用默认值。
 */
return [
    // 站点对外访问地址（必须是 https，结尾不要带 /）。
    // 留空时根据请求自动推断；生产环境建议填写，避免反向代理下推断错误。
    // 例如：'https://udid.example.com'
    'base_url' => '',

    // 描述文件里显示的名称和组织。
    'display_name' => '获取设备 UDID',
    'organization' => 'UDID 查询',
    'description'  => '安装后将读取本机的 UDID、型号、系统版本和序列号，并直接返回到 Safari 中显示。服务器不保存任何信息，安装完成后设备上不会留下该描述文件。',
    // 反向域名形式的唯一标识，改成你自己的域名。
    'identifier'   => 'com.example.udid',

    // 描述文件签名（可选）。不配置时 iOS 会显示“未验证”，但不影响使用。
    // 填你网站 HTTPS 证书的路径即可，签名后会显示绿色“已验证”。
    // 宝塔面板的证书一般在 /www/server/panel/vhost/cert/<你的域名>/ 目录下。
    'sign_cert'  => '',   // 例如 /www/server/panel/vhost/cert/udid.example.com/fullchain.pem
    'sign_key'   => '',   // 例如 /www/server/panel/vhost/cert/udid.example.com/privkey.pem
    'sign_chain' => '',   // 中间证书；如果 sign_cert 已是 fullchain.pem，可填同一个文件

    // ---------- 商家代客获取 ----------
    // 加密后的结果存放目录，必须是 PHP 可写、且不能通过网址访问的目录（建议放在网站根目录之外）。
    // 留空时使用本目录下的 data/（已在 .htaccess / 伪静态中禁止访问）。
    'data_dir' => '',
    'link_ttl_hours' => 24,   // 代客链接有效期
    'keep_days'      => 7,    // 记录最后一次更新后保留的天数，到期自动删除
    'max_devices'    => 20,   // 每个链接最多接收的设备数
    'max_sessions'   => 5000, // 服务器上同时存在的代客记录上限，防止被刷满磁盘
];
