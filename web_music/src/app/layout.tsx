import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import AuthGate from "@/components/AuthGate";

export const metadata: Metadata = {
	title: "YouTube Music",
	description: "YouTube Music Clone",
	applicationName: "YouTube Music",
	manifest: "/manifest.webmanifest",
	icons: {
		icon: [{ url: "/f4ce6b8ff808408fb9909f6fb8f61cd9.png", sizes: "144x144", type: "image/png" }],
	},
};

export const viewport: Viewport = {
	width: "device-width",
	initialScale: 1,
	maximumScale: 1,
	userScalable: false,
	themeColor: "#030303",
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="en">
			<body className="antialiased">
				<AuthProvider>
					<AuthGate>{children}</AuthGate>
				</AuthProvider>
			</body>
		</html>
	);
}
