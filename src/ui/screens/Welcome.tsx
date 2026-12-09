import { useState } from 'react';
import { createGroup } from '../../data/repo';
import type { Caregiver } from '../../domain/types';
import { BrandMark, DisclaimerCheck, DisclaimerText, Field, errorCode } from '../components/Common';
import { navigate } from '../router';
import { Icon } from '../components/Icon';
import heroUrl from '../../assets/welcome/hero.webp';
import stickerUrl from '../../assets/welcome/sticker.webp';

export function Welcome({ caregiver }: { caregiver: Caregiver | null }) {
  const [step, setStep] = useState<'intro' | 'form'>('intro');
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
        <WelcomeHero />
        <h1>Who gave the last dose?</h1>
        <p className="lead">One shared medicine log for everyone caring for your child. No more texting at 3{'\u00a0'}AM.</p>
        <WelcomeDemo />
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
          <p className="muted small">Got an invite link? Open it on this phone to join instead.</p>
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
 * The cover: a pharmacy bottle with our green sticker and a dosing cup, rendered in 3D from
 * art/welcome-scene (our own scene, so no license to track). The sticker is a separate patch that
 * presses onto the label once on arrival; under reduced motion it is simply there.
 */
function WelcomeHero() {
  return (
    <div className="welcome-hero">
      <BrandMark />
      <div className="hero-art" aria-hidden>
        <img className="hero-img" src={heroUrl} alt="" width={1078} height={920} decoding="async" fetchPriority="high" />
        <img className="hero-sticker" src={stickerUrl} alt="" width={200} height={200} decoding="async" />
      </div>
    </div>
  );
}

/**
 * What you get, told once in about three seconds: Dan presses once on his phone, and a moment
 * later the dose lands on yours. The one place the app plays on its own, because nobody is
 * waiting on an answer yet. With reduced motion, both phones simply show the result.
 */
function WelcomeDemo() {
  return (
    <figure className="demo" aria-label="Example: Dan marks Children's Tylenol as given on his phone, and it shows on yours as given just now by Dan.">
      <div className="demo-phones" aria-hidden>
        <div className="demo-col">
          <p className="demo-whose">
            <span className="chip chip-1">D</span>
            Dan's phone
          </p>
          <div className="demo-phone demo-theirs">
            <p className="demo-med">Children's Tylenol</p>
            <p className="demo-dose">5{'\u00a0'}mL</p>
            <div className="demo-swap demo-press">
              <span className="demo-btn demo-before">Mark as given</span>
              <span className="demo-btn demo-after">
                <Icon name="check" />
                Given
              </span>
              <span className="demo-tap" />
            </div>
          </div>
        </div>
        <div className="demo-col">
          <p className="demo-whose">
            <span className="chip chip-3">E</span>
            Your phone
          </p>
          <div className="demo-phone demo-yours">
            <p className="demo-k">Last given</p>
            <div className="demo-swap demo-land">
              <div className="demo-before">
                <span className="demo-ago">
                  <span className="nw">4h 10m</span> ago
                </span>
                <span className="demo-who">
                  <span className="chip chip-3">E</span>
                  <span>
                    <span className="who-name">Esther</span>
                    <br />
                    11:50 PM
                  </span>
                </span>
              </div>
              <div className="demo-after">
                <span className="demo-ago">
                  Just now <Icon name="check" className="demo-check" />
                </span>
                <span className="demo-who">
                  <span className="chip chip-1">D</span>
                  <span>
                    <span className="who-name">Dan</span>
                    <br />
                    4:00 AM
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="muted small">Dan presses once on his phone. It shows on yours in seconds.</figcaption>
    </figure>
  );
}
