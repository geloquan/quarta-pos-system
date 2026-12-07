use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::{CustomerOrder, User};

#[model]
pub struct Customer {
  pub id: i64,
  pub nickname: String,
  pub created_by: i64,
  pub updated_by: i64,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to(foreign_key = "created_by")]
  pub creator: BelongsTo<User>,
  #[belongs_to(foreign_key = "updated_by")]
  pub updater: BelongsTo<User>,
  #[has_many]
  pub orders: HasMany<CustomerOrder>,
}

#[factory(Customer)]
pub struct CustomerFactory;

impl CustomerFactory {
  fn definition(fake: &mut Faker) -> impl IntoCreate<Customer> {
    create!(Customer {
      nickname: fake.name(),
      creator: User::factory(),
      updater: User::factory(),
    })
  }
}
