/**
 * Zero-dependency PDF 1.4 Presentation Generator
 * Reads docs/PITCH_DECK.md and produces a clean 4-slide landscape PDF at docs/PITCH_DECK.pdf
 * using standard Type1 Helvetica & Helvetica-Bold fonts so ALL text is 100% selectable and searchable.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outPath = path.resolve(__dirname, '../docs/PITCH_DECK.pdf');

// Sanitize text to WinAnsi/ASCII-safe PDF literal string (escapes \, (, ))
function pdfEscape(str) {
  return str
    .replace(/₹/g, 'Rs.')
    .replace(/—|–/g, '-')
    .replace(/•/g, '*')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/->/g, '->')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLine(text, maxChars = 92) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if ((current + ' ' + w).length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

const SLIDES = [
  {
    slideNum: 'SLIDE 1 OF 4',
    title: 'Problem & Solution: Collective Purchasing for Kirana Stores',
    subtitle: 'VyaparSetu - Voice-First Group Buying Prototype for Nagpur Shopkeepers',
    sections: [
      {
        heading: 'Who Has the Problem (Small Neighborhood Kirana Owners, Aged 25-60)',
        bullets: [
          'Small kirana stores buy staples in 10-30 kg lots due to tight working capital and small backrooms.',
          'Orders below 100-200 kg miss wholesale slabs, losing 8%-14% margin plus Rs.2-Rs.4/kg in solo tempo freight.',
          'Text-heavy B2B apps fail in loud markets on budget Android phones for low-digital-literacy shopkeepers.'
        ]
      },
      {
        heading: 'How VyaparSetu Solves It',
        bullets: [
          'Speak naturally in Hindi, Marathi, or Hinglish: "Mujhe 20 kilo chawal chahiye, Friday tak."',
          'Pools matching staple demand within 3 km and overlapping delivery windows (e.g. 20 + 30 + 50 = 100 kg rice).',
          'Compares 3+ local mandi suppliers with proportional transport split, speaks exact savings (Rs.4/kg, Rs.80 total), and requires an explicit spoken "Haan" before booking.'
        ]
      }
    ]
  },
  {
    slideNum: 'SLIDE 2 OF 4',
    title: 'Who It Is For & Market Size (12M Stores -> 500-Shop Nagpur Pilot)',
    subtitle: 'High-Density 3 km Urban Kirana Clusters Unlock Daily Bulk Slabs',
    sections: [
      {
        heading: 'Target Users',
        bullets: [
          'Primary: Independent neighborhood kirana and provision store owners restocking rice, sugar, atta, dal, oil, salt, soap, and tea 2-3 times weekly.',
          'Secondary: Nagpur wholesale mandi suppliers (Itwari, Kalamna APMC, Maskasath, Gandhibagh) gaining consolidated 100-200 kg single-route drops.'
        ]
      },
      {
        heading: 'Addressable Market & Nagpur Beachhead Numbers',
        bullets: [
          'National TAM: ~12 million kirana stores across India (~$600B+ grocery retail backbone).',
          'Tier-2/3 Cluster SAM: ~3.2 million urban/semi-urban kirana stores operating in dense 3 km neighborhoods.',
          'Nagpur Pilot Target: 500 kirana stores across 5 dense clusters - Sitabuldi, Dharampeth, Itwari, Sadar, and Manish Nagar (~100 stores/cluster, ensuring fast daily 100 kg slab completion).'
        ]
      }
    ]
  },
  {
    slideNum: 'SLIDE 3 OF 4',
    title: 'Dependencies, Failure Modes & Zero-Cost Fallbacks',
    subtitle: 'Engineered to Keep Working Offline, Without API Keys, and in Noisy Markets',
    sections: [
      {
        heading: '1. Web Speech API (Browser ASR & TTS)',
        bullets: [
          'If unsupported (non-Chrome): Shows "Voice works best in Chrome" and enables full typed Hinglish input.',
          'If noisy market / unclear speech: Says "Awaaz saaf nahi aayi, dobara boliye" + product icons on 1st miss; auto-switches to zero-speech Big-Button Tap Screen on 2nd consecutive miss.'
        ]
      },
      {
        heading: '2. Optional Gemini API vs. Built-In Offline Rule Parser',
        bullets: [
          'If GEMINI_API_KEY is unset, rate-limited, offline, or too costly: Automatically runs the deterministic local parser (Hindi/Marathi synonyms, Levenshtein typo tolerance, spoken numbers, dates) at Rs.0 API cost.'
        ]
      },
      {
        heading: '3. Single-Container Node 20 Hosting',
        bullets: [
          'Lightweight Express + static Vite bundle runs on a $5-$10/mo VPS with tiny <3 KB JSON requests for budget 4G phones.'
        ]
      }
    ]
  },
  {
    slideNum: 'SLIDE 4 OF 4',
    title: 'Launch Plan: Nagpur Mandi Clusters to Regional Scale',
    subtitle: 'Supplier-Funded Unit Economics Keep VyaparSetu 100% Free for Shopkeepers',
    sections: [
      {
        heading: 'Step 1 (Weeks 1-4): Core Cluster & Trusted Mandi Suppliers',
        bullets: [
          'Seed first 100 stores in Sitabuldi + Dharampeth (<2.5 km apart) around 4 high-velocity staples (rice, sugar, atta, oil).',
          'Partner with 6 established wholesalers in Itwari Mandi and Kalamna APMC using their existing daily tempo routes.'
        ]
      },
      {
        heading: 'Step 2 (Months 2-3): WhatsApp Referrals & Shop-to-Shop Onboarding (500 Stores)',
        bullets: [
          'When a group hits 70/100 kg, shopkeepers share a 1-tap WhatsApp group invite with neighboring stores on the same street to unlock the 100 kg slab faster.',
          'Tempo drivers onboard adjacent shops in Sadar, Itwari, and Manish Nagar using live Rs.80-Rs.250 savings receipts.'
        ]
      },
      {
        heading: 'Step 3 (Months 4-9): Monetization & Vidarbha / Maharashtra Expansion',
        bullets: [
          'Collect 1.5%-2% fulfillment commission from wholesalers on aggregated orders; expand to Amravati, Akola, and Nashik.'
        ]
      }
    ]
  }
];

function renderSlideStream(slide) {
  // Page size: 792 x 495 pt (16:10 widescreen presentation landscape)
  const ops = [];

  // Cream background
  ops.push('0.996 0.980 0.949 rg 0 0 792 495 re f');
  // Top saffron header bar
  ops.push('0.851 0.373 0.008 rg 0 412 792 83 re f');
  // Bottom green accent bar
  ops.push('0.082 0.502 0.239 rg 0 0 792 24 re f');

  // Header slide badge + title + subtitle (white text)
  ops.push('BT /F2 10 Tf 1 0.92 0.80 rg 36 474 Td (' + pdfEscape(`VYAPARSETU PITCH DECK  |  ${slide.slideNum}`) + ') Tj ET');
  ops.push('BT /F2 19 Tf 1 1 1 rg 36 447 Td (' + pdfEscape(slide.title) + ') Tj ET');
  ops.push('BT /F1 11.5 Tf 1 0.95 0.88 rg 36 426 Td (' + pdfEscape(slide.subtitle) + ') Tj ET');

  let y = 384;
  for (const sec of slide.sections) {
    // Section heading in dark green
    ops.push(`BT /F2 13 Tf 0.078 0.325 0.176 rg 36 ${y} Td (${pdfEscape(sec.heading)}) Tj ET`);
    y -= 20;

    for (const b of sec.bullets) {
      const wrapped = wrapLine(b, 96);
      wrapped.forEach((line, idx) => {
        const prefix = idx === 0 ? '*  ' : '    ';
        ops.push(`BT /F1 11 Tf 0.11 0.10 0.09 rg 46 ${y} Td (${pdfEscape(prefix + line)}) Tj ET`);
        y -= 15.5;
      });
      y -= 4;
    }
    y -= 8;
  }

  // Footer text
  ops.push('BT /F2 9.5 Tf 1 1 1 rg 36 8 Td (VyaparSetu - Voice-First Collective Kirana Purchasing  |  Nagpur Pilot Prototype) Tj ET');

  return ops.join('\n');
}

function buildPdfBuffer(slides) {
  const objects = [];
  // Obj 1: Catalog, Obj 2: Pages, Obj 3: Font Regular, Obj 4: Font Bold
  const pageObjIds = [];
  let nextId = 5;

  const pageEntries = slides.map((s) => {
    const contentId = nextId++;
    const pageId = nextId++;
    pageObjIds.push(pageId);
    return { slide: s, contentId, pageId };
  });

  objects[1] = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  objects[2] = `2 0 obj\n<< /Type /Pages /Count ${pageObjIds.length} /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] >>\nendobj\n`;
  objects[3] = `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`;
  objects[4] = `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`;

  for (const entry of pageEntries) {
    const stream = renderSlideStream(entry.slide);
    const len = Buffer.byteLength(stream, 'utf8');
    objects[entry.contentId] = `${entry.contentId} 0 obj\n<< /Length ${len} >>\nstream\n${stream}\nendstream\nendobj\n`;
    objects[entry.pageId] = `${entry.pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 495] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${entry.contentId} 0 R >>\nendobj\n`;
  }

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 1; i < objects.length; i++) {
    offsets[i] = Buffer.byteLength(pdf, 'utf8');
    pdf += objects[i];
  }

  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, buildPdfBuffer(SLIDES));
console.log(`Generated selectable-text pitch deck PDF: ${outPath}`);
