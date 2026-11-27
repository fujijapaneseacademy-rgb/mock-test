export type KanaScript = 'hiragana' | 'katakana';
export type KanaCategory = 'basic' | 'dakuten' | 'yoon';

export interface KanaExampleWord {
  jp: string;
  romaji: string;
  en: string;
}

export interface KanaEntry {
  char: string;
  romaji: string;
  rowKey: string;
  script: KanaScript;
  category: KanaCategory;
  strokeCount: number;
  pronunciationTip: string;
  kanjivgHex: string;
  examples: KanaExampleWord[];
}

function toHex(ch: string): string {
  return ch.codePointAt(0)!.toString(16).padStart(5, '0');
}

type RawTuple = [string, string, string, number, string, KanaExampleWord[]];

const HIRAGANA_BASIC_RAW: RawTuple[] = [
  ['あ', 'a', 'a', 3, 'Pronounced "ah" — like "a" in "father".', [{ jp: 'あさ', romaji: 'asa', en: 'morning' }, { jp: 'あめ', romaji: 'ame', en: 'rain' }, { jp: 'あさくさ', romaji: 'Asakusa', en: 'Asakusa' }]],
  ['い', 'i', 'a', 2, 'Pronounced "ee" — like "ee" in "meet".', [{ jp: 'いす', romaji: 'isu', en: 'chair' }, { jp: 'いえ', romaji: 'ie', en: 'house' }]],
  ['う', 'u', 'a', 2, 'Pronounced "oo" — softer lips than English "boot".', [{ jp: 'うみ', romaji: 'umi', en: 'sea' }, { jp: 'うどん', romaji: 'udon', en: 'udon noodles' }]],
  ['え', 'e', 'a', 2, 'Pronounced "eh" — like "e" in "met".', [{ jp: 'えき', romaji: 'eki', en: 'station' }, { jp: 'えんぴつ', romaji: 'enpitsu', en: 'pencil' }]],
  ['お', 'o', 'a', 3, 'Pronounced "oh" — crisp, no "w" glide at end.', [{ jp: 'おちゃ', romaji: 'ocha', en: 'Japanese tea' }, { jp: 'おりがみ', romaji: 'origami', en: 'origami' }]],

  ['か', 'ka', 'ka', 3, 'Crisp "k" + "ah".', [{ jp: 'かさ', romaji: 'kasa', en: 'umbrella' }, { jp: 'かぎ', romaji: 'kagi', en: 'key' }]],
  ['き', 'ki', 'ka', 4, 'Like "key".', [{ jp: 'きもの', romaji: 'kimono', en: 'kimono' }, { jp: 'きっぷ', romaji: 'kippu', en: 'ticket' }]],
  ['く', 'ku', 'ka', 1, 'Single angled stroke; "k" + soft "u".', [{ jp: 'くだもの', romaji: 'kudamono', en: 'fruit' }, { jp: 'くつ', romaji: 'kutsu', en: 'shoes' }]],
  ['け', 'ke', 'ka', 3, 'Like "ke" in "kettle".', [{ jp: 'けしごむ', romaji: 'keshigomu', en: 'eraser' }, { jp: 'いけばな', romaji: 'ikebana', en: 'flower arrangement' }]],
  ['こ', 'ko', 'ka', 2, 'Two parallel curved strokes; "ko".', [{ jp: 'こうえん', romaji: 'kouen', en: 'park' }, { jp: 'こども', romaji: 'kodomo', en: 'child' }]],

  ['さ', 'sa', 'sa', 3, 'Like "sa" in "salsa".', [{ jp: 'さかな', romaji: 'sakana', en: 'fish' }, { jp: 'さくら', romaji: 'sakura', en: 'cherry blossom' }]],
  ['し', 'shi', 'sa', 1, 'Soft "shee" (not "see"). Single fish-hook stroke.', [{ jp: 'しんかんせん', romaji: 'shinkansen', en: 'bullet train' }, { jp: 'しんごう', romaji: 'shingou', en: 'traffic light' }]],
  ['す', 'su', 'sa', 2, 'Soft "su" — vowel often whispers at word end.', [{ jp: 'すし', romaji: 'sushi', en: 'sushi' }, { jp: 'すいか', romaji: 'suika', en: 'watermelon' }]],
  ['せ', 'se', 'sa', 3, 'Like "se" in "set".', [{ jp: 'せんせい', romaji: 'sensei', en: 'teacher' }, { jp: 'せかい', romaji: 'sekai', en: 'world' }]],
  ['そ', 'so', 'sa', 1, 'Like "so" in "solo".', [{ jp: 'そら', romaji: 'sora', en: 'sky' }, { jp: 'そば', romaji: 'soba', en: 'soba noodles' }]],

  ['た', 'ta', 'ta', 4, 'Like "ta" in "taco".', [{ jp: 'たまご', romaji: 'tamago', en: 'egg' }, { jp: 'たたみ', romaji: 'tatami', en: 'tatami mat' }]],
  ['ち', 'chi', 'ta', 2, 'Like "chee" in "cheese".', [{ jp: 'ちかてつ', romaji: 'chikatetsu', en: 'subway' }, { jp: 'いちご', romaji: 'ichigo', en: 'strawberry' }]],
  ['つ', 'tsu', 'ta', 1, 'Like "ts" in "cats" + "u".', [{ jp: 'つき', romaji: 'tsuki', en: 'moon' }, { jp: 'つくえ', romaji: 'tsukue', en: 'desk' }]],
  ['て', 'te', 'ta', 1, 'Like "te" in "ten".', [{ jp: 'てんぷら', romaji: 'tenpura', en: 'tempura' }, { jp: 'てがみ', romaji: 'tegami', en: 'letter' }]],
  ['と', 'to', 'ta', 2, 'Like "to" in "Tokyo".', [{ jp: 'とけい', romaji: 'tokei', en: 'clock / watch' }, { jp: 'ともだち', romaji: 'tomodachi', en: 'friend' }]],

  ['な', 'na', 'na', 4, 'Like "na" in "nachos".', [{ jp: 'はな', romaji: 'hana', en: 'flower' }, { jp: 'はなび', romaji: 'hanabi', en: 'fireworks' }]],
  ['に', 'ni', 'na', 3, 'Like "knee".', [{ jp: 'にほん', romaji: 'nihon', en: 'Japan' }, { jp: 'にわ', romaji: 'niwa', en: 'garden' }]],
  ['ぬ', 'nu', 'na', 2, 'Ends in a loop (unlike め).', [{ jp: 'いぬ', romaji: 'inu', en: 'dog' }, { jp: 'ぬいぐるみ', romaji: 'nuigurumi', en: 'stuffed toy' }]],
  ['ね', 'ne', 'na', 2, 'Ends in a loop (unlike れ and わ).', [{ jp: 'ねこ', romaji: 'neko', en: 'cat' }, { jp: 'たまねぎ', romaji: 'tamanegi', en: 'onion' }]],
  ['の', 'no', 'na', 1, 'Single spiral stroke; possessive particle "no".', [{ jp: 'のり', romaji: 'nori', en: 'seaweed' }, { jp: 'のみもの', romaji: 'nomimono', en: 'drink' }]],

  ['は', 'ha', 'ha', 3, 'Pronounced "ha" (or "wa" as topic particle).', [{ jp: 'はこ', romaji: 'hako', en: 'box' }, { jp: 'ごはん', romaji: 'gohan', en: 'rice / meal' }]],
  ['ひ', 'hi', 'ha', 1, 'Like "hee".', [{ jp: 'ひこうき', romaji: 'hikouki', en: 'airplane' }, { jp: 'ひと', romaji: 'hito', en: 'person' }]],
  ['ふ', 'fu', 'ha', 4, 'Soft air blown between lips (between "f" and "h").', [{ jp: 'ふじさん', romaji: 'Fujisan', en: 'Mt. Fuji' }, { jp: 'ふね', romaji: 'fune', en: 'ship' }]],
  ['へ', 'he', 'ha', 1, 'Mountain-peak stroke; "he" (or "e" as particle).', [{ jp: 'へや', romaji: 'heya', en: 'room' }, { jp: 'へび', romaji: 'hebi', en: 'snake' }]],
  ['ほ', 'ho', 'ha', 4, 'Like は but with 2 top horizontal bars.', [{ jp: 'ほん', romaji: 'hon', en: 'book' }, { jp: 'ほし', romaji: 'hoshi', en: 'star' }]],

  ['ま', 'ma', 'ma', 3, 'Like "ma" in "mama".', [{ jp: 'まど', romaji: 'mado', en: 'window' }, { jp: 'まつり', romaji: 'matsuri', en: 'festival' }]],
  ['み', 'mi', 'ma', 2, 'Like "me".', [{ jp: 'みず', romaji: 'mizu', en: 'water' }, { jp: 'みそしる', romaji: 'misoshiru', en: 'miso soup' }]],
  ['む', 'mu', 'ma', 3, 'Like "moo".', [{ jp: 'おむすび', romaji: 'omusubi', en: 'rice ball' }, { jp: 'むし', romaji: 'mushi', en: 'insect' }]],
  ['め', 'me', 'ma', 2, 'No loop at bottom (unlike ぬ).', [{ jp: 'めがね', romaji: 'megane', en: 'glasses' }, { jp: 'めいし', romaji: 'meishi', en: 'business card' }]],
  ['も', 'mo', 'ma', 3, 'Vertical hook first, then 2 cross bars.', [{ jp: 'もも', romaji: 'momo', en: 'peach' }, { jp: 'もり', romaji: 'mori', en: 'forest' }]],

  ['や', 'ya', 'ya', 3, 'Like "ya" in "yard".', [{ jp: 'やま', romaji: 'yama', en: 'mountain' }, { jp: 'やきゅう', romaji: 'yakyuu', en: 'baseball' }]],
  ['ゆ', 'yu', 'ya', 2, 'Like "you".', [{ jp: 'ゆき', romaji: 'yuki', en: 'snow' }, { jp: 'ゆびわ', romaji: 'yubiwa', en: 'ring' }]],
  ['よ', 'yo', 'ya', 2, 'Like "yo" in "yoga".', [{ jp: 'よる', romaji: 'yoru', en: 'night' }, { jp: 'よこはま', romaji: 'Yokohama', en: 'Yokohama' }]],

  ['ら', 'ra', 'ra', 2, 'Light tongue tap between "r" and "l".', [{ jp: 'さら', romaji: 'sara', en: 'plate' }, { jp: 'あきはばら', romaji: 'Akihabara', en: 'Akihabara' }]],
  ['り', 'ri', 'ra', 2, 'Light tap "ri".', [{ jp: 'りんご', romaji: 'ringo', en: 'apple' }, { jp: 'とり', romaji: 'tori', en: 'bird' }]],
  ['る', 'ru', 'ra', 1, 'Ends in a loop (unlike ろ).', [{ jp: 'くるま', romaji: 'kuruma', en: 'car' }, { jp: 'はる', romaji: 'haru', en: 'spring' }]],
  ['れ', 're', 'ra', 2, 'Sweeps outward right (unlike ね).', [{ jp: 'れいぞうこ', romaji: 'reizouko', en: 'refrigerator' }, { jp: 'れきし', romaji: 'rekishi', en: 'history' }]],
  ['ろ', 'ro', 'ra', 1, 'Open curve at bottom (unlike る).', [{ jp: 'おふろ', romaji: 'ofuro', en: 'bath' }, { jp: 'ろうか', romaji: 'rouka', en: 'corridor' }]],

  ['わ', 'wa', 'wa', 2, 'Round open sweep on right.', [{ jp: 'わさび', romaji: 'wasabi', en: 'wasabi' }, { jp: 'わしつ', romaji: 'washitsu', en: 'Japanese-style room' }]],
  ['を', 'wo', 'wa', 3, 'Pronounced "o"; used exclusively as object particle.', [{ jp: 'てを あらいます', romaji: 'te o araimasu', en: 'wash hands' }, { jp: 'でんわを します', romaji: 'denwa o shimasu', en: 'make a call' }]],
  ['ん', 'n', 'n', 1, 'Standalone nasal beat "n" (1 full mora).', [{ jp: 'しんぶん', romaji: 'shinbun', en: 'newspaper' }, { jp: 'えきいん', romaji: 'ekiin', en: 'station staff' }]],
];

