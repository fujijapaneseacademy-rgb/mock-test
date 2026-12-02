import { MockExam } from '../types';

export const natTestExamsList: MockExam[] = [
  {
    "id": "exam-nat-5q-01",
    "track": "nat_test",
    "level": "5Q",
    "equivalentLevelLabel": "Equivalent to JLPT N5 (Basic/Introductory)",
    "title": "NAT-TEST 5Q Official Standard Mock Exam",
    "subtitle": "Authentic 3-Section Examination: Characters/Vocabulary, Grammar/Reading & Listening",
    "yearReference": "Official NAT-TEST Standard Practice Assessment",
    "durationMinutes": 30,
    "totalPoints": 75,
    "passingScore": 45,
    "sectionalCutoffRule": "Must achieve ≥ 25% in each of the 3 individual sections, plus ≥ 60% (45/75 points) overall.",
    "sections": [
      {
        "id": "nat-5q-s1",
        "title": "Section 1: Characters & Vocabulary",
        "japaneseTitle": "第１部門：文字・語彙",
        "description": "Assesses kanji readings, word orthography, and contextual vocabulary selection.",
        "maxPoints": 30,
        "passingScore": 8,
        "minPassPercentage": 25,
        "questions": [
          {
            "id": "nat-5q-q1",
            "type": "mcq",
            "track": "nat_test",
            "level": "5Q",
            "category": "kanji-reading",
            "mondaiLabel": "問題 1 (漢字読み)",
            "prompt": "下線の言葉はどう読みますか。\nまいあさ、【新聞】を読みます。",
            "options": [
              "しんもん",
              "しんぶん",
              "きんもん",
              "きんぶん"
            ],
            "correctIndex": 1,
            "points": 10,
            "explanation": "新聞 is read as しんぶん (shinbun, newspaper). 新 = しん, 聞 = ぶん.",
            "researchData": {
              "grammarPoint": "新聞 (しんぶん) - Compound Kanji Reading",
              "grammarFormula": "新 (しん / new) + 聞 (ぶん・きく / to hear)",
              "englishExplanation": "新聞 means newspaper. Note the on'yomi ぶん rather than standard kun'yomi きく.",
              "romaji": "Maiasa, shinbun o yomimasu.",
              "translation": "Every morning, I read the newspaper.",
              "syntaxBreakdown": [
                {
                  "part": "まいあさ (毎朝)",
                  "role": "Time adverbial",
                  "detail": "Modifies the entire sentence without needing the particle に."
                },
                {
                  "part": "新聞 (しんぶん)",
                  "role": "Direct Object",
                  "detail": "Target of the reading action marked with particle を."
                },
                {
                  "part": "を",
                  "role": "Object marker",
                  "detail": "Attaches to the direct object noun."
                },
                {
                  "part": "読みます (よみます)",
                  "role": "Predicate Verb",
                  "detail": "Polite present habitual form of 読む."
                }
              ],
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "しんもん",
                  "isCorrect": false,
                  "explanation": "Incorrect reading of 聞 (もん is only used in rare Buddhist terms like 普門)."
                },
                {
                  "optionIndex": 1,
                  "optionText": "しんぶん",
                  "isCorrect": true,
                  "explanation": "Correct standard reading."
                },
                {
                  "optionIndex": 2,
                  "optionText": "きんもん",
                  "isCorrect": false,
                  "explanation": "Double misreading trap."
                },
                {
                  "optionIndex": 3,
                  "optionText": "きんぶん",
                  "isCorrect": false,
                  "explanation": "Incorrect reading of 新 (confusing with 近 きん / 金 きん)."
                }
              ],
              "officialRuleReference": "NAT-TEST 5Q Kanji Standard #14",
              "commonPitfall": "Confusing 新 (しん) with 親 (しん) or 近 (きん)."
            }
          },
          {
            "id": "nat-5q-q2",
            "type": "mcq",
            "track": "nat_test",
            "level": "5Q",
            "category": "vocabulary-context",
            "mondaiLabel": "問題 2 (文脈規定)",
            "prompt": "（　）に入れるのに最もよいものを、１・２・３・４から一つ選びなさい。\n部屋が暗いですから、電気を（　）ください。",
            "options": [
              "つけて",
              "けして",
              "あけて",
              "しめて"
            ],
            "correctIndex": 0,
            "points": 10,
            "explanation": "電気をつける means \"to turn on the lights\". In contrast, 消す (けす) is to turn off, 開ける (あける) is to open, and 閉める (しめる) is to close.",
            "researchData": {
              "grammarPoint": "電気をつける (Collocation & Te-form request)",
              "grammarFormula": "電気 + を + つける (Te-form: つけて + ください)",
              "englishExplanation": "To turn on appliances/lights uses the transitive verb つける. Polite request uses 〜てください.",
              "romaji": "Heya ga kurai desu kara, denki o tsukete kudasai.",
              "translation": "Because the room is dark, please turn on the light.",
              "syntaxBreakdown": [
                {
                  "part": "部屋が暗いですから",
                  "role": "Reason clause",
                  "detail": "から indicates the logical justification (because)."
                },
                {
                  "part": "電気を",
                  "role": "Object clause",
                  "detail": "The electrical appliance being operated."
                },
                {
                  "part": "つけてください",
                  "role": "Polite imperative",
                  "detail": "て-form + ください is standard polite request."
                }
              ],
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "つけて",
                  "isCorrect": true,
                  "explanation": "Correct verb for turning on lights."
                },
                {
                  "optionIndex": 1,
                  "optionText": "けして",
                  "isCorrect": false,
                  "explanation": "Opposite meaning: to turn off (消す)."
                },
                {
                  "optionIndex": 2,
                  "optionText": "あけて",
                  "isCorrect": false,
                  "explanation": "Used for doors/windows or boxes (開ける), not switches."
                },
                {
                  "optionIndex": 3,
                  "optionText": "しめて",
                  "isCorrect": false,
                  "explanation": "Used for closing doors/windows (閉める)."
                }
              ],
              "commonPitfall": "English speakers often confuse \"open\" (開ける) with \"turn on\" (点ける)."
            }
          },
          {
            "id": "nat-5q-q3",
            "type": "mcq",
            "track": "nat_test",
            "level": "5Q",
            "category": "kanji-reading",
            "mondaiLabel": "問題 3 (漢字表記)",
            "prompt": "下線の言葉は漢字でどう書きますか。\nあしたの午後、【みず】を買いに行きます。",
            "options": [
              "土",
              "火",
              "木",
              "水"
            ],
            "correctIndex": 3,
            "points": 10,
            "explanation": "みず is written as 水 (water). 木 is き (tree), 火 is ひ (fire), 土 is つち (earth/soil).",
            "researchData": {
              "grammarPoint": "Basic Elemental Kanji: 水 (みず)",
              "grammarFormula": "水 (みず / Kun: water, On: すい)",
              "englishExplanation": "One of the first 80 elementary kanji. Represents flowing water.",
              "translation": "Tomorrow afternoon, I will go to buy water.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "土",
                  "isCorrect": false,
                  "explanation": "土 is earth/soil (つち)."
                },
                {
                  "optionIndex": 1,
                  "optionText": "火",
                  "isCorrect": false,
                  "explanation": "火 is fire (ひ)."
                },
                {
                  "optionIndex": 2,
                  "optionText": "木",
                  "isCorrect": false,
                  "explanation": "木 is tree (き)."
                },
                {
                  "optionIndex": 3,
                  "optionText": "水",
                  "isCorrect": true,
                  "explanation": "Correct kanji for water (みず)."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "nat-5q-s2",
        "title": "Section 2: Grammar & Reading Comprehension",
        "japaneseTitle": "第２部門：文法・読解",
        "description": "Tests particle mechanics, verb conjugation forms, and textual synthesis.",
        "maxPoints": 30,
        "passingScore": 8,
        "minPassPercentage": 25,
        "questions": [
          {
            "id": "nat-5q-q4",
            "type": "mcq",
            "track": "nat_test",
            "level": "5Q",
            "category": "grammar-structure",
            "mondaiLabel": "問題 4 (文法形式)",
            "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\n駅（　）友達に会いました。",
            "options": [
              "へ",
              "を",
              "で",
              "に"
            ],
            "correctIndex": 2,
            "points": 15,
            "explanation": "で specifies the physical location/venue where an action or meeting occurs. (駅で会う = met at the station).",
            "researchData": {
              "grammarPoint": "Particle で (Venue of Action)",
              "grammarFormula": "Location + で + Action Verb (会う, 食べる, 勉強する)",
              "englishExplanation": "Marks where an activity takes place. Note: 友達に会う uses に for the person met, but 駅で indicates the location.",
              "romaji": "Eki de tomodachi ni aimashita.",
              "translation": "I met a friend at the station.",
              "syntaxBreakdown": [
                {
                  "part": "駅 (えき)",
                  "role": "Location Noun",
                  "detail": "The physical train station."
                },
                {
                  "part": "で",
                  "role": "Location of Action Particle",
                  "detail": "Specifies where the meeting occurred."
                },
                {
                  "part": "友達に (ともだちに)",
                  "role": "Target Person",
                  "detail": "The verb 会う takes に for the counterpart."
                },
                {
                  "part": "会いました",
                  "role": "Verb Past Polite",
                  "detail": "Polite past of 会う (to meet)."
                }
              ],
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "へ",
                  "isCorrect": false,
                  "explanation": "Directional particle (towards), used with verbs of motion like 行く."
                },
                {
                  "optionIndex": 1,
                  "optionText": "を",
                  "isCorrect": false,
                  "explanation": "Direct object marker. Cannot mark the location of 会う."
                },
                {
                  "optionIndex": 2,
                  "optionText": "で",
                  "isCorrect": true,
                  "explanation": "Marks location of active encounter."
                },
                {
                  "optionIndex": 3,
                  "optionText": "に",
                  "isCorrect": false,
                  "explanation": "Trap! に is already used for 友達に. 駅に会いました is ungrammatical."
                }
              ],
              "commonPitfall": "Students frequently mix up で (action venue) and に (existence/arrival)."
            }
          },
          {
            "id": "nat-5q-q5",
            "type": "mcq",
            "track": "nat_test",
            "level": "5Q",
            "category": "reading-comprehension",
            "mondaiLabel": "問題 5 (短文読解)",
            "prompt": "文章を読んで、質問に答えなさい。\n\n【メール】\n佐藤さんへ\nきのう借りた本、とても面白かったです。あしたの昼休みに、図書館の前でお返しします。もし時間が合わなければ、佐藤さんの机の上に置いておきます。\n木村より\n\n質問：木村さんはあした、どうしますか。",
            "options": [
              "今日すぐに本を机の上に置く。",
              "昼休みに図書館の前で佐藤さんに本を返す。",
              "図書館の中で佐藤さんを待つ。",
              "本をもう一冊借りる。"
            ],
            "correctIndex": 1,
            "points": 15,
            "explanation": "The email explicitly states: \"あしたの昼休みに、図書館の前でお返しします\" (Tomorrow during lunch break, I will return it in front of the library).",
            "researchData": {
              "grammarPoint": "Reading Synthesis & Conditional (〜ば)",
              "grammarFormula": "もし + [Clause] + ば + [Contingent Plan]",
              "englishExplanation": "Tests the ability to identify primary intention vs contingency in short Japanese communications.",
              "translation": "What will Kimura do tomorrow? -> Return the book to Sato in front of the library during lunch break.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "今日すぐに本を机の上に置く。",
                  "isCorrect": false,
                  "explanation": "States tomorrow, and only if time does not permit meeting."
                },
                {
                  "optionIndex": 1,
                  "optionText": "昼休みに図書館の前で佐藤さんに本を返す。",
                  "isCorrect": true,
                  "explanation": "Direct statement matching the message text."
                },
                {
                  "optionIndex": 2,
                  "optionText": "図書館の中で佐藤さんを待つ。",
                  "isCorrect": false,
                  "explanation": "The text says 図書館の前 (in front of), not 図書館の中 (inside)."
                },
                {
                  "optionIndex": 3,
                  "optionText": "本をもう一冊借りる。",
                  "isCorrect": false,
                  "explanation": "Fabricated distractor not mentioned in text."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "nat-5q-s3",
        "title": "Section 3: Listening Comprehension",
        "japaneseTitle": "第３部門：聴解",
        "description": "Audio dialogue comprehension with task completion cues.",
        "maxPoints": 15,
        "passingScore": 4,
        "minPassPercentage": 25,
        "questions": [
          {
            "id": "nat-5q-q6",
            "type": "mcq",
            "track": "nat_test",
            "level": "5Q",
            "category": "listening-comprehension",
            "mondaiLabel": "問題 6 (課題理解)",
            "prompt": "男の人と女の人が話しています。男の人はこれから何をしますか。\n\n男：「すみません、この書類をコピーしたいんですが。」\n女：「じゃあ、２階のコピー室に行って、５枚コピーしてください。」\n男：「わかりました。すぐに行きます。」",
            "audioText": "男の人と女の人が話しています。男の人はこれから何をしますか。男「すみません、この書類をコピーしたいんですが。」女「じゃあ、２階のコピー室に行って、５枚コピーしてください。」男「わかりました。すぐに行きます。」",
            "options": [
              "２階に行って書類を５枚コピーする",
              "１階で女の人を待つ",
              "書類を新しく書く",
              "コピー室の鍵を探す"
            ],
            "correctIndex": 0,
            "points": 15,
            "explanation": "The woman instructs: \"２階のコピー室に行って、５枚コピーしてください\" and the man responds \"わかりました。すぐに行きます。\"",
            "researchData": {
              "grammarPoint": "Listening for Imperative Guidance (〜てください)",
              "grammarFormula": "V-て + ください (Direct polite request/instruction)",
              "englishExplanation": "In NAT-TEST listening, immediately note the target location (２階) and quantity (５枚).",
              "translation": "Go to the 2nd floor and copy the document 5 times.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "２階に行って書類を５枚コピーする",
                  "isCorrect": true,
                  "explanation": "Matches instructions given."
                },
                {
                  "optionIndex": 1,
                  "optionText": "１階で女の人を待つ",
                  "isCorrect": false,
                  "explanation": "Contradicts \"すぐに行きます\"."
                },
                {
                  "optionIndex": 2,
                  "optionText": "書類を新しく書く",
                  "isCorrect": false,
                  "explanation": "No rewriting requested."
                },
                {
                  "optionIndex": 3,
                  "optionText": "コピー室の鍵を探す",
                  "isCorrect": false,
                  "explanation": "No key was mentioned."
                }
              ]
            }
          }
        ]
      }
    ]
  },
  {
    "id": "exam-nat-3q-01",
    "track": "nat_test",
    "level": "3Q",
    "equivalentLevelLabel": "Equivalent to JLPT N3 (Bridge to Advanced)",
    "title": "NAT-TEST 3Q Official Standard Mock Exam",
    "subtitle": "Comprehensive Assessment for Workplace & Academic Japanese Proficiency",
    "yearReference": "Official NAT-TEST Standard Practice Assessment",
    "durationMinutes": 40,
    "totalPoints": 65,
    "passingScore": 39,
    "sectionalCutoffRule": "Must achieve ≥ 25% in each of the 3 individual sections, plus ≥ 60% (39/65 points) overall.",
    "sections": [
      {
        "id": "nat-3q-s1",
        "title": "Section 1: Characters & Vocabulary",
        "japaneseTitle": "第１部門：文字・語彙",
        "description": "Tests intermediate kanji compound readings, paronyms, and contextual synonyms.",
        "maxPoints": 20,
        "passingScore": 5,
        "minPassPercentage": 25,
        "questions": [
          {
            "id": "nat-3q-q1",
            "type": "mcq",
            "track": "nat_test",
            "level": "3Q",
            "category": "kanji-reading",
            "mondaiLabel": "問題 1 (漢字読み)",
            "prompt": "下線の言葉はどう読みますか。\nこの製品は海外へ【輸出】されています。",
            "options": [
              "ゆにゅう",
              "ゆしゅつ",
              "とうしゅつ",
              "しゅしゅつ"
            ],
            "correctIndex": 1,
            "points": 10,
            "explanation": "輸出 is ゆしゅつ (export). The counterpart import is 輸入 (ゆにゅう).",
            "researchData": {
              "grammarPoint": "輸出 (ゆしゅつ) vs 輸入 (ゆにゅう)",
              "grammarFormula": "輸 (ゆ / transport) + 出 (しゅつ / out) = Export",
              "englishExplanation": "Essential N3/3Q commercial vocabulary. 輸 uses the on'yomi ゆ.",
              "romaji": "Kono seihin wa kaigai e yushutsu sarete imasu.",
              "translation": "This product is being exported overseas.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "ゆにゅう",
                  "isCorrect": false,
                  "explanation": "Opposite meaning: 輸入 (import)."
                },
                {
                  "optionIndex": 1,
                  "optionText": "ゆしゅつ",
                  "isCorrect": true,
                  "explanation": "Correct reading of 輸出."
                },
                {
                  "optionIndex": 2,
                  "optionText": "とうしゅつ",
                  "isCorrect": false,
                  "explanation": "Ungrammatical reading."
                },
                {
                  "optionIndex": 3,
                  "optionText": "しゅしゅつ",
                  "isCorrect": false,
                  "explanation": "Misreading of 輸."
                }
              ]
            }
          },
          {
            "id": "nat-3q-q2",
            "type": "mcq",
            "track": "nat_test",
            "level": "3Q",
            "category": "vocabulary-context",
            "mondaiLabel": "問題 2 (文脈規定)",
            "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\n彼女はどんなに忙しくても、約束を（　）守ります。",
            "options": [
              "かならず",
              "たぶん",
              "ぜんぜん",
              "めったに"
            ],
            "correctIndex": 0,
            "points": 10,
            "explanation": "必ず (かならず) means \"without fail / definitely\" and collocate positively with 守る (to keep a promise).",
            "researchData": {
              "grammarPoint": "Adverbial Collocation: 必ず (かならず)",
              "grammarFormula": "必ず + Affirmative Predicate (守る / 行く)",
              "englishExplanation": "Expresses certainty or unwavering commitment. Distinct from たぶん (probably) or めったに (rarely + negative).",
              "translation": "No matter how busy she is, she always keeps her promises without fail.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "かならず",
                  "isCorrect": true,
                  "explanation": "Pairs naturally with positive commitment."
                },
                {
                  "optionIndex": 1,
                  "optionText": "たぶん",
                  "isCorrect": false,
                  "explanation": "Means \"probably\", conflicts with どんなに忙しくても."
                },
                {
                  "optionIndex": 2,
                  "optionText": "ぜんぜん",
                  "isCorrect": false,
                  "explanation": "Requires negative predicate (ぜんぜん〜ない)."
                },
                {
                  "optionIndex": 3,
                  "optionText": "めったに",
                  "isCorrect": false,
                  "explanation": "Means \"rarely\", requires negative ending (めったに〜ない)."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "nat-3q-s2",
        "title": "Section 2: Grammar & Reading Comprehension",
        "japaneseTitle": "第２部門：文法・読解",
        "description": "Intermediate grammar patterns, nuance distinctions, and explanatory articles.",
        "maxPoints": 30,
        "passingScore": 8,
        "minPassPercentage": 25,
        "questions": [
          {
            "id": "nat-3q-q3",
            "type": "mcq",
            "track": "nat_test",
            "level": "3Q",
            "category": "grammar-structure",
            "mondaiLabel": "問題 3 (文法形式)",
            "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\n医者と相談（　）からでないと、薬を変えることはできません。",
            "options": [
              "しよう",
              "した",
              "する",
              "して"
            ],
            "correctIndex": 3,
            "points": 15,
            "explanation": "〜てからでないと (or 〜てからでなければ) means \"unless/until X is done first, Y cannot be done\". Must take the て-form (相談してからでないと).",
            "researchData": {
              "grammarPoint": "〜てからでないと (Prerequisite Condition)",
              "grammarFormula": "動詞て形 + からでないと / からでなければ + Negative Predicate",
              "englishExplanation": "Indicates that action B is impossible until prerequisite action A is first fulfilled.",
              "romaji": "Isha to soudan shite kara de nai to, kusuri o kaeru koto wa dekimasen.",
              "translation": "Unless I consult with my doctor first, I cannot change the medicine.",
              "syntaxBreakdown": [
                {
                  "part": "医者と相談して (そうだんして)",
                  "role": "Prerequisite Action",
                  "detail": "Must be in the て-form before からでないと."
                },
                {
                  "part": "からでないと",
                  "role": "Compound Conditional",
                  "detail": "Literally: \"if it is not after [doing]...\"."
                },
                {
                  "part": "薬を変えることはできません",
                  "role": "Main Inability Clause",
                  "detail": "Expresses impossibility."
                }
              ],
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "しよう",
                  "isCorrect": false,
                  "explanation": "Volitional form cannot attach here."
                },
                {
                  "optionIndex": 1,
                  "optionText": "した",
                  "isCorrect": false,
                  "explanation": "Past form is ungrammatical before からでないと."
                },
                {
                  "optionIndex": 2,
                  "optionText": "する",
                  "isCorrect": false,
                  "explanation": "Dictionary form cannot attach to 〜からでないと."
                },
                {
                  "optionIndex": 3,
                  "optionText": "して",
                  "isCorrect": true,
                  "explanation": "Correct て-form required by 〜てからでないと."
                }
              ],
              "officialRuleReference": "JLPT N3 / NAT-TEST 3Q Key Grammar Item #42",
              "commonPitfall": "Students confuse 〜てからでないと with 〜たあとで."
            }
          },
          {
            "id": "nat-3q-q4",
            "type": "mcq",
            "track": "nat_test",
            "level": "3Q",
            "category": "reading-comprehension",
            "mondaiLabel": "問題 4 (中編読解)",
            "prompt": "文章を読んで、質問に答えなさい。\n\n【文章】\n最近はオンラインで買い物をする人が増えています。店に行かなくても欲しいものがすぐ手に入る便利さがある一方で、実際の商品の色や質感が写真と違っていたというトラブルも少なくありません。特に衣類や靴などは、サイズが合わない可能性が高いため、注文する前に返品規約をしっかり確認しておくことが大切です。\n\n質問：筆者が最も伝えたいことは何ですか。",
            "options": [
              "写真と実物の色が違うため、オンラインで買い物をしてはいけない。",
              "オンラインショッピングの利用者は年々減少している。",
              "ネット通販は便利だが、返品規約を事前に確認してトラブルを防ぐことが大切である。",
              "衣類や靴は絶対に実店舗だけで購入すべきである。"
            ],
            "correctIndex": 2,
            "points": 15,
            "explanation": "The passage highlights the convenience while emphasizing: \"注文する前に返品規約をしっかり確認しておくことが大切です\" (It is crucial to verify return policies before ordering to prevent troubles).",
            "researchData": {
              "grammarPoint": "Critical Main Point Identification (筆者の主張)",
              "grammarFormula": "一方で (On the other hand) ... 〜ことが大切だ (It is important that)",
              "englishExplanation": "Identifies the author's nuanced conclusion balancing pros and cons.",
              "translation": "Online shopping is convenient, but it is important to review return policies beforehand to prevent troubles.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "写真と実物の色が違うため、オンラインで買い物をしてはいけない。",
                  "isCorrect": false,
                  "explanation": "Extreme prohibition not stated by author."
                },
                {
                  "optionIndex": 1,
                  "optionText": "オンラインショッピングの利用者は年々減少している。",
                  "isCorrect": false,
                  "explanation": "Directly contradicts the first sentence (増えています)."
                },
                {
                  "optionIndex": 2,
                  "optionText": "ネット通販は便利だが、返品規約を事前に確認してトラブルを防ぐことが大切である。",
                  "isCorrect": true,
                  "explanation": "Accurately captures author’s primary thesis."
                },
                {
                  "optionIndex": 3,
                  "optionText": "衣類や靴は絶対に実店舗だけで購入すべきである。",
                  "isCorrect": false,
                  "explanation": "Too extreme; author does not forbid online purchasing."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "nat-3q-s3",
        "title": "Section 3: Listening Comprehension",
        "japaneseTitle": "第３部門：聴解",
        "description": "Workplace dialogue, situational nuance, and immediate task execution.",
        "maxPoints": 15,
        "passingScore": 4,
        "minPassPercentage": 25,
        "questions": [
          {
            "id": "nat-3q-q5",
            "type": "mcq",
            "track": "nat_test",
            "level": "3Q",
            "category": "listening-comprehension",
            "mondaiLabel": "問題 5 (ポイント理解)",
            "prompt": "会社で課長と女性社員が話しています。女性社員はまず何をしなければなりませんか。\n\n課長：「佐藤さん、昨日の会議の議事録はできた？」\n女性：「はい、ほぼまとまりました。」\n課長：「じゃあ、まず部長に見せて確認をもらってから、参加者全員にメールで送信してくれるかい？」\n女性：「承知しました。今すぐ部長のところへ行ってまいります。」",
            "audioText": "会社で課長と女性社員が話しています。女性社員はまず何をしなければなりませんか。課長「佐藤さん、昨日の会議の議事録はできた？」女性「はい、ほぼまとまりました。」課長「じゃあ、まず部長に見せて確認をもらってから、参加者全員にメールで送信してくれるかい？」女性「承知しました。今すぐ部長のところへ行ってまいります。」",
            "options": [
              "参加者全員にメールを送信する",
              "部長に議事録を見せて確認をもらう",
              "課長と再度会議をする",
              "会議室を予約する"
            ],
            "correctIndex": 1,
            "points": 15,
            "explanation": "The manager says: \"まず部長に見せて確認をもらってから...\" (First show it to the department director to get confirmation before emailing). She must do this FIRST (まず).",
            "researchData": {
              "grammarPoint": "Sequential Action Priority (まず〜してから)",
              "grammarFormula": "まず (First) + A-て + から + B (Then B)",
              "englishExplanation": "Key listening trick: When questions ask \"何からしますか\" or \"まず何をしますか\", locate the sequence indicator \"まず\".",
              "translation": "Show the meeting minutes to the department director for approval.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "参加者全員にメールを送信する",
                  "isCorrect": false,
                  "explanation": "This is step 2, done only AFTER the director approves."
                },
                {
                  "optionIndex": 1,
                  "optionText": "部長に議事録を見せて確認をもらう",
                  "isCorrect": true,
                  "explanation": "The first chronological action specified."
                },
                {
                  "optionIndex": 2,
                  "optionText": "課長と再度会議をする",
                  "isCorrect": false,
                  "explanation": "Not requested."
                },
                {
                  "optionIndex": 3,
                  "optionText": "会議室を予約する",
                  "isCorrect": false,
                  "explanation": "Not mentioned."
                }
              ]
            }
          }
        ]
      }
    ]
  },
  {
    "id": "exam-nat-1q-01",
    "track": "nat_test",
    "level": "1Q",
    "equivalentLevelLabel": "Equivalent to JLPT N1 (Advanced / Professional Mastery)",
    "title": "NAT-TEST 1Q Official Standard Mock Exam",
    "subtitle": "Advanced Academic & Professional Japanese Proficiency Evaluation",
    "yearReference": "Official NAT-TEST Standard Practice Assessment",
    "durationMinutes": 45,
    "totalPoints": 40,
    "passingScore": 28,
    "sectionalCutoffRule": "Must achieve ≥ 25% in each of the 3 individual sections, plus ≥ 70% (28/40 points) overall.",
    "sections": [
      {
        "id": "nat-1q-s1",
        "title": "Section 1: Characters & Vocabulary",
        "japaneseTitle": "第１部門：文字・語彙",
        "description": "Advanced Sino-Japanese compounds, literary nuance, and professional lexicon.",
        "maxPoints": 10,
        "passingScore": 3,
        "minPassPercentage": 25,
        "questions": [
          {
            "id": "nat-1q-q1",
            "type": "mcq",
            "track": "nat_test",
            "level": "1Q",
            "category": "kanji-reading",
            "mondaiLabel": "問題 1 (漢字読み)",
            "prompt": "下線の言葉はどう読みますか。\n過去の失敗を【教訓】として、新たな方針を策定した。",
            "options": [
              "きょうかん",
              "きょうくん",
              "こうかん",
              "こうくん"
            ],
            "correctIndex": 1,
            "points": 10,
            "explanation": "教訓 is きょうくん (kyoukun, lesson/moral teaching).",
            "researchData": {
              "grammarPoint": "教訓 (きょうくん) - Formal Sino-Japanese Compound",
              "grammarFormula": "教 (きょう / teach) + 訓 (くん / lesson/reading)",
              "englishExplanation": "Essential N1/1Q vocabulary meaning a lesson or moral drawn from experience.",
              "translation": "Taking past failures as a lesson, we formulated a new policy.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "きょうかん",
                  "isCorrect": false,
                  "explanation": "Confusing 訓 with 官 or 感."
                },
                {
                  "optionIndex": 1,
                  "optionText": "きょうくん",
                  "isCorrect": true,
                  "explanation": "Standard correct reading."
                },
                {
                  "optionIndex": 2,
                  "optionText": "こうかん",
                  "isCorrect": false,
                  "explanation": "Double error."
                },
                {
                  "optionIndex": 3,
                  "optionText": "こうくん",
                  "isCorrect": false,
                  "explanation": "Misreading 教 as こう."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "nat-1q-s2",
        "title": "Section 2: Grammar & Reading Comprehension",
        "japaneseTitle": "第２部門：文法・読解",
        "description": "Complex literary syntax, formal discourse markers, and editorial critique.",
        "maxPoints": 15,
        "passingScore": 4,
        "minPassPercentage": 25,
        "questions": [
          {
            "id": "nat-1q-q2",
            "type": "mcq",
            "track": "nat_test",
            "level": "1Q",
            "category": "grammar-structure",
            "mondaiLabel": "問題 2 (高度文法形式)",
            "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\n国民の生命に関わる重大な問題である以上、軽率な判断は（　）。",
            "options": [
              "許されるべきではない",
              "許されるはずだ",
              "許すに違いない",
              "許さないわけにはいかない"
            ],
            "correctIndex": 0,
            "points": 15,
            "explanation": "〜である以上 (now that / seeing that...) establishes a heavy moral obligation, paired naturally with 〜べきではない (must not be allowed).",
            "researchData": {
              "grammarPoint": "〜以上は / である以上 + べきではない",
              "grammarFormula": "Plain form / である + 以上（は） + Moral Duty / Strong Prohibition",
              "englishExplanation": "Since/as long as X is the case, Y is a non-negotiable imperative.",
              "translation": "Since this is a grave issue concerning the lives of citizens, rash decisions must never be permitted.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "許されるべきではない",
                  "isCorrect": true,
                  "explanation": "Strong ethical prohibition matching 〜である以上."
                },
                {
                  "optionIndex": 1,
                  "optionText": "許されるはずだ",
                  "isCorrect": false,
                  "explanation": "Meaning \"ought to be permitted\", logically absurd in context."
                },
                {
                  "optionIndex": 2,
                  "optionText": "許すに違いない",
                  "isCorrect": false,
                  "explanation": "Expresses confident conjecture (\"will surely forgive\")."
                },
                {
                  "optionIndex": 3,
                  "optionText": "許さないわけにはいかない",
                  "isCorrect": false,
                  "explanation": "Double negative meaning \"cannot help but permit\"."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "nat-1q-s3",
        "title": "Section 3: Listening Comprehension",
        "japaneseTitle": "第３部門：聴解",
        "description": "Fast-paced academic symposiums, implied critiques, and complex professional deliberations.",
        "maxPoints": 15,
        "passingScore": 4,
        "minPassPercentage": 25,
        "questions": [
          {
            "id": "nat-1q-q3",
            "type": "mcq",
            "track": "nat_test",
            "level": "1Q",
            "category": "listening-comprehension",
            "mondaiLabel": "問題 3 (総合理解)",
            "prompt": "学会で研究者が議論しています。発表者の提案に対する司会者の見解はどうですか。\n\n司会者：「今回の実証実験のデータは非常に興味深いものの、サンプル数が限られており、直ちに一般化することには慎重であるべきと考えます。」",
            "audioText": "今回の実証実験のデータは非常に興味深いものの、サンプル数が限られており、直ちに一般化することには慎重であるべきと考えます。",
            "options": [
              "サンプル数をこれ以上増やす必要はないと考えている",
              "直ちに全国でこの方法を導入すべきだと賛同している",
              "実験は完全に失敗だったと批判している",
              "データは興味深いが、直ちに一般化するには慎重であるべきと考えている"
            ],
            "correctIndex": 3,
            "points": 15,
            "explanation": "The moderator explicitly expresses cautious reservation: \"直ちに一般化することには慎重であるべき\" (We should be prudent about immediately generalizing).",
            "researchData": {
              "grammarPoint": "Hedging and Academic Reservation (〜ものの、〜に慎重であるべき)",
              "grammarFormula": "Clause A + ものの + Clause B (Qualified concession)",
              "englishExplanation": "Recognizing concession markers (ものの) and formal stance adverbs (慎重であるべき).",
              "translation": "While the data is intriguing, one must exercise prudence before generalizing immediately.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "サンプル数をこれ以上増やす必要はないと考えている",
                  "isCorrect": false,
                  "explanation": "Pointed out sample size limitation."
                },
                {
                  "optionIndex": 1,
                  "optionText": "直ちに全国でこの方法を導入すべきだと賛同している",
                  "isCorrect": false,
                  "explanation": "Opposite of cautious stance."
                },
                {
                  "optionIndex": 2,
                  "optionText": "実験は完全に失敗だったと批判している",
                  "isCorrect": false,
                  "explanation": "Too extreme; conceded that data was interesting."
                },
                {
                  "optionIndex": 3,
                  "optionText": "データは興味深いが、直ちに一般化するには慎重であるべきと考えている",
                  "isCorrect": true,
                  "explanation": "Direct paraphrase of the moderator’s balanced critique."
                }
              ]
            }
          }
        ]
      }
    ]
  }
];
