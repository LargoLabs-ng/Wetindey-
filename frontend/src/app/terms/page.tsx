import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, LEGAL_CONTACT_EMAIL, LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Terms of Service · Wetin Dey",
  description:
    "The rules for using Wetin Dey: accounts, buying tickets, refunds, cancellations, organiser fees and payouts.",
};

/*
 * Written from the rules the app actually enforces (audited 29 Nov 2026):
 * lib/fees.ts (5% platform fee, 2.5% kept on organiser-issued refunds, nothing
 * kept on cancellations), lib/inventory.ts (15-minute hold), lib/cancel-event.ts,
 * lib/earnings-compute.ts and the payout flow. Change the code, change this.
 */

const UPDATED = "29 November 2026";

const mail = (
  <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="font-semibold text-purple hover:underline">
    {LEGAL_CONTACT_EMAIL}
  </a>
);
const privacy = (
  <Link href="/privacy-policy" className="font-semibold text-purple hover:underline">
    Privacy Policy
  </Link>
);

const sections: LegalSection[] = [
  {
    id: "about",
    title: "About Wetin Dey and these terms",
    body: (
      <>
        <p>
          Wetin Dey (wetindey.com.ng) helps people discover events around their university, get tickets or RSVP,
          and helps organisers sell tickets and run their events. It is run by <strong>Largo Labs Ltd</strong>, a
          company registered in Nigeria (&quot;we&quot;, &quot;us&quot;).
        </p>
        <p>
          By creating an account or using Wetin Dey you agree to these terms and to our {privacy}. If you don&apos;t
          agree, please don&apos;t use Wetin Dey.
        </p>
        <p>
          <strong>We provide the platform; organisers run the events.</strong> Unless an event says otherwise, Wetin
          Dey is not the organiser. The organiser is responsible for the event itself — that it happens as described,
          the venue, safety, and who gets in.
        </p>
      </>
    ),
  },
  {
    id: "accounts",
    title: "Your account",
    body: (
      <>
        <Bullets>
          <li>You need an account to buy tickets, RSVP, post in event conversations or organise events. Browsing events doesn&apos;t need one.</li>
          <li>You can sign up with your email and a password, or with Google.</li>
          <li>Give accurate information and keep it up to date. Use your own email address — your tickets are sent there.</li>
          <li>You must confirm your email address before buying a ticket.</li>
          <li>Keep your password private. You are responsible for what happens in your account. Tell us straight away if you think someone else has used it.</li>
          <li>You must be at least 18 to create an account.</li>
        </Bullets>
      </>
    ),
  },
  {
    id: "tickets",
    title: "Buying tickets and RSVPs",
    body: (
      <>
        <Bullets>
          <li>The price you see before paying is the total you pay. It includes the payment processing fee charged by Paystack, which the buyer pays.</li>
          <li>Payments are processed by Paystack. Your payment is also subject to Paystack&apos;s terms.</li>
          <li>While you pay, your tickets are held for 15 minutes. If payment isn&apos;t completed in time, they are released to other buyers.</li>
          <li>Tickets are issued once your payment is confirmed. They are emailed to you and appear in My events.</li>
          <li>Ticket sales can have start and end times, set by the organiser in the event&apos;s time zone. Tickets can&apos;t be bought outside those times or once a ticket type is sold out.</li>
          <li>Free events still need an account; your RSVP works like a free ticket.</li>
          <li>Each ticket has a QR code that is checked at the door. A ticket can be scanned in once. Keep your QR code private — whoever presents it first may be let in.</li>
          <li>Tickets can&apos;t currently be transferred to someone else or resold.</li>
          <li>
            If a payment succeeds after your hold ran out and the tickets are no longer available, we don&apos;t
            over-sell the event: the order is held for review by our team, and we will contact you about it.
          </li>
        </Bullets>
      </>
    ),
  },
  {
    id: "refunds",
    title: "Refunds",
    body: (
      <>
        <p>
          <strong>Refunds are decided and issued by the event&apos;s organiser.</strong> To ask for a refund,
          contact the organiser. Tickets are not refunded just because you change your mind.
        </p>
        <p>When an organiser refunds a ticket for an event that is still going ahead:</p>
        <Bullets>
          <li>you get the ticket price back;</li>
          <li>Paystack&apos;s payment processing fee is not returned;</li>
          <li>we keep 2.5% of the ticket price (half of our usual fee) to cover the work already done, charged to the organiser.</li>
        </Bullets>
        <p>
          Refunds are sent back through Paystack to the way you paid. How long the money takes to reach you depends
          on Paystack and your bank.
        </p>
        <p>
          Wetin Dey is not responsible for paying refunds that an organiser owes. If an organiser doesn&apos;t pay
          a refund they owe you, that is for you and the organiser to sort out. You can still tell us at {mail} —
          an organiser who doesn&apos;t honour their refunds may have their account suspended (section 8).
        </p>
      </>
    ),
  },
  {
    id: "cancellations",
    title: "Cancelled and changed events",
    body: (
      <>
        <p><strong>If an organiser cancels an event:</strong></p>
        <Bullets>
          <li>all tickets are cancelled, and every ticket holder is told by email straight away;</li>
          <li>the organiser then confirms refunds, and each buyer gets back the full amount we received for their tickets;</li>
          <li>we keep none of our fee on a cancelled event;</li>
          <li>Paystack&apos;s payment processing fee is not returned.</li>
        </Bullets>
        <p>
          <strong>If an event&apos;s date, time or venue changes,</strong> ticket holders are told by email. Your
          ticket stays valid for the new date, time or venue. A change like this does not by itself entitle you to
          a refund.
        </p>
      </>
    ),
  },
  {
    id: "organisers",
    title: "If you organise events",
    body: (
      <>
        <p>By listing an event on Wetin Dey, you agree that:</p>
        <Bullets>
          <li>you are allowed to run and sell tickets for the event, and the event is lawful;</li>
          <li>your event details — date, venue, prices, line-up, what each ticket includes — are accurate, and you will update them if they change;</li>
          <li>you will honour every valid ticket sold, and run the event safely;</li>
          <li>you will state your refund policy clearly, and pay the refunds you owe — including after you have withdrawn your ticket revenue;</li>
          <li>you have the right to use the images, videos, names and logos you upload, and you let us show them on Wetin Dey and share your event pages;</li>
          <li>
            you will use attendees&apos; information only to run your event, and send them marketing only if they
            agreed — and stop when they ask. You are responsible for following Nigeria&apos;s data protection law
            for the information you download or use;
          </li>
          <li>you are responsible for what your team members do with the access you give them.</li>
        </Bullets>

        <p><strong>Fees</strong></p>
        <Bullets>
          <li>We charge a platform fee of 5% of the ticket price on paid tickets. It is taken from the ticket money before it reaches you.</li>
          <li>Free tickets have no fees.</li>
          <li>When you refund a ticket for an event that goes ahead, we keep 2.5% of that ticket&apos;s price. When you cancel an event, we keep nothing.</li>
          <li>Paystack&apos;s processing fee is paid by the buyer, not taken from your money.</li>
        </Bullets>

        <p><strong>Payouts</strong></p>
        <Bullets>
          <li>Ticket money is collected through our Paystack account. Once Paystack has settled it to us, it becomes available for you to withdraw — you don&apos;t have to wait until after your event.</li>
          <li>You choose when to request a payout. Every request is reviewed by our team, and paid by bank transfer to the account details you gave us.</li>
          <li>Make sure your bank details are correct. We are not responsible for money sent to wrong details you provided.</li>
          <li>We may delay or decline a payout request we have reason to believe is mistaken or fraudulent. We email you when a request is approved, paid, declined or fails.</li>
          <li>If you change your payout account, we email you so you know.</li>
          <li>Approved payouts are paid within 3 business days. There is no minimum payout amount.</li>
        </Bullets>

        <p><strong>Promoters</strong></p>
        <p>
          You can give promoters their own links. Wetin Dey records which sales came through each link and the
          commission you set, so you can see what you owe. Commission is an arrangement between you and your
          promoter: Wetin Dey does not pay promoters or take commission out of your payouts.
        </p>
      </>
    ),
  },
  {
    id: "conduct",
    title: "Event conversations and acceptable use",
    body: (
      <>
        <p>Event conversations are public: anyone who opens the event can read them. When you post, your name is shown. Don&apos;t:</p>
        <Bullets>
          <li>harass, threaten or bully anyone, or post hateful, sexual or violent content;</li>
          <li>post other people&apos;s private information, or pretend to be someone else;</li>
          <li>spam, scam, or advertise unrelated things;</li>
          <li>post anything illegal or that you don&apos;t have the right to share.</li>
        </Bullets>
        <p>
          Organisers can hide messages and block people from their event&apos;s conversation. Anyone signed in can
          report a message. We can also remove content and suspend or close accounts that break these terms.
        </p>
        <p>Across Wetin Dey, you also must not:</p>
        <Bullets>
          <li>create fake events, sell tickets to events you aren&apos;t allowed to sell, or copy or forge tickets;</li>
          <li>try to get into accounts or data that aren&apos;t yours, or disrupt the service;</li>
          <li>use bots or scripts to buy up tickets or collect information from the site.</li>
        </Bullets>
      </>
    ),
  },
  {
    id: "ending",
    title: "Suspending or closing accounts",
    body: (
      <>
        <p>
          You can stop using Wetin Dey at any time. To close your account, email {mail} from the address on the
          account. Financial records are kept as described in our {privacy}.
        </p>
        <p>
          We may suspend or close an account, remove an event, or stop ticket sales if these terms are broken, to
          prevent fraud or harm, or if the law requires it. If we remove an event with tickets sold, we will make
          sure ticket holders are told.
        </p>
      </>
    ),
  },
  {
    id: "limits",
    title: "Our responsibility",
    body: (
      <>
        <Bullets>
          <li>We work to keep Wetin Dey available and accurate, but we can&apos;t promise it will always be available or free of errors.</li>
          <li>Organisers are responsible for their events. We are not responsible for an event&apos;s quality, safety, changes, or whether it happens, or for what happens at the venue.</li>
          <li>Information on event pages is provided by organisers. We don&apos;t check every detail.</li>
          <li>
            To the extent the law allows, we are not liable for indirect losses (such as travel costs or lost
            earnings), and our total liability to you is limited to the total amount you paid through Wetin Dey in
            the 12 months before the problem happened.
          </li>
          <li>Nothing in these terms limits rights you have under Nigerian consumer protection law that can&apos;t be limited.</li>
        </Bullets>
      </>
    ),
  },
  {
    id: "law",
    title: "Law and disputes",
    body: (
      <p>
        These terms are governed by the laws of the Federal Republic of Nigeria. If you have a problem, please
        contact us first at {mail} — most issues can be sorted out quickly. If we can&apos;t resolve it
        together, we will first try mediation. If mediation doesn&apos;t resolve it, the dispute will be decided
        by the courts of Nigeria.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to these terms",
    body: (
      <p>
        We may update these terms as Wetin Dey changes. We will update the date at the top, and for significant
        changes we will tell you by email or in the app before they take effect. If you keep using Wetin Dey after
        that, the new terms apply.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact us",
    body: <p>Largo Labs Ltd, 22 Chief Ita Nyong Crescent, Ekorinim, Calabar, Nigeria. Email {mail}.</p>,
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      updated={UPDATED}
      otherDoc={{ href: "/privacy-policy", label: "Privacy Policy" }}
      intro={
        <p>
          These are the rules for using Wetin Dey — for people discovering events and buying tickets, and for
          organisers selling them. We&apos;ve tried to keep them short and in plain language.
        </p>
      }
      sections={sections}
    />
  );
}
