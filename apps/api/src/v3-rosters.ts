export interface SeedBladerEntry {
  readonly name: string;
  readonly handle: string;
}

/**
 * 18 bladers modeled on the real `霸旋陀螺MOMO杯S1争霸战` (18-player 5R Swiss -> Top 8 SE + 季軍賽).
 */
export const MOMO_S1_BLADERS_18: ReadonlyArray<SeedBladerEntry> = [
  { name: '阿澤 MomoAce', handle: 'momo_ze' },
  { name: '火神翼 Wing', handle: 'wing_phoenix' },
  { name: '白狼凱 Kai', handle: 'silver_kai' },
  { name: '極限小宇 Yu', handle: 'xtreme_yu' },
  { name: '烈鯊阿誠 Sing', handle: 'shark_sing' },
  { name: '魔導霖 Lam', handle: 'wizard_lam' },
  { name: '巴哈阿軒 Hin', handle: 'bahamut_hin' },
  { name: '武士阿明 Ming', handle: 'samurai_ming' },
  { name: '龍劍阿峰 Fung', handle: 'dran_fung' },
  { name: '帝皇阿傑 Kit', handle: 'emperor_kit' },
  { name: '衝擊阿豪 Ho', handle: 'impact_ho' },
  { name: '時鐘阿謙 Him', handle: 'clock_him' },
  { name: '蒼穹阿朗 Long', handle: 'aero_long' },
  { name: '鈷藍阿俊 Chun', handle: 'cobalt_chun' },
  { name: '鯨浪阿文 Man', handle: 'whale_man' },
  { name: '黑殼阿晴 Ching', handle: 'shell_ching' },
  { name: '暴龍阿康 Hong', handle: 'tyranno_hong' },
  { name: '榮耀新人 Neo', handle: 'momo_neo' },
];

/**
 * 19 bladers modeled on `12月5日UX10分尸赛` (19-player Timed Ranked ELO -> Top 8 SE + 季軍賽).
 * Player #19 (`撅`) sits at 0W-0L (1500 rating, unqualified < 5 matches) below qualified players!
 */
export const UX10_RANKED_BLADERS_19: ReadonlyArray<SeedBladerEntry> = [
  { name: '鎖甲王 MailKing', handle: 'ux10_mailking' },
  { name: '深水埗阿峰', handle: 'ux10_fung' },
  { name: '旺角烈鯊仔', handle: 'ux10_shark' },
  { name: '魔杖老K', handle: 'ux10_rod_k' },
  { name: '疾風阿樂', handle: 'ux10_lok' },
  { name: '六格巴哈姆特', handle: 'ux10_bahamut' },
  { name: '銀狼守門員', handle: 'ux10_wolf' },
  { name: '鳳凰三連擊', handle: 'ux10_phoenix' },
  { name: '低速衝刺 LR', handle: 'ux10_lowrush' },
  { name: '銅鑼灣阿希', handle: 'ux10_hei' },
  { name: '觀塘極限軌', handle: 'ux10_xrail' },
  { name: '沙田幻影', handle: 'ux10_mirage' },
  { name: '荃灣重擊手', handle: 'ux10_impact' },
  { name: '屯門爆裂王', handle: 'ux10_burst' },
  { name: '灣仔改裝師', handle: 'ux10_mod' },
  { name: '元朗左回旋', handle: 'ux10_leftspin' },
  { name: '將軍澳阿哲', handle: 'ux10_zhe' },
  { name: '大埔練習生', handle: 'ux10_rookie' },
  { name: '撅', handle: 'jue_unranked' },
];

/**
 * 32 bladers for Tokyo Akihabara B4 Official 3on3 G2 Cup (`jp-akiba-16u8l`, 8U+8L live showcase).
 */
