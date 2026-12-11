import type { ReactNode } from "react";

export const metadata = {
  title: "DOSU — Different Times, One Style.",
  description: "DOSU PLAYGROUND. Different Times, One Style.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
