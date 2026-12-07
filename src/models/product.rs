use laravel::model::{BelongsTo, BelongsToMany, Faker, IntoCreate, create, factory, model};
use laravel::numeric::Decimal;
use laravel::time::Timestamp;

use crate::models::{ProductCategory, User};

#[model]
pub struct Product {
  pub id: i64,
  pub name: String,
  pub price: Decimal,
  pub description: Option<String>,
  pub vat_type: String,
  pub sc_pwd_eligible: bool,
  pub created_by: Option<i64>,
  pub updated_by: Option<i64>,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to(foreign_key = "created_by")]
  pub creator: BelongsTo<Option<User>>,
  #[belongs_to(foreign_key = "updated_by")]
  pub updater: BelongsTo<Option<User>>,
  #[belongs_to_many(
    table = "product_category_products",
    foreign_join_key = "product_id",
    related_join_key = "product_category_id"
  )]
  pub categories: BelongsToMany<ProductCategory>,
}

#[factory(Product)]
pub struct ProductFactory;

impl ProductFactory {
  fn definition(fake: &mut Faker) -> impl IntoCreate<Product> {
    create!(Product {
      name: fake.words(2),
      price: fake.decimal(1..=10_000, 2),
      description: Some(fake.paragraph()),
      vat_type: "vatable",
      sc_pwd_eligible: true,
      creator: User::factory(),
      updater: User::factory(),
    })
  }
}
