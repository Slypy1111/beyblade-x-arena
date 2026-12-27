import type {
  BeyType,
  PartDefinition,
  PartLine,
  RatchetKind,
  SpinDirection,
  SvgSilhouette,
  TipGeometry,
  TypeColorToken,
} from './types.js';

function typeColor(t: BeyType): TypeColorToken {
  switch (t) {
    case 'ATTACK':
      return 'attack-cyan';
    case 'DEFENSE':
      return 'defense-emerald';
    case 'STAMINA':
      return 'stamina-amber';
    case 'BALANCE':
      return 'balance-crimson';
  }
}

function bladeSil(t: BeyType): SvgSilhouette {
  switch (t) {
    case 'ATTACK':
      return 'blade-attack';
    case 'DEFENSE':
      return 'blade-defense';
    case 'STAMINA':
      return 'blade-stamina';
    case 'BALANCE':
      return 'blade-balance';
  }
}

interface BladeRow {
  id: string;
  mold: string;
  line: Extract<PartLine, 'BX' | 'BX_EXPAND' | 'UX'>;
  type: BeyType;
  spin?: SpinDirection;
  weight: number;
  collab?: boolean;
  en: string;
  ja: string;
  zhCN: string;
  zhHK: string;
  zhTW: string;
  th?: string;
  codes: string[];
  extra?: string[];
}

