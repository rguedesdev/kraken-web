"use client";

import { useEffect, useState } from "react";
import { Fragment } from "react";
import { HiOutlineBookOpen } from "react-icons/hi2";
import { IoBagHandleOutline, IoWalletOutline } from "react-icons/io5";

import { useUser } from "@/context/UserContext";
import { useShopInventory } from "@/hooks/useShopInventory";
import styles from "./wallet.module.css";

const formatFinanceAmount = (value: number) => value.toLocaleString("pt-BR");
type WalletActivity = { id: string; type: string; itemName: string; amount: number; createdAt: string; unit: string };

function WalletPage() {
  const { authenticatedUser } = useUser();
  const accountKey = authenticatedUser?.id ?? authenticatedUser?.username ?? "demo";
  const { inventory, ready } = useShopInventory(accountKey, authenticatedUser?.username);
  const [pointsModal, setPointsModal] = useState<"earn" | "buy" | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<WalletActivity | null>(null);

  const transactions: WalletActivity[] = inventory.transactions.map((transaction) => ({
    id: transaction.id,
    type: transaction.type,
    itemName: transaction.type === "COMMENT_TIP" ? (transaction.amount > 0 ? "Recebimento de Otaku Points" : "Envio de Otaku Points") : transaction.itemName,
    amount: transaction.amount,
    createdAt: transaction.createdAt,
    unit: "pts",
  })).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 10);

  useEffect(() => {
    if (!pointsModal && !selectedTransaction) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPointsModal(null);
      if (event.key === "Escape") setSelectedTransaction(null);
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
        <strong><span className="points-icon" aria-hidden="true">◈</span><span>{ready ? inventory.balance.toLocaleString("pt-BR") : "…"}</span><small>Otaku Points</small></strong>
        <span className={styles.balanceNote}>Pontos disponíveis para usar na loja.</span>
        <div className={styles.walletActions}>
          <button type="button" onClick={() => setPointsModal("earn")}>Como ganhar Otaku Points</button>
          <button type="button" onClick={() => setPointsModal("buy")}>Comprar Otaku Points</button>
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
                <Fragment key={transaction.id}>
                <tr className={styles.transactionDivider}><td colSpan={3}><hr /></td></tr>
                <tr className={styles.transactionRow} tabIndex={0} role="button" aria-label={`Abrir detalhes de ${transaction.itemName}`} onClick={() => setSelectedTransaction(transaction)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedTransaction(transaction); } }}>
                  <td><span className={styles.transactionItem}><span className={styles.transactionIcon}>{transaction.type === "CHAPTER_REWARD" ? <HiOutlineBookOpen aria-hidden="true" /> : transaction.type === "COMMENT_TIP" ? <span className="points-icon" aria-hidden="true">◈</span> : <IoBagHandleOutline aria-hidden="true" />}</span><span className={styles.transactionDescription}><strong>{transaction.itemName}</strong><small>{transaction.type === "CHAPTER_REWARD" ? "Leitura de capítulo" : transaction.type === "COMMENT_TIP" ? (transaction.amount > 0 ? "Recebido por Comentário" : "Envio por Comentário") : "Compra no OtaMart"}</small></span></span></td>
                  <td><time dateTime={transaction.createdAt}>{new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(transaction.createdAt))}</time></td>
                  <td className={styles.amountCell}><strong className={transaction.amount > 0 ? styles.transactionCredit : styles.transactionAmount}>{transaction.amount > 0 ? "+" : "−"}{formatFinanceAmount(Math.abs(transaction.amount))} {transaction.unit}</strong></td>
                </tr>
                </Fragment>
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
              <span className={styles.infoModalIcon}><span className="points-icon" aria-hidden="true">◈</span></span>
              <h2 id="points-modal-title">{pointsModal === "earn" ? "Como ganhar Otaku Points" : "Comprar Otaku Points"}</h2>
            </div>
            {pointsModal === "earn" ? (
              <>
                <ul className={styles.infoModalList} id="points-modal-description">
                  <li>Ganhe Otaku Points ao ler capítulos de mangas no Kraken.</li>
                  <li>Acumule Otaku Points para usar no Kraken.</li>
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
      {selectedTransaction && (
        <div className={styles.modalBackdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedTransaction(null); }}>
          <section className={styles.infoModal} role="dialog" aria-modal="true" aria-labelledby="transaction-modal-title">
            <div className={styles.infoModalHeading}>
              <span className={styles.infoModalIcon}><span className="points-icon" aria-hidden="true">◈</span></span>
              <h2 id="transaction-modal-title">Detalhes da transação</h2>
            </div>
            <div className={styles.transactionDetails}>
              <span>Descrição</span><strong>{selectedTransaction.itemName}</strong>
              <span>Data</span><strong>{new Date(selectedTransaction.createdAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</strong>
              <>
                <span>Tipo</span><strong>{selectedTransaction.type === "CHAPTER_REWARD" ? "Recompensa por leitura" : "Compra no OtaMart"}</strong>
                <span>ID do registro</span><strong className={styles.transactionUUID}>{selectedTransaction.id}</strong>
              </>
            </div>
            <div className={styles.modalActions}><button type="button" onClick={() => setSelectedTransaction(null)}>Fechar</button></div>
          </section>
        </div>
      )}
    </main>
  );
}

export default WalletPage;
