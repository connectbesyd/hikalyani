import { Link } from 'react-router'
import { COMPANY as C } from '../legal/company'
import { LegalPage, Section } from '../legal/LegalPage'

export function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={`${C.product} is run by ${C.legalName}. This page explains what information we collect, why, and the choices you have.`}
    >
      <Section title="What we collect">
        <ul>
          <li>
            <strong>Hosts:</strong> your name and email address from your Google account (you sign in with Google; we receive nothing else from it), the details you enter for your event (names, dates, venues, message,
            photos), your guest list (names, phone numbers, replies, food choices), budget and to-do notes, and wishes your
            guests post.
          </li>
          <li>
            <strong>Guests:</strong> the reply you send (whether you can come, how many, food choice) and any wish or message you
            write on an invitation page.
          </li>
          <li>
            <strong>Photographers:</strong> your studio details, phone number, portfolio photos and the enquiries you receive.
          </li>
          <li>
            <strong>Technical:</strong> a sign-in cookie that keeps you signed in, and basic server logs (IP address, browser)
            used for security and fixing faults.
          </li>
        </ul>
      </Section>
      <Section title="Why we use it">
        <ul>
          <li>To show invitation pages, collect replies and give hosts their register, counts and tools.</li>
          <li>To sign you in, and to send you service messages.</li>
          <li>To take payment for events and photographer enrollment.</li>
          <li>To keep the service secure, prevent misuse and fix problems.</li>
        </ul>
        <p>We do not sell your information and we do not show advertising.</p>
      </Section>
      <Section title="Guest information entered by hosts">
        <p>
          Hosts add guests&rsquo; names and phone numbers. The host decides why and how that information is used and is
          responsible for having the guest&rsquo;s permission to contact them. We process it only to provide the service to the host.
          If you are a guest and want your details removed, ask the host, or contact us and we will help.
        </p>
      </Section>
      <Section title="Who we share it with">
        <p>
          Only with the services we need to run {C.product}: hosting and storage providers, Google (for signing in), our messaging providers,
          and our payment provider. They may use your information only to do their job for us. We may also share information when the law
          requires it.
        </p>
      </Section>
      <Section title="What others can see">
        <ul>
          <li>A published invitation can be opened by anyone with its link. Do not publish anything you want to keep private.</li>
          <li>A guest&rsquo;s reply is visible to the host and co-hosts of that event, and not to other guests.</li>
          <li>Wishes appear on the invitation&rsquo;s wishes page, as the host allows.</li>
          <li>A photographer&rsquo;s page is public once verified.</li>
        </ul>
      </Section>
      <Section title="How long we keep it">
        <p>
          An invitation closes to guests 30 days after its last function, and the event&rsquo;s photos are deleted 30 days after that. We keep the rest of an event&rsquo;s information (guest list, replies, wishes, budget and tasks) while the account is active. When a host deletes an event, its guest list,
          replies and photos are deleted. Records we must keep by law, such as payment records, are kept for the period the law requires.
        </p>
      </Section>
      <Section title="Your rights">
        <p>
          You can ask to see, correct or delete the information we hold about you, or withdraw permission you gave us. Write to{' '}
          {C.supportEmail}. We reply within a reasonable time, and within any period the law sets.
        </p>
      </Section>
      <Section title="Security and children">
        <p>
          We protect information with encrypted connections, access controls and regular backups. No service is completely
          secure, so choose what you publish with care. {C.product} is meant for adults. Hosts may include photos of family members and
          children in their own invitations.
        </p>
      </Section>
      <Section title="Cookies">
        <p>We use one cookie, to keep you signed in. We do not use advertising or tracking cookies.</p>
      </Section>
      <Section title="Changes and contact">
        <p>We will update this page when our practices change and show the date at the top. Questions or complaints: see our <Link to="/contact">Contact page</Link>, which names our grievance officer.</p>
      </Section>
    </LegalPage>
  )
}