const ATLAS_BLADES: readonly BladeRow[] = [
  // Standard BX / UX / X-Over blades from photographer atlas
  { id: 'bx19-rhino-horn', mold: 'blade:rhino-horn', line: 'BX', type: 'DEFENSE', weight: 32.8, en: 'Rhino Horn', ja: 'ライノホーン', zhCN: '犀牛号角', zhHK: '犀牛號角', zhTW: '犀牛號角', th: 'ไรโน ฮอร์น', codes: ['BX-19'] },
  { id: 'bx00-dranzer-spiral', mold: 'blade:dranzer-spiral', line: 'BX', type: 'BALANCE', weight: 27.9, en: 'Dranzer Spiral', ja: 'ドランザースパイラル', zhCN: '烈焰朱雀', zhHK: '烈焰飛鳳', zhTW: '烈焰飛鳳', th: 'ดแรนเซอร์ สไปรัล', codes: ['BX-00'], extra: ['朱雀', 'X-Over'] },
  { id: 'bx00-driger-slash', mold: 'blade:driger-slash', line: 'BX', type: 'BALANCE', weight: 28.4, en: 'Driger Slash', ja: 'ドライガースラッシュ', zhCN: '银牙白虎', zhHK: '銀牙烈虎', zhTW: '銀牙烈虎', th: 'ไดรเกอร์ สแลช', codes: ['BXG-04', 'BX-00'], extra: ['白虎', 'X-Over'] },
  { id: 'bx00-draciel-shield', mold: 'blade:draciel-shield', line: 'BX', type: 'DEFENSE', weight: 28.1, en: 'Draciel Shield', ja: 'ドラシエルシールド', zhCN: '青铜玄武', zhHK: '玄武重盾', zhTW: '青銅玄武', th: 'ดราซีล ชีลด์', codes: ['BXG-11', 'BX-00'], extra: ['玄武', 'X-Over'] },
  { id: 'bx00-dragoon-storm', mold: 'blade:dragoon-storm', line: 'BX', type: 'ATTACK', spin: 'LEFT', weight: 29.0, en: 'Dragoon Storm', ja: 'ドラグーンストーム', zhCN: '暴风战龙', zhHK: '青龍旋風', zhTW: '暴風戰龍', th: 'ดรากูน สตอร์ม', codes: ['BXG-12', 'BXG-22'], extra: ['25周年', 'X-Over'] },
  { id: 'bx00-storm-pegasis', mold: 'blade:storm-pegasis', line: 'BX', type: 'ATTACK', weight: 30.2, en: 'Storm Pegasis', ja: 'ストームペガシス', zhCN: '烈风天马', zhHK: '烈風天馬', zhTW: '烈風天馬', th: 'สตอร์ม เพกาซัส', codes: ['BXG-12', 'BXG-47'], extra: ['天馬', 'X-Over'] },
  { id: 'bx00-victory-valkyrie', mold: 'blade:victory-valkyrie', line: 'BX', type: 'ATTACK', weight: 31.4, en: 'Victory Valkyrie', ja: 'ビクトリーヴァルキリー', zhCN: '胜利武神', zhHK: '勝利武神', zhTW: '勝利武神', th: 'วิกตอรี วัลคีรี', codes: ['BXG-12'], extra: ['25周年', 'X-Over'] },
  { id: 'bx00-xeno-xcalibur', mold: 'blade:xeno-xcalibur', line: 'BX', type: 'ATTACK', weight: 32.2, en: 'Xeno Xcalibur', ja: 'ゼノエクスカリバー', zhCN: '异界圣剑', zhHK: '異界聖劍', zhTW: '異界聖劍', th: 'ซีโน เอ็กซ์คาลิเบอร์', codes: ['BXG-13'], extra: ['聖劍', 'X-Over'] },
  { id: 'bx00-lightning-ldragos', mold: 'blade:lightning-ldragos', line: 'BX', type: 'ATTACK', spin: 'LEFT', weight: 33.4, en: 'Lightning L-Drago', ja: 'ライトニングエルドラゴ', zhCN: '雷霆魔龙', zhHK: '雷霆魔龍', zhTW: '雷霆魔龍', th: 'ไลท์นิง แอลดราโก', codes: ['BXG-07'], extra: ['左迴轉', 'X-Over'] },
  { id: 'bx00-storm-spriggan', mold: 'blade:storm-spriggan', line: 'BX', type: 'BALANCE', weight: 32.0, en: 'Storm Spriggan', ja: 'ストームスプリガン', zhCN: '暴风巨神', zhHK: '暴風巨神', zhTW: '暴風巨神', th: 'สตอร์ม สปริกแกน', codes: ['BXG-21'], extra: ['巨神', 'X-Over'] },
  { id: 'bx24-wyvern-gale', mold: 'blade:wyvern-gale', line: 'BX', type: 'STAMINA', weight: 32.1, en: 'Wyvern Gale', ja: 'ワイバーンゲイル', zhCN: '飞龙狂风', zhHK: '飛龍狂風', zhTW: '飛龍疾風', th: 'ไวเวิร์น เกล', codes: ['BX-24', 'UX-07'] },
  { id: 'bx16-viper-tail', mold: 'blade:viper-tail', line: 'BX', type: 'STAMINA', weight: 34.4, en: 'Viper Tail', ja: 'ヴァイパーテイル', zhCN: '毒蛇灵尾', zhHK: '毒蛇靈尾', zhTW: '毒蛇靈尾', th: 'ไวเปอร์ เทล', codes: ['BX-16', 'BX-35'] },
  { id: 'bx27-sphinx-cowl', mold: 'blade:sphinx-cowl', line: 'BX', type: 'DEFENSE', weight: 32.7, en: 'Sphinx Cowl', ja: 'スフィンクスカウル', zhCN: '斯芬克斯', zhHK: '獅身人面', zhTW: '斯芬克斯', th: 'สฟิงซ์ คาวล์', codes: ['BX-27', 'UX-07'] },
  { id: 'bx00-tusk-mammoth', mold: 'blade:tusk-mammoth', line: 'BX', type: 'BALANCE', weight: 31.6, en: 'Tusk Mammoth', ja: 'タスクマンモス', zhCN: '猛犸长牙', zhHK: '猛獁長牙', zhTW: '猛獁長牙', th: 'ทัสก์ แมมมอธ', codes: ['BX-48', 'BXG-32'] },
  { id: 'bx00-ptera-swing', mold: 'blade:ptera-swing', line: 'BX', type: 'STAMINA', weight: 32.4, en: 'Ptera Swing', ja: 'プテラスイング', zhCN: '翼龙波动', zhHK: '翼龍波動', zhTW: '翼龍波動', th: 'เทอรา สวิง', codes: ['UX-10'] },
  { id: 'bx00-phoenix-feather', mold: 'blade:phoenix-feather', line: 'BX', type: 'ATTACK', weight: 33.4, en: 'Phoenix Feather', ja: 'フェニックスフェザー', zhCN: '凤凰炎羽', zhHK: '鳳凰炎羽', zhTW: '鳳凰炎羽', th: 'ฟีนิกซ์ เฟเธอร์', codes: ['UX-12', 'BX-00'] },
  { id: 'bx39-shelter-drake', mold: 'blade:shelter-drake', line: 'BX', type: 'BALANCE', weight: 32.8, en: 'Shelter Drake', ja: 'シェルタードレイク', zhCN: '神护魔龙', zhHK: '神護魔龍', zhTW: '神護魔龍', th: 'เชลเตอร์ เดรก', codes: ['BX-39'] },
  { id: 'bx37-bear-scratch', mold: 'blade:bear-scratch', line: 'BX', type: 'ATTACK', weight: 29.8, en: 'Bear Scratch', ja: 'ベアスクラッチ', zhCN: '狂熊锐爪', zhHK: '狂熊銳爪', zhTW: '狂熊銳爪', th: 'แบร์ สแครตช์', codes: ['BX-37'] },
  { id: 'bx44-tricerapress', mold: 'blade:tricerapress', line: 'BX', type: 'DEFENSE', weight: 36.2, en: 'Tricera Press', ja: 'トリケラプレス', zhCN: '三角龙压', zhHK: '三角龍壓', zhTW: '三角龍壓', th: 'ไตรเซรา เพรส', codes: ['BX-44'] },
  { id: 'bx45-samurai-calibur', mold: 'blade:samurai-calibur', line: 'BX', type: 'BALANCE', weight: 36.5, en: 'Samurai Calibur', ja: 'サムライカリバー', zhCN: '武士圣剑', zhHK: '武士聖劍', zhTW: '武士聖劍', th: 'ซามูไร คาลิเบอร์', codes: ['BX-45'] },
  { id: 'bx46-goat-tackle', mold: 'blade:goat-tackle', line: 'BX', type: 'DEFENSE', weight: 33.8, en: 'Goat Tackle', ja: 'ゴートタックル', zhCN: '凶羊截击', zhHK: '兇羊截擊', zhTW: '兇羊截擊', th: 'โกท แท็กเกิล', codes: ['BXG-40'] },
  { id: 'cx11-gill-shark', mold: 'blade:gill-shark', line: 'BX', type: 'ATTACK', weight: 34.1, en: 'Gill Shark', ja: 'ギルシャーク', zhCN: '猎鲨鳃刃', zhHK: '獵鯊鰓刃', zhTW: '獵鯊鰓刃', th: 'กิลล์ ชาร์ก', codes: ['CX-11'] },
  { id: 'ux18-mummy-curse', mold: 'blade:mummy-curse', line: 'UX', type: 'DEFENSE', weight: 36.4, en: 'Mummy Curse', ja: 'マミーカース', zhCN: '木乃伊诅咒', zhHK: '木乃伊詛咒', zhTW: '木乃伊詛咒', th: 'มัมมี เคิร์ส', codes: ['UX-18'] },
  { id: 'ux17-meteor-dragoon', mold: 'blade:meteor-dragoon', line: 'UX', type: 'ATTACK', spin: 'LEFT', weight: 37.8, en: 'Meteor Dragoon', ja: 'メテオドラグーン', zhCN: '陨石青龙', zhHK: '隕石青龍', zhTW: '隕石青龍', th: 'เมเทโอ ดรากูน', codes: ['UX-17'] },
  { id: 'bx50-aero-circle', mold: 'blade:aero-circle', line: 'BX', type: 'STAMINA', weight: 34.0, en: 'Aero Circle', ja: 'エアロサークル', zhCN: '苍穹圆环', zhHK: '蒼穹圓環', zhTW: '蒼穹圓環', th: 'แอโร เซอร์เคิล', codes: ['BX-50'] },
  { id: 'ux21-wyvern-hover', mold: 'blade:wyvern-hover', line: 'UX', type: 'STAMINA', weight: 35.6, en: 'Wyvern Hover', ja: 'ワイバーンホバー', zhCN: '飞龙翱翔', zhHK: '飛龍翱翔', zhTW: '飛龍翱翔', th: 'ไวเวิร์น โฮเวอร์', codes: ['UX-21'] },

  // Collab Blades (Transformers, Marvel, Star Wars, Jurassic World — explicitly requested!)
  { id: 'collab-optimus-prime', mold: 'blade:optimus-prime', line: 'BX', type: 'ATTACK', weight: 33.8, collab: true, en: 'Optimus Prime', ja: 'オプティマスプライム', zhCN: '擎天柱', zhHK: '柯柏文', zhTW: '柯博文', th: 'ออพติมัส ไพรม์', codes: ['BXG-36'], extra: ['Transformers', '變形金剛'] },
  { id: 'collab-megatron', mold: 'blade:megatron', line: 'BX', type: 'BALANCE', weight: 33.6, collab: true, en: 'Megatron', ja: 'メガトロン', zhCN: '威震天', zhHK: '麥加登', zhTW: '密卡登', th: 'เมกะทรอน', codes: ['BXG-36'], extra: ['Transformers', '變形金剛'] },
  { id: 'collab-optimus-primal', mold: 'blade:optimus-primal', line: 'BX', type: 'ATTACK', weight: 35.2, collab: true, en: 'Optimus Primal', ja: 'オプティマスプライマル', zhCN: '擎天圣', zhHK: '金剛王', zhTW: '金剛王', th: 'ออพติมัส ไพรมอล', codes: ['BXG-37'], extra: ['Transformers', '變形金剛'] },
  { id: 'collab-starscream', mold: 'blade:starscream', line: 'BX', type: 'STAMINA', weight: 32.4, collab: true, en: 'Starscream', ja: 'スタースクリーム', zhCN: '红蜘蛛', zhHK: '星星叫', zhTW: '天王星', th: 'สตาร์สครีม', codes: ['BXG-37'], extra: ['Transformers', '變形金剛'] },
  { id: 'collab-iron-man', mold: 'blade:iron-man', line: 'BX', type: 'DEFENSE', weight: 32.5, collab: true, en: 'Iron Man', ja: 'アイアンマン', zhCN: '钢铁侠', zhHK: '鐵甲奇俠', zhTW: '鋼鐵人', th: 'ไอรอนแมน', codes: ['BXG-29'], extra: ['Marvel', '漫威'] },
  { id: 'collab-thanos', mold: 'blade:thanos', line: 'BX', type: 'DEFENSE', weight: 32.4, collab: true, en: 'Thanos', ja: 'サノス', zhCN: '灭霸', zhHK: '魁隆', zhTW: '薩諾斯', th: 'ธานอส', codes: ['BXG-29'], extra: ['Marvel', '漫威'] },
  { id: 'collab-venom', mold: 'blade:venom', line: 'BX', type: 'ATTACK', weight: 34.4, collab: true, en: 'Venom', ja: 'ヴェノム', zhCN: '毒液', zhHK: '毒魔', zhTW: '猛毒', th: 'เวนอม', codes: ['BXG-30'], extra: ['Marvel', '漫威'] },
  { id: 'collab-spider-man', mold: 'blade:spider-man', line: 'BX', type: 'STAMINA', weight: 32.2, collab: true, en: 'Spider-Man', ja: 'スパイダーマン', zhCN: '蜘蛛侠', zhHK: '蜘蛛俠', zhTW: '蜘蛛人', th: 'สไปเดอร์แมน', codes: ['BXG-30'], extra: ['Marvel', '漫威'] },
  { id: 'collab-darth-vader', mold: 'blade:darth-vader', line: 'BX', type: 'DEFENSE', weight: 32.8, collab: true, en: 'Darth Vader', ja: 'ダース・ベイダー', zhCN: '达斯维达', zhHK: '黑武士', zhTW: '達斯維達', th: 'ดาร์ธ เวเดอร์', codes: ['BXG-33'], extra: ['Star Wars', '星際大戰'] },
  { id: 'collab-luke-skywalker', mold: 'blade:luke-skywalker', line: 'BX', type: 'DEFENSE', weight: 32.6, collab: true, en: 'Luke Skywalker', ja: 'ルーク・スカイウォーカー', zhCN: '卢克天行者', zhHK: '天行者路克', zhTW: '路克天行者', th: 'ลุค สกายวอล์กเกอร์', codes: ['BXG-33'], extra: ['Star Wars', '星際大戰'] },
  { id: 'collab-din-djarin', mold: 'blade:din-djarin', line: 'BX', type: 'BALANCE', weight: 33.4, collab: true, en: 'Din Djarin (Mandalorian)', ja: 'ディン・ジャリン', zhCN: '丁贾伦', zhHK: '曼達洛人 丁賈林', zhTW: '曼達洛人 丁賈林', th: 'ดิน จาริน', codes: ['BXG-34'], extra: ['Mandalorian', 'Star Wars'] },
  { id: 'collab-moff-gideon', mold: 'blade:moff-gideon', line: 'BX', type: 'BALANCE', weight: 33.1, collab: true, en: 'Moff Gideon', ja: 'モフ・ギデオン', zhCN: '吉迪恩总督', zhHK: '吉迪恩星區長', zhTW: '吉迪恩總督', th: 'มอฟฟ์ กิเดียน', codes: ['BXG-34'], extra: ['Star Wars'] },
  { id: 'collab-jurassic-trex', mold: 'blade:jurassic-trex', line: 'BX', type: 'ATTACK', weight: 35.8, collab: true, en: 'T-Rex (Jurassic)', ja: 'T-レックス', zhCN: '霸王龙 (侏罗纪)', zhHK: '暴龍 (侏羅紀聯名)', zhTW: '暴龍 (侏羅紀聯名)', th: 'ทีเร็กซ์', codes: ['BXG-40'], extra: ['Jurassic', '侏罗纪联名套装'] },
  { id: 'collab-jurassic-spino', mold: 'blade:jurassic-spino', line: 'BX', type: 'ATTACK', weight: 34.9, collab: true, en: 'Spinosaurus (Jurassic)', ja: 'スピノサウルス', zhCN: '棘龙 (侏罗纪)', zhHK: '棘龍 (侏羅紀聯名)', zhTW: '棘龍 (侏羅紀聯名)', th: 'สไปโนซอรัส', codes: ['BXG-41'], extra: ['Jurassic', '侏罗纪联名套装'] },
  { id: 'collab-jurassic-mosa', mold: 'blade:jurassic-mosa', line: 'BX', type: 'STAMINA', weight: 33.5, collab: true, en: 'Mosasaurus (Jurassic)', ja: 'モササウルス', zhCN: '沧龙 (侏罗纪)', zhHK: '滄龍 (侏羅紀聯名)', zhTW: '滄龍 (侏羅紀聯名)', th: 'โมซาซอรัส', codes: ['BXG-40'], extra: ['Jurassic', '侏罗纪联名套装'] },
  { id: 'collab-jurassic-quetz', mold: 'blade:jurassic-quetz', line: 'BX', type: 'BALANCE', weight: 33.2, collab: true, en: 'Quetzalcoatlus (Jurassic)', ja: 'ケツァルコアトルス', zhCN: '风神翼龙 (侏罗纪)', zhHK: '羽蛇神翼龍 (侏羅紀聯名)', zhTW: '風神翼龍 (侏羅紀聯名)', th: 'เควตซัลโคแอตลัส', codes: ['BXG-41'], extra: ['Jurassic', '侏罗纪联名套装'] },
];

interface CxChipRow {
  id: string;
  mold: string;
  line: 'CX' | 'CX_EXPAND';
  type: BeyType;
  collab?: boolean;
  en: string;
  ja: string;
  zhCN: string;
  zhHK: string;
  zhTW: string;
  th?: string;
  codes: string[];
}

const ATLAS_CX_CHIPS: readonly CxChipRow[] = [
  { id: 'cx-chip-rhino', mold: 'cx-chip:rhino', line: 'CX', type: 'DEFENSE', en: 'Rhino Chip', ja: 'ライノ チップ', zhCN: '犀牛核心', zhHK: '犀牛晶片', zhTW: '犀牛晶片', th: 'ไรโน ชิป', codes: ['CX-05'] },
  { id: 'cx-chip-fox', mold: 'cx-chip:fox', line: 'CX', type: 'ATTACK', en: 'Fox Chip', ja: 'フォックス チップ', zhCN: '妖狐核心', zhHK: '妖狐晶片', zhTW: '妖狐晶片', th: 'ฟ็อกซ์ ชิป', codes: ['CX-06'] },
  { id: 'cx-chip-whale', mold: 'cx-chip:whale', line: 'CX', type: 'BALANCE', en: 'Whale Chip', ja: 'ホエール チップ', zhCN: '战鲸核心', zhHK: '戰鯨晶片', zhTW: '戰鯨晶片', th: 'เวล ชิป', codes: ['CX-08'] },
  { id: 'cx-chip-wolf', mold: 'cx-chip:wolf', line: 'CX', type: 'STAMINA', en: 'Wolf Chip', ja: 'ウルフ チップ', zhCN: '战狼核心', zhHK: '戰狼晶片', zhTW: '銀狼晶片', th: 'วูล์ฟ ชิป', codes: ['CX-10'] },
  { id: 'cx-chip-knight', mold: 'cx-chip:knight', line: 'CX_EXPAND', type: 'DEFENSE', en: 'Knight Chip', ja: 'ナイト チップ', zhCN: '骑士核心', zhHK: '騎士晶片', zhTW: '騎士晶片', th: 'ไนท์ ชิป', codes: ['CX-14'] },
  { id: 'cx-chip-ragna', mold: 'cx-chip:ragna', line: 'CX_EXPAND', type: 'ATTACK', en: 'Ragna Chip', ja: 'ラグナ チップ', zhCN: '邪神核心', zhHK: '邪神晶片', zhTW: '邪神晶片', th: 'แร็กนา ชิป', codes: ['CX-15'] },
  { id: 'cx-chip-unicorn', mold: 'cx-chip:unicorn', line: 'CX_EXPAND', type: 'BALANCE', en: 'Unicorn Chip', ja: 'ユニコーン チップ', zhCN: '独角核心', zhHK: '獨角晶片', zhTW: '獨角晶片', th: 'ยูนิคอร์น ชิป', codes: ['CX-17'] },
  { id: 'cx-chip-croc', mold: 'cx-chip:croc', line: 'CX_EXPAND', type: 'ATTACK', en: 'Croc Chip', ja: 'クロック チップ', zhCN: '鳄鱼核心', zhHK: '鱷魚晶片', zhTW: '鱷魚晶片', th: 'คร็อก ชิป', codes: ['CX-19'] },
  { id: 'cx-chip-eva01', mold: 'cx-chip:eva01', line: 'CX', type: 'ATTACK', collab: true, en: 'EVA-01 Chip', ja: 'エヴァ初号機 チップ', zhCN: '初号机核心', zhHK: '初號機晶片', zhTW: '初號機晶片', th: 'เอวา-01 ชิป', codes: ['BXG-57'] },
  { id: 'cx-chip-eva02', mold: 'cx-chip:eva02', line: 'CX', type: 'ATTACK', collab: true, en: 'EVA-02 Chip', ja: 'エヴァ2号機 チップ', zhCN: '二号机核心', zhHK: '二號機晶片', zhTW: '二號機晶片', th: 'เอวา-02 ชิป', codes: ['BXG-57'] },
  { id: 'cx-chip-eva00', mold: 'cx-chip:eva00', line: 'CX', type: 'DEFENSE', collab: true, en: 'EVA-00 Chip', ja: 'エヴァ零号機 チップ', zhCN: '零号机核心', zhHK: '零號機晶片', zhTW: '零號機晶片', th: 'เอวา-00 ชิป', codes: ['BXG-57'] },
  { id: 'cx-chip-tiga', mold: 'cx-chip:tiga', line: 'CX_EXPAND', type: 'BALANCE', collab: true, en: 'Ultraman Tiga Chip', ja: 'ウルトラマンティガ チップ', zhCN: '迪迦核心', zhHK: '迪加晶片', zhTW: '迪卡晶片', th: 'อุลตร้าแมน ทีก้า ชิป', codes: ['BXG-70'] },
];

