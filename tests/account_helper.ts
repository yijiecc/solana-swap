import {
  airdropFactory,
  generateKeyPairSigner,
  KeyPairSigner,
  lamports,
} from "@solana/kit";
import { Client } from "./client";

/**
 * Create a wallet and airdrop `balanceInLamports`
 * @param balanceInLamports
 *
 * returns the KeyPairSigner
 */
export async function createWalletWithAirDrop(
  client: Client,
  balanceInLamports: bigint = 10_000_000_000n
): Promise<KeyPairSigner> {
  const wallet = await generateKeyPairSigner();
  const airdrop = airdropFactory({
    rpc: client.rpc,
    rpcSubscriptions: client.rpcSubscriptions,
  });

  await airdrop({
    recipientAddress: wallet.address,
    lamports: lamports(balanceInLamports),
    commitment: "confirmed",
  });

  return wallet;
}
