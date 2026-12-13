import { useState } from 'react';
import { Link } from 'react-router-dom';
import { OrbitChain } from '../../components/OrbitChain';
import { Icon, Segments } from '../../components/Visual';
import './landing.css';
import { tr } from '../../i18n';
import { StatusPill } from '../../components/ui';

const chapters = ['Check in', 'Follow the queue', 'Verify history'] as const;
const guide = [
  {
    icon: 'ticket',
    label: 'Your digital pass',
    title: 'Check in with one token.',
    copy: 'Choose your hospital and department. Your digital pass keeps your token number and QR code together, ready for reception.',
    steps: [
      'Choose a department',
      'Request your token',
      'Open your digital pass',
    ],
  },
  {
    icon: 'queue',
    label: 'Your queue position',
    title: 'See when it’s your turn.',
    copy: 'Follow your status and see how many people are ahead of you. Wait estimates are approximate ranges and can change as consultations progress.',
    steps: [
      'See how many are ahead',
      'Follow the queue',
      'Watch for your call',
    ],
  },
  {
    icon: 'shield',
    label: 'Your privacy',
    title: 'A record that can be checked.',
    copy: 'Authorized auditors can verify queue events against blockchain commitments. Patient names and contact details stay off-chain.',
    steps: [
      'Record the queue event',
      'Commit a batch of hashes',
      'Check the event against the commitment',
    ],
  },
] as const;
const questions = [
  [
    'Does my token guarantee an appointment time?',
    'No. Your token is subject to hospital rules. The tracker gives an approximate wait range, not an exact consultation time.',
  ],
  [
    'What does the QR code show?',
    'The code identifies a token, not a person. It contains an opaque reference, not your name or phone number. Staff verify identity separately.',
  ],
  [
    'Do I need a crypto wallet?',
    'No. Use your patient account to request a token. The hospital uses the blockchain to verify queue history; patients do not need a wallet or cryptocurrency.',
  ],
] as const;

export function Landing({ signedIn }: { signedIn: boolean }) {
  const [demo, next] = useState(0);
  const [chapter, setChapter] = useState<(typeof chapters)[number]>('Check in');
  const index = chapters.indexOf(chapter),
    entry = guide[index]!;
  return (
    <div className="arrival">
      <section className="arrival-hero" aria-labelledby="arrival-title">
        <div className="arrival-intro">
          <p className="arrival-kicker">
            <span /> Outpatient services
          </p>
          <h1 id="arrival-title">
            {tr('Your visit,')}
            <br />
            <em>{tr('step by step.')}</em>
          </h1>
          <p className="arrival-lead">
            Get your digital token, see your place in line, and know when you’re
            called.
          </p>
          <div className="arrival-actions">
            <Link className="button" to={signedIn ? '/desk' : '/register'}>
              {signedIn ? 'Open my desk' : tr('Create patient account')}{' '}
              <Icon name="arrow" />
            </Link>
            {signedIn ? (
              <a href="#visit-guide">Explore the guide ↓</a>
            ) : (
              <Link to="/login">
                Sign in <span aria-hidden="true">↗</span>
              </Link>
            )}
          </div>
        </div>
        <div className="arrival-studio">
          <div className="studio-label">
            <span className="studio-star">✳</span> MediChain <b>/</b> OP
          </div>
          <div className="studio-orbit" aria-hidden="true" />
          <OrbitChain />
          <button
            className="sample-ticket"
            title="Advance demo token"
            onClick={() => next((demo + 1) % 4)}
          >
            <span>
              <small>DEMO / OUTPATIENT</small>
              <b>GM-014</b>
            </span>
            <span aria-live="polite">
              <StatusPill
                status={['WAITING', 'CALLED', 'COMPLETED', 'VERIFIED'][demo]!}
              />
              <small>
                {
                  ['2 ahead', 'Go to desk', 'Visit closed', 'Proof checked'][
                    demo
                  ]
                }{' '}
                · Next ↗
              </small>
            </span>
          </button>
        </div>
      </section>
      <nav className="arrival-index" aria-label="Explore this page">
        <span>On this page</span>
        <a href="#visit-guide">
          01 <b>Visit guide</b> ↓
        </a>
        <a href="#visit-questions">
          02 <b>Common questions</b> ↓
        </a>
      </nav>
      <section
        className="arrival-guide"
        id="visit-guide"
        aria-labelledby="guide-title"
      >
        <div className="arrival-heading">
          <p className="arrival-kicker">
            <span /> 01 / Visit guide
          </p>
          <h2 id="guide-title">From check-in to call-in.</h2>
        </div>
        <Segments
          label="Explore the outpatient workflow"
          items={chapters}
          value={chapter}
          onChange={setChapter}
        />
        <div className="guide-sheet" key={chapter}>
          <div className="guide-text">
            <p className="guide-label">
              <Icon name={entry.icon} />
              {entry.label}
            </p>
            <h3>{entry.title}</h3>
            <p>{entry.copy}</p>
          </div>
          <div className="guide-stub">
            <p className="stub-heading">
              How it works <span>0{index + 1} / 03</span>
            </p>
            <ol>
              {entry.steps.map((step, i) => (
                <li key={step}>
                  <span>{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
      <section
        className="arrival-faq"
        id="visit-questions"
        aria-labelledby="faq-title"
      >
        <div>
          <p className="arrival-kicker">
            <span /> Privacy by design
          </p>
          <h2>What goes on-chain?</h2>
          <p>
            One digital fingerprint for a batch of events and a random batch ID.
            Your name and contact details stay off-chain. This helps auditors
            check history; it does not change your place in line.
          </p>
        </div>
        <div>
          <div className="arrival-heading">
            <p className="arrival-kicker">
              <span /> 02 / Good to know
            </p>
            <h2 id="faq-title">Before your visit.</h2>
          </div>
          <div>
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
