"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { InputComponent } from "../Input/page";
import styles from "./signincomponent.module.css";
import { signInSchema, twoFactorSignInSchema } from "@/lib/validation";
import type { z } from "zod";

type SignInValues = z.infer<typeof signInSchema>;
type TwoFactorValues = z.infer<typeof twoFactorSignInSchema>;

function SignInComponent({ pageTitle }: { pageTitle: string }) {
  const { signIn, completeTwoFactorSignIn } = useUser();
  const { showError } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [twoFactor, setTwoFactor] = useState<{ challengeID: string; method: "APP" | "EMAIL" } | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    mode: "onTouched",
  });
  const twoFactorForm = useForm<TwoFactorValues>({ resolver: zodResolver(twoFactorSignInSchema), defaultValues: { code: "", recoveryCode: "" }, mode: "onTouched" });

  async function handleSignIn({ login, password }: SignInValues) {
    if (submitting) return;

    setSubmitting(true);
    try {
      const requestedNext = new URLSearchParams(window.location.search).get(
        "next",
      );
      const next =
        requestedNext?.startsWith("/") && !requestedNext.startsWith("//")
          ? requestedNext
          : "/releases";
      const payload = await signIn(login, password, next);
      if (payload.requiresTwoFactor && payload.challengeID && payload.twoFactorMethod) {
        setTwoFactor({ challengeID: payload.challengeID, method: payload.twoFactorMethod });
        setSubmitting(false);
      }
    } catch (signInError) {
      showError(
        signInError,
        "Não foi possível entrar. Confira seus dados e tente novamente.",
      );
      setSubmitting(false);
    }
  }

  async function handleTwoFactor(values: TwoFactorValues) {
    if (!twoFactor || submitting) return;
    setSubmitting(true);
    try {
      const requestedNext = new URLSearchParams(window.location.search).get("next");
      const next = requestedNext?.startsWith("/") && !requestedNext.startsWith("//") ? requestedNext : "/releases";
      await completeTwoFactorSignIn(twoFactor.challengeID, values.code, values.recoveryCode, next);
    } catch (error) {
      showError(error, "Não foi possível validar o segundo fator.");
      setSubmitting(false);
    }
  }

  return (
    <section className={styles.authSection} aria-labelledby="signin-title">
      <div className={styles.signInBox}>
        <Image
          className={styles.logo}
          src="/branding/kraken-mangas-transparent.png"
          alt="Kraken Mangas"
          width={916}
          height={337}
          priority
        />
        <h1 id="signin-title" className={styles.signInTitle}>
          {pageTitle}
        </h1>

        {twoFactor ? <form autoComplete="off" onSubmit={twoFactorForm.handleSubmit(handleTwoFactor)} noValidate>
          <p className={styles.twoFactorMessage}>Digite o código enviado por e-mail ou gerado pelo aplicativo autenticador.</p>
          <InputComponent inputLabel="Código de segurança" inputType="text" inputName="twoFactorCode" inputID="twoFactorCode" autoComplete="off" inputPlaceholder="000000" inputProps={twoFactorForm.register("code")} error={twoFactorForm.formState.errors.code?.message} />
          <InputComponent inputLabel="Código de recuperação (opcional)" inputType="text" inputName="recoveryCode" inputID="recoveryCode" autoComplete="off" inputPlaceholder="xxxxxx-xxxxxx" inputProps={twoFactorForm.register("recoveryCode")} error={twoFactorForm.formState.errors.recoveryCode?.message} />
          <button className={styles.signInBtn} disabled={submitting}>{submitting ? "Validando…" : "Validar código"}</button>
        </form> : <form
          autoComplete="off"
          onSubmit={handleSubmit(handleSignIn)}
          noValidate
        >
          <InputComponent
            inputLabel="Nome de usuário ou e-mail"
            inputType="text"
            inputName="login"
            inputID="login"
            autoComplete="off"
            inputPlaceholder="Digite seu nome de usuário ou e-mail"
            error={errors.login?.message}
            inputProps={register("login")}
            required
          />
          <InputComponent
            inputLabel="Senha"
            inputType="password"
            inputName="password"
            inputID="password"
            autoComplete="new-password"
            inputPlaceholder="Digite sua senha"
            error={errors.password?.message}
            inputProps={register("password")}
            required
          />

          <button className={styles.signInBtn} disabled={submitting}>
            {submitting && (
              <span className={styles.spinner} aria-hidden="true" />
            )}
            {submitting ? "Entrando…" : "Entrar"}
          </button>
        </form>}
        <p className={styles.switchAuth}><Link href="/forgot-password">Esqueci minha senha</Link></p>
        <p className={styles.switchAuth}>
          Ainda não tem uma conta? <Link href="/signup">Cadastre-se</Link>
        </p>
      </div>
    </section>
  );
}

export { SignInComponent };
