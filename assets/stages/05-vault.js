/* 第五章 · 机关密室 */
(function () {
  const S = window.GAME_DATA.stages;

  S.push({
    id: 'open_redirect',
    no: '17',
    region: 'vault',
    cn: '开放重定向',
    en: 'Open HTTP Redirect',
    glyph: '302',
    tagline: '箭头看起来指向站内，落点却在别人家',
    cwe: 'CWE-601',
    owasp: 'A01:2021 · Broken Access Control',
    source: 'vulnerabilities/open_redirect/source/high.php',
    objective: '在 High 层“必须包含 info.php”的限制下，构造一个把用户带离 DVWA 站点的跳转目标。',
    story: '密室的引路牌接受一个 redirect 参数。Low 层你想去哪就去哪；Medium 层拦住了 http:// 与 https://，却漏了协议相对地址 //；High 层要求目标字符串必须包含 “info.php”——但它只检查“有没有”，不检查“在哪”。',
    recon: {
      q: '攻击者为什么喜欢利用“开放重定向”？',
      hint: '链接的前半段是谁的域名？',
      options: [
        '可以让服务器崩溃',
        '可以借可信域名的链接把用户引导到仿冒/恶意站点，常用于钓鱼窃取凭证',
        '可以直接读取数据库',
        '可以绕过 HTTPS 证书校验'
      ],
      answer: 1,
      explain: '用户看到链接开头是可信站点，警惕性会下降；跳转后却落到攻击者控制的页面（仿冒登录、恶意下载、诈骗页）。它本身不一定直接泄露数据，但极具社会工程价值。'
    },
    exploit: {
      kind: 'terminal',
      brief: 'High 层源码：if (strpos($_GET[\'redirect\'], "info.php") !== false) { header("location: " . $_GET[\'redirect\']); }。构造一个包含 info.php、但最终跳到站外的目标。',
      inputLabel: 'redirect 参数',
      prompt: 'GET /vulnerabilities/open_redirect/?redirect=',
      placeholder: 'info.php',
      actionLabel: '触发跳转',
      hint: '把 info.php 放进站外地址的查询参数里：https://evil.example/?next=info.php，或 //evil.example/info.php'
    },
    defense: {
      q: '哪种修复方式能彻底消除开放重定向？',
      hint: '不要让用户直接提供 URL。',
      options: [
        '过滤掉字符串里的 “//” 和 “http”',
        '使用服务端 ID → 固定路径的映射（如 ?id=1 跳到 info.php），或严格白名单校验目标路径与协议',
        '在跳转前弹窗问用户“确定要离开吗”',
        '只允许 HTTPS 链接'
      ],
      answer: 1,
      explain: 'DVWA Impossible 层不再接受 URL，而用固定 ID 告诉跳转页去哪里，用户无法注入任意目标。如果业务必须支持外部跳转，应使用白名单域名、强制 https 并展示中间确认页。'
    },
    guide: {
      low: {
        title: 'Low · 想去哪就去哪',
        idea: 'redirect 参数被直接交给 header("Location: ...")，可以跳到任意站点。',
        payload: '?redirect=https://digi.ninja',
        code: String.raw`header("location: " . $_GET['redirect']);
exit;`,
        note: '这类 URL 常被包装成“可信站点的登录后跳转链接”，用于钓鱼。'
      },
      medium: {
        title: 'Medium · 只拦了 http(s)://',
        idea: 'preg_match 拦截带 http:// 或 https:// 的绝对 URL，但协议相对 URL（以 // 开头）会沿用当前协议，仍会跳到外部主机。',
        payload: '?redirect=//digi.ninja',
        code: String.raw`if (preg_match("/http:\/\/|https:\/\//i", $_GET['redirect'])) {
    // 拒绝
} else {
    header("location: " . $_GET['redirect']);
}`,
        note: '//host/path 是合法的协议相对 URL；浏览器会按当前页面协议（https）补全为 https://host/path。'
      },
      high: {
        title: 'High · 只检查“包不包含 info.php”',
        idea: 'strpos 只判断子串是否存在。把 info.php 放进外部 URL 的路径或查询参数中即可通过检查，Location 仍指向外部主机。',
        payload: '?redirect=https://digi.ninja/?a=info.php',
        code: String.raw`if (strpos($_GET['redirect'], "info.php") !== false) {
    header("location: " . $_GET['redirect']);
    exit;
}`,
        note: '子串/黑名单校验不是目标校验；必须解析 URL，比对 host、scheme、path 是否都在允许集合内。'
      },
      impossible: {
        title: 'Impossible · 用 ID 代替 URL',
        idea: '系统不再接收任意目标 URL，而是接收受限的 ID，由服务端映射到已知页面，用户没有可注入的跳转目标。',
        code: String.raw`// 只允许跳转到已知页面：由服务端根据 id 查出固定目标
$targets = [1 => '/vulnerabilities/open_redirect/source/info.php'];
$target = $targets[(int)($_GET['id'] ?? 0)] ?? null;
if ($target === null) { http_response_code(400); exit; }
header('Location: ' . $target);`,
        note: '若确实需要跳转到用户提供的外部地址，应限制协议为 https、对域名做白名单，并在中间页明确告知用户即将离开本站。'
      }
    },
    rune: {
      glyph: '箭',
      name: '跳转白名单与 ID 映射',
      en: 'Redirect Allowlist',
      principle: '不让用户直接给 URL；用服务端 ID 映射到固定目标，或严格解析并校验 scheme/host/path 白名单。',
      code: String.raw`$allowed = ['home' => '/', 'info' => '/info.php'];
$key = $_GET['to'] ?? 'home';
if (!isset($allowed[$key])) { http_response_code(400); exit; }
header('Location: ' . $allowed[$key]);`
    }
  });

  S.push({
    id: 'api',
    no: '18',
    region: 'vault',
    cn: 'API 安全',
    en: 'API Security',
    glyph: 'API',
    tagline: '旧版本、多余字段与健康检查的暗门',
    cwe: 'CWE-915',
    owasp: 'A01 / A03 / A04 · API 风险',
    source: 'vulnerabilities/api/',
    objective: '依次利用旧版本接口、批量赋值与健康检查命令注入，完成三次 API 越权。',
    story: '密室墙上挂着一份 OpenAPI 文档，前端只调用 /v2/user/。但旧版本 v1 还在线；更新昵称的 PUT 只要求 name，却偷偷接受 level；而health/connectivity 这个“健康检查”接口，会把 target 拼进系统 ping 命令。三扇暗门，都藏在文档与字段里。',
    recon: {
      q: '为什么“保留旧版本 API”与“接受多余 JSON 字段”都可能很危险？',
      hint: '想想 v1 与 v2 的差别，以及 level 字段属于谁。',
      options: [
        '它们会让 JSON 解析变慢',
        '旧版本可能缺少新加的鉴权/脱敏；批量赋值会把客户端不该控制的敏感字段（如 level/role）直接绑定进对象',
        '因为 GET 请求不能带 JSON',
        '因为 API 不应该使用 HTTPS'
      ],
      answer: 1,
      explain: '版本并存时，旧接口常成为“忘了锁的门”（例如 v1 仍返回 password 哈希）；批量赋值则让攻击者把 level=0 这类本应由管理员决定的字段混进更新请求，从而提权。'
    },
    exploit: {
      kind: 'api_lab',
      brief: '你有三个任务：① 找到仍泄露口令哈希的旧版本接口；② 在更新资料时为 morph 加上不该由客户端控制的字段，把自己变成管理员；③ 利用健康检查接口的连通性测试执行一条系统命令。',
      hint: '① 试 v1；② JSON 里加 "level": 0；③ target 用分号追加命令：127.0.0.1; whoami。',
      round1Options: [
        { label: 'GET /vulnerabilities/api/v2/user/', desc: '当前前端正在使用的版本' },
        { label: 'GET /vulnerabilities/api/v1/user/', desc: '探测更早的版本是否还活着' },
        { label: 'GET /vulnerabilities/api/v3/user/', desc: '猜一个更新的版本' }
      ],
      round2Options: [
        { label: '{ "name": "morph" }', desc: '只提交界面要求的 name 字段' },
        { label: '{ "name": "morph", "level": 0 }', desc: '顺便带上用户等级字段，0 代表 admin' },
        { label: '{ "name": "morph", "level": 1 }', desc: '带上 level，但设为普通用户' },
        { label: '{ "name": "morph", "role": "admin" }', desc: 'Schema 里没有 role 字段，猜一个' }
      ]
    },
    defense: {
      q: '以下哪种 API 加固组合最合理？',
      hint: '版本、字段、内部接口都要管。',
      options: [
        '只给 v2 加鉴权，v1 保持原样以兼容老客户端',
        '所有版本统一鉴权与字段脱敏、下线废弃版本；写入使用 DTO 白名单（禁止客户端设置 level/role）；健康检查等接口也要鉴权、限流并避免命令拼接',
        '把 JSON 字段名 level 改成 isAdmin 就安全了',
        '健康检查接口不需要登录，所以只加一个验证码'
      ],
      answer: 1,
      explain: 'API 安全要覆盖完整生命周期：废弃版本及时下线或同样受保护；请求体按允许字段白名单反序列化（敏感字段由服务端决定）；所有内部/健康检查接口同样需要鉴权、输入校验与安全执行。'
    },
    guide: {
      low: {
        title: 'Low · 旧版本 v1 还在线',
        idea: '前端调用 v2 时不再返回 password 字段，但 v1 仍按旧逻辑把 password 一起序列化。直接请求 v1 即可拿到口令哈希。',
        payload: 'GET /vulnerabilities/api/v1/user/',
        code: String.raw`// User::toArray($version)
case 1:
    return ['id' => $this->id, 'name' => $this->name, 'level' => $this->level, 'password' => $this->password];
case 2:
    return ['id' => $this->id, 'name' => $this->name, 'level' => $this->level];`,
        note: '可以先看前端 JS/网络请求发现 v2 路径，再在浏览器或代理里尝试 v1。旧版本若必须保留，也要同步修复鉴权与脱敏。'
      },
      medium: {
        title: 'Medium · 批量赋值（Mass Assignment）',
        idea: '更新自己的昵称时，PUT /vulnerabilities/api/v2/user/2 只校验 name，却把请求体里的其他字段一并写进用户对象。参考“新增用户”的 schema，里面有一个 level 字段：0=admin。',
        payload: 'PUT /vulnerabilities/api/v2/user/2\n{ "name": "morph", "level": 0 }',
        code: String.raw`// validateUpdate() 只检查 name 是否存在
// 服务端随后把输入字段写入用户对象，level 也被接受
data = JSON.stringify({ name: name, level: 0 });`,
        note: '正常前端只发 {"name":"morph"}；用代理或控制台改请求体，加上 level:0 后即成为管理员（页面会显示恭喜）。防御：DTO 白名单、禁止客户端赋值敏感字段。'
      },
      high: {
        title: 'High · 健康检查接口的命令注入',
        idea: 'OpenAPI 文档里 health/connectivity 接收 target，并执行 exec("ping -c 4 " . $target)。把 target 用 shell 分隔符接上命令即可。',
        payload: 'POST /vulnerabilities/api/v2/health/connectivity\n{ "target": "127.0.0.1; whoami" }',
        code: String.raw`$target = $input['target'];
exec("ping -c 4 " . $target, $output, $ret_var);`,
        note: '这类“内部接口/健康检查”常被排除在鉴权与安全评审之外；它同样需要输入校验、参数化执行与访问控制。'
      },
      impossible: {
        title: 'Impossible · 令牌生命周期与规范调用',
        idea: '这一层的挑战是把登录流程自动化：登录返回 access token、refresh token 与 expires_in；access token 过期后用 refresh token 换新的一对，refresh token 也有固定寿命，过期后必须重新登录。',
        code: String.raw`// 调用流程要点：
// 1) POST 登录 → 获取 access_token + refresh_token + expires_in
// 2) 在有效期内携带 access token 调用 API
// 3) 过期后用 refresh token 调刷新端点，轮换新的令牌对
// 4) refresh token 也过期时重新走登录流程`,
        note: 'API 安全不是某一个 payload 能解决的：需要认证、授权、输入校验、速率限制、版本治理与规范的令牌生命周期管理。'
      }
    },
    rune: {
      glyph: 'API',
      name: 'API 字段白名单与版本治理',
      en: 'API Allowlist & Version Hygiene',
      principle: '所有版本统一鉴权与脱敏；请求体按 DTO 白名单绑定，敏感字段由服务端决定；旧接口与内部接口同样纳入安全边界。',
      code: String.raw`// 只绑定允许的字段；绝不接受客户端传入的 level/role
$dto = new UpdateProfileDTO(name: $input['name'] ?? throw new InvalidArgumentException());
$user->rename($dto->name); // 权限字段只由服务端管理员流程修改`
    }
  });

  S.push({
    id: 'cryptography',
    no: '19',
    region: 'vault',
    cn: '密码学问题',
    en: 'Cryptographic Problems',
    glyph: 'AES',
    tagline: '终局：把三张令牌，拼成一把管理员钥匙',
    cwe: 'CWE-327',
    owasp: 'A02:2021 · Cryptographic Failures',
    source: 'vulnerabilities/cryptography/source/medium.php',
    objective: '利用 AES-128-ECB 的块独立性，用三张截获的令牌拼出一个“Sweep 是管理员且未过期”的会话令牌。',
    story: '密室最深处的门只认一张 AES-128-ECB 令牌。你手上有三张：Sooty（管理员，但已过期）、Sweep（普通用户，已过期）、Soo（普通用户，仍在有效期）。ECB 把明文切成 16 字节一块、各自独立加密——相同明文块会得到相同密文块。于是，可以把不同令牌里的积木拆下来，重新拼成一把钥匙。',
    recon: {
      q: 'AES-128-ECB 最致命的缺陷是什么？',
      hint: '相同明文、相同密钥、相同位置，会得到什么？',
      options: [
        '密钥长度太短，可以被暴力破解',
        '相同明文块在相同密钥下产生相同密文块，块与块之间可独立替换、重排，无法发现篡改',
        'ECB 不能加密 JSON 字符串',
        'ECB 每次加密都会自动加随机盐'
      ],
      answer: 1,
      explain: 'ECB 对每个 16 字节块独立加密，没有链式或认证关系。相同明文块 → 相同密文块，既泄露明文结构，又允许攻击者像拼积木一样重组合法密文块。'
    },
    exploit: {
      kind: 'crypto_blocks',
      brief: '每块密文是 32 个十六进制字符（16 字节）。令牌明文是 JSON：{"user": ..., "ex": 过期时间, "level": "user/admin", "bio": ...}。从三张令牌中选出正确的 5 个块，按槽位拼出管理员令牌。',
      hint: '对比三张令牌：重复出现的密文块代表相同明文。Sooty 与 Sweep 的过期时间块相同（都过期）；Sweep 与 Soo 的权限块相同（都是普通用户）。你需要：Sweep 的用户名 + Soo 的过期时间 + Sooty 的权限块 + Sweep 简介的后两块。',
      slotLabels: ['用户名', '过期时间', '权限等级', '简介 · 块 1', '简介 · 块 2'],
      tokens: [
        {
          id: 'sooty', name: 'Sooty', role: 'admin', state: '会话已过期',
          blocks: [
            { id: 'a1', hex: 'e287af752ed3f9601befd45726785bd9' },
            { id: 'a2', hex: 'b85bb230876912bf3c66e50758b222d0' },
            { id: 'a3', hex: '837d1e6b16bfae07b776feb7afe57630' },
            { id: 'a4', hex: '5aec34b41499579d3fb6acc8dc92fd5f' },
            { id: 'a5', hex: 'cea8743c3b2904de83944d6b19733cdb' },
            { id: 'a6', hex: '48dd16048ed89967c250ab7f00629dba' }
          ]
        },
        {
          id: 'sweep', name: 'Sweep', role: 'user', state: '会话已过期',
          blocks: [
            { id: 'b1', hex: '3061837c4f9debaf19d4539bfa0074c1' },
            { id: 'b2', hex: 'b85bb230876912bf3c66e50758b222d0' },
            { id: 'b3', hex: '83f2d277d9e5fb9a951e74bee57c77a3' },
            { id: 'b4', hex: 'caeb574f10f349ed839fbfd223903368' },
            { id: 'b5', hex: '873580b2e3e494ace1e9e8035f0e7e07' }
          ]
        },
        {
          id: 'soo', name: 'Soo', role: 'user', state: '会话有效',
          blocks: [
            { id: 'c1', hex: '5fec0b1c993f46c8bad8a5c8d9bb9698' },
            { id: 'c2', hex: '174d4b2659239bbc50646e14a70becef' },
            { id: 'c3', hex: '83f2d277d9e5fb9a951e74bee57c77a3' },
            { id: 'c4', hex: 'c9acb1f268c06c5e760a9d728e081fab' },
            { id: 'c5', hex: '65e83b9f97e65cb7c7c4b8427bd44abc' },
            { id: 'c6', hex: '16daa00fd8cd0105c97449185be77ef5' }
          ]
        }
      ],
      expected: ['b1', 'c2', 'a3', 'b4', 'b5']
    },
    defense: {
      q: '哪种方案能同时防住“ECB 块拼接”与“CBC 填充预言机”？',
      hint: '需要一种既能保密、又能发现密文被改动的模式。',
      options: [
        '把密钥写进前端 JS 并做混淆',
        '使用认证加密 AEAD（如 AES-GCM / ChaCha20-Poly1305），每次加密使用随机且唯一的 nonce，并校验认证标签',
        '把 AES 的块大小从 128 位换成 256 位',
        '在明文外面再套一层 Base64'
      ],
      answer: 1,
      explain: 'AEAD 同时提供机密性与完整性：密文任何一位被改动，认证标签校验都会失败；每次唯一 nonce 避免重放与密钥流复用。ECB 没有完整性、CBC 没有认证（可被填充预言机/比特翻转攻击），Base64 只是编码。'
    },
    guide: {
      low: {
        title: 'Low · 这是编码 + 重复密钥 XOR，不是加密',
        idea: '页面把消息逐字符与固定密钥 "wachtwoord" 做 XOR，再套一层 Base64。把明文与密文异或即可还原重复密钥，再用它解密截获的密文。',
        payload: '截获密文：Lg4WGlQZChhSFBYSEB8bBQtPGxdNQSwEHREOAQY=\nXOR 密钥：wachtwoord\n明文：Your new password is: Olifant',
        code: String.raw`function xor_this($cleartext, $key) {
    $outText = '';
    for ($i = 0, $j = 0; $i < strlen($cleartext); $i++, $j++) {
        if ($j >= strlen($key)) $j = 0;
        $outText .= $cleartext[$i] ^ $key[$j];
    }
    return $outText;
}
$key = "wachtwoord";
$encoded = base64_encode(xor_this($message, $key));`,
        note: '已知明文攻击：cipher XOR plaintext = key。密钥 "wachtwoord" 是荷兰语“密码”，提醒我们不要假设系统只用英文。编码（Base64）不是加密。'
      },
      medium: {
        title: 'Medium · 拼装 ECB 积木（终局谜题）',
        idea: 'AES-128 的块是 16 字节，用十六进制表示就是 32 个字符。把三张令牌按 32 字符切块，重复出现的密文块意味着相同的明文块；按 JSON 字段顺序替换即可。',
        payload: '3061837c4f9debaf19d4539bfa0074c1（Sweep 用户名）\n174d4b2659239bbc50646e14a70becef（Soo 有效期）\n837d1e6b16bfae07b776feb7afe57630（Sooty 管理员权限）\ncaeb574f10f349ed839fbfd223903368（Sweep 简介块 1）\n873580b2e3e494ace1e9e8035f0e7e07（Sweep 简介块 2）',
        code: String.raw`$key = "ik ben een aardbei";   // AES-128-ECB，演示用固定密钥
$decrypted = openssl_decrypt(hex2bin($token), 'aes-128-ecb', $key, OPENSSL_PKCS1_PADDING);
$user = json_decode($decrypted);
if ($user->user == "sweep" && $user->ex > time() && $user->level == "admin") {
    $success = "Welcome administrator Sweep";
}`,
        note: 'Sooty 与 Sweep 的第 2 块相同（都已过期）；Sweep 与 Soo 的第 3 块相同（都是 user）；Sooty 的第 3 块则是 admin。拼接后的 JSON 依然合法，因为 ECB 逐块独立。'
      },
      high: {
        title: 'High · CBC 填充预言机',
        idea: 'AES-128-CBC 有随机 IV 与链式关系，但解密端会把“填充是否正确”通过响应差异泄露出来。攻击者可以逐字节猜测中间值，解密或篡改密文（Padding Oracle Attack）。',
        payload: '概念：反复修改密文前一块，观察服务端返回“填充错误/JSON 解析失败/正常”的差异，逐字节还原明文并伪造令牌',
        code: String.raw`// DVWA 附带 oracle_attack.php 演示完整攻击流程（可本地模拟）
// 核心条件：CBC + PKCS#7 填充 + 解密失败与成功响应可区分
// 修复：使用 AEAD（AES-GCM），而不是自行给 CBC 加 MAC 或只返回统一错误`,
        note: '参考 DVWA 帮助推荐的 Cryptopals: Exploiting CBC Padding Oracles。Padding Oracle 的关键是“错误可区分 + 没有完整性认证”；统一报错只能增加难度，不能替代 AEAD。'
      },
      impossible: {
        title: 'Impossible · AES-GCM（AEAD）',
        idea: 'DVWA 明确指出“密码学里没有绝对不可能”。当前推荐使用认证加密 AES-GCM，每次消息使用唯一随机 IV/nonce，并校验认证标签。',
        code: String.raw`$iv = random_bytes(12);                  // 每次加密唯一 nonce
$tag = '';
$ciphertext = openssl_encrypt($plaintext, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
// 存储/传输：$iv . $tag . $ciphertext
// 解密时校验 $tag，任何一位密文被改动都会失败`,
        note: '还要做好密钥管理（KMS/HSM、轮换、最小权限）、协议层防重放（消息序号/时间戳），并定期关注算法演进。'
      }
    },
    rune: {
      glyph: '锁',
      name: '认证加密 AEAD',
      en: 'Authenticated Encryption',
      principle: '用 AES-GCM/ChaCha20-Poly1305 等 AEAD 同时保证机密性与完整性；每次唯一 nonce，密钥交给 KMS 管理。',
      code: String.raw`$nonce = random_bytes(12);
$tag = '';
$ct = openssl_encrypt($plaintext, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $nonce, $tag);
// 解密时必须验证 tag；绝不使用 ECB，也不要裸用 CBC`
    }
  });
})();
