import "./base.css";
import "./folio.css";
export const metadata = { title: "Folio | Recruitment workspace" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