const ATLAS_CX_MAINS: readonly PartDefinition[] = [
  {
    id: 'cx06-main-brush',
    canonicalMoldId: 'cx-main:brush',
    line: 'CX',
    category: 'CX_MAIN_BLADE',
    beyType: 'ATTACK',
    spinDirection: 'RIGHT',
    weightGrams: 30.8,
    providesSlots: ['BLADE_BODY', 'MAIN_BLADE'],
    requiresSlots: ['LOCK_CHIP', 'ASSIST_BLADE', 'RATCHET', 'BIT'],
    pairwiseExclusions: [],
    ratchetConstraint: 'ANY',
    aliases: {
      en: 'Brush (Fox Brush)',
      ja: 'ブラッシュ',
      zhCN: '主刃凶尾',
      zhHK: '主刃兇尾',
      zhTW: '主刃兇尾 (妖狐)',
      th: 'บรัช',
      shortCodes: ['Brush'],
      productCodes: ['CX-06'],
      extraAliases: ['妖狐凶尾', '凶尾主刃'],
    },
    svgSpec: { silhouette: 'cx-main-ring', prongCount: 9, typeColorToken: 'attack-cyan', accentColorToken: 'fox-ivory', spinDirection: 'RIGHT' },
  },
  {
    id: 'cx10-main-hunt',
    canonicalMoldId: 'cx-main:hunt',
    line: 'CX',
    category: 'CX_MAIN_BLADE',
    beyType: 'STAMINA',
    spinDirection: 'RIGHT',
    weightGrams: 31.4,
    providesSlots: ['BLADE_BODY', 'MAIN_BLADE'],
    requiresSlots: ['LOCK_CHIP', 'ASSIST_BLADE', 'RATCHET', 'BIT'],
    pairwiseExclusions: [],
    ratchetConstraint: 'ANY',
    aliases: {
      en: 'Hunt (Wolf Hunt)',
      ja: 'ハント',
      zhCN: '主刃狩猎',
      zhHK: '主刃狩獵',
      zhTW: '主刃狩獵 (戰狼)',
      th: 'ฮันต์',
      shortCodes: ['Hunt'],
      productCodes: ['CX-10'],
      extraAliases: ['战狼狩猎', '狩猎主刃'],
    },
    svgSpec: { silhouette: 'cx-main-ring', prongCount: 6, typeColorToken: 'stamina-amber', accentColorToken: 'wolf-teal', spinDirection: 'RIGHT' },
  },
  {
    id: 'cx12-main-flare',
    canonicalMoldId: 'cx-main:flare',
    line: 'CX',
    category: 'CX_MAIN_BLADE',
    beyType: 'ATTACK',
    spinDirection: 'RIGHT',
    weightGrams: 32.6,
    providesSlots: ['BLADE_BODY', 'MAIN_BLADE'],
    requiresSlots: ['LOCK_CHIP', 'ASSIST_BLADE', 'RATCHET', 'BIT'],
    pairwiseExclusions: [],
    ratchetConstraint: 'ANY',
    aliases: {
      en: 'Flare (Phoenix Flare)',
      ja: 'フレア',
      zhCN: '主刃炎光',
      zhHK: '主刃炎光',
      zhTW: '主刃炎光 (鳳凰)',
      th: 'แฟลร์',
      shortCodes: ['Flare'],
      productCodes: ['CX-12'],
      extraAliases: ['凤凰炎光', '炎光主刃'],
    },
    svgSpec: { silhouette: 'cx-main-ring', prongCount: 3, typeColorToken: 'attack-cyan', accentColorToken: 'phoenix-crimson', spinDirection: 'RIGHT' },
  },
];

