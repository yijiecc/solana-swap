use anchor_lang::prelude::*;
use anchor_lang::{account, prelude::Pubkey, InitSpace};

#[account]
#[derive(InitSpace)]
pub struct OfferData {
    /// Random ID
    pub id: u64,

    /// The offer's public key
    pub offerer: Pubkey,

    /// Mint Account of Dog Token
    pub token_mint_dog: Pubkey,

    /// Mint Account of Cat Token
    pub token_mint_cat: Pubkey,

    /// How man dog token does the offer provide ?
    pub token_dog_provided_amount: u64,

    /// How many cat token does the offer want ?
    pub token_cat_wanted_amount: u64,

    /// helper to find PDA
    pub bump: u8,
}