export const JP_AKIBA_BLADERS_32: ReadonlyArray<SeedBladerEntry> = [
  { name: '東京阿莫 Tomo', handle: 'tokyomo_jp' },
  { name: '秋葉原レン Ren', handle: 'akiba_ren' },
  { name: '渋谷カイト Kaito', handle: 'shibuya_kaito' },
  { name: '池袋ハル Haru', handle: 'ikebukuro_haru' },
  { name: '新宿ソウタ Sota', handle: 'shinjuku_sota' },
  { name: '中野リク Riku', handle: 'nakano_riku' },
  { name: '横浜タクミ Takumi', handle: 'yokohama_takumi' },
  { name: '大阪ユウト Yuto', handle: 'osaka_yuto' },
  { name: '名古屋リョウ Ryo', handle: 'nagoya_ryo' },
  { name: '福岡ダイキ Daiki', handle: 'fukuoka_daiki' },
  { name: '京都ケンタ Kenta', handle: 'kyoto_kenta' },
  { name: '札幌シュン Shun', handle: 'sapporo_shun' },
  { name: '神戸ヒナタ Hinata', handle: 'kobe_hinata' },
  { name: '仙台アオイ Aoi', handle: 'sendai_aoi' },
  { name: '広島ユウキ Yuki', handle: 'hiroshima_yuki' },
  { name: '大宮コウキ Koki', handle: 'omiya_koki' },
  { name: '船橋ハヤト Hayato', handle: 'chiba_hayato' },
  { name: '川崎ショウ Sho', handle: 'kawasaki_sho' },
  { name: '立川ソラ Sora', handle: 'tachikawa_sora' },
  { name: '町田レンヤ Renya', handle: 'machida_renya' },
  { name: '上野ツバサ Tsubasa', handle: 'ueno_tsubasa' },
  { name: '銀座マコト Makoto', handle: 'ginza_makoto' },
  { name: '吉祥寺ケイ Kei', handle: 'kichijoji_kei' },
  { name: '台場ナオキ Naoki', handle: 'odaiba_naoki' },
  { name: '難波タイガ Taiga', handle: 'namba_taiga' },
  { name: '梅田ユウマ Yuma', handle: 'umeda_yuma' },
  { name: '大須ケンジ Kenji', handle: 'osu_kenji' },
  { name: '博多レイ Rei', handle: 'hakata_rei' },
  { name: '天神シン Shin', handle: 'tenjin_shin' },
  { name: '品川トモヤ Tomoya', handle: 'shinagawa_tomoya' },
  { name: '錦糸町アキラ Akira', handle: 'kinshicho_akira' },
  { name: '秋葉原ミライ Mirai', handle: 'akiba_mirai' },
];

/**
 * 32 bladers for Taipei Ximending Open (`tw-tpe-open-32`).
 */
export const TW_TAIPEI_BLADERS_32: ReadonlyArray<SeedBladerEntry> = [
  { name: '西門阿傑 Jay', handle: 'ximen_jay' },
  { name: '萬華小豪 Howard', handle: 'wanhua_howard' },
  { name: '板橋哲銘 Ming', handle: 'banqiao_ming' },
  { name: '三創阿凱 Kai', handle: 'syntrend_kai' },
  { name: '台中阿翔 Sean', handle: 'taichung_sean' },
  { name: '高雄戰神 Mars', handle: 'kaohsiung_mars' },
  { name: '新竹風城 Wind', handle: 'hsinchu_wind' },
  { name: '台南府城阿維', handle: 'tainan_wei' },
  { name: '桃園中壢阿宏', handle: 'taoyuan_hung' },
  { name: '信義極限 Leo', handle: 'xinyi_leo' },
  { name: '內湖白狼 Eric', handle: 'neihu_eric' },
  { name: '士林魔杖 Ryan', handle: 'shilin_ryan' },
  { name: '新莊烈鯊 Ben', handle: 'xinzhuang_ben' },
  { name: '中和鳳凰 Sam', handle: 'zhonghe_sam' },
  { name: '永和巴哈 Alex', handle: 'yonghe_alex' },
  { name: '新店龍劍 Nick', handle: 'xindian_nick' },
  { name: '淡水飛馬 Kevin', handle: 'tamsui_kevin' },
  { name: '基隆港都阿偉', handle: 'keelung_wei' },
  { name: '彰化重擊阿承', handle: 'changhua_cheng' },
  { name: '嘉義諸羅阿彥', handle: 'chiayi_yan' },
  { name: '宜蘭蘭陽阿晨', handle: 'yilan_chen' },
  { name: '花蓮東岸阿德', handle: 'hualien_de' },
  { name: '竹北科技阿宇', handle: 'zhubei_yu' },
  { name: '一中街阿哲', handle: 'yizhong_zhe' },
  { name: '逢甲速攻阿霖', handle: 'fengjia_lin' },
  { name: '左營爆裂阿誠', handle: 'zuoying_cheng' },
  { name: '屏東國境阿翰', handle: 'pingtung_han' },
  { name: '三重改裝師', handle: 'sanchong_mod' },
  { name: '大安持久王', handle: 'daan_stamina' },
  { name: '松山 X-Dash', handle: 'songshan_xdash' },
  { name: '林口阿豪', handle: 'linkou_hao' },
  { name: '台北地下街老王', handle: 'ymall_wang' },
];

