import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  HIRAGANA_104,
  KATAKANA_104,
  TRICKY_KANA_PAIRS,
  MORA_RHYTHM_PAIRS,
  KanaScript,
  KanaCategory,
  KanaEntry,
} from '../data/kanaWritingData';
import { playJapaneseAudio, JLPTSpeaker } from '../utils/audioSpeech';
import { KanjiTraceView } from './KanjiTraceView';
import { KanjiStrokeAnimator } from './KanjiStrokeAnimator';
import {
  Volume2,
  Play,
  RotateCcw,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Printer,
  Sparkles,
  Keyboard,
  AlertTriangle,
  PenTool,
  Trash2,
} from 'lucide-react';

const COMPLETED_STORAGE_KEY = 'fuji_kana_completed_v1';

const ROMAJI_MAP: Record<string, string> = {
  kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ', sha: 'しゃ', shu: 'しゅ', sho: 'しょ',
  cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ', nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ',
  hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ', mya: 'みゃ', myu: 'みゅ', myo: 'みょ',
  rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ', gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ',
  bya: 'びゃ', byu: 'びゅ', byo: 'びょ', pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ',
  shi: 'し', chi: 'ち', tsu: 'つ', fu: 'ふ',
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ',
  sa: 'さ', su: 'す', se: 'せ', so: 'そ',
  ta: 'た', te: 'て', to: 'と',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
  ha: 'は', hi: 'ひ', he: 'へ', ho: 'ほ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
  ya: 'や', yu: 'ゆ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ',
  wa: 'わ', wo: 'を', nn: 'ん',
  ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  za: 'ざ', ji: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  da: 'だ', de: 'で', do: 'ど',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ',
  pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
};

function convertRomajiToHiragana(input: string): string {
  let s = input.toLowerCase();
  // Handle small tsu (double consonant like kk, tt, pp, ss)
  s = s.replace(/([kstpgdbzcjfhrm])\1/g, 'っ$1');
  let out = '';
  let i = 0;
  while (i < s.length) {
    const tri = s.slice(i, i + 3);
    const bi = s.slice(i, i + 2);
    const uni = s.slice(i, i + 1);
    if (ROMAJI_MAP[tri]) {
      out += ROMAJI_MAP[tri];
      i += 3;
    } else if (ROMAJI_MAP[bi]) {
      out += ROMAJI_MAP[bi];
      i += 2;
    } else if (ROMAJI_MAP[uni]) {
      out += ROMAJI_MAP[uni];
      i += 1;
    } else {
      out += uni;
      i += 1;
    }
  }
  return out;
}

interface TraceBoxProps {
  guideChar: string;
  guideSvgPaths?: string[];
  guideOpacity: number;
  label: string;
  clearSignal: number;
}

const TraceBox: React.FC<TraceBoxProps> = ({ guideChar, guideSvgPaths, guideOpacity, label, clearSignal }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [strokeCount, setStrokeCount] = useState(0);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setStrokeCount(0);
  };

  useEffect(() => {
    clearCanvas();
  }, [clearSignal, guideChar]);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1B2A4A';
    ctx.lineWidth = e.pointerType === 'pen' && e.pressure > 0 ? Math.max(3, e.pressure * 6.5) : 4.5;
    setStrokeCount((s) => s + 1);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[10px] font-bold text-stone-500">
        <span>{label}</span>
        <button
          type="button"
          onClick={clearCanvas}
          className="text-stone-400 hover:text-rose-600 cursor-pointer flex items-center gap-0.5"
          title="Clear box"
        >
          <Trash2 className="w-3 h-3" />
          <span>{strokeCount > 0 ? `${strokeCount}s` : 'Clear'}</span>
        </button>
      </div>
      <div className="relative aspect-square w-full bg-white rounded-xl border-2 border-stone-200 overflow-hidden select-none">
        {/* 4-Quadrant Japanese Writing Grid */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-0 bottom-0 border-l border-dashed border-stone-200" />
          <div className="absolute top-1/2 left-0 right-0 border-t border-dashed border-stone-200" />
        </div>
        {/* Guide Character (KanjiVG SVG when available so guide matches 100%, else font fallback) */}
        {guideOpacity > 0 && (
          guideSvgPaths && guideSvgPaths.length > 0 ? (
            <svg
              viewBox="0 0 109 109"
              className="pointer-events-none absolute inset-0 w-full h-full p-2"
              style={{ opacity: guideOpacity }}
            >
              {guideSvgPaths.map((d, i) => (
                <path
                  key={i}
                  d={d}
                  fill="none"
                  stroke="#1c1917"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </svg>
          ) : (
            <div
              className={`pointer-events-none absolute inset-0 flex items-center justify-center font-serif text-stone-900 whitespace-nowrap leading-none ${
                guideChar.length > 1 ? 'text-6xl sm:text-7xl' : 'text-8xl sm:text-9xl'
              }`}
              style={{ opacity: guideOpacity }}
              lang="ja"
            >
              {guideChar}
            </div>
          )
        )}
        <canvas
          ref={canvasRef}
          width={320}
          height={320}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ touchAction: 'none' }}
          className="relative z-10 w-full h-full cursor-crosshair"
        />
      </div>
    </div>
  );
};

