/* 第四章 · 权限回廊 */
(function () {
  const S = window.GAME_DATA.stages;

  S.push({
    id: 'bac',
    no: '15',
    region: 'access',
    cn: '越权访问',
    en: 'Broken Access Control',
    glyph: 'BAC',
    tagline: '把“我是谁”交给客户端填写，门就白锁了',
    cwe: 'CWE-639',
    owasp: 'A01:2021 · Broken Access Control',
    source: 'vulnerabilities/bac/source/low.php',
    objective: '突破访问控制，查看本不属于你的 1 号用户（admin）档案。',
    story: '回廊的档案室门口贴着一张告示：“只能查看自己的档案。”可它判断“你是谁”的方法，是低头看一眼你递来的纸条：Low 层看 user_id，Medium 层信一个写死的 token 和角色 Cookie，High 层把身份放进会话，却仍被提示可能遭会话固定。纸条在你手里，答案也在你手里。',
    recon: {
      q: '“越权访问（Broken Access Control）”的本质是什么？',
      hint: '注意“已登录”和“有权访问某对象”是两件事。',
      options: [
        '用户没有登录就访问了页面',
        '已认证用户可以访问或操作超出其权限的资源/功能，通常因为服务端缺少对象级或功能级授权校验',
        '网站忘记配置 HTTPS',
        '数据库查询没有使用索引'
      ],
      answer: 1,
      explain: '认证回答“你是谁”，授权回答“你能做什么/能看哪条数据”。越权往往发生在已登录之后：应用只检查了登录态，却忘了检查当前用户是否有权访问目标对象或执行该操作。'
    },
    exploit: {
      kind: 'bac_cookie',
      brief: '你以普通用户 gordonb 登录（user_id=2，user_role=regular_user）。服务端信任了客户端带来的身份/角色 Cookie。修改下面的 Cookie，再请求查看 1 号用户 admin 的档案。',
      hint: '服务端要么拿 Cookie 里的 user_id 当身份，要么直接相信 user_role 决定权限。把 user_id 改成 1，或把 user_role 改成 admin，然后发送请求。',
      actionLabel: '发送请求',
      targetId: '1'
    },
    defense: {
      q: '哪种做法才是可靠的访问控制？',
      hint: '客户端传来的任何“身份/角色”字段都只是请求数据，不是事实。',
      options: [
        '把 user_id 和 user_role 两个 Cookie 都加上 HttpOnly',
        '服务端只从可信会话中取当前用户身份，对每一次对象访问做归属/角色校验（RBAC/ABAC），拒绝默认访问',
        '在页面菜单里隐藏“查看他人档案”按钮',
        '把 user_id 参数做 Base64 编码'
      ],
      answer: 1,
      explain: 'HttpOnly 只防脚本读取，改不了“客户端可伪造身份”的事实；Base64 不是加密；隐藏 UI 不是授权。授权校验必须在服务端、在每个入口、针对每个对象执行。'
    },
    guide: {
      low: {
        title: 'Low · 信任 Cookie 里的 user_id',
        idea: '服务端允许查看 ID 等于 Cookie user_id 的档案。把 Cookie 改成目标用户 ID，再请求同一 ID 的档案即可。',
        payload: 'Cookie: user_id=1 → GET ?user_id=1&action=View+Profile',
        code: String.raw`if (isset($_COOKIE['user_id'])) {
    $cookie_id = intval($_COOKIE['user_id']);
    if ($id == $cookie_id) {
        // 查询并返回档案
    }
}`,
        note: '在浏览器开发者工具中把 user_id 从 2 改成 1，然后打开 /vulnerabilities/bac/?user_id=1&action=View+Profile。'
      },
      medium: {
        title: 'Medium · 写死的 token 与客户端角色',
        idea: '源码里 Medium 用一个固定的 token 参数做“授权”：只要带上 token=user_token 就返回任意用户档案，页面还直接显示可由 Cookie 篡改的 user_role。两者都是把授权交给了客户端。',
        payload: 'GET ?user_id=1&action=View+Profile&token=user_token\n（辅助观察）Cookie: user_role=admin',
        code: String.raw`if (isset($_GET['token']) && $_GET['token'] == 'user_token') {
    // 直接按 $_GET['user_id'] 查询并返回档案
}
// 页面展示的角色直接来自客户端 Cookie：
$role = isset($_COOKIE['user_role']) ? $_COOKIE['user_role'] : 'regular_user';`,
        note: 'DVWA 帮助文本还提示从 user_role Cookie 入手：把 regular_user 改成 admin。无论从哪个入口，本质都是“客户端提供什么，服务端就信什么”。'
      },
      high: {
        title: 'High · Session 也可能被固定',
        idea: 'High 层改用预处理语句，并把 user_id 存进 Session；但源码与帮助都提醒它仍受会话固定（Session Fixation）影响：若攻击者能让受害者使用一个自己已知的会话 ID 完成登录，之后就能复用该会话来访问。',
        payload: '思路：预置/固定一个已知会话 ID → 诱导目标在该会话中登录 → 复用同一会话访问档案',
        code: String.raw`if (isset($_SESSION['user_id'])) {
    $session_id = intval($_SESSION['user_id']);
    if ($id == $session_id) {
        // 使用预处理语句查询档案
    }
}`,
        note: '登录成功后必须 session_regenerate_id(true) 轮换会话 ID，并拒绝客户端传入的会话标识来实现“固定”；同时对象级授权仍应独立于展示逻辑。'
      },
      impossible: {
        title: 'Impossible · 会话身份 + 对象级授权',
        idea: '从数据库按会话用户查出真实 user_id 与 role；只允许访问自己的档案（或明确的管理员），查询用预处理、参数绑定，并加入限流与日志。',
        code: String.raw`$query = "SELECT first_name, last_name, user_id, avatar FROM users
          WHERE user_id = ? AND (user_id = ? OR ? = 'admin') LIMIT 1";
$stmt = mysqli_prepare($conn, $query);
mysqli_stmt_bind_param($stmt, "iis", $id, $current_user_id, $user_role);
mysqli_stmt_execute($stmt);`,
        note: '关键点：$current_user_id 与 $user_role 来自服务端会话/数据库，而不是 Cookie 或 URL 参数；每一次对象访问都带条件 user_id = 当前用户。'
      }
    },
    rune: {
      glyph: '拒',
      name: '默认拒绝的对象级授权',
      en: 'Deny-by-Default Authorization',
      principle: '身份只取可信会话；每个入口、每个对象都做权限校验；默认拒绝，除非明确允许。',
      code: String.raw`$me = current_user_from_session();
if ($me['id'] !== $targetId && $me['role'] !== 'admin') {
    http_response_code(403); exit('Forbidden');
}`
    }
  });

  S.push({
    id: 'authbypass',
    no: '16',
    region: 'access',
    cn: '授权绕过',
    en: 'Authorisation Bypass',
    glyph: 'AUTHZ',
    tagline: '页面锁了，接口还亮着灯',
    cwe: 'CWE-862',
    owasp: 'A01:2021 · Broken Access Control',
    source: 'vulnerabilities/authbypass/',
    objective: '以非管理员账号 gordonb 身份，找到仍能被调用并越权执行的管理接口。',
    story: '回廊的用户管理中心只给 admin 看。Low 层只是从菜单里拿掉了入口；Medium 层给页面加了锁，却忘了给取数据的 API 加锁；High 层把页面和读接口都锁上了——但“修改用户资料”的 POST 接口，还安静地开着。',
    recon: {
      q: '为什么“把菜单入口隐藏起来”不能算授权控制？',
      hint: '浏览器里的菜单，和服务器收到的 HTTP 请求是什么关系？',
      options: [
        '因为隐藏菜单会让页面变丑',
        '因为菜单只是前端 UI；攻击者可以直接构造 URL 或调用 API，授权必须在服务端对每个请求检查',
        '因为只有管理员才看得到菜单',
        '因为 GET 请求比 POST 请求更安全'
      ],
      answer: 1,
      explain: '隐藏 UI 只会让普通用户“找不到”，不会阻止任何人直接请求接口。安全边界在服务端：每个页面与 API 的每个方法都必须独立校验当前用户的权限。'
    },
    exploit: {
      kind: 'authbypass',
      brief: '当前安全等级：High。你以 gordonb（非管理员）登录。管理页面与读取用户数据的 API 都已封锁，但开发者可能漏掉了写接口。逐个探测下面的请求，找出仍可越权的那个。',
      hint: 'High 层页面和 GET 数据接口都会返回 403；但帮助与源码提示“更新数据的 POST 被漏掉了”，试试 POST change_user_details.php 并携带 JSON 请求体。',
      options: [
        { id: 'page', method: 'GET', path: 'vulnerabilities/authbypass/', label: '访问管理页面', desc: '直接打开仅管理员可见的用户管理页面' },
        { id: 'read', method: 'GET', path: 'vulnerabilities/authbypass/get_user_data.php', label: '读取用户数据 API', desc: '调用页面加载时拉取用户列表的接口' },
        { id: 'update', method: 'POST', path: 'vulnerabilities/authbypass/change_user_details.php', label: '修改用户资料 API', desc: '提交 JSON：{"id":1,"first_name":"Harry","surname":"Hacker"}' }
      ]
    },
    defense: {
      q: '要避免“漏掉一个接口”，下面哪种做法最可靠？',
      hint: '安全要默认关闭，而不是逐个打补丁。',
      options: [
        '把接口路径改成难以猜测的随机字符串',
        '用统一的授权中间件保护所有路由/方法，默认拒绝；对页面、读接口、写接口以及不同 HTTP 方法逐一覆盖授权并写测试',
        '只给管理页面加检查，因为 API 不会被普通用户发现',
        '把所有管理接口都改成 GET，避免被脚本调用'
      ],
      answer: 1,
      explain: '授权矩阵必须覆盖系统里的每一个入口（页面、API、GraphQL resolver、后台任务）和每一种方法；集中式中间件 + 默认拒绝 + 自动化授权测试能避免“锁了前门忘了侧门”。'
    },
    guide: {
      low: {
        title: 'Low · 只把菜单藏了起来',
        idea: '非管理员看不到菜单项，但直接访问 /vulnerabilities/authbypass/ 仍会渲染完整管理页面。',
        payload: 'GET /vulnerabilities/authbypass/（使用 gordonb / abc123 登录）',
        code: String.raw`// low.php 没有服务端权限检查；
// 仅靠菜单不向非管理员显示入口
// 直接访问页面即可查看用户列表
`,
        note: '测试方法：用普通用户登录后，把管理员访问过的 URL 直接粘贴到地址栏或代理工具重放。'
      },
      medium: {
        title: 'Medium · 页面锁了，API 没锁',
        idea: '页面加了 dvwaCurrentUser() == admin 的检查，但页面渲染时调用的 get_user_data.php 只在 High/Impossible 才检查权限。',
        payload: 'GET /vulnerabilities/authbypass/get_user_data.php',
        code: String.raw`// get_user_data.php
if (($level == "high" || $level == "impossible") && dvwaCurrentUser() != "admin") {
    print json_encode(array("result" => "fail", "error" => "Access denied"));
    exit;
}
// Medium 下直接返回所有用户数据`,
        note: '要像攻击者一样查看页面发出的每一个 XHR/fetch 请求：HTML 锁了不代表数据接口锁了。'
      },
      high: {
        title: 'High · 写接口被遗漏',
        idea: '页面与读取 API 都加了管理员校验，但 change_user_details.php 只在 Impossible 层检查权限，且只接受 POST JSON。用 fetch 直接调用它即可修改用户资料。',
        payload: String.raw`fetch('change_user_details.php', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
  body: JSON.stringify({ "id": 1, "first_name": "Harry", "surname": "Hacker" })
}).then(r => r.json()).then(console.log);`,
        code: String.raw`// change_user_details.php
if ($level == "impossible" && dvwaCurrentUser() != "admin") { /* 拒绝 */ }
// High 下不检查权限，直接：
$query = "UPDATE users SET first_name = '" . $data->first_name . "' ... WHERE user_id = " . $data->id;
echo json_encode(array("result" => "ok"));`,
        note: '写操作往往比读操作更危险，但检查却更容易被漏掉；同时注意这里还存在 SQL 拼接，修复时要一并参数化。'
      },
      impossible: {
        title: 'Impossible · 每个方法都校验权限',
        idea: '页面、读取接口、修改接口都在服务端检查当前用户是否为 admin，输出做 HTML 编码，写操作使用安全处理。',
        code: String.raw`if (dvwaCurrentUser() != "admin") {
    print json_encode(array("result" => "fail", "error" => "Access denied"));
    http_response_code(403);
    exit;
}`,
        note: '帮助仍提醒：即便授权做对了，也别忘了输出编码、SQL 参数化等其它问题。'
      }
    },
    rune: {
      glyph: '门',
      name: '全入口授权矩阵',
      en: 'Complete Authorization Matrix',
      principle: '页面、API、读/写/删方法全部纳入统一授权；默认拒绝，逐角色逐接口做自动化测试。',
      code: String.raw`// 路由级默认拒绝 + 明确声明所需角色
$router->group('/admin', ['role' => 'admin'], function ($r) {
    $r->get('/users', ...);
    $r->post('/users/{id}', ...);
});`
    }
  });
})();
