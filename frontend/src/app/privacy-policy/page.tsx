import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, LEGAL_CONTACT_EMAIL, LegalPage, ToConfirm, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy · Wetin Dey",
  description:
    "What information Wetin Dey collects, how we use it, who we share it with, and the choices you have.",
};

/*
 * Written from what the code actually does (audited 29 Nov 2026), not from a
 * template. If a practice changes — a new service, a new field, a new kind of
 * sharing — this page has to change with it.
 */

const UPDATED = "29 November 2026";

const mail = (
  <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="font-semibold text-purple hover:underline">
    {LEGAL_CONTACT_EMAIL}
  </a>
);

const sections: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are",
    body: (
      <>
        <p>
          Wetin Dey (wetindey.com.ng) is run by <strong>Largo Labs Ltd</strong>, a company registered in Nigeria
          and based in Calabar. In this policy, &quot;we&quot;, &quot;us&quot; and &quot;Wetin Dey&quot; mean Largo
          Labs Ltd. We decide how the information described here is used, so we are responsible for it.
        </p>
        <p>
          Registered address: <ToConfirm>full registered address of Largo Labs Ltd</ToConfirm>. Contact: {mail}.
        </p>
      </>
    ),
  },
  {
    id: "what-we-collect",
    title: "What we collect",
    body: (
      <>
        <p><strong>When you create an account</strong></p>
        <Bullets>
          <li>Your first and last name and email address.</li>
          <li>A password, if you sign up with email. We never store the password itself — only a scrambled version of it (see section 6).</li>
          <li>Optionally: your phone number, and your university, campus and department, so we can show you events near you.</li>
        </Bullets>

        <p><strong>When you buy a ticket or RSVP</strong></p>
        <Bullets>
          <li>Your name and phone number, and the email address on your account (tickets are always sent there).</li>
          <li>The name and email of each person a ticket is for, if you buy for others.</li>
          <li>Your answers to any questions the organiser added to their event (for example a matric number or T-shirt size).</li>
          <li>Whether you ticked &quot;Email me occasional updates about this organiser&apos;s future events&quot;.</li>
          <li>The order itself: event, ticket types, quantity, price, fees, any promo code, and which promoter&apos;s link you came from, if any.</li>
          <li>Your ticket&apos;s QR code, and when and by whom it was scanned at the door.</li>
        </Bullets>

        <p><strong>When you pay</strong></p>
        <p>
          Card and bank details are entered on Paystack&apos;s secure payment page, not on Wetin Dey, and we never
          see or store your full card number or security code. Paystack sends us a record of the transaction,
          which we keep. It includes the payment reference, amount, status, how you paid, and may include the card
          type, issuing bank, the first six and last four digits of the card, its expiry month and year, and the
          internet (IP) address Paystack saw.
        </p>

        <p><strong>If you organise events</strong></p>
        <Bullets>
          <li>Your organisation&apos;s name and logo, and your events: descriptions, images, videos, dates, venues, ticket types and prices.</li>
          <li>The bank name, account name and account number you give us for payouts, and your payout requests.</li>
          <li>The email addresses and roles of people you add to your team (for example door staff).</li>
        </Bullets>

        <p><strong>When you take part in event conversations</strong></p>
        <p>
          The messages you post, replies, reports you make, and moderation actions (a message hidden, an author
          blocked from an event).
        </p>

        <p><strong>Notifications</strong></p>
        <p>
          The notifications we send you, your notification settings, and — if you turn on browser notifications —
          the technical address your browser gives us for sending them, with a short description of the device and
          browser.
        </p>

        <p><strong>Things your browser keeps</strong></p>
        <p>See section 9 (cookies and similar storage).</p>
      </>
    ),
  },
  {
    id: "google",
    title: "Signing in with Google",
    body: (
      <>
        <p>
          If you choose &quot;Continue with Google&quot;, Google asks your permission to share basic profile
          information with Wetin Dey. We only ask for the standard sign-in permissions (&quot;openid&quot;,
          &quot;email&quot; and &quot;profile&quot;). We do <strong>not</strong> ask for, and cannot reach, your
          Gmail, contacts, Drive, calendar or any other Google data.
        </p>
        <p><strong>What we receive from Google</strong></p>
        <Bullets>
          <li>Your name (and first and last name separately).</li>
          <li>Your email address, and whether Google has confirmed it.</li>
          <li>A link to your Google profile picture.</li>
          <li>An identifier for your Google account, which lets us recognise you next time.</li>
          <li>Short-lived sign-in tokens that Google issues as part of signing in.</li>
        </Bullets>
        <p><strong>How we use it</strong></p>
        <Bullets>
          <li>To create your Wetin Dey account or sign you in to your existing one.</li>
          <li>To fill in your first and last name when those are empty. Anything you have already typed is never changed.</li>
          <li>To treat your email as confirmed when Google says it is, so you can buy tickets.</li>
          <li>
            To keep accounts safe: Google sign-in is only connected to an account with the same, Google-confirmed
            email address, and never to someone else&apos;s account.
          </li>
        </Bullets>
        <p><strong>How we store it</strong></p>
        <p>
          Your name, email and Google account identifier are stored with your account. The profile picture link,
          the Google account identifier and the sign-in tokens are stored in the record that links your Google
          account to Wetin Dey. We do not use the tokens to call Google on your behalf. We keep this information
          for as long as your account exists (see section 7).
        </p>
        <p><strong>Who we share it with</strong></p>
        <p>
          We do not sell Google user data, and we do not use it for advertising or to build profiles for anyone
          else. Your name and email are shared only in the ways described in section 5 for every user — for
          example, with the organiser of an event you book. Your Google account identifier, profile picture link and
          sign-in tokens are not shared with organisers or anyone else.
        </p>
        <p>
          Our use of information received from Google APIs follows the{" "}
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy"
            className="font-semibold text-purple hover:underline"
            rel="noopener"
          >
            Google API Services User Data Policy
          </a>
          . You can remove Wetin Dey&apos;s access at any time from your Google Account&apos;s security settings
          (&quot;Third-party apps &amp; services&quot;). If you do, you can still sign in with your email and a
          password — use &quot;Forgot password?&quot; to set one.
        </p>
      </>
    ),
  },
  {
    id: "how-we-use",
    title: "How we use your information",
    body: (
      <Bullets>
        <li>To run your account and sign you in.</li>
        <li>To sell, deliver and check tickets: sending them by email, showing them in My events, and letting the door team scan them.</li>
        <li>To take payments through Paystack, and to process refunds and organiser payouts.</li>
        <li>To show you relevant events, for example events at your university first.</li>
        <li>
          To send you messages about your account and tickets (confirmations, password and security emails, event
          changes and cancellations), and other notifications about activity on Wetin Dey.
        </li>
        <li>To run event conversations and keep them safe (reports and moderation).</li>
        <li>To prevent fraud and misuse — for example, limiting repeated attempts and checking payments before tickets are issued.</li>
        <li>To keep financial records and meet our legal obligations.</li>
      </Bullets>
    ),
  },
  {
    id: "sharing",
    title: "Who we share it with",
    body: (
      <>
        <p><strong>Event organisers.</strong> When you book an event, its organiser and their team can see:</p>
        <Bullets>
          <li>your name, email address and phone number;</li>
          <li>the name and email on each ticket, and your answers to their questions;</li>
          <li>your orders with them and whether you have checked in;</li>
          <li>whether you agreed to receive updates about their future events.</li>
        </Bullets>
        <p>
          Organisers can download their attendee list. Each organiser is responsible for how they use this
          information, and our <Link href="/terms" className="font-semibold text-purple hover:underline">Terms of Service</Link>{" "}
          require them to use it only for their event and, for marketing, only if you agreed.
        </p>

        <p>
          <strong>Other people, in event conversations.</strong> Event conversations can be read by anyone who opens
          the event page. If you post, your message and your name (first and last name as on your profile) are
          shown. Your email address is never shown.
        </p>

        <p><strong>Companies that help us run Wetin Dey.</strong> They handle information only to provide their service to us:</p>
        <Bullets>
          <li><strong>Paystack</strong> — payments and refunds.</li>
          <li><strong>Vercel</strong> — hosts the website, and stores images and files uploaded by organisers.</li>
          <li><strong>Neon</strong> — hosts our database.</li>
          <li><strong>Resend</strong> — sends our emails.</li>
          <li><strong>Upstash</strong> — schedules when our notification system runs.</li>
          <li><strong>Google</strong> — sign-in, if you choose to use it.</li>
          <li>
            <strong>Your browser&apos;s push service</strong> (for example Google, Mozilla or Apple) — delivers browser
            notifications, if you turn them on.
          </li>
          <li>
            <strong>YouTube</strong> — if an organiser adds a video to their event, it plays from YouTube&apos;s
            privacy-enhanced (&quot;nocookie&quot;) player.
          </li>
        </Bullets>
        <p>
          Some of these companies store or process information on servers outside Nigeria.{" "}
          <ToConfirm>the server regions used for Vercel and Neon, and the safeguards relied on for transfers out of Nigeria</ToConfirm>
        </p>

        <p>
          <strong>When the law requires it.</strong> We may share information if we must by law, or to protect
          people from harm, fraud or abuse.
        </p>
        <p><strong>We do not sell your personal information.</strong> We do not show advertising.</p>
      </>
    ),
  },
  {
    id: "security",
    title: "How we protect it",
    body: (
      <Bullets>
        <li>Passwords are stored only as a one-way scrambled value (bcrypt), so nobody — including us — can read them.</li>
        <li>
          Signing in creates a session that lasts up to 30 days. It is kept in a cookie that page scripts cannot read
          and that is only sent over secure (HTTPS) connections.
        </li>
        <li>Password reset links work for one hour and only once.</li>
        <li>We email you when your password changes, so you know if it wasn&apos;t you.</li>
        <li>Card details are handled by Paystack, not by us.</li>
        <li>Organiser team members only see the events they were added to, and only what their role allows.</li>
        <li>
          No system is perfectly secure. If something goes wrong that puts your information at risk, we will act to
          contain it and tell the people and authorities we need to.
        </li>
      </Bullets>
    ),
  },
  {
    id: "retention",
    title: "How long we keep it",
    body: (
      <>
        <Bullets>
          <li>Your account information is kept while your account exists.</li>
          <li>
            Orders, tickets, payments, refunds and payouts are financial records. We keep them as long as needed for
            accounting, tax and resolving disputes, even after an account closes.{" "}
            <ToConfirm>how many years financial records are kept</ToConfirm>
          </li>
          <li>Read in-app notifications are deleted after 180 days; email and push delivery logs after 90 days.</li>
          <li>Event conversation messages that are taken down are kept (hidden) so reports can be reviewed.</li>
        </Bullets>
      </>
    ),
  },
  {
    id: "your-rights",
    title: "Your choices and rights",
    body: (
      <>
        <Bullets>
          <li>You can see and change your name, phone number and university on your Profile page.</li>
          <li>
            Optional emails have an unsubscribe link, and organisers can switch optional notifications off in their
            notification settings. Emails about your tickets, payments, money and account security are always sent.
          </li>
          <li>
            If you agreed to hear from an organiser and change your mind, ask that organiser to stop — they can mark
            you as opted out in their dashboard. If they don&apos;t, contact us.
          </li>
          <li>You can turn off browser notifications at any time in your browser.</li>
          <li>You can disconnect Google from your Google Account settings (section 3).</li>
        </Bullets>
        <p>
          Under Nigeria&apos;s data protection law (the Nigeria Data Protection Act 2023) you can also ask us for a
          copy of your information, to correct it, to delete it, to stop using it for a particular purpose, or to
          withdraw a consent you gave. Email {mail} from the address on your account. Some information, such as
          financial records, may need to be kept even after a deletion request (section 7); we will tell you if so.
        </p>
        <p>
          If you are not happy with how we handled your request, you can complain to the Nigeria Data Protection
          Commission.
        </p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies and similar storage",
    body: (
      <>
        <p>We use a small number of cookies and browser storage items, all to make Wetin Dey work. None are used for advertising or tracking you across other websites, and we do not use third-party analytics.</p>
        <Bullets>
          <li><strong>Sign-in cookies</strong> — keep you signed in, protect forms against forgery, and complete sign-in with Google securely.</li>
          <li><strong>Theme</strong> — remembers whether you chose light or dark mode.</li>
          <li><strong>Promoter link</strong> — if you open an event through a promoter&apos;s link, the code is remembered on your device for 7 days for that event, so the right promoter is credited.</li>
          <li><strong>Small preferences</strong> — for example, that you hid the &quot;Pick your school&quot; card, or where you were on the Discover page.</li>
        </Bullets>
        <p>
          Paystack&apos;s payment page and YouTube&apos;s video player are run by those companies and follow their
          own cookie policies.
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "Age",
    body: (
      <p>
        Wetin Dey is built for university communities and is not meant for children. You must be at least{" "}
        <ToConfirm>minimum age</ToConfirm> to create an account. If you believe a child has given us information,
        contact us and we will delete it.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        When we change how we handle information, we will update this page and its date. If a change is
        significant, we will also tell you by email or in the app before it takes effect.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact us",
    body: (
      <p>
        Largo Labs Ltd, Calabar, Nigeria. Email {mail}.
      </p>
    ),
  },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated={UPDATED}
      otherDoc={{ href: "/terms", label: "Terms of Service" }}
      intro={
        <p>
          This explains what information Wetin Dey collects when you discover events, buy tickets or organise
          events, why we need it, who we share it with, and the choices you have. It also explains exactly what we
          receive when you sign in with Google and how we use it (section 3).
        </p>
      }
      sections={sections}
    />
  );
}
