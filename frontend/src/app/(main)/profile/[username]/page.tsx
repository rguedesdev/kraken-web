"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import ImageUploadField from "@/components/ImageUploadField/page";
import { useToast } from "@/context/ToastContext";
import { useUser } from "@/context/UserContext";
import { useShopInventory } from "@/hooks/useShopInventory";
import type { AuthenticatedUser } from "@/hooks/useAuth";
import { graphqlRequest } from "@/lib/graphql";
import { profileSettingsSchema } from "@/lib/validation";
import { discardImage, uploadImage, type UploadedMedia } from "@/lib/upload";
import { SHOP_ITEMS } from "@/lib/otamart";
import { ShopTextContent } from "@/components/ShopTextContent/page";
import styles from "./profile.module.css";

const SOCIAL_FIELDS = [
  ["site", "Site"], ["discord", "Discord"], ["telegram", "Telegram"], ["x", "X / Twitter"],
  ["instagram", "Instagram"], ["facebook", "Facebook"], ["youtube", "YouTube"], ["tiktok", "TikTok"], ["bluesky", "Bluesky"],
] as const;
const TRACKER_FIELDS = [
  ["myanimelist", "MyAnimeList"], ["anilist", "AniList"], ["animeplanet", "Anime-Planet"], ["anidb", "AniDB"],
] as const;
type SocialKey = (typeof SOCIAL_FIELDS)[number][0];
type TrackerKey = (typeof TRACKER_FIELDS)[number][0];
type UserSocialMedias = Partial<Record<SocialKey, string | null>>;
type UserTrackers = Partial<Record<TrackerKey, string | null>>;
type Profile = Omit<AuthenticatedUser, "email"> & {
  email?: string | null;
  socialMedias?: UserSocialMedias;
  trackers?: UserTrackers;
};
type ProfileFormInput = z.input<typeof profileSettingsSchema>;
type ProfileFormValues = z.output<typeof profileSettingsSchema>;
const FIELDS = "id name username email profilePicture accountType subscription { plan status autoRenew } preferences { showAdultContent } socialMedias { site discord telegram x instagram facebook youtube tiktok bluesky } trackers { myanimelist anilist animeplanet anidb }";

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const router = useRouter();
  const { authenticatedUser, authToken, authLoading, updateAuthenticatedUser } = useUser();
  const { showToast } = useToast();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [media, setMedia] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const { register, reset, watch, handleSubmit, formState: { errors } } = useForm<ProfileFormInput, unknown, ProfileFormValues>({
    resolver: zodResolver(profileSettingsSchema),
    defaultValues: {
      name: "", username: "", email: "", showAdultContent: false,
      socialMedias: Object.fromEntries(SOCIAL_FIELDS.map(([key]) => [key, ""])),
      trackers: Object.fromEntries(TRACKER_FIELDS.map(([key]) => [key, ""])),
    },
    mode: "onTouched",
  });
  const watchedName = watch("name", "");
  const ownProfile = authenticatedUser?.username === username;
  const { inventory } = useShopInventory(profile?.id ?? authenticatedUser?.id ?? username, username);
  const equippedFrame = SHOP_ITEMS.find((item) => item.id === inventory.equipped.frame);
  const equippedFontStyle = SHOP_ITEMS.find((item) => item.id === inventory.equipped.fontStyle);
  const equippedFontColor = SHOP_ITEMS.find((item) => item.id === inventory.equipped.fontColor);
  const equippedAnimation = SHOP_ITEMS.find((item) => item.id === inventory.equipped.animation);
  useEffect(() => {
    if (authLoading) return;
    if (!authenticatedUser) {
      router.replace("/signin");
      return;
    }
    if (!ownProfile) {
      router.replace(`/member/${encodeURIComponent(username)}`);
      return;
    }

    let active = true;
    graphqlRequest<{ me: Profile }>(`query{me{${FIELDS}}}`, {}, authToken).then(({ me }) => {
      if (!active) return;
      setProfile(me);
      reset({
        name: me?.name ?? "", username: me?.username ?? "", email: me?.email ?? "",
        showAdultContent: me?.preferences.showAdultContent === true,
        socialMedias: Object.fromEntries(SOCIAL_FIELDS.map(([key]) => [key, me?.socialMedias?.[key] ?? ""])),
        trackers: Object.fromEntries(TRACKER_FIELDS.map(([key]) => [key, me?.trackers?.[key] ?? ""])),
      });
    }).catch((error: Error) => {
      if (active) setMessage(error.message);
    });
    return () => { active = false; };
  }, [username, authToken, authLoading, authenticatedUser, ownProfile, router]);

  if (!profile) {
    return <main className={styles.page}><p>{message || "Carregando perfil…"}</p></main>;
  }

  async function save(values: ProfileFormValues) {
    if (!profile) return;
    setBusy(true);
    setMessage("");
    let uploaded: UploadedMedia | null = null;
    try {
      if (media) uploaded = await uploadImage(media, "USER_AVATAR");
      const { updateMyProfile } = await graphqlRequest<{ updateMyProfile: Profile }>(
        `mutation($data:UpdateProfileInput!){updateMyProfile(data:$data){${FIELDS}}}`,
        { data: { ...values, ...(uploaded ? { profilePictureID: uploaded.id } : {}) } },
        authToken,
      );
      setProfile(updateMyProfile);
      updateAuthenticatedUser({ ...updateMyProfile, email: updateMyProfile.email ?? values.email });
      reset({
        name: updateMyProfile.name, username: updateMyProfile.username, email: updateMyProfile.email ?? values.email,
        showAdultContent: updateMyProfile.preferences.showAdultContent,
        socialMedias: Object.fromEntries(SOCIAL_FIELDS.map(([key]) => [key, updateMyProfile.socialMedias?.[key] ?? ""])),
        trackers: Object.fromEntries(TRACKER_FIELDS.map(([key]) => [key, updateMyProfile.trackers?.[key] ?? ""])),
      });
      setMedia(null);
      setMessage("");
      showToast("Perfil atualizado.", "success");
      if (updateMyProfile.username !== username) router.replace(`/profile/${encodeURIComponent(updateMyProfile.username)}`);
      router.refresh();
    } catch (error) {
      if (uploaded) await discardImage(uploaded.id).catch(() => undefined);
      const errorText = error instanceof Error ? error.message : "Falha ao salvar.";
      setMessage(errorText);
      showToast(errorText, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <div className={styles.header}>
          <ImageUploadField label="Foto de perfil" purpose="USER_AVATAR" shape="circle" currentUrl={profile.profilePicture} value={media} onChange={setMedia} disabled={busy} pickerClassName={styles.profileAvatarPicker} frameClassName={equippedFrame?.className} frameGradient={equippedFrame?.gradient} showLabel={false} />
          <div className={styles.headerIdentity}>
            <h1 data-font={equippedFontStyle?.className} data-animation={equippedAnimation?.className} data-font-color={equippedFontColor?.gradient ? equippedFontColor.id : undefined} data-text={profile.name} aria-label={profile.name} style={equippedFontColor ? { ...(equippedFontColor.gradient ? { "--shop-text-gradient": equippedFontColor.gradient } : {}), ...(equippedFontColor.color ? { color: equippedFontColor.color, WebkitTextFillColor: equippedFontColor.color } : {}), ...(equippedFontColor.glow ? { textShadow: equippedFontColor.glow } : {}) } as CSSProperties : undefined}><ShopTextContent text={profile.name} animation={equippedAnimation?.className} /></h1>
            <p>@{profile.username}</p>
            {profile.subscription.plan !== "FREE" && <span className={styles.planBadge}>{profile.subscription.plan}</span>}
          </div>
        </div>
        {ownProfile && (
          <form className={styles.form} autoComplete="off" noValidate onSubmit={handleSubmit(save, (formErrors) => {
            const validationMessage = Object.values(formErrors)[0]?.message as string | undefined ?? "Confira os dados informados.";
            setMessage(validationMessage);
            showToast(validationMessage, "error");
          })}>
            <div className={styles.basicFields}>
              <label>Nome<input maxLength={120} autoComplete="off" disabled={busy} aria-invalid={Boolean(errors.name)} {...register("name")} /></label>
              <label>Username<input minLength={3} maxLength={30} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={busy} aria-invalid={Boolean(errors.username)} {...register("username")} /></label>
              <label>E-mail<input type="email" maxLength={254} autoComplete="off" disabled={busy} aria-invalid={Boolean(errors.email)} {...register("email")} /></label>
            </div>
              <label className={styles.toggle}><input type="checkbox" autoComplete="off" disabled={busy} {...register("showAdultContent")} /><span><strong>Exibir conteúdo adulto (+18)</strong><small>Oculto por padrão. Esta preferência fica salva na sua conta.</small></span></label>
            <fieldset className={styles.linkFields}>
              <legend>Links públicos</legend>
              <div>{SOCIAL_FIELDS.map(([key, label]) => <label key={key}>{label}<input type="url" autoComplete="off" placeholder="https://" disabled={busy} aria-invalid={Boolean(errors.socialMedias?.[key])} {...register(`socialMedias.${key}`)} /></label>)}</div>
            </fieldset>
            <fieldset className={styles.linkFields}>
              <legend>Trackers</legend>
              <div>{TRACKER_FIELDS.map(([key, label]) => <label key={key}>{label}<input type="url" autoComplete="off" placeholder="https://" disabled={busy} aria-invalid={Boolean(errors.trackers?.[key])} {...register(`trackers.${key}`)} /></label>)}</div>
            </fieldset>
            <button type="submit" disabled={busy || watchedName.trim().length < 2}>Salvar alterações</button>
            {message && <p>{message}</p>}
          </form>
        )}
      </section>
    </main>
  );
}
