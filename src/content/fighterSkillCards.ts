/**
 * 全角色技能速查卡数据表（纯数据模块，零 DOM 依赖，供本地选角界面与 Codex 选角大厅共同复用）
 */

export interface FighterSkillCard {
  id: string;
  roleTag: string;
  difficulty: 1 | 2 | 3;
  normal: string;
  skill1: string;
  skill2: string;
  skill3: string;
  tip: string;
}

const CARDS: Record<string, FighterSkillCard> = {
  shiqi_young: {
    id: 'shiqi_young',
    roleTag: '拾刀爆发',
    difficulty: 3,
    normal: '3A：平刺→斜上挑飞→弧形下劈（拾刀后触发带霸体的强化瞬刺）',
    skill1: '1技·掷刃：命中回手，打空插地。靠近短刀按普攻可直接向刀突刺',
    skill2: '2技·疾步突进：高速前冲（无刀也可用，可冲过地上短刀瞬间捡刀）',
    skill3: '3技·刀分裂：消耗4豆，身前分裂5把灵刃排阵齐射横扫全场',
    tip: '看到「瞬刺」就按普攻，也可以走过短刀，保留强化普攻 5 秒。',
  },
  goudie_puppy: {
    id: 'goudie_puppy',
    roleTag: '狂暴全能',
    difficulty: 1,
    normal: '5A：前扑→甩尾→狂爪连挠→扑倒→强力击飞',
    skill1: '1技·召唤歪瓜丸子：上下双线召两只兄弟冲锋咬击，Z轴覆盖极广',
    skill2: '2技·尾巴缠绕：甩尾抓取（可破霸体），抓中死死缠住强控',
    skill3: '3技·红眼狂暴：4豆猩红爆发，进入9秒红眼狂暴（提速+增伤+霸体+双倍CD冷却）',
    tip: '新手首选：2技破霸体抓中后接1技叫兄弟，满4豆直接变身红眼追着暴打！',
  },
  waigua_puppy: {
    id: 'waigua_puppy',
    roleTag: '外挂冰控',
    difficulty: 2,
    normal: '5A：复用狗爹5段小狗连招（前扑→甩尾→狂挠→扑倒→击飞）',
    skill1: '1技·外挂：随机三选一「无敌2.2s / 瞬身敌人身后 / 加速5s」（CD 5.5s）',
    skill2: '2技·寒冰哈气（前摇14帧）：向前方哈出寒冰冷气，3段高伤并减速3.5秒（CD 4.8s）',
    skill3: '3技·召唤冰柱：4豆召唤巨型冰柱从天而降砸落冰爆并强力减速',
    tip: '整活拉扯：开局先按1技抽外挂，2技哈气减速后走位风筝拉满！',
  },
  wanzi_puppy: {
    id: 'wanzi_puppy',
    roleTag: '重推混战',
    difficulty: 1,
    normal: '5A：复用狗爹5段小狗连招（前扑→甩尾→狂挠→扑倒→击飞）',
    skill1: '1技·推雪球（前摇14帧）：推出越滚越大的旋转雪球，4段碾压推人并轻微减速',
    skill2: '2技·尾巴缠绕：破霸体甩尾抓取强控，没抓中无后续',
    skill3: '3技·打成一团：4豆召唤狗爹与歪瓜合扑卷起漫画烟尘团4段狂揍轰飞',
    tip: '版边压制：远距离推雪球封路逼替身，抓到破绽直接开3技三兄弟群殴！',
  },
  haha_puppy: {
    id: 'haha_puppy',
    roleTag: '霸体二段',
    difficulty: 2,
    normal: '5A：前3A套狗爹 → 4A高速转圈 → 5A自己转晕（期间霸体！）',
    skill1: '1技·吐口水（前摇14帧）：发射高速口水弹，命中造成水花伤害并轻微减速',
    skill2: '2技·前扑二段：扑中直接破霸体抓取；扑空自动解锁3.5秒「2技②大尾前扫」',
    skill3: '3技·口水蓄力炮：4豆口中蓄力轰出贯通全场超粗高压水柱炮并减速',
    tip: '反打高手：别怕2技扑空，看对手上来抓后摇时立刻点亮「2技②」甩尾反杀！',
  },
  gouye_puppy: {
    id: 'gouye_puppy',
    roleTag: '滚球裂地',
    difficulty: 2,
    normal: '5A：前3A套狗爹 → 4A抓取上天 → 5A空中落地重砸冲击波',
    skill1: '1技·团球滚撞：蜷成高速旋转毛球自带霸体，滚动期间可自由控2.5D方向',
    skill2: '2技·前扑二段：复用哈哈条件二段（扑中抓取 / 扑空解锁二段大尾前扫）',
    skill3: '3技·裂地轰击：4豆双环重击，结束后地面留7秒小裂痕，敌人踩到持续扣血',
    tip: '立体追击：用1技滚球拐弯追Z轴错位，大招留裂痕封锁对手落脚点！',
  },
  goujun_bear: {
    id: 'goujun_bear',
    roleTag: '防反召唤',
    difficulty: 3,
    normal: '5A：前3A套狗爹 → 4A遁地最多2秒(无敌潜行) → 5A破土顶飞',
    skill1: '1技·帽子吸入：放大蓝帽产生旋涡，把前方敌人吸进帽口绞杀吐飞',
    skill2: '2技·帽子格挡：举帽展开护盾免疫非抓取伤害，单次格挡回1豆并反震对手',
    skill3: '3技·召唤狗家军：4豆召唤8只大军冲锋 + 3只AI精锐小狗留场作战9秒',
    tip: '战术大师：用4A遁地和2技帽子防反骗招攒豆，开出狗家军3打1围殴！',
  },
  naiwa_frog: {
    id: 'naiwa_frog',
    roleTag: '太极回血',
    difficulty: 2,
    normal: '4A：太极推掌 → 大肚皮一顶 → 蛙跳压踩 → 粉红长舌抽飞',
    skill1: '1技·弹力大肚皮：前段鼓肚格挡回1豆 → 后段「嘭!」360°弹力震飞周围',
    skill2: '2技·长舌吸奶：超远距粉红青蛙舌拉回敌人，并回复自己520血量（CD 7.5s）',
    skill3: '3技·奶蛙魔性大笑：4豆捂肚癫狂大笑3段范围音波+减速+首段命中回750血（附笑瘫倒放）',
    tip: '快乐续航：血量不健康就用2技长舌吸一口，满4豆开声音放3技体验精神攻击！',
  },
  xiaoheizi_kun: {
    id: 'xiaoheizi_kun',
    roleTag: '铁山篮球',
    difficulty: 2,
    normal: '4A：胯下运球 → 转身背运 → 指尖转球挑飞 → 背带裤滑步暴扣',
    skill1: '1技·铁山靠：第4至15帧带霸体的招牌侧肩高速猛撞，撞飞对手并扫地',
    skill2: '2技·只因篮球（前摇14帧）：向前拍出高速弹跳篮球，最多命中3次并扫地',
    skill3: '3技·鸡你太美：4豆聚光灯舞台落下，唱跳Rap篮球3段范围连击，铁山靠收尾',
    tip: '丝滑连招：2技扔出篮球封路起手 → 霸体1技铁山靠撞飞 → 接4A暴扣或开舞台大招！',
  },
  bohe_cat: {
    id: 'bohe_cat',
    roleTag: '冲锋旋风',
    difficulty: 1,
    normal: '4A：喵爪前扑 → 疾步连挠 → 尾旋挑飞 → 疾风头槌冲撞',
    skill1: '1技·薄荷飞弹冲锋：第3至16帧霸体，化作薄荷风箭超高速直线猛冲2段撞飞',
    skill2: '2技·猫耳回旋斩：前中段霸体化作小风团边冲边3段吸附连斩，冲刺期间可控方向',
    skill3: '3技·薄荷龙卷风：消耗4豆，前61帧无敌，化身巨型龙卷风一路狂卷（可自由操控方向）4段卷飞！',
    tip: '莽夫最爱：1技霸体强行前冲起手 → 2技旋风拐弯追击 → 满4豆直接变身龙卷风推平全场！',
  },
  sikong_thunder: {
    id: 'sikong_thunder',
    roleTag: '雷霆强化A',
    difficulty: 2,
    normal: '4A：奔雷直拳 → 雷霆罚肘 → 天雷上勾 → 落雷劈地（放技能即得远距强化天雷掌！）',
    skill1: '1技·奔雷疾：化作青蓝雷霆高速突进自带霸体，命中回豆并立刻解锁强化天雷掌',
    skill2: '2技·狂雷击（前摇14帧）：轰出高速爆裂球状闪电2段强力击退，并立刻解锁强化天雷掌',
    skill3: '3技·雷霆万钧：4豆升空化身雷霆之王3段全屏天雷轰炸，落地进入5.5秒雷霆觉醒态！',
    tip: '走A连招：1技奔雷突进 → 秒接强化A → 2技狂雷击退 → 再接强化A，满4豆开大化身雷电法王！',
  },
  taidi_panda: {
    id: 'taidi_panda',
    roleTag: '竹牢霸体',
    difficulty: 2,
    normal: '5A：平推掌 → 上挑掌 → 熊猫猛撞击退 → 跃空重砸扫地 → 冲天上勾挑飞',
    skill1: '1技·翠竹困敌：高速掷出翠竹长枪，命中敌人后原地生出交叉竹牢死死困住敌人（CD 6.8s）',
    skill2: '2技·炸气霸体：主动爆发周身翠金真气震飞近身敌人，并开启3.7秒持续霸体（CD 9.4s）',
    skill3: '3技·竹林连斩：消耗4豆，唤出大片翠绿竹林高速穿梭5段连斩，巨型十字竹斩终结轰飞！',
    tip: '控场硬刚：1技飞竹远程定身困住敌人 → 冲上前打满5A，被近身直接2技炸气开霸体反打！',
  },
  prototype: {
    id: 'prototype',
    roleTag: '白盒测试',
    difficulty: 1,
    normal: '4A：基础四段普攻测试链',
    skill1: '1技：基础飞行道具测试',
    skill2: '2技：基础霸体突进测试',
    skill3: '3技：基础4豆爆发测试',
    tip: '用于验证底层物理与判定框的通用白盒模板。',
  },
};

export function getFighterSkillCard(id: string): FighterSkillCard {
  return CARDS[id] ?? CARDS.prototype;
}

export function formatDifficultyStars(level: 1 | 2 | 3): string {
  return '★'.repeat(level) + '☆'.repeat(3 - level);
}