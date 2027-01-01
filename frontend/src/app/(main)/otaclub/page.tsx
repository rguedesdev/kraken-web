"use client";

import { useEffect, useState } from "react";
import { LiaSkullCrossbonesSolid } from "react-icons/lia";
import { TbCheck, TbLock, TbShoppingBag } from "react-icons/tb";
import { DEMO_CLUB_STORAGE_KEY } from "@/lib/demo-commerce";
import { RequireAuth } from "@/components/RequireAuth/page";
import styles from "./otaclub.module.css";

const benefits = [
  { icon: TbShoppingBag, title: "Produtos exclusivos", description: "Compre mangás e itens especiais no OtaMart, disponíveis apenas para membros." },
  { icon: TbLock, title: "Acesso antecipado", description: "Veja novos produtos e oportunidades de troca antes da abertura para a comunidade." },
  { icon: TbCheck, title: "Benefícios do clube", description: "Tenha uma área própria para acompanhar sua assinatura e as vantagens ativas." },
];

export default function OtaClubPage() {
  const [hasActiveSubscription, setHasActiveSubscription] = useState(false);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const saved = window.localStorage.getItem(DEMO_CLUB_STORAGE_KEY);
      if (saved) setHasActiveSubscription(saved === "active");
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  function toggleDemoSubscription() {
    const next = !hasActiveSubscription;
    setHasActiveSubscription(next);
    window.localStorage.setItem(DEMO_CLUB_STORAGE_KEY, next ? "active" : "inactive");
  }

  return (
    <RequireAuth>
    <main className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroIcon}><LiaSkullCrossbonesSolid aria-hidden="true" /></div>
        <div>
          <span className={styles.eyebrow}>CLUBE DA COMUNIDADE</span>
          <h1>Ota<span>Club</span></h1>
          <p>Mais vantagens para quem quer fazer parte do Kraken.</p>
        </div>
      </section>

      <section className={styles.statusCard} aria-label="Status da assinatura">
        <div className={styles.subscriptionTop}>
          <div>
            <span className={styles.sectionLabel}>MINHA ASSINATURA</span>
            <h2>{hasActiveSubscription ? "Assinatura ativa" : "Nenhuma assinatura ativa"}</h2>
            <p>{hasActiveSubscription ? "Seu acesso aos benefícios do OtaClub está liberado." : "Assine o clube para liberar os benefícios exclusivos."}</p>
          </div>
          <span className={`${styles.statusPill} ${hasActiveSubscription ? styles.active : ""}`}><i aria-hidden="true" />{hasActiveSubscription ? "Ativa" : "Não assinante"}</span>
        </div>
        {hasActiveSubscription && <>
          <hr className={styles.subscriptionDivider} />
          <div className={styles.subscriptionDetails}>
          <div><span>Plano</span><strong>OtaClub Mensal</strong></div>
          <div><span>Próxima renovação</span><strong>20 jan. 2027</strong></div>
          <div><span>Último pagamento</span><strong>20 dez. 2026</strong></div>
          <div><span>Forma de pagamento</span><strong>Cartão final 4242</strong></div>
          </div>
        </>}
        {!hasActiveSubscription && <>
          <hr className={styles.subscriptionDivider} />
          <div className={styles.subscriptionOffer}>
          <div>
            <span className={styles.sectionLabel}>PLANO OTACLUB</span>
            <h3>Tenha acesso ao clube completo</h3>
            <p>Assine para liberar produtos exclusivos no OtaMart e acompanhar suas vantagens em um só lugar.</p>
            <ul><li>Produtos exclusivos para membros</li><li>Acesso antecipado a novos itens</li><li>Participação no Otaku Box</li></ul>
          </div>
          <div className={styles.offerAction}><strong>R$ 9,90<small>/mês</small></strong><button type="button" onClick={toggleDemoSubscription}>Ativar assinatura demo</button></div>
          </div>
        </>}
      </section>

      <section className={styles.benefits} aria-labelledby="benefits-title">
        <div className={styles.heading}><span className={styles.sectionLabel}>VANTAGENS</span><h2 id="benefits-title">O que você ganha no OtaClub</h2><p>Uma assinatura pensada para quem quer aproveitar mais a comunidade.</p></div>
        <div className={styles.benefitGrid}>
          {benefits.map(({ icon: Icon, title, description }) => <article className={styles.benefit} key={title}><span className={styles.benefitIcon}><Icon aria-hidden="true" /></span><div><h3>{title}</h3><p>{description}</p></div></article>)}
        </div>
      </section>

      <section className={styles.cta}>
        <div><h2>{hasActiveSubscription ? "OtaClub ativo" : "Faça parte do OtaClub"}</h2><p>{hasActiveSubscription ? "Você pode aproveitar todos os benefícios do clube." : "OtaClub e OtaMart foram feitos para funcionar juntos."}</p></div>
        <button type="button" onClick={toggleDemoSubscription}>{hasActiveSubscription ? "Cancelar assinatura demo" : "Ativar assinatura demo"}</button>
      </section>

    </main>
    </RequireAuth>
  );
}
