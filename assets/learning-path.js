/* 学习路径：从零基础到独立查案的公开学习资源路线 */
(function () {
  const LP = window.GAME_LEARNING_PATH = {};
  const item = (type, title, url, source, note) => ({ type, title, url, source, note });

  LP.kicker = 'LEARNING PATH · 从零基础到独立查案';
  LP.title = '学习路径';
  LP.lead = '按“基础地图 → 五卷案件 → 视频与长期练习”的顺序走，不用先成为专家。每一站都给你官方文档、免费互动实验和公开视频，学完就回到对应卷宗继续查案。';

  LP.steps = [
    {
      no: '00',
      phase: '出发前',
      title: '先建立 Web 安全地图',
      desc: '弄懂浏览器、HTTP、Cookie、同源策略与“输入为什么不能变成代码”。不要求背术语，只要知道每一个案件在防什么。',
      goal: '能说出数据、代码与信任边界',
      cases: [],
      accent: '#e6b566',
      items: [
        item('doc', 'MDN · Web 安全（中文）', 'https://developer.mozilla.org/zh-CN/docs/Web/Security', 'developer.mozilla.org', '同源策略、HTTPS、CSP、安全实践的系统入门。'),
        item('doc', 'MDN · 学习 Web 开发（中文）', 'https://developer.mozilla.org/zh-CN/docs/Learn_web_development', 'developer.mozilla.org', '补齐 HTML、CSS、JavaScript 与 HTTP 基础，后面看源码不犯怵。'),
        item('doc', 'OWASP Top 10 · 十大 Web 安全风险', 'https://owasp.org/www-project-top-ten/', 'owasp.org', '先知道常见漏洞的全景图，再逐个在卷宗里拆开。'),
        item('doc', 'OWASP · Web 安全测试指南 WSTG', 'https://owasp.org/www-project-web-security-testing-guide/', 'owasp.org', '以后想系统查漏时，可以当目录查阅的测试框架。')
      ]
    },
    {
      no: '01',
      phase: '第一卷 · 注入疑云',
      title: '数据是怎么变成指令的',
      desc: '从 SQL、系统命令到文件流，把“用户输入被当成代码执行”的几种现场看明白。',
      goal: '看懂拼接点与参数化/白名单防线',
      cases: ['SQL 注入', '盲注', '命令注入', '文件包含', '文件上传'],
      accent: '#e7a45c',
      items: [
        item('lab', 'PortSwigger · SQL 注入互动实验', 'https://portswigger.net/web-security/sql-injection', 'portswigger.net', '免费官方讲解 + 配套靶场，从原理练到 UNION 与盲注。'),
        item('video', 'Computerphile · 一次 SQL 注入是怎么发生的', 'https://www.youtube.com/watch?v=ciNHn38EyRc', 'YouTube · Computerphile', '先建立“输入改写查询”的直觉，再回第一卷查案。'),
        item('doc', 'OWASP · SQL 注入防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '理解为什么参数化查询能根治注入。')
      ]
    },
    {
      no: '02',
      phase: '第二卷 · 幻影剧场',
      title: '浏览器里的台词与规则',
      desc: '反射型、存储型、DOM 型 XSS，客户端校验与 CSP 绕过——重点是分辨“内容”与“会被执行的代码”。',
      goal: '看懂输出上下文与浏览器安全边界',
      cases: ['反射型 XSS', '存储型 XSS', 'DOM 型 XSS', '客户端 JavaScript 校验', 'CSP 绕过'],
      accent: '#b49bff',
      items: [
        item('lab', 'PortSwigger · 跨站脚本（XSS）互动实验', 'https://portswigger.net/web-security/cross-site-scripting', 'portswigger.net', '反射 / 存储 / DOM 三类 XSS 的完整讲解与靶场。'),
        item('video', 'Computerphile · 跨站脚本攻击是怎么发生的', 'https://www.youtube.com/watch?v=L5l9lSnNMxg', 'YouTube · Computerphile', '短小直观的演示，理解恶意输入如何被浏览器当成代码。'),
        item('doc', 'MDN · 内容安全策略 CSP 指南（中文）', 'https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Guides/CSP', 'developer.mozilla.org', '读懂 script-src、nonce、hash 与严格 CSP。')
      ]
    },
    {
      no: '03',
      phase: '第三卷 · 身份迷局',
      title: '你是谁，凭什么证明',
      desc: '口令、会话、验证码与改密流程：身份系统里最怕的不是算法太弱，而是流程少校验了一步。',
      goal: '理解认证、会话与请求伪造',
      cases: ['登录爆破', '弱会话 ID', '不安全的验证码', 'CSRF'],
      accent: '#70b8e8',
      items: [
        item('lab', 'PortSwigger · 认证漏洞与实验', 'https://portswigger.net/web-security/authentication', 'portswigger.net', '用户名枚举、口令爆破、多因素与登录逻辑实验。'),
        item('doc', 'OWASP · 会话管理防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '会话 ID 随机性、Cookie 属性与超时管理。'),
        item('video', 'B 站视频 · CSRF 跨站请求伪造原理', 'https://www.bilibili.com/video/BV13v411L7e7', 'bilibili.com · PwnFunction 系列搬运', '国内可直接观看：浏览器为什么会替攻击者带上 Cookie。')
      ]
    },
    {
      no: '04',
      phase: '第四卷 · 越权回廊',
      title: '每扇门后都要重新问身份',
      desc: '从页面越权、管理接口绕过，到 API 旧版本与批量赋值：前端隐藏不等于服务端授权。',
      goal: '建立对象级授权与接口字段边界',
      cases: ['越权访问', '授权绕过', '开放重定向', 'API 安全'],
      accent: '#69d3b0',
      items: [
        item('lab', 'PortSwigger · 访问控制漏洞实验', 'https://portswigger.net/web-security/access-control', 'portswigger.net', '垂直越权、水平越权与 IDOR 的渐进式实验。'),
        item('lab', 'PortSwigger · API 测试实验', 'https://portswigger.net/web-security/api-testing', 'portswigger.net', '发现隐藏接口、批量赋值与服务器端参数污染。'),
        item('doc', 'OWASP · API Security Top 10（2023）', 'https://owasp.org/API-Security/editions/2023/en/0x11-t10/', 'owasp.org', 'API 越权、认证与属性级授权的权威清单。')
      ]
    },
    {
      no: '05',
      phase: '第五卷 · 密室终章',
      title: '密文、令牌与最终结案',
      desc: '哈希加盐、慢算法、加密模式与 nonce 复用：把密码学和工程实现连起来看。',
      goal: '能区分编码、哈希与认证加密',
      cases: ['密码学问题'],
      accent: '#f07d6c',
      items: [
        item('doc', 'OWASP · 密码存储防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '为什么必须用 bcrypt / Argon2 等带盐慢哈希。'),
        item('doc', 'OWASP · 加密存储防御速查表', 'https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html', 'cheatsheetseries.owasp.org', '对称加密、密钥管理与随机数生成的工程实践。'),
        item('video', 'Computerphile · 哈希算法与安全', 'https://www.youtube.com/watch?v=b4b8ktEV4Bg', 'YouTube · Computerphile', '理解哈希、加盐与破解速度的科普视频。')
      ]
    }
  ];

  LP.videos = [
    item('video', 'Computerphile · 一次 SQL 注入是怎么发生的', 'https://www.youtube.com/watch?v=ciNHn38EyRc', 'YouTube · Computerphile', 'SQL 注入入门直觉：输入如何改写数据库查询。'),
    item('video', 'Computerphile · 跨站脚本攻击是怎么发生的', 'https://www.youtube.com/watch?v=L5l9lSnNMxg', 'YouTube · Computerphile', 'XSS 入门直觉：浏览器如何把数据当成代码执行。'),
    item('video', 'B 站 · CSRF 跨站请求伪造原理', 'https://www.bilibili.com/video/BV13v411L7e7', 'bilibili.com · PwnFunction 系列搬运', '动画讲解：为什么一个外部页面能借走你的登录状态。'),
    item('video', 'Computerphile · 哈希算法与安全', 'https://www.youtube.com/watch?v=b4b8ktEV4Bg', 'YouTube · Computerphile', '密码存储与哈希的科普入门。')
  ];

  LP.practice = [
    item('lab', 'PortSwigger Web Security Academy · 学习路径', 'https://portswigger.net/web-security/learning-paths', 'portswigger.net', '按主题排列的免费官方学习路径与互动靶场，适合长期练习。'),
    item('doc', 'OWASP · Web 安全测试指南 WSTG', 'https://owasp.org/www-project-web-security-testing-guide/', 'owasp.org', '体系化的 Web 安全测试清单，后续做授权测试时查阅。'),
    item('lab', 'DVWA 官方仓库', 'https://github.com/digininja/DVWA', 'github.com/digininja', '想在自己的电脑上搭真实靶场时，按官方 README 本地隔离部署；不要暴露到公网。')
  ];
})();
