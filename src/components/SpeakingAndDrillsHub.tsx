import React, { useState, useEffect, useRef } from 'react';
import { JLPTLevel, SRSCard } from '../types';
import {
  playJapaneseAudio,
  stopJapaneseAudio,
  playPitchContour,
  SpeakerRole,
} from '../utils/audioSpeech';
import {
  Mic,
  Square,
  Volume2,
  Sparkles,
  Zap,
  Layers,
  Sliders,
  Headphones,
  Play,
  Pause,
  SkipForward,
  SkipBack,
  CheckCircle2,
  XCircle,
  Activity,
  Languages,
  Send,
} from 'lucide-react';

interface SpeakingAndDrillsHubProps {
  cards: SRSCard[];
  level: JLPTLevel;
}

type HubSubTab = 'studio' | 'conjugation' | 'micro-drills' | 'keigo-xray' | 'commute';

interface RoleplayScenario {
  id: string;
  title: string;
  badge: string;
  speaker: SpeakerRole;
  pitchHint: string;
  partnerLineJp: string;
  partnerLineEn: string;
  targetPhrases: string[];
  sampleReplyJp: string;
}

const ROLEPLAY_SCENARIOS: RoleplayScenario[] = [
  {
    id: 'it-standup',
    title: 'IT Daily Standup (朝会)',
    badge: 'Tech Workplace',
    speaker: 'male',
    pitchHint: '[0] Heiban',
    partnerLineJp: 'おはようございます。昨日のタスクの進捗と今日の予定を教えてください。',
    partnerLineEn: 'Good morning. Please share your progress on yesterday’s task and today’s plan.',
    targetPhrases: [
      '昨日はAPIのテストを完了しました。今日はフロントエンドの修正を行います。',
    ],
    sampleReplyJp:
      'おはようございます。昨日はログイン機能のバグを修正しました。今日は単体テストを実施する予定です。',
  },
  {
    id: 'tech-hr',
    title: 'Japanese Tech HR Interview',
    badge: 'Career Interview',
    speaker: 'female',
    pitchHint: '[1] Atamadaka',
    partnerLineJp: '日本のIT企業で働きたい理由と、あなたの技術的な強みを教えてください。',
    partnerLineEn: 'Please tell us why you want to work at a Japanese IT company and your technical strengths.',
    targetPhrases: [
      '私の強みはReactとTypeScriptを用いたフロントエンド開発です。',
    ],
    sampleReplyJp:
      '日本の高い品質基準とチーム開発の文化に魅力を感じております。私の強みはフルスタック開発の経験です。',
  },
  {
    id: 'tokyo-restaurant',
    title: 'Tokyo Restaurant Ordering',
    badge: 'Daily Life',
    speaker: 'female',
    pitchHint: '[2] Nakadaka',
    partnerLineJp: 'いらっしゃいませ。何名様でしょうか。ご注文はお決まりですか。',
    partnerLineEn: 'Welcome! How many people? Have you decided on your order?',
    targetPhrases: [
      '二人です。おすすめの日替わり定食を二つお願いします。',
    ],
    sampleReplyJp: '一人です。禁煙席をお願いします。あと、お水をいただけますか。',
  },
  {
    id: 'ho-ren-so',
    title: 'Client Escalation (Ho-Ren-So / 報連相)',
    badge: 'Business Keigo',
    speaker: 'male2',
    pitchHint: '[0] Heiban',
    partnerLineJp: '本番環境で遅延が発生している件について、現在の状況を報告してください。',
    partnerLineEn: 'Please report the current status regarding the latency in production.',
    targetPhrases: [
      'ご心配をおかけして申し訳ございません。現在原因を調査しております。',
    ],
    sampleReplyJp:
      'ご迷惑をおかけし誠に申し訳ございません。現在データベースの負荷を確認しており、15分以内に再度ご報告いたします。',
  },
];

interface ConjugationItem {
  dict: string;
  reading: string;
  meaning: string;
  targetType: 'Te-form' | 'Nai-form' | 'Potential' | 'Passive' | 'Keigo';
  answer: string;
  options: string[];
}

