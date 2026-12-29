// Render synthetic fixtures once. Update the allowlisted mock fingerprints if regenerated.
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const output = resolve(import.meta.dirname, '../../web/public/demo-files');
await mkdir(output, { recursive: true });
for (const [name, title, field, value] of [
  ['prescription', 'Prescription', 'Medicine', 'Example A'],
  ['lab', 'Lab report', 'Sample glucose', '102 mg/dL'],
  ['discharge', 'Discharge summary', 'Visit type', 'Demo outpatient'],
]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500">
 <rect width="800" height="500" fill="#fff"/>
 <path d="M0 0H800V14H0Z" fill="#007368"/>
 <g font-family="Arial, sans-serif" fill="#172d44">
 <text x="44" y="68" font-size="24" fill="#00675c">DEMOCARE  /  SYNTHETIC SAMPLE</text>
 <text x="44" y="129" font-size="44" font-weight="bold">${title}</text>
 <path d="M44 157H756M44 260H756M44 380H756" stroke="#9ab1be" stroke-width="2"/>
 <g font-size="31"><text x="44" y="221">${field}</text><text x="415" y="221" font-weight="bold">${value}</text>
 <text x="44" y="331">Handwritten note</text></g>
 <path d="M420 340q75-130 31-21t67-28l-29 53q70-113 38-32t57-10q-94 77 59 6l24 18 34-4" stroke="#18386a" stroke-width="4" fill="none"/>
 <text x="44" y="446" font-size="23" fill="#4c6072">Fictional document • For demonstration only</text>
 </g></svg>`;
  const bytes = await sharp(Buffer.from(svg)).png().toBuffer();
  await writeFile(resolve(output, `${name}.png`), bytes);
  console.log(name, createHash('sha256').update(bytes).digest('hex'));
}