const ATLAS_CX_METALS: readonly PartDefinition[] = [
  { id: 'cx14-metal-fortress', canonicalMoldId: 'cx-metal:fortress', line: 'CX_EXPAND', category: 'CX_METAL_BLADE', beyType: 'DEFENSE', spinDirection: 'RIGHT', weightGrams: 28.4, providesSlots: ['BLADE_BODY', 'METAL_BLADE'], requiresSlots: ['LOCK_CHIP', 'OVER_BLADE', 'ASSIST_BLADE', 'RATCHET', 'BIT'], pairwiseExclusions: [], ratchetConstraint: 'ANY', aliases: { en: 'Fortress (Knight Fortress)', ja: 'フォートレス', zhCN: '金属刃堡垒', zhHK: '金屬刃堡壘', zhTW: '金屬刃堡壘', th: 'ฟอร์เทรส', shortCodes: ['Fort'], productCodes: ['CX-14'], extraAliases: ['骑士堡垒', '堡垒金属刃'] }, svgSpec: { silhouette: 'cx-metal-core', prongCount: 6, typeColorToken: 'defense-emerald', accentColorToken: 'emerald-steel', spinDirection: 'RIGHT' } },
  { id: 'cx15-metal-rage', canonicalMoldId: 'cx-metal:rage', line: 'CX_EXPAND', category: 'CX_METAL_BLADE', beyType: 'ATTACK', spinDirection: 'RIGHT', weightGrams: 29.1, providesSlots: ['BLADE_BODY', 'METAL_BLADE'], requiresSlots: ['LOCK_CHIP', 'OVER_BLADE', 'ASSIST_BLADE', 'RATCHET', 'BIT'], pairwiseExclusions: [], ratchetConstraint: 'ANY', aliases: { en: 'Rage (Ragna Rage)', ja: 'レイジ', zhCN: '金属刃狂怒', zhHK: '金屬刃狂怒', zhTW: '金屬刃狂怒', th: 'เรจ', shortCodes: ['Rage'], productCodes: ['CX-15', 'BXG-70'], extraAliases: ['邪神狂怒', '迪迦狂怒', '狂怒金属刃'] }, svgSpec: { silhouette: 'cx-metal-core', prongCount: 4, typeColorToken: 'attack-cyan', accentColorToken: 'crimson-steel', spinDirection: 'RIGHT' } },
  { id: 'cx17-metal-trihorn', canonicalMoldId: 'cx-metal:trihorn', line: 'CX_EXPAND', category: 'CX_METAL_BLADE', beyType: 'BALANCE', spinDirection: 'RIGHT', weightGrams: 28.0, providesSlots: ['BLADE_BODY', 'METAL_BLADE'], requiresSlots: ['LOCK_CHIP', 'OVER_BLADE', 'ASSIST_BLADE', 'RATCHET', 'BIT'], pairwiseExclusions: [], ratchetConstraint: 'ANY', aliases: { en: 'Trihorn (Unicorn Trihorn)', ja: 'トライホーン', zhCN: '金属刃三极', zhHK: '金屬刃三極', zhTW: '金屬刃三極', th: 'ไตรฮอร์น', shortCodes: ['Tri'], productCodes: ['CX-17'], extraAliases: ['独角三极', '三极金属刃'] }, svgSpec: { silhouette: 'cx-metal-core', prongCount: 3, typeColorToken: 'balance-crimson', accentColorToken: 'amethyst-steel', spinDirection: 'RIGHT' } },
  { id: 'cx19-metal-crest', canonicalMoldId: 'cx-metal:crest', line: 'CX_EXPAND', category: 'CX_METAL_BLADE', beyType: 'DEFENSE', spinDirection: 'RIGHT', weightGrams: 28.6, providesSlots: ['BLADE_BODY', 'METAL_BLADE'], requiresSlots: ['LOCK_CHIP', 'OVER_BLADE', 'ASSIST_BLADE', 'RATCHET', 'BIT'], pairwiseExclusions: [], ratchetConstraint: 'ANY', aliases: { en: 'Crest (Croc Crest)', ja: 'クレスト', zhCN: '金属刃战纹', zhHK: '金屬刃戰紋', zhTW: '金屬刃戰紋', th: 'เครสต์', shortCodes: ['Crest'], productCodes: ['CX-19'], extraAliases: ['鳄鱼战纹', '战纹金属刃'] }, svgSpec: { silhouette: 'cx-metal-core', prongCount: 5, typeColorToken: 'defense-emerald', accentColorToken: 'crimson-steel', spinDirection: 'RIGHT' } },
];

