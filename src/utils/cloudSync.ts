import {
  StudentProfile,
  SRSCard,
  ExamResult,
  MistakeNotebookEntry,
  StudyPlanItem,
  MockExam,
} from '../types';

export interface GoogleUser {
  sub: string;
  email: string;
  name: string;
  picture?: string;
  role?: 'student' | 'teacher' | 'admin';
  targetLevel?: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
  examDate?: string | null;
  reminderOptIn?: boolean;
  reminderTime?: string;
}

export interface AuthMeResponse {
  authenticated: boolean;
  user?: {
    userId: string;
    email: string;
    name: string;
    role: 'student' | 'teacher' | 'admin';
    avatarUrl?: string;
    targetLevel?: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
    examDate?: string | null;
    reminderOptIn?: boolean;
    reminderTime?: string;
    isSubscribed?: boolean;
    subscriptionPlan?: 'monthly' | 'annual' | 'lifetime';
    subscriptionExpiryDate?: string;
  };
}

export interface CloudSyncPayload {
  profile: StudentProfile;
  cards: SRSCard[];
  results: ExamResult[];
  mistakes: MistakeNotebookEntry[];
  studyPlan: StudyPlanItem[];
  customExams: MockExam[];
  updatedAt: string;
}

export interface CloudStatusResponse {
  googleConfigured: boolean;
  cloudflareConfigured: boolean;
}

export async function verifyGoogleCredential(credential: string): Promise<{
  success: boolean;
  user?: GoogleUser;
  error?: string;
}> {
  const res = await fetch('/api/auth/google', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential }),
  });
  return res.json();
}

export async function getAuthMe(): Promise<AuthMeResponse> {
  try {
    const res = await fetch('/api/auth/me', {
      method: 'GET',
      credentials: 'same-origin',
    });
    if (!res.ok) return { authenticated: false };
    return res.json();
  } catch {
    return { authenticated: false };
  }
}

export async function logoutSession(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    });
  } catch {
    // ignore network errors on logout
  }
}

export async function getCloudStatus(): Promise<CloudStatusResponse> {
  try {
    const res = await fetch('/api/cloud/status', { credentials: 'same-origin' });
    if (!res.ok) return { googleConfigured: false, cloudflareConfigured: false };
    return res.json();
  } catch {
    return { googleConfigured: false, cloudflareConfigured: false };
  }
}

export async function loadFromCloudflare(userId: string): Promise<{
  found: boolean;
  configured: boolean;
  data?: CloudSyncPayload;
}> {
  try {
    const res = await fetch(`/api/cloud/load?userId=${encodeURIComponent(userId)}`, {
      credentials: 'same-origin',
    });
    if (!res.ok) return { found: false, configured: false };
    return res.json();
  } catch {
    return { found: false, configured: false };
  }
}

export async function saveToCloudflare(
  userId: string,
  payload: CloudSyncPayload
): Promise<{ synced: boolean; configured: boolean; error?: string }> {
  try {
    const res = await fetch('/api/cloud/sync', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, payload }),
    });
    return res.json();
  } catch (err: any) {
    return { synced: false, configured: false, error: err?.message || 'Network error' };
  }
}

export interface UserPreferencesPayload {
  targetLevel?: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
  examDate?: string | null;
  reminderOptIn?: boolean;
  reminderTime?: string;
}

export async function saveUserPreferences(prefs: UserPreferencesPayload): Promise<{
  success: boolean;
  preferences?: {
    targetLevel: string;
    examDate: string | null;
    reminderOptIn: boolean;
    reminderTime: string;
  };
  error?: string;
}> {
  try {
    const res = await fetch('/api/user/preferences', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(prefs),
    });
    return res.json();
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error' };
  }
}

export interface AdminUserRecord {
  id: string;
  email: string;
  name: string;
  role: 'student' | 'teacher' | 'admin';
  targetLevel: string;
  reminderOptIn: boolean;
  reminderTime: string;
  examDate: string | null;
  unsubscribedAt: string | null;
  createdAt: string;
}

export async function fetchAdminUsers(): Promise<{
  configured: boolean;
  users: AdminUserRecord[];
  error?: string;
}> {
  try {
    const res = await fetch('/api/admin/users', {
      method: 'GET',
      credentials: 'same-origin',
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      return { configured: false, users: [], error: errData.error || `HTTP ${res.status}` };
    }
    return res.json();
  } catch (err: any) {
    return { configured: false, users: [], error: err?.message || 'Network error' };
  }
}

export interface SendRemindersSummary {
  success?: boolean;
  sentDate?: string;
  providerConfigured?: boolean;
  totalEligible?: number;
  sentCount?: number;
  skippedCount?: number;
  failedCount?: number;
  error?: string;
}

export async function triggerAdminSendReminders(): Promise<SendRemindersSummary> {
  try {
    const res = await fetch('/api/admin/send-reminders', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
    });
    return res.json();
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error' };
  }
}
