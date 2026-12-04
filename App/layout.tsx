import type { Metadata } from "next";
import "./style.css";
export const metadata: Metadata = {
  title: "Resto POS",
  description: "Sistem kasir restoran dan warung makan"
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="id"><body>{children}</body></html>;
}
