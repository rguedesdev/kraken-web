"use client";

import Link from "next/link";
import { GiEvilBook } from "react-icons/gi";
import { RiQuillPenLine } from "react-icons/ri";
import { TbProgressCheck } from "react-icons/tb";

import { formatMangakaName, mangaPath, splitMangakaNames, type MangaCardData, type MangaTranslation } from "@/lib/catalog";
import { MediaImage } from "@/components/MediaImage/page";
import styles from "@/components/MangaCard/mangacard.module.css";

type MangaCardItemProps = {
  manga: MangaCardData;
  translation?: MangaTranslation;
  showAdultMarker?: boolean;
  onRemove?: () => void;
};

function MangaCardItem({ manga, translation, showAdultMarker = true, onRemove }: MangaCardItemProps) {
  const card = (
    <article className={styles.mangaCard}>
      <figure>
        <div className={styles.mangaWraper}>
          <MediaImage className={styles.mangaCover} source={manga.mangaCover} alt={`Capa de ${manga.title}`} />
        </div>
        <figcaption className={styles.mangaInfo}>
          <div className={styles.mangaInfoLine}><GiEvilBook size={16} /><span>{manga.title}{showAdultMarker && manga.isAdult ? " · +18" : ""}</span></div>
          <hr className={styles.hrFaded} />
          <div className={styles.mangaInfoLine}><RiQuillPenLine size={16} /><span>{splitMangakaNames(manga.mangaka).map(formatMangakaName).join(" · ")}</span></div>
          {translation && (
            <>
              <hr className={styles.hrFaded} />
              <div className={styles.mangaInfoLine}><TbProgressCheck size={16} /><span>{translation.translationStatus === "COMPLETED" ? "Concluído" : translation.translationStatus === "PAUSED" ? "Pausado" : "Em andamento"}</span></div>
            </>
          )}
        </figcaption>
      </figure>
    </article>
  );

  const cardLink = <Link href={mangaPath(manga)} className={styles.cardLink} aria-label={`Abrir ${manga.title}`}>{card}</Link>;
  if (!onRemove) return cardLink;
  return <div className={styles.cardShell}>{cardLink}<button className={styles.removeFromLibrary} type="button" aria-label={`Remover ${manga.title} da biblioteca`} title="Remover da biblioteca" onClick={onRemove} /></div>;
}

export { MangaCardItem };
