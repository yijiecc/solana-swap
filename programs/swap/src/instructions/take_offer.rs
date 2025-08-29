use crate::OfferData;
use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token_interface::{self, CloseAccount, Mint, TokenAccount, TokenInterface, TransferChecked},
};

#[derive(Accounts)]
#[instruction(id: u64)]
pub struct TakeOffer<'info> {
    #[account(mut)]
    pub taker: Signer<'info>,

    #[account(mut)]
    pub offerer: SystemAccount<'info>,

    #[account(mint::token_program = token_program)]
    pub token_mint_dog: InterfaceAccount<'info, Mint>,

    #[account(mint::token_program = token_program)]
    pub token_mint_cat: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        close = offerer,
        has_one = offerer,
        has_one = token_mint_dog,
        has_one = token_mint_cat,
        seeds = [b"offer", offerer.key().as_ref(), id.to_le_bytes().as_ref()],
        bump = offer_pda.bump,
    )]
    offer_pda: Account<'info, OfferData>,

    // vault is token account, we cannot close it using macros
    // It is closed by hand in [close_vault]
    #[account(
        mut,
        associated_token::mint = token_mint_dog,
        associated_token::authority = offer_pda,
        associated_token::token_program = token_program,
    )]
    vault: InterfaceAccount<'info, TokenAccount>,

    // Taker must have cat token account
    #[account(
        mut,
        associated_token::mint = token_mint_cat,
        associated_token::authority = taker,
        associated_token::token_program = token_program,
    )]
    pub token_account_cat: InterfaceAccount<'info, TokenAccount>,

    // Taker may not have dog token account
    // We create this account if needed
    #[account(
        init_if_needed,
        payer = taker,
        associated_token::mint = token_mint_dog,
        associated_token::authority = taker,
        associated_token::token_program = token_program,
    )]
    pub token_account_dog_taker: InterfaceAccount<'info, TokenAccount>,

    // We need this account, so that we can store cat token in
    #[account(
        mut,
        associated_token::mint = token_mint_cat,
        associated_token::authority = offerer,
        associated_token::token_program = token_program,
    )]
    pub token_account_cat_offerer: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Interface<'info, TokenInterface>,

    pub system_program: Program<'info, System>,

    pub associated_token_program: Program<'info, AssociatedToken>,
}

pub fn send_cat_token_to_offerer(context: &Context<TakeOffer>) -> Result<()> {
    let cpi_accounts = TransferChecked {
        from: context.accounts.token_account_cat.to_account_info(),
        mint: context.accounts.token_mint_cat.to_account_info(),
        to: context.accounts.token_account_cat_offerer.to_account_info(),
        authority: context.accounts.taker.to_account_info(),
    };

    let token_program = context.accounts.token_program.to_account_info();
    let cpi_context = CpiContext::new(token_program, cpi_accounts);
    token_interface::transfer_checked(
        cpi_context,
        context.accounts.offer_pda.token_cat_wanted_amount,
        context.accounts.token_mint_cat.decimals,
    )?;

    Ok(())
}

// We can take dog token from vault because offer_pda owns the vault
// And offer_pda is owned by swap program
pub fn take_dog_token_from_vault(context: &Context<TakeOffer>, id: u64) -> Result<()> {
    let cpi_accounts = TransferChecked {
        from: context.accounts.vault.to_account_info(),
        mint: context.accounts.token_mint_dog.to_account_info(),
        to: context.accounts.token_account_dog_taker.to_account_info(),
        authority: context.accounts.offer_pda.to_account_info(),
    };

    let token_program = context.accounts.token_program.to_account_info();

    // We need to sign the transaction on behalf of the offer_pda account
    let seeds = &[
        b"offer",
        context.accounts.offerer.key.as_ref(),
        &id.to_le_bytes()[..],
        &[context.accounts.offer_pda.bump],
    ];
    let signer_seeds = &[&seeds[..]];

    let cpi_context = CpiContext::new_with_signer(token_program, cpi_accounts, signer_seeds);
    token_interface::transfer_checked(
        cpi_context,
        context.accounts.vault.amount,
        context.accounts.token_mint_dog.decimals,
    )?;
    Ok(())
}

// Finally, the vault is useless, we can close it
// We cannot close it using macros like offer_pda(close = some account)
// because vault is a special Token Account
pub fn close_vault(context: &Context<TakeOffer>, id: u64) -> Result<()> {
    let token_program = context.accounts.token_program.to_account_info();

    // We need offer_pda signature
    let seeds = &[
        b"offer",
        context.accounts.offerer.key.as_ref(),
        &id.to_le_bytes()[..],
        &[context.accounts.offer_pda.bump],
    ];
    let signer_seeds = &[&seeds[..]];

    let accounts = CloseAccount {
        account: context.accounts.vault.to_account_info(),
        destination: context.accounts.offerer.to_account_info(),
        authority: context.accounts.offer_pda.to_account_info(),
    };

    let cpi_context = CpiContext::new_with_signer(token_program, accounts, signer_seeds);

    token_interface::close_account(cpi_context)?;

    Ok(())
}
