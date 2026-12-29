import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import type { DocumentKind } from '@medichain/shared';
import { HttpError } from '../../middleware/http';

// Always decode before accepting an upload. Only re-encoded previews go back to the browser.
export async function preview(bytes: Buffer, mime: string) {
  const png =
    mime === 'image/png' &&
    bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  const jpeg =
    mime === 'image/jpeg' &&
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes[2] === 255;
  const invalid = new HttpError(
    400,
    'INVALID_SCAN',
    'Choose a valid single-page PNG or JPEG up to 12 megapixels.',
  );
  if (!png && !jpeg) throw invalid;
  try {
    const image = sharp(bytes, {
      limitInputPixels: 12000000,
      failOn: 'warning',
    });
    const meta = await image.metadata();
    if (meta.format !== (png ? 'png' : 'jpeg') || (meta.pages ?? 1) !== 1)
      throw invalid;
    const result = await image
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .flatten({ background: '#fff' })
      .jpeg({ quality: 90 })
      .toBuffer();
    return `data:image/jpeg;base64,${result.toString('base64')}`;
  } catch {
    throw invalid;
  }
}

const fraction = z.number().min(0).max(1);
export const fields = z
  .array(
    z
      .object({
        label: z.string().min(1).max(100),
        value: z.string().min(1).max(400).nullable(),
        confidence: fraction.nullable(),
        region: z
          .tuple([fraction, fraction, fraction, fraction])
          .refine(([x, y, w, h]) => w > 0 && h > 0 && x + w <= 1 && y + h <= 1),
      })
      .strict()
      .refine((f) => (f.value === null) === (f.confidence === null)),
  )
  .min(1)
  .max(20);
type Extraction = z.infer<typeof fields>;
export interface ExtractionAdapter {
  extract(bytes: Buffer, kind: DocumentKind): Promise<Extraction>;
}
const samples: Record<DocumentKind, [string, string, string]> = {
  Prescription: [
    '10276a0efd422c98be0234f5629f1861c46445f639c5d34ace46dc773438fe8c',
    'Medicine',
    'Example A',
  ],
  'Lab report': [
    '9eae57c4d4733b3e795e6944c09dfcc9f546ca02bc085f89a123c714ffa85e7a',
    'Sample glucose',
    '102 mg/dL',
  ],
  'Discharge summary': [
    '1e0a71f7270e8a85d5d90266ff85c71ec372139b2e98a442aeefbbc6d01c391f',
    'Visit type',
    'Demo outpatient',
  ],
};
export const offlineAdapter: ExtractionAdapter = {
  async extract(bytes, kind) {
    const [digest, label, value] = samples[kind];
    if (createHash('sha256').update(bytes).digest('hex') !== digest)
      return [
        {
          label: 'Unrecognized scan',
          value: null,
          confidence: null,
          region: [0, 0, 1, 1],
        },
      ];
    return [
      { label, value, confidence: 0.96, region: [0.04, 0.34, 0.92, 0.16] },
      {
        label: 'Handwritten note',
        value: null,
        confidence: null,
        region: [0.04, 0.53, 0.92, 0.22],
      },
    ];
  },
};
