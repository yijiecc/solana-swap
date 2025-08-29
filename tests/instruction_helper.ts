import {
  appendTransactionMessageInstruction,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  Instruction,
  KeyPairSigner,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from "@solana/kit";
import { Client } from "./client";
import { pipe } from "codama";

export async function sendInstructionAndConfirm(
  client: Client,
  payer: KeyPairSigner,
  instruction: Instruction
) {
  let { value: latestBlockHash } = await client.rpc.getLatestBlockhash().send();
  const transactionMessage = pipe(
    createTransactionMessage({ version: 0 }),
    (tx) => setTransactionMessageFeePayerSigner(payer, tx),
    (tx) => setTransactionMessageLifetimeUsingBlockhash(latestBlockHash, tx),
    (tx) => appendTransactionMessageInstruction(instruction, tx)
  );

  const signedMessage = await signTransactionMessageWithSigners(
    transactionMessage
  );

  /* used for debugging
  const base64Transaction = getBase64EncodedWireTransaction(signedMessage);
  const result = await client.rpc
    .simulateTransaction(base64Transaction, {
      encoding: "base64",
    })
    .send();
  console.error(result.value.err);
  console.error(result.value.logs);
  */

  await client.sendAndConfirmTransaction(signedMessage, {
    commitment: "finalized",
  });
}
