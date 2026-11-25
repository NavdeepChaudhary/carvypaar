/** Runtime configuration, read from EXPO_PUBLIC_* variables (see .env.example). */

/** The CarVypaar API. Defaults to the live server on Render. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || "https://carvypaar-api.onrender.com").replace(/\/$/, "");

/** WebSocket base (ws:// or wss://), derived from the API URL unless set explicitly. */
export const WS_URL = (process.env.EXPO_PUBLIC_WS_URL || API_URL.replace(/^http/, "ws")).replace(/\/$/, "");

/** Clerk publishable key (pk_test_… or pk_live_…). Without it the app runs signed-out only. */
export const CLERK_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
export const CLERK_ENABLED = CLERK_PUBLISHABLE_KEY.startsWith("pk_");

/** The public website, for things the app doesn't do yet (selling a car, admin). */
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || "https://carvypaar.vercel.app").replace(/\/$/, "");
