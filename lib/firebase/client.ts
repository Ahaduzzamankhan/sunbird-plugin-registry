import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, GithubAuthProvider, type Auth } from "firebase/auth";

/**
 * Firebase web SDK. Only public values (the web config is not a secret); the
 * Admin service account never reaches this file.
 */
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
};

export const firebaseClientConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId,
);

let cachedAuth: Auth | null = null;

export function getAuthClient(): Auth {
  if (!firebaseClientConfigured) {
    throw new Error("Firebase client configuration is missing.");
  }
  if (cachedAuth) return cachedAuth;
  let app: FirebaseApp;
  try {
    app = getApp();
  } catch {
    app = getApps()[0] ?? initializeApp(firebaseConfig);
  }
  cachedAuth = getAuth(app);
  return cachedAuth;
}

export function createGithubProvider(): GithubAuthProvider {
  const provider = new GithubAuthProvider();
  // No extra OAuth scopes: the numeric account ID comes from Firebase's signed
  // claims, and GitHub's /user endpoint works with the default identity scope.
  // Asking for more would only broaden what a leaked token could read.
  provider.setCustomParameters({ allow_signup: "true" });
  return provider;
}
