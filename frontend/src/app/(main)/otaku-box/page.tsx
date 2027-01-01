"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BsBoxSeam } from "react-icons/bs";
import { TbTruckDelivery, TbShoppingCart, TbPackage } from "react-icons/tb";
import { DEMO_BOX_STORAGE_KEY, type DemoBoxItem } from "@/lib/demo-commerce";
import { RequireAuth } from "@/components/RequireAuth/page";
import styles from "./otaku-box.module.css";

const steps = [
  { icon: TbShoppingCart, title: "Compre no OtaMart", description: "Escolha produtos elegíveis para o seu Otaku Box." },
  { icon: BsBoxSeam, title: "Acumule seus itens", description: "Suas compras ficam guardadas no warehouse até você decidir." },
  { icon: TbTruckDelivery, title: "Peça o envio", description: "Solicite tudo de uma vez e pague apenas um frete." },
];

export default function OtakuBoxPage() {
  const [items, setItems] = useState<DemoBoxItem[]>([]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        const saved = window.localStorage.getItem(DEMO_BOX_STORAGE_KEY);
        if (saved) setItems(JSON.parse(saved) as DemoBoxItem[]);
      } catch { /* modo demonstração local */ }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  function removeItem(id: string) {
    setItems((current) => {
      const next = current.filter((item) => item.id !== id);
      window.localStorage.setItem(DEMO_BOX_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }

  return (
    <RequireAuth>
    <main className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroIcon}><BsBoxSeam aria-hidden="true" /></div>
        <div><span className={styles.eyebrow}>WAREHOUSE DO OTACLUB</span><h1>Otaku <span>Box</span></h1><p>Junte suas compras e escolha quando quer receber tudo.</p></div>
      </section>
      {items.length === 0 ? <section className={styles.emptyCard} aria-label="Conteúdo do Otaku Box">
        <span className={styles.emptyIcon}><TbPackage aria-hidden="true" /></span>
        <span className={styles.sectionLabel}>SEU WAREHOUSE</span>
        <h2>Seu Otaku Box está vazio</h2>
        <p>Quando você comprar um produto elegível no OtaMart, ele aparecerá aqui até o momento do envio.</p>
        <Link href="/otamart">Explorar produtos</Link>
      </section> : <section className={styles.boxContents} aria-label="Itens no Otaku Box">
        <div className={styles.boxHeader}><div><span className={styles.sectionLabel}>SEU WAREHOUSE</span><h2>{items.length} {items.length === 1 ? "produto guardado" : "produtos guardados"}</h2><p>Seus itens estão reservados. Solicite o envio quando quiser.</p></div><button type="button" disabled>Solicitar envio demo</button></div>
        <div className={styles.itemGrid}>{items.map((item) => <article className={styles.boxItem} key={item.id}>{item.image ? <img src={item.image} alt={`Capa de ${item.name}`} /> : <span className={styles.itemPlaceholder}><BsBoxSeam aria-hidden="true" /></span>}<div><span>{item.category}</span><h3>{item.name}</h3><strong>{item.price} Otaku Pts</strong><button type="button" onClick={() => removeItem(item.id)}>Remover</button></div></article>)}</div>
      </section>}
      <section className={styles.howItWorks} aria-labelledby="how-title">
        <div><span className={styles.sectionLabel}>COMO FUNCIONA</span><h2 id="how-title">Um frete para várias compras</h2><p>Compre aos poucos, acumule no warehouse e solicite o envio quando fizer sentido para você.</p></div>
        <div className={styles.steps}>{steps.map(({ icon: Icon, title, description }, index) => <article className={styles.step} key={title}><span className={styles.stepNumber}>{index + 1}</span><span className={styles.stepIcon}><Icon aria-hidden="true" /></span><h3>{title}</h3><p>{description}</p></article>)}</div>
      </section>
    </main>
    </RequireAuth>
  );
}
