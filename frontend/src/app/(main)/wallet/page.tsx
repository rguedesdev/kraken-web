"use client";

import { useEffect, useState } from "react";
import { HiOutlineBookOpen } from "react-icons/hi2";
import { IoBagHandleOutline, IoWalletOutline } from "react-icons/io5";
import { RiCopperCoinLine } from "react-icons/ri";

import { useUser } from "@/context/UserContext";
import { useShopInventory } from "@/hooks/useShopInventory";
import styles from "./wallet.module.css";

function WalletPage() {
  const { authenticatedUser } = useUser();
  const accountKey = authenticatedUser?.id ?? authenticatedUser?.username ?? "demo";
  const { inventory, ready } = useShopInventory(accountKey, authenticatedUser?.username);
  const transactions = inventory.transactions.slice(0, 10);
  const [pointsModal, setPointsModal] = useState<"earn" | "buy" | null>(null);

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
      <header className={styles.hero}>
        <span className={styles.heroIcon}><IoWalletOutline aria-hidden="true" /></span>
        <div><h1>Wallet</h1></div>
      </header>

      <section className={styles.balanceCard} aria-label="Saldo atual">
        <span className={styles.balanceLabel}>Saldo em pontos</span>
        <strong><RiCopperCoinLine /> {ready ? inventory.balance.toLocaleString("pt-BR") : "…"} <small>Otaku pts</small></strong>
        <span className={styles.balanceNote}>Pontos disponíveis para usar na loja.</span>
        <div className={styles.walletActions}>
          <button type="button" onClick={() => setPointsModal("earn")}>Como ganhar pontos</button>
          <button type="button" onClick={() => setPointsModal("buy")}>Comprar Pontos</button>
        </div>
      </section>

      <section className={styles.transactions} aria-labelledby="transactions-title">
        <div className={styles.sectionHeading}>
          <div><h2 id="transactions-title">Últimas atividades</h2></div>
          {transactions.length > 0 && <span className={styles.count}>{transactions.length} {transactions.length === 1 ? "transação" : "transações"}</span>}
        </div>
        {!ready ? <p className={styles.empty}>Carregando seu histórico…</p> : transactions.length === 0 ? (
          <div className={styles.emptyState}>
            <strong>Nenhuma transação disponível</strong>
          </div>
        ) : (
          <div className={styles.transactionTableWrap}>
            <table className={styles.transactionTable}>
              <thead><tr><th scope="col">Item</th><th scope="col">Data</th><th scope="col">Valor</th></tr></thead>
              <tbody>{transactions.map((transaction) => (
                <tr key={transaction.id}>
                  <td><span className={styles.transactionItem}><span className={styles.transactionIcon}>{transaction.type === "CHAPTER_REWARD" ? <HiOutlineBookOpen aria-hidden="true" /> : <IoBagHandleOutline aria-hidden="true" />}</span><span className={styles.transactionDescription}><strong>{transaction.itemName}</strong><small>{transaction.type === "CHAPTER_REWARD" ? "Leitura de capítulo" : "Compra no OtaMart"}</small></span></span></td>
                  <td><time dateTime={transaction.createdAt}>{new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(transaction.createdAt))}</time></td>
                  <td className={styles.amountCell}><strong className={transaction.amount > 0 ? styles.transactionCredit : styles.transactionAmount}>{transaction.amount > 0 ? "+" : "−"}{Math.abs(transaction.amount).toLocaleString("pt-BR")} pts</strong></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
      {pointsModal && (
        <div
          className={styles.modalBackdrop}
          onMouseDown={(event) => { if (event.target === event.currentTarget) setPointsModal(null); }}
        >
          <section className={styles.infoModal} role="dialog" aria-modal="true" aria-labelledby="points-modal-title" aria-describedby="points-modal-description">
            {pointsModal === "buy" && <span className={styles.comingSoon}>Em Breve</span>}
            <div className={styles.infoModalHeading}>
              <span className={styles.infoModalIcon}><RiCopperCoinLine aria-hidden="true" /></span>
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
            <div className={styles.modalActions}>
              <button type="button" onClick={() => setPointsModal(null)}>Fechar</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default WalletPage;
