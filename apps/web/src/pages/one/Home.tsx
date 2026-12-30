import {
  AlertCircle,
  ArrowRight,
  Mic,
  Plus,
  Stethoscope,
  Ticket,
} from 'lucide-react';
import './one.css';

export function Home() {
  return (
    <div className="kiosk homePage">
      <header>
        <strong>
          <span className="brandMark" aria-hidden="true">
            <Plus size={22} />
          </span>
          MediChain OP
        </strong>
        <a className="headerLink" href="/doctor/login">
          <Stethoscope size={18} aria-hidden="true" />
          Doctor Login
        </a>
      </header>
      <main className="homeMain">
        <p className="overline">Outpatient Kiosk</p>
        <h1>MediChain OP</h1>
        <p className="homeLead">
          Voice and touch outpatient check-in with live queue tickets and
          tamper-evident visit records.
        </p>
        <a className="primary start homeCta" href="/kiosk">
          Patient Check-in
          <ArrowRight size={24} aria-hidden="true" />
        </a>
        <section className="howItWorks" aria-label="How it works">
          <h2>How it works</h2>
          <div className="howGrid">
            <div className="howCard">
              <span className="howIcon" aria-hidden="true">
                <Mic size={26} />
              </span>
              <strong>1. Speak</strong>
              <p>Choose your language and tell us your problem by voice or touch.</p>
            </div>
            <div className="howCard">
              <span className="howIcon" aria-hidden="true">
                <Ticket size={26} />
              </span>
              <strong>2. Get ticket</strong>
              <p>Receive your QR queue ticket and approximate waiting time.</p>
            </div>
            <div className="howCard">
              <span className="howIcon" aria-hidden="true">
                <Stethoscope size={26} />
              </span>
              <strong>3. See doctor</strong>
              <p>The doctor reviews your details and saves your visit history.</p>
            </div>
          </div>
        </section>
        <p className="demoNotice" role="note">
          <AlertCircle size={18} aria-hidden="true" />
          Demo only. Do not enter real patient information.
        </p>
      </main>
    </div>
  );
}
