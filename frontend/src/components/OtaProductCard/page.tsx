import type { ReactNode } from "react";
import Image from "next/image";
import styles from "./otaproductcard.module.css";

export type OtaProductCardProps = {
  icon: ReactNode;
  category: string;
  name: string;
  description: string;
  price: string;
  image?: string;
  imageAlt?: string;
  acquired?: boolean;
  onAcquire?: () => void;
};

export function OtaProductCard({ icon, category, name, description, price, image, imageAlt = "", acquired = false, onAcquire }: OtaProductCardProps) {
  return (
    <article className={styles.card}>
      <div className={styles.art}>
        {image ? <Image className={styles.cover} src={image} alt={imageAlt} width={180} height={284} /> : <span className={styles.icon} aria-hidden="true">{icon}</span>}
      </div>
      <div className={styles.body}>
        <span className={styles.category}>{category}</span>
        <h3>{name}</h3>
        <p>{description}</p>
        <div className={styles.footer}>
          <strong><span className="points-icon" aria-hidden="true">◈</span>{price}<small> Otaku Pts</small></strong>
          <button type="button" disabled={acquired} onClick={onAcquire}>{acquired ? "No Otaku Box" : "Simular troca"}</button>
        </div>
      </div>
    </article>
  );
}