const CONJUGATION_BANK: ConjugationItem[] = [
  { dict: '書く', reading: 'かく', meaning: 'to write', targetType: 'Te-form', answer: '書いて', options: ['書いて', '書って', '書んで', '書きて'] },
  { dict: '飲む', reading: 'のむ', meaning: 'to drink', targetType: 'Te-form', answer: '飲んで', options: ['飲いて', '飲んで', '飲って', '飲みて'] },
  { dict: '行く', reading: 'いく', meaning: 'to go', targetType: 'Te-form', answer: '行って', options: ['行いて', '行って', '行んで', '行きて'] },
  { dict: '食べる', reading: 'たべる', meaning: 'to eat', targetType: 'Nai-form', answer: '食べない', options: ['食べない', '食べらない', '食べわない', '食べあない'] },
  { dict: '待つ', reading: 'まつ', meaning: 'to wait', targetType: 'Nai-form', answer: '待たない', options: ['待ない', '待たない', '待てない', '待わない'] },
  { dict: '話す', reading: 'はなす', meaning: 'to speak', targetType: 'Potential', answer: '話せる', options: ['話せる', '話される', '話られる', '話える'] },
  { dict: '見る', reading: 'みる', meaning: 'to see', targetType: 'Potential', answer: '見られる', options: ['見れる', '見られる', '見せる', '見させる'] },
  { dict: '褒める', reading: 'ほめる', meaning: 'to praise', targetType: 'Passive', answer: '褒められる', options: ['褒められる', '褒めさせる', '褒めるれる', '褒めれる'] },
  { dict: '言う', reading: 'いう', meaning: 'to say', targetType: 'Keigo', answer: 'おっしゃる', options: ['おっしゃる', '召し上がる', 'いらっしゃる', 'ご覧になる'] },
  { dict: 'する', reading: 'する', meaning: 'to do', targetType: 'Keigo', answer: 'いたす', options: ['いたす', 'まいる', 'おる', 'いただく'] },
];

const KANJI_LOOKALIKES = [
  {
    pair: '待 vs. 持',
    a: { kanji: '待', reading: 'ま(つ)', meaning: 'Wait', radical: '彳 (step / go)' },
    b: { kanji: '持', reading: 'も(つ)', meaning: 'Hold / Have', radical: '扌 (hand)' },
    tip: 'Use your FEET (彳) to stand and WAIT (待); use your HAND (扌) to HOLD (持).',
    question: 'Which kanji means "to hold" in 荷物を持つ (carry luggage)?',
    options: ['待', '持'],
    correct: 1,
  },
  {
    pair: '未 vs. 末',
    a: { kanji: '未', reading: 'み / ま(だ)', meaning: 'Not yet / Future', radical: 'Top bar SHORTER' },
    b: { kanji: '末', reading: 'まつ / すえ', meaning: 'End / Tip', radical: 'Top bar LONGER' },
    tip: '未 (future/not yet) has a short top stroke—still growing! 末 (end) has a wide, finished top stroke.',
    question: 'Which kanji is used for 週末 (weekend)?',
    options: ['未', '末'],
    correct: 1,
  },
  {
    pair: '右 vs. 石',
    a: { kanji: '右', reading: 'みぎ', meaning: 'Right', radical: 'ノ starts ABOVE the horizontal bar' },
    b: { kanji: '石', reading: 'いし', meaning: 'Stone / Rock', radical: 'ノ starts BELOW the top bar' },
    tip: 'In 右 (right), the diagonal stroke pokes out above the horizontal line.',
    question: 'Which kanji means "right side" (右側)?',
    options: ['右', '石'],
    correct: 0,
  },
  {
    pair: '鳥 vs. 烏',
    a: { kanji: '鳥', reading: 'とり', meaning: 'Bird', radical: 'Has an eye dot (丶)' },
    b: { kanji: '烏', reading: 'からす', meaning: 'Crow', radical: 'Missing the eye dot' },
    tip: 'Crows (烏) are so black you cannot see their eye; birds (鳥) have the eye stroke!',
    question: 'Which kanji means general "bird" (小鳥)?',
    options: ['鳥', '烏'],
    correct: 0,
  },
  {
    pair: '微 vs. 徴',
    a: { kanji: '微', reading: 'び / かす(か)', meaning: 'Slight / Delicate', radical: 'Contains 山 + 几 + 攵' },
    b: { kanji: '徴', reading: 'ちょう', meaning: 'Sign / Symptom / Collect', radical: 'Contains 山 + 王 + 攵' },
    tip: '特徴 (tokuchou - characteristic) uses 徴 with 王 (king); 微妙 (bimyou - subtle) uses 微.',
    question: 'Which kanji completes 特徴 (characteristic)?',
    options: ['微', '徴'],
    correct: 1,
  },
];

const COUNTER_DRILLS = [
  { prompt: '3 long cylindrical objects (3本)', answer: 'さんぼん', options: ['さんほん', 'さんぼん', 'さんぽん'], note: '3 + 本 triggers dakuten: さんぼん!' },
  { prompt: '1 small animal (1匹)', answer: 'いっぴき', options: ['いちひき', 'いっぴき', 'いっびき'], note: '1 + 匹 triggers sokuon + handakuten: いっぴき!' },
  { prompt: '2 people (2人)', answer: 'ふたり', options: ['ににん', 'ふたり', 'にり'], note: '1 person = ひとり, 2 people = ふたり (native Japanese reading).' },
  { prompt: '6 cups of coffee (6杯)', answer: 'ろっぱい', options: ['ろくはい', 'ろっぱい', 'ろくばい'], note: '6 + 杯 triggers sokuon + handakuten: ろっぱい!' },
];

