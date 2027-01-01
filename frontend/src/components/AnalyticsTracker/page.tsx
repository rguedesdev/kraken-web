"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { useUser } from "@/context/UserContext";
import { graphqlRequest } from "@/lib/graphql";

function browserID(storage: Storage, key: string) {
  const current = storage.getItem(key);
  if (current) return current;
  const value = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  storage.setItem(key, value);
  return value;
}

function AnalyticsTracker() {
  const pathname = usePathname();
  const { authToken } = useUser();
  const tokenRef = useRef(authToken);
  const visitorRef = useRef<string | null>(null);
  const sessionRef = useRef<string | null>(null);
  const currentRef = useRef<{ path: string; startedAt: number } | null>(null);
  tokenRef.current = authToken;

  useEffect(() => {
    visitorRef.current ??= browserID(localStorage, "kraken.analytics.visitor");
    sessionRef.current ??= browserID(sessionStorage, "kraken.analytics.session");
    const visitorID = visitorRef.current;
    const sessionID = sessionRef.current;
    if (!visitorID || !sessionID) return;

    const send = (path: string, durationSeconds: number) => {
      void graphqlRequest(
        `mutation RecordAnalytics($path: String!, $visitorID: String!, $sessionID: String!, $durationSeconds: Int!) { recordAnalyticsPageView(path: $path, visitorID: $visitorID, sessionID: $sessionID, durationSeconds: $durationSeconds) }`,
        { path, visitorID, sessionID, durationSeconds: Math.max(0, Math.round(durationSeconds)) },
        tokenRef.current,
      ).catch(() => undefined);
    };

    currentRef.current = { path: pathname, startedAt: Date.now() };
    send(pathname, 0);

    return () => {
      const current = currentRef.current;
      if (current?.path === pathname) send(pathname, (Date.now() - current.startedAt) / 1000);
    };
  }, [pathname]);

  return null;
}

export { AnalyticsTracker };
