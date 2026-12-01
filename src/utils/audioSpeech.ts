/**
 * Verbal learning and native multi-speaker audio speech utility for Fuji Japanese Academy.
 * Prioritizes Google Cloud Chirp 3 HD MP3s via /api/tts with in-memory Blob URL caching,
 * seamlessly falling back to browser Web Speech API when offline or unconfigured.
 * Includes shared AudioContext management for Pitch Accent contours and JLPT exam chimes.
 */

export type SpeakerRole = 'narrator' | 'female' | 'male' | 'male2';
export type JLPTSpeaker = SpeakerRole;

export interface DialogueLine {
  speaker: SpeakerRole;
  text: string;
}

export const JLPT_LEVEL_SPEED: Record<string, number> = {
  N5: 0.85,
  '5Q': 0.85,
  N4: 0.92,
  '4Q': 0.92,
  N3: 1.0,
  '3Q': 1.0,
  N2: 1.02,
  '2Q': 1.02,
  N1: 1.05,
  '1Q': 1.05,
};

let synth: SpeechSynthesis | null = null;
let japaneseVoice: SpeechSynthesisVoice | null = null;

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  synth = window.speechSynthesis;

  const loadVoices = () => {
    if (!synth) return;
    const voices = synth.getVoices();
    japaneseVoice =
      voices.find(
        (v) =>
          v.lang === 'ja-JP' &&
          (v.name.includes('Google') ||
            v.name.includes('Natural') ||
            v.name.includes('Kyoko') ||
            v.name.includes('Otoya'))
      ) ||
      voices.find((v) => v.lang.startsWith('ja')) ||
      null;
  };

  loadVoices();
  if (synth.onvoiceschanged !== undefined) {
    synth.onvoiceschanged = loadVoices;
  }
}

// In-memory Blob URL cache for /api/tts MP3s
const ttsBlobCache = new Map<string, string>();
let ttsUnavailable = false;
let activeAudioElement: HTMLAudioElement | null = null;
let activePlaybackToken = 0;

// Pre-probe /api/health so user-gesture speechSynthesis runs synchronously when server TTS is disabled
if (typeof window !== 'undefined') {
  fetch('/api/health')
    .then((r) => (r.ok ? r.json() : null))
    .then((data: { ttsConfigured?: boolean } | null) => {
      if (data && data.ttsConfigured === false) {
        ttsUnavailable = true;
      }
    })
    .catch(() => {});
}

// Shared singleton AudioContext to prevent resource leaks & handle Safari webkitAudioContext
let sharedAudioCtx: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function getCacheKey(text: string, speed: number, speaker: SpeakerRole): string {
  return `${speaker}|${speed.toFixed(2)}|${text.trim()}`;
}

async function fetchTTSBlobUrl(
  text: string,
  speed: number,
  speaker: SpeakerRole
): Promise<string | null> {
  if (typeof window === 'undefined' || ttsUnavailable) return null;
  const cleanText = text.trim();
  if (!cleanText) return null;

  const key = getCacheKey(cleanText, speed, speaker);
  const existing = ttsBlobCache.get(key);
  if (existing) return existing;

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleanText, speed, speaker }),
    });

    if (res.status === 503 || !res.ok) {
      ttsUnavailable = true;
      return null;
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('audio/')) {
      ttsUnavailable = true;
      return null;
    }

    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    ttsBlobCache.set(key, objectUrl);
    return objectUrl;
  } catch {
    return null;
  }
}

