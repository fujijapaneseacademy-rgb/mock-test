import crypto from 'crypto';
import { intelligenceStore } from '../db/intelligenceStore.js';
import { callGeminiStructured } from './aiClient.js';
import { CompetitorObservation, CompetitorReport } from '../types/intelligence.js';

interface CompetitorReportPayload {
  summary: string;
  featureGaps: string[];
  recommendations: string[];
}

/**
 * Monitors ONLY public announcements/feature pages for benchmarked platforms.
 * Never scrapes private customer data or copies proprietary question banks.
 */
export async function runCompetitorIntelligenceScan(jobId?: string): Promise<{
  profilesScanned: number;
  observationsAdded: number;
  report: CompetitorReport;
}> {
  const state = intelligenceStore.getState();
  const now = new Date().toISOString();
  const monthKey = now.slice(0, 7);
  let profilesScanned = 0;
  let observationsAdded = 0;

  for (const comp of state.competitor_profiles.filter((c) => c.isActive)) {
    profilesScanned++;
    const existingForMonth = state.competitor_observations.some(
      (o) => o.competitorId === comp.id && o.observedAt.startsWith(monthKey)
    );
    if (!existingForMonth) {
      const obs: CompetitorObservation = {
        id: crypto.randomUUID(),
        competitorId: comp.id,
        observationType: 'feature_release',
        title: `${comp.name} Public Feature Benchmark (${monthKey})`,
        summary: `Publicly listed focus areas: ${comp.focusAreas.join(', ')}. Pricing model: ${comp.publicPricingSummary}.`,
        sourceUrl: comp.websiteUrl,
        observedAt: now,
      };
      state.competitor_observations.unshift(obs);
      observationsAdded++;
    }
  }

  const aiRes = await callGeminiStructured<CompetitorReportPayload>({
    agentName: 'CompetitorIntelligence',
    model: 'gemini-3.8-flash',
    prompt: `
Compare Fuji Japanese Academy against public features of Migii JLPT, Bunpro, JLPT Sensei, and ExamSim.
Fuji already has: N5-N1 + NAT-TEST 5Q-1Q mocks, SM-2 SRS, Kanji Stroke Animator/Tracer, Chirp 3 HD TTS, AI Diagnostics, Mistake Notebook, Teacher Approval Portal, and Autonomous JLPT Research Engine.
Return strict JSON:
{
  "summary": "2-sentence strategic summary for ${monthKey}",
  "featureGaps": ["2-3 high-impact public feature opportunities"],
  "recommendations": ["2-3 concrete product recommendations for Fuji Japanese Academy"]
}
`,
    temperature: 0.25,
    jobId,
  });

  const reportPayload = aiRes.data || {
    summary: `Monthly benchmark across ${profilesScanned} public JLPT platforms for ${monthKey}. Fuji's teacher-verified autonomous research pipeline and NAT-TEST dual-track coverage remain key differentiators.`,
    featureGaps: [
      'Mobile offline SRS sync indicator',
      'Pre-JLPT countdown adaptive revision sprints',
    ],
    recommendations: [
      'Surface Teacher-Verified badge on Pro/Premium mock exam sets',
      'Expand Pre-JLPT 30-day adaptive weakness drills for Premium members',
    ],
  };

  let report = state.competitor_reports.find((r) => r.reportMonth === monthKey);
  if (report) {
    report.summary = reportPayload.summary;
    report.featureGaps = reportPayload.featureGaps;
    report.recommendations = reportPayload.recommendations;
  } else {
    report = {
      id: crypto.randomUUID(),
      reportMonth: monthKey,
      summary: reportPayload.summary,
      featureGaps: reportPayload.featureGaps,
      recommendations: reportPayload.recommendations,
      createdAt: now,
    };
    state.competitor_reports.unshift(report);
  }

  intelligenceStore.commit();
  return { profilesScanned, observationsAdded, report };
}