const ATLAS_CX_OVERS: readonly PartDefinition[] = [
  { id: 'cx14-over-guard', canonicalMoldId: 'cx-over:guard', line: 'CX_EXPAND', category: 'CX_OVER_BLADE', beyType: 'DEFENSE', spinDirection: 'RIGHT', weightGrams: 6.5, providesSlots: ['OVER_BLADE'], requiresSlots: [], pairwiseExclusions: [], ratchetConstraint: 'ANY', aliases: { en: 'Guard (G)', ja: 'ガード', zhCN: '超越刃 G', zhHK: '超越刃 G', zhTW: '超越刃 G (護盾)', th: 'การ์ด (G)', shortCodes: ['OB-G', 'Guard'], productCodes: ['CX-14'], extraAliases: ['超越刃G'] }, svgSpec: { silhouette: 'cx-over-armor', prongCount: 3, typeColorToken: 'defense-emerald', accentColorToken: 'emerald-trim', spinDirection: 'RIGHT' } },
  { id: 'cx15-over-flow', canonicalMoldId: 'cx-over:flow', line: 'CX_EXPAND', category: 'CX_OVER_BLADE', beyType: 'ATTACK', spinDirection: 'RIGHT', weightGrams: 6.3, providesSlots: ['OVER_BLADE'], requiresSlots: [], pairwiseExclusions: [], ratchetConstraint: 'ANY', aliases: { en: 'Flow (F)', ja: 'フロー', zhCN: '超越刃 F', zhHK: '超越刃 F', zhTW: '超越刃 F (流襲)', th: 'โฟลว์ (F)', shortCodes: ['OB-F', 'Flow'], productCodes: ['CX-15', 'BXG-70'], extraAliases: ['超越刃F'] }, svgSpec: { silhouette: 'cx-over-armor', prongCount: 4, typeColorToken: 'attack-cyan', accentColorToken: 'crimson-trim', spinDirection: 'RIGHT' } },
  { id: 'cx17-over-pierce', canonicalMoldId: 'cx-over:pierce', line: 'CX_EXPAND', category: 'CX_OVER_BLADE', beyType: 'BALANCE', spinDirection: 'RIGHT', weightGrams: 6.2, providesSlots: ['OVER_BLADE'], requiresSlots: [], pairwiseExclusions: [], ratchetConstraint: 'ANY', aliases: { en: 'Pierce (P)', ja: 'ピアス', zhCN: '超越刃 P', zhHK: '超越刃 P', zhTW: '超越刃 P (穿刺)', th: 'เพียร์ซ (P)', shortCodes: ['OB-P', 'Pierce'], productCodes: ['CX-17'], extraAliases: ['超越刃P'] }, svgSpec: { silhouette: 'cx-over-armor', prongCount: 3, typeColorToken: 'balance-crimson', accentColorToken: 'cyan-trim', spinDirection: 'RIGHT' } },
  { id: 'cx18-over-drive', canonicalMoldId: 'cx-over:drive', line: 'CX_EXPAND', category: 'CX_OVER_BLADE', beyType: 'DEFENSE', spinDirection: 'RIGHT', weightGrams: 6.7, providesSlots: ['OVER_BLADE'], requiresSlots: [], pairwiseExclusions: [], ratchetConstraint: 'ANY', aliases: { en: 'Drive (D)', ja: 'ドライブ', zhCN: '超越刃 D', zhHK: '超越刃 D', zhTW: '超越刃 D (驅動)', th: 'ไดรฟ์ (D)', shortCodes: ['OB-D', 'Drive'], productCodes: ['CX-18'], extraAliases: ['超越刃D'] }, svgSpec: { silhouette: 'cx-over-armor', prongCount: 6, typeColorToken: 'defense-emerald', accentColorToken: 'violet-trim', spinDirection: 'RIGHT' } },
  { id: 'cx19-over-thrust', canonicalMoldId: 'cx-over:thrust', line: 'CX_EXPAND', category: 'CX_OVER_BLADE', beyType: 'ATTACK', spinDirection: 'RIGHT', weightGrams: 6.6, providesSlots: ['OVER_BLADE'], requiresSlots: [], pairwiseExclusions: [], ratchetConstraint: 'ANY', aliases: { en: 'Thrust (T)', ja: 'スラスト', zhCN: '超越刃 T', zhHK: '超越刃 T', zhTW: '超越刃 T (突刺)', th: 'ทรัสต์ (T)', shortCodes: ['OB-T', 'Thrust'], productCodes: ['CX-19'], extraAliases: ['超越刃T'] }, svgSpec: { silhouette: 'cx-over-armor', prongCount: 5, typeColorToken: 'attack-cyan', accentColorToken: 'crimson-trim', spinDirection: 'RIGHT' } },
];

const ATLAS_CX_ASSISTS: readonly PartDefinition[] = [
  { id: 'cx-assist-charge', mold: 'cx-assist:charge', line: 'CX' as const, type: 'ATTACK' as const, code: 'C', en: 'Charge (C)', ja: 'チャージ', zhCN: '副刃 C (冲锋)', zhHK: '副刃 C (衝鋒)', zhTW: '輔助刃 C (衝鋒)', th: 'ชาร์จ (C)', prod: ['CX-05'] },
  { id: 'cx-assist-jaggy', mold: 'cx-assist:jaggy', line: 'CX' as const, type: 'ATTACK' as const, code: 'J', en: 'Jaggy (J)', ja: 'ジャギー', zhCN: '副刃 J (锯齿)', zhHK: '副刃 J (鋸齒)', zhTW: '輔助刃 J (鋸齒)', th: 'แจ็กกี (J)', prod: ['CX-06'] },
  { id: 'cx-assist-massive', mold: 'cx-assist:massive', line: 'CX' as const, type: 'DEFENSE' as const, code: 'M', en: 'Massive (M)', ja: 'マッシブ', zhCN: '副刃 M (厚重)', zhHK: '副刃 M (厚重)', zhTW: '輔助刃 M (厚重)', th: 'แมสซีฟ (M)', prod: ['CX-08'] },
  { id: 'cx-assist-dual', mold: 'cx-assist:dual', line: 'CX' as const, type: 'BALANCE' as const, code: 'D', en: 'Dual (D)', ja: 'デュアル', zhCN: '副刃 D (双态)', zhHK: '副刃 D (雙態)', zhTW: '輔助刃 D (雙態)', th: 'ดูอัล (D)', prod: ['CX-09'] },
  { id: 'cx-assist-free', mold: 'cx-assist:free', line: 'CX' as const, type: 'STAMINA' as const, code: 'F', en: 'Free (F)', ja: 'フリー', zhCN: '副刃 F (自由)', zhHK: '副刃 F (自由)', zhTW: '輔助刃 F (自由)', th: 'ฟรี (F)', prod: ['CX-10'] },
  { id: 'cx-assist-zest', mold: 'cx-assist:zest', line: 'CX' as const, type: 'ATTACK' as const, code: 'Z', en: 'Zest (Z)', ja: 'ゼスト', zhCN: '副刃 Z (炽热)', zhHK: '副刃 Z (熾熱)', zhTW: '輔助刃 Z (熾熱)', th: 'เซสต์ (Z)', prod: ['CX-12'] },
  { id: 'cx-assist-vertical', mold: 'cx-assist:vertical', line: 'CX_EXPAND' as const, type: 'DEFENSE' as const, code: 'V', en: 'Vertical (V)', ja: 'バーティカル', zhCN: '副刃 V (垂直)', zhHK: '副刃 V (垂直)', zhTW: '輔助刃 V (垂直)', th: 'เวอร์ติคอล (V)', prod: ['CX-14'] },
  { id: 'cx-assist-erase', mold: 'cx-assist:erase', line: 'CX_EXPAND' as const, type: 'ATTACK' as const, code: 'E', en: 'Erase (E)', ja: 'イレイズ', zhCN: '副刃 E (抹消)', zhHK: '副刃 E (抹消)', zhTW: '輔助刃 E (抹消)', th: 'อีเรส (E)', prod: ['CX-15'] },
  { id: 'cx-assist-jaggy-over', mold: 'cx-assist:jaggy-over', line: 'CX_EXPAND' as const, type: 'BALANCE' as const, code: 'JO', en: 'Jaggy-Over (JO)', ja: 'ジャギーオーバー', zhCN: '辅助刃 JO', zhHK: '輔助刃 JO', zhTW: '輔助刃 JO', th: 'แจ็กกีโอเวอร์ (JO)', prod: ['CX-17'] },
  { id: 'cx-assist-quake', mold: 'cx-assist:quake', line: 'CX_EXPAND' as const, type: 'ATTACK' as const, code: 'Q', en: 'Quake (Q)', ja: 'クエイク', zhCN: '辅助刃 Q (震荡)', zhHK: '輔助刃 Q (震盪)', zhTW: '輔助刃 Q (震盪)', th: 'เควก (Q)', prod: ['CX-19'] },
].map(
  (a): PartDefinition => ({
    id: a.id,
    canonicalMoldId: a.mold,
    line: a.line,
    category: 'CX_ASSIST_BLADE',
    beyType: a.type,
    spinDirection: 'OMNI',
    weightGrams: 5.8,
    providesSlots: ['ASSIST_BLADE'],
    requiresSlots: [],
    pairwiseExclusions: [],
    ratchetConstraint: 'ANY',
    aliases: {
      en: a.en,
      ja: a.ja,
      zhCN: a.zhCN,
      zhHK: a.zhHK,
      zhTW: a.zhTW,
      th: a.th,
      shortCodes: [`AB-${a.code}`, a.code],
      productCodes: a.prod,
      extraAliases: [`副刃${a.code}`, `辅助刃${a.code}`, `輔助刃${a.code}`],
    },
    svgSpec: {
      silhouette: 'cx-assist-fin',
      prongCount: 4,
      typeColorToken: typeColor(a.type),
      accentColorToken: 'steel-fin',
      spinDirection: 'OMNI',
    },
  }),
);

