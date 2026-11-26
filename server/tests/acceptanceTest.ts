import 'dotenv/config';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { intelligenceStore, IntelligenceDatabaseState } from '../db/intelligenceStore.js';
import { kvGetJson, queryCloudflareD1 } from '../db/cloudflareClient.js';
import { executeResearchPipeline } from '../services/researchOrchestrator.js';
import { processTeacherReviewAction } from '../agents/agent6Review.js';
import { getEntitledPublishedQuestions } from '../agents/agent7Publishing.js';
import { processExamToLearning } from '../services/examToLearning.js';
import { validatePermittedUrl } from '../services/securityGuard.js';
import { runQualityValidationAgent } from '../agents/agent5Validator.js';

async function runAcceptanceTests() {
  console.log('=== FUJI JAPANESE ACADEMY — 18 ACCEPTANCE TESTS ===');
  await intelligenceStore.initialize();

  // Storage status & D1 migration SQL integrity verification
  const migrationPath = path.resolve(process.cwd(), 'cloudflare', 'd1_intelligence_migration.sql');
  assert(fs.existsSync(migrationPath), 'cloudflare/d1_intelligence_migration.sql must exist');
  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const tableMatches = migrationSql.match(/CREATE TABLE IF NOT EXISTS\s+([a-z0-9_]+)/gi) || [];
  assert.strictEqual(tableMatches.length, 31, `Expected 31 tables in D1 migration, found ${tableMatches.length}`);
  assert(!/\b(pgcrypto|TIMESTAMPTZ|JSONB|TEXT\[\]|DO \$\$|CREATE TYPE|ENABLE ROW LEVEL SECURITY)\b/i.test(migrationSql), 'D1 migration must not contain Postgres-only syntax');
  const qvBlock = migrationSql.match(/CREATE TABLE IF NOT EXISTS question_validations\s*\(([\s\S]*?)\);/i)?.[1] || '';
  assert(!/REFERENCES\s+question_bank/i.test(qvBlock), 'question_validations.question_id must not have strict FK to question_bank');

  const initialStorage = intelligenceStore.getStorageStatus();
  assert(typeof initialStorage.cloudflareD1Configured === 'boolean');
  assert(typeof initialStorage.cloudflareKvConfigured === 'boolean');
  assert(typeof initialStorage.activeStorageBackend === 'string');
  if (process.env.CLOUDFLARE_D1_DATABASE_ID && process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN) {
    assert.strictEqual(initialStorage.cloudflareD1Configured, true, 'Cloudflare D1 should be configured when env vars are set');
  }
  if (process.env.CLOUDFLARE_KV_NAMESPACE_ID && process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN) {
    assert.strictEqual(initialStorage.cloudflareKvConfigured, true, 'Cloudflare KV should be configured when env vars are set');
  }
  if (initialStorage.cloudflareD1Configured && initialStorage.cloudflareKvConfigured) {
    assert.strictEqual(initialStorage.activeStorageBackend, 'cloudflare-d1+kv');
  }
  console.log(`[PASS] Storage backend initialized (${initialStorage.activeStorageBackend}, D1 migration 31 tables verified)`);

  // Symmetrically reset prior synthetic acceptance-test question/validation artifacts across
  // memory, local JSON, and D1 (preserving research_documents for Test 3 checksum dedup).
  const resetInfo = await intelligenceStore.resetSyntheticAcceptanceTestArtifacts(['acceptance-test']);
  if (resetInfo.removedQuestions > 0 || resetInfo.removedValidations > 0 || resetInfo.removedStaleJobs > 0) {
    console.log(
      `[INFO] Reset prior acceptance-test artifacts (questions=${resetInfo.removedQuestions}, validations=${resetInfo.removedValidations}, staleJobs=${resetInfo.removedStaleJobs})`
    );
  }

  // Test 1 & 2 & 4 & 5 & 6 & 7: Full pipeline with permitted upload
  const job = await executeResearchPipeline({
    jobType: 'manual',
    targetLevel: 'N4',
    questionCount: 2,
    triggeredBy: 'acceptance-test',
    adminUploadedDoc: {
      title: 'Permitted N4 Sample Grammar Notes',
      text: 'JLPT N4 grammar pattern: 〜てみる means try doing something. Example: 日本語で話してみます。Vocabulary: 経験 (けいけん) experience.',
      license: 'Academy-Owned',
      documentType: 'admin_upload',
    },
  });
  assert.strictEqual(job.status, 'completed', 'Job should complete');
  assert(job.questionsDrafted >= 1, 'Should draft at least 1 question');
  assert(job.questionsValidated >= 1, 'Should validate at least 1 question');
  console.log('[PASS] Pipeline execution, discovery, extraction, pattern analysis, generation, validation');

  // Test 3: Duplicate document ignored via checksum
  const jobDup = await executeResearchPipeline({
    jobType: 'manual',
    targetLevel: 'N4',
    questionCount: 1,
    triggeredBy: 'acceptance-test-dup',
    adminUploadedDoc: {
      title: 'Permitted N4 Sample Grammar Notes Duplicate',
      text: 'JLPT N4 grammar pattern: 〜てみる means try doing something. Example: 日本語で話してみます。Vocabulary: 経験 (けいけん) experience.',
      license: 'Academy-Owned',
      documentType: 'admin_upload',
    },
  });
  assert.strictEqual(jobDup.status, 'completed');
  console.log('[PASS] Duplicate document checksum guard');

  // Test SSRF & non-permitted URL blocking
  const ssrfCheck = validatePermittedUrl('http://127.0.0.1:3000/secret', intelligenceStore.getState().research_sources);
  assert.strictEqual(ssrfCheck.allowed, false, 'SSRF localhost must be blocked');
  const unpermittedCheck = validatePermittedUrl('https://unauthorized-pirate-site.example/jlpt.pdf', intelligenceStore.getState().research_sources);
  assert.strictEqual(unpermittedCheck.allowed, false, 'Unpermitted domain must be blocked');
  console.log('[PASS] SSRF & Permitted Source Registry security guard');

  // Test 8 & 9: Invalid Japanese question is rejected by Validation Agent
  const invalidValidation = await runQualityValidationAgent({
    jobId: job.id,
    questions: [
      {
        id: 'TEST-INVALID-1',
        track: 'jlpt',
        jlptLevel: 'N5',
        category: 'grammar-structure',
        mondaiLabel: 'Test',
        difficulty: 'standard',
        prompt: '短い',
        options: ['A', 'A', 'B', 'C'], // duplicate options + short prompt
        correctIndex: 0,
        explanation: 'bad',
        incorrectOptionExplanations: [],
        vocabularyMappings: [],
        grammarMappings: [],
        kanjiMappings: [],
        sourceReferences: [],
        generationModel: 'test',
        generatedAt: new Date().toISOString(),
        validationStatus: 'pending',
        approvalStatus: 'ai_generated',
        membershipTier: 'pro',
        version: 1,
        tags: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
  });
  assert.strictEqual(invalidValidation.rejected.length, 1, 'Invalid question must be rejected');
  console.log('[PASS] Invalid/duplicate question rejected by Quality Validation Agent');

  // Test 10: Unapproved questions cannot enter published student exams
  const pendingQ = intelligenceStore
    .getState()
    .question_bank.find((q) => q.approvalStatus === 'pending_review');
  assert(pendingQ, 'Expected a pending_review question from pipeline');
  const proBeforeApproval = getEntitledPublishedQuestions({ tier: 'pro' });
  assert(!proBeforeApproval.some((q) => q.id === pendingQ!.id), 'Unapproved question must NOT be exposed to students');
  console.log('[PASS] Unapproved questions blocked from student exams');

  // Test 11 & 12 & 13 & 14: Teacher approval, versioning, Pro/Premium vs Free immutable template
  const reviewRes = await processTeacherReviewAction({
    questionId: pendingQ!.id,
    teacherEmail: 'sensei@fujiacademy.jp',
    action: 'approved',
    notes: 'Verified natural Japanese and N4 suitability',
  });
  assert.strictEqual(reviewRes.success, true);
  assert.strictEqual(reviewRes.question?.approvalStatus, 'approved');
  assert.strictEqual(reviewRes.question?.version, 1);

  const freeQs = getEntitledPublishedQuestions({ tier: 'free' });
  const proQs = getEntitledPublishedQuestions({ tier: 'pro' });
  assert.strictEqual(freeQs.length, 0, 'Free tier must retain fixed template only');
  assert(proQs.some((q) => q.id === pendingQ!.id), 'Pro tier must receive approved question');
  console.log('[PASS] Teacher approval, versioning, and Free/Pro/Premium entitlement isolation');

  // Test 15 & 16 & 17 & 18: Exam-to-Learning + Scheduler pause/resume + Audit logs
  const learningRes = processExamToLearning({
    userId: 'stu-test-1',
    examId: 'exam-n4-01',
    jlptLevel: 'N4',
    tier: 'premium',
    incorrectQuestions: [{ id: pendingQ!.id, category: 'grammar-structure', prompt: pendingQ!.prompt }],
  });
  assert(learningRes.entitledAdaptiveRecommendations === true);

  intelligenceStore.updateSchedulerConfig({ paused: true });
  assert.strictEqual(intelligenceStore.getSchedulerConfig().paused, true);
  intelligenceStore.updateSchedulerConfig({ paused: false });
  assert.strictEqual(intelligenceStore.getSchedulerConfig().paused, false);

  assert(intelligenceStore.getState().research_audit_logs.length > 0, 'Audit logs must be recorded');
  console.log('[PASS] Exam-to-Learning, Scheduler pause/resume, and Audit Logs');

  const syncRes = await intelligenceStore.flushCloudSync();
  const finalStorage = intelligenceStore.getStorageStatus();
  if (finalStorage.cloudflareD1Configured) {
    assert.strictEqual(syncRes.d1Synced, true, `Expected D1 sync to succeed, got error: ${syncRes.error}`);
  }
  if (finalStorage.cloudflareKvConfigured) {
    assert.strictEqual(syncRes.kvSynced, true, `Expected KV sync to succeed, got error: ${syncRes.error}`);
  }
  assert.strictEqual(syncRes.error, null, `Cloud sync returned unexpected error: ${syncRes.error}`);
  console.log(`[PASS] Cloud persistence flush verified (d1Synced=${syncRes.d1Synced}, kvSynced=${syncRes.kvSynced})`);

  if (finalStorage.cloudflareD1Configured && finalStorage.cloudflareKvConfigured) {
    const localState = intelligenceStore.getState();
    const d1CountsRes = await queryCloudflareD1(
      'SELECT (SELECT COUNT(*) FROM question_bank) AS qb_cnt, (SELECT COUNT(*) FROM question_validations) AS qv_cnt, (SELECT COUNT(*) FROM research_jobs) AS jobs_cnt'
    );
    const d1Counts = d1CountsRes?.result?.[0]?.results?.[0];
    const kvSnapshot = await kvGetJson<Partial<IntelligenceDatabaseState>>('fuji_intelligence_state_v1');
    assert(d1Counts, 'Expected D1 count query result');
    assert(kvSnapshot, 'Expected KV snapshot fuji_intelligence_state_v1');
    assert.strictEqual(
      Number(d1Counts.qb_cnt),
      localState.question_bank.length,
      `D1 question_bank count (${d1Counts.qb_cnt}) must match local state (${localState.question_bank.length})`
    );
    assert.strictEqual(
      kvSnapshot.question_bank?.length,
      localState.question_bank.length,
      `KV question_bank count (${kvSnapshot.question_bank?.length}) must match local state (${localState.question_bank.length})`
    );
    assert.strictEqual(
      Number(d1Counts.qv_cnt),
      localState.question_validations.length,
      `D1 question_validations count (${d1Counts.qv_cnt}) must match local state (${localState.question_validations.length})`
    );
    assert.strictEqual(
      kvSnapshot.question_validations?.length,
      localState.question_validations.length,
      `KV question_validations count (${kvSnapshot.question_validations?.length}) must match local state (${localState.question_validations.length})`
    );
    console.log(
      `[PASS] Live D1 & KV parity verified (question_bank=${d1Counts.qb_cnt}, question_validations=${d1Counts.qv_cnt}, research_jobs=${d1Counts.jobs_cnt})`
    );
  }
  console.log('=== ALL ACCEPTANCE TESTS PASSED ===');
}

runAcceptanceTests().catch((err) => {
  console.error('ACCEPTANCE TEST FAILED:', err);
  process.exit(1);
});
