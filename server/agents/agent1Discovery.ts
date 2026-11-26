import crypto from 'crypto';
import { intelligenceStore } from '../db/intelligenceStore.js';
import { ResearchDocument, ResearchFinding, ResearchSource, JLPTLevel } from '../types/intelligence.js';
import { computeSha256, sanitizeExternalText, validatePermittedUrl } from '../services/securityGuard.js';

export interface DiscoveryResult {
  sourcesChecked: number;
  newDocuments: ResearchDocument[];
  updatedDocuments: ResearchDocument[];
  skippedDuplicates: number;
  findings: ResearchFinding[];
}

/**
 * AGENT 1: RESEARCH DISCOVERY AGENT
 * Monitors official JLPT, Japan Foundation, and permitted educational sources.
 * Never bypasses paywalls, CAPTCHAs, or access controls.
 */
export async function runDiscoveryAgent(params: {
  jobId: string;
  targetLevel: JLPTLevel;
  adminUploadedDoc?: { title: string; url?: string; text: string; license?: string; documentType?: 'admin_upload' | 'pdf' };
}): Promise<DiscoveryResult> {
  const state = intelligenceStore.getState();
  const now = new Date().toISOString();
  const newDocuments: ResearchDocument[] = [];
  const updatedDocuments: ResearchDocument[] = [];
  const findings: ResearchFinding[] = [];
  let sourcesChecked = 0;
  let skippedDuplicates = 0;

  // 1. Process admin-uploaded permitted resource if supplied
  if (params.adminUploadedDoc && params.adminUploadedDoc.text.trim().length > 0) {
    const cleanText = sanitizeExternalText(params.adminUploadedDoc.text);
    const checksum = computeSha256(cleanText);
    const existing = state.research_documents.find((d) => d.checksumSha256 === checksum);

    if (existing) {
      skippedDuplicates++;
    } else {
      const doc: ResearchDocument = {
        id: crypto.randomUUID(),
        sourceId: 'src-jlpt-official',
        jobId: params.jobId,
        title: params.adminUploadedDoc.title,
        sourceUrl: params.adminUploadedDoc.url || 'academy://admin-upload',
        documentType: params.adminUploadedDoc.documentType || 'admin_upload',
        licenseInfo: params.adminUploadedDoc.license || 'Academy-Owned / Permitted Upload',
        checksumSha256: checksum,
        rawText: cleanText,
        publicationDate: now,
        currentVersion: 1,
        processingStatus: 'ingested',
        contentCategories: [params.targetLevel],
        createdAt: now,
      };
      state.research_documents.unshift(doc);
      newDocuments.push(doc);
    }
  }

  // 2. Check active permitted sources (non-competitor educational/official sources)
  const activeSources: ResearchSource[] = state.research_sources.filter(
    (s) => s.isActive && s.permissionStatus === 'permitted' && s.sourceCategory !== 'competitor_public'
  );

  for (const source of activeSources.slice(0, 5)) {
    sourcesChecked++;
    const check = validatePermittedUrl(source.url, state.research_sources);
    if (!check.allowed) {
      await intelligenceStore.logAudit({
        actor: 'Agent1:Discovery',
        role: 'admin',
        action: 'Source Blocked by Security Guard',
        entityType: 'research_source',
        entityId: source.id,
        details: check.reason || 'URL disallowed',
        status: 'warning',
      });
      continue;
    }

    source.lastCheckedAt = now;
    source.updatedAt = now;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(source.url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'FujiJapaneseAcademy-ResearchBot/1.0 (Educational-Permitted-Only)' },
      });
      clearTimeout(timeout);

      if (!res.ok) {
        continue;
      }

      const rawHtml = await res.text();
      const cleanText = sanitizeExternalText(rawHtml, 12000);
      if (cleanText.length < 80) continue;

      const checksum = computeSha256(cleanText);
      const existingByChecksum = state.research_documents.find(
        (d) => d.sourceId === source.id && d.checksumSha256 === checksum
      );

      if (existingByChecksum) {
        skippedDuplicates++;
        continue;
      }

      const existingByUrl = state.research_documents.find((d) => d.sourceId === source.id && d.sourceUrl === source.url);
      if (existingByUrl) {
        existingByUrl.currentVersion += 1;
        existingByUrl.checksumSha256 = checksum;
        existingByUrl.rawText = cleanText;
        existingByUrl.processingStatus = 'ingested';
        state.research_document_versions.unshift({
          id: crypto.randomUUID(),
          documentId: existingByUrl.id,
          versionNumber: existingByUrl.currentVersion,
          checksumSha256: checksum,
          diffSummary: `Updated content detected on ${source.sourceName}`,
          createdAt: now,
        });
        updatedDocuments.push(existingByUrl);
        source.lastModifiedAt = now;
      } else {
        const doc: ResearchDocument = {
          id: crypto.randomUUID(),
          sourceId: source.id,
          jobId: params.jobId,
          title: `${source.sourceName} (${new Date().toISOString().slice(0, 10)})`,
          sourceUrl: source.url,
          documentType: 'html',
          licenseInfo: source.copyrightLicense,
          checksumSha256: checksum,
          rawText: cleanText,
          publicationDate: res.headers.get('last-modified') || now,
          currentVersion: 1,
          processingStatus: 'ingested',
          contentCategories: [params.targetLevel],
          createdAt: now,
        };
        state.research_documents.unshift(doc);
        newDocuments.push(doc);
        source.lastModifiedAt = now;

        const finding: ResearchFinding = {
          id: crypto.randomUUID(),
          jobId: params.jobId,
          documentId: doc.id,
          jlptLevel: params.targetLevel,
          findingType: source.sourceCategory === 'official_jlpt' ? 'official_update' : 'new_vocabulary',
          title: `Permitted Source Snapshot Ingested: ${source.sourceName}`,
          summary: `Discovered and verified permitted educational resource (${source.copyrightLicense}) for ${params.targetLevel} analysis.`,
          evidenceType: 'observed_fact',
          sourceUrl: source.url,
          createdAt: now,
        };
        state.research_findings.unshift(finding);
        findings.push(finding);
      }
    } catch {
      // Network timeout or offline environment: gracefully continue without failing the whole job
    }
  }

  intelligenceStore.commit();
  return {
    sourcesChecked,
    newDocuments,
    updatedDocuments,
    skippedDuplicates,
    findings,
  };
}
