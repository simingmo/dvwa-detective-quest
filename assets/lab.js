/* 真实 DVWA 靶场对照练习：仅用于本地/授权隔离环境 */
(function () {
  const L = window.GAME_DVWA_LAB = {
    setup: {
      dockerCmd: 'docker run --rm -it -p 127.0.0.1:8081:80 vulnerables/web-dvwa',
      localUrl: 'http://127.0.0.1:8081',
      repo: 'https://github.com/digininja/DVWA',
      login: '默认演示账号：admin / password（首次进入后按页面提示 Create / Reset Database）',
      steps: [
        '确保本机已安装 Docker Desktop；没有 Docker 时，也可按官方仓库 README 用 PHP + MySQL/XAMPP 本地部署。',
        '在终端运行下方部署命令，只把靶场映射到本机回环地址 127.0.0.1:8081（不要暴露到局域网或公网）。',
        '浏览器打开 http://127.0.0.1:8081，登录后在左侧菜单找到本卷对应的 DVWA 模块，在「DVWA Security」里调整安全层级。'
      ],
      safety: [
        '仅限自己的电脑本地环境，或明确获得书面授权的实验环境。',
        '不要使用云服务器公网 IP、0.0.0.0 端口映射或内网共享链接，避免靶场被他人访问。',
        '真实靶场中的漏洞是故意保留的；练习结束请重置数据库并停止容器，不要部署到生产环境。'
      ],
      defaultReset: '练完后在 DVWA 的 Setup 页面点击 Create / Reset Database 恢复初始数据，或直接停止容器；把浏览器地址栏恢复到游戏页面继续查案。'
    },
    cases: {
      sqli: {
        module: 'SQL Injection', path: 'vulnerabilities/sqli/', level: 'Low → Impossible',
        task: '在本地 DVWA 的 SQL Injection 模块，观察不同安全层级如何过滤和拼接同一类查询输入。',
        checks: [
          '打开本地 DVWA → SQL Injection，在「DVWA Security」把安全层级设为 Low。',
          '对照本关右侧的 Low 层攻略，在本地靶场提交一次查询，观察回显与错误信息。',
          '依次切换 Medium / High / Impossible，记录每层输入处理方式的变化，而不要只背 payload。'
        ],
        observe: '重点不是记住某一条语句，而是看懂：同一处输入在不同层级下，被怎样转义、限制或参数化。'
      },
      sqli_blind: {
        module: 'SQL Injection (Blind)', path: 'vulnerabilities/sqli_blind/', level: 'Low → Impossible',
        task: '在本地 DVWA 的盲注模块，观察页面在没有直接回显时，还能通过哪些差异回答“是 / 否”。',
        checks: [
          '打开本地 DVWA → SQL Injection (Blind)，先看页面本身会返回什么信息。',
          '对照本关 Low 层攻略，在本地靶场尝试让页面产生可观察的真假差异，再尝试时间差异。',
          '依次切换层级，观察各层对输入的限制与右侧攻略中的绕过思路是否一致。'
        ],
        observe: '盲注的核心是“构造问题 + 观察差异”，不要把它当成普通注入的直接回显。'
      },
      exec: {
        module: 'Command Injection', path: 'vulnerabilities/exec/', level: 'Low → Impossible',
        task: '在本地 DVWA 命令注入模块，对比不同层级对命令分隔符与输入校验的处理。',
        checks: [
          '打开本地 DVWA → Command Injection，先用正常 IP 地址观察 ping 输出。',
          '对照本关 Low 层攻略，在本地靶场观察命令拼接点；再切换 Medium / High 比较过滤差异。',
          '查看 Impossible 层源码或攻略，记录参数数组/白名单如何消除注入面。'
        ],
        observe: '关注输入进入 shell 的路径：是整串拼接，还是拆分参数？防御的关键是禁止把不可信输入交给 shell。'
      },
      fi: {
        module: 'File Inclusion', path: 'vulnerabilities/fi/', level: 'Low → Impossible',
        task: '在本地 DVWA 文件包含模块，观察不同层级如何处理页面参数与文件路径。',
        checks: [
          '打开本地 DVWA → File Inclusion，在 Low 层点击页面中的文件链接，观察 URL 参数如何变化。',
          '对照本关 Low 层攻略，在本地靶场测试包含不同页面路径时的回显与限制。',
          '切换 Medium / High，记录各层对路径穿越、协议与文件名的限制方式。'
        ],
        observe: '文件包含不是“读文件”那么简单：被 include 的文件会进入当前 PHP 执行上下文。'
      },
      upload: {
        module: 'File Upload', path: 'vulnerabilities/upload/', level: 'Low → Impossible',
        task: '在本地 DVWA 文件上传模块，观察不同层级如何校验扩展名、MIME 类型、文件内容与存储位置。',
        checks: [
          '打开本地 DVWA → File Upload，在 Low 层上传一个测试文件，观察服务器给出什么反馈。',
          '对照本关右侧四层攻略，逐层切换 Medium / High，观察校验发生在扩展名、MIME 还是内容层面。',
          '阅读 Impossible 层实现，记录“白名单 + 随机重命名 + 移出 Web 根目录”等防线。'
        ],
        observe: '重点理解“前端/服务端只信任了哪一项信息”，以及为什么上传目录不应具备脚本执行权限。'
      },
      xss_r: {
        module: 'XSS (Reflected)', path: 'vulnerabilities/xss_r/', level: 'Low → Impossible',
        task: '在本地 DVWA 反射型 XSS 模块，观察输入如何被原样回显到页面，以及不同层级的编码差异。',
        checks: [
          '打开本地 DVWA → XSS (Reflected)，在输入框提交普通文本，查看它出现在页面哪个位置。',
          '对照本关 Low 层攻略，在本地靶场验证反射型 XSS 的触发路径，再查看页面源码确认输出上下文。',
          '切换 Medium / High / Impossible，观察各层对标签和编码的处理差异。'
        ],
        observe: '判断 XSS 先看“输出落在 HTML 的什么上下文”，再决定如何编码；不要只依赖黑名单替换。'
      },
      xss_s: {
        module: 'XSS (Stored)', path: 'vulnerabilities/xss_s/', level: 'Low → Impossible',
        task: '在本地 DVWA 存储型 XSS 模块，观察输入被保存到数据库后，如何在展示页影响其他访问者。',
        checks: [
          '打开本地 DVWA → XSS (Stored)，在留言板提交普通文本，确认刷新后内容仍然存在。',
          '对照本关 Low 层攻略，在本地靶场观察存储内容输出到页面的方式。',
          '切换 Medium / High / Impossible，比较各层对留言长度、标签与编码的限制。'
        ],
        observe: '存储型 XSS 的危险在于“持久化 + 多人可见”；修复要同时覆盖写入校验与输出编码。'
      },
      xss_d: {
        module: 'XSS (DOM)', path: 'vulnerabilities/xss_d/', level: 'Low → Impossible',
        task: '在本地 DVWA DOM 型 XSS 模块，观察浏览器端 JavaScript 如何读取 URL 并写入页面。',
        checks: [
          '打开本地 DVWA → XSS (DOM)，查看地址栏参数与页面显示内容的关系。',
          '对照本关 Low 层攻略，在浏览器开发者工具中检查处理 URL 的前端代码（source）与写入点（sink）。',
          '切换 Medium / High，比较各层对参数取值与写入方式的限制。'
        ],
        observe: 'DOM 型 XSS 的 payload 可能根本不经过服务器日志；排查时重点看前端 source → sink 链路。'
      },
      javascript: {
        module: 'JavaScript Attacks', path: 'vulnerabilities/javascript/', level: 'Low → Impossible',
        task: '在本地 DVWA JavaScript 模块，观察前端校验如何生成 token、验证逻辑又放在哪一端。',
        checks: [
          '打开本地 DVWA → JavaScript Attacks，在 Low 层查看页面加载了哪些脚本、表单提交了什么。',
          '对照本关 Low 层攻略，在本地靶场观察浏览器端 token 的计算方式。',
          '切换 Medium / High / Impossible，对照右侧攻略理解为什么“只在前端校验”不是安全边界。'
        ],
        observe: '前端代码对用户完全可见；真正的验证必须在服务端完成，并且不能依赖客户端生成的“证明”。'
      },
      csp: {
        module: 'CSP Bypass', path: 'vulnerabilities/csp/', level: 'Low → Impossible',
        task: '在本地 DVWA CSP 模块，查看响应头 Content-Security-Policy 如何限制脚本来源，再观察各层策略差异。',
        checks: [
          '打开本地 DVWA → CSP Bypass，在浏览器开发者工具 Network 面板查看页面的 CSP 响应头。',
          '对照本关 Low 层攻略，理解当前策略允许了哪些来源，为什么仍可能出现脚本执行缝隙。',
          '切换 Medium / High / Impossible，比较 nonce、hash 与严格策略带来的变化。'
        ],
        observe: 'CSP 是纵深防御，不是修复 XSS 的替代品；先消灭注入点，再用严格 CSP 加固。'
      },
      brute: {
        module: 'Brute Force', path: 'vulnerabilities/brute/', level: 'Low → Impossible',
        task: '在本地 DVWA 暴力破解模块，观察 Low 层是否有限速/锁定，以及不同层级的防护如何加入。',
        checks: [
          '打开本地 DVWA → Brute Force，先手动输入错误口令，观察页面反馈。',
          '对照本关 Low 层攻略，观察本地登录接口在连续失败时是否有延迟、锁定或验证码。',
          '切换 Medium / High / Impossible，记录各层新增的防护措施。'
        ],
        observe: '真实防御需要限速、失败锁定、强口令与多因素认证组合，不能只靠“错误提示不明确”。'
      },
      weak_id: {
        module: 'Weak Session IDs', path: 'vulnerabilities/weak_ids/', level: 'Low → Impossible',
        task: '在本地 DVWA 弱会话 ID 模块，观察 Cookie 中的会话值如何生成、变化与校验。',
        checks: [
          '打开本地 DVWA → Weak Session IDs，打开开发者工具 Application → Cookies，记录 Cookie 名称。',
          '对照本关 Low 层攻略，多次点击生成并刷新页面，观察会话值是否递增或可预测。',
          '切换 Medium / High / Impossible，比较各层随机性、加密或签名方式的变化。'
        ],
        observe: '会话 ID 必须足够长、随机且不可预测；同时配合 HttpOnly、Secure、SameSite 降低泄露与被冒用风险。'
      },
      captcha: {
        module: 'Insecure CAPTCHA', path: 'vulnerabilities/captcha/', level: 'Low → Impossible',
        task: '在本地 DVWA 不安全验证码模块，观察验证码校验发生在哪一步，后续步骤是否重新验证。',
        checks: [
          '打开本地 DVWA → Insecure CAPTCHA，按正常流程走一遍修改口令页面，观察每一步的参数。',
          '对照本关 Low 层攻略，在本地靶场观察验证码通过标记在后续请求中如何被使用。',
          '切换 Medium / High / Impossible，比较各层对流程完整性与服务端校验的加强。'
        ],
        observe: '验证码必须由服务端一次性校验并绑定完整流程；只在前端或只校验第一步，都可以被跳过。'
      },
      csrf: {
        module: 'CSRF', path: 'vulnerabilities/csrf/', level: 'Low → Impossible',
        task: '在本地 DVWA CSRF 模块，观察修改口令请求如何携带身份凭证，以及各层如何校验请求来源。',
        checks: [
          '打开本地 DVWA → CSRF，在 Low 层打开浏览器开发者工具，查看修改口令请求携带了哪些 Cookie 与参数。',
          '对照本关 Low 层攻略，理解攻击请求为什么能借用已登录用户的 Cookie。',
          '切换 Medium / High / Impossible，比较 Referer 校验、CSRF Token 与 SameSite 等防护变化。'
        ],
        observe: '不要只检查请求“看起来像不像站内”；应在服务端使用同步令牌，并配合 SameSite Cookie 与来源校验。'
      },
      bac: {
        module: 'Authorisation Bypass / 访问控制', path: 'vulnerabilities/bac/', level: 'Low → Impossible',
        task: '在本地 DVWA 访问控制模块，观察服务端如何识别当前用户身份，以及资源访问是否校验归属关系。',
        checks: [
          '打开本地 DVWA → Authorisation Bypass（或你的版本中的访问控制相关模块），用普通账号登录。',
          '对照本关 Low 层攻略，在开发者工具中查看页面请求携带的身份参数与返回内容。',
          '切换层级，比较服务端身份来源与对象级权限校验的变化。'
        ],
        observe: '前端菜单隐藏不是权限控制；服务端必须从会话取身份，并对每个对象做归属/角色校验。'
      },
      authbypass: {
        module: 'Authorisation Bypass', path: 'vulnerabilities/authbypass/', level: 'Low → Impossible',
        task: '在本地 DVWA 授权绕过模块，观察普通账号能看到哪些页面、后端接口是否做了同样的权限判断。',
        checks: [
          '打开本地 DVWA → Authorisation Bypass，使用非管理员演示账号登录，观察菜单和页面变化。',
          '对照本关 Low 层攻略，在浏览器开发者工具中查看页面加载过的接口请求。',
          '切换 Medium / High / Impossible，比较后端鉴权与前端隐藏之间的差异。'
        ],
        observe: '若你的 DVWA 版本没有该模块，请以右侧四层攻略为准，不要为了练习而修改源码里的权限判断。'
      },
      open_redirect: {
        module: 'Open HTTP Redirect', path: 'vulnerabilities/open_redirect/', level: 'High（本卷对应层） → 其他层',
        task: '在本地 DVWA 开放重定向模块，观察跳转目标参数如何被拼接、校验与限制。',
        checks: [
          '打开本地 DVWA → Open HTTP Redirect，从 High 层开始（本卷攻略对应的层级）。',
          '对照本关右侧 High 层攻略，在本地靶场观察跳转参数中“必须包含站内文件”的限制如何影响跳转结果。',
          '再查看其他层级的实现，比较白名单、相对路径映射与提示页等修复方式。'
        ],
        observe: '任何跳转目标都必须来自白名单或站内映射；不要让用户输入直接决定 Location。'
      },
      api: {
        module: 'API', path: 'vulnerabilities/api/', level: 'Low → Impossible',
        task: '在本地 DVWA 的 API 模块（部分版本可能未启用），观察旧版本接口、字段绑定与健康检查接口的权限边界。',
        checks: [
          '打开本地 DVWA → API，查看页面展示的接口版本、健康检查路径与文档。',
          '对照本关 Low 层攻略，在本地靶场观察旧版本接口与当前版本接口的返回差异。',
          '切换层级或阅读 Impossible 实现，记录字段白名单、DTO 绑定、版本下线与接口鉴权的作用。'
        ],
        observe: '若你的 DVWA 版本没有 API 模块，可用右侧四层攻略做对照阅读，或改在 PortSwigger API testing 本地实验练习。'
      },
      cryptography: {
        module: 'Cryptography', path: 'vulnerabilities/cryptography/', level: 'Medium（本卷对应层） → 其他层',
        task: '在本地 DVWA 密码学模块，观察明文编码、重复密钥 XOR 与 AES 加密模式带来的差异。',
        checks: [
          '打开本地 DVWA → Cryptography，从 Medium 层开始（本卷攻略对应层级），阅读页面提供的源码与提示。',
          '对照本关右侧 Medium 层攻略，在本地靶场观察密文块与 ECB 模式的独立加密特征。',
          '切换到 High / Impossible，记录随机 nonce、认证加密与安全 KDF 如何改变攻击面。'
        ],
        observe: '编码不是加密；哈希需要加盐和慢算法；对称加密优先使用带认证的模式（如 AES-GCM）并避免 nonce 复用。'
      }
    }
  };
})();
