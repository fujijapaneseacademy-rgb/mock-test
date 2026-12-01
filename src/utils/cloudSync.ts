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
}

export interface AuthMeResponse {
  authenticated: boolean;
  user?: {
    userId: string;
    email: string;
    name: string;
    role: 'student' | 'teacher' | 'admin';
    avatarUrl?: string;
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
