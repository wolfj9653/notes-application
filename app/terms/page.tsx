import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "../legal-page";

export const metadata: Metadata = {
  title: "Terms",
  description: "The rules for using Notes App.",
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms"
      intro="The short version of the rules for using this app. It is a small project run by an individual, and these terms have not been reviewed by a lawyer."
    >
      <h2>Using the app</h2>
      <p>
        You can use Notes App to write and keep your own notes. You are responsible for what you
        store and for keeping your password and your sign-in methods secure.
      </p>

      <h2>Your content</h2>
      <p>
        Your notes belong to you. We only store and display them so the app can work for you. Do
        not store anything illegal, and do not use the app to harm others or to attack the service.
      </p>

      <h2>No guarantee</h2>
      <p>
        The app is provided &quot;as is&quot;, with no promise that it will always be available,
        error-free or that nothing will ever be lost. Keep a copy of anything important: you can
        export any note as Markdown. To the extent the law allows, we are not liable for losses
        from using the app.
      </p>

      <h2>Accounts</h2>
      <p>
        We may suspend or remove an account that abuses the service. You can ask for your account
        to be deleted at any time; see <Link href="/privacy">Privacy</Link>.
      </p>

      <h2>Changes and questions</h2>
      <p>
        These terms may change, and the date at the top will change with them. Questions or
        problems? Use the <Link href="/contact">contact page</Link>.
      </p>
    </LegalPage>
  );
}
