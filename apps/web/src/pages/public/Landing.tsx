import { useState } from 'react';
import { Link } from 'react-router-dom';
import { OrbitChain } from '../../components/OrbitChain';
import { Icon } from '../../components/Visual';
import { tr } from '../../i18n';
import { Hospital } from './Hospital';

const steps = [
  [
    'desk',
    'Choose your department',
    'Sign in and select your hospital and outpatient department.',
  ],
  [
    'ticket',
    'Get your token',
    'Request a digital token and keep the QR code ready for reception.',
  ],
  [
    'queue',
    'Track your turn',
    'See how many people are ahead and watch for your number to be called.',
  ],
] as const;
const questions = [
  [
    'Where do I find my token?',
    'Sign in and open My desk. Select your visit under Your tokens to see the QR code and queue status.',
  ],
  [
    'Does my token guarantee an appointment time?',
    'No. Your token is subject to hospital rules. Wait estimates are approximate and may change as consultations progress.',
  ],
  [
    'What does the QR code show?',
    'A QR code identifies a token, not a person. It contains a random reference. Staff verify identity separately.',
  ],
  [
    'Do I need a crypto wallet?',
    'No. All you need is a patient account. The hospital handles verification.',
  ],
] as const;
const preview = ['2 ahead', 'You are next', 'Called', 'Complete'];

export function Landing({ signedIn }: { signedIn: boolean }) {
  const [demo, next] = useState(0);
  return (
    <div className="arrival">
      <section className="arrival-hero" aria-labelledby="arrival-title">
        <div>
          <p className="service">
            <Icon name="queue" />
            {tr('Outpatient services')}
          </p>
          <h1 id="arrival-title">
            {tr('Your visit,')}
            <br />
            <em>{tr('step by step.')}</em>
          </h1>
          <p className="arrival-lead">
            {tr(
              'Get your digital token, track your place in line, and know when it’s your turn.',
            )}
          </p>
          <div className="arrival-actions">
            <Link className="button" to={signedIn ? '/desk' : '/register'}>
              {tr(signedIn ? 'My desk' : 'Create patient account')}
              <Icon name="arrow" />
            </Link>
            {signedIn ? (
              <a className="secondary" href="#visit-guide">
                {tr('How it works')}
              </a>
            ) : (
              <Link className="secondary" to="/login">
                <Icon name="user" />
                {tr('Sign in')}
              </Link>
            )}
          </div>
        </div>
        <div className="scene">
          <Hospital />
          <button
            className="preview"
            title="Advance demo token"
            onClick={() => next((demo + 1) % preview.length)}
          >
            <span>
              <Icon name="ticket" />
              {tr('Demo token')}
            </span>
            <b>GM-014</b>
            <span aria-live="polite">
              {tr(preview[demo]!)}
              <Icon name="arrow" />
            </span>
          </button>
          <div className="check">
            <Icon name="shield" />
          </div>
        </div>
      </section>
      <section id="visit-guide" className="arrival-guide">
        <h2>{tr('How it works')}</h2>
        <ol>
          {steps.map(([icon, title, copy], i) => (
            <li key={title}>
              <span>
                <Icon name={icon} />
              </span>
              <small aria-hidden="true">0{i + 1}</small>
              <h3>{tr(title)}</h3>
              <p>{tr(copy)}</p>
            </li>
          ))}
        </ol>
      </section>
      <section id="privacy">
        <div>
          <h2>{tr('Privacy by design')}</h2>
          <p>
            {tr(
              'Your name and contact details stay off the blockchain. The hospital records a digital fingerprint for each batch of queue events so auditors can check the history.',
            )}
          </p>
          <p>{tr('Verification does not change your place in line.')}</p>
        </div>
        <OrbitChain />
      </section>
      <section id="visit-questions" className="arrival-faq">
        <h2>{tr('Common questions')}</h2>
        <div>
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>{tr(q)}</summary>
              <p>{tr(a)}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
