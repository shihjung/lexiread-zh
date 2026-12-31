import type { EnrichedGrammarDraft, EnrichedWordDraft } from '../types';

/**
 * Built-in Taiwanese Mandarin dictionary used by Offline Demo Mode
 * when auto-filling a pasted list of Traditional Chinese words.
 */
const DEMO_TW_WORD_DICT: Record<
  string,
  { zhuyin: string; pinyin: string; meaning: string; pos: string; notes?: string }
> = {
  悠遊卡: { zhuyin: 'ㄧㄡ ㄧㄡˊ ㄎㄚˇ', pinyin: 'Yōuyóukǎ', meaning: 'EasyCard (Taiwan transit & retail smartcard)', pos: 'Noun', notes: 'Used across MRT, buses, and convenience stores in Taiwan' },
  鳳梨酥: { zhuyin: 'ㄈㄥˋ ㄌㄧˊ ㄙㄨ', pinyin: 'fènglísū', meaning: 'pineapple cake (Taiwanese pastry)', pos: 'Noun' },
  高鐵: { zhuyin: 'ㄍㄠ ㄊㄧㄝˇ', pinyin: 'Gāotiě', meaning: 'Taiwan High Speed Rail (THSR)', pos: 'Noun', notes: 'Taiwan term for high-speed train' },
  滷肉飯: { zhuyin: 'ㄌㄨˇ ㄖㄡˋ ㄈㄢˋ', pinyin: 'lǔròufàn', meaning: 'braised pork rice', pos: 'Noun', notes: 'Classic Taiwanese comfort dish' },
  牛肉麵: { zhuyin: 'ㄋㄧㄡˊ ㄖㄡˋ ㄇㄧㄢˋ', pinyin: 'niúròumiàn', meaning: 'beef noodle soup', pos: 'Noun' },
  臭豆腐: { zhuyin: 'ㄔㄡˋ ㄉㄡˋ ㄈㄨˇ', pinyin: 'chòudòufu', meaning: 'stinky tofu', pos: 'Noun' },
  芒果冰: { zhuyin: 'ㄇㄤˊ ㄍㄨㄛˇ ㄅㄧㄥ', pinyin: 'mángguǒbīng', meaning: 'mango shaved ice', pos: 'Noun' },
  手搖飲: { zhuyin: 'ㄕㄡˇ ㄧㄠˊ ㄧㄣˇ', pinyin: 'shǒuyáoyǐn', meaning: 'hand-shaken tea drink', pos: 'Noun', notes: 'Everyday Taiwan term for tea-shop drinks' },
  發票: { zhuyin: 'ㄈㄚ ㄆㄧㄠˋ', pinyin: 'fāpiào', meaning: 'receipt / uniform invoice', pos: 'Noun', notes: 'Taiwan receipts double as lottery tickets' },
  垃圾: { zhuyin: 'ㄌㄜˋ ㄙㄜˋ', pinyin: 'lèsè', meaning: 'trash / garbage', pos: 'Noun', notes: 'Taiwanese reading is lèsè (ㄌㄜˋ ㄙㄜˋ)' },
  垃圾車: { zhuyin: 'ㄌㄜˋ ㄙㄜˋ ㄔㄜ', pinyin: 'lèsèchē', meaning: 'garbage truck', pos: 'Noun', notes: 'Plays music in Taiwan neighborhoods' },
  機車: { zhuyin: 'ㄐㄧ ㄔㄜ', pinyin: 'jīchē', meaning: 'scooter / motorbike', pos: 'Noun', notes: 'Taiwan term (also slang for picky/annoying)' },
  安全帽: { zhuyin: 'ㄢ ㄑㄩㄢˊ ㄇㄠˋ', pinyin: 'ānquánmào', meaning: 'helmet', pos: 'Noun' },
  計程車: { zhuyin: 'ㄐㄧˋ ㄔㄥˊ ㄔㄜ', pinyin: 'jìchéngchē', meaning: 'taxi', pos: 'Noun', notes: 'Taiwan term (not 出租車)' },
  影片: { zhuyin: 'ㄧㄥˇ ㄆㄧㄢˋ', pinyin: 'yǐngpiàn', meaning: 'video / film clip', pos: 'Noun', notes: 'Taiwan term (not 視頻)' },
  捷運: { zhuyin: 'ㄐㄧㄝˊ ㄩㄣˋ', pinyin: 'jiéyùn', meaning: 'MRT / metro (Taiwan)', pos: 'Noun' },
  便當: { zhuyin: 'ㄅㄧㄢˋ ㄉㄤ', pinyin: 'biàndāng', meaning: 'bento / boxed meal', pos: 'Noun' },
  珍珠奶茶: { zhuyin: 'ㄓㄣ ㄓㄨ ㄋㄞˇ ㄔㄚˊ', pinyin: 'zhēnzhū nǎichá', meaning: 'bubble milk tea', pos: 'Noun' },
  超商: { zhuyin: 'ㄔㄠ ㄕㄤ', pinyin: 'chāoshāng', meaning: 'convenience store', pos: 'Noun' },
  夜市: { zhuyin: 'ㄧㄝˋ ㄕˋ', pinyin: 'yèshì', meaning: 'night market', pos: 'Noun' },
  公車: { zhuyin: 'ㄍㄨㄥ ㄔㄜ', pinyin: 'gōngchē', meaning: 'public bus', pos: 'Noun' },
  螢幕: { zhuyin: 'ㄧㄥˊ ㄇㄨˋ', pinyin: 'yíngmù', meaning: 'screen / monitor', pos: 'Noun' },
  軟體: { zhuyin: 'ㄖㄨㄢˇ ㄊㄧˇ', pinyin: 'ruǎntǐ', meaning: 'software', pos: 'Noun' },
  硬體: { zhuyin: 'ㄧㄥˋ ㄊㄧˇ', pinyin: 'yìngtǐ', meaning: 'hardware', pos: 'Noun' },
  部落格: { zhuyin: 'ㄅㄨˋ ㄌㄨㄛˋ ㄍㄜˊ', pinyin: 'bùluògé', meaning: 'blog', pos: 'Noun' },
  網路: { zhuyin: 'ㄨㄤˇ ㄌㄨˋ', pinyin: 'wǎnglù', meaning: 'internet / network', pos: 'Noun' },
  滑鼠: { zhuyin: 'ㄏㄨㄚˊ ㄕㄨˇ', pinyin: 'huáshǔ', meaning: 'computer mouse', pos: 'Noun', notes: 'Taiwan term (not 鼠標)' },
  鍵盤: { zhuyin: 'ㄐㄧㄢˋ ㄆㄢˊ', pinyin: 'jiànpán', meaning: 'keyboard', pos: 'Noun' },
  充電: { zhuyin: 'ㄔㄨㄥ ㄉㄧㄢˋ', pinyin: 'chōngdiàn', meaning: 'to charge (a battery)', pos: 'Verb' },
  行動電源: { zhuyin: 'ㄒㄧㄥˊ ㄉㄨㄥˋ ㄉㄧㄢˋ ㄩㄢˊ', pinyin: 'xíngdòng diànyuán', meaning: 'power bank', pos: 'Noun', notes: 'Taiwan term (not 充電寶)' },
  早午餐: { zhuyin: 'ㄗㄠˇ ㄨˇ ㄘㄢ', pinyin: 'zǎowǔcān', meaning: 'brunch', pos: 'Noun' },
  外帶: { zhuyin: 'ㄨㄞˋ ㄉㄞˋ', pinyin: 'wàidài', meaning: 'takeout / to go', pos: 'Verb/Noun' },
  內用: { zhuyin: 'ㄋㄟˋ ㄩㄥˋ', pinyin: 'nèiyòng', meaning: 'dine in', pos: 'Verb/Noun' },
  微糖: { zhuyin: 'ㄨㄟˊ ㄊㄤˊ', pinyin: 'wéitáng', meaning: 'light sugar (~30%)', pos: 'Noun', notes: 'Common Taiwan drink customization' },
  去冰: { zhuyin: 'ㄑㄩˋ ㄅㄧㄥ', pinyin: 'qùbīng', meaning: 'no ice', pos: 'Verb/Phrase' },
  不好意思: { zhuyin: 'ㄅㄨˋ ㄏㄠˇ ㄧˋ ㄙ˙', pinyin: 'bùhǎoyìsi', meaning: 'excuse me / sorry / embarrassed', pos: 'Phrase', notes: 'Very common polite phrase in Taiwan' },
  沒關係: { zhuyin: 'ㄇㄟˊ ㄍㄨㄢ ㄒㄧ˙', pinyin: 'méiguānxi', meaning: 'no problem / it doesn’t matter', pos: 'Phrase' },
  加油: { zhuyin: 'ㄐㄧㄚ ㄧㄡˊ', pinyin: 'jiāyóu', meaning: 'keep it up / you got this; to refuel', pos: 'Phrase/Verb' },
  辛苦了: { zhuyin: 'ㄒㄧㄣ ㄎㄨˇ ㄌㄜ˙', pinyin: 'xīnkǔle', meaning: 'thanks for your hard work', pos: 'Phrase' },
  真的嗎: { zhuyin: 'ㄓㄣ ㄉㄜ˙ ㄇㄚ˙', pinyin: 'zhēnde ma', meaning: 'really?', pos: 'Phrase' },
  九份: { zhuyin: 'ㄐㄧㄡˇ ㄈㄣˋ', pinyin: 'Jiǔfèn', meaning: 'Jiufen (historic mountain town in New Taipei)', pos: 'Proper Noun' },
  淡水: { zhuyin: 'ㄉㄢˋ ㄕㄨㄟˇ', pinyin: 'Dànshuǐ', meaning: 'Tamsui (riverside district in New Taipei)', pos: 'Proper Noun' },
  臺南: { zhuyin: 'ㄊㄞˊ ㄋㄢˊ', pinyin: 'Táinán', meaning: 'Tainan', pos: 'Proper Noun' },
  臺中: { zhuyin: 'ㄊㄞˊ ㄓㄨㄥ', pinyin: 'Táizhōng', meaning: 'Taichung', pos: 'Proper Noun' },
  高雄: { zhuyin: 'ㄍㄠ ㄒㄩㄥˊ', pinyin: 'Gāoxióng', meaning: 'Kaohsiung', pos: 'Proper Noun' },
  花蓮: { zhuyin: 'ㄏㄨㄚ ㄌㄧㄢˊ', pinyin: 'Huālián', meaning: 'Hualien', pos: 'Proper Noun' },
  墾丁: { zhuyin: 'ㄎㄣˇ ㄉㄧㄥ', pinyin: 'Kěndīng', meaning: 'Kenting', pos: 'Proper Noun' },
  圖書館: { zhuyin: 'ㄊㄨˊ ㄕㄨ ㄍㄨㄢˇ', pinyin: 'túshūguǎn', meaning: 'library', pos: 'Noun' },
  美術館: { zhuyin: 'ㄇㄟˇ ㄕㄨˋ ㄍㄨㄢˇ', pinyin: 'měishùguǎn', meaning: 'art museum', pos: 'Noun' },
  電影院: { zhuyin: 'ㄉㄧㄢˋ ㄧㄥˇ ㄩㄢˋ', pinyin: 'diànyǐngyuàn', meaning: 'movie theater', pos: 'Noun' },
  書店: { zhuyin: 'ㄕㄨ ㄉㄧㄢˋ', pinyin: 'shūdiàn', meaning: 'bookstore', pos: 'Noun' },
  運動: { zhuyin: 'ㄩㄣˋ ㄉㄨㄥˋ', pinyin: 'yùndòng', meaning: 'exercise / sports', pos: 'Noun/Verb' },
  旅遊: { zhuyin: 'ㄌㄩˇ ㄧㄡˊ', pinyin: 'lǚyóu', meaning: 'travel / tourism', pos: 'Noun/Verb' },
  散步: { zhuyin: 'ㄙㄢˋ ㄅㄨˋ', pinyin: 'sànbù', meaning: 'to take a walk / stroll', pos: 'Verb' },
  整理: { zhuyin: 'ㄓㄥˇ ㄌㄧˇ', pinyin: 'zhěnglǐ', meaning: 'to organize / tidy up', pos: 'Verb' },
  計畫: { zhuyin: 'ㄐㄧˋ ㄏㄨㄚˋ', pinyin: 'jìhuà', meaning: 'plan / to plan', pos: 'Noun/Verb' },
  重要: { zhuyin: 'ㄓㄨㄥˋ ㄧㄠˋ', pinyin: 'zhòngyào', meaning: 'important', pos: 'Adjective' },
  問題: { zhuyin: 'ㄨㄣˋ ㄊㄧˊ', pinyin: 'wèntí', meaning: 'question / problem', pos: 'Noun' },
  方法: { zhuyin: 'ㄈㄤ ㄈㄚˇ', pinyin: 'fāngfǎ', meaning: 'method / way', pos: 'Noun' },
  健康: { zhuyin: 'ㄐㄧㄢˋ ㄎㄤ', pinyin: 'jiànkāng', meaning: 'health / healthy', pos: 'Noun/Adj' },
  保護: { zhuyin: 'ㄅㄠˇ ㄏㄨˋ', pinyin: 'bǎohù', meaning: 'to protect', pos: 'Verb' },
  參加: { zhuyin: 'ㄘㄢ ㄐㄧㄚ', pinyin: 'cānjiā', meaning: 'to participate / join', pos: 'Verb' },
  記得: { zhuyin: 'ㄐㄧˋ ㄉㄜ˙', pinyin: 'jìde', meaning: 'to remember', pos: 'Verb' },
  忘記: { zhuyin: 'ㄨㄤˋ ㄐㄧˋ', pinyin: 'wàngjì', meaning: 'to forget', pos: 'Verb' },
  介紹: { zhuyin: 'ㄐㄧㄝˋ ㄕㄠˋ', pinyin: 'jièshào', meaning: 'to introduce / recommend', pos: 'Verb' },
  推薦: { zhuyin: 'ㄊㄨㄟ ㄐㄧㄢˋ', pinyin: 'tuījiàn', meaning: 'to recommend', pos: 'Verb' },
  報名: { zhuyin: 'ㄅㄠˋ ㄇㄧㄥˊ', pinyin: 'bàomíng', meaning: 'to sign up / register', pos: 'Verb' },
  預約: { zhuyin: 'ㄩˋ ㄩㄝ', pinyin: 'yùyuē', meaning: 'to make a reservation / appointment', pos: 'Verb' },
  出發: { zhuyin: 'ㄔㄨ ㄈㄚ', pinyin: 'chūfā', meaning: 'to set off / depart', pos: 'Verb' },
  到達: { zhuyin: 'ㄉㄠˋ ㄉㄚˊ', pinyin: 'dàodá', meaning: 'to arrive', pos: 'Verb' },
  順利: { zhuyin: 'ㄕㄨㄣˋ ㄌㄧˋ', pinyin: 'shùnlì', meaning: 'smooth / going well', pos: 'Adjective' },
  認真: { zhuyin: 'ㄖㄣˋ ㄓㄣ', pinyin: 'rènzhēn', meaning: 'earnest / diligent / serious', pos: 'Adjective' },
  輕鬆: { zhuyin: 'ㄑㄧㄥ ㄙㄨㄥ', pinyin: 'qīngsōng', meaning: 'relaxed / easygoing', pos: 'Adjective' },
  熱鬧: { zhuyin: 'ㄖㄜˋ ㄋㄠˋ', pinyin: 'rènào', meaning: 'lively / bustling', pos: 'Adjective' },
  風景: { zhuyin: 'ㄈㄥ ㄐㄧㄥˇ', pinyin: 'fēngjǐng', meaning: 'scenery / view', pos: 'Noun' },
  氣候: { zhuyin: 'ㄑㄧˋ ㄏㄡˋ', pinyin: 'qìhòu', meaning: 'climate', pos: 'Noun' },
  颱風: { zhuyin: 'ㄊㄞˊ ㄈㄥ', pinyin: 'táifēng', meaning: 'typhoon', pos: 'Noun' },
  地震: { zhuyin: 'ㄉㄧˋ ㄓㄣˋ', pinyin: 'dìzhèn', meaning: 'earthquake', pos: 'Noun' },
  回收: { zhuyin: 'ㄏㄨㄟˊ ㄕㄡ', pinyin: 'huíshōu', meaning: 'recycling / to recycle', pos: 'Verb/Noun' },
};

