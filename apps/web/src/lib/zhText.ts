import type { AppLocale } from './i18n.tsx';

/**
 * Phrase-level Traditional (zh-HK) -> natural Simplified (zh-CN) vocabulary
 * replacements applied before character-level conversion.
 */
const PHRASE_TO_SIMP: ReadonlyArray<readonly [string, string]> = [
  ['佇列', '队列'],
  ['螢幕', '屏幕'],
  ['私隱', '隐私'],
  ['檢舉', '举报'],
  ['覆核', '复核'],
  ['儲存', '保存'],
  ['列印', '打印'],
  ['匯出', '导出'],
  ['匯入', '导入'],
  ['貼上', '粘贴'],
  ['點選', '点击'],
  ['檢視', '查看'],
  ['預設', '默认'],
  ['資訊', '信息'],
  ['訊息', '信息'],
  ['網路', '网络'],
  ['連結', '链接'],
  ['範本', '模板'],
  ['創辦人', '创始人'],
  ['紀錄', '记录'],
  ['記分', '计分'],
  ['帳號', '账号'],
  ['帳本', '账本'],
  ['轉帳', '转账'],
  ['二維碼', '二维码'],
  ['實時', '实时'],
];

/**
 * Deduplicated, 1-to-1 length-matched (646 chars) Traditional -> Simplified Hanzi lookup.
 * Only applied when `locale === 'zh-CN'` so `zh-HK` stays authentic Traditional Chinese.
 */
const TRAD_CHARS =
  '丟並亞來個們偵備僅優儲內兩冊別刪則創動勝匯區協參員問啟單嚴圍圖團執報場墜壞夠學實審寫將專尋對屍屜層屬帳幹庫廣強後徑從復愛態應戰掃換搶撲擁擇擊據擬擴擾攔敗數於時晉暫暱會東條極榮樂標樹機檔檢欄權歡歷歸決沒況洩淨測準滾濾瀏灣為無熱爭爾狀現環產當發盤眾確碼種稱積競筆節範篩簡簽籤紀約純紙級細紹終組結絕絡統綁經綜維網線編練縮總績織繼續聯與舉葉處虛號螢衝補裝製複見規視覺覽觀觸計記設許註証詐試該詳認誤說請論證議護譽讀變讓負費貼資賴賽車軍軸載輪輯輸轉辦這連週進過達違遞適選郵釋釣鈕銷錄錯鍵鎖鏈長門閉開閒間關陣陸隊階隨隱雙離雲電靜頁頂項順須預頻題額類顯飛餘駁駐騙騷驗體魚點龍裏裡臺犧業務喪臨義鄉書買亂億儀價傘偉傳傷倫偽傭側僑倆傾兒兌黨蘭興茲養農馮沖凍淒涼減湊幾鳳憑凱鑿劃劉剛劑劇勸勞勢勳勵醫華賣盧衛卻廠壓厭廁敘疊嘆嗎聽吳響啞嘩嘯噴嚇囉園圓聖塊堅壇壩墊塗塵墮墳牆壯聲殼壺頭誇夾奪奮獎奧妝婦媽娛孫寧寶寵寬賓壽尷屆屢歲豈岡島嶺幣帥師帶幀幫慶廟廢廳異棄張彌彎彈彥徹徵憶憂懷憐戀懇惡惱懸悶懼慘慣願戲戶揚撫拋擔掛摯擋掙擠揮損擱擲擺攝攤敵斂齋斷舊晝曬曉朧術殺雜楊槍棧棲樣橋櫃歐殘毀氣漢汙湯溝滄滬澤灑淺濟渾濃湧漁滲漸滿濫濱漬濁濕濤煩營燭爺牽猶獨獵獻畫暢療監蓋睜瞭礙礦磚禮禍穩築籌緊絲緒綠緣縱繪繳羅罰罷職肅脈脫腦騰艦萬著藍藝藥蘇襲討訓託訴診評詞詢詩話誰課調談諸講謝識財貢貨責貴貸貿賀賞賠贊贏趕趙趨躍軟輕較輔輛輩輝轄辭辯邊遠遺還邁邏鄧鄰鄭針釘鋼錢錦錫鎮鏡鐘鐵鑄鑒銳閃鬧聞閩閱際陳險隻雖雞難霧領頗顏顧風館馬驅駕驚鬥鮮鳥鳴麗麥齊龐龜';

