import { useState } from 'react';
import {
  accountError,
  accountInfo,
  saveWithEmail,
  saveWithGoogle,
  sendPasswordReset,
  signInSavedEmail,
  signInSavedGoogle,
} from '../../data/repo';
import { Field } from './Common';
import { Icon } from './Icon';
import { navigate } from '../router';

const MIN_PASSWORD = 8;

/** Email and password, used both to save an account and to sign in to one. */
function EmailForm({
  submitLabel,
  testId,
  onSubmit,
  withReset,
}: {
  submitLabel: string;
  testId: string;
  onSubmit: (email: string, password: string) => Promise<void>;
  withReset?: boolean;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const e = email.trim();
  // The 8-character minimum is for new passwords only; an existing one goes to Firebase as typed.
  const ready = /.+@.+\..+/.test(e) && (withReset ? password.length > 0 : password.length >= MIN_PASSWORD);

  return (
    <form
      className="account-form"
      onSubmit={async (ev) => {
        ev.preventDefault();
        if (!ready) return;
        setBusy(true);
        setError(null);
        setNote(null);
        try {
          await onSubmit(e, password);
        } catch (err) {
          console.error(err);
          setError(accountError(err) || null);
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field label="Email">
        <input
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(ev) => setEmail(ev.target.value)}
          data-testid={`${testId}-email`}
        />
      </Field>
      <Field label="Password" hint={withReset ? undefined : `At least ${MIN_PASSWORD} characters`}>
        <input
          type="password"
          autoComplete={withReset ? 'current-password' : 'new-password'}
          value={password}
          onChange={(ev) => setPassword(ev.target.value)}
          data-testid={`${testId}-password`}
        />
      </Field>
      <button className="btn btn-primary" type="submit" disabled={!ready || busy} data-testid={`${testId}-submit`}>
        <Icon name="check" />
        {submitLabel}
      </button>
      {withReset && (
        <button
          type="button"
          className="link-btn"
          disabled={busy}
          onClick={async () => {
            setError(null);
            setNote(null);
            if (!/.+@.+\..+/.test(e)) return setError('Type your email above first.');
            try {
              await sendPasswordReset(e);
              setNote(`If ${e} has an account, a reset link is on its way. Check your inbox.`);
            } catch (err) {
              setError(accountError(err) || null);
            }
          }}
          data-testid={`${testId}-reset`}
        >
          Forgot password
        </button>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {note && <p className="small" role="status">{note}</p>}
    </form>
  );
}

function GoogleButton({ label, onClick }: { label: string; onClick: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        className="btn btn-secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await onClick();
          } catch (err) {
            console.error(err);
            setError(accountError(err) || null);
          } finally {
            setBusy(false);
          }
        }}
        data-testid="google"
      >
        <Icon name="link" />
        {label}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

/** The two ways to save, with the reason first. Used on the Team tab and as the last setup step. */
function SaveChoices({ onSaved }: { onSaved: () => void }) {
  const [withEmail, setWithEmail] = useState(false);
  return (
    <>
      <ul className="tips">
        <li>
          <Icon name="notice" />
          Not saved. If this phone is lost or its browser data is cleared, your place on the team is gone.
        </li>
        <li>
          <Icon name="phone" />
          Saved, you can sign in on any phone and keep your name and team.
        </li>
      </ul>
      <GoogleButton
        label="Save with Google"
        onClick={async () => {
          await saveWithGoogle();
          onSaved();
        }}
      />
      {!withEmail ? (
        <button className="btn btn-ghost" onClick={() => setWithEmail(true)} data-testid="save-email-open">
          <Icon name="send" />
          Save with email
        </button>
      ) : (
        <EmailForm
          submitLabel="Save account"
          testId="save"
          onSubmit={async (e, p) => {
            await saveWithEmail(e, p);
            onSaved();
          }}
        />
      )}
    </>
  );
}

/** Team tab: keep your place if this phone is lost or you switch browsers. */
export function SaveAccount({ onSaved }: { onSaved?: () => void }) {
  const [info, setInfo] = useState(accountInfo);
  return (
    <section className="section" id="account" data-testid="account">
      <h2>Your account</h2>
      <div className="panel account-panel">
        {info.saved ? (
          <ul className="tips" data-testid="account-saved">
            <li>
              <Icon name="given" />
              Saved: {info.email}
            </li>
            <li>
              <Icon name="phone" />
              On another phone, choose Sign in on the first screen.
            </li>
          </ul>
        ) : (
          <SaveChoices
            onSaved={() => {
              setInfo(accountInfo());
              onSaved?.();
            }}
          />
        )}
      </div>
    </section>
  );
}

/** Last step of first setup, for a manager. Skippable: Today keeps a notice until it's done. */
export function SaveAccountStep({ onDone }: { onDone: () => void }) {
  return (
    <div className="panel account-panel" data-testid="save-step">
      <SaveChoices onSaved={onDone} />
      <button className="btn btn-ghost" onClick={onDone} data-testid="save-later">
        <Icon name="next" />
        Not now
      </button>
    </div>
  );
}

/** Today, for a manager who hasn't saved: the team lives only on this phone. */
export function SaveNotice() {
  if (accountInfo().saved) return null;
  return (
    <div className="banner banner-warn save-notice" data-testid="save-notice">
      <Icon name="notice" />
      <span>Your care team is only on this phone.</span>
      <button
        className="link-btn"
        onClick={() => {
          navigate('/team');
          setTimeout(() => document.getElementById('account')?.scrollIntoView({ block: 'start' }), 50);
        }}
        data-testid="save-notice-open"
      >
        Save account
      </button>
    </div>
  );
}

/** First screen on a new phone: open a saved account instead of starting over. */
export function SignIn() {
  return (
    <div className="account-panel" data-testid="sign-in">
      <GoogleButton
        label="Sign in with Google"
        onClick={async () => {
          await signInSavedGoogle();
          location.replace('/');
        }}
      />
      <p className="muted small account-or">Or with email</p>
      <EmailForm
        submitLabel="Sign in"
        testId="signin"
        withReset
        onSubmit={async (e, p) => {
          await signInSavedEmail(e, p);
          location.replace('/');
        }}
      />
    </div>
  );
}
