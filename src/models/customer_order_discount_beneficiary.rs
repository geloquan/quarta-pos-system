use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::{CustomerOrder, User};

#[model]
pub struct CustomerOrderDiscountBeneficiary {
  pub id: i64,
  pub customer_order_id: i64,
  pub r#type: String,
  pub full_name: String,
  pub id_number: String,
  pub tin: Option<String>,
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

#[factory(CustomerOrderDiscountBeneficiary)]
pub struct CustomerOrderDiscountBeneficiaryFactory;

impl CustomerOrderDiscountBeneficiaryFactory {
  fn definition(fake: &mut Faker) -> impl IntoCreate<CustomerOrderDiscountBeneficiary> {
    create!(CustomerOrderDiscountBeneficiary {
      r#type: "senior_citizen",
      full_name: fake.name(),
      id_number: fake.unique().alphanumeric(10),
      tin: None::<String>,
      customer_order: CustomerOrder::factory(),
      creator: User::factory(),
      updater: User::factory(),
    })
  }
}
