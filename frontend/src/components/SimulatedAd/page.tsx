import styles from "./simulatedad.module.css";

function SimulatedAd() {
  return (
    <aside className={styles.container} aria-label="Espaço publicitário demonstrativo">
      <ins
        id="tako-ad-slot"
        className={`adsbygoogle adsbox ad-banner ad-placement ad-unit advertisement ${styles.ad}`}
        data-ad-slot="demo"
      >
        <span className={styles.label}>Espaço destinado a anúncios futuros</span>
        <strong>Este espaço ajudará a manter o Kraken ativo e gratuito</strong>
      </ins>
    </aside>
  );
}

export { SimulatedAd };
