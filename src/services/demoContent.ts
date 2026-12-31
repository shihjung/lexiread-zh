import type {
  AdaptationNote,
  AdaptedTextItem,
  ContentType,
  DeduplicatedWord,
  GrammarTarget,
  ReadingParagraph,
  StoryItem,
  StoryLength,
  WordToken,
} from '../types';
import { sampleProgressionWeightedVocab } from '../utils/progressionWeighting';

const PUNCT_SET = new Set(['，', '。', '！', '？', '、', '；', '：', '「', '」', '（', '）', '⋯⋯', '—', '《', '》']);

function tok(
  text: string,
  zhuyin?: string,
  pinyin?: string,
  meaning?: string,
  pos?: string
): WordToken {
  if (PUNCT_SET.has(text)) {
    return { text, isPunctuation: true };
  }
  return { text, zhuyin, pinyin, meaning, pos };
}

const P = (ch: string): WordToken => ({ text: ch, isPunctuation: true });

interface DemoTemplate {
  contentType: ContentType;
  title: string;
  titleZhuyin: string;
  englishSummary: string;
  shortParagraphs: ReadingParagraph[];
  extraMediumParagraphs: ReadingParagraph[];
  grammarUsed: string[];
}

const DEMO_TEMPLATES: DemoTemplate[] = [
  {
    contentType: 'story',
    title: '搭捷運逛饒河夜市的夜晚',
    titleZhuyin: 'ㄉㄚ ㄐㄧㄝˊ ㄩㄣˋ ㄍㄨㄤˋ ㄖㄠˊ ㄏㄜˊ ㄧㄝˋ ㄕˋ ㄉㄜ˙ ㄧㄝˋ ㄨㄢˇ',
    grammarUsed: ['雖然⋯⋯但是⋯⋯', '比 + 形容詞', '把字句'],
    englishSummary:
      'After a busy week, you and your friend take the MRT to Raohe Night Market in Taipei. Although the night market is crowded, the snacks and seasonal fruit are cheaper and tastier than near school. You take photos on your phone, organize your favorite street food recommendations, and later share the whole Taiwanese night market culture experience on your blog.',
    shortParagraphs: [
      {
        tokens: [
          tok('星期五', 'ㄒㄧㄥ ㄑㄧˊ ㄨˇ', 'xīngqíwǔ', 'Friday', '時間詞'),
          tok('晚上', 'ㄨㄢˇ ㄕㄤˋ', 'wǎnshàng', 'evening', '時間詞'),
          P('，'),
          tok('朋友', 'ㄆㄥˊ ㄧㄡˇ', 'péngyou', 'friend', '名詞'),
          tok('問', 'ㄨㄣˋ', 'wèn', 'to ask', '動詞'),
          tok('我', 'ㄨㄛˇ', 'wǒ', 'me', '代名詞'),
          tok('什麼時候', 'ㄕㄣˊ ㄇㄜ˙ ㄕˊ ㄏㄡˋ', 'shénme shíhou', 'when', '疑問詞'),
          tok('有空', 'ㄧㄡˇ ㄎㄨㄥˋ', 'yǒukòng', 'to have free time', '動詞'),
          P('，'),
          tok('我們', 'ㄨㄛˇ ㄇㄣ˙', 'wǒmen', 'we', '代名詞'),
          tok('決定', 'ㄐㄩㄝˊ ㄉㄧㄥˋ', 'juédìng', 'to decide', '動詞'),
          tok('一起', 'ㄧˋ ㄑㄧˇ', 'yìqǐ', 'together', '副詞'),
          tok('搭', 'ㄉㄚ', 'dā', 'to take (transit)', '動詞'),
          tok('捷運', 'ㄐㄧㄝˊ ㄩㄣˋ', 'jiéyùn', 'MRT / metro (Taiwan)', '名詞'),
          tok('去', 'ㄑㄩˋ', 'qù', 'to go', '動詞'),
          tok('逛', 'ㄍㄨㄤˋ', 'guàng', 'to stroll around', '動詞'),
          tok('夜市', 'ㄧㄝˋ ㄕˋ', 'yèshì', 'night market', '名詞'),
          P('。'),
          tok('雖然', 'ㄙㄨㄟ ㄖㄢˊ', 'suīrán', 'although', '連接詞'),
          tok('人潮', 'ㄖㄣˊ ㄔㄠˊ', 'réncháo', 'crowd of people', '名詞'),
          tok('非常', 'ㄈㄟ ㄔㄤˊ', 'fēicháng', 'extremely', '副詞'),
          tok('多', 'ㄉㄨㄛ', 'duō', 'many', '形容詞'),
          P('，'),
          tok('但是', 'ㄉㄢˋ ㄕˋ', 'dànshì', 'but', '連接詞'),
          tok('熱鬧', 'ㄖㄜˋ ㄋㄠˋ', 'rènào', 'lively / bustling', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('環境', 'ㄏㄨㄢˊ ㄐㄧㄥˋ', 'huánjìng', 'environment / atmosphere', '名詞'),
          tok('讓', 'ㄖㄤˋ', 'ràng', 'to make', '動詞'),
          tok('我們', 'ㄨㄛˇ ㄇㄣ˙', 'wǒmen', 'us', '代名詞'),
          tok('覺得', 'ㄐㄩㄝˊ ㄉㄜ˙', 'juéde', 'to feel', '動詞'),
          tok('特別', 'ㄊㄜˋ ㄅㄧㄝˊ', 'tèbié', 'especially', '副詞'),
          tok('開心', 'ㄎㄞ ㄒㄧㄣ', 'kāixīn', 'happy', '形容詞'),
          P('。'),
        ],
      },
      {
        tokens: [
          tok('這裡', 'ㄓㄜˋ ㄌㄧˇ', 'zhèlǐ', 'here', '代名詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('小吃', 'ㄒㄧㄠˇ ㄔ', 'xiǎochī', 'street snacks (Taiwan)', '名詞'),
          tok('和', 'ㄏㄢˋ', 'hàn', 'and', '連接詞'),
          tok('水果', 'ㄕㄨㄟˇ ㄍㄨㄛˇ', 'shuǐguǒ', 'fruit', '名詞'),
          tok('比', 'ㄅㄧˇ', 'bǐ', 'compared to', '介詞'),
          tok('學校', 'ㄒㄩㄝˊ ㄒㄧㄠˋ', 'xuéxiào', 'school', '名詞'),
          tok('附近', 'ㄈㄨˋ ㄐㄧㄣˋ', 'fùjìn', 'nearby', '名詞'),
          tok('便宜', 'ㄆㄧㄢˊ ㄧˊ', 'piányi', 'affordable / cheap', '形容詞'),
          P('，'),
          tok('而且', 'ㄦˊ ㄑㄧㄝˇ', 'érqiě', 'moreover', '連接詞'),
          tok('每樣', 'ㄇㄟˇ ㄧㄤˋ', 'měiyàng', 'every kind', '代名詞'),
          tok('東西', 'ㄉㄨㄥ ㄒㄧ', 'dōngxi', 'thing', '名詞'),
          tok('都', 'ㄉㄡ', 'dōu', 'all', '副詞'),
          tok('很', 'ㄏㄣˇ', 'hěn', 'very', '副詞'),
          tok('好吃', 'ㄏㄠˇ ㄔ', 'hǎochī', 'delicious', '形容詞'),
          P('。'),
          tok('我', 'ㄨㄛˇ', 'wǒ', 'I', '代名詞'),
          tok('點', 'ㄉㄧㄢˇ', 'diǎn', 'to order', '動詞'),
          tok('了', 'ㄌㄜ˙', 'le', 'aspect particle', '助詞'),
          tok('一杯', 'ㄧˋ ㄅㄟ', 'yìbēi', 'a cup of', '數量詞'),
          tok('微糖', 'ㄨㄟˊ ㄊㄤˊ', 'wéitáng', 'less sugar (30% Taiwan tea order)', '名詞'),
          tok('珍珠奶茶', 'ㄓㄣ ㄓㄨ ㄋㄞˇ ㄔㄚˊ', 'zhēnzhū nǎichá', 'bubble milk tea', '名詞'),
          P('，'),
          tok('也', 'ㄧㄝˇ', 'yě', 'also', '副詞'),
          tok('用', 'ㄩㄥˋ', 'yòng', 'to use', '動詞'),
          tok('手機', 'ㄕㄡˇ ㄐㄧ', 'shǒujī', 'mobile phone', '名詞'),
          tok('把', 'ㄅㄚˇ', 'bǎ', 'disposal marker', '介詞'),
          tok('難忘', 'ㄋㄢˊ ㄨㄤˋ', 'nánwàng', 'unforgettable', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('文化', 'ㄨㄣˊ ㄏㄨㄚˋ', 'wénhuà', 'culture', '名詞'),
          tok('經驗', 'ㄐㄧㄥ ㄧㄢˋ', 'jīngyàn', 'experience', '名詞'),
          tok('記錄', 'ㄐㄧˋ ㄌㄨˋ', 'jìlù', 'to record', '動詞'),
          tok('下來', 'ㄒㄧㄚˋ ㄌㄞˊ', 'xiàlái', 'down (complement)', '補語'),
          P('。'),
        ],
      },
    ],
    extraMediumParagraphs: [
      {
        tokens: [
          tok('回家', 'ㄏㄨㄟˊ ㄐㄧㄚ', 'huíjiā', 'to return home', '動詞'),
          tok('後', 'ㄏㄡˋ', 'hòu', 'after', '方位詞'),
          P('，'),
          tok('我', 'ㄨㄛˇ', 'wǒ', 'I', '代名詞'),
          tok('把', 'ㄅㄚˇ', 'bǎ', 'disposal marker', '介詞'),
          tok('照片', 'ㄓㄠˋ ㄆㄧㄢˋ', 'zhàopiàn', 'photo', '名詞'),
          tok('傳到', 'ㄔㄨㄢˊ ㄉㄠˋ', 'chuándào', 'to transfer to', '動詞'),
          tok('電腦', 'ㄉㄧㄢˋ ㄋㄠˇ', 'diànnǎo', 'computer', '名詞'),
          tok('螢幕', 'ㄧㄥˊ ㄇㄨˋ', 'yíngmù', 'screen / monitor', '名詞'),
          tok('上', 'ㄕㄤˋ', 'shàng', 'on', '方位詞'),
          tok('慢慢', 'ㄇㄢˋ ㄇㄢˋ', 'mànmàn', 'slowly', '副詞'),
          tok('挑選', 'ㄊㄧㄠ ㄒㄩㄢˇ', 'tiāoxuǎn', 'to select', '動詞'),
          P('。'),
          tok('用', 'ㄩㄥˋ', 'yòng', 'using', '動詞'),
          tok('免費', 'ㄇㄧㄢˇ ㄈㄟˋ', 'miǎnfèi', 'free of charge', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('編輯', 'ㄅㄧㄢ ㄐㄧˊ', 'biānjí', 'editing', '動詞'),
          tok('軟體', 'ㄖㄨㄢˇ ㄊㄧˇ', 'ruǎntǐ', 'software', '名詞'),
          tok('整理', 'ㄓㄥˇ ㄌㄧˇ', 'zhěnglǐ', 'to organize', '動詞'),
          tok('好', 'ㄏㄠˇ', 'hǎo', 'completed', '補語'),
          tok('資料', 'ㄗ ㄌㄧㄠˋ', 'zīliào', 'materials / info', '名詞'),
          tok('後', 'ㄏㄡˋ', 'hòu', 'after', '方位詞'),
          P('，'),
          tok('我', 'ㄨㄛˇ', 'wǒ', 'I', '代名詞'),
          tok('把', 'ㄅㄚˇ', 'bǎ', 'disposal marker', '介詞'),
          tok('推薦', 'ㄊㄨㄟ ㄐㄧㄢˋ', 'tuījiàn', 'recommended', '動詞'),
          tok('攤位', 'ㄊㄢ ㄨㄟˋ', 'tānwèi', 'food stall / booth', '名詞'),
          tok('分享', 'ㄈㄣ ㄒㄧㄤˇ', 'fēnxiǎng', 'to share', '動詞'),
          tok('在', 'ㄗㄞˋ', 'zài', 'on', '介詞'),
          tok('部落格', 'ㄅㄨˋ ㄌㄨㄛˋ ㄍㄜˊ', 'bùluògé', 'blog', '名詞'),
          tok('裡', 'ㄌㄧˇ', 'lǐ', 'inside', '方位詞'),
          P('，'),
          tok('希望', 'ㄒㄧ ㄨㄤˋ', 'xīwàng', 'to hope', '動詞'),
          tok('給', 'ㄍㄟˇ', 'gěi', 'to give', '動詞'),
          tok('想', 'ㄒㄧㄤˇ', 'xiǎng', 'to want', '助動詞'),
          tok('來', 'ㄌㄞˊ', 'lái', 'to come', '動詞'),
          tok('臺北', 'ㄊㄞˊ ㄅㄟˇ', 'Táiběi', 'Taipei', '專有名詞'),
          tok('旅行', 'ㄌㄩˇ ㄒㄧㄥˊ', 'lǚxíng', 'to travel', '動詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('朋友', 'ㄆㄥˊ ㄧㄡˇ', 'péngyou', 'friends', '名詞'),
          tok('實用的', 'ㄕˊ ㄩㄥˋ ㄉㄜ˙', 'shíyòng de', 'practical', '形容詞'),
          tok('建議', 'ㄐㄧㄢˋ ㄧˋ', 'jiànyì', 'suggestions', '名詞'),
          P('。'),
        ],
      },
    ],
  },
  {
    contentType: 'dialogue',
    title: '超商午休與學習軟體討論',
    titleZhuyin: 'ㄔㄠ ㄕㄤ ㄨˇ ㄒㄧㄡ ㄩˇ ㄒㄩㄝˊ ㄒㄧˊ ㄖㄨㄢˇ ㄊㄧˇ ㄊㄠˇ ㄌㄨㄣˋ',
    grammarUsed: ['雖然⋯⋯但是⋯⋯', '比 + 形容詞', '把字句', '越⋯⋯越⋯⋯'],
    englishSummary:
      'During a lunch break at a convenience store near campus, Yu-Ting and Bo-Han chat over bento boxes and bubble tea. They compare taking the bus versus the MRT, and discuss how using a local Taiwanese Mandarin reading app helps them turn daily study into an enjoyable habit.',
    shortParagraphs: [
      {
        speaker: '怡君',
        tokens: [
          tok('柏翰', 'ㄅㄛˊ ㄏㄢˋ', 'Bóhàn', 'Bo-Han (Taiwanese name)', '專有名詞'),
          P('，'),
          tok('你', 'ㄋㄧˇ', 'nǐ', 'you', '代名詞'),
          tok('今天', 'ㄐㄧㄣ ㄊㄧㄢ', 'jīntiān', 'today', '時間詞'),
          tok('中午', 'ㄓㄨㄥ ㄨˇ', 'zhōngwǔ', 'noon', '時間詞'),
          tok('買', 'ㄇㄞˇ', 'mǎi', 'to buy', '動詞'),
          tok('了', 'ㄌㄜ˙', 'le', 'particle', '助詞'),
          tok('什麼', 'ㄕㄣˊ ㄇㄜ˙', 'shénme', 'what', '疑問詞'),
          tok('便當', 'ㄅㄧㄢˋ ㄉㄤ', 'biàndāng', 'bento / boxed meal', '名詞'),
          P('？'),
        ],
      },
      {
        speaker: '柏翰',
        tokens: [
          tok('我', 'ㄨㄛˇ', 'wǒ', 'I', '代名詞'),
          tok('在', 'ㄗㄞˋ', 'zài', 'at', '介詞'),
          tok('學校', 'ㄒㄩㄝˊ ㄒㄧㄠˋ', 'xuéxiào', 'school', '名詞'),
          tok('附近', 'ㄈㄨˋ ㄐㄧㄣˋ', 'fùjìn', 'nearby', '名詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('超商', 'ㄔㄠ ㄕㄤ', 'chāoshāng', 'convenience store', '名詞'),
          tok('買', 'ㄇㄞˇ', 'mǎi', 'to buy', '動詞'),
          tok('了', 'ㄌㄜ˙', 'le', 'particle', '助詞'),
          tok('雞腿', 'ㄐㄧ ㄊㄨㄟˇ', 'jītuǐ', 'chicken leg', '名詞'),
          tok('便當', 'ㄅㄧㄢˋ ㄉㄤ', 'biàndāng', 'bento', '名詞'),
          P('。'),
          tok('雖然', 'ㄙㄨㄟ ㄖㄢˊ', 'suīrán', 'although', '連接詞'),
          tok('價格', 'ㄐㄧㄚˋ ㄍㄜˊ', 'jiàgé', 'price', '名詞'),
          tok('比', 'ㄅㄧˇ', 'bǐ', 'compared to', '介詞'),
          tok('以前', 'ㄧˇ ㄑㄧㄢˊ', 'yǐqián', 'before', '時間詞'),
          tok('高', 'ㄍㄠ', 'gāo', 'high', '形容詞'),
          tok('一點', 'ㄧˋ ㄉㄧㄢˇ', 'yìdiǎn', 'a little', '副詞'),
          P('，'),
          tok('但是', 'ㄉㄢˋ ㄕˋ', 'dànshì', 'but', '連接詞'),
          tok('微波', 'ㄨㄟˊ ㄅㄛ', 'wéibō', 'to microwave', '動詞'),
          tok('很', 'ㄏㄣˇ', 'hěn', 'very', '副詞'),
          tok('方便', 'ㄈㄤ ㄅㄧㄢˋ', 'fāngbiàn', 'convenient', '形容詞'),
          P('，'),
          tok('味道', 'ㄨㄟˋ ㄉㄠˋ', 'wèidào', 'flavor / taste', '名詞'),
          tok('也', 'ㄧㄝˇ', 'yě', 'also', '副詞'),
          tok('不錯', 'ㄅㄨˊ ㄘㄨㄛˋ', 'búcuò', 'not bad', '形容詞'),
          P('！'),
        ],
      },
      {
        speaker: '怡君',
        tokens: [
          tok('對了', 'ㄉㄨㄟˋ ㄌㄜ˙', 'duìle', 'by the way', '慣用語'),
          P('，'),
          tok('你', 'ㄋㄧˇ', 'nǐ', 'you', '代名詞'),
          tok('電腦', 'ㄉㄧㄢˋ ㄋㄠˇ', 'diànnǎo', 'computer', '名詞'),
          tok('螢幕', 'ㄧㄥˊ ㄇㄨˋ', 'yíngmù', 'screen', '名詞'),
          tok('上', 'ㄕㄤˋ', 'shàng', 'on', '方位詞'),
          tok('開著', 'ㄎㄞ ㄓㄜ˙', 'kāizhe', 'having open', '動詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('是', 'ㄕˋ', 'shì', 'is', '動詞'),
          tok('什麼', 'ㄕㄣˊ ㄇㄜ˙', 'shénme', 'what', '疑問詞'),
          tok('軟體', 'ㄖㄨㄢˇ ㄊㄧˇ', 'ruǎntǐ', 'software', '名詞'),
          P('？'),
          tok('看起來', 'ㄎㄢˋ ㄑㄧˇ ㄌㄞˊ', 'kànqǐlái', 'looks like', '動詞'),
          tok('很', 'ㄏㄣˇ', 'hěn', 'very', '副詞'),
          tok('有趣', 'ㄧㄡˇ ㄑㄩˋ', 'yǒuqù', 'interesting', '形容詞'),
          P('。'),
        ],
      },
      {
        speaker: '柏翰',
        tokens: [
          tok('這', 'ㄓㄜˋ', 'zhè', 'this', '代名詞'),
          tok('是', 'ㄕˋ', 'shì', 'is', '動詞'),
          tok('練習', 'ㄌㄧㄢˋ ㄒㄧˊ', 'liànxí', 'practicing', '動詞'),
          tok('華語', 'ㄏㄨㄚˊ ㄩˇ', 'Huáyǔ', 'Mandarin Chinese (Taiwan term)', '名詞'),
          tok('閱讀', 'ㄩㄝˋ ㄉㄨˊ', 'yuèdú', 'reading', '動詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('工具', 'ㄍㄨㄥ ㄐㄩˋ', 'gōngjù', 'tool', '名詞'),
          P('。'),
          tok('我', 'ㄨㄛˇ', 'wǒ', 'I', '代名詞'),
          tok('把', 'ㄅㄚˇ', 'bǎ', 'disposal marker', '介詞'),
          tok('課本', 'ㄎㄜˋ ㄅㄣˇ', 'kèběn', 'textbook', '名詞'),
          tok('和', 'ㄏㄢˋ', 'hàn', 'and', '連接詞'),
          tok('測驗', 'ㄘㄜˋ ㄧㄢˋ', 'cèyàn', 'exam / test', '名詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('詞彙', 'ㄘˊ ㄏㄨㄟˋ', 'cíhuì', 'vocabulary', '名詞'),
          tok('放', 'ㄈㄤˋ', 'fàng', 'to put', '動詞'),
          tok('進去', 'ㄐㄧㄣˋ ㄑㄩˋ', 'jìnqù', 'into', '補語'),
          P('，'),
          tok('每天', 'ㄇㄟˇ ㄊㄧㄢ', 'měitiān', 'every day', '時間詞'),
          tok('讀', 'ㄉㄨˊ', 'dú', 'to read', '動詞'),
          tok('一篇', 'ㄧˋ ㄆㄧㄢ', 'yìpiān', 'one passage', '數量詞'),
          P('，'),
          tok('越', 'ㄩㄝˋ', 'yuè', 'the more', '副詞'),
          tok('讀', 'ㄉㄨˊ', 'dú', 'read', '動詞'),
          tok('越', 'ㄩㄝˋ', 'yuè', 'the more', '副詞'),
          tok('有', 'ㄧㄡˇ', 'yǒu', 'to have', '動詞'),
          tok('信心', 'ㄒㄧㄣˋ ㄒㄧㄣ', 'xìnxīn', 'confidence', '名詞'),
          P('！'),
        ],
      },
    ],
    extraMediumParagraphs: [
      {
        speaker: '怡君',
        tokens: [
          tok('真棒', 'ㄓㄣ ㄅㄤˋ', 'zhēnbàng', 'really awesome', '形容詞'),
          P('！'),
          tok('我們', 'ㄨㄛˇ ㄇㄣ˙', 'wǒmen', 'we', '代名詞'),
          tok('週末', 'ㄓㄡ ㄇㄛˋ', 'zhōumò', 'weekend', '時間詞'),
          tok('可以', 'ㄎㄜˇ ㄧˇ', 'kěyǐ', 'can', '助動詞'),
          tok('去', 'ㄑㄩˋ', 'qù', 'go to', '動詞'),
          tok('安靜', 'ㄢ ㄐㄧㄥˋ', 'ānjìng', 'quiet', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('咖啡廳', 'ㄎㄚ ㄈㄟ ㄊㄧㄥ', 'kāfēitīng', 'cafe', '名詞'),
          tok('一起', 'ㄧˋ ㄑㄧˇ', 'yìqǐ', 'together', '副詞'),
          tok('討論', 'ㄊㄠˇ ㄌㄨㄣˋ', 'tǎolùn', 'to discuss', '動詞'),
          tok('學習', 'ㄒㄩㄝˊ ㄒㄧˊ', 'xuéxí', 'study', '動詞'),
          tok('建議', 'ㄐㄧㄢˋ ㄧˋ', 'jiànyì', 'suggestions', '名詞'),
          P('，'),
          tok('順便', 'ㄕㄨㄣˋ ㄅㄧㄢˋ', 'shùnbiàn', 'conveniently / while at it', '副詞'),
          tok('喝', 'ㄏㄜ', 'hē', 'to drink', '動詞'),
          tok('珍珠奶茶', 'ㄓㄣ ㄓㄨ ㄋㄞˇ ㄔㄚˊ', 'zhēnzhū nǎichá', 'bubble milk tea', '名詞'),
          P('。'),
        ],
      },
      {
        speaker: '柏翰',
        tokens: [
          tok('好啊', 'ㄏㄠˇ ㄚ˙', 'hǎo a', 'sounds great', '嘆詞'),
          P('！'),
          tok('搭', 'ㄉㄚ', 'dā', 'take', '動詞'),
          tok('公車', 'ㄍㄨㄥ ㄔㄜ', 'gōngchē', 'bus', '名詞'),
          tok('或', 'ㄏㄨㄛˋ', 'huò', 'or', '連接詞'),
          tok('捷運', 'ㄐㄧㄝˊ ㄩㄣˋ', 'jiéyùn', 'MRT', '名詞'),
          tok('都', 'ㄉㄡ', 'dōu', 'both', '副詞'),
          tok('很', 'ㄏㄣˇ', 'hěn', 'very', '副詞'),
          tok('快', 'ㄎㄨㄞˋ', 'kuài', 'fast', '形容詞'),
          P('，'),
          tok('我', 'ㄨㄛˇ', 'wǒ', 'I', '代名詞'),
          tok('再', 'ㄗㄞˋ', 'zài', 'then / later', '副詞'),
          tok('把', 'ㄅㄚˇ', 'bǎ', 'disposal marker', '介詞'),
          tok('部落格', 'ㄅㄨˋ ㄌㄨㄛˋ ㄍㄜˊ', 'bùluògé', 'blog', '名詞'),
          tok('資料', 'ㄗ ㄌㄧㄠˋ', 'zīliào', 'materials', '名詞'),
          tok('準備', 'ㄓㄨㄣˇ ㄅㄟˋ', 'zhǔnbèi', 'to prepare', '動詞'),
          tok('好', 'ㄏㄠˇ', 'hǎo', 'ready', '補語'),
          tok('分享', 'ㄈㄣ ㄒㄧㄤˇ', 'fēnxiǎng', 'to share', '動詞'),
          tok('給', 'ㄍㄟˇ', 'gěi', 'to', '介詞'),
          tok('你', 'ㄋㄧˇ', 'nǐ', 'you', '代名詞'),
          P('。'),
        ],
      },
    ],
  },
  {
    contentType: 'essay',
    title: '在日常節奏中培養閱讀習慣',
    titleZhuyin: 'ㄗㄞˋ ㄖˋ ㄔㄤˊ ㄐㄧㄝˊ ㄗㄡˋ ㄓㄨㄥ ㄆㄟˊ ㄧㄤˇ ㄩㄝˋ ㄉㄨˊ ㄒㄧˊ ㄍㄨㄢˋ',
    grammarUsed: ['雖然⋯⋯但是⋯⋯', '比 + 形容詞', '越⋯⋯越⋯⋯'],
    englishSummary:
      'This mini-essay reflects on building a daily reading habit in a busy modern lifestyle. Although phones and computer screens constantly compete for attention, reading short graded passages during an MRT or bus commute is more effective than cramming once a week. The more consistently you read in context, the more natural Taiwanese Mandarin feels.',
    shortParagraphs: [
      {
        tokens: [
          tok('現代人', 'ㄒㄧㄢˋ ㄉㄞˋ ㄖㄣˊ', 'xiàndàirén', 'modern people', '名詞'),
          tok('每天', 'ㄇㄟˇ ㄊㄧㄢ', 'měitiān', 'every day', '時間詞'),
          tok('盯著', 'ㄉㄧㄥ ㄓㄜ˙', 'dīngzhe', 'staring at', '動詞'),
          tok('手機', 'ㄕㄡˇ ㄐㄧ', 'shǒujī', 'mobile phone', '名詞'),
          tok('和', 'ㄏㄢˋ', 'hàn', 'and', '連接詞'),
          tok('電腦', 'ㄉㄧㄢˋ ㄋㄠˇ', 'diànnǎo', 'computer', '名詞'),
          tok('螢幕', 'ㄧㄥˊ ㄇㄨˋ', 'yíngmù', 'screen', '名詞'),
          P('，'),
          tok('往往', 'ㄨㄤˇ ㄨㄤˇ', 'wǎngwǎng', 'often / frequently', '副詞'),
          tok('很難', 'ㄏㄣˇ ㄋㄢˊ', 'hěnnán', 'very hard to', '形容詞'),
          tok('保持', 'ㄅㄠˇ ㄔˊ', 'bǎochí', 'to maintain', '動詞'),
          tok('專心', 'ㄓㄨㄢ ㄒㄧㄣ', 'zhuānxīn', 'focus / concentration', '形容詞'),
          P('。'),
          tok('雖然', 'ㄙㄨㄟ ㄖㄢˊ', 'suīrán', 'although', '連接詞'),
          tok('網路', 'ㄨㄤˇ ㄌㄨˋ', 'wǎnglù', 'internet', '名詞'),
          tok('上', 'ㄕㄤˋ', 'shàng', 'on', '方位詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('資料', 'ㄗ ㄌㄧㄠˋ', 'zīliào', 'information', '名詞'),
          tok('非常', 'ㄈㄟ ㄔㄤˊ', 'fēicháng', 'extremely', '副詞'),
          tok('豐富', 'ㄈㄥ ㄈㄨˋ', 'fēngfù', 'abundant / rich', '形容詞'),
          P('，'),
          tok('但是', 'ㄉㄢˋ ㄕˋ', 'dànshì', 'but', '連接詞'),
          tok('沒有', 'ㄇㄟˊ ㄧㄡˇ', 'méiyǒu', 'without', '動詞'),
          tok('合適', 'ㄏㄜˊ ㄕˋ', 'héshì', 'suitable', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('學習', 'ㄒㄩㄝˊ ㄒㄧˊ', 'xuéxí', 'learning', '動詞'),
          tok('環境', 'ㄏㄨㄢˊ ㄐㄧㄥˋ', 'huánjìng', 'environment', '名詞'),
          P('，'),
          tok('就', 'ㄐㄧㄡˋ', 'jiù', 'then', '副詞'),
          tok('容易', 'ㄖㄨㄥˊ ㄧˋ', 'róngyì', 'easy to', '形容詞'),
          tok('分心', 'ㄈㄣ ㄒㄧㄣ', 'fēnxīn', 'to get distracted', '動詞'),
          P('。'),
        ],
      },
      {
        tokens: [
          tok('其實', 'ㄑㄧˊ ㄕˊ', 'qíshí', 'actually', '副詞'),
          P('，'),
          tok('利用', 'ㄌㄧˋ ㄩㄥˋ', 'lìyòng', 'to make use of', '動詞'),
          tok('早上', 'ㄗㄠˇ ㄕㄤˋ', 'zǎoshàng', 'morning', '時間詞'),
          tok('搭', 'ㄉㄚ', 'dā', 'taking', '動詞'),
          tok('捷運', 'ㄐㄧㄝˊ ㄩㄣˋ', 'jiéyùn', 'MRT', '名詞'),
          tok('或', 'ㄏㄨㄛˋ', 'huò', 'or', '連接詞'),
          tok('公車', 'ㄍㄨㄥ ㄔㄜ', 'gōngchē', 'bus', '名詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('十分鐘', 'ㄕˊ ㄈㄣ ㄓㄨㄥ', 'shífēnzhōng', 'ten minutes', '時間詞'),
          tok('練習', 'ㄌㄧㄢˋ ㄒㄧˊ', 'liànxí', 'to practice', '動詞'),
          tok('短文', 'ㄉㄨㄢˇ ㄨㄣˊ', 'duǎnwén', 'short passage', '名詞'),
          P('，'),
          tok('比', 'ㄅㄧˇ', 'bǐ', 'compared to', '介詞'),
          tok('週末', 'ㄓㄡ ㄇㄛˋ', 'zhōumò', 'weekend', '時間詞'),
          tok('一次', 'ㄧˊ ㄘˋ', 'yícì', 'all at once', '數量詞'),
          tok('背', 'ㄅㄟˋ', 'bèi', 'to memorize', '動詞'),
          tok('很多', 'ㄏㄣˇ ㄉㄨㄛ', 'hěnduō', 'many', '形容詞'),
          tok('生詞', 'ㄕㄥ ㄘˊ', 'shēngcí', 'new words', '名詞'),
          tok('更', 'ㄍㄥˋ', 'gèng', 'even more', '副詞'),
          tok('有效', 'ㄧㄡˇ ㄒㄧㄠˋ', 'yǒuxiào', 'effective', '形容詞'),
          P('。'),
          tok('只要', 'ㄓˇ ㄧㄠˋ', 'zhǐyào', 'as long as', '連接詞'),
          tok('養成', 'ㄧㄤˇ ㄔㄥˊ', 'yǎngchéng', 'to form / cultivate', '動詞'),
          tok('習慣', 'ㄒㄧˊ ㄍㄨㄢˋ', 'xíguàn', 'habit', '名詞'),
          P('，'),
          tok('語感', 'ㄩˇ ㄍㄢˇ', 'yǔgǎn', 'language intuition', '名詞'),
          tok('就會', 'ㄐㄧㄡˋ ㄏㄨㄟˋ', 'jiùhuì', 'will naturally', '副詞'),
          tok('越', 'ㄩㄝˋ', 'yuè', 'the more', '副詞'),
          tok('累積', 'ㄌㄟˇ ㄐㄧ', 'lěijī', 'accumulate', '動詞'),
          tok('越', 'ㄩㄝˋ', 'yuè', 'the more', '副詞'),
          tok('自然', 'ㄗˋ ㄖㄢˊ', 'zìrán', 'natural', '形容詞'),
          P('。'),
        ],
      },
    ],
    extraMediumParagraphs: [
      {
        tokens: [
          tok('我', 'ㄨㄛˇ', 'wǒ', 'I', '代名詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('建議', 'ㄐㄧㄢˋ ㄧˋ', 'jiànyì', 'suggestion', '名詞'),
          tok('是', 'ㄕˋ', 'shì', 'is', '動詞'),
          tok('把', 'ㄅㄚˇ', 'bǎ', 'disposal marker', '介詞'),
          tok('生活', 'ㄕㄥ ㄏㄨㄛˊ', 'shēnghuó', 'daily life', '名詞'),
          tok('經驗', 'ㄐㄧㄥ ㄧㄢˋ', 'jīngyàn', 'experience', '名詞'),
          tok('和', 'ㄏㄢˋ', 'hàn', 'and', '連接詞'),
          tok('語言', 'ㄩˇ ㄧㄢˊ', 'yǔyán', 'language', '名詞'),
          tok('文化', 'ㄨㄣˊ ㄏㄨㄚˋ', 'wénhuà', 'culture', '名詞'),
          tok('結合', 'ㄐㄧㄝˊ ㄏㄜˊ', 'jiéhé', 'to combine', '動詞'),
          tok('起來', 'ㄑㄧˇ ㄌㄞˊ', 'qǐlái', 'together (complement)', '補語'),
          P('。'),
          tok('當', 'ㄉㄤ', 'dāng', 'when', '介詞'),
          tok('你', 'ㄋㄧˇ', 'nǐ', 'you', '代名詞'),
          tok('把', 'ㄅㄚˇ', 'bǎ', 'disposal marker', '介詞'),
          tok('心得', 'ㄒㄧㄣ ㄉㄜˊ', 'xīndé', 'reflections / takeaways', '名詞'),
          tok('寫在', 'ㄒㄧㄝˇ ㄗㄞˋ', 'xiězài', 'write on', '動詞'),
          tok('部落格', 'ㄅㄨˋ ㄌㄨㄛˋ ㄍㄜˊ', 'bùluògé', 'blog', '名詞'),
          tok('並', 'ㄅㄧㄥˋ', 'bìng', 'and', '連接詞'),
          tok('與', 'ㄩˇ', 'yǔ', 'with', '介詞'),
          tok('朋友', 'ㄆㄥˊ ㄧㄡˇ', 'péngyou', 'friends', '名詞'),
          tok('討論', 'ㄊㄠˇ ㄌㄨㄣˋ', 'tǎolùn', 'to discuss', '動詞'),
          tok('時', 'ㄕˊ', 'shí', 'when', '時間詞'),
          P('，'),
          tok('每次', 'ㄇㄟˇ ㄘˋ', 'měicì', 'every time', '數量詞'),
          tok('閱讀', 'ㄩㄝˋ ㄉㄨˊ', 'yuèdú', 'reading', '動詞'),
          tok('都', 'ㄉㄡ', 'dōu', 'all', '副詞'),
          tok('會', 'ㄏㄨㄟˋ', 'huì', 'will', '助動詞'),
          tok('成為', 'ㄔㄥˊ ㄨㄟˊ', 'chéngwéi', 'to become', '動詞'),
          tok('有趣', 'ㄧㄡˇ ㄑㄩˋ', 'yǒuqù', 'interesting', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('機會', 'ㄐㄧ ㄏㄨㄟˋ', 'jīhuì', 'opportunity', '名詞'),
          P('。'),
        ],
      },
    ],
  },
  {
    contentType: 'journal',
    title: '週日小記：淡水河畔與新筆記',
    titleZhuyin: 'ㄓㄡ ㄖˋ ㄒㄧㄠˇ ㄐㄧˋ：ㄉㄢˋ ㄕㄨㄟˇ ㄏㄜˊ ㄆㄢˋ ㄩˇ ㄒㄧㄣ ㄅㄧˇ ㄐㄧˋ',
    grammarUsed: ['雖然⋯⋯但是⋯⋯', '把字句', '比 + 形容詞'],
    englishSummary:
      'A Sunday journal entry describing a peaceful morning taking the MRT to Tamsui. Although the morning breeze felt slightly cool, the riverside weather was nicer than yesterday. After eating local snacks and buying fresh fruit, you returned to a quiet cafe to organize your Taiwanese Mandarin flashcards and write down your weekly reflections.',
    shortParagraphs: [
      {
        tokens: [
          tok('今天', 'ㄐㄧㄣ ㄊㄧㄢ', 'jīntiān', 'today', '時間詞'),
          tok('早上', 'ㄗㄠˇ ㄕㄤˋ', 'zǎoshàng', 'morning', '時間詞'),
          tok('天氣', 'ㄊㄧㄢ ㄑㄧˋ', 'tiānqì', 'weather', '名詞'),
          tok('比', 'ㄅㄧˇ', 'bǐ', 'compared to', '介詞'),
          tok('昨天', 'ㄗㄨㄛˊ ㄊㄧㄢ', 'zuótiān', 'yesterday', '時間詞'),
          tok('涼爽', 'ㄌㄧㄤˊ ㄕㄨㄤˇ', 'liángshuǎng', 'cool and refreshing', '形容詞'),
          P('，'),
          tok('我', 'ㄨㄛˇ', 'wǒ', 'I', '代名詞'),
          tok('臨時', 'ㄌㄧㄣˊ ㄕˊ', 'línshí', 'on the spur of the moment', '副詞'),
          tok('決定', 'ㄐㄩㄝˊ ㄉㄧㄥˋ', 'juédìng', 'to decide', '動詞'),
          tok('搭', 'ㄉㄚ', 'dā', 'to take', '動詞'),
          tok('捷運', 'ㄐㄧㄝˊ ㄩㄣˋ', 'jiéyùn', 'MRT', '名詞'),
          tok('去', 'ㄑㄩˋ', 'qù', 'to go to', '動詞'),
          tok('淡水', 'ㄉㄢˋ ㄕㄨㄟˇ', 'Dànshuǐ', 'Tamsui (New Taipei)', '專有名詞'),
          tok('散步', 'ㄙㄢˋ ㄅㄨˋ', 'sànbù', 'to take a walk', '動詞'),
          P('。'),
          tok('雖然', 'ㄙㄨㄟ ㄖㄢˊ', 'suīrán', 'although', '連接詞'),
          tok('車程', 'ㄔㄜ ㄔㄥˊ', 'chēchéng', 'ride duration', '名詞'),
          tok('需要', 'ㄒㄩ ㄧㄠˋ', 'xūyào', 'to require / take', '動詞'),
          tok('四十', 'ㄙˋ ㄕˊ', 'sìshí', 'forty', '數詞'),
          tok('分鐘', 'ㄈㄣ ㄓㄨㄥ', 'fēnzhōng', 'minutes', '名詞'),
          P('，'),
          tok('但是', 'ㄉㄢˋ ㄕˋ', 'dànshì', 'but', '連接詞'),
          tok('沿途', 'ㄧㄢˊ ㄊㄨˊ', 'yántú', 'along the way', '名詞'),
          tok('風景', 'ㄈㄥ ㄐㄧㄥˇ', 'fēngjǐng', 'scenery', '名詞'),
          tok('特別', 'ㄊㄜˋ ㄅㄧㄝˊ', 'tèbié', 'especially', '副詞'),
          tok('漂亮', 'ㄆㄧㄠˋ ㄌㄧㄤˋ', 'piàoliang', 'beautiful', '形容詞'),
          P('。'),
        ],
      },
      {
        tokens: [
          tok('下午', 'ㄒㄧㄚˋ ㄨˇ', 'xiàwǔ', 'afternoon', '時間詞'),
          tok('回', 'ㄏㄨㄟˊ', 'huí', 'return to', '動詞'),
          tok('臺北', 'ㄊㄞˊ ㄅㄟˇ', 'Táiběi', 'Taipei', '專有名詞'),
          tok('後', 'ㄏㄡˋ', 'hòu', 'after', '方位詞'),
          P('，'),
          tok('我', 'ㄨㄛˇ', 'wǒ', 'I', '代名詞'),
          tok('找了', 'ㄓㄠˇ ㄌㄜ˙', 'zhǎole', 'found', '動詞'),
          tok('一家', 'ㄧˋ ㄐㄧㄚ', 'yìjiā', 'one (shop)', '數量詞'),
          tok('安靜', 'ㄢ ㄐㄧㄥˋ', 'ānjìng', 'quiet', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('咖啡廳', 'ㄎㄚ ㄈㄟ ㄊㄧㄥ', 'kāfēitīng', 'cafe', '名詞'),
          P('，'),
          tok('把', 'ㄅㄚˇ', 'bǎ', 'disposal marker', '介詞'),
          tok('這週', 'ㄓㄜˋ ㄓㄡ', 'zhèzhōu', 'this week', '時間詞'),
          tok('不熟', 'ㄅㄨˋ ㄕㄡˊ', 'bùshóu', 'unfamiliar', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('詞彙', 'ㄘˊ ㄏㄨㄟˋ', 'cíhuì', 'vocabulary', '名詞'),
          tok('整理', 'ㄓㄥˇ ㄌㄧˇ', 'zhěnglǐ', 'to organize', '動詞'),
          tok('到', 'ㄉㄠˋ', 'dào', 'into', '介詞'),
          tok('複習', 'ㄈㄨˋ ㄒㄧˊ', 'fùxí', 'review', '動詞'),
          tok('軟體', 'ㄖㄨㄢˇ ㄊㄧˇ', 'ruǎntǐ', 'software', '名詞'),
          tok('裡', 'ㄌㄧˇ', 'lǐ', 'inside', '方位詞'),
          P('，'),
          tok('覺得', 'ㄐㄩㄝˊ ㄉㄜ˙', 'juéde', 'felt', '動詞'),
          tok('這', 'ㄓㄜˋ', 'zhè', 'this', '代名詞'),
          tok('是', 'ㄕˋ', 'shì', 'is', '動詞'),
          tok('很', 'ㄏㄣˇ', 'hěn', 'very', '副詞'),
          tok('充實', 'ㄔㄨㄥ ㄕˊ', 'chōngshí', 'fulfilling', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('週末', 'ㄓㄡ ㄇㄛˋ', 'zhōumò', 'weekend', '時間詞'),
          P('。'),
        ],
      },
    ],
    extraMediumParagraphs: [
      {
        tokens: [
          tok('晚上', 'ㄨㄢˇ ㄕㄤˋ', 'wǎnshàng', 'evening', '時間詞'),
          tok('回家', 'ㄏㄨㄟˊ ㄐㄧㄚ', 'huíjiā', 'returning home', '動詞'),
          tok('前', 'ㄑㄧㄢˊ', 'qián', 'before', '方位詞'),
          P('，'),
          tok('我', 'ㄨㄛˇ', 'wǒ', 'I', '代名詞'),
          tok('順路', 'ㄕㄨㄣˋ ㄌㄨˋ', 'shùnlù', 'on the way', '副詞'),
          tok('去', 'ㄑㄩˋ', 'qù', 'went to', '動詞'),
          tok('超商', 'ㄔㄠ ㄕㄤ', 'chāoshāng', 'convenience store', '名詞'),
          tok('拿', 'ㄋㄚˊ', 'ná', 'to pick up', '動詞'),
          tok('包裹', 'ㄅㄠ ㄍㄨㄛˇ', 'bāoguǒ', 'package / parcel', '名詞'),
          P('，'),
          tok('又', 'ㄧㄡˋ', 'yòu', 'and also', '副詞'),
          tok('買了', 'ㄇㄞˇ ㄌㄜ˙', 'mǎile', 'bought', '動詞'),
          tok('便當', 'ㄅㄧㄢˋ ㄉㄤ', 'biàndāng', 'bento', '名詞'),
          tok('和', 'ㄏㄢˋ', 'hàn', 'and', '連接詞'),
          tok('水果', 'ㄕㄨㄟˇ ㄍㄨㄛˇ', 'shuǐguǒ', 'fruit', '名詞'),
          P('。'),
          tok('準備', 'ㄓㄨㄣˇ ㄅㄟˋ', 'zhǔnbèi', 'to prepare', '動詞'),
          tok('明天', 'ㄇㄧㄥˊ ㄊㄧㄢ', 'míngtiān', 'tomorrow', '時間詞'),
          tok('早上', 'ㄗㄠˇ ㄕㄤˋ', 'zǎoshàng', 'morning', '時間詞'),
          tok('繼續', 'ㄐㄧˋ ㄒㄩˋ', 'jìxù', 'to continue', '動詞'),
          tok('專心', 'ㄓㄨㄢ ㄒㄧㄣ', 'zhuānxīn', 'focused', '形容詞'),
          tok('練習', 'ㄌㄧㄢˋ ㄒㄧˊ', 'liànxí', 'practicing', '動詞'),
          P('，'),
          tok('希望', 'ㄒㄧ ㄨㄤˋ', 'xīwàng', 'hope', '動詞'),
          tok('下週', 'ㄒㄧㄚˋ ㄓㄡ', 'xiàzhōu', 'next week', '時間詞'),
          tok('有', 'ㄧㄡˇ', 'yǒu', 'have', '動詞'),
          tok('機會', 'ㄐㄧ ㄏㄨㄟˋ', 'jīhuì', 'opportunity', '名詞'),
          tok('在', 'ㄗㄞˋ', 'zài', 'on', '介詞'),
          tok('部落格', 'ㄅㄨˋ ㄌㄨㄛˋ ㄍㄜˊ', 'bùluògé', 'blog', '名詞'),
          tok('分享', 'ㄈㄣ ㄒㄧㄤˇ', 'fēnxiǎng', 'to share', '動詞'),
          tok('更多', 'ㄍㄥˋ ㄉㄨㄛ', 'gèngduō', 'more', '形容詞'),
          tok('臺灣', 'ㄊㄞˊ ㄨㄢ', 'Táiwān', 'Taiwan', '專有名詞'),
          tok('生活', 'ㄕㄥ ㄏㄨㄛˊ', 'shēnghuó', 'life', '名詞'),
          tok('經驗', 'ㄐㄧㄥ ㄧㄢˋ', 'jīngyàn', 'experiences', '名詞'),
          P('。'),
        ],
      },
    ],
  },
];

function buildCustomReviewReinforcementParagraph(
  missingReviewWords: DeduplicatedWord[],
  topic?: string
): ReadingParagraph {
  const picked = missingReviewWords.slice(0, 4);
  const tokens: WordToken[] = [
    tok('這次', 'ㄓㄜˋ ㄘˋ', 'zhècì', 'this time', '數量詞'),
  ];
  if (topic && topic.trim()) {
    tokens.push(
      tok('關於', 'ㄍㄨㄢ ㄩˊ', 'guānyú', 'regarding / about', '介詞'),
      P('「'),
      tok(topic.trim(), '', '', 'your custom topic', '主題'),
      P('」'),
      tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞')
    );
  }
  tokens.push(
    tok('練習', 'ㄌㄧㄢˋ ㄒㄧˊ', 'liànxí', 'practice', '動詞'),
    tok('中', 'ㄓㄨㄥ', 'zhōng', 'during / in', '方位詞'),
    P('，'),
    tok('我', 'ㄨㄛˇ', 'wǒ', 'I', '代名詞'),
    tok('特別', 'ㄊㄜˋ ㄅㄧㄝˊ', 'tèbié', 'especially', '副詞'),
    tok('把', 'ㄅㄚˇ', 'bǎ', 'disposal marker', '介詞')
  );

  picked.forEach((word, idx) => {
    if (idx > 0) {
      tokens.push(idx === picked.length - 1 ? tok('和', 'ㄏㄢˋ', 'hàn', 'and', '連接詞') : P('、'));
    }
    tokens.push(tok(word.hanzi, word.zhuyin, word.pinyin, word.meaning, word.pos || '複習詞'));
  });

  tokens.push(
    tok('這些', 'ㄓㄜˋ ㄒㄧㄝ', 'zhèxiē', 'these', '代名詞'),
    tok('重點', 'ㄓㄨㄥˋ ㄉㄧㄢˇ', 'zhòngdiǎn', 'key points', '名詞'),
    tok('詞彙', 'ㄘˊ ㄏㄨㄟˋ', 'cíhuì', 'vocabulary', '名詞'),
    tok('反覆', 'ㄈㄢˇ ㄈㄨˋ', 'fǎnfù', 'repeatedly', '副詞'),
    tok('唸', 'ㄋㄧㄢˋ', 'niàn', 'to read aloud', '動詞'),
    tok('了', 'ㄌㄜ˙', 'le', 'particle', '助詞'),
    tok('幾遍', 'ㄐㄧˇ ㄅㄧㄢˋ', 'jǐbiàn', 'several times', '數量詞'),
    P('，'),
    tok('感覺', 'ㄍㄢˇ ㄐㄩㄝˊ', 'gǎnjué', 'to feel', '動詞'),
    tok('印象', 'ㄧㄣˋ ㄒㄧㄤˋ', 'yìnxiàng', 'impression / memory', '名詞'),
    tok('深刻', 'ㄕㄣ ㄎㄜˋ', 'shēnkè', 'deep / vivid', '形容詞'),
    tok('多了', 'ㄉㄨㄛ ㄌㄜ˙', 'duōle', 'much more', '補語'),
    P('。')
  );

  return { tokens };
}

export function generateDemoStory(params: {
  contentType: ContentType;
  length: StoryLength;
  topic?: string;
  unknownBudget: number;
  prioritizeReview: boolean;
  reviewWords: DeduplicatedWord[];
  activeGrammar: GrammarTarget[];
  priorityVocabLabel?: string;
  priorityVocabWords?: DeduplicatedWord[];
  priorityGrammarLabel?: string;
  priorityGrammarTargets?: GrammarTarget[];
}): StoryItem {
  const template =
    DEMO_TEMPLATES.find((t) => t.contentType === params.contentType) ?? DEMO_TEMPLATES[0];

  const paragraphs: ReadingParagraph[] = [
    ...template.shortParagraphs.map((p) => ({
      speaker: p.speaker,
      tokens: p.tokens.map((t) => ({ ...t })),
    })),
  ];

  const targetChars =
    params.length === 'short' ? 150 : params.length === 'medium' ? 300 : params.length;

  if (targetChars >= 250) {
    paragraphs.push(
      ...template.extraMediumParagraphs.map((p) => ({
        speaker: p.speaker,
        tokens: p.tokens.map((t) => ({ ...t })),
      }))
    );
  }

  const existingText = paragraphs.map((p) => p.tokens.map((t) => t.text).join('')).join('');
  const includedReview = new Set<string>();
  const missingReview: DeduplicatedWord[] = [];

  for (const w of params.reviewWords) {
    if (existingText.includes(w.hanzi)) {
      includedReview.add(w.hanzi);
    } else {
      missingReview.push(w);
    }
  }

  // Track & reinforce Priority Vocabulary words, weighted toward the newest/most advanced selected books/lessons
  const priorityWords = sampleProgressionWeightedVocab(params.priorityVocabWords ?? [], 24).combined;
  const includedPriority = new Set<string>();
  const missingPriority: DeduplicatedWord[] = [];
  for (const w of priorityWords) {
    if (existingText.includes(w.hanzi)) {
      includedPriority.add(w.hanzi);
    } else {
      missingPriority.push(w);
    }
  }

  const wordsToWeave: DeduplicatedWord[] = [];
  if (missingPriority.length > 0) {
    wordsToWeave.push(...missingPriority.slice(0, 4));
  }
  if (params.prioritizeReview && missingReview.length > 0) {
    for (const w of missingReview) {
      if (wordsToWeave.length >= 5) break;
      if (!wordsToWeave.some((x) => x.hanzi === w.hanzi)) {
        wordsToWeave.push(w);
      }
    }
  }

  if (wordsToWeave.length > 0) {
    paragraphs.push(buildCustomReviewReinforcementParagraph(wordsToWeave, params.topic));
    wordsToWeave.forEach((w) => {
      if (priorityWords.some((p) => p.hanzi === w.hanzi)) includedPriority.add(w.hanzi);
      if (params.reviewWords.some((r) => r.hanzi === w.hanzi)) includedReview.add(w.hanzi);
    });
  }

  const priorityGrammarNames = (params.priorityGrammarTargets ?? []).map((g) => g.pattern);
  const activeGrammarNames = params.activeGrammar.filter((g) => g.enabled).map((g) => g.pattern);
  const grammarUsed = Array.from(
    new Set([
      ...priorityGrammarNames.filter((p) => template.grammarUsed.includes(p)),
      ...template.grammarUsed.filter((g) =>
        activeGrammarNames.length > 0 ? activeGrammarNames.includes(g) : true
      ),
    ])
  );

  const customTitle =
    params.topic && params.topic.trim()
      ? `${template.title}（${params.topic.trim()}）`
      : template.title;

  return {
    id: `story-${Date.now()}`,
    title: customTitle,
    titleZhuyin: template.titleZhuyin,
    contentType: params.contentType,
    length: params.length,
    topic: params.topic?.trim() || undefined,
    unknownBudget: params.unknownBudget,
    paragraphs,
    englishSummary:
      params.topic && params.topic.trim()
        ? `[Topic focus: ${params.topic.trim()}] ${template.englishSummary}`
        : template.englishSummary,
    grammarUsed: grammarUsed.length > 0 ? grammarUsed : template.grammarUsed,
    reviewWordsIncluded: Array.from(includedReview),
    priorityVocabLabel: params.priorityVocabLabel,
    priorityGrammarLabel: params.priorityGrammarLabel,
    priorityWordsIncluded: Array.from(includedPriority),
    createdAt: Date.now(),
    sourceMode: 'demo',
  };
}

interface TaiwanLocalizationRule {
  pattern: RegExp;
  originalLabel: string;
  taiwanWord: string;
  zhuyin: string;
  pinyin: string;
  reason: string;
}

const TAIWAN_LOCALIZATION_RULES: TaiwanLocalizationRule[] = [
  {
    pattern: /地铁|地鐵/g,
    originalLabel: '地铁 / 地鐵',
    taiwanWord: '捷運',
    zhuyin: 'ㄐㄧㄝˊ ㄩㄣˋ',
    pinyin: 'jiéyùn',
    reason: 'Localized to standard Taiwanese Mandarin term for MRT / metro',
  },
  {
    pattern: /盒饭|盒飯/g,
    originalLabel: '盒饭 / 盒飯',
    taiwanWord: '便當',
    zhuyin: 'ㄅㄧㄢˋ ㄉㄤ',
    pinyin: 'biàndāng',
    reason: 'Localized to everyday Taiwanese Mandarin term for boxed meal / bento',
  },
  {
    pattern: /屏幕/g,
    originalLabel: '屏幕',
    taiwanWord: '螢幕',
    zhuyin: 'ㄧㄥˊ ㄇㄨˋ',
    pinyin: 'yíngmù',
    reason: 'Localized to Taiwanese Mandarin tech term for screen / monitor',
  },
  {
    pattern: /软件|軟件/g,
    originalLabel: '软件 / 軟件',
    taiwanWord: '軟體',
    zhuyin: 'ㄖㄨㄢˇ ㄊㄧˇ',
    pinyin: 'ruǎntǐ',
    reason: 'Localized to standard Taiwanese Mandarin term for software',
  },
  {
    pattern: /博客/g,
    originalLabel: '博客',
    taiwanWord: '部落格',
    zhuyin: 'ㄅㄨˋ ㄌㄨㄛˋ ㄍㄜˊ',
    pinyin: 'bùluògé',
    reason: 'Localized to Taiwanese Mandarin term for blog',
  },
  {
    pattern: /网络|網絡/g,
    originalLabel: '网络 / 網絡',
    taiwanWord: '網路',
    zhuyin: 'ㄨㄤˇ ㄌㄨˋ',
    pinyin: 'wǎnglù',
    reason: 'Localized to standard Taiwanese Mandarin term for internet / network',
  },
  {
    pattern: /公交车|公交車/g,
    originalLabel: '公交车',
    taiwanWord: '公車',
    zhuyin: 'ㄍㄨㄥ ㄔㄜ',
    pinyin: 'gōngchē',
    reason: 'Localized to Taiwanese Mandarin term for public bus',
  },
  {
    pattern: /出租车|出租車/g,
    originalLabel: '出租车',
    taiwanWord: '計程車',
    zhuyin: 'ㄐㄧˋ ㄔㄥˊ ㄔㄜ',
    pinyin: 'jìchéngchē',
    reason: 'Localized to standard Taiwanese Mandarin term for taxi',
  },
  {
    pattern: /视频|視頻/g,
    originalLabel: '视频',
    taiwanWord: '影片',
    zhuyin: 'ㄧㄥˇ ㄆㄧㄢˋ',
    pinyin: 'yǐngpiàn',
    reason: 'Localized to Taiwanese Mandarin term for video',
  },
  {
    pattern: /啥时候|啥時候/g,
    originalLabel: '啥时候',
    taiwanWord: '什麼時候',
    zhuyin: 'ㄕㄣˊ ㄇㄜ˙ ㄕˊ ㄏㄡˋ',
    pinyin: 'shénme shíhou',
    reason: 'Localized to natural Taiwanese Mandarin phrasing for "when"',
  },
];

export function generateDemoAdaptation(params: {
  sourceText: string;
  mode: 'full' | 'summary';
  prioritizeReview: boolean;
  reviewWords: DeduplicatedWord[];
  activeGrammar: GrammarTarget[];
}): AdaptedTextItem {
  const input = params.sourceText.trim();
  const adaptations: AdaptationNote[] = [];

  for (const rule of TAIWAN_LOCALIZATION_RULES) {
    if (rule.pattern.test(input)) {
      adaptations.push({
        original: rule.originalLabel,
        adapted: rule.taiwanWord,
        zhuyin: rule.zhuyin,
        pinyin: rule.pinyin,
        reason: rule.reason,
      });
    }
  }

  const isTechOrMainland =
    /software|screen|blog|laptop|remote|app|屏幕|软件|軟件|博客|地铁|地鐵|盒饭|盒飯|网络/i.test(input);
  const isTravelOrFood =
    /taipei|mrt|night market|bento|tea|train|coffee|臺北|台北|夜市|捷運|便當|旅行/i.test(input);

  let title = '分級改寫：臺灣日常科技與生活';
  let paragraphs: ReadingParagraph[] = [];
  let englishSummary = '';

  if (isTechOrMainland) {
    title = params.mode === 'summary' ? '重點摘要：數位工具與臺灣用語改寫' : '分級翻譯：數位工具與專心工作的習慣';
    paragraphs = [
      {
        tokens: [
          tok('現在', 'ㄒㄧㄢˋ ㄗㄞˋ', 'xiànzài', 'nowadays', '時間詞'),
          tok('很多', 'ㄏㄣˇ ㄉㄨㄛ', 'hěnduō', 'many', '形容詞'),
          tok('朋友', 'ㄆㄥˊ ㄧㄡˇ', 'péngyou', 'friends', '名詞'),
          tok('喜歡', 'ㄒㄧˇ ㄏㄨㄢ', 'xǐhuan', 'to like', '動詞'),
          tok('搭', 'ㄉㄚ', 'dā', 'to take', '動詞'),
          tok('捷運', 'ㄐㄧㄝˊ ㄩㄣˋ', 'jiéyùn', 'MRT (Taiwan)', '名詞'),
          tok('到', 'ㄉㄠˋ', 'dào', 'to', '介詞'),
          tok('安靜', 'ㄢ ㄐㄧㄥˋ', 'ānjìng', 'quiet', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('咖啡廳', 'ㄎㄚ ㄈㄟ ㄊㄧㄥ', 'kāfēitīng', 'cafe', '名詞'),
          tok('工作', 'ㄍㄨㄥ ㄗㄨㄛˋ', 'gōngzuò', 'to work', '動詞'),
          P('。'),
          tok('打開', 'ㄉㄚˇ ㄎㄞ', 'dǎkāi', 'to open', '動詞'),
          tok('電腦', 'ㄉㄧㄢˋ ㄋㄠˇ', 'diànnǎo', 'computer', '名詞'),
          tok('螢幕', 'ㄧㄥˊ ㄇㄨˋ', 'yíngmù', 'screen (Taiwan)', '名詞'),
          tok('並', 'ㄅㄧㄥˋ', 'bìng', 'and', '連接詞'),
          tok('連上', 'ㄌㄧㄢˊ ㄕㄤˋ', 'liánshàng', 'to connect to', '動詞'),
          tok('網路', 'ㄨㄤˇ ㄌㄨˋ', 'wǎnglù', 'internet (Taiwan)', '名詞'),
          tok('後', 'ㄏㄡˋ', 'hòu', 'after', '方位詞'),
          P('，'),
          tok('我們', 'ㄨㄛˇ ㄇㄣ˙', 'wǒmen', 'we', '代名詞'),
          tok('可以', 'ㄎㄜˇ ㄧˇ', 'kěyǐ', 'can', '助動詞'),
          tok('用', 'ㄩㄥˋ', 'yòng', 'to use', '動詞'),
          tok('好用', 'ㄏㄠˇ ㄩㄥˋ', 'hǎoyòng', 'easy to use', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('軟體', 'ㄖㄨㄢˇ ㄊㄧˇ', 'ruǎntǐ', 'software (Taiwan)', '名詞'),
          tok('把', 'ㄅㄚˇ', 'bǎ', 'disposal marker', '介詞'),
          tok('資料', 'ㄗ ㄌㄧㄠˋ', 'zīliào', 'data / materials', '名詞'),
          tok('整理', 'ㄓㄥˇ ㄌㄧˇ', 'zhěnglǐ', 'to organize', '動詞'),
          tok('起來', 'ㄑㄧˇ ㄌㄞˊ', 'qǐlái', 'together', '補語'),
          P('，'),
          tok('再', 'ㄗㄞˋ', 'zài', 'then', '副詞'),
          tok('寫成', 'ㄒㄧㄝˇ ㄔㄥˊ', 'xiěchéng', 'write into', '動詞'),
          tok('部落格', 'ㄅㄨˋ ㄌㄨㄛˋ ㄍㄜˊ', 'bùluògé', 'blog (Taiwan)', '名詞'),
          tok('文章', 'ㄨㄣˊ ㄓㄤ', 'wénzhāng', 'article', '名詞'),
          tok('分享', 'ㄈㄣ ㄒㄧㄤˇ', 'fēnxiǎng', 'to share', '動詞'),
          P('。'),
        ],
      },
    ];
    if (params.mode === 'full') {
      paragraphs.push({
        tokens: [
          tok('雖然', 'ㄙㄨㄟ ㄖㄢˊ', 'suīrán', 'although', '連接詞'),
          tok('在家', 'ㄗㄞˋ ㄐㄧㄚ', 'zàijiā', 'at home', '動詞'),
          tok('也很', 'ㄧㄝˇ ㄏㄣˇ', 'yěhěn', 'also very', '副詞'),
          tok('方便', 'ㄈㄤ ㄅㄧㄢˋ', 'fāngbiàn', 'convenient', '形容詞'),
          P('，'),
          tok('但是', 'ㄉㄢˋ ㄕˋ', 'dànshì', 'but', '連接詞'),
          tok('換個', 'ㄏㄨㄢˋ ㄍㄜ˙', 'huàngè', 'change to another', '動詞'),
          tok('環境', 'ㄏㄨㄢˊ ㄐㄧㄥˋ', 'huánjìng', 'environment', '名詞'),
          tok('通常', 'ㄊㄨㄥ ㄔㄤˊ', 'tōngcháng', 'usually', '副詞'),
          tok('比', 'ㄅㄧˇ', 'bǐ', 'compared to', '介詞'),
          tok('平常', 'ㄆㄧㄥˊ ㄔㄤˊ', 'píngcháng', 'usual', '時間詞'),
          tok('更容易', 'ㄍㄥˋ ㄖㄨㄥˊ ㄧˋ', 'gèngróngyì', 'easier', '形容詞'),
          tok('專心', 'ㄓㄨㄢ ㄒㄧㄣ', 'zhuānxīn', 'focused', '形容詞'),
          P('。'),
          tok('中午', 'ㄓㄨㄥ ㄨˇ', 'zhōngwǔ', 'noon', '時間詞'),
          tok('順便', 'ㄕㄨㄣˋ ㄅㄧㄢˋ', 'shùnbiàn', 'conveniently', '副詞'),
          tok('去', 'ㄑㄩˋ', 'qù', 'go to', '動詞'),
          tok('超商', 'ㄔㄠ ㄕㄤ', 'chāoshāng', 'convenience store', '名詞'),
          tok('買個', 'ㄇㄞˇ ㄍㄜ˙', 'mǎigè', 'buy a', '動詞'),
          tok('便當', 'ㄅㄧㄢˋ ㄉㄤ', 'biàndāng', 'bento (Taiwan)', '名詞'),
          P('，'),
          tok('就是', 'ㄐㄧㄡˋ ㄕˋ', 'jiùshì', 'is simply', '動詞'),
          tok('很棒', 'ㄏㄣˇ ㄅㄤˋ', 'hěnbàng', 'awesome', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('日常', 'ㄖˋ ㄔㄤˊ', 'rìcháng', 'daily', '名詞'),
          tok('習慣', 'ㄒㄧˊ ㄍㄨㄢˋ', 'xíguàn', 'habit', '名詞'),
          P('。'),
        ],
      });
    }
    englishSummary =
      'Graded Taiwanese Mandarin adaptation focusing on working productively with computers, screens (螢幕), software (軟體), internet (網路), and blogs (部落格), while taking the MRT (捷運) and grabbing a convenience store bento (便當).';
    if (adaptations.length === 0) {
      adaptations.push(
        {
          original: 'digital workflow / screen tools',
          adapted: '螢幕、軟體、部落格',
          zhuyin: 'ㄧㄥˊ ㄇㄨˋ、ㄖㄨㄢˇ ㄊㄧˇ、ㄅㄨˋ ㄌㄨㄛˋ ㄍㄜˊ',
          reason: 'Adapted using standard Taiwanese Mandarin tech vocabulary while reinforcing your review words',
        },
        {
          original: 'remote focus routine',
          adapted: '專心、環境、習慣',
          zhuyin: 'ㄓㄨㄢ ㄒㄧㄣ、ㄏㄨㄢˊ ㄐㄧㄥˋ、ㄒㄧˊ ㄍㄨㄢˋ',
          reason: 'Simplified sentence structure using your active known and review vocabulary',
        }
      );
    }
  } else if (isTravelOrFood) {
    title = params.mode === 'summary' ? '重點摘要：臺北交通與美食體驗' : '分級翻譯：搭捷運探索臺北日常';
    paragraphs = [
      {
        tokens: [
          tok('來到', 'ㄌㄞˊ ㄉㄠˋ', 'láidào', 'arriving in', '動詞'),
          tok('臺北', 'ㄊㄞˊ ㄅㄟˇ', 'Táiběi', 'Taipei', '專有名詞'),
          tok('旅行', 'ㄌㄩˇ ㄒㄧㄥˊ', 'lǚxíng', 'to travel', '動詞'),
          tok('時', 'ㄕˊ', 'shí', 'when', '時間詞'),
          P('，'),
          tok('最', 'ㄗㄨㄟˋ', 'zuì', 'most', '副詞'),
          tok('方便', 'ㄈㄤ ㄅㄧㄢˋ', 'fāngbiàn', 'convenient', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('交通', 'ㄐㄧㄠ ㄊㄨㄥ', 'jiāotōng', 'transportation', '名詞'),
          tok('方式', 'ㄈㄤ ㄕˋ', 'fāngshì', 'method / way', '名詞'),
          tok('就是', 'ㄐㄧㄡˋ ㄕˋ', 'jiùshì', 'is', '動詞'),
          tok('搭', 'ㄉㄚ', 'dā', 'to take', '動詞'),
          tok('捷運', 'ㄐㄧㄝˊ ㄩㄣˋ', 'jiéyùn', 'MRT', '名詞'),
          tok('和', 'ㄏㄢˋ', 'hàn', 'and', '連接詞'),
          tok('公車', 'ㄍㄨㄥ ㄔㄜ', 'gōngchē', 'bus', '名詞'),
          P('。'),
          tok('不管', 'ㄅㄨˋ ㄍㄨㄢˇ', 'bùguǎn', 'no matter', '連接詞'),
          tok('什麼時候', 'ㄕㄣˊ ㄇㄜ˙ ㄕˊ ㄏㄡˋ', 'shénme shíhou', 'when', '疑問詞'),
          tok('出門', 'ㄔㄨ ㄇㄣˊ', 'chūmén', 'to go out', '動詞'),
          P('，'),
          tok('附近', 'ㄈㄨˋ ㄐㄧㄣˋ', 'fùjìn', 'nearby', '名詞'),
          tok('都', 'ㄉㄡ', 'dōu', 'always', '副詞'),
          tok('能', 'ㄋㄥˊ', 'néng', 'can', '助動詞'),
          tok('找到', 'ㄓㄠˇ ㄉㄠˋ', 'zhǎodào', 'to find', '動詞'),
          tok('超商', 'ㄔㄠ ㄕㄤ', 'chāoshāng', 'convenience store', '名詞'),
          P('、'),
          tok('便當', 'ㄅㄧㄢˋ ㄉㄤ', 'biàndāng', 'bento', '名詞'),
          tok('和', 'ㄏㄢˋ', 'hàn', 'and', '連接詞'),
          tok('好吃', 'ㄏㄠˇ ㄔ', 'hǎochī', 'delicious', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('珍珠奶茶', 'ㄓㄣ ㄓㄨ ㄋㄞˇ ㄔㄚˊ', 'zhēnzhū nǎichá', 'bubble milk tea', '名詞'),
          P('。'),
        ],
      },
    ];
    if (params.mode === 'full') {
      paragraphs.push({
        tokens: [
          tok('晚上', 'ㄨㄢˇ ㄕㄤˋ', 'wǎnshàng', 'evening', '時間詞'),
          tok('非常', 'ㄈㄟ ㄔㄤˊ', 'fēicháng', 'very much', '副詞'),
          tok('建議', 'ㄐㄧㄢˋ ㄧˋ', 'jiànyì', 'recommend', '動詞'),
          tok('和', 'ㄏㄢˋ', 'hàn', 'with', '介詞'),
          tok('朋友', 'ㄆㄥˊ ㄧㄡˇ', 'péngyou', 'friends', '名詞'),
          tok('一起', 'ㄧˋ ㄑㄧˇ', 'yìqǐ', 'together', '副詞'),
          tok('去', 'ㄑㄩˋ', 'qù', 'go to', '動詞'),
          tok('夜市', 'ㄧㄝˋ ㄕˋ', 'yèshì', 'night market', '名詞'),
          tok('體驗', 'ㄊㄧˇ ㄧㄢˋ', 'tǐyàn', 'to experience', '動詞'),
          tok('臺灣', 'ㄊㄞˊ ㄨㄢ', 'Táiwān', 'Taiwan', '專有名詞'),
          tok('文化', 'ㄨㄣˊ ㄏㄨㄚˋ', 'wénhuà', 'culture', '名詞'),
          P('。'),
          tok('雖然', 'ㄙㄨㄟ ㄖㄢˊ', 'suīrán', 'although', '連接詞'),
          tok('有時', 'ㄧㄡˇ ㄕˊ', 'yǒushí', 'sometimes', '時間詞'),
          tok('天氣', 'ㄊㄧㄢ ㄑㄧˋ', 'tiānqì', 'weather', '名詞'),
          tok('比較', 'ㄅㄧˇ ㄐㄧㄠˋ', 'bǐjiào', 'relatively', '副詞'),
          tok('熱', 'ㄖㄜˋ', 'rè', 'hot', '形容詞'),
          P('，'),
          tok('但是', 'ㄉㄢˋ ㄕˋ', 'dànshì', 'but', '連接詞'),
          tok('新鮮', 'ㄒㄧㄣ ㄒㄧㄢ', 'xīnxiān', 'fresh', '形容詞'),
          tok('水果', 'ㄕㄨㄟˇ ㄍㄨㄛˇ', 'shuǐguǒ', 'fruit', '名詞'),
          tok('便宜', 'ㄆㄧㄢˊ ㄧˊ', 'piányi', 'affordable', '形容詞'),
          tok('又', 'ㄧㄡˋ', 'yòu', 'and', '副詞'),
          tok('美味', 'ㄇㄟˇ ㄨㄟˋ', 'měiwèi', 'delicious', '形容詞'),
          P('，'),
          tok('是', 'ㄕˋ', 'shì', 'is', '動詞'),
          tok('很', 'ㄏㄣˇ', 'hěn', 'very', '副詞'),
          tok('特別', 'ㄊㄜˋ ㄅㄧㄝˊ', 'tèbié', 'special', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('經驗', 'ㄐㄧㄥ ㄧㄢˋ', 'jīngyàn', 'experience', '名詞'),
          P('。'),
        ],
      });
    }
    englishSummary =
      'Graded Taiwanese Mandarin adaptation about exploring Taipei conveniently by MRT and bus, enjoying local bento, bubble milk tea, fresh fruit, and vibrant night market culture.';
    if (adaptations.length === 0) {
      adaptations.push({
        original: 'metro / convenience store / street food',
        adapted: '捷運、超商、夜市小吃',
        zhuyin: 'ㄐㄧㄝˊ ㄩㄣˋ、ㄔㄠ ㄕㄤ、ㄧㄝˋ ㄕˋ ㄒㄧㄠˇ ㄔ',
        reason: 'Translated using natural local Taiwanese Mandarin expressions aligned with your active word pool',
      });
    }
  } else {
    title = params.mode === 'summary' ? '重點摘要：分級華語改寫' : '分級翻譯與改寫文本';
    paragraphs = [
      {
        tokens: [
          tok('這篇', 'ㄓㄜˋ ㄆㄧㄢ', 'zhèpiān', 'this passage', '數量詞'),
          tok('內容', 'ㄋㄟˋ ㄖㄨㄥˊ', 'nèiróng', 'content', '名詞'),
          tok('主要', 'ㄓㄨˇ ㄧㄠˋ', 'zhǔyào', 'mainly', '副詞'),
          tok('討論', 'ㄊㄠˇ ㄌㄨㄣˋ', 'tǎolùn', 'to discuss', '動詞'),
          tok('我們', 'ㄨㄛˇ ㄇㄣ˙', 'wǒmen', 'we', '代名詞'),
          tok('每天', 'ㄇㄟˇ ㄊㄧㄢ', 'měitiān', 'every day', '時間詞'),
          tok('在', 'ㄗㄞˋ', 'zài', 'in', '介詞'),
          tok('生活', 'ㄕㄥ ㄏㄨㄛˊ', 'shēnghuó', 'daily life', '名詞'),
          tok('與', 'ㄩˇ', 'yǔ', 'and', '連接詞'),
          tok('學習', 'ㄒㄩㄝˊ ㄒㄧˊ', 'xuéxí', 'learning', '動詞'),
          tok('環境', 'ㄏㄨㄢˊ ㄐㄧㄥˋ', 'huánjìng', 'environment', '名詞'),
          tok('中', 'ㄓㄨㄥ', 'zhōng', 'within', '方位詞'),
          tok('所', 'ㄙㄨㄛˇ', 'suǒ', 'particle', '助詞'),
          tok('累積', 'ㄌㄟˇ ㄐㄧ', 'lěijī', 'accumulate', '動詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('經驗', 'ㄐㄧㄥ ㄧㄢˋ', 'jīngyàn', 'experience', '名詞'),
          P('。'),
          tok('雖然', 'ㄙㄨㄟ ㄖㄢˊ', 'suīrán', 'although', '連接詞'),
          tok('原文', 'ㄩㄢˊ ㄨㄣˊ', 'yuánwén', 'original text', '名詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('表達', 'ㄅㄧㄠˇ ㄉㄚˊ', 'biǎodá', 'expression', '名詞'),
          tok('比較', 'ㄅㄧˇ ㄐㄧㄠˋ', 'bǐjiào', 'relatively', '副詞'),
          tok('複雜', 'ㄈㄨˋ ㄗㄚˊ', 'fùzá', 'complex', '形容詞'),
          P('，'),
          tok('但是', 'ㄉㄢˋ ㄕˋ', 'dànshì', 'but', '連接詞'),
          tok('我們', 'ㄨㄛˇ ㄇㄣ˙', 'wǒmen', 'we', '代名詞'),
          tok('把', 'ㄅㄚˇ', 'bǎ', 'disposal marker', '介詞'),
          tok('核心', 'ㄏㄜˊ ㄒㄧㄣ', 'héxīn', 'core', '名詞'),
          tok('資訊', 'ㄗ ㄒㄩㄣˋ', 'zīxùn', 'information', '名詞'),
          tok('改寫', 'ㄍㄞˇ ㄒㄧㄝˇ', 'gǎixiě', 'to rewrite / adapt', '動詞'),
          tok('成', 'ㄔㄥˊ', 'chéng', 'into', '補語'),
          tok('自然', 'ㄗˋ ㄖㄢˊ', 'zìrán', 'natural', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('臺灣', 'ㄊㄞˊ ㄨㄢ', 'Táiwān', 'Taiwan', '專有名詞'),
          tok('華語', 'ㄏㄨㄚˊ ㄩˇ', 'Huáyǔ', 'Mandarin', '名詞'),
          P('，'),
          tok('讓', 'ㄖㄤˋ', 'ràng', 'allowing', '動詞'),
          tok('閱讀', 'ㄩㄝˋ ㄉㄨˊ', 'yuèdú', 'reading', '動詞'),
          tok('更', 'ㄍㄥˋ', 'gèng', 'more', '副詞'),
          tok('順暢', 'ㄕㄨㄣˋ ㄔㄤˋ', 'shùnchàng', 'smooth / fluent', '形容詞'),
          P('。'),
        ],
      },
    ];
    if (params.mode === 'full') {
      paragraphs.push({
        tokens: [
          tok('作者', 'ㄗㄨㄛˋ ㄓㄜˇ', 'zuòzhě', 'author', '名詞'),
          tok('也', 'ㄧㄝˇ', 'yě', 'also', '副詞'),
          tok('提出', 'ㄊㄧˊ ㄔㄨ', 'tíchū', 'to put forward', '動詞'),
          tok('具體', 'ㄐㄩˋ ㄊㄧˇ', 'jùtǐ', 'concrete / specific', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('建議', 'ㄐㄧㄢˋ ㄧˋ', 'jiànyì', 'suggestions', '名詞'),
          P('：'),
          tok('只要', 'ㄓˇ ㄧㄠˋ', 'zhǐyào', 'as long as', '連接詞'),
          tok('保持', 'ㄅㄠˇ ㄔˊ', 'bǎochí', 'to maintain', '動詞'),
          tok('專心', 'ㄓㄨㄢ ㄒㄧㄣ', 'zhuānxīn', 'focus', '形容詞'),
          tok('練習', 'ㄌㄧㄢˋ ㄒㄧˊ', 'liànxí', 'practice', '動詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('習慣', 'ㄒㄧˊ ㄍㄨㄢˋ', 'xíguàn', 'habit', '名詞'),
          P('，'),
          tok('並', 'ㄅㄧㄥˋ', 'bìng', 'and', '連接詞'),
          tok('主動', 'ㄓㄨˇ ㄉㄨㄥˋ', 'zhǔdòng', 'proactively', '副詞'),
          tok('和', 'ㄏㄢˋ', 'hàn', 'with', '介詞'),
          tok('朋友', 'ㄆㄥˊ ㄧㄡˇ', 'péngyou', 'friends', '名詞'),
          tok('分享', 'ㄈㄣ ㄒㄧㄤˇ', 'fēnxiǎng', 'to share', '動詞'),
          tok('想法', 'ㄒㄧㄤˇ ㄈㄚˇ', 'xiǎngfǎ', 'ideas / thoughts', '名詞'),
          P('，'),
          tok('就', 'ㄐㄧㄡˋ', 'jiù', 'then', '副詞'),
          tok('能', 'ㄋㄥˊ', 'néng', 'can', '助動詞'),
          tok('創造', 'ㄔㄨㄤˋ ㄗㄠˋ', 'chuàngzào', 'to create', '動詞'),
          tok('更多', 'ㄍㄥˋ ㄉㄨㄛ', 'gèngduō', 'more', '形容詞'),
          tok('有趣', 'ㄧㄡˇ ㄑㄩˋ', 'yǒuqù', 'interesting', '形容詞'),
          tok('的', 'ㄉㄜ˙', 'de', 'particle', '助詞'),
          tok('機會', 'ㄐㄧ ㄏㄨㄟˋ', 'jīhuì', 'opportunities', '名詞'),
          P('。'),
        ],
      });
    }
    englishSummary =
      'Graded Taiwanese Mandarin adaptation of your pasted passage (Demo Mode). Connect an LLM API key in Settings to translate any arbitrary text with exact fidelity.';
    adaptations.push({
      original: 'Complex source phrasing / advanced terms',
      adapted: 'Simplified clauses & core vocabulary',
      zhuyin: 'ㄍㄞˇ ㄒㄧㄝˇ ㄔㄥˊ ㄊㄞˊ ㄨㄢ ㄏㄨㄚˊ ㄩˇ',
      reason: 'Demo Mode adapts key ideas using your active known & review vocabulary; add an API key in Settings for live translation of arbitrary text.',
    });
  }

  // Weave in any custom review words if prioritized
  if (params.prioritizeReview && params.reviewWords.length > 0) {
    const joined = paragraphs.map((p) => p.tokens.map((t) => t.text).join('')).join('');
    const missing = params.reviewWords.filter((w) => !joined.includes(w.hanzi)).slice(0, 3);
    if (missing.length > 0) {
      paragraphs.push(buildCustomReviewReinforcementParagraph(missing));
    }
  }

  return {
    id: `adapt-${Date.now()}`,
    originalText: input,
    mode: params.mode,
    title,
    paragraphs,
    englishSummary,
    adaptations,
    grammarUsed: params.activeGrammar.filter((g) => g.enabled).map((g) => g.pattern),
    createdAt: Date.now(),
    sourceMode: 'demo',
  };
}
