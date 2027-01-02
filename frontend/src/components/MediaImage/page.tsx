"use client";

import type { ImgHTMLAttributes } from "react";
import { useEffect, useMemo, useState } from "react";

type MediaImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  source?: string | null;
  backupSource?: string | null;
  fallback?: string;
};

function normalizeCid(value: string) {
  return value.replace(/^ipfs:\/\//i, "").replace(/^\/?ipfs\//i, "");
}

export function buildMediaCandidates(source?: string | null, fallback = "/placeholders/image-placeholder.svg", backupSource?: string | null) {
  if (!source) return [...new Set([backupSource, fallback].filter((candidate): candidate is string => Boolean(candidate)))];
  if (/^(https?:|data:|blob:|\/)/i.test(source)) return [...new Set([source, backupSource, fallback].filter((candidate): candidate is string => Boolean(candidate)))];

  const cid = normalizeCid(source);
  const configuredGateway = process.env.NEXT_PUBLIC_IPFS_GATEWAY?.replace(/\/?$/, "/");
  const backendOrigin = (process.env.NEXT_PUBLIC_GRAPHQL_URL ?? "http://localhost:5000/graphql")
    .replace(/\/graphql\/?$/, "");

  return [...new Set([
    `${backendOrigin}/ipfs/${cid}`,
    configuredGateway ? `${configuredGateway}${cid}` : null,
    `https://dweb.link/ipfs/${cid}`,
    `https://ipfs.io/ipfs/${cid}`,
    backupSource,
    fallback,
  ].filter((candidate): candidate is string => Boolean(candidate)))];
}

function MediaImage({ source, backupSource, fallback, alt, onError, onLoad, loading = "lazy", ...props }: MediaImageProps) {
  const candidates = useMemo(() => buildMediaCandidates(source, fallback, backupSource), [source, fallback, backupSource]);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [displayedSource, setDisplayedSource] = useState<string | null>(null);

  useEffect(() => {
    setCandidateIndex(0);
    setLoaded(false);
  }, [source, backupSource, fallback]);

  const currentSource = candidates[Math.min(candidateIndex, Math.max(candidates.length - 1, 0))] ?? fallback ?? "";
  const pendingImageStyle = displayedSource && !loaded
    ? {
      backgroundImage: `url(${JSON.stringify(displayedSource)})`,
      backgroundPosition: "center",
      backgroundRepeat: "no-repeat",
      backgroundSize: "contain",
    }
    : undefined;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...props}
      style={{ ...props.style, ...pendingImageStyle }}
      src={currentSource}
      alt={alt ?? ""}
      loading={loading}
      decoding="async"
      data-media-image="true"
      data-loaded={loaded ? "true" : "false"}
      onLoad={(event) => {
        setLoaded(true);
        setDisplayedSource(currentSource);
        onLoad?.(event);
      }}
      onError={(event) => {
        onError?.(event);
        setCandidateIndex((index) => Math.min(index + 1, candidates.length - 1));
      }}
    />
  );
}

export { MediaImage };
