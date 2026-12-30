import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "../legal-page";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Notes App collects, why, who it is shared with, and how to delete it.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      intro="A plain-language description of what this app does with your data. It is a small project run by an individual, and this page has not been reviewed by a lawyer."
    >
      <h2>What we collect, and why</h2>
      <ul>
        <li>
          <strong>Account details:</strong> your email address and a hashed password, or your
          GitHub ID and profile details if you sign in with GitHub. Used to sign you in.
        </li>
        <li>
          <strong>Your notes:</strong> titles, text, tags, pins, timestamps and any images you
          upload. Used to show you your notes. Only you can read them; the database enforces this
          per account.
        </li>
        <li>
          <strong>Session cookies:</strong> to keep you signed in, for up to 400 days or until you
          log out.
        </li>
        <li>
          <strong>Theme choice:</strong> stored in your browser (light or dark).
        </li>
        <li>
          <strong>Approximate location:</strong> the weather widget uses your IP address to find
          your city. We store only a one-way hash of your IP with the city, for a short time, to
          avoid asking the weather service every time. Raw IP addresses are not stored.
        </li>
        <li>
          <strong>Abuse prevention:</strong> hashed IPs and emails are counted briefly to limit
          repeated log-in and sign-up attempts. They expire within an hour.
        </li>
      </ul>

      <h2>Who it is shared with</h2>
      <ul>
        <li>
          <strong>Supabase</strong> stores accounts, notes and images on our behalf.
        </li>
        <li>
          <strong>Vercel</strong> hosts the app and sees ordinary web traffic.
        </li>
        <li>
          <strong>WeatherAPI.com</strong> receives your IP address when your location is looked up
          for the weather widget.
        </li>
        <li>
          <strong>GitHub</strong>, only if you choose to sign in with it.
        </li>
        <li>
          <strong>Upstash</strong>, if enabled, stores only the hashed rate-limit counters.
        </li>
      </ul>
      <p>
        There are no analytics, advertising or tracking scripts. We do not sell your data.
      </p>

      <h2>Deleting your data</h2>
      <ul>
        <li>
          <strong>A note:</strong> move it to Trash, then choose &quot;Delete forever&quot;. Its
          images are removed too.
        </li>
        <li>
          <strong>Your whole account:</strong> there is no delete button yet. <Link href="/contact">Contact us</Link>{" "}
          from the email address on the account and we will delete the account, its notes and its
          images. We do not currently keep backups; if that changes, deleted data could remain in them until they roll over.
        </li>
        <li>
          <strong>Export:</strong> you can download any note as Markdown or print it.
        </li>
      </ul>

      <h2>Your choices</h2>
      <p>
        You can ask to see, correct or delete the data held about you at any time, using the{" "}
        <Link href="/contact">contact page</Link>. You can clear the cookies and local storage in
        your browser whenever you like; you will be signed out.
      </p>

      <h2>Changes</h2>
      <p>
        If this page changes in a meaningful way, the date at the top will change. See also the{" "}
        <Link href="/terms">Terms</Link>.
      </p>
    </LegalPage>
  );
}
