import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { JLPTLevel } from '../types';
import { traceableKanjiList, TraceableKanji, KanjiStroke, StrokePoint } from '../data/kanjiStrokeData';
import { playJapaneseAudio } from '../utils/audioSpeech';
import {
  Play,
  Pause,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  Sparkles,
  Layers,
  Repeat,
  PenTool,
  Check,
  Eye,
  EyeOff,
  BookOpen,
  Info,
  Undo2,
  X,
  Award,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

interface KanjiStrokeAnimatorProps {
  initialLevel?: JLPTLevel;
  selectedKanjiChar?: string;
  onSelectKanjiForTrace?: (kanji: string) => void;
  onSelectLevel?: (level: JLPTLevel) => void;
}

interface CompletedPracticeStroke {
  points: StrokePoint[];
  accuracy: number;
}

interface PracticeFeedback {
  text: string;
  type: 'info' | 'success' | 'warning' | 'error';
  score?: number;
}

export const KanjiStrokeAnimator: React.FC<KanjiStrokeAnimatorProps> = ({
  initialLevel = 'N5',
  selectedKanjiChar,
  onSelectKanjiForTrace,
  onSelectLevel,
}) => {
  const [currentLevel, setCurrentLevel] = useState<JLPTLevel>(initialLevel);
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);

  // Filter kanji available for current level
  const levelKanjiList = useMemo(() => {
    return traceableKanjiList.filter((k) => k.level === currentLevel);
  }, [currentLevel]);

  // Selected kanji
  const [selectedKanjiId, setSelectedKanjiId] = useState<string>(() => {
    if (selectedKanjiChar) {
      const match = traceableKanjiList.find((k) => k.kanji === selectedKanjiChar);
      if (match) return match.id;
    }
    const first = traceableKanjiList.find((k) => k.level === initialLevel);
    return first ? first.id : traceableKanjiList[0]?.id || '';
  });

  // When selectedKanjiChar prop changes
  useEffect(() => {
    if (selectedKanjiChar) {
      const match = traceableKanjiList.find((k) => k.kanji === selectedKanjiChar);
      if (match) {
        setSelectedKanjiId(match.id);
        setCurrentLevel(match.level);
      }
    }
  }, [selectedKanjiChar]);

  const activeKanji: TraceableKanji = useMemo(() => {
    return (
      traceableKanjiList.find((k) => k.id === selectedKanjiId) ||
      levelKanjiList[0] ||
      traceableKanjiList[0]
    );
  }, [selectedKanjiId, levelKanjiList]);

  // Animation playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [currentStrokeIndex, setCurrentStrokeIndex] = useState<number>(0);
  const [strokeProgress, setStrokeProgress] = useState<number>(0); // 0 to 1
  const [animationSpeed, setAnimationSpeed] = useState<number>(1.0); // 0.5x, 1.0x, 1.5x
  const [isLooping, setIsLooping] = useState<boolean>(true);
  const [showNumbers, setShowNumbers] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showGhost, setShowGhost] = useState<boolean>(true);

  // ==========================================
  // PRACTICE TRACING CANVAS OVERLAY STATE
  // ==========================================
  const [isPracticeMode, setIsPracticeMode] = useState<boolean>(false);
  const [practiceStrokeIndex, setPracticeStrokeIndex] = useState<number>(0);
  const [completedPracticeStrokes, setCompletedPracticeStrokes] = useState<CompletedPracticeStroke[]>([]);
  const [isPracticeComplete, setIsPracticeComplete] = useState<boolean>(false);
  const [practiceFeedback, setPracticeFeedback] = useState<PracticeFeedback>({
    text: `Draw Stroke 1: ${activeKanji.strokes[0]?.name || ''} (${activeKanji.strokes[0]?.directionHint || ''})`,
    type: 'info',
  });

  const practiceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPracticeDrawingRef = useRef<boolean>(false);
  const practicePointsRef = useRef<StrokePoint[]>([]);

  const animationFrameRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);

  const totalStrokes = activeKanji?.strokes?.length || 0;
  const currentStroke: KanjiStroke | undefined = activeKanji?.strokes?.[currentStrokeIndex];
  const expectedPracticeStroke: KanjiStroke | undefined = activeKanji?.strokes?.[practiceStrokeIndex];

  // Base duration for a single stroke at 1.0x (in ms)
  const baseStrokeDuration = 800; // 0.8 seconds per stroke
  const strokeDuration = baseStrokeDuration / animationSpeed;
  const pauseBetweenStrokes = 250 / animationSpeed;

  // Sound feedback synthesizer for practice tracing
  const playChime = useCallback((type: 'correct' | 'wrong' | 'complete') => {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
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

  // Reset animation and practice when active kanji changes
  useEffect(() => {
    setCurrentStrokeIndex(0);
    setStrokeProgress(0);
    setIsPlaying(true);
    lastTimeRef.current = null;

    // Reset practice
    setPracticeStrokeIndex(0);
    setCompletedPracticeStrokes([]);
    setIsPracticeComplete(false);
    setPracticeFeedback({
      text: `Draw Stroke 1: ${activeKanji.strokes[0]?.name || ''} (${activeKanji.strokes[0]?.directionHint || ''})`,
      type: 'info',
    });
  }, [activeKanji.id]);

  // Main SVG animation loop (only active when not in practice mode)
  useEffect(() => {
    if (isPracticeMode || !isPlaying || totalStrokes === 0) {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      lastTimeRef.current = null;
      return;
    }

    let isPausedBetween = false;
    let pauseStartTime = 0;

    const animate = (timestamp: number) => {
      if (!lastTimeRef.current) lastTimeRef.current = timestamp;
      const deltaTime = timestamp - lastTimeRef.current;
      lastTimeRef.current = timestamp;

      if (isPausedBetween) {
        if (timestamp - pauseStartTime >= pauseBetweenStrokes) {
          isPausedBetween = false;
          // Move to next stroke
          setCurrentStrokeIndex((prev) => {
            if (prev < totalStrokes - 1) {
              return prev + 1;
            } else {
              // End of all strokes
              if (isLooping) {
                return 0;
              } else {
                setIsPlaying(false);
                return prev;
              }
            }
          });
          setStrokeProgress(0);
        }
        animationFrameRef.current = requestAnimationFrame(animate);
        return;
      }

      setStrokeProgress((prevProgress) => {
        const increment = deltaTime / strokeDuration;
        const nextProgress = prevProgress + increment;

        if (nextProgress >= 1) {
          // Completed current stroke
          isPausedBetween = true;
          pauseStartTime = timestamp;
          return 1;
        }
        return nextProgress;
      });

      animationFrameRef.current = requestAnimationFrame(animate);
    };

    animationFrameRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [isPracticeMode, isPlaying, totalStrokes, strokeDuration, pauseBetweenStrokes, isLooping]);

  // Play / Pause toggle
  const handleTogglePlay = () => {
    setIsPlaying((prev) => !prev);
  };

  // Replay from stroke 1
  const handleReplay = () => {
    setCurrentStrokeIndex(0);
    setStrokeProgress(0);
    setIsPlaying(true);
  };

  // Step backward one stroke
  const handleStepBack = () => {
    setIsPlaying(false);
    if (currentStrokeIndex > 0) {
      setCurrentStrokeIndex((prev) => prev - 1);
      setStrokeProgress(1);
    } else {
      setStrokeProgress(0);
    }
  };

  // Step forward one stroke
  const handleStepForward = () => {
    setIsPlaying(false);
    if (currentStrokeIndex < totalStrokes - 1) {
      setCurrentStrokeIndex((prev) => prev + 1);
      setStrokeProgress(1);
    } else {
      setStrokeProgress(1);
    }
  };

  // Jump to specific stroke
  const handleJumpToStroke = (index: number) => {
    setIsPlaying(false);
    setCurrentStrokeIndex(index);
    setStrokeProgress(1);
  };

  // Audio pronunciation
  const handlePronounce = async () => {
    if (isPlayingAudio) return;
    setIsPlayingAudio(true);
    await playJapaneseAudio(activeKanji.kanji, 0.9);
    setIsPlayingAudio(false);
  };

  // ==========================================
  // PRACTICE TRACING CANVAS LOGIC & RENDERING
  // ==========================================
  const redrawPracticeCanvas = useCallback(() => {
    const canvas = practiceCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);

    // 1. Japanese Genkouyoushi Quadrant Guidelines
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#e7e5e4'; // stone-200
    ctx.setLineDash([4, 4]);

    // Center vertical
    ctx.beginPath();
    ctx.moveTo(width / 2, 0);
    ctx.lineTo(width / 2, height);
    ctx.stroke();

    // Center horizontal
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    // Diagonals
    ctx.strokeStyle = '#f5f5f4'; // stone-100
    ctx.setLineDash([2, 6]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width, height);
    ctx.moveTo(width, 0);
    ctx.lineTo(0, height);
    ctx.stroke();

    // Inner bounding box
    ctx.strokeStyle = '#f5f5f4';
    ctx.setLineDash([3, 5]);
    ctx.strokeRect(width * 0.08, height * 0.08, width * 0.84, height * 0.84);
    ctx.restore();

    // 2. Ghost Outline of Character to Trace (Path2D SVG scaling)
    ctx.save();
    ctx.scale(width / 100, height / 100);
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#e5e7eb'; // light gray ghost outline

    activeKanji.strokes.forEach((stroke) => {
      try {
        const path2d = new Path2D(stroke.svgPath);
        ctx.stroke(path2d);
      } catch {
        // Fallback if Path2D is not available
      }
    });
    ctx.restore();

    // 3. Completed User Strokes (Sumi Ink Black)
    ctx.save();
    ctx.scale(width / 100, height / 100);
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#18181b'; // sumi black

    completedPracticeStrokes.forEach((stroke) => {
      if (stroke.points.length > 1) {
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length; i++) {
          ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
        }
        ctx.stroke();
      }
    });

    // 4. Actively Drawing Stroke
    const activePoints = practicePointsRef.current;
    if (activePoints.length > 1) {
      ctx.beginPath();
      ctx.strokeStyle = '#1e3a8a'; // deep indigo ink while drawing
      ctx.lineWidth = 9;
      ctx.moveTo(activePoints[0].x, activePoints[0].y);
      for (let i = 1; i < activePoints.length; i++) {
        ctx.lineTo(activePoints[i].x, activePoints[i].y);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 5. Active Target Starting Point Glowing Badge
    if (!isPracticeComplete && expectedPracticeStroke) {
      const startX = (expectedPracticeStroke.startPoint.x / 100) * width;
      const startY = (expectedPracticeStroke.startPoint.y / 100) * height;

      // Outer glowing halo
      ctx.beginPath();
      ctx.arc(startX, startY, 13, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.2)';
      ctx.fill();

      // Number badge
      ctx.beginPath();
      ctx.arc(startX, startY, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = '#dc2626'; // rose-600
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(practiceStrokeIndex + 1), startX, startY);
    }
  }, [activeKanji, completedPracticeStrokes, isPracticeComplete, expectedPracticeStroke, practiceStrokeIndex]);

  useEffect(() => {
    if (isPracticeMode) {
      redrawPracticeCanvas();
    }
  }, [isPracticeMode, redrawPracticeCanvas]);

  // Pointer position helper
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = practiceCanvasRef.current;
    if (!canvas) return { x: 50, y: 50 };
    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX;
    const clientY = e.clientY;

    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPracticeComplete) return;
    isPracticeDrawingRef.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);

    const pt = getCanvasPoint(e);
    practicePointsRef.current = [pt];
    redrawPracticeCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPracticeDrawingRef.current) return;
    const pt = getCanvasPoint(e);
    practicePointsRef.current.push(pt);
    redrawPracticeCanvas();
  };

  // Evaluate user's stroke accuracy on release
  const handlePointerUp = () => {
    if (!isPracticeDrawingRef.current) return;
    isPracticeDrawingRef.current = false;

    const points = practicePointsRef.current;
    practicePointsRef.current = [];

    if (points.length < 3) {
      redrawPracticeCanvas();
      return;
    }

    if (!expectedPracticeStroke) return;

    const userStart = points[0];
    const userEnd = points[points.length - 1];

    // 1. Distance checks
    const startDist = Math.hypot(userStart.x - expectedPracticeStroke.startPoint.x, userStart.y - expectedPracticeStroke.startPoint.y);
    const endDist = Math.hypot(userEnd.x - expectedPracticeStroke.endPoint.x, userEnd.y - expectedPracticeStroke.endPoint.y);

    // 2. Vector Direction check
    const expDx = expectedPracticeStroke.endPoint.x - expectedPracticeStroke.startPoint.x;
    const expDy = expectedPracticeStroke.endPoint.y - expectedPracticeStroke.startPoint.y;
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
      playChime('wrong');
      setPracticeFeedback({
        text: `Direction reversed! In Japanese calligraphy, draw ${expectedPracticeStroke.directionHint.toLowerCase()}.`,
        type: 'warning',
        score: Math.max(10, Math.round(20 + cosineSim * 20)),
      });
      redrawPracticeCanvas();
      return;
    }

    // Check for out-of-order strokes
    let outOfOrderIndex = -1;
    for (let i = 0; i < activeKanji.strokes.length; i++) {
      if (i === practiceStrokeIndex) continue;
      const other = activeKanji.strokes[i];
      const otherStartDist = Math.hypot(userStart.x - other.startPoint.x, userStart.y - other.startPoint.y);
      const otherEndDist = Math.hypot(userEnd.x - other.endPoint.x, userEnd.y - other.endPoint.y);
      if (otherStartDist < 16 && otherEndDist < 20) {
        outOfOrderIndex = i;
        break;
      }
    }

    if (outOfOrderIndex !== -1) {
      playChime('wrong');
      setPracticeFeedback({
        text: `Stroke Order Alert! You drew Stroke #${outOfOrderIndex + 1}. Expected: Stroke #${
          practiceStrokeIndex + 1
        } (${expectedPracticeStroke.name}).`,
        type: 'error',
        score: 15,
      });
      redrawPracticeCanvas();
      return;
    }

    // Tolerance thresholds
    const tolerance = 28;
    const isStartAccurate = startDist <= tolerance;
    const isEndAccurate = endDist <= tolerance + 10;

    if (isStartAccurate && (isEndAccurate || cosineSim > 0.55)) {
      // Stroke Accepted!
      const startScore = Math.max(0, Math.min(100, Math.round(100 - startDist * 2.8)));
      const endScore = Math.max(0, Math.min(100, Math.round(100 - endDist * 2.4)));
      const dirScore = Math.max(0, Math.min(100, Math.round((cosineSim + 1) * 50)));
      const strokeScore = Math.round(startScore * 0.4 + endScore * 0.35 + dirScore * 0.25);

      playChime('correct');
      const nextIndex = practiceStrokeIndex + 1;
      const newStrokes = [...completedPracticeStrokes, { points, accuracy: strokeScore }];
      setCompletedPracticeStrokes(newStrokes);
      setPracticeStrokeIndex(nextIndex);

      if (nextIndex >= activeKanji.strokes.length) {
        // Kanji completed!
        setIsPracticeComplete(true);
        playChime('complete');
        playJapaneseAudio(activeKanji.kanji, 0.9);

        const avgScore = Math.round(
          newStrokes.reduce((acc, s) => acc + s.accuracy, 0) / newStrokes.length
        );

        setPracticeFeedback({
          text: `🎉 Kanji 「${activeKanji.kanji}」 Completed! Overall Accuracy: ${avgScore}% — ${
            avgScore >= 85 ? 'Excellent Calligraphy! (合格 大変よくできました)' : 'Good effort! (合格)'
          }`,
          type: 'success',
          score: avgScore,
        });
      } else {
        const nextStroke = activeKanji.strokes[nextIndex];
        setPracticeFeedback({
          text: `✓ Stroke ${practiceStrokeIndex + 1} (${expectedPracticeStroke.name}): ${strokeScore}% Accuracy. Next: Stroke ${
            nextIndex + 1
          } (${nextStroke.name})`,
          type: 'success',
          score: strokeScore,
        });
      }
    } else {
      playChime('wrong');
      setPracticeFeedback({
        text: `Position mismatch: Start closer to circle #${practiceStrokeIndex + 1} and draw ${expectedPracticeStroke.directionHint.toLowerCase()}.`,
        type: 'warning',
        score: Math.max(20, Math.round(60 - startDist)),
      });
    }

    redrawPracticeCanvas();
  };

  // Reset practice canvas
  const handleResetPractice = () => {
    setPracticeStrokeIndex(0);
    setCompletedPracticeStrokes([]);
    setIsPracticeComplete(false);
    practicePointsRef.current = [];
    setPracticeFeedback({
      text: `Canvas reset. Draw Stroke 1: ${activeKanji.strokes[0]?.name || ''} (${activeKanji.strokes[0]?.directionHint || ''})`,
      type: 'info',
    });
    redrawPracticeCanvas();
  };

  // Undo last practice stroke
  const handleUndoPracticeStroke = () => {
    if (practiceStrokeIndex > 0) {
      const prevIdx = practiceStrokeIndex - 1;
      setPracticeStrokeIndex(prevIdx);
      setCompletedPracticeStrokes((prev) => prev.slice(0, prevIdx));
      setIsPracticeComplete(false);
      const targetStroke = activeKanji.strokes[prevIdx];
      setPracticeFeedback({
        text: `Undid stroke. Draw Stroke ${prevIdx + 1} (${targetStroke.name})`,
        type: 'info',
      });
      redrawPracticeCanvas();
    }
  };

  // Toggle Practice Mode
  const handleTogglePracticeMode = () => {
    setIsPracticeMode((prev) => {
      const next = !prev;
      if (next) {
        setIsPlaying(false);
        // Start fresh practice
        setPracticeStrokeIndex(0);
        setCompletedPracticeStrokes([]);
        setIsPracticeComplete(false);
        setPracticeFeedback({
          text: `Draw Stroke 1: ${activeKanji.strokes[0]?.name || ''} (${activeKanji.strokes[0]?.directionHint || ''})`,
          type: 'info',
        });
      } else {
        setIsPlaying(true);
      }
      return next;
    });
  };

  const levels: JLPTLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Level Tabs */}
      <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-stone-500 font-medium">
            <span>Visual Calligraphy Engine</span>
            <span aria-hidden="true">·</span>
            <span className="font-bold text-red-600">SVG Stroke Order Animator & Trace Practice (筆順練習)</span>
            <span aria-hidden="true">·</span>
            <span>Genkouyoushi Grid Standard</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-white tracking-tight">
            Kanji Stroke Order Visualizer & Practice Stage
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300">
            Observe the authentic directional flow, stroke inflection rules, and trace each stroke with real-time feedback.
          </p>
        </div>

        {/* Level Switcher */}
        <div className="flex items-center bg-stone-100 dark:bg-stone-900 p-1 rounded-xl border border-stone-200 dark:border-stone-800 shrink-0">
          {levels.map((lvl) => (
            <button
              key={lvl}
              onClick={() => {
                setCurrentLevel(lvl);
                if (onSelectLevel) onSelectLevel(lvl);
                const firstForLvl = traceableKanjiList.find((k) => k.level === lvl);
                if (firstForLvl) setSelectedKanjiId(firstForLvl.id);
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                currentLevel === lvl
                  ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      {/* Kanji Quick Selector Carousel / Grid */}
      <div className="bg-white dark:bg-stone-800 p-3 sm:p-4 rounded-xl border border-stone-200 dark:border-stone-700 shadow-xs space-y-2">
        <div className="flex items-center justify-between text-xs text-stone-500">
          <span className="font-semibold uppercase tracking-wider text-[11px]">
            JLPT {currentLevel} Kanji Roster ({levelKanjiList.length} Characters):
          </span>
          <span className="text-[11px] font-mono">Select character to animate or practice</span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1.5 pt-0.5">
          {levelKanjiList.map((k) => {
            const isSelected = k.id === activeKanji.id;
            return (
              <button
                key={k.id}
                onClick={() => setSelectedKanjiId(k.id)}
                className={`w-12 h-12 rounded-xl text-xl font-bold flex flex-col items-center justify-center shrink-0 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-900 text-white shadow-md scale-105 border-2 border-indigo-700'
                    : 'bg-stone-50 dark:bg-stone-900/60 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-stone-700/80'
                }`}
              >
                <span>{k.kanji}</span>
                <span className={`text-[9px] font-mono leading-none ${isSelected ? 'text-indigo-200' : 'text-stone-400'}`}>
                  {k.totalStrokes}画
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Animator & Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols): The SVG Animated Calligraphy Canvas & Practice Overlay */}
        <div className="lg:col-span-7 bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-6 sm:p-8 shadow-xs flex flex-col items-center justify-between space-y-6">
          {/* Top toolbar over canvas */}
          <div className="w-full flex items-center justify-between text-xs text-stone-500 border-b border-stone-100 dark:border-stone-700 pb-3">
            <div className="flex items-center gap-2">
              <span className="font-bold text-red-600 dark:text-red-400">JLPT {activeKanji.level}</span>
              <span>•</span>
              <span className="font-mono">{activeKanji.totalStrokes} Strokes</span>
              <span>•</span>
              {isPracticeMode ? (
                <span className="font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded-md">
                  Practice Mode: Stroke {Math.min(practiceStrokeIndex + 1, totalStrokes)} of {totalStrokes}
                </span>
              ) : (
                <span className="font-semibold text-stone-700 dark:text-stone-300">
                  Stroke {currentStrokeIndex + 1} of {totalStrokes}
                </span>
              )}
            </div>

            <div className="flex items-center space-x-2">
              {/* Practice Mode Primary Switcher in Header */}
              <button
                onClick={handleTogglePracticeMode}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  isPracticeMode
                    ? 'bg-rose-900 text-white shadow-xs'
                    : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>{isPracticeMode ? 'Exit Practice' : 'Practice Tracing'}</span>
              </button>

              {!isPracticeMode && (
                <>
                  {/* Toggle Stroke Numbers */}
                  <button
                    onClick={() => setShowNumbers((prev) => !prev)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      showNumbers
                        ? 'bg-stone-100 dark:bg-stone-700 text-stone-800 dark:text-stone-200 font-semibold'
                        : 'text-stone-400 hover:text-stone-600'
                    }`}
                    title="Toggle stroke order numbers at starting points"
                  >
                    Numbers: {showNumbers ? 'ON' : 'OFF'}
                  </button>

                  {/* Toggle Grid */}
                  <button
                    onClick={() => setShowGrid((prev) => !prev)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      showGrid
                        ? 'bg-stone-100 dark:bg-stone-700 text-stone-800 dark:text-stone-200 font-semibold'
                        : 'text-stone-400 hover:text-stone-600'
                    }`}
                    title="Toggle Japanese genkouyoushi calligraphy grid"
                  >
                    Grid: {showGrid ? 'ON' : 'OFF'}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* THE STAGE: SVG ANIMATOR OR INTERACTIVE CANVAS DRAWING OVERLAY */}
          <div className="relative w-72 h-72 sm:w-84 sm:h-84 bg-[#FCFBF7] dark:bg-stone-900 rounded-2xl border-2 border-stone-200 dark:border-stone-700 shadow-inner flex items-center justify-center p-4 overflow-hidden select-none">
            {/* VIEW A: SVG ANIMATED CALLIGRAPHY (Standard Mode) */}
            {!isPracticeMode && (
              <>
                {/* Japanese Genkouyoushi Calligraphy Grid */}
                {showGrid && (
                  <svg
                    viewBox="0 0 100 100"
                    className="absolute inset-0 w-full h-full pointer-events-none stroke-rose-200/60 dark:stroke-rose-900/30"
                    strokeWidth="0.5"
                    strokeDasharray="2,2"
                  >
                    <line x1="0" y1="50" x2="100" y2="50" />
                    <line x1="50" y1="0" x2="50" y2="100" />
                    <line x1="0" y1="0" x2="100" y2="100" strokeWidth="0.3" strokeDasharray="3,3" />
                    <line x1="100" y1="0" x2="0" y2="100" strokeWidth="0.3" strokeDasharray="3,3" />
                    <rect x="8" y="8" width="84" height="84" fill="none" strokeWidth="0.3" strokeDasharray="3,3" />
                  </svg>
                )}

                {/* SVG Stroke Paths Animation */}
                <svg
                  viewBox="0 0 100 100"
                  className="w-full h-full relative z-10"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {/* Layer 1: Ghost Path (Faint gray full character outline) */}
                  {showGhost &&
                    activeKanji.strokes.map((stroke) => (
                      <path
                        key={`ghost-${stroke.number}`}
                        d={stroke.svgPath}
                        stroke="currentColor"
                        className="text-stone-200 dark:text-stone-800"
                        strokeWidth="8"
                      />
                    ))}

                  {/* Layer 2: Completed Strokes (Solid sumi ink black / dark indigo) */}
                  {activeKanji.strokes.map((stroke, idx) => {
                    if (idx < currentStrokeIndex) {
                      return (
                        <path
                          key={`completed-${stroke.number}`}
                          d={stroke.svgPath}
                          stroke="currentColor"
                          className="text-stone-900 dark:text-white"
                          strokeWidth="8.5"
                        />
                      );
                    }
                    return null;
                  })}

                  {/* Layer 3: Actively Animating Stroke */}
                  {currentStroke && (
                    <path
                      key={`animating-${currentStroke.number}`}
                      d={currentStroke.svgPath}
                      stroke="#1E3A8A" // Deep indigo calligraphy color
                      strokeWidth="9"
                      className="transition-all duration-75"
                      pathLength={100}
                      strokeDasharray={100}
                      strokeDashoffset={100 - strokeProgress * 100}
                    />
                  )}

                  {/* Layer 4: Brush tip indicator dot */}
                  {currentStroke && strokeProgress > 0 && strokeProgress < 1 && (
                    <circle
                      cx={
                        currentStroke.startPoint.x +
                        (currentStroke.endPoint.x - currentStroke.startPoint.x) * strokeProgress
                      }
                      cy={
                        currentStroke.startPoint.y +
                        (currentStroke.endPoint.y - currentStroke.startPoint.y) * strokeProgress
                      }
                      r="4.5"
                      className="fill-rose-500 animate-ping opacity-75"
                    />
                  )}

                  {/* Layer 5: Stroke Order Numbers at Start Points */}
                  {showNumbers &&
                    activeKanji.strokes.map((stroke, idx) => {
                      const isCurrent = idx === currentStrokeIndex;
                      const isDone = idx < currentStrokeIndex;

                      return (
                        <g key={`num-${stroke.number}`}>
                          <circle
                            cx={stroke.startPoint.x}
                            cy={stroke.startPoint.y}
                            r="3.5"
                            className={
                              isCurrent
                                ? 'fill-indigo-900 stroke-white'
                                : isDone
                                ? 'fill-stone-800 dark:fill-stone-200 stroke-white dark:stroke-stone-900'
                                : 'fill-stone-300 dark:fill-stone-700 stroke-white'
                            }
                            strokeWidth="0.5"
                          />
                          <text
                            x={stroke.startPoint.x}
                            y={stroke.startPoint.y + 1.2}
                            textAnchor="middle"
                            className="text-[3.2px] font-bold font-mono fill-white dark:fill-stone-900 select-none"
                          >
                            {stroke.number}
                          </text>
                        </g>
                      );
                    })}
                </svg>
              </>
            )}

            {/* VIEW B: CANVAS-BASED INTERACTIVE TRACING OVERLAY */}
            {isPracticeMode && (
              <div className="relative w-full h-full flex items-center justify-center">
                <canvas
                  ref={practiceCanvasRef}
                  width={400}
                  height={400}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className="w-full h-full touch-none cursor-crosshair rounded-xl"
                  title="Trace the kanji strokes in order. Follow the red numbered start indicator."
                />

                {/* Completed Celebration Overlay */}
                {isPracticeComplete && (
                  <div className="absolute inset-0 bg-white/90 dark:bg-stone-900/90 backdrop-blur-xs rounded-xl flex flex-col items-center justify-center p-4 text-center space-y-3 animate-in fade-in zoom-in-95 z-20">
                    <Award className="w-10 h-10 text-emerald-600 animate-bounce" />
                    <div>
                      <div className="text-xl font-black text-stone-900 dark:text-white">
                        {activeKanji.kanji} Complete!
                      </div>
                      <div className="text-xs text-stone-600 dark:text-stone-300 font-medium mt-1">
                        Authentic Japanese Stroke Order Mastered
                      </div>
                      {practiceFeedback.score !== undefined && (
                        <div className="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-1">
                          Overall Accuracy: {practiceFeedback.score}%
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={handleResetPractice}
                        className="px-3.5 py-1.5 rounded-lg bg-stone-900 text-white font-bold text-xs hover:bg-stone-800 transition-colors flex items-center gap-1 cursor-pointer shadow-xs"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Practice Again</span>
                      </button>
                      <button
                        onClick={() => setIsPracticeMode(false)}
                        className="px-3.5 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-700 text-stone-800 dark:text-stone-200 font-semibold text-xs hover:bg-stone-200 transition-colors cursor-pointer"
                      >
                        Watch Animation
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* REAL-TIME ACCURACY & INSTRUCTION FEEDBACK BANNER (When in Practice Mode) */}
          {isPracticeMode && (
            <div
              className={`w-full p-3.5 rounded-xl border text-xs transition-all space-y-1.5 ${
                practiceFeedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200'
                  : practiceFeedback.type === 'warning'
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200'
                  : practiceFeedback.type === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-950 dark:text-rose-200'
                  : 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 text-indigo-950 dark:text-indigo-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold flex items-center gap-1.5">
                  {practiceFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : practiceFeedback.type === 'warning' || practiceFeedback.type === 'error' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                  ) : (
                    <PenTool className="w-4 h-4 text-indigo-600" />
                  )}
                  <span>Stroke Accuracy Feedback</span>
                </span>
                {practiceFeedback.score !== undefined && (
                  <span className="font-mono font-bold text-xs bg-white dark:bg-stone-800 px-2 py-0.5 rounded border border-stone-200 dark:border-stone-700">
                    Accuracy: {practiceFeedback.score}%
                  </span>
                )}
              </div>
              <p className="leading-relaxed font-medium">{practiceFeedback.text}</p>
            </div>
          )}

          {/* Stroke Progress Bar */}
          {!isPracticeMode ? (
            <div className="w-full space-y-1.5">
              <div className="flex items-center justify-between text-xs text-stone-500 font-mono">
                <span>Animation Progress</span>
                <span className="font-bold text-stone-800 dark:text-stone-200">
                  {Math.round(((currentStrokeIndex + strokeProgress) / totalStrokes) * 100)}%
                </span>
              </div>
              <div className="w-full bg-stone-100 dark:bg-stone-700 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-indigo-900 dark:bg-indigo-500 h-2 rounded-full transition-all duration-150"
                  style={{
                    width: `${((currentStrokeIndex + strokeProgress) / totalStrokes) * 100}%`,
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="w-full space-y-1.5">
              <div className="flex items-center justify-between text-xs text-stone-500 font-mono">
                <span>Traced Strokes Progress</span>
                <span className="font-bold text-rose-800 dark:text-rose-400">
                  {completedPracticeStrokes.length} of {totalStrokes} Strokes ({Math.round((completedPracticeStrokes.length / totalStrokes) * 100)}%)
                </span>
              </div>
              <div className="w-full bg-stone-100 dark:bg-stone-700 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-rose-900 dark:bg-rose-500 h-2 rounded-full transition-all duration-200"
                  style={{
                    width: `${(completedPracticeStrokes.length / totalStrokes) * 100}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Interactive Player Controls (Animation & Practice controls) */}
          <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
            {!isPracticeMode ? (
              <>
                {/* Main Playback Buttons with Practice Trigger */}
                <div className="flex items-center space-x-2">
                  <button
                    onClick={handleReplay}
                    className="p-2.5 rounded-xl bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-600 transition-colors cursor-pointer"
                    title="Restart from Stroke 1"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>

                  <button
                    onClick={handleStepBack}
                    className="p-2.5 rounded-xl bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-600 transition-colors cursor-pointer"
                    title="Previous Stroke"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>

                  <button
                    onClick={handleTogglePlay}
                    className="px-4 py-2.5 rounded-xl bg-indigo-900 text-white font-bold text-xs sm:text-sm hover:bg-indigo-800 transition-all flex items-center space-x-2 shadow-xs cursor-pointer"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-4 h-4" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-white" />
                        <span>Play</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={handleStepForward}
                    className="p-2.5 rounded-xl bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-600 transition-colors cursor-pointer"
                    title="Next Stroke"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  {/* Primary 'Practice' Button requested by user */}
                  <button
                    onClick={handleTogglePracticeMode}
                    className="px-4 py-2.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white font-bold text-xs sm:text-sm transition-all flex items-center space-x-1.5 shadow-xs cursor-pointer"
                    title="Practice drawing this Kanji on canvas overlay with real-time accuracy feedback"
                  >
                    <PenTool className="w-4 h-4 text-amber-300" />
                    <span>Practice</span>
                  </button>

                  <button
                    onClick={() => setIsLooping((prev) => !prev)}
                    className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                      isLooping
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 font-bold'
                        : 'bg-stone-100 dark:bg-stone-700 text-stone-400 border-transparent'
                    }`}
                    title="Toggle continuous looping"
                  >
                    <Repeat className="w-4 h-4" />
                  </button>
                </div>

                {/* Speed Selector */}
                <div className="flex items-center space-x-1 bg-stone-100 dark:bg-stone-900 p-1 rounded-xl border border-stone-200 dark:border-stone-800 text-xs font-mono">
                  <span className="text-[11px] text-stone-400 px-1 font-sans">Speed:</span>
                  {[0.5, 1.0, 1.5].map((spd) => (
                    <button
                      key={spd}
                      onClick={() => setAnimationSpeed(spd)}
                      className={`px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                        animationSpeed === spd
                          ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-bold shadow-xs'
                          : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </>
            ) : (
              /* Practice Mode Active Controls Toolbar */
              <div className="w-full flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleUndoPracticeStroke}
                    disabled={practiceStrokeIndex === 0}
                    className="px-3 py-2 rounded-xl bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-200 disabled:opacity-40 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                    title="Undo last stroke"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Undo</span>
                  </button>

                  <button
                    onClick={handleResetPractice}
                    className="px-3 py-2 rounded-xl bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-200 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                    title="Clear canvas and restart"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                </div>

                <button
                  onClick={handleTogglePracticeMode}
                  className="px-4 py-2 rounded-xl bg-stone-900 text-white font-bold text-xs hover:bg-stone-800 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Exit to Animation</span>
                </button>
              </div>
            )}
          </div>

          {/* Stroke Number Chips Palette (Quick Jump) */}
          {!isPracticeMode && (
            <div className="w-full pt-2 border-t border-stone-100 dark:border-stone-700 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-stone-400 text-[11px] font-semibold mr-1">Jump to stroke:</span>
              {activeKanji.strokes.map((stroke, idx) => {
                const isCurrent = idx === currentStrokeIndex;
                const isPast = idx < currentStrokeIndex;

                return (
                  <button
                    key={stroke.number}
                    onClick={() => handleJumpToStroke(idx)}
                    className={`w-7 h-7 rounded-lg font-mono text-xs font-bold transition-all cursor-pointer flex items-center justify-center ${
                      isCurrent
                        ? 'bg-indigo-900 text-white shadow-xs scale-105'
                        : isPast
                        ? 'bg-stone-200 text-stone-800 dark:bg-stone-700 dark:text-stone-200'
                        : 'bg-stone-100 text-stone-400 dark:bg-stone-800/80 hover:bg-stone-200'
                    }`}
                  >
                    {stroke.number}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column (5 cols): Linguistic Details, Mnemonic, and Practice Tracing Link */}
        <div className="lg:col-span-5 space-y-4">
          {/* Active Stroke Info Card */}
          <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {isPracticeMode ? 'Current Target Stroke' : 'Active Stroke Analysis'}
                </span>
              </span>
              <span className="text-xs font-mono font-bold bg-indigo-50 dark:bg-indigo-950 text-indigo-900 dark:text-indigo-200 px-2 py-0.5 rounded-md">
                Stroke {isPracticeMode ? Math.min(practiceStrokeIndex + 1, totalStrokes) : currentStrokeIndex + 1} of {totalStrokes}
              </span>
            </div>

            {(isPracticeMode ? expectedPracticeStroke : currentStroke) ? (
              <div className="space-y-2">
                <h3 className="text-base font-bold text-stone-900 dark:text-white">
                  {(isPracticeMode ? expectedPracticeStroke : currentStroke)?.name}
                </h3>
                <div className="p-3 bg-stone-50 dark:bg-stone-900/60 rounded-xl border border-stone-100 dark:border-stone-800 text-xs space-y-1">
                  <span className="font-semibold text-stone-500 block text-[10px] uppercase">
                    Direction & Execution:
                  </span>
                  <p className="text-stone-800 dark:text-stone-200 font-medium">
                    {(isPracticeMode ? expectedPracticeStroke : currentStroke)?.directionHint}
                  </p>
                </div>
              </div>
            ) : null}

            {/* Stroke Rules Mnemonic */}
            <div className="p-3 bg-amber-50/70 dark:bg-amber-950/30 rounded-xl border border-amber-200/70 dark:border-amber-900/50 text-xs space-y-1">
              <span className="font-bold text-amber-900 dark:text-amber-200 block text-[10px] uppercase flex items-center gap-1">
                <Info className="w-3 h-3 text-amber-600" />
                <span>Stroke Order Mnemonic:</span>
              </span>
              <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                {activeKanji.strokeRulesMnemonic}
              </p>
            </div>
          </div>

          {/* Kanji Linguistic Profile Card */}
          <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-black text-stone-900 dark:text-white">
                  {activeKanji.kanji} · {activeKanji.meaning}
                </h3>
                <div className="text-xs text-stone-500 mt-0.5">
                  Radical: <strong className="text-stone-800 dark:text-stone-200">{activeKanji.radical}</strong> · {activeKanji.totalStrokes} strokes
                </div>
              </div>

              {/* Pronounce Button */}
              <button
                onClick={handlePronounce}
                disabled={isPlayingAudio}
                className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-900 dark:text-indigo-200 hover:bg-indigo-100 transition-colors cursor-pointer shrink-0"
                title="Pronounce Kanji"
              >
                <Volume2 className={`w-4 h-4 ${isPlayingAudio ? 'animate-pulse text-indigo-600' : ''}`} />
              </button>
            </div>

            {/* Readings */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-stone-50 dark:bg-stone-900/60 p-2.5 rounded-xl border border-stone-200/80 dark:border-stone-800">
                <span className="text-stone-400 block text-[10px] font-bold">ON'YOMI</span>
                <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                  {activeKanji.onyomi}
                </span>
              </div>
              <div className="bg-stone-50 dark:bg-stone-900/60 p-2.5 rounded-xl border border-stone-200/80 dark:border-stone-800">
                <span className="text-stone-400 block text-[10px] font-bold">KUN'YOMI</span>
                <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                  {activeKanji.kunyomi}
                </span>
              </div>
            </div>

            {/* Cultural Origin Note */}
            {activeKanji.culturalNote && (
              <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed italic bg-stone-50 dark:bg-stone-900/40 p-3 rounded-xl border border-stone-100 dark:border-stone-800">
                "{activeKanji.culturalNote}"
              </p>
            )}

            {/* High-frequency Compound Words */}
            {activeKanji.compounds && activeKanji.compounds.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block">
                  High-Yield Compounds:
                </span>
                <div className="space-y-1">
                  {activeKanji.compounds.map((comp, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-lg bg-stone-50 dark:bg-stone-900/60 border border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-stone-900 dark:text-stone-100">{comp.word}</span>
                        <span className="font-mono text-stone-400">[{comp.reading}]</span>
                      </div>
                      <span className="text-stone-600 dark:text-stone-400">{comp.meaning}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Practice Button in details card */}
            <div className="pt-2">
              <button
                onClick={handleTogglePracticeMode}
                className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-2 cursor-pointer shadow-xs ${
                  isPracticeMode
                    ? 'bg-stone-900 text-white hover:bg-stone-800'
                    : 'bg-rose-900 text-white hover:bg-rose-800'
                }`}
              >
                <PenTool className="w-3.5 h-3.5 text-amber-300" />
                <span>{isPracticeMode ? 'Exit Practice Mode' : `Practice Drawing "${activeKanji.kanji}" Now`}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
