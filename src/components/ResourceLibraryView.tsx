import React, { useMemo, useRef, useState } from 'react';
import {
  FileText,
  Headphones,
  Image as ImageIcon,
  Download,
  ExternalLink,
  Eye,
  Printer,
  FolderOpen,
  Play,
  Pause,
  ZoomIn,
  X,
  BookOpen,
  ShieldAlert,
  Sparkles,
  Search,
} from 'lucide-react';
import { JLPTLevel, MockExam } from '../types';
import { mockExamsList } from '../data/mockExamsData';
import { natTestExamsList } from '../data/natTestExamsData';
import generatedManifest from '../data/generatedResources.json';

type LevelFilter = 'ALL' | JLPTLevel;
type CategoryFilter =
  | 'all'
  | 'exam-paper'
  | 'listening-audio'
  | 'listening-pictures'
  | 'grammar'
  | 'vocab-kanji'
  | 'official';

interface IndexedResourceItem {
  id: string;
  title: string;
  fileName: string;
  level: JLPTLevel;
  category: string;
  fileType: 'pdf' | 'audio' | 'image' | 'zip';
  url: string;
  relativePath: string;
  sizeBytes: number;
  sizeLabel: string;
  stem: string;
  pairedAudioUrl?: string;
  pairedImageUrl?: string;
  pairedPdfUrl?: string;
}

interface CuratedResourceCard {
  id: string;
  title: string;
  provider: string;
  levels: JLPTLevel[];
  category: CategoryFilter;
  description: string;
  formatBadge: string;
  links: { label: string; url: string }[];
}

const CURATED_OFFICIAL_PACKS: CuratedResourceCard[] = [
  {
    id: 'official-jlpt-workbooks',
    title: 'Official JLPT Practice Workbooks Vol. 1 & 2',
    provider: 'JEES & The Japan Foundation',
    levels: ['N5', 'N4', 'N3', 'N2', 'N1'],
    category: 'official',
    description:
      'Authentic full-length official practice booklets including question PDFs, Mondai listening picture sheets, answer keys, and native MP3 tracks.',
    formatBadge: 'PDF + Pictures + MP3',
    links: [
      { label: 'Workbooks Vol. 1 & 2', url: 'https://www.jlpt.jp/e/samples/sampleindex.html' },
    ],
  },
  {
    id: 'official-jlpt-samples',
    title: 'Official JLPT Sample Questions (N5–N1)',
    provider: 'JLPT Official Portal',
    levels: ['N5', 'N4', 'N3', 'N2', 'N1'],
    category: 'official',
    description:
      'Official sample test items covering Language Knowledge (Kanji, Vocabulary, Grammar), Reading Comprehension, and Listening.',
    formatBadge: 'Interactive + PDF + MP3',
    links: [{ label: 'Open Sample Questions', url: 'https://www.jlpt.jp/e/samples/sample09.html' }],
  },
  {
    id: 'japan-foundation-irodori',
    title: 'Japan Foundation IRODORI Starter & Elementary 1–2',
    provider: 'The Japan Foundation',
    levels: ['N5', 'N4'],
    category: 'official',
    description:
      'Illustrated communicative Japanese textbooks with downloadable unit PDFs and complete MP3 ZIP audio packs for N5 (Starter) and N4 (Elementary).',
    formatBadge: 'Illustrated PDF + MP3 ZIP',
    links: [
      { label: 'Starter (N5)', url: 'https://www.irodori.jpf.go.jp/en/starter/pdf.html' },
      { label: 'Elementary 1 (N4)', url: 'https://www.irodori.jpf.go.jp/en/elementary01/pdf.html' },
      { label: 'Elementary 2 (N4)', url: 'https://www.irodori.jpf.go.jp/en/elementary02/pdf.html' },
    ],
  },
  {
    id: 'nihongo-library-free',
    title: 'Nihongo Library N5/N4 Grammar & Vocabulary Interactive PDFs',
    provider: 'Nihongo Library',
    levels: ['N5', 'N4'],
    category: 'grammar',
    description:
      'Clean printable grammar reference sheets, verb conjugation charts, and interactive vocabulary drills tailored for beginner JLPT candidates.',
    formatBadge: 'Interactive PDF',
    links: [
      {
        label: 'Download Free Materials',
        url: 'https://nihongolibrary.com/home/free-japanese-study-materials/',
      },
    ],
  },
  {
    id: 'mlc-n5-802-vocab',
    title: 'MLC Japanese N5 802-Word Frequency Vocabulary + Audio',
    provider: 'Meguro Language Center',
    levels: ['N5'],
    category: 'vocab-kanji',
    description:
      'High-frequency 802-word JLPT N5 vocabulary PDF paired with native Japanese audio recordings for commuter review.',
    formatBadge: 'PDF + Native Audio',
    links: [{ label: 'Open N5 802-Word Pack', url: 'https://www.mlcjapanese.co.jp/n5_04_01.html' }],
  },
];

