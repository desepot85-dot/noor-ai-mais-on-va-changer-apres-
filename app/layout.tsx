import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, Cormorant_Garamond, Amiri } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-serif',
  display: 'swap',
});

const amiri = Amiri({
  subsets: ['arabic', 'latin'],
  weight: ['400', '700'],
  variable: '--font-amiri',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Noor AI',
  description:
    "Compagnon spirituel spatial pour explorer le Coran, les Hadiths, la Sîra, l'Arabe et le Ramadan.",
  openGraph: {
    title: 'Noor AI',
    description:
      "Compagnon spirituel spatial pour explorer le Coran, les Hadiths, la Sîra, l'Arabe et le Ramadan.",
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Noor AI',
    description:
      "Compagnon spirituel spatial pour explorer le Coran, les Hadiths, la Sîra, l'Arabe et le Ramadan.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="fr"
      className={`dark ${plusJakarta.variable} ${cormorant.variable} ${amiri.variable}`}
    >
      <body
        className="font-sans antialiased bg-[#050A10] text-white overflow-hidden select-none"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
