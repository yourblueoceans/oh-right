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
  const ready = /.+@.+\..+/.test(e) && password.length >= MIN_PASSWORD;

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
      <Field label="Password" hint={`At least ${MIN_PASSWORD} characters`}>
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

/** Team tab: keep your place if this phone is lost or you switch browsers. */
export function SaveAccount() {
  const [info, setInfo] = useState(accountInfo);
  const [withEmail, setWithEmail] = useState(false);
  const refresh = () => setInfo(accountInfo());

  return (
    <section className="section" data-testid="account">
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
                refresh();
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
                  refresh();
                }}
              />
            )}
          </>
        )}
      </div>
    </section>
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
