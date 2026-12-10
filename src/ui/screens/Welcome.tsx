import { useState } from 'react';
import { createGroup } from '../../data/repo';
import type { Caregiver } from '../../domain/types';
import { BrandMark, DisclaimerCheck, DisclaimerText, Field, errorCode } from '../components/Common';
import { navigate } from '../router';
import { Icon } from '../components/Icon';
import { PolicyLinks } from './Policy';
import { SignIn } from '../components/Account';

export function Welcome({ caregiver }: { caregiver: Caregiver | null }) {
  const [step, setStep] = useState<'intro' | 'form' | 'signin'>('intro');
  const [ok, setOk] = useState(false);
  const [name, setName] = useState(caregiver?.display_name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();

  async function create() {
    setBusy(true);
    setError(null);
    try {
      await createGroup({ displayName: trimmed, groupName: 'Our care team', caregiverExists: !!caregiver });
      navigate('/setup', { replace: true });
    } catch (e) {
      console.error(e);
      setError(`Couldn't create the care team. Check your connection and try again. (${errorCode(e)})`);
    } finally {
      setBusy(false);
    }
  }

  if (step === 'intro') {
    return (
      <main className="page welcome">
        <section className="welcome-hero">
          <BrandMark />
          <h1>Who gave the last dose?</h1>
          <p className="lead">One shared medicine log for everyone caring for your child. No more texting at 3{'\u00a0'}AM.</p>
          <WelcomeDemo />
        </section>
        <ol className="steps" aria-label="How it works">
          <li>
            <span className="step-ic">
              <Icon name="nfc" />
            </span>
            Tap the sticker on the bottle
          </li>
          <li>
            <span className="step-ic">
              <Icon name="given" />
            </span>
            Check the dose, press once
          </li>
          <li>
            <span className="step-ic">
              <Icon name="team" />
            </span>
            Everyone else sees it in seconds
          </li>
        </ol>
        <p className="muted small">Oh Right! is a log, not medical advice. You'll read the full notice on the next step.</p>
        <div className="welcome-cta">
          <button className="btn btn-primary btn-lg" onClick={() => setStep('form')} data-testid="start">
            <Icon name="next" />
            Start a care team
          </button>
          <button className="btn btn-secondary btn-lg" onClick={() => setStep('signin')} data-testid="open-sign-in">
            <Icon name="phone" />
            Sign in
          </button>
          <p className="muted small">Got an invite link? Open it on this phone to join instead.</p>
          <PolicyLinks className="welcome-policy" />
        </div>
      </main>
    );
  }

  if (step === 'signin') {
    return (
      <main className="page">
        <header className="header">
          <button className="icon-btn" aria-label="Back" onClick={() => setStep('intro')}>
            <Icon name="back" />
          </button>
          <span className="header-title">Sign in</span>
        </header>
        <h1>Sign in</h1>
        <div className="panel">
          <SignIn />
        </div>
      </main>
    );
  }

  return (
    <main className="page">
      <header className="header">
        <button className="icon-btn" aria-label="Back" onClick={() => setStep('intro')}>
          <Icon name="back" />
        </button>
        <span className="header-title">Start a care team</span>
      </header>
      <h1>Before you start</h1>
      <p className="muted">Please read this notice before you start.</p>
      <DisclaimerText />
      <DisclaimerCheck checked={ok} onChange={setOk} />
      <Field label="Your name" hint="This is what others in your care team will see. For example, Sam, Grandma or Rosa.">
        <input
          value={name}
          maxLength={20}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          autoComplete="given-name"
          data-testid="name-input"
        />
      </Field>
      {error && <p className="error">{error}</p>}
      <div style={{ marginTop: 16 }}>
        <button className="btn btn-primary btn-lg" disabled={!ok || !trimmed || busy} onClick={create} data-testid="create-group">
          <Icon name="next" />
          Create a care team
        </button>
      </div>
    </main>
  );
}

/**
 * What you get, told once in about three seconds: Dan presses once on his phone, and a moment
 * later the dose lands on yours. The one place the app plays on its own, because nobody is
 * waiting on an answer yet. With reduced motion, both phones simply show the result.
 */
function WelcomeDemo() {
  return (
    <figure className="demo" aria-label="Example: Dan marks Amoxicillin as given on his phone, and your phone shows it given just now by Dan, next at 12:00 PM.">
      <div className="stack" aria-hidden>
        <div className="stk-card stk-theirs demo-theirs">
          <p className="stk-whose">
            <span className="chip chip-1">D</span>
            Dan's phone
          </p>
          <div className="stk-row">
            <span className="med-ic stk-mark">
              <Icon name="liquid" />
            </span>
            <span className="stk-name">
              <span className="stk-med">Amoxicillin</span>
              <span className="stk-dose">5{'\u00a0'}mL</span>
            </span>
          </div>
          <div className="demo-swap demo-press stk-press">
            <span className="demo-btn demo-before">Mark as given</span>
            <span className="demo-btn demo-after">
              <Icon name="check" />
              Given
            </span>
            <span className="demo-tap" />
          </div>
        </div>
        <div className="stk-card stk-yours demo-yours">
          <p className="stk-whose">
            <span className="chip chip-3">E</span>
            Your phone
          </p>
          <ol className="now-line">
            <li className="now-step now-done">
              <span className="now-track stk-track" />
              <span className="now-dot">
                <Icon name="check" />
              </span>
              <div className="now-body">
                <p className="now-k">Last given</p>
                <div className="demo-swap demo-land">
                  <div className="demo-before">
                    <span className="demo-ago">
                      <span className="nw">4h 10m</span> ago
                    </span>
                    <span className="demo-who">
                      <span className="chip chip-3">E</span>
                      <span className="who-name">Esther</span>
                      <span>11:50 PM</span>
                    </span>
                  </div>
                  <div className="demo-after">
                    <span className="demo-ago">
                      Just now <Icon name="check" className="demo-check" />
                    </span>
                    <span className="demo-who">
                      <span className="chip chip-1">D</span>
                      <span className="who-name">Dan</span>
                      <span>4:00 AM</span>
                    </span>
                  </div>
                </div>
              </div>
            </li>
            <li className="now-step now-next">
              <span className="now-dot">
                <Icon name="today" />
              </span>
              <div className="now-body">
                <p className="now-k">Next</p>
                <div className="demo-swap demo-next">
                  <p className="now-when demo-before">7:50 AM</p>
                  <p className="now-when demo-after">12:00 PM</p>
                </div>
                <p className="stk-for">Amoxicillin</p>
              </div>
            </li>
          </ol>
        </div>
      </div>
      <figcaption className="small">Dan presses once on his phone. It shows on yours in seconds.</figcaption>
    </figure>
  );
}
