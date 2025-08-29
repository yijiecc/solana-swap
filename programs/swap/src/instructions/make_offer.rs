use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked},
};

use crate::{OfferData, ANCHOR_DISCRIMINATOR};

#[derive(Accounts)]
#[instruction(id: u64)]
pub struct MakeOffer<'info> {
    #[account(mut)]
    pub offerer: Signer<'info>,

    #[account(mint::token_program = token_program)]
    pub token_mint_dog: InterfaceAccount<'info, Mint>,

    #[account(mint::token_program = token_program)]
    pub token_mint_cat: InterfaceAccount<'info, Mint>,

    // Offerer must have this dog token account
    // So that the tokens can be taken from
    #[account(
        mut,
        associated_token::mint = token_mint_dog,
        associated_token::authority = offerer,
        associated_token::token_program = token_program,
    )]
    pub token_account_dog: InterfaceAccount<'info, TokenAccount>,

    // At this point, the offerer may not have cat token account
    // So we created this account if needed
    #[account(
        init_if_needed,
        payer = offerer,
        associated_token::mint = token_mint_cat,
        associated_token::authority = offerer,
        associated_token::token_program = token_program,
    )]
    pub token_account_cat: InterfaceAccount<'info, TokenAccount>,

    // This account contains order specific parameters
    // It is owned by this swap program, with rent paid by offerer
    #[account(
        init,
        payer = offerer,
        space = (ANCHOR_DISCRIMINATOR as usize) + OfferData::INIT_SPACE,
        seeds = [b"offer", offerer.key().as_ref(), id.to_le_bytes().as_ref()],
        bump,
    )]
    pub offer_pda: Account<'info, OfferData>,

    // Vault is a temporary account, it stores dog token given by offerer
    // This vault is owned by token program, which is Token Program or Token Extension Program
    // The authority of this vault is offerer_pda, which means tokens can only be extracted by offer_pda
    #[account(
        init,
        payer = offerer,
        associated_token::mint = token_mint_dog,
        associated_token::authority = offer_pda,
        associated_token::token_program = token_program,
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,

    /// For accounts creation usage
    pub system_program: Program<'info, System>,

    /// For Cross Programe Invocation (CPI)
    pub token_program: Interface<'info, TokenInterface>,

    /// For Cross Programe Invocation (CPI)
    pub associated_token_program: Program<'info, AssociatedToken>,
}

pub fn send_dog_token_to_vault(
    context: &Context<MakeOffer>,
    token_dog_provided: u64,
) -> Result<()> {
    let cpi_accounts = TransferChecked {
        mint: context.accounts.token_mint_dog.to_account_info(),
        from: context.accounts.token_account_dog.to_account_info(),
        to: context.accounts.vault.to_account_info(),
        authority: context.accounts.offerer.to_account_info(),
    };

    let token_program = context.accounts.token_program.to_account_info();
    let cpi_context = CpiContext::new(token_program, cpi_accounts);
    token_interface::transfer_checked(
        cpi_context,
        token_dog_provided,
        context.accounts.token_mint_dog.decimals,
    )?;

    Ok(())
}

pub fn publish_offer(
    context: Context<MakeOffer>,
    id: u64,
    token_dog_provided: u64,
    token_cat_wanted: u64,
) -> Result<()> {
    context.accounts.offer_pda.set_inner(OfferData {
        id,
        offerer: context.accounts.offerer.key(),
        token_mint_dog: context.accounts.token_mint_dog.key(),
        token_mint_cat: context.accounts.token_mint_cat.key(),
        token_dog_provided_amount: token_dog_provided,
        token_cat_wanted_amount: token_cat_wanted,
        bump: context.bumps.offer_pda,
    });
    Ok(())
}
