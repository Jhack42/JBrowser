import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Shell from "@/components/Shell";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/components/ThemeProvider";
import PersistentSeriePlayerProvider from "@/components/reproductor/serie/PersistentSeriePlayerProvider";
import ScrollRestoration from "@/components/ScrollRestoration";
import Script from "next/script";
import { ViewTransitions } from "next-view-transitions";

const geistSans = Geist({
	variable: "--font-geist-sans",
	subsets: ["latin"],
});

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
});

export const metadata: Metadata = {
	title: "YouTube",
	description: "YouTube Clone built with Next.js",
	icons: {
		icon: [{ url: "/favicon.ico", type: "image/x-icon" }],
		shortcut: [{ url: "/favicon.ico", type: "image/x-icon" }],
		apple: [{ url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" }],
	},
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="en" suppressHydrationWarning>
			<head>
				<link
					rel="preload"
					href="https://cdn.jsdelivr.net/npm/shaka-player@4.16.16/dist/shaka-player.compiled.js"
					as="script"
				/>
				<link
					rel="preload"
					href="https://cdn.jsdelivr.net/npm/shaka-player@4.16.16/dist/shaka-player.ui.js"
					as="script"
				/>
				<link
					rel="stylesheet"
					href="https://cdn.jsdelivr.net/npm/shaka-player@4.16.16/dist/controls.css"
				/>
			</head>
			<body
				className={`${geistSans.variable} ${geistMono.variable} antialiased`}
			>
				<ViewTransitions>
					<Script
						src="https://cdn.jsdelivr.net/npm/shaka-player@4.16.16/dist/shaka-player.compiled.js"
						strategy="beforeInteractive"
					/>
					<Script
						src="https://cdn.jsdelivr.net/npm/shaka-player@4.16.16/dist/shaka-player.ui.js"
						strategy="beforeInteractive"
					/>
					<ThemeProvider
						attribute="class"
						defaultTheme="dark"
						enableSystem
						disableTransitionOnChange
					>
						<AuthProvider>
							<Suspense fallback={null}>
								<ScrollRestoration />
							</Suspense>
							<PersistentSeriePlayerProvider>
								<Shell>{children}</Shell>
							</PersistentSeriePlayerProvider>
						</AuthProvider>
					</ThemeProvider>
				</ViewTransitions>
			</body>
		</html>
	);
}
