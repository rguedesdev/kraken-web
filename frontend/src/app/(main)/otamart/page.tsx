"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { RiStore3Line } from "react-icons/ri";
import { RiBook2Line, RiGiftLine, RiTicket2Line, RiSparkling2Line } from "react-icons/ri";

import { useToast } from "@/context/ToastContext";
import { useUser } from "@/context/UserContext";
import { useShopInventory } from "@/hooks/useShopInventory";
import { SHOP_ITEMS } from "@/lib/otamart";
import { AvatarFrame, hasAvatarFrameOverlay } from "@/components/AvatarFrame/page";
import { ShopTextContent } from "@/components/ShopTextContent/page";
import { OtaProductCard } from "@/components/OtaProductCard/page";
import { DEMO_BOX_STORAGE_KEY, DEMO_CLUB_STORAGE_KEY, type DemoBoxItem } from "@/lib/demo-commerce";
import styles from "./otamart.module.css";

function OtaMartPage() {
  const { authenticatedUser } = useUser();
  const { showToast } = useToast();
  const accountKey = authenticatedUser?.id ?? authenticatedUser?.username ?? "demo";
  const { inventory, ready, buyItem, equipItem } = useShopInventory(accountKey, authenticatedUser?.username);
  const [pendingItem, setPendingItem] = useState<string | null>(null);
  const [confirmationItem, setConfirmationItem] = useState<(typeof SHOP_ITEMS)[number] | null>(null);
  const [pointsModal, setPointsModal] = useState<"earn" | "buy" | null>(null);
  const [purchaseAvatarPicture, setPurchaseAvatarPicture] = useState<string | null | undefined>(undefined);
  const [activeCollection, setActiveCollection] = useState<"products" | "name" | "profile">("name");
  const [demoBoxItems, setDemoBoxItems] = useState<DemoBoxItem[]>([]);
  const [clubModalOpen, setClubModalOpen] = useState(false);
  const [purchaseSuccessItem, setPurchaseSuccessItem] = useState<DemoBoxItem | null>(null);
  const [activeCategory, setActiveCategory] = useState<"all" | "fontStyle" | "fontColor" | "animation">("all");
  const nameItems = useMemo(() => SHOP_ITEMS.filter((item) => item.type !== "frame" && (activeCategory === "all" || item.type === activeCategory)), [activeCategory]);
  const frameItems = useMemo(() => SHOP_ITEMS.filter((item) => item.type === "frame"), []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DEMO_BOX_STORAGE_KEY);
      if (saved) setDemoBoxItems(JSON.parse(saved) as DemoBoxItem[]);
    } catch { /* modo demonstração local */ }
  }, []);

  function simulateProductPurchase(item: DemoBoxItem) {
    if (window.localStorage.getItem(DEMO_CLUB_STORAGE_KEY) !== "active") {
      setClubModalOpen(true);
      return;
    }
    setDemoBoxItems((current) => {
      if (current.some((entry) => entry.id === item.id)) return current;
      const next = [...current, item];
      window.localStorage.setItem(DEMO_BOX_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    setPurchaseSuccessItem(item);
  }

  useEffect(() => {
    if (!confirmationItem || confirmationItem.type !== "frame") {
      setPurchaseAvatarPicture(undefined);
      return;
    }
    setPurchaseAvatarPicture(authenticatedUser?.profilePicture ?? null);
  }, [confirmationItem, authenticatedUser]);

  async function handleItem(item: (typeof SHOP_ITEMS)[number]): Promise<boolean> {
    if (pendingItem) return false;
    setPendingItem(item.id);
    try {
      const owned = inventory.ownedItemIds.includes(item.id);
      const equipped = inventory.equipped[item.type] === item.id;
      if (owned) {
        if (equipped) return true;
        if (!await equipItem(item.id, item.type)) {
          const message = "Não foi possível aplicar o item. Tente novamente.";
          showToast(message, "error");
          return false;
        }
        const message = `${item.name} aplicado ao seu perfil.`;
        showToast(message, "success");
        return true;
      }

      if (!authenticatedUser) {
        const message = "Entre na sua conta para comprar itens.";
        showToast(message, "error");
        return false;
      }
      if (!await buyItem(item)) {
        const message = inventory.balance < item.price ? `Saldo insuficiente para comprar ${item.name}.` : "Não foi possível concluir a compra. Tente novamente.";
        showToast(message, "error");
        return false;
      }

      const message = `${item.name} comprado. Você já pode aplicar quando quiser.`;
      showToast(message, "success");
      return true;
    } finally {
      setPendingItem(null);
    }
  }

  function selectItemAction(item: (typeof SHOP_ITEMS)[number]) {
    const owned = inventory.ownedItemIds.includes(item.id);
    if (owned) {
      void handleItem(item);
      return;
    }
    if (!authenticatedUser) {
      showToast("Entre na sua conta para comprar itens.", "error");
      return;
    }
    setConfirmationItem(item);
  }

  async function confirmPurchase() {
    if (!confirmationItem) return;
    if (await handleItem(confirmationItem)) setConfirmationItem(null);
  }

  useEffect(() => {
    if (!pointsModal) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPointsModal(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pointsModal]);

  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <span className={styles.heroIcon}><RiStore3Line aria-hidden="true" /></span>
        <div className={styles.heroCopy}>
          <span className={styles.eyebrow}>LOJA DA COMUNIDADE</span>
          <h1>Ota<span>Mart</span></h1>
          <p>Personalize seu perfil com itens que você conquista lendo.</p>
        </div>
        <div className={styles.wallet} id="wallet">
          <span className={styles.walletLabel}>Saldo em pontos</span>
          <strong><span className="points-icon" style={{ position: "relative", top: "0" }} aria-hidden="true">◈</span><span>{ready ? inventory.balance.toLocaleString("pt-BR") : "…"}</span><small>Otaku Points</small></strong>
          <span className={styles.walletNote}>Pontos ganhos com suas leituras</span>
          <div className={styles.walletActions}>
            <button type="button" onClick={() => setPointsModal("earn")}>Como ganhar pontos</button>
            <button type="button" onClick={() => setPointsModal("buy")}>Comprar Pontos</button>
          </div>
        </div>
      </section>

      <nav className={styles.collectionTabs} aria-label="Seções da OtaMart">
        <button type="button" className={activeCollection === "name" ? styles.collectionActive : ""} aria-pressed={activeCollection === "name"} onClick={() => setActiveCollection("name")}><span className={styles.tabNamePreview}>Aa</span><span>Nome</span><small>Fontes e efeitos</small></button>
        <button type="button" className={activeCollection === "profile" ? styles.collectionActive : ""} aria-pressed={activeCollection === "profile"} onClick={() => setActiveCollection("profile")}><span className={styles.tabAvatarPreview}>O</span><span>Avatar</span><small>Molduras de perfil</small></button>
        <button type="button" className={styles.collectionComingSoon} aria-pressed="false" disabled><RiGiftLine aria-hidden="true" /><span>Produtos</span><small>Troque por pontos</small><em className={styles.collectionBadge}>Em breve</em></button>
      </nav>

      {activeCollection === "name" && <section className={styles.shelf} id="vitrine" aria-labelledby="name-title">
        <div className={styles.sectionHeading}>
          <div><h2 id="name-title">Seu nome, seu estilo</h2><p>Escolha como seu nome aparece pela comunidade.</p></div>
        </div>
        <div className={styles.filters} aria-label="Categorias">
          <button type="button" className={activeCategory === "all" ? styles.filterActive : ""} aria-pressed={activeCategory === "all"} onClick={() => setActiveCategory("all")}>Todos</button>
          <button type="button" className={activeCategory === "fontStyle" ? styles.filterActive : ""} aria-pressed={activeCategory === "fontStyle"} onClick={() => setActiveCategory("fontStyle")}>Estilo de fonte</button>
          <button type="button" className={activeCategory === "fontColor" ? styles.filterActive : ""} aria-pressed={activeCategory === "fontColor"} onClick={() => setActiveCategory("fontColor")}>Cor de fonte</button>
          <button type="button" className={activeCategory === "animation" ? styles.filterActive : ""} aria-pressed={activeCategory === "animation"} onClick={() => setActiveCategory("animation")}>Animação</button>
        </div>
        <div className={styles.products}>
          {nameItems.map((product) => {
            const owned = inventory.ownedItemIds.includes(product.id);
            const equipped = inventory.equipped[product.type] === product.id;
            return <article className={styles.product} key={product.id}>
              <div className={`${styles.productArt} ${styles[product.className] ?? ""}`}>
                {product.type === "fontStyle" ? (
                  <span className={`${styles.namePreview} ${styles[product.className] ?? ""}`} data-font={product.className} data-text={product.preview}>{product.preview}</span>
                ) : product.type === "fontColor" ? (
                  <span className={styles.colorPreview} data-font-color={product.id} style={{ backgroundImage: product.gradient, color: product.color, WebkitTextFillColor: product.color, textShadow: product.glow }}>{product.preview}</span>
                ) : product.type === "animation" ? (
                  <span className={styles.namePreview} data-animation={product.className} data-text={product.preview} aria-label={product.preview}><ShopTextContent text={product.preview} animation={product.className} /></span>
                ) : (
                  <AvatarFrame frame={product.className}>
                    <span className={styles.avatarPreview} data-frame={hasAvatarFrameOverlay(product.className) ? undefined : product.className} style={product.gradient && !hasAvatarFrameOverlay(product.className) ? { "--shop-frame-gradient": product.gradient } as CSSProperties : undefined}>{product.preview}</span>
                  </AvatarFrame>
                )}
              </div>
              <div className={styles.productInfo}>
                <div><h3>{product.name}</h3><p>{product.typeLabel}</p></div>
                <div className={styles.productBottom}>
                  <strong className={styles.productPrice}>
                    <span className="points-icon" aria-hidden="true">◈</span>
                    <span>{product.price.toLocaleString("pt-BR")}</span>
                    <small>Otaku Pts</small>
                  </strong>
                  <button type="button" disabled={!ready || equipped || pendingItem !== null || (!authenticatedUser && !owned)} onClick={() => selectItemAction(product)}>
                    {pendingItem === product.id ? "Processando…" : equipped ? "Aplicado" : owned ? "Aplicar agora" : authenticatedUser ? "Comprar" : "Entre para comprar"}
                  </button>
                </div>
              </div>
            </article>
          })}
        </div>
      </section>}
      {activeCollection === "profile" && <section className={`${styles.shelf} ${styles.profileShelf}`} aria-labelledby="profile-items-title">
        <div className={styles.sectionHeading}>
          <div><h2 id="profile-items-title">Destaque seu avatar</h2><p>Molduras para deixar sua presença ainda mais sua.</p></div>
        </div>
        <div className={styles.products}>
          {frameItems.map((product) => {
            const owned = inventory.ownedItemIds.includes(product.id);
            const equipped = inventory.equipped[product.type] === product.id;
            return <article className={styles.product} key={product.id}>
              <div className={`${styles.productArt} ${styles[product.className] ?? ""}`}><AvatarFrame frame={product.className}><span className={styles.avatarPreview} data-frame={hasAvatarFrameOverlay(product.className) ? undefined : product.className} style={product.gradient && !hasAvatarFrameOverlay(product.className) ? { "--shop-frame-gradient": product.gradient } as CSSProperties : undefined}>{product.preview}</span></AvatarFrame></div>
              <div className={styles.productInfo}><div><h3>{product.name}</h3><p>{product.typeLabel}</p></div><div className={styles.productBottom}><strong className={styles.productPrice}><span className="points-icon" aria-hidden="true">◈</span><span>{product.price.toLocaleString("pt-BR")}</span><small>Otaku Pts</small></strong><button type="button" disabled={!ready || equipped || pendingItem !== null || (!authenticatedUser && !owned)} onClick={() => selectItemAction(product)}>{pendingItem === product.id ? "Processando…" : equipped ? "Aplicado" : owned ? "Aplicar agora" : authenticatedUser ? "Comprar" : "Entre para comprar"}</button></div></div>
            </article>;
          })}
        </div>
      </section>}
      {activeCollection === "products" && <section className={`${styles.shelf} ${styles.goodsShelf}`} aria-labelledby="goods-title">
        <div className={styles.sectionHeading}>
          <div><h2 id="goods-title">Produtos da comunidade</h2><p>Uma nova área para trocar seus pontos por benefícios e itens especiais.</p></div>
          <span className={styles.comingSoonLabel}>Requer assinatura OtaClub</span>
        </div>
        <div className={styles.productModels}>
          <OtaProductCard image="/otamart/one-piece-116.jpg" imageAlt="Capa do mangá One Piece volume 116" icon={<RiBook2Line />} category="Mangá físico" name="One Piece — volume 116" description="Edição impressa disponível para troca com seus pontos Otaku." price="1.200" acquired={demoBoxItems.some((item) => item.id === "one-piece-116")} onAcquire={() => simulateProductPurchase({ id: "one-piece-116", name: "One Piece — volume 116", category: "Mangá físico", price: "1.200", image: "/otamart/one-piece-116.jpg" })} />
          <OtaProductCard icon={<RiTicket2Line />} category="Mangá físico" name="Volume em destaque #01" description="Um novo volume para ampliar sua coleção de mangás." price="1.500" acquired={demoBoxItems.some((item) => item.id === "featured-01")} onAcquire={() => simulateProductPurchase({ id: "featured-01", name: "Volume em destaque #01", category: "Mangá físico", price: "1.500" })} />
          <OtaProductCard icon={<RiSparkling2Line />} category="Edição especial" name="Volume colecionável #01" description="Edição especial para quem gosta de guardar cada detalhe." price="2.400" acquired={demoBoxItems.some((item) => item.id === "collector-01")} onAcquire={() => simulateProductPurchase({ id: "collector-01", name: "Volume colecionável #01", category: "Edição especial", price: "2.400" })} />
          <OtaProductCard icon={<RiBook2Line />} category="Mangá físico" name="Clássico da semana" description="Escolha um clássico e troque seus pontos por uma nova leitura." price="1.800" acquired={demoBoxItems.some((item) => item.id === "classic-week")} onAcquire={() => simulateProductPurchase({ id: "classic-week", name: "Clássico da semana", category: "Mangá físico", price: "1.800" })} />
        </div>
      </section>}
      {confirmationItem && authenticatedUser && (
        <div className={styles.purchaseBackdrop} onMouseDown={(event) => { if (event.target === event.currentTarget && pendingItem === null) setConfirmationItem(null); }}>
          <section className={styles.purchaseModal} role="dialog" aria-modal="true" aria-labelledby="purchase-title" aria-describedby="purchase-description" onKeyDown={(event) => { if (event.key === "Escape" && pendingItem === null) setConfirmationItem(null); }}>
            <h2 id="purchase-title">Confirmar compra</h2>
            <p id="purchase-description">Você está prestes a comprar <strong>{confirmationItem.name}</strong> por {confirmationItem.price.toLocaleString("pt-BR")} Otaku Point{confirmationItem.price === 1 ? "" : "s"}. Veja como ficará no seu perfil:</p>
            {confirmationItem.type === "animation" && (
              <div className={styles.animationCompatibility} role="note" aria-label="Compatibilidade da animação">
                <p><strong>Fonte:</strong> {confirmationItem.animationFontBehavior === "own" ? "a fonte equipada não altera este efeito." : "respeita a fonte equipada no perfil."}</p>
                <span className={styles.animationCompatibilitySeparator} aria-hidden="true">|</span>
                <p><strong>Cor:</strong> {confirmationItem.animationColorBehavior === "own" ? "a cor equipada não altera este efeito." : confirmationItem.animationColorBehavior === "combined" ? "combina a cor equipada com brilhos ou sombras próprios." : "respeita a cor equipada no perfil."}</p>
              </div>
            )}
            <div className={`${styles.purchasePreview} ${confirmationItem.type === "fontStyle" ? styles[confirmationItem.className] ?? "" : ""}`}>
              {confirmationItem.type === "fontStyle" ? (
                <span className={`${styles.namePreview} ${styles[confirmationItem.className] ?? ""}`} data-font={confirmationItem.className} data-text={authenticatedUser.name}>{authenticatedUser.name}</span>
              ) : confirmationItem.type === "fontColor" ? (
                <span className={styles.colorPreview} data-font-color={confirmationItem.id} style={{ backgroundImage: confirmationItem.gradient, color: confirmationItem.color, WebkitTextFillColor: confirmationItem.color, textShadow: confirmationItem.glow }}>{authenticatedUser.name}</span>
              ) : confirmationItem.type === "animation" ? (
                <span className={styles.namePreview} data-animation={confirmationItem.className} data-text={authenticatedUser.name} aria-label={authenticatedUser.name}><ShopTextContent text={authenticatedUser.name} animation={confirmationItem.className} /></span>
              ) : (
                <AvatarFrame frame={confirmationItem.className}>
                  {purchaseAvatarPicture === undefined ? (
                    <span className={styles.purchaseAvatarFallback} aria-hidden="true">O</span>
                  ) : purchaseAvatarPicture ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className={styles.purchaseAvatarPhoto} data-frame={hasAvatarFrameOverlay(confirmationItem.className) ? undefined : confirmationItem.className} style={confirmationItem.gradient && !hasAvatarFrameOverlay(confirmationItem.className) ? { "--shop-frame-gradient": confirmationItem.gradient, backgroundImage: `linear-gradient(#292b37, #292b37), ${confirmationItem.gradient}` } as CSSProperties : undefined} src={purchaseAvatarPicture} alt={`Prévia da foto de ${authenticatedUser.name}`} />
                  ) : (
                    <span className={styles.purchaseAvatarFallback} data-frame={hasAvatarFrameOverlay(confirmationItem.className) ? undefined : confirmationItem.className} style={confirmationItem.gradient && !hasAvatarFrameOverlay(confirmationItem.className) ? { "--shop-frame-gradient": confirmationItem.gradient, backgroundImage: `linear-gradient(#292b37, #292b37), ${confirmationItem.gradient}` } as CSSProperties : undefined} aria-hidden="true">O</span>
                  )}
                </AvatarFrame>
              )}
            </div>
            <div className={styles.purchaseActions}>
              <button type="button" disabled={pendingItem !== null} onClick={() => setConfirmationItem(null)} autoFocus>Cancelar</button>
              <button type="button" className={styles.confirmPurchase} disabled={pendingItem !== null} onClick={() => void confirmPurchase()}>
                {pendingItem === confirmationItem.id ? "Comprando…" : "Confirmar compra"}
              </button>
            </div>
          </section>
        </div>
      )}
      {pointsModal && (
        <div
          className={styles.purchaseBackdrop}
          onMouseDown={(event) => { if (event.target === event.currentTarget) setPointsModal(null); }}
        >
          <section
            className={styles.infoModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="points-modal-title"
            aria-describedby="points-modal-description"
          >
            {pointsModal === "buy" && <span className={styles.comingSoon}>Em Breve</span>}
            <div className={styles.infoModalHeading}>
              <span className={styles.infoModalIcon}><span className="points-icon" aria-hidden="true">◈</span></span>
              <h2 id="points-modal-title">{pointsModal === "earn" ? "Como ganhar pontos" : "Comprar Pontos"}</h2>
            </div>
            {pointsModal === "earn" ? (
              <>
                <ul className={styles.infoModalList} id="points-modal-description">
                  <li>Você ganha pontos ao ler capítulos de mangás no Kraken.</li>
                  <li>Quanto mais capítulos você ler, mais pontos poderá acumular para usar no OtaMart.</li>
                </ul>
              </>
            ) : (
              <>
                <ul className={styles.infoModalText} id="points-modal-description">
                  <li>Estamos trabalhando para implementar um sistema de pagamentos seguro. Em breve, você poderá comprar pontos para usar no OtaMart.</li>
                </ul>
              </>
            )}
            <div className={styles.purchaseActions}>
              <button type="button" onClick={() => setPointsModal(null)}>Fechar</button>
            </div>
          </section>
        </div>
      )}
      {clubModalOpen && (
        <div className={styles.purchaseBackdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) setClubModalOpen(false); }}>
          <section className={styles.infoModal} role="dialog" aria-modal="true" aria-labelledby="club-modal-title" aria-describedby="club-modal-description">
            <div className={styles.infoModalHeading}><span className={styles.infoModalIcon}><RiStore3Line aria-hidden="true" /></span><h2 id="club-modal-title">Assinatura OtaClub necessária</h2></div>
            <p id="club-modal-description">Os produtos do OtaMart são exclusivos para assinantes do OtaClub. Ative uma assinatura para simular a troca e guardar os produtos no seu Otaku Box.</p>
            <div className={styles.purchaseActions}><button type="button" onClick={() => setClubModalOpen(false)}>Agora não</button><Link className={styles.confirmPurchase} href="/otaclub">Conhecer o OtaClub</Link></div>
          </section>
        </div>
      )}
      {purchaseSuccessItem && (
        <div className={styles.purchaseBackdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) setPurchaseSuccessItem(null); }}>
          <section className={styles.infoModal} role="dialog" aria-modal="true" aria-labelledby="purchase-success-title" aria-describedby="purchase-success-description">
            <div className={styles.infoModalHeading}><span className={styles.infoModalIcon}><RiStore3Line aria-hidden="true" /></span><h2 id="purchase-success-title">Produto adquirido</h2></div>
            <p id="purchase-success-description"><strong>{purchaseSuccessItem.name}</strong> foi adicionado ao seu Otaku Box. Você poderá acumular outros produtos e solicitar um único envio depois.</p>
            <div className={styles.purchaseActions}><button type="button" onClick={() => setPurchaseSuccessItem(null)}>Continuar no OtaMart</button><Link className={styles.confirmPurchase} href="/otaku-box">Ver meu Otaku Box</Link></div>
          </section>
        </div>
      )}
    </main>
  );
}

export default OtaMartPage;
