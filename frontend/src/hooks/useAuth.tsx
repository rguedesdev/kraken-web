"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import {
  clearAuthToken,
  isAuthStorageKey,
  saveAuthToken,
} from "@/lib/auth";
import { GraphQLRequestError, graphqlRequest } from "@/lib/graphql";

type Subscription = {
  plan: "FREE" | "PREMIUM" | "VIP";
  status: "NONE" | "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED" | "EXPIRED";
  startedAt?: string | null;
  expiresAt?: string | null;
  renewalAt?: string | null;
  autoRenew: boolean;
  source?: string | null;
};

type AuthenticatedUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  profilePicture?: string | null;
  accountType: string;
  subscription: Subscription;
  preferences: { showAdultContent: boolean };
  twoFactor: { enabled: boolean; method?: "APP" | "EMAIL" | null };
};

type AuthPayload = { user: AuthenticatedUser; token?: string | null; requiresTwoFactor: boolean; challengeID?: string | null; twoFactorMethod?: "APP" | "EMAIL" | null };

type SignUpData = {
  name: string;
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
};

const AUTH_USER_FIELDS = `
  id name username email profilePicture accountType
  subscription { plan status startedAt expiresAt renewalAt autoRenew source }
  preferences { showAdultContent }
  twoFactor { enabled method }
`;

function useAuth() {
  const [authenticatedUser, setAuthenticatedUser] =
    useState<AuthenticatedUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const router = useRouter();

  const logout = useCallback(
    async (redirect = true) => {
      await graphqlRequest<{ signOut: boolean }>("mutation SignOut { signOut }", {}, null).catch(() => undefined);
      clearAuthToken();
      setAuthToken(null);
      setAuthenticatedUser(null);
      setAuthLoading(false);
      if (redirect) router.replace("/");
    },
    [router],
  );

  useEffect(() => {
    let active = true;
    let restoreID = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    async function restoreSession() {
      const currentRestoreID = ++restoreID;
      let retrying = false;
      try {
        const { me } = await graphqlRequest<{ me: AuthenticatedUser }>(
          `query RestoreSession { me { ${AUTH_USER_FIELDS} } }`,
          {},
        );
        if (active && currentRestoreID === restoreID) {
          setAuthenticatedUser(me);
          setAuthToken(null);
        }
      } catch (error) {
        if (!active || currentRestoreID !== restoreID) return;
        if (
          error instanceof GraphQLRequestError &&
          error.code === "UNAUTHENTICATED"
        ) {
          void logout(false);
        } else {
          retrying = true;
          retryTimer = setTimeout(() => void restoreSession(), 2_000);
        }
      } finally {
        if (!retrying && active && currentRestoreID === restoreID)
          setAuthLoading(false);
      }
    }

    function handleStorage(event: StorageEvent) {
      if (isAuthStorageKey(event.key)) void restoreSession();
    }

    void restoreSession();
    window.addEventListener("storage", handleStorage);
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      window.removeEventListener("storage", handleStorage);
    };
  }, [logout]);

  function authenticate(payload: AuthPayload, redirectTo: string) {
    saveAuthToken();
    // Keep the token only in memory for the current session. The HttpOnly
    // cookie remains the persistent source after a page reload.
    setAuthToken(payload.token ?? null);
    setAuthenticatedUser(payload.user);
    setAuthLoading(false);
    // Re-read the session after the cookie is established so fields resolved
    // by the backend (especially the profile picture) are immediately synced
    // in the Navbar and other shared components.
    void graphqlRequest<{ me: AuthenticatedUser }>(
      `query RefreshAuthenticatedUser { me { ${AUTH_USER_FIELDS} } }`,
      {},
      null,
    ).then(({ me }) => setAuthenticatedUser(me)).catch(() => undefined);
    router.replace(redirectTo);
  }
  const updateAuthenticatedUser = useCallback(
    (user: AuthenticatedUser) => setAuthenticatedUser(user),
    [],
  );

  async function signIn(login: string, password: string, redirectTo = "/") {
    const { signIn: payload } = await graphqlRequest<{ signIn: AuthPayload }>(
      `mutation SignIn($data: SignInInput!) {
        signIn(data: $data) { user { ${AUTH_USER_FIELDS} } token requiresTwoFactor challengeID twoFactorMethod }
      }`,
      { data: { login, password } },
      null,
    );
    if (payload.token) authenticate(payload, redirectTo);
    return payload;
  }

  async function completeTwoFactorSignIn(challengeID: string, code?: string, recoveryCode?: string, redirectTo = "/") {
    const { completeTwoFactorSignIn: payload } = await graphqlRequest<{ completeTwoFactorSignIn: AuthPayload }>(
      `mutation CompleteTwoFactorSignIn($challengeID: String!, $code: String, $recoveryCode: String) { completeTwoFactorSignIn(challengeID: $challengeID, code: $code, recoveryCode: $recoveryCode) { user { ${AUTH_USER_FIELDS} } token requiresTwoFactor challengeID twoFactorMethod } }`,
      { challengeID, code: code || null, recoveryCode: recoveryCode || null },
      null,
    );
    if (payload.token) authenticate(payload, redirectTo);
    return payload;
  }

  async function signUp(data: SignUpData, redirectTo = "/") {
    const { signUp: payload } = await graphqlRequest<{ signUp: AuthPayload }>(
      `mutation SignUp($data: SignUpInput!) {
        signUp(data: $data) { user { ${AUTH_USER_FIELDS} } token requiresTwoFactor challengeID twoFactorMethod }
      }`,
      { data },
      null,
    );
    authenticate(payload, redirectTo);
    return payload;
  }

  return {
    authLoading,
    authToken,
    authenticatedUser,
    userAuthenticated: Boolean(authenticatedUser),
    signIn,
    signUp,
    completeTwoFactorSignIn,
    logout,
    updateAuthenticatedUser,
  };
}

export { useAuth };
export type { AuthenticatedUser, AuthPayload, SignUpData, Subscription };
