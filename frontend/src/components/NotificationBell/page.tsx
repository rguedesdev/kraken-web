"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { FaRegBell } from "react-icons/fa";

import { useUser } from "@/context/UserContext";
import { graphqlRequest } from "@/lib/graphql";
import styles from "./notificationbell.module.css";

interface Notification {
  id: string;
  title: string;
  message: string;
  href: string;
  readAt?: string | null;
  createdAt: string;
}

function NotificationBell() {
  const { authToken } = useUser();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [items, setItems] = useState<Notification[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    if (!authToken) return;
    try {
      const data = await graphqlRequest<{ unreadNotificationCount: number }>(
        `query NotificationCount { unreadNotificationCount }`, {}, authToken,
      );
      setCount(data.unreadNotificationCount);
      if (open) {
        const list = await graphqlRequest<{ notifications: Notification[] }>(
          `query Notifications($limit: Int!) { notifications(limit: $limit) { id title message href readAt createdAt } }`,
          { limit: 8 }, authToken,
        );
        setItems(list.notifications);
      }
    } catch { /* Sessões expiradas ou servidor indisponível não interrompem a navegação. */ }
  }, [authToken, open]);

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    const interval = window.setInterval(() => void refresh(), 30_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  async function openNotifications() {
    setOpen((value) => !value);
    if (!authToken) return;
    try {
      const data = await graphqlRequest<{ notifications: Notification[] }>(
        `query Notifications($limit: Int!) { notifications(limit: $limit) { id title message href readAt createdAt } }`,
        { limit: 8 }, authToken,
      );
      setItems(data.notifications);
    } catch { /* O contador continua disponível mesmo se a lista falhar. */ }
  }

  async function markRead(id: string) {
    if (!authToken) return;
    try {
      await graphqlRequest(`mutation MarkNotificationRead($id: ID!) { markNotificationRead(id: $id) }`, { id }, authToken);
      setItems((current) => current.map((item) => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
      setCount((current) => Math.max(0, current - 1));
    } catch { /* Link segue funcionando mesmo se a marcação falhar. */ }
  }

  return (
    <div className={styles.wrapper} ref={ref}>
      <button className={styles.trigger} type="button" onClick={() => void openNotifications()} aria-label="Notificações" aria-expanded={open}>
        <FaRegBell aria-hidden="true" />
        {count > 0 && <span className={styles.badge}>{count > 99 ? "99+" : count}</span>}
      </button>
      {open && <div className={styles.panel} role="dialog" aria-label="Notificações">
        <div className={styles.panelHeader}><strong>Notificações</strong>{count > 0 && <span>{count} não lida{count === 1 ? "" : "s"}</span>}</div>
        {items.length === 0 ? <p className={styles.empty}>Você não tem notificações novas.</p> : items.map((item) => (
          <Link key={item.id} className={`${styles.item} ${item.readAt ? "" : styles.unread}`} href={item.href} onClick={() => void markRead(item.id)}>
            <strong>{item.title}</strong><span>{item.message}</span>
            <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString("pt-BR")}</time>
          </Link>
        ))}
        {items.some((item) => !item.readAt) && <button className={styles.markAll} type="button" onClick={async () => {
          await graphqlRequest(`mutation MarkAllNotificationsRead { markAllNotificationsRead }`, {}, authToken);
          setItems((current) => current.map((item) => ({ ...item, readAt: new Date().toISOString() })));
          setCount(0);
        }}>Marcar todas como lidas</button>}
      </div>}
    </div>
  );
}

export { NotificationBell };
