import React, { useState, useEffect, useCallback } from 'react';
import {
  Sparkles,
  Play,
  Pause,
  RefreshCw,
  ShieldCheck,
  Database,
  FileText,
  Globe,
  BookOpen,
  Layers,
  CheckCircle2,
  XCircle,
  Clock,
  TrendingUp,
  DollarSign,
  Activity,
  Plus,
  Search,
  AlertTriangle,
  Cpu,
} from 'lucide-react';

type SectionId =
  | 'overview'
  | 'official_updates'
  | 'sources'
  | 'documents'
  | 'findings'
  | 'patterns'
  | 'vocab'
  | 'grammar'
  | 'kanji'
  | 'generator'
  | 'validation'
  | 'review_queue'
  | 'published_bank'
  | 'competitors'
  | 'schedule'
  | 'ai_cost'
  | 'audit_logs';

const SECTIONS: { id: SectionId; label: string }[] = [
  { id: 'overview', label: '1. Research Overview' },
  { id: 'official_updates', label: '2. Official JLPT Updates' },
  { id: 'sources', label: '3. Source Registry' },
  { id: 'documents', label: '4. Document Library' },
  { id: 'findings', label: '5. Research Findings' },
  { id: 'patterns', label: '6. Exam Pattern Analysis' },
  { id: 'vocab', label: '7. Vocabulary Intelligence' },
  { id: 'grammar', label: '8. Grammar Intelligence' },
  { id: 'kanji', label: '9. Kanji Intelligence' },
  { id: 'generator', label: '10. Question Generator' },
  { id: 'validation', label: '11. AI Validation Centre' },
  { id: 'review_queue', label: '12. Teacher Review Queue' },
  { id: 'published_bank', label: '13. Published Question Bank' },
  { id: 'competitors', label: '14. Competitor Intelligence' },
  { id: 'schedule', label: '15. Automation Schedule' },
  { id: 'ai_cost', label: '16. AI Usage & Cost' },
  { id: 'audit_logs', label: '17. Research Audit Logs' },
];

