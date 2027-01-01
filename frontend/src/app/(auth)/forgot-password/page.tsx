"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { graphqlRequest } from "@/lib/graphql";
import { passwordResetRequestSchema } from "@/lib/validation";
import type { z } from "zod";
import styles from "../signin/signin.module.css";

type Values = z.infer<typeof passwordResetRequestSchema>;

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(passwordResetRequestSchema), defaultValues: { login: "" }, mode: "onTouched" });
  async function submit(values: Values) { try { await graphqlRequest(`mutation($login:String!){requestPasswordReset(login:$login)}`, values); } catch { /* Keep the same response to prevent account enumeration. */ } finally { setMessage("Se a conta existir, enviaremos instruções para o e-mail cadastrado."); } }
  return <div className={styles.page}><main className={styles.signInContainer}><section className={styles.signInContainer}><h1>Recuperar senha</h1><p>Informe seu username ou e-mail. Por segurança, não revelaremos se a conta existe.</p><form autoComplete="off" noValidate onSubmit={handleSubmit(submit)}><input {...register("login")} placeholder="Username ou e-mail" autoComplete="off" aria-invalid={Boolean(errors.login)} />{errors.login && <small>{errors.login.message}</small>}<button disabled={isSubmitting}>{isSubmitting ? "Enviando…" : "Enviar instruções"}</button></form>{message && <p>{message}</p>}<Link href="/signin">Voltar para o login</Link></section></main></div>;
}
