# UDID Get

在 iPhone / iPad 的 Safari 里一键获取 **UDID、设备型号、系统版本、序列号、IMEI**。纯 PHP + 静态页面，无需数据库，不需要安装 App。

在线体验：<https://udid.oxoz.cn>

<table>
  <tr>
    <td align="center"><img src="assets/guide/step1.jpg" width="150"><br>1. 允许下载</td>
    <td align="center"><img src="assets/guide/step3.jpg" width="150"><br>2. 打开“设置”</td>
    <td align="center"><img src="assets/guide/step4.jpg" width="150"><br>3. 点击“安装”</td>
    <td align="center"><img src="assets/guide/step5.jpg" width="150"><br>4. 确认安装</td>
    <td align="center"><img src="assets/guide/result.jpg" width="150"><br>5. 查看结果</td>
  </tr>
</table>

## 功能

- **一键获取**：用 Apple 的 Profile Service 机制读取设备信息，装完自动跳回 Safari 显示。
- **不保存数据**：服务器只在内存里解析一次，结果放在网址 `#` 后面返回给浏览器，不写数据库、不写文件、不进访问日志。
- **不留痕迹**：描述文件只用于读取信息，安装流程结束后不会留在设备上。
- **描述文件签名**：可用网站的 HTTPS 证书签名，安装时显示“已验证”。证书自动续期时签名跟着更新。
- **商家代客获取**：商家生成专属链接发给客户，客户安装后信息自动同步到商家页面，**端到端加密**，服务器无法解密。
- **型号识别**：内置型号标识符对照表（截至 iPhone 18 系列 / M5 iPad Pro），内部版本号自动换算成 iOS 版本。
- **适配**：浅色 / 深色模式；识别微信、QQ 等内置浏览器并提示用 Safari 打开；电脑访问时提示用 iPhone 打开。
- **导出**：商家页面可导出 Apple 开发者后台“批量注册设备”格式的 `devices.txt`。

## 工作原理

```
Safari ──GET──▶ profile.php        返回 Profile Service 类型的 .mobileconfig
  │
  ▼ 用户在“设置”中安装
iOS 系统 ──POST──▶ receive.php     请求体是 PKCS#7 签名数据，内嵌 XML plist（UDID 等）
                     │
                     └─ 内存中解析后 301 跳转到 /#d=<base64url(JSON)>
  ▼
Safari 打开首页，JS 从 # 后面读取数据显示
```

- 设备信息必须先发给服务器，这是 iOS 的机制决定的。`receive.php` 解析完立即跳转，不做任何存储。
- 浏览器不会把 `#` 后面的内容发给服务器，Nginx / Apache 默认也不记录 POST 请求体，所以访问日志里只有一行 `POST /receive.php`。
- iOS 要求跳转必须是 **301**。

## 商家代客获取

商家打开 `/merchant.html`，点“生成代客链接”，把得到的 `https://你的域名/?t=xxxx` 发给客户。客户用 Safari 打开并安装后，设备信息会同时显示在客户页面和商家页面（每 4 秒自动刷新）。

```
商家浏览器：生成 P-256 密钥对 ──公钥──▶ api.php create → 返回 链接 id + 管理密钥
           商家页面地址：merchant.html#id=…&s=管理密钥&k=私钥（# 后面不会发给服务器）

客户 iPhone：/?t=链接id → profile.php?t=… → 安装 → POST receive.php?t=…
           receive.php 用商家公钥加密（ECDH + HKDF-SHA256 + AES-256-GCM）后保存

商家页面：api.php status（管理密钥放在 POST 请求体里）→ 拿到密文 → 浏览器用私钥解密
```

- **服务器只存密文**：记录里只有商家公钥、管理密钥的 SHA-256、时间戳和密文，没有私钥。
- **有限期保存**：链接默认 24 小时内有效、最多接收 20 台设备，同一台设备重复安装会覆盖旧记录。记录在最后一次更新 7 天后自动删除，商家也可以随时“停止收集”或“删除记录”。
- **客户知情**：客户打开代客链接时，页面会明确提示信息将发送给商家；链接失效时退回普通模式。
- **商家页面地址即凭证**：丢失无法找回，泄露则他人也能查看。商家浏览器会记住最近 20 个链接。

## 部署

### 要求

- PHP 8.1+，需要 `dom`、`openssl` 扩展（默认都有），`mbstring` 可选
- **HTTPS，且证书受信任**（Let's Encrypt 即可，不能用自签证书），否则 iOS 安装时会报“无法连接到服务器”
- 不需要数据库

### 步骤

1. 把仓库文件上传到网站根目录（或子目录）。
2. 编辑 `config.php`：
   - `base_url`：`https://你的域名`（子目录就带上子目录）。
   - `identifier`：改成你自己的反向域名，例如 `com.example.udid`。
   - `data_dir`：代客获取的数据目录，建议放在网站根目录之外，PHP 可写，例如 `/www/server/udid-data`（权限 700）。
   - 可选：`sign_cert` / `sign_key` / `sign_chain` 填证书路径，让描述文件显示“已验证”。`sign_cert` 和 `sign_chain` 都可以直接填 `fullchain.pem`。