const HIRAGANA_DAKUTEN_RAW: RawTuple[] = [
  ['が', 'ga', 'ga', 5, 'Voiced か (ka → ga).', [{ jp: 'がっこう', romaji: 'gakkou', en: 'school' }, { jp: 'おりがみ', romaji: 'origami', en: 'origami' }]],
  ['ぎ', 'gi', 'ga', 6, 'Voiced き (ki → gi).', [{ jp: 'うさぎ', romaji: 'usagi', en: 'rabbit' }, { jp: 'ぎんこう', romaji: 'ginkou', en: 'bank' }]],
  ['ぐ', 'gu', 'ga', 3, 'Voiced く (ku → gu).', [{ jp: 'ぬいぐるみ', romaji: 'nuigurumi', en: 'plush toy' }, { jp: 'ぐあい', romaji: 'guai', en: 'condition' }]],
  ['げ', 'ge', 'ga', 5, 'Voiced け (ke → ge).', [{ jp: 'げんき', romaji: 'genki', en: 'energetic / well' }, { jp: 'げんかん', romaji: 'genkan', en: 'entrance' }]],
  ['ご', 'go', 'ga', 4, 'Voiced こ (ko → go).', [{ jp: 'ごはん', romaji: 'gohan', en: 'meal' }, { jp: 'にほんご', romaji: 'nihongo', en: 'Japanese language' }]],

  ['ざ', 'za', 'za', 5, 'Voiced さ (sa → za).', [{ jp: 'ざっし', romaji: 'zasshi', en: 'magazine' }, { jp: 'ぎょうざ', romaji: 'gyouza', en: 'gyoza' }]],
  ['じ', 'ji', 'za', 3, 'Voiced し (shi → ji).', [{ jp: 'じかん', romaji: 'jikan', en: 'time' }, { jp: 'にんじん', romaji: 'ninjin', en: 'carrot' }]],
  ['ず', 'zu', 'za', 4, 'Voiced す (su → zu).', [{ jp: 'みず', romaji: 'mizu', en: 'water' }, { jp: 'ちず', romaji: 'chizu', en: 'map' }]],
  ['ぜ', 'ze', 'za', 5, 'Voiced せ (se → ze).', [{ jp: 'かぜ', romaji: 'kaze', en: 'wind / cold' }, { jp: 'ぜんぶ', romaji: 'zenbu', en: 'all' }]],
  ['ぞ', 'zo', 'za', 3, 'Voiced そ (so → zo).', [{ jp: 'かぞく', romaji: 'kazoku', en: 'family' }, { jp: 'ぞう', romaji: 'zou', en: 'elephant' }]],

  ['だ', 'da', 'da', 6, 'Voiced た (ta → da).', [{ jp: 'だいがく', romaji: 'daigaku', en: 'university' }, { jp: 'くだもの', romaji: 'kudamono', en: 'fruit' }]],
  ['ぢ', 'ji', 'da', 4, 'Voiced ち (rare; pronounced "ji").', [{ jp: 'はなぢ', romaji: 'hanaji', en: 'nosebleed' }]],
  ['づ', 'zu', 'da', 3, 'Voiced つ (rare; pronounced "zu").', [{ jp: 'みかづき', romaji: 'mikazuki', en: 'crescent moon' }, { jp: 'つづく', romaji: 'tsuzuku', en: 'to continue' }]],
  ['で', 'de', 'da', 3, 'Voiced て (te → de).', [{ jp: 'でんしゃ', romaji: 'densha', en: 'train' }, { jp: 'うでどけい', romaji: 'udedokei', en: 'wristwatch' }]],
  ['ど', 'do', 'da', 4, 'Voiced と (to → do).', [{ jp: 'まど', romaji: 'mado', en: 'window' }, { jp: 'うどん', romaji: 'udon', en: 'udon' }]],

  ['ば', 'ba', 'ba', 5, 'Voiced は (ha → ba).', [{ jp: 'かばん', romaji: 'kaban', en: 'bag' }, { jp: 'そば', romaji: 'soba', en: 'soba' }]],
  ['び', 'bi', 'ba', 3, 'Voiced ひ (hi → bi).', [{ jp: 'えび', romaji: 'ebi', en: 'shrimp' }, { jp: 'びょういん', romaji: 'byouin', en: 'hospital' }]],
  ['ぶ', 'bu', 'ba', 6, 'Voiced ふ (fu → bu).', [{ jp: 'ぶどう', romaji: 'budou', en: 'grape' }, { jp: 'ぶちょう', romaji: 'buchou', en: 'department manager' }]],
  ['べ', 'be', 'ba', 3, 'Voiced へ (he → be).', [{ jp: 'べんきょう', romaji: 'benkyou', en: 'study' }, { jp: 'べんとう', romaji: 'bentou', en: 'bento lunch' }]],
  ['ぼ', 'bo', 'ba', 6, 'Voiced ほ (ho → bo).', [{ jp: 'ぼうし', romaji: 'boushi', en: 'hat' }, { jp: 'ぼんおどり', romaji: 'bon-odori', en: 'Bon dance' }]],

  ['ぱ', 'pa', 'pa', 4, 'Semi-voiced は (ha → pa) with small circle ゜.', [{ jp: 'かんぱい', romaji: 'kanpai', en: 'cheers!' }, { jp: 'ぱん', romaji: 'pan', en: 'bread' }]],
  ['ぴ', 'pi', 'pa', 2, 'Semi-voiced ひ (hi → pi).', [{ jp: 'えんぴつ', romaji: 'enpitsu', en: 'pencil' }, { jp: 'ぴかぴか', romaji: 'pikapika', en: 'sparkling' }]],
  ['ぷ', 'pu', 'pa', 5, 'Semi-voiced ふ (fu → pu).', [{ jp: 'てんぷら', romaji: 'tenpura', en: 'tempura' }, { jp: 'きっぷ', romaji: 'kippu', en: 'ticket' }]],
  ['ぺ', 'pe', 'pa', 2, 'Semi-voiced へ (he → pe).', [{ jp: 'ぺらぺら', romaji: 'perapera', en: 'fluent' }, { jp: 'ほっぺた', romaji: 'hoppeta', en: 'cheek' }]],
  ['ぽ', 'po', 'pa', 5, 'Semi-voiced ほ (ho → po).', [{ jp: 'さんぽ', romaji: 'sanpo', en: 'walk / stroll' }, { jp: 'にっぽん', romaji: 'nippon', en: 'Japan' }]],
];