const GRAMMAR_XY_TOPICS = [
  {
    title: 'は vs. が (Topic vs. Subject)',
    summary: 'は marks the known topic ("As for X..."); が spotlights new or specific information ("X is the one that...").',
    example: '私はエンジニアです (As for me, I am an engineer) vs. 誰が担当ですか (Who is in charge?)',
    sovBridge: {
      Kannada: 'ನಾನು ಎಂಜಿನಿಯರ್ (Topic focus) vs. ಯಾರು ಮಾಡಿದರು? (Subject focus)',
      Tamil: 'நான் பொறியாளர் (Topic) vs. யார் செய்தார்கள்? (Subject spotlight)',
      Telugu: 'నేను ఇంజనీర్‌ను vs. ఎవరు చేశారు?',
      Hindi: 'मैं इंजीनियर हूँ (तो/के बारे में = は) vs. किसने किया? (ने/कौन = が)',
    },
  },
  {
    title: '〜ために vs. 〜ように (In order to)',
    summary: '〜ために takes volitional verbs/nouns (personal goal); 〜ように takes potential/non-volitional verbs (state/ability).',
    example: '日本へ行くために貯金する (Save to go) vs. 日本語が話せるように練習する (Practice so I can speak).',
    sovBridge: {
      Kannada: 'ಹೋಗುವುದಕ್ಕಾಗಿ (ために - deliberate goal) vs. ಮಾತನಾಡಲು ಸಾಧ್ಯವಾಗುವಂತೆ (ように - ability state)',
      Tamil: 'போவதற்காக (ために) vs. பேச முடியும்படி (ように)',
      Telugu: 'వెళ్ళడానికి (ために) vs. మాట్లాడగలిగేలా (ように)',
      Hindi: 'जाने के लिए (ために) vs. बोल सकूँ इसलिए / ताकि बोल सकूँ (ように)',
    },
  },
  {
    title: 'あげる vs. くれる vs. もらう (Giving & Receiving)',
    summary: 'あげる = I/someone gives outward; くれる = someone gives TO ME/my in-group; もらう = I/someone receives from.',
    example: '先生が私に本をくださった (The teacher gave me a book) vs. 私は先生に本をいただいた.',
    sovBridge: {
      Kannada: 'ಕೊಟ್ಟೆ (あげる) / ನನಗೆ ಕೊಟ್ಟರು (くれる) / ಪಡೆದುಕೊಂಡೆ (もらう)',
      Tamil: 'கொடுத்தேன் (あげる) / எனக்குக் கொடுத்தார்கள் (くれる) / பெற்றுக்கொண்டேன் (もらう)',
      Telugu: 'ఇచ్చాను (あげる) / నాకు ఇచ్చారు (くれる) / తీసుకున్నాను (もらう)',
      Hindi: 'दिया (あげる) / मुझे दिया (くれる - directional inward) / मिला or प्राप्त किया (もらう)',
    },
  },
];

const KEIGO_LEVELS = [
  {
    step: 0,
    label: 'Casual (普通体)',
    badge: 'Friends / Peers',
    examples: [
      { meaning: 'To do', jp: '明日、資料を作るよ。' },
      { meaning: 'To go / come', jp: 'これからオフィスに行く。' },
      { meaning: 'To check / see', jp: 'このコードを見て。' },
    ],
  },
  {
    step: 1,
    label: 'Polite (丁寧語 / です・ます)',
    badge: 'Daily Standup',
    examples: [
      { meaning: 'To do', jp: '明日、資料を作ります。' },
      { meaning: 'To go / come', jp: 'これからオフィスに行きます。' },
      { meaning: 'To check / see', jp: 'このコードを見てください。' },
    ],
  },
  {
    step: 2,
    label: 'Humble (謙譲語 / Kenjougo)',
    badge: 'Your Action to Client',
    examples: [
      { meaning: 'To do', jp: '明日、資料を作成いたします。' },
      { meaning: 'To go / come', jp: 'これから貴社へ参ります。' },
      { meaning: 'To check / see', jp: '資料を拝見いたします。' },
    ],
  },
  {
    step: 3,
    label: 'Respectful (尊敬語 / Sonkeigo)',
    badge: 'Client / Executive Action',
    examples: [
      { meaning: 'To do', jp: '部長が資料を作成なさいます。' },
      { meaning: 'To go / come', jp: 'お客様がいらっしゃいます。' },
      { meaning: 'To check / see', jp: 'こちらの資料をご覧になりますか。' },
    ],
  },
];

interface SpeakingFeedbackResult {
  score?: number;
  naturalness: string;
  grammarFeedback: string;
  particleNotes: string;
  keigoCheck: string;
  improvedNativeResponse: string;
  source?: string;
  unavailable?: boolean;
}

interface DeconstructResult {
  sentence: string;
  englishTranslation: string;
  grammarSummary: string;
  tokens: Array<{
    word: string;
    reading: string;
    romaji: string;
    partOfSpeech: string;
    particleRole: string;
    conjugationNote: string;
  }>;
  source?: string;
}

