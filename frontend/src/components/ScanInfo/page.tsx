"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BiHash, BiLike } from "react-icons/bi";
import { FaArrowTrendUp } from "react-icons/fa6";
import {
  FaFacebook,
  FaInstagram,
  FaTiktok,
  FaXTwitter,
  FaYoutube,
} from "react-icons/fa6";
import { HiOutlineBookOpen } from "react-icons/hi2";
import { HiOutlineMail } from "react-icons/hi";
import { IoIosGlobe } from "react-icons/io";
import {
  MdOutlineGroups,
  MdOutlineGTranslate,
  MdOutlinePeopleOutline,
} from "react-icons/md";
import {
  RiBlueskyLine,
  RiDiscordLine,
  RiTelegram2Line,
  RiVipCrownLine,
} from "react-icons/ri";

import type { Group } from "@/lib/catalog";
import { MediaImage } from "@/components/MediaImage/page";
import { AvatarFrame } from "@/components/AvatarFrame/page";
import { useUser } from "@/context/UserContext";
import { graphqlRequest } from "@/lib/graphql";
import { groupClaimSchema } from "@/lib/validation";
import { SHOP_ITEMS } from "@/lib/otamart";
import { useShopInventory } from "@/hooks/useShopInventory";
import { ScanBadge } from "@/components/ScanBadge/page";
import styles from "./scaninfo.module.css";

const socialLabels: Record<string, string> = {
  site: "Site",
  discord: "Discord",
  telegram: "Telegram",
  x: "Twitter/X",
  instagram: "Instagram",
  facebook: "Facebook",
  youtube: "YouTube",
  tiktok: "TikTok",
  bluesky: "Bluesky",
  orkut: "Orkkut",
  email: "Email",
};

const teamRoleLabels: Record<string, string> = {
  TRANSLATOR: "Tradutor",
  REVIEWER: "Revisor",
  EDITOR: "Editor",
  UPLOADER: "Uploader",
  REDRAWER: "Redrawer",
  CLEANER: "Cleaner",
  RAW_PROVIDER: "Raw Provider",
};
type GroupClaimInput = z.input<typeof groupClaimSchema>;
type GroupClaimValues = z.output<typeof groupClaimSchema>;

function SocialIcon({ name }: { name: string }) {
  if (name === "discord") return <RiDiscordLine />;
  if (name === "telegram") return <RiTelegram2Line />;
  if (name === "x") return <FaXTwitter />;
  if (name === "instagram") return <FaInstagram />;
  if (name === "facebook") return <FaFacebook />;
  if (name === "youtube") return <FaYoutube />;
  if (name === "tiktok") return <FaTiktok />;
  if (name === "bluesky") return <RiBlueskyLine />;
  if (name === "email") return <HiOutlineMail />;
  return <IoIosGlobe />;
}

