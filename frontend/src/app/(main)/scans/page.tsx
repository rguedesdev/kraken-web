// Componentes
import { ScansCard } from "@/components/ScanCard/page";

// Style Sheet CSS
import styles from "./scans.module.css";
import { getGroupCatalogPage } from "@/lib/catalog";

async function ScansPage({ searchParams }: { searchParams: Promise<{ busca?: string }> }) {
  const { busca } = await searchParams;
  const initialSearch = busca?.trim().slice(0, 120) ?? "";
  const { scans, loadError } = await getGroupCatalogPage(30, undefined, initialSearch)
    .then((loadedScans) => ({ scans: loadedScans, loadError: false }))
    .catch((error) => {
      console.error("Falha ao carregar scans:", error);
      return { scans: [], loadError: true };
    });
  return (
    <div className={styles.page}>
      <main className={styles.scansContainers}>
        <ScansCard scans={scans} initialHasMore={scans.length === 30} loadError={loadError} initialSearch={initialSearch} />
      </main>
    </div>
  );
}

export default ScansPage;
