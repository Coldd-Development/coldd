// Crypto payouts: Kraken USDC -> AUD -> the owner's bank (2026-12-03).
//
// NOWPayments forwards each crypto sale to Kraken as USDC on Solana (custody off). Each run:
//   1. records new USDC deposits (Kraken ledger, from crypto_payout_settings.count_from)
//   2. brings earlier sell orders and withdrawals up to date
//   3. sells the deposited USDC not sold yet (Kraken's minimum is 5 USDC) at market on USDC/AUD
//   4. withdraws the AUD those sells made to the bank saved in Kraken as withdraw_key, once it
//      reaches min_withdraw_aud and Kraken's fee is at most max_fee_pct of it
// Only deposited USDC and the AUD made from it are touched; other Kraken funds never are.
// mode "watch" does every read and asks Kraken to check the order (validate only) and the
// withdrawal (WithdrawInfo) but places nothing. mode "live" is switched on by the owner only.
//
// Runs from mailbox-poll (action kraken_sweep by the cron every minute, kraken_check by the
// owner): the project is at its edge function limit. A lock in the settings row keeps runs from
// overlapping. A quiet minute costs one Kraken call (balances unchanged = nothing arrived).

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { KrakenError, krakenKeys, krakenPrivate, type KrakenKeys } from "./kraken.ts";

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;

const PAIR = "USDCAUD";
const MIN_SELL_USDC = 5; // Kraken's ordermin on USDC/AUD (checked 2026-12-03)
const AUD = "ZAUD";

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const floorTo = (n: number, dp: number) => Math.floor(n * 10 ** dp + 1e-9) / 10 ** dp;
const usdcText = (n: number) => `${floorTo(n, 4)} USDC`;
const audText = (n: number) => `A$${floorTo(n, 2).toFixed(2)}`;
const codes = (e: unknown) => e instanceof KrakenError ? e.codes.join(", ") : e instanceof Error ? e.message : String(e);

async function recordDeposits(admin: SupabaseClient, keys: KrakenKeys, from: string) {
  const start = String(Math.floor(Date.parse(from) / 1000));
  const rows: Obj[] = [];
  for (let ofs = 0, page = 0; page < 5; page++) {
    const r = await krakenPrivate<{ ledger: Record<string, Obj>; count: number }>(keys, "Ledgers",
      { asset: "USDC", type: "deposit", start, ofs: String(ofs) });
    const entries = Object.entries(r.ledger || {});
    for (const [lid, e] of entries) {
      const amount = num(e.amount) - num(e.fee);
      if (amount <= 0) continue;
      rows.push({
        kind: "deposit", kraken_ref: String(e.refid || lid), status: "received", usdc: floorTo(amount, 8),
        happened_at: new Date(num(e.time) * 1000).toISOString(), detail: { ledger_id: lid, fee: num(e.fee) },
      });
    }
    ofs += entries.length;
    if (!entries.length || ofs >= num(r.count)) break;
  }
  if (!rows.length) return 0;
  const { error } = await admin.from("crypto_payouts").upsert(rows, { onConflict: "kraken_ref", ignoreDuplicates: true });
  if (error) throw new Error(`Could not save deposits: ${error.message}`);
  return rows.length;
}

async function refreshSells(admin: SupabaseClient, keys: KrakenKeys) {
  const { data: open } = await admin.from("crypto_payouts").select("kraken_ref").eq("kind", "sell").eq("status", "open");
  if (!open?.length) return;
  const r = await krakenPrivate<Record<string, Obj>>(keys, "QueryOrders", { txid: open.map((o: Obj) => o.kraken_ref).join(",") });
  for (const [txid, o] of Object.entries(r || {})) {
    if (!["closed", "canceled", "expired"].includes(String(o.status))) continue;
    const vol = num(o.vol_exec), cost = num(o.cost), fee = num(o.fee);
    const { error } = await admin.from("crypto_payouts").update({
      status: "closed", usdc: floorTo(vol, 8), aud: Math.max(0, cost - fee), fee_aud: fee,
      rate: vol > 0 ? Math.round((cost / vol) * 1e6) / 1e6 : null,
      detail: { kraken_status: o.status, cost, price: num(o.price) }, updated_at: new Date().toISOString(),
    }).eq("kraken_ref", txid);
    if (error) throw new Error(`Could not save the sell: ${error.message}`);
  }
}