const HIRAGANA_YOON_BASE: [string, string, string, KanaExampleWord[]][] = [
  ['きゃ', 'kya', 'kya', [{ jp: 'きゃく', romaji: 'kyaku', en: 'guest / customer' }]],
  ['きゅ', 'kyu', 'kya', [{ jp: 'やきゅう', romaji: 'yakyuu', en: 'baseball' }]],
  ['きょ', 'kyo', 'kya', [{ jp: 'きょう', romaji: 'kyou', en: 'today' }, { jp: 'とうきょう', romaji: 'Toukyou', en: 'Tokyo' }]],
  ['ぎゃ', 'gya', 'gya', [{ jp: 'ぎゃく', romaji: 'gyaku', en: 'reverse / opposite' }]],
  ['ぎゅ', 'gyu', 'gya', [{ jp: 'ぎゅうにゅう', romaji: 'gyuunyuu', en: 'milk' }]],
  ['ぎょ', 'gyo', 'gya', [{ jp: 'ぎょうざ', romaji: 'gyouza', en: 'dumpling' }]],
  ['しゃ', 'sha', 'sha', [{ jp: 'かいしゃ', romaji: 'kaisha', en: 'company' }, { jp: 'しゃしん', romaji: 'shashin', en: 'photo' }]],
  ['しゅ', 'shu', 'sha', [{ jp: 'しゅみ', romaji: 'shumi', en: 'hobby' }]],
  ['しょ', 'sho', 'sha', [{ jp: 'じしょ', romaji: 'jisho', en: 'dictionary' }]],
  ['じゃ', 'ja', 'ja', [{ jp: 'じゃあね', romaji: 'jaa ne', en: 'see you later' }]],
  ['じゅ', 'ju', 'ja', [{ jp: 'じゅぎょう', romaji: 'jugyou', en: 'class / lesson' }]],
  ['じょ', 'jo', 'ja', [{ jp: 'じょうず', romaji: 'jouzu', en: 'skillful' }]],
  ['ちゃ', 'cha', 'cha', [{ jp: 'おちゃ', romaji: 'ocha', en: 'green tea' }]],
  ['ちゅ', 'chu', 'cha', [{ jp: 'ちゅうい', romaji: 'chuui', en: 'caution' }]],
  ['ちょ', 'cho', 'cha', [{ jp: 'ちょっと', romaji: 'chotto', en: 'a little' }]],
  ['にゃ', 'nya', 'nya', [{ jp: 'にゃんこ', romaji: 'nyanko', en: 'kitty' }]],
  ['にゅ', 'nyu', 'nya', [{ jp: 'にゅうがく', romaji: 'nyuugaku', en: 'school admission' }]],
  ['にょ', 'nyo', 'nya', [{ jp: 'にょうぼう', romaji: 'nyoubou', en: 'wife (colloquial)' }]],
  ['ひゃ', 'hya', 'hya', [{ jp: 'ひゃく', romaji: 'hyaku', en: 'one hundred' }]],
  ['ひゅ', 'hyu', 'hya', [{ jp: 'ひゅうが', romaji: 'Hyuuga', en: 'Hyuga' }]],
  ['ひょ', 'hyo', 'hya', [{ jp: 'ひょうか', romaji: 'hyouka', en: 'evaluation' }]],
  ['びゃ', 'bya', 'bya', [{ jp: 'さんびゃく', romaji: 'sanbyaku', en: 'three hundred' }]],
  ['びゅ', 'byu', 'bya', [{ jp: 'びゅう', romaji: 'byuu', en: 'whoosh (wind)' }]],
  ['びょ', 'byo', 'bya', [{ jp: 'びょういん', romaji: 'byouin', en: 'hospital' }]],
  ['ぴゃ', 'pya', 'pya', [{ jp: 'ろっぴゃく', romaji: 'roppyaku', en: 'six hundred' }]],
  ['ぴゅ', 'pyu', 'pya', [{ jp: 'ぴゅー', romaji: 'pyuu', en: 'whistling wind' }]],
  ['ぴょ', 'pyo', 'pya', [{ jp: 'はっぴょう', romaji: 'happyou', en: 'presentation' }]],
  ['みゃ', 'mya', 'mya', [{ jp: 'みゃく', romaji: 'myaku', en: 'pulse' }]],
  ['みゅ', 'myu', 'mya', [{ jp: 'みゅう', romaji: 'myuu', en: 'mew' }]],
  ['みょ', 'myo', 'mya', [{ jp: 'みょうじ', romaji: 'myouji', en: 'surname' }]],
  ['りゃ', 'rya', 'rya', [{ jp: 'りゃくご', romaji: 'ryakugo', en: 'abbreviation' }]],
  ['りゅ', 'ryu', 'rya', [{ jp: 'りゅうがく', romaji: 'ryuugaku', en: 'study abroad' }]],
  ['りょ', 'ryo', 'rya', [{ jp: 'りょこう', romaji: 'ryokou', en: 'travel / trip' }]],
];

