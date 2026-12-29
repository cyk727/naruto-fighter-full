/**
 * 全 11 角色开场/KO 专属彩蛋互动台词库（纯数据模块，零 DOM 依赖）
 * - 命中特定 CP / 兄弟 / 梗图宿敌组合时弹出双人专属互喷气泡
 * - 其余对局弹出角色招牌个性化台词
 */

interface BanterPair {
  a: string;
  b: string;
  lineA: string;
  lineB: string;
  winA: string;
  winB: string;
}

const SPECIAL_PAIRS: readonly BanterPair[] = [
  {
    a: 'goudie_puppy',
    b: 'waigua_puppy',
    lineA: '歪瓜！今天不许再偷偷开挂！',
    lineB: '哥，这叫科技与狠活，怎么能叫挂？',
    winA: '开挂也打不过你狗爹，老实罚站！',
    winB: '外挂一开，谁也不爱，哥承让啦～',
  },
  {
    a: 'goudie_puppy',
    b: 'wanzi_puppy',
    lineA: '丸子别滚雪球了，来切磋两招！',
    lineB: '好咧狗爹！看我三兄弟抱团大法！',
    winA: '小丸子雪球滚得还不够圆啊！',
    winB: '嘻嘻，大雪球碾压成功！',
  },
  {
    a: 'xiaoheizi_kun',
    b: 'naiwa_frog',
    lineA: '你也是练习两年半的？',
    lineB: '鹅哈哈哈哈哈哈哈笑死本蛙了！',
    winA: '练习两年半，专治魔性大笑！',
    winB: '鹅哈哈哈！运球运到蛙肚皮上啦！',
  },
  {
    a: 'sikong_thunder',
    b: 'xiaoheizi_kun',
    lineA: '敬肘不吃吃罚肘！雷霆之力懂不懂？',
    lineB: '这球我练了两年半，可不怕你的肘！',
    winA: '以雷霆击碎篮球！哈哈哈！',
    winB: '背带裤闪避罚肘，鸡你太美拿下！',
  },
  {
    a: 'sikong_thunder',
    b: 'bohe_cat',
    lineA: '小猫崽子，挡得住我的雷霆万钧吗？',
    lineB: '哼！本薄荷龙卷风把你电弧全吹散！',
    winA: '风助雷势，这局雷霆之王笑纳了！',
    winB: '吹飞大叔！薄荷猫猫天下第一！',
  },
  {
    a: 'goujun_bear',
    b: 'goudie_puppy',
    lineA: '狗爹，看看谁才是狗家军真老大！',
    lineB: '好小子，还敢带帽子跟本爹叫板！',
    winA: '狗家军全员出击，稳稳拿下！',
    winB: '红眼一开，小狗全给我立正！',
  },
  {
    a: 'haha_puppy',
    b: 'gouye_puppy',
    lineA: '狗爷别团成球撞我，我吐你一脸口水！',
    lineB: '哈哈你转晕之前先吃我一记裂地！',
    winA: '哈哈哈！高压口水炮真解气！',
    winB: '滚球拐弯专治转圈圈！',
  },
  {
    a: 'shiqi_young',
    b: 'sikong_thunder',
    lineA: '短刃也能斩雷霆，请赐教！',
    lineB: '少年好胆识，先接我一招奔雷疾！',
    winA: '刀光快过闪电，承让了！',
    winB: '小友刀法凌厉，可惜雷霆更胜一筹！',
  },
  {
    a: 'bohe_cat',
    b: 'naiwa_frog',
    lineA: '这只黄胖蛙怎么一直在怪笑呀？',
    lineB: '鹅哈哈哈哈小蓝猫别过来吹风啊！',
    winA: '哼，再也不许对着本猫怪笑了！',
    winB: '太极肚皮稳如泰山，鹅哈哈哈！',
  },
  {
    a: 'waigua_puppy',
    b: 'wanzi_puppy',
    lineA: '丸子，猜猜我这把外挂抽什么？',
    lineB: '管你抽什么，先吃我一个大雪球！',
    winA: '天命欧皇，瞬身背后拿下！',
    winB: '兄弟切磋，丸子大获全胜！',
  },
  {
    a: 'taidi_panda',
    b: 'sikong_thunder',
    lineA: '听说你雷电很凶？尝尝我的竹林连斩！',
    lineB: '胖熊猫，看你的竹子抗不抗劈！',
    winA: '翠竹避雷针，泰迪稳稳拿下！',
    winB: '竹林也挡不住雷霆万钧！',
  },
  {
    a: 'taidi_panda',
    b: 'goujun_bear',
    lineA: '熊熊碰熊猫，今天比比谁更圆润！',
    lineB: '我有蓝帽子和狗家军，怕你不成？',
    winA: '竹牢一关，小狗全被困外面啦！',
    winB: '熊熊大获全胜，帽子果然更强！',
  },
  {
    a: 'taidi_panda',
    b: 'naiwa_frog',
    lineA: '功夫熊猫对太极奶蛙，请赐教！',
    lineB: '鹅哈哈哈哈胖熊猫快别扔竹子戳我肚皮！',
    winA: '炸气开霸体，笑声完全吹不动我！',
    winB: '鹅哈哈哈！竹子全被大肚皮弹飞啦！',
  },
  {
    a: 'maodie',
    b: 'bohe_cat',
    lineA: '小蓝猫，把你的薄荷小鱼干也交出来！',
    lineB: '哼！哪来的圆头橘恶霸，看本猫把你吹飞！',
    winA: '猫猫德比我赢了，饭碗和小鱼干都是我的！',
    winB: '哼哼，薄荷龙卷风专治护食大橘！',
  },
  {
    a: 'maodie',
    b: 'goudie_puppy',
    lineA: '哈——！这碗猫粮归我，狗子离远点！',
    lineB: '嘿！一只橘猫也敢在狗爹面前耍横？',
    winA: '红眼又怎样？敢碰我饭碗照样吃一爪！',
    winB: '猫狗大战还是狗爹胜，小圆头乖乖让碗！',
  },
  {
    a: 'maodie',
    b: 'naiwa_frog',
    lineA: '吵死了黄胖蛙，再怪笑我就对着你三连哈！',
    lineB: '鹅哈哈哈哈哈圆头猫护碗的样子好可爱啊！',
    winA: '终于安静了，本猫继续安心干饭！',
    winB: '鹅哈哈哈！长舌头连碗带猫一起卷走！',
  },
  {
    a: 'maodie',
    b: 'taidi_panda',
    lineA: '胖熊猫别过来，你的竹子和我这碗饭没得换！',
    lineB: '嘿嘿，干饭王碰干饭王，先比试两招再开饭！',
    winA: '今天谁才是第一干饭王，心里有数了吧？',
    winB: '竹牢困住大橘，这顿饭归泰迪啦！',
  },
  {
    a: 'jingen',
    b: 'shiqi_young',
    lineA: '短刃很快，但你能同时盯住我与镜影吗？',
    lineB: '影子再多，真正出刀的只有一柄，请指教！',
    winA: '双镰合斩，你跟错影子了。',
    winB: '拾刃破影，还是我的短刀更快一步！',
  },
  {
    a: 'jingen',
    b: 'sikong_thunder',
    lineA: '雷光耀眼，正适合映出我的影子。',
    lineB: '装神弄鬼的小子，一记雷霆万钧全给你劈散！',
    winA: '雷电劈中的，只是我留下的镜影罢了。',
    winB: '雷霆之下无处遁影，敬肘不吃吃罚肘！',
  },
  {
    a: 'jingen',
    b: 'maodie',
    lineA: '别瞪我，刚才路过你碗边的是影子。',
    lineB: '哈——！不管本体还是影子，靠近饭碗照拍不误！',
    winA: '断月收镰，你的饭碗我还你。',
    winB: '影子也不许碰我饭碗，圆头恶霸守碗成功！',
  },
  {
    a: 'jingen',
    b: 'goudie_puppy',
    lineA: '红眼很凶，可惜扑空的次数越多破绽越大。',
    lineB: '少在狗爹面前晃悠，两只小狗一块把你影子和人全咬住！',
    winA: '断月斩落，连红眼也追不上换影。',
    winB: '管你几个影子，狗爹红眼一开统统咬穿！',
  },
  {
    a: 'ck_sword',
    b: 'shiqi_young',
    lineA: '一柄短刃如何敌我周身四剑？请出招！',
    lineB: '剑多不代表更快，先接我这记飞刀再说！',
    winA: '剑阵合围，你的短刃已无处可逃。',
    winB: '拾刃突进，穿过剑阵只在一瞬之间！',
  },
  {
    a: 'ck_sword',
    b: 'jingen',
    lineA: '镰影重重，正好用来试我御剑双形态！',
    lineB: '你御你的剑，我斩我的月，看谁先破招。',
    winA: '万剑归宗，镜影也被四剑阵尽数看穿。',
    winB: '太虚巨剑前摇太长，我已经换影到你身后了。',
  },
  {
    a: 'ck_sword',
    b: 'sikong_thunder',
    lineA: '雷霆万钧？且看我太虚巨剑劈开雷云！',
    lineB: '好个御剑少年，吃我一记天雷看看你剑阵稳不稳！',
    winA: '以剑破雷，这局剑修承让了！',
    winB: '四把飞剑全被雷霆震飞，雷霆之王笑纳了！',
  },
  {
    a: 'goudie_adult',
    b: 'goudie_puppy',
    lineA: '小家伙，看看未来的你刀法练到了什么火候。',
    lineB: '哇！成年后的我好帅！但先吃我一招红眼狂暴！',
    winA: '收敛锋芒、进退自如，这才叫真正的狗爹。',
    winB: '嘿嘿！哪怕长大了我还是幼年更莽更猛！',
  },
  {
    a: 'goudie_adult',
    b: 'shiqi_young',
    lineA: '同样使短刃，今天比比谁的折返突袭更快！',
    lineB: '这股老练的刀意……狗爹前辈，请赐教！',
    winA: '好快的拾刃，可惜我的乱舞先封了你的退路。',
    winB: '前辈的绕敌绝影阵真惊人，险胜半招！',
  },
  {
    a: 'goudie_adult',
    b: 'waigua_puppy',
    lineA: '歪瓜，都长大了还整天想着抽外挂？',
    lineB: '成年狗爹也挡不住我瞬身背后加寒冰哈气！',
    winA: '别耍花招了，老老实实练基本功去。',
    winB: '欧皇附体，连成年狗爹都被我风筝啦！',
  },
  {
    a: 'goudie_adult',
    b: 'ck_sword',
    lineA: '御剑飞天？正好用我的绕敌画圈试试你剑阵的破绽！',
    lineB: '这位前辈步伐如苍狼奔雷，四剑阵绝不敢大意！',
    winA: '贴身折返乱舞，再玄妙的剑阵也来不及展开。',
    winB: '以四剑锁苍狼，险险接住这记绝影环！',
  },
  {
    a: 'goudie_prince',
    b: 'goudie_adult',
    lineA: '昔年仗短刃快意江湖，如今披龙袍御五剑——来试试吧！',
    lineB: '哈哈！没想到未来的我真当上了太子，看刀！',
    winA: '三层龙纹已成，昔日快刀终究胜不过皇室御剑。',
    winB: '太子架子太大，还是我这套折返乱舞更灵活！',
  },
  {
    a: 'goudie_prince',
    b: 'goudie_puppy',
    lineA: '幼时的我呀，别光顾着喊兄弟，好好看本宫如何御剑！',
    lineB: '哇塞金冠大袍子！等我长大也要这么威风！',
    winA: '三道镇地剑痕收尾，小家伙记得勤练基本功。',
    winB: '汪！太子哥哥的五把剑也挡不住我的红眼狂暴！',
  },
  {
    a: 'goudie_prince',
    b: 'ck_sword',
    lineA: '你也懂御剑？且看本宫五剑御守对你的四剑诛仙阵！',
    lineB: '好尊贵的龙纹剑气！请太子殿下亮剑！',
    winA: '三皇共斩破阵，皇室剑道略胜一筹！',
    winB: '四剑诛仙阵险胜五剑御守，承让了太子殿下！',
  },
  {
    a: 'goudie_prince',
    b: 'shiqi_young',
    lineA: '少年刀客，能接住本宫三道镇地剑痕吗？',
    lineB: '纵是皇室龙纹剑，我的短刃照样一穿而过！',
    winA: '御剑加身，攻守兼备，你已无隙可乘。',
    winB: '拾刃瞬刺破盾，太子殿下承让了！',
  },
];

