import { MockExam } from '../types';

export const mockExamsList: MockExam[] = [
  {
    "id": "exam-n5-01",
    "track": "jlpt",
    "level": "N5",
    "equivalentLevelLabel": "Equivalent to NAT-TEST 5Q (Beginner Standard)",
    "title": "JLPT N5 Official Full Standard Mock Exam",
    "subtitle": "Comprehensive Assessment: Kanji, Grammar, Reading & Output",
    "yearReference": "Authentic Official Past Papers Benchmark Standard",
    "durationMinutes": 25,
    "totalPoints": 160,
    "passingScore": 71,
    "sectionalCutoffRule": "Must achieve ≥ 31.6% in each individual section, plus ≥ 71/160 total points.",
    "sections": [
      {
        "id": "n5-s1",
        "title": "Section 1: Language Knowledge (Kanji & Vocabulary)",
        "japaneseTitle": "言語知識（文字・語彙）",
        "description": "Test your ability to read essential N5 kanji and select contextually appropriate words.",
        "maxPoints": 30,
        "passingScore": 10,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n5-q1",
            "type": "mcq",
            "track": "jlpt",
            "level": "N5",
            "mondaiLabel": "問題 1 (漢字読み)",
            "category": "kanji-reading",
            "prompt": "下線の言葉はどう読みますか。\nきのう、本を【買いました】。",
            "promptFurigana": "きのう、本(ほん)を【買(か)いました】。",
            "options": [
              "あいました",
              "かいました",
              "まいました",
              "いいました"
            ],
            "correctIndex": 1,
            "explanation": "買いました is read as かいました (from the godan verb 買う, to buy).",
            "points": 10,
            "researchData": {
              "grammarPoint": "動詞「買う」のます形過去 (買いました)",
              "grammarFormula": "買う (辞書形) -> 買い (ます語幹) -> 買いました (丁寧語過去)",
              "englishExplanation": "買う (kau) is an essential N5 Godan verb ending in う. In polite past tense, it becomes 買いました.",
              "romaji": "Kinou, hon o kaimashita.",
              "translation": "Yesterday, I bought a book.",
              "syntaxBreakdown": [
                {
                  "part": "きのう (昨日)",
                  "role": "Time adverbial",
                  "detail": "Modifies the entire sentence without requiring particle に."
                },
                {
                  "part": "本を (ほんを)",
                  "role": "Direct object",
                  "detail": "The item purchased, marked with direct object particle を."
                },
                {
                  "part": "買いました",
                  "role": "Main predicate",
                  "detail": "Polite past affirmative form of 買う."
                }
              ],
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "あいました",
                  "isCorrect": false,
                  "explanation": "Reading for 会う (あう, to meet) or 合う (to match)."
                },
                {
                  "optionIndex": 1,
                  "optionText": "かいました",
                  "isCorrect": true,
                  "explanation": "Correct reading of 買 (かう -> かいました)."
                },
                {
                  "optionIndex": 2,
                  "optionText": "まいました",
                  "isCorrect": false,
                  "explanation": "Confusing with humble verb 参る (まいる)."
                },
                {
                  "optionIndex": 3,
                  "optionText": "いいました",
                  "isCorrect": false,
                  "explanation": "Reading for 言う (いう, to say)."
                }
              ],
              "officialRuleReference": "JLPT N5 Official Kanji List #08",
              "commonPitfall": "Confusing 買 (buy) with 貝 (shellfish) or 員 (employee)."
            }
          },
          {
            "id": "n5-q2",
            "type": "mcq",
            "track": "jlpt",
            "level": "N5",
            "mondaiLabel": "問題 2 (文脈規定)",
            "category": "vocabulary-context",
            "prompt": "（　）に入れるのに最もよいものを、１・２・３・４から一つ選びなさい。\n朝、顔を（　）から、朝ご飯を食べます。",
            "options": [
              "あらって",
              "みがいて",
              "きて",
              "ぬいで"
            ],
            "correctIndex": 0,
            "explanation": "顔を洗う (かおをあらう) is the standard Japanese collocation for washing one's face. Te-form + から indicates sequential action.",
            "points": 10,
            "researchData": {
              "grammarPoint": "顔を洗う (Natural Collocation) & 〜てから (Sequence)",
              "grammarFormula": "洗う (辞書形) -> 洗って (て形) + から = After washing",
              "englishExplanation": "In Japanese, faces are \"washed\" (洗う), teeth are \"brushed\" (磨く), and clothes are \"worn\" (着る).",
              "romaji": "Asa, kao o aratte kara, asagohan o tabemasu.",
              "translation": "In the morning, after washing my face, I eat breakfast.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "あらって",
                  "isCorrect": true,
                  "explanation": "Correct collocation for face (洗う)."
                },
                {
                  "optionIndex": 1,
                  "optionText": "みがいて",
                  "isCorrect": false,
                  "explanation": "Used for teeth (歯を磨く) or polishing shoes (靴を磨く)."
                },
                {
                  "optionIndex": 2,
                  "optionText": "きて",
                  "isCorrect": false,
                  "explanation": "着る means to wear clothes on upper body."
                },
                {
                  "optionIndex": 3,
                  "optionText": "ぬいで",
                  "isCorrect": false,
                  "explanation": "脱ぐ means to take off clothes."
                }
              ]
            }
          },
          {
            "id": "n5-q3",
            "type": "mcq",
            "track": "jlpt",
            "level": "N5",
            "mondaiLabel": "問題 3 (漢字読み)",
            "category": "kanji-reading",
            "prompt": "下線の言葉はどう読みますか。\nこの【学校】はとても大きいです。",
            "options": [
              "がこう",
              "かっこう",
              "がくこう",
              "がっこう"
            ],
            "correctIndex": 3,
            "explanation": "学校 is pronounced がっこう with the sokuon (small っ).",
            "points": 10,
            "researchData": {
              "grammarPoint": "促音便 (Sokuon Sound Change in Compounds)",
              "grammarFormula": "学 (がく) + 校 (こう) -> がっこう",
              "englishExplanation": "When がく combines with a k-sound like こう, the く assimilates into a glottal stop sokuon っ.",
              "translation": "This school is very large.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "がこう",
                  "isCorrect": false,
                  "explanation": "Missing the sokuon completely."
                },
                {
                  "optionIndex": 1,
                  "optionText": "かっこう",
                  "isCorrect": false,
                  "explanation": "Reading for 格好 (appearance/shape)."
                },
                {
                  "optionIndex": 2,
                  "optionText": "がくこう",
                  "isCorrect": false,
                  "explanation": "Fails to apply the mandatory sokuon euphonic change."
                },
                {
                  "optionIndex": 3,
                  "optionText": "がっこう",
                  "isCorrect": true,
                  "explanation": "Correct phonetic assimilation."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "n5-s2",
        "title": "Section 2: Grammar & Reading Comprehension",
        "japaneseTitle": "言語知識（文法）・読解",
        "description": "Evaluate particle accuracy, sentence formation, and short passage comprehension.",
        "maxPoints": 50,
        "passingScore": 16,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n5-q4",
            "type": "mcq",
            "track": "jlpt",
            "level": "N5",
            "mondaiLabel": "問題 4 (文法形式)",
            "category": "grammar-structure",
            "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\nわたしは毎朝、図書館（　）勉強します。",
            "options": [
              "を",
              "へ",
              "で",
              "に"
            ],
            "correctIndex": 2,
            "explanation": "で indicates the venue where an active event/action (勉強する) takes place.",
            "points": 15,
            "researchData": {
              "grammarPoint": "助詞「で」動作の場所 (Location of Action)",
              "grammarFormula": "Place + で + Dynamic Action Verb (勉強する, 働く, 食べる)",
              "englishExplanation": "Particle で specifies the active venue of action, while に specifies existence (いる/ある) or arrival point (着く).",
              "romaji": "Watashi wa maiasa, toshokan de benkyou shimasu.",
              "translation": "I study at the library every morning.",
              "syntaxBreakdown": [
                {
                  "part": "わたしは",
                  "role": "Topic",
                  "detail": "The speaker, marked with topic particle は."
                },
                {
                  "part": "毎朝 (まいあさ)",
                  "role": "Time adverbial",
                  "detail": "Specifies frequency."
                },
                {
                  "part": "図書館で",
                  "role": "Action location",
                  "detail": "The library where the studying happens."
                },
                {
                  "part": "勉強します",
                  "role": "Predicate action",
                  "detail": "Active verb demanding で."
                }
              ],
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "を",
                  "isCorrect": false,
                  "explanation": "Direct object marker."
                },
                {
                  "optionIndex": 1,
                  "optionText": "へ",
                  "isCorrect": false,
                  "explanation": "Directional marker towards a goal."
                },
                {
                  "optionIndex": 2,
                  "optionText": "で",
                  "isCorrect": true,
                  "explanation": "Correct marker for active endeavor."
                },
                {
                  "optionIndex": 3,
                  "optionText": "に",
                  "isCorrect": false,
                  "explanation": "Used for static existence (図書館にいます) or destination (図書館に行きます)."
                }
              ]
            }
          },
          {
            "id": "n5-q5",
            "type": "mcq",
            "track": "jlpt",
            "level": "N5",
            "mondaiLabel": "問題 5 (文法形式)",
            "category": "grammar-structure",
            "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\n田中さんは昨日、どこ（　）行きませんでした。",
            "options": [
              "をも",
              "へも",
              "でも",
              "にも"
            ],
            "correctIndex": 1,
            "points": 15,
            "explanation": "どこへも + negative verb means \"did not go anywhere\".",
            "researchData": {
              "grammarPoint": "疑問詞 + 助詞 + も + 否定 (Complete Negative Exclusion)",
              "grammarFormula": "どこ + へ / に + も + 否定動詞 (行きませんでした)",
              "englishExplanation": "When answering or stating complete negative motion, どこへも or どこにも indicates \"nowhere at all\".",
              "romaji": "Tanaka-san wa kinou, doko e mo ikimasen deshita.",
              "translation": "Mr. Tanaka didn't go anywhere yesterday.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "をも",
                  "isCorrect": false,
                  "explanation": "Ungrammatical with motion destination."
                },
                {
                  "optionIndex": 1,
                  "optionText": "へも",
                  "isCorrect": true,
                  "explanation": "Proper particle cluster for motion negation."
                },
                {
                  "optionIndex": 2,
                  "optionText": "でも",
                  "isCorrect": false,
                  "explanation": "どこでも means \"anywhere\" with positive verbs."
                },
                {
                  "optionIndex": 3,
                  "optionText": "にも",
                  "isCorrect": false,
                  "explanation": "Plausible, but へも is standard pairing with 行く in N5 questions."
                }
              ]
            }
          },
          {
            "id": "n5-q6",
            "type": "mcq",
            "track": "jlpt",
            "level": "N5",
            "mondaiLabel": "問題 6 (短文読解)",
            "category": "reading-comprehension",
            "prompt": "文章を読んで、質問に答えなさい。\n\n【文章】\n山田さんのメモ：\n「あしたのパーティーは、午後６時から田中さんのうちで始まります。飲み物は山田が買っていきますから、皆さんは食べ物を持ってきてください。」\n\n質問：パーティーに行く人は、何を持っていかなければなりませんか。",
            "options": [
              "食べ物",
              "飲み物",
              "本",
              "お金"
            ],
            "correctIndex": 0,
            "points": 20,
            "explanation": "The memo explicitly states: \"皆さんは食べ物を持ってきてください\" (Everyone please bring food).",
            "researchData": {
              "grammarPoint": "Information Retrieval in Notices (〜てください)",
              "grammarFormula": "皆さんは + [Noun] + を + 持ってきてください",
              "englishExplanation": "Distinguishes what the author will bring (飲み物は山田が...) vs what attendees must bring (皆さんは食べ物を...).",
              "translation": "What must attendees bring? -> Food (食べ物).",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "食べ物",
                  "isCorrect": true,
                  "explanation": "Explicit instruction for attendees."
                },
                {
                  "optionIndex": 1,
                  "optionText": "飲み物",
                  "isCorrect": false,
                  "explanation": "Yamada will bring the drinks (山田が買っていきます)."
                },
                {
                  "optionIndex": 2,
                  "optionText": "本",
                  "isCorrect": false,
                  "explanation": "Irrelevant distractor."
                },
                {
                  "optionIndex": 3,
                  "optionText": "お金",
                  "isCorrect": false,
                  "explanation": "Not mentioned."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "n5-s3",
        "title": "Section 3: Listening Comprehension",
        "japaneseTitle": "聴解",
        "description": "Listen to spoken Japanese dialogue and choose the correct immediate action.",
        "maxPoints": 20,
        "passingScore": 7,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n5-q7",
            "type": "mcq",
            "track": "jlpt",
            "level": "N5",
            "mondaiLabel": "問題 7 (課題理解)",
            "category": "listening-comprehension",
            "prompt": "音声スクリプトを聞いて質問に答えなさい。\n男の人と女の人が話しています。男の人はこれからまず何をしますか。",
            "listeningScript": "女：山田さん、会議の部屋の電気をつけて、窓を開けてください。\n男：はい、分かりました。すぐやります。\n質問：男の人はこれからまず何をしますか。",
            "audioText": "山田さん、会議の部屋の電気をつけて、窓を開けてください。はい、分かりました。すぐやります。",
            "options": [
              "外へ行く",
              "会議の資料を配る",
              "窓を閉める",
              "部屋の電気をつける"
            ],
            "correctIndex": 3,
            "explanation": "The woman instructs: 電気をつけて、窓を開けてください (Turn on the lights, then open the window). Turning on the lights comes first.",
            "points": 20,
            "researchData": {
              "grammarPoint": "Action Sequence in Audio Prompts (〜て、〜てください)",
              "grammarFormula": "Action 1 (て形) + Action 2 (てください)",
              "englishExplanation": "When asked what to do FIRST (まず何をしますか), identify the first verb in the sequence.",
              "translation": "What will the man do first? -> Turn on the lights in the room.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "外へ行く",
                  "isCorrect": false,
                  "explanation": "Irrelevant."
                },
                {
                  "optionIndex": 1,
                  "optionText": "会議の資料を配る",
                  "isCorrect": false,
                  "explanation": "Not mentioned."
                },
                {
                  "optionIndex": 2,
                  "optionText": "窓を閉める",
                  "isCorrect": false,
                  "explanation": "The instruction was to OPEN the window (開けて), and it was second."
                },
                {
                  "optionIndex": 3,
                  "optionText": "部屋の電気をつける",
                  "isCorrect": true,
                  "explanation": "The first instruction stated."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "n5-s4",
        "title": "Section 4: Open-Ended Sentence Production",
        "japaneseTitle": "記述・実践応用（AI個別添削）",
        "description": "Construct complete Japanese sentences. Our real-time Gemini AI diagnostic grades particles, politeness, and syntax.",
        "maxPoints": 60,
        "passingScore": 19,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n5-q8",
            "type": "open-ended",
            "track": "jlpt",
            "level": "N5",
            "mondaiLabel": "問題 8 (文作成)",
            "category": "production-writing",
            "prompt": "【記述問題】\n次の条件に従って、自然な日本語で１文を書いてください。\n条件：\n1. 「〜てから」（after doing...）を使うこと。\n2. 「手を洗う」と「ご飯を食べる」を使うこと。\n3. 丁寧な表現（〜ます/〜ました）で書くこと。",
            "modelAnswer": "手を洗ってから、ご飯を食べます。",
            "explanation": "Ensure て-form conjugation (洗う -> 洗って) followed by から to indicate sequence.",
            "points": 30,
            "rubricFocus": "Accurate te-form conjugation, particle を, and polite ending ます."
          },
          {
            "id": "n5-q9",
            "type": "open-ended",
            "track": "jlpt",
            "level": "N5",
            "mondaiLabel": "問題 9 (短文作成)",
            "category": "production-writing",
            "prompt": "【記述問題】\n「日曜日に友達と何をしましたか」という質問に対して、日本語で自然な２文を書いてください。\n（例：場所、一緒に行ったこと、感想など）",
            "modelAnswer": "日曜日に友達と新宿へ行きました。一緒に映画を見て楽しかったです。",
            "explanation": "Use past tense verbs (行きました、見ました) and past adjective (楽しかったです).",
            "points": 30,
            "rubricFocus": "Past tense consistency, natural particles (に, と, へ, を), and cohesive flow."
          }
        ]
      }
    ]
  },
  {
    "id": "exam-n4-01",
    "track": "jlpt",
    "level": "N4",
    "equivalentLevelLabel": "Equivalent to NAT-TEST 4Q (Basic Japanese)",
    "title": "JLPT N4 Daily Practical Mock Exam",
    "subtitle": "Elementary Mastery: Nuances, Transitivity & Conjunctions",
    "yearReference": "Authentic Past-Year Tested Structure",
    "durationMinutes": 30,
    "totalPoints": 100,
    "passingScore": 50,
    "sectionalCutoffRule": "Must achieve ≥ 31.6% in each individual section, plus ≥ 50/100 total points.",
    "sections": [
      {
        "id": "n4-s1",
        "title": "Section 1: Language Knowledge (Kanji & Vocabulary)",
        "japaneseTitle": "言語知識（文字・語彙）",
        "description": "Test intermediate beginner kanji and functional daily phrasing.",
        "maxPoints": 25,
        "passingScore": 8,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n4-q1",
            "type": "mcq",
            "track": "jlpt",
            "level": "N4",
            "mondaiLabel": "問題 1 (漢字読み)",
            "category": "kanji-reading",
            "prompt": "下線の言葉はどう読みますか。\n窓の外が急に【暗く】なりました。",
            "options": [
              "あかるく",
              "くらく",
              "すずしく",
              "つめたく"
            ],
            "correctIndex": 1,
            "explanation": "暗い (くらい) means dark; in adverbial form modifying なる it becomes 暗く (くらく).",
            "points": 10,
            "researchData": {
              "grammarPoint": "い形容詞の連用形（く + なる）",
              "grammarFormula": "暗い (い除去) + く + なる = To become dark",
              "englishExplanation": "I-adjectives change their ending い to く when modifying verbs or indicating change of state with なる.",
              "translation": "Outside the window suddenly became dark.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "あかるく",
                  "isCorrect": false,
                  "explanation": "Opposite meaning: 明るい (bright)."
                },
                {
                  "optionIndex": 1,
                  "optionText": "くらく",
                  "isCorrect": true,
                  "explanation": "Correct adverbial form of 暗い."
                },
                {
                  "optionIndex": 2,
                  "optionText": "すずしく",
                  "isCorrect": false,
                  "explanation": "涼しい (pleasantly cool)."
                },
                {
                  "optionIndex": 3,
                  "optionText": "つめたく",
                  "isCorrect": false,
                  "explanation": "冷たい (cold to touch)."
                }
              ]
            }
          },
          {
            "id": "n4-q2",
            "type": "mcq",
            "track": "jlpt",
            "level": "N4",
            "mondaiLabel": "問題 2 (自他動詞)",
            "category": "vocabulary-context",
            "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\n風が強いので、ドアが（　）しまいました。",
            "options": [
              "しまって",
              "しめて",
              "あけて",
              "とめて"
            ],
            "correctIndex": 0,
            "points": 15,
            "explanation": "Intransitive verb 閉まる (しまる) matches the subject particle が: ドアが閉まる (the door closes by itself).",
            "researchData": {
              "grammarPoint": "自動詞と他動詞の区別 (閉まる vs 閉める)",
              "grammarFormula": "ドア [が] + 閉まる (自動詞) vs ドア [を] + 閉める (他動詞)",
              "englishExplanation": "When marked with particle が and no active human agent, intransitive verb 閉まる is required.",
              "translation": "Because the wind was strong, the door ended up shutting.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "しまって",
                  "isCorrect": true,
                  "explanation": "Correct intransitive form pairing with が."
                },
                {
                  "optionIndex": 1,
                  "optionText": "しめて",
                  "isCorrect": false,
                  "explanation": "Transitive verb (requires を: ドアをしめる)."
                },
                {
                  "optionIndex": 2,
                  "optionText": "あけて",
                  "isCorrect": false,
                  "explanation": "Transitive 開ける (open)."
                },
                {
                  "optionIndex": 3,
                  "optionText": "とめて",
                  "isCorrect": false,
                  "explanation": "Transitive 止める (stop)."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "n4-s2",
        "title": "Section 2: Grammar & Reading",
        "japaneseTitle": "言語知識（文法）・読解",
        "description": "Transitive vs intransitive verbs, causative/passive basics, and situational notices.",
        "maxPoints": 35,
        "passingScore": 12,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n4-q3",
            "type": "mcq",
            "track": "jlpt",
            "level": "N4",
            "mondaiLabel": "問題 3 (敬語・許可表現)",
            "category": "grammar-structure",
            "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\n部長、明日までにこの資料を（　）よろしいでしょうか。",
            "options": [
              "コピーしたら",
              "コピーしては",
              "コピーすれば",
              "コピーしても"
            ],
            "correctIndex": 3,
            "points": 15,
            "explanation": "〜てもよろしいでしょうか is a standard polite formula for requesting permission (\"May I copy this document?\").",
            "researchData": {
              "grammarPoint": "許可を求める表現 (〜てもよろしいでしょうか)",
              "grammarFormula": "動詞て形 + も + よろしいでしょうか",
              "englishExplanation": "Polite business expression used toward superiors to request permission.",
              "translation": "Department Director, may I copy this material by tomorrow?",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "コピーしたら",
                  "isCorrect": false,
                  "explanation": "〜たらどうですか gives advice, doesn't request permission."
                },
                {
                  "optionIndex": 1,
                  "optionText": "コピーしては",
                  "isCorrect": false,
                  "explanation": "〜てはいけません expresses prohibition, not permission request."
                },
                {
                  "optionIndex": 2,
                  "optionText": "コピーすれば",
                  "isCorrect": false,
                  "explanation": "Conditional - unnatural pairing."
                },
                {
                  "optionIndex": 3,
                  "optionText": "コピーしても",
                  "isCorrect": true,
                  "explanation": "Standard permission pattern."
                }
              ]
            }
          },
          {
            "id": "n4-q4",
            "type": "mcq",
            "track": "jlpt",
            "level": "N4",
            "mondaiLabel": "問題 4 (情報検索読解)",
            "category": "reading-comprehension",
            "prompt": "【お知らせ】\n図書館の改修工事のため、来週月曜日から木曜日まで本館は休館となります。なお、返却ポストは24時間利用可能です。\n\n質問：水曜日に本を返したい人はどうすればよいですか。",
            "options": [
              "返却できない",
              "受付で係員に渡す",
              "返却ポストを利用する",
              "金曜日まで待つ"
            ],
            "correctIndex": 2,
            "points": 20,
            "explanation": "The notice clarifies that the return drop-box (返却ポスト) is available 24 hours.",
            "researchData": {
              "grammarPoint": "Information Retrieval Notice (なお・利用可能)",
              "grammarFormula": "A (休館) + なお (furthermore/note that) + B (返却ポストは利用可能)",
              "englishExplanation": "Tests the ability to spot exceptions indicated by なお (furthermore/note).",
              "translation": "What should someone who wants to return a book on Wednesday do? -> Use the return post box.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "返却できない",
                  "isCorrect": false,
                  "explanation": "Direct contradiction of the text."
                },
                {
                  "optionIndex": 1,
                  "optionText": "受付で係員に渡す",
                  "isCorrect": false,
                  "explanation": "The library is closed so no staff are available."
                },
                {
                  "optionIndex": 2,
                  "optionText": "返却ポストを利用する",
                  "isCorrect": true,
                  "explanation": "Accurately reflects the exception stated."
                },
                {
                  "optionIndex": 3,
                  "optionText": "金曜日まで待つ",
                  "isCorrect": false,
                  "explanation": "Unnecessary delay since the post box is 24/7."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "n4-s3",
        "title": "Section 3: Open-Ended Writing (AI Diagnostic)",
        "japaneseTitle": "記述・実践応用（AI個別添削）",
        "description": "Construct practical communicative messages in Japanese.",
        "maxPoints": 40,
        "passingScore": 13,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n4-q5",
            "type": "open-ended",
            "track": "jlpt",
            "level": "N4",
            "mondaiLabel": "問題 5 (実践文作成)",
            "category": "production-writing",
            "prompt": "【記述問題】\n病気で会社や学校を休むとき、先生または上司に送るメールの文を、次の条件で２〜３文で書いてください。\n条件：\n1. 体調が悪い理由（熱があるなど）\n2. 今日休むことの連絡\n3. 丁寧な言葉遣い（〜ます、〜いたします等）",
            "modelAnswer": "おはようございます。今朝から熱があり体調が優れないため、本日お休みをいただきたく存じます。ご迷惑をおかけして大変申し訳ございません。",
            "explanation": "Notice the professional tone: お休みをいただきたい / 休ませていただきます.",
            "points": 40,
            "rubricFocus": "Appropriate workplace/academic politeness, clear reason, and apologetic formula."
          }
        ]
      }
    ]
  },
  {
    "id": "exam-n3-01",
    "track": "jlpt",
    "level": "N3",
    "equivalentLevelLabel": "Equivalent to NAT-TEST 3Q (Intermediate Bridge)",
    "title": "JLPT N3 Bridge to Fluency Mock Exam",
    "subtitle": "Intermediate Mastery: Complex Clauses, Nuance, and Reasoning",
    "yearReference": "Standard N3 Past Question Cohort",
    "durationMinutes": 35,
    "totalPoints": 110,
    "passingScore": 58,
    "sectionalCutoffRule": "Must achieve ≥ 31.6% in each individual section, plus ≥ 58/110 total points.",
    "sections": [
      {
        "id": "n3-s1",
        "title": "Section 1: Vocabulary & Kanji Reading",
        "japaneseTitle": "言語知識（文字・語彙）",
        "description": "Nuance distinctions and intermediate compound kanji.",
        "maxPoints": 25,
        "passingScore": 8,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n3-q1",
            "type": "mcq",
            "track": "jlpt",
            "level": "N3",
            "mondaiLabel": "問題 1 (漢字読み)",
            "category": "kanji-reading",
            "prompt": "下線の言葉はどう読みますか。\n会議での【発言】には責任を持たなければならない。",
            "options": [
              "ほつげん",
              "はつげん",
              "はつけん",
              "はっけん"
            ],
            "correctIndex": 1,
            "explanation": "発言 is read as はつげん (statement, remark).",
            "points": 10,
            "researchData": {
              "grammarPoint": "発言 (はつげん) - Kanji Compound Reading",
              "grammarFormula": "発 (はつ) + 言 (げん) = Statement/Remark",
              "englishExplanation": "Essential N3 vocabulary. Note that 発 maintains はつ without sokuon before げ.",
              "translation": "One must take responsibility for their remarks in meetings.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "ほつげん",
                  "isCorrect": false,
                  "explanation": "Archaic/Buddhist reading."
                },
                {
                  "optionIndex": 1,
                  "optionText": "はつげん",
                  "isCorrect": true,
                  "explanation": "Standard reading."
                },
                {
                  "optionIndex": 2,
                  "optionText": "はつけん",
                  "isCorrect": false,
                  "explanation": "Phonetic error (missing dakuten on げん)."
                },
                {
                  "optionIndex": 3,
                  "optionText": "はっけん",
                  "isCorrect": false,
                  "explanation": "Reading for 発見 (discovery)."
                }
              ]
            }
          },
          {
            "id": "n3-q2",
            "type": "mcq",
            "track": "jlpt",
            "level": "N3",
            "mondaiLabel": "問題 2 (文脈規定)",
            "category": "vocabulary-context",
            "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\n彼は責任感が強く、どんな仕事でも（　）やり遂げる。",
            "options": [
              "最後まで",
              "最初に",
              "途中で",
              "たまに"
            ],
            "correctIndex": 0,
            "points": 15,
            "explanation": "最後までやり遂げる means \"to accomplish/carry through until the very end\".",
            "researchData": {
              "grammarPoint": "複合動詞「やり遂げる」の共起語",
              "grammarFormula": "最後まで + やり遂げる (accomplish completely to the end)",
              "englishExplanation": "The auxiliary verb 〜遂げる (とげる) expresses carrying through an action to completion.",
              "translation": "He has a strong sense of responsibility and accomplishes any job to the very end.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "最後まで",
                  "isCorrect": true,
                  "explanation": "Natural idiomatic pair with やり遂げる."
                },
                {
                  "optionIndex": 1,
                  "optionText": "最初に",
                  "isCorrect": false,
                  "explanation": "Semantically contradictory with \"carry through\"."
                },
                {
                  "optionIndex": 2,
                  "optionText": "途中で",
                  "isCorrect": false,
                  "explanation": "Means \"midway\", opposite of 遂げる."
                },
                {
                  "optionIndex": 3,
                  "optionText": "たまに",
                  "isCorrect": false,
                  "explanation": "Means \"occasionally\"."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "n3-s2",
        "title": "Section 2: Grammar & Reading Passage",
        "japaneseTitle": "言語知識（文法）・読解",
        "description": "Evaluate 〜わけがない, 〜に対して, and opinion essay comprehension.",
        "maxPoints": 45,
        "passingScore": 15,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n3-q3",
            "type": "mcq",
            "track": "jlpt",
            "level": "N3",
            "mondaiLabel": "問題 3 (文法形式)",
            "category": "grammar-structure",
            "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\nあの真面目な佐藤さんが、嘘をつく（　）。絶対に何か理由があるはずだ。",
            "options": [
              "にちがいない",
              "はずだ",
              "わけではない",
              "わけがない"
            ],
            "correctIndex": 3,
            "points": 20,
            "explanation": "〜わけがない expresses emphatic impossibility (\"There is no way / it is impossible that he would lie\").",
            "researchData": {
              "grammarPoint": "〜わけがない (Emphatic Impossibility)",
              "grammarFormula": "普通形 + わけがない (There is absolutely no reason/possibility)",
              "englishExplanation": "Expresses the speaker’s strong conviction that something is totally impossible based on logic or common sense.",
              "translation": "There is no way that serious Mr. Sato would tell a lie. There must definitely be some reason.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "にちがいない",
                  "isCorrect": false,
                  "explanation": "Affirmative certainty (\"He definitely lies\")."
                },
                {
                  "optionIndex": 1,
                  "optionText": "はずだ",
                  "isCorrect": false,
                  "explanation": "Affirmative expectation (\"He ought to lie\"), contradicts context."
                },
                {
                  "optionIndex": 2,
                  "optionText": "わけではない",
                  "isCorrect": false,
                  "explanation": "Partial negation (\"It doesn’t mean that...\"), weakens the emphatic sentence."
                },
                {
                  "optionIndex": 3,
                  "optionText": "わけがない",
                  "isCorrect": true,
                  "explanation": "Indicates total impossibility."
                }
              ]
            }
          },
          {
            "id": "n3-q4",
            "type": "mcq",
            "track": "jlpt",
            "level": "N3",
            "mondaiLabel": "問題 4 (評論読解)",
            "category": "reading-comprehension",
            "prompt": "文章を読んで質問に答えなさい。\n\n「近年、電子書籍の普及が進んでいるが、紙の本ならではの手触りや装丁の美しさを好む読者も依然として多い。どちらが優れているかという対立ではなく、状況や目的に応じて使い分ける賢さが求められているのではないだろうか。」\n\n質問：筆者の最も主張したいことはどれか。",
            "options": [
              "電子書籍のほうが優れている。",
              "紙の本のみを保存すべきである。",
              "目的に応じて電子書籍と紙の本を使い分けることが大切である。",
              "装丁の美しさが書籍の最も重要な要素である。"
            ],
            "correctIndex": 2,
            "points": 25,
            "explanation": "The author concludes with: 状況や目的に応じて使い分ける賢さが求められている (wisdom to choose between them depending on situation and purpose).",
            "researchData": {
              "grammarPoint": "筆者の主張の把握 (〜ではないだろうか)",
              "grammarFormula": "状況や目的に応じて + 使い分ける + 〜が求められている",
              "englishExplanation": "Identifies rhetorical question concluding the essay, signaling the author's main thesis.",
              "translation": "What is the author's primary thesis? -> It is important to selectively use e-books and paper books depending on the purpose.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "電子書籍のほうが優れている。",
                  "isCorrect": false,
                  "explanation": "The author rejects this dichotomy (どちらが優れているかという対立ではなく)."
                },
                {
                  "optionIndex": 1,
                  "optionText": "紙の本のみを保存すべきである。",
                  "isCorrect": false,
                  "explanation": "Extreme distortion."
                },
                {
                  "optionIndex": 2,
                  "optionText": "目的に応じて電子書籍と紙の本を使い分けることが大切である。",
                  "isCorrect": true,
                  "explanation": "Direct paraphrase of author’s thesis."
                },
                {
                  "optionIndex": 3,
                  "optionText": "装丁の美しさが書籍の最も重要な要素である。",
                  "isCorrect": false,
                  "explanation": "Mentioned only as an example of paper books' charm."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "n3-s3",
        "title": "Section 3: Open-Ended Japanese Argumentation",
        "japaneseTitle": "記述・実践応用（AI個別添削）",
        "description": "Articulate an opinion with logical connectors in Japanese.",
        "maxPoints": 40,
        "passingScore": 13,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n3-q5",
            "type": "open-ended",
            "track": "jlpt",
            "level": "N3",
            "mondaiLabel": "問題 5 (論理的文章作成)",
            "category": "production-writing",
            "prompt": "【記述問題】\n「オンライン授業と対面授業のどちらが良いと思うか」について、あなたの考えと理由を、N3文法（〜について、〜によって、〜に対して、〜わけではない のいずれか）を1つ以上使用して、3〜4文で書いてください。",
            "modelAnswer": "私は対面授業のほうが効果的だと考えます。なぜなら、クラスメートと直接話し合うことによって、より深い理解が得られるからです。もちろんオンライン授業にも便利さはありますが、対面でのコミュニケーションに代わるわけではありません。",
            "explanation": "Uses 〜によって (by means of) and 〜わけではない (it does not mean that...).",
            "points": 40,
            "rubricFocus": "Logical cohesion, use of target N3 grammar pattern, and well-supported opinion."
          }
        ]
      }
    ]
  },
  {
    "id": "exam-n2-01",
    "track": "jlpt",
    "level": "N2",
    "equivalentLevelLabel": "Equivalent to NAT-TEST 2Q (Pre-Advanced Business)",
    "title": "JLPT N2 Professional & Academic Mock Exam",
    "subtitle": "Pre-Advanced: Keigo, Business Phrasing & Editorial Reading",
    "yearReference": "Authentic N2 Official Pattern Examination",
    "durationMinutes": 40,
    "totalPoints": 105,
    "passingScore": 53,
    "sectionalCutoffRule": "Must achieve ≥ 31.6% in each individual section, plus ≥ 53/105 total points.",
    "sections": [
      {
        "id": "n2-s1",
        "title": "Section 1: Advanced Vocabulary & Kanji",
        "japaneseTitle": "言語知識（文字・語彙）",
        "description": "Business terms, abstract adjectives, and compound words.",
        "maxPoints": 35,
        "passingScore": 12,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n2-q1",
            "type": "mcq",
            "track": "jlpt",
            "level": "N2",
            "mondaiLabel": "問題 1 (漢字読み)",
            "category": "kanji-reading",
            "prompt": "下線の言葉はどう読みますか。\n景気の回復にはまだ【慎重】な見方が多い。",
            "options": [
              "しんじゅう",
              "しんちょう",
              "ちんちょう",
              "じんちょう"
            ],
            "correctIndex": 1,
            "explanation": "慎重 is read as しんちょう (cautious, prudent).",
            "points": 15,
            "researchData": {
              "grammarPoint": "慎重 (しんちょう) - Formal Sino-Japanese Reading",
              "grammarFormula": "慎 (しん / careful) + 重 (ちょう / heavy/serious)",
              "englishExplanation": "High-frequency N2/2Q vocabulary in journalistic and economic contexts.",
              "translation": "There are still many cautious views regarding economic recovery.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "しんじゅう",
                  "isCorrect": false,
                  "explanation": "Misreading of 重 as じゅう in this compound."
                },
                {
                  "optionIndex": 1,
                  "optionText": "しんちょう",
                  "isCorrect": true,
                  "explanation": "Standard correct on'yomi reading."
                },
                {
                  "optionIndex": 2,
                  "optionText": "ちんちょう",
                  "isCorrect": false,
                  "explanation": "Confusing 慎 with 沈."
                },
                {
                  "optionIndex": 3,
                  "optionText": "じんちょう",
                  "isCorrect": false,
                  "explanation": "Phonetic error."
                }
              ]
            }
          },
          {
            "id": "n2-q2",
            "type": "mcq",
            "track": "jlpt",
            "level": "N2",
            "mondaiLabel": "問題 2 (文法形式)",
            "category": "grammar-structure",
            "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\n新商品の発売（　）、全国各地で記念イベントが開催された。",
            "options": [
              "に際して",
              "のもとで",
              "にともなって",
              "をきっかけに"
            ],
            "correctIndex": 0,
            "points": 20,
            "explanation": "〜に際して (on the occasion of / prior to special event) is the standard formal conjunction.",
            "researchData": {
              "grammarPoint": "〜に際して / に際し (Formal Event Marker)",
              "grammarFormula": "名詞 + に際して (On the occasion of / at the time of)",
              "englishExplanation": "Used in formal announcements, speeches, and articles marking significant occasions or ceremonies.",
              "translation": "On the occasion of the new product launch, celebratory events were held across the country.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "に際して",
                  "isCorrect": true,
                  "explanation": "Correct formal event preposition."
                },
                {
                  "optionIndex": 1,
                  "optionText": "のもとで",
                  "isCorrect": false,
                  "explanation": "Means \"under the guidance/supervision of\"."
                },
                {
                  "optionIndex": 2,
                  "optionText": "にともなって",
                  "isCorrect": false,
                  "explanation": "Means \"as X changes, Y accompanies\", not used for event ceremonies."
                },
                {
                  "optionIndex": 3,
                  "optionText": "をきっかけに",
                  "isCorrect": false,
                  "explanation": "Means \"as a trigger for a personal transition\", less formal than に際して."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "n2-s2",
        "title": "Section 2: Reading & Critique",
        "japaneseTitle": "言語知識（文法）・読解",
        "description": "Analyze editorial tone and abstract reasoning.",
        "maxPoints": 30,
        "passingScore": 10,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n2-q3",
            "type": "mcq",
            "track": "jlpt",
            "level": "N2",
            "mondaiLabel": "問題 3 (論説読解)",
            "category": "reading-comprehension",
            "prompt": "文章を読んで質問に答えなさい。\n\n「真のプロフェッショナルとは、自らの知識をひけらかす者ではなく、他者が自発的に動ける環境を整えられる者を指す。リーダーシップとは権力の行使ではなく、他者の可能性を引き出す触媒としての役割にほかならない。」\n\n質問：筆者が考える「真のリーダーシップ」とは何か。",
            "options": [
              "自らの権力を行使して指示を徹底すること",
              "豊富な専門知識を周囲に示すこと",
              "すべての業務を自ら完璧に遂行すること",
              "他者の可能性を引き出す触媒となること"
            ],
            "correctIndex": 3,
            "points": 30,
            "explanation": "The text states: 他者の可能性を引き出す触媒としての役割にほかならない (nothing other than a catalyst that draws out the potential of others).",
            "researchData": {
              "grammarPoint": "〜にほかならない (Nothing other than)",
              "grammarFormula": "Noun + にほかならない (Emphatic assertion of essential nature)",
              "englishExplanation": "High-level literary conclusion grammar pattern indicating certainty of essence.",
              "translation": "What is true leadership according to the author? -> Acting as a catalyst to unlock the potential of others.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "自らの権力を行使して指示を徹底すること",
                  "isCorrect": false,
                  "explanation": "Directly rejected by 権力の行使ではなく."
                },
                {
                  "optionIndex": 1,
                  "optionText": "豊富な専門知識を周囲に示すこと",
                  "isCorrect": false,
                  "explanation": "Directly rejected by 自らの知識をひけらかす者ではなく."
                },
                {
                  "optionIndex": 2,
                  "optionText": "すべての業務を自ら完璧に遂行すること",
                  "isCorrect": false,
                  "explanation": "Unrelated distractor."
                },
                {
                  "optionIndex": 3,
                  "optionText": "他者の可能性を引き出す触媒となること",
                  "isCorrect": true,
                  "explanation": "Direct match with text assertion."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "n2-s3",
        "title": "Section 3: Open-Ended Business Proposal Writing",
        "japaneseTitle": "記述・実践応用（AI個別添削）",
        "description": "Demonstrate natural business phrasing (敬語・謙譲語).",
        "maxPoints": 40,
        "passingScore": 13,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n2-q4",
            "type": "open-ended",
            "track": "jlpt",
            "level": "N2",
            "mondaiLabel": "問題 4 (ビジネス文書作成)",
            "category": "production-writing",
            "prompt": "【記述問題】\n取引先の担当者に対して、プロジェクトの日程変更を丁重にお願いするビジネスメールの本文を作成してください。\n条件：\n1. 適切な謙譲語・尊敬語（〜ていただく、存じます等）を使用すること。\n2. 日程変更の理由と、新しい候補日を提示すること。\n3. 4〜5文程度のまとまった文章にすること。",
            "modelAnswer": "平素より格別のご高配を賜り、厚く御礼申し上げます。誠に勝手ながら、社内調整の都合により、来週火曜日の打ち合わせ日程を変更していただけないかと存じます。大変恐れ入りますが、木曜日または金曜日の午後はいかがでしょうか。ご多忙の折、ご迷惑をおかけして誠に申し訳ございませんが、ご検討のほど何卒よろしくお願い申し上げます。",
            "explanation": "Formal business keigo conventions: 平素より、ご高配、日程を変更していただけないか、恐れ入りますが.",
            "points": 40,
            "rubricFocus": "Formal business keigo precision, tactful framing, and courteous syntax."
          }
        ]
      }
    ]
  },
  {
    "id": "exam-n1-01",
    "track": "jlpt",
    "level": "N1",
    "equivalentLevelLabel": "Equivalent to NAT-TEST 1Q (Highest Professional Tier)",
    "title": "JLPT N1 Highest Mastery Comprehensive Exam",
    "subtitle": "Advanced Literary, Societal, and Academic Fluency",
    "yearReference": "Official N1 Benchmark Difficulty Standard",
    "durationMinutes": 45,
    "totalPoints": 120,
    "passingScore": 67,
    "sectionalCutoffRule": "Must achieve ≥ 31.6% in each individual section, plus ≥ 67/120 total points.",
    "sections": [
      {
        "id": "n1-s1",
        "title": "Section 1: Advanced Vocabulary & Literary Nuance",
        "japaneseTitle": "言語知識（文字・語彙・文法）",
        "description": "Sophisticated nuances, rare four-character idioms, and complex sentence structures.",
        "maxPoints": 35,
        "passingScore": 12,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n1-q1",
            "type": "mcq",
            "track": "jlpt",
            "level": "N1",
            "mondaiLabel": "問題 1 (高度文脈規定)",
            "category": "vocabulary-context",
            "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\n長年の研究が実を結び、ノーベル賞を受賞したことは、研究者として（　）名誉なことだ。",
            "options": [
              "いうまでもなく",
              "この上なく",
              "おのずから",
              "ともあれ"
            ],
            "correctIndex": 1,
            "explanation": "この上なく (nothing could be more / supremely) modifies adjectives of honor and emotion.",
            "points": 15,
            "researchData": {
              "grammarPoint": "この上なく (Highest Degree / Supremely)",
              "grammarFormula": "この上なく + 感情・名誉形容詞 (名誉だ, 嬉しい, 誇らしい)",
              "englishExplanation": "Literary adverb indicating the absolute pinnacle of an attribute.",
              "translation": "Winning the Nobel Prize as a culmination of years of research is supremely honorable as a scholar.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "いうまでもなく",
                  "isCorrect": false,
                  "explanation": "Means \"needless to say\", does not modify the adjective in this manner."
                },
                {
                  "optionIndex": 1,
                  "optionText": "この上なく",
                  "isCorrect": true,
                  "explanation": "Expresses absolute highest degree."
                },
                {
                  "optionIndex": 2,
                  "optionText": "おのずから",
                  "isCorrect": false,
                  "explanation": "Means \"naturally / spontaneously\"."
                },
                {
                  "optionIndex": 3,
                  "optionText": "ともあれ",
                  "isCorrect": false,
                  "explanation": "Means \"at any rate / in any case\"."
                }
              ]
            }
          },
          {
            "id": "n1-q2",
            "type": "mcq",
            "track": "jlpt",
            "level": "N1",
            "mondaiLabel": "問題 2 (文法構造)",
            "category": "grammar-structure",
            "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\n彼ほどの卓越した技術を持つ医師は、国内には（　）。",
            "options": [
              "他にはいないだろう",
              "いるにすぎない",
              "いないわけではない",
              "いる極みだ"
            ],
            "correctIndex": 0,
            "explanation": "彼ほどの〜は他にはいない (\"There is likely no one else who possesses such skill as he\").",
            "points": 20,
            "researchData": {
              "grammarPoint": "〜ほどの〜は他にはいない (Incomparable Comparison)",
              "grammarFormula": "Noun + ほどの + Noun + は他には [否定動詞]",
              "englishExplanation": "Emphasizes that the subject stands alone at the apex of ability.",
              "translation": "A physician possessing such exceptional skill as he is likely to be found nowhere else in the country.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "他にはいないだろう",
                  "isCorrect": true,
                  "explanation": "Accurately establishes unique superlative status."
                },
                {
                  "optionIndex": 1,
                  "optionText": "いるにすぎない",
                  "isCorrect": false,
                  "explanation": "Means \"merely exists\", belittling the skill."
                },
                {
                  "optionIndex": 2,
                  "optionText": "いないわけではない",
                  "isCorrect": false,
                  "explanation": "Double negative meaning \"it's not like there aren't any\"."
                },
                {
                  "optionIndex": 3,
                  "optionText": "いる極みだ",
                  "isCorrect": false,
                  "explanation": "〜の極み attaches to nouns/adjectives of emotion, not full verbs."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "n1-s2",
        "title": "Section 2: Academic & Philosophy Reading",
        "japaneseTitle": "読解（論説文・評論）",
        "description": "Complex socio-cultural discourse and nuanced philosophical thesis.",
        "maxPoints": 35,
        "passingScore": 12,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n1-q3",
            "type": "mcq",
            "track": "jlpt",
            "level": "N1",
            "mondaiLabel": "問題 3 (学術評論読解)",
            "category": "reading-comprehension",
            "prompt": "文章を読んで問いに答えなさい。\n\n「言語とは単なる意思伝達の道具ではない。世界を分節し、ある特定の視座から現実を構築する認識論的枠組みそのものである。それゆえ、母語とは異なる体系を持つ外国語を修得する行為は、自己の認識そのものを脱構築し、新たな地平から世界を眼差す契機となり得る。」\n\n質問：筆者が述べる「外国語を修得する意義」として最も適切なものはどれか。",
            "options": [
              "母語の優位性を客観的に再確認すること",
              "論理的な語彙力を増強し、学術論文を効率的に執筆すること",
              "より多くの人々と迅速に意思伝達を行えるようになること",
              "自己の固定的な認識を解きほぐし、新たな視座から世界を捉え直す契機となること"
            ],
            "correctIndex": 3,
            "points": 35,
            "explanation": "The conclusion states: 自己の認識そのものを脱構築し、新たな地平から世界を眼差す契機となり得る (deconstructing one’s own cognition and gazing upon the world from a new horizon).",
            "researchData": {
              "grammarPoint": "哲学・論説文の結論把握 (〜契機となり得る)",
              "grammarFormula": "脱構築し (Deconstruct) + 新たな地平から (From a new horizon) + 契機となり得る",
              "englishExplanation": "N1 reading tests philosophical synthesis and abstract metaphorical comprehension.",
              "translation": "What is the significance of mastering a foreign language? -> A trigger to unravel one’s rigid cognitive perceptions and re-evaluate the world from a new perspective.",
              "distractorAnalysis": [
                {
                  "optionIndex": 0,
                  "optionText": "母語の優位性を客観的に再確認すること",
                  "isCorrect": false,
                  "explanation": "No superiority claimed."
                },
                {
                  "optionIndex": 1,
                  "optionText": "論理的な語彙力を増強し、学術論文を効率的に執筆すること",
                  "isCorrect": false,
                  "explanation": "Utilitarian distractor."
                },
                {
                  "optionIndex": 2,
                  "optionText": "より多くの人々と迅速に意思伝達を行えるようになること",
                  "isCorrect": false,
                  "explanation": "Directly rejected by 単なる意思伝達の道具ではない."
                },
                {
                  "optionIndex": 3,
                  "optionText": "自己の固定的な認識を解きほぐし、新たな視座から世界を捉え直す契機となること",
                  "isCorrect": true,
                  "explanation": "Direct philosophical paraphrase of the text conclusion."
                }
              ]
            }
          }
        ]
      },
      {
        "id": "n1-s3",
        "title": "Section 3: Open-Ended Essay & Synthesis",
        "japaneseTitle": "記述・論述応用（AI個別添削）",
        "description": "Demonstrate essay synthesis with refined Japanese prose.",
        "maxPoints": 50,
        "passingScore": 16,
        "minPassPercentage": 31.6,
        "questions": [
          {
            "id": "n1-q4",
            "type": "open-ended",
            "track": "jlpt",
            "level": "N1",
            "mondaiLabel": "問題 4 (学術論述作成)",
            "category": "production-writing",
            "prompt": "【論述問題】\n「AI技術の進展が人間の知的労働に及ぼす影響」について、客観的な分析とあなたの見解を、N1文法（〜を余儀なくされる、〜にとどまらず、〜といっても過言ではない のいずれか）を必ず用いて、4〜5文の端正な日本語で論述してください。",
            "modelAnswer": "人工知能の急速な進展は、単なるルーティンワークの自動化にとどまらず、創造性や意思決定を伴う高度な知的労働のあり方をも根底から変容させつつある。これにより、従来の職能規範の抜本的な再考を余儀なくされる局面も生じるであろう。しかしながら、技術を倫理的に律し、共生的な価値を創出するのは依然として人間の責務であり、AIとの協働こそが新たな知性を拓くといっても過言ではない。",
            "explanation": "Advanced literary markers: 〜にとどまらず、〜を余儀なくされる、〜といっても過言ではない.",
            "points": 50,
            "rubricFocus": "Intellectual depth, syntactic sophistication, and flawless grammatical register."
          }
        ]
      }
    ]
  }
];