function hiraganaToKatakana(str: string): string {
  return str.replace(/[\u3041-\u3096]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60));
}

function buildEntries(script: KanaScript): KanaEntry[] {
  const conv = (s: string) => (script === 'katakana' ? hiraganaToKatakana(s) : s);

  const basic: KanaEntry[] = HIRAGANA_BASIC_RAW.map(([ch, romaji, rowKey, strokes, tip, ex]) => {
    const c = conv(ch);
    return {
      char: c,
      romaji,
      rowKey,
      script,
      category: 'basic',
      strokeCount: strokes,
      pronunciationTip: tip,
      kanjivgHex: toHex(c),
      examples: script === 'katakana' ? ex.map((w) => ({ ...w, jp: conv(w.jp) })) : ex,
    };
  });

  const dakuten: KanaEntry[] = HIRAGANA_DAKUTEN_RAW.map(([ch, romaji, rowKey, strokes, tip, ex]) => {
    const c = conv(ch);
    return {
      char: c,
      romaji,
      rowKey,
      script,
      category: 'dakuten',
      strokeCount: strokes,
      pronunciationTip: tip,
      kanjivgHex: toHex(c),
      examples: script === 'katakana' ? ex.map((w) => ({ ...w, jp: conv(w.jp) })) : ex,
    };
  });

  const yoon: KanaEntry[] = HIRAGANA_YOON_BASE.map(([ch, romaji, rowKey, ex]) => {
    const c = conv(ch);
    return {
      char: c,
      romaji,
      rowKey,
      script,
      category: 'yoon',
      strokeCount: 5,
      pronunciationTip: `Blended single-beat glide "${romaji}" (full kana + small ゃ/ゅ/ょ).`,
      kanjivgHex: toHex(c[0]),
      examples: script === 'katakana' ? ex.map((w) => ({ ...w, jp: conv(w.jp) })) : ex,
    };
  });

  return [...basic, ...dakuten, ...yoon];
}