const DEFAULT_INTRO: Record<string, string> = {
  shiqi_young: '短刃出鞘，请指教！',
  goudie_puppy: '兄弟们，准备看狗爹开红眼！',
  waigua_puppy: '先声明啊，我这可不是外挂！',
  wanzi_puppy: '滚个大雪球请你吃～',
  haha_puppy: '哈哈哈！看我转晕你！',
  gouye_puppy: '团成毛球，全速冲撞！',
  goujun_bear: '帽子已就位，狗家军待命！',
  naiwa_frog: '太极起手，准备听蛙笑吧～',
  xiaoheizi_kun: '练习两年半，唱跳Rap篮球！',
  maodie:'进了你家，就是我家。',
  bohe_cat: '哼！别惹生气的薄荷猫猫！',
  sikong_thunder: '以雷霆，击碎黑暗！',
  jingen: '你盯着我，还是盯着我的影子？',
  taidi_panda: '翠竹在手，炸气霸体，泰迪参上！',
  ck_sword: '剑诀起，四剑环身——请指教！',
  goudie_adult: '短刃出鞘，苍狼折返——请赐教！',
  goudie_prince: '龙纹御剑，三印待发——请亮招！',
};

const DEFAULT_WIN: Record<string, string> = {
  shiqi_young: '拾刃归鞘，胜负已分。',
  goudie_puppy: '汪！狗爹的红眼无人能挡！',
  waigua_puppy: '纯手法，绝对没开科技！',
  wanzi_puppy: '三兄弟齐心，轻松拿捏！',
  haha_puppy: '哈哈哈哈太好玩啦！',
  gouye_puppy: '地面都裂开了，服不服？',
  goujun_bear: '帽子防反，狗家军大胜！',
  naiwa_frog: '鹅哈哈哈哈哈哈哈！！',
  xiaoheizi_kun: '只因你太美～收工！',
  maodie:'碗放下，人可以走了。',
  bohe_cat: '哼哼，龙卷风横扫全场 :3',
  sikong_thunder: '雷霆之王，敬肘不吃吃罚肘！',
  jingen: '刀收了，影子也该回来了。',
  taidi_panda: '竹林连斩收工！该啃根竹子休息啦～',
  ck_sword: '收剑归鞘，胜负已分。',
  goudie_adult: '折返收刀，承让了。',
  goudie_prince: '宝剑归鞘，胜负已定。',
};

function findPair(id1: string, id2: string): { pair: BanterPair; swapped: boolean } | null {
  for (const pair of SPECIAL_PAIRS) {
    if (pair.a === id1 && pair.b === id2) return { pair, swapped: false };
    if (pair.a === id2 && pair.b === id1) return { pair, swapped: true };
  }
  return null;
}

export function getIntroBanter(p1Id: string, p2Id: string): [string, string] {
  const hit = findPair(p1Id, p2Id);
  if (hit) {
    return hit.swapped
      ? [hit.pair.lineB, hit.pair.lineA]
      : [hit.pair.lineA, hit.pair.lineB];
  }
  return [
    DEFAULT_INTRO[p1Id] ?? '决斗开始！',
    DEFAULT_INTRO[p2Id] ?? '放马过来！',
  ];
}

export function getVictoryBanter(winnerId: string, loserId: string): string {
  const hit = findPair(winnerId, loserId);
  if (hit) {
    return hit.swapped ? hit.pair.winB : hit.pair.winA;
  }
  return DEFAULT_WIN[winnerId] ?? '承让了！';
}
