"use client";

import { useUser } from "@/context/UserContext";
import { SecuritySettings } from "@/components/SecuritySettings/page";
import { RiShieldKeyholeLine } from "react-icons/ri";
import styles from "./security.module.css";

export default function SecurityPage() {
  const { authenticatedUser } = useUser();

  if (!authenticatedUser) return null;

  return (
    <main className={styles.page}>
      <h1 className={styles.pageTitle}>
        <span className={styles.pageTitleIcon}><RiShieldKeyholeLine aria-hidden="true" /></span>
        <span>Segurança da conta</span>
      </h1>
      <SecuritySettings />
    </main>
  );
}
