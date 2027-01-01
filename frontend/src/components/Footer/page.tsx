// Style Sheet CSS
import styles from "./footer.module.css";
import Link from "next/link";

// Icons
import { RiTwitterXLine, RiDiscordLine, RiTelegram2Line } from "react-icons/ri";
import { IoPulseOutline } from "react-icons/io5";
import badgeStyles from "@/components/ScanBadge/scanbadge.module.css";

function Footer() {
  return (
    <footer className={styles.footer}>
      <h2>
        <span>
          © 2027 Kraken Mangas. Os direitos das obras pertencem aos mangakas. Se
          possível, apoiem as obras!
        </span>
        <span className={styles.version}>Alpha · 0.1.0</span>
      </h2>
      <div className={styles.iconsWrapper}>
        <span className={styles.socialLabel}>Siga-nos nas redes sociais</span>
        <div className={styles.socialLinks}>
          <span className={`${styles.socialX} ${styles.socialDisabled}`} role="img" aria-label="X do Kraken indisponível" data-tooltip="Em breve as redes estarão disponíveis">
            <RiTwitterXLine />
            <span className={`${badgeStyles.badgeTooltip} ${styles.socialTooltip}`} role="tooltip"><span>Em breve as redes estarão disponíveis</span></span>
          </span>
          <span className={`${styles.socialDiscord} ${styles.socialDisabled}`} role="img" aria-label="Discord do Kraken indisponível" data-tooltip="Em breve as redes estarão disponíveis">
            <RiDiscordLine />
            <span className={`${badgeStyles.badgeTooltip} ${styles.socialTooltip}`} role="tooltip"><span>Em breve as redes estarão disponíveis</span></span>
          </span>
          <span className={`${styles.socialTelegram} ${styles.socialDisabled}`} role="img" aria-label="Telegram do Kraken indisponível" data-tooltip="Em breve as redes estarão disponíveis">
            <RiTelegram2Line />
            <span className={`${badgeStyles.badgeTooltip} ${styles.socialTooltip}`} role="tooltip"><span>Em breve as redes estarão disponíveis</span></span>
          </span>
          <Link
            className={styles.socialStatus}
            href="/status"
            aria-label="Ver status do Kraken"
            title="Status do site"
          >
            <IoPulseOutline />
          </Link>
        </div>
      </div>
    </footer>
  );
}

export { Footer };