function playWithSpeechSynthesis(text: string, speed: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve(false);
      return;
    }

    const speech = window.speechSynthesis;
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(safetyTimer);
      resolve(ok);
    };

    const safetyTimer = setTimeout(() => finish(false), 6000);

    const startSpeak = () => {
      try {
        const voices = speech.getVoices();
        const jaVoice =
          japaneseVoice ||
          voices.find(
            (v) =>
              v.lang === 'ja-JP' &&
              (v.name.includes('Google') ||
                v.name.includes('Natural') ||
                v.name.includes('Kyoko') ||
                v.name.includes('Otoya'))
          ) ||
          voices.find((v) => v.lang.startsWith('ja')) ||
          null;

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'ja-JP';
        utterance.rate = speed;
        utterance.pitch = 1.0;
        if (jaVoice) {
          utterance.voice = jaVoice;
        }
        utterance.onend = () => finish(true);
        utterance.onerror = () => finish(false);
        speech.speak(utterance);
      } catch {
        finish(false);
      }
    };

    if (speech.speaking || speech.pending) {
      speech.cancel();
      setTimeout(startSpeak, 50);
    } else {
      startSpeak();
    }
  });
}

function playBlobUrl(url: string, token: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (token !== activePlaybackToken) {
      resolve(false);
      return;
    }

    const audio = new Audio(url);
    activeAudioElement = audio;

    audio.onended = () => {
      if (activeAudioElement === audio) {
        activeAudioElement = null;
      }
      resolve(true);
    };

    audio.onerror = () => {
      if (activeAudioElement === audio) {
        activeAudioElement = null;
      }
      resolve(false);
    };

    audio.play().catch(() => {
      if (activeAudioElement === audio) {
        activeAudioElement = null;
      }
      resolve(false);
    });
  });
}

/**
 * Pronounce Japanese text cleanly at adjustable speed with optional speaker role.
 * Tries /api/tts (Chirp 3 HD) first, falling back to browser SpeechSynthesis.
 */
export async function playJapaneseAudio(
  text: string,
  speed: number = 0.9,
  speaker: SpeakerRole = 'narrator'
): Promise<boolean> {
  stopJapaneseAudio();
  const token = ++activePlaybackToken;

  const cleanText = text.trim();
  if (!cleanText) return false;

  // If server TTS is known unavailable, invoke Web Speech synchronously to preserve user-gesture activation
  if (ttsUnavailable) {
    return playWithSpeechSynthesis(cleanText, speed);
  }

  const blobUrl = await fetchTTSBlobUrl(cleanText, speed, speaker);
  if (token !== activePlaybackToken) return false;

  if (blobUrl) {
    const ok = await playBlobUrl(blobUrl, token);
    if (ok) return true;
  }

  if (token !== activePlaybackToken) return false;
  return playWithSpeechSynthesis(cleanText, speed);
}

/**
 * Stop any ongoing Japanese audio or speech synthesis playback
 */
export function stopJapaneseAudio(): void {
  activePlaybackToken++;
  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // Ignore cleanup errors
    }
    activeAudioElement = null;
  }
  if (synth && typeof window !== 'undefined') {
    synth.cancel();
  }
}

/**
 * Soft 2-tone Web Audio exam chime before JLPT listening questions
 */
