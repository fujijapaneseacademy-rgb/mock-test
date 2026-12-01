import React, { useState } from 'react';
import { ExamResult, MockExam, ExamQuestion } from '../types';
import { playJapaneseAudio } from '../utils/audioSpeech';
import { ExamResearchDrawer } from './ExamResearchDrawer';
import {
  Sparkles,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Volume2,
  ArrowRight,
  RotateCcw,
  Award,
} from 'lucide-react';

interface DiagnosticReportViewProps {
  result: ExamResult;
  exam?: MockExam;
  onBackToDashboard: () => void;
  onRetakeExam: () => void;
  onOpenSRS: () => void;
}

export const DiagnosticReportView: React.FC<DiagnosticReportViewProps> = ({
  result,
  exam,
  onBackToDashboard,
  onRetakeExam,
  onOpenSRS,
}) => {
  const [activeTab, setActiveTab] = useState<'ai-diagnostic' | 'open-ended' | 'answer-key'>('ai-diagnostic');
  const [revealedDrills, setRevealedDrills] = useState<Record<number, boolean>>({});

  // Research Drawer State
  const [researchQuestion, setResearchQuestion] = useState<ExamQuestion | null>(null);
  const [isResearchDrawerOpen, setIsResearchDrawerOpen] = useState<boolean>(false);

  const { aiDiagnostic } = result;

  const toggleDrill = (idx: number) => {
    setRevealedDrills((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handlePronounce = (text: string) => {
    playJapaneseAudio(text, 0.9);
  };

  const handleOpenResearch = (question: ExamQuestion) => {
    setResearchQuestion(question);
    setIsResearchDrawerOpen(true);
  };

  const isNatTest = result.track === 'nat_test';
  const trackLabel = isNatTest ? 'NAT-TEST' : 'JLPT';

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-16 px-3 sm:px-4">
      {/* Top Banner & Overview */}
      <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-stone-200 dark:border-stone-700">
          <div>
            <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-medium">
              <button
                onClick={onBackToDashboard}
                className="text-stone-700 dark:text-stone-200 hover:text-stone-900 font-semibold cursor-pointer"
              >
                ← Dashboard
              </button>
              <span aria-hidden="true">·</span>
              <span>Official Mock Exam Diagnostic Report</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${isNatTest ? 'text-rose-600' : 'text-indigo-600'}`}>
                {trackLabel} {result.level}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-white mt-1">
              {result.examTitle}
            </h1>
            <p className="text-xs text-stone-500 mt-0.5">
              Completed on {new Date(result.timestamp).toLocaleDateString()} · Powered by{' '}
              {result.source === 'gemini-ai' ? 'Gemini 3.8 Flash' : 'Fuji Pedagogical Engine'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onRetakeExam}
              className="px-4 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 rounded-xl transition-colors cursor-pointer"
            >
              Retake Exam
            </button>
            <button
              onClick={onOpenSRS}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-xl transition-colors cursor-pointer"
            >
              Reinforce in SRS
            </button>
          </div>
        </div>

        {/* Score & Scaled Performance Hero */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-center">
          {/* Main Score Dial */}
          <div className="p-5 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200 dark:border-stone-800 text-center">
            <div className="text-xs text-stone-500 font-medium">Exam Scaled Score</div>
            <div className="mt-2 text-4xl sm:text-5xl font-black font-mono tabular-nums text-stone-900 dark:text-white">
              {result.percentage}%
            </div>
            <div className="text-xs text-stone-600 dark:text-stone-300 mt-1">
              {result.score} of {result.maxScore} points
            </div>
            <div
              className={`mt-2 text-xs font-semibold ${
                result.passedFinal ?? result.passedOverall ?? result.percentage >= 60
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {result.passedFinal ?? result.passedOverall ?? result.percentage >= 60
                ? '✓ Official Passing Cutoff Met (合格)'
                : '▲ Below Target Benchmark Margin (不合格)'}
            </div>
          </div>

          {/* AI Diagnostic Holistic Index */}
          <div className="p-5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/60 text-center">
            <div className="text-xs text-indigo-900 dark:text-indigo-300 font-medium">AI Holistic Mastery Index</div>
            <div className="mt-2 text-4xl sm:text-5xl font-black font-mono tabular-nums text-indigo-950 dark:text-indigo-200">
              {aiDiagnostic.scoreOutOf100}
              <span className="text-lg font-normal text-indigo-700">/100</span>
            </div>
            <div className="text-xs text-indigo-800 dark:text-indigo-400 mt-1">Linguistic Quality & Fluency</div>
            <div className="mt-2 text-xs font-semibold text-indigo-900 dark:text-indigo-300">
              {aiDiagnostic.scoreOutOf100 >= 80 ? 'Exceptional Accuracy' : 'Solid Progress, Target Weak Spots'}
            </div>
          </div>

          {/* Section Breakdown Mini List */}
          <div className="space-y-2 text-xs">
            <div className="font-semibold text-stone-800 dark:text-stone-200 mb-2">Sectional Breakdown & Cutoffs:</div>
            {result.sectionBreakdown.map((sec: any, idx: number) => (
              <div key={idx} className="flex justify-between items-center py-1 border-b border-stone-100 dark:border-stone-800">
                <span className="text-stone-600 dark:text-stone-400 truncate max-w-[140px]">
                  {sec.japaneseTitle || sec.sectionTitle}
                </span>
                <div className="flex items-center space-x-2">
                  <span className="font-mono tabular-nums font-semibold text-stone-900 dark:text-white">
                    {sec.earned} / {sec.total} pts
                  </span>
                  {sec.passedCutoff !== undefined && (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                        sec.passedCutoff
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {sec.passedCutoff ? 'Pass' : 'Cutoff Fail'}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* AI Evaluator Summary Callout */}
        <div className="bg-stone-50/80 dark:bg-stone-900/60 p-5 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-stone-900 dark:text-stone-100">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            <span>Examiner Diagnostic Summary</span>
            <span aria-hidden="true">·</span>
            <span className="text-stone-500 font-normal">Personalized Diagnostic Feedback</span>
          </div>
          <p className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed font-sans">
            {aiDiagnostic.overallSummary}
          </p>
        </div>
      </div>

      {/* Report Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-stone-200 dark:border-stone-800 text-sm font-medium">
        <button
          onClick={() => setActiveTab('ai-diagnostic')}
          className={`pb-3 px-4 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'ai-diagnostic'
              ? 'border-indigo-900 dark:border-indigo-400 text-indigo-950 dark:text-indigo-300 font-bold'
              : 'border-transparent text-stone-500 hover:text-stone-900 dark:hover:text-stone-300'
          }`}
        >
          Detailed Linguistic Analysis & Drills
        </button>
        <button
          onClick={() => setActiveTab('open-ended')}
          className={`pb-3 px-4 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'open-ended'
              ? 'border-indigo-900 dark:border-indigo-400 text-indigo-950 dark:text-indigo-300 font-bold'
              : 'border-transparent text-stone-500 hover:text-stone-900 dark:hover:text-stone-300'
          }`}
        >
          Writing Critique ({aiDiagnostic.openEndedCritique?.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('answer-key')}
          className={`pb-3 px-4 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'answer-key'
              ? 'border-indigo-900 dark:border-indigo-400 text-indigo-950 dark:text-indigo-300 font-bold'
              : 'border-transparent text-stone-500 hover:text-stone-900 dark:hover:text-stone-300'
          }`}
        >
          Complete Exam Answer Key & Research
        </button>
      </div>

      {/* Tab 1: Detailed Linguistic Analysis */}
      {activeTab === 'ai-diagnostic' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white dark:bg-stone-800 p-6 rounded-2xl border border-stone-200 dark:border-stone-700 space-y-2">
              <h3 className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                Grammar & Clause Synthetics
              </h3>
              <p className="text-xs sm:text-sm text-stone-800 dark:text-stone-200 leading-relaxed">
                {aiDiagnostic.grammarAnalysis}
              </p>
            </div>

            <div className="bg-white dark:bg-stone-800 p-6 rounded-2xl border border-stone-200 dark:border-stone-700 space-y-2">
              <h3 className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                Particle Precision (助詞)
              </h3>
              <p className="text-xs sm:text-sm text-stone-800 dark:text-stone-200 leading-relaxed">
                {aiDiagnostic.particleMastery}
              </p>
            </div>

            <div className="bg-white dark:bg-stone-800 p-6 rounded-2xl border border-stone-200 dark:border-stone-700 space-y-2">
              <h3 className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                Kanji & Vocabulary Nuance
              </h3>
              <p className="text-xs sm:text-sm text-stone-800 dark:text-stone-200 leading-relaxed">
                {aiDiagnostic.kanjiVocabularyFeedback}
              </p>
            </div>
          </div>

          {/* Actionable Recommendations */}
          <div className="bg-white dark:bg-stone-800 p-6 rounded-2xl border border-stone-200 dark:border-stone-700 space-y-4">
            <h3 className="text-sm font-bold text-stone-900 dark:text-white uppercase tracking-wider">
              High-Yield Action Items for Test Day Clearance
            </h3>
            <ul className="space-y-2.5 text-xs sm:text-sm text-stone-700 dark:text-stone-300">
              {aiDiagnostic.actionableSteps?.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Tab 2: Open-Ended Critique */}
      {activeTab === 'open-ended' && (
        <div className="space-y-6">
          {aiDiagnostic.openEndedCritique?.map((critique, idx) => (
            <div key={idx} className="bg-white dark:bg-stone-800 p-6 rounded-2xl border border-stone-200 dark:border-stone-700 space-y-4">
              <div className="flex justify-between items-start">
                <h4 className="text-xs font-bold text-stone-500 uppercase">
                  Writing Prompt {idx + 1}
                </h4>
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                  {typeof critique.score === 'number'
                    ? `Quality Score: ${critique.score}/100`
                    : 'AI score unavailable'}
                </span>
              </div>

              <div className="p-3 bg-stone-50 dark:bg-stone-900 rounded-lg text-xs font-medium text-stone-700 dark:text-stone-300">
                {critique.questionPrompt}
              </div>

              <div className="p-3 rounded-lg border border-stone-200 dark:border-stone-700 text-xs">
                <span className="font-semibold text-stone-500">Your Sentence: </span>
                <span className="font-sans text-stone-900 dark:text-white">{critique.userText}</span>
              </div>

              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200">
                <span className="font-bold">Native Japanese Model: </span>
                <span className="font-sans">{critique.correction}</span>
              </div>

              <div className="p-3 bg-stone-50 dark:bg-stone-900 rounded-lg text-xs text-stone-600 dark:text-stone-300">
                <span className="font-semibold text-stone-900 dark:text-white">Feedback: </span>
                {critique.feedback}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: Complete Answer Key with Research Trigger */}
      {activeTab === 'answer-key' && (
        <div className="space-y-6">
          {exam ? (
            exam.sections.map((sec) => (
              <div key={sec.id} className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-6 space-y-4">
                <div className="flex justify-between items-center pb-2 border-b border-stone-100 dark:border-stone-700">
                  <h3 className="text-sm font-bold text-stone-900 dark:text-white">
                    {sec.title} ({sec.japaneseTitle})
                  </h3>
                </div>

                <div className="space-y-4">
                  {sec.questions.map((q, qIdx) => {
                    const isMcq = q.type === 'mcq';
                    const userAnswerIdx = result.userMcqAnswers[q.id];
                    const isCorrect = isMcq && userAnswerIdx === q.correctIndex;

                    return (
                      <div
                        key={q.id}
                        className={`p-4 sm:p-5 rounded-xl border text-xs sm:text-sm space-y-3 ${
                          isCorrect
                            ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                            : 'bg-rose-50/30 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/60'
                        }`}
                      >
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-bold text-stone-800 dark:text-stone-200">
                            {q.mondaiLabel || `Question ${qIdx + 1}`} ({q.points} pts)
                          </span>
                          <div className="flex items-center space-x-2">
                            <span
                              className={`font-semibold ${
                                isCorrect ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {isCorrect ? '✓ Correct' : isMcq ? '✕ Incorrect' : 'Evaluated'}
                            </span>
                            <button
                              onClick={() => handleOpenResearch(q)}
                              className="px-2.5 py-1 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-indigo-900 dark:text-indigo-300 font-bold text-xs rounded-lg border border-indigo-200 dark:border-indigo-800 flex items-center space-x-1 shadow-xs cursor-pointer"
                            >
                              <BookOpen className="w-3 h-3 text-indigo-600" />
                              <span>Research (研究)</span>
                            </button>
                          </div>
                        </div>

                        <div className="font-medium text-stone-900 dark:text-white whitespace-pre-wrap leading-relaxed">
                          {q.prompt}
                        </div>

                        {isMcq && q.options && (
                          <div className="text-xs space-y-1.5 pt-1">
                            <div>
                              <span className="text-stone-500">Your Answer: </span>
                              <span
                                className={`font-semibold ${
                                  isCorrect ? 'text-emerald-800 dark:text-emerald-300' : 'text-rose-800 dark:text-rose-300'
                                }`}
                              >
                                {userAnswerIdx !== undefined
                                  ? `(${userAnswerIdx + 1}) ${q.options[userAnswerIdx]}`
                                  : 'No answer'}
                              </span>
                            </div>
                            <div>
                              <span className="text-stone-500">Correct Key: </span>
                              <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                                {q.correctIndex !== undefined
                                  ? `(${q.correctIndex + 1}) ${q.options[q.correctIndex]}`
                                  : ''}
                              </span>
                            </div>
                          </div>
                        )}

                        <div className="text-xs text-stone-600 dark:text-stone-300 bg-white/80 dark:bg-stone-900/80 p-3 rounded-lg border border-stone-200 dark:border-stone-800 mt-2">
                          <span className="font-semibold text-stone-900 dark:text-white">Explanation: </span>
                          {q.explanation}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          ) : (
            <div className="p-6 bg-white rounded-xl border border-stone-200 text-xs text-stone-500">
              Exam key recorded.
            </div>
          )}
        </div>
      )}

      {/* Research Drawer Modal */}
      <ExamResearchDrawer
        question={researchQuestion}
        track={result.track || 'jlpt'}
        level={result.level}
        userSelectedOption={researchQuestion ? result.userMcqAnswers[researchQuestion.id] : undefined}
        isOpen={isResearchDrawerOpen}
        onClose={() => setIsResearchDrawerOpen(false)}
      />
    </div>
  );
};
