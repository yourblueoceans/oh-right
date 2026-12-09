import { useState } from 'react';
import { useDialog, useExit, useSheetDismiss } from '../hooks';
import { Icon, type IconName } from './Icon';

export type HelpTab = 'today' | 'medicines' | 'history' | 'team';

type Step = { icon: IconName; text: string };

/**
 * One short "how it works" per tab: a picture and one plain line per step, so a sitter who reads
 * English as a second language, or a grandparent, can follow it. No manual page: people look for
 * help at the moment they're stuck, on the screen they're on.
 */
const STEPS: Record<HelpTab, { title: string; steps: Step[] }> = {
  today: {
    title: 'Today',
    steps: [
      { icon: 'log', text: 'Gave a medicine? Press Log dose on its card.' },
      { icon: 'given', text: 'Check the amount, then press Mark as given.' },
      { icon: 'phone', text: 'Everyone on the care team sees it in seconds.' },
      { icon: 'undo', text: 'Wrong tap? A manager can undo it under Today’s records.' },
    ],
  },
  medicines: {
    title: 'Medicines',
    steps: [
      { icon: 'add', text: 'Add a medicine once: name, amount, how often.' },
      { icon: 'place', text: 'Say where it’s kept and when it expires.' },
      { icon: 'nfc', text: 'Add a sticker. Tapping it opens that medicine.' },
      { icon: 'school', text: 'School handoff shows what the school got from you.' },
    ],
  },
  history: {
    title: 'History',
    steps: [
      { icon: 'history', text: 'Every dose, by day: what, when and who.' },
      { icon: 'fold', text: 'Tap a medicine or a day to open it.' },
      { icon: 'print', text: 'Print it or save a PDF for the doctor or school.' },
    ],
  },
  team: {
    title: 'Team',
    steps: [
      { icon: 'invite', text: 'Invite someone with a link. They don’t need an account.' },
      { icon: 'manager', text: 'Managers change medicines and the team.' },
      { icon: 'helper', text: 'Helpers log doses and see who gave what.' },
      { icon: 'phone', text: 'New phone? Move to it from here.' },
    ],
  },
};

export function HowItWorksButton({ tab }: { tab: HelpTab }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="help-btn"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        data-testid={`help-${tab}`}
      >
        <Icon name="help" />
        <span>How it works</span>
      </button>
      {open && <HowItWorksSheet tab={tab} onDone={() => setOpen(false)} />}
    </>
  );
}

function HowItWorksSheet({ tab, onDone }: { tab: HelpTab; onDone: () => void }) {
  const [closing, close] = useExit(onDone);
  const sheetRef = useDialog<HTMLDivElement>(close);
  useSheetDismiss(sheetRef, close);
  const { title, steps } = STEPS[tab];
  return (
    <div className="sheet-backdrop" data-state={closing ? 'closing' : 'open'} role="dialog" aria-modal="true" aria-labelledby="help-title">
      <div className="sheet" ref={sheetRef} tabIndex={-1} data-testid="help-sheet">
        <p className="sheet-kicker">How it works</p>
        <h2 className="sheet-title" id="help-title">{title}</h2>
        <ol className="help-steps">
          {steps.map((s, i) => (
            <li key={i} className="help-step" style={{ ['--n' as string]: i }}>
              <span className="help-pic" aria-hidden>
                <Icon name={s.icon} draw />
                <span className="help-n">{i + 1}</span>
              </span>
              <span className="help-text">{s.text}</span>
            </li>
          ))}
        </ol>
        <div className="sheet-actions">
          <button className="btn btn-primary btn-lg" onClick={close} data-testid="help-done">
            <Icon name="check" />
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
