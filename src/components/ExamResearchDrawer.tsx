import React, { useState } from 'react';
import { ExamQuestion, ExamTrack } from '../types';
import { playJapaneseAudio } from '../utils/audioSpeech';
import {
  X,
  Volume2,
  BookOpen,
  Sparkles,
  HelpCircle,
  CheckCircle2,
  AlertCircle,
  Lightbulb,
  ArrowRight,
  Flame,
  Layers,
  Send,
  Loader2,
  Check,
} from 'lucide-react';

interface ExamResearchDrawerProps {
  question: ExamQuestion | null;
  track: ExamTrack;
  level: string;
  userSelectedOption?: number;
  isOpen: boolean;
  onClose: () => void;
}

export const ExamResearchDrawer: React.FC<ExamResearchDrawerProps> = ({
  question,
  track,
  level,
  userSelectedOption,
  isOpen,
  onClose,
}) => {
  const [speechSpeed, setSpeechSpeed] = useState<number>(1.0);
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const [showFurigana, setShowFurigana] = useState<boolean>(true);
  const [showTranslation, setShowTranslation] = useState<boolean>(true);

  // AI Deep Research custom query state
  const [userInquiry, setUserInquiry] = useState<string>('');
  const [isQueryingAI, setIsQueryingAI] = useState<boolean>(false);
  const [aiCustomInsight, setAiCustomInsight] = useState<any | null>(null);

  // Variation drill state
  const [variationQuiz, setVariationQuiz] = useState<any | null>(null);
  const [selectedVariationOption, setSelectedVariationOption] = useState<number | null>(null);
  const [isLoadingVariation, setIsLoadingVariation] = useState<boolean>(false);

  if (!isOpen || !question) return null;

  const research = question.researchData;
  const examLabel = track === 'nat_test' ? `NAT-TEST ${level}` : `JLPT ${level}`;

  const handlePlayAudio = async () => {
    if (isPlayingAudio) return;
    setIsPlayingAudio(true);
    const textToSpeak = question.audioText || question.prompt.replace(/【|】|（|）|\n/g, ' ');
    await playJapaneseAudio(textToSpeak, speechSpeed);
    setIsPlayingAudio(false);
  };

  const handleAskAIResearch = async () => {
    setIsQueryingAI(true);
    try {
      const res = await fetch('/api/ai/research-question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          track,
          level,
          prompt: question.prompt,
          options: question.options || [],
          correctIndex: question.correctIndex ?? 0,
          category: question.category,
          explanation: question.explanation,
          userSelectedOption,
          userInquiry: userInquiry.trim(),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.research) {
          setAiCustomInsight(data.research);
        }
      }
    } catch (err) {
      console.error('Failed to query AI research:', err);
    } finally {
      setIsQueryingAI(false);
    }
  };

  const handleGenerateVariation = async () => {
    setIsLoadingVariation(true);
    setSelectedVariationOption(null);
    try {
      const res = await fetch('/api/ai/generate-variation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          track,
          level,
          grammarPoint: research?.grammarPoint || question.explanation,
          promptText: question.prompt,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.variation) {
          setVariationQuiz(data.variation);
        }
      }
    } catch (err) {
      console.error('Failed to generate variation:', err);
    } finally {
      setIsLoadingVariation(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-stone-900/40 backdrop-blur-xs flex justify-end">
      {/* Backdrop click to close */}
      <div className="flex-1" onClick={onClose} />

      {/* Drawer Container */}
      <div className="w-full max-w-2xl bg-[#FAF9F6] dark:bg-stone-900 h-full shadow-2xl flex flex-col border-l border-stone-200 dark:border-stone-800 z-10 animate-in slide-in-from-right duration-300">
        {/* Drawer Header */}
        <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-950 text-white flex items-center justify-center font-bold text-sm tracking-wider">
              研究
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                  {examLabel} Question Research
                </span>
                <span className="text-stone-300 dark:text-stone-700">•</span>
                <span className="text-xs font-mono text-stone-500">
                  {question.mondaiLabel || question.category}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-stone-900 dark:text-white">
                Linguistic Breakdown & Diagnostic
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            title="Close Drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Target Prompt Card */}
          <div className="bg-white dark:bg-stone-800/80 rounded-xl p-4 sm:p-5 border border-stone-200 dark:border-stone-700/80 shadow-xs">
            <div className="flex items-center justify-between mb-3 text-xs text-stone-500 dark:text-stone-400">
              <span className="font-semibold uppercase tracking-wider">Target Exam Sentence</span>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setShowTranslation(!showTranslation)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                    showTranslation
                      ? 'bg-stone-100 text-stone-700 dark:bg-stone-700 dark:text-stone-200'
                      : 'text-stone-400 hover:text-stone-600'
                  }`}
                >
                  {showTranslation ? 'Hide English' : 'Show English'}
                </button>
              </div>
            </div>

            {/* Question Text */}
            <p className="text-base sm:text-lg font-medium text-stone-900 dark:text-stone-100 leading-relaxed font-sans whitespace-pre-wrap">
              {question.prompt}
            </p>

            {/* Translation */}
            {showTranslation && (
              <div className="mt-3 pt-3 border-t border-stone-100 dark:border-stone-700/60 text-xs sm:text-sm text-stone-600 dark:text-stone-300 italic">
                {research?.translation || question.explanation}
              </div>
            )}

            {/* Audio Controller Bar */}
            <div className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-700/60 flex items-center justify-between">
              <button
                onClick={handlePlayAudio}
                disabled={isPlayingAudio}
                className="flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <Volume2 className={`w-4 h-4 ${isPlayingAudio ? 'animate-pulse text-indigo-600' : ''}`} />
                <span>{isPlayingAudio ? 'Playing Pronunciation...' : 'Listen to Native Audio'}</span>
              </button>

              <div className="flex items-center space-x-1 text-xs">
                <span className="text-stone-400 mr-1 text-[11px]">Speed:</span>
                {[0.75, 1.0, 1.25].map((spd) => (
                  <button
                    key={spd}
                    onClick={() => setSpeechSpeed(spd)}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors ${
                      speechSpeed === spd
                        ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 font-bold'
                        : 'text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Grammar & Structural Rule Spotlight */}
          <div className="bg-white dark:bg-stone-800/80 rounded-xl p-4 sm:p-5 border border-stone-200 dark:border-stone-700/80 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-bold text-stone-900 dark:text-white uppercase tracking-wider">
                  Target Pattern & Structural Rule
                </h3>
              </div>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                Official {examLabel} Benchmark
              </span>
            </div>

            <div className="p-3 bg-stone-50 dark:bg-stone-900/60 rounded-lg border border-stone-200/80 dark:border-stone-800">
              <div className="text-sm font-bold text-stone-900 dark:text-white font-mono">
                {research?.grammarPoint || question.explanation}
              </div>
              {research?.grammarFormula && (
                <div className="mt-1 text-xs font-mono text-indigo-700 dark:text-indigo-400">
                  Formula: {research.grammarFormula}
                </div>
              )}
              <div className="mt-2 text-xs sm:text-sm text-stone-600 dark:text-stone-300">
                {research?.englishExplanation || question.explanation}
              </div>
            </div>

            {/* Common Pitfall */}
            {research?.commonPitfall && (
              <div className="flex items-start space-x-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-3 rounded-lg border border-amber-200 dark:border-amber-900/50">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <span className="font-bold">Exam Trap to Avoid:</span> {research.commonPitfall}
                </div>
              </div>
            )}
          </div>

          {/* Syntactic & Particle Breakdown */}
          {research?.syntaxBreakdown && research.syntaxBreakdown.length > 0 && (
            <div className="bg-white dark:bg-stone-800/80 rounded-xl p-4 sm:p-5 border border-stone-200 dark:border-stone-700/80 shadow-xs space-y-3">
              <div className="flex items-center space-x-2">
                <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-bold text-stone-900 dark:text-white uppercase tracking-wider">
                  Syntactic & Particle Anatomy
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {research.syntaxBreakdown.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-stone-50 dark:bg-stone-900/50 rounded-lg border border-stone-100 dark:border-stone-800 flex items-start justify-between space-x-3 text-xs"
                  >
                    <div>
                      <span className="font-bold font-mono text-stone-900 dark:text-stone-100 text-sm">
                        {item.part}
                      </span>
                      <p className="text-stone-500 dark:text-stone-400 mt-0.5">{item.detail}</p>
                    </div>
                    <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-semibold bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                      {item.role}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Distractor Analysis: Why other choices are wrong */}
          <div className="bg-white dark:bg-stone-800/80 rounded-xl p-4 sm:p-5 border border-stone-200 dark:border-stone-700/80 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <HelpCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-bold text-stone-900 dark:text-white uppercase tracking-wider">
                  Distractor Analysis (なぜ他の選択肢は間違いか)
                </h3>
              </div>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Exam creators intentionally place plausible decoys. Here is the exact linguistic reason each choice is correct or incorrect:
            </p>

            <div className="space-y-2 mt-2">
              {question.options?.map((opt, idx) => {
                const isCorrect = idx === question.correctIndex;
                const wasChosen = idx === userSelectedOption;
                const distractorInfo = research?.distractorAnalysis?.find(
                  (d) => d.optionIndex === idx
                );

                return (
                  <div
                    key={idx}
                    className={`p-3 rounded-lg border transition-colors ${
                      isCorrect
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80'
                        : wasChosen
                        ? 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/80'
                        : 'bg-stone-50 dark:bg-stone-900/40 border-stone-200/70 dark:border-stone-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center space-x-2">
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[11px] ${
                            isCorrect
                              ? 'bg-emerald-600 text-white'
                              : wasChosen
                              ? 'bg-rose-600 text-white'
                              : 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-semibold text-stone-900 dark:text-stone-100 text-sm">
                          {opt}
                        </span>
                      </div>

                      <div className="flex items-center space-x-2">
                        {wasChosen && !isCorrect && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 bg-rose-100 dark:bg-rose-950/80 px-2 py-0.5 rounded">
                            Your Answer
                          </span>
                        )}
                        {isCorrect && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 rounded flex items-center space-x-1">
                            <Check className="w-3 h-3 inline" />
                            <span>Correct Key</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="mt-2 text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                      {distractorInfo?.explanation ||
                        (isCorrect
                          ? 'This is the verified correct answer conforming to official test standards.'
                          : 'Distractor option that violates particle agreement or contextual semantic collocation.')}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* AI Tutor Deep Inquiry Box */}
          <div className="bg-indigo-50/60 dark:bg-indigo-950/30 rounded-xl p-4 sm:p-5 border border-indigo-100 dark:border-indigo-900/50 space-y-3">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-bold text-indigo-950 dark:text-indigo-200 uppercase tracking-wider">
                Ask AI Research Tutor (Gemini 3.8 Flash)
              </h3>
            </div>
            <p className="text-xs text-indigo-900/80 dark:text-indigo-300">
              Have a question about why this grammar point is used instead of another? Enter your question below for instant linguistic clarification:
            </p>

            <div className="flex space-x-2">
              <input
                type="text"
                value={userInquiry}
                onChange={(e) => setUserInquiry(e.target.value)}
                placeholder="e.g. Why can't I use 〜わけではない here?"
                className="flex-1 px-3 py-2 text-xs rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                onKeyDown={(e) => e.key === 'Enter' && handleAskAIResearch()}
              />
              <button
                onClick={handleAskAIResearch}
                disabled={isQueryingAI}
                className="px-4 py-2 bg-indigo-900 text-white rounded-lg text-xs font-semibold hover:bg-indigo-800 disabled:opacity-50 transition-colors flex items-center space-x-1"
              >
                {isQueryingAI ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <>
                    <span>Ask AI</span>
                    <Send className="w-3 h-3" />
                  </>
                )}
              </button>
            </div>

            {/* AI Custom Response */}
            {aiCustomInsight && (
              <div className="mt-3 p-4 bg-white dark:bg-stone-900 rounded-lg border border-indigo-200 dark:border-indigo-800/60 text-xs space-y-2 animate-in fade-in duration-200">
                <div className="font-bold text-indigo-950 dark:text-indigo-300 flex items-center space-x-1.5">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                  <span>Exam Clearing Strategy:</span>
                </div>
                <p className="text-stone-700 dark:text-stone-300 leading-relaxed">
                  {aiCustomInsight.examClearingTip}
                </p>
                {aiCustomInsight.particleNuance && (
                  <div className="pt-2 border-t border-stone-100 dark:border-stone-800 text-stone-600 dark:text-stone-400">
                    <span className="font-semibold text-stone-800 dark:text-stone-200">Particle Nuance: </span>
                    {aiCustomInsight.particleNuance}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Test a Practice Variation Drill */}
          <div className="bg-white dark:bg-stone-800/80 rounded-xl p-4 sm:p-5 border border-stone-200 dark:border-stone-700/80 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Flame className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <h3 className="text-sm font-bold text-stone-900 dark:text-white uppercase tracking-wider">
                  Test a Variation Drill
                </h3>
              </div>
              <button
                onClick={handleGenerateVariation}
                disabled={isLoadingVariation}
                className="text-xs font-semibold px-3 py-1 bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700 rounded-lg transition-colors flex items-center space-x-1.5 disabled:opacity-50"
              >
                {isLoadingVariation ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <>
                    <Sparkles className="w-3 h-3 text-indigo-500" />
                    <span>Generate Practice Variation</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-xs text-stone-500 dark:text-stone-400">
              Clear the mock exam by proving mastery of the pattern in a fresh context:
            </p>

            {variationQuiz ? (
              <div className="p-4 bg-stone-50 dark:bg-stone-900/60 rounded-xl border border-stone-200 dark:border-stone-700/80 space-y-3 animate-in fade-in duration-200">
                <p className="text-sm font-medium text-stone-900 dark:text-white leading-relaxed">
                  {variationQuiz.prompt}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                  {variationQuiz.options?.map((opt: string, idx: number) => {
                    const isSelected = selectedVariationOption === idx;
                    const isRight = idx === variationQuiz.correctIndex;
                    const showResult = selectedVariationOption !== null;

                    return (
                      <button
                        key={idx}
                        onClick={() => setSelectedVariationOption(idx)}
                        className={`p-2.5 rounded-lg border text-xs text-left font-medium transition-all flex items-center justify-between ${
                          showResult && isRight
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-bold'
                            : showResult && isSelected && !isRight
                            ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-200'
                            : isSelected
                            ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-500 text-indigo-900 dark:text-indigo-200'
                            : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:border-indigo-300'
                        }`}
                      >
                        <span>
                          ({idx + 1}) {opt}
                        </span>
                        {showResult && isRight && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                        {showResult && isSelected && !isRight && (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedVariationOption !== null && (
                  <div className="pt-2 text-xs text-stone-600 dark:text-stone-300 border-t border-stone-200/80 dark:border-stone-800">
                    <span className="font-semibold text-stone-900 dark:text-white">Explanation: </span>
                    {variationQuiz.explanation}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 text-center border border-dashed border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-400">
                Click "Generate Practice Variation" above to test yourself on a live AI variation.
              </div>
            )}
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="p-4 border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 flex items-center justify-between">
          <span className="text-xs text-stone-500 dark:text-stone-400 font-mono">
            Fuji Japanese Academy • Academic Exam Engine
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 rounded-lg text-xs font-semibold hover:bg-stone-800 dark:hover:bg-stone-200 transition-colors"
          >
            Done Researching
          </button>
        </div>
      </div>
    </div>
  );
};