export const SpeakingAndDrillsHub: React.FC<SpeakingAndDrillsHubProps> = ({ cards, level }) => {
  const [subTab, setSubTab] = useState<HubSubTab>('studio');

  // 1. Studio state
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(ROLEPLAY_SCENARIOS[0].id);
  const activeScenario =
    ROLEPLAY_SCENARIOS.find((s) => s.id === selectedScenarioId) || ROLEPLAY_SCENARIOS[0];
  const [studentResponse, setStudentResponse] = useState<string>('');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [isAnalyzingSpeaking, setIsAnalyzingSpeaking] = useState<boolean>(false);
  const [speakingFeedback, setSpeakingFeedback] = useState<SpeakingFeedbackResult | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // 2. 60-Second Conjugation Arena state
  const [arenaActive, setArenaActive] = useState<boolean>(false);
  const [arenaSeconds, setArenaSeconds] = useState<number>(60);
  const [arenaScore, setArenaScore] = useState<number>(0);
  const [arenaStreak, setArenaStreak] = useState<number>(0);
  const [arenaIndex, setArenaIndex] = useState<number>(0);
  const [arenaFeedback, setArenaFeedback] = useState<string | null>(null);

  // 3. Micro-Drills state
  const [kanjiIdx, setKanjiIdx] = useState<number>(0);
  const [kanjiAnswer, setKanjiAnswer] = useState<number | null>(null);
  const [counterIdx, setCounterIdx] = useState<number>(0);
  const [counterAnswer, setCounterAnswer] = useState<string | null>(null);
  const [sovLang, setSovLang] = useState<'Off' | 'Kannada' | 'Tamil' | 'Telugu' | 'Hindi'>('Kannada');

  // 4. Keigo & X-Ray state
  const [keigoStep, setKeigoStep] = useState<number>(1);
  const [xrayInput, setXrayInput] = useState<string>('明日の会議で新しいプロジェクトについて説明します。');
  const [xrayResult, setXrayResult] = useState<DeconstructResult | null>(null);
  const [isDeconstructing, setIsDeconstructing] = useState<boolean>(false);

  // 5. Commute Mode state
  const [commutePlaying, setCommutePlaying] = useState<boolean>(false);
  const [commuteIndex, setCommuteIndex] = useState<number>(0);
  const commuteActiveRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      commuteActiveRef.current = false;
      stopJapaneseAudio();
      if (recordedAudioUrl) {
        URL.revokeObjectURL(recordedAudioUrl);
      }
    };
  }, [recordedAudioUrl]);

  // Conjugation timer
  useEffect(() => {
    if (!arenaActive) return;
    if (arenaSeconds <= 0) {
      setArenaActive(false);
      return;
    }
    const timer = setInterval(() => {
      setArenaSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [arenaActive, arenaSeconds]);

  // Commute loop
  useEffect(() => {
    commuteActiveRef.current = commutePlaying;
    if (!commutePlaying || cards.length === 0) {
      stopJapaneseAudio();
      return;
    }

    let cancelled = false;
    const runLoop = async () => {
      let idx = commuteIndex;
      while (!cancelled && commuteActiveRef.current) {
        const card = cards[idx % cards.length];
        setCommuteIndex(idx % cards.length);
        await playJapaneseAudio(card.term, 0.88, 'female');
        if (cancelled || !commuteActiveRef.current) break;
        await new Promise((r) => setTimeout(r, 900));
        if (cancelled || !commuteActiveRef.current) break;
        await playJapaneseAudio(card.exampleJp, 0.9, 'male');
        if (cancelled || !commuteActiveRef.current) break;
        await new Promise((r) => setTimeout(r, 1200));
        idx++;
      }
    };

    void runLoop();
    return () => {
      cancelled = true;
      stopJapaneseAudio();
    };
  }, [commutePlaying, cards]);

  const handleStartRecording = async () => {
    setRecordingError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setRecordingError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedAudioUrl(url);
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setRecordingError('Microphone permission denied or unavailable.');
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleAnalyzeSpeaking = async () => {
    const textToEval = studentResponse.trim() || activeScenario.sampleReplyJp;
    setIsAnalyzingSpeaking(true);
    setSpeakingFeedback(null);
    try {
      const res = await fetch('/api/ai/speaking-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioTitle: activeScenario.title,
          promptJp: activeScenario.partnerLineJp,
          targetPhrases: activeScenario.targetPhrases,
          studentResponse: textToEval,
          level,
        }),
      });
      const data = (await res.json()) as SpeakingFeedbackResult & { error?: string };
      if (!res.ok) {
        setSpeakingFeedback({
          unavailable: true,
          naturalness: data?.error || 'AI feedback unavailable. Please try again later.',
          grammarFeedback: 'AI grammar evaluation is currently unavailable.',
          particleNotes: 'Compare your particle usage against the native benchmark below.',
          keigoCheck: 'Verify polite endings (です/ます) match the scenario.',
          improvedNativeResponse: activeScenario.sampleReplyJp,
        });
        return;
      }
      setSpeakingFeedback(data);
    } catch {
      setSpeakingFeedback({
        unavailable: true,
        naturalness: 'AI feedback unavailable (network or server error).',
        grammarFeedback: 'AI grammar evaluation is currently unavailable.',
        particleNotes: 'Compare your particle usage against the native benchmark below.',
        keigoCheck: 'Verify polite endings (です/ます) match the scenario.',
        improvedNativeResponse: activeScenario.sampleReplyJp,
      });
    } finally {
      setIsAnalyzingSpeaking(false);
    }
  };

  const handleConjugationAnswer = (opt: string) => {
    if (!arenaActive) return;
    const item = CONJUGATION_BANK[arenaIndex % CONJUGATION_BANK.length];
    if (opt === item.answer) {
      setArenaScore((s) => s + 10);
      setArenaStreak((st) => st + 1);
      setArenaFeedback(`Correct! ${item.dict} → ${item.answer}`);
      void playJapaneseAudio(item.answer, 1.0, 'narrator');
    } else {
      setArenaStreak(0);
      setArenaFeedback(`Answer: ${item.answer}`);
    }
    setArenaIndex((i) => (i + 1) % CONJUGATION_BANK.length);
  };

  const handleDeconstruct = async () => {
    if (!xrayInput.trim()) return;
    setIsDeconstructing(true);
    try {
      const res = await fetch('/api/ai/deconstruct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sentence: xrayInput }),
      });
      const data = (await res.json()) as DeconstructResult;
      setXrayResult(data);
    } catch {
      setXrayResult(null);
    } finally {
      setIsDeconstructing(false);
    }
  };

  const currentArenaItem = CONJUGATION_BANK[arenaIndex % CONJUGATION_BANK.length];
  const currentKanji = KANJI_LOOKALIKES[kanjiIdx];
  const currentCounter = COUNTER_DRILLS[counterIdx];
  const activeKeigo = KEIGO_LEVELS[keigoStep];
  const currentCommuteCard = cards[commuteIndex % Math.max(1, cards.length)];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full">
            <Sparkles className="w-3.5 h-3.5" />
            Interactive Fluency & Drills Studio
          </span>
          <h2 className="text-xl sm:text-2xl font-bold text-stone-900 mt-2">
            Speaking, Shadowing & Fluency Lab
          </h2>
          <p className="text-sm text-stone-600 mt-1">
            Practice native multi-speaker shadowing, 60-second conjugation sprints, Kanji lookalikes, Keigo registers, and commute audio loops.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'studio', label: 'AI Speaking Studio', icon: Mic },
            { id: 'conjugation', label: '60s Conjugation', icon: Zap },
            { id: 'micro-drills', label: 'Micro-Drills', icon: Layers },
            { id: 'keigo-xray', label: 'Keigo & X-Ray', icon: Sliders },
            { id: 'commute', label: 'Commute Mode', icon: Headphones },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setSubTab(tab.id as HubSubTab)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  subTab === tab.id
                    ? 'bg-indigo-950 text-white shadow-xs'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. AI Speaking & Shadowing Studio */}
      {subTab === 'studio' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2.5 h-fit">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 px-1">
              Roleplay Scenarios
            </h3>
            {ROLEPLAY_SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                onClick={() => {
                  setSelectedScenarioId(sc.id);
                  setSpeakingFeedback(null);
                  setStudentResponse('');
                }}
                className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                  selectedScenarioId === sc.id
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
                    : 'bg-stone-50/70 border-stone-200 hover:bg-stone-100 text-stone-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">{sc.title}</span>
                </div>
                <span className="inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-white border border-stone-200 text-stone-600">
                  {sc.badge}
                </span>
              </button>
            ))}
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-indigo-700 uppercase">{activeScenario.badge}</span>
                <h3 className="text-lg font-bold text-stone-900">{activeScenario.title}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    void playJapaneseAudio(activeScenario.partnerLineJp, 0.92, activeScenario.speaker)
                  }
                  className="px-3 py-1.5 rounded-lg bg-indigo-900 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-indigo-800 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Listen Native
                </button>
                <button
                  onClick={() => playPitchContour(activeScenario.pitchHint)}
                  className="px-3 py-1.5 rounded-lg bg-stone-100 text-stone-800 text-xs font-semibold flex items-center gap-1.5 hover:bg-stone-200 cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5 text-indigo-600" />
                  Pitch ({activeScenario.pitchHint})
                </button>
              </div>
            </div>

            <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-1.5">
              <p className="text-base font-bold text-stone-900">{activeScenario.partnerLineJp}</p>
              <p className="text-xs text-stone-600">{activeScenario.partnerLineEn}</p>
            </div>

            {/* Recorder & Comparison */}
            <div className="flex flex-wrap items-center gap-3">
              {!isRecording ? (
                <button
                  onClick={() => void handleStartRecording()}
                  className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center gap-2 hover:bg-rose-700 cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  Record Voice Shadowing
                </button>
              ) : (
                <button
                  onClick={handleStopRecording}
                  className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold flex items-center gap-2 animate-pulse cursor-pointer"
                >
                  <Square className="w-4 h-4" />
                  Stop Recording
                </button>
              )}

              {recordedAudioUrl && (
                <audio controls src={recordedAudioUrl} className="h-9 max-w-xs" />
              )}
              {recordingError && <span className="text-xs text-rose-600">{recordingError}</span>}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-stone-700">
                  Your Spoken / Typed Japanese Response
                </label>
                <button
                  onClick={() => setStudentResponse(activeScenario.sampleReplyJp)}
                  className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
                >
                  Insert Sample Reply
                </button>
              </div>
              <textarea
                value={studentResponse}
                onChange={(e) => setStudentResponse(e.target.value)}
                rows={3}
                placeholder="Type what you spoke in Japanese to receive AI grammar, particle & Keigo feedback..."
                className="w-full rounded-xl border border-stone-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                onClick={() => void handleAnalyzeSpeaking()}
                disabled={isAnalyzingSpeaking}
                className="px-4 py-2 rounded-xl bg-indigo-950 text-white text-xs font-bold flex items-center gap-2 hover:bg-indigo-900 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {isAnalyzingSpeaking ? 'Evaluating with Gemini...' : 'Evaluate Grammar & Keigo'}
              </button>
            </div>

            {speakingFeedback && (
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-emerald-900">
                    AI Fluency Diagnostic
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-xs font-bold">
                    {typeof speakingFeedback.score === 'number'
                      ? `Score: ${speakingFeedback.score}/100`
                      : 'AI score unavailable'}
                  </span>
                </div>
                <p className="text-sm text-stone-800">{speakingFeedback.naturalness}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="bg-white p-2.5 rounded-lg border border-emerald-100">
                    <span className="font-bold text-stone-700 block">Grammar:</span>
                    {speakingFeedback.grammarFeedback}
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-emerald-100">
                    <span className="font-bold text-stone-700 block">Particles:</span>
                    {speakingFeedback.particleNotes}
                  </div>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-emerald-100 text-xs">
                  <span className="font-bold text-stone-700 block">Keigo Register:</span>
                  {speakingFeedback.keigoCheck}
                </div>
                <div className="bg-indigo-50 p-3 rounded-lg border border-indigo-200 flex items-center justify-between gap-3">
                  <div className="text-xs">
                    <span className="font-bold text-indigo-950 block">Native Benchmark:</span>
                    <span className="text-sm font-semibold text-indigo-900">
                      {speakingFeedback.improvedNativeResponse}
                    </span>
                  </div>
                  <button
                    onClick={() =>
                      void playJapaneseAudio(speakingFeedback.improvedNativeResponse, 0.92, 'female')
                    }
                    className="p-2 rounded-lg bg-white border border-indigo-200 text-indigo-800 hover:bg-indigo-100 cursor-pointer shrink-0"
                    title="Play native benchmark"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. 60-Second Conjugation Speed Arena */}
      {subTab === 'conjugation' && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 max-w-2xl mx-auto space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-stone-900">60-Second Conjugation Speed Arena</h3>
              <p className="text-xs text-stone-500">
                Drill Te-form, Nai-form, Potential, Passive, and Keigo against the clock.
              </p>
            </div>
            <button
              onClick={() => {
                setArenaSeconds(60);
                setArenaScore(0);
                setArenaStreak(0);
                setArenaFeedback(null);
                setArenaActive(true);
              }}
              className="px-4 py-2 rounded-xl bg-indigo-950 text-white text-xs font-bold hover:bg-indigo-900 cursor-pointer"
            >
              {arenaActive ? 'Restart 60s Sprint' : 'Start 60s Sprint'}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-stone-50 p-3 rounded-xl border border-stone-200">
              <div className="text-[11px] uppercase font-bold text-stone-500">Time Left</div>
              <div className="text-2xl font-mono font-bold text-rose-600">{arenaSeconds}s</div>
            </div>
            <div className="bg-stone-50 p-3 rounded-xl border border-stone-200">
              <div className="text-[11px] uppercase font-bold text-stone-500">Score</div>
              <div className="text-2xl font-mono font-bold text-indigo-900">{arenaScore}</div>
            </div>
            <div className="bg-stone-50 p-3 rounded-xl border border-stone-200">
              <div className="text-[11px] uppercase font-bold text-stone-500">Streak</div>
              <div className="text-2xl font-mono font-bold text-emerald-700">{arenaStreak}🔥</div>
            </div>
          </div>

          <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-6 text-center space-y-4">
            <span className="inline-block px-3 py-1 rounded-full bg-indigo-900 text-white text-xs font-bold">
              Convert to {currentArenaItem.targetType}
            </span>
            <div>
              <div className="text-3xl font-bold text-stone-900">{currentArenaItem.dict}</div>
              <div className="text-sm text-stone-600 mt-1">
                {currentArenaItem.reading} — "{currentArenaItem.meaning}"
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              {currentArenaItem.options.map((opt) => (
                <button
                  key={opt}
                  disabled={!arenaActive}
                  onClick={() => handleConjugationAnswer(opt)}
                  className="py-3 px-4 rounded-xl bg-white border border-stone-300 text-sm font-bold text-stone-900 hover:border-indigo-500 hover:bg-indigo-50 disabled:opacity-50 cursor-pointer"
                >
                  {opt}
                </button>
              ))}
            </div>
            {arenaFeedback && (
              <div className="text-xs font-bold text-indigo-900 pt-1">{arenaFeedback}</div>
            )}
          </div>
        </div>
      )}

      {/* 3. Micro-Drills Suite */}
      {subTab === 'micro-drills' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Kanji Lookalikes Arena */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">Kanji Lookalikes Arena</h3>
              <div className="flex gap-1">
                {KANJI_LOOKALIKES.map((k, idx) => (
                  <button
                    key={k.pair}
                    onClick={() => {
                      setKanjiIdx(idx);
                      setKanjiAnswer(null);
                    }}
                    className={`px-2 py-1 rounded text-xs font-bold cursor-pointer ${
                      kanjiIdx === idx ? 'bg-indigo-950 text-white' : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {k.pair}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[currentKanji.a, currentKanji.b].map((side) => (
                <div key={side.kanji} className="bg-stone-50 border border-stone-200 rounded-xl p-3 text-center">
                  <div className="text-3xl font-bold text-stone-900">{side.kanji}</div>
                  <div className="text-xs font-bold text-indigo-800 mt-1">{side.reading}</div>
                  <div className="text-xs text-stone-600">{side.meaning}</div>
                  <div className="text-[11px] text-stone-500 mt-1">Radical: {side.radical}</div>
                </div>
              ))}
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-950">
              <strong>Memory Tip:</strong> {currentKanji.tip}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-stone-800">{currentKanji.question}</p>
              <div className="flex gap-3">
                {currentKanji.options.map((opt, idx) => (
                  <button
                    key={opt}
                    onClick={() => setKanjiAnswer(idx)}
                    className={`flex-1 py-2 rounded-xl border text-base font-bold cursor-pointer ${
                      kanjiAnswer === idx
                        ? idx === currentKanji.correct
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                          : 'bg-rose-50 border-rose-500 text-rose-900'
                        : 'bg-white border-stone-300 hover:bg-stone-50'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Japanese Counters (Josuushi) */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">Japanese Counters (助数詞)</h3>
              <button
                onClick={() => {
                  setCounterIdx((i) => (i + 1) % COUNTER_DRILLS.length);
                  setCounterAnswer(null);
                }}
                className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
              >
                Next Counter →
              </button>
            </div>
            <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-4 text-center">
              <div className="text-xs uppercase font-bold text-indigo-700">Irregular Sound Drill</div>
              <div className="text-xl font-bold text-stone-900 mt-1">{currentCounter.prompt}</div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {currentCounter.options.map((opt) => (
                <button
                  key={opt}
                  onClick={() => {
                    setCounterAnswer(opt);
                    void playJapaneseAudio(opt, 0.9, 'female');
                  }}
                  className={`py-2.5 rounded-xl border text-sm font-bold cursor-pointer ${
                    counterAnswer === opt
                      ? opt === currentCounter.answer
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                        : 'bg-rose-50 border-rose-500 text-rose-900'
                      : 'bg-white border-stone-300 hover:bg-stone-50'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
            {counterAnswer && (
              <div className="flex items-center gap-2 text-xs font-medium text-stone-700 bg-stone-50 p-3 rounded-xl border border-stone-200">
                {counterAnswer === currentCounter.answer ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{currentCounter.note}</span>
              </div>
            )}
          </div>

          {/* Grammar X vs. Y + Indian SOV Grammar Bridge */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
                  <Languages className="w-4 h-4 text-indigo-600" />
                  Grammar X vs. Y & Indian SOV Grammar Bridge
                </h3>
                <p className="text-xs text-stone-500">
                  Japanese and Indian languages share Subject-Object-Verb (SOV) & postposition structure.
                </p>
              </div>
              <div className="flex items-center gap-1.5 bg-stone-100 p-1 rounded-xl">
                {(['Off', 'Kannada', 'Tamil', 'Telugu', 'Hindi'] as const).map((lang) => (
                  <button
                    key={lang}
                    onClick={() => setSovLang(lang)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      sovLang === lang ? 'bg-indigo-950 text-white' : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {lang === 'Off' ? 'Bridge Off' : lang}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {GRAMMAR_XY_TOPICS.map((topic) => (
                <div key={topic.title} className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-2">
                  <h4 className="text-sm font-bold text-indigo-950">{topic.title}</h4>
                  <p className="text-xs text-stone-700 leading-relaxed">{topic.summary}</p>
                  <p className="text-xs font-medium text-stone-900 bg-white p-2 rounded-lg border border-stone-200">
                    {topic.example}
                  </p>
                  {sovLang !== 'Off' && (
                    <div className="bg-indigo-50 border border-indigo-200 p-2.5 rounded-lg text-xs text-indigo-950">
                      <span className="font-bold block text-[10px] uppercase text-indigo-700">
                        {sovLang} SOV Analogy
                      </span>
                      {topic.sovBridge[sovLang]}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. Keigo Formality Dial & Particle X-Ray */}
      {subTab === 'keigo-xray' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Keigo Formality Dial */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
            <h3 className="text-base font-bold text-stone-900">Keigo Formality Dial (敬語スライダー)</h3>
            <div className="space-y-2">
              <input
                type="range"
                min={0}
                max={3}
                step={1}
                value={keigoStep}
                onChange={(e) => setKeigoStep(Number(e.target.value))}
                className="w-full accent-indigo-900 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-semibold text-stone-500">
                <span>Casual</span>
                <span>Polite</span>
                <span>Humble</span>
                <span>Respectful</span>
              </div>
            </div>

            <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-indigo-950">{activeKeigo.label}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-white text-indigo-800 font-semibold border border-indigo-200">
                  {activeKeigo.badge}
                </span>
              </div>
              <div className="mt-3 space-y-2">
                {activeKeigo.examples.map((ex) => (
                  <div
                    key={ex.meaning}
                    className="bg-white rounded-lg p-3 border border-indigo-100 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-[11px] font-bold text-stone-400 uppercase">{ex.meaning}</div>
                      <div className="text-sm font-bold text-stone-900">{ex.jp}</div>
                    </div>
                    <button
                      onClick={() => void playJapaneseAudio(ex.jp, 0.92, 'female')}
                      className="p-2 rounded-lg bg-indigo-50 text-indigo-900 hover:bg-indigo-100 cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Particle X-Ray Sentence Deconstructor */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
            <h3 className="text-base font-bold text-stone-900">Particle X-Ray (Sentence Deconstructor)</h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={xrayInput}
                onChange={(e) => setXrayInput(e.target.value)}
                placeholder="Enter any Japanese sentence..."
                className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                onClick={() => void handleDeconstruct()}
                disabled={isDeconstructing}
                className="px-4 py-2 rounded-xl bg-indigo-950 text-white text-xs font-bold hover:bg-indigo-900 disabled:opacity-50 cursor-pointer shrink-0"
              >
                {isDeconstructing ? 'Analyzing...' : 'X-Ray'}
              </button>
            </div>

            {xrayResult && (
              <div className="space-y-3">
                <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 text-xs space-y-1">
                  <div className="font-bold text-stone-900">{xrayResult.englishTranslation}</div>
                  <div className="text-stone-600">{xrayResult.grammarSummary}</div>
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {xrayResult.tokens.map((tok, i) => (
                    <div
                      key={`${tok.word}-${i}`}
                      className="border border-stone-200 rounded-xl p-2.5 flex items-start justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="text-sm font-bold text-indigo-950">{tok.word}</span>{' '}
                        <span className="text-stone-500">({tok.reading})</span>
                        <div className="text-stone-700 mt-0.5">{tok.particleRole}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="inline-block px-2 py-0.5 rounded bg-indigo-50 text-indigo-900 font-semibold">
                          {tok.partOfSpeech}
                        </span>
                        <div className="text-[11px] text-stone-500 mt-0.5">{tok.conjugationNote}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. Hands-Free Commute Audio Mode */}
      {subTab === 'commute' && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 max-w-xl mx-auto text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center mx-auto">
            <Headphones className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-stone-900">Hands-Free Commute Audio Mode</h3>
            <p className="text-xs text-stone-500 mt-1">
              Auto-playing native loop of your SRS Deck ({cards.length} cards): Term → Pause → Example Sentence.
            </p>
          </div>

          {currentCommuteCard && (
            <div className="bg-stone-50 border border-stone-200 rounded-2xl p-5 space-y-2">
              <div className="text-xs font-bold uppercase text-indigo-700">
                Card {(commuteIndex % cards.length) + 1} of {cards.length} · {currentCommuteCard.level}
              </div>
              <div className="text-3xl font-bold text-stone-900">{currentCommuteCard.term}</div>
              <div className="text-sm text-stone-600">
                {currentCommuteCard.reading} — {currentCommuteCard.meaning}
              </div>
              <div className="text-sm font-medium text-indigo-950 pt-2">
                {currentCommuteCard.exampleJp}
              </div>
              <div className="text-xs text-stone-500">{currentCommuteCard.exampleEn}</div>
            </div>
          )}

          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() =>
                setCommuteIndex((i) => (i - 1 + Math.max(1, cards.length)) % Math.max(1, cards.length))
              }
              className="p-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 cursor-pointer"
              title="Previous card"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              onClick={() => setCommutePlaying((p) => !p)}
              className="px-6 py-3 rounded-xl bg-indigo-950 hover:bg-indigo-900 text-white text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              {commutePlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {commutePlaying ? 'Pause Commute Loop' : 'Start Commute Loop'}
            </button>
            <button
              onClick={() => setCommuteIndex((i) => (i + 1) % Math.max(1, cards.length))}
              className="p-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 cursor-pointer"
              title="Next card"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