export const HIRAGANA_104: KanaEntry[] = buildEntries('hiragana');
export const KATAKANA_104: KanaEntry[] = buildEntries('katakana');

export interface TrickyKanaPair {
  id: string;
  chars: string[];
  target: string;
  romaji: string;
  tip: string;
}

export const TRICKY_KANA_PAIRS: TrickyKanaPair[] = [
  { id: 'shi-tsu', chars: ['シ', 'ツ'], target: 'シ', romaji: 'shi', tip: 'シ (shi) strokes line up VERTICALLY on the left and the long stroke sweeps UPWARD from bottom-left.' },
  { id: 'so-n', chars: ['ソ', 'ン'], target: 'ン', romaji: 'n', tip: 'ン (n) dot is more horizontal and its main stroke sweeps UPWARD from bottom-left (just like シ).' },
  { id: 'ne-re-wa', chars: ['ね', 'れ', 'わ'], target: 'ね', romaji: 'ne', tip: 'ね (ne) has a loop at the bottom-right; れ (re) flicks outward; わ (wa) curves smoothly inward.' },
  { id: 'nu-me', chars: ['ぬ', 'め'], target: 'ぬ', romaji: 'nu', tip: 'ぬ (nu) ends with a small loop tail (think "noodles"); め (me) has no loop.' },
  { id: 'ru-ro', chars: ['る', 'ろ'], target: 'る', romaji: 'ru', tip: 'る (ru) holds a loop at the end ("ruby"); ろ (ro) is open ("road").' },
  { id: 'ha-ho', chars: ['は', 'ほ'], target: 'ほ', romaji: 'ho', tip: 'ほ (ho) has TWO horizontal bars on the right and the vertical line does not poke above the top bar.' },
  { id: 'ku-ke-ta', chars: ['ク', 'ケ', 'タ'], target: 'タ', romaji: 'ta', tip: 'タ (ta) has a center cross-dash inside the curve; ク (ku) has no inner dash.' },
];

