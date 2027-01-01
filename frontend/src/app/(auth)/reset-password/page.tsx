"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { graphqlRequest } from "@/lib/graphql";
import { resetPasswordSchema } from "@/lib/validation";
import type { z } from "zod";
import styles from "../signin/signin.module.css";

type Values = z.infer<typeof resetPasswordSchema>;

export default function ResetPasswordPage() {
  const token = useSearchParams().get("token") ?? "";
  const { register, handleSubmit, formState: { errors, isSubmitting }, setError } = useForm<Values>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { token, newPassword: "", confirmPassword: "", twoFactorCode: "" }, mode: "onTouched" });
  async function submit(values: Values) { try { await graphqlRequest(`mutation($token:String!,$newPassword:String!,$confirmPassword:String!,$twoFactorCode:String){resetPassword(token:$token,newPassword:$newPassword,confirmPassword:$confirmPassword,twoFactorCode:$twoFactorCode)}`, { ...values, twoFactorCode: values.twoFactorCode || null }); window.location.assign("/signin?reset=success"); } catch (error) { setError("root", { message: error instanceof Error ? error.message : "Link inválido ou expirado." }); } }
  return <div className={styles.page}><main className={styles.signInContainer}><section className={styles.signInContainer}><h1>Nova senha</h1><form autoComplete="off" noValidate onSubmit={handleSubmit(submit)}><input type="hidden" autoComplete="off" {...register("token")} /><input type="password" {...register("newPassword")} placeholder="Nova senha" autoComplete="off" minLength={8} required /><input type="password" {...register("confirmPassword")} placeholder="Confirmar nova senha" autoComplete="off" minLength={8} required /><input {...register("twoFactorCode")} placeholder="Código 2FA, se solicitado" autoComplete="off" inputMode="numeric" />{(errors.newPassword || errors.confirmPassword || errors.twoFactorCode || errors.root) && <p>{errors.newPassword?.message || errors.confirmPassword?.message || errors.twoFactorCode?.message || errors.root?.message}</p>}<button disabled={isSubmitting}>{isSubmitting ? "Redefinindo…" : "Redefinir senha"}</button></form><Link href="/signin">Voltar para o login</Link></section></main></div>;
}
