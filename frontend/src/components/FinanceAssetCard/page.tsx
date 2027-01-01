import Image from "next/image";

import styles from "@/app/(main)/wallet/wallet.module.css";

type FinanceAssetCardData = {
  name: string;
  symbol: string;
  balance: number;
  price: number;
};

const LOGOS: Record<string, string> = {
  OTK: "/branding/otakoin-logo.png",
  BER: "/branding/berry-logo-black.png",
  ZEN: "/branding/zeni-logo.png",
  WLG: "/branding/woolong-logo.png",
  DLC: "/branding/dalc-logo.png",
  JNY: "/branding/jenny-logo.png",
  JWL: "/branding/jewel-logo.png",
  DBD: "/branding/double-dollar-logo.png",
  PKD: "/branding/pokedollar-logo.png",
};

const logoClass = (symbol: string) => ({
  OTK: styles.cryptoOtkLogo,
  BER: styles.cryptoBerryLogo,
  ZEN: styles.cryptoZeniLogo,
  WLG: styles.cryptoWoolongLogo,
  DLC: styles.cryptoDalcLogo,
  JNY: styles.cryptoJennyLogo,
  JWL: styles.cryptoJewelLogo,
  DBD: styles.cryptoDoubleDollarLogo,
  PKD: styles.cryptoPokedollarLogo,
}[symbol] ?? styles.cryptoLogo);

const formatFinanceAmount = (value: number) => value.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

function FinanceAssetCard({ asset }: { asset: FinanceAssetCardData }) {
  return (
    <article className={styles.cryptoAsset}>
      <div className={styles.cryptoAssetName}>
        <span className={styles.cryptoLogoFrame}>
          <Image className={logoClass(asset.symbol)} src={LOGOS[asset.symbol] ?? LOGOS.OTK} alt="" width={44} height={44} quality={100} />
        </span>
        <span><strong>{asset.name}</strong><small>{asset.symbol}</small></span>
      </div>
      <hr className={styles.cryptoDivider} />
      <div><strong>{formatFinanceAmount(asset.balance)} {asset.symbol}</strong><small>Quantidade</small></div>
      <div><strong>US$ {formatFinanceAmount(asset.balance * asset.price)}</strong><small>Valor total</small></div>
      <div><strong>US$ {formatFinanceAmount(asset.price)}</strong><small>Preço atual</small></div>
    </article>
  );
}

export { FinanceAssetCard };
export type { FinanceAssetCardData };
