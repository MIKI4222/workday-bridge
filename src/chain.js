import { createClient, isSuccessful } from "genlayer-js";
import { studioDevnet } from "genlayer-js/chains";
import { TransactionHashVariant } from "genlayer-js/types";
import { ADDRESS, CONTRACT, EXPLORER, TX_HASH } from "./domain.js";

export const NETWORK = studioDevnet.id;
export const RPC = studioDevnet.rpcUrls.default.http[0];
export const reader = createClient({ chain: studioDevnet });

function read(functionName, args) {
  return reader.readContract({
    address: CONTRACT,
    functionName,
    args,
    transactionHashVariant: TransactionHashVariant.LATEST_FINAL,
  });
}

export async function plan(start, regions, days) {
  return JSON.parse(await read("next_common_day", [start, regions, BigInt(days)]));
}

export async function revision(year) {
  return BigInt(await read("calendar_revision", [BigInt(year)]));
}

export const refresh = (year, current) => ({
  address: CONTRACT, functionName: "refresh_year",
  args: [BigInt(year), current], leaderOnly: false,
});
export async function connectWallet(provider) {
  if (!provider?.request)
    throw new Error(
      "Open this site in Chrome with MetaMask, OKX, or another EIP-1193 wallet.",
    );
  const [account] = await provider.request({ method: "eth_requestAccounts" });
  if (!ADDRESS.test(account || ""))
    throw new Error("Select an account in your wallet.");
  await switchNetwork(provider);
  return account;
}

export async function switchNetwork(provider) {
  const current = () => provider.request({ method: "eth_chainId" });
  if (Number(await current()) === NETWORK) return;
  const chainId = "0x" + NETWORK.toString(16);
  const switchChain = () =>
    provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId }],
    });
  try {
    await switchChain();
  } catch (error) {
    if (Number(error?.code ?? error?.data?.originalError?.code) !== 4902)
      throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId,
          chainName: "GenLayer Studio Dev",
          nativeCurrency: { name: "Test GEN", symbol: "GEN", decimals: 18 },
          rpcUrls: [RPC],
          blockExplorerUrls: [EXPLORER],
        },
      ],
    });
    if (Number(await current()) !== NETWORK) await switchChain();
  }
  if (Number(await current()) !== NETWORK)
    throw new Error("Switch your wallet to GenLayer Studio Dev.");
}

export function makeWriter(account, provider, onHash) {
  return createClient({
    chain: studioDevnet,
    account,
    provider: {
      async request(request) {
        if (request.method === "eth_sendTransaction") {
          const [active] = await provider.request({ method: "eth_accounts" });
          if (active?.toLowerCase() !== account.toLowerCase())
            throw new Error("Wallet account changed.");
          if (
            Number(await provider.request({ method: "eth_chainId" })) !==
            NETWORK
          )
            throw new Error("Wallet network changed.");
        }
        const result = await provider.request(request);
        if (
          request.method === "eth_sendTransaction" &&
          TX_HASH.test(result || "")
        )
          onHash(result);
        return result;
      },
    },
  });
}

export async function estimate(writer, call) {
  return (await reader.getCurrentFeePolicy()).enabled
    ? writer.estimateTransactionFeesForWrite(call)
    : null;
}

export function send(writer, call, fees) {
  return writer.writeContract({
    ...call,
    fees: fees
      ? {
          distribution: fees.distribution,
          messageAllocations: fees.messageAllocations,
          feeValue: fees.feeValue,
        }
      : undefined,
  });
}

export async function getReceipt(hash) {
  if (!TX_HASH.test(hash)) throw new Error("Enter a valid transaction hash.");
  const tx = await reader.getTransaction({ hash });
  const status = String(tx.statusName || "PENDING").toUpperCase();
  const finalized =
    status === "FINALIZED" || tx.lifecycle?.state === "finalized";
  return {
    status,
    finalized,
    canceled: status === "CANCELED" || tx.lifecycle?.state === "canceled",
    outcome: tx.txExecutionResultName || "",
    success: finalized && isSuccessful(tx),
    recipient: tx.to_address || tx.recipient || "",
  };
}

export function describeError(error) {
  if (
    Number(error?.code) === 4001 ||
    /declined|user rejected/i.test(error?.message || "")
  )
    return "Wallet request declined.";
  return String(error?.shortMessage || error?.message || error).slice(0, 250);
}

export const quoteText = (fee) =>
  fee
    ? (Number(fee.feeValue) / 1e18).toLocaleString("en", {
        maximumFractionDigits: 9,
      }) + " test GEN"
    : "Protocol fee disabled";