export interface MoraRhythmPair {
  shortJp: string;
  shortEn: string;
  shortBeats: string[];
  longJp: string;
  longEn: string;
  longBeats: string[];
  rule: string;
}

export const MORA_RHYTHM_PAIRS: MoraRhythmPair[] = [
  {
    shortJp: 'おばさん',
    shortEn: 'aunt',
    shortBeats: ['お', 'ば', 'さ', 'ん'],
    longJp: 'おばあさん',
    longEn: 'grandmother',
    longBeats: ['お', 'ば', 'あ', 'さ', 'ん'],
    rule: 'Long vowel (あ) adds 1 full beat (mora).',
  },
  {
    shortJp: 'きて',
    shortEn: 'please come',
    shortBeats: ['き', 'て'],
    longJp: 'きって',
    longEn: 'postage stamp',
    longBeats: ['き', 'っ (hold)', 'て'],
    rule: 'Small っ (sokuon) holds 1 full silent beat before "t".',
  },
  {
    shortJp: 'ビル',
    shortEn: 'building',
    shortBeats: ['ビ', 'ル'],
    longJp: 'ビール',
    longEn: 'beer',
    longBeats: ['ビ', 'ー', 'ル'],
    rule: 'Katakana dash (ー) extends the vowel by 1 full beat.',
  },
];
