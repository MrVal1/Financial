import type { Metadata } from "next";
import "./globals.css";
import TopNav from "@/components/TopNav";

export const metadata: Metadata = {
  title: "Suivi PEA Premium",
  description: "Tableau de bord personnalisé pour suivre votre portefeuille d'actions PEA.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body>
        <div className="layout-container">
          <div className="header-wrapper">
            <h1 className="title-gradient" style={{margin: 0, padding: '20px 20px 0 20px'}}>📊 Suivi PEA</h1>
            <div style={{padding: '0 20px'}}>
               <TopNav />
            </div>
          </div>
          {children}
        </div>
      </body>
    </html>
  );
}
