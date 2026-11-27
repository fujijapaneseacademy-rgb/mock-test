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
  guideOpacity: number;
  label: string;
  clearSignal: number;
}

const TraceBox: React.FC<TraceBoxProps> = ({ guideChar, guideOpacity, label, clearSignal }) => {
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
    ctx.lineWidth = e.pointerType === 'pen' && e.pressure > 0 ? Math.max(4, e.pressure * 11) : 7;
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
        {/* Guide Character */}
        {guideOpacity > 0 && (
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center font-serif text-7xl sm:text-8xl text-stone-900"
            style={{ opacity: guideOpacity }}
            lang="ja"
          >
            {guideChar}
          </div>
        )}
        <canvas
          ref={canvasRef}
          width={240}
          height={240}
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
  const [script, setScript] = useState<KanaScript>('hiragana');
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

  const current: KanaEntry = filteredList[selectedIndex] || filteredList[0];

  // KanjiVG SVG stroke path loader (loads from /kanjivg/{hex}.svg if synced locally)
  const [svgPaths, setSvgPaths] = useState<string[]>([]);
  const [activeStrokeIdx, setActiveStrokeIdx] = useState<number>(-1);
  const [isAnimating, setIsAnimating] = useState(false);

  // Tricky pairs & Mora / IME state
  const [trickyIdx, setTrickyIdx] = useState(0);
  const [trickyFeedback, setTrickyFeedback] = useState<string | null>(null);
  const [imeInput, setImeInput] = useState('');

  useEffect(() => {
    setSelectedIndex(0);
  }, [script, category]);

  useEffect(() => {
    let cancelled = false;
    setSvgPaths([]);
    setActiveStrokeIdx(-1);
    if (!current) return;

    fetch(`/kanjivg/${current.kanjivgHex}.svg`)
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
  }, [current?.kanjivgHex]);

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
              Hiragana & Katakana Writing Studio ({totalDone} / 104)
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 mt-1">
              Practice all 104 characters with animated stroke order, 3-box progressive tracing, Marugoto-style native audio vocabulary, and printable A4 worksheets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Script Toggle */}
            <div className="flex bg-stone-100 p-1 rounded-xl border border-stone-200">
              {(['hiragana', 'katakana'] as KanaScript[]).map((sc) => (
                <button
                  key={sc}
                  onClick={() => setScript(sc)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                    script === sc ? 'bg-[#1B2A4A] text-white' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {sc === 'hiragana' ? 'ひらがな Hiragana' : 'カタカナ Katakana'}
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
      </div>

      {/* MODE 1: 3-BOX WRITING STUDIO + MARUGOTO AUDIO */}
      {studioMode === 'write' && current && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left: Character & Stroke Order + Marugoto Vocabulary */}
          <div className="bg-white rounded-2xl border border-stone-200/80 p-5 space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase text-stone-400">Active Character</div>
                <div className="flex items-baseline gap-3 mt-1">
                  <span className="text-5xl font-serif font-bold text-stone-900" lang="ja">{current.char}</span>
                  <span className="text-xl font-mono font-bold text-indigo-800">{current.romaji}</span>
                </div>
                <p className="text-xs text-stone-600 mt-2">{current.pronunciationTip}</p>
              </div>
              <button
                onClick={() => void playJapaneseAudio(current.char, 0.85, voice)}
                className="p-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 cursor-pointer"
                title="Play native pronunciation"
              >
                <Volume2 className="w-5 h-5" />
              </button>
            </div>

            {/* KanjiVG Animated Stroke Preview */}
            <div className="p-4 rounded-xl bg-[#FAF9F6] border border-stone-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-700">
                  Stroke Order ({svgPaths.length || current.strokeCount} strokes)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handlePlayStrokeAnimation}
                    disabled={isAnimating || svgPaths.length === 0}
                    className="px-2.5 py-1 rounded-lg bg-[#1B2A4A] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <Play className="w-3 h-3" /> Play
                  </button>
                  <button
                    onClick={() => setActiveStrokeIdx(-1)}
                    className="p-1 rounded-lg border border-stone-200 bg-white text-stone-600 cursor-pointer"
                    title="Reset stroke view"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="w-36 h-36 mx-auto bg-white rounded-xl border border-stone-200 relative flex items-center justify-center">
                {svgPaths.length > 0 ? (
                  <svg viewBox="0 0 109 109" className="w-32 h-32">
                    <line x1="54.5" y1="0" x2="54.5" y2="109" stroke="#e7e5e4" strokeDasharray="3,3" />
                    <line x1="0" y1="54.5" x2="109" y2="54.5" stroke="#e7e5e4" strokeDasharray="3,3" />
                    {svgPaths.map((d, idx) => (
                      <path
                        key={idx}
                        d={d}
                        fill="none"
                        stroke={
                          activeStrokeIdx === -1
                            ? '#1B2A4A'
                            : idx < activeStrokeIdx
                            ? '#57534e'
                            : idx === activeStrokeIdx
                            ? '#C83E37'
                            : '#e7e5e4'
                        }
                        strokeWidth={idx === activeStrokeIdx ? 4.5 : 3.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ))}
                  </svg>
                ) : (
                  <span className="text-7xl font-serif text-stone-900" lang="ja">{current.char}</span>
                )}
              </div>

              {svgPaths.length > 0 ? (
                <div className="flex flex-wrap justify-center gap-1">
                  {svgPaths.map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => setActiveStrokeIdx(idx)}
                      className={`w-6 h-6 rounded-md text-[11px] font-mono font-bold cursor-pointer ${
                        activeStrokeIdx === idx
                          ? 'bg-[#C83E37] text-white'
                          : 'bg-white border border-stone-200 text-stone-700'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[10px] text-center text-stone-400">
                  Run <code className="font-mono">npm run sync:kanjivg</code> to load vector stroke animations offline.
                </p>
              )}
              <p className="text-[10px] text-center text-stone-400">
                Stroke order data: KanjiVG © Ulrich Apel, CC BY-SA 3.0
              </p>
            </div>

            {/* Marugoto-Style Vocabulary Words */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase text-stone-400">Marugoto-Style Vocabulary (Tap to Listen)</div>
              {current.examples.map((ex) => (
                <button
                  key={ex.jp}
                  onClick={() => void playJapaneseAudio(ex.jp, 0.88, voice)}
                  className="w-full p-2.5 rounded-xl border border-stone-200 hover:border-indigo-400 hover:bg-indigo-50/40 flex items-center justify-between text-left cursor-pointer transition-colors"
                >
                  <div>
                    <div className="text-sm font-bold text-stone-900" lang="ja">{ex.jp}</div>
                    <div className="text-[11px] text-stone-500">
                      <span className="font-mono text-indigo-700">{ex.romaji}</span> · {ex.en}
                    </div>
                  </div>
                  <Volume2 className="w-4 h-4 text-indigo-600 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Right: 3-Box Progressive Tracing Canvas + Row Matrix */}
          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white rounded-2xl border border-stone-200/80 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-stone-900">
                    {wordWritingMode ? `Word Writing Practice: ${activeWord}` : 'Write the character 3 times'}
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

              <div className="grid grid-cols-3 gap-3 sm:gap-4">
                <TraceBox guideChar={wordChars[0] || current.char} guideOpacity={0.26} label="1 · Guide" clearSignal={clearSignal} />
                <TraceBox guideChar={wordChars[1] || current.char} guideOpacity={0.12} label="2 · Light" clearSignal={clearSignal} />
                <TraceBox guideChar={wordChars[2] || current.char} guideOpacity={wordWritingMode ? 0.12 : 0} label={wordWritingMode ? '3 · Word' : '3 · Memory'} clearSignal={clearSignal} />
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
        </div>
      )}

      {/* MODE 2: TRICKY LOOKALIKE PAIRS DRILL */}
      {studioMode === 'tricky' && (() => {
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
      {studioMode === 'mora-ime' && (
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
