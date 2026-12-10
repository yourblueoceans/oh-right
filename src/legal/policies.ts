/**
 * The two privacy pages, as data so the words can be reviewed in one place.
 *
 * DRAFT for testing, not yet reviewed by a lawyer. Written to the laws that apply to a small
 * caregiver log today (checked 2026-12-10):
 *  - CalOPPA, Bus. & Prof. Code §22575: what we collect, who we share it with, how to review and
 *    change it, how we announce changes, the effective date, how we answer Do Not Track.
 *  - CMIA, Civ. Code §56.06(b), §56.10: an app that keeps medical information for a family may be
 *    treated as a provider, so nothing is disclosed without permission except where the law requires it.
 *  - FTC Health Breach Notification Rule (16 CFR 318, 2024): tell people within 60 days of a breach.
 *  - Washington My Health My Data Act, RCW 19.373: a separate consumer health data policy, linked on
 *    its own from the first screen, holding only what the act asks for.
 * Promise only what the app does now. If the app changes (accounts, email, a new service), change
 * these words in the same pull request and move EFFECTIVE.
 */

export const EFFECTIVE = 'Dec 10, 2026';
export const CONTACT_EMAIL = 'privacy@heyohright.com';
// TODO(operator): the company that runs Oh Right! isn't decided yet (2026-12-10). Until it is,
// the pages say "the Oh Right! team". Put the legal name here and in the two sentences that use it.
export const OPERATOR = 'the Oh Right! team';

const NB = ' ';

export type PolicyBlock = { h: string; p?: string[]; list?: string[]; after?: string[] };
export type Policy = { title: string; intro: string[]; blocks: PolicyBlock[] };

export const PRIVACY: Policy = {
  title: 'Privacy policy',
  intro: [
    `Oh Right! is a shared medicine log for the people caring for a child. It is run by ${OPERATOR} in California. This page says what we keep, who can see it, and how to delete it.`,
  ],
  blocks: [
    {
      h: 'The short version',
      list: [
        'We keep only what your care team enters, so the app can show it to your care team.',
        'We don’t sell or rent your information, and we don’t use it for ads.',
        'There are no ads, no analytics tools and no tracking cookies in the app.',
        'Only members of your care team can see your child’s records.',
        'You can delete your information in the app at any time.',
      ],
    },
    {
      h: 'What we keep',
      p: ['What you or your care team type in:'],
      list: [
        'Your first name or a nickname, and your role (manager or helper).',
        'Your child’s name and the color you picked.',
        'Medicines: name, strength, amount, plan, purpose, expiry month and where it’s kept.',
        'Each dose: who gave it, when, how much, a short note, and any change or undo.',
        'School handoff lists and the feedback you send us.',
      ],
      after: [
        'What the app creates: a random sign-in ID for each browser, the time each record reached our server, whether a dose came from a button, a sticker or a QR code, and invite and sticker codes.',
        'If you save your account: your email address, and with Google, the name and picture on your Google account. Your care team doesn’t see your email.',
        'When you send feedback, we also keep your browser type and screen width so we can fix layout problems.',
        'We don’t collect your phone number, location, contacts, photos or payment details.',
      ],
    },
    {
      h: 'How we use it',
      p: [
        'Only to run Oh Right!: to show records to your care team, keep phones in step, let you sign in again, show the reminders you set up, and fix problems you report.',
        'We don’t use it to build profiles, train AI models or advertise.',
      ],
    },
    {
      h: 'Who can see it',
      list: [
        'Members of your care team. Helpers can’t see invite codes.',
        'Google, as our service provider. Google Firebase stores the records, handles sign-in and serves the app, in the United States. Google sees your IP address when your phone connects.',
        'Anyone the law makes us tell, such as a court order. We’ll let you know unless the law says we can’t.',
      ],
      after: [
        'We don’t give your information to schools, pharmacies, insurers or anyone else. A school handoff list stays in the app; you choose what to show.',
      ],
    },
    {
      h: 'On your phone',
      p: [
        'The app keeps a copy of your care team’s records in this browser so it works without a connection. Clearing this site’s data in your browser removes that copy.',
      ],
    },
    {
      h: 'Cookies and Do Not Track',
      p: [
        'We use browser storage only so the app works. We don’t track you across other sites, so a Do Not Track or Global Privacy Control signal changes nothing: we already treat every visit that way.',
      ],
    },
    {
      h: 'How long we keep it',
      p: [
        'Until you delete it or your care team is deleted. Deleted records leave our database right away. We keep no backups of our own; Google removes deleted data from its own systems within about 180' +
          NB +
          'days.',
      ],
    },
    {
      h: 'Your choices',
      list: [
        'See and change: everything you entered shows in the app, and you can edit names, medicines and plans there.',
        'Leave: Team › Leave this care team removes you from it.',
        'Delete my data: Team › Delete my data removes your name, your place in the care team, this phone’s copy and your account, with its email. Doses you logged are part of the child’s record and stay in the team’s log under the name you gave.',
        'Delete the care team: a manager can delete it with every child, medicine and dose record, for everyone. If you are the only manager, Delete my data does this too.',
        `Or email ${CONTACT_EMAIL} and we’ll do it for you within 45${NB}days. Feedback notes you sent can only be deleted this way.`,
      ],
      after: [
        'We won’t treat you differently for asking. Someone you choose can ask for you if you tell us in writing. If we say no, you can ask us to look again by replying to our answer.',
      ],
    },
    {
      h: 'Children',
      p: [
        'Oh Right! is for adults who care for a child. A child’s information is entered by a parent or caregiver; children shouldn’t use the app themselves. If you think a child gave us information, email us and we’ll delete it.',
      ],
    },
    {
      h: 'Keeping it safe',
      p: [
        'Records travel over encrypted connections and are stored encrypted by Google. Security rules let only your care team’s members read them. No system is perfect: if someone gets your information without permission, we’ll tell you within 60' +
          NB +
          'days and report it to the Federal Trade Commission when the law requires.',
      ],
    },
    {
      h: 'Changes to this page',
      p: [
        'We’ll change the date at the top. If a change affects what we do with your information, we’ll ask you in the app before it applies.',
      ],
    },
    {
      h: 'Contact',
      p: [`Email ${CONTACT_EMAIL}.`],
    },
  ],
};

