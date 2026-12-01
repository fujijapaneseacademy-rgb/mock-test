import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { JLPTLevel, SRSCard } from '../types';
import { kanjiStudyList } from '../data/studyMaterialsData';
import { jlptReadinessGuides } from '../data/jlptReadinessData';
import { initialSRSCards } from '../data/srsCardsData';
import { playJapaneseAudio, stopJapaneseAudio, playPitchContour } from '../utils/audioSpeech';
import { sanitizeRubyHtml } from '../utils/sanitizeRuby';
import { GrammarReferenceView } from './GrammarReferenceView';
import { KanjiTraceView } from './KanjiTraceView';
import { KanjiStrokeAnimator } from './KanjiStrokeAnimator';

interface StudyDeckViewProps {
  selectedLevel: JLPTLevel;
  onSelectLevel: (lvl: JLPTLevel) => void;
  onStartSRS: () => void;
  onStartExam: () => void;
  onOpenGenerator?: () => void;
  initialSubView?: StudySubView;
  initialKanji?: string;
}

export type StudySubView = 'grammar' | 'vocab' | 'kanji' | 'animation' | 'trace' | 'strategy';

export const StudyDeckView: React.FC<StudyDeckViewProps> = ({
  selectedLevel,
  onSelectLevel,
  onStartSRS,
  onStartExam,
  onOpenGenerator,
  initialSubView = 'grammar',
  initialKanji,
}) => {
  const [activeCategory, setActiveCategory] = useState<StudySubView>(initialSubView);
  const [selectedTraceKanji, setSelectedTraceKanji] = useState<string | undefined>(initialKanji);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Audio Playback Controller state
  const [audioSpeed, setAudioSpeed] = useState<number>(0.75); // 0.75x learner default
  const [repeatMode, setRepeatMode] = useState<'1x' | '2x'>('1x');
  const [showFurigana, setShowFurigana] = useState<boolean>(true);
  const [currentPlayingText, setCurrentPlayingText] = useState<string | null>(null);
  const [isAudioBusy, setIsAudioBusy] = useState<boolean>(false);

  // Approved Research Engine Vocabulary & Kanji additions
  const [approvedVocab, setApprovedVocab] = useState<SRSCard[]>([]);
  const [approvedKanji, setApprovedKanji] = useState<typeof kanjiStudyList>([]);

  useEffect(() => {
    fetch('/api/intelligence/libraries')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        if (Array.isArray(data.vocabulary)) {
          const mappedVocab: SRSCard[] = data.vocabulary
            .filter((v: any) => v.approvalStatus === 'approved')
            .map((v: any) => ({
              id: `res-v-${v.id}`,
              level: v.jlptLevel || 'N5',
              category: 'vocabulary',
              term: v.term,
              reading: v.reading || v.term,
              romaji: v.romaji || '',
              meaning: v.meaning,
              pitchAccent: v.pitchAccent || '[0]',
              partOfSpeech: v.partOfSpeech || 'noun',
              exampleJp: v.exampleJp || '',
              exampleFurigana: v.exampleJp || '',
              exampleEn: v.exampleEn || '',
              interval: 1,
              repetition: 0,
              easeFactor: 2.5,
              dueDate: new Date().toISOString(),
              lastReviewed: null,
              state: 'new',
            }));
          setApprovedVocab(mappedVocab);
        }
        if (Array.isArray(data.kanji)) {
          const mappedKanji = data.kanji
            .filter((k: any) => k.approvalStatus === 'approved')
            .map((k: any) => ({
              id: `res-k-${k.id}`,
              level: k.jlptLevel || 'N5',
              kanji: k.kanji,
              onyomi: k.onyomi || '',
              kunyomi: k.kunyomi || '',
              meaning: k.meaning,
              strokes: k.strokes || 5,
              radical: k.radical || '',
              examples: k.examples || [],
            }));
          setApprovedKanji(mappedKanji);
        }
      })
      .catch(() => {});
  }, []);

  const levels: JLPTLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];
  const speedOptions = [
    { value: 0.5, label: '0.5x', desc: 'Slow breakdown' },
    { value: 0.75, label: '0.75x', desc: 'Learner pace' },
    { value: 1.0, label: '1.0x', desc: 'Natural native' },
    { value: 1.25, label: '1.25x', desc: 'Speed challenge' },
    { value: 1.5, label: '1.5x', desc: 'Rapid native' },
  ];

  // Sound playback with speed and optional 2x repeat for ear training
  const handlePronounceWithController = useCallback(
    async (text: string) => {
      if (isAudioBusy) {
        stopJapaneseAudio();
      }
      setIsAudioBusy(true);
      setCurrentPlayingText(text);

      await playJapaneseAudio(text, audioSpeed);

      if (repeatMode === '2x') {
        await new Promise((res) => setTimeout(res, 350));
        await playJapaneseAudio(text, audioSpeed);
      }

      setIsAudioBusy(false);
      setCurrentPlayingText(null);
    },
    [audioSpeed, repeatMode, isAudioBusy]
  );

  // Stop active playback
  const handleStopAudio = () => {
    stopJapaneseAudio();
    setIsAudioBusy(false);
    setCurrentPlayingText(null);
  };

  // Quick voice test
  const handleTestAudio = () => {
    handlePronounceWithController('日本語の勉強を始めましょう。富士アカデミーへようこそ。');
  };

  // Filter Kanji list (static + approved research additions)
  const filteredKanji = useMemo(() => {
    const existingSet = new Set(kanjiStudyList.map((k) => k.kanji));
    const merged = [...kanjiStudyList, ...approvedKanji.filter((k) => !existingSet.has(k.kanji))];
    return merged.filter(
      (k) =>
        k.level === selectedLevel &&
        (searchQuery === '' ||
          k.kanji.includes(searchQuery) ||
          k.meaning.toLowerCase().includes(searchQuery.toLowerCase()) ||
          k.onyomi.toLowerCase().includes(searchQuery.toLowerCase()) ||
          k.kunyomi.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [selectedLevel, searchQuery, approvedKanji]);

  // Filter Vocabulary cards for current level (static + approved research additions)
  const filteredVocabCards = useMemo(() => {
    const existingSet = new Set(initialSRSCards.map((c) => c.term));
    const merged = [...initialSRSCards, ...approvedVocab.filter((c) => !existingSet.has(c.term))];
    return merged.filter(
      (card: SRSCard) =>
        card.level === selectedLevel &&
        (searchQuery === '' ||
          card.term.includes(searchQuery) ||
          card.reading.includes(searchQuery) ||
          card.romaji.toLowerCase().includes(searchQuery.toLowerCase()) ||
          card.meaning.toLowerCase().includes(searchQuery.toLowerCase()) ||
          card.exampleJp.includes(searchQuery) ||
          card.exampleEn.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [selectedLevel, searchQuery, approvedVocab]);

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Header & Level Selector */}
      <div className="bg-white rounded-xl border border-stone-200 p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-stone-500 font-medium">
            <span>Fuji Curriculum Library</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-red-600">JLPT {selectedLevel} Track</span>
            <span aria-hidden="true">·</span>
            <span>All Proficiency Tiers</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-stone-900 tracking-tight">
            Study Materials & Reference Deck
          </h1>
          <p className="text-xs sm:text-sm text-stone-600">
            Authoritative linguistic reference, categorized grammar lookups, audio vocabulary decks, and kanji stroke mastery.
          </p>
        </div>

        {/* Level Switcher in Header */}
        <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-lg border border-stone-200">
          {levels.map((lvl) => (
            <button
              key={lvl}
              onClick={() => onSelectLevel(lvl)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                selectedLevel === lvl
                  ? 'bg-stone-900 text-white shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      {/* AUDIO PLAYBACK CONTROLLER BAR (Interactive Speed & Pronunciation Deck) */}
      <div className="bg-stone-900 text-stone-100 rounded-xl p-4 sm:p-5 border border-stone-800 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-red-500"></span>
            <span className="font-semibold text-stone-200 tracking-wide uppercase text-[11px]">
              Audio Playback Controller
            </span>
            <span aria-hidden="true" className="text-stone-700">·</span>
            <span className="text-stone-400">Listening Speed & Pronunciation Engine</span>
          </div>

          {/* Active status & Test audio */}
          <div className="flex items-center gap-2">
            {isAudioBusy && (
              <span className="text-amber-400 text-xs font-medium flex items-center gap-1.5 animate-pulse">
                <span>🔊 Playing ({audioSpeed}x)</span>
                <button
                  onClick={handleStopAudio}
                  className="px-2 py-0.5 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded text-[11px] cursor-pointer"
                >
                  Stop ⏹
                </button>
              </span>
            )}

            <button
              onClick={handleTestAudio}
              className="px-3 py-1 text-xs font-semibold bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
              title="Test current audio speed with a sample phrase"
            >
              <span>🔊</span>
              <span>Test Voice ({audioSpeed}x)</span>
            </button>
          </div>
        </div>

        {/* Speed Controls & Mode Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-stone-800 text-xs">
          {/* Speed Toggle Chips */}
          <div className="flex items-center gap-1.5">
            <span className="text-stone-400 text-[11px] font-medium mr-1">Playback Speed:</span>
            <div className="flex items-center bg-stone-800 p-0.5 rounded-lg border border-stone-700">
              {speedOptions.map((opt) => {
                const isActive = audioSpeed === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => setAudioSpeed(opt.value)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-stone-400 hover:text-stone-200 hover:bg-stone-700/50'
                    }`}
                    title={`${opt.label} - ${opt.desc}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-stone-500 hidden md:inline ml-1 font-mono">
              ({speedOptions.find((s) => s.value === audioSpeed)?.desc})
            </span>
          </div>

          {/* Repeat mode & Furigana toggles */}
          <div className="flex items-center gap-2">
            {/* Repeat Mode */}
            <div className="flex items-center bg-stone-800 p-0.5 rounded-lg border border-stone-700">
              <button
                onClick={() => setRepeatMode('1x')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  repeatMode === '1x' ? 'bg-stone-700 text-white font-semibold' : 'text-stone-400'
                }`}
                title="Play pronunciation once"
              >
                1x Play
              </button>
              <button
                onClick={() => setRepeatMode('2x')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  repeatMode === '2x' ? 'bg-indigo-600 text-white font-semibold' : 'text-stone-400'
                }`}
                title="Play pronunciation twice for ear training"
              >
                2x Repeat Loop
              </button>
            </div>

            {/* Furigana Toggle */}
            <button
              onClick={() => setShowFurigana((prev) => !prev)}
              className={`px-3 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                showFurigana
                  ? 'bg-stone-800 border-stone-700 text-stone-200'
                  : 'bg-stone-900 border-stone-800 text-stone-500'
              }`}
              title="Toggle Japanese reading ruby tags"
            >
              Furigana: {showFurigana ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Live Audio Feedback subtitle if text playing */}
        {currentPlayingText && (
          <div className="text-[11px] text-stone-400 font-mono truncate bg-stone-950/60 p-2 rounded border border-stone-800/80">
            Now Speaking: "{currentPlayingText}"
          </div>
        )}
      </div>

      {/* Sub-view Navigation Tabs */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        {/* Sub-view Interactive Tabs */}
        <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-lg border border-stone-200">
          <button
            onClick={() => setActiveCategory('grammar')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeCategory === 'grammar'
                ? 'bg-white text-stone-900 font-semibold shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Grammar Reference (文法)
          </button>
          <button
            onClick={() => setActiveCategory('vocab')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeCategory === 'vocab'
                ? 'bg-white text-stone-900 font-semibold shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Vocabulary Cards (語彙)
          </button>
          <button
            onClick={() => setActiveCategory('kanji')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeCategory === 'kanji'
                ? 'bg-white text-stone-900 font-semibold shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Essential Kanji (漢字)
          </button>
          <button
            onClick={() => setActiveCategory('animation')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeCategory === 'animation'
                ? 'bg-white text-stone-900 font-semibold shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Stroke Animator 🎬 (筆順動画)
          </button>
          <button
            onClick={() => {
              setSelectedTraceKanji(undefined);
              setActiveCategory('trace');
            }}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeCategory === 'trace'
                ? 'bg-white text-stone-900 font-semibold shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Kanji Tracing ✍️ (筆順)
          </button>
          <button
            onClick={() => setActiveCategory('strategy')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeCategory === 'strategy'
                ? 'bg-white text-stone-900 font-semibold shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Exam Strategy & Timing
          </button>
        </div>

        {/* Search input for Vocab and Kanji sub-views */}
        {(activeCategory === 'vocab' || activeCategory === 'kanji') && (
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${activeCategory === 'vocab' ? 'words, kana, english...' : 'kanji, on\'yomi, meaning...'}`}
              className="w-full sm:w-64 px-3.5 py-2 text-xs bg-white rounded-lg border border-stone-200 focus:outline-none focus:border-stone-400 placeholder:text-stone-400"
            />
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* SUB-VIEW 1: GRAMMAR REFERENCE VIEW                       */}
      {/* ======================================================== */}
      {activeCategory === 'grammar' && (
        <GrammarReferenceView
          initialLevel={selectedLevel}
          audioSpeed={audioSpeed}
          onSelectLevel={onSelectLevel}
          onStartSRS={onStartSRS}
          onStartExam={onStartExam}
        />
      )}

      {/* ======================================================== */}
      {/* SUB-VIEW 2: VOCABULARY & AUDIO CARDS                     */}
      {/* ======================================================== */}
      {activeCategory === 'vocab' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-stone-500 px-1">
            <div className="flex items-center gap-2">
              <span>JLPT {selectedLevel} Vocabulary Deck</span>
              <span aria-hidden="true">·</span>
              <span>Audio Speed: <strong className="text-stone-900 font-mono">{audioSpeed}x</strong></span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{filteredVocabCards.length} Cards</span>
            </div>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="text-stone-600 hover:text-stone-900 font-semibold cursor-pointer"
              >
                Clear Search
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredVocabCards.length === 0 ? (
              <div className="col-span-2 text-center py-12 bg-white rounded-xl border border-stone-200 text-xs text-stone-500">
                No vocabulary cards found matching "{searchQuery}" in JLPT {selectedLevel}.
              </div>
            ) : (
              filteredVocabCards.map((card: SRSCard) => (
                <div
                  key={card.id}
                  className="bg-white p-5 rounded-xl border border-stone-200 space-y-3.5 shadow-xs hover:border-stone-300 transition-all flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    {/* Level & Pitch Accent */}
                    <div className="flex items-center justify-between text-xs text-stone-500">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-red-600">JLPT {card.level}</span>
                        <span aria-hidden="true">·</span>
                        <span>{card.partOfSpeech}</span>
                      </div>

                      {/* Pitch Accent Trigger */}
                      <button
                        onClick={() => playPitchContour(card.pitchAccent)}
                        className="text-indigo-900 hover:text-indigo-700 font-mono text-[11px] cursor-pointer flex items-center gap-1 group"
                        title="Click to play pitch accent frequency contour"
                      >
                        <span>{card.pitchAccent}</span>
                        <span className="text-xs group-hover:underline">♫</span>
                      </button>
                    </div>

                    {/* Word Display with Furigana */}
                    <div className="flex items-baseline justify-between gap-3">
                      <div>
                        <div className="text-2xl sm:text-3xl font-bold text-stone-900 font-sans tracking-tight">
                          {showFurigana && card.reading !== card.term ? (
                            <ruby>
                              {card.term}
                              <rt className="text-xs font-normal text-stone-500">
                                {card.reading}
                              </rt>
                            </ruby>
                          ) : (
                            card.term
                          )}
                        </div>
                        <div className="text-xs text-stone-500 font-mono mt-0.5">{card.romaji}</div>
                      </div>

                      {/* Main Audio Pronunciation Check Button */}
                      <button
                        onClick={() => handlePronounceWithController(card.term)}
                        className="px-3 py-1.5 text-xs font-semibold text-indigo-950 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                        title={`Check pronunciation at ${audioSpeed}x`}
                      >
                        <span>🔊</span>
                        <span>Check ({audioSpeed}x)</span>
                      </button>
                    </div>

                    {/* Meaning */}
                    <div className="text-sm font-semibold text-stone-900">
                      {card.meaning}
                    </div>

                    {/* Example Sentence with Audio */}
                    <div className="bg-stone-50 rounded-lg p-3 border border-stone-200/70 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-stone-500">Example Context:</span>
                        <button
                          onClick={() => handlePronounceWithController(card.exampleJp)}
                          className="text-indigo-900 hover:underline font-semibold cursor-pointer"
                        >
                          🔊 Listen Sentence ({audioSpeed}x)
                        </button>
                      </div>

                      <div
                        className="text-sm text-stone-900 font-sans leading-relaxed"
                        dangerouslySetInnerHTML={{
                          __html: sanitizeRubyHtml(
                            showFurigana ? card.exampleFurigana : card.exampleJp
                          ),
                        }}
                      />
                      <div className="text-stone-600 leading-relaxed">
                        {card.exampleEn}
                      </div>
                    </div>

                    {/* Mnemonic / Study Note */}
                    {card.mnemonic && (
                      <div className="text-[11px] text-amber-900 bg-amber-50/60 p-2 rounded border border-amber-200/50">
                        <span className="font-semibold">Mnemonic: </span>
                        {card.mnemonic}
                      </div>
                    )}
                  </div>

                  {/* Card Bottom: Quick slow breakdown option */}
                  <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs text-stone-500">
                    <button
                      onClick={() => playJapaneseAudio(card.term, 0.5)}
                      className="text-stone-600 hover:text-stone-900 text-[11px] cursor-pointer"
                      title="Isolate syllable audio at 0.5x ultra-slow"
                    >
                      Slow Syllable Check (0.5x)
                    </button>

                    <button
                      onClick={onStartSRS}
                      className="text-indigo-900 hover:underline text-[11px] font-semibold cursor-pointer"
                    >
                      Review in SRS Queue →
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUB-VIEW 3: ESSENTIAL KANJI (漢字)                       */}
      {/* ======================================================== */}
      {activeCategory === 'kanji' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredKanji.length === 0 ? (
            <div className="col-span-2 text-center py-12 bg-white rounded-xl border border-stone-200 text-xs text-stone-500">
              No kanji items found matching "{searchQuery}" in JLPT {selectedLevel}.
            </div>
          ) : (
            filteredKanji.map((item) => (
              <div
                key={item.id}
                className="bg-white p-5 rounded-xl border border-stone-200 space-y-3 shadow-xs hover:border-stone-300 transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 bg-stone-100 border border-stone-200 rounded-xl flex items-center justify-center text-3xl font-bold font-sans text-stone-900">
                      {item.kanji}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-stone-900">{item.meaning}</h3>
                      <div className="text-xs text-stone-500 mt-0.5">
                        {item.strokes} strokes · Radical: {item.radical}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-red-600">JLPT {item.level}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                  <div className="bg-stone-50 p-2 rounded border border-stone-200">
                    <span className="text-stone-500 block text-[10px] font-semibold">ON'YOMI</span>
                    <span className="font-mono font-medium text-stone-800">{item.onyomi}</span>
                  </div>
                  <div className="bg-stone-50 p-2 rounded border border-stone-200">
                    <span className="text-stone-500 block text-[10px] font-semibold">KUN'YOMI</span>
                    <span className="font-mono font-medium text-stone-800">{item.kunyomi}</span>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-semibold text-stone-500">
                    Compound Vocabulary (Audio Check at {audioSpeed}x):
                  </div>
                  <div className="space-y-1 text-xs">
                    {item.examples.map((ex, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between p-1.5 rounded bg-stone-50 border border-stone-100"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-stone-900">{ex.word}</span>
                          <span className="font-mono text-stone-500">[{ex.reading}]</span>
                          <span className="text-stone-600">· {ex.meaning}</span>
                        </div>
                        <button
                          onClick={() => handlePronounceWithController(ex.word)}
                          className="text-stone-600 hover:text-indigo-900 cursor-pointer p-1"
                          title={`Listen to ${ex.word} at ${audioSpeed}x`}
                        >
                          🔊
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Stroke Animation, Practice Tracing & Audio Actions */}
                <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setSelectedTraceKanji(item.kanji);
                        setActiveCategory('animation');
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-950 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer"
                      title={`View stroke order animation for ${item.kanji}`}
                    >
                      <span>🎬 Stroke Animation</span>
                      <span className="font-mono text-[10px] opacity-80">({item.strokes}画)</span>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedTraceKanji(item.kanji);
                        setActiveCategory('trace');
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg transition-colors cursor-pointer"
                      title={`Interactive canvas drawing for ${item.kanji}`}
                    >
                      <span>✍️ Practice Drawing</span>
                    </button>
                  </div>

                  <button
                    onClick={() => handlePronounceWithController(item.kanji)}
                    className="text-stone-500 hover:text-stone-800 text-[11px] cursor-pointer"
                  >
                    Pronounce 🔊
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* SUB-VIEW 4: SVG KANJI STROKE ORDER ANIMATOR              */}
      {/* ======================================================== */}
      {activeCategory === 'animation' && (
        <KanjiStrokeAnimator
          initialLevel={selectedLevel}
          selectedKanjiChar={selectedTraceKanji}
          onSelectKanjiForTrace={(kanji) => {
            setSelectedTraceKanji(kanji);
            setActiveCategory('trace');
          }}
          onSelectLevel={onSelectLevel}
        />
      )}

      {/* ======================================================== */}
      {/* SUB-VIEW 5: EXAM STRATEGY & READINESS BLUEPRINT          */}
      {/* ======================================================== */}
      {activeCategory === 'strategy' && (() => {
        const readiness = jlptReadinessGuides[selectedLevel];
        return (
          <div className="space-y-6 bg-white p-6 sm:p-8 rounded-xl border border-stone-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-indigo-900 uppercase tracking-wider">
                  {readiness.japaneseName} · {readiness.cefrEquivalent}
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-stone-900">
                  {readiness.title} — Official Readiness Blueprint
                </h2>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-3xl">
                  {readiness.description}
                </p>
              </div>
              <div className="shrink-0 p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs font-mono">
                <div className="text-stone-500">Passing Score</div>
                <div className="font-bold text-emerald-700 text-sm">
                  {readiness.passingScore} / {readiness.maxScore} pts
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              {readiness.sectionPacing.map((sec, idx) => (
                <div key={idx} className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-indigo-900">0{idx + 1}. {sec.sectionTitle}</span>
                    <span className="font-mono font-bold text-stone-700">{sec.officialMinutes}m</span>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">{sec.focusTips}</p>
                  <div className="text-[10px] font-mono text-stone-500 pt-1 border-t border-stone-200/70">
                    Cutoff: {sec.cutoffPoints}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-200/70 space-y-2">
                <h3 className="text-xs font-bold text-indigo-950 uppercase tracking-wider">
                  High-Yield {selectedLevel} Exam Topics
                </h3>
                <ul className="space-y-1.5 text-xs text-stone-700">
                  {readiness.highYieldTopics.map((topic, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="text-indigo-700 font-bold">•</span>
                      <span>{topic}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200/70 space-y-2">
                <h3 className="text-xs font-bold text-amber-950 uppercase tracking-wider">
                  Common {selectedLevel} Exam Traps to Avoid
                </h3>
                <ul className="space-y-1.5 text-xs text-stone-700">
                  {readiness.commonExamTraps.map((trap, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="text-amber-700 font-bold">•</span>
                      <span>{trap}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap gap-3">
              {onOpenGenerator && (
                <button
                  onClick={onOpenGenerator}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg transition-colors cursor-pointer"
                >
                  ✨ Generate Custom JLPT {selectedLevel} Mock Exam
                </button>
              )}
              <button
                onClick={onStartExam}
                className="px-5 py-2.5 text-xs font-semibold text-stone-900 bg-stone-100 hover:bg-stone-200 border border-stone-300 rounded-lg transition-colors cursor-pointer"
              >
                Take Standard JLPT {selectedLevel} Mock Exam
              </button>
              <button
                onClick={onStartSRS}
                className="px-5 py-2.5 text-xs font-semibold text-stone-800 bg-white hover:bg-stone-50 border border-stone-200 rounded-lg transition-colors cursor-pointer"
              >
                Review in Spaced Repetition Decks
              </button>
            </div>
          </div>
        );
      })()}

      {/* ======================================================== */}
      {/* SUB-VIEW 5: INTERACTIVE KANJI TRACING DOJO               */}
      {/* ======================================================== */}
      {activeCategory === 'trace' && (
        <KanjiTraceView
          initialLevel={selectedLevel}
          initialKanji={selectedTraceKanji}
          onSelectLevel={onSelectLevel}
          onBack={() => setActiveCategory('kanji')}
          onViewAnimation={(kanji) => {
            setSelectedTraceKanji(kanji);
            setActiveCategory('animation');
          }}
        />
      )}
    </div>
  );
};
