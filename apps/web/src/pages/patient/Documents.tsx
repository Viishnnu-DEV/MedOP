import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  documentKinds,
  type DocumentKind,
  type DocumentList,
  type DocumentView,
} from '@medichain/shared';
import { api } from '../../api/client';
import '../visit.css';
import { Proof } from '../../components/Wallet';
import { DeskTitle } from '../../components/Visual';
import { Button, EmptyState } from '../../components/ui';
import { useOnline } from '../../components/useOnline';

type FileRow = DocumentList['files'][number];

export function Documents() {
  const { id } = useParams(),
    online = useOnline();
  if (!online)
    return (
      <EmptyState kind="offline">Reconnect to manage documents.</EmptyState>
    );
  return (
    <>
      <Link to={`/tokens/${id}`}>Back to token</Link>
      <DeskTitle
        label="Demo data · Visit pass"
        title="Private scans"
        detail="Documents stay encrypted at this hospital and are never sent to a blockchain."
        icon="ticket"
      />
      <DocumentSection key={id} tokenId={id!} />
    </>
  );
}

/** Shared by the patient pass and the doctor's visit dialog. */
export function DocumentSection({
  tokenId,
  canUpload = true,
}: {
  tokenId: string;
  canUpload?: boolean;
}) {
  const online = useOnline(),
    path = `/documents/${tokenId}`,
    list = useQuery({
      queryKey: [path],
      queryFn: () => api<DocumentList>(path),
      gcTime: 0,
      retry: false,
      refetchInterval: 5000,
    });
  if (!online)
    return (
      <EmptyState kind="offline">Reconnect to manage documents.</EmptyState>
    );
  if (list.error)
    return (
      <EmptyState kind="token">
        {canUpload ? (
          <>
            Scans unavailable. Check the active visit and document storage
            permission. <Link to="/permissions">Manage permissions</Link> to
            allow private storage before uploading a scan.
          </>
        ) : (
          'Scans unavailable. Check visit access and permissions.'
        )}
      </EmptyState>
    );
  if (!list.data) return <p role="status">Checking document access…</p>;
  const allowed = list.data.extractionAllowed;
  return (
    <>
      <p>
        Demo data · Bundled samples use simulated results. Other synthetic scans
        use local English OCR for up to 20 printed lines. Compare every result
        with the image; unclear text needs manual review.
      </p>
      {!allowed && (
        <p>
          Text reading is off. Stored scans remain available.{' '}
          {canUpload && <Link to="/permissions">Manage permissions</Link>}
        </p>
      )}
      {canUpload && (
        <section aria-label="Demo samples">
          <h2>Try a synthetic sample</h2>
          <p>
            These are fictional documents generated for the demo. They contain
            no real patient information.
          </p>
          <ul className="sample-links">
            <li>
              <a href="/demo-files/prescription.png" download>
                Prescription sample
              </a>
            </li>
            <li>
              <a href="/demo-files/lab.png" download>
                Lab report sample
              </a>
            </li>
            <li>
              <a href="/demo-files/discharge.png" download>
                Discharge summary sample
              </a>
            </li>
          </ul>
        </section>
      )}
      {canUpload && <Upload tokenId={tokenId} />}
      <section aria-label="Saved scans">
        <h2>Saved scans</h2>
        {list.data.files.length === 0 ? (
          <EmptyState kind="token">No scans saved for this visit.</EmptyState>
        ) : (
          list.data.files.map((file) => (
            <Row
              key={`${file.id}-${allowed}`}
              tokenId={tokenId}
              file={file}
              extractable={canUpload && allowed}
            />
          ))
        )}
      </section>
    </>
  );
}

function Upload({ tokenId }: { tokenId: string }) {
  const client = useQueryClient(),
    [kind, choose] = useState<DocumentKind>(documentKinds[0]!),
    [message, say] = useState('');
  const upload = useMutation({
    gcTime: 0,
    networkMode: 'always',
    mutationFn: async (data: { kind: DocumentKind; file: File }) => {
      const response = await fetch(
        `/api/documents/${tokenId}?kind=${encodeURIComponent(data.kind)}`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': data.file.type,
            'X-MediChain-Request': '1',
          },
          body: await data.file.arrayBuffer(),
        },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw Error(body?.error?.message ?? 'Upload failed. Try again.');
      }
      return response.json();
    },
    onSuccess: async () => {
      say('Scan saved to the private record.');
      await client.invalidateQueries();
    },
  });
  return (
    <form
      className="doc-upload"
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        const file = new FormData(event.currentTarget).get('file');
        if (!(file instanceof File) || !file.size) return;
        say('');
        upload.mutate({ kind, file });
      }}
    >
      <h2>Save a scan</h2>
      <label>
        Document type
        <select
          value={kind}
          onChange={(e) => choose(e.target.value as DocumentKind)}
        >
          {documentKinds.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label>
        Scan
        <input name="file" type="file" accept="image/png,image/jpeg" required />
      </label>
      <p>
        Single-page PNG or JPEG, up to 2 MB. Use synthetic files only — never
        upload a real medical record.
      </p>
      {upload.error && <p role="alert">{(upload.error as Error).message}</p>}
      <button type="submit" disabled={upload.isPending}>
        {upload.isPending ? 'Saving…' : 'Save scan'}
      </button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}

