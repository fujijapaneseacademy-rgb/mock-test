import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Batch,
  StudentInBatch,
  TeacherInterventionAlert,
  QuestionBankItem,
  QuestionApprovalStatus,
  AuditLogEntry,
} from '../types';
import {
  Users,
  AlertTriangle,
  CheckCircle,
  Clock,
  BookOpen,
  Volume2,
  ChevronRight,
  ShieldAlert,
  GraduationCap,
  Sparkles,
  MessageSquare,
  Check,
  XCircle,
  FileText,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { FujiLogo } from './FujiLogo';

interface TeacherPortalViewProps {
  batches: Batch[];
  onUpdateBatches?: (batches: Batch[]) => void;
  alerts: TeacherInterventionAlert[];
  onUpdateAlerts: (alerts: TeacherInterventionAlert[]) => void;
  questionBank: QuestionBankItem[];
  onUpdateQuestionBank: (bank: QuestionBankItem[]) => void;
  onAddAuditLog: (log: AuditLogEntry) => void;
}

export const TeacherPortalView: React.FC<TeacherPortalViewProps> = ({
  batches,
  onUpdateBatches: _onUpdateBatches,
  alerts,
  onUpdateAlerts,
  questionBank,
  onUpdateQuestionBank,
  onAddAuditLog,
}) => {
  const [activeTab, setActiveTab] = useState<'batches' | 'alerts' | 'review' | 'announcements'>('batches');
  const [selectedBatchId, setSelectedBatchId] = useState<string>(batches[0]?.id || '');
  const [selectedStudent, setSelectedStudent] = useState<StudentInBatch | null>(null);

  // Filter alerts by resolved status
  const [alertFilter, setAlertFilter] = useState<'all' | 'unresolved' | 'critical'>('unresolved');

  // Teacher notes state
  const [teacherNotes, setTeacherNotes] = useState<
    { id: string; batchId: string; title: string; content: string; date: string }[]
  >([
    {
      id: 'note-1',
      batchId: 'batch-n5-spring',
      title: 'Mandatory Particle Drills before Saturday Mock',
      content:
        'Please emphasize the difference between に (destination/time) and で (action venue) in your homework drills.',
      date: '2026-03-11',
    },
    {
      id: 'note-2',
      batchId: 'batch-n3-intensive',
      title: 'Dokkai Scanning Technique Reminder',
      content:
        'Remember to read the question prompt and final verb predicate before scanning the 400-word passage.',
      date: '2026-03-10',
    },
  ]);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteContent, setNewNoteContent] = useState('');

  // Audio helper
  const handlePlayAudio = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  };

  // Currently selected batch
  const currentBatch = batches.find((b) => b.id === selectedBatchId) || batches[0];

  // Autonomous Research Engine Review Queue
  const [enginePending, setEnginePending] = useState<any[]>([]);
  const [engineValidations, setEngineValidations] = useState<any[]>([]);
  const [engineLoading, setEngineLoading] = useState<boolean>(false);

  const loadEngineQueue = useCallback(async () => {
    setEngineLoading(true);
    try {
      const res = await fetch('/api/intelligence/review-queue');
      if (res.ok) {
        const data = await res.json();
        setEnginePending(data.pendingQuestions || []);
        setEngineValidations(data.validations || []);
      }
    } catch {
      // ignore if offline
    } finally {
      setEngineLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEngineQueue();
  }, [loadEngineQueue]);

  const handleEngineAction = async (questionId: string, action: 'approved' | 'rejected' | 'requested_regeneration') => {
    await fetch(`/api/intelligence/review-queue/${questionId}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teacherEmail: 'teacher@fujiacademy.jp', action }),
    });
    await loadEngineQueue();
  };

  const handleEngineBulkApprove = async () => {
    if (enginePending.length === 0) return;
    await fetch('/api/intelligence/review-queue/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        questionIds: enginePending.map((q) => q.id),
        teacherEmail: 'teacher@fujiacademy.jp',
        action: 'approved',
      }),
    });
    await loadEngineQueue();
  };

  // Questions pending review
  const pendingQuestions = useMemo(() => {
    return questionBank.filter(
      (q) => q.approvalStatus === 'ai_generated' || q.approvalStatus === 'pending_review'
    );
  }, [questionBank]);

  // Filtered alerts
  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      if (alertFilter === 'unresolved') return !a.resolved;
      if (alertFilter === 'critical') return !a.resolved && a.severity === 'critical';
      return true;
    });
  }, [alerts, alertFilter]);

  // Resolve alert
  const handleResolveAlert = (id: string) => {
    const updated = alerts.map((a) => (a.id === id ? { ...a, resolved: true } : a));
    onUpdateAlerts(updated);
    onAddAuditLog({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Teacher Sensei',
      role: 'teacher',
      action: 'Intervention Resolved',
      details: `Marked intervention alert ${id} as resolved after academic counseling`,
      status: 'success',
    });
  };

  // Approve / Reject question
  const handleSetQuestionStatus = (id: string, status: QuestionApprovalStatus) => {
    const updated = questionBank.map((q) =>
      q.id === id ? { ...q, approvalStatus: status, reviewerNotes: 'Reviewed and validated by Teacher Sensei.' } : q
    );
    onUpdateQuestionBank(updated);
    onAddAuditLog({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Teacher Sensei',
      role: 'teacher',
      action: `Question Reviewed (${status.toUpperCase()})`,
      details: `Teacher evaluated question ${id} and set status to ${status}`,
      status: 'success',
    });
  };

  // Publish note
  const handlePostNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteTitle.trim() || !newNoteContent.trim()) return;

    const newNote = {
      id: `note-${Date.now()}`,
      batchId: selectedBatchId,
      title: newNoteTitle,
      content: newNoteContent,
      date: new Date().toISOString().split('T')[0],
    };

    setTeacherNotes([newNote, ...teacherNotes]);
    setNewNoteTitle('');
    setNewNoteContent('');
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-stone-500 uppercase tracking-wider">
              <FujiLogo className="w-4 h-4 shrink-0" />
              <GraduationCap className="w-4 h-4 text-emerald-700" />
              <span>Teacher & Faculty Portal</span>
              <span>·</span>
              <span className="text-emerald-700 font-bold">Fuji Japanese Academy Faculty</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight mt-1">
              Class Batches, Student Interventions & Question Review
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 max-w-2xl mt-1">
              Monitor student mastery trajectories across JLPT levels, review AI-generated questions before they enter mock exam rotation, and resolve automated student intervention flags.
            </p>
          </div>

          {/* Quick Metrics */}
          <div className="flex flex-wrap gap-2 text-xs">
            <div className="bg-rose-50 border border-rose-200 text-rose-900 px-3 py-2 rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <div>
                <div className="text-[10px] uppercase font-bold text-rose-500">Active Interventions</div>
                <div className="text-sm font-bold font-mono">
                  {alerts.filter((a) => !a.resolved).length} Alerts
                </div>
              </div>
            </div>
            <div className="bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2 rounded-xl flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <div>
                <div className="text-[10px] uppercase font-bold text-amber-500">Pending Review</div>
                <div className="text-sm font-bold font-mono">{pendingQuestions.length} Items</div>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center space-x-1 border-t border-stone-100 pt-4 overflow-x-auto">
          <button
            onClick={() => setActiveTab('batches')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'batches'
                ? 'bg-stone-900 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Assigned Batches & Students</span>
          </button>

          <button
            onClick={() => setActiveTab('alerts')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'alerts'
                ? 'bg-rose-900 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Student Intervention Alerts ({alerts.filter((a) => !a.resolved).length})</span>
          </button>

          <button
            onClick={() => setActiveTab('review')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'review'
                ? 'bg-amber-900 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Question Approval Inbox ({pendingQuestions.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('announcements')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'announcements'
                ? 'bg-stone-900 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Class Guidance Notes</span>
          </button>
        </div>
      </div>

      {/* TAB 1: BATCHES & STUDENT ROSTER */}
      {activeTab === 'batches' && (
        <div className="space-y-6">
          {/* Batch Selector Bar */}
          <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-stone-500 uppercase">Select Active Batch:</span>
              <div className="flex gap-2">
                {batches.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => setSelectedBatchId(b.id)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                      selectedBatchId === b.id
                        ? 'bg-stone-900 text-white shadow-xs'
                        : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                    }`}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="text-xs text-stone-500 flex items-center gap-3">
              <span>Instructor: <strong>{currentBatch?.teacherName}</strong></span>
              <span>·</span>
              <span>Target: <strong>JLPT {currentBatch?.targetLevel}</strong></span>
            </div>
          </div>

          {/* Batch Roster Table */}
          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
            <div className="px-6 py-4 bg-stone-50 border-b border-stone-200 flex justify-between items-center text-xs font-bold text-stone-600 uppercase tracking-wider">
              <span>{currentBatch?.name} — Student Roster ({currentBatch?.students.length} Enrolled)</span>
              <span>Average Score: {currentBatch?.averageScore}%</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-100/60 text-stone-500 uppercase font-semibold text-[10px] tracking-wider border-b border-stone-200">
                  <tr>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Avg Score</th>
                    <th className="py-3 px-4">Last Exam</th>
                    <th className="py-3 px-4">SRS Streak</th>
                    <th className="py-3 px-4">Attendance</th>
                    <th className="py-3 px-4">Cards Due</th>
                    <th className="py-3 px-4">Risk Level</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-stone-700">
                  {currentBatch?.students.map((st) => (
                    <tr key={st.id} className="hover:bg-stone-50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-stone-900">{st.name}</div>
                        <div className="text-[11px] text-stone-400 font-mono">{st.email}</div>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-stone-900">{st.avgScore}%</td>
                      <td className="py-3 px-4 font-mono">
                        {st.lastExamScore ? `${st.lastExamScore}%` : 'N/A'}
                      </td>
                      <td className="py-3 px-4 font-mono">{st.streak} days</td>
                      <td className="py-3 px-4 font-mono">{st.attendance}%</td>
                      <td className="py-3 px-4 font-mono text-stone-500">{st.cardsDueCount} cards</td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            st.riskLevel === 'high'
                              ? 'bg-rose-100 text-rose-800'
                              : st.riskLevel === 'medium'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {st.riskLevel}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => setSelectedStudent(st)}
                          className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 transition-colors cursor-pointer"
                        >
                          View Diagnostic
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STUDENT INTERVENTION ALERTS */}
      {activeTab === 'alerts' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-xs flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500 uppercase">Filter Alerts:</span>
            <div className="flex gap-2">
              {(['unresolved', 'critical', 'all'] as const).map((filter) => (
                <button
                  key={filter}
                  onClick={() => setAlertFilter(filter)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    alertFilter === filter
                      ? 'bg-stone-900 text-white shadow-xs'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  {filter.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {filteredAlerts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center text-stone-500 space-y-2">
                <CheckCircle className="w-8 h-8 mx-auto text-emerald-500" />
                <p className="text-sm font-semibold">No active student intervention flags.</p>
                <p className="text-xs">All enrolled students are meeting their progress benchmarks.</p>
              </div>
            ) : (
              filteredAlerts.map((alt) => (
                <div
                  key={alt.id}
                  className={`p-5 rounded-2xl border shadow-xs transition-all space-y-3 ${
                    alt.resolved
                      ? 'bg-stone-50 border-stone-200 opacity-60'
                      : alt.severity === 'critical'
                      ? 'bg-rose-50/50 border-rose-200'
                      : 'bg-amber-50/50 border-amber-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          alt.severity === 'critical'
                            ? 'bg-rose-200 text-rose-900'
                            : 'bg-amber-200 text-amber-900'
                        }`}
                      >
                        {alt.severity} risk
                      </span>
                      <span className="font-bold text-xs text-stone-900">{alt.studentName}</span>
                      <span className="text-xs text-stone-400">·</span>
                      <span className="text-xs text-stone-600">{alt.batchName}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-stone-400 font-mono">
                        {new Date(alt.timestamp).toLocaleDateString()}
                      </span>
                      {!alt.resolved && (
                        <button
                          onClick={() => handleResolveAlert(alt.id)}
                          className="px-3 py-1 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Resolve Alert</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-xs text-stone-800 leading-relaxed font-medium">
                    {alt.message}
                  </div>

                  <div className="text-xs bg-white/80 p-3 rounded-xl border border-stone-200/80 text-stone-700">
                    <strong className="text-stone-900">Recommended Teacher Action: </strong>
                    {alt.recommendedAction}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: QUESTION APPROVAL INBOX */}
      {activeTab === 'review' && (
        <div className="space-y-4">
          {/* Autonomous Research Engine Queue */}
          <div className="bg-indigo-50/60 rounded-2xl border border-indigo-200 p-5 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-indigo-950 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-700" />
                  <span>Autonomous Research Engine Review Queue ({enginePending.length})</span>
                </h3>
                <p className="text-xs text-indigo-800">
                  AI-generated &amp; 13-point validated questions awaiting qualified Japanese teacher approval before publishing.
                </p>
              </div>
              {enginePending.length > 0 && (
                <button
                  onClick={handleEngineBulkApprove}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  Bulk Approve &amp; Publish All ({enginePending.length})
                </button>
              )}
            </div>

            {engineLoading ? (
              <p className="text-xs text-indigo-700">Loading Research Engine queue...</p>
            ) : enginePending.length === 0 ? (
              <p className="text-xs text-indigo-700">No new AI Research Engine items pending review.</p>
            ) : (
              <div className="space-y-3">
                {enginePending.map((q) => {
                  const val = engineValidations.find((v) => v.questionId === q.id);
                  return (
                    <div key={q.id} className="bg-white rounded-xl border border-indigo-200 p-4 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold bg-stone-100 px-2 py-0.5 rounded">{q.id}</span>
                          <span className="font-bold bg-indigo-100 text-indigo-900 px-2 py-0.5 rounded">{q.jlptLevel}</span>
                          <span className="text-stone-600">{q.category}</span>
                          {val && (
                            <span className="bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded font-semibold">
                              AI Confidence {(val.overallConfidence * 100).toFixed(0)}% · Dup {(val.duplicateSimilarity * 100).toFixed(1)}%
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleEngineAction(q.id, 'approved')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                          >
                            Approve &amp; Publish
                          </button>
                          <button
                            onClick={() => handleEngineAction(q.id, 'requested_regeneration')}
                            className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-semibold cursor-pointer"
                          >
                            Regenerate
                          </button>
                          <button
                            onClick={() => handleEngineAction(q.id, 'rejected')}
                            className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-900 font-semibold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                      <div className="font-bold text-stone-900 whitespace-pre-line">{q.prompt}</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {(q.options || []).map((opt: string, idx: number) => (
                          <div
                            key={idx}
                            className={`p-2 rounded-lg border ${
                              idx === q.correctIndex ? 'bg-emerald-50 border-emerald-300 font-bold' : 'border-stone-200'
                            }`}
                          >
                            ({idx + 1}) {opt}
                          </div>
                        ))}
                      </div>
                      <div className="text-stone-600 bg-stone-50 p-2 rounded-lg">
                        <strong>Explanation:</strong> {q.explanation}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-xs flex items-center justify-between text-xs">
            <span className="font-bold text-stone-700 uppercase">
              Items Awaiting Pedagogical Verification ({pendingQuestions.length})
            </span>
            <span className="text-stone-500">
              Approved items immediately enter the live student examination rotation.
            </span>
          </div>

          {pendingQuestions.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center text-stone-500 space-y-2">
              <CheckCircle className="w-8 h-8 mx-auto text-emerald-500" />
              <p className="text-sm font-semibold">Your Question Approval Inbox is clean!</p>
              <p className="text-xs">No questions are currently pending academic sign-off.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingQuestions.map((q) => (
                <div key={q.id} className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs bg-stone-100 text-stone-800 px-2 py-0.5 rounded">
                        {q.id}
                      </span>
                      <span className="text-xs font-bold text-indigo-900 bg-indigo-50 px-2 py-0.5 rounded">
                        JLPT {q.level}
                      </span>
                      <span className="text-xs text-stone-500">{q.category}</span>
                      <span className="text-[10px] font-bold uppercase bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full">
                        {q.approvalStatus.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleSetQuestionStatus(q.id, 'approved')}
                        className="px-3 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve for Live Exams</span>
                      </button>
                      <button
                        onClick={() => handleSetQuestionStatus(q.id, 'rejected')}
                        className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5 text-rose-500" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>

                  <div className="text-sm font-bold text-stone-900 whitespace-pre-line">
                    {q.prompt}
                  </div>

                  {q.readingPassage && (
                    <div className="text-xs bg-amber-50/50 p-3 rounded-xl border border-amber-200 text-stone-800">
                      <strong className="text-amber-800">Passage: </strong>
                      {q.readingPassage}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    {q.options.map((opt, i) => (
                      <div
                        key={i}
                        className={`p-2.5 rounded-xl border text-xs ${
                          i === q.correctIndex
                            ? 'bg-emerald-50 border-emerald-300 font-bold text-emerald-950'
                            : 'bg-white border-stone-200 text-stone-700'
                        }`}
                      >
                        ({i + 1}) {opt} {i === q.correctIndex && '✓ [Correct Answer]'}
                      </div>
                    ))}
                  </div>

                  <div className="text-xs bg-stone-50 p-3 rounded-xl border border-stone-200 text-stone-700">
                    <strong className="text-stone-900">Pedagogical Explanation: </strong>
                    {q.explanation}
                  </div>

                  {q.audioText && (
                    <div className="flex justify-end">
                      <button
                        onClick={() => handlePlayAudio(q.audioText || q.prompt)}
                        className="text-xs text-indigo-700 hover:text-indigo-900 flex items-center gap-1 cursor-pointer font-semibold"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Play Pronunciation Check</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CLASS GUIDANCE NOTES */}
      {activeTab === 'announcements' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-stone-900">Publish Class Strategy Note</h3>
            <form onSubmit={handlePostNote} className="space-y-3">
              <input
                type="text"
                placeholder="Topic / Strategy Headline (e.g. N3 Conditional Nuance: 〜と vs 〜ば vs 〜たら)"
                value={newNoteTitle}
                onChange={(e) => setNewNoteTitle(e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-stone-200 bg-stone-50 focus:ring-2 focus:ring-emerald-600"
              />
              <textarea
                placeholder="Detailed guidance, common traps to avoid, and homework review focus..."
                rows={3}
                value={newNoteContent}
                onChange={(e) => setNewNoteContent(e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-stone-200 bg-stone-50 focus:ring-2 focus:ring-emerald-600"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer shadow-xs"
                >
                  Post Note to Students
                </button>
              </div>
            </form>
          </div>

          <div className="space-y-3">
            {teacherNotes.map((note) => (
              <div key={note.id} className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-900 text-sm">{note.title}</span>
                  <span className="text-stone-400 font-mono text-[11px]">{note.date}</span>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">{note.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STUDENT DETAIL MODAL */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-stone-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-stone-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-stone-900">{selectedStudent.name}</h3>
                <div className="text-xs text-stone-400 font-mono">{selectedStudent.email}</div>
              </div>
              <button
                onClick={() => setSelectedStudent(null)}
                className="text-stone-400 hover:text-stone-600 p-1 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-stone-50 p-3 rounded-xl border border-stone-200">
                <span className="text-stone-500">Average Mock Score</span>
                <div className="text-lg font-bold font-mono text-stone-900">{selectedStudent.avgScore}%</div>
              </div>
              <div className="bg-stone-50 p-3 rounded-xl border border-stone-200">
                <span className="text-stone-500">Current Study Streak</span>
                <div className="text-lg font-bold font-mono text-indigo-900">{selectedStudent.streak} days</div>
              </div>
              <div className="bg-stone-50 p-3 rounded-xl border border-stone-200">
                <span className="text-stone-500">Attendance</span>
                <div className="text-lg font-bold font-mono text-stone-900">{selectedStudent.attendance}%</div>
              </div>
              <div className="bg-stone-50 p-3 rounded-xl border border-stone-200">
                <span className="text-stone-500">Risk Assessment</span>
                <div
                  className={`text-sm font-bold uppercase mt-1 ${
                    selectedStudent.riskLevel === 'high'
                      ? 'text-rose-700'
                      : selectedStudent.riskLevel === 'medium'
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {selectedStudent.riskLevel}
                </div>
              </div>
            </div>

            <div className="bg-indigo-50/50 p-3 rounded-xl border border-indigo-200/50 text-xs text-indigo-950 space-y-1">
              <div className="font-bold">Faculty Intervention Advice:</div>
              <p className="text-stone-600">
                {selectedStudent.riskLevel === 'high'
                  ? 'Recommend assigning focused radical drills and monitoring sectional cutoffs closely in Dokkai.'
                  : 'Student is tracking well on the target level curve. Encourage 15 minutes of daily audio practice.'}
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedStudent(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
