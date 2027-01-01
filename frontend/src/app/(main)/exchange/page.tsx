"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { RiArrowUpDownLine, RiCoinsLine, RiExchange2Line, RiShieldCheckLine, RiTokenSwapLine } from "react-icons/ri";
import { ImCoinDollar } from "react-icons/im";
import { MdInfoOutline } from "react-icons/md";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { graphqlRequest } from "@/lib/graphql";
import { RequireAuth } from "@/components/RequireAuth/page";
import { FinanceAssetCard, type FinanceAssetCardData } from "@/components/FinanceAssetCard/page";
import styles from "./exchange.module.css";
import walletStyles from "@/app/(main)/wallet/wallet.module.css";

const USD_TO_BRL_FALLBACK = 5;
const REAL_PAYMENT_FEE_RATE = 0.015;
const INTERNAL_SWAP_FEE_RATE = 0.005;
type TokenId = "otk" | "berry" | "zeni" | "woolong" | "dalc" | "jenny" | "jewel" | "doubleDollar" | "pokedollar";
const TOKEN_CONFIG: Record<TokenId, { name: string; symbol: string; label: string; price: number; maxSupply: number; circulating: number; holders: string; liquidity: string; volume: string; accent: "blue" | "berry" | "zeni" | "woolong" | "dalc" | "jenny" | "jewel" | "doubleDollar" | "pokedollar" }> = {
  otk: { name: "OtaKoin", symbol: "OTK", label: "OTA KOIN", price: 0.10, maxSupply: 1_000_000_000, circulating: 0, holders: "0", liquidity: "0", volume: "0", accent: "blue" },
  berry: { name: "Berry", symbol: "BER", label: "BERRY", price: 0.10, maxSupply: 500_000_000, circulating: 0, holders: "0", liquidity: "0", volume: "0", accent: "berry" },
  zeni: { name: "Zeni", symbol: "ZEN", label: "ZENI", price: 0.10, maxSupply: 750_000_000, circulating: 0, holders: "0", liquidity: "0", volume: "0", accent: "zeni" },
  woolong: { name: "Woolong", symbol: "WLG", label: "WOOLONG", price: 0.10, maxSupply: 300_000_000, circulating: 0, holders: "0", liquidity: "0", volume: "0", accent: "woolong" },
  dalc: { name: "Dalc", symbol: "DLC", label: "DALC", price: 0.10, maxSupply: 420_000_000, circulating: 0, holders: "0", liquidity: "0", volume: "0", accent: "dalc" },
  jenny: { name: "Jenny", symbol: "JNY", label: "JENNY", price: 0.10, maxSupply: 900_000_000, circulating: 0, holders: "0", liquidity: "0", volume: "0", accent: "jenny" },
  jewel: { name: "Jewel", symbol: "JWL", label: "JEWEL", price: 0.10, maxSupply: 600_000_000, circulating: 0, holders: "0", liquidity: "0", volume: "0", accent: "jewel" },
  doubleDollar: { name: "Double Dollar", symbol: "DBD", label: "DOUBLE DOLLAR", price: 0.10, maxSupply: 750_000_000, circulating: 0, holders: "0", liquidity: "0", volume: "0", accent: "doubleDollar" },
  pokedollar: { name: "Pokedollar", symbol: "PKD", label: "POKEDOLLAR", price: 0.10, maxSupply: 800_000_000, circulating: 0, holders: "0", liquidity: "0", volume: "0", accent: "pokedollar" },
};
const TOKEN_LOGOS: Record<TokenId, string> = { otk: "/branding/otakoin-logo.png", berry: "/branding/berry-logo-black.png", zeni: "/branding/zeni-logo.png", woolong: "/branding/woolong-logo.png", dalc: "/branding/dalc-logo.png", jenny: "/branding/jenny-logo.png", jewel: "/branding/jewel-logo.png", doubleDollar: "/branding/double-dollar-logo.png", pokedollar: "/branding/pokedollar-logo.png" };
const TOKEN_BY_SYMBOL: Record<string, TokenId> = { OTK: "otk", BER: "berry", ZEN: "zeni", WLG: "woolong", DLC: "dalc", JNY: "jenny", JWL: "jewel", DBD: "doubleDollar", PKD: "pokedollar" };
const FINANCE_QUERY = `query FinanceSnapshot { financeMarket { symbol name totalSupply maxSupply price pairPrice liquidity volume24h holders } myFinanceWallet { balances { asset amount } } financeUsdBrlRate }`;
const FINANCE_RANGE_BY_CHART: Record<ChartRange, "H24" | "WEEK" | "MONTH" | "YEAR" | "ALL"> = { "24h": "H24", "7d": "WEEK", "30d": "MONTH", "1y": "YEAR", all: "ALL" };

type DemoState = { balances: Record<TokenId, number>; totalSupply: Record<TokenId, number>; holders: Record<TokenId, number>; spent: Record<TokenId, number>; liquidityOtk: Record<TokenId, number>; volume24h: Record<TokenId, number>; prices: Record<TokenId, number>; pairPrices: Record<TokenId, number>; transactions: Record<TokenId, { amount: number; tokens: number; date: string }[]> };
const INITIAL_STATE: DemoState = { balances: { otk: 0, berry: 0, zeni: 0, woolong: 0, dalc: 0, jenny: 0, jewel: 0, doubleDollar: 0, pokedollar: 0 }, totalSupply: { otk: 0, berry: 0, zeni: 0, woolong: 0, dalc: 0, jenny: 0, jewel: 0, doubleDollar: 0, pokedollar: 0 }, holders: { otk: 0, berry: 0, zeni: 0, woolong: 0, dalc: 0, jenny: 0, jewel: 0, doubleDollar: 0, pokedollar: 0 }, spent: { otk: 0, berry: 0, zeni: 0, woolong: 0, dalc: 0, jenny: 0, jewel: 0, doubleDollar: 0, pokedollar: 0 }, liquidityOtk: { otk: 0, berry: 0, zeni: 0, woolong: 0, dalc: 0, jenny: 0, jewel: 0, doubleDollar: 0, pokedollar: 0 }, volume24h: { otk: 0, berry: 0, zeni: 0, woolong: 0, dalc: 0, jenny: 0, jewel: 0, doubleDollar: 0, pokedollar: 0 }, prices: { otk: TOKEN_CONFIG.otk.price, berry: TOKEN_CONFIG.berry.price, zeni: TOKEN_CONFIG.zeni.price, woolong: TOKEN_CONFIG.woolong.price, dalc: TOKEN_CONFIG.dalc.price, jenny: TOKEN_CONFIG.jenny.price, jewel: TOKEN_CONFIG.jewel.price, doubleDollar: TOKEN_CONFIG.doubleDollar.price, pokedollar: TOKEN_CONFIG.pokedollar.price }, pairPrices: { otk: 0, berry: 1, zeni: 1, woolong: 1, dalc: 1, jenny: 1, jewel: 1, doubleDollar: 1, pokedollar: 1 }, transactions: { otk: [], berry: [], zeni: [], woolong: [], dalc: [], jenny: [], jewel: [], doubleDollar: [], pokedollar: [] } };
const parseFinanceNumber = (value: string) => Number(value.replace(",", ".")) || 0;