function Row({
  tokenId,
  file,
  extractable,
}: {
  tokenId: string;
  file: FileRow;
  extractable: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <article className="doc-row">
      <div>
        <h3>{file.kind} · Patient Reported</h3>
        <time dateTime={file.createdAt}>
          {new Date(file.createdAt).toLocaleString()}
        </time>
      </div>
      <Button
        className="secondary"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Hide' : 'Open'}
      </Button>
      {open && (
        <Detail
          tokenId={tokenId}
          id={file.id}
          kind={file.kind}
          extractable={extractable}
        />
      )}
    </article>
  );
}

function Detail({
  tokenId,
  id,
  kind,
  extractable,
}: {
  extractable: boolean;
  tokenId: string;
  id: string;
  kind: DocumentKind;
}) {
  const client = useQueryClient(),
    path = `/documents/${tokenId}/${id}`,
    [message, say] = useState('');
  const query = useQuery({
    queryKey: [path],
    queryFn: () => api<DocumentView>(path),
    refetchInterval: 10000,
    retry: false,
    gcTime: 0,
  });
  const extract = useMutation({
    networkMode: 'always',
    mutationFn: () => api(`${path}/extract`, 'POST'),
    onSuccess: async () => {
      say(
        'Scan read. Extracted values stay unverified until a doctor confirms them.',
      );
      await client.invalidateQueries();
    },
  });
  const review = useMutation({
    gcTime: 0,
    networkMode: 'always',
    mutationFn: (data: object) => api(`${path}/review`, 'POST', data),
    onSuccess: async () => {
      say('Correction saved to the private record.');
      await client.invalidateQueries();
    },
  });
  if (query.error)
    return (
      <p role="alert">
        Scan unavailable.{' '}
        <button onClick={() => void query.refetch()}>Retry</button>
      </p>
    );
  if (!query.data) return <p role="status">Opening scan…</p>;
  const view = query.data;
  return (
    <div className="doc-detail">
      <figure className="doc-frame">
        <img src={view.preview} alt={`${kind} scan preview`} />
        {view.fields && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {view.fields.map((field, index) => (
              <rect
                key={index}
                x={field.region[0] * 100}
                y={field.region[1] * 100}
                width={field.region[2] * 100}
                height={field.region[3] * 100}
                className={field.verified ? 'verified' : 'extracted'}
              />
            ))}
          </svg>
        )}
      </figure>
      <div>
        <Proof path={path + '/proof'} label="Verify document integrity" />
        {message && <p role="status">{message}</p>}
        {(extract.error || review.error) && (
          <p role="alert">
            {(extract.error as Error)?.message ??
              (review.error as Error)?.message}
          </p>
        )}
        {view.fields === null ? (
          <>
            <p>No extracted fields available.</p>
            {extractable && (
              <Button
                onClick={() => extract.mutate()}
                disabled={extract.isPending}
              >
                {extract.isPending ? 'Reading…' : 'Read text from this scan'}
              </Button>
            )}
          </>
        ) : (
          <table>
            <caption className="visually-hidden">
              Extracted fields for this {kind}
            </caption>
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Value</th>
                <th scope="col">Source</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {view.fields.map((field, index) => (
                <tr key={index}>
                  <th scope="row">{field.label}</th>
                  <td>{field.value ?? 'Not found — review manually'}</td>
                  <td>
                    {field.verified
                      ? `✓ Doctor Verified${field.original ? ` · original: ${field.original}` : ''}`
                      : field.value
                        ? `AI Extracted · ${Math.round((field.confidence ?? 0) * 100)}% · Unverified`
                        : 'Not extracted'}
                  </td>
                  <td>
                    {view.canVerify && field.value && !field.verified && (
                      <form
                        className="doc-review"
                        autoComplete="off"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const value = new FormData(event.currentTarget).get(
                            'value',
                          );
                          if (typeof value !== 'string' || !value) return;
                          say('');
                          review.mutate({ field: index, value });
                        }}
                      >
                        <label
                          className="visually-hidden"
                          htmlFor={`${id}-${index}`}
                        >
                          Verified value for {field.label}
                        </label>
                        <input
                          id={`${id}-${index}`}
                          name="value"
                          defaultValue={field.value}
                          maxLength={400}
                          required
                        />
                        <button type="submit" disabled={review.isPending}>
                          Verify
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
