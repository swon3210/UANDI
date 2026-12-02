import { CONTACT_EMAIL, OPERATOR_NAME } from './operator';
import type { LegalDocument } from './types';

const EFFECTIVE_DATE = 'November 15, 2026';

/** 한국어 원문(privacy.ko.tsx)의 번역. 원문을 고치면 이 파일도 같이 고친다 */
function PrivacyPolicyBody() {
  return (
    <>
      <p className="text-sm text-muted-foreground">Effective date: {EFFECTIVE_DATE}</p>

      <p className="mt-4">
        The operator of Malang Budget (the &lsquo;Service&rsquo;) values your personal information
        and complies with applicable Korean laws, including the Personal Information Protection Act
        and the Act on Promotion of Information and Communications Network Utilization and
        Information Protection. This Privacy Policy explains what information the Service collects,
        why it is used, and what rights you can exercise.
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        This English version is provided for convenience. If it differs from the Korean version, the
        Korean version prevails.
      </p>

      <h2 className="mt-8 text-lg font-semibold">
        1. Personal information we collect and how we collect it
      </h2>

      <h3 className="mt-4 font-semibold">A. When you sign up and sign in</h3>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          <strong>If you sign in with a Google account</strong>: email address, name, profile photo
          URL, and a unique account identifier (uid)
        </li>
        <li>
          <strong>If you sign in with an Apple account</strong>: email address, name, and a unique
          account identifier (uid). If you choose &lsquo;Hide My Email&rsquo; on the Apple sign-in
          screen, the relay email address issued by Apple is collected instead of your real one.
        </li>
        <li>
          <strong>How it is collected</strong>: automatically, within the scope you agree to when
          signing in with Google or Apple
        </li>
        <li>
          The Service does not use any sign-in method other than Google and Apple sign-in (such as
          email/password or phone number) and does not store passwords or other credentials itself.
        </li>
      </ul>

      <h3 className="mt-4 font-semibold">B. While you use the Service</h3>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          <strong>Couple connection information</strong>: couple identifier, invite code, and the
          identifiers of the couple&rsquo;s members
        </li>
        <li>
          <strong>Photos and folders</strong>: original photos you upload, thumbnails, captions,
          tags, folder names, the date taken and uploaded, and image size (width/height in pixels)
        </li>
        <li>
          <strong>Budget information</strong>: transaction amounts, categories, memos, transaction
          dates, and the identifier of the person who entered them
        </li>
        <li>
          <strong>Transaction statement images for budget review</strong>: screenshots of card or
          bank transaction statements that you attach yourself in the budget review (settlement)
          feature. These images may contain financial transaction information such as merchant
          names, amounts, transaction times, and partially masked card or account numbers. They are
          processed only to recognize (OCR) and analyze entries, and are deleted as soon as the
          review is completed (see Sections 3 and 6 below).
        </li>
        <li>
          <strong>Send feedback</strong>: the feedback or error details you submit through
          &ldquo;Send feedback&rdquo;, an email address for replies (optional), an attached
          screenshot (optional), and device and app information at the time of submission (usage
          environment, browser information, app version, screen size, and the path of the screen you
          were on)
        </li>
        <li>
          <strong>Push notification token</strong>: a device token (FCM token) issued when you agree
          to receive push notifications
        </li>
      </ul>

      <h3 className="mt-4 font-semibold">C. Information collected automatically</h3>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          Authentication session cookie (<code>uandi-auth</code>) — identifies your sign-in status
          and whether you are connected as a couple
        </li>
        <li>
          Access logs, error logs, IP address, and browser/device information (OS, app version)
          generated while you use the Service
        </li>
        <li>
          <strong>Service usage records</strong>: screens visited, whether key features were used
          (sign-up, couple connection, the number of budget entries added and how they were added,
          annual goal creation, feedback submissions and their type), usage environment (web,
          Android, iOS), the Service&rsquo;s internal member identifier (uid), and analytics cookies
          and device identifiers — collected through Google Analytics. Budget amounts, memos,
          category names, photos, email addresses, names, and similar information are not sent for
          analytics.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">2. Purposes of processing</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>Identifying members and keeping you signed in</li>
        <li>Providing couple connection (issuing and verifying invite codes)</li>
        <li>Providing core features such as the photo gallery and budget</li>
        <li>
          Providing AI-powered features (automatic budget categorization, tag suggestions, spending
          analysis, and automatic recognition (OCR) and entry extraction from transaction statement
          images attached during review)
        </li>
        <li>Sending push notifications (only if you have agreed)</li>
        <li>Operating the Service, handling errors, and responding to security threats</li>
        <li>Analyzing usage statistics and improving features</li>
        <li>
          Responding to inquiries, and checking errors reported through Send feedback to improve the
          Service
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">3. Retention period</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>Information is kept while you use the Service or until you delete your account.</li>
        <li>
          <strong>Transaction statement images for budget review</strong> are deleted from file
          storage (Storage) as soon as the review for that month is completed. Images left behind
          because a review was never completed are deleted automatically within 30 days at most, and
          are also destroyed when you delete them yourself or delete your account. Budget entries
          (text) extracted by recognition (OCR) are kept as regular budget information only if you
          confirm saving them.
        </li>
        <li>
          <strong>Feedback records</strong> (content, reply email, screenshot, device information)
          are kept for one year from receipt to handle inquiries and check errors, and then
          destroyed. They are kept for the same period even if you delete your account.
        </li>
        <li>
          When you delete your account, your account information is destroyed without delay.
          However, content used together with your connected partner (photos, budget, etc.) is
          handled in a way that does not affect your partner&rsquo;s use (see Section 7 below).
        </li>
        <li>
          Where retention is required by law, information is stored separately for the required
          period and then destroyed. Under the Protection of Communications Secrets Act, records of
          visits to the Service may be kept for up to 3 months.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">
        4. Provision to third parties and outsourcing of processing
      </h2>
      <p>
        The Service does not provide your personal information to third parties without your
        consent, except in the following cases.
      </p>
      <ul className="list-disc pl-5 space-y-1">
        <li>When you have given prior consent</li>
        <li>When required by law or by a lawful request from an investigative agency</li>
      </ul>

      <p className="mt-3">
        To provide the Service reliably, we outsource the processing of personal information as
        follows.
      </p>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm border border-border">
          <thead className="bg-muted">
            <tr>
              <th className="px-3 py-2 text-left border-b border-border">Processor</th>
              <th className="px-3 py-2 text-left border-b border-border">Outsourced tasks</th>
              <th className="px-3 py-2 text-left border-b border-border">Location</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="px-3 py-2 border-b border-border">Google LLC (Firebase)</td>
              <td className="px-3 py-2 border-b border-border">
                Authentication, database (Firestore), file storage (Storage), push notifications
                (FCM), usage analytics (Google Analytics)
              </td>
              <td className="px-3 py-2 border-b border-border">
                Google Cloud regions in the United States, Asia, and elsewhere
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 border-b border-border">Vercel Inc.</td>
              <td className="px-3 py-2 border-b border-border">Web hosting and content delivery</td>
              <td className="px-3 py-2 border-b border-border">United States</td>
            </tr>
            <tr>
              <td className="px-3 py-2">OpenAI, L.L.C.</td>
              <td className="px-3 py-2">
                AI-powered budget categorization, tag suggestions, spending analysis, and automatic
                recognition (OCR) and entry extraction from transaction statement images attached
                during review
              </td>
              <td className="px-3 py-2">United States</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p className="mt-3">
        These processors handle only the minimum information needed for the outsourced tasks, and
        the information is managed securely under each company&rsquo;s terms and privacy policies.
        For the OpenAI API, the operator sends budget text (budget items, analysis requests, etc.)
        together with <strong>transaction statement images you attach in the review feature</strong>{' '}
        for automatic recognition (OCR) and analysis. Under OpenAI&rsquo;s policies, API call data
        is not used to train models.
      </p>

      <h2 className="mt-8 text-lg font-semibold">5. Transfers outside Korea</h2>
      <p>
        The Service processes personal information using infrastructure operated by overseas
        companies such as Google Cloud, Vercel, and OpenAI. By using the Service, you are deemed to
        consent to these international transfers.
      </p>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          <strong>Destination countries</strong>: the United States, some regions in Asia, and
          others
        </li>
        <li>
          <strong>Purpose</strong>: operating cloud infrastructure, AI processing, and web hosting
        </li>
        <li>
          <strong>Items transferred</strong>: the personal information listed in Section 1
        </li>
        <li>
          <strong>Method</strong>: network transmission over encrypted HTTPS (TLS)
        </li>
        <li>
          <strong>Retention period</strong>: same as Section 3
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">6. Personal information in AI features</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          The Service provides AI-powered features such as automatic budget categorization, tag
          suggestions, and spending analysis, and may send parts of the budget text you enter to the
          OpenAI API for this purpose.
        </li>
        <li>
          When you attach card or bank transaction statement images in the budget review
          (settlement) feature, the images are sent to the OpenAI API to automatically recognize
          (OCR) and categorize the entries they contain. The images are used only to extract and
          analyze entries, and are deleted from the Service&rsquo;s file storage as soon as the
          review is completed.
        </li>
        <li>
          Under OpenAI&rsquo;s policies, data sent through API calls (text and images) is not used
          to train models, and OpenAI also deletes it after a certain period.
        </li>
        <li>
          Transaction statement images may contain financial transaction information such as
          merchant names, amounts, and partially masked card or account numbers. The Service does
          not use this information for any purpose other than the stated purpose of budget review.
          The Service does not collect unique identifiers such as resident registration numbers, and
          we recommend that you take care not to expose sensitive information that the review does
          not need.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">7. Sharing between couple members</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          <strong>What is shared</strong>: once a couple connection is complete, photos (originals,
          thumbnails, captions, tags, folders) and budget entries (amounts, categories, memos,
          transaction dates) uploaded or entered by either member, as well as transaction statement
          images attached until a review is completed, are shared between the couple&rsquo;s
          members.
        </li>
        <li>
          <strong>Access restriction</strong>: shared information can be accessed only by members of
          the same couple, enforced by Firestore security rules.
        </li>
        <li>
          <strong>Deemed consent</strong>: a couple connection is made with the mutual consent of
          both members (entering the invite code), and connecting is deemed consent to the sharing
          described in this section.
        </li>
        <li>
          <strong>On account deletion</strong>: when you delete your account, your account
          information is destroyed, but content created together as a couple may be kept so that
          your partner can continue using the Service normally.
        </li>
        <li>
          <strong>Disclaimer</strong>: the operator is not responsible if your partner captures or
          copies shared information and leaks it outside the Service.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">8. Your rights and how to exercise them</h2>
      <p>You can exercise the following rights.</p>
      <ul className="list-disc pl-5 space-y-1">
        <li>Request access to your personal information</li>
        <li>Request correction or deletion of your personal information</li>
        <li>Request suspension of processing</li>
        <li>Delete your account (delete your personal information)</li>
      </ul>
      <p className="mt-3">
        <strong>How to exercise them</strong>:
      </p>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          You can delete your account yourself in the app under{' '}
          <strong>Settings &gt; Account &gt; Delete account</strong>. Your account information is
          deleted immediately.
        </li>
        <li>
          Other requests for access, correction, or suspension of processing can be made by email
          (see Section 14 below), and the operator will reply within a reasonable period after
          receiving the request.
        </li>
        <li>You can turn off push notifications at any time in your device settings.</li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">9. Destruction procedure and method</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          Personal information whose purpose has been fulfilled, for example through account
          deletion or the end of the Service, is destroyed without delay. Where retention is
          required by law, it is stored in a separate database and then destroyed.
        </li>
        <li>
          Information in electronic files is permanently deleted in a way that cannot be recovered,
          and paper documents are shredded or incinerated.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">10. Security measures</h2>

      <h3 className="mt-3 font-semibold">A. Technical measures</h3>
      <ul className="list-disc pl-5 space-y-1">
        <li>All communication is protected with HTTPS (TLS) encryption.</li>
        <li>
          Stored data is kept under the default encryption policies of Google Cloud (Firestore,
          Storage), such as AES-256.
        </li>
        <li>
          Firestore security rules isolate data access by couple, so that only you or members of the
          same couple can access it.
        </li>
        <li>
          Authentication is delegated to Google and Apple sign-in, and no passwords are stored.
        </li>
      </ul>

      <h3 className="mt-3 font-semibold">B. Administrative measures</h3>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          Only the minimum number of people with operating permissions can access personal
          information.
        </li>
        <li>
          Access records for operating consoles such as the Google Cloud Console are kept through
          the cloud provider&rsquo;s audit logs.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">11. App permissions and automatic collection</h2>

      <h3 className="mt-3 font-semibold">A. Cookies and similar technologies</h3>
      <p>
        The Service uses an authentication session cookie (<code>uandi-auth</code>) to keep you
        signed in. If you block cookies in your browser settings, sign-in may not work.
      </p>
      <p className="mt-2">
        The Service also uses Google Analytics (Google Analytics for Firebase) to analyze usage
        statistics, and for this stores a random identifier in analytics cookies and local storage
        on your device. The collected information is used as statistics that do not directly
        identify individual users, and is not used for advertising. You can refuse collection by
        blocking cookies in your browser settings or installing the{' '}
        <a
          href="https://tools.google.com/dlpage/gaoptout"
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          Google Analytics Opt-out Browser Add-on
        </a>
        .
      </p>

      <h3 className="mt-3 font-semibold">B. App permissions</h3>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-sm border border-border">
          <thead className="bg-muted">
            <tr>
              <th className="px-3 py-2 text-left border-b border-border">Permission</th>
              <th className="px-3 py-2 text-left border-b border-border">Purpose</th>
              <th className="px-3 py-2 text-left border-b border-border">Required</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="px-3 py-2 border-b border-border">Network access</td>
              <td className="px-3 py-2 border-b border-border">Using the Service</td>
              <td className="px-3 py-2 border-b border-border">Required</td>
            </tr>
            <tr>
              <td className="px-3 py-2 border-b border-border">Photos and files</td>
              <td className="px-3 py-2 border-b border-border">
                Uploading to the photo gallery and attaching transaction statement images for budget
                review
              </td>
              <td className="px-3 py-2 border-b border-border">Optional</td>
            </tr>
            <tr>
              <td className="px-3 py-2">Notifications</td>
              <td className="px-3 py-2">Receiving push notifications</td>
              <td className="px-3 py-2">Optional</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-sm">
        You can use the basic Service without agreeing to optional permissions, but the related
        features may be limited.
      </p>

      <h2 className="mt-8 text-lg font-semibold">12. Children under 14</h2>
      <p>
        The Service does not accept sign-ups from children under the age of 14. If we learn that a
        user is under 14, we delete the account and personal information immediately.
      </p>

      <h2 className="mt-8 text-lg font-semibold">13. App store policy compliance</h2>
      <p>The Service complies with the following policies.</p>
      <ul className="list-disc pl-5 space-y-1">
        <li>Google Play Developer Policy</li>
        <li>Google Play Developer Distribution Agreement</li>
        <li>Android privacy policies</li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">14. Privacy officer and contact</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          <strong>Privacy officer</strong>: {OPERATOR_NAME}
        </li>
        <li>
          <strong>Email</strong>:{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary underline">
            {CONTACT_EMAIL}
          </a>
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">15. Remedies for infringement</h2>
      <p>
        You can report or seek advice on privacy infringements from the following Korean
        authorities.
      </p>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          Personal Information Infringement Report Center (Korea Internet &amp; Security Agency) —
          privacy.kisa.or.kr / 118 (in Korea)
        </li>
        <li>Personal Information Dispute Mediation Committee — kopico.go.kr / 1833-6972</li>
        <li>
          Supreme Prosecutors&rsquo; Office Cyber Investigation Division — spo.go.kr / 1301 (in
          Korea)
        </li>
        <li>
          Korean National Police Agency Cyber Investigation Bureau — ecrm.police.go.kr / 182 (in
          Korea)
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">16. Changes to this Privacy Policy</h2>
      <p>
        This policy may be revised as laws or the Service change. We will give advance notice of
        changes through Service announcements or in-app notices, and at least 7 days in advance for
        significant changes.
      </p>

      <p className="mt-8 text-sm text-muted-foreground">
        This policy applies from {EFFECTIVE_DATE}.
      </p>
    </>
  );
}

export const privacyEn: LegalDocument = {
  title: 'Privacy Policy',
  description: 'The Privacy Policy of the Malang Budget service.',
  Body: PrivacyPolicyBody,
};
