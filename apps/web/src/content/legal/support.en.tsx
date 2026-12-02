import type { ReactNode } from 'react';
import Link from 'next/link';
import { Mail, HelpCircle, Clock } from 'lucide-react';
import { CONTACT_EMAIL, OPERATOR_NAME } from './operator';
import type { LegalDocument } from './types';

/** 한국어 원문(support.ko.tsx)의 번역. 원문을 고치면 이 파일도 같이 고친다 */
const FAQS: { question: string; answer: ReactNode }[] = [
  {
    question: 'How do we connect as a couple?',
    answer: (
      <>
        One of you creates an <strong>invite code</strong> in the app and shares it, and when the
        other person enters the code, the two accounts are connected as a couple. After that you can
        use the content of your shared home space, such as the budget and photos, together.
      </>
    ),
  },
  {
    question: "I can't sign in.",
    answer: (
      <>
        Malang Budget supports signing in with a <strong>Google or Apple account</strong>. If
        sign-in keeps failing, update the app to the latest version and try again. If that
        doesn&rsquo;t help, tell us the device you&rsquo;re using and the email of the account you
        signed up with, and we&rsquo;ll help you as soon as possible.
      </>
    ),
  },
  {
    question: 'Can my partner see the budget entries and photos I add?',
    answer: (
      <>
        Yes. Content in your shared home space (budget and gallery) is designed to be{' '}
        <strong>owned and viewed jointly</strong> by the couple, so you can view and manage it with
        your connected partner. The investment space (forex, investments, savings, etc.), on the
        other hand, is personal, and only a combined summary is shown on the couple dashboard.
      </>
    ),
  },
  {
    question: 'Are the transaction statement images I attach for budget review safe?',
    answer: (
      <>
        Card or bank transaction statement images attached in the budget review (settlement) feature
        are used only to recognize (OCR) and analyze entries, and are{' '}
        <strong>deleted as soon as the review is completed</strong>. See the{' '}
        <Link href="/privacy" className="text-primary underline">
          Privacy Policy
        </Link>{' '}
        for details.
      </>
    ),
  },
  {
    question: 'Is the app free?',
    answer: <>Yes, the basic features of Malang Budget are free to use.</>,
  },
  {
    question: 'I want to delete my account and data.',
    answer: (
      <>
        You can delete your account yourself in the app settings or request deletion by email. See{' '}
        <Link href="/account-deletion" className="text-primary underline">
          Account and data deletion
        </Link>{' '}
        for the steps and what data is deleted.
      </>
    ),
  },
];

function SupportBody() {
  return (
    <>
      <p className="mt-2">
        If you have any questions or run into problems while using Malang Budget (the
        &lsquo;Service&rsquo;), please contact us anytime. The information below can help.
      </p>

      <h2 className="mt-8 text-lg font-semibold">Contact us</h2>
      <p>
        Send all inquiries, including questions about using the Service, bug reports, and
        suggestions, to the email below.
      </p>
      <p className="flex items-center gap-1.5">
        <Mail size={16} className="text-primary" />
        <a className="font-medium underline" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
      </p>
      <p className="text-sm text-muted-foreground">
        We can help you faster if you include the device you&rsquo;re using (e.g. iPhone 15, iOS
        18), the email of the account you signed up with, and what happened.
      </p>

      <p className="mt-4 flex items-center gap-1.5 text-sm text-muted-foreground">
        <Clock size={14} />
        We reply within 2–3 business days.
      </p>

      <h2 className="mt-8 flex items-center gap-1.5 text-lg font-semibold">
        <HelpCircle size={18} className="text-primary" />
        Frequently asked questions
      </h2>
      <div className="mt-2 space-y-5">
        {FAQS.map((faq) => (
          <div key={faq.question}>
            <h3 className="font-semibold">Q. {faq.question}</h3>
            <p className="mt-1">{faq.answer}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-8 text-lg font-semibold">Related</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          <Link href="/privacy" className="text-primary underline">
            Privacy Policy
          </Link>
        </li>
        <li>
          <Link href="/account-deletion" className="text-primary underline">
            Account and data deletion
          </Link>
        </li>
      </ul>

      <p className="mt-8 text-sm text-muted-foreground">Operator: {OPERATOR_NAME}</p>
    </>
  );
}

export const supportEn: LegalDocument = {
  title: 'Support',
  description:
    'Get help with questions or problems while using Malang Budget. Find out how to contact us and read frequently asked questions.',
  Body: SupportBody,
};
