import { randomUUID } from 'node:crypto';
import { documentHash, privateVerdict } from '../verify/private';
import { changes } from '../../realtime/events';
import { raw, Router } from 'express';
import { z } from 'zod';
import type { Prisma, VisitDocument } from '@prisma/client';
import {
  documentLimit,
  documentKinds,
  type DocumentField,
} from '@medichain/shared';
import { db } from '../../db';
import { authenticated, roles } from '../../middleware/auth';
import { HttpError, validate } from '../../middleware/http';
import { limit } from '../auth/router';
import { requireConsent } from '../consent/service';
import { missing } from '../hospitals/router';
import { openEnvelope, seal } from '../intake/service';
import { conflict, type Actor } from '../tokens/service';
import {
  fields,
  offlineAdapter,
  preview,
  type ExtractionAdapter,
} from './adapter';

const uuid = z.string().uuid().toLowerCase();
const visit = z.object({ tokenId: uuid }).strict();
const file = visit.extend({ id: uuid });
const kind = z.enum(documentKinds);
const reviewed = z.string().trim().min(1).max(400);
const correction = z
  .object({ field: z.number().int().min(0).max(19), value: reviewed })
  .strict();
const info = z.object({ kind, mime: z.enum(['image/png', 'image/jpeg']) });
const source = z.object({ base64: z.string() });
const base = '/:tokenId';
const detail = '/:tokenId/:id';

// Match the status-transition lock order before checking current permissions.
async function access(
  tx: Prisma.TransactionClient,
  actor: Actor,
  tokenId: string,
  extract = false,
) {
  const [token] = await tx.$queryRaw<
    { status: string }[]
  >`SELECT status FROM op_tokens WHERE id=${tokenId}::uuid FOR SHARE`;
  if (!token) throw missing();
  const { extractionAllowed } = await requireConsent(
    tx,
    actor,
    tokenId,
    extract ? 'EXTRACTION' : 'DOCUMENTS',
  );
  return {
    extractionAllowed,
    canVerify:
      actor.role === 'DOCTOR' &&
      token.status === 'IN_CONSULTATION' &&
      extractionAllowed,
  };
}
type Metadata = Pick<
  VisitDocument,
  'id' | 'tokenId' | 'createdAt' | 'metadata'