export function playJLPTChime(): Promise<void> {
  return new Promise((resolve) => {
    const audioCtx = getSharedAudioContext();
    if (!audioCtx) {
      resolve();
      return;
    }

    try {
      const now = audioCtx.currentTime;

      const osc1 = audioCtx.createOscillator();
      const gain1 = audioCtx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(523.25, now); // C5
      gain1.gain.setValueAtTime(0.08, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc1.connect(gain1);
      gain1.connect(audioCtx.destination);
      osc1.start(now);
      osc1.stop(now + 0.25);

      const osc2 = audioCtx.createOscillator();
      const gain2 = audioCtx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(659.25, now + 0.18); // E5
      gain2.gain.setValueAtTime(0.08, now + 0.18);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      osc2.connect(gain2);
      gain2.connect(audioCtx.destination);
      osc2.start(now + 0.18);
      osc2.stop(now + 0.52);

      setTimeout(resolve, 540);
    } catch {
      resolve();
    }
  });
}

/**
 * Parse Japanese dialogue scripts prefixed with 女：, 男：, 質問：, ナレーター：
 * into multi-speaker DialogueLine items.
 */
export function parseJLPTDialogueScript(script: string): DialogueLine[] {
  if (!script || !script.trim()) return [];

  const rawLines = script
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const parsed: DialogueLine[] = [];
  let maleSeen = false;

  for (const line of rawLines) {
    if (/^(女|女性|A)\s*[:：]/.test(line)) {
      parsed.push({
        speaker: 'female',
        text: line.replace(/^(女|女性|A)\s*[:：]\s*/, '').trim(),
      });
    } else if (/^(男|男性|B)\s*[:：]/.test(line)) {
      const speaker: SpeakerRole = maleSeen ? 'male2' : 'male';
      maleSeen = true;
      parsed.push({
        speaker,
        text: line.replace(/^(男|男性|B)\s*[:：]\s*/, '').trim(),
      });
    } else if (/^(質問|問い|ナレーター|Q)\s*[:：]/.test(line)) {
      parsed.push({
        speaker: 'narrator',
        text: line.replace(/^(質問|問い|ナレーター|Q)\s*[:：]\s*/, '').trim(),
      });
    } else {
      parsed.push({
        speaker: 'narrator',
        text: line,
      });
    }
  }

  return parsed.filter((item) => item.text.length > 0);
}

/**
 * Play multi-speaker JLPT dialogue lines sequentially with next-line prefetching
 * and a soft 2-tone exam chime before the dialogue starts.
 */
export async function playJLPTDialogue(
  lines: DialogueLine[],
  levelOrSpeed: string | number = 1.0
): Promise<boolean> {
  if (!lines.length) return false;

  stopJapaneseAudio();
  const token = ++activePlaybackToken;

  const speed =
    typeof levelOrSpeed === 'number'
      ? levelOrSpeed
      : JLPT_LEVEL_SPEED[levelOrSpeed] || 1.0;

  await playJLPTChime();
  if (token !== activePlaybackToken) return false;

  for (let i = 0; i < lines.length; i++) {
    if (token !== activePlaybackToken) return false;

    const current = lines[i];
    const next = lines[i + 1];

    // Prefetch next line in parallel while current line is fetched/played
    const currentPromise = fetchTTSBlobUrl(current.text, speed, current.speaker);
    if (next) {
      void fetchTTSBlobUrl(next.text, speed, next.speaker);
    }

    const blobUrl = await currentPromise;
    if (token !== activePlaybackToken) return false;

    if (blobUrl) {
      const ok = await playBlobUrl(blobUrl, token);
      if (!ok && token === activePlaybackToken) {
        await playWithSpeechSynthesis(current.text, speed);
      }
    } else {
      await playWithSpeechSynthesis(current.text, speed);
    }
  }

  return token === activePlaybackToken;
}

/**
 * Play Japanese Pitch Accent contour frequencies using a shared Web Audio API AudioContext.
 * Heiban [0]: Low -> High (flat)
 * Atamadaka [1]: High -> Low
 * Nakadaka [2]: Low -> High -> Low
 * Odaka [3]: Low -> High (drop on particle)
 */
export function playPitchContour(pitchType: string) {
  const audioCtx = getSharedAudioContext();
  if (!audioCtx) return;

  try {
    const now = audioCtx.currentTime;
    const baseFreq = 260; // C4
    const highFreq = 340; // F4

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

    if (pitchType.includes('[1]') || pitchType.toLowerCase().includes('atamadaka')) {
      osc.frequency.setValueAtTime(highFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.3);
    } else if (pitchType.includes('[2]') || pitchType.toLowerCase().includes('nakadaka')) {
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.linearRampToValueAtTime(highFreq, now + 0.2);
      osc.frequency.linearRampToValueAtTime(baseFreq, now + 0.5);
    } else {
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.linearRampToValueAtTime(highFreq, now + 0.25);
    }

    osc.start(now);
    osc.stop(now + 0.6);
  } catch (err) {
    console.debug('Web Audio pitch playback skipped:', err);
  }
}
