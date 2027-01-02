"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { MdArrowForwardIos } from "react-icons/md";
import { LuCopy } from "react-icons/lu";
import { TbAuth2Fa } from "react-icons/tb";
import { PiPasswordBold } from "react-icons/pi";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { graphqlRequest } from "@/lib/graphql";
import { changePasswordSchema, disableTwoFactorSchema, securityCodeSchema } from "@/lib/validation";
import type { z } from "zod";
import styles from "./securitysettings.module.css";

type Setup = { method: "APP" | "EMAIL"; secret?: string | null; otpauthURI?: string | null; recoveryCodes: string[] };
type SecurityCodeValues = z.infer<typeof securityCodeSchema>;
type DisableValues = z.infer<typeof disableTwoFactorSchema>;
type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

function FormError({ message }: { message?: string }) {
  return <small className={`${styles.fieldError} ${!message ? styles.fieldErrorHidden : ""}`}><span className={styles.fieldErrorMark}>※</span><span>{message || "placeholder"}</span></small>;
}

function SecuritySettings() {
  const { authenticatedUser, updateAuthenticatedUser } = useUser();
  const { showToast } = useToast();
  const [method, setMethod] = useState<"APP" | "EMAIL">("APP");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [qrCode, setQrCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [secretCopied, setSecretCopied] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const enabled = authenticatedUser?.twoFactor?.enabled === true;
  const setupForm = useForm<SecurityCodeValues>({ resolver: zodResolver(securityCodeSchema), defaultValues: { code: "" }, mode: "onSubmit", reValidateMode: "onChange" });
  const disableForm = useForm<DisableValues>({ resolver: zodResolver(disableTwoFactorSchema), defaultValues: { password: "", code: "" }, mode: "onTouched" });
  const passwordForm = useForm<ChangePasswordValues>({ resolver: zodResolver(changePasswordSchema), defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "", twoFactorCode: "" }, mode: "onTouched" });
  const setupCodeField = setupForm.register("code");

  useEffect(() => {
    if (!setup?.otpauthURI) { setQrCode(""); return; }
    void QRCode.toDataURL(setup.otpauthURI, { width: 220, margin: 1 }).then(setQrCode).catch(() => setQrCode(""));
  }, [setup?.otpauthURI]);

  async function startSetup() {
    setBusy(true); setMessage("");
    try { const result = await graphqlRequest<{ beginTwoFactorSetup: Setup }>(`mutation($method:TwoFactorMethod!){beginTwoFactorSetup(method:$method){method secret otpauthURI recoveryCodes}}`, { method }); setSetup(result.beginTwoFactorSetup); setupForm.reset(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível iniciar o 2FA."); } finally { setBusy(false); }
  }

  async function confirmSetup(values: SecurityCodeValues) {
    setBusy(true); setMessage("");
    try { const result = await graphqlRequest<{ confirmTwoFactorSetup: typeof authenticatedUser }>(`mutation($code:String!){confirmTwoFactorSetup(code:$code){id name username email accountType subscription{plan status autoRenew} preferences{showAdultContent} twoFactor{enabled method}}}`, values); if (result.confirmTwoFactorSetup) updateAuthenticatedUser(result.confirmTwoFactorSetup); setRecoveryCodes(setup?.recoveryCodes ?? []); setSetup(null); setupForm.reset(); showToast("2FA ativado com sucesso.", "success"); }
    catch (error) { setupForm.setError("code", { type: "server", message: error instanceof Error ? error.message : "Código inválido." }); } finally { setBusy(false); }
  }

  async function copySecret() {
    if (!setup?.secret) return;
    await navigator.clipboard.writeText(setup.secret);
    setSecretCopied(true);
    window.setTimeout(() => setSecretCopied(false), 1800);
  }

  async function disable(values: DisableValues) {
    if (authenticatedUser?.twoFactor?.method === "APP" && !values.code) {
      disableForm.setError("code", { type: "required", message: "Informe o código 2FA." });
      return;
    }
    setBusy(true); setMessage("");
    try { const result = await graphqlRequest<{ disableTwoFactor: typeof authenticatedUser }>(`mutation($password:String!,$code:String){disableTwoFactor(password:$password,code:$code){id name username email accountType subscription{plan status autoRenew} preferences{showAdultContent} twoFactor{enabled method}}}`, { password: values.password, code: values.code || null }); if (result.disableTwoFactor) updateAuthenticatedUser(result.disableTwoFactor); disableForm.reset(); setMessage("2FA desativado."); }
    catch (error) { const errorMessage = error instanceof Error ? error.message : "Não foi possível desativar o 2FA."; if (/código 2fa/i.test(errorMessage)) disableForm.setError("code", { type: "server", message: errorMessage }); else if (/senha/i.test(errorMessage)) disableForm.setError("password", { type: "server", message: errorMessage }); else setMessage(errorMessage); } finally { setBusy(false); }
  }

  async function changePassword(values: ChangePasswordValues) {
    setBusy(true); setMessage("");
    try { await graphqlRequest(`mutation($currentPassword:String!,$newPassword:String!,$confirmPassword:String!,$twoFactorCode:String){changePassword(currentPassword:$currentPassword,newPassword:$newPassword,confirmPassword:$confirmPassword,twoFactorCode:$twoFactorCode)}`, { ...values, twoFactorCode: values.twoFactorCode || null }); passwordForm.reset(); setMessage("Senha alterada. As outras sessões foram encerradas."); }
    catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Não foi possível alterar a senha.";
      if (/senha atual/i.test(errorMessage)) passwordForm.setError("currentPassword", { type: "server", message: errorMessage });
      else if (/senhas não coincidem/i.test(errorMessage)) passwordForm.setError("confirmPassword", { type: "server", message: errorMessage });
      else if (/2fa/i.test(errorMessage)) passwordForm.setError("twoFactorCode", { type: "server", message: errorMessage });
      else setMessage(errorMessage);
    } finally { setBusy(false); }
  }

  return <fieldset className={styles.security}>
    <div className={`${styles.twoFactorCard} ${!enabled && !setup && !recoveryCodes.length ? styles.centeredTwoFactor : ""}`}>
      <div className={styles.twoFactorHeading}><TbAuth2Fa aria-hidden="true" /><h2>Autenticação em dois fatores</h2><span className={`${styles.twoFactorStatus} ${enabled ? styles.twoFactorStatusActive : ""}`}>{enabled ? `2FA ativo via ${authenticatedUser?.twoFactor?.method === "APP" ? "app autenticador" : "e-mail"}` : "2FA desativado"}</span></div>
      {!enabled && !setup && !recoveryCodes.length && <div className={styles.setupChoice}><div className={styles.methodOptions} role="radiogroup" aria-label="Método de autenticação em dois fatores"><button type="button" className={method === "APP" ? styles.methodOptionActive : styles.methodOption} aria-pressed={method === "APP"} onClick={() => setMethod("APP")}><strong>App autenticador</strong><span>Use um app TOTP de sua preferência</span></button><button type="button" className={method === "EMAIL" ? styles.methodOptionActive : styles.methodOption} aria-pressed={method === "EMAIL"} onClick={() => setMethod("EMAIL")}><strong>Código por e-mail</strong><span>Receba um código no e-mail cadastrado</span></button></div><button type="button" disabled={busy} onClick={() => void startSetup()}>Configurar 2FA</button></div>}
      {setup && !enabled && <form className={styles.setupPanel} autoComplete="off" noValidate onSubmit={setupForm.handleSubmit(confirmSetup)}><span className={styles.stepLabel}>CONFIGURAÇÃO DO 2FA</span>{setup.method === "APP" ? <div className={styles.setupSteps}><span>1. Abra um app autenticador de sua preferência.</span><MdArrowForwardIos aria-hidden="true" /><span>2. Escaneie o QR Code abaixo.</span><MdArrowForwardIos aria-hidden="true" /><span>3. Digite o código de 6 dígitos exibido pelo app.</span></div> : <p>Digite o código enviado para o seu e-mail cadastrado.</p>}{qrCode && <img className={styles.qrCode} src={qrCode} alt="QR Code para configurar o app autenticador" />}{setup.method === "APP" && setup.secret && <div className={styles.manualSecretBox}><span>Não consegue escanear?</span><div className={styles.manualSecretRow}><code>{setup.secret}</code><button type="button" className={styles.copyButton} onClick={() => void copySecret()} aria-label="Copiar código manual" title={secretCopied ? "Copiado" : "Copiar código manual"}><LuCopy aria-hidden="true" /></button><span className={`${styles.copyFeedback} ${!secretCopied ? styles.copyFeedbackHidden : ""}`} role="status">Copiado</span></div></div>}<div className={styles.confirmRow}><div className={styles.confirmField}><label htmlFor="two-factor-confirmation">Código de confirmação</label><div className={styles.confirmControls}><div className={styles.confirmInput}><input id="two-factor-confirmation" {...setupCodeField} onChange={(event) => { setupCodeField.onChange(event); if (event.currentTarget.value) setupForm.clearErrors("code"); }} inputMode="numeric" autoComplete="off" placeholder="000000" aria-invalid={Boolean(setupForm.formState.errors.code)} /><small className={`${styles.fieldError} ${!setupForm.formState.errors.code ? styles.fieldErrorHidden : ""}`}><span className={styles.fieldErrorMark}>※</span><span>{setupForm.formState.errors.code?.message || "placeholder"}</span></small></div><button type="submit" disabled={busy}>Ativar 2FA</button></div></div></div></form>}
      {recoveryCodes.length > 0 && <div className={styles.recoveryPanel}><h3>Guarde seus códigos de recuperação</h3><p>Use um deles se perder acesso ao seu app autenticador. Cada código funciona uma única vez.</p><div className={styles.recoveryCodeList}>{recoveryCodes.map((recoveryCode) => { const [first, second] = recoveryCode.split("-"); return <div className={styles.recoveryCode} key={recoveryCode}><span>{first}</span><b>-</b><span>{second}</span></div>; })}</div><button type="button" onClick={() => setRecoveryCodes([])}>Concluir</button></div>}
      {enabled && <form className={styles.setup} autoComplete="off" noValidate onSubmit={disableForm.handleSubmit(disable)}><div className={styles.disableFields}><label>Senha atual<input type="password" {...disableForm.register("password")} autoComplete="off" readOnly onFocus={(event) => { event.currentTarget.value = ""; event.currentTarget.removeAttribute("readonly"); disableForm.setValue("password", ""); }} aria-invalid={Boolean(disableForm.formState.errors.password)} /><small className={`${styles.fieldError} ${!disableForm.formState.errors.password ? styles.fieldErrorHidden : ""}`}><span className={styles.fieldErrorMark}>※</span><span>{disableForm.formState.errors.password?.message || "placeholder"}</span></small></label>{authenticatedUser?.twoFactor?.method === "APP" && <label>Código 2FA<input {...disableForm.register("code")} inputMode="numeric" autoComplete="off" aria-invalid={Boolean(disableForm.formState.errors.code)} /><small className={`${styles.fieldError} ${!disableForm.formState.errors.code ? styles.fieldErrorHidden : ""}`}><span className={styles.fieldErrorMark}>※</span><span>{disableForm.formState.errors.code?.message || "placeholder"}</span></small></label>}</div><button type="submit" disabled={busy}>Desativar 2FA</button></form>}
      <p className={styles.twoFactorFooter}>※ O 2FA é opcional, mas protege sua conta mesmo que sua senha seja descoberta.</p>
    </div>
    <form className={styles.passwordCard} autoComplete="off" noValidate onSubmit={passwordForm.handleSubmit(changePassword)}><div className={styles.passwordHeading}><PiPasswordBold aria-hidden="true" /><h2>Alterar senha</h2></div><div className={styles.passwordFields}><label>Senha atual<input type="password" {...passwordForm.register("currentPassword")} autoComplete="off" readOnly onFocus={(event) => { event.currentTarget.value = ""; event.currentTarget.removeAttribute("readonly"); passwordForm.setValue("currentPassword", ""); }} required /><FormError message={passwordForm.formState.errors.currentPassword?.message} /></label><label>Nova senha<input type="password" {...passwordForm.register("newPassword")} autoComplete="off" minLength={8} required /><FormError message={passwordForm.formState.errors.newPassword?.message} /></label><label>Confirmar nova senha<input type="password" {...passwordForm.register("confirmPassword")} autoComplete="off" minLength={8} required /><FormError message={passwordForm.formState.errors.confirmPassword?.message} /></label></div>{enabled && authenticatedUser?.twoFactor?.method === "APP" && <label>Código do app autenticador<input {...passwordForm.register("twoFactorCode")} inputMode="numeric" autoComplete="off" required /><FormError message={passwordForm.formState.errors.twoFactorCode?.message} /></label>}<button type="submit" disabled={busy}>Alterar senha</button></form>
    {message && <p className={styles.message} role="status">{message}</p>}
  </fieldset>;
}

export { SecuritySettings };