>;
function metadata(row: Metadata) {
  return info.parse(
    openEnvelope({ ...row, step: 0, envelope: row.metadata }, 'file-meta'),
  );
}
function bytes(row: VisitDocument) {
  return Buffer.from(
    source.parse(openEnvelope({ ...row, step: 0 }, 'file')).base64,
    'base64',
  );
}
async function results(tx: Prisma.TransactionClient, documentId: string) {
  const rows = await tx.documentEntry.findMany({
    where: { documentId },
    orderBy: { field: 'asc' },
  });
  let data: DocumentField[] | null = null;
  for (const row of rows) {
    const entry = { ...row, tokenId: documentId, step: row.field };
    if (row.field === -1)
      data = fields.parse(openEnvelope(entry, 'extraction'));
    else {
      const item = data?.[row.field];
      if (!item) throw conflict();
      const { value } = z
        .object({ value: reviewed, actorId: z.string().uuid() })
        .parse(openEnvelope(entry, 'document-review'));
      item.original ??= item.value ?? '';
      item.value = value;
      item.verified = true;
    }
  }
  return data;
}
async function append(
  tx: Prisma.TransactionClient,
  documentId: string,
  field: number,
  payload: object,
) {
  const entry = { documentId, field, id: randomUUID(), createdAt: new Date() };
  const envelope = seal(
    { ...entry, tokenId: documentId, step: field },
    field === -1 ? 'extraction' : 'document-review',
    payload,
  );
  await tx.documentEntry.create({ data: { ...entry, envelope } });
}
export function createDocuments(adapter: ExtractionAdapter) {
  const router = Router();
  router.use(authenticated, roles('PATIENT', 'DOCTOR'), (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  router.get(base, validate(undefined, visit), async (_req, res) => {
    const { tokenId } = res.locals.input.params;
    res.json(
      await db.$transaction(async (tx) => {
        const { extractionAllowed } = await access(
          tx,
          res.locals.user,
          tokenId,
        );
        const rows = await tx.visitDocument.findMany({
          where: { tokenId },
          select: { id: true, tokenId: true, createdAt: true, metadata: true },
          orderBy: { createdAt: 'desc' },
        });
        return {
          extractionAllowed,
          files: rows.map((row) => ({
            id: row.id,
            kind: metadata(row).kind,
            createdAt: row.createdAt,
          })),
        };
      }),
    );
  });
  router.post(
    base,
    roles('PATIENT'),
    limit(15),
    raw({
      type: ['image/png', 'image/jpeg'],
      limit: documentLimit,
      inflate: false,
    }),
    validate(
      z
        .instanceof(Buffer)
        .refine((b) => b.length > 0 && b.length <= documentLimit),
      visit,
      z.object({ kind }).strict(),
    ),
    async (req, res) => {
      const { tokenId } = res.locals.input.params;
      const mime = req.is('image/png') ? 'image/png' : 'image/jpeg';
      const input: Buffer = res.locals.input.body;
      await preview(input, mime);
      const id = await db.$transaction(async (tx) => {
        // Serialize the per-visit cap with concurrent uploads.
        await tx.$queryRaw`SELECT id FROM op_tokens WHERE id=${tokenId}::uuid FOR UPDATE`;
        await access(tx, res.locals.user, tokenId);
        if ((await tx.visitDocument.count({ where: { tokenId } })) >= 6)
          throw new HttpError(
            409,
            'LIMIT',
            'Six documents are already saved for this visit.',
          );
        const row = { id: randomUUID(), tokenId, createdAt: new Date() };
        const ctx = { ...row, step: 0 };
        const saved = await tx.visitDocument.create({
          data: {
            ...row,
            metadata: seal(ctx, 'file-meta', {
              kind: res.locals.input.query.kind,
              mime,
            }),
            envelope: seal(ctx, 'file', { base64: input.toString('base64') }),
          },
          select: { metadata: true, envelope: true },
        });
        await tx.privateCommitment.create({
          data: { documentId: row.id, eventHash: documentHash(saved) },
        });
        return row.id;
      });
      changes.emit('commitment');
      res.status(201).json({ id });
    },
  );
  router.get(
    `${detail}/proof`,
    limit(60),
    validate(undefined, file),
    async (_req, res) => {
      const { tokenId, id } = res.locals.input.params;
      const doc = await db.$transaction(async (tx) => {
        await access(tx, res.locals.user, tokenId);
        return tx.visitDocument.findFirst({
          where: { id, tokenId },
          include: {
            commitment: { include: { proof: { include: { anchor: true } } } },
          },
        });
      });
      if (!doc) throw missing();
      res.json(
        doc.commitment
          ? await privateVerdict(doc.commitment, documentHash(doc))
          : { verdict: 'PENDING_ANCHOR' },
      );
    },
  );
  router.get(detail, validate(undefined, file), async (_req, res) => {
    const { tokenId, id } = res.locals.input.params;
    const data = await db.$transaction(async (tx) => {
      const permissions = await access(tx, res.locals.user, tokenId);
      const row = await tx.visitDocument.findFirst({ where: { id, tokenId } });
      if (!row) throw missing();
      return {
        row,
        canVerify: permissions.canVerify,
        fields: permissions.extractionAllowed ? await results(tx, id) : null,
      };
    });
    res.json({
      preview: await preview(bytes(data.row), metadata(data.row).mime),
      fields: data.fields,
      canVerify: data.canVerify,
    });
  });
  router.post(
    `${detail}/extract`,
    roles('PATIENT'),
    limit(15),
    validate(undefined, file),
    async (_req, res) => {
      const { tokenId, id } = res.locals.input.params;
      const row = await db.$transaction(async (tx) => {
        await access(tx, res.locals.user, tokenId, true);
        const doc = await tx.visitDocument.findFirst({
          where: { tokenId, id },
        });
        if (!doc) throw missing();
        if (await tx.documentEntry.count({ where: { documentId: id } }))
          throw conflict();
        return doc;
      });
      // No database lock during extraction. A concurrent withdrawal blocks the save.
      const input = bytes(row),
        category = metadata(row).kind;
      let output;
      try {
        output = fields.parse(await adapter.extract(input, category));
      } catch {
        throw new HttpError(
          503,
          'EXTRACTION_UNAVAILABLE',
          'Text reading unavailable. The scan is still saved.',
        );
      }
      await db.$transaction(async (tx) => {
        await access(tx, res.locals.user, tokenId, true);
        await append(tx, id, -1, output);
      });
      res.sendStatus(204);
    },
  );
  router.post(
    `${detail}/review`,
    roles('DOCTOR'),
    limit(60),
    validate(correction, file),
    async (_req, res) => {
      const { tokenId, id } = res.locals.input.params;
      const { field, value } = res.locals.input.body;
      await db.$transaction(async (tx) => {
        const { canVerify } = await access(tx, res.locals.user, tokenId, true);
        if (!canVerify) throw conflict();
        if (
          !(await tx.visitDocument.findFirst({
            where: { id, tokenId },
            select: { id: true },
          }))
        )
          throw missing();
        const item = (await results(tx, id))?.[field];
        if (!item?.value || item.verified) throw conflict();
        await append(tx, id, field, { value, actorId: res.locals.user.id });
      });
      res.sendStatus(204);
    },
  );
  return router;
}
export const documentRouter = createDocuments(offlineAdapter);
