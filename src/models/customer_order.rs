use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::{Customer, CustomerOrderItem};

/// UI-only draft checkout state; finalized sales are stored as invoices.
#[model]
pub struct CustomerOrder {
  pub id: i64,
  pub customer_id: Option<i64>,
  pub remarks: Option<String>,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub customer: BelongsTo<Option<Customer>>,
  #[has_many]
  pub items: HasMany<CustomerOrderItem>,
}

#[factory(CustomerOrder)]
pub struct CustomerOrderFactory;

impl CustomerOrderFactory {
  fn definition(_fake: &mut Faker) -> impl IntoCreate<CustomerOrder> {
    create!(CustomerOrder {
      customer: Customer::factory(),
      remarks: None::<String>,
    })
  }
}
