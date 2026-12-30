import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { makeCard, saveChart, hospitalId } from '../src/modules/one/storage';
import QRCode from 'qrcode';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const db = new PrismaClient();

/** Synthetic demo patients only — printable ID cards for local scanning. */
const patients = [
  {
    name: 'Asha Nair',
    year: 2003,
    mobile: '0000000711',
    gender: 'female',
    visit: 'Mild fever, settled',
  },
  {
    name: 'ஆனந்தி ராஜ்',
    year: 1988,
    mobile: '0000000712',
    gender: 'female',
    visit: 'Sore throat, settled',
  },
  {
    name: 'കുഞ്ഞു മേനോൻ',
    year: 1992,
    mobile: '0000000713',
    gender: 'male',
    visit: 'Back pain, settled',
  },
  {
    name: 'राहुल वर्मा',
    year: 1979,
    mobile: '0000000714',
    gender: 'male',
    visit: 'Cough, settled',
  },
] as const;

async function seedCards() {
  const host = new URL(process.env.DATABASE_URL ?? '').hostname;
  if (
    process.env.NODE_ENV === 'production' ||
    !['localhost', '127.0.0.1'].includes(host)
  ) {
    throw Error('Demo cards require a local development database.');
  }
  const hospitalIdCheck = await db.hospital.findUnique({
    where: { id: hospitalId },
  });
  if (!hospitalIdCheck) throw Error('Run npm run db:seed first.');
  const { id: departmentId } = await db.department.findUniqueOrThrow({
    where: { hospitalId_code: { hospitalId, code: 'GM' } },
  });
  const doctor = await db.user.findUniqueOrThrow({
    where: { email: 'doctor.gm@demo.test' },
  });
  const yesterday = new Date(Date.now() - 86400000);
  const serviceDate = new Date(yesterday);
  serviceDate.setUTCHours(0, 0, 0, 0);

  const cards = [] as { name: string; year: number; code: string }[];
  for (const p of patients) {
    const sample = makeCard({ ...p, age: new Date().getFullYear() - p.year });
    const card = await db.hospitalCard.upsert({
      where: { lookup: sample.lookup },
      create: sample,
      update: {},
    });
    if (!(await db.verifiedRecord.count({ where: { cardId: card.id } }))) {
      const max = await db.opToken.aggregate({
        where: { departmentId, serviceDate },
        _max: { sequence: true },
      });
      const sequence = (max._max.sequence ?? 0) + 1;
      const t = await db.opToken.create({
        data: {
          departmentId,
          hospitalId,
          serviceDate,
          createdAt: yesterday,
          patientId: doctor.id,
          sequence,
          tokenNumber: `GM-${String(sequence).padStart(3, '0')}`,
          status: 'COMPLETED',
          qrExpiresAt: serviceDate,
          qrReferenceHash: randomBytes(32).toString('hex'),
        },
      });
      await saveChart(
        db,
        t.id,
        card.id,
        doctor.id,
        {
          name: p.name,
          age: new Date().getFullYear() - p.year,
          code: card.code,
          lang: 'en',
          alerts: [],
          submitted: true,
          notes: 'Synthetic earlier visit',
          version: 0,
          lines: [
            {
              question: 'Problem',
              key: 'problem',
              english: p.visit,
              original: p.visit,
              translated: false,
            },
          ],
        },
        yesterday,
      );
    }
    cards.push({
      name: p.name,
      year: p.year,
      code: card.code,
    });
  }
  // Include the seeded returning patient from the original demo card.
  const miraSample = makeCard({
    name: 'Demo Mira',
    year: 1994,
    age: new Date().getFullYear() - 1994,
    mobile: '0000000098',
    gender: 'female',
  });
  const mira = await db.hospitalCard.findUnique({
    where: { lookup: miraSample.lookup },
  });
  if (mira) cards.push({ name: 'Demo Mira', year: 1994, code: mira.code });
  return cards;
}

async function main() {
  const cards = await seedCards();
  const sections = [] as string[];
  for (const c of cards) {
    const qr = await QRCode.toDataURL(c.code, { width: 320 });
    sections.push(
      `<article><img src="${qr}" alt="MediChain ID QR for ${c.name}"><h2>${c.name}</h2><code>${c.code}</code><p>Birth year <b>${c.year}</b></p></article>`,
    );
  }
  writeFileSync(
    resolve(__dirname, '../../../demo-patients.html'),
    `<!doctype html><meta charset="utf-8"><title>Demo patient QR cards</title>
<style>body{font:16px system-ui;margin:24px;color:#123}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}article{border:1px dashed #888;border-radius:12px;padding:16px;text-align:center;break-inside:avoid}article img{width:220px;height:220px}article h2{margin:8px 0 4px;font-size:20px}article code{font-size:14px;background:#eef;padding:2px 6px;border-radius:6px}header{display:flex;justify-content:space-between;align-items:center}small{color:#555}</style>
<header><h1>MediChain demo patient QR cards</h1><button onclick="print()">Print all</button></header>
<p><small>Synthetic data only. Scan a QR at <b>/kiosk</b> (or enter the code manually) and confirm the printed birth year.</small></p>
<main>${sections.join('')}</main>`,
  );
  process.stdout.write(
    `Wrote ${cards.length} cards to demo-patients.html\n` +
      cards.map((c) => `${c.name} · ${c.code} · ${c.year}`).join('\n') +
      '\n',
  );
}
main()
  .catch((e: unknown) => {
    process.stderr.write(
      'Demo card generation failed: ' +
        (e instanceof Error ? e.message : String(e)) +
        '\n',
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