const SIMP_CHARS =
  '丢并亚来个们侦备仅优储内两册别删则创动胜汇区协参员问启单严围图团执报场坠坏够学实审写将专寻对尸屉层属账干库广强后径从复爱态应战扫换抢扑拥择击据拟扩扰拦败数于时晋暂昵会东条极荣乐标树机档检栏权欢历归决没况泄净测准滚滤浏湾为无热争尔状现环产当发盘众确码种称积竞笔节范筛简签签纪约纯纸级细绍终组结绝络统绑经综维网线编练缩总绩织继续联与举叶处虚号荧冲补装制复见规视觉览观触计记设许注证诈试该详认误说请论证议护誉读变让负费贴资赖赛车军轴载轮辑输转办这连周进过达违递适选邮释钓钮销录错键锁链长门闭开闲间关阵陆队阶随隐双离云电静页顶项顺须预频题额类显飞余驳驻骗骚验体鱼点龙里里台牺业务丧临义乡书买乱亿仪价伞伟传伤伦伪佣侧侨俩倾儿兑党兰兴兹养农冯冲冻凄凉减凑几凤凭凯凿划刘刚剂剧劝劳势勋励医华卖卢卫却厂压厌厕叙叠叹吗听吴响哑哗啸喷吓啰园圆圣块坚坛坝垫涂尘堕坟墙壮声壳壶头夸夹夺奋奖奥妆妇妈娱孙宁宝宠宽宾寿尴届屡岁岂冈岛岭币帅师带帧帮庆庙废厅异弃张弥弯弹彦彻征忆忧怀怜恋恳恶恼悬闷惧惨惯愿戏户扬抚抛担挂挚挡挣挤挥损搁掷摆摄摊敌敛斋断旧昼晒晓胧术杀杂杨枪栈栖样桥柜欧残毁气汉污汤沟沧沪泽洒浅济浑浓涌渔渗渐满滥滨渍浊湿涛烦营烛爷牵犹独猎献画畅疗监盖睁了碍矿砖礼祸稳筑筹紧丝绪绿缘纵绘缴罗罚罢职肃脉脱脑腾舰万着蓝艺药苏袭讨训托诉诊评词询诗话谁课调谈诸讲谢识财贡货责贵贷贸贺赏赔赞赢赶赵趋跃软轻较辅辆辈辉辖辞辩边远遗还迈逻邓邻郑针钉钢钱锦锡镇镜钟铁铸鉴锐闪闹闻闽阅际陈险只虽鸡难雾领颇颜顾风馆马驱驾惊斗鲜鸟鸣丽麦齐庞龟';

const TRAD_TO_SIMP_MAP: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  const len = Math.min(TRAD_CHARS.length, SIMP_CHARS.length);
  for (let i = 0; i < len; i++) {
    map.set(TRAD_CHARS[i]!, SIMP_CHARS[i]!);
  }
  return map;
})();

/**
 * Converts Traditional Chinese (zh-HK) UI copy into clean Simplified Chinese (zh-CN).
 */
export function toZhCN(input: string): string {
  if (!input) return input;
  let out = input;
  for (const [trad, simp] of PHRASE_TO_SIMP) {
    if (out.includes(trad)) {
      out = out.split(trad).join(simp);
    }
  }
  let res = '';
  for (let i = 0; i < out.length; i++) {
    const ch = out[i]!;
    res += TRAD_TO_SIMP_MAP.get(ch) ?? ch;
  }
  return res;
}

/**
 * Phrase-level Hong Kong Traditional (zh-HK) -> authentic Taiwan Traditional (zh-TW)
 * vocabulary conversions for inline Traditional Chinese strings.
 */
const PHRASE_HK_TO_TW: ReadonlyArray<readonly [string, string]> = [
  ['爆旋陀螺', '戰鬥陀螺'],
  ['私隱', '隱私'],
  ['門店', '門市'],
  ['電郵', '電子郵件'],
  ['二維碼', 'QR Code'],
  ['全屏', '全螢幕'],
  ['內置', '內建'],
  ['舉報', '檢舉'],
  ['屏蔽', '封鎖'],
  ['自定義', '自訂'],
  ['網絡', '網路'],
  ['刷新', '重新整理'],
  ['發佈', '發布'],
  ['問券', '問卷'],
  ['聯繫', '聯絡'],
  ['連結', '連結'],
  ['實時', '即時'],
  ['掃碼', '掃描 QR Code'],
  ['地庫', '地下室'],
  ['尚欠', '尚缺'],
];

/**
 * Converts Hong Kong Traditional (zh-HK) UI copy into natural Taiwan Traditional (zh-TW).
 */
export function toZhTW(input: string): string {
  if (!input) return input;
  let out = input;
  for (const [hk, tw] of PHRASE_HK_TO_TW) {
    if (out.includes(hk)) {
      out = out.split(hk).join(tw);
    }
  }
  return out;
}

/**
 * Localizes inline Traditional Chinese UI strings cleanly:
 * - `zh-HK`: returns `zhHK` unchanged
 * - `zh-TW`: returns explicit `zhTW` or natural Taiwan-localized `toZhTW(zhHK)`
 * - `zh-CN`: returns explicit `zhCN` or auto-simplified `toZhCN(zhHK)`
 * - `en`/`ja`/`th`: returns `en` if supplied, else `zhHK`
 */
export function zhLocaleText(
  locale: AppLocale,
  zhHK: string,
  en?: string,
  zhCN?: string,
  zhTW?: string,
): string {
  if (locale === 'zh-CN') return zhCN ?? toZhCN(zhHK);
  if (locale === 'zh-TW') return zhTW ?? toZhTW(zhHK);
  if (locale !== 'zh-HK' && en) return en;
  return zhHK;
}

/**
 * Convenience binder for components using `const { locale } = useI18n()`.
 */
export function makeZhText(locale: AppLocale) {
  return (zhHK: string, en?: string, zhCN?: string, zhTW?: string): string =>
    zhLocaleText(locale, zhHK, en, zhCN, zhTW);
}
