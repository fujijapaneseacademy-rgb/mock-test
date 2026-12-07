import fs from 'fs';
import path from 'path';

/**
 * Downloads authentic KanjiVG stroke-order SVGs (CC BY-SA 3.0) for Hiragana & Katakana
 * into public/kanjivg/ so KanaWritingStudio works 100% offline.
 */
const OUT_DIR = path.resolve(process.cwd(), 'public', 'kanjivg');
fs.mkdirSync(OUT_DIR, { recursive: true });

const CHARS =
  'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん' +
  'がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽゃゅょ' +
  'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン' +
  'ガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポャュョ';

async function main() {
  let ok = 0;
  let skipped = 0;
  for (const ch of CHARS) {
    const hex = ch.codePointAt(0)!.toString(16).padStart(5, '0');
    const outFile = path.join(OUT_DIR, `${hex}.svg`);
    if (fs.existsSync(outFile)) {
      skipped++;
      continue;
    }
    const url = `https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/${hex}.svg`;
    try {
      const res = await fetch(url);
      if (res.ok) {
        const svg = await res.text();
        fs.writeFileSync(outFile, svg, 'utf-8');
        ok++;
      } else {
        console.warn(`Skipped ${ch} (${hex}): HTTP ${res.status}`);
      }
    } catch (err) {
      console.warn(`Failed ${ch} (${hex}):`, err);
    }
  }
  console.log(`KanjiVG sync complete -> downloaded: ${ok}, already cached: ${skipped}, dir: public/kanjivg/`);
}

main();
