import React, { useState, useMemo, useEffect } from 'react';
import {
  JLPTLevel,
  QuestionCategory,
  QuestionApprovalStatus,
  QuestionBankItem,
  Batch,
  AuditLogEntry,
  MockExam,
} from '../types';
import { FujiLogo } from './FujiLogo';
import {
  Sparkles,
  Plus,
  Filter,
  Search,
  CheckCircle,
  XCircle,
  Clock,
  Layers,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  Volume2,
  Trash2,
  Edit3,
  Eye,
  Check,
  ChevronRight,
  ShieldCheck,
  Cpu,
  BookOpen,
  Calendar,
  Users,
  ExternalLink,
  RotateCcw,
  Upload,
  Database,
  Mail,
  Send,
  RefreshCw,
} from 'lucide-react';
import {
  AdminUserRecord,
  fetchAdminUsers,
  SendRemindersSummary,
  triggerAdminSendReminders,
} from '../utils/cloudSync';

const CRM_STAGES = [
  'NEW_LEAD',
  'CONTACTED',
  'COUNSELLING',
  'DEMO_BOOKED',
  'DEMO_COMPLETED',
  'ADMISSION_OFFERED',
  'ENROLLED',
  'COURSE_ACTIVE',
] as const;

type CRMStage = (typeof CRM_STAGES)[number];

interface CRMLead {
  id: string;
  name: string;
  whatsapp: string;
  cityState: string;
  course: string;
  stage: CRMStage;
  createdAt: string;
}

const CRM_STORAGE_KEY = 'fuji_admissions_crm_leads';

type RecycleBinItem =
  | { uid: string; kind: 'question'; label: string; deletedAt: string; data: QuestionBankItem }
  | { uid: string; kind: 'batch'; label: string; deletedAt: string; data: Batch }
  | { uid: string; kind: 'lead'; label: string; deletedAt: string; data: CRMLead };

const RECYCLE_BIN_KEY = 'fuji_admin_recycle_bin';

interface AdminPortalViewProps {
  questionBank: QuestionBankItem[];
  onUpdateQuestionBank: (items: QuestionBankItem[]) => void;
  batches: Batch[];
  onUpdateBatches?: (batches: Batch[]) => void;
  auditLogs: AuditLogEntry[];
  onAddAuditLog: (log: AuditLogEntry) => void;
  allExamsList: MockExam[];
  onCreateExam: (newExam: MockExam) => void;
}

