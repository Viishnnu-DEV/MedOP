import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import {
  consentPolicy,
  consentPurposes,
  type ConsentDecision,
  type ConsentPurpose,
} from '@medichain/shared';
import { api, useRead } from '../../api/client';
import { Info } from '../../components/common';
import { Icon, type IconName } from '../../components/Visual';
import { Button, Card, EmptyState } from '../../components/ui';
import { tr } from '../../i18n';
import { useOnline } from '../../components/useOnline';
import { advanced } from '../simple/mode';

const choices: Record<ConsentPurpose, [IconName, string, string]> = {
  INTAKE: [
    'queue',
    'Visit questionnaire',
    'Save the answers you enter before a visit.',
  ],
  CARE_TEAM: [
    'user',
    'Care team access',
    'Let the nurses and doctors assigned to your department review information you allow.',
  ],
  DOCUMENTS: [
    'ticket',
    'Document storage',
    'Store the files you choose to upload privately at this hospital.',
  ],
  EXTRACTION: [
    'desk',
    'Read text from documents',
    'Extract text for review only when document storage is also allowed.',
  ],
};
type HospitalChoices = {
  id: string;
  name: string;
  isActive: boolean;
  history: (ConsentDecision & { dependentId: string | null })[];
};
type Verification = {
  verdict: 'VERIFIED' | 'PENDING_ANCHOR' | 'MISMATCH' | 'CHAIN_UNAVAILABLE';
  txHash: string | null;
  network: string | null;
  anchoredAt: string | null;
  explorer: string | null;
};
const verdicts = {
  VERIFIED: '✓ Verified · unchanged',
  PENDING_ANCHOR: '◷ Pending confirmation',
  MISMATCH: '! Flagged for investigation',
  CHAIN_UNAVAILABLE: '○ Chain unavailable',
};
function DecisionProof({
  hospitalId,
  dependentId,
  revision,
}: {
  hospitalId: string;
  dependentId: string | null;
  revision: number;
}) {
  const verification = useMutation({
    mutationFn: () =>
      api<Verification>('/consents/verify', 'POST', {
        hospitalId,
        dependentId,
        revision,
      }),
    networkMode: 'always',
  });
  const result = verification.data;
  return (
    <div className="decision-proof">
      <Button
        className="secondary"
        disabled={verification.isPending}
        onClick={() => verification.mutate()}
      >
        {tr('Verify record')}
      </Button>
      <Info pending={verification.isPending} error={verification.error} />
      {result && (
        <div aria-live="polite">
          <strong className={result.verdict}>
            {tr(verdicts[result.verdict])}
          </strong>
          {result.anchoredAt && (
            <p>{new Date(result.anchoredAt).toLocaleString()}</p>
          )}
          {result.txHash && (
            <details>
              <summary>Transaction details</summary>
              <p>{result.network}</p>
              <code>{result.txHash}</code>
              {result.explorer && (
                <a target="_blank" rel="noreferrer" href={result.explorer}>
                  View transaction ↗
                </a>
              )}
            </details>
          )}
        </div>
      )}
    </div>
  );
}

