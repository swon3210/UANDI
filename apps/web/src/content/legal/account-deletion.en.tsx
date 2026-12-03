import Link from 'next/link';
import { Trash2, Mail } from 'lucide-react';
import { CONTACT_EMAIL } from './operator';
import type { LegalDocument } from './types';

/** 한국어 원문(account-deletion.ko.tsx)의 번역. 원문을 고치면 이 파일도 같이 고친다 */
function AccountDeletionBody() {
  return (
    <>
      <p className="mt-2">
        Users of Malang Budget (the &lsquo;Service&rsquo;) can request deletion of their account and
        personal information at any time. Use whichever method below is convenient for you.
      </p>

      <h2 className="mt-8 text-lg font-semibold">Option 1. Delete it in the app (recommended)</h2>
      <p>While signed in to the app, you can delete your account yourself as follows.</p>
      <ol className="list-decimal pl-5 space-y-1">
        <li>Open the Malang Budget app and sign in</li>
        <li>
          Tap your profile photo at the top right → <strong>Settings</strong> →{' '}
          <strong>Account</strong>
        </li>
        <li>
          Choose <strong>Delete account</strong> at the bottom of the screen and follow the
          instructions
        </li>
        <li>
          If you haven&rsquo;t created a couple space yet, use <strong>Delete account</strong> at
          the bottom of the first (getting started) screen
        </li>
      </ol>

      <p className="text-sm text-muted-foreground">
        If you signed up with an Apple account, you&rsquo;ll be asked to sign in with Apple once
        more during deletion. This is so the app can also be disconnected from your Apple account.
      </p>

      <h2 className="mt-8 text-lg font-semibold">Option 2. Request deletion by email</h2>
      <p>
        If you can&rsquo;t access the app (for example, you deleted it or can&rsquo;t sign in),
        request deletion at the email below. We will process it after confirming your identity.
      </p>
      <p className="flex items-center gap-1.5">
        <Mail size={16} className="text-primary" />
        <a className="font-medium underline" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
      </p>
      <p className="text-sm text-muted-foreground">
        Including the Google or Apple account email you signed up with helps us process it faster.
      </p>
      <p className="text-sm text-muted-foreground">
        If you signed up with an Apple account and request deletion by email, the connection to your
        Apple account may remain. You can disconnect it yourself on your iPhone under Settings →
        your name → Sign-In &amp; Security → Sign in with Apple, by selecting Malang Budget (menu
        names may differ slightly by iOS version).
      </p>

      <h2 className="mt-8 text-lg font-semibold">Data that is deleted</h2>
      <p>When you request account deletion, the following information is deleted without delay.</p>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          Google or Apple account information (email, name, profile photo URL, unique account
          identifier)
        </li>
        <li>Your account information, such as your member profile</li>
        <li>Authentication (sign-in) account and session information</li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">Data that may be kept</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          <strong>Content created together as a couple</strong> (shared photos, budget entries,
          etc.) may remain, to the extent it doesn&rsquo;t affect your partner&rsquo;s use, so that
          your connected partner can keep using it. It is destroyed when your partner also deletes
          their account or requests deletion of that content.
        </li>
        <li>
          Information that must be retained by law is stored separately for the legally required
          period and then destroyed.
        </li>
        <li>
          Transaction statement images attached for budget review are deleted as soon as the review
          is completed, and are also destroyed when you delete them yourself or delete your account.
        </li>
      </ul>

      <p className="mt-8 flex items-center gap-1.5 text-sm text-muted-foreground">
        <Trash2 size={14} />
        See the{' '}
        <Link href="/privacy" className="underline">
          Privacy Policy
        </Link>{' '}
        for details.
      </p>
    </>
  );
}

export const accountDeletionEn: LegalDocument = {
  title: 'Account and data deletion',
  description: 'How to delete your Malang Budget account and data.',
  Body: AccountDeletionBody,
};