const GOOGLE_DRIVE_ARCHIVE_URL =
  'https://drive.google.com/drive/folders/1tBVRcFdhmR_iar07czvBebmX-19rKIn0';

interface ResourceLibraryViewProps {
  selectedLevel: JLPTLevel;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const ResourceLibraryView: React.FC<ResourceLibraryViewProps> = ({ selectedLevel }) => {
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Inline media viewers
  const [pdfPreview, setPdfPreview] = useState<IndexedResourceItem | null>(null);
  const [imageZoom, setImageZoom] = useState<IndexedResourceItem | null>(null);
  const [activeAudio, setActiveAudio] = useState<IndexedResourceItem | null>(null);
  const [audioSpeed, setAudioSpeed] = useState<number>(1.0);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const localResources: IndexedResourceItem[] = useMemo(
    () => ((generatedManifest as { resources?: IndexedResourceItem[] })?.resources || []),
    []
  );

  const filteredLocalResources = useMemo(() => {
    return localResources.filter((item) => {
      if (levelFilter !== 'ALL' && item.level !== levelFilter) return false;
      if (categoryFilter === 'exam-paper' && item.category !== 'exam-paper' && item.category !== 'answer-key') {
        return false;
      }
      if (categoryFilter === 'listening-audio' && item.category !== 'listening-audio') return false;
      if (categoryFilter === 'listening-pictures' && item.category !== 'listening-pictures') return false;
      if (categoryFilter === 'grammar' && item.category !== 'grammar') return false;
      if (
        categoryFilter === 'vocab-kanji' &&
        item.category !== 'vocabulary' &&
        item.category !== 'kanji'
      ) {
        return false;
      }
      if (categoryFilter === 'official' && !item.relativePath.toLowerCase().includes('official')) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.fileName.toLowerCase().includes(q) ||
          item.level.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [localResources, levelFilter, categoryFilter, searchQuery]);

  const filteredCurated = useMemo(() => {
    return CURATED_OFFICIAL_PACKS.filter((card) => {
      if (levelFilter !== 'ALL' && !card.levels.includes(levelFilter)) return false;
      if (categoryFilter !== 'all' && categoryFilter !== 'official' && card.category !== categoryFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          card.title.toLowerCase().includes(q) ||
          card.provider.toLowerCase().includes(q) ||
          card.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [levelFilter, categoryFilter, searchQuery]);

  const printableExams = useMemo(() => {
    const combined = [...mockExamsList, ...natTestExamsList];
    if (levelFilter === 'ALL') return combined;
    return combined.filter((ex) => {
      const normalized = ex.level.replace('Q', '');
      return ex.level === levelFilter || `N${normalized}` === levelFilter;
    });
  }, [levelFilter]);

  const handleToggleAudio = (item: IndexedResourceItem) => {
    if (activeAudio?.id === item.id && audioRef.current) {
      if (isAudioPlaying) {
        audioRef.current.pause();
        setIsAudioPlaying(false);
      } else {
        audioRef.current.playbackRate = audioSpeed;
        audioRef.current.play().catch(() => {});
        setIsAudioPlaying(true);
      }
      return;
    }
    setActiveAudio(item);
    setIsAudioPlaying(true);
    setTimeout(() => {
      if (audioRef.current) {
        audioRef.current.playbackRate = audioSpeed;
        audioRef.current.play().catch(() => setIsAudioPlaying(false));
      }
    }, 50);
  };

  const handlePrintExamPdf = (exam: MockExam) => {
    const win = window.open('', '_blank', 'width=960,height=800');
    if (!win) return;

    const sectionsHtml = exam.sections
      .map((sec, sIdx) => {
        const questionsHtml = sec.questions
          .map((q, qIdx) => {
            const optionsHtml =
              q.options && q.options.length > 0
                ? `<ol style="margin:8px 0 0 20px;padding:0;">${q.options
                    .map((opt, idx) => `<li style="margin:3px 0;">${idx + 1}. ${escapeHtml(opt)}</li>`)
                    .join('')}</ol>`
                : `<div style="margin-top:8px;border:1px dashed #cbd5e1;height:48px;border-radius:6px;"></div>`;

            return `
              <div style="margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid #e7e5e4;page-break-inside:avoid;">
                <div style="font-size:12px;color:#57534e;font-weight:600;">
                  Q${qIdx + 1} (${q.points} pts)${q.mondaiLabel ? ` · ${escapeHtml(q.mondaiLabel)}` : ''}
                </div>
                ${
                  q.readingPassage
                    ? `<div style="margin:8px 0;padding:10px;background:#fafaf9;border:1px solid #e7e5e4;border-radius:6px;font-size:13px;white-space:pre-wrap;">${escapeHtml(q.readingPassage)}</div>`
                    : ''
                }
                <div style="margin-top:6px;font-size:14px;font-weight:600;color:#1c1917;white-space:pre-wrap;">${escapeHtml(q.prompt)}</div>
                ${optionsHtml}
              </div>
            `;
          })
          .join('');

        return `
          <section style="margin-top:24px;">
            <h2 style="font-size:16px;border-bottom:2px solid #1e1b4b;padding-bottom:6px;color:#1e1b4b;">
              Section ${sIdx + 1}: ${escapeHtml(sec.title)} (${escapeHtml(sec.japaneseTitle)}) — ${sec.maxPoints} pts
            </h2>
            ${questionsHtml}
          </section>
        `;
      })
      .join('');

    const answerKeyHtml = exam.sections
      .map(
        (sec, sIdx) => `
        <div style="margin-bottom:14px;">
          <h3 style="font-size:14px;color:#1e1b4b;margin-bottom:6px;">Section ${sIdx + 1}: ${escapeHtml(sec.title)}</h3>
          ${sec.questions
            .map((q, qIdx) => {
              const ans =
                q.type === 'mcq' && q.options && typeof q.correctIndex === 'number'
                  ? `Option ${q.correctIndex + 1}: ${escapeHtml(q.options[q.correctIndex] || '')}`
                  : escapeHtml(q.modelAnswer || 'See rubric');
              return `<div style="font-size:12px;margin:4px 0;"><strong>Q${qIdx + 1}:</strong> ${ans} — <span style="color:#57534e;">${escapeHtml(q.explanation)}</span></div>`;
            })
            .join('')}
        </div>
      `
      )
      .join('');

    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${escapeHtml(exam.title)} — Fuji Japanese Academy Printable Paper</title>
          <style>
            body { font-family: 'Plus Jakarta Sans', 'Noto Sans JP', system-ui, sans-serif; color: #1c1917; margin: 32px; line-height: 1.5; }
            @media print { .no-print { display: none; } .page-break { page-break-before: always; } }
          </style>
        </head>
        <body>
          <div class="no-print" style="margin-bottom:16px;padding:10px 14px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:8px;display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:13px;font-weight:600;color:#1e1b4b;">Fuji Japanese Academy Print-Ready Exam Paper</span>
            <button onclick="window.print()" style="padding:8px 16px;background:#1e1b4b;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:600;">Print / Save as PDF</button>
          </div>
          <header style="border-bottom:3px solid #1e1b4b;padding-bottom:12px;margin-bottom:20px;">
            <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#4f46e5;font-weight:700;">Fuji Japanese Academy · 富士アカデミー</div>
            <h1 style="margin:4px 0;font-size:22px;">${escapeHtml(exam.title)}</h1>
            <div style="font-size:13px;color:#57534e;">Level: ${escapeHtml(exam.level)} · Duration: ${exam.durationMinutes} mins · Total: ${exam.totalPoints} pts (Pass: ${exam.passingScore} pts)</div>
          </header>
          ${sectionsHtml}
          <div class="page-break"></div>
          <header style="border-bottom:2px solid #059669;padding-bottom:8px;margin-bottom:16px;">
            <h2 style="margin:0;font-size:18px;color:#065f46;">Official Answer Key & Explanations — ${escapeHtml(exam.title)}</h2>
          </header>
          ${answerKeyHtml}
          <footer style="margin-top:32px;padding-top:12px;border-top:1px solid #e7e5e4;font-size:11px;color:#78716c;">
            Independent practice and study hub. Not affiliated with or endorsed by The Japan Foundation or JEES.
          </footer>
        </body>
      </html>
    `);
    win.document.close();
  };

  const getDownloadHref = (item: IndexedResourceItem) =>
    `/api/download?file=${encodeURIComponent(item.relativePath)}`;

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Google Drive Sync Banner */}
      <div className="bg-white rounded-3xl border border-stone-200 p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-900 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200/70">
              <FolderOpen className="w-3.5 h-3.5 text-indigo-600" />
              <span>JLPT & NAT-TEST Resource Hub · 資料ライブラリ</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Downloads, Past Papers & Listening Media
            </h1>
            <p className="text-sm text-stone-600 max-w-2xl">
              Organized strictly by JLPT level (N5–N1) with inline PDF previews, native speed-adjustable MP3 listening tracks, zoomable Mondai picture sheets, and print-ready Fuji exam papers.
            </p>
          </div>

          <a
            href={GOOGLE_DRIVE_ARCHIVE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2.5 px-5 py-3 rounded-2xl bg-gradient-to-r from-indigo-950 to-stone-900 hover:from-indigo-900 hover:to-stone-800 text-white text-xs sm:text-sm font-bold shadow-sm transition-all shrink-0"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>Open Academy Google Drive Archive</span>
            <ExternalLink className="w-4 h-4 opacity-80" />
          </a>
        </div>

        {/* Level Filter Tabs + Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-stone-100">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'] as LevelFilter[]).map((lvl) => (
              <button
                key={lvl}
                onClick={() => setLevelFilter(lvl)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  levelFilter === lvl
                    ? 'bg-indigo-950 text-white shadow-xs'
                    : lvl === selectedLevel
                    ? 'bg-indigo-50 text-indigo-900 border border-indigo-200 hover:bg-indigo-100'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {lvl === 'ALL' ? 'All Levels' : `JLPT ${lvl}`}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search papers, audio, grammar..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:border-indigo-700"
            />
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              { id: 'all', label: 'All Categories' },
              { id: 'exam-paper', label: 'Exam Papers (PDF)' },
              { id: 'listening-audio', label: 'Listening Audio (MP3)' },
              { id: 'listening-pictures', label: 'Picture Sheets' },
              { id: 'grammar', label: 'Grammar Guides' },
              { id: 'vocab-kanji', label: 'Vocabulary & Kanji' },
              { id: 'official', label: 'Official Free Packs' },
            ] as Array<{ id: CategoryFilter; label: string }>
          ).map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-3 py-1.5 rounded-full font-semibold border transition-colors cursor-pointer ${
                categoryFilter === cat.id
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Inline Native Audio Player Bar (when an MP3 is selected) */}
      {activeAudio && (
        <div className="bg-indigo-950 text-white rounded-2xl p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => handleToggleAudio(activeAudio)}
              className="w-10 h-10 rounded-xl bg-white text-indigo-950 flex items-center justify-center shrink-0 cursor-pointer hover:bg-stone-100"
              aria-label={isAudioPlaying ? 'Pause audio' : 'Play audio'}
            >
              {isAudioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-indigo-300 font-bold">
                JLPT {activeAudio.level} Listening Track
              </div>
              <div className="text-sm font-bold truncate">{activeAudio.title}</div>
            </div>
          </div>

          <audio
            ref={audioRef}
            src={activeAudio.url}
            onEnded={() => setIsAudioPlaying(false)}
            controls
            className="h-9 max-w-xs"
          />

          <div className="flex items-center gap-2 shrink-0">
            {[0.75, 1.0, 1.25].map((spd) => (
              <button
                key={spd}
                onClick={() => {
                  setAudioSpeed(spd);
                  if (audioRef.current) audioRef.current.playbackRate = spd;
                }}
                className={`px-2 py-1 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                  audioSpeed === spd ? 'bg-amber-400 text-stone-950' : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {spd}x
              </button>
            ))}
            <a
              href={getDownloadHref(activeAudio)}
              download={activeAudio.fileName}
              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>MP3</span>
            </a>
            <button
              onClick={() => {
                audioRef.current?.pause();
                setActiveAudio(null);
                setIsAudioPlaying(false);
              }}
              className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              aria-label="Close audio player"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Section 1: Locally Indexed Downloadable Files (public/downloads/) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-700" />
            <span>Local Academy Downloads ({filteredLocalResources.length})</span>
          </h2>
          <span className="text-xs text-stone-500 font-mono">
            Indexed from public/downloads/ via npm run sync:resources
          </span>
        </div>

        {filteredLocalResources.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-stone-300 p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-stone-800">
              No local files indexed in <code className="px-1.5 py-0.5 bg-stone-100 rounded text-xs">public/downloads/</code> for this filter yet.
            </p>
            <p className="text-xs text-stone-500 max-w-xl mx-auto">
              Drop your downloaded Google Drive folders (<code className="bg-stone-100 px-1 rounded">JLPT N5 Paper</code> – <code className="bg-stone-100 px-1 rounded">JLPT N1 Paper</code>) into <code className="bg-stone-100 px-1 rounded">public/downloads/</code> and run <code className="bg-stone-100 px-1 rounded">npm run sync:resources</code>, or use the Official Free Packs & Printable Fuji Exam Papers below.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredLocalResources.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-stone-200 p-4 shadow-2xs flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-900 border border-indigo-200">
                      JLPT {item.level}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 uppercase font-mono">
                      {item.fileType} · {item.sizeLabel}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-stone-900 line-clamp-2">{item.title}</h3>
                  <div className="text-[11px] text-stone-500 truncate">{item.relativePath}</div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100 text-xs">
                  {item.fileType === 'pdf' && (
                    <button
                      onClick={() => setPdfPreview(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-950 font-semibold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview PDF</span>
                    </button>
                  )}
                  {item.fileType === 'audio' && (
                    <button
                      onClick={() => handleToggleAudio(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-950 font-semibold cursor-pointer"
                    >
                      <Headphones className="w-3.5 h-3.5" />
                      <span>Play MP3</span>
                    </button>
                  )}
                  {item.fileType === 'image' && (
                    <button
                      onClick={() => setImageZoom(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-950 font-semibold cursor-pointer"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                      <span>Zoom Sheet</span>
                    </button>
                  )}
                  <a
                    href={getDownloadHref(item)}
                    download={item.fileName}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white font-semibold ml-auto"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Curated Official Free Resource Cards */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-emerald-700" />
          <span>Curated Official Free Packs (N5–N1)</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCurated.map((card) => (
            <div
              key={card.id}
              className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    {card.provider}
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-stone-600 bg-stone-100 px-2 py-0.5 rounded">
                    {card.formatBadge}
                  </span>
                </div>
                <h3 className="text-base font-bold text-stone-900">{card.title}</h3>
                <p className="text-xs text-stone-600 leading-relaxed">{card.description}</p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {card.levels.map((l) => (
                    <span
                      key={l}
                      className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-900"
                    >
                      {l}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-3 border-t border-stone-100">
                {card.links.map((lnk) => (
                  <a
                    key={lnk.url}
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition-colors"
                  >
                    <span>{lnk.label}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 3: Print-Ready Fuji Exam PDF Generator */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <Printer className="w-5 h-5 text-indigo-700" />
            <span>Print-Ready Fuji Mock Exam Papers & Answer Keys</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {printableExams.map((exam) => (
            <div
              key={exam.id}
              className="bg-white rounded-2xl border border-stone-200 p-4 shadow-2xs flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-900">
                    {exam.track === 'nat_test' ? 'NAT-TEST' : 'JLPT'} {exam.level}
                  </span>
                  <span className="font-mono text-stone-500">
                    {exam.durationMinutes}m · {exam.totalPoints} pts
                  </span>
                </div>
                <h3 className="text-sm font-bold text-stone-900">{exam.title}</h3>
                <p className="text-xs text-stone-500 line-clamp-2">{exam.subtitle}</p>
              </div>

              <button
                onClick={() => handlePrintExamPdf(exam)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-indigo-950 hover:bg-indigo-900 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Download as Printable Exam PDF</span>
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Official Disclaimer Footer */}
      <footer className="bg-stone-100 border border-stone-200 rounded-2xl p-4 flex items-center gap-3 text-xs text-stone-600">
        <ShieldAlert className="w-4 h-4 text-stone-500 shrink-0" />
        <span>
          Independent practice and study hub. Not affiliated with or endorsed by The Japan Foundation or JEES.
        </span>
      </footer>

      {/* Inline PDF Preview Modal */}
      {pdfPreview && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-indigo-700">JLPT {pdfPreview.level} PDF Preview</div>
                <div className="text-sm font-bold text-stone-900 truncate">{pdfPreview.title}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={getDownloadHref(pdfPreview)}
                  download={pdfPreview.fileName}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </a>
                <button
                  onClick={() => setPdfPreview(null)}
                  className="p-2 rounded-xl hover:bg-stone-100 text-stone-600 cursor-pointer"
                  aria-label="Close PDF preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={pdfPreview.url}
              title={pdfPreview.title}
              className="flex-1 w-full bg-stone-100"
            />
          </div>
        </div>
      )}

      {/* Zoomable Picture / Illustration Lightbox */}
      {imageZoom && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setImageZoom(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <ImageIcon className="w-4 h-4 text-indigo-700 shrink-0" />
                <span className="text-sm font-bold text-stone-900 truncate">{imageZoom.title}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={getDownloadHref(imageZoom)}
                  download={imageZoom.fileName}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Save Image</span>
                </a>
                <button
                  onClick={() => setImageZoom(null)}
                  className="p-1.5 rounded-lg hover:bg-stone-100 cursor-pointer"
                  aria-label="Close image lightbox"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="max-h-[75vh] overflow-auto flex items-center justify-center bg-stone-50 rounded-xl p-2">
              <img
                src={imageZoom.url}
                alt={imageZoom.title}
                className="max-w-full max-h-[70vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
