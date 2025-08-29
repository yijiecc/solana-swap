import {
  Address,
  getAddressEncoder,
  getProgramDerivedAddress,
  getU64Encoder,
} from "@solana/kit";
import {
  findAssociatedTokenPda,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";

// This is a tedious process, so we extracted it to a helper function
export async function findValutAddress(
  mint: Address,
  programId: Address,
  offerer: Address,
  id: number | bigint
): Promise<Address> {
  // Firstly, we have to get offer_pda address
  const addressEncoder = getAddressEncoder();
  const u64Encoder = getU64Encoder();

  const [pdaAddress] = await getProgramDerivedAddress({
    programAddress: programId,
    seeds: ["offer", addressEncoder.encode(offerer), u64Encoder.encode(id)],
  });
  console.log(`offer_pda address = ${pdaAddress}`);

  // Secondly, get ATA account for this offer_pda
  const [associatedTokenAddress] = await findAssociatedTokenPda({
    mint,
    owner: pdaAddress,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });

  return associatedTokenAddress;
}
