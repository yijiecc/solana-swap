import { getClient } from "./client";
import {
  Address,
  address,
  fetchEncodedAccount,
  KeyPairSigner,
  lamports,
} from "@solana/kit";
import { before } from "mocha";
import { createWalletWithAirDrop } from "./account_helper";
import {
  createMint,
  createATA,
  mintTokenTo,
  findATAAddress,
} from "./mint_helper";
import { decodeToken, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { assert, Assertion } from "chai";
import * as program from "../target/generated/index";
import { sendInstructionAndConfirm } from "./instruction_helper";
import { findValutAddress } from "./pda_helper";

describe("swap", () => {
  const client = getClient();
  let user: KeyPairSigner;
  let alice: KeyPairSigner;
  let bob: KeyPairSigner;
  let dogMint: KeyPairSigner;
  let catMint: KeyPairSigner;
  let aliceDogToken: Address;
  let bobCatToken: Address;

  before(async () => {
    // Prepare wallet account for test users
    user = await createWalletWithAirDrop(client);
    alice = await createWalletWithAirDrop(client);
    bob = await createWalletWithAirDrop(client);
    console.log(`Created wallet for token minter ${user.address}`);
    console.log(`Created wallet for Alice👧 ${alice.address}`);
    console.log(`Created wallet for Bob👳🏻 ${bob.address}`);

    // Create mint token
    dogMint = await createMint(client, user, 2);
    catMint = await createMint(client, user, 2);
    console.log(`Created mint token for Dog🐶 ${dogMint.address}`);
    console.log(`Created mint token for Cat🐱 ${catMint.address}`);

    // Create ATA
    // we intentionally do not create cat ATA for alice
    // and dog ATA for bob, leave it for on-chain program
    aliceDogToken = await createATA(
      client,
      user,
      dogMint.address,
      alice.address
    );
    console.log(
      `Created Alice's Dog Token Account (ATA) 👧~🐶 ${aliceDogToken}`
    );
    console.log(
      `Alice's Cat Token Account (ATA) is not created yet ${await findATAAddress(
        catMint.address,
        alice.address
      )}`
    );
    bobCatToken = await createATA(client, user, catMint.address, bob.address);
    console.log(`Created Bob's Cat Token Account (ATA) 👳🏻~🐱 ${bobCatToken}`);
    console.log(
      `Bob's Dog Token Account (ATA) is not created yet ${await findATAAddress(
        dogMint.address,
        bob.address
      )}`
    );

    // Mint tokens for alice and bob
    await mintTokenTo(client, dogMint.address, aliceDogToken, 100, user);
    console.log("Mint 100 dog tokens 🐶 to Alice 👧");
    await mintTokenTo(client, catMint.address, bobCatToken, 20, user);
    console.log("Mint 20 cat tokens 🐱 to Bob 👳🏻");
  });

  //
  // This is a normal process test
  // 1. Valiate the preparation before swap
  // 2. Alice put 100 Dog Token to a vault
  // 3. Validate Alice have no Dog Token left, and vault has 100 Dog Token
  // 4. Bob take 100 Dog Token and give alice 20 Cat Token
  // 5. Validate balance after swap
  //
  it("Should swap tokens between alice and bob", async () => {
    //
    // 1. Valiate the preparation before swap
    //
    let decodedAccount = decodeToken(
      await fetchEncodedAccount(client.rpc, aliceDogToken)
    );
    assert(decodedAccount.exists);
    assert.equal(decodedAccount.address, aliceDogToken);
    assert.equal(decodedAccount.programAddress, TOKEN_PROGRAM_ADDRESS);
    assert.equal(decodedAccount.data.amount, lamports(10000n)); // decimal is 2
    assert.equal(decodedAccount.data.mint, dogMint.address);

    decodedAccount = decodeToken(
      await fetchEncodedAccount(
        client.rpc,
        await findATAAddress(catMint.address, alice.address)
      )
    );
    assert(!decodedAccount.exists);

    decodedAccount = decodeToken(
      await fetchEncodedAccount(client.rpc, bobCatToken)
    );
    assert(decodedAccount.exists);
    assert.equal(decodedAccount.address, bobCatToken);
    assert.equal(decodedAccount.programAddress, TOKEN_PROGRAM_ADDRESS);
    assert.equal(decodedAccount.data.amount, lamports(2000n)); // decimal is 2
    assert.equal(decodedAccount.data.mint, catMint.address);

    //
    // 2. Alice put 100 Dog Token to a vault
    // Alice invoke this instruction and pay the transaction fee
    //
    const makeOfferInstruction = await program.getMakeOfferInstructionAsync({
      offerer: alice,
      tokenMintDog: dogMint.address,
      tokenMintCat: catMint.address,
      id: 1234,
      dogTokenProvided: 10000,
      catTokenWanted: 2000,
    });
    await sendInstructionAndConfirm(client, alice, makeOfferInstruction);

    //
    // 3. Validate Alice have no Dog Token left, and vault has 100 Dog Token
    //
    decodedAccount = decodeToken(
      await fetchEncodedAccount(client.rpc, aliceDogToken)
    );
    assert(decodedAccount.exists);
    assert.equal(decodedAccount.data.amount, lamports(0n)); // decimal is 2
    console.log("Alice has put 100 Dog Tokens to vault");
    const vaultAddress = await findValutAddress(
      dogMint.address,
      program.SWAP_PROGRAM_ADDRESS,
      alice.address,
      1234
    );
    console.log(`Vault address is ${vaultAddress}`);
    decodedAccount = decodeToken(
      await fetchEncodedAccount(client.rpc, vaultAddress)
    );
    assert(decodedAccount.exists);
    assert.equal(decodedAccount.data.amount, lamports(10000n));
    assert.equal(decodedAccount.data.mint, dogMint.address);
    console.log("Vault did have 100 Dog Token within it");
    console.log(
      `Owner(Mint authority) of vault is ${decodedAccount.data.owner}`
    );

    //
    // 4. Bob take 100 Dog Token and give alice 20 Cat Token
    //
    const takeOfferInstruction = await program.getTakeOfferInstructionAsync({
      taker: bob,
      offerer: alice.address,
      tokenMintDog: dogMint.address,
      tokenMintCat: catMint.address,
      id: 1234,
    });
    await sendInstructionAndConfirm(client, bob, takeOfferInstruction);

    //
    // 5. Validate balance after swap
    //
    decodedAccount = decodeToken(
      await fetchEncodedAccount(client.rpc, vaultAddress)
    );
    assert(!decodedAccount.exists);
    console.log("Vault account is closed");

    decodedAccount = decodeToken(
      await fetchEncodedAccount(client.rpc, aliceDogToken)
    );
    assert(decodedAccount.exists);
    assert.equal(decodedAccount.data.amount, lamports(0n));
    console.log("Alice has no Dog Token left");

    const aliceCatToken = await findATAAddress(catMint.address, alice.address);
    decodedAccount = decodeToken(
      await fetchEncodedAccount(client.rpc, aliceCatToken)
    );
    assert(decodedAccount.exists);
    assert.equal(decodedAccount.data.amount, lamports(2000n));
    console.log("Alice 👧 received 20 Cat Token 🐱");

    decodedAccount = decodeToken(
      await fetchEncodedAccount(client.rpc, bobCatToken)
    );
    assert(decodedAccount.exists);
    assert.equal(decodedAccount.data.amount, lamports(0n));
    console.log("Bob has no Cat Token left");

    const bobDogToken = await findATAAddress(dogMint.address, bob.address);
    decodedAccount = decodeToken(
      await fetchEncodedAccount(client.rpc, bobDogToken)
    );
    assert(decodedAccount.exists);
    assert.equal(decodedAccount.data.amount, lamports(10000n));
    console.log("Bob 👳🏻 got 100 Dog Token 🐶");
  });
});
