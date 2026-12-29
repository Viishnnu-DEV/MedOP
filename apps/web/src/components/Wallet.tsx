import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useOnline } from './useOnline';
import { Link, useParams } from 'react-router-dom';

type Provider = {
  request: (input: { method: string; params?: unknown[] }) => Promise<unknown>;
};
type Challenge = {
  domain: { chainId: number };
  message: { nonce: string; origin: string };
  types: Record<string, unknown>;
  primaryType: string;
};
async function sign(path: string, data?: object) {
  const provider = (window as Window & { ethereum?: Provider }).ethereum;
  if (!provider) throw Error('Open in a browser with an EVM demo wallet.');
  const accounts = await provider.request({ method: 'eth_requestAccounts' });
  if (!Array.isArray(accounts) || !accounts[0]) throw Error();
  const typed = await api<Challenge>(path + '/challenge', 'POST', data);
  if (
    typed.message.origin !== location.origin ||
    Number(await provider.request({ method: 'eth_chainId' })) !==
      typed.domain.chainId
  )
    throw Error(
      `Check the app origin and select chain ${typed.domain.chainId}.`,
    );
  typed.types.EIP712Domain = [
    { name: 'name', type: 'string' },
    { name: 'version', type: 'string' },
    { name: 'chainId', type: 'uint256' },
  ];
  const signature = await provider.request({
    method: 'eth_signTypedData_v4',
    params: [accounts[0], JSON.stringify(typed)],
  });
  return { signature, nonce: typed.message.nonce };
}
function Failure() {
  return (
    <p role="alert">
      Wallet action failed. Check the linked account, app origin and demo
      network, then try again.
    </p>
  );
}
export function WalletLogin() {
  const login = useMutation({
    networkMode: 'always',
    mutationFn: async () =>
      api('/wallet/login', 'POST', await sign('/wallet/login'), false),
    onSuccess: () => location.assign('/desk'),
  });
  return (
    <details>
      <summary>Patient wallet sign-in</summary>
      <p>
        Use a demo wallet linked in Profile on the configured network. No
        transaction or payment.
      </p>
      <button
        type="button"
        disabled={login.isPending}
        onClick={() => login.mutate()}
      >
        Sign with wallet
      </button>
      {login.error && <Failure />}
    </details>
  );
}
export function WalletSettings({ doctor }: { doctor: boolean }) {
  const state = useQuery({
    queryKey: ['wallet'],
    queryFn: () => api<{ linked: boolean }>('/wallet'),
    gcTime: 0,
    retry: false,
  });
  const update = useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: async (form: HTMLFormElement) => {
      const password = new FormData(form).get('password');
      form.reset();
      const unlink = state.data?.linked;
      await api('/wallet/link', 'POST', {
        password,
        ...(unlink ? { unlink: true } : await sign('/wallet/link')),
      });
      if (unlink) location.assign('/login');
      else await state.refetch();
    },
  });
  return (
    <section>
      <h2>Optional demo wallet</h2>
      <p>
        {doctor
          ? 'Sign saved assessments and follow-up notes. Staff login still requires a password.'
          : 'Sign in using a linked wallet or your usual password.'}{' '}
        Use a separate test account. Unlinking signs out all sessions.
      </p>
      {state.error ? (
        <p role="alert">Wallet settings unavailable.</p>
      ) : !state.data ? (
        <p>Checking wallet…</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            update.mutate(e.currentTarget);
          }}
        >
          <p role="status">
            {state.data.linked ? 'Wallet linked' : 'No wallet linked'}
          </p>
          <label>
            Current account password
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          <button disabled={update.isPending}>
            {state.data.linked ? 'Unlink wallet' : 'Link demo wallet'}
          </button>
          {update.error && <Failure />}
        </form>
      )}
    </section>
  );
}
type Verification = {
  verdict: string;
  signatureValid?: boolean;
  root?: string;
  onChainRoot?: string;
  network?: string;
  txHash?: string;
  eventHash?: string;
  proof?: string[];
};
export function Proof({
  path,
  label,
  revision,
}: {
  path: string;
  label: string;
  revision?: number;
}) {
  const online = useOnline();
  const check = useQuery({
    queryKey: [path, revision],
    queryFn: () => api<Verification>(path),
    enabled: false,
    gcTime: 0,
    retry: false,
  });
  const submit = useMutation({
    networkMode: 'always',
    mutationFn: async () => api(path, 'POST', await sign(path, { revision })),
    onSuccess: async () => {
      await check.refetch();
    },
  });
  const result = check.data;
  if (!online) return <p>Reconnect to verify.</p>;
  return (
    <div style={{ overflowWrap: 'anywhere', marginBlock: '1rem' }}>
      <button
        type="button"
        className="secondary"
        disabled={check.isFetching}
        onClick={() => void check.refetch()}
      >
        {label}
      </button>
      {revision !== undefined && (
        <>
          <p>
            Only the latest saved assessment and follow-up are signed. Link a
            demo wallet in Profile first.
          </p>
          <button
            type="button"
            disabled={submit.isPending}
            onClick={() => submit.mutate()}
          >
            Sign saved notes
          </button>
        </>
      )}
      {submit.error && <Failure />}
      {check.error ? (
        <p role="alert">
          Verification unavailable. Check access and the active visit.
        </p>
      ) : (
        result && (
          <div role="status">
            <strong>
              {result.signatureValid ? '✓ Signature valid · ' : ''}
              {result.verdict === 'MISMATCH'
                ? 'Flagged for investigation'
                : result.verdict.replaceAll('_', ' ')}
            </strong>
            {result.root && (
              <details>
                <summary>Proof details · {result.network}</summary>
                <p>Commitment: {result.eventHash}</p>
                {result.proof?.map((hash, i) => (
                  <p key={i}>
                    Sibling {i + 1}: {hash}
                  </p>
                ))}
                <p>Batch root: {result.root}</p>
                <p>Chain root: {result.onChainRoot ?? 'Unavailable'}</p>
                <p>Transaction: {result.txHash ?? 'Pending'}</p>
              </details>
            )}
          </div>
        )
      )}
    </div>
  );
}
export function VerifyVisit() {
  const { id } = useParams();
  return (
    <section>
      <Link to={`/tokens/${id}`}>Back to token</Link>
      <h1>Verify visit</h1>
      <p>
        Demo data · Check saved notes during consultation with questionnaire
        permission. A valid signature confirms the linked wallet signed that
        record, not the accuracy of its contents.
      </p>
      <Proof path={`/wallet/notes/${id}`} label="Check doctor signature" />
      <Link to={`/documents/${id}`}>Check individual document proofs</Link>
    </section>
  );
}