export const KanaWritingStudio: React.FC = () => {
  const [script, setScript] = useState<KanaScript | 'kanji'>('hiragana');
  const [kanjiSubMode, setKanjiSubMode] = useState<'trace' | 'animation'>('trace');
  const [category, setCategory] = useState<KanaCategory>('basic');
  const [studioMode, setStudioMode] = useState<'write' | 'tricky' | 'mora-ime'>('write');
  const [voice, setVoice] = useState<JLPTSpeaker>('female');
  const [wordWritingMode, setWordWritingMode] = useState(false);
  const [clearSignal, setClearSignal] = useState(0);

  // Completed characters persisted in localStorage
  const [completed, setCompleted] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(COMPLETED_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const fullList = script === 'hiragana' ? HIRAGANA_104 : KATAKANA_104;
  const filteredList = useMemo(() => fullList.filter((k) => k.category === category), [fullList, category]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [yoonPartIndex, setYoonPartIndex] = useState(0);

  const current: KanaEntry = filteredList[selectedIndex] || filteredList[0];
  const charParts = useMemo(() => Array.from(current?.char || ''), [current?.char]);
  const activeGuideChar = charParts[yoonPartIndex] || charParts[0] || '';
  const activeGuideHex = useMemo(() => {
    if (!activeGuideChar) return current?.kanjivgHex || '';
    const cp = activeGuideChar.codePointAt(0);
    return cp ? cp.toString(16).padStart(5, '0') : current?.kanjivgHex || '';
  }, [activeGuideChar, current?.kanjivgHex]);

  // KanjiVG SVG stroke path loader (loads from /kanjivg/{hex}.svg if synced locally)
  const [svgPaths, setSvgPaths] = useState<string[]>([]);
  const [activeStrokeIdx, setActiveStrokeIdx] = useState<number>(-1);
  const [isAnimating, setIsAnimating] = useState(false);

  // Guided Big Canvas state (wrong-stroke motion correction)
  const bigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bigDrawingRef = useRef(false);
  const bigStrokePointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const [confirmedStrokes, setConfirmedStrokes] = useState<Array<Array<{ x: number; y: number }>>>([]);
  const [expectedStrokeIdx, setExpectedStrokeIdx] = useState<number>(0);
  const [motionHintStrokeIdx, setMotionHintStrokeIdx] = useState<number>(-1);
  const [writingFeedback, setWritingFeedback] = useState<{
    type: 'info' | 'success' | 'error';
    text: string;
  } | null>(null);

  const strokeEndpoints = useMemo(() => {
    if (typeof document === 'undefined' || svgPaths.length === 0) return [];
    return svgPaths.map((d) => {
      try {
        const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', d);
        const len = p.getTotalLength();
        const start = p.getPointAtLength(0);
        const end = p.getPointAtLength(len);
        return { d, pathLen: len, startX: start.x, startY: start.y, endX: end.x, endY: end.y };
      } catch {
        return { d, pathLen: 40, startX: 54.5, startY: 54.5, endX: 54.5, endY: 54.5 };
      }
    });
  }, [svgPaths]);

  const redrawBigCanvas = (strokes: Array<Array<{ x: number; y: number }>>) => {
    const canvas = bigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1B2A4A';
    ctx.lineWidth = 10;
    for (const stroke of strokes) {
      if (stroke.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0].x, stroke[0].y);
      for (let i = 1; i < stroke.length; i++) {
        ctx.lineTo(stroke[i].x, stroke[i].y);
      }
      ctx.stroke();
    }
  };

  useEffect(() => {
    setConfirmedStrokes([]);
    setExpectedStrokeIdx(0);
    setMotionHintStrokeIdx(-1);
    setWritingFeedback(null);
    redrawBigCanvas([]);
  }, [current?.char, clearSignal]);

  const getBigPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = bigCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleBigPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const canvas = bigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getBigPos(e);
    bigDrawingRef.current = true;
    bigStrokePointsRef.current = [pos];
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1B2A4A';
    ctx.lineWidth = e.pointerType === 'pen' && e.pressure > 0 ? Math.max(6, e.pressure * 14) : 10;
  };

  const handleBigPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!bigDrawingRef.current) return;
    const canvas = bigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getBigPos(e);
    bigStrokePointsRef.current.push(pos);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const handleBigPointerUp = () => {
    if (!bigDrawingRef.current) return;
    bigDrawingRef.current = false;
    const pts = bigStrokePointsRef.current;
    const canvas = bigCanvasRef.current;
    if (!canvas || pts.length < 3) {
      redrawBigCanvas(confirmedStrokes);
      return;
    }

    if (strokeEndpoints.length === 0 || expectedStrokeIdx >= strokeEndpoints.length) {
      const next = [...confirmedStrokes, pts];
      setConfirmedStrokes(next);
      redrawBigCanvas(next);
      return;
    }

    // Normalize user stroke (0..380) -> KanjiVG viewBox (0..109)
    const scale = 109 / canvas.width;
    const uStart = { x: pts[0].x * scale, y: pts[0].y * scale };
    const uEnd = { x: pts[pts.length - 1].x * scale, y: pts[pts.length - 1].y * scale };
    const exp = strokeEndpoints[expectedStrokeIdx];

    let userPathLen = 0;
    for (let i = 1; i < pts.length; i++) {
      userPathLen += Math.hypot((pts[i].x - pts[i - 1].x) * scale, (pts[i].y - pts[i - 1].y) * scale);
    }

    const startDist = Math.hypot(uStart.x - exp.startX, uStart.y - exp.startY);
    const endDist = Math.hypot(uEnd.x - exp.endX, uEnd.y - exp.endY);
    const uVec = { x: uEnd.x - uStart.x, y: uEnd.y - uStart.y };
    const eVec = { x: exp.endX - exp.startX, y: exp.endY - exp.startY };
    const uMag = Math.hypot(uVec.x, uVec.y) || 1;
    const eMag = Math.hypot(eVec.x, eVec.y) || 1;
    const cosSim = (uVec.x * eVec.x + uVec.y * eVec.y) / (uMag * eMag);
    const minExpectedLen = Math.max(12, exp.pathLen * 0.45);
    const directionOk = eMag <= 18 || cosSim >= 0.35;

    if (startDist > 22 || endDist > 26 || userPathLen < minExpectedLen || !directionOk) {
      // Wrong stroke! Undo and show animated motion of the right stroke
      redrawBigCanvas(confirmedStrokes);
      setWritingFeedback({
        type: 'error',
        text:
          startDist > 22
            ? `Stroke ${expectedStrokeIdx + 1} must start near circle ${expectedStrokeIdx + 1} — watch the motion!`
            : userPathLen < minExpectedLen || endDist > 26
            ? `Complete Stroke ${expectedStrokeIdx + 1} along the full path to its end — watch the motion!`
            : `Wrong stroke direction for Stroke ${expectedStrokeIdx + 1} — follow the red guide!`,
      });
      setMotionHintStrokeIdx(expectedStrokeIdx);
      setActiveStrokeIdx(expectedStrokeIdx);
      setTimeout(() => {
        setMotionHintStrokeIdx(-1);
        setActiveStrokeIdx(-1);
      }, 1250);
      return;
    }

    const nextStrokes = [...confirmedStrokes, pts];
    const nextIdx = expectedStrokeIdx + 1;
    setConfirmedStrokes(nextStrokes);
    setExpectedStrokeIdx(nextIdx);
    redrawBigCanvas(nextStrokes);

    if (nextIdx >= strokeEndpoints.length) {
      setWritingFeedback({
        type: 'success',
        text: `素晴らしい！ Character 「${current?.char}」 completed with correct stroke order!`,
      });
      void playJapaneseAudio(current.char, 0.85, voice);
    } else {
      setWritingFeedback({
        type: 'info',
        text: `✓ Stroke ${nextIdx} correct! Now draw Stroke ${nextIdx + 1}.`,
      });
    }
  };

  // Tricky pairs & Mora / IME state
  const [trickyIdx, setTrickyIdx] = useState(0);
  const [trickyFeedback, setTrickyFeedback] = useState<string | null>(null);
  const [imeInput, setImeInput] = useState('');

  useEffect(() => {
    setSelectedIndex(0);
  }, [script, category]);

  useEffect(() => {
    setYoonPartIndex(0);
  }, [current?.char]);

  useEffect(() => {
    let cancelled = false;
    setSvgPaths([]);
    setActiveStrokeIdx(-1);
    if (!activeGuideHex) return;

    fetch(`/kanjivg/${activeGuideHex}.svg`)
      .then((res) => (res.ok ? res.text() : ''))
      .then((svgText) => {
        if (cancelled || !svgText) return;
        const parser = new DOMParser();
        const doc = parser.parseFromString(svgText, 'image/svg+xml');
        const paths = Array.from(doc.querySelectorAll('path'))
          .map((p) => p.getAttribute('d') || '')
          .filter(Boolean);
        setSvgPaths(paths);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeGuideHex]);

  const handlePlayStrokeAnimation = async () => {
    if (isAnimating || svgPaths.length === 0) return;
    setIsAnimating(true);
    for (let i = 0; i < svgPaths.length; i++) {
      setActiveStrokeIdx(i);
      await new Promise((r) => setTimeout(r, 520));
    }
    setActiveStrokeIdx(-1);
    setIsAnimating(false);
  };

  const markDoneAndNext = () => {
    if (!current) return;
    const key = `${script}:${current.char}`;
    const next = { ...completed, [key]: true };
    setCompleted(next);
    try {
      localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    setClearSignal((c) => c + 1);
    if (selectedIndex + 1 < filteredList.length) {
      setSelectedIndex(selectedIndex + 1);
    }
  };

  const countDone = (list: KanaEntry[]) =>
    list.filter((k) => completed[`${script}:${k.char}`]).length;

  const totalDone = countDone(fullList);
  const basicList = fullList.filter((k) => k.category === 'basic');
  const dakutenList = fullList.filter((k) => k.category === 'dakuten');
  const yoonList = fullList.filter((k) => k.category === 'yoon');

  // Row groupings for current category
  const rows = useMemo(() => {
    const map = new Map<string, KanaEntry[]>();
    filteredList.forEach((item) => {
      const arr = map.get(item.rowKey) || [];
      arr.push(item);
      map.set(item.rowKey, arr);
    });
    return Array.from(map.entries());
  }, [filteredList]);

  const activeWord = current?.examples[0]?.jp || current?.char || '';
  const wordChars = wordWritingMode ? Array.from(activeWord).slice(0, 3) : [current.char, current.char, current.char];

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-stone-200/80 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-700 bg-rose-50 px-2.5 py-1 rounded-full">
              <PenTool className="w-3.5 h-3.5" />
              Marugoto Native Audio + 3-Box KanjiVG Writing Studio
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 mt-2">
              Hiragana, Katakana &amp; Kanji Writing Studio ({totalDone} / 104 Kana)
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 mt-1">
              Practice all 104 Hiragana &amp; Katakana characters plus JLPT N5–N1 Kanji with animated stroke order, progressive tracing, native audio vocabulary, and printable A4 worksheets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Script Toggle: Hiragana, Katakana & Kanji */}
            <div className="flex bg-stone-100 p-1 rounded-xl border border-stone-200">
              {(['hiragana', 'katakana', 'kanji'] as const).map((sc) => (
                <button
                  key={sc}
                  onClick={() => setScript(sc)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                    script === sc ? 'bg-[#1B2A4A] text-white' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {sc === 'hiragana'
                    ? 'ひらがな Hiragana'
                    : sc === 'katakana'
                    ? 'カタカナ Katakana'
                    : '漢字 Kanji'}
                </button>
              ))}
            </div>

            {/* Voice Gender Toggle */}
            <button
              onClick={() => setVoice((v) => (v === 'female' ? 'male' : 'female'))}
              className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer flex items-center gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5 text-indigo-700" />
              Voice: {voice === 'female' ? 'Female (Aoede)' : 'Male (Charon)'}
            </button>

            <button
              onClick={() => window.print()}
              className="px-3 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold hover:bg-stone-800 cursor-pointer flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4 Sheet
            </button>
          </div>
        </div>

        {/* Mode Switcher */}
        {script === 'kanji' ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setKanjiSubMode('trace')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  kanjiSubMode === 'trace' ? 'bg-[#1B2A4A] text-white' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Kanji Guided Tracing Dojo</span>
              </button>
              <button
                onClick={() => setKanjiSubMode('animation')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  kanjiSubMode === 'animation' ? 'bg-[#1B2A4A] text-white' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                <span>Kanji Stroke Order Animator</span>
              </button>
            </div>
            <span className="text-xs text-stone-500 font-medium">
              JLPT N5–N1 Kanji Stroke Order &amp; Canvas Practice
            </span>
          </div>
        ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {[
              { id: 'write', label: '3-Box Writing & Audio', icon: PenTool },
              { id: 'tricky', label: 'Tricky Lookalikes (シ/ツ · ソ/ン)', icon: AlertTriangle },
              { id: 'mora-ime', label: 'Mora Rhythm & Romaji IME', icon: Keyboard },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  onClick={() => setStudioMode(m.id as any)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    studioMode === m.id ? 'bg-[#1B2A4A] text-white' : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {studioMode === 'write' && (
            <div className="flex items-center gap-1.5 text-xs">
              {[
                { id: 'basic' as KanaCategory, label: `Basic (清音) ${countDone(basicList)}/46` },
                { id: 'dakuten' as KanaCategory, label: `Dakuten ${countDone(dakutenList)}/25` },
                { id: 'yoon' as KanaCategory, label: `Yōon ${countDone(yoonList)}/33` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setCategory(tab.id)}
                  className={`px-2.5 py-1.5 rounded-lg font-bold border cursor-pointer ${
                    category === tab.id
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
                      : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>
        )}
      </div>

      {/* KANJI WRITING MODE */}
      {script === 'kanji' && (
        kanjiSubMode === 'trace' ? (
          <KanjiTraceView
            initialLevel="N5"
            onViewAnimation={() => setKanjiSubMode('animation')}
          />
        ) : (
          <KanjiStrokeAnimator
            initialLevel="N5"
            onSelectKanjiForTrace={() => setKanjiSubMode('trace')}
          />
        )
      )}

      {/* MODE 1: BIG SIDE-BY-SIDE WRITING STUDIO + EXAMPLES + 3-BOX PRACTICE */}
      {script !== 'kanji' && studioMode === 'write' && current && (
        <div className="space-y-5">
          {/* Top Row: Big Character Card + Example Words (Matching Reference Layout) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-stone-200/80 p-6 flex flex-col items-center justify-center text-center space-y-2 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-widest text-stone-400">
                Character
              </div>
              <div className="text-7xl sm:text-8xl font-serif font-bold text-stone-900 leading-none py-2" lang="ja">
                {current.char}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-mono font-bold text-indigo-900">{current.romaji}</span>
                <button
                  onClick={() => void playJapaneseAudio(current.char, 0.85, voice)}
                  className="p-2 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 cursor-pointer"
                  title="Play native pronunciation"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-stone-600 max-w-sm pt-1">{current.pronunciationTip}</p>
            </div>

            <div className="bg-white rounded-2xl border border-stone-200/80 p-6 space-y-3 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-widest text-stone-400">
                Examples (Tap to Listen)
              </div>
              <div className="space-y-2.5">
                {current.examples.map((ex) => (
                  <button
                    key={ex.jp}
                    onClick={() => void playJapaneseAudio(ex.jp, 0.88, voice)}
                    className="w-full p-3 rounded-xl bg-stone-50/80 hover:bg-indigo-50/60 border border-stone-200/80 hover:border-indigo-300 flex items-center justify-between text-left cursor-pointer transition-colors"
                  >
                    <div>
                      <div className="text-base font-bold text-stone-900" lang="ja">{ex.jp}</div>
                      <div className="text-xs text-stone-500">
                        <span className="font-mono text-indigo-700 font-semibold">{ex.romaji}</span> · {ex.en}
                      </div>
                    </div>
                    <Volume2 className="w-4 h-4 text-indigo-600 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Main Big Writing Practice Card (Side-by-Side Big Guide & Big Canvas) */}
          <div className="bg-white rounded-2xl border border-stone-200/80 p-5 sm:p-6 space-y-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-stone-400">
                  Writing Practice · 書き方練習
                </div>
                <h3 className="text-base font-bold text-stone-900 mt-0.5">
                  Trace with Guided Stroke Motion ({svgPaths.length || current.strokeCount} strokes)
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handlePlayStrokeAnimation}
                  disabled={isAnimating || svgPaths.length === 0}
                  className="px-3.5 py-2 rounded-xl bg-[#1B2A4A] hover:bg-indigo-950 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Play className="w-3.5 h-3.5" /> Play Stroke Motion
                </button>
                <button
                  onClick={() => {
                    setConfirmedStrokes([]);
                    setExpectedStrokeIdx(0);
                    setMotionHintStrokeIdx(-1);
                    setWritingFeedback(null);
                    redrawBigCanvas([]);
                  }}
                  className="px-3 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Clear Canvas
                </button>
              </div>
            </div>

            {writingFeedback && (
              <div
                className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
                  writingFeedback.type === 'error'
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : writingFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                }`}
              >
                <span>{writingFeedback.text}</span>
                <span className="font-mono text-[11px]">
                  {expectedStrokeIdx}/{strokeEndpoints.length || current.strokeCount}
                </span>
              </div>
            )}

            {/* Prominent Multi-Part Yōon Selector Banner (clearly visible above both boxes) */}
            {charParts.length > 1 && (
              <div className="bg-indigo-50/90 border border-indigo-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                    Multi-Part Character ({current.char}) — Select Character Part to Practice
                  </div>
                  <p className="text-xs text-indigo-950/80 mt-0.5">
                    Practice each part separately so the stroke guide and tracing canvas match 1:1.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {charParts.map((part, pIdx) => (
                    <button
                      key={`${part}-${pIdx}`}
                      type="button"
                      onClick={() => {
                        setYoonPartIndex(pIdx);
                        setConfirmedStrokes([]);
                        setExpectedStrokeIdx(0);
                        setMotionHintStrokeIdx(-1);
                        setWritingFeedback(null);
                        redrawBigCanvas([]);
                      }}
                      className={`px-4 py-2 rounded-xl text-sm sm:text-base font-bold border transition-all cursor-pointer flex items-center gap-2 ${
                        yoonPartIndex === pIdx
                          ? 'bg-indigo-950 text-white border-indigo-950 shadow-sm'
                          : 'bg-white text-stone-800 border-stone-300 hover:bg-indigo-100'
                      }`}
                      lang="ja"
                    >
                      <span className="text-[11px] uppercase tracking-wider opacity-80">
                        Part {pIdx + 1}:
                      </span>
                      <span className="text-lg font-serif">{part}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              {/* Left Big Box: Numbered Stroke Order & Motion Guide */}
              <div className="w-full max-w-[480px] mx-auto aspect-square bg-[#FAF9F6] rounded-2xl border-2 border-stone-200 relative flex items-center justify-center overflow-hidden">
                {svgPaths.length > 0 ? (
                  <svg viewBox="0 0 109 109" className="w-full h-full p-2">
                    {/* Cross & Diagonal Guidelines */}
                    <line x1="54.5" y1="0" x2="54.5" y2="109" stroke="#e7e5e4" strokeDasharray="3,3" strokeWidth="0.8" />
                    <line x1="0" y1="54.5" x2="109" y2="54.5" stroke="#e7e5e4" strokeDasharray="3,3" strokeWidth="0.8" />
                    <line x1="0" y1="0" x2="109" y2="109" stroke="#f0efed" strokeDasharray="3,3" strokeWidth="0.6" />
                    <line x1="109" y1="0" x2="0" y2="109" stroke="#f0efed" strokeDasharray="3,3" strokeWidth="0.6" />

                    {strokeEndpoints.map((st, idx) => {
                      const isActive = idx === activeStrokeIdx;
                      return (
                        <g key={idx}>
                          <path
                            d={st.d}
                            fill="none"
                            stroke={
                              activeStrokeIdx === -1
                                ? '#1c1917'
                                : idx < activeStrokeIdx
                                ? '#57534e'
                                : isActive
                                ? '#C83E37'
                                : '#d6d3d1'
                            }
                            strokeWidth={isActive ? 5 : 4}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className={isActive ? 'fuji-stroke-animate' : ''}
                          />
                          {/* Numbered Start Circle (1, 2, 3...) */}
                          <circle
                            cx={st.startX}
                            cy={st.startY}
                            r="5.2"
                            fill={isActive ? '#C83E37' : '#1c1917'}
                          />
                          <text
                            x={st.startX}
                            y={st.startY + 0.5}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fill="#ffffff"
                            fontSize="6"
                            fontWeight="bold"
                            fontFamily="monospace"
                          >
                            {idx + 1}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                ) : (
                  <span className="text-9xl font-serif text-stone-900 whitespace-nowrap" lang="ja">{activeGuideChar}</span>
                )}
              </div>

              {/* Right Big Box: Interactive Guided Writing Canvas */}
              <div className="w-full max-w-[480px] mx-auto aspect-square bg-white rounded-2xl border-2 border-stone-300 relative overflow-hidden select-none shadow-inner">
                {/* Cross & Diagonal Guidelines */}
                <svg viewBox="0 0 109 109" className="pointer-events-none absolute inset-0 w-full h-full">
                  <line x1="54.5" y1="0" x2="54.5" y2="109" stroke="#e7e5e4" strokeDasharray="3,3" strokeWidth="0.8" />
                  <line x1="0" y1="54.5" x2="109" y2="54.5" stroke="#e7e5e4" strokeDasharray="3,3" strokeWidth="0.8" />
                  <line x1="0" y1="0" x2="109" y2="109" stroke="#f0efed" strokeDasharray="3,3" strokeWidth="0.6" />
                  <line x1="109" y1="0" x2="0" y2="109" stroke="#f0efed" strokeDasharray="3,3" strokeWidth="0.6" />
                </svg>

                {/* Faint Ghost Character (uses exact KanjiVG SVG paths so left & right match 100%) */}
                {svgPaths.length > 0 ? (
                  <svg
                    viewBox="0 0 109 109"
                    className="pointer-events-none absolute inset-0 w-full h-full p-2"
                    style={{ opacity: 0.16 }}
                  >
                    {svgPaths.map((d, idx) => (
                      <path
                        key={idx}
                        d={d}
                        fill="none"
                        stroke="#1c1917"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ))}
                  </svg>
                ) : (
                  <div
                    className="pointer-events-none absolute inset-0 flex items-center justify-center font-serif text-[13rem] sm:text-[15rem] text-stone-900 leading-none whitespace-nowrap"
                    style={{ opacity: 0.14 }}
                    lang="ja"
                  >
                    {activeGuideChar}
                  </div>
                )}

                {/* Wrong-Stroke Auto-Motion Correction Overlay */}
                {motionHintStrokeIdx >= 0 && strokeEndpoints[motionHintStrokeIdx] && (
                  <svg viewBox="0 0 109 109" className="pointer-events-none absolute inset-0 w-full h-full z-20 p-2">
                    <path
                      d={strokeEndpoints[motionHintStrokeIdx].d}
                      fill="none"
                      stroke="#dc2626"
                      strokeWidth="5.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="fuji-stroke-animate"
                    />
                    <circle
                      cx={strokeEndpoints[motionHintStrokeIdx].startX}
                      cy={strokeEndpoints[motionHintStrokeIdx].startY}
                      r="5.5"
                      fill="#dc2626"
                    />
                    <text
                      x={strokeEndpoints[motionHintStrokeIdx].startX}
                      y={strokeEndpoints[motionHintStrokeIdx].startY + 0.5}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#fff"
                      fontSize="6"
                      fontWeight="bold"
                    >
                      {motionHintStrokeIdx + 1}
                    </text>
                  </svg>
                )}

                <canvas
                  ref={bigCanvasRef}
                  width={380}
                  height={380}
                  onPointerDown={handleBigPointerDown}
                  onPointerMove={handleBigPointerMove}
                  onPointerUp={handleBigPointerUp}
                  onPointerCancel={handleBigPointerUp}
                  style={{ touchAction: 'none' }}
                  className="relative z-10 w-full h-full cursor-crosshair"
                />
              </div>
            </div>

            {svgPaths.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-stone-500 mr-1">Stroke Step:</span>
                  {svgPaths.map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => setActiveStrokeIdx(idx)}
                      className={`w-7 h-7 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                        activeStrokeIdx === idx
                          ? 'bg-[#C83E37] text-white'
                          : idx < expectedStrokeIdx
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-stone-400">
                  Stroke order data: KanjiVG © Ulrich Apel, CC BY-SA 3.0
                </span>
              </div>
            )}
          </div>

          {/* 3-Box Progressive Tracing + Row Matrix */}
          <div className="bg-white rounded-2xl border border-stone-200/80 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-stone-900">
                    {wordWritingMode ? `Word Writing Practice: ${activeWord}` : 'Extra 3-Box Repetition Practice'}
                  </h3>
                  <p className="text-xs text-stone-500">
                    Box 1 (Full guide) → Box 2 (Faint guide) → Box 3 (Memory check)
                  </p>
                </div>
                <label className="flex items-center gap-1.5 text-xs font-bold text-indigo-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wordWritingMode}
                    onChange={(e) => setWordWritingMode(e.target.checked)}
                    className="accent-indigo-900"
                  />
                  Word Writing Mode
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
                <TraceBox
                  guideChar={wordChars[0] || activeGuideChar}
                  guideSvgPaths={wordWritingMode ? undefined : svgPaths}
                  guideOpacity={0.26}
                  label="1 · Guide"
                  clearSignal={clearSignal}
                />
                <TraceBox
                  guideChar={wordChars[1] || activeGuideChar}
                  guideSvgPaths={wordWritingMode ? undefined : svgPaths}
                  guideOpacity={0.12}
                  label="2 · Light"
                  clearSignal={clearSignal}
                />
                <TraceBox
                  guideChar={wordChars[2] || activeGuideChar}
                  guideSvgPaths={wordWritingMode ? undefined : svgPaths}
                  guideOpacity={wordWritingMode ? 0.12 : 0}
                  label={wordWritingMode ? '3 · Word' : '3 · Memory'}
                  clearSignal={clearSignal}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
                <button
                  onClick={() => setSelectedIndex((i) => Math.max(0, i - 1))}
                  disabled={selectedIndex === 0}
                  className="px-3.5 py-2 rounded-xl border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer flex items-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setClearSignal((c) => c + 1)}
                    className="px-3.5 py-2 rounded-xl border border-stone-200 text-xs font-bold text-stone-600 hover:bg-stone-50 cursor-pointer"
                  >
                    Clear All
                  </button>
                  <button
                    onClick={markDoneAndNext}
                    className="px-4 py-2 rounded-xl bg-[#1B2A4A] hover:bg-indigo-950 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Done — Next <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Interactive Kana Grid with Row Counters */}
            <div className="bg-white rounded-2xl border border-stone-200/80 p-5 space-y-3">
              <div className="text-xs font-bold text-stone-700">Select Any Character ({category.toUpperCase()})</div>
              <div className="space-y-2">
                {rows.map(([rowKey, items]) => {
                  const rowDone = items.filter((k) => completed[`${script}:${k.char}`]).length;
                  return (
                    <div key={rowKey} className="flex items-center gap-2 flex-wrap">
                      <span className="w-16 text-[11px] font-mono font-bold text-stone-400">
                        {rowKey} {rowDone}/{items.length}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {items.map((item) => {
                          const globalIdx = filteredList.findIndex((x) => x.char === item.char);
                          const isDone = !!completed[`${script}:${item.char}`];
                          const isActive = globalIdx === selectedIndex;
                          return (
                            <button
                              key={item.char}
                              onClick={() => {
                                setSelectedIndex(globalIdx);
                                void playJapaneseAudio(item.char, 0.85, voice);
                              }}
                              className={`w-12 py-1.5 rounded-xl border text-center cursor-pointer transition-colors ${
                                isActive
                                  ? 'bg-[#1B2A4A] text-white border-[#1B2A4A]'
                                  : isDone
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                  : 'bg-[#FAF9F6] border-stone-200 text-stone-800 hover:border-indigo-400'
                              }`}
                            >
                              <div className="text-base font-bold leading-tight" lang="ja">{item.char}</div>
                              <div className={`text-[9px] font-mono ${isActive ? 'text-indigo-200' : 'text-stone-400'}`}>
                                {item.romaji}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
      )}

      {/* MODE 2: TRICKY LOOKALIKE PAIRS DRILL */}
      {script !== 'kanji' && studioMode === 'tricky' && (() => {
        const item = TRICKY_KANA_PAIRS[trickyIdx % TRICKY_KANA_PAIRS.length];
        return (
          <div className="bg-white rounded-2xl border border-stone-200/80 p-6 max-w-xl mx-auto space-y-5 text-center">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 bg-rose-50 px-2.5 py-1 rounded-full">
              Lookalike Trap Drill
            </span>
            <h3 className="text-lg font-bold text-stone-900">
              Tap the character pronounced <span className="font-mono text-indigo-800">"{item.romaji}"</span>
            </h3>
            <button
              onClick={() => void playJapaneseAudio(item.target, 0.85, voice)}
              className="px-4 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-4 h-4" /> Hear Audio Hint
            </button>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {item.chars.map((c) => (
                <button
                  key={c}
                  onClick={() =>
                    setTrickyFeedback(
                      c === item.target
                        ? `Correct! ${item.tip}`
                        : `Not quite — the answer is ${item.target}. ${item.tip}`
                    )
                  }
                  className="py-8 rounded-2xl border-2 border-stone-200 hover:border-indigo-500 text-5xl font-serif font-bold text-stone-900 cursor-pointer"
                  lang="ja"
                >
                  {c}
                </button>
              ))}
            </div>
            {trickyFeedback && (
              <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-800 text-left">
                {trickyFeedback}
              </div>
            )}
            <button
              onClick={() => {
                setTrickyIdx((i) => i + 1);
                setTrickyFeedback(null);
              }}
              className="px-5 py-2.5 rounded-xl bg-[#1B2A4A] text-white text-xs font-bold cursor-pointer"
            >
              Next Lookalike Set →
            </button>
          </div>
        );
      })()}

      {/* MODE 3: MORA RHYTHM VISUALIZER & BUILT-IN ROMAJI-TO-KANA IME */}
      {script !== 'kanji' && studioMode === 'mora-ime' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-stone-200/80 p-5 space-y-4">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-rose-600" />
              Mora Rhythm Visualizer (Long Vowels & Small っ)
            </h3>
            <p className="text-xs text-stone-500">
              Hear how 1 extra beat completely changes the meaning in JLPT Listening.
            </p>
            <div className="space-y-3">
              {MORA_RHYTHM_PAIRS.map((p) => (
                <div key={p.shortJp} className="p-3.5 rounded-xl bg-[#FAF9F6] border border-stone-200 space-y-2">
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => void playJapaneseAudio(p.shortJp, 0.85, voice)}
                      className="p-2.5 rounded-xl bg-white border border-stone-200 hover:border-indigo-400 text-left cursor-pointer"
                    >
                      <div className="text-sm font-bold text-stone-900" lang="ja">{p.shortJp}</div>
                      <div className="text-[11px] text-stone-500">{p.shortEn}</div>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {p.shortBeats.map((b, i) => (
                          <span key={i} className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-stone-100 text-stone-700">{b}</span>
                        ))}
                      </div>
                    </button>
                    <button
                      onClick={() => void playJapaneseAudio(p.longJp, 0.85, voice)}
                      className="p-2.5 rounded-xl bg-indigo-50/60 border border-indigo-200 hover:border-indigo-500 text-left cursor-pointer"
                    >
                      <div className="text-sm font-bold text-indigo-950" lang="ja">{p.longJp}</div>
                      <div className="text-[11px] text-indigo-700">{p.longEn}</div>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {p.longBeats.map((b, i) => (
                          <span key={i} className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-indigo-200/70 text-indigo-950">{b}</span>
                        ))}
                      </div>
                    </button>
                  </div>
                  <p className="text-[11px] text-stone-500">{p.rule}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200/80 p-5 space-y-4">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
              <Keyboard className="w-4 h-4 text-indigo-700" />
              Built-In Romaji-to-Kana Typing Practice (IME Bridge)
            </h3>
            <p className="text-xs text-stone-500">
              Try typing <code className="font-mono bg-stone-100 px-1 rounded">fujisann</code>,{' '}
              <code className="font-mono bg-stone-100 px-1 rounded">kitte</code> (double consonant っ), or{' '}
              <code className="font-mono bg-stone-100 px-1 rounded">toukyou</code>.
            </p>
            <input
              value={imeInput}
              onChange={(e) => setImeInput(e.target.value)}
              placeholder="Type romaji here (e.g. konnichiha, kitte, shinkansenn)..."
              className="w-full p-3 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase text-indigo-700">Live Hiragana Output</div>
                <div className="text-2xl font-bold text-stone-900 mt-1 min-h-[2rem]" lang="ja">
                  {convertRomajiToHiragana(imeInput) || '—'}
                </div>
              </div>
              <button
                onClick={() => void playJapaneseAudio(convertRomajiToHiragana(imeInput), 0.9, voice)}
                disabled={!imeInput.trim()}
                className="px-3 py-2 rounded-xl bg-[#1B2A4A] text-white text-xs font-bold disabled:opacity-40 cursor-pointer flex items-center gap-1"
              >
                <Volume2 className="w-4 h-4" /> Pronounce
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
