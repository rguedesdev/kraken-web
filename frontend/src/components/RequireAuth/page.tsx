"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

import { useUser } from "@/context/UserContext";

function RequireAuth({ children, paths }: { children: React.ReactNode; paths?: readonly string[] }) {
  const { authenticatedUser, authLoading } = useUser();
  const pathname = usePathname();
  const router = useRouter();
  const protectedRoute = !paths || paths.includes(pathname);

  useEffect(() => {
    if (protectedRoute && !authLoading && !authenticatedUser) {
      router.replace(`/signin?next=${encodeURIComponent(pathname)}`);
    }
  }, [authLoading, authenticatedUser, pathname, protectedRoute, router]);

  if (protectedRoute && (authLoading || !authenticatedUser)) {
    return <div style={{ minHeight: "100dvh", width: "100%" }} aria-busy="true" aria-label="Verificando autenticação" />;
  }
  return children;
}

export { RequireAuth };
