import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DineFlow — In-Restaurant Ordering & Kitchen Platform',
  description:
    'Cross-platform dine-in QR table ordering, takeaway, KDS, and owner dashboard.',
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
