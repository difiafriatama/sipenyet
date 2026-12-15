import "./globals.css";
import "lenis/dist/lenis.css";
import SmoothScroll from "./smooth-scroll";
import { Inter } from "next/font/google";

const inter = Inter({ subsets: ["latin"] });

export const metadata = {
  title: "SIPENYET | Ayam Penyet Barokah",
  description: "Sistem pemesanan dan pengelolaan pesanan Ayam Penyet Barokah Bude Yani",
  icons: {
    icon: "/sipenyet-logo.webp",
    apple: "/sipenyet-logo.webp",
  },
};

export default function RootLayout({ children }) {
  return <html lang="id" className={inter.className}><body><SmoothScroll>{children}</SmoothScroll></body></html>;
}