const DEMO_TW_GRAMMAR_DICT: Record<string, Omit<EnrichedGrammarDraft, 'pattern'>> = {
  '一⋯⋯就⋯⋯': {
    title: 'As soon as ..., then ...',
    notes: 'Expresses that the second action happens immediately after the first action.',
    example: '我一搭上捷運就開始複習今天的字卡。',
    exampleZhuyin: 'ㄨㄛˇ ㄧˋ ㄉㄚ ㄕㄤˋ ㄐㄧㄝˊ ㄩㄣˋ ㄐㄧㄡˋ ㄎㄞ ㄕˇ ㄈㄨˋ ㄒㄧˊ ㄐㄧㄣ ㄊㄧㄢ ㄉㄜ˙ ㄗˋ ㄎㄚˇ。',
    exampleEnglish: 'As soon as I got on the MRT, I started reviewing today’s flashcards.',
    matchHints: ['一', '就'],
  },
  '除了⋯⋯以外': {
    title: 'Besides / Except for ...',
    notes: 'Often paired with 還 / 也 (in addition to) or 都 (except for).',
    example: '除了珍珠奶茶以外，我也很喜歡喝四季春。',
    exampleZhuyin: 'ㄔㄨˊ ㄌㄜ˙ ㄓㄣ ㄓㄨ ㄋㄞˇ ㄔㄚˊ ㄧˇ ㄨㄞˋ，ㄨㄛˇ ㄧㄝˇ ㄏㄣˇ ㄒㄧˇ ㄏㄨㄢ ㄏㄜ ㄙˋ ㄐㄧˋ ㄔㄨㄣ。',
    exampleEnglish: 'Besides bubble milk tea, I also really like drinking Four Seasons oolong tea.',
    matchHints: ['除了', '以外'],
  },
  '連⋯⋯都⋯⋯': {
    title: 'Even ... (emphasis)',
    notes: 'Emphasizes an unexpected or extreme example using 連 + noun/phrase + 都/也.',
    example: '這家夜市攤位太好吃了，連外國朋友都特地來排隊。',
    exampleZhuyin: 'ㄓㄜˋ ㄐㄧㄚ ㄧㄝˋ ㄕˋ ㄊㄢ ㄨㄟˋ ㄊㄞˋ ㄏㄠˇ ㄔ ㄌㄜ˙，ㄌㄧㄢˊ ㄨㄞˋ ㄍㄨㄛˊ ㄆㄥˊ ㄧㄡˇ ㄉㄡ ㄊㄜˋ ㄉㄧˋ ㄌㄞˊ ㄆㄞˊ ㄉㄨㄟˋ。',
    exampleEnglish: 'This night market stall is so good that even foreign friends come specially to line up.',
    matchHints: ['連', '都'],
  },
  '不但⋯⋯而且⋯⋯': {
    title: 'Not only ..., but also ...',
    notes: 'Adds a stronger or complementary point in the second clause.',
    example: '搭高鐵去臺南不但很快，而且座位很舒服。',
    exampleZhuyin: 'ㄉㄚ ㄍㄠ ㄊㄧㄝˇ ㄑㄩˋ ㄊㄞˊ ㄋㄢˊ ㄅㄨˊ ㄉㄢˋ ㄏㄣˇ ㄎㄨㄞˋ，ㄦˊ ㄑㄧㄝˇ ㄗㄨㄛˋ ㄨㄟˋ ㄏㄣˇ ㄕㄨ ㄈㄨˊ。',
    exampleEnglish: 'Taking the High Speed Rail to Tainan is not only fast, but the seats are also very comfortable.',
    matchHints: ['不但', '而且'],
  },
  '因為⋯⋯所以⋯⋯': {
    title: 'Because ..., therefore ...',
    notes: 'Standard cause-and-effect clause pair in Mandarin.',
    example: '因為今天下大雨，所以我決定在家用軟體練習閱讀。',
    exampleZhuyin: 'ㄧㄣ ㄨㄟˋ ㄐㄧㄣ ㄊㄧㄢ ㄒㄧㄚˋ ㄉㄚˋ ㄩˇ，ㄙㄨㄛˇ ㄧˇ ㄨㄛˇ ㄐㄩㄝˊ ㄉㄧㄥˋ ㄗㄞˋ ㄐㄧㄚ ㄩㄥˋ ㄖㄨㄢˇ ㄊㄧˇ ㄌㄧㄢˋ ㄒㄧˊ ㄩㄝˋ ㄉㄨˊ。',
    exampleEnglish: 'Because it rained heavily today, I decided to stay home and practice reading with the app.',
    matchHints: ['因為', '所以'],
  },
  '如果⋯⋯就⋯⋯': {
    title: 'If ..., then ...',
    notes: 'Expresses a conditional sentence; Taiwan spoken Mandarin also frequently uses 要是.',
    example: '如果週末天氣不錯，我們就一起去淡水散步。',
    exampleZhuyin: 'ㄖㄨˊ ㄍㄨㄛˇ ㄓㄡ ㄇㄛˋ ㄊㄧㄢ ㄑㄧˋ ㄅㄨˊ ㄘㄨㄛˋ，ㄨㄛˇ ㄇㄣ˙ ㄐㄧㄡˋ ㄧˋ ㄑㄧˇ ㄑㄩˋ ㄉㄢˋ ㄕㄨㄟˇ ㄙㄢˋ ㄅㄨˋ。',
    exampleEnglish: 'If the weather is nice this weekend, let’s go for a walk in Tamsui together.',
    matchHints: ['如果', '就'],
  },
};