export function Terms() {
  return (
    <LegalPage
      title="Terms of Service"
      intro={`By using ${C.product} you agree to these terms. They are a contract between you and ${C.legalName}.`}
    >
      <Section title="The service">
        <p>
          {C.product} lets hosts create invitation pages and printable cards, share them, collect replies and manage guests, budget and
          tasks, and lets photographers list a professional page. Features may change as the service grows.
        </p>
      </Section>
      <Section title="Your account">
        <ul>
          <li>You must be at least 18 years old and give correct details.</li>
          <li>Keep your sign-in access to yourself. You are responsible for what happens under your account.</li>
          <li>An account can be a host, a photographer, or both.</li>
        </ul>
      </Section>
      <Section title="Your content">
        <p>
          You keep ownership of the names, photos and text you add. You give us permission to store, display and process them
          only to run the service for you, including showing your published invitation to people who have its link. You promise you have the right to
          use everything you upload, including photos of other people.
        </p>
      </Section>
      <Section title="What you must not do">
        <ul>
          <li>Post anything unlawful, hateful, misleading, or that violates someone&rsquo;s rights or privacy.</li>
          <li>Send guests unwanted messages or use the register to spam people.</li>
          <li>Pretend to be someone else, or use another person&rsquo;s photos or studio name as your own.</li>
          <li>Try to break, overload or get around the security of the service.</li>
        </ul>
        <p>We may remove content or suspend an account that breaks these rules.</p>
      </Section>
      <Section title="Photographers">
        <p>
          Photographers on {C.product} are independent professionals, not our employees or agents. We verify profiles but do not guarantee any
          photographer&rsquo;s work, availability or prices. Agreements about quotes, payments and delivery are between the host and the
          photographer. The photographer enrollment fee is for listing, and does not guarantee bookings.
        </p>
      </Section>
      <Section title="Prices and payment">
        <ul>
          <li>Hosts pay {C.eventFee} per event. Photographers pay {C.photographerFee} to enroll.</li>
          <li>Prices are shown in Indian rupees. Taxes, if applicable, are shown at checkout and on your invoice.</li>
          <li>Refunds follow our <Link to="/refunds">Refund Policy</Link>.</li>
        </ul>
      </Section>
      <Section title="Availability and our responsibility">
        <p>
          We work to keep {C.product} running, but we cannot promise it will always be available or error-free, including live-stream
          links and albums that come from other services. Keep your own copy of important details and photos. To the extent the law allows, we are
          not liable for indirect losses, and our total liability for any claim is limited to the amount you paid us in the 12 months before it.
        </p>
      </Section>
      <Section title="Ending your account">
        <p>
          You can stop using the service and delete your events at any time. We may suspend or end accounts that break these terms.
        </p>
      </Section>
      <Section title="Law and disputes">
        <p>
          These terms follow the laws of India. Disputes will be heard in the courts of {C.city}. Please contact us first, we will try to
          resolve it quickly. We may update these terms and will show the date at the top.
        </p>
      </Section>
    </LegalPage>
  )
}

export function Refunds() {
  return (
    <LegalPage
      title="Refund & Cancellation Policy"
      intro="We want you to be happy with Hello Kalyani. Here is when you can get your money back."
    >
      <Section title="Event fee">
        <ul>
          <li>
            You can ask for a full refund of the {C.eventFee} event fee if you have <strong>not published</strong> the invitation.
          </li>
          <li>
            After publishing, the invitation can be used by your guests straight away, so the fee is non-refundable. If something does not work as
            described, contact us and we will fix it or refund you.
          </li>
          <li>If you were charged twice or by mistake, we refund the extra payment in full.</li>
        </ul>
      </Section>
      <Section title="Photographer enrollment">
        <ul>
          <li>If your profile is not approved, you get a full refund of the {C.photographerFee} enrollment fee.</li>
          <li>Once your profile is verified and listed, the fee is non-refundable.</li>
        </ul>
      </Section>
      <Section title="Cancelling">
        <p>
          There is no subscription to cancel for events. You pay once per event. You can delete an event whenever you like.
        </p>
      </Section>
      <Section title="How to ask, and how long it takes">
        <p>
          Email {C.supportEmail} with your account email and what happened. We reply within 3 working days. Approved refunds go back to the
          original payment method and usually reach you in 5 to 7 working days, depending on your bank.
        </p>
      </Section>
    </LegalPage>
  )
}

export function Contact() {
  return (
    <LegalPage title="Contact us" intro="We read every message. Tell us your account email so we can find your event quickly.">
      <Section title="Support">
        <p>
          Email: {C.supportEmail}
          <br />
          Phone: {C.phone}
        </p>
      </Section>
      <Section title="Grievance officer">
        <p>
          For complaints about content, privacy or your data:
          <br />
          {C.grievanceOfficer}
          <br />
          Email: {C.grievanceEmail}
          <br />
          We acknowledge complaints within 48 hours and aim to resolve them within 15 days.
        </p>
      </Section>
      <Section title="Business details">
        <p>
          {C.legalName}, operating {C.product}
          <br />
          {C.address}
          <br />
          GSTIN: {C.gstin}
        </p>
      </Section>
      <Section title="Policies">
        <p>
          <Link to="/privacy">Privacy Policy</Link> · <Link to="/terms">Terms of Service</Link> ·{' '}
          <Link to="/refunds">Refund &amp; Cancellation Policy</Link>
        </p>
      </Section>
    </LegalPage>
  )
}
