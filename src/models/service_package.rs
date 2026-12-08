use laravel::model::{BelongsTo, BelongsToMany, Faker, IntoCreate, create, factory, model};
use laravel::numeric::Decimal;
use laravel::time::Timestamp;

use crate::models::{Service, User};

#[model]
pub struct ServicePackage {
  pub id: i64,
  pub previous_id: Option<i64>,
  #[default]
  pub is_current: bool,
  pub name: String,
  pub description: String,
  pub price: Decimal,
  pub created_by: i64,
  pub updated_by: i64,
  pub deleted_by: Option<i64>,
  pub deleted_at: Option<Timestamp>,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to(foreign_key = "created_by")]
  pub creator: BelongsTo<User>,
  #[belongs_to(foreign_key = "updated_by")]
  pub updater: BelongsTo<User>,
  #[belongs_to(foreign_key = "deleted_by")]
  pub deleter: BelongsTo<Option<User>>,
  #[belongs_to_many(
    table = "service_package_items",
    foreign_join_key = "service_package_id",
    related_join_key = "service_id"
  )]
  pub services: BelongsToMany<Service>,
}

#[factory(ServicePackage)]
pub struct ServicePackageFactory;

impl ServicePackageFactory {
  fn definition(fake: &mut Faker) -> impl IntoCreate<ServicePackage> {
    create!(ServicePackage {
      name: fake.words(2),
      description: fake.words(8),
      price: fake.decimal(1..=10_000, 2),
      previous_id: None,
      is_current: true,
      deleted_by: None::<i64>,
      deleted_at: None::<Timestamp>,
      creator: User::factory(),
      updater: User::factory(),
    })
  }
}
