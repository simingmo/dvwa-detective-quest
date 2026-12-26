/* 拓展学习资料：仅收录官方文档、权威安全学习平台与公开科普视频 */
(function () {
  const L = window.GAME_LEARN = {};
  const item = (type, title, url, source, note) => ({ type, title, url, source, note });

  const sqlPack = [
    item('lab', 'PortSwigger · SQL 注入互动实验', 'https://portswigger.net/web-security/sql-injection', 'portswigger.net', '免费 Web Security Academy：先读原理，再在配套靶场里亲手验证。'),
    item('doc', 'OWASP · SQL 注入防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '想弄懂“预编译为什么能根治”，看这份官方防御速查表。'),
    item('video', 'Computerphile · 一次 SQL 注入是怎么发生的', 'https://www.youtube.com/watch?v=ciNHn38EyRc', 'YouTube · Computerphile', '短小直观的科普视频，帮助建立“输入变成 SQL 代码”的整体直觉。')
  ];

  const blindPack = [
    item('lab', 'PortSwigger · 盲注（Blind SQL injection）', 'https://portswigger.net/web-security/sql-injection/blind', 'portswigger.net', '专门讲“页面不回显时，怎样用真假与时间把答案问出来”。'),
    item('doc', 'OWASP · SQL 注入防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '复习参数化查询与最小权限，理解盲注的修复方式。'),
    item('video', 'Computerphile · 一次 SQL 注入是怎么发生的', 'https://www.youtube.com/watch?v=ciNHn38EyRc', 'YouTube · Computerphile', '先理解普通注入，再把“看不见结果”的差异迁移到盲注。')
  ];

  const execPack = [
    item('lab', 'PortSwigger · OS 命令注入实验', 'https://portswigger.net/web-security/os-command-injection', 'portswigger.net', '从分号、&& 到盲命令注入，配有一整套可动手实验。'),
    item('doc', 'OWASP · 命令注入攻击说明', 'https://owasp.org/www-community/attacks/Command_Injection', 'owasp.org', '先看懂“不可信输入进入 shell”的根因和常见入口。'),
    item('doc', 'OWASP · OS 命令注入防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/OS_Command_Injection_Defense_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '白名单校验、参数数组、escapeshellarg 与最小权限一页讲清。')
  ];

  const fiPack = [
    item('lab', 'PortSwigger · 文件路径穿越实验', 'https://portswigger.net/web-security/file-path-traversal', 'portswigger.net', '文件包含常与路径穿越一起出现，这套实验可以帮你把读文件链路走通。'),
    item('doc', 'OWASP · 路径穿越（Path Traversal）', 'https://owasp.org/www-community/attacks/Path_Traversal', 'owasp.org', '理解 ../ 与绝对路径为什么会越出预期目录。'),
    item('doc', 'PHP 手册 · include 语句', 'https://www.php.net/manual/zh/function.include.php', 'php.net', '回到语言本身：被 include 的文件会进入当前 PHP 执行上下文。')
  ];

  const uploadPack = [
    item('lab', 'PortSwigger · 文件上传漏洞实验', 'https://portswigger.net/web-security/file-upload', 'portswigger.net', '从扩展名绕过到内容类型伪造，做一遍配套实验更容易记住。'),
    item('doc', 'OWASP · 文件上传防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '扩展名白名单、随机重命名、存储到 Web 根目录之外等要点。'),
    item('doc', 'OWASP · 不受限文件上传', 'https://owasp.org/www-community/vulnerabilities/Unrestricted_File_Upload', 'owasp.org', '补充了解上传漏洞的常见危害与绕过思路。')
  ];

  const xssPack = [
    item('lab', 'PortSwigger · 跨站脚本（XSS）互动实验', 'https://portswigger.net/web-security/cross-site-scripting', 'portswigger.net', '反射型、存储型、DOM 型都有专题讲解和免费靶场。'),
    item('doc', 'OWASP · XSS 防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '按输出上下文做编码转义，是 XSS 防御的核心思路。'),
    item('video', 'Computerphile · 跨站脚本攻击是怎么发生的', 'https://www.youtube.com/watch?v=L5l9lSnNMxg', 'YouTube · Computerphile', '用演示讲清“用户输入被浏览器当成了代码”。')
  ];

  const domXssPack = [
    item('lab', 'PortSwigger · DOM 型 XSS 专题', 'https://portswigger.net/web-security/cross-site-scripting/dom-based', 'portswigger.net', '理解 source（输入来源）与 sink（危险写入点）。'),
    item('doc', 'OWASP · DOM 型 XSS 防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '重点看 innerHTML、eval、location 等危险点的安全替代。'),
    item('doc', 'PortSwigger · XSS 速查表', 'https://portswigger.net/web-security/cross-site-scripting/cheat-sheet', 'portswigger.net', '按 HTML 上下文整理的 payload 速查，做实验时对照使用。')
  ];

  const jsPack = [
    item('doc', 'MDN · 客户端表单校验（中文）', 'https://developer.mozilla.org/zh-CN/docs/Learn_web_development/Extensions/Forms/Form_validation', 'developer.mozilla.org', '先弄清楚“前端校验只是体验优化”，不是安全边界。'),
    item('doc', 'OWASP · 输入校验速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '服务端如何做白名单校验与规范化，避免把判断交给浏览器。'),
    item('doc', 'MDN · Web 安全（中文）', 'https://developer.mozilla.org/zh-CN/docs/Web/Security', 'developer.mozilla.org', '建立 Web 安全的整体地图：同源策略、加密、内容安全等。')
  ];

  const cspPack = [
    item('doc', 'MDN · 内容安全策略 CSP 指南（中文）', 'https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Guides/CSP', 'developer.mozilla.org', '用图示和示例讲清 CSP 指令、nonce 与哈希的用法。'),
    item('doc', 'MDN · Content-Security-Policy 响应头（中文）', 'https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Reference/Headers/Content-Security-Policy', 'developer.mozilla.org', '遇到具体指令时，当字典查阅 default-src、script-src 等。'),
    item('doc', 'OWASP · CSP 防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '了解为什么宽松的 allowlist 常被绕过，以及如何写更严格的策略。')
  ];

  const brutePack = [
    item('lab', 'PortSwigger · 认证漏洞与实验', 'https://portswigger.net/web-security/authentication', 'portswigger.net', '围绕用户名枚举、口令爆破、多因素与登录逻辑的完整实验室。'),
    item('doc', 'OWASP · 凭据填充防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '限速、锁定、多因素认证、风险监控等防爆破实践。'),
    item('doc', 'OWASP · 身份认证速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '从口令策略到安全重置流程，建立完整的认证防线。')
  ];

  const weakIdPack = [
    item('doc', 'OWASP · 会话管理速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '会话 ID 的熵、长度、随机性与 Cookie 属性一次看全。'),
    item('doc', 'OWASP · 会话预测（Session Prediction）', 'https://owasp.org/www-community/attacks/Session_Prediction', 'owasp.org', '理解可预测、递增或过短的会话 ID 是怎样被推算出来的。'),
    item('doc', 'MDN · Set-Cookie 响应头（中文）', 'https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Reference/Headers/Set-Cookie', 'developer.mozilla.org', 'Secure、HttpOnly、SameSite 这些属性分别保护什么。')
  ];

  const captchaPack = [
    item('doc', 'OWASP · Web 应用自动化威胁', 'https://owasp.org/www-project-automated-threats-to-web-applications/', 'owasp.org', '理解撞库、批量注册、自动抓取，以及验证码要防的到底是什么。'),
    item('doc', 'OWASP · 凭据填充防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '验证码只是其中一层，账号锁定、限速与 MFA 同样重要。'),
    item('doc', 'Cloudflare Turnstile · 官方文档', 'https://developers.cloudflare.com/turnstile/', 'developers.cloudflare.com', '看看现代验证方案如何把校验放到服务端，而不是只做前端开关。')
  ];

  const csrfPack = [
    item('lab', 'PortSwigger · CSRF 跨站请求伪造实验', 'https://portswigger.net/web-security/csrf', 'portswigger.net', '从基础 token 到 SameSite、JSON 场景，配有渐进式实验。'),
    item('doc', 'OWASP · CSRF 防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '同步令牌、SameSite Cookie、来源校验等防御组合。'),
    item('video', 'B 站视频 · CSRF 跨站请求伪造原理', 'https://www.bilibili.com/video/BV13v411L7e7', 'bilibili.com · PwnFunction 系列搬运', '国内可直接访问的动画讲解视频，从浏览器自动携带 Cookie 讲起。')
  ];

  const bacPack = [
    item('lab', 'PortSwigger · 访问控制漏洞实验', 'https://portswigger.net/web-security/access-control', 'portswigger.net', '垂直越权、水平越权、IDOR 与权限提升，逐个做实验最直观。'),
    item('doc', 'OWASP · 授权（Authorization）速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '权限判断为什么必须放在服务端，并且每次请求都要重新校验。'),
    item('doc', 'OWASP · IDOR 防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '对象级权限校验的常见做法与注意事项。')
  ];

  const authbypassPack = [
    item('lab', 'PortSwigger · 认证漏洞与实验', 'https://portswigger.net/web-security/authentication', 'portswigger.net', '登录、会话、重置口令与绕过流程的实验集合。'),
    item('doc', 'OWASP · 身份认证速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '梳理登录验证、口令存储与多因素认证的完整流程。'),
    item('doc', 'OWASP · 授权（Authorization）速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '页面被锁住不等于接口安全：服务端接口也要做鉴权。')
  ];

  const redirectPack = [
    item('doc', 'OWASP · 未验证重定向与转发防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '白名单、相对路径映射、提示页等开放重定向修复方式。'),
    item('doc', 'PortSwigger · Open redirection 漏洞说明', 'https://portswigger.net/kb/issues/00500100_open-redirection-reflected', 'portswigger.net', '了解开放重定向如何被用在钓鱼与 SSRF/令牌泄露链里。'),
    item('doc', 'MDN · Location 接口（中文）', 'https://developer.mozilla.org/zh-CN/docs/Web/API/Location', 'developer.mozilla.org', '前端跳转相关 API 参考，理解 location 与 URL 解析。')
  ];

  const apiPack = [
    item('doc', 'OWASP · API Security Top 10（2023）', 'https://owasp.org/API-Security/editions/2023/en/0x11-t10/', 'owasp.org', 'API 安全最权威的风险清单：BOLA、认证、属性级授权、资源消耗等。'),
    item('lab', 'PortSwigger · API 测试实验', 'https://portswigger.net/web-security/api-testing', 'portswigger.net', '从发现隐藏接口到批量赋值、服务器端参数污染的实验与讲解。'),
    item('doc', 'OWASP · 批量赋值（Mass Assignment）速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '为什么接口不能直接把请求字段全量绑定到内部对象。')
  ];

  const cryptoPack = [
    item('doc', 'OWASP · 密码存储速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '为什么必须用 bcrypt/Argon2 等带盐慢哈希，而不是 MD5/SHA。'),
    item('doc', 'OWASP · 加密存储速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '对称加密、密钥管理与随机数生成的工程实践。'),
    item('video', 'Computerphile · 哈希算法与安全', 'https://www.youtube.com/watch?v=b4b8ktEV4Bg', 'YouTube · Computerphile', '理解哈希、加盐与破解速度的科普视频。')
  ];

  L.sqli = sqlPack;
  L.sqli_blind = blindPack;
  L.exec = execPack;
  L.fi = fiPack;
  L.upload = uploadPack;
  L.xss_r = xssPack;
  L.xss_s = xssPack;
  L.xss_d = domXssPack;
  L.javascript = jsPack;
  L.csp = cspPack;
  L.brute = brutePack;
  L.weak_id = weakIdPack;
  L.captcha = captchaPack;
  L.csrf = csrfPack;
  L.bac = bacPack;
  L.authbypass = authbypassPack;
  L.open_redirect = redirectPack;
  L.api = apiPack;
  L.cryptography = cryptoPack;
})();
