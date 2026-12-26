/* 破壁者 · DVWA 闯关录 —— 基础配置
   内容依据上传的 DVWA-master 源码包：19 个漏洞模块、4 个难度层级与帮助文档。 */
window.GAME_DATA = {
  meta: {
    title: '破壁者',
    subtitle: 'DVWA 攻防闯关录',
    tagline: '19 座关卡，76 层攻略，57 次试炼。把每一次“原来如此”，锻成一枚防御符文。',
    disclaimer: '本作是纯本地、纯前端的模拟演练，不连接任何真实目标。所有“破防”均为教学演示，请仅在获授权的 DVWA 实验环境中练习。',
    storageKey: 'dvwa_breaker_quest_v1',
    stepXp: { recon: 20, exploit: 50, defense: 30 }
  },
  ranks: [
    { min: 0, name: '见习侦探', en: 'NOVICE DETECTIVE', desc: '刚在案发现场捡到一枚会说话的指纹。' },
    { min: 300, name: '线索追踪者', en: 'CLUE CHASER', desc: '已经能看见输入与代码之间那道缝。' },
    { min: 750, name: '手法还原师', en: 'METHOD READER', desc: '会读源码，也会读凶手设下的过滤器。' },
    { min: 1250, name: '防线布置者', en: 'TRAP SETTER', desc: '开始习惯用白名单和参数化思考问题。' },
    { min: 1900, name: '首席安全侦探', en: 'CHIEF DETECTIVE', desc: '十九份卷宗归一，攻防已成一体。' }
  ],
  regions: [
    {
      id: 'injection',
      no: '01',
      name: '注入矿洞',
      en: 'THE INJECTION MINE',
      glyph: '注',
      accent: '#e7a45c',
      accentRgb: '231,164,92',
      motto: '凡输入，皆指令？——把数据还给数据。',
      desc: '矿洞里回荡着数据库、系统命令与文件流的回声。这里的敌人只有一个：把用户输入当成代码的坏习惯。'
    },
    {
      id: 'illusion',
      no: '02',
      name: '幻术剧场',
      en: 'THE ILLUSION THEATER',
      glyph: '幻',
      accent: '#b49bff',
      accentRgb: '180,155,255',
      motto: '眼见不为实——浏览器只相信它被喂给的代码。',
      desc: '台词在浏览器里变成脚本，规则书被悄悄撕开一角。你要学会分辨：哪些是内容，哪些是会被执行的“咒语”。'
    },
    {
      id: 'identity',
      no: '03',
      name: '认证高塔',
      en: 'THE AUTH TOWER',
      glyph: '证',
      accent: '#70b8e8',
      accentRgb: '112,184,232',
      motto: '证明你是你——但别只靠一串可数的门牌号。',
      desc: '高塔的闸门记性不好：口令可以慢慢猜，会话编号可以数，验证码只查第一步，改密请求也不问来路。'
    },
    {
      id: 'access',
      no: '04',
      name: '权限回廊',
      en: 'THE ACCESS GALLERY',
      glyph: '权',
      accent: '#69d3b0',
      accentRgb: '105,211,176',
      motto: '菜单藏起来不算锁，每个入口都要问一句“你是谁”。',
      desc: '回廊里挂着无数扇门。有的只把门牌摘掉，有的只锁了前门——而 API 与 Cookie 往往是那扇没上锁的侧门。'
    },
    {
      id: 'vault',
      no: '05',
      name: '机关密室',
      en: 'THE ARCANE VAULT',
      glyph: '密',
      accent: '#f07d6c',
      accentRgb: '240,125,108',
      motto: '规则、字段与密文——真正的机关藏在细节里。',
      desc: '跳转箭头会拐弯，文档字段会越权，密文块可以像积木一样拼接。终局之门后，是密码学与架构的合奏。'
    }
  ],
  stages: []
};
