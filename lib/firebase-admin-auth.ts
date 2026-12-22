import crypto from "node:crypto";
import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import firebaseConfig from "../firebase-applet-config.json";

const ADMIN_EMAILS = new Set(["desepot85@gmail.com"]);

function getAdminAuth() {
  const adminApp = getApps().length
    ? getApp()
    : initializeApp({
        projectId: firebaseConfig.projectId,
      });
  return getAuth(adminApp);
}

export interface VerifiedAdminCaller {
  authorized: boolean;
  mode: "firebase_id_token" | "api_key" | "unauthorized";
  uid?: string;
  email?: string;
  idToken?: string;
  reason?: string;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies an admin request for PATCH /api/quran/admin/audio.
 * Supports:
 * 1) Firebase Auth Google ID token (Bearer) verified via firebase-admin/auth
 *    (requires zero IAM roles; checks email_verified === true and admin allowlist).
 * 2) Server-side QURAN_ADMIN_API_KEY via x-quran-admin-key header (timing-safe).
 */
export async function verifyQuranAdminRequest(headers: Headers): Promise<VerifiedAdminCaller> {
  const authHeader = headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const idToken = authHeader.slice("Bearer ".length).trim();
    if (!idToken) {
      return { authorized: false, mode: "unauthorized", reason: "Empty Bearer token" };
    }
    try {
      const decoded = await getAdminAuth().verifyIdToken(idToken);
      const email = (decoded.email ?? "").toLowerCase();
      if (decoded.email_verified !== true || !ADMIN_EMAILS.has(email)) {
        return {
          authorized: false,
          mode: "unauthorized",
          reason: "Verified admin email required",
        };
      }
      return {
        authorized: true,
        mode: "firebase_id_token",
        uid: decoded.uid,
        email,
        idToken,
      };
    } catch {
      return {
        authorized: false,
        mode: "unauthorized",
        reason: "Invalid or expired Firebase ID token",
      };
    }
  }

  const configuredKey = process.env.QURAN_ADMIN_API_KEY?.trim();
  const providedKey = headers.get("x-quran-admin-key")?.trim();
  if (configuredKey && providedKey && timingSafeStringEqual(providedKey, configuredKey)) {
    return {
      authorized: true,
      mode: "api_key",
      email: "admin-api-key",
    };
  }

  return {
    authorized: false,
    mode: "unauthorized",
    reason: "Missing valid Firebase Admin Bearer token or x-quran-admin-key",
  };
}
