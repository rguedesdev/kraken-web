"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BsBackpack2 } from "react-icons/bs";
import { LuAppWindowMac, LuSquareLibrary } from "react-icons/lu";
import { TbApps, TbGripVertical } from "react-icons/tb";
import { useUser } from "@/context/UserContext";
import styles from "./more.module.css";

const options = [
  {
    href: "/download",
    title: "Kraken Desktop",
    description: "Baixe o Kraken Desktop para criar e administrar suas Scans ou colaborar.",
    icon: LuAppWindowMac,
    accent: "green",
  },
  {
    href: "/library",
    title: "Minha biblioteca",
    description: "Acesse rapidamente as obras que você acompanha.",
    icon: LuSquareLibrary,
    accent: "blue",
  },
  {
    href: "/inventory",
    title: "Meu inventário",
    description: "Veja seus itens e recompensas dentro do Kraken.",
    icon: BsBackpack2,
    accent: "amber",
  },
];

const MORE_ORDER_STORAGE_KEY = "kraken-more-card-order";

export default function MorePage() {
  const { authenticatedUser } = useUser();
  const [orderedOptions, setOrderedOptions] = useState(options);
  const [orderLoaded, setOrderLoaded] = useState(false);
  const [previewOptions, setPreviewOptions] = useState<typeof options | null>(null);
  const [dragStartOptions, setDragStartOptions] = useState<typeof options | null>(null);
  const [draggedHref, setDraggedHref] = useState<string | null>(null);
  const [dragOverHref, setDragOverHref] = useState<string | null>(null);

  useEffect(() => {
    const username = authenticatedUser?.username?.toLowerCase();
    const storageKey = username ? `${MORE_ORDER_STORAGE_KEY}:${username}` : MORE_ORDER_STORAGE_KEY;
    let active = true;
    setOrderLoaded(false);
    const frame = window.requestAnimationFrame(() => {
      if (!active) return;
      try {
        const savedOrder = JSON.parse(window.localStorage.getItem(storageKey) || "[]") as string[];
        const byHref = new Map(options.map((option) => [option.href, option]));
        const saved = savedOrder.map((href) => byHref.get(href)).filter((option): option is (typeof options)[number] => Boolean(option));
        const hasAllCurrentCards = options.every((option) => savedOrder.includes(option.href));
        if (saved.length > 0) {
          const nextOrder = hasAllCurrentCards ? saved : options;
          setOrderedOptions(nextOrder);
          if (!hasAllCurrentCards) window.localStorage.setItem(storageKey, JSON.stringify(options.map((option) => option.href)));
        }
      } catch { /* mantém a ordem padrão */ }
      setOrderLoaded(true);
    });
    return () => { active = false; window.cancelAnimationFrame(frame); };
  }, [authenticatedUser?.username]);

  function reorderCards(targetHref: string, sourceHref = draggedHref) {
    if (!sourceHref || sourceHref === targetHref) return;
    const next = [...orderedOptions];
    const fromIndex = next.findIndex((option) => option.href === sourceHref);
    const toIndex = next.findIndex((option) => option.href === targetHref);
    [next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
    setOrderedOptions(next);
    const username = authenticatedUser?.username?.toLowerCase();
    const storageKey = username ? `${MORE_ORDER_STORAGE_KEY}:${username}` : MORE_ORDER_STORAGE_KEY;
    window.localStorage.setItem(storageKey, JSON.stringify(next.map((option) => option.href)));
  }

  function previewSwap(targetSlot: number) {
    if (!draggedHref) return;
    const base = dragStartOptions || orderedOptions;
    const sourceIndex = base.findIndex((option) => option.href === draggedHref);
    if (sourceIndex < 0) return;
    if (targetSlot === sourceIndex) {
      setPreviewOptions([...base]);
      return;
    }
    const next = [...base];
    [next[sourceIndex], next[targetSlot]] = [next[targetSlot], next[sourceIndex]];
    setPreviewOptions(next);
  }

  function finishDrop(event: React.DragEvent, targetHref: string) {
    event.preventDefault();
    event.stopPropagation();
    const sourceHref = event.dataTransfer.getData("text/plain") || draggedHref;
    if (previewOptions && sourceHref) {
      setOrderedOptions(previewOptions);
      const username = authenticatedUser?.username?.toLowerCase();
      const storageKey = username ? `${MORE_ORDER_STORAGE_KEY}:${username}` : MORE_ORDER_STORAGE_KEY;
      window.localStorage.setItem(storageKey, JSON.stringify(previewOptions.map((option) => option.href)));
    } else {
      reorderCards(targetHref, sourceHref);
    }
    setDraggedHref(null);
    setDragOverHref(null);
    setPreviewOptions(null);
    setDragStartOptions(null);
  }

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.hero}>
          <span className={styles.heroIcon}><TbApps aria-hidden="true" /></span>
          <div>
            <span className={styles.eyebrow}>MAIS DO KRAKEN</span>
            <h1>Encontre tudo em um só lugar</h1>
            <p>Acesse recursos e áreas da comunidade que não cabem no menu principal.</p>
          </div>
        </header>

        <div className={styles.grid}>
          {orderLoaded && (previewOptions || orderedOptions).map(({ href, title, description, icon: Icon, accent }, slotIndex) => (
            <article className={`${styles.card} ${draggedHref === href ? styles.dragging : ""} ${dragOverHref === href ? styles.dragOver : ""}`} key={href} draggable onDragStart={(event) => { event.dataTransfer.setData("text/plain", href); event.dataTransfer.effectAllowed = "move"; setDraggedHref(href); setDragStartOptions([...orderedOptions]); setPreviewOptions([...orderedOptions]); }} onDragOver={(event) => { event.preventDefault(); setDragOverHref(href); previewSwap(slotIndex); }} onDrop={(event) => finishDrop(event, href)} onDragEnd={() => { setDraggedHref(null); setDragOverHref(null); setPreviewOptions(null); setDragStartOptions(null); }} aria-label={`${title}. Arraste para reorganizar`}>
              <span className={`${styles.icon} ${styles[accent]}`}>
                {Icon && <Icon aria-hidden="true" />}
              </span>
              <span className={styles.cardContent}>
                <span className={styles.cardTitle}>{title}</span>
                <span className={styles.cardDescription}>{description}</span>
              </span>
              <span className={styles.dragHandle} aria-hidden="true"><TbGripVertical /></span>
              <span className={styles.arrow} aria-hidden="true">→</span>
              <Link className={styles.cardLink} href={href} aria-label={title} draggable={false} onDragOver={(event) => { event.preventDefault(); event.stopPropagation(); setDragOverHref(href); previewSwap(slotIndex); }} onDrop={(event) => finishDrop(event, href)} />
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
