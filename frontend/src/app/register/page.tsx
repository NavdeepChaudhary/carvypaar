import type { Metadata } from "next";

import RegisterPage from "./RegisterPage";

export const metadata: Metadata = {
  title: "Create your free account",
  description: "Join CarVypaar to buy, sell and bid on used cars.",
};

export default function Page() {
  return <RegisterPage />;
}
