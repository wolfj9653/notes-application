import type { Metadata } from "next";
import Link from "next/link";
import { ISSUES_URL, SECURITY_REPORT_URL, supportEmail } from "@/lib/site";
import { LegalPage } from "../legal-page";

export const metadata: Metadata = {
  title: "Contact and support",
  description: "How to report a problem, ask a question or request deletion of your data.",
};

export default function ContactPage() {
  const email = supportEmail();
  return (
    <LegalPage title="Contact and support" intro="How to reach the person who runs this app.">
      <h2>Report a problem or ask a question</h2>
      <p>
        Open an issue on{" "}
        <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer">
          GitHub
        </a>
        . Issues are public, so do not post your email address, passwords or the contents of your
        notes.
      </p>
      {email ? (
        <p>
          You can also email <a href={`mailto:${email}`}>{email}</a>.
        </p>
      ) : null}

      <h2>Delete your account or data</h2>
      <p>
        There is no delete button yet. We will ask you to confirm the request comes from the email
        address on the account. See <Link href="/privacy">Privacy</Link> for what is deleted.
      </p>
      {email ? (
        <p>
          Email <a href={`mailto:${email}`}>{email}</a> from that address.
        </p>
      ) : (
        <p>
          Open an issue titled &quot;Account deletion request&quot; without personal details, and
          we will reply there to arrange it.
        </p>
      )}

      <h2>Report a security problem</h2>
      <p>
        Please do not post security problems in a public issue. Use GitHub&apos;s{" "}
        <a href={SECURITY_REPORT_URL} target="_blank" rel="noopener noreferrer">
          private vulnerability report
        </a>{" "}
        instead. Include what you found and how to reproduce it, and please give us time to fix it
        before sharing it.
      </p>
    </LegalPage>
  );
}