export function enrichWordsInDemoMode(
  items: { hanzi: string; zhuyin: string; pinyin: string; meaning: string; pos?: string; notes?: string }[],
  existingLookup?: Map<string, { zhuyin: string; pinyin: string; meaning: string; pos?: string; notes?: string }>
): EnrichedWordDraft[] {
  return items.map((item) => {
    const hanzi = item.hanzi.trim();
    const alreadyComplete = Boolean(item.zhuyin.trim() && item.meaning.trim());
    if (alreadyComplete) {
      return {
        ...item,
        hanzi,
        source: 'provided',
      };
    }

    const fromExisting = existingLookup?.get(hanzi);
    const fromDict = DEMO_TW_WORD_DICT[hanzi];
    const match = fromDict || fromExisting;

    if (match) {
      return {
        hanzi,
        zhuyin: item.zhuyin.trim() || match.zhuyin,
        pinyin: item.pinyin.trim() || match.pinyin,
        meaning: item.meaning.trim() || match.meaning,
        pos: item.pos?.trim() || match.pos || 'Word',
        notes: item.notes?.trim() || match.notes,
        source: 'demo-dict',
      };
    }

    return {
      hanzi,
      zhuyin: item.zhuyin.trim(),
      pinyin: item.pinyin.trim(),
      meaning: item.meaning.trim() || '(Connect AI API key in Settings to auto-fill, or edit here)',
      pos: item.pos?.trim() || 'Word',
      notes: item.notes?.trim() || 'Demo Mode: connect an LLM API key for automatic lookup of any Traditional Chinese word',
      source: 'needs-edit',
    };
  });
}

export function enrichGrammarInDemoMode(patterns: string[]): EnrichedGrammarDraft[] {
  return patterns
    .map((p) => p.trim())
    .filter(Boolean)
    .map((raw) => {
      // Match normalized ellipsis variants (..., ……, ⋯⋯)
      const normalized = raw.replace(/\.{2,}|…+|⋯+/g, '⋯⋯');
      const match = DEMO_TW_GRAMMAR_DICT[normalized] || DEMO_TW_GRAMMAR_DICT[raw];
      if (match) {
        return {
          pattern: normalized,
          ...match,
        };
      }
      const hints = normalized
        .replace(/[⋯…+＋\s]+/g, ' ')
        .split(' ')
        .map((h) => h.replace(/字句|形容詞|動詞|名詞/g, '').trim())
        .filter((h) => /[\u4e00-\u9fff]/.test(h));

      return {
        pattern: raw,
        title: `Taiwanese Mandarin pattern: ${raw}`,
        notes: 'Connect an LLM API key in Settings to auto-generate detailed usage notes & examples, or edit directly below.',
        example: '',
        exampleZhuyin: '',
        exampleEnglish: '',
        matchHints: hints.length > 0 ? hints : [raw.slice(0, 1)],
      };
    });
}
