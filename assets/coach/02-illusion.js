/* 第二章 · 幻术剧场 · 新手求助 */
(function () {
  const C = window.GAME_COACH;

  C.xss_r = {
    recon: {
      steps: [
        '先抓关键词：“反射型”。它和“存储型”的区别不在输入框长什么样，而在于恶意内容会不会被服务器保存下来。',
        '看链接：服务器只是把当前请求里的参数原样拼进本次响应页面，脚本并不落库；所以攻击者需要把构造好的 URL 发给受害者点开。',
        '选 B：藏在单次请求的响应中，需要诱导受害者访问构造好的链接。'
      ],
      analysis: [
        '观察点：输入出现在响应 HTML 的哪个位置？是否被保存到数据库或文件？',
        '判断依据：本次请求的参数直接回显在页面里，响应只影响访问该链接的浏览器。',
        '结论：反射型 XSS 是一次性的，需要社工诱导点击；不落库，也不只存在于攻击者本地。'
      ],
      wrong: {
        0: '选 A 描述的是存储型 XSS。反射型 payload 不会被存进数据库，它只存在于当前请求的响应页面中。',
        2: '选 C 把影响范围缩小到了攻击者自己的浏览器。反射型 XSS 的目标恰恰是让受害者打开构造好的链接，在受害者浏览器里执行。',
        3: '选 D 把 XSS 和上传文件混在一起。反射型 XSS 不需要上传图片，只要页面把参数原样拼进 HTML 就可能触发。'
      }
    },
    exploit: {
      steps: [
        'Low 层把 name 原样拼进 <pre>Hello {name}</pre> 并返回给浏览器。要让浏览器执行脚本，需要让输入变成 HTML 标签或事件属性。',
        '直接注入脚本标签：<script>alert(document.cookie)</script>；如果 script 被拦截，可以尝试事件属性，如 <img src=x onerror=alert(1)>。',
        '把 payload 填进 name 输入框并发送。观察模拟器检测到脚本、并读出 document.cookie 的反馈。'
      ],
      analysis: [
        '先判断输出上下文：name 被放在 <pre> 标签内，属于 HTML 文本上下文，可以闭合后注入标签。',
        '选择 payload：<script> 最直接；若过滤了 script，可用 <img onerror> 等事件属性触发。',
        '验证目标：题目要求读取 document.cookie，所以 payload 里应包含 document.cookie 或至少验证脚本能执行。'
      ],
      errors: [
        '只写了 alert(1) 或普通文字：没有形成 HTML 标签，浏览器只会把它当文字显示，不会执行。',
        '用了中文全角尖括号或引号：HTML 标签必须使用英文半角 < > 和 " 或 \'。',
        '标签没有正确闭合，如 <script>alert(1)：部分写法可能仍能执行，但容易被过滤或解析异常；请写完整 <script>...</script>。',
        '想通过 Cookie 读取但写的不是 document.cookie：本关模拟会识别 document.cookie；写 alert(1) 也被接受，但读不到 Cookie。'
      ]
    },
    defense: {
      steps: [
        '先问：反射型 XSS 的根因是“不可信输入被当成 HTML/JS 解析”。所以修复必须发生在输出到 HTML 的那一刻。',
        '按上下文编码：htmlspecialchars() 把 < > & " \' 变成实体；再叠加 CSP 限制脚本来源，并用 HttpOnly 让脚本读不到 Cookie。',
        '选 B：输出前用 htmlspecialchars() 做上下文编码，并配合 CSP 与 HttpOnly Cookie。'
      ],
      analysis: [
        '排除客户端黑名单：在 JS 里删 <script> 属于客户端过滤，可被绕过，而且攻击者根本不受你的页面 JS 控制。',
        '抓住根因：输出编码在服务端/模板层完成，确保输入只作为文字显示，不再成为标签。',
        '叠加纵深防御：CSP 让漏网脚本难以执行或外带数据；HttpOnly 降低 Cookie 被读取的损失。'
      ],
      wrong: {
        0: '选 A 在 JS 里用正则删 <script>，既可以被事件属性、大小写、嵌套等绕过，又属于客户端过滤，无法保护服务端输出。',
        2: '选 C 限制 GET 和参数长度只影响请求形式，攻击者仍可构造较短的 payload 并用 GET 注入；长度限制不是输出编码。',
        3: '选 D 把页面文字改成英文与安全无关，攻击者照样能注入 HTML 标签和脚本。'
      }
    }
  };

  C.xss_s = {
    recon: {
      steps: [
        '先对比反射型：反射型只在“某个人点开某条链接”时触发；存储型会把内容写进数据库、留言板、昵称或日志。',
        '一旦入库，之后每个访问该页面的用户都会加载并执行这段脚本，不需要再单独诱导每个人点击。',
        '选 B：恶意内容被保存在服务器端，任何访问该页面的用户都会执行，无需专门诱导点击。'
      ],
      analysis: [
        '观察点：用户输入是被直接输出，还是先保存到服务端再展示给其他人？',
        '判断依据：每次页面渲染数据库里的内容时都会重新触发脚本，影响面是持久化的。',
        '结论：存储型 XSS 危害更大，因为它可以自动扩散到所有访问者，包括管理员。'
      ],
      wrong: {
        0: '选 A 说存储型 XSS 不需要输入。它仍然需要攻击者提交一次恶意输入，只是这次输入会被保存下来，影响之后所有访问者。',
        2: '选 C 误以为数据库会自动执行 JavaScript。数据库只负责存储字符串，脚本是在浏览器渲染页面时被解析执行的。',
        3: '选 D 把影响范围缩小到管理员。存储型 XSS 会随着留言、昵称等展示给所有访问者，普通用户同样会中招。'
      }
    },
    exploit: {
      steps: [
        '目标是在留言板署名（name）字段提交一段会执行的 HTML/JS。Low 层不过滤；High 层会删除 script 标签，所以可以用事件属性。',
        '可直接提交 <script>alert(1)</script>；想绕过 script 黑名单可用 <img src=x onerror=alert(1)>。DVWA 还常以重定向为目标：<script>window.location="//example.test"</script>。',
        '填入输入框并发送，观察“留言墙已保存”和第一位、第二位访客都触发脚本的模拟反馈。'
      ],
      analysis: [
        '先判断存储位置：提交内容会被写入留言板并展示给后续访客，属于持久化输出。',
        '选择 payload：script 标签或事件属性都可；High 层禁用了 script，用 img/svg 的 onerror/onload 常量。',
        '理解影响：模拟器会展示两次访客访问都中招，说明无需逐个诱导点击。'
      ],
      errors: [
        '只提交普通文字：留言会被保存但不会执行，页面只是把它当文字显示。',
        '使用了被 High 层过滤的 <script>：仍可尝试事件属性（如 <img src=x onerror=alert(1)>），更不容易被黑名单拦住。',
        '标签属性拼写/引号错误：如把 onerror 写成 onerror= 后缺少表达式，或使用中文引号，导致属性不成立。',
        '想触发重定向却写错对象：应写 window.location 或 location；只写 example.test 不会让页面跳转。'
      ]
    },
    defense: {
      steps: [
        '先找根因：存储型 XSS 的问题不在“存”，而在“渲染输出时没有编码”。所以入库和出库都要处理，但输出编码是核心。',
        '具体做法：name 与 message 等所有回显字段都按输出上下文编码；入库用预处理语句防 SQL 注入；再用 CSP 作最后一道保险。',
        '选 B。只过滤 message 或只让管理员可见，都不能覆盖所有输出位置与访问者。'
      ],
      analysis: [
        '观察点：留言板会在哪些位置输出用户内容？name、message、时间、头像等都可能成为注入点。',
        '判断依据：任何未编码的用户内容直接拼进 HTML 都会成为 XSS 入口，不只是 message 一个字段。',
        '结论：输出编码 + 预处理 + CSP，才是同时防 XSS 与 SQL 注入的完整组合。'
      ],
      wrong: {
        0: '选 A 只对 message 使用 strip_tags()，既漏掉了 name 等其他字段，也可能被标签/事件属性绕过；strip_tags 不能替代按上下文的输出编码。',
        2: '选 C 把留言板改成只有管理员能看，只是缩小访问面，管理员仍会中招，并没有修复漏洞；而且这牺牲了正常业务功能。',
        3: '选 D 限制每条留言 100 字，短 payload（如 <script>alert(1)</script>）完全放得下，长度限制不能阻止 XSS。'
      }
    }
  };

  C.xss_d = {
    recon: {
      steps: [
        '先抓关键词：“DOM 型”。它完全发生在浏览器端，不需要服务器响应里出现恶意脚本。',
        '观察点：JavaScript 从哪里取数据（location、referrer、postMessage 等），又要写到哪里（document.write、innerHTML、eval 等）。',
        '选 B：浏览器端 JavaScript 把 URL 等不可信数据写入 DOM（如 document.write、innerHTML）时。'
      ],
      analysis: [
        '观察点：前端 JS 是否读取了 location.hash、location.search 等不可信来源，并通过危险 sink 写入页面？',
        '判断依据：服务端响应可能完全正常，payload 根本没到服务器，是由浏览器端 JS 在本地拼出的 HTML/脚本。',
        '结论：DOM 型 XSS 的注入点在客户端代码里，所以服务端 WAF 往往看不到 payload。'
      ],
      wrong: {
        0: '选 A 描述的是 SQL 注入的服务端拼接，DOM 型 XSS 与数据库查询无关。',
        2: '选 C 描述的是存储型 XSS 的常见入口。DOM 型 XSS 不需要数据库参与，在浏览器端读取 URL 并写入 DOM 时就会发生。',
        3: '选 D 混淆了 Cookie 设置与 DOM 注入。DOM 型 XSS 的关键是 JS 把不可信数据写入 document.write/innerHTML 等危险 sink。'
      }
    },
    exploit: {
      steps: [
        'High 层服务端只允许 default 取 French / English / German / Spanish 四个值，且只检查服务器收到的参数。',
        '浏览器不会把 URL 中 # 后面的片段发给服务器：把合法的 English 放在前面，再把 payload 放到 # 后面，服务端只看到 English。',
        '在 default 输入框里填：English#<script>alert(1)</script>，然后发送。客户端 JS 会读取完整 location.href 并把 # 后的内容写进页面。'
      ],
      analysis: [
        '先定位数据来源：High 层服务端只校验 default，但客户端 JS 读取的是完整地址（含 hash）。',
        '利用差异：URL 的 # 片段不会发送给服务器，因此服务端白名单校验通过；但客户端还能读到它。',
        '构造输入：前半段写合法值 English，后半段 #<script>alert(1)</script> 作为片段注入 document.write。'
      ],
      errors: [
        '把 payload 直接写在 # 前面：它会被发给服务器，白名单校验失败并被拦截。',
        '没有写 #：服务端会收到完整 payload，触发白名单拒绝。',
        '把合法值写成 French/Chinese 之外的自造词：服务端只接受 French / English / German / Spanish 四个合法值，建议用 English。',
        '# 后面只有普通文字：片段里需要有可执行 HTML 标签或事件属性，如 <script>alert(1)</script> 或 <img src=x onerror=alert(1)>。'
      ]
    },
    defense: {
      steps: [
        'DOM 型 XSS 的根因是使用了危险的 sink：document.write、innerHTML 等会把字符串当 HTML 解析。',
        '安全做法是改用安全 sink：textContent、createElement + textContent，把数据当文本写入；同时对可接受的取值做合法值白名单校验。',
        '选 B。只替换 script、改成 iframe、只检查 location.search 都不能从机制上解决问题。'
      ],
      analysis: [
        '先识别危险 sink：document.write、innerHTML、eval、setTimeout(字符串) 等都会把数据当代码/HTML 解析。',
        '改成安全 API：textContent、createElement、setAttribute 中只接收文本或受控属性。',
        '再加白名单：语言下拉框只接受固定的四个值，不能读啥写啥。'
      ],
      wrong: {
        0: '选 A 继续用 document.write，只把 script 字符串替换为空。事件属性、大小写、嵌套写法都能绕过，而且 document.write 本身就是危险 sink。',
        2: '选 C 把页面改成 iframe 嵌入，并没有改变 DOM 写入逻辑；同源 iframe 里照样能执行脚本，属于换壳不换根因。',
        3: '选 D 只检查 location.search 不检查 location.hash，恰恰放过了本题利用的 # 片段入口；只要数据来自 location，就必须按不可信处理。'
      }
    }
  };

  C.javascript = {
    recon: {
      steps: [
        '先看 Low 层源码：generate_token() 和校验逻辑都写在页面 JavaScript 里，用户可以在浏览器控制台里直接读取、调用甚至改写。',
        '安全边界不能在用户完全控制的环境里：无论 MD5 还是 rot13 都只是客户端计算，用户可以自己算出或改掉 token。',
        '选 B：校验逻辑完全在客户端，用户可以读取、计算甚至直接改写 token。'
      ],
      analysis: [
        '观察点：token 在哪里生成？在哪里比对？如果都在浏览器里，用户能否修改或绕过？',
        '判断依据：浏览器代码和 DOM 都在用户控制之下，客户端校验只能用于体验优化。',
        '结论：真正的校验、授权与令牌签发必须由服务端完成。'
      ],
      wrong: {
        0: '选 A 把问题归到 MD5 长度。即使换成更长的哈希，生成与校验仍在浏览器里，用户照样可以自己计算或改写 token。',
        2: '选 C 混淆传输安全与客户端校验。HTTPS 保护链路，但用户本来就能看到并修改自己浏览器里的 JS 和表单。',
        3: '选 D 认为 rot13 位移量太小是根因。rot13 是编码不是加密，问题不在位移量，而在于整个校验逻辑暴露在客户端。'
      }
    },
    exploit: {
      steps: [
        'Low 层的目标是提交短语 success。页面会生成 token = md5(rot13(phrase))，并且 token 需要和当前 Phrase 同步。',
        '第一步：把 Phrase 输入框改成 success。第二步：点击控制台里的 generate_token()（或按回车运行），让页面重新计算并写入 token。第三步：提交表单。',
        '如果提示 token 不匹配，检查 Phrase 是否已经是 success 且运行过 generate_token()；改完 Phrase 后不重新生成是新手最常见的失败原因。'
      ],
      analysis: [
        '先读页面源码：generate_token() 读取 Phrase，计算 md5(rot13(phrase))，再写入隐藏 token。',
        '理解校验：提交时页面比较输入 token 和当前短语算出的 token 是否一致，所以两者必须同步。',
        '操作顺序：改短语 → 运行 generate_token() → 提交；也可直接观察控制台输出来确认 token 已更新。'
      ],
      errors: [
        '只把 Phrase 改成 success，却忘了运行 generate_token()：token 仍是旧短语的哈希，提交会不匹配。',
        '手动填了一个自己算的 token，但没有和当前短语同步：页面会在提交时重新计算并比对，值对不上就会失败。',
        'Phrase 拼写错误（如 sucess、Success）：目标短语是小写 success，必须完全一致。',
        '运行 generate_token() 后又被其他操作覆盖了 Phrase：请保持 Phrase 为 success，再按一次 generate_token() 后立即提交。'
      ]
    },
    defense: {
      steps: [
        '先明确安全边界：只要逻辑和数据下发到浏览器，用户就能读、改、重放。混淆、哈希、隐藏字段都不能当作安全校验。',
        '正确做法是服务端负责真正的校验与令牌签发：客户端可以做即时提示，但敏感判断必须由服务端根据会话和一次性令牌完成。',
        '选 B：可以同时用于即时提示，但真正的校验、授权与令牌签发必须在服务端完成。'
      ],
      analysis: [
        '排除客户端加固：混淆代码、md5/sha256、把 token 放隐藏 input，都无法阻止用户打开控制台操作。',
        '抓住核心：任何安全判断都要问“决定权在谁手里”。服务端校验才有意义。',
        '设计正确流程：服务端生成一次性、可过期的随机令牌并绑定会话，提交时在服务端原子校验。'
      ],
      wrong: {
        0: '选 A 依赖 JS 混淆，但混淆只增加阅读成本，用户仍可在控制台调试、替换函数或直接伪造请求；这不是安全边界。',
        2: '选 C 把 token 放进隐藏 input，只能对普通用户隐藏，查看页面源码或开发者工具就能看到并修改。',
        3: '选 D 把 MD5 换成 SHA-256 仍是在客户端算哈希；用户可以直接用页面函数算出正确值或绕过校验，问题不在算法。'
      }
    }
  };

  C.csp = {
    recon: {
      steps: [
        '先回忆 CSP 是什么：它通过响应头告诉浏览器“只允许加载/执行哪些来源的脚本、图片等资源”。',
        'CSP 是纵深防御：能降低 XSS 的影响，但配置过宽（通配符、unsafe-inline、不可信 CDN、JSONP 等）仍可被绕过；它也不能代替输出编码。',
        '选 B：CSP 限制页面可加载/执行哪些资源，是降低 XSS 影响的纵深防御，不能替代输出编码。'
      ],
      analysis: [
        '观察点：CSP 的哪些指令限制脚本来源（script-src）、默认来源（default-src）与对象（object-src）？',
        '判断依据：CSP 是浏览器执行的白名单策略，不是数据库访问控制，也不是“配置了就绝对没有 XSS”。',
        '结论：CSP 是重要防线，但必须和输出编码、上下文转义配合使用。'
      ],
      wrong: {
        0: '选 A 把 CSP 当成绝对安全。若策略过宽、使用 unsafe-inline、nonce 复用或允许用户可控的 CDN/JSONP，XSS 仍可能发生；而且 CSP 不修复输出编码缺失。',
        2: '选 C 把 CSP 误认为数据库访问控制。CSP 作用在浏览器端，控制页面能加载/执行哪些资源，和数据库权限无关。',
        3: '选 D 误以为 CSP 只拦图片。最有价值的恰恰是 script-src 等指令对脚本来源、内联脚本和对象的限制。'
      }
    },
    exploit: {
      steps: [
        '当前响应头：Content-Security-Policy: script-src \'self\' https://cdn.arena.test。浏览器执行脚本要同时过两关：来源在名单内，且 MIME 是 JavaScript。',
        '逐个看四个候选：内联脚本没有 unsafe-inline，被拦；cdn.arena.test/notes.txt 虽是白名单源，但 MIME 是 text/plain，被拒；evil.example 不在白名单；cdn.arena.test/lib.js 来源和 MIME 都符合。',
        '选 B（cdn.arena.test/lib.js，Content-Type: application/javascript），点击“加载选中的脚本”验证。'
      ],
      analysis: [
        '先看 script-src 白名单：\'self\' 与 https://cdn.arena.test。',
        '再筛来源：内联脚本没有 nonce/hash/unsafe-inline 被拦；evil.example 不在白名单直接出局。',
        '最后看 MIME：同在白名单的 notes.txt 返回 text/plain，浏览器不会作为脚本执行；只有 lib.js（application/javascript）能通过。'
      ],
      errors: [
        '选 A 内联脚本：策略没有 unsafe-inline，也没有 nonce/hash，<script>alert(1)</script> 会被 CSP 拦截。',
        '选 C cdn.arena.test/notes.txt：虽然来源命中白名单，但 MIME 是 text/plain，浏览器拒绝执行非 JavaScript 类型的文件。',
        '选 D evil.example/x.js：来源不在 script-src 白名单中，请求会被 CSP 直接阻止。',
        '只看了来源、没看 MIME：白名单源上的文件不一定都是 JS，服务器必须返回可执行的 JavaScript MIME 类型。'
      ]
    },
    defense: {
      steps: [
        '先看哪些策略过宽：unsafe-inline、通配符 *、https://*、data: 都会把大量不可信脚本放进来，削弱甚至架空 CSP。',
        '稳健策略应默认拒绝（default-src \'self\'），每次请求生成随机 nonce，配合 strict-dynamic 管理可信脚本链，并用 object-src \'none\'、base-uri \'self\' 收紧注入面。',
        '选 B：default-src \'self\'; script-src \'self\' \'nonce-每次请求随机生成\' \'strict-dynamic\'; object-src \'none\'; base-uri \'self\'。'
      ],
      analysis: [
        '排除宽松策略：只要出现 unsafe-inline 或通配符，就等于给攻击者留下了绕过入口。',
        '最小权限原则：default-src \'self\' 默认拒绝，script-src 用每次随机 nonce 只放行可信脚本。',
        '附加限制：object-src \'none\'、base-uri \'self\' 防止 Flash/对象注入与 base 标签劫持。'
      ],
      wrong: {
        0: '选 A 同时用了 unsafe-inline 和通配符 *，等于允许内联脚本与任意来源脚本，CSP 基本失去防护意义。',
        2: '选 C 的 default-src * 允许所有来源，等于没有设置白名单，任何外部脚本和资源都能加载。',
        3: '选 D 的 script-src https://* data: 允许任意 HTTPS 站点与 data: 脚本，攻击者可以在自己控制的 HTTPS 站点托管恶意 JS，极易绕过。'
      }
    }
  };
})();
