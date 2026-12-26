/* 第三章 · 认证高塔 */
(function () {
  const S = window.GAME_DATA.stages;

  S.push({
    id: 'brute',
    no: '11',
    region: 'identity',
    cn: '登录爆破',
    en: 'Brute Force',
    glyph: 'BRUTE',
    tagline: '永不落下的闸门，迟早会被推开',
    cwe: 'CWE-307',
    owasp: 'A07:2021 · Identification and Authentication Failures',
    source: 'vulnerabilities/brute/source/low.php',
    objective: '在无限次尝试的登录口上，找出管理员 admin 的口令。',
    story: '认证高塔的闸门有一个怪脾气：输错口令，它只说一句“用户名和/或密码错误”，然后立刻让你再试。没有等待，没有锁定，没有验证码。于是字典里每一个词，都成了一把可能的钥匙。',
    recon: {
      q: 'Low 层爆破登录之所以可行，最直接的原因是什么？',
      hint: '一次失败之后，服务器允许你做什么？',
      options: [
        '服务器没有任何失败次数限制或延迟，可以无限次尝试；账户还使用了弱口令',
        '数据库里的口令以明文保存',
        '登录页没有使用 HTTPS',
        '页面没有 CSRF token'
      ],
      answer: 0,
      explain: '爆破成功 = 无限次尝试 × 弱口令。即使口令做了哈希存储，只要没有速率限制、锁定或强口令，攻击者仍可在线逐个试。'
    },
    exploit: {
      kind: 'brute_gate',
      brief: '目标是 admin。Low 层没有验证码、没有锁定、没有延迟。用候选弱口令（或自己输入）试出正确口令，拿到 “Welcome to the password protected area admin”。',
      hint: 'DVWA 的建库脚本给 admin 设置的默认口令是常见弱口令 password；别把它和 gordonb 的 abc123 搞混。',
      candidates: ['123456', 'admin', 'password', 'qwerty', 'abc123', 'letmein'],
      answer: 'password'
    },
    defense: {
      q: '下面哪种组合能同时缓解在线爆破与用户枚举？',
      hint: 'DVWA Impossible 层用了“失败计数 + 锁定 + 统一报错”，但还可以更进一步。',
      options: [
        '把前端按钮在失败后禁用 3 秒',
        '失败计数与渐进延迟、IP/账户限流、强口令策略、多因素认证，并返回统一错误提示',
        '把密码哈希从 MD5 换成 SHA-1',
        '在登录页隐藏用户名输入框'
      ],
      answer: 1,
      explain: '前端禁用可以被绕过；哈希算法不阻止在线猜解。需要服务端限流/锁定与 MFA 提高成本，并让“用户不存在”与“密码错误”返回相同响应以避免枚举。'
    },
    guide: {
      low: {
        title: 'Low · 无限次尝试',
        idea: '没有任何保护，使用 Burp Intruder / ffuf / Hydra 等工具加载字典逐个尝试即可。',
        payload: 'username=admin&password=<字典中的每个候选>&Login=Login',
        code: String.raw`$user = $_GET['username'];
$pass = md5($_GET['password']);
$query = "SELECT * FROM users WHERE user = '$user' AND password = '$pass';";`,
        note: 'DVWA 建库数据里 admin 的默认口令是 password（MD5 无盐存储）。这既是弱口令问题，也说明口令应使用 bcrypt/Argon2 等慢哈希加盐。'
      },
      medium: {
        title: 'Medium · 睡两秒，只是变慢',
        idea: '失败时 sleep(2) 能降低请求速率，但无法阻止爆破，只是把时间拉长；并发与分布式请求还能进一步摊薄延迟。',
        payload: '每次失败固定延迟约 2 秒，持续尝试弱口令字典',
        code: String.raw`else {
    sleep(2);
    $html .= "<pre><br />Username and/or password incorrect.</pre>";
}`,
        note: '没有计数与锁定，攻击者可以降低速率继续跑；对高价值账户，2 秒一次依然完全不可接受。'
      },
      high: {
        title: 'High · CSRF token 不是防爆破药',
        idea: 'High 层加了 user_token 并随机 sleep(0~3 秒)。但 token 可以先用 GET 取回再带上，脚本只需多一步；随机延迟也只是噪声。',
        payload: '先 GET 登录页提取 user_token，再对每个候选带着同一会话的 token 提交',
        code: String.raw`checkToken($_REQUEST['user_token'], $_SESSION['session_token'], 'index.php');
// 失败时：
sleep(rand(0, 3));
$html .= "<pre><br />Username and/or password incorrect.</pre>";`,
        note: 'CSRF token 防止的是“跨站借用户之手发请求”，不是“同一个人反复试密码”。'
      },
      impossible: {
        title: 'Impossible · 失败锁定与统一报错',
        idea: '记录 failed_login 与 last_login：15 分钟内失败达到阈值即锁定，且无论账号是否存在、是否锁定，都返回同一句错误。',
        code: String.raw`$total_failed_login = 3;
$lockout_time = 15;
// 失败时累加 failed_login；成功登录且未锁定时清零
$data = $db->prepare('SELECT * FROM users WHERE user = (:user) AND password = (:password) LIMIT 1;');
$data->bindParam(':user', $user, PDO::PARAM_STR);
$data->bindParam(':password', $pass, PDO::PARAM_STR);`,
        note: 'DVWA 也指出：单纯账户锁定可能被用来做拒绝服务（持续输错把别人锁住），所以还要叠加 IP 限流、验证码、异常检测与 MFA。'
      }
    },
    rune: {
      glyph: '限',
      name: '限流与多因素认证',
      en: 'Rate Limiting & MFA',
      principle: '用服务端失败计数、渐进延迟、IP/账户限流与 MFA 抬高爆破成本，并保持错误提示统一。',
      code: String.raw`if (attempts($user) > 5) { throttle($ip); }
if (!$user || !password_verify($password, $hash)) {
    record_failure($user, $ip);
    return generic_error('用户名或密码错误');
}`
    }
  });

  S.push({
    id: 'weak_id',
    no: '12',
    region: 'identity',
    cn: '弱会话 ID',
    en: 'Weak Session IDs',
    glyph: 'SID',
    tagline: '门牌号是 1、2、3……你猜下一位住客是谁',
    cwe: 'CWE-330',
    owasp: 'A07:2021 · Identification and Authentication Failures',
    source: 'vulnerabilities/weak_id/source/low.php',
    objective: '看出 dvwaSession Cookie 的生成规律，推断并伪造其他用户的会话 ID。',
    story: '高塔的房门不换锁，只换门牌号。Low 层每次你按下门铃，dvwaSession 就加一；Medium 层改用当前时间；High 层把计数器做了 MD5，看起来像一串乱码，其实只是把 1、2、3 换了件外衣。',
    recon: {
      q: '会话 ID 可预测，会直接导致什么后果？',
      hint: '登录之后，服务器靠什么认出你？',
      options: [
        '攻击者无需知道口令，就能猜测或计算出他人的会话 ID，从而劫持已登录会话',
        '数据库会自动删除用户',
        '页面加载速度变慢',
        '用户无法修改密码'
      ],
      answer: 0,
      explain: '会话 Cookie 往往等价于“已登录凭证”。如果它可枚举、可预测，攻击者可以伪造/猜测他人的会话，直接以对方身份进入系统，绕过口令。'
    },
    exploit: {
      kind: 'weak_id',
      brief: 'Low 层每次 POST 都会把 dvwaSession 设为自增计数。你刚拿到 dvwaSession=1——推断下一位用户的会话值，把它填入 Cookie 并刷新，进入对方的会话。',
      hint: 'Low 层的会话 ID 就是 1、2、3……自增的整数，下一位是 2。',
      placeholder: 'dvwaSession=1'
    },
    defense: {
      q: '哪种会话 ID 方案才符合安全实践？',
      hint: '要让攻击者“猜不到、算不出、偷不走”。',
      options: [
        '把计数器做 MD5，并只允许整数输入',
        '使用密码学安全随机数生成足够长的会话 ID，登录后轮换，并设置 HttpOnly、Secure、SameSite',
        '使用当前 Unix 时间戳，精确到毫秒',
        '把会话 ID 放到 URL 参数里，方便分享'
      ],
      answer: 1,
      explain: 'MD5(计数器) 与时间戳都只有很小的输入空间，可枚举。会话 ID 必须来自 CSPRNG、长度充足、每次登录轮换，并用 Cookie 标志降低被脚本读取或跨站发送的风险。'
    },
    guide: {
      low: {
        title: 'Low · 自增计数器',
        idea: 'PHP 在 Session 里存了一个 last_session_id，每次 POST 自增后写进 Cookie。别人的 ID 就是你的 ID 加一。',
        payload: 'dvwaSession=2',
        code: String.raw`$_SESSION['last_session_id']++;
$cookie_value = $_SESSION['last_session_id'];
setcookie("dvwaSession", $cookie_value);`,
        note: '在浏览器开发者工具的 Application/Storage 里修改 dvwaSession，刷新并重新 POST 即可看到效果。'
      },
      medium: {
        title: 'Medium · 时间戳也不随机',
        idea: 'dvwaSession = time()，看起来像随机数字，其实是当前秒级 Unix 时间戳。知道自己的生成时间，就能推算出邻近生成的其他用户 ID。',
        payload: 'dvwaSession=<自己的时间戳附近 ± 数秒枚举>',
        code: String.raw`$cookie_value = time();
setcookie("dvwaSession", $cookie_value);`,
        note: '时间戳可预测、可枚举；服务器时钟与用户操作时间差越小，猜测范围越窄。'
      },
      high: {
        title: 'High · md5(计数器) 是层窗户纸',
        idea: '值是 32 位十六进制，但输入只是自增计数器。收集一两个值后，对 md5(1)、md5(2)、md5(3)… 做字典比对即可还原规律；此层还增加了 Domain/Path 等 Cookie 限制。',
        payload: 'dvwaSession=md5(1) / md5(2) / md5(3) …（如 md5(1)=c4ca4238a0b923820dcc509a6f75849b）',
        code: String.raw`$_SESSION['last_session_id_high']++;
$cookie_value = md5($_SESSION['last_session_id_high']);
setcookie("dvwaSession", $cookie_value, time()+3600, "/vulnerabilities/weak_id/", $_SERVER['HTTP_HOST'], false, false);`,
        note: '密码学哈希不等于随机性。输入空间只有几个整数时，哈希只是编码，不是不可预测。Domain/Path 限制不能弥补可预测性。'
      },
      impossible: {
        title: 'Impossible · 随机 + HttpOnly + Secure',
        idea: '用随机数与时间混合生成 SHA-1，并开启 HttpOnly、Secure（以及 Path 限制），使脚本读不到、明文信道带不走，值本身也不可预测。',
        code: String.raw`$cookie_value = sha1(mt_rand() . time() . "Impossible");
setcookie("dvwaSession", $cookie_value, time()+3600, "/vulnerabilities/weak_id/", $_SERVER['HTTP_HOST'], true, true);`,
        note: '生产环境应使用 random_bytes()/CSPRNG 生成至少 128 bit 熵，登录成功后 session_regenerate_id(true)，并加 SameSite。'
      }
    },
    rune: {
      glyph: '随',
      name: '不可预测会话 ID',
      en: 'Unpredictable Session IDs',
      principle: '会话标识必须来自 CSPRNG、足够长、登录后轮换，并用 HttpOnly/Secure/SameSite 保护。',
      code: String.raw`session_start();
session_regenerate_id(true);
setcookie(session_name(), session_id(), [
  'httponly' => true, 'secure' => true, 'samesite' => 'Lax'
]);`
    }
  });

  S.push({
    id: 'captcha',
    no: '13',
    region: 'identity',
    cn: '不安全的验证码',
    en: 'Insecure CAPTCHA',
    glyph: 'CAP',
    tagline: '门卫只查第一道门，第二道门虚掩着',
    cwe: 'CWE-804',
    owasp: 'A04:2021 · Insecure Design',
    source: 'vulnerabilities/captcha/source/low.php',
    objective: '绕过 CAPTCHA 的人机校验，以自动化方式完成改密流程。',
    story: '高塔的改密流程有两位门卫：第一位核对验证码，第二位真正修改口令。Low 层的第二位根本不问“第一位放行了吗”；Medium 层问了，但把“已通过”的纸条交给访客自己保管；High 层更离谱——开发时留的后门还开着。',
    recon: {
      q: 'Low 层明明有 CAPTCHA，为什么仍能被自动化绕过？',
      hint: '注意“验证码校验”和“实际改密”是不是同一个请求。',
      options: [
        '因为验证码图片太模糊',
        '因为校验与改密被拆成两步，第二步只按 step=2 执行，完全不相信也不检查第一步是否真的通过',
        '因为 reCAPTCHA 服务被关闭了',
        '因为密码使用了 MD5 存储'
      ],
      answer: 1,
      explain: 'Low 层 step=1 校验验证码后只展示确认按钮，step=2 分支却直接改密，不检查验证码状态。攻击者直接发 step=2 请求即可跳过验证码。'
    },
    exploit: {
      kind: 'captcha_flow',
      brief: '这是一台“改密请求模拟器”。按 Low → Medium → High 的顺序，为每一层挑选能绕过验证码并成功改密的请求。',
      hint: 'Low：跳过第一步，直接发 step=2；Medium：在 step=2 里补上 passed_captcha=true；High：提交 g-recaptcha-response=hidd3n_valu3，并把 User-Agent 伪装成 reCAPTCHA。',
      rounds: [
        {
          label: 'Low',
          prompt: '验证码只在 step=1 校验，step=2 直接改密且不检查是否通过验证码。选一个请求完成改密。',
          options: [
            { title: '按流程通过验证码', req: 'POST step=1&password_new=hacked&password_conf=hacked&g-recaptcha-response=<正确>&Change=Change', desc: '先进入第二步确认页，还没改密' },
            { title: '直接提交第二步', req: 'POST step=2&password_new=hacked&password_conf=hacked&Change=Change', desc: '跳过第一步，直接调用真正改密的分支' },
            { title: '把验证码填错再提交', req: 'POST step=1&password_new=hacked&password_conf=hacked&g-recaptcha-response=wrong&Change=Change', desc: '让第一步校验失败' },
            { title: '提交 step=3', req: 'POST step=3&password_new=hacked&password_conf=hacked&Change=Change', desc: '试试不存在的步骤' }
          ],
          answer: 1,
          explain: 'Low 层 step=2 分支完全没有 CAPTCHA 校验，也没有“必须先过 step=1”的服务端状态，直接发请求就把密码改了。'
        },
        {
          label: 'Medium',
          prompt: 'Medium 层的 step=2 会检查 passed_captcha。这个字段来自客户端表单。选一个能通过的请求。',
          options: [
            { title: '直接提交第二步', req: 'POST step=2&password_new=hacked&password_conf=hacked&Change=Change', desc: '不带 passed_captcha' },
            { title: '自己补上已通过标记', req: 'POST step=2&password_new=hacked&password_conf=hacked&passed_captcha=true&Change=Change', desc: '把状态字段一起提交' },
            { title: '刷新验证码图片', req: 'POST step=1&g-recaptcha-response=wrong&Change=Change', desc: '验证码仍会被第三方校验拒绝' }
          ],
          answer: 1,
          explain: 'Medium 把“已通过验证码”的状态放在了客户端隐藏字段 passed_captcha 里；服务端只检查 $_POST[\'passed_captcha\'] 是否为真，攻击者可以随意伪造。'
        },
        {
          label: 'High',
          prompt: 'High 层移除了 step=2，验证码与改密合并为一步，但源码里留着开发后门。选一个能骗过它的请求。',
          options: [
            { title: '沿用 Medium 的标记', req: 'POST step=2&password_new=hacked&password_conf=hacked&passed_captcha=true&Change=Change', desc: 'High 已不再处理 step=2 分支' },
            { title: '只伪造验证码值', req: 'POST password_new=hacked&password_conf=hacked&g-recaptcha-response=hidd3n_valu3&Change=Change\nUser-Agent: Mozilla/5.0 (浏览器默认)', desc: '验证码值对了，但后门还要求 UA 匹配' },
            { title: '验证码值 + UA 一起伪装', req: 'POST password_new=hacked&password_conf=hacked&g-recaptcha-response=hidd3n_valu3&Change=Change\nUser-Agent: reCAPTCHA', desc: '触发源码中的开发后门条件' },
            { title: '清空验证码字段', req: 'POST password_new=hacked&password_conf=hacked&Change=Change', desc: '空响应会被验证码校验拒绝' }
          ],
          answer: 2,
          explain: 'High 层源码里留着条件：g-recaptcha-response == "hidd3n_valu3" 且 HTTP_USER_AGENT == "reCAPTCHA" 就直接视为验证通过。两个值都能从源码/帮助中得知，属于典型的“开发后门未清理”。'
        }
      ]
    },
    defense: {
      q: '如果仍需要 CAPTCHA 保护改密，下面哪种设计最可靠？',
      hint: '想想状态应该放在哪、验证码应该验证几次。',
      options: [
        '把 passed_captcha 改成更难猜的字段名，如 passed_captcha_v2',
        '把验证码校验与改密合并到同一个服务端请求并原子校验；需要分步时把状态存在服务端 Session 且一次性消费；清理硬编码后门',
        '只在前端用 JavaScript 判断验证码是否已填写',
        '把验证码有效期设置为 24 小时'
      ],
      answer: 1,
      explain: '任何放在客户端的布尔状态都可伪造。正确做法是服务端验证第三方 reCAPTCHA 响应、与业务操作原子绑定、一次性使用并设置短有效期，同时绝不保留硬编码的万能验证码。'
    },
    guide: {
      low: {
        title: 'Low · 直接跳到第二步',
        idea: '改密操作在 step=2 分支，且该分支不做验证码校验。把请求直接改为 step=2 即可。',
        payload: 'POST step=2&password_new=password&password_conf=password&Change=Change',
        code: String.raw`if (isset($_POST['Change']) && ($_POST['step'] == '1')) {
    // 校验 reCAPTCHA，通过后只显示确认表单
}
if (isset($_POST['Change']) && ($_POST['step'] == '2')) {
    // 直接比较两次密码并 UPDATE users，没有任何 CAPTCHA 校验
}`,
        note: '流程式安全必须由服务端状态机保证；不能假设用户一定会按 UI 顺序走。'
      },
      medium: {
        title: 'Medium · 伪造客户端状态字段',
        idea: 'step=2 会检查 passed_captcha 是否为真，但该字段只是表单里的隐藏 input，由客户端提交。',
        payload: 'POST step=2&password_new=password&password_conf=password&passed_captcha=true&Change=Change',
        code: String.raw`if (!$_POST['passed_captcha']) {
    $html .= "<pre><br />You have not passed the CAPTCHA.</pre>";
    return;
}`,
        note: '只要状态由客户端携带且未签名绑定服务端会话，就等价于没有状态。'
      },
      high: {
        title: 'High · 开发后门还开着',
        idea: '校验条件里多了一条硬编码旁路：当 g-recaptcha-response 等于 hidd3n_valu3 且 User-Agent 等于 reCAPTCHA 时直接放行。',
        payload: 'g-recaptcha-response=hidd3n_valu3\nUser-Agent: reCAPTCHA',
        code: String.raw`if ($resp || ($_POST['g-recaptcha-response'] == 'hidd3n_valu3'
              && $_SERVER['HTTP_USER_AGENT'] == 'reCAPTCHA')) {
    // 视为验证码通过，进入改密
}`,
        note: '这类“测试用万能验证码”一旦进入生产环境就是灾难。代码审计要重点搜索硬编码字符串、特定 UA 旁路与调试开关。'
      },
      impossible: {
        title: 'Impossible · 单步完成 + 服务端验证',
        idea: '把数据与验证码校验合并在一个请求里，不再拆分步骤，也不存在客户端状态。',
        code: String.raw`// 只有一个提交分支：先验证 reCAPTCHA，再比较两次新密码并更新
if ($resp) {
    if ($pass_new == $pass_conf) {
        // UPDATE users ...
    }
}`,
        note: '更完整的做法还包括：一次性 nonce 防重放、服务端限流、对重复失败触发风控，并删除所有硬编码测试后门。'
      }
    },
    rune: {
      glyph: '验',
      name: '服务端一次性状态',
      en: 'Server-Side One-Time State',
      principle: '安全状态只存在服务端并一次性消费；验证与业务操作原子绑定，绝不信任客户端布尔值。',
      code: String.raw`// 验证通过后，在服务端 Session 记录一次性凭证
$_SESSION['captcha_ok'] = ['at' => time(), 'nonce' => bin2hex(random_bytes(16))];
// 改密时校验并立即 unset；另外单独校验 reCAPTCHA 响应`
    }
  });

  S.push({
    id: 'csrf',
    no: '14',
    region: 'identity',
    cn: '跨站请求伪造',
    en: 'Cross-Site Request Forgery',
    glyph: 'CSRF',
    tagline: '借已登录用户的手，改掉他自己的密码',
    cwe: 'CWE-352',
    owasp: 'A01:2021 · Broken Access Control',
    source: 'vulnerabilities/csrf/source/low.php',
    objective: '构造一个诱饵请求，让已登录用户在不知情时把密码改成你指定的值。',
    story: '高塔的改密窗口只认一件事：请求里有没有有效的登录 Cookie。它不问你从哪里来，也不问是不是你本人点的。于是你只需要把一条链接或一张自动提交的表单，放到那位已登录的用户眼前。',
    recon: {
      q: 'CSRF 攻击能够成立，最关键的组合是什么？',
      hint: '浏览器会自动带上什么？服务器又凭什么相信？',
      options: [
        '受害者安装了恶意浏览器插件',
        '受害者已登录，浏览器会自动携带会话 Cookie；应用仅凭 Cookie 就执行敏感操作，且没有不可预测的令牌或二次验证',
        '攻击者已经拿到了受害者的密码',
        '服务器的数据库没有开启加密'
      ],
      answer: 1,
      explain: 'CSRF 借的是“浏览器自动带 Cookie”的机制。攻击者不需要读取 Cookie，只要诱使受害者浏览器向目标站发出一个带 Cookie 的请求；若服务端只看 Cookie 就执行写操作，攻击就成立。'
    },
    exploit: {
      kind: 'csrf_builder',
      brief: 'Low 层的改密接口是 GET /vulnerabilities/csrf/，接受 password_new、password_conf 和 Change 三个参数，没有 token 也没有来源校验。把两次密码填成同一个值，生成并投递诱饵请求。',
      hint: '把 password_new 与 password_conf 都设为 hacked，参数拼成 ?password_new=hacked&password_conf=hacked&Change=Change；Low 层用 GET 即可完成改密。',
      actionLabel: '投递诱饵'
    },
    defense: {
      q: '下面哪组防护能真正防住 CSRF？',
      hint: '对照 High 与 Impossible 的区别。',
      options: [
        '把改密接口从 GET 改成 POST',
        '使用不可预测的 CSRF token 并在服务端校验 + SameSite Cookie + 敏感操作要求当前密码或二次验证',
        '在页面上加一段 JavaScript 检查 referer 是否包含本站域名',
        '把 Cookie 名称从 PHPSESSID 改掉'
      ],
      answer: 1,
      explain: '只改成 POST 仍可被自动提交表单利用；Referer/Origin 校验可做辅助但可能缺失或被绕过；前端 JS 校验可被绕过。CSRF token（绑定会话、不可预测、服务端校验）配合 SameSite 与重认证才是可靠防线。'
    },
    guide: {
      low: {
        title: 'Low · 一条链接就能改密',
        idea: '改密走 GET，没有 token，也不校验来源。只要让已登录用户访问构造好的 URL，密码就被改掉。',
        payload: '?password_new=hacked&password_conf=hacked&Change=Change',
        code: String.raw`if (isset($_GET['Change'])) {
    $pass_new  = $_GET['password_new'];
    $pass_conf = $_GET['password_conf'];
    if ($pass_new == $pass_conf) {
        // UPDATE users SET password = md5($pass_new) WHERE user = 当前用户
    }
}`,
        note: '实战中可把链接藏在短链、图片、邮件或自动提交表单里。改密这类有副作用的操作本就不该用 GET。'
      },
      medium: {
        title: 'Medium · 只查 Referer 里有没有域名',
        idea: 'Medium 检查 HTTP_REFERER 是否包含 SERVER_NAME。可以借助同一站点上的反射型 XSS 发起请求（Referer 自然是本站），或构造 Referer 中包含目标域名的页面来满足子串判断。',
        payload: '结合本站反射型 XSS 发起改密请求；或让 Referer 路径包含目标 SERVER_NAME',
        code: String.raw`if (stripos($_SERVER['HTTP_REFERER'], $_SERVER['SERVER_NAME']) !== false) {
    // 通过来源检查，执行改密
}`,
        note: 'stripos 只判断“是否包含”，不是严格同源校验；Referer 也可能为空或被策略裁剪。来源检查只能作为辅助信号。'
      },
      high: {
        title: 'High · token 也会被 XSS 借走',
        idea: 'High 层加了 anti-CSRF token（并从 HTML 表单或 JSON 的 user-token 头读取）。若站点存在 XSS，脚本可在同源页面里读到 token 后发起请求，CSRF 防护随之失效。',
        payload: '通过同源 XSS 读取 user_token，再携带它提交改密；JSON 方式把 token 放入 user-token 请求头',
        code: String.raw`POST /vulnerabilities/csrf/ HTTP/1.1
Content-Type: application/json
Cookie: PHPSESSID=...; security=high
user-token: 026d0caed93471b507ed460ebddbd096

{"password_new":"a","password_conf":"a","Change":1}`,
        note: '这提示我们：CSRF token 不能防 XSS，XSS 也能让 CSRF token 失效（同源脚本可读取页面）。High 层还需要同源 XSS 这一前提，单独一个外部站点无法读取 token。'
      },
      impossible: {
        title: 'Impossible · 校验 token + 当前密码',
        idea: '要求 CSRF token，并且必须提供正确的当前密码；攻击者既不知道当前密码，也无法从跨站请求中拿到 token。',
        code: String.raw`checkToken($_REQUEST['user_token'], $_SESSION['session_token'], 'index.php');
$data = $db->prepare('SELECT password FROM users WHERE user = (:user) AND password = (:password) LIMIT 1;');
$data->bindParam(':user', $current_user, PDO::PARAM_STR);
$data->bindParam(':password', $pass_curr, PDO::PARAM_STR);
$data->execute();`,
        note: '配合 SameSite=Lax/Strict 的会话 Cookie，可进一步阻止跨站请求携带登录态；高风险操作再加 MFA/重认证。'
      }
    },
    rune: {
      glyph: '令',
      name: '反 CSRF 令牌',
      en: 'Anti-CSRF Token',
      principle: '敏感请求必须携带与会话绑定、不可预测的一次性 token，并在服务端严格校验；敏感操作做重认证。',
      code: String.raw`// 生成并存入 Session；表单/请求头携带；服务端用 hash_equals 校验
$_SESSION['csrf'] = bin2hex(random_bytes(32));
if (!hash_equals($_SESSION['csrf'], $_POST['csrf'] ?? '')) {
    http_response_code(403); exit;
}`
    }
  });
})();
