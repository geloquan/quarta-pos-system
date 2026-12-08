use laravel::db::seeder;
use laravel::model::create;
use laravel::numeric::Decimal;

use crate::models::{Product, User};

#[seeder(without_events)]
pub async fn products() -> laravel::Result<()> {
  super::salon_services().await?;

  let user = User::query()
    .filter(User::employee_id.eq("TEST-001"))
    .first_or_fail()
    .await?;

  let products = [
    (
      "Nourishing Shampoo",
      450,
      "Gentle daily shampoo for dry or damaged hair.",
    ),
    (
      "Color Protect Conditioner",
      480,
      "Moisturizing conditioner formulated for color-treated hair.",
    ),
    (
      "Keratin Repair Hair Mask",
      650,
      "Deep-conditioning treatment for smooth, manageable hair.",
    ),
    (
      "Argan Hair Serum",
      520,
      "Lightweight finishing serum that adds shine and tames frizz.",
    ),
    (
      "Heat Protectant Spray",
      390,
      "Protective styling spray for blow-drying and heat styling.",
    ),
    (
      "Curl Defining Cream",
      420,
      "Leave-in styling cream for defined, hydrated curls.",
    ),
    (
      "Cuticle Care Oil",
      220,
      "Nourishing oil for dry cuticles and natural nails.",
    ),
    (
      "Repairing Hand Cream",
      250,
      "Fast-absorbing hand cream for salon-soft hands.",
    ),
  ];

  for (name, price, description) in products {
    Product::first_or_create(
      Product::name.eq(name) & Product::is_current.eq(true),
      create!(Product {
        name,
        price: Decimal::from(price),
        description: Some(description.to_owned()),
        vat_type: "vatable",
        sc_pwd_eligible: false,
        previous_id: None,
        is_current: true,
        creator: &user,
        updater: &user,
        ..
      }),
    )
    .await?;
  }

  Ok(())
}