export function Permissions() {
  const initial = useLocation().state;
  const [hospital, selectHospital] = useState<string>(initial?.hospital ?? '');
  const [profile, selectProfile] = useState<string>(
    advanced ? (initial?.dependentId ?? '') : '',
  );
  const choicesQuery = useRead<HospitalChoices[]>('/consents', true, true);
  const profiles = useRead<{ id: string; alias: string }[]>(
    '/me/dependents',
    advanced,
  );
  const selected =
    choicesQuery.data?.find((h) => h.id === hospital) ?? choicesQuery.data?.[0];
  const history =
    selected?.history.filter((d) => d.dependentId === (profile || null)) ?? [];
  const online = useOnline();
  const write = useMutation({
    networkMode: 'always',
    mutationFn: ({
      purpose,
      granted,
    }: {
      purpose: ConsentPurpose;
      granted: boolean;
    }) =>
      api<ConsentDecision>('/consents', 'POST', {
        hospitalId: selected?.id,
        dependentId: profile || null,
        purpose,
        granted,
        policy: consentPolicy,
        revision: history[0]?.revision ?? 0,
      }),
    onSettled: async () => {
      await choicesQuery.refetch();
    },
  });
  const error = choicesQuery.error ?? profiles.error;
  const enabled = (purpose: ConsentPurpose) => {
    const latest = history.find((d) => d.purpose === purpose);
    return latest?.policy === consentPolicy && latest.granted;
  };
  const purposes = advanced ? consentPurposes : consentPurposes.slice(0, 2);
  const count = purposes.filter(enabled).length;
  return (
    <div className="consent-page">
      <Link className="back-link" to="/desk">
        ← {tr('Back to desk')}
      </Link>
      <p className="eyebrow">{tr('Privacy by design')}</p>
      <h1>{tr('Your permissions')}</h1>
      <p>
        {tr(
          'Choose separately for each person and hospital. Your token and place in line are unaffected.',
        )}
      </p>
      {!online ? (
        <EmptyState kind="offline">
          Reconnect to review or change permissions.
        </EmptyState>
      ) : error ? (
        <>
          <Info error={error} />
          <Button
            onClick={() => {
              void choicesQuery.refetch();
              void profiles.refetch();
            }}
          >
            Retry
          </Button>
        </>
      ) : choicesQuery.isPending || (advanced && profiles.isPending) ? (
        <Info pending />
      ) : !selected ? (
        <EmptyState kind="queue">No hospitals available.</EmptyState>
      ) : (
        <>
          <div className="scope-controls">
            <label>
              {tr('Hospital')}
              <select
                value={selected.id}
                disabled={write.isPending}
                onChange={(e) => {
                  write.reset();
                  selectHospital(e.target.value);
                }}
              >
                {choicesQuery.data?.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                    {h.isActive ? '' : ' · Inactive'}
                  </option>
                ))}
              </select>
            </label>
            {advanced && (
              <label>
                {tr('Visit for')}
                <select
                  value={profile}
                  disabled={write.isPending}
                  onChange={(e) => {
                    write.reset();
                    selectProfile(e.target.value);
                  }}
                >
                  <option value="">{tr('Myself')}</option>
                  {profiles.data?.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.alias}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="permission-layout">
            <Card className="choices">
              <div className="permission-title">
                <h2>{tr('Optional uses')}</h2>
                <span>
                  {count} / {purposes.length} {tr('allowed')}
                </span>
              </div>
              <p>
                Synthetic data only. You can withdraw permission at any time.
              </p>
              {!selected.isActive && (
                <p>Inactive hospital. You can still withdraw permission.</p>
              )}
              {purposes.map((purpose) => {
                const [icon, title, copy] = choices[purpose];
                const active = enabled(purpose);
                const action = tr(active ? 'Withdraw' : 'Allow');
                return (
                  <div className="permission-row" key={purpose}>
                    <div className="purpose-icon">
                      <Icon name={icon} />
                    </div>
                    <div>
                      <h3>{tr(title)}</h3>
                      <p>{tr(copy)}</p>
                      <strong data-active={active}>
                        {active ? '✓ ' : '○ '}
                        {tr(active ? 'Allowed' : 'Not allowed')}
                      </strong>
                    </div>
                    <Button
                      className={active ? 'secondary' : 'allow'}
                      aria-label={`${action}: ${tr(title)}`}
                      disabled={
                        write.isPending || (!selected.isActive && !active)
                      }
                      onClick={() =>
                        write.mutate({ purpose, granted: !active })
                      }
                    >
                      {action}
                    </Button>
                  </div>
                );
              })}
              <Info error={write.error} />
              <div role="status">
                {write.isPending
                  ? tr('Saving…')
                  : write.isSuccess
                    ? tr('Choice saved.')
                    : ''}
              </div>
            </Card>
            <aside>
              <Card className="privacy-note">
                <Icon name="shield" />
                <h2>{tr('You’re in control')}</h2>
                <p>
                  {tr(
                    'Withdrawal stops future access for that purpose immediately. An encrypted history of your decisions remains.',
                  )}
                </p>
              </Card>
              <Card className="choice-history">
                <h2>{tr('Decision history')}</h2>
                {!history.length ? (
                  <p>{tr('No decisions yet.')}</p>
                ) : (
                  <>
                    {advanced && (
                      <p>
                        Verification checks that the record is unchanged. It
                        cannot confirm that it was correct.
                      </p>
                    )}
                    <ol>
                      {history.map((item) => (
                        <li
                          key={`${selected.id}:${item.dependentId}:${item.revision}`}
                        >
                          <strong>{tr(choices[item.purpose][1])}</strong>
                          <span>
                            {tr(item.granted ? 'Allowed' : 'Withdrawn')} ·
                            Policy v{item.policy}
                          </span>
                          <time dateTime={item.recordedAt}>
                            {new Date(item.recordedAt).toLocaleString()}
                          </time>
                          {advanced && (
                            <DecisionProof
                              hospitalId={selected.id}
                              dependentId={item.dependentId}
                              revision={item.revision}
                            />
                          )}
                        </li>
                      ))}
                    </ol>
                  </>
                )}
              </Card>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
