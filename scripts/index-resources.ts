import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DOWNLOADS_DIR = path.join(ROOT_DIR, 'public', 'downloads');
const OUTPUT_FILE = path.join(ROOT_DIR, 'src', 'data', 'generatedResources.json');

export type ResourceLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
export type ResourceCategory =
  | 'exam-paper'
  | 'answer-key'
  | 'listening-audio'
  | 'listening-pictures'
  | 'grammar'
  | 'vocabulary'
  | 'kanji'
  | 'textbook';
export type ResourceFileType = 'pdf' | 'audio' | 'image' | 'zip';

export interface IndexedResource {
  id: string;
  title: string;
  fileName: string;
  level: ResourceLevel;
  category: ResourceCategory;
  fileType: ResourceFileType;
  url: string;
  relativePath: string;
  sizeBytes: number;
  sizeLabel: string;
  stem: string;
  pairedAudioUrl?: string;
  pairedImageUrl?: string;
  pairedPdfUrl?: string;
}

const AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a', '.ogg']);
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

function detectFileType(ext: string): ResourceFileType | null {
  const lower = ext.toLowerCase();
  if (lower === '.pdf') return 'pdf';
  if (AUDIO_EXTS.has(lower)) return 'audio';
  if (IMAGE_EXTS.has(lower)) return 'image';
  if (lower === '.zip') return 'zip';
  return null;
}

function detectLevel(relativePath: string): ResourceLevel {
  const match = relativePath.match(/\b(N[1-5])\b/i) || relativePath.match(/(?:JLPT[_\s-]?)(N[1-5])/i);
  if (match && match[1]) {
    return match[1].toUpperCase() as ResourceLevel;
  }
  const natMatch = relativePath.match(/\b([1-5])Q\b/i);
  if (natMatch && natMatch[1]) {
    return `N${natMatch[1]}` as ResourceLevel;
  }
  return 'N5';
}

function detectCategory(relativePath: string, fileType: ResourceFileType): ResourceCategory {
  const lower = relativePath.toLowerCase();
  if (lower.includes('answer') || lower.includes('key') || lower.includes('solution') || lower.includes('kaitou')) {
    return 'answer-key';
  }
  if (fileType === 'audio' || lower.includes('listening') || lower.includes('choukai') || lower.includes('audio')) {
    return fileType === 'image' ? 'listening-pictures' : 'listening-audio';
  }
  if (fileType === 'image' || lower.includes('picture') || lower.includes('illustration') || lower.includes('mondai')) {
    return 'listening-pictures';
  }
  if (lower.includes('grammar') || lower.includes('bunpou')) return 'grammar';
  if (lower.includes('vocab') || lower.includes('goi') || lower.includes('word')) return 'vocabulary';
  if (lower.includes('kanji')) return 'kanji';
  if (lower.includes('textbook') || lower.includes('irodori') || lower.includes('workbook')) return 'textbook';
  return 'exam-paper';
}

function cleanTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  return withoutExt
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function walkDir(dir: string, collector: string[] = []): string[] {
  if (!fs.existsSync(dir)) return collector;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(fullPath, collector);
    } else if (entry.isFile()) {
      collector.push(fullPath);
    }
  }
  return collector;
}

function buildManifest() {
  const allFiles = walkDir(DOWNLOADS_DIR);
  const resources: IndexedResource[] = [];

  for (const fullPath of allFiles) {
    const ext = path.extname(fullPath);
    const fileType = detectFileType(ext);
    if (!fileType) continue;

    const relFromDownloads = path.relative(DOWNLOADS_DIR, fullPath).replace(/\\/g, '/');
    const fileName = path.basename(fullPath);
    const stem = fileName.replace(/\.[^/.]+$/, '').toLowerCase();
    const stat = fs.statSync(fullPath);
    const encodedSegments = relFromDownloads.split('/').map(encodeURIComponent).join('/');
    const idHash = crypto.createHash('sha256').update(relFromDownloads).digest('hex').slice(0, 16);

    resources.push({
      id: `res_${idHash}`,
      title: cleanTitle(fileName),
      fileName,
      level: detectLevel(relFromDownloads),
      category: detectCategory(relFromDownloads, fileType),
      fileType,
      url: `/downloads/${encodedSegments}`,
      relativePath: relFromDownloads,
      sizeBytes: stat.size,
      sizeLabel: formatSize(stat.size),
      stem,
    });
  }

  // Pair files sharing the same directory + stem (or same level + stem)
  for (const item of resources) {
    const itemDir = path.posix.dirname(item.relativePath);
    const siblings = resources.filter(
      (other) =>
        other.id !== item.id &&
        other.stem === item.stem &&
        (path.posix.dirname(other.relativePath) === itemDir || other.level === item.level)
    );
    const audioMatch = siblings.find((s) => s.fileType === 'audio');
    const imageMatch = siblings.find((s) => s.fileType === 'image');
    const pdfMatch = siblings.find((s) => s.fileType === 'pdf');
    if (audioMatch && item.fileType !== 'audio') item.pairedAudioUrl = audioMatch.url;
    if (imageMatch && item.fileType !== 'image') item.pairedImageUrl = imageMatch.url;
    if (pdfMatch && item.fileType !== 'pdf') item.pairedPdfUrl = pdfMatch.url;
  }

  resources.sort((a, b) => a.level.localeCompare(b.level) || a.title.localeCompare(b.title));

  const manifest = {
    generatedAt: new Date().toISOString(),
    totalFiles: resources.length,
    resources,
  };

  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`Indexed ${resources.length} downloadable resource(s) -> ${path.relative(ROOT_DIR, OUTPUT_FILE)}`);
}

buildManifest();
