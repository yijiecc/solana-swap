import {
  Address,
  appendTransactionMessageInstruction,
  appendTransactionMessageInstructions,
  createTransactionMessage,
  generateKeyPairSigner,
  getProgramDerivedAddress,
  KeyPairSigner,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from "@solana/kit";
import { Client } from "./client";
import { getCreateAccountInstruction } from "@solana-program/system";
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenInstructionAsync,
  getInitializeMintInstruction,
  getMintSize,
  getMintToInstruction,
} from "@solana-program/token";
import {
  estimateComputeUnitLimitFactory,
  getSetComputeUnitPriceInstruction,
} from "@solana-program/compute-budget";
import { TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import {
  assertIsFullySignedTransaction,
  assertIsTransactionWithinSizeLimit,
} from "@solana/transactions";

/**
 * Craete a new mint token
 * @param client RpcClient
 * @param payer The user who mint this token
 * @param decimals decimals
 * @returns Mint Token Account
 */
export async function createMint(
  client: Client,
  payer: KeyPairSigner,
  decimals: number
): Promise<KeyPairSigner> {
  const mint = await generateKeyPairSigner();
  const mintSize = getMintSize();
  const mintRent = await client.rpc
    .getMinimumBalanceForRentExemption(BigInt(mintSize))
    .send();

  const createAccountInstruction = getCreateAccountInstruction({
    payer,
    newAccount: mint,
    space: mintSize,
    lamports: mintRent,
    programAddress: TOKEN_PROGRAM_ADDRESS,
  });

  const initializeMintInstruction = getInitializeMintInstruction({
    mint: mint.address,
    decimals,
    mintAuthority: payer.address,
    freezeAuthority: payer.address,
  });

  const { value: latestBlockhash } = await client.rpc
    .getLatestBlockhash()
    .send();

  const transactionMessage = pipe(
    createTransactionMessage({ version: 0 }),
    (tx) => setTransactionMessageFeePayerSigner(payer, tx),
    (tx) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, tx),
    (tx) =>
      appendTransactionMessageInstructions(
        [createAccountInstruction, initializeMintInstruction],
        tx
      )
  );

  // compute budget estimate
  const estimateComputeLimit = estimateComputeUnitLimitFactory({
    rpc: client.rpc,
  });
  const estimateResult = await estimateComputeLimit(transactionMessage);

  const transactionMessageWithBudget = appendTransactionMessageInstruction(
    getSetComputeUnitPriceInstruction({ microLamports: estimateResult }),
    transactionMessage
  );

  const signedTransaction = await signTransactionMessageWithSigners(
    transactionMessageWithBudget
  );

  assertIsFullySignedTransaction(signedTransaction);
  assertIsTransactionWithinSizeLimit(signedTransaction);

  await client.sendAndConfirmTransaction(signedTransaction, {
    commitment: "confirmed",
  });

  return mint;
}

/**
 * Create a ATA for owner
 * @param client RpcClient
 * @param payer The payer
 * @param mint Min Address
 * @param owner Owner Address
 * @returns ATA Address
 */
export async function createATA(
  client: Client,
  payer: KeyPairSigner,
  mint: Address,
  owner: Address
): Promise<Address> {
  const [associatedTokenAddress, bump] = await findAssociatedTokenPda({
    mint,
    owner,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });

  const { value: latestBlockhash } = await client.rpc
    .getLatestBlockhash()
    .send();

  const createATAInstruction = await getCreateAssociatedTokenInstructionAsync({
    payer,
    mint,
    owner,
  });

  const transactionMessage = pipe(
    createTransactionMessage({ version: 0 }),
    (tx) => setTransactionMessageFeePayerSigner(payer, tx),
    (tx) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, tx),
    (tx) => appendTransactionMessageInstruction(createATAInstruction, tx)
  );

  const signedTransaction = await signTransactionMessageWithSigners(
    transactionMessage
  );
  await client.sendAndConfirmTransaction(signedTransaction, {
    commitment: "confirmed",
  });

  return associatedTokenAddress;
}

/**
 * Mint [amount] tokens to [receiver]
 * @param client RpcClient
 * @param mint  Mint Token
 * @param receiver  Receiver's ATA address
 * @param amount  Amount of Tokens (we use decimals of 2)
 * @param authority Mint Authority
 */
export async function mintTokenTo(
  client: Client,
  mint: Address,
  receiver: Address,
  amount: number,
  authority: KeyPairSigner
) {
  const mintToInstruction = getMintToInstruction({
    mint,
    token: receiver,
    mintAuthority: authority.address,
    amount: amount * 100, // we have decimals of 2 so 1.00 Token = 100 unit
  });

  const { value: latestBlockhash } = await client.rpc
    .getLatestBlockhash()
    .send();

  const transactionMessage = pipe(
    createTransactionMessage({ version: 0 }),
    (tx) => setTransactionMessageFeePayerSigner(authority, tx),
    (tx) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, tx),
    (tx) => appendTransactionMessageInstruction(mintToInstruction, tx)
  );

  const signedTransaction = await signTransactionMessageWithSigners(
    transactionMessage
  );

  await client.sendAndConfirmTransaction(signedTransaction, {
    commitment: "confirmed",
  });
}

export async function findATAAddress(
  mint: Address,
  owner: Address
): Promise<Address> {
  const [associatedTokenAddress] = await findAssociatedTokenPda({
    mint,
    owner,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });

  return associatedTokenAddress;
}
