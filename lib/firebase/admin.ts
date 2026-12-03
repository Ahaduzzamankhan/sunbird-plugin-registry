import { applicationDefault, cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import {
  FIREBASE_CLIENT_EMAIL,
  FIREBASE_PRIVATE_KEY,
  FIREBASE_PROJECT_ID,
  FIREBASE_SERVICE_ACCOUNT_JSON,
} from "@/lib/config";

/** Thrown when the server is missing Firebase Admin configuration. */
export class FirebaseConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FirebaseConfigurationError";
  }
}

type ServiceAccountLike = {
  project_id?: string;
  client_email?: string;
  private_key?: string;
};

let cachedApp: App | null = null;
let cachedCredentialError: string | null = null;

function loadCredential() {
  if (FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      const parsed = JSON.parse(FIREBASE_SERVICE_ACCOUNT_JSON) as ServiceAccountLike;
      if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
        throw new Error("missing project_id, client_email or private_key");
      }
      return cert({
        projectId: parsed.project_id,
        clientEmail: parsed.client_email,
        privateKey: parsed.private_key.replace(/\\n/g, "\n"),
      });
    } catch (error) {
      cachedCredentialError = `FIREBASE_SERVICE_ACCOUNT_JSON is invalid: ${(error as Error).message}`;
      return null;
    }
  }

  if (FIREBASE_CLIENT_EMAIL && FIREBASE_PRIVATE_KEY) {
    return cert({
      projectId: FIREBASE_PROJECT_ID,
      clientEmail: FIREBASE_CLIENT_EMAIL,
      privateKey: FIREBASE_PRIVATE_KEY,
    });
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return applicationDefault();
  }

  return null;
}

export function isAdminConfigured(): boolean {
  return Boolean(FIREBASE_PROJECT_ID) && Boolean(loadCredential());
}

export function firebaseConfigurationProblem(): string | null {
  if (!FIREBASE_PROJECT_ID) {
    return "FIREBASE_PROJECT_ID is not set.";
  }
  if (cachedCredentialError) {
    return cachedCredentialError;
  }
  if (!loadCredential()) {
    return "No Firebase Admin credentials found. Set FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY (or FIREBASE_SERVICE_ACCOUNT_JSON).";
  }
  return null;
}

export function getFirebaseApp(): App {
  if (!FIREBASE_PROJECT_ID) {
    throw new FirebaseConfigurationError("Firebase is not configured. FIREBASE_PROJECT_ID is missing.");
  }
  if (cachedApp) return cachedApp;

  const existing = getApps()[0];
  if (existing) {
    cachedApp = existing;
    return existing;
  }

  const credential = loadCredential();
  cachedApp = initializeApp(
    credential ? { credential, projectId: FIREBASE_PROJECT_ID } : { projectId: FIREBASE_PROJECT_ID },
  );
  return cachedApp;
}

export function getAdminAuth(): Auth {
  return getAuth(getFirebaseApp());
}

let cachedDb: Firestore | null = null;

/**
 * firebase-admin keeps one Firestore instance per app, and settings() may only be
 * applied once before any other call. During development the module can be
 * re-evaluated (env reload, fast refresh) while the instance survives, so the
 * second settings() call is expected and must not fail the request.
 */
function applyFirestoreSettings(db: Firestore): Firestore {
  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes("already been initialized")) {
      throw error;
    }
  }
  return db;
}

export function getDb(): Firestore {
  if (!loadCredential()) {
    throw new FirebaseConfigurationError(
      firebaseConfigurationProblem() ?? "Firebase Admin credentials are not configured.",
    );
  }
  if (cachedDb) return cachedDb;
  cachedDb = applyFirestoreSettings(getFirestore(getFirebaseApp()));
  return cachedDb;
}