function isSafeLink(
  entry: [string, string | null | undefined],
): entry is [string, string] {
  const [key, value] = entry;
  if (!value?.trim()) return false;
  if (key === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function TeamMemberCard({
  member,
}: {
  member: {
    id: string;
    userID: string;
    username: string;
    profilePicture?: string | null;
    role: string;
    isTranslator: boolean;
    isOwner: boolean;
  };
}) {
  const { inventory } = useShopInventory(member.userID);
  const frame = SHOP_ITEMS.find(
    (item) => item.id === inventory.equipped.frame,
  )?.className;

  return (
    <Link
      className={styles.teamMember}
      href={`/member/${encodeURIComponent(member.username)}`}
    >
      <AvatarFrame frame={frame}>
        {member.profilePicture ? (
          <MediaImage
            className={styles.teamAvatar}
            source={member.profilePicture}
            fallback="/placeholders/image-placeholder.svg"
            alt=""
          />
        ) : (
          <span className={styles.teamAvatarFallback} aria-hidden="true">
            {member.username.slice(0, 1).toLocaleUpperCase("pt-BR")}
          </span>
        )}
      </AvatarFrame>
      <span className={styles.teamIdentity}>
        <strong>
          @{member.username}
          {member.isOwner && <RiVipCrownLine aria-hidden="true" />}
          {member.isTranslator && <MdOutlineGTranslate aria-hidden="true" />}
        </strong>
        <span className={styles.teamRole}>{member.role}</span>
      </span>
    </Link>
  );
}

function ScanInfo({ scan }: { scan: Group }) {
  const { authenticatedUser, authToken } = useUser();
  const router = useRouter();
  const [followed, setFollowed] = useState(scan.followedByMe === true);
  const [followers, setFollowers] = useState(scan.stats.followers);
  const [followBusy, setFollowBusy] = useState(false);
  const [followError, setFollowError] = useState("");
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimError, setClaimError] = useState("");
  const [claimSubmitted, setClaimSubmitted] = useState(false);
  const { register: registerClaim, handleSubmit: handleClaimSubmit, setValue: setClaimValue, formState: { errors: claimFieldErrors } } = useForm<GroupClaimInput, unknown, GroupClaimValues>({
    resolver: zodResolver(groupClaimSchema),
    defaultValues: { contactEmail: "", site: "", instagram: "", discord: "", telegram: "", x: "", proof: "" },
    mode: "onTouched",
  });
  const links = Object.entries(scan.socialMedias ?? {}).filter(isSafeLink);
  const displayMembers = [
    ...(scan.isThirdParty === false && scan.owner
      ? [
          {
            id: `owner:${scan.owner.userID}`,
            userID: scan.owner.userID,
            username: scan.owner.username,
            name: scan.owner.name,
            profilePicture: scan.owner.profilePicture,
            role: "Administrador",
            isTranslator: false,
            isOwner: true,
          },
        ]
      : []),
    ...(scan.teamMembers ?? []).map((member) => ({
      id: member.id,
      userID: member.userID,
      username: member.username,
      name: member.name,
      profilePicture: member.profilePicture,
      role: teamRoleLabels[member.role] ?? member.role,
      isTranslator: member.role === "TRANSLATOR",
      isOwner: false,
    })),
  ];
  useEffect(() => {
    if (!claimOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !claimBusy) setClaimOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [claimOpen, claimBusy]);

  async function toggleFollow() {
    if (!authToken || followBusy) return;
    setFollowBusy(true);
    setFollowError("");
    try {
      const { toggleGroupFollow } = await graphqlRequest<{
        toggleGroupFollow: { followed: boolean; followers: number };
      }>(
        `mutation ToggleGroupFollow($groupID: ID!) {
          toggleGroupFollow(groupID: $groupID) { followed followers }
        }`,
        { groupID: scan.id },
        authToken,
      );
      setFollowed(toggleGroupFollow.followed);
      setFollowers(toggleGroupFollow.followers);
    } catch (error) {
      setFollowError(
        error instanceof Error
          ? error.message
          : "Não foi possível atualizar o acompanhamento.",
      );
    } finally {
      setFollowBusy(false);
    }
  }

  async function submitClaim(values: GroupClaimValues) {
    if (!authToken || claimBusy) return;
    setClaimBusy(true);
    setClaimError("");
    try {
      await graphqlRequest<{ createGroupClaim: { id: string } }>(
        `mutation CreateGroupClaim($data: CreateGroupClaimInput!) {
          createGroupClaim(data: $data) { id }
        }`,
        {
          data: {
            groupID: scan.id,
            contactEmail: values.contactEmail,
            socialMedias: {
              site: values.site,
              instagram: values.instagram,
              discord: values.discord,
              telegram: values.telegram,
              x: values.x,
            },
            proof: values.proof,
          },
        },
        authToken,
      );
      setClaimSubmitted(true);
      setClaimOpen(false);
      router.refresh();
    } catch (error) {
      setClaimError(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar sua reivindicação.",
      );
    } finally {
      setClaimBusy(false);
    }
  }

  return (
    <section className={styles.scanInfoContainer}>
      <div>
        <div className={styles.scanWrapper}>
          <MediaImage
            className={styles.scanPicture}
            source={scan.groupImage}
            fallback="/placeholders/group-placeholder.svg"
            alt={`Imagem da ${scan.name}`}
          />
        </div>
        <div className={styles.btnWrapper}>
          <button
            className={`${styles.btnFollow} ${followed ? styles.following : ""}`}
            disabled={!authenticatedUser || followBusy}
            onClick={() => void toggleFollow()}
            aria-pressed={followed}
            aria-label={
              followed
                ? "Deixar de seguir a scan"
                : authenticatedUser
                  ? "Seguir scan"
                  : "Entre para seguir"
            }
          >
            {followBusy ? (
              <span>Atualizando…</span>
            ) : followed ? (
              <>
                <span className={styles.followingLabel}>Seguindo</span>
                <span className={styles.unfollowLabel}>Deixar de seguir</span>
              </>
            ) : (
              <span>
                {authenticatedUser ? "Seguir scan" : "Entre para seguir"}
              </span>
            )}
          </button>
          {scan.isThirdParty !== false && scan.claimableByMe && !claimSubmitted && (
            <button
              className={`${styles.btnAction} ${styles.btnClaim}`}
              type="button"
              onClick={() => {
                setClaimError("");
                if (authenticatedUser?.email) setClaimValue("contactEmail", authenticatedUser.email, { shouldValidate: false });
                setClaimOpen(true);
              }}
            >
              Reivindicar grupo
            </button>
          )}
          {(scan.claimPendingByMe || claimSubmitted) && (
            <p className={styles.claimPending} role="status">
              Sua solicitação de reivindicação foi enviada para análise.
            </p>
          )}
          {followError && (
            <p className={styles.followError} role="status">
              {followError}
            </p>
          )}
        </div>
      </div>
      <div className={styles.scanInfo}>
        <h1 className={styles.scanNameWrapper}>
          <span className={styles.scanName}>{scan.name}</span>
          <ScanBadge mangaCount={scan.stats.mangas} />
        </h1>
        <p className={styles.sinopse}>{scan.description}</p>
        <div className={styles.statsContainer}>
          <h3 className={styles.statsTitle}>Estatísticas</h3>
          <div className={styles.stats}>
            <div className={styles.stat}>
              <span className={styles.statIcon}>
                <MdOutlinePeopleOutline />
              </span>
              <span className={styles.statValue}>
                {followers.toLocaleString("pt-BR")}
              </span>
              <span className={styles.statLabel}>
                {followers <= 1 ? "Seguidor" : "Seguidores"}
              </span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statIcon}>
                <HiOutlineBookOpen />
              </span>
              <span className={styles.statValue}>
                {scan.stats.mangas.toLocaleString("pt-BR")}
              </span>
              <span className={styles.statLabel}>
                {scan.stats.mangas === 1 ? "Manga" : "Mangas"}
              </span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statIcon}>
                <BiHash />
              </span>
              <span className={styles.statValue}>
                {scan.stats.chapters.toLocaleString("pt-BR")}
              </span>
              <span className={styles.statLabel}>
                {scan.stats.chapters === 1 ? "Capítulo" : "Capítulos"}
              </span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statIcon}>
                <FaArrowTrendUp />
              </span>
              <span className={styles.statValue}>
                {scan.stats.views.toLocaleString("pt-BR")}
              </span>
              <span className={styles.statLabel}>
                {scan.stats.views === 1 ? "Visualização" : "Visualizações"}
              </span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statIcon}>
                <BiLike />
              </span>
              <span className={styles.statValue}>
                {scan.stats.likes.toLocaleString("pt-BR")}
              </span>
              <span className={styles.statLabel}>
                {scan.stats.likes <= 1 ? "Like" : "Likes"}
              </span>
            </div>
          </div>
        </div>
        {links.length > 0 && (
          <div className={styles.mediasContainer}>
            <h3 className={styles.mediasTitle}>Links</h3>
            <div className={styles.medias}>
              {links.map(([key, value]) => (
                <a
                  className={styles.media}
                  href={key === "email" ? `mailto:${value}` : value}
                  key={key}
                  target={key === "email" ? undefined : "_blank"}
                  rel={key === "email" ? undefined : "noopener noreferrer"}
                >
                  <SocialIcon name={key} />
                  <span>{socialLabels[key] ?? key}</span>
                </a>
              ))}
            </div>
          </div>
        )}
        {displayMembers.length > 0 ? (
          <div className={styles.teamContainer}>
            <h3 className={styles.teamTitle}>
              <MdOutlineGroups aria-hidden="true" /> Equipe da scan
            </h3>
            <div className={styles.teamMembers}>
              {displayMembers.map((member) => (
                <TeamMemberCard key={member.id} member={member} />
              ))}
            </div>
          </div>
        ) : null}
      </div>
      {claimOpen && (
        <div
          className={styles.claimBackdrop}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !claimBusy)
              setClaimOpen(false);
          }}
        >
          <section
            className={styles.claimModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="claim-title"
            aria-describedby="claim-description"
          >
            <button
              className={styles.claimClose}
              type="button"
              aria-label="Fechar"
              disabled={claimBusy}
              onClick={() => setClaimOpen(false)}
            >
              ×
            </button>
            <h2 id="claim-title">Reivindicar {scan.name}</h2>
            <p id="claim-description">
              Envie dados para comprovar que você representa esta scan. Um
              administrador vai analisar a solicitação.
            </p>
            <form
              className={styles.claimForm}
              autoComplete="off"
              noValidate
              onSubmit={handleClaimSubmit(submitClaim, (errors) => {
                const firstError = Object.values(errors)[0]?.message as string | undefined;
                setClaimError(firstError ?? "Confira os dados informados.");
              })}
            >
              <label>
                E-mail de contato
                <input
                  type="email"
                  required
                  maxLength={254}
                    autoComplete="off"
                  aria-invalid={Boolean(claimFieldErrors.contactEmail)}
                  {...registerClaim("contactEmail")}
                />
              </label>
              <div className={styles.claimSocials}>
                <label>
                  Site
                  <input
                    type="url"
                    autoComplete="off"
                    placeholder="https://"
                    maxLength={500}
                    aria-invalid={Boolean(claimFieldErrors.site)}
                    {...registerClaim("site")}
                  />
                </label>
                <label>
                  Instagram
                  <input
                    type="url"
                    autoComplete="off"
                    placeholder="https://instagram.com/..."
                    maxLength={500}
                    aria-invalid={Boolean(claimFieldErrors.instagram)}
                    {...registerClaim("instagram")}
                  />
                </label>
                <label>
                  Discord
                  <input
                    type="url"
                    autoComplete="off"
                    placeholder="https://discord.gg/..."
                    maxLength={500}
                    aria-invalid={Boolean(claimFieldErrors.discord)}
                    {...registerClaim("discord")}
                  />
                </label>
                <label>
                  Telegram
                  <input
                    type="url"
                    autoComplete="off"
                    placeholder="https://t.me/..."
                    maxLength={500}
                    aria-invalid={Boolean(claimFieldErrors.telegram)}
                    {...registerClaim("telegram")}
                  />
                </label>
                <label>
                  X / Twitter
                  <input
                    type="url"
                    autoComplete="off"
                    placeholder="https://x.com/..."
                    maxLength={500}
                    aria-invalid={Boolean(claimFieldErrors.x)}
                    {...registerClaim("x")}
                  />
                </label>
              </div>
              <label>
                Provas de vínculo
                <textarea
                  required
                  minLength={30}
                  maxLength={4000}
                  rows={5}
                  placeholder="Conte como você participa da scan e inclua informações que ajudem a confirmar seu vínculo."
                  aria-invalid={Boolean(claimFieldErrors.proof)}
                  {...registerClaim("proof")}
                />
              </label>
              {claimError && (
                <p className={styles.claimError} role="alert">
                  {claimError}
                </p>
              )}
              <div className={styles.claimActions}>
                <button
                  type="button"
                  disabled={claimBusy}
                  onClick={() => setClaimOpen(false)}
                >
                  Cancelar
                </button>
                <button type="submit" disabled={claimBusy}>
                  {claimBusy ? "Enviando…" : "Enviar para análise"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

export { ScanInfo };