const chartPoints = "0,78 10,88 20,70 30,96 40,84 52,108 64,100 76,112 88,98 100,114 112,90 124,76 136,84 148,60 160,52 172,66 184,44 196,52 208,38 220,48 232,30 244,42 256,22 268,34 280,20 292,40 304,28 316,48 328,42 340,58 352,50 364,70 376,62 388,76 400,66 412,82 424,72 436,90 448,80 460,96 472,84 484,88 496,76 508,84 528,70";
const downChartPoints = "0,34 22,48 44,40 66,62 88,55 110,78 132,69 154,92 176,81 198,106 220,94 242,114 264,102 286,120 308,110 330,91 352,104 374,82 396,96 418,72 440,88 462,76 484,102 506,90 528,116";
type ChartRange = "24h" | "7d" | "30d" | "1y" | "all";
type ChartMetric = "price" | "marketCap";
const chartRangeOptions: { id: ChartRange; label: string; points: string; downPoints: string }[] = [
  { id: "24h", label: "24H", points: chartPoints, downPoints: downChartPoints },
  { id: "7d", label: "1 Semana", points: "0,108 48,95 96,106 144,82 192,88 240,67 288,78 336,55 384,62 432,40 480,48 528,24", downPoints: "0,24 48,36 96,28 144,52 192,45 240,67 288,58 336,82 384,70 432,92 480,84 528,112" },
  { id: "30d", label: "1 Mês", points: "0,100 48,110 96,88 144,96 192,70 240,78 288,48 336,60 384,42 432,50 480,30 528,18", downPoints: "0,20 48,34 96,28 144,48 192,42 240,62 288,55 336,78 384,70 432,92 480,86 528,118" },
  { id: "1y", label: "1 Ano", points: "0,116 48,104 96,108 144,84 192,92 240,72 288,80 336,48 384,58 432,30 480,42 528,12", downPoints: "0,12 48,28 96,24 144,48 192,40 240,64 288,56 336,82 384,70 432,98 480,88 528,120" },
  { id: "all", label: "Todo o Período", points: "0,120 48,112 96,115 144,92 192,100 240,74 288,84 336,52 384,64 432,35 480,45 528,15", downPoints: "0,15 48,28 96,22 144,48 192,40 240,65 288,55 336,84 384,72 432,98 480,90 528,120" },
];
type PricePoint = { timestamp: string; price: number };
const padTimePart = (value: number) => String(value).padStart(2, "0");
const shortMonthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const formatChartTimestamp = (timestamp: string, range: ChartRange) => {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "—";
  if (range === "24h") return `${padTimePart(date.getHours())}:${padTimePart(date.getMinutes())}`;
  if (range === "7d") return `${date.getDate()} ${shortMonthNames[date.getMonth()]}`;
  if (range === "30d") return `${date.getDate()} ${shortMonthNames[date.getMonth()]}`;
  if (range === "1y") return `${shortMonthNames[date.getMonth()]} '${String(date.getFullYear()).slice(-2)}`;
  if (range === "all") return String(date.getFullYear());
  return "—";
};
const getChartTimeLabels = (range: ChartRange, points: PricePoint[]): [string, string, string, string] => {
  if (points.length === 0) return ["Sem dados", "", "", ""];
  const indexes = [...new Set([0, Math.round((points.length - 1) / 3), Math.round(((points.length - 1) * 2) / 3), points.length - 1])];
  const labels = indexes.map((index) => formatChartTimestamp(points[index].timestamp, range));
  return [labels[0] ?? "", labels[1] ?? "", labels[2] ?? "", labels[3] ?? ""];
};
const MAX_TOKEN_AMOUNT = 1_000_000_000;
const hasAtMostFourDecimalPlaces = (value: string) => (value.replace(",", ".").split(".")[1]?.length || 0) <= 4;
const hasAtMostOneBillion = (value: string) => value === "" || Number(value.replace(",", ".")) <= MAX_TOKEN_AMOUNT;
const limitDecimalPlaces = (value: string) => {
  const separatorIndex = Math.max(value.indexOf("."), value.indexOf(","));
  const separator = separatorIndex < 0 ? "" : value[separatorIndex];
  const integerPart = value.slice(0, separatorIndex < 0 ? value.length : separatorIndex).replace(/\D/g, "").slice(0, 10);
  const decimalPart = separatorIndex < 0 ? "" : value.slice(separatorIndex + 1).replace(/[.,]/g, "").slice(0, 4);
  const limitedValue = `${integerPart}${separator}${decimalPart}`;
  return Number(limitedValue.replace(",", ".")) > MAX_TOKEN_AMOUNT ? String(MAX_TOKEN_AMOUNT) : limitedValue;
};
const limitDecimalInput = (event: React.FormEvent<HTMLFormElement>) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.inputMode === "decimal") target.value = limitDecimalPlaces(target.value);
};
const exchangeAmountSchema = z.object({
  amount: z.string().trim().refine((value) => {
    const parsed = Number(value.replace(",", "."));
    return value === "" || (Number.isFinite(parsed) && parsed > 0);
  }, "Informe uma quantidade maior que zero.").refine(hasAtMostFourDecimalPlaces, "Use no máximo 4 casas decimais.").refine(hasAtMostOneBillion, "O máximo é 1.000.000.000."),
  receiveAmount: z.string().trim().refine((value) => {
    const parsed = Number(value.replace(",", "."));
    return value === "" || (Number.isFinite(parsed) && parsed > 0);
  }, "Informe uma quantidade maior que zero.").refine(hasAtMostFourDecimalPlaces, "Use no máximo 4 casas decimais.").refine(hasAtMostOneBillion, "O máximo é 1.000.000.000."),
}).strict().refine((values) => values.amount !== "" || values.receiveAmount !== "", { path: ["amount"], message: "Informe uma quantidade." });
type ExchangeAmountValues = z.infer<typeof exchangeAmountSchema>;
const formatDecimal = (value: number, maximumFractionDigits = 2, minimumFractionDigits = 0) => value.toLocaleString("pt-BR", { minimumFractionDigits, maximumFractionDigits: Math.min(Math.max(maximumFractionDigits, minimumFractionDigits), 8) });
const formatSwapInput = (value: number) => !Number.isFinite(value) ? "" : value === 0 ? "0" : value.toFixed(4).replace(".", ",");
const tokenLogoClass = (tokenId: TokenId) => tokenId === "otk" ? styles.otkLogo : tokenId === "berry" ? styles.berryLogo : tokenId === "zeni" ? styles.zeniLogo : tokenId === "woolong" ? styles.woolongLogo : tokenId === "dalc" ? styles.dalcLogo : tokenId === "jenny" ? styles.jennyLogo : tokenId === "jewel" ? styles.jewelLogo : tokenId === "doubleDollar" ? styles.doubleDollarLogo : styles.pokedollarLogo;
function TokenInputLabel({ tokenId }: { tokenId: TokenId }) {
  return <span className={styles.tokenInputLabel}><span className={styles.tokenInputLogoFrame}><Image className={`${styles.tokenInputLogo} ${tokenLogoClass(tokenId)}`} src={TOKEN_LOGOS[tokenId]} alt="" width={20} height={20} /><span className={styles.tokenInputSymbol}>{TOKEN_CONFIG[tokenId].symbol}</span></span></span>;
}