/**
 * 32 bladers for Shenzhen Futian X-Series Cup (`cn-sz-open-32`).
 */
export const CN_SZ_BLADERS_32: ReadonlyArray<SeedBladerEntry> = [
  { name: '福田阿哲 Zhe', handle: 'sz_futian_zhe' },
  { name: '華強北改裝王', handle: 'sz_hqb_mod' },
  { name: '南山科技狼', handle: 'sz_nanshan_wolf' },
  { name: '寶安小飛 Fei', handle: 'sz_baoan_fei' },
  { name: '羅湖戰神 Ares', handle: 'sz_luohu_ares' },
  { name: '龍華阿俊 Jun', handle: 'sz_longhua_jun' },
  { name: '龍崗烈鯊 Shark', handle: 'sz_longgang_shark' },
  { name: '廣州天河阿浩', handle: 'gz_tianhe_hao' },
  { name: '佛山極限阿斌', handle: 'fs_bin_x' },
  { name: '東莞巴哈姆特', handle: 'dg_bahamut' },
  { name: '珠海魔導師', handle: 'zh_wizard' },
  { name: '蛇口飛翼 Wing', handle: 'sz_shekou_wing' },
  { name: '車公廟速攻', handle: 'sz_cgm_rush' },
  { name: '后海阿霖 Lin', handle: 'sz_houhai_lin' },
  { name: '前海鳳凰', handle: 'sz_qianhai_phx' },
  { name: '光明阿宇 Yu', handle: 'sz_guangming_yu' },
  { name: '鹽田海浪 Wave', handle: 'sz_yantian_wave' },
  { name: '坂田鎖甲 Mail', handle: 'sz_bantian_mail' },
  { name: '西麗阿明 Ming', handle: 'sz_xili_ming' },
  { name: '布吉阿誠 Cheng', handle: 'sz_buji_cheng' },
  { name: '沙井重擊 Impact', handle: 'sz_shajing_imp' },
  { name: '坪山阿軒 Xuan', handle: 'sz_pingshan_xuan' },
  { name: '深圳灣阿凱 Kai', handle: 'sz_bay_kai' },
  { name: '福永時鐘 Clock', handle: 'sz_fuyong_clock' },
  { name: '民治武士 Saber', handle: 'sz_minzhi_saber' },
  { name: '梅林阿傑 Jie', handle: 'sz_meilin_jie' },
  { name: '皇崗口岸阿聰', handle: 'sz_hg_cong' },
  { name: '大劇院阿朗', handle: 'sz_djy_lang' },
  { name: '老街阿達 Da', handle: 'sz_laojie_da' },
  { name: '科技園阿峰', handle: 'sz_tech_feng' },
  { name: '番禺遠征軍', handle: 'gz_panyu_exp' },
  { name: '大灣區新星', handle: 'gba_rising' },
];

/**
 * 32 bladers for Seoul Yongsan Championship (`kr-seoul-gp-32`).
 */
