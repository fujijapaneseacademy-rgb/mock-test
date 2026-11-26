import React, { useState, useMemo } from 'react';
import { Batch } from '../types';
import { CurrencyCode, formatISTToLocal, formatPlanPrice } from '../utils/currency';
import {
  FileText,
  Printer,
  Award,
  Compass,
  Globe,
  CheckCircle2,
  ExternalLink,
  Clock,
  Briefcase,
} from 'lucide-react';

interface CareerAndGlobalHubProps {
  batches: Batch[];
  currency: CurrencyCode;
}

type CareerSubTab = 'rirekisho' | 'hsp-visa' | 'placement' | 'global-batches';

const PLACEMENT_QUESTIONS = [
  {
    id: 'q1',
    level: 'N5',
    prompt: 'N5: 昨日、友達（　）図書館へ勉強しに行きました。',
    options: ['と', 'を', 'へ', 'が'],
    correct: 0,
  },
  {
    id: 'q2',
    level: 'N4',
    prompt: 'N4: 日本語がもっと上手に（　）、毎日ニュースを聞いています。',
    options: ['なるために', 'なるように', 'なると', 'なれば'],
    correct: 1,
  },
  {
    id: 'q3',
    level: 'N3',
    prompt: 'N3: 会議の資料は、部長に確認して（　）から送付いたします。',
    options: ['いただいて', 'くださって', 'あげて', 'くれて'],
    correct: 0,
  },
  {
    id: 'q4',
    level: 'N2',
    prompt: 'N2: プロジェクトの納期に間に合わせる（　）、週末も対応した。',
    options: ['べく', 'わけ', 'もの', 'こと'],
    correct: 0,
  },
  {
    id: 'q5',
    level: 'N1',
    prompt: 'N1: 長年の努力が実を結び、新システムの開発に成功した（　）である。',
    options: ['次第', 'ばかり', 'つつ', 'ながら'],
    correct: 0,
  },
];

const GLOBAL_BATCH_SLOTS = [
  { id: 'gb-1', title: 'JLPT N5 Fast-Track (Weekday Morning)', level: 'N5', days: 'Mon–Fri', istHour: 7, istMin: 30, seats: 6 },
  { id: 'gb-2', title: 'JLPT N4 Working Professionals (Evening)', level: 'N4', days: 'Mon–Fri', istHour: 20, istMin: 0, seats: 4 },
  { id: 'gb-3', title: 'JLPT N3 IT Career & Keigo Bridge (Weekend)', level: 'N3', days: 'Sat–Sun', istHour: 10, istMin: 30, seats: 5 },
  { id: 'gb-4', title: 'JLPT N2 / N1 Executive & HSP Track', level: 'N2/N1', days: 'Sat–Sun', istHour: 18, istMin: 30, seats: 3 },
];

