use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::{CustomerOrder, User};

#[model]
pub struct CustomerOrderPayment {
  pub id: i64,
  pub customer_order_id: i64,
  pub method: String,
  pub amount: i64,
  pub reference: Option<String>,
  pub paid_at: Timestamp,
  pub created_by: i64,
  pub updated_by: i64,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub customer_order: BelongsTo<CustomerOrder>,
  #[belongs_to(foreign_key = "created_by")]
  pub creator: BelongsTo<User>,
  #[belongs_to(foreign_key = "updated_by")]
  pub updater: BelongsTo<User>,
}

#[factory(CustomerOrderPayment)]
pub struct CustomerOrderPaymentFactory;

impl CustomerOrderPaymentFactory {
  fn definition(fake: &mut Faker) -> impl IntoCreate<CustomerOrderPayment> {
    create!(CustomerOrderPayment {
      customer_order: CustomerOrder::factory(),
      method: "cash",
      amount: fake.number(1..=100_000),
      reference: None::<String>,
      paid_at: laravel::now(),
      creator: User::factory(),
      updater: User::factory(),
    })
  }
}