export const KR_SEOUL_BLADERS_32: ReadonlyArray<SeedBladerEntry> = [
  { name: '용산민준 Minjun', handle: 'kr_minjun' },
  { name: '강남서준 Seojun', handle: 'kr_seojun' },
  { name: '홍대도윤 Doyun', handle: 'kr_doyun' },
  { name: '잠실지호 Jiho', handle: 'kr_jiho' },
  { name: '서초하준 Hajun', handle: 'kr_hajun' },
  { name: '명동주원 Juwon', handle: 'kr_juwon' },
  { name: '부산예준 Yejun', handle: 'kr_yejun' },
  { name: '인천시우 Siu', handle: 'kr_siu' },
  { name: '마포유준 Yujun', handle: 'kr_yujun' },
  { name: '송파은우 Eunwoo', handle: 'kr_eunwoo' },
  { name: '성수건우 Geonwoo', handle: 'kr_geonwoo' },
  { name: '영등포현우 Hyunwoo', handle: 'kr_hyunwoo' },
  { name: '분당우진 Woojin', handle: 'kr_woojin' },
  { name: '수원선우 Sunwoo', handle: 'kr_sunwoo' },
  { name: '대구연우 Yeonwoo', handle: 'kr_yeonwoo' },
  { name: '대전정우 Jungwoo', handle: 'kr_jungwoo' },
  { name: '광주승현 Seunghyun', handle: 'kr_seunghyun' },
  { name: '울산지훈 Jihoon', handle: 'kr_jihoon' },
  { name: '일산태윤 Taeyoon', handle: 'kr_taeyoon' },
  { name: '판교민재 Minjae', handle: 'kr_minjae' },
  { name: '건대준서 Junseo', handle: 'kr_junseo' },
  { name: '신촌시현 Sihyun', handle: 'kr_sihyun' },
  { name: '잠원재윤 Jaeyoon', handle: 'kr_jaeyoon' },
  { name: '목동동현 Donghyun', handle: 'kr_donghyun' },
  { name: '노원규민 Gyumin', handle: 'kr_gyumin' },
  { name: '청담성민 Sungmin', handle: 'kr_sungmin' },
  { name: '이태원진우 Jinwoo', handle: 'kr_jinwoo' },
  { name: '광화문태현 Taehyun', handle: 'kr_taehyun' },
  { name: '여의도지민 Jimin', handle: 'kr_jimin' },
  { name: '해운대현준 Hyunjun', handle: 'kr_hyunjun' },
  { name: '송도민서 Minseo', handle: 'kr_minseo' },
  { name: '용산루키 Harin', handle: 'kr_harin' },
];

/**
 * 64 bladers for Bangkok ICONSIAM GP Final SEA Championship (`th-bkk-gp-64`, 8U+8L live Top 16).
 */
export function buildBangkok64Bladers(): SeedBladerEntry[] {
  const prefixes = [
    'Siam', 'BKK', 'Icon', 'Saphan', 'Thonglor', 'Asok', 'Silom', 'ChaoPhraya',
    'ChiangMai', 'Phuket', 'Pattaya', 'Nonthaburi', 'SuntecSG', 'OrchardSG', 'PavilionMY', 'KL',
  ];
  const names = [
    'Nattapon', 'Kittisak', 'Pongsakorn', 'Chanon', 'Tanakrit', 'Supachai', 'Worawut', 'Arthit',
    'Sirichai', 'Ratchanon', 'Nopparat', 'Teerapat', 'Kritsada', 'Parinya', 'Sittichai', 'Watchara',
    'Boonchai', 'Jirawat', 'Komsan', 'Prasert', 'Anuwat', 'Sarawut', 'Phumin', 'Narin',
    'Danai', 'Wichai', 'Kriangkrai', 'Somchai', 'Thawatchai', 'Nattawut', 'Piyapong', 'Chaiwat',
    'WeiMing', 'Marcus', 'Daniel', 'Hafiz', 'Aiman', 'ZhiHao', 'Darren', 'Kenji',
    'Farhan', 'JiaWei', 'Rizal', 'HaoRan', 'Irfan', 'Ethan', 'Lucas', 'Rayyan',
    'Thanawat', 'Kasemsak', 'Suttipong', 'Pattarapong', 'Navin', 'Niran', 'Aekachai', 'Chakrit',
    'Kittipong', 'Preecha', 'Surachai', 'Wanchai', 'Yuttana', 'Nattapong', 'Apichai', 'Tawin',
  ];
  return names.map((n, idx) => {
    const tag = prefixes[idx % prefixes.length]!;
    return {
      name: `${n} (${tag})`,
      handle: `sea_${tag.toLowerCase()}_${n.toLowerCase()}`,
    };
  });
}