export const CareerAndGlobalHub: React.FC<CareerAndGlobalHubProps> = ({ batches, currency }) => {
  const [subTab, setSubTab] = useState<CareerSubTab>('rirekisho');

  // 1. Rirekisho state
  const [fullName, setFullName] = useState('Aarav Sharma');
  const [katakanaName, setKatakanaName] = useState('アーラブ・シャルマ');
  const [targetRole, setTargetRole] = useState('Full-Stack Software Engineer (フルスタックエンジニア)');
  const [jlptLevel, setJlptLevel] = useState('JLPT N3 (N2 Studying)');
  const [techStack, setTechStack] = useState('TypeScript, React, Node.js, AWS, Docker, PostgreSQL');
  const [shibouDouki, setShibouDouki] = useState(
    '貴社の高い技術力とユーザー中心のプロダクト開発姿勢に強く惹かれ、これまで培ったReactおよびクラウド設計の経験を活かし、日本のIT現場で品質向上に貢献いたしたく志望いたしました。'
  );

  // 2. HSP Visa Points Calculator state
  const [degreePts, setDegreePts] = useState<number>(20); // Master's=20, Bachelor=10, PhD=30
  const [expPts, setExpPts] = useState<number>(10); // 3-4y=5, 5-6y=10, 7-9y=15, 10+y=20
  const [agePts, setAgePts] = useState<number>(15); // <30=15, 30-34=10, 35-39=5, 40+=0
  const [salaryPts, setSalaryPts] = useState<number>(25); // 5M=15, 6M=20, 7M=25, 8M=30, 9M=35, 10M+=40
  const [jlptPts, setJlptPts] = useState<number>(10); // N1=15, N2=10, None=0

  const totalHspPoints = degreePts + expPts + agePts + salaryPts + jlptPts;

  // 3. Placement Test state
  const [placementAnswers, setPlacementAnswers] = useState<Record<string, number>>({});
  const [placementSubmitted, setPlacementSubmitted] = useState<boolean>(false);

  const placementResult = useMemo(() => {
    let score = 0;
    PLACEMENT_QUESTIONS.forEach((q) => {
      if (placementAnswers[q.id] === q.correct) score++;
    });
    if (score <= 1) return { level: 'N5 Foundation Batch', summary: 'Start with Hiragana/Katakana & N5 Core Grammar.' };
    if (score === 2) return { level: 'N4 Bridge Batch', summary: 'Solid N5 base—ready for N4 Verb Conjugations & Te-form.' };
    if (score === 3) return { level: 'N3 IT Career Batch', summary: 'Intermediate readiness—focus on N3 Reading & Business Keigo.' };
    if (score === 4) return { level: 'N2 Professional Batch', summary: 'Strong command—ready for N2 Corporate Fluency & HSP +10 pts.' };
    return { level: 'N1 Mastery & Executive Track', summary: 'Advanced proficiency—target N1 & HSP +15 pts.' };
  }, [placementAnswers]);

  const whatsappDemoUrl = `https://wa.me/919071054569?text=${encodeURIComponent(
    `Hi Fuji Japanese Academy! I completed the 5-Minute Placement Test. Recommended Batch: ${placementResult.level}. I'd like to book a free demo class.`
  )}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
            <Briefcase className="w-3.5 h-3.5" />
            Japan Career & Global Academy
          </span>
          <h2 className="text-xl sm:text-2xl font-bold text-stone-900 mt-2">
            IT Career Readiness & Global Batches
          </h2>
          <p className="text-sm text-stone-600 mt-1">
            Build your Japanese IT Rirekisho (履歴書), estimate Japan HSP PR visa points, take the 5-minute placement test, and view global live batch timings.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'rirekisho', label: 'IT Rirekisho (履歴書)', icon: FileText },
            { id: 'hsp-visa', label: 'HSP Visa Calculator', icon: Award },
            { id: 'placement', label: '5-Min Placement Test', icon: Compass },
            { id: 'global-batches', label: 'Global Live Batches', icon: Globe },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setSubTab(tab.id as CareerSubTab)}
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

      {/* 1. IT Rirekisho Builder */}
      {subTab === 'rirekisho' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 print:hidden">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">IT Rirekisho Details</h3>
              <button
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-lg bg-indigo-950 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-indigo-900 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-stone-700 block mb-1">Full Name (English)</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Furigana / Katakana (フリガナ)</label>
                <input
                  value={katakanaName}
                  onChange={(e) => setKatakanaName(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Target IT Role</label>
                <input
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">JLPT Level</label>
                <input
                  value={jlptLevel}
                  onChange={(e) => setJlptLevel(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="font-bold text-stone-700 block mb-1">Technical Stack (技術スタック)</label>
              <input
                value={techStack}
                onChange={(e) => setTechStack(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2"
              />
            </div>

            <div className="text-xs">
              <label className="font-bold text-stone-700 block mb-1">Shibou Douki (志望動機 - Motivation)</label>
              <textarea
                rows={4}
                value={shibouDouki}
                onChange={(e) => setShibouDouki(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2"
              />
            </div>
          </div>

          {/* Formatted Rirekisho Preview */}
          <div className="bg-white rounded-2xl border-2 border-stone-800 p-6 space-y-4 font-serif">
            <div className="flex items-center justify-between border-b-2 border-stone-800 pb-3">
              <h3 className="text-xl font-bold tracking-widest text-stone-900">履 歴 書 (RIREKISHO)</h3>
              <span className="text-xs text-stone-500">{new Date().toLocaleDateString('ja-JP')} 現在</span>
            </div>
            <div className="border border-stone-400 divide-y divide-stone-400 text-xs">
              <div className="p-2.5 bg-stone-50">
                <span className="text-[10px] text-stone-500 block">フリガナ</span>
                <span className="font-semibold text-stone-800">{katakanaName}</span>
              </div>
              <div className="p-2.5">
                <span className="text-[10px] text-stone-500 block">氏名 (Name)</span>
                <span className="text-lg font-bold text-stone-900">{fullName}</span>
              </div>
              <div className="p-2.5 grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-stone-500 block">希望職種 (Target Role)</span>
                  <span className="font-semibold text-stone-900">{targetRole}</span>
                </div>
                <div>
                  <span className="text-[10px] text-stone-500 block">日本語能力 (Japanese)</span>
                  <span className="font-semibold text-indigo-900">{jlptLevel}</span>
                </div>
              </div>
              <div className="p-2.5">
                <span className="text-[10px] text-stone-500 block">保有技術・スキル (Tech Stack)</span>
                <span className="font-sans text-stone-800">{techStack}</span>
              </div>
              <div className="p-3 min-h-[110px]">
                <span className="text-[10px] text-stone-500 block mb-1">志望動機 (Motivation)</span>
                <p className="text-sm leading-relaxed text-stone-900">{shibouDouki}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Japan HSP Visa Points Calculator */}
      {subTab === 'hsp-visa' && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 max-w-3xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
            <div>
              <h3 className="text-lg font-bold text-stone-900">Japan Highly Skilled Professional (HSP) Points</h3>
              <p className="text-xs text-stone-500">
                70+ pts qualifies for Permanent Residency (PR) in 3 years; 80+ pts qualifies in just 1 year!
              </p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-mono font-bold text-indigo-950">{totalHspPoints} pts</div>
              <div
                className={`text-xs font-bold ${
                  totalHspPoints >= 80
                    ? 'text-emerald-700'
                    : totalHspPoints >= 70
                    ? 'text-indigo-700'
                    : 'text-amber-700'
                }`}
              >
                {totalHspPoints >= 80
                  ? 'Fast-Track 1-Year PR Eligible (80+)'
                  : totalHspPoints >= 70
                  ? '3-Year PR Eligible (70+)'
                  : `Need ${70 - totalHspPoints} more pts for HSP`}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-bold text-stone-700 block mb-1">Academic Degree</label>
              <select
                value={degreePts}
                onChange={(e) => setDegreePts(Number(e.target.value))}
                className="w-full rounded-xl border border-stone-300 p-2.5"
              >
                <option value={30}>Doctorate / PhD (+30 pts)</option>
                <option value={20}>Master’s Degree (+20 pts)</option>
                <option value={10}>Bachelor’s Degree (+10 pts)</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-stone-700 block mb-1">IT Work Experience</label>
              <select
                value={expPts}
                onChange={(e) => setExpPts(Number(e.target.value))}
                className="w-full rounded-xl border border-stone-300 p-2.5"
              >
                <option value={20}>10+ Years (+20 pts)</option>
                <option value={15}>7–9 Years (+15 pts)</option>
                <option value={10}>5–6 Years (+10 pts)</option>
                <option value={5}>3–4 Years (+5 pts)</option>
                <option value={0}>Under 3 Years (+0 pts)</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-stone-700 block mb-1">Age Bracket</label>
              <select
                value={agePts}
                onChange={(e) => setAgePts(Number(e.target.value))}
                className="w-full rounded-xl border border-stone-300 p-2.5"
              >
                <option value={15}>Under 30 (+15 pts)</option>
                <option value={10}>30–34 (+10 pts)</option>
                <option value={5}>35–39 (+5 pts)</option>
                <option value={0}>40+ (+0 pts)</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-stone-700 block mb-1">Expected Annual Salary (JPY)</label>
              <select
                value={salaryPts}
                onChange={(e) => setSalaryPts(Number(e.target.value))}
                className="w-full rounded-xl border border-stone-300 p-2.5"
              >
                <option value={40}>¥10M+ (+40 pts)</option>
                <option value={35}>¥9M–9.9M (+35 pts)</option>
                <option value={30}>¥8M–8.9M (+30 pts)</option>
                <option value={25}>¥7M–7.9M (+25 pts)</option>
                <option value={20}>¥6M–6.9M (+20 pts)</option>
                <option value={15}>¥5M–5.9M (+15 pts)</option>
                <option value={10}>¥4M–4.9M (+10 pts)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="font-bold text-stone-700 block mb-1">JLPT Bonus Points</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'JLPT N1 (+15 pts)', val: 15 },
                  { label: 'JLPT N2 (+10 pts)', val: 10 },
                  { label: 'N3 / None (+0 pts)', val: 0 },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    onClick={() => setJlptPts(opt.val)}
                    className={`py-2.5 px-3 rounded-xl border font-bold cursor-pointer ${
                      jlptPts === opt.val
                        ? 'bg-indigo-950 text-white border-indigo-950'
                        : 'bg-stone-50 text-stone-700 border-stone-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. 5-Minute Level Placement Test */}
      {subTab === 'placement' && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 max-w-2xl mx-auto space-y-5">
          <div>
            <h3 className="text-lg font-bold text-stone-900">5-Minute JLPT Level Placement Test</h3>
            <p className="text-xs text-stone-500">
              Answer 5 quick questions (N5 → N1) to find your recommended Fuji Japanese Academy batch.
            </p>
          </div>

          <div className="space-y-4">
            {PLACEMENT_QUESTIONS.map((q, idx) => (
              <div key={q.id} className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-2.5">
                <div className="text-xs font-bold text-indigo-800">
                  Question {idx + 1} · {q.level}
                </div>
                <div className="text-sm font-bold text-stone-900">{q.prompt}</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {q.options.map((opt, oIdx) => (
                    <button
                      key={opt}
                      onClick={() => setPlacementAnswers((p) => ({ ...p, [q.id]: oIdx }))}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                        placementAnswers[q.id] === oIdx
                          ? 'bg-indigo-950 text-white border-indigo-950'
                          : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-100'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={() => setPlacementSubmitted(true)}
            className="w-full py-3 rounded-xl bg-indigo-950 text-white text-sm font-bold hover:bg-indigo-900 cursor-pointer"
          >
            Get My Recommended Batch
          </button>

          {placementSubmitted && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-emerald-900 font-bold text-base">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span>Recommended: {placementResult.level}</span>
              </div>
              <p className="text-xs text-emerald-900">{placementResult.summary}</p>
              <a
                href={whatsappDemoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
              >
                <span>Book Free Demo via WhatsApp</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      )}

      {/* 4. Global Timezone-Aware Live Batches */}
      {subTab === 'global-batches' && (
        <div className="space-y-4">
          <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-indigo-950">
              <span className="font-bold">Global Pricing & Auto-Converted Schedule:</span> Showing plans in{' '}
              <strong>{currency}</strong> ({formatPlanPrice('annual', currency)}/yr) and batch timings in both{' '}
              <strong>IST</strong> and your local browser timezone.
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white text-indigo-900 border border-indigo-200">
              Active Academy Batches: {batches.length}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {GLOBAL_BATCH_SLOTS.map((slot) => {
              const converted = formatISTToLocal(slot.istHour, slot.istMin);
              return (
                <div
                  key={slot.id}
                  className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-900 text-xs font-bold">
                      {slot.level}
                    </span>
                    <span className="text-xs font-semibold text-rose-700">{slot.seats} seats left</span>
                  </div>
                  <h4 className="text-base font-bold text-stone-900">{slot.title}</h4>
                  <div className="text-xs text-stone-600 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-stone-400" />
                      <span>
                        <strong>{slot.days}:</strong> {converted.istTimeStr}
                      </span>
                    </div>
                    <div className="text-indigo-800 font-semibold pl-5">
                      Your Local Time: {converted.localTimeStr} ({converted.localTimeZone})
                    </div>
                  </div>
                  <a
                    href={`https://wa.me/919071054569?text=${encodeURIComponent(
                      `Hi! I'd like to join the ${slot.title} (${converted.istTimeStr}).`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-900 hover:underline pt-1"
                  >
                    <span>Reserve Seat on WhatsApp</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