async function refreshWithdrawals(admin: SupabaseClient, keys: KrakenKeys) {
  const { data: pend } = await admin.from("crypto_payouts").select("kraken_ref").eq("kind", "withdraw").eq("status", "pending");
  if (!pend?.length) return;
  const list = await krakenPrivate<Obj[]>(keys, "WithdrawStatus", { asset: AUD });
  const byRef = new Map((Array.isArray(list) ? list : []).map((w) => [String(w.refid), w]));
  for (const p of pend as Obj[]) {
    const w = byRef.get(p.kraken_ref);
    if (!w) continue;
    const st = String(w.status);
    const status = st === "Success" ? "success" : st === "Failure" ? "failure" : "pending";
    if (status === "pending") continue;
    await admin.from("crypto_payouts").update({
      status, fee_aud: num(w.fee), detail: { kraken_status: st, method: w.method }, updated_at: new Date().toISOString(),
    }).eq("kraken_ref", p.kraken_ref);
  }
}

async function totals(admin: SupabaseClient) {
  const { data, error } = await admin.from("crypto_payouts").select("kind, status, usdc, aud");
  if (error) throw new Error(error.message);
  let deposits = 0, sold = 0, proceeds = 0, sent = 0;
  for (const r of (data || []) as Obj[]) {
    if (r.kind === "deposit") deposits += num(r.usdc);
    else if (r.kind === "sell") { sold += num(r.usdc); if (r.status === "closed") proceeds += num(r.aud); }
    else if (r.kind === "withdraw" && r.status !== "failure") sent += num(r.aud);
  }
  return { pendingUsdc: Math.max(0, deposits - sold), pendingAud: Math.max(0, proceeds - sent) };
}