export const FujiIntelligenceCentre: React.FC = () => {
  const [activeSection, setActiveSection] = useState<SectionId>('overview');
  const [loading, setLoading] = useState<boolean>(true);
  const [runningJob, setRunningJob] = useState<boolean>(false);

  const [overview, setOverview] = useState<any>(null);
  const [sources, setSources] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [libraries, setLibraries] = useState<any>({ vocabulary: [], grammar: [], kanji: [] });
  const [questionBankData, setQuestionBankData] = useState<any>({
    questions: [],
    validations: [],
    publishingEvents: [],
  });
  const [competitors, setCompetitors] = useState<any>({ profiles: [], observations: [], reports: [] });
  const [usageAndLogs, setUsageAndLogs] = useState<any>({
    monthlySpend: { totalCostUsd: 0, totalCalls: 0, totalInputTokens: 0, totalOutputTokens: 0 },
    monthlyBudgetUsd: 25,
    aiUsageLogs: [],
    auditLogs: [],
  });

  // Manual Run Controls
  const [runLevel, setRunLevel] = useState<string>('N5');
  const [runJobType, setRunJobType] = useState<string>('manual');
  const [runCount, setRunCount] = useState<number>(2);

  // Add Source Form
  const [newSourceName, setNewSourceName] = useState('');
  const [newSourceUrl, setNewSourceUrl] = useState('');
  const [newSourceLicense, setNewSourceLicense] = useState('CC-BY-4.0');
  const [sourceError, setSourceError] = useState<string | null>(null);

  // Admin Document Upload
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadText, setUploadText] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, src, docs, libs, qb, comp, usage] = await Promise.all([
        fetch('/api/intelligence/overview').then((r) => r.json()),
        fetch('/api/intelligence/sources').then((r) => r.json()),
        fetch('/api/intelligence/documents').then((r) => r.json()),
        fetch('/api/intelligence/libraries').then((r) => r.json()),
        fetch('/api/intelligence/question-bank/all').then((r) => r.json()),
        fetch('/api/intelligence/competitors').then((r) => r.json()),
        fetch('/api/intelligence/usage-and-logs').then((r) => r.json()),
      ]);
      setOverview(ov);
      setSources(src.sources || []);
      setDocuments(docs.documents || []);
      setLibraries(libs);
      setQuestionBankData(qb);
      setCompetitors(comp);
      setUsageAndLogs(usage);
    } catch (err) {
      console.error('Failed to load Fuji Intelligence Centre:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRunResearch = async (withUploadedDoc = false) => {
    setRunningJob(true);
    try {
      const body: any = {
        jobType: runJobType,
        targetLevel: runLevel,
        questionCount: runCount,
        triggeredBy: 'admin-ui',
      };
      if (withUploadedDoc && uploadTitle.trim() && uploadText.trim()) {
        body.adminUploadedDoc = {
          title: uploadTitle.trim(),
          text: uploadText.trim(),
          license: 'Academy-Owned / Permitted Upload',
          documentType: 'admin_upload',
        };
      }
      await fetch('/api/intelligence/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (withUploadedDoc) {
        setUploadTitle('');
        setUploadText('');
      }
      await loadAll();
    } finally {
      setRunningJob(false);
    }
  };

  const handleToggleSchedulerPause = async () => {
    if (!overview?.scheduler) return;
    await fetch('/api/intelligence/scheduler', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paused: !overview.scheduler.paused }),
    });
    await loadAll();
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSourceName.trim() || !newSourceUrl.trim()) return;
    setSourceError(null);
    try {
      const res = await fetch('/api/intelligence/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceName: newSourceName.trim(),
          url: newSourceUrl.trim(),
          copyrightLicense: newSourceLicense.trim(),
        }),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        setSourceError(payload?.error || `Failed to register source (HTTP ${res.status})`);
        return;
      }
      setNewSourceName('');
      setNewSourceUrl('');
      await loadAll();
    } catch (err) {
      setSourceError(err instanceof Error ? err.message : 'Network error while registering source');
    }
  };

  const handleToggleSource = async (id: string) => {
    await fetch(`/api/intelligence/sources/${id}/toggle`, { method: 'PATCH' });
    await loadAll();
  };

  const handleCompetitorScan = async () => {
    setRunningJob(true);
    try {
      await fetch('/api/intelligence/competitors/scan', { method: 'POST' });
      await loadAll();
    } finally {
      setRunningJob(false);
    }
  };

  const kpis = overview?.kpis || {};
  const scheduler = overview?.scheduler || {};

  const activeBackend: string =
    overview?.activeStorageBackend ||
    (overview?.cloudflareD1Configured && overview?.cloudflareKvConfigured
      ? 'cloudflare-d1+kv'
      : overview?.cloudflareD1Configured
      ? 'cloudflare-d1'
      : overview?.cloudflareKvConfigured
      ? 'cloudflare-kv'
      : overview?.supabaseConfigured
      ? 'supabase'
      : 'local-json');

  const storageBadge =
    activeBackend === 'cloudflare-d1+kv'
      ? { label: 'Cloudflare D1 + KV Connected', cls: 'bg-emerald-500/20 text-emerald-300' }
      : activeBackend === 'cloudflare-d1'
      ? { label: 'Cloudflare D1 Active', cls: 'bg-emerald-500/20 text-emerald-300' }
      : activeBackend === 'cloudflare-kv'
      ? { label: 'Cloudflare KV Active', cls: 'bg-sky-500/20 text-sky-300' }
      : activeBackend === 'supabase'
      ? { label: 'Supabase Connected', cls: 'bg-emerald-500/20 text-emerald-300' }
      : { label: 'Local Persistent Store Active', cls: 'bg-amber-500/20 text-amber-200' };

  const syncTooltip = [
    `Backend: ${activeBackend}`,
    overview?.cloudHydratedFrom ? `Hydrated: ${overview.cloudHydratedFrom}` : null,
    overview?.lastCloudSyncAt ? `Last Sync: ${new Date(overview.lastCloudSyncAt).toLocaleString()}` : null,
    overview?.lastCloudSyncError ? `Sync Notice: ${overview.lastCloudSyncError}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-stone-900 via-indigo-950 to-stone-900 rounded-2xl p-6 text-white shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Cpu className="w-5 h-5 text-amber-400" />
            <span className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
              Autonomous 7-Agent Platform
            </span>
            <span
              title={syncTooltip}
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${storageBadge.cls}`}
            >
              {storageBadge.label}
            </span>
            {overview?.cloudflareD1Configured && (
              <span
                title="Cloudflare D1 SQLite relational persistence enabled"
                className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/15 text-emerald-200 border border-emerald-400/30"
              >
                D1
              </span>
            )}
            {overview?.cloudflareKvConfigured && (
              <span
                title="Cloudflare Workers KV edge snapshot enabled"
                className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-sky-500/15 text-sky-200 border border-sky-400/30"
              >
                KV
              </span>
            )}
            {overview?.supabaseConfigured && activeBackend !== 'supabase' && (
              <span
                title="Supabase secondary cloud logging enabled"
                className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-indigo-500/20 text-indigo-200 border border-indigo-400/30"
              >
                Supabase
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">FUJI INTELLIGENCE CENTRE</h1>
          <p className="text-xs text-stone-300">
            RESEARCH → ANALYSE → GENERATE → VALIDATE → REVIEW → PUBLISH → PERSONALISE → IMPROVE
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={runLevel}
            onChange={(e) => setRunLevel(e.target.value)}
            className="bg-white/10 border border-white/20 text-white text-xs rounded-xl px-3 py-2 font-semibold"
          >
            {['N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q'].map((lvl) => (
              <option key={lvl} value={lvl} className="text-stone-900">
                {lvl}
              </option>
            ))}
          </select>

          <button
            onClick={() => handleRunResearch(false)}
            disabled={runningJob}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {runningJob ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            <span>{runningJob ? 'Running 7 Agents...' : 'Run Research Now'}</span>
          </button>

          <button
            onClick={handleToggleSchedulerPause}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
              scheduler.paused
                ? 'bg-emerald-600/20 border-emerald-400 text-emerald-200'
                : 'bg-rose-600/20 border-rose-400 text-rose-200'
            }`}
          >
            {scheduler.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{scheduler.paused ? 'Resume Schedule' : 'Pause Schedule'}</span>
          </button>

          <button
            onClick={loadAll}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            title="Refresh Intelligence Data"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Layout: 17-Section Sidebar + Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-3 bg-white rounded-2xl border border-stone-200 p-3 shadow-xs h-fit">
          <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 px-2 pb-2">
            Intelligence Modules (17)
          </div>
          <div className="space-y-1">
            {SECTIONS.map((sec) => (
              <button
                key={sec.id}
                onClick={() => setActiveSection(sec.id)}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  activeSection === sec.id
                    ? 'bg-stone-900 text-white shadow-xs'
                    : 'text-stone-700 hover:bg-stone-100'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </div>
        </aside>

        <main className="lg:col-span-9 space-y-5">
          {/* 1. OVERVIEW */}
          {activeSection === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                {[
                  { label: 'Sources Monitored', val: kpis.sourcesMonitored ?? 0, icon: Globe },
                  { label: 'Docs Discovered', val: kpis.documentsDiscovered ?? 0, icon: FileText },
                  { label: 'Docs Processed', val: kpis.documentsProcessed ?? 0, icon: Database },
                  { label: 'Research Findings', val: kpis.researchFindings ?? 0, icon: Sparkles },
                  { label: 'Questions Drafted', val: kpis.questionsDrafted ?? 0, icon: Layers },
                  { label: 'Questions Validated', val: kpis.questionsValidated ?? 0, icon: ShieldCheck },
                  { label: 'Questions Approved', val: kpis.questionsApproved ?? 0, icon: CheckCircle2 },
                  { label: 'Questions Rejected', val: kpis.questionsRejected ?? 0, icon: XCircle },
                  { label: 'Published Versions', val: kpis.publishedVersions ?? 0, icon: BookOpen },
                  { label: 'Pending Reviews', val: kpis.pendingTeacherReviews ?? 0, icon: Clock },
                  { label: 'Monthly AI Cost', val: `$${(kpis.monthlyAiCostUsd ?? 0).toFixed(4)}`, icon: DollarSign },
                  {
                    label: 'Last Successful Run',
                    val: kpis.lastSuccessfulRunAt ? new Date(kpis.lastSuccessfulRunAt).toLocaleDateString() : 'Never',
                    icon: Activity,
                  },
                ].map((card) => (
                  <div key={card.label} className="bg-white rounded-2xl border border-stone-200 p-4 shadow-xs">
                    <div className="flex items-center justify-between text-stone-500 text-[11px] font-semibold">
                      <span>{card.label}</span>
                      <card.icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-lg font-bold text-stone-900 mt-1">{card.val}</div>
                  </div>
                ))}
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-stone-900">Recent Autonomous Research Jobs</h3>
                {(overview?.recentJobs || []).length === 0 ? (
                  <p className="text-xs text-stone-500">
                    No research jobs executed yet. Click <strong>Run Research Now</strong> above to trigger the 7-agent pipeline.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-stone-500 border-b border-stone-200">
                          <th className="py-2">Type</th>
                          <th>Level</th>
                          <th>Status</th>
                          <th>Sources</th>
                          <th>Drafted</th>
                          <th>Validated</th>
                          <th>Cost</th>
                          <th>Started</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(overview?.recentJobs || []).map((j: any) => (
                          <tr key={j.id} className="border-b border-stone-100">
                            <td className="py-2 font-semibold">{j.jobType}</td>
                            <td>{j.targetLevel}</td>
                            <td>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  j.status === 'completed'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : j.status === 'failed'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {j.status}
                              </span>
                            </td>
                            <td>{j.sourcesChecked}</td>
                            <td>{j.questionsDrafted}</td>
                            <td>{j.questionsValidated}</td>
                            <td>${Number(j.estimatedCostUsd || 0).toFixed(4)}</td>
                            <td className="text-stone-500">{j.startedAt ? new Date(j.startedAt).toLocaleString() : '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. OFFICIAL JLPT UPDATES */}
          {activeSection === 'official_updates' && (
            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-stone-900">Official JLPT & Japan Foundation Updates</h3>
              {(overview?.recentFindings || [])
                .filter((f: any) => f.findingType === 'official_update')
                .map((f: any) => (
                  <div key={f.id} className="p-3 rounded-xl border border-stone-200 bg-stone-50 text-xs space-y-1">
                    <div className="font-bold text-stone-900">{f.title}</div>
                    <div className="text-stone-600">{f.summary}</div>
                    {f.sourceUrl && <div className="text-[11px] text-indigo-700 font-mono">{f.sourceUrl}</div>}
                  </div>
                ))}
              {(overview?.recentFindings || []).filter((f: any) => f.findingType === 'official_update').length === 0 && (
                <p className="text-xs text-stone-500">No new official updates detected yet. Run discovery to check permitted JLPT sources.</p>
              )}
            </div>
          )}

          {/* 3. SOURCE REGISTRY */}
          {activeSection === 'sources' && (
            <div className="space-y-4">
              <form onSubmit={handleAddSource} className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" /> Add Permitted Educational Source
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="Source Name"
                    value={newSourceName}
                    onChange={(e) => setNewSourceName(e.target.value)}
                    className="text-xs p-2.5 rounded-xl border border-stone-200"
                  />
                  <input
                    type="url"
                    placeholder="https://example.org/..."
                    value={newSourceUrl}
                    onChange={(e) => setNewSourceUrl(e.target.value)}
                    className="text-xs p-2.5 rounded-xl border border-stone-200"
                  />
                  <input
                    type="text"
                    placeholder="License (e.g. CC-BY-4.0)"
                    value={newSourceLicense}
                    onChange={(e) => setNewSourceLicense(e.target.value)}
                    className="text-xs p-2.5 rounded-xl border border-stone-200"
                  />
                </div>
                {sourceError && (
                  <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{sourceError}</span>
                  </div>
                )}
                <button type="submit" className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold cursor-pointer">
                  Register Permitted Source
                </button>
              </form>

              <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-2">
                <h3 className="text-sm font-bold text-stone-900">Configured Source Registry ({sources.length})</h3>
                {sources.map((s) => (
                  <div key={s.id} className="p-3 rounded-xl border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-stone-900">{s.sourceName}</div>
                      <div className="text-stone-500 font-mono text-[11px]">{s.url}</div>
                      <div className="text-[11px] text-stone-600 mt-0.5">
                        License: <strong>{s.copyrightLicense}</strong> · Freq: {s.monitoringFrequency} · Reliability: {(s.reliabilityScore * 100).toFixed(0)}%
                      </div>
                    </div>
                    <button
                      onClick={() => handleToggleSource(s.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        s.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {s.isActive ? 'Active' : 'Paused'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. DOCUMENT LIBRARY */}
          {activeSection === 'documents' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-stone-900">Ingest Permitted Academy Document / Syllabus</h3>
                <input
                  type="text"
                  placeholder="Document Title (e.g. N4 Conditional Grammar Syllabus)"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-stone-200"
                />
                <textarea
                  rows={4}
                  placeholder="Paste permitted Japanese study text, vocabulary list, or grammar notes..."
                  value={uploadText}
                  onChange={(e) => setUploadText(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-stone-200"
                />
                <button
                  onClick={() => handleRunResearch(true)}
                  disabled={runningJob || !uploadTitle.trim() || !uploadText.trim()}
                  className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Ingest & Run 7-Agent Pipeline
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-2">
                <h3 className="text-sm font-bold text-stone-900">Processed & Ingested Documents ({documents.length})</h3>
                {documents.map((d) => (
                  <div key={d.id} className="p-3 rounded-xl border border-stone-200 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-stone-900">{d.title}</span>
                      <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[10px] font-bold">
                        {d.processingStatus} · v{d.currentVersion}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-500 font-mono">
                      SHA256: {d.checksumSha256?.slice(0, 16)}... · License: {d.licenseInfo}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. RESEARCH FINDINGS */}
          {activeSection === 'findings' && (
            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-stone-900">Research Findings (Observed Facts vs AI Estimates)</h3>
              {(overview?.recentFindings || []).map((f: any) => (
                <div key={f.id} className="p-3 rounded-xl border border-stone-200 text-xs space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 font-bold">{f.jlptLevel}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        f.evidenceType === 'observed_fact' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {f.evidenceType === 'observed_fact' ? 'Observed Fact' : 'AI Estimate'}
                    </span>
                    <span className="font-bold text-stone-900">{f.title}</span>
                  </div>
                  <p className="text-stone-600">{f.summary}</p>
                </div>
              ))}
            </div>
          )}

          {/* 6. EXAM PATTERN ANALYSIS */}
          {activeSection === 'patterns' && (
            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-stone-900">JLPT & NAT-TEST Topic Intelligence & Blueprints</h3>
              {(overview?.topicIntelligence || []).map((t: any) => (
                <div key={t.id} className="p-3 rounded-xl border border-stone-200 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-stone-900">
                      [{t.track.toUpperCase()} {t.jlptLevel}] {t.topicName}
                    </span>
                    <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
                      Gap Score: {(t.coverageGapScore * 100).toFixed(0)}%
                    </span>
                  </div>
                  <p className="text-stone-600">{t.contextualNotes}</p>
                </div>
              ))}
              <div className="pt-2 border-t border-stone-200">
                <h4 className="text-xs font-bold text-stone-700 mb-2">Question Blueprints ({(overview?.blueprints || []).length})</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(overview?.blueprints || []).map((bp: any) => (
                    <div key={bp.id} className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs">
                      <div className="font-bold text-stone-900">{bp.jlptLevel} · {bp.mondaiLabel}</div>
                      <div className="text-stone-600 text-[11px]">{bp.promptTemplate}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 7-9. VOCAB / GRAMMAR / KANJI INTELLIGENCE */}
          {(activeSection === 'vocab' || activeSection === 'grammar' || activeSection === 'kanji') && (
            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-stone-900 capitalize">{activeSection} Intelligence Library</h3>
              {(activeSection === 'vocab'
                ? libraries.vocabulary
                : activeSection === 'grammar'
                ? libraries.grammar
                : libraries.kanji
              ).map((item: any) => (
                <div key={item.id} className="p-3 rounded-xl border border-stone-200 text-xs flex items-center justify-between">
                  <div>
                    <span className="font-bold text-stone-900 mr-2">{item.term || item.pattern || item.kanji}</span>
                    <span className="text-stone-500 mr-2">{item.reading || item.onyomi}</span>
                    <span className="text-stone-700">{item.meaning}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px] font-bold">
                    {item.jlptLevel} · {item.approvalStatus}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* 10. QUESTION GENERATOR */}
          {activeSection === 'generator' && (
            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-4">
              <h3 className="text-sm font-bold text-stone-900">Autonomous Original Question Generator</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select value={runLevel} onChange={(e) => setRunLevel(e.target.value)} className="text-xs p-2.5 rounded-xl border border-stone-200">
                  {['N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q'].map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
                <select value={runJobType} onChange={(e) => setRunJobType(e.target.value)} className="text-xs p-2.5 rounded-xl border border-stone-200">
                  <option value="manual">Manual Targeted Run</option>
                  <option value="daily">Daily Discovery & Draft</option>
                  <option value="weekly">Weekly Gap & Mock Draft</option>
                  <option value="pre_exam">Pre-JLPT Revision Batch</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={runCount}
                  onChange={(e) => setRunCount(Number(e.target.value))}
                  className="text-xs p-2.5 rounded-xl border border-stone-200"
                />
              </div>
              <button
                onClick={() => handleRunResearch(false)}
                disabled={runningJob}
                className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {runningJob ? 'Generating & Validating...' : 'Generate, Validate & Send to Teacher Review'}
              </button>
            </div>
          )}

          {/* 11. AI VALIDATION CENTRE */}
          {activeSection === 'validation' && (
            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-stone-900">13-Point Japanese Quality Validation Results</h3>
              {(questionBankData.validations || []).map((v: any) => (
                <div key={v.id} className="p-3 rounded-xl border border-stone-200 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-stone-900">{v.questionId}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${v.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                      {v.passed ? 'PASSED' : 'REJECTED'} · Confidence {(v.overallConfidence * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="text-stone-600">
                    Naturalness: {(v.naturalnessScore * 100).toFixed(0)}% · Dup Sim: {(v.duplicateSimilarity * 100).toFixed(1)}% · Copyright Sim: {(v.copyrightSimilarity * 100).toFixed(1)}%
                  </div>
                  {v.issues?.length > 0 && (
                    <div className="text-rose-700 font-semibold">Issues: {v.issues.join('; ')}</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 12 & 13. REVIEW QUEUE & PUBLISHED BANK */}
          {(activeSection === 'review_queue' || activeSection === 'published_bank') && (
            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-stone-900">
                {activeSection === 'review_queue' ? 'Questions Awaiting Qualified Teacher Approval' : 'Published Central Question Bank'}
              </h3>
              {(questionBankData.questions || [])
                .filter((q: any) =>
                  activeSection === 'review_queue'
                    ? q.approvalStatus === 'pending_review' || q.approvalStatus === 'ai_generated'
                    : q.approvalStatus === 'approved'
                )
                .map((q: any) => (
                  <div key={q.id} className="p-3 rounded-xl border border-stone-200 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold">{q.id} · {q.jlptLevel} · {q.category}</span>
                      <span className="px-2 py-0.5 rounded-full bg-stone-100 font-bold text-[10px]">
                        v{q.version} · {q.membershipTier.toUpperCase()} · {q.approvalStatus}
                      </span>
                    </div>
                    <div className="text-stone-800 font-medium">{q.prompt}</div>
                  </div>
                ))}
            </div>
          )}

          {/* 14. COMPETITOR INTELLIGENCE */}
          {activeSection === 'competitors' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-stone-900">Public Competitor Benchmark (Migii, Bunpro, JLPT Sensei, ExamSim)</h3>
                  <p className="text-xs text-stone-500">Monitors public announcements & pricing only — zero private scraping or copying.</p>
                </div>
                <button
                  onClick={handleCompetitorScan}
                  disabled={runningJob}
                  className="px-3 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold cursor-pointer"
                >
                  Run Public Scan
                </button>
              </div>
              {(competitors.reports || []).map((r: any) => (
                <div key={r.id} className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs text-xs space-y-2">
                  <div className="font-bold text-stone-900">Monthly Report: {r.reportMonth}</div>
                  <p className="text-stone-700">{r.summary}</p>
                  <div className="text-stone-600"><strong>Opportunities:</strong> {(r.featureGaps || []).join(' · ')}</div>
                  <div className="text-emerald-800"><strong>Recommendations:</strong> {(r.recommendations || []).join(' · ')}</div>
                </div>
              ))}
            </div>
          )}

          {/* 15. SCHEDULE */}
          {activeSection === 'schedule' && (
            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3 text-xs">
              <h3 className="text-sm font-bold text-stone-900">Automated Research Schedule</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { key: 'dailyEnabled', label: 'Daily Discovery' },
                  { key: 'weeklyEnabled', label: 'Weekly Coverage & Drafts' },
                  { key: 'monthlyEnabled', label: 'Monthly Level Reports' },
                  { key: 'preExamEnabled', label: 'Pre-JLPT Campaign' },
                ].map((item) => (
                  <button
                    key={item.key}
                    onClick={async () => {
                      await fetch('/api/intelligence/scheduler', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ [item.key]: !scheduler[item.key] }),
                      });
                      await loadAll();
                    }}
                    className={`p-3 rounded-xl border text-left font-bold cursor-pointer ${
                      scheduler[item.key] ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-stone-50 border-stone-200 text-stone-500'
                    }`}
                  >
                    <div>{item.label}</div>
                    <div className="text-[10px] mt-1">{scheduler[item.key] ? 'ENABLED' : 'DISABLED'}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 16. AI USAGE & COST */}
          {activeSection === 'ai_cost' && (
            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3 text-xs">
              <h3 className="text-sm font-bold text-stone-900">
                AI Usage & Cost Monitor (${usageAndLogs.monthlySpend.totalCostUsd.toFixed(4)} / ${usageAndLogs.monthlyBudgetUsd} Monthly Cap)
              </h3>
              {(usageAndLogs.aiUsageLogs || []).map((log: any) => (
                <div key={log.id} className="p-2.5 rounded-xl border border-stone-200 flex items-center justify-between">
                  <span className="font-semibold">{log.agentName} · {log.modelName}</span>
                  <span className="font-mono text-stone-600">
                    {log.inputTokens} in / {log.outputTokens} out · ${Number(log.estimatedCostUsd).toFixed(5)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* 17. AUDIT LOGS */}
          {activeSection === 'audit_logs' && (
            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-2 text-xs">
              <h3 className="text-sm font-bold text-stone-900">Research Audit Logs</h3>
              {(usageAndLogs.auditLogs || []).map((l: any) => (
                <div key={l.id} className="p-2.5 rounded-xl border border-stone-200 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-stone-900">{l.action}</span>
                    <span className="text-stone-500 ml-2">{l.details}</span>
                  </div>
                  <span className="text-[10px] font-mono text-stone-400">{new Date(l.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