export default function ExchangePage() {
  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<ExchangeAmountValues>({
    resolver: zodResolver(exchangeAmountSchema),
    defaultValues: { amount: "", receiveAmount: "" },
    mode: "onSubmit",
  });
  const amount = watch("amount", "");
  const receiveAmount = watch("receiveAmount", "");
  const [selectedToken, setSelectedToken] = useState<TokenId>("otk");
  const [chartRange, setChartRange] = useState<ChartRange>("24h");
  const [chartMetric, setChartMetric] = useState<ChartMetric>("price");
  const [swapReversed, setSwapReversed] = useState(false);
  const [state, setState] = useState<DemoState>(INITIAL_STATE);
  const [message, setMessage] = useState<string | null>(null);
  const [financeError, setFinanceError] = useState<string | null>(null);
  const [usdBrlRate, setUsdBrlRate] = useState(USD_TO_BRL_FALLBACK);
  const [pendingPurchase, setPendingPurchase] = useState<{ tokens: number; grossTokens: number; usd: number; brl: number; otkAmount: number; direction: "buy" | "sell"; fee: number; feeCurrency: string } | null>(null);
  const [successTransaction, setSuccessTransaction] = useState<{ direction: "buy" | "sell"; tokens: number; name: string; id: string; fee: number; feeCurrency: string } | null>(null);
  const [priceHistory, setPriceHistory] = useState<PricePoint[]>([]);
  const [displayPriceHistory, setDisplayPriceHistory] = useState<PricePoint[]>([]);
  const [priceHistoryLoading, setPriceHistoryLoading] = useState(false);
  const [todayPriceChange, setTodayPriceChange] = useState(0);
  const [priceHistoryVersion, setPriceHistoryVersion] = useState(0);
  const token = TOKEN_CONFIG[selectedToken];
  const currentPrice = state.prices[selectedToken] || token.price;
  const otkPurchasePrice = Number(currentPrice.toFixed(4));
  const heldTokens = (Object.keys(TOKEN_CONFIG) as TokenId[]).filter((tokenId) => state.balances[tokenId] > 0);

  useEffect(() => {
    setValue("amount", "");
    setValue("receiveAmount", "");
    setMessage(null);
    setPendingPurchase(null);
  }, [currentPrice, selectedToken, setValue, swapReversed, usdBrlRate]);

  async function refreshFinance() {
    const data = await graphqlRequest<{ financeMarket: { symbol: string; totalSupply: string; price: string; pairPrice: string; liquidity: string; volume24h: string; holders: number }[]; myFinanceWallet: { balances: { asset: string; amount: string }[] }; financeUsdBrlRate: number }>(FINANCE_QUERY);
    if (Number.isFinite(data.financeUsdBrlRate) && data.financeUsdBrlRate > 0) setUsdBrlRate(data.financeUsdBrlRate);
    const balances = { ...INITIAL_STATE.balances };
    const totalSupply = { ...INITIAL_STATE.totalSupply };
    const holders = { ...INITIAL_STATE.holders };
    const liquidityOtk = { ...INITIAL_STATE.liquidityOtk };
    const volume24h = { ...INITIAL_STATE.volume24h };
    const prices = { ...INITIAL_STATE.prices };
    const pairPrices = { ...INITIAL_STATE.pairPrices };
    for (const asset of data.financeMarket) {
      const tokenId = TOKEN_BY_SYMBOL[asset.symbol];
      if (!tokenId) continue;
      totalSupply[tokenId] = parseFinanceNumber(asset.totalSupply);
      holders[tokenId] = asset.holders;
      prices[tokenId] = parseFinanceNumber(asset.price);
      pairPrices[tokenId] = parseFinanceNumber(asset.pairPrice);
      liquidityOtk[tokenId] = parseFinanceNumber(asset.liquidity);
      volume24h[tokenId] = parseFinanceNumber(asset.volume24h);
    }
    for (const balance of data.myFinanceWallet.balances) {
      const tokenId = TOKEN_BY_SYMBOL[balance.asset];
      if (tokenId) balances[tokenId] = parseFinanceNumber(balance.amount);
    }
    setState((current) => ({ ...current, balances, totalSupply, holders, prices, pairPrices, liquidityOtk, volume24h }));
  }

  useEffect(() => {
    void refreshFinance().catch((error) => setFinanceError(error instanceof Error ? error.message : "Não foi possível carregar a carteira financeira."));
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void refreshFinance().catch(() => undefined);
    }, 5 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let active = true;
    setPriceHistory([]);
    setPriceHistoryLoading(true);
    void graphqlRequest<{ financePriceHistory: { timestamp: string; price: string }[] }>(
      `query FinancePriceHistory($asset: String!, $range: FinanceChartRange!) { financePriceHistory(asset: $asset, range: $range) { timestamp price } }`,
      { asset: token.symbol, range: FINANCE_RANGE_BY_CHART[chartRange] },
    ).then((data) => {
      if (active) {
        const nextHistory = data.financePriceHistory.map((point) => ({ timestamp: point.timestamp, price: parseFinanceNumber(point.price) }));
        setPriceHistory(nextHistory);
        setDisplayPriceHistory(nextHistory);
        setPriceHistoryLoading(false);
      }
    }).catch(() => {
      if (active) {
        setPriceHistory([]);
        setPriceHistoryLoading(false);
      }
    });
    return () => { active = false; };
  }, [chartRange, priceHistoryVersion, token.symbol]);

  useEffect(() => {
    let active = true;
    void graphqlRequest<{ financePriceHistory: { timestamp: string; price: string }[] }>(
      `query FinanceTodayPriceHistory($asset: String!, $range: FinanceChartRange!) { financePriceHistory(asset: $asset, range: $range) { timestamp price } }`,
      { asset: token.symbol, range: "H24" },
    ).then((data) => {
      const prices = data.financePriceHistory.map((point) => parseFinanceNumber(point.price));
      const change = prices.length > 1 && prices[0] > 0 ? ((prices[prices.length - 1] / prices[0]) - 1) * 100 : 0;
      if (active) setTodayPriceChange(change);
    }).catch(() => {
      if (active) setTodayPriceChange(0);
    });
    return () => { active = false; };
  }, [priceHistoryVersion, token.symbol]);

  const circulatingSupply = state.totalSupply[selectedToken] || token.circulating;
  const holderCount = state.holders[selectedToken];
  const liquidityOtk = state.liquidityOtk[selectedToken];
  const otkPrice = state.prices.otk || TOKEN_CONFIG.otk.price;
  const marketCapUnit = selectedToken === "otk" ? "US$" : "OTK";
  const pairPrice = selectedToken === "otk" ? 0 : state.pairPrices[selectedToken] || currentPrice / otkPrice;
  const marketCap = useMemo(() => circulatingSupply * (selectedToken === "otk" ? currentPrice : pairPrice), [currentPrice, circulatingSupply, pairPrice, selectedToken]);
  const historyChange = priceHistory.length > 1 && priceHistory[0].price > 0
    ? ((priceHistory[priceHistory.length - 1].price / priceHistory[0].price) - 1) * 100
    : 0;
  const chartIsDeclining = historyChange < 0;
  const chartColor = chartIsDeclining ? "#93c5fd" : "#86efac";
  const chartHistoryValues = (displayPriceHistory.length > 0 ? displayPriceHistory.map((point) => point.price) : [selectedToken === "otk" ? currentPrice : pairPrice]).map((value) => {
    return chartMetric === "price" ? value : value * circulatingSupply;
  });
  const chartTimeLabels = priceHistoryLoading ? ["Carregando...", "", "", ""] as [string, string, string, string] : getChartTimeLabels(chartRange, priceHistory);
  const chartMinimum = Math.min(...chartHistoryValues);
  const chartMaximum = Math.max(...chartHistoryValues);
  const chartPadding = Math.max((chartMaximum - chartMinimum) * .2, .000001);
  const chartLower = chartMinimum - chartPadding;
  const chartUpper = chartMaximum + chartPadding;
  const chartMiddle = (chartUpper + chartLower) / 2;
  const chartSpan = chartUpper - chartLower || 1;
  const chartPointsForTrend = (() => {
    if (chartHistoryValues.length === 1) return "0,60 528,60";
    return chartHistoryValues.map((value, index) => `${(index / (chartHistoryValues.length - 1)) * 528},${120 - ((value - chartLower) / chartSpan) * 108}`).join(" ");
  })();
  const chartChangeLabel = `${historyChange > 0 ? "+" : ""}${formatDecimal(historyChange, 2, 2)}%`;
  const chartMetricUnit = marketCapUnit;
  const marketCapLabel = marketCap >= 1_000_000 ? `${marketCapUnit} ${formatDecimal(marketCap / 1_000_000, 2, 2)}M` : marketCap >= 1_000 ? `${marketCapUnit} ${formatDecimal(marketCap / 1_000, 2, 2)}K` : `${marketCapUnit} ${formatDecimal(marketCap, 2, 2)}`;
  const isOtkPurchase = selectedToken === "otk";
  const requestedAmount = Math.max(0, Number(amount.replace(",", ".")) || 0);
  const requestedReceiveAmount = Math.max(0, Number(receiveAmount.replace(",", ".")) || 0);
  const estimatedOtkAmount = isOtkPurchase ? 0 : requestedReceiveAmount > 0 ? requestedReceiveAmount * pairPrice : requestedAmount;
  // Na compra de OTK, o valor digitado é sempre BRL. O cálculo não depende
  // do campo interno `amount`, que existe apenas para satisfazer o formulário.
  const estimatedGrossOtk = isOtkPurchase ? requestedReceiveAmount / usdBrlRate / otkPurchasePrice : 0;
  const estimatedUsd = isOtkPurchase ? estimatedGrossOtk * otkPurchasePrice : estimatedOtkAmount * otkPrice;
  const estimatedTokens = isOtkPurchase ? estimatedGrossOtk : requestedReceiveAmount > 0 ? requestedReceiveAmount : estimatedOtkAmount / pairPrice;
  const receivedOtkAmount = isOtkPurchase ? estimatedGrossOtk * (1 - REAL_PAYMENT_FEE_RATE) : estimatedTokens;
  const estimatedBrl = isOtkPurchase ? requestedReceiveAmount : estimatedUsd * usdBrlRate;
  const estimatedSwapGas = (swapReversed ? requestedReceiveAmount : requestedAmount) * INTERNAL_SWAP_FEE_RATE;
  const estimatedSwapGasCurrency = swapReversed ? token.symbol : "OTK";

  function requestPurchase(values: ExchangeAmountValues) {
    const normalizedAmount = Number(values.amount.replace(",", "."));
    const normalizedReceiveAmount = Number((values.receiveAmount || "").replace(",", "."));
    if (isOtkPurchase && (!Number.isFinite(normalizedReceiveAmount) || normalizedReceiveAmount <= 0)) return;
    if (!isOtkPurchase && (!Number.isFinite(normalizedAmount) || normalizedAmount <= 0) && (!Number.isFinite(normalizedReceiveAmount) || normalizedReceiveAmount <= 0)) return;
    const isSellingToken = !isOtkPurchase && swapReversed;
    const tokens = !isOtkPurchase && normalizedReceiveAmount > 0 ? normalizedReceiveAmount : estimatedTokens;
    const otkAmount = !isOtkPurchase && normalizedReceiveAmount > 0 ? normalizedReceiveAmount * pairPrice : normalizedAmount;
    if (!isOtkPurchase && isSellingToken && tokens > state.balances[selectedToken]) {
      setMessage(`Saldo insuficiente de ${token.symbol}. Você possui ${formatDecimal(state.balances[selectedToken], 4, 4)} ${token.symbol}.`);
      return;
    }
    if (!isOtkPurchase && !isSellingToken && otkAmount > state.balances.otk) {
      setMessage(`Saldo insuficiente de OTK. Você possui ${formatDecimal(state.balances.otk, 4, 4)} OTK.`);
      return;
    }
    setMessage(null);
    setSuccessTransaction(null);
    const fee = isOtkPurchase ? estimatedBrl * REAL_PAYMENT_FEE_RATE : (isSellingToken ? otkAmount : requestedAmount) * INTERNAL_SWAP_FEE_RATE;
    setPendingPurchase({ tokens: isOtkPurchase ? tokens * (1 - REAL_PAYMENT_FEE_RATE) : tokens, grossTokens: tokens, usd: isOtkPurchase ? estimatedUsd : tokens * currentPrice, brl: isOtkPurchase ? estimatedBrl : tokens * currentPrice * usdBrlRate, otkAmount: isOtkPurchase ? 0 : otkAmount, direction: isSellingToken ? "sell" : "buy", fee, feeCurrency: isOtkPurchase ? "BRL" : "OTK" });
  }

  async function confirmPurchase() {
    if (!pendingPurchase) return;
    const purchase = pendingPurchase;
    try {
      const direction = purchase.direction === "sell" ? "SELL" : "BUY";
      const result = await graphqlRequest<{ financeExchange: { id: string; amount: string; quoteAmount: string; feeAmount: number; feeCurrency: string } }>(
        `mutation FinanceExchange($asset: String!, $direction: FinanceSwapDirection!, $amount: String!, $idempotencyKey: String!) {
          financeExchange(asset: $asset, direction: $direction, amount: $amount, idempotencyKey: $idempotencyKey) { id amount quoteAmount feeAmount feeCurrency }
        }`,
        {
          asset: token.symbol,
          direction,
          amount: formatSwapInput(purchase.grossTokens),
          idempotencyKey: globalThis.crypto.randomUUID(),
        },
      );
      await refreshFinance();
      setPendingPurchase(null);
      setMessage(null);
      setPriceHistoryVersion((version) => version + 1);
      const netTokens = purchase.direction === "sell"
        ? Math.max(0, Number(result.financeExchange.quoteAmount) - result.financeExchange.feeAmount)
        : Number(result.financeExchange.amount);
      setSuccessTransaction({ direction: purchase.direction, tokens: netTokens, name: purchase.direction === "sell" ? "OTK" : token.name, id: result.financeExchange.id, fee: result.financeExchange.feeAmount, feeCurrency: result.financeExchange.feeCurrency });
    } catch (error) {
      setPendingPurchase(null);
      setMessage(error instanceof Error ? error.message : "Não foi possível registrar a transação.");
    }
  }

  return (
    <RequireAuth>
    <main className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.heroIcon}><RiExchange2Line aria-hidden="true" /></div>
        <div><h1>Ota<span>Change</span></h1><p>Compre e acompanhe o OtaKoin, a moeda digital da comunidade.</p></div>
      </header>

      <section className={styles.tokenHeader}>
        <div><span className={`${styles.tokenMark} ${token.accent === "berry" ? styles.berryMark : token.accent === "zeni" ? styles.zeniMark : token.accent === "woolong" ? styles.woolongMark : token.accent === "dalc" ? styles.dalcMark : token.accent === "jenny" ? styles.jennyMark : token.accent === "jewel" ? styles.jewelMark : token.accent === "doubleDollar" ? styles.doubleDollarMark : token.accent === "pokedollar" ? styles.pokedollarMark : ""}`}>{selectedToken === "berry" ? <Image className={styles.berryLogo} src="/branding/berry-logo-black.png" alt="Logo Berry" width={30} height={30} /> : selectedToken === "zeni" ? <Image className={styles.zeniLogo} src="/branding/zeni-logo.png" alt="Logo Zeni" width={28} height={28} /> : selectedToken === "woolong" ? <Image className={styles.woolongLogo} src="/branding/woolong-logo.png" alt="Logo Woolong" width={18} height={18} /> : selectedToken === "dalc" ? <Image className={styles.dalcLogo} src="/branding/dalc-logo.png" alt="Logo Dalc" width={22} height={22} /> : selectedToken === "jenny" ? <Image className={styles.jennyLogo} src="/branding/jenny-logo.png" alt="Logo Jenny" width={22} height={22} /> : selectedToken === "jewel" ? <Image className={styles.jewelLogo} src="/branding/jewel-logo.png" alt="Logo Jewel" width={22} height={22} /> : selectedToken === "doubleDollar" ? <Image className={styles.doubleDollarLogo} src="/branding/double-dollar-logo.png" alt="Logo Double Dollar" width={22} height={22} /> : selectedToken === "pokedollar" ? <Image className={styles.pokedollarLogo} src="/branding/pokedollar-logo.png" alt="Logo Pokedollar" width={22} height={22} /> : <Image className={styles.otkLogo} src="/branding/otakoin-logo.png" alt="Logo OtaKoin" width={44} height={44} />}</span><div><h2>{token.name} <small>{token.symbol}</small></h2></div></div>
        <div className={styles.price}><span>Preço</span><strong>{isOtkPurchase ? `US$ ${formatDecimal(otkPurchasePrice, 4, 4)}` : `${formatDecimal(pairPrice, 4, 4)} OTK`}</strong><em style={{ color: todayPriceChange < 0 ? "#93c5fd" : "#86efac" }}>{`${todayPriceChange > 0 ? "+" : ""}${formatDecimal(todayPriceChange, 2, 2)}% hoje`}</em></div>
      </section>

      <div className={styles.tokenSwitcher} role="tablist" aria-label="Moedas disponíveis"><button type="button" className={selectedToken === "otk" ? styles.tokenActive : ""} onClick={() => { setSelectedToken("otk"); setMessage(null); }} role="tab" aria-selected={selectedToken === "otk"}><Image className={styles.otkLogo} src="/branding/otakoin-logo.png" alt="" width={26} height={26} /> OtaKoin <small>OTK</small></button><button type="button" className={selectedToken === "berry" ? styles.tokenActiveBerry : ""} onClick={() => { setSelectedToken("berry"); setMessage(null); }} role="tab" aria-selected={selectedToken === "berry"}><Image className={styles.berryLogo} src="/branding/berry-logo-black.png" alt="" width={20} height={20} /> Berry <small>BER</small></button><button type="button" className={selectedToken === "zeni" ? styles.tokenActiveZeni : ""} onClick={() => { setSelectedToken("zeni"); setMessage(null); }} role="tab" aria-selected={selectedToken === "zeni"}><Image className={styles.zeniLogo} src="/branding/zeni-logo.png" alt="" width={16} height={16} /> Zeni <small>ZEN</small></button><button type="button" className={selectedToken === "woolong" ? styles.tokenActiveWoolong : ""} onClick={() => { setSelectedToken("woolong"); setMessage(null); }} role="tab" aria-selected={selectedToken === "woolong"}><Image className={styles.woolongLogo} src="/branding/woolong-logo.png" alt="" width={14} height={14} /> Woolong <small>WLG</small></button><button type="button" className={selectedToken === "dalc" ? styles.tokenActiveDalc : ""} onClick={() => { setSelectedToken("dalc"); setMessage(null); }} role="tab" aria-selected={selectedToken === "dalc"}><Image className={styles.dalcLogo} src="/branding/dalc-logo.png" alt="" width={12} height={12} /> Dalc <small>DLC</small></button><button type="button" className={selectedToken === "jenny" ? styles.tokenActiveJenny : ""} onClick={() => { setSelectedToken("jenny"); setMessage(null); }} role="tab" aria-selected={selectedToken === "jenny"}><Image className={styles.jennyLogo} src="/branding/jenny-logo.png" alt="" width={12} height={12} /> Jenny <small>JNY</small></button><button type="button" className={selectedToken === "jewel" ? styles.tokenActiveJewel : ""} onClick={() => { setSelectedToken("jewel"); setMessage(null); }} role="tab" aria-selected={selectedToken === "jewel"}><Image className={styles.jewelLogo} src="/branding/jewel-logo.png" alt="" width={12} height={12} /> Jewel <small>JWL</small></button><button type="button" className={selectedToken === "doubleDollar" ? styles.tokenActiveDoubleDollar : ""} onClick={() => { setSelectedToken("doubleDollar"); setMessage(null); }} role="tab" aria-selected={selectedToken === "doubleDollar"}><Image className={styles.doubleDollarLogo} src="/branding/double-dollar-logo.png" alt="" width={13} height={13} /> Double Dollar <small>DBD</small></button><button type="button" className={selectedToken === "pokedollar" ? styles.tokenActivePokedollar : ""} onClick={() => { setSelectedToken("pokedollar"); setMessage(null); }} role="tab" aria-selected={selectedToken === "pokedollar"}><Image className={styles.pokedollarLogo} src="/branding/pokedollar-logo.png" alt="" width={12} height={12} /> Pokedollar <small>PKD</small></button></div>

      <section className={styles.metrics} aria-label={`Métricas do ${token.name}`}>
        <div><span>Market Cap</span><strong>{marketCapLabel}</strong></div>
        <div><span>Holders</span><strong>{holderCount.toLocaleString("pt-BR")}</strong></div>
        <div><span>Circulating Supply</span><strong>{formatDecimal(circulatingSupply, 4, 4)} {token.symbol}</strong></div>
        <div><span>Total Supply</span><strong>{formatDecimal(state.totalSupply[selectedToken], 4, 4)} {token.symbol}</strong></div>
        <div><span>Max Supply</span><strong>{formatDecimal(token.maxSupply / 1_000_000_000, 1, 1)}B {token.symbol}</strong></div>
        <div><span>Liquidez</span><strong>{selectedToken === "otk" ? `US$ ${formatDecimal(liquidityOtk * currentPrice, 4, 4)}` : `${formatDecimal(liquidityOtk, 4, 4)} OTK`}</strong></div>
        <div><span>Volume 24H</span><strong>{selectedToken === "otk" ? `US$ ${formatDecimal(state.volume24h[selectedToken], 4, 4)}` : `${formatDecimal(state.volume24h[selectedToken], 4, 4)} OTK`}</strong></div>
      </section>

      <div className={styles.contentGrid}>
        <section className={styles.chartCard} aria-labelledby="chart-title">
          <div className={styles.cardHeading}><div className={styles.chartControls}><div className={styles.chartMetricFilters} role="group" aria-label="Métrica do gráfico"><button type="button" className={chartMetric === "price" ? styles.chartMetricActive : styles.chartMetric} onClick={() => setChartMetric("price")} aria-pressed={chartMetric === "price"}>Price</button><button type="button" className={chartMetric === "marketCap" ? styles.chartMetricActive : styles.chartMetric} onClick={() => setChartMetric("marketCap")} aria-pressed={chartMetric === "marketCap"}>Market Cap</button></div><div className={styles.chartFilters} role="group" aria-label="Período do gráfico">{chartRangeOptions.map((range) => <button key={range.id} type="button" className={chartRange === range.id ? styles.chartFilterActive : styles.chartFilter} onClick={() => setChartRange(range.id)} aria-pressed={chartRange === range.id}>{range.label}</button>)}</div></div></div>
          <div className={styles.chartFooter} style={{ marginTop: 12, marginBottom: -8 }}><span>Preço atual</span><strong style={{ color: chartColor }}>{marketCapUnit} {formatDecimal(selectedToken === "otk" ? currentPrice : pairPrice, 4, 4)}</strong></div>
          <div className={styles.chart}>
            <div className={styles.chartLabels}><span>{chartMetricUnit} {formatDecimal(chartUpper, 4, 4)}</span><span>{chartMetricUnit} {formatDecimal(chartMiddle, 4, 4)}</span><span>{chartMetricUnit} {formatDecimal(chartLower, 4, 4)}</span></div>
            <svg viewBox="0 0 528 140" role="img" aria-label={`Gráfico de ${chartMetric === "price" ? "preço" : "market cap"} com ${chartIsDeclining ? "queda" : "alta"} do ${token.name}`} preserveAspectRatio="none"><defs><linearGradient id={`token-fill-${selectedToken}-${chartRange}-${chartMetric}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={chartColor} stopOpacity=".3" /><stop offset="100%" stopColor={chartColor} stopOpacity="0" /></linearGradient></defs>{(!priceHistoryLoading || displayPriceHistory.length > 0) && <><path d={`M ${chartPointsForTrend} L 528 140 L 0 140 Z`} fill={`url(#token-fill-${selectedToken}-${chartRange}-${chartMetric})`} /><polyline points={chartPointsForTrend} fill="none" stroke={chartColor} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></>}</svg>
            <div key={`chart-times-${chartRange}`} className={styles.chartTimes}>{chartTimeLabels.map((label, index) => <span key={`${chartRange}-${index}-${label}`}>{label}</span>)}</div>
          </div>
          <div className={styles.chartFooter}><span>Início do período</span><strong style={{ color: chartColor }}>{chartChangeLabel}</strong><span>Agora</span></div>
        </section>

        <section className={styles.tradeCard} aria-labelledby="trade-title">
          <div className={styles.cardHeading}><div><div className={styles.tradeEyebrow}><span className={styles.otaSwapLabel}><span>Ota</span><span>Swap</span></span><RiShieldCheckLine aria-hidden="true" /></div><h2 id="trade-title">{isOtkPurchase ? "Comprar OtaKoin" : `Trocar ${swapReversed ? `${token.name} por OTK` : `OTK por ${token.name}`}`}</h2></div></div>
          {financeError && <p className={styles.feedback} role="alert">{financeError}</p>}
          <form autoComplete="off" noValidate onInput={limitDecimalInput} onSubmit={handleSubmit(requestPurchase)}>
            {!isOtkPurchase && swapReversed ? <>
              <label htmlFor="swap-amount">Quantidade de {token.symbol} para trocar</label>
              <div className={styles.amountInput}><TokenInputLabel tokenId={selectedToken} /><input id="swap-amount" autoComplete="off" inputMode="decimal" min="0" step="any" placeholder="0" aria-invalid={Boolean(errors.receiveAmount)} aria-label={`Quantidade de ${token.name} para trocar`} value={receiveAmount} {...register("receiveAmount", { onChange: (event) => { const value = Number(event.target.value.replace(",", ".")); setValue("amount", Number.isFinite(value) && value > 0 ? formatSwapInput(value * pairPrice * (1 - INTERNAL_SWAP_FEE_RATE)) : ""); } })} /></div>
              {errors.receiveAmount && <p className={styles.feedback} role="alert">{errors.receiveAmount.message}</p>}
            </> : isOtkPurchase ? <>
              <label htmlFor="brl-amount">Valor em reais</label>
              <div className={styles.amountInput}><span className={styles.tokenInputLabel}><span className={styles.tokenInputLogoFrame}><ImCoinDollar aria-hidden="true" /><span className={styles.tokenInputSymbol}>R$</span></span></span><input id="brl-amount" autoComplete="off" inputMode="decimal" min="0" step="0.01" placeholder="0" aria-invalid={Boolean(errors.receiveAmount)} aria-label="Valor em reais" value={receiveAmount} {...register("receiveAmount", { onChange: (event) => { const rawValue = limitDecimalPlaces(event.target.value); const value = Number(rawValue.replace(",", ".")); setValue("receiveAmount", rawValue, { shouldDirty: true }); setValue("amount", Number.isFinite(value) && value > 0 ? formatSwapInput(value / usdBrlRate / otkPurchasePrice) : "", { shouldDirty: true }); } })} /></div>
              {errors.receiveAmount && <p className={styles.feedback} role="alert">{errors.receiveAmount.message}</p>}
              <div className={`${styles.swapDirection} ${styles.swapDirectionDisabled}`} aria-hidden="true"><RiArrowUpDownLine /></div>
              <div className={styles.amountInput}><TokenInputLabel tokenId="otk" /><input id="otk-amount" autoComplete="off" inputMode="decimal" placeholder="0" value={receivedOtkAmount > 0 ? formatSwapInput(receivedOtkAmount) : ""} readOnly aria-label="Quantidade de OTK" /></div>
              <label htmlFor="otk-amount">Quantidade de OTK</label>
              {errors.amount && <p className={styles.feedback} role="alert">{errors.amount.message}</p>}
            </> : <>
              <label htmlFor="otk-amount">Quantidade de OTK para trocar</label>
              <div className={styles.amountInput}><TokenInputLabel tokenId="otk" /><input id="otk-amount" autoComplete="off" inputMode="decimal" min="0" step="any" placeholder="0" aria-invalid={Boolean(errors.amount)} value={amount} {...register("amount", { onChange: (event) => { const value = Number(event.target.value.replace(",", ".")); setValue("receiveAmount", Number.isFinite(value) && value > 0 ? formatSwapInput(value / pairPrice * (1 - INTERNAL_SWAP_FEE_RATE)) : ""); } })} /></div>
              {errors.amount && <p className={styles.feedback} role="alert">{errors.amount.message}</p>}
            </>}
            {!isOtkPurchase && <>
            <button type="button" className={styles.swapDirection} onClick={() => setSwapReversed((value) => !value)} aria-label="Inverter moedas do swap"><RiArrowUpDownLine aria-hidden="true" /></button>
              {swapReversed ? <>
                <div className={styles.amountInput}><TokenInputLabel tokenId="otk" /><input id="otk-amount" autoComplete="off" inputMode="decimal" min="0" step="any" placeholder="0" aria-invalid={Boolean(errors.amount)} aria-label="Quantidade de OTK recebida" value={amount} {...register("amount", { onChange: (event) => { const value = Number(event.target.value.replace(",", ".")); setValue("receiveAmount", Number.isFinite(value) && value > 0 ? formatSwapInput(value * pairPrice / (1 - INTERNAL_SWAP_FEE_RATE)) : ""); } })} /></div>
                <label htmlFor="otk-amount">Quantidade de OTK recebida</label>
              </> : <>
                <div className={styles.amountInput}><TokenInputLabel tokenId={selectedToken} /><input id="swap-amount" autoComplete="off" inputMode="decimal" min="0" step="any" placeholder="0" aria-invalid={Boolean(errors.receiveAmount)} aria-label={`Quantidade de ${token.name} recebida`} value={receiveAmount} {...register("receiveAmount", { onChange: (event) => { const value = Number(event.target.value.replace(",", ".")); setValue("amount", Number.isFinite(value) && value > 0 ? formatSwapInput(value * pairPrice / (1 - INTERNAL_SWAP_FEE_RATE)) : ""); } })} /></div>
                <label htmlFor="swap-amount">Quantidade de {token.symbol} recebida</label>
              </>}
            </>}
            {isOtkPurchase
              ? <div className={styles.estimate}><span className={styles.gasLabel}><span className={styles.gasInfo} tabIndex={0} aria-label="O que é GAS?"><MdInfoOutline aria-hidden="true" /><span role="tooltip">GAS é a taxa da transação. Na compra de OTK, ela é descontada do valor informado em reais.</span></span>GAS (1,5%)</span><strong>R$ {formatDecimal(estimatedBrl * REAL_PAYMENT_FEE_RATE, 2, 2)}</strong></div>
              : <div className={styles.estimate}><span className={styles.gasLabel}><span className={styles.gasInfo} tabIndex={0} aria-label="O que é GAS?"><MdInfoOutline aria-hidden="true" /><span role="tooltip">GAS é a taxa do swap interno. Ela é de 0,5% e é descontada da moeda usada como pagamento.</span></span>GAS (0,5%)</span><strong>{formatDecimal(estimatedSwapGas, 4, 4)} {estimatedSwapGasCurrency}</strong></div>}
            <button type="submit"><RiTokenSwapLine aria-hidden="true" />{isOtkPurchase ? "Comprar OTK" : `Trocar OTK por ${token.symbol}`}</button>
          </form>
          {message && <p className={styles.feedback} role="status">{message}</p>}
        </section>
      </div>

      <section className={walletStyles.cryptoWallet} aria-labelledby="exchange-wallet-title">
        <div className={walletStyles.sectionHeading}><div><h2 id="exchange-wallet-title"><span className={walletStyles.cryptoSectionIcon}><RiCoinsLine aria-hidden="true" /></span>Ativos digitais</h2></div></div>
        {heldTokens.length === 0 ? <p className={walletStyles.empty}>Nenhuma moeda adquirida ainda.</p> : <div className={walletStyles.cryptoAssetList}>{heldTokens.map((tokenId) => { const heldToken = TOKEN_CONFIG[tokenId]; const asset: FinanceAssetCardData = { name: heldToken.name, symbol: heldToken.symbol, balance: state.balances[tokenId], price: state.prices[tokenId] || heldToken.price }; return <FinanceAssetCard key={tokenId} asset={asset} />; })}</div>}
      </section>
      {pendingPurchase && <div className={styles.purchaseBackdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingPurchase(null); }}><section className={styles.purchaseModal} role="dialog" aria-modal="true" aria-labelledby="purchase-title"><span className={styles.sectionLabel}>CONFIRMAR COMPRA</span><h2 id="purchase-title">Leia as informações antes de confirmar a compra</h2><p>{pendingPurchase.otkAmount > 0 ? "Você está trocando OTK pela moeda selecionada através da liquidez OTK." : "Confirme a quantidade de OTK e o total que será pago em reais."}</p><div className={styles.purchaseSummary}>{pendingPurchase.otkAmount > 0 && <><span>OTK utilizado</span><strong>{formatDecimal(pendingPurchase.otkAmount, 4, 4)} OTK</strong></>}<span>Quantidade adquirida</span><strong>{formatDecimal(pendingPurchase.tokens, 4, 4)} {token.symbol}</strong><span>GAS (taxa de transação)</span><strong>{pendingPurchase.feeCurrency === "BRL" ? `R$ ${formatDecimal(pendingPurchase.fee, 2, 2)}` : `${formatDecimal(pendingPurchase.fee, 4, 4)} ${pendingPurchase.feeCurrency}`} ({pendingPurchase.otkAmount > 0 ? "0,5%" : "1,5%"})</strong>{pendingPurchase.otkAmount === 0 && <><span>Total a pagar</span><strong>R$ {formatDecimal(pendingPurchase.brl, 2, 2)}</strong></>}</div><div className={styles.purchaseActions}><button type="button" onClick={() => setPendingPurchase(null)}>Cancelar</button><button type="button" onClick={confirmPurchase}>{pendingPurchase.otkAmount > 0 ? "Confirmar swap" : "Confirmar compra"}</button></div></section></div>}
      {successTransaction && <div className={styles.purchaseBackdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) setSuccessTransaction(null); }}><section className={styles.purchaseModal} role="dialog" aria-modal="true" aria-labelledby="success-title"><span className={styles.sectionLabel}>TRANSAÇÃO CONCLUÍDA</span><h2 id="success-title">{successTransaction.direction === "sell" ? "Venda concluída" : "Compra concluída"}</h2><p>Seu ativo foi registrado com sucesso na carteira financeira.</p><div className={styles.purchaseSummary}><span>Ativo</span><strong>{successTransaction.name}</strong><span>Quantidade líquida</span><strong>{formatDecimal(successTransaction.tokens, 4, 4)} {successTransaction.name === "OTK" ? "OTK" : token.symbol}</strong><span>GAS aplicado</span><strong>{formatDecimal(successTransaction.fee, 4, 4)} {successTransaction.feeCurrency}</strong><span>ID da transação</span><strong>{successTransaction.id}</strong></div><div className={styles.purchaseActions}><button type="button" onClick={() => setSuccessTransaction(null)}>Fechar</button></div></section></div>}
    </main>
    </RequireAuth>
  );
}