/** Washington My Health My Data Act, RCW 19.373.020: only what the act asks for, nothing more. */
export const HEALTH_DATA: Policy = {
  title: 'Consumer health data policy',
  intro: [
    `This policy covers health information about a person, as Washington’s My Health My Data Act defines it.`,
  ],
  blocks: [
    {
      h: 'Health data we collect and why',
      list: [
        'Medicines given to a child: name, strength, amount, plan, purpose, expiry and where it’s kept.',
        'Doses: who gave them, when, how much, notes, changes and undos.',
        'The child’s name, linked to those medicines.',
      ],
      after: ['We use it only to show your care team’s medicine log to your care team.'],
    },
    {
      h: 'Where it comes from',
      p: ['Only from the parents and caregivers in your care team, who type it in or tap a medicine sticker.'],
    },
    {
      h: 'Health data we share',
      p: ['All of the health data above, with the members of your care team.'],
    },
    {
      h: 'Who we share it with',
      list: [
        'The members of your care team.',
        'Google, our service provider, which stores it and serves the app.',
      ],
      after: ['We don’t sell health data, and we have no affiliates.'],
    },
    {
      h: 'Your rights and how to use them',
      list: [
        'Ask whether we have your health data, see it, and get the list of everyone we shared it with.',
        'Take back your consent.',
        'Have it deleted, including from any backup.',
      ],
      after: [
        'You can delete it yourself in the app: Team › Delete my data, or Delete this care team for a manager.',
        `Or email ${CONTACT_EMAIL}. We answer within 45${NB}days, or tell you why we need 45 more. If we say no, reply to ask us to look again; we answer that within 45${NB}days. If you still disagree, you can contact the Washington State Attorney General.`,
      ],
    },
  ],
};
