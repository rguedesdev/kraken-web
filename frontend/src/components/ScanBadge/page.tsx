"use client";

import { useId } from "react";
import { MdVerified } from "react-icons/md";

import styles from "./scanbadge.module.css";

const scanBadgeTiers = [
  { name: "Sapphire", hex: "#0F52BA", minimumMangas: 100 },
  { name: "Ruby", hex: "#E0115F", minimumMangas: 60 },
  { name: "Emerald", hex: "#00674F", minimumMangas: 50 },
  { name: "Obsidian", hex: "#0B0B0B", minimumMangas: 45 },
  { name: "Amethyst", hex: "#4C1D95", minimumMangas: 40 },
  { name: "Aquamarine", hex: "#13B3AC", minimumMangas: 35 },
  { name: "Amber", hex: "#FF9C33", minimumMangas: 30 },
  { name: "Peridot", hex: "#A2D86B", minimumMangas: 25 },
  { name: "Morganite", hex: "#F7A8B8", minimumMangas: 20 },
  { name: "Pearl", hex: "#EAE0C8", minimumMangas: 15 },
  { name: "Gold", hex: "#DAA520", minimumMangas: 10 },
  { name: "Silver", hex: "#C0C0C0", minimumMangas: 5 },
  { name: "Bronze", hex: "#CD7F32", minimumMangas: 3 },
  { name: "Blue", hex: "#2196F3", minimumMangas: 1 },
] as const;

type ScanBadgeTier = (typeof scanBadgeTiers)[number];

function getScanBadgeTier(mangaCount: number): ScanBadgeTier | undefined {
  return scanBadgeTiers.reduce<ScanBadgeTier | undefined>((highestTier, tier) => {
    if (mangaCount < tier.minimumMangas) return highestTier;
    if (!highestTier || tier.minimumMangas > highestTier.minimumMangas) return tier;
    return highestTier;
  }, undefined);
}

function ScanBadge({ mangaCount, compact = false, showTooltip = true }: { mangaCount: number; compact?: boolean; showTooltip?: boolean }) {
  const tooltipId = useId();
  const badgeTier = getScanBadgeTier(mangaCount);
  if (!badgeTier) return null;

  return (
    <span
      className={styles.verifiedBadge}
      data-badge-tier={badgeTier.name.toLocaleLowerCase("en-US")}
      data-size={compact ? "compact" : "default"}
      style={{ color: badgeTier.hex }}
      role="img"
      aria-label={`Selo ${badgeTier.name}: ${badgeTier.minimumMangas} ou mais mangas traduzidos`}
      aria-describedby={showTooltip ? tooltipId : undefined}
      tabIndex={showTooltip ? 0 : undefined}
    >
      <MdVerified aria-hidden="true" />
      {showTooltip && (
        <span className={styles.badgeTooltip} id={tooltipId} role="tooltip">
          <strong>Selo {badgeTier.name}</strong>
          <span>Esta scan possui {badgeTier.minimumMangas.toLocaleString("pt-BR")} ou mais mangas traduzidos.</span>
        </span>
      )}
    </span>
  );
}

export { ScanBadge, scanBadgeTiers };
