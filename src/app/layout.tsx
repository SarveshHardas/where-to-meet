import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Where To Meet",
  description: "Find the best place to meet up with friends and colleagues.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