const ATLAS_RATCHETS: readonly PartDefinition[] = [
  { code: '0-60', prongs: 0, height: 6.0, weight: 6.6, kind: 'non-simple' as RatchetKind },
  { code: '1-70', prongs: 1, height: 7.0, weight: 6.3, kind: 'non-simple' as RatchetKind },
  { code: '2-80', prongs: 2, height: 8.0, weight: 6.8, kind: 'non-simple' as RatchetKind },
  { code: '5-50', prongs: 5, height: 5.0, weight: 6.1, kind: 'non-simple' as RatchetKind },
  { code: '6-70', prongs: 6, height: 7.0, weight: 6.7, kind: 'non-simple' as RatchetKind },
  { code: '6-80', prongs: 6, height: 8.0, weight: 7.1, kind: 'non-simple' as RatchetKind },
  { code: '7-55', prongs: 7, height: 5.5, weight: 5.2, kind: 'simple' as RatchetKind },
  { code: '7-80', prongs: 7, height: 8.0, weight: 7.5, kind: 'non-simple' as RatchetKind },
  { code: '8-80', prongs: 8, height: 8.0, weight: 7.6, kind: 'non-simple' as RatchetKind },
].map(
  (r): PartDefinition => ({
    id: `ratchet-${r.code.toLowerCase()}`,
    canonicalMoldId: `ratchet:${r.code.toLowerCase()}`,
    line: 'UNIVERSAL',
    category: 'RATCHET',
    beyType: 'BALANCE',
    spinDirection: 'OMNI',
    weightGrams: r.weight,
    providesSlots: ['RATCHET'],
    requiresSlots: [],
    pairwiseExclusions: [],
    ratchetConstraint: 'ANY',
    ratchetKind: r.kind,
    aliases: {
      en: `Ratchet ${r.code}`,
      ja: `ラチェット ${r.code}`,
      zhCN: `核轮 ${r.code}`,
      zhHK: `棘輪 ${r.code}`,
      zhTW: `固鎖 ${r.code}`,
      th: `แรตเช็ต ${r.code}`,
      shortCodes: [r.code],
      productCodes: [],
      extraAliases: [
        `核轮${r.code}`,
        `棘轮${r.code}`,
        `固锁${r.code}`,
        ...(r.kind === 'simple' ? ['简单棘轮', '簡易固鎖', 'simple'] : []),
      ],
    },
    svgSpec: {
      silhouette: r.kind === 'simple' ? 'ratchet-simple' : 'ratchet-standard',
      prongCount: r.prongs,
      typeColorToken: 'neutral-steel',
      accentColorToken: r.kind === 'simple' ? 'amber-ring' : 'slate-steel',
      spinDirection: 'OMNI',
      heightMm: r.height,
    },
  }),
);

