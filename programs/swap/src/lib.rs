pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("E6WJM6pqn5NzT24nquW288vrh9E8mbTuphd9GtRudmrM");

#[program]
pub mod swap {
    use super::*;

    pub fn make_offer(
        context: Context<MakeOffer>,
        id: u64,
        dog_token_provided: u64,
        cat_token_wanted: u64,
    ) -> Result<()> {
        instructions::make_offer::send_dog_token_to_vault(&context, dog_token_provided)?;
        instructions::make_offer::publish_offer(context, id, dog_token_provided, cat_token_wanted)
    }

    pub fn take_offer(context: Context<TakeOffer>, id: u64) -> Result<()> {
        instructions::take_offer::send_cat_token_to_offerer(&context)?;
        instructions::take_offer::take_dog_token_from_vault(&context, id)?;
        instructions::take_offer::close_vault(&context, id)
    }
}