export async function runCryptoPayout(admin: SupabaseClient, trigger: "cron" | "owner"): Promise<Obj> {
  const nowIso = new Date().toISOString();
  const { data: s, error: lockErr } = await admin.from("crypto_payout_settings")
    .update({ running_until: new Date(Date.now() + 120000).toISOString() })
    .eq("id", true).or(`running_until.is.null,running_until.lt.${nowIso}`)
    .select("*").maybeSingle();
  if (lockErr) throw new Error(lockErr.message);
  if (!s) return { ok: true, busy: true };

  const live = s.mode === "live";
  const notes: string[] = [];
  const state: Obj = { trigger, mode: s.mode };
  let ok = true;

  async function run() {
    if (s.mode === "off") { notes.push("Switched off."); return; }
    const keys = krakenKeys();
    if (!keys) { ok = false; notes.push("Kraken API keys are not saved yet."); return; }

    const bal = await krakenPrivate<Obj>(keys, "Balance");
    const usdcBal = num(bal.USDC), audBal = num(bal.ZAUD ?? bal.AUD);
    state.balances = { usdc: usdcBal, aud: audBal };

    // Quiet minute: one Kraken call. A deposit, sale or withdrawal always changes a balance, so
    // when both match the last run and nothing was waiting or in flight there is nothing to do.
    // A full run still happens every 15 minutes, and on every owner "Check now".
    const prev: Obj = s.last_state || {};
    if (trigger === "cron" && new Date().getUTCMinutes() % 15 !== 0 && s.last_ok === true && prev.balances
        && num(prev.balances.usdc) === usdcBal && num(prev.balances.aud) === audBal
        && prev.mode === s.mode && !(num(prev.pendingAud) > 0) && !(num(prev.pendingUsdc) >= MIN_SELL_USDC)) {
      const { count } = await admin.from("crypto_payouts").select("id", { count: "exact", head: true })
        .or("and(kind.eq.sell,status.eq.open),and(kind.eq.withdraw,status.eq.pending)");
      if (!count) {
        Object.assign(state, { pendingUsdc: prev.pendingUsdc, pendingAud: prev.pendingAud, bank: prev.bank, quiet: true });
        if (s.last_note) notes.push(s.last_note);
        return;
      }
    }

    state.depositsSeen = await recordDeposits(admin, keys, s.count_from);
    await refreshSells(admin, keys);
    await refreshWithdrawals(admin, keys);

    // Sell the deposited USDC not sold yet.
    let t = await totals(admin);
    const sellVol = floorTo(Math.min(t.pendingUsdc, usdcBal), 8);
    if (sellVol >= MIN_SELL_USDC) {
      const order = { ordertype: "market", type: "sell", pair: PAIR, volume: sellVol.toFixed(8) };
      if (live) {
        const r = await krakenPrivate<Obj>(keys, "AddOrder", order);
        const txid = Array.isArray(r.txid) ? String(r.txid[0]) : "";
        if (!txid) throw new Error("Kraken placed no order id.");
        const { error } = await admin.from("crypto_payouts").insert({
          kind: "sell", kraken_ref: txid, status: "open", usdc: sellVol, happened_at: new Date().toISOString(), detail: { descr: r.descr?.order },
        });
        if (error) throw new Error(`Sold ${usdcText(sellVol)} (order ${txid}) but could not save it: ${error.message}`);
        notes.push(`Sold ${usdcText(sellVol)}.`);
        await refreshSells(admin, keys); // market orders fill straight away
      } else {
        await krakenPrivate<Obj>(keys, "AddOrder", { ...order, validate: "true" });
        notes.push(`Would sell ${usdcText(sellVol)} (Kraken accepted the order check).`);
      }
    } else if (t.pendingUsdc > 0) {
      notes.push(`${usdcText(t.pendingUsdc)} waiting: Kraken sells from ${MIN_SELL_USDC} USDC.`);
    }
    state.pendingUsdc = floorTo((await totals(admin)).pendingUsdc, 8);

    // Withdraw the AUD those sells made.
    t = await totals(admin);
    let audNow = audBal;
    if (live) { const b2 = await krakenPrivate<Obj>(keys, "Balance"); audNow = num(b2.ZAUD ?? b2.AUD); }
    const pendingAud = floorTo(Math.min(t.pendingAud, audNow), 2);
    state.pendingAud = pendingAud;
    const minAud = num(s.min_withdraw_aud);
    if (!s.withdraw_key) { notes.push("No bank name set."); return; }
    const due = pendingAud >= minAud;
    let info: Obj | null = null;
    try {
      info = await krakenPrivate<Obj>(keys, "WithdrawInfo", { asset: AUD, key: s.withdraw_key, amount: (due ? pendingAud : minAud).toFixed(2) });
      state.bank = { ok: true, method: info.method ?? null, fee: num(info.fee), limit: num(info.limit) };
    } catch (e) {
      state.bank = { ok: false, error: codes(e) };
      if (due) throw e;
      notes.push(`Bank check: ${codes(e)}.`);
    }
    if (!due) {
      if (pendingAud > 0) notes.push(`${audText(pendingAud)} waiting: sends from ${audText(minAud)}.`);
      return;
    }
    const fee = num(info?.fee);
    if (fee > pendingAud * num(s.max_fee_pct) / 100) {
      notes.push(`${audText(pendingAud)} waiting: Kraken's ${audText(fee)} fee is over ${num(s.max_fee_pct)}% of it.`);
      return;
    }
    if (!live) { notes.push(`Would send ${audText(pendingAud)} to ${s.withdraw_key}.`); return; }
    const w = await krakenPrivate<Obj>(keys, "Withdraw", { asset: AUD, key: s.withdraw_key, amount: pendingAud.toFixed(2) });
    const refid = String(w?.refid || "");
    if (!refid) throw new Error("Kraken gave no withdrawal id.");
    const { error } = await admin.from("crypto_payouts").insert({
      kind: "withdraw", kraken_ref: refid, status: "pending", aud: pendingAud, fee_aud: fee, happened_at: new Date().toISOString(),
      detail: { bank: s.withdraw_key, method: info?.method ?? null },
    });
    if (error) throw new Error(`Sent ${audText(pendingAud)} (${refid}) but could not save it: ${error.message}`);
    notes.push(`Sent ${audText(pendingAud)} to ${s.withdraw_key}.`);
  }

  try {
    await run();
  } catch (e) {
    ok = false;
    notes.push(e instanceof KrakenError ? `Kraken: ${e.message}` : codes(e));
    console.error("[crypto-payout]", codes(e));
  } finally {
    await admin.from("crypto_payout_settings").update({
      running_until: null, last_run_at: new Date().toISOString(), last_ok: ok,
      last_note: (notes.join(" ") || "Nothing to do.").slice(0, 500), last_state: state,
    }).eq("id", true);
  }
  return { ok, notes, state };
}