const ATLAS_BITS: readonly PartDefinition[] = [
  { code: 'D', en: 'Dot', ja: 'ドット', zhCN: '点轴 (D)', zhHK: '點軸 (D)', zhTW: '點軸 (D)', th: 'ดอต (D)', type: 'DEFENSE' as const, sil: 'bit-needle' as const, tip: 'needle' as TipGeometry },
  { code: 'J', en: 'Jolt', ja: 'ジョルト', zhCN: '震击轴 (J)', zhHK: '震擊軸 (J)', zhTW: '震擊軸 (J)', th: 'โจลต์ (J)', type: 'ATTACK' as const, sil: 'bit-flat' as const, tip: 'flat' as TipGeometry },
  { code: 'M', en: 'Merge', ja: 'マージ', zhCN: '融合轴 (M)', zhHK: '融合軸 (M)', zhTW: '融合軸 (M)', th: 'เมิร์จ (M)', type: 'BALANCE' as const, sil: 'bit-hexa' as const, tip: 'point' as TipGeometry },
  { code: 'U', en: 'Unite', ja: 'ユナイト', zhCN: '联合轴 (U)', zhHK: '聯合軸 (U)', zhTW: '聯合軸 (U)', th: 'ยูไนต์ (U)', type: 'BALANCE' as const, sil: 'bit-hexa' as const, tip: 'point' as TipGeometry },
  { code: 'Y', en: 'Yield', ja: 'イールド', zhCN: '缓冲轴 (Y)', zhHK: '緩衝軸 (Y)', zhTW: '緩衝軸 (Y)', th: 'ยีลด์ (Y)', type: 'STAMINA' as const, sil: 'bit-ball' as const, tip: 'ball' as TipGeometry },
  { code: 'BS', en: 'Bound Spike', ja: 'バウンドスパイク', zhCN: '弹跳尖刺 (BS)', zhHK: '彈跳尖刺 (BS)', zhTW: '彈跳尖刺軸 (BS)', th: 'บาวด์สไปก์ (BS)', type: 'DEFENSE' as const, sil: 'bit-needle' as const, tip: 'spike' as TipGeometry },
  { code: 'DS', en: 'Disk Spike', ja: 'ディスクスパイク', zhCN: '圆盘尖刺 (DS)', zhHK: '圓盤尖刺 (DS)', zhTW: '圓盤尖刺軸 (DS)', th: 'ดิสก์สไปก์ (DS)', type: 'DEFENSE' as const, sil: 'bit-needle' as const, tip: 'spike' as TipGeometry },
  { code: 'GB', en: 'Gear Ball', ja: 'ギアボール', zhCN: '齿轮球 (GB)', zhHK: '齒輪球 (GB)', zhTW: '齒輪球軸 (GB)', th: 'เกียร์บอล (GB)', type: 'STAMINA' as const, sil: 'bit-ball' as const, tip: 'ball' as TipGeometry },
  { code: 'GN', en: 'Gear Needle', ja: 'ギアニードル', zhCN: '齿轮针 (GN)', zhHK: '齒輪針 (GN)', zhTW: '齒輪針軸 (GN)', th: 'เกียร์นีเดิล (GN)', type: 'DEFENSE' as const, sil: 'bit-needle' as const, tip: 'needle' as TipGeometry },
  { code: 'GR', en: 'Gear Rush', ja: 'ギアラッシュ', zhCN: '齿轮急袭 (GR)', zhHK: '齒輪急襲 (GR)', zhTW: '齒輪急襲軸 (GR)', th: 'เกียร์รัช (GR)', type: 'ATTACK' as const, sil: 'bit-flat' as const, tip: 'rush' as TipGeometry },
  { code: 'GU', en: 'Gear Unite', ja: 'ギアユナイト', zhCN: '齿轮联合 (GU)', zhHK: '齒輪聯合 (GU)', zhTW: '齒輪聯合軸 (GU)', th: 'เกียร์ยูไนต์ (GU)', type: 'BALANCE' as const, sil: 'bit-hexa' as const, tip: 'point' as TipGeometry },
  { code: 'MN', en: 'Metal Needle', ja: 'メタルニードル', zhCN: '金属针 (MN)', zhHK: '金屬針 (MN)', zhTW: '金屬針軸 (MN)', th: 'เมทัลนีเดิล (MN)', type: 'DEFENSE' as const, sil: 'bit-needle' as const, tip: 'needle' as TipGeometry },
  { code: 'TK', en: 'Trans Kick', ja: 'トランスキック', zhCN: '变段蹴击 (TK)', zhHK: '變段蹴擊 (TK)', zhTW: '變段蹴擊軸 (TK)', th: 'ทรานส์คิก (TK)', type: 'BALANCE' as const, sil: 'bit-hexa' as const, tip: 'kick' as TipGeometry },
  { code: 'TP', en: 'Trans Point', ja: 'トランスポイント', zhCN: '变段尖点 (TP)', zhHK: '變段尖點 (TP)', zhTW: '變段尖點軸 (TP)', th: 'ทรานส์พอยต์ (TP)', type: 'BALANCE' as const, sil: 'bit-hexa' as const, tip: 'point' as TipGeometry },
  { code: 'UF', en: 'Under Flat', ja: 'アンダーフラット', zhCN: '超低平 (UF)', zhHK: '超低平 (UF)', zhTW: '超低平軸 (UF)', th: 'อันเดอร์แฟลต (UF)', type: 'ATTACK' as const, sil: 'bit-flat' as const, tip: 'low-flat' as TipGeometry },
  { code: 'WB', en: 'Wall Ball', ja: 'ウォールボール', zhCN: '护壁球 (WB)', zhHK: '護壁球 (WB)', zhTW: '護壁球軸 (WB)', th: 'วอลล์บอล (WB)', type: 'STAMINA' as const, sil: 'bit-ball' as const, tip: 'ball' as TipGeometry },
].map(
  (b): PartDefinition => ({
    id: `bit-${b.code.toLowerCase()}`,
    canonicalMoldId: `bit:${b.code.toLowerCase()}`,
    line: 'UNIVERSAL',
    category: 'BIT',
    beyType: b.type,
    spinDirection: 'OMNI',
    weightGrams: 2.3,
    providesSlots: ['BIT'],
    requiresSlots: [],
    pairwiseExclusions: [],
    ratchetConstraint: 'ANY',
    aliases: {
      en: b.en,
      ja: b.ja,
      zhCN: b.zhCN,
      zhHK: b.zhHK,
      zhTW: b.zhTW,
      th: b.th,
      shortCodes: [b.code],
      productCodes: [],
      extraAliases: [`轴心${b.code}`, `軸心${b.code}`],
    },
    svgSpec: {
      silhouette: b.sil,
      prongCount: b.sil === 'bit-hexa' ? 6 : 0,
      typeColorToken: typeColor(b.type),
      accentColorToken: 'gear-steel',
      spinDirection: 'OMNI',
      tipGeometry: b.tip,
    },
  }),
);

export const ATLAS_EXPANSION_PARTS: readonly PartDefinition[] = [
  ...ATLAS_BLADES.map(
    (b): PartDefinition => ({
      id: b.id,
      canonicalMoldId: b.mold,
      line: b.line,
      category: 'BLADE',
      beyType: b.type,
      spinDirection: b.spin ?? 'RIGHT',
      weightGrams: b.weight,
      ...(b.collab ? { isCollab: true } : {}),
      providesSlots: ['BLADE_BODY'],
      requiresSlots: ['RATCHET', 'BIT'],
      pairwiseExclusions: [],
      ratchetConstraint: 'ANY',
      aliases: {
        en: b.en,
        ja: b.ja,
        zhCN: b.zhCN,
        zhHK: b.zhHK,
        zhTW: b.zhTW,
        ...(b.th ? { th: b.th } : {}),
        shortCodes: [],
        productCodes: b.codes,
        extraAliases: b.extra ?? [],
      },
      svgSpec: {
        silhouette: bladeSil(b.type),
        prongCount: 3,
        typeColorToken: typeColor(b.type),
        accentColorToken: b.collab ? 'collab-gold' : 'blade-steel',
        spinDirection: b.spin ?? 'RIGHT',
      },
    }),
  ),
  ...ATLAS_CX_CHIPS.map(
    (c): PartDefinition => ({
      id: c.id,
      canonicalMoldId: c.mold,
      line: c.line,
      category: 'CX_LOCK_CHIP',
      beyType: c.type,
      spinDirection: 'OMNI',
      weightGrams: 1.8,
      ...(c.collab ? { isCollab: true } : {}),
      providesSlots: ['LOCK_CHIP'],
      requiresSlots: [],
      pairwiseExclusions: [],
      ratchetConstraint: 'ANY',
      aliases: {
        en: c.en,
        ja: c.ja,
        zhCN: c.zhCN,
        zhHK: c.zhHK,
        zhTW: c.zhTW,
        ...(c.th ? { th: c.th } : {}),
        shortCodes: [],
        productCodes: c.codes,
        extraAliases: ['基础核心', '鎖定晶片', '核心'],
      },
      svgSpec: {
        silhouette: 'cx-chip-hex',
        prongCount: 3,
        typeColorToken: typeColor(c.type),
        accentColorToken: c.collab ? 'collab-gold' : 'chip-hex',
        spinDirection: 'OMNI',
      },
    }),
  ),
  ...ATLAS_CX_MAINS,
  ...ATLAS_CX_METALS,
  ...ATLAS_CX_OVERS,
  ...ATLAS_CX_ASSISTS,
  ...ATLAS_RATCHETS,
  ...ATLAS_BITS,
];
