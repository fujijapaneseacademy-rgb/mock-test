import React, { useState, useRef, useEffect, useCallback } from 'react';
import { JLPTLevel } from '../types';
import { traceableKanjiList, TraceableKanji, KanjiStroke, StrokePoint } from '../data/kanjiStrokeData';
import { playJapaneseAudio } from '../utils/audioSpeech';

interface KanjiTraceViewProps {
  initialLevel?: JLPTLevel;
  initialKanji?: string;
  onSelectLevel?: (lvl: JLPTLevel) => void;
  onBack?: () => void;
  onViewAnimation?: (kanji: string) => void;
}

type GuideMode = 'trace' | 'hint' | 'freehand';
type BrushSize = 'fine' | 'medium' | 'calligraphy';

interface FeedbackMessage {
  text: string;
  type: 'success' | 'warning' | 'error' | 'info';
  timestamp: number;
}

export const KanjiTraceView: React.FC<KanjiTraceViewProps> = ({
  initialLevel = 'N5',
  initialKanji,
  onSelectLevel,
  onBack,
  onViewAnimation,
}) => {
  const [selectedLevel, setSelectedLevel] = useState<JLPTLevel | 'ALL'>(initialLevel || 'N5');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selected Kanji
  const [selectedKanjiId, setSelectedKanjiId] = useState<string>(() => {
    if (initialKanji) {
      const match = traceableKanjiList.find((k) => k.kanji === initialKanji);
      if (match) return match.id;
    }
    const defaultLevelMatch = traceableKanjiList.find((k) => k.level === initialLevel);
    return defaultLevelMatch ? defaultLevelMatch.id : traceableKanjiList[0].id;
  });

  const activeKanji = traceableKanjiList.find((k) => k.id === selectedKanjiId) || traceableKanjiList[0];

  // Tracing states
  const [currentStrokeIndex, setCurrentStrokeIndex] = useState<number>(0);
  const [completedStrokes, setCompletedStrokes] = useState<StrokePoint[][]>([]);
  const [guideMode, setGuideMode] = useState<GuideMode>('trace');
  const [brushSize, setBrushSize] = useState<BrushSize>('medium');
  const [feedback, setFeedback] = useState<FeedbackMessage>({
    text: `Start with Stroke 1: ${activeKanji.strokes[0]?.name || ''}`,
    type: 'info',
    timestamp: Date.now(),
  });
  const [isCompleted, setIsCompleted] = useState<boolean>(false);
  const [strokeMistakesCount, setStrokeMistakesCount] = useState<number>(0);

  // Animation player state
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [animatedStrokeIndex, setAnimatedStrokeIndex] = useState<number>(-1);
  const animationTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Canvas refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const currentPathRef = useRef<StrokePoint[]>([]);

  // Sound feedback synthesizer
  const playSound = useCallback((type: 'correct' | 'wrong' | 'complete') => {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (type === 'correct') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
      } else if (type === 'wrong') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(220, ctx.currentTime);
        osc.frequency.setValueAtTime(175, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.22);
      } else if (type === 'complete') {
        const freqs = [523.25, 659.25, 783.99, 1046.5];
        freqs.forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, ctx.currentTime + idx * 0.08);
          gain.gain.setValueAtTime(0.14, ctx.currentTime + idx * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.08 + 0.35);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + idx * 0.08);
          osc.stop(ctx.currentTime + idx * 0.08 + 0.35);
        });
      }
    } catch {
      // Audio autoplay policy fallback
    }
  }, []);

  // Filter available kanji
  const filteredKanjiList = traceableKanjiList.filter((k) => {
    const levelMatch = selectedLevel === 'ALL' || k.level === selectedLevel;
    const searchMatch =
      searchQuery === '' ||
      k.kanji.includes(searchQuery) ||
      k.meaning.toLowerCase().includes(searchQuery.toLowerCase()) ||
      k.onyomi.toLowerCase().includes(searchQuery.toLowerCase()) ||
      k.kunyomi.toLowerCase().includes(searchQuery.toLowerCase());
    return levelMatch && searchMatch;
  });

  // Reset tracing state when active kanji changes
  const handleSelectKanji = (id: string) => {
    setSelectedKanjiId(id);
    setCurrentStrokeIndex(0);
    setCompletedStrokes([]);
    setIsCompleted(false);
    setStrokeMistakesCount(0);
    stopAnimation();
    const target = traceableKanjiList.find((k) => k.id === id);
    if (target) {
      setFeedback({
        text: `Ready to trace ${target.kanji}. Stroke 1: ${target.strokes[0]?.name || ''}`,
        type: 'info',
        timestamp: Date.now(),
      });
    }
  };

  // Reset current kanji canvas
  const handleResetCanvas = () => {
    setCurrentStrokeIndex(0);
    setCompletedStrokes([]);
    setIsCompleted(false);
    setStrokeMistakesCount(0);
    stopAnimation();
    setFeedback({
      text: `Canvas reset. Draw Stroke 1: ${activeKanji.strokes[0]?.name}`,
      type: 'info',
      timestamp: Date.now(),
    });
    redrawCanvas();
  };

  // Undo last stroke
  const handleUndoStroke = () => {
    if (currentStrokeIndex > 0) {
      const nextIndex = currentStrokeIndex - 1;
      setCurrentStrokeIndex(nextIndex);
      setCompletedStrokes((prev) => prev.slice(0, nextIndex));
      setIsCompleted(false);
      setFeedback({
        text: `Undid stroke. Next: Stroke ${nextIndex + 1} (${activeKanji.strokes[nextIndex]?.name})`,
        type: 'info',
        timestamp: Date.now(),
      });
    }
  };

  // Stop active animation
  const stopAnimation = () => {
    if (animationTimerRef.current) {
      clearInterval(animationTimerRef.current);
      animationTimerRef.current = null;
    }
    setIsAnimating(false);
    setAnimatedStrokeIndex(-1);
  };

  // Auto-animate the expected stroke in motion when the user draws a stroke wrong
  const triggerWrongStrokeMotion = (strokeIdx: number) => {
    if (animationTimerRef.current) {
      clearInterval(animationTimerRef.current);
      animationTimerRef.current = null;
    }
    setIsAnimating(true);
    setAnimatedStrokeIndex(strokeIdx);
    setTimeout(() => {
      setIsAnimating(false);
      setAnimatedStrokeIndex(-1);
    }, 1150);
  };

  // Start animated stroke order playback
  const handlePlayStrokeAnimation = () => {
    if (isAnimating) {
      stopAnimation();
      return;
    }
    setIsAnimating(true);
    setAnimatedStrokeIndex(0);

    let current = 0;
    const total = activeKanji.strokes.length;

    if (animationTimerRef.current) clearInterval(animationTimerRef.current);

    animationTimerRef.current = setInterval(() => {
      current++;
      if (current >= total) {
        if (animationTimerRef.current) clearInterval(animationTimerRef.current);
        setTimeout(() => {
          setIsAnimating(false);
          setAnimatedStrokeIndex(-1);
        }, 800);
      } else {
        setAnimatedStrokeIndex(current);
      }
    }, 700);
  };

  // Get line width based on brush size
  const getLineWidth = (width: number) => {
    const scale = width / 400; // normalize to 400px base
    if (brushSize === 'fine') return 4 * scale;
    if (brushSize === 'calligraphy') return 12 * scale;
    return 7 * scale; // medium default
  };

  // Redraw canvas content
  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;

    // Reset transform to exact DPR scale and clear full CSS bounds
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // 1. Draw Japanese Calligraphy Grid (米字格 Quadrant Guidelines)
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#e7e5e4'; // stone-200

    // Center vertical line
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.moveTo(width / 2, 0);
    ctx.lineTo(width / 2, height);
    ctx.stroke();

    // Center horizontal line
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    // Light diagonals
    ctx.strokeStyle = '#f5f5f4'; // stone-100
    ctx.beginPath();
    ctx.setLineDash([2, 6]);
    ctx.moveTo(0, 0);
    ctx.lineTo(width, height);
    ctx.moveTo(width, 0);
    ctx.lineTo(0, height);
    ctx.stroke();
    ctx.restore();

    // 2. Render Completed User Strokes in Deep Charcoal Calligraphy Ink
    completedStrokes.forEach((stroke) => {
      if (stroke.length < 2) return;
      ctx.save();
      ctx.strokeStyle = '#1e1b4b'; // deep indigo ink
      ctx.fillStyle = '#1e1b4b';
      ctx.lineWidth = getLineWidth(width);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      const firstX = (stroke[0].x / 100) * width;
      const firstY = (stroke[0].y / 100) * height;
      ctx.moveTo(firstX, firstY);

      for (let i = 1; i < stroke.length; i++) {
        const x = (stroke[i].x / 100) * width;
        const y = (stroke[i].y / 100) * height;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    });

    // 3. Render In-progress Current Stroke
    if (currentPathRef.current.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#312e81'; // vibrant indigo
      ctx.lineWidth = getLineWidth(width);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      const firstX = (currentPathRef.current[0].x / 100) * width;
      const firstY = (currentPathRef.current[0].y / 100) * height;
      ctx.moveTo(firstX, firstY);

      for (let i = 1; i < currentPathRef.current.length; i++) {
        const x = (currentPathRef.current[i].x / 100) * width;
        const y = (currentPathRef.current[i].y / 100) * height;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [completedStrokes, brushSize]);

  // Sync canvas dimensions to container with high-DPI scaling
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resizeObserver = new ResizeObserver(() => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      redrawCanvas();
    });

    resizeObserver.observe(canvas);
    return () => resizeObserver.disconnect();
  }, [redrawCanvas]);

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas]);

  // Pointer event helpers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX;
    const clientY = e.clientY;

    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return { x, y };
  };

  // Stroke Order Evaluation
  const validateDrawnStroke = (userPoints: StrokePoint[]) => {
    if (userPoints.length < 3) return;

    const expectedStroke = activeKanji.strokes[currentStrokeIndex];
    if (!expectedStroke) return;

    const userStart = userPoints[0];
    const userEnd = userPoints[userPoints.length - 1];

    // 1. Distance checks
    const startDist = Math.hypot(userStart.x - expectedStroke.startPoint.x, userStart.y - expectedStroke.startPoint.y);
    const endDist = Math.hypot(userEnd.x - expectedStroke.endPoint.x, userEnd.y - expectedStroke.endPoint.y);

    // 2. Vector Direction check
    const expDx = expectedStroke.endPoint.x - expectedStroke.startPoint.x;
    const expDy = expectedStroke.endPoint.y - expectedStroke.startPoint.y;
    const userDx = userEnd.x - userStart.x;
    const userDy = userEnd.y - userStart.y;

    const expMag = Math.hypot(expDx, expDy);
    const userMag = Math.hypot(userDx, userDy);

    let cosineSim = 1;
    if (expMag > 5 && userMag > 5) {
      cosineSim = (expDx * userDx + expDy * userDy) / (expMag * userMag);
    }

    // Check if user drew backwards
    if (cosineSim < -0.3) {
      playSound('wrong');
      setStrokeMistakesCount((c) => c + 1);
      setFeedback({
        text: `Direction reversed! Watch Stroke #${currentStrokeIndex + 1} in motion: ${expectedStroke.directionHint}`,
        type: 'warning',
        timestamp: Date.now(),
      });
      triggerWrongStrokeMotion(currentStrokeIndex);
      return;
    }

    // Compute actual drawn path length in 0..100 coordinates
    let userPathLen = 0;
    for (let i = 1; i < userPoints.length; i++) {
      userPathLen += Math.hypot(
        userPoints[i].x - userPoints[i - 1].x,
        userPoints[i].y - userPoints[i - 1].y
      );
    }

    // Balanced tolerance thresholds (supports short dots/sweeps like 案/唆/富 as well as long strokes)
    const startTolerance = 24;
    const endTolerance = 28;
    const minPathLen = expMag < 14 ? Math.max(3, expMag * 0.35) : Math.max(8, expMag * 0.45);

    const isStartAccurate = startDist <= startTolerance;
    const isEndAccurate = endDist <= endTolerance;
    const isLengthAdequate = userPathLen >= minPathLen;
    const isDirectionValid = expMag <= 14 || cosineSim >= 0.25;

    // Evaluate current expected stroke FIRST so nearby future strokes never hijack a valid stroke
    if (isStartAccurate && isEndAccurate && isLengthAdequate && isDirectionValid) {
      const nextIndex = currentStrokeIndex + 1;
      setCompletedStrokes((prev) => [...prev, userPoints]);
      setCurrentStrokeIndex(nextIndex);

      if (nextIndex >= activeKanji.strokes.length) {
        setIsCompleted(true);
        playSound('complete');
        setFeedback({
          text: `🎉 Excellent! Kanji 「${activeKanji.kanji}」 completed with authentic stroke order!`,
          type: 'success',
          timestamp: Date.now(),
        });
        playJapaneseAudio(activeKanji.kanji, 0.85);
      } else {
        playSound('correct');
        const nextStroke = activeKanji.strokes[nextIndex];
        setFeedback({
          text: `✓ Stroke ${currentStrokeIndex + 1} correct! Next: Stroke ${nextIndex + 1} (${nextStroke.name})`,
          type: 'success',
          timestamp: Date.now(),
        });
      }
      return;
    }

    // Only check out-of-order if the current stroke did NOT match
    let outOfOrderIndex = -1;
    for (let i = 0; i < activeKanji.strokes.length; i++) {
      if (i === currentStrokeIndex) continue;
      const other = activeKanji.strokes[i];
      const otherStartDist = Math.hypot(userStart.x - other.startPoint.x, userStart.y - other.startPoint.y);
      const otherEndDist = Math.hypot(userEnd.x - other.endPoint.x, userEnd.y - other.endPoint.y);
      if (otherStartDist < 16 && otherEndDist < 20) {
        outOfOrderIndex = i;
        break;
      }
    }

    if (outOfOrderIndex !== -1) {
      playSound('wrong');
      setStrokeMistakesCount((c) => c + 1);
      setFeedback({
        text: `Stroke Order Alert! You drew Stroke #${outOfOrderIndex + 1}. Watch Stroke #${
          currentStrokeIndex + 1
        } (${expectedStroke.name}) in motion!`,
        type: 'error',
        timestamp: Date.now(),
      });
      triggerWrongStrokeMotion(currentStrokeIndex);
      return;
    }

    // Inaccurate stroke feedback
    playSound('wrong');
    setStrokeMistakesCount((c) => c + 1);
    setFeedback({
      text: !isStartAccurate
        ? `Start Stroke #${currentStrokeIndex + 1} near the pulsing red circle (${expectedStroke.directionHint}).`
        : !isLengthAdequate || !isEndAccurate
        ? `Follow the full red dashed path to the end of Stroke #${currentStrokeIndex + 1}.`
        : `Try again! Watch Stroke #${currentStrokeIndex + 1} in motion: ${expectedStroke.directionHint}`,
      type: 'warning',
      timestamp: Date.now(),
    });
    triggerWrongStrokeMotion(currentStrokeIndex);
  };

  // Pointer drawing handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isCompleted) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getCanvasPoint(e);
    currentPathRef.current = [pt];
    redrawCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || isCompleted) return;
    const pt = getCanvasPoint(e);
    currentPathRef.current.push(pt);
    redrawCanvas();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture release if not captured
    }

    const points = [...currentPathRef.current];
    currentPathRef.current = [];
    validateDrawnStroke(points);
    redrawCanvas();
  };

  // Accuracy score calculation
  const accuracyScore = Math.max(
    50,
    Math.round(
      (activeKanji.totalStrokes / (activeKanji.totalStrokes + strokeMistakesCount * 0.5)) * 100
    )
  );

  return (
    <div className="space-y-6 pb-16">
      {/* Top Banner & Context Controls */}
      <div className="bg-white rounded-xl border border-stone-200 p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-stone-500 font-medium">
            {onBack && (
              <button
                onClick={onBack}
                className="text-indigo-900 hover:underline font-semibold cursor-pointer mr-1"
              >
                ← Back to Study Deck
              </button>
            )}
            <span>Interactive Calligraphy Dojo</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-red-600">筆順練習 (Stroke Order)</span>
            <span aria-hidden="true">·</span>
            <span>Real-time Vector Feedback</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-stone-900 tracking-tight">
            Kanji Stroke Order Tracing & Practice
          </h1>
          <p className="text-xs sm:text-sm text-stone-600">
            Draw characters directly on the traditional grid. Receive immediate auditory & visual guidance on stroke sequence, direction, and balance.
          </p>
        </div>

        {/* Level Filter & Quick Counter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-lg border border-stone-200 text-xs">
            {(['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'] as const).map((lvl) => (
              <button
                key={lvl}
                onClick={() => {
                  setSelectedLevel(lvl);
                  if (lvl !== 'ALL' && onSelectLevel) onSelectLevel(lvl as JLPTLevel);
                }}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  selectedLevel === lvl
                    ? 'bg-stone-900 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          {onViewAnimation && (
            <button
              onClick={() => onViewAnimation(activeKanji.kanji)}
              className="px-3 py-1.5 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-950 border border-indigo-200 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
              title="Watch SVG stroke order drawing animation"
            >
              <span>🎬 Watch Animation</span>
            </button>
          )}

          <button
            onClick={() => playJapaneseAudio(activeKanji.kanji, 0.85)}
            className="px-3 py-1.5 text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-200 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
            title="Pronounce current kanji"
          >
            <span>🔊</span>
            <span>{activeKanji.kanji} Voice</span>
          </button>
        </div>
      </div>

      {/* Main Interactive Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Kanji Selection Drawer (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-stone-800">Available Kanji Library</span>
              <span className="font-mono text-stone-500 tabular-nums">
                {filteredKanjiList.length} Characters
              </span>
            </div>

            {/* Search filter */}
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search kanji, meaning, reading..."
                className="w-full px-3 py-1.5 text-xs bg-stone-50 rounded-lg border border-stone-200 focus:outline-none focus:border-stone-400 placeholder:text-stone-400"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1.5 text-xs text-stone-400 hover:text-stone-600 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Kanji Card Grid */}
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 gap-2 max-h-[380px] overflow-y-auto pr-1">
              {filteredKanjiList.map((item) => {
                const isSelected = item.id === selectedKanjiId;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelectKanji(item.id)}
                    className={`p-2 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'border-indigo-900 bg-indigo-50/50 shadow-xs ring-1 ring-indigo-900/20'
                        : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <span className="text-2xl font-bold font-sans text-stone-900 leading-none">
                        {item.kanji}
                      </span>
                      <span className="text-[10px] font-semibold text-stone-500 font-mono">
                        {item.totalStrokes}画
                      </span>
                    </div>
                    <div className="mt-2">
                      <div className="text-[11px] font-medium text-stone-800 truncate" title={item.meaning}>
                        {item.meaning}
                      </div>
                      <div className="text-[10px] text-stone-400 truncate font-mono">
                        {item.onyomi.split(',')[0]}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stroke Rules & Cultural Wisdom Card */}
          <div className="bg-stone-50 rounded-xl border border-stone-200 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
              <span className="w-2 h-2 rounded-full bg-red-600"></span>
              <span>Stroke Order Principles (筆順の原則)</span>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              <strong className="text-stone-800 font-medium">Character Mnemonic: </strong>
              {activeKanji.strokeRulesMnemonic}
            </p>
            {activeKanji.culturalNote && (
              <div className="text-[11px] text-stone-500 bg-white p-2.5 rounded border border-stone-200/80 leading-relaxed">
                <span className="font-semibold text-stone-700">Heritage: </span>
                {activeKanji.culturalNote}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Interactive Canvas Dojo & Feedback (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-xs space-y-4">
            {/* Canvas Header Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-100 text-xs">
              {/* Active Character Identity */}
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-stone-100 border border-stone-200 flex items-center justify-center text-xl font-bold font-sans text-stone-900">
                  {activeKanji.kanji}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-stone-900">{activeKanji.meaning}</span>
                    <span className="text-[11px] font-semibold text-red-600 font-mono">
                      JLPT {activeKanji.level}
                    </span>
                  </div>
                  <div className="text-stone-500 text-[11px] space-x-2">
                    <span>音: {activeKanji.onyomi}</span>
                    <span>·</span>
                    <span>訓: {activeKanji.kunyomi}</span>
                    <span>·</span>
                    <span>部首: {activeKanji.radical}</span>
                  </div>
                </div>
              </div>

              {/* Mode Toggles */}
              <div className="flex items-center gap-2">
                <div className="flex items-center bg-stone-100 p-0.5 rounded-lg border border-stone-200">
                  <button
                    onClick={() => setGuideMode('trace')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      guideMode === 'trace' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                    }`}
                    title="Shows transparent ghost outline and numbered checkpoints"
                  >
                    Ghost Guide
                  </button>
                  <button
                    onClick={() => setGuideMode('hint')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      guideMode === 'hint' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                    }`}
                    title="Shows only starting beacon of next stroke"
                  >
                    Hint Beacon
                  </button>
                  <button
                    onClick={() => setGuideMode('freehand')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      guideMode === 'freehand' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                    }`}
                    title="Clean quadrant grid, tests memory"
                  >
                    Freehand Test
                  </button>
                </div>
              </div>
            </div>

            {/* REAL-TIME FEEDBACK STATUS BAR */}
            <div
              className={`p-3 rounded-lg border flex items-center justify-between gap-3 text-xs transition-colors ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : feedback.type === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : feedback.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-stone-50 border-stone-200 text-stone-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold">
                  {feedback.type === 'success' ? '✓' : feedback.type === 'warning' ? '⚠' : feedback.type === 'error' ? '✕' : 'ℹ'}
                </span>
                <span className="font-medium">{feedback.text}</span>
              </div>

              <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                <span className="text-stone-500">Progress:</span>
                <span className="font-bold text-stone-900">
                  {currentStrokeIndex} / {activeKanji.totalStrokes} Strokes
                </span>
              </div>
            </div>

            {/* THE CANVAS DOJO WRAPPER */}
            <div className="relative w-full aspect-square max-w-[480px] mx-auto bg-[#FFFDF9] rounded-2xl border-2 border-stone-300/80 shadow-inner overflow-hidden select-none touch-none">
              {/* Underlying SVG Guide Layer (Ghost strokes & numbers) */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 100 100"
              >
                {/* 1. Ghost Stroke Outlines in Trace mode */}
                {guideMode === 'trace' &&
                  activeKanji.strokes.map((stroke, i) => {
                    const isPassed = i < currentStrokeIndex;
                    const isCurrent = i === currentStrokeIndex;
                    return (
                      <g key={stroke.number}>
                        <path
                          d={stroke.svgPath}
                          fill="none"
                          stroke={isPassed ? 'transparent' : isCurrent ? '#cbd5e1' : '#f1f5f9'}
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    );
                  })}

                {/* 2. Stroke Animation Playback Layer */}
                {isAnimating &&
                  activeKanji.strokes.map((stroke, i) => {
                    if (i > animatedStrokeIndex) return null;
                    const isLatest = i === animatedStrokeIndex;
                    return (
                      <path
                        key={`anim-${i}`}
                        d={stroke.svgPath}
                        fill="none"
                        stroke={isLatest ? '#dc2626' : '#1e1b4b'}
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={isLatest ? 'fuji-stroke-animate' : ''}
                      />
                    );
                  })}

                {/* 3. Beacon Indicator on Current Stroke Start Point */}
                {!isCompleted && !isAnimating && guideMode !== 'freehand' && (
                  (() => {
                    const nextStroke = activeKanji.strokes[currentStrokeIndex];
                    if (!nextStroke) return null;
                    return (
                      <g>
                        {/* Actual Stroke Path Guide (follows curves & corners accurately instead of a straight diagonal line) */}
                        <path
                          d={nextStroke.svgPath}
                          fill="none"
                          stroke="#ef4444"
                          strokeWidth="2.4"
                          strokeDasharray="3,2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {/* Beacon Pulsing Circle */}
                        <circle
                          cx={nextStroke.startPoint.x}
                          cy={nextStroke.startPoint.y}
                          r="6"
                          fill="#ef4444"
                          fillOpacity="0.25"
                          className="animate-ping"
                        />
                        <circle
                          cx={nextStroke.startPoint.x}
                          cy={nextStroke.startPoint.y}
                          r="4"
                          fill="#dc2626"
                        />
                        <text
                          x={nextStroke.startPoint.x}
                          y={nextStroke.startPoint.y + 1}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill="white"
                          fontSize="3.5"
                          fontWeight="bold"
                        >
                          {currentStrokeIndex + 1}
                        </text>
                      </g>
                    );
                  })()
                )}

                {/* 4. Numbered sequence chips for all strokes in Trace mode */}
                {guideMode === 'trace' &&
                  !isCompleted &&
                  activeKanji.strokes.map((stroke, i) => {
                    if (i < currentStrokeIndex) return null;
                    return (
                      <g key={`num-${i}`}>
                        <circle
                          cx={stroke.startPoint.x}
                          cy={stroke.startPoint.y}
                          r="3"
                          fill={i === currentStrokeIndex ? '#dc2626' : '#94a3b8'}
                        />
                        <text
                          x={stroke.startPoint.x}
                          y={stroke.startPoint.y + 1}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill="white"
                          fontSize="2.5"
                          fontWeight="bold"
                        >
                          {i + 1}
                        </text>
                      </g>
                    );
                  })}
              </svg>

              {/* Interactive Canvas Drawing Surface */}
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="relative z-10 w-full h-full cursor-crosshair touch-none"
              />

              {/* Completion Overlay Celebratory Badge */}
              {isCompleted && (
                <div className="absolute inset-0 z-20 bg-stone-900/80 backdrop-blur-xs flex flex-col items-center justify-center text-center p-6 text-white space-y-3 animate-fade-in">
                  <div className="w-14 h-14 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-3xl font-bold">
                    ✓
                  </div>
                  <div>
                    <h3 className="text-xl font-bold tracking-tight">完成 (Kanji Completed!)</h3>
                    <p className="text-xs text-stone-300 mt-1">
                      {activeKanji.kanji} · {activeKanji.meaning} ({activeKanji.totalStrokes} Strokes)
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-xs font-mono bg-stone-800/80 px-4 py-2 rounded-lg border border-stone-700">
                    <span>Accuracy: <strong className="text-emerald-400">{accuracyScore}%</strong></span>
                    <span>·</span>
                    <span>Mistakes: {strokeMistakesCount}</span>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      onClick={handleResetCanvas}
                      className="px-4 py-2 text-xs font-semibold bg-white text-stone-900 rounded-lg hover:bg-stone-100 transition-colors cursor-pointer"
                    >
                      Practice Again ↺
                    </button>
                    <button
                      onClick={() => {
                        const curIdx = filteredKanjiList.findIndex((k) => k.id === activeKanji.id);
                        const nextKanji = filteredKanjiList[(curIdx + 1) % filteredKanjiList.length];
                        if (nextKanji) handleSelectKanji(nextKanji.id);
                      }}
                      className="px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-500 transition-colors cursor-pointer"
                    >
                      Next Kanji →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Canvas Bottom Action Controls & Calligraphy Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone-100 text-xs">
              {/* Brush Thickness */}
              <div className="flex items-center gap-1.5">
                <span className="text-stone-500 text-[11px] font-medium mr-1">Brush:</span>
                <div className="flex items-center bg-stone-100 p-0.5 rounded-lg border border-stone-200">
                  <button
                    onClick={() => setBrushSize('fine')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      brushSize === 'fine' ? 'bg-white text-stone-900 shadow-xs font-semibold' : 'text-stone-500'
                    }`}
                  >
                    Fine
                  </button>
                  <button
                    onClick={() => setBrushSize('medium')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      brushSize === 'medium' ? 'bg-white text-stone-900 shadow-xs font-semibold' : 'text-stone-500'
                    }`}
                  >
                    Standard
                  </button>
                  <button
                    onClick={() => setBrushSize('calligraphy')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      brushSize === 'calligraphy' ? 'bg-white text-stone-900 shadow-xs font-semibold' : 'text-stone-500'
                    }`}
                  >
                    Calligraphy Brush
                  </button>
                </div>
              </div>

              {/* Animation & Canvas Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePlayStrokeAnimation}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 ${
                    isAnimating
                      ? 'bg-red-600 text-white border-red-700 animate-pulse'
                      : 'bg-stone-100 hover:bg-stone-200 text-stone-800 border-stone-200'
                  }`}
                  title="Animate the correct stroke order in sequence"
                >
                  <span>{isAnimating ? '⏹ Stop' : '▶ Animate Order (筆順再生)'}</span>
                </button>

                <button
                  onClick={handleUndoStroke}
                  disabled={currentStrokeIndex === 0 || isCompleted}
                  className="px-3 py-1.5 text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Undo last stroke"
                >
                  Undo ⤺
                </button>

                <button
                  onClick={handleResetCanvas}
                  className="px-3 py-1.5 text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 rounded-lg transition-colors cursor-pointer"
                  title="Clear canvas"
                >
                  Clear ✕
                </button>
              </div>
            </div>
          </div>

          {/* Compound Vocabulary Audio Practice */}
          <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-stone-900">
                Compound Vocabulary for 「{activeKanji.kanji}」
              </span>
              <span className="text-stone-400 text-[11px]">Click 🔊 for natural pronunciation</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {activeKanji.compounds.map((comp, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-lg bg-stone-50 border border-stone-200/80 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-stone-900">{comp.word}</span>
                      <span className="text-xs text-stone-500 font-mono">[{comp.reading}]</span>
                    </div>
                    <div className="text-[11px] text-stone-600 truncate">{comp.meaning}</div>
                  </div>
                  <button
                    onClick={() => playJapaneseAudio(comp.word, 0.85)}
                    className="p-1.5 text-stone-500 hover:text-indigo-900 cursor-pointer rounded hover:bg-stone-200/60"
                    title={`Listen to ${comp.word}`}
                  >
                    🔊
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
