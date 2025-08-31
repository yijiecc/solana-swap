# A Solana swap program using Anchor, @solana/kit.

This is a project based on [Solana Bootcamp 2024](https://github.com/solana-developers/developer-bootcamp-2024/tree/main/project-7-swap). Many dependencies of the original project have been deprecated. To better understand the process of swap, I rewrote it using newer dependencies.

The on-chain program is written using Rust and Anchor. Unit tests are written using TypeScript and [@solana/kit](https://www.solanakit.com/docs). The client connector is generated using [codama-idl](https://github.com/codama-idl/codama).

This project does not use [gill](https://gill.site/)/[kite](https://solanakite.org/docs), which hide too many basic operations and are not adequate for learning core concepts.

## Build & Run

### Install npm dependencies

```bash
npm install
```

### Generate codama client file

Make a directory at /target/generated, and run:

``` bash
npm run regenerate-client
```

### Test

No need to run `solana-test-validator`, since a validator will run automatically when testing.

```bash
anchor test
```

## Swap process explained

### Prerequisites

In this project, we implemented a smart contract that takes care of the swap process, and test it using the following scenario:

Alice has 100 Dog Tokens, and she wants to exchange them with someone for 20 Cat Tokens. So she uses the smart contract we designed to achieve her goal.
Bob has 20 Cat Tokens. He noticed the contract and considers it fair. So he uses the smart contract to trade with Alice.

Before the exchange happens, we have to set up Alice and Bob's wallets, tokens etc. See [before function](tests/swap.test.ts#L33-L80) in unit test.
Much code is needed to properly build two types of Mint, two wallets, and mint tokens to Alice and Bob. Several helpers inside the [test folder](tests) are crafted for setup.

### Step 1 - Alice puts 100 Dog Tokens into a vault managed by swap program

Suppose we have deployed the on-chain program, which is [code](programs/swap/src/lib.rs) written in Rust. In step 1, Alice will invoke the [MakeOffer](programs/swap/src/lib.rs#L18-L26) instruction.

During this instruction, the swap program will create a PDA account (we name it as `offer_pda`) and a `vault` account, and set the `vault` account's authority to `offer_pda`. After this has been done, Alice's 100 Dog Tokens are transferred into `vault` using [transfer_checked](https://docs.rs/anchor-spl/latest/anchor_spl/token/fn.transfer_checked.html).

![Step 1](assets/swap-step-1.png)

### Step 2 - Bob sends 20 Cat Tokens to Alice, and takes 100 Dog Tokens from vault

After Alice invoked the [MakeOffer](programs/swap/src/lib.rs#L18-L26) instruction, Bob will invoke the [TakeOffer](programs/swap/src/lib.rs#L28-L32) instruction.

During the [TakeOffer](programs/swap/src/lib.rs#L28-L32) instruction, the swap program will do 3 jobs.

First, the swap program will transfer Bob's Cat Tokens to Alice, using [transfer_checked](https://docs.rs/anchor-spl/latest/anchor_spl/token/fn.transfer_checked.html) CPI.

![Step 2-1](assets/swap-step-2-1.png)

Second, the swap program will send 100 Dog Tokens to Bob from the `vault` it managed. Since the vault's authority is `offer_data` PDA, not the swap program itself, the signing process is a little bit different. The swap program has to sign this instruction on behalf of the `offer_data` PDA.

![Step 2-2](assets/swap-step-2-2.png)

Third, close the `vault` account and `offer_data` account. These accounts are not used anymore, closing them will return the rent back to Alice.

The important thing is, these 3 jobs are done atomically, which means the 3 jobs are either all successful or all failed. The on-chain Solana virtual machine makes this promise.

## Risk Analysis - Are smart contracts always safe?

In this simple program, the smart contract is executed atomically, which will prevent the taker from breaking his/her promise. But this process may not always be safe.

Suppose there is a swap program in the real world, can we trust it? That depends on the source code, the upgrade authority, and the validators.

### Is the on-chain program verified?

If we cannot verify the on-chain program, it is a black box. The on-chain program may not work as it announced. The vault is managed by the on-chain program after all. This on-chain program can take tokens out of it. In this situation, open source programs are more trustworthy.

### Is the on-chain program upgradable?

Even if an on-chain program is open-sourced, there is a field called [`upgrade authority`](https://solana.com/docs/programs/deploying#redeployment) for the program account. The specified authority has permission to replace the on-chain program with a different one. What if the upgraded program is crafted intentionally for hacking? To prevent this from happening, we can check if this program has no upgrade authority, so that nobody can upgrade it.

### Are validators trustworthy?

Lastly, are validators trustworthy? Validators in Solana are far fewer than in Ethereum. As of August 2025, there are over [1K](https://solana.com/validators) validators in Solana, but there are over [1M](https://beaconcha.in/validators#active) active validators in Ethereum. Ethereum is more decentralized than Solana in this regard.