3. 禁止通过网址访问内部文件。Nginx：
   ```nginx
   location = /config.php { deny all; }
   location = /lib.php { deny all; }
   location = /openssl.cnf { deny all; }
   location ^~ /data/ { deny all; }
   ```
   用 `location =` 精确匹配，正则写法可能被前面的 PHP 规则抢先匹配。Apache 已由 `.htaccess` 处理。

### 宝塔面板注意事项

- 建站时选 PHP 8.x，不建数据库；SSL 里申请 Let's Encrypt 并开启强制 HTTPS。
- 宝塔会把 PHP 返回的 4xx 替换成自己的错误页，所以 `api.php` 一律返回 HTTP 200，错误放在 `{"error": ...}` 里。
- **签名证书**：`/www/server/panel/vhost` 只有 root 能进入，PHP（www 用户）读不到里面的证书。做法是用 root 定时把证书复制到 www 可读的目录：
  ```sh
  # /www/server/udid-sign/sync.sh（root:root 700）
  SRC=/www/server/panel/vhost/cert/你的域名
  DST=/www/server/udid-sign            # root:www 750
  for f in fullchain.pem privkey.pem; do
    cmp -s "$SRC/$f" "$DST/$f" || install -o root -g www -m 640 "$SRC/$f" "$DST/$f"
  done
  ```
  再加一条每天运行的计划任务（宝塔默认每天 04:34 检查续签，可以放在它之后）。
- **open_basedir**：站点根目录下的 `.user.ini` 需要加入签名目录和数据目录，例如：
  ```ini
  open_basedir=/www/wwwroot/你的域名/:/tmp/:/www/server/udid-sign/:/www/server/udid-data/
  ```
  这个文件带有 `chattr +i`，修改前先 `chattr -i`。在面板里开关“防跨站攻击”会重写它，需要重新加回这两个目录。

## 配置项

| 配置 | 默认值 | 说明 |
| --- | --- | --- |
| `base_url` | 自动推断 | 站点地址，反向代理下建议填写 |
| `display_name` / `organization` / `description` | | 描述文件里显示的名称、组织和说明 |
| `identifier` | `com.example.udid` | 描述文件标识 |
| `sign_cert` / `sign_key` / `sign_chain` | 空 | 签名证书、私钥、中间证书路径；留空则不签名 |
| `data_dir` | `./data` | 代客获取的数据目录 |
| `link_ttl_hours` | 24 | 代客链接有效期（小时） |
| `keep_days` | 7 | 记录最后一次更新后保留的天数 |
| `max_devices` | 20 | 每个代客链接最多接收的设备数 |
| `max_sessions` | 5000 | 服务器上同时存在的代客记录上限 |

## 本地开发

```bash
php -S 127.0.0.1:8099
```

本地是 http，iPhone 无法真正完成安装，可以用 openssl 模拟设备回传：

```bash
openssl smime -sign -binary -nodetach -outform DER -in device.plist -signer cert.pem -inkey key.pem -out device.p7s
curl -i -X POST --data-binary @device.p7s http://127.0.0.1:8099/receive.php
```

`device.plist` 是一个包含 `UDID`、`PRODUCT`、`VERSION`、`SERIAL` 等键的 XML plist。

## 目录结构

| 文件 | 作用 |
| --- | --- |
| `index.html` | 首页：获取按钮、图示步骤、结果显示 |
| `merchant.html` | 商家代客获取页面 |
| `profile.php` | 生成描述文件（可选签名；带 `?t=` 时写入代客链接 id） |
| `receive.php` | 接收设备回传并跳转；代客模式下加密保存 |
| `api.php` | 代客链接的生成、查询、停止、删除 |
| `lib.php` | 公共函数：配置、存储、加密 |
| `config.php` | 配置 |
| `openssl.cnf` | 系统缺少 openssl.cnf 时生成临时密钥用的兜底配置 |
| `assets/common.js` | 两个页面共用的格式化、复制、接口请求 |
| `assets/app.js` / `assets/merchant.js` | 首页 / 商家页逻辑 |
| `assets/devices.js` | 型号标识符 → 市场名称对照表 |
| `assets/guide/` | 安装步骤截图 |

## 维护

- **新机型**：在 `assets/devices.js` 补一行。标识符可以从 Xcode 模拟器的设备描述里查到：`/Library/Developer/CoreSimulator/Profiles/DeviceTypes/*.simdevicetype/Contents/Resources/profile.plist` 中的 `modelIdentifier`。查不到的机型页面会直接显示标识符。
- **步骤截图**：用 iOS 模拟器（简体中文、浅色模式）截取，宽 600px JPEG。更换截图后，`index.html` 中 `.tap` 标记的 `--x` / `--y` 是点击位置在截图中的百分比。
- **系统版本**：设备返回的是内部版本号（如 `24A434`），页面按前缀推出主版本（22 → iOS 18，23 → iOS 26，24 → iOS 27），并结合 Safari 版本号补全小版本。

## 许可证

[MIT](LICENSE)