export const AdminPortalView: React.FC<AdminPortalViewProps> = ({
  questionBank,
  onUpdateQuestionBank,
  batches,
  onUpdateBatches,
  auditLogs,
  onAddAuditLog,
  allExamsList,
  onCreateExam,
}) => {
  const [activeTab, setActiveTab] = useState<'bank' | 'generator' | 'builder' | 'batches' | 'crm' | 'logs' | 'recovery' | 'reminders'>('bank');

  // Registered Users & Email Reminders State
  const [registeredUsers, setRegisteredUsers] = useState<AdminUserRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [sendingReminders, setSendingReminders] = useState(false);
  const [remindersSummary, setRemindersSummary] = useState<SendRemindersSummary | null>(null);

  const loadRegisteredUsers = async () => {
    setLoadingUsers(true);
    setUsersError(null);
    const res = await fetchAdminUsers();
    setLoadingUsers(false);
    if (res.error) {
      setUsersError(res.error);
    } else {
      setRegisteredUsers(res.users || []);
    }
  };

  useEffect(() => {
    if (activeTab === 'reminders') {
      void loadRegisteredUsers();
    }
  }, [activeTab]);

  const handleSendDueReminders = async () => {
    setSendingReminders(true);
    setRemindersSummary(null);
    const res = await triggerAdminSendReminders();
    setSendingReminders(false);
    setRemindersSummary(res);
    onAddAuditLog({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Super Admin',
      role: 'admin',
      action: 'Study Reminders Dispatched',
      details: res.error
        ? `Reminder dispatch error: ${res.error}`
        : `Eligible: ${res.totalEligible ?? 0}, Sent: ${res.sentCount ?? 0}, Skipped: ${res.skippedCount ?? 0}, Failed: ${res.failedCount ?? 0}`,
      status: res.error ? 'error' : 'success',
    });
  };

  // Recycle Bin for Data Retrieval & Recovery
  const [recycleBin, setRecycleBin] = useState<RecycleBinItem[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(RECYCLE_BIN_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore parse error
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(RECYCLE_BIN_KEY, JSON.stringify(recycleBin));
    }
  }, [recycleBin]);

  // Question Edit Modal State
  const [editingQuestion, setEditingQuestion] = useState<QuestionBankItem | null>(null);

  // Batch Create / Edit State
  const [showAddBatchForm, setShowAddBatchForm] = useState(false);
  const [editingBatch, setEditingBatch] = useState<Batch | null>(null);
  const [newBatchName, setNewBatchName] = useState('');
  const [newBatchLevel, setNewBatchLevel] = useState<JLPTLevel>('N5');
  const [newBatchTeacher, setNewBatchTeacher] = useState('Tanaka Sensei');
  const [newBatchExamDate, setNewBatchExamDate] = useState('2026-07-05');

  // Lead Edit State
  const [editingLeadId, setEditingLeadId] = useState<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);

  // 8-Stage Admissions CRM State (persisted in localStorage)
  const [crmLeads, setCrmLeads] = useState<CRMLead[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(CRM_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // fallback to empty
      }
    }
    return [];
  });
  const [showAddLeadForm, setShowAddLeadForm] = useState(false);
  const [newLeadName, setNewLeadName] = useState('');
  const [newLeadWhatsapp, setNewLeadWhatsapp] = useState('');
  const [newLeadCityState, setNewLeadCityState] = useState('');
  const [newLeadCourse, setNewLeadCourse] = useState('JLPT N5 Fast-Track');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(CRM_STORAGE_KEY, JSON.stringify(crmLeads));
    }
  }, [crmLeads]);

  const handleAddLead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLeadName.trim() || !newLeadWhatsapp.trim()) return;
    const cleanPhone = newLeadWhatsapp.replace(/[^0-9]/g, '');
    const created: CRMLead = {
      id: `LEAD-${Date.now().toString().slice(-4)}`,
      name: newLeadName.trim(),
      whatsapp: cleanPhone || newLeadWhatsapp.trim(),
      cityState: newLeadCityState.trim() || 'India',
      course: newLeadCourse.trim() || 'JLPT N5',
      stage: 'NEW_LEAD',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setCrmLeads((prev) => [created, ...prev]);
    setNewLeadName('');
    setNewLeadWhatsapp('');
    setNewLeadCityState('');
    setShowAddLeadForm(false);
  };

  const handleUpdateLeadStage = (leadId: string, nextStage: CRMStage) => {
    setCrmLeads((prev) =>
      prev.map((lead) => (lead.id === leadId ? { ...lead, stage: nextStage } : lead))
    );
  };

  const handleExportCRMCSV = () => {
    const sanitizeCsvCell = (val: unknown): string => {
      const str = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const headers = ['ID', 'Name', 'WhatsApp', 'City/State', 'Course', 'Stage', 'Created At'];
    const rows = crmLeads.map((l) =>
      [l.id, l.name, l.whatsapp, l.cityState, l.course, l.stage, l.createdAt]
        .map(sanitizeCsvCell)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fuji-admissions-crm-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Question Bank Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLevel, setSelectedLevel] = useState<JLPTLevel | 'all'>('all');
  const [selectedCategory, setSelectedCategory] = useState<QuestionCategory | 'all'>('all');
  const [selectedStatus, setSelectedStatus] = useState<QuestionApprovalStatus | 'all'>('all');

  // Preview / Edit modal state
  const [previewItem, setPreviewItem] = useState<QuestionBankItem | null>(null);

  // AI Generator Form State
  const [genLevel, setGenLevel] = useState<JLPTLevel>('N5');
  const [genCategory, setGenCategory] = useState<QuestionCategory>('vocabulary-context');
  const [genCount, setGenCount] = useState<number>(3);
  const [genTopic, setGenTopic] = useState<string>('everyday conversations and student life');
  const [genDifficulty, setGenDifficulty] = useState<string>('standard');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedBatchResult, setGeneratedBatchResult] = useState<QuestionBankItem[]>([]);
  const [genError, setGenError] = useState<string | null>(null);

  // Exam Builder State
  const [examTitle, setExamTitle] = useState('');
  const [examLevel, setExamLevel] = useState<JLPTLevel>('N5');
  const [examDuration, setExamDuration] = useState<number>(90);
  const [examPassScore, setExamPassScore] = useState<number>(90);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [builderSuccessMessage, setBuilderSuccessMessage] = useState<string | null>(null);

  // Audio speech synthesis helper
  const handlePlayAudio = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  };

  // Filter questions
  const filteredQuestions = useMemo(() => {
    return questionBank.filter((q) => {
      const matchesSearch =
        searchQuery === '' ||
        q.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        q.prompt.toLowerCase().includes(searchQuery.toLowerCase()) ||
        q.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (q.explanation && q.explanation.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesLevel = selectedLevel === 'all' || q.level === selectedLevel;
      const matchesCategory = selectedCategory === 'all' || q.category === selectedCategory;
      const matchesStatus = selectedStatus === 'all' || q.approvalStatus === selectedStatus;

      return matchesSearch && matchesLevel && matchesCategory && matchesStatus;
    });
  }, [questionBank, searchQuery, selectedLevel, selectedCategory, selectedStatus]);

  // Status counters
  const statusStats = useMemo(() => {
    return {
      total: questionBank.length,
      approved: questionBank.filter((q) => q.approvalStatus === 'approved').length,
      pending: questionBank.filter((q) => q.approvalStatus === 'pending_review').length,
      aiGenerated: questionBank.filter((q) => q.approvalStatus === 'ai_generated').length,
      rejected: questionBank.filter((q) => q.approvalStatus === 'rejected').length,
      draft: questionBank.filter((q) => q.approvalStatus === 'draft').length,
    };
  }, [questionBank]);

  // Update item status
  const handleSetStatus = (id: string, newStatus: QuestionApprovalStatus) => {
    const updated = questionBank.map((q) => (q.id === id ? { ...q, approvalStatus: newStatus } : q));
    onUpdateQuestionBank(updated);
    onAddAuditLog({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Super Admin',
      role: 'admin',
      action: `Question Status -> ${newStatus.toUpperCase()}`,
      details: `Updated status of item ${id} to ${newStatus}`,
      status: 'success',
    });
  };

  // Soft-Delete Question (moves to Recycle Bin so Super Admin can retrieve it)
  const handleDeleteItem = (id: string) => {
    const target = questionBank.find((q) => q.id === id);
    if (target) {
      setRecycleBin((prev) => [
        {
          uid: `del-q-${Date.now()}`,
          kind: 'question',
          label: `[${target.level}] ${target.prompt.slice(0, 60)}`,
          deletedAt: new Date().toISOString(),
          data: target,
        },
        ...prev,
      ]);
    }
    const updated = questionBank.filter((q) => q.id !== id);
    onUpdateQuestionBank(updated);
    onAddAuditLog({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Super Admin',
      role: 'admin',
      action: 'Question Moved to Recycle Bin',
      details: `Soft-deleted item ${id} (recoverable from Data Vault & Recovery)`,
      status: 'warning',
    });
  };

  // Save edited question
  const handleSaveEditedQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQuestion) return;
    const updated = questionBank.map((q) => (q.id === editingQuestion.id ? editingQuestion : q));
    onUpdateQuestionBank(updated);
    onAddAuditLog({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Super Admin',
      role: 'admin',
      action: 'Question Edited',
      details: `Updated prompt, options, or metadata for ${editingQuestion.id}`,
      status: 'success',
    });
    setEditingQuestion(null);
  };

  // Create Batch
  const handleCreateBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateBatches || !newBatchName.trim()) return;
    const created: Batch = {
      id: `batch-${Date.now()}`,
      name: newBatchName.trim(),
      targetLevel: newBatchLevel,
      teacherId: 'teacher-1',
      teacherName: newBatchTeacher.trim() || 'Fuji Faculty',
      studentCount: 0,
      averageScore: 0,
      nextExamDate: newBatchExamDate,
      students: [],
    };
    onUpdateBatches([created, ...batches]);
    onAddAuditLog({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Super Admin',
      role: 'admin',
      action: 'Batch Created',
      details: `Created batch "${created.name}" (${created.targetLevel})`,
      status: 'success',
    });
    setNewBatchName('');
    setShowAddBatchForm(false);
  };

  // Save Edited Batch
  const handleSaveEditedBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateBatches || !editingBatch) return;
    onUpdateBatches(batches.map((b) => (b.id === editingBatch.id ? editingBatch : b)));
    onAddAuditLog({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Super Admin',
      role: 'admin',
      action: 'Batch Updated',
      details: `Updated batch "${editingBatch.name}"`,
      status: 'success',
    });
    setEditingBatch(null);
  };

  // Soft-Delete Batch
  const handleDeleteBatch = (batchId: string) => {
    if (!onUpdateBatches) return;
    const target = batches.find((b) => b.id === batchId);
    if (target) {
      setRecycleBin((prev) => [
        {
          uid: `del-b-${Date.now()}`,
          kind: 'batch',
          label: `${target.name} (${target.targetLevel})`,
          deletedAt: new Date().toISOString(),
          data: target,
        },
        ...prev,
      ]);
    }
    onUpdateBatches(batches.filter((b) => b.id !== batchId));
    onAddAuditLog({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Super Admin',
      role: 'admin',
      action: 'Batch Moved to Recycle Bin',
      details: `Soft-deleted batch ${batchId}`,
      status: 'warning',
    });
  };

  // Soft-Delete CRM Lead
  const handleDeleteLead = (leadId: string) => {
    const target = crmLeads.find((l) => l.id === leadId);
    if (target) {
      setRecycleBin((prev) => [
        {
          uid: `del-l-${Date.now()}`,
          kind: 'lead',
          label: `${target.name} (${target.course})`,
          deletedAt: new Date().toISOString(),
          data: target,
        },
        ...prev,
      ]);
    }
    setCrmLeads((prev) => prev.filter((l) => l.id !== leadId));
  };

  // Retrieve / Restore item from Recycle Bin
  const handleRetrieveItem = (item: RecycleBinItem) => {
    if (item.kind === 'question') {
      if (!questionBank.some((q) => q.id === item.data.id)) {
        onUpdateQuestionBank([item.data, ...questionBank]);
      }
    } else if (item.kind === 'batch' && onUpdateBatches) {
      if (!batches.some((b) => b.id === item.data.id)) {
        onUpdateBatches([item.data, ...batches]);
      }
    } else if (item.kind === 'lead') {
      if (!crmLeads.some((l) => l.id === item.data.id)) {
        setCrmLeads((prev) => [item.data, ...prev]);
      }
    }
    setRecycleBin((prev) => prev.filter((r) => r.uid !== item.uid));
    setRecoveryNotice(`Retrieved "${item.label}" back into live records.`);
    onAddAuditLog({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Super Admin',
      role: 'admin',
      action: 'Data Retrieved & Restored',
      details: `Restored ${item.kind}: ${item.label}`,
      status: 'success',
    });
  };

  // Purge permanently from Recycle Bin
  const handlePurgeItem = (uid: string) => {
    setRecycleBin((prev) => prev.filter((r) => r.uid !== uid));
  };

  // Retrieve Full Academy Snapshot Backup JSON
  const handleExportFullBackup = () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      academy: 'Fuji Japanese Academy',
      questionBank,
      batches,
      crmLeads,
      customExams: allExamsList,
      auditLogs,
      recycleBin,
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fuji-academy-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setRecoveryNotice('Full Academy JSON Backup downloaded.');
  };

  // Restore from Backup JSON file
  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(parsed.questionBank)) onUpdateQuestionBank(parsed.questionBank);
        if (Array.isArray(parsed.batches) && onUpdateBatches) onUpdateBatches(parsed.batches);
        if (Array.isArray(parsed.crmLeads)) setCrmLeads(parsed.crmLeads);
        if (Array.isArray(parsed.recycleBin)) setRecycleBin(parsed.recycleBin);
        setRecoveryNotice('Backup JSON successfully retrieved and restored!');
        onAddAuditLog({
          id: `log-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: 'Super Admin',
          role: 'admin',
          action: 'Full Backup Restored',
          details: `Restored academy data from ${file.name}`,
          status: 'success',
        });
      } catch {
        setRecoveryNotice('Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
  };

  // Export Question Bank as JSON
  const handleExportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(questionBank, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `Fuji_JLPT_QuestionBank_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // Trigger Gemini AI generation
  const handleGenerateAIQuestions = async () => {
    setIsGenerating(true);
    setGenError(null);
    setGeneratedBatchResult([]);

    try {
      const response = await fetch('/api/ai/generate-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          level: genLevel,
          category: genCategory,
          count: genCount,
          topic: genTopic,
          difficulty: genDifficulty,
        }),
      });

      if (!response.ok) {
        throw new Error(`Generation failed with HTTP status ${response.status}`);
      }

      const data = await response.json();
      if (data.success && data.questions && data.questions.length > 0) {
        setGeneratedBatchResult(data.questions);
        // Automatically add to question bank
        const merged = [...data.questions, ...questionBank];
        onUpdateQuestionBank(merged);

        onAddAuditLog({
          id: `log-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: 'Super Admin',
          role: 'admin',
          action: 'AI Question Generation',
          details: `Generated ${data.questions.length} questions for JLPT ${genLevel} (${genCategory}) via ${data.source || 'Gemini 3.8'}`,
          status: 'success',
        });
      } else {
        throw new Error('No valid questions returned from generator.');
      }
    } catch (err: any) {
      console.error('AI question generation error:', err);
      setGenError(err.message || 'Failed to generate questions. Please retry.');
    } finally {
      setIsGenerating(false);
    }
  };

  // Create Exam via Examination Builder
  const handleBuildExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTitle.trim()) return;

    const chosenQuestions = questionBank.filter((q) => selectedQuestionIds.includes(q.id));
    if (chosenQuestions.length === 0) {
      // Auto pick up to 10 approved questions for that level
      const autoPick = questionBank.filter((q) => q.level === examLevel && q.approvalStatus === 'approved').slice(0, 10);
      if (autoPick.length === 0) {
        setBuilderSuccessMessage('Please approve at least one question for this level or select questions manually.');
        return;
      }
      chosenQuestions.push(...autoPick);
    }

    const newExam: MockExam = {
      id: `exam-custom-${Date.now()}`,
      track: 'jlpt',
      level: examLevel,
      title: examTitle,
      subtitle: `Official Fuji Academy Customized Mock Examination (${examLevel})`,
      yearReference: `${new Date().getFullYear()} Special Session`,
      durationMinutes: examDuration,
      totalPoints: chosenQuestions.reduce((acc, q) => acc + q.points, 0) || 100,
      passingScore: examPassScore,
      sectionalCutoffRule: 'Must achieve >= 19/60 in each section to qualify for passing certification',
      sections: [
        {
          id: `sec-vocab-${Date.now()}`,
          title: 'Language Knowledge (Vocabulary & Kanji)',
          japaneseTitle: '言語知識（文字・語彙）',
          description: 'Official timing & scoring rubric',
          maxPoints: Math.round((chosenQuestions.length * 2) / 2) || 30,
          minPassPercentage: 31.6,
          questions: chosenQuestions.filter((q) => q.category === 'kanji-reading' || q.category === 'vocabulary-context').map((q) => ({
            id: q.id,
            type: 'mcq',
            level: q.level,
            mondaiLabel: q.mondaiLabel,
            prompt: q.prompt,
            options: q.options,
            correctIndex: q.correctIndex,
            explanation: q.explanation,
            points: q.points,
            category: q.category,
            researchData: q.researchData,
            audioText: q.audioText,
          })),
        },
        {
          id: `sec-grammar-${Date.now()}`,
          title: 'Grammar & Reading Comprehension',
          japaneseTitle: '言語知識（文法）・読解',
          description: 'Official sentence structures and passage reading',
          maxPoints: Math.round((chosenQuestions.length * 2) / 2) || 40,
          minPassPercentage: 31.6,
          questions: chosenQuestions.filter((q) => q.category === 'grammar-structure' || q.category === 'reading-comprehension' || q.category === 'listening-comprehension').map((q) => ({
            id: q.id,
            type: 'mcq',
            level: q.level,
            mondaiLabel: q.mondaiLabel,
            prompt: q.prompt,
            readingPassage: q.readingPassage,
            listeningScript: q.listeningScript,
            options: q.options,
            correctIndex: q.correctIndex,
            explanation: q.explanation,
            points: q.points,
            category: q.category,
            researchData: q.researchData,
            audioText: q.audioText,
          })),
        },
      ],
    };

    onCreateExam(newExam);
    setBuilderSuccessMessage(`Exam "${examTitle}" created successfully with ${chosenQuestions.length} questions! Ready in Mock Exam Hub.`);
    setExamTitle('');
    setSelectedQuestionIds([]);

    onAddAuditLog({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Super Admin',
      role: 'admin',
      action: 'Exam Created',
      details: `Created new exam "${newExam.title}" with ${chosenQuestions.length} questions for JLPT ${examLevel}`,
      status: 'success',
    });
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <FujiLogo className="w-12 h-12 shrink-0 drop-shadow-xs mt-1" />
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-500 uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4 text-indigo-700" />
                <span>Super Administrator Portal</span>
                <span>·</span>
                <span className="text-red-700 font-bold">Fuji Academic Oversight</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight mt-1">
                Centralized Question Bank & Examination Governance
              </h1>
              <p className="text-xs sm:text-sm text-stone-600 max-w-2xl mt-1">
                Curate, review, and author official-style JLPT N5–N1 question banks. Generate plausible-distractor questions with Gemini 3.8 Flash, manage institutional batches, and assemble standardized exams.
              </p>
            </div>
          </div>

          {/* Quick Stats Pill */}
          <div className="flex flex-wrap gap-2 text-xs">
            <div className="bg-indigo-50 border border-indigo-200 text-indigo-900 px-3 py-2 rounded-xl flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              <div>
                <div className="text-[10px] uppercase font-bold text-indigo-500">Total Items</div>
                <div className="text-sm font-bold font-mono">{statusStats.total} Questions</div>
              </div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-2 rounded-xl flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-600" />
              <div>
                <div className="text-[10px] uppercase font-bold text-emerald-500">Approved</div>
                <div className="text-sm font-bold font-mono">{statusStats.approved} Live</div>
              </div>
            </div>
            <div className="bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2 rounded-xl flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <div>
                <div className="text-[10px] uppercase font-bold text-amber-500">AI / Pending</div>
                <div className="text-sm font-bold font-mono">{statusStats.aiGenerated + statusStats.pending} Items</div>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center space-x-1 border-t border-stone-100 pt-4 overflow-x-auto">
          <button
            onClick={() => setActiveTab('bank')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'bank'
                ? 'bg-stone-900 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Question Bank Repository ({questionBank.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('generator')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'generator'
                ? 'bg-indigo-900 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>AI Question Generator (Gemini 3.8)</span>
          </button>

          <button
            onClick={() => setActiveTab('builder')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'builder'
                ? 'bg-rose-900 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Exam Builder</span>
          </button>

          <button
            onClick={() => setActiveTab('batches')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'batches'
                ? 'bg-stone-900 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Batches & Enrollment ({batches.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('crm')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'crm'
                ? 'bg-emerald-900 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Admissions CRM ({crmLeads.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('logs')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'logs'
                ? 'bg-stone-900 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Activity Audit Logs ({auditLogs.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('recovery')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'recovery'
                ? 'bg-indigo-950 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Data Vault & Recovery ({recycleBin.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('reminders')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'reminders'
                ? 'bg-indigo-900 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Users & Email Reminders</span>
          </button>
        </div>
      </div>

      {/* TAB 1: CENTRAL QUESTION BANK REPOSITORY */}
      {activeTab === 'bank' && (
        <div className="space-y-4">
          {/* Controls & Filter Bar */}
          <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-col md:flex-row gap-3 justify-between items-center">
              {/* Search */}
              <div className="relative w-full md:w-96">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search by ID (e.g. FJ-N5-V-0001), prompt, or author..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-indigo-600 bg-stone-50"
                />
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                <button
                  onClick={handleExportJSON}
                  className="px-3 py-2 text-xs font-semibold rounded-xl border border-stone-200 text-stone-700 bg-white hover:bg-stone-50 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON</span>
                </button>
                <button
                  onClick={() => setActiveTab('generator')}
                  className="px-3.5 py-2 text-xs font-bold rounded-xl bg-indigo-900 text-white hover:bg-indigo-800 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>AI Generate Questions</span>
                </button>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100 text-xs">
              <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider">Level:</span>
              {(['all', 'N5', 'N4', 'N3', 'N2', 'N1'] as const).map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setSelectedLevel(lvl)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    selectedLevel === lvl
                      ? 'bg-stone-900 text-white font-bold'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  {lvl.toUpperCase()}
                </button>
              ))}

              <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider ml-2">Status:</span>
              {(['all', 'approved', 'ai_generated', 'pending_review', 'rejected'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setSelectedStatus(st)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    selectedStatus === st
                      ? 'bg-indigo-900 text-white font-bold'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  {st.replace('_', ' ').toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* Question Items Table / Grid */}
          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
            <div className="px-5 py-3.5 bg-stone-50 border-b border-stone-200 flex justify-between items-center text-xs font-bold text-stone-600 uppercase tracking-wider">
              <span>Showing {filteredQuestions.length} Questions</span>
              <span>Approval Workflow: Draft → AI → Review → Approved</span>
            </div>

            {filteredQuestions.length === 0 ? (
              <div className="p-12 text-center text-stone-500 space-y-2">
                <Layers className="w-8 h-8 mx-auto text-stone-300" />
                <p className="text-sm font-semibold">No questions match the current filters.</p>
                <p className="text-xs">Adjust your search term or generate new items using the AI Question Generator.</p>
              </div>
            ) : (
              <div className="divide-y divide-stone-100">
                {filteredQuestions.map((q) => (
                  <div key={q.id} className="p-4 sm:p-5 hover:bg-stone-50/60 transition-colors space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-xs bg-stone-100 text-stone-800 px-2 py-0.5 rounded border border-stone-200">
                          {q.id}
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                          JLPT {q.level}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-stone-100 text-stone-600">
                          {q.category}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                            q.approvalStatus === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : q.approvalStatus === 'ai_generated'
                              ? 'bg-amber-100 text-amber-800'
                              : q.approvalStatus === 'pending_review'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-stone-200 text-stone-700'
                          }`}
                        >
                          {q.approvalStatus.replace('_', ' ')}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs">
                        {q.approvalStatus !== 'approved' && (
                          <button
                            onClick={() => handleSetStatus(q.id, 'approved')}
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer flex items-center gap-1"
                            title="Approve for live mock exams"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                        )}
                        {q.approvalStatus !== 'rejected' && (
                          <button
                            onClick={() => handleSetStatus(q.id, 'rejected')}
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 transition-colors cursor-pointer flex items-center gap-1"
                            title="Reject item"
                          >
                            <XCircle className="w-3.5 h-3.5 text-rose-500" />
                            <span>Reject</span>
                          </button>
                        )}
                        <button
                          onClick={() => setEditingQuestion({ ...q, options: [...q.options] })}
                          className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 transition-colors cursor-pointer flex items-center gap-1"
                          title="Edit question"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          onClick={() => setPreviewItem(q)}
                          className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5 text-stone-500" />
                          <span>Inspect</span>
                        </button>
                        <button
                          onClick={() => handleDeleteItem(q.id)}
                          className="p-1 rounded-lg hover:bg-rose-50 text-stone-400 hover:text-rose-600 transition-colors cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Question Prompt */}
                    <div className="text-sm font-medium text-stone-900 whitespace-pre-line">
                      {q.prompt}
                    </div>

                    {/* Reading Passage / Listening script snippet */}
                    {q.readingPassage && (
                      <div className="text-xs bg-amber-50/50 p-2.5 rounded-lg border border-amber-200/50 text-stone-700 line-clamp-2">
                        <span className="font-bold text-amber-800">Passage: </span>
                        {q.readingPassage}
                      </div>
                    )}

                    {/* Options list */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      {q.options.map((opt, idx) => (
                        <div
                          key={idx}
                          className={`p-2 rounded-lg border text-xs flex items-center justify-between ${
                            idx === q.correctIndex
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-semibold'
                              : 'bg-white border-stone-200 text-stone-700'
                          }`}
                        >
                          <span>({idx + 1}) {opt}</span>
                          {idx === q.correctIndex && (
                            <span className="text-[10px] bg-emerald-600 text-white font-bold px-1.5 py-0.2 rounded">
                              KEY
                            </span>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Footer tags & audio preview */}
                    <div className="flex items-center justify-between pt-1 text-[11px] text-stone-500">
                      <div className="flex items-center gap-2">
                        <span>Author: <strong className="text-stone-700">{q.author}</strong></span>
                        <span>·</span>
                        <span>Points: <strong className="text-stone-700">{q.points}</strong></span>
                        {q.audioText && (
                          <button
                            onClick={() => handlePlayAudio(q.audioText || q.prompt)}
                            className="text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer ml-2"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Listen</span>
                          </button>
                        )}
                      </div>
                      <span className="text-stone-400 font-mono text-[10px]">
                        {new Date(q.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: AI QUESTION GENERATOR (GEMINI 3.8 FLASH) */}
      {activeTab === 'generator' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs space-y-6">
            <div>
              <div className="flex items-center gap-2 text-indigo-700 font-semibold text-xs uppercase tracking-wider">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>Gemini 3.8 Flash Question Generator</span>
              </div>
              <h2 className="text-xl font-black text-stone-900 tracking-tight mt-1">
                Author High-Fidelity Official JLPT Exam Questions
              </h2>
              <p className="text-xs sm:text-sm text-stone-600 max-w-2xl mt-1">
                Configure your target JLPT level, question category, and pedagogical difficulty. Gemini generates questions with 4 plausible distractors, detailed error analyses, and structural grammar explanations.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Level Selector */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Target JLPT Level</label>
                <select
                  value={genLevel}
                  onChange={(e) => setGenLevel(e.target.value as JLPTLevel)}
                  className="w-full text-xs font-semibold p-2.5 rounded-xl border border-stone-200 bg-stone-50 focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="N5">JLPT N5 (Basic Foundation)</option>
                  <option value="N4">JLPT N4 (Elementary Daily)</option>
                  <option value="N3">JLPT N3 (Intermediate Bridge)</option>
                  <option value="N2">JLPT N2 (Advanced Business)</option>
                  <option value="N1">JLPT N1 (Elite Professional)</option>
                </select>
              </div>

              {/* Category Selector */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Category & Format</label>
                <select
                  value={genCategory}
                  onChange={(e) => setGenCategory(e.target.value as QuestionCategory)}
                  className="w-full text-xs font-semibold p-2.5 rounded-xl border border-stone-200 bg-stone-50 focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="vocabulary-context">Mondai 2/3: Vocabulary in Context</option>
                  <option value="kanji-reading">Mondai 1: Kanji Readings</option>
                  <option value="grammar-structure">Mondai 1/2: Grammar & Sentence Form</option>
                  <option value="reading-comprehension">Dokkai: Reading Comprehension</option>
                  <option value="listening-comprehension">Choukai: Listening Dialogue</option>
                </select>
              </div>

              {/* Count */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Number of Questions (1–10)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={genCount}
                  onChange={(e) => setGenCount(parseInt(e.target.value, 10) || 1)}
                  className="w-full text-xs font-semibold p-2.5 rounded-xl border border-stone-200 bg-stone-50 focus:ring-2 focus:ring-indigo-600 font-mono"
                />
              </div>

              {/* Difficulty */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Pedagogical Profile</label>
                <select
                  value={genDifficulty}
                  onChange={(e) => setGenDifficulty(e.target.value)}
                  className="w-full text-xs font-semibold p-2.5 rounded-xl border border-stone-200 bg-stone-50 focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="standard">Standard JLPT Booklet Distribution</option>
                  <option value="high-distractor">Tricky Distractors (Common Traps)</option>
                  <option value="cutoff-recovery">Fundamental Drills (Cutoff Defense)</option>
                </select>
              </div>
            </div>

            {/* Topic Input */}
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">Curricular Theme / Topic Guidance</label>
              <input
                type="text"
                value={genTopic}
                onChange={(e) => setGenTopic(e.target.value)}
                placeholder="e.g. Shopping in Shibuya, train station delays, business emails, passive causative"
                className="w-full text-xs p-2.5 rounded-xl border border-stone-200 bg-stone-50 focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            {genError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{genError}</span>
              </div>
            )}

            {/* Generate Trigger */}
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-stone-500">
                All generated questions are automatically assigned a unique Fuji ID (e.g. <code>FJ-{genLevel}-...</code>) and labeled <code>AI_GENERATED</code>.
              </span>
              <button
                onClick={handleGenerateAIQuestions}
                disabled={isGenerating}
                className="px-5 py-2.5 rounded-xl bg-indigo-900 hover:bg-indigo-800 text-white font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-50"
              >
                {isGenerating ? (
                  <>
                    <Cpu className="w-4 h-4 animate-spin text-amber-300" />
                    <span>Synthesizing with Gemini 3.8 Flash...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>Generate & Ingest to Bank</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Newly Generated Results Showcase */}
          {generatedBatchResult.length > 0 && (
            <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  <span>Successfully Generated {generatedBatchResult.length} Questions</span>
                </div>
                <button
                  onClick={() => setActiveTab('bank')}
                  className="text-xs font-bold text-indigo-900 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>View All in Central Bank</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-4">
                {generatedBatchResult.map((item) => (
                  <div key={item.id} className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/30 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-stone-800">{item.id}</span>
                      <span className="text-emerald-800 font-semibold text-[11px] bg-emerald-100 px-2 py-0.5 rounded">
                        Key: ({item.correctIndex + 1}) {item.options[item.correctIndex]}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-stone-900 whitespace-pre-line">
                      {item.prompt}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1">
                      {item.options.map((opt, i) => (
                        <div
                          key={i}
                          className={`p-2 rounded-lg border text-xs ${
                            i === item.correctIndex
                              ? 'bg-emerald-100 border-emerald-300 font-bold text-emerald-950'
                              : 'bg-white border-stone-200 text-stone-700'
                          }`}
                        >
                          ({i + 1}) {opt}
                        </div>
                      ))}
                    </div>
                    <div className="text-xs text-stone-600 bg-white p-2.5 rounded-lg border border-stone-200 mt-2">
                      <strong className="text-stone-800">Explanation: </strong>
                      {item.explanation}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: EXAMINATION BUILDER */}
      {activeTab === 'builder' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs space-y-6">
            <div>
              <div className="flex items-center gap-2 text-rose-800 font-semibold text-xs uppercase tracking-wider">
                <BookOpen className="w-4 h-4" />
                <span>Institutional Examination Builder</span>
              </div>
              <h2 className="text-xl font-black text-stone-900 tracking-tight mt-1">
                Assemble Custom Mock Examinations
              </h2>
              <p className="text-xs sm:text-sm text-stone-600 max-w-2xl mt-1">
                Construct officially formatted JLPT mock examinations by selecting from your approved question bank or letting Fuji Academy balance category quotas automatically.
              </p>
            </div>

            {builderSuccessMessage && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 rounded-xl text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>{builderSuccessMessage}</span>
              </div>
            )}

            <form onSubmit={handleBuildExam} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Exam Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 2026 Spring JLPT N4 Grand Simulation"
                    value={examTitle}
                    onChange={(e) => setExamTitle(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-stone-200 bg-stone-50 focus:ring-2 focus:ring-rose-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Target JLPT Level</label>
                  <select
                    value={examLevel}
                    onChange={(e) => setExamLevel(e.target.value as JLPTLevel)}
                    className="w-full text-xs font-semibold p-2.5 rounded-xl border border-stone-200 bg-stone-50 focus:ring-2 focus:ring-rose-700"
                  >
                    <option value="N5">N5 (90 mins total)</option>
                    <option value="N4">N4 (105 mins total)</option>
                    <option value="N3">N3 (140 mins total)</option>
                    <option value="N2">N2 (155 mins total)</option>
                    <option value="N1">N1 (170 mins total)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Duration (Minutes)</label>
                  <input
                    type="number"
                    min={30}
                    max={200}
                    value={examDuration}
                    onChange={(e) => setExamDuration(parseInt(e.target.value, 10) || 90)}
                    className="w-full text-xs font-semibold p-2.5 rounded-xl border border-stone-200 bg-stone-50 focus:ring-2 focus:ring-rose-700 font-mono"
                  />
                </div>
              </div>

              {/* Question selection pool */}
              <div className="pt-2">
                <div className="flex items-center justify-between text-xs font-bold text-stone-700 mb-2">
                  <span>Select Questions from Approved Bank for {examLevel}:</span>
                  <span className="text-stone-500 font-normal">
                    {selectedQuestionIds.length} questions manually selected (or leave empty to auto-balance approved items)
                  </span>
                </div>

                <div className="max-h-60 overflow-y-auto border border-stone-200 rounded-xl divide-y divide-stone-100 bg-stone-50/50">
                  {questionBank
                    .filter((q) => q.level === examLevel && q.approvalStatus === 'approved')
                    .map((q) => {
                      const isSelected = selectedQuestionIds.includes(q.id);
                      return (
                        <div
                          key={q.id}
                          onClick={() => {
                            setSelectedQuestionIds((prev) =>
                              isSelected ? prev.filter((id) => id !== q.id) : [...prev, q.id]
                            );
                          }}
                          className={`p-3 text-xs flex items-center justify-between cursor-pointer transition-colors ${
                            isSelected ? 'bg-indigo-50/80 font-medium' : 'hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}}
                              className="rounded text-indigo-900"
                            />
                            <span className="font-mono font-bold text-stone-800">{q.id}</span>
                            <span className="text-stone-500 text-[11px]">{q.category}</span>
                            <span className="text-stone-900 truncate max-w-md">{q.prompt}</span>
                          </div>
                          <span className="text-stone-500 font-mono text-[11px] shrink-0">{q.points} pts</span>
                        </div>
                      );
                    })}
                </div>
              </div>

              <div className="flex justify-end pt-3">
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-xs transition-colors"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Publish Examination</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: BATCHES & ENROLLMENT (Full Create / Edit / Delete) */}
      {activeTab === 'batches' && (
        <div className="space-y-6">
          {onUpdateBatches && (
            <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-stone-900">Academy Batches Management</h3>
                <p className="text-xs text-stone-500">Create, edit, or move batches to the Recycle Bin (recoverable anytime).</p>
              </div>
              <button
                onClick={() => setShowAddBatchForm((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-indigo-950 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-indigo-900 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Create Batch</span>
              </button>
            </div>
          )}

          {showAddBatchForm && onUpdateBatches && (
            <form
              onSubmit={handleCreateBatch}
              className="bg-indigo-50/60 border border-indigo-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end text-xs"
            >
              <div>
                <label className="font-bold text-stone-700 block mb-1">Batch Name</label>
                <input
                  required
                  value={newBatchName}
                  onChange={(e) => setNewBatchName(e.target.value)}
                  placeholder="e.g. JLPT N4 Weekend Batch"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Target Level</label>
                <select
                  value={newBatchLevel}
                  onChange={(e) => setNewBatchLevel(e.target.value as JLPTLevel)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                >
                  {(['N5', 'N4', 'N3', 'N2', 'N1'] as JLPTLevel[]).map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Instructor</label>
                <input
                  value={newBatchTeacher}
                  onChange={(e) => setNewBatchTeacher(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Next Exam Date</label>
                <input
                  type="date"
                  value={newBatchExamDate}
                  onChange={(e) => setNewBatchExamDate(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-bold hover:bg-emerald-800 cursor-pointer"
              >
                Save Batch
              </button>
            </form>
          )}

          {editingBatch && onUpdateBatches && (
            <form
              onSubmit={handleSaveEditedBatch}
              className="bg-amber-50/70 border border-amber-300 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end text-xs"
            >
              <div>
                <label className="font-bold text-stone-700 block mb-1">Edit Batch Name</label>
                <input
                  required
                  value={editingBatch.name}
                  onChange={(e) => setEditingBatch({ ...editingBatch, name: e.target.value })}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Level</label>
                <select
                  value={editingBatch.targetLevel}
                  onChange={(e) =>
                    setEditingBatch({ ...editingBatch, targetLevel: e.target.value as JLPTLevel })
                  }
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                >
                  {(['N5', 'N4', 'N3', 'N2', 'N1'] as JLPTLevel[]).map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Instructor</label>
                <input
                  value={editingBatch.teacherName}
                  onChange={(e) => setEditingBatch({ ...editingBatch, teacherName: e.target.value })}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Next Exam Date</label>
                <input
                  value={editingBatch.nextExamDate}
                  onChange={(e) => setEditingBatch({ ...editingBatch, nextExamDate: e.target.value })}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 px-3 py-2 rounded-lg bg-indigo-950 text-white font-bold cursor-pointer"
                >
                  Update
                </button>
                <button
                  type="button"
                  onClick={() => setEditingBatch(null)}
                  className="px-3 py-2 rounded-lg bg-stone-200 text-stone-800 font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {batches.map((batch) => (
              <div key={batch.id} className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-900 border border-indigo-200">
                    JLPT {batch.targetLevel}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-stone-500 font-mono">Next: {batch.nextExamDate}</span>
                    {onUpdateBatches && (
                      <>
                        <button
                          onClick={() => setEditingBatch(batch)}
                          className="p-1 rounded-lg hover:bg-indigo-50 text-indigo-700 cursor-pointer"
                          title="Edit batch"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteBatch(batch.id)}
                          className="p-1 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                          title="Move batch to Recycle Bin"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="text-base font-bold text-stone-900">{batch.name}</h3>
                  <p className="text-xs text-stone-500 mt-0.5">Instructor: {batch.teacherName}</p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-stone-50 p-3 rounded-xl border border-stone-200">
                  <div>
                    <span className="text-stone-500">Enrolled Students:</span>
                    <div className="font-bold font-mono text-stone-900 text-sm">{batch.studentCount}</div>
                  </div>
                  <div>
                    <span className="text-stone-500">Batch Average:</span>
                    <div className="font-bold font-mono text-emerald-800 text-sm">{batch.averageScore}%</div>
                  </div>
                </div>

                {/* Student list preview */}
                <div className="space-y-2 pt-1">
                  <div className="text-[11px] font-bold text-stone-400 uppercase tracking-wider">
                    Enrolled Roster:
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {batch.students.map((st) => (
                      <div
                        key={st.id}
                        className="p-2 rounded-lg bg-stone-50 border border-stone-100 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-semibold text-stone-800">{st.name}</div>
                          <div className="text-[10px] text-stone-500 font-mono">Streak: {st.streak}d · Attn: {st.attendance}%</div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            st.riskLevel === 'high'
                              ? 'bg-rose-100 text-rose-800'
                              : st.riskLevel === 'medium'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {st.riskLevel.toUpperCase()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: ACTIVITY AUDIT LOGS */}
      {activeTab === 'logs' && (
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
          <div className="px-6 py-4 bg-stone-50 border-b border-stone-200 flex justify-between items-center text-xs font-bold text-stone-600 uppercase tracking-wider">
            <span>System Audit & Oversight Trail</span>
            <span>Immutable Action Log</span>
          </div>

          <div className="divide-y divide-stone-100">
            {auditLogs.map((log) => (
              <div key={log.id} className="p-4 sm:p-5 flex items-start justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        log.status === 'success'
                          ? 'bg-emerald-500'
                          : log.status === 'warning'
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                    />
                    <span className="font-bold text-stone-900">{log.action}</span>
                    <span className="text-stone-400">by</span>
                    <span className="font-semibold text-stone-700">{log.actor} ({log.role})</span>
                  </div>
                  <p className="text-stone-600 leading-relaxed">{log.details}</p>
                </div>
                <span className="text-stone-400 font-mono text-[11px] whitespace-nowrap">
                  {new Date(log.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: 8-STAGE ADMISSIONS CRM */}
      {activeTab === 'crm' && (
        <div className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-stone-900">
                8-Stage Admissions CRM Pipeline
              </h3>
              <p className="text-xs text-stone-500">
                Track student enquiries from initial lead to active course enrollment (persisted in localStorage).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowAddLeadForm((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-indigo-950 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-indigo-900 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Enquiry</span>
              </button>
              <button
                onClick={handleExportCRMCSV}
                className="px-3.5 py-2 rounded-xl bg-stone-100 text-stone-800 border border-stone-300 text-xs font-bold flex items-center gap-1.5 hover:bg-stone-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* 8-Stage Summary Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {CRM_STAGES.map((stage) => {
              const count = crmLeads.filter((l) => l.stage === stage).length;
              return (
                <div
                  key={stage}
                  className="bg-stone-50 border border-stone-200 rounded-xl p-2 text-center"
                >
                  <div className="text-[10px] font-bold text-stone-500 truncate" title={stage}>
                    {stage.replace(/_/g, ' ')}
                  </div>
                  <div className="text-base font-mono font-bold text-indigo-950">{count}</div>
                </div>
              );
            })}
          </div>

          {showAddLeadForm && (
            <form
              onSubmit={handleAddLead}
              className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end text-xs"
            >
              <div>
                <label className="font-bold text-stone-700 block mb-1">Student Name</label>
                <input
                  required
                  value={newLeadName}
                  onChange={(e) => setNewLeadName(e.target.value)}
                  placeholder="e.g. Priya Nair"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">WhatsApp Number</label>
                <input
                  required
                  value={newLeadWhatsapp}
                  onChange={(e) => setNewLeadWhatsapp(e.target.value)}
                  placeholder="919876543210"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">City / State</label>
                <input
                  value={newLeadCityState}
                  onChange={(e) => setNewLeadCityState(e.target.value)}
                  placeholder="Bengaluru, KA"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Course Interest</label>
                <input
                  value={newLeadCourse}
                  onChange={(e) => setNewLeadCourse(e.target.value)}
                  placeholder="JLPT N5 Fast-Track"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-bold hover:bg-emerald-800 cursor-pointer"
              >
                Save Enquiry
              </button>
            </form>
          )}

          {/* Leads Table */}
          <div className="overflow-x-auto border border-stone-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 border-b border-stone-200 text-stone-600 uppercase text-[10px] font-bold">
                <tr>
                  <th className="p-3">Lead</th>
                  <th className="p-3">City / State</th>
                  <th className="p-3">Course</th>
                  <th className="p-3">Pipeline Stage</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {crmLeads.map((lead) => {
                  const isEditing = editingLeadId === lead.id;
                  return (
                    <tr key={lead.id} className="hover:bg-stone-50/70">
                      <td className="p-3">
                        {isEditing ? (
                          <div className="space-y-1">
                            <input
                              value={lead.name}
                              onChange={(e) =>
                                setCrmLeads((prev) =>
                                  prev.map((l) => (l.id === lead.id ? { ...l, name: e.target.value } : l))
                                )
                              }
                              className="w-full rounded border border-stone-300 px-2 py-1 text-xs font-bold"
                            />
                            <input
                              value={lead.whatsapp}
                              onChange={(e) =>
                                setCrmLeads((prev) =>
                                  prev.map((l) => (l.id === lead.id ? { ...l, whatsapp: e.target.value } : l))
                                )
                              }
                              className="w-full rounded border border-stone-300 px-2 py-1 text-[11px] font-mono"
                            />
                          </div>
                        ) : (
                          <>
                            <div className="font-bold text-stone-900">{lead.name}</div>
                            <div className="text-[11px] text-stone-500 font-mono">
                              {lead.id} · +{lead.whatsapp}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="p-3 text-stone-700">
                        {isEditing ? (
                          <input
                            value={lead.cityState}
                            onChange={(e) =>
                              setCrmLeads((prev) =>
                                prev.map((l) => (l.id === lead.id ? { ...l, cityState: e.target.value } : l))
                              )
                            }
                            className="w-full rounded border border-stone-300 px-2 py-1 text-xs"
                          />
                        ) : (
                          lead.cityState
                        )}
                      </td>
                      <td className="p-3 font-medium text-indigo-950">
                        {isEditing ? (
                          <input
                            value={lead.course}
                            onChange={(e) =>
                              setCrmLeads((prev) =>
                                prev.map((l) => (l.id === lead.id ? { ...l, course: e.target.value } : l))
                              )
                            }
                            className="w-full rounded border border-stone-300 px-2 py-1 text-xs"
                          />
                        ) : (
                          lead.course
                        )}
                      </td>
                      <td className="p-3">
                        <select
                          value={lead.stage}
                          onChange={(e) =>
                            handleUpdateLeadStage(lead.id, e.target.value as CRMStage)
                          }
                          className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800 cursor-pointer"
                        >
                          {CRM_STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5">
                          <a
                            href={`https://wa.me/${lead.whatsapp.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                              `Hi ${lead.name}, following up from Fuji Japanese Academy regarding ${lead.course}!`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold hover:bg-emerald-100"
                          >
                            <span>WhatsApp</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <button
                            onClick={() => setEditingLeadId(isEditing ? null : lead.id)}
                            className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                            title={isEditing ? 'Done editing' : 'Edit lead'}
                          >
                            {isEditing ? <Check className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            onClick={() => handleDeleteLead(lead.id)}
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            title="Move lead to Recycle Bin"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: DATA VAULT & RECOVERY (Retrieve Deleted Items + Full Backup/Restore) */}
      {activeTab === 'recovery' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-stone-900">
                Super Admin Data Vault & Recovery Center
              </h3>
              <p className="text-xs text-stone-500">
                Retrieve soft-deleted Questions, Batches, or CRM Leads, download a full Academy JSON backup, or restore from a snapshot.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleExportFullBackup}
                className="px-4 py-2 rounded-xl bg-indigo-950 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-indigo-900 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Retrieve Full JSON Backup</span>
              </button>
              <label className="px-4 py-2 rounded-xl bg-stone-100 border border-stone-300 text-stone-800 text-xs font-bold flex items-center gap-1.5 hover:bg-stone-200 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Restore from JSON</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportBackup}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {recoveryNotice && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-semibold flex items-center justify-between">
              <span>{recoveryNotice}</span>
              <button onClick={() => setRecoveryNotice(null)} className="text-emerald-700 font-bold cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
            <div className="px-6 py-4 bg-stone-50 border-b border-stone-200 flex justify-between items-center text-xs font-bold text-stone-600 uppercase tracking-wider">
              <span>Recycle Bin — Recoverable Deleted Records ({recycleBin.length})</span>
            </div>

            {recycleBin.length === 0 ? (
              <div className="p-10 text-center text-xs text-stone-500">
                Recycle Bin is empty. Any deleted Question, Batch, or CRM Lead appears here so you can retrieve it anytime.
              </div>
            ) : (
              <div className="divide-y divide-stone-100">
                {recycleBin.map((item) => (
                  <div
                    key={item.uid}
                    className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-900 font-bold uppercase text-[10px]">
                          {item.kind}
                        </span>
                        <span className="font-bold text-stone-900">{item.label}</span>
                      </div>
                      <div className="text-[11px] text-stone-400 font-mono">
                        Deleted at: {new Date(item.deletedAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleRetrieveItem(item)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Retrieve / Restore</span>
                      </button>
                      <button
                        onClick={() => handlePurgeItem(item.uid)}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer"
                      >
                        Purge
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 8: REGISTERED USERS & EMAIL REMINDERS */}
      {activeTab === 'reminders' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-indigo-700" />
                  <span>Registered Users & Email Reminders</span>
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Signed-in learners stored in Cloudflare D1 with study reminder opt-in status and target JLPT exam dates.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => void loadRegisteredUsers()}
                  disabled={loadingUsers}
                  className="px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingUsers ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  onClick={() => void handleSendDueReminders()}
                  disabled={sendingReminders}
                  className="px-4 py-2 rounded-xl bg-indigo-900 hover:bg-indigo-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingReminders ? 'Sending...' : 'Send Due Study Reminders'}</span>
                </button>
              </div>
            </div>

            {remindersSummary && (
              <div
                className={`p-3 rounded-xl border text-xs ${
                  remindersSummary.error
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                }`}
              >
                {remindersSummary.error ? (
                  <span>Error: {remindersSummary.error}</span>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-bold">Reminder Run ({remindersSummary.sentDate}):</span>
                    <span>Eligible: {remindersSummary.totalEligible ?? 0}</span>
                    <span className="text-emerald-700 font-semibold">Sent: {remindersSummary.sentCount ?? 0}</span>
                    <span>Skipped: {remindersSummary.skippedCount ?? 0}</span>
                    <span className="text-red-700">Failed: {remindersSummary.failedCount ?? 0}</span>
                    {!remindersSummary.providerConfigured && (
                      <span className="text-amber-800 font-semibold">
                        (Set RESEND_API_KEY or EMAIL_SEND binding to deliver live emails)
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {usersError && (
              <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs">
                {usersError}
              </div>
            )}

            {loadingUsers ? (
              <div className="py-8 text-center text-xs text-stone-500">
                Loading registered users from Cloudflare D1...
              </div>
            ) : registeredUsers.length === 0 ? (
              <div className="py-8 text-center text-xs text-stone-500 border border-dashed border-stone-200 rounded-xl">
                No signed-in users found in D1 yet. Users appear here after signing in with Google One Tap.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 text-stone-500 uppercase text-[10px] tracking-wider">
                      <th className="py-2.5 px-3">Learner</th>
                      <th className="py-2.5 px-3">Email</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">Target</th>
                      <th className="py-2.5 px-3">Reminders</th>
                      <th className="py-2.5 px-3">Exam Date</th>
                      <th className="py-2.5 px-3">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {registeredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-stone-50">
                        <td className="py-2.5 px-3 font-semibold text-stone-900">{u.name}</td>
                        <td className="py-2.5 px-3 text-stone-700 font-mono">{u.email}</td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 font-semibold uppercase text-[10px]">
                            {u.role}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-bold text-indigo-900">{u.targetLevel}</td>
                        <td className="py-2.5 px-3">
                          {u.reminderOptIn ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[10px]">
                              Opted In ({u.reminderTime})
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-500 font-semibold text-[10px]">
                              Off
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-stone-600">{u.examDate || '—'}</td>
                        <td className="py-2.5 px-3 font-mono text-stone-500">
                          {u.createdAt ? u.createdAt.slice(0, 10) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* EDIT QUESTION MODAL */}
      {editingQuestion && (
        <div className="fixed inset-0 z-50 bg-stone-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditedQuestion}
            className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-xl border border-stone-200 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-base font-bold text-stone-900">
                Edit Question ({editingQuestion.id})
              </h3>
              <button
                type="button"
                onClick={() => setEditingQuestion(null)}
                className="text-stone-400 hover:text-stone-600 p-1 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-stone-700 block mb-1">JLPT Level</label>
                <select
                  value={editingQuestion.level}
                  onChange={(e) =>
                    setEditingQuestion({ ...editingQuestion, level: e.target.value as JLPTLevel })
                  }
                  className="w-full rounded-lg border border-stone-300 p-2"
                >
                  {(['N5', 'N4', 'N3', 'N2', 'N1'] as JLPTLevel[]).map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Mondai Label</label>
                <input
                  value={editingQuestion.mondaiLabel}
                  onChange={(e) =>
                    setEditingQuestion({ ...editingQuestion, mondaiLabel: e.target.value })
                  }
                  className="w-full rounded-lg border border-stone-300 p-2"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="font-bold text-stone-700 block mb-1">Question Prompt</label>
              <textarea
                rows={3}
                required
                value={editingQuestion.prompt}
                onChange={(e) =>
                  setEditingQuestion({ ...editingQuestion, prompt: e.target.value })
                }
                className="w-full rounded-lg border border-stone-300 p-2"
              />
            </div>

            <div className="space-y-2 text-xs">
              <label className="font-bold text-stone-700 block">Options (select radio for correct answer)</label>
              {editingQuestion.options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="correctIndex"
                    checked={editingQuestion.correctIndex === idx}
                    onChange={() => setEditingQuestion({ ...editingQuestion, correctIndex: idx })}
                  />
                  <input
                    value={opt}
                    onChange={(e) => {
                      const nextOpts = [...editingQuestion.options];
                      nextOpts[idx] = e.target.value;
                      setEditingQuestion({ ...editingQuestion, options: nextOpts });
                    }}
                    className="flex-1 rounded-lg border border-stone-300 px-2.5 py-1.5"
                  />
                </div>
              ))}
            </div>

            <div className="text-xs">
              <label className="font-bold text-stone-700 block mb-1">Explanation</label>
              <textarea
                rows={2}
                value={editingQuestion.explanation}
                onChange={(e) =>
                  setEditingQuestion({ ...editingQuestion, explanation: e.target.value })
                }
                className="w-full rounded-lg border border-stone-300 p-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setEditingQuestion(null)}
                className="px-4 py-2 rounded-xl bg-stone-100 text-stone-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-950 text-white text-xs font-bold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INSPECT MODAL */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-stone-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-xl border border-stone-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-xs bg-stone-100 text-stone-800 px-2 py-0.5 rounded">
                  {previewItem.id}
                </span>
                <span className="text-xs font-bold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded">
                  JLPT {previewItem.level}
                </span>
              </div>
              <button
                onClick={() => setPreviewItem(null)}
                className="text-stone-400 hover:text-stone-600 p-1 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-stone-400 font-bold uppercase tracking-wider text-[10px]">Mondai Label</span>
                <div className="font-semibold text-stone-800">{previewItem.mondaiLabel}</div>
              </div>

              <div>
                <span className="text-stone-400 font-bold uppercase tracking-wider text-[10px]">Prompt</span>
                <div className="text-sm font-bold text-stone-900 whitespace-pre-line mt-0.5">
                  {previewItem.prompt}
                </div>
              </div>

              {previewItem.readingPassage && (
                <div>
                  <span className="text-amber-700 font-bold uppercase tracking-wider text-[10px]">Reading Passage</span>
                  <div className="p-3 bg-amber-50/50 rounded-xl border border-amber-200 text-stone-800 text-xs mt-0.5">
                    {previewItem.readingPassage}
                  </div>
                </div>
              )}

              {previewItem.listeningScript && (
                <div>
                  <span className="text-indigo-700 font-bold uppercase tracking-wider text-[10px]">Listening Transcript</span>
                  <div className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-200 text-stone-800 text-xs mt-0.5 whitespace-pre-line">
                    {previewItem.listeningScript}
                  </div>
                </div>
              )}

              <div>
                <span className="text-stone-400 font-bold uppercase tracking-wider text-[10px]">Options & Distractor Key</span>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  {previewItem.options.map((opt, i) => (
                    <div
                      key={i}
                      className={`p-2 rounded-lg border text-xs ${
                        i === previewItem.correctIndex
                          ? 'bg-emerald-50 border-emerald-300 font-bold text-emerald-950'
                          : 'bg-stone-50 border-stone-200 text-stone-700'
                      }`}
                    >
                      ({i + 1}) {opt} {i === previewItem.correctIndex && '✓'}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-stone-400 font-bold uppercase tracking-wider text-[10px]">Pedagogical Explanation</span>
                <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-stone-700 leading-relaxed mt-0.5">
                  {previewItem.explanation}
                </div>
              </div>
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-stone-100">
              <div className="text-[11px] text-stone-500">
                Status: <strong className="uppercase text-stone-800">{previewItem.approvalStatus}</strong>
              </div>
              <div className="flex gap-2">
                {previewItem.approvalStatus !== 'approved' && (
                  <button
                    onClick={() => {
                      handleSetStatus(previewItem.id, 'approved');
                      setPreviewItem(null);
                    }}
                    className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                  >
                    Approve for Live Exams
                  </button>
                )}
                <button
                  onClick={() => setPreviewItem(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
