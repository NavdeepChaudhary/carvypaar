import type { Metadata } from "next";

import LoginPage from "./LoginPage";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to CarVypaar to see your garage, saved cars and live bids.",
};

export default function Page() {
  return <LoginPage />;
}
