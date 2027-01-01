"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BiHash } from "react-icons/bi";
import { FiSearch } from "react-icons/fi";
import { HiOutlineBookOpen } from "react-icons/hi2";
import { ImMakeGroup } from "react-icons/im";
import { MdOutlineSearchOff } from "react-icons/md";

import { getGroupCatalogPage, groupPath, type GroupCard } from "@/lib/catalog";
import { MediaImage } from "@/components/MediaImage/page";
import { ScanBadge } from "@/components/ScanBadge/page";
import styles from "./scancard.module.css";
import { scanSearchSchema } from "@/lib/validation";
import type { z } from "zod";

const PAGE_SIZE = 30;
const ROW_HEIGHT_DESKTOP = 150;
const ROW_HEIGHT_MOBILE = 116;
const OVERSCAN_ROWS = 2;

type ScanSearchValues = z.infer<typeof scanSearchSchema>;

function ScansCard({ scans: initialScans, initialHasMore = false, loadError = false, initialSearch = "" }: { scans: GroupCard[]; initialHasMore?: boolean; loadError?: boolean; initialSearch?: string }) {
  const [scans, setScans] = useState(initialScans);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [viewport, setViewport] = useState({ scrollY: 0, height: 0, columns: 2, gap: 12, rowHeight: ROW_HEIGHT_DESKTOP });
  const gridRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadingRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { register, watch, handleSubmit, formState: { errors } } = useForm<ScanSearchValues>({
    resolver: zodResolver(scanSearchSchema),
    defaultValues: { search: initialSearch },
    mode: "onChange",
  });
  const search = watch("search");
  const searchRegistration = register("search");
  const [loadedSearch, setLoadedSearch] = useState(initialSearch);

  useEffect(() => {
    const measure = () => {
      const grid = gridRef.current;
      const style = grid ? getComputedStyle(grid) : null;
      const columns = style
        ? Math.max(1, style.gridTemplateColumns.trim().split(/\s+/).length)
        : 2;
      const gap = style ? Number.parseFloat(style.rowGap) || 0 : 12;
      const rowHeight = window.matchMedia("(max-width: 560px)").matches ? ROW_HEIGHT_MOBILE : ROW_HEIGHT_DESKTOP;
      const next = { scrollY: window.scrollY, height: window.innerHeight, columns, gap, rowHeight };
      setViewport((current) => current.scrollY === next.scrollY && current.height === next.height && current.columns === next.columns && current.gap === next.gap && current.rowHeight === next.rowHeight ? current : next);
    };
    measure();
    let frame = 0;
    const scheduleMeasure = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => { frame = 0; measure(); });
    };
    window.addEventListener("scroll", scheduleMeasure, { passive: true });
    window.addEventListener("resize", scheduleMeasure);
    const grid = gridRef.current;
    const resizeObserver = grid && typeof ResizeObserver !== "undefined" ? new ResizeObserver(scheduleMeasure) : null;
    if (grid) resizeObserver?.observe(grid);
    return () => {
      window.removeEventListener("scroll", scheduleMeasure);
      window.removeEventListener("resize", scheduleMeasure);
      resizeObserver?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [scans.length]);

  const loadNextPage = useCallback(async () => {
    if (!hasMore || loadingRef.current || scans.length === 0) return;
    loadingRef.current = true;
    setLoading(true);
    setError("");
    try {
      const page = await getGroupCatalogPage(PAGE_SIZE, scans[scans.length - 1], loadedSearch);
      setScans((current) => {
        const ids = new Set(current.map((scan) => scan.id));
        return [...current, ...page.filter((scan) => !ids.has(scan.id))];
      });
      setHasMore(page.length === PAGE_SIZE);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Não foi possível carregar mais scans.");
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [hasMore, loadedSearch, scans]);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      const target = event.target;
      const isTyping = target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"));
      if (event.key === "/" && !event.altKey && !event.ctrlKey && !event.metaKey && !isTyping) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  useEffect(() => {
    const normalizedSearch = search.trim();
    if (errors.search || normalizedSearch === loadedSearch) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const page = await getGroupCatalogPage(PAGE_SIZE, undefined, normalizedSearch);
        if (cancelled) return;
        setScans(page);
        setHasMore(page.length === PAGE_SIZE);
        setLoadedSearch(normalizedSearch);
        window.history.replaceState(null, "", normalizedSearch ? `${window.location.pathname}?busca=${encodeURIComponent(normalizedSearch)}` : window.location.pathname);
        window.scrollTo({ top: 0, behavior: "auto" });
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : "Não foi possível pesquisar as scans.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [errors.search, loadedSearch, search]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || loading || error || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void loadNextPage();
    }, { rootMargin: "900px 0px" });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [error, hasMore, loadNextPage, loading]);

  const totalRows = Math.ceil(scans.length / viewport.columns);
  const gridTop = gridRef.current && typeof window !== "undefined"
    ? gridRef.current.getBoundingClientRect().top + window.scrollY
    : 0;
  const rowStride = viewport.rowHeight + viewport.gap;
  const rowsAboveViewport = Math.max(0, Math.floor((viewport.scrollY - gridTop) / rowStride));
  const visibleRowCount = viewport.height > 0
    ? Math.ceil(viewport.height / rowStride) + OVERSCAN_ROWS * 2 + 1
    : OVERSCAN_ROWS * 2 + 1;
  const firstRow = Math.min(Math.max(0, totalRows - visibleRowCount), Math.max(0, rowsAboveViewport - OVERSCAN_ROWS));
  const endRow = Math.min(totalRows, firstRow + visibleRowCount);
  const visibleScans = useMemo(
    () => scans.slice(firstRow * viewport.columns, Math.min(scans.length, endRow * viewport.columns)),
    [endRow, firstRow, scans, viewport.columns],
  );
  const topSpace = firstRow > 0 ? firstRow * rowStride - viewport.gap : 0;
  const rowsBelow = totalRows - endRow;
  const bottomSpace = rowsBelow > 0 ? rowsBelow * rowStride - viewport.gap : 0;

  return (
    <section>
      <h2 className={styles.scansSectionTitle}>
        <span className={styles.scansIcon}><ImMakeGroup size={22} /></span>
        <span>Scans Parceiras</span>
      </h2>
      <form className={styles.searchForm} autoComplete="off" noValidate onSubmit={handleSubmit(() => undefined)}>
        <label className={styles.searchField}>
          <span className={styles.visuallyHidden}>Buscar scans</span>
          <div className={styles.searchInputWrap}>
            <FiSearch className={styles.searchIcon} aria-hidden="true" />
            <input
              type="search"
              autoComplete="off"
              {...searchRegistration}
              ref={(element) => {
                searchRegistration.ref(element);
                searchInputRef.current = element;
              }}
              aria-label="Buscar scans por nome"
              aria-invalid={Boolean(errors.search)}
              placeholder="Buscar por nome da scan"
            />
            <kbd className={styles.searchShortcut} aria-hidden="true">/</kbd>
          </div>
          {errors.search && <small className={styles.searchError}>{errors.search.message}</small>}
        </label>
      </form>
      {loadError ? (
        <div className={styles.emptyState} role="status">
          <span className={styles.emptyIcon} aria-hidden="true"><ImMakeGroup /></span>
          <div className={styles.emptyCopy}>
            <h3>Não foi possível carregar as scans</h3>
            <p>Verifique se o servidor está disponível e tente novamente.</p>
          </div>
        </div>
      ) : scans.length === 0 && !loading ? (
        <div className={styles.emptyState} role="status">
          <span className={styles.emptyIcon} aria-hidden="true">
            {search.trim() ? <MdOutlineSearchOff /> : <ImMakeGroup />}
          </span>
          <div className={styles.emptyCopy}>
            <h3>{search.trim() ? "Nenhuma scan encontrada" : "Nenhuma scan cadastrada"}</h3>
            <p>{search.trim() ? "Tente buscar por outro nome." : "As scans parceiras cadastradas aparecerão aqui."}</p>
          </div>
        </div>
      ) : (
        <div className={styles.scansGrid} ref={gridRef}>
          {topSpace > 0 && <div className={styles.virtualSpacer} style={{ height: topSpace }} aria-hidden="true" />}
          {visibleScans.map((scan) => (
            <article key={scan.id} className={styles.scanCard}>
              <figure className={styles.scanContent}>
                <MediaImage className={styles.scanPicture} source={scan.groupImage} fallback="/placeholders/group-placeholder.svg" alt={`Imagem da ${scan.name}`} />
                <figcaption className={styles.scanInfo}>
                  <div>
                    <h2 className={styles.scanNameWrapper}>
                      <span className={styles.scanName}>{scan.name}</span>
                      <span className={styles.scanBadgeSlot}>
                        <ScanBadge mangaCount={scan.stats.mangas} compact showTooltip={false} />
                      </span>
                    </h2>
                    <p className={styles.scanDescription}>{scan.description}</p>
                  </div>
                  <div className={styles.scanMoreInfo}>
                    <div className={styles.scanManga}>
                      <HiOutlineBookOpen className={styles.scanMangaIcon} size={17} />
                      <span>{scan.stats.mangas} Mangas</span>
                    </div>
                    <div className={styles.scanManga}>
                      <BiHash className={styles.scanMangaIcon} size={17} />
                      <span>{scan.stats.chapters} Caps</span>
                    </div>
                  </div>
                </figcaption>
              </figure>
              <Link href={groupPath(scan)} className={styles.scanLink} aria-label={`Ver scan ${scan.name}`} />
            </article>
          ))}
          {bottomSpace > 0 && <div className={styles.virtualSpacer} style={{ height: bottomSpace }} aria-hidden="true" />}
        </div>
      )}
      {(hasMore || loading || error) && <div ref={sentinelRef} className={styles.feedStatus} aria-live="polite">
        {error
          ? <><span>{error}</span><button type="button" onClick={() => void loadNextPage()}>Tentar novamente</button></>
          : loading ? <span>Carregando mais scans…</span> : null}
      </div>}
    </section>
  );
}

export { ScansCard };
