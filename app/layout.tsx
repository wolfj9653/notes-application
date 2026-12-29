import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Social previews need absolute image URLs, so relative ones below resolve against this.
// SITE_URL is the live address (set in Vercel); locally it falls back to the dev server.
const siteUrl = (() => {
  try {
    return new URL(process.env.SITE_URL?.trim() || "http://localhost:3001");
  } catch {
    return new URL("http://localhost:3001");
  }
})();

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: "Notes App: Notes that follow you",
  description: "A simple notes app with login, weather, and a clean design.",
  openGraph: {
    title: "Notes App",
    description: "Notes that follow you",
    images: ["/og-image.png"],
  },
};

// Applies the saved theme before first paint to avoid a light/dark flash.
const themeScript = `(function(){try{var t=localStorage.getItem("theme");var d=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {children}
      </body>
    </html>
  );
}
