// Style Sheet CSS
import styles from "./scan.module.css";

// Componentes
import { ScanInfo } from "@/components/ScanInfo/page";
import { MangaCard } from "@/components/MangaCard/page";
import { getGroupBySlug } from "@/lib/catalog";
import { notFound } from "next/navigation";

async function ScanPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const scan = await getGroupBySlug(slug);
  if (!scan) notFound();

  return (
    <div className={styles.page}>
      <main className={styles.scanContainers}>
        <ScanInfo scan={scan} />
        <MangaCard
          pageTitle="Mangas Traduzidos"
          mangas={scan.mangas ?? []}
          translations={scan.translations}
          showSectionHeader={(scan.mangas?.length ?? 0) > 0}
        />
      </main>
    </div>
  );
}

export default ScanPage;
