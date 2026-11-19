import "./globals.css";

export const metadata = {
  title: "SIPENYET | Ayam Penyet Barokah",
  description: "Sistem pemesanan dan pengelolaan pesanan Ayam Penyet Barokah Bude Yani",
  icons: {
    icon: "/sipenyet-logo.webp",
    apple: "/sipenyet-logo.webp",
  },
};

export default function RootLayout({ children }) {
  return <html lang="id"><body>{children}</body></html>;
}
