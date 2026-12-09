use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::{Customer, CustomerOrderItem, Invoice, User};

/// UI-only draft checkout state; finalized sales are stored as invoices.
#[model]
pub struct CustomerOrder {
  pub id: i64,
  pub customer_id: Option<i64>,
  pub cashier_user_id: Option<i64>,
  #[default]
  pub is_held: bool,
  pub completed_at: Option<Timestamp>,
  pub remarks: Option<String>,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub customer: BelongsTo<Option<Customer>>,
  #[belongs_to(foreign_key = "cashier_user_id")]
  pub cashier: BelongsTo<Option<User>>,
  #[has_many]
  pub items: HasMany<CustomerOrderItem>,
  #[has_many]
  pub invoices: HasMany<Invoice>,
}

#[factory(CustomerOrder)]
pub struct CustomerOrderFactory;

impl CustomerOrderFactory {
  fn definition(_fake: &mut Faker) -> impl IntoCreate<CustomerOrder> {
    create!(CustomerOrder {
      customer: Customer::factory(),
      cashier: User::factory(),
      is_held: false,
      remarks: None::<String>,
    })
  }
}
