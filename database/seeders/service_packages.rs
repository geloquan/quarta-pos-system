use laravel::db::seeder;
use laravel::model::create;
use laravel::numeric::Decimal;

use crate::models::{Service, ServicePackage, User};

#[seeder(without_events)]
pub async fn service_packages() -> laravel::Result<()> {
  super::salon_services().await?;

  let user = User::query()
    .filter(User::employee_id.eq("TEST-001"))
    .first_or_fail()
    .await?;

  seed_package(
    &user,
    "Signature Mani-Pedi",
    "Classic manicure and pedicure for a complete nail refresh.",
    600,
    &[
      "Classic Mani/Pedi - Manicure",
      "Classic Mani/Pedi - Pedicure",
      "Foot Scrub",
    ],
  )
  .await?;
  seed_package(
    &user,
    "Total Foot Retreat",
    "A relaxing foot spa, foot scrub, and soothing foot massage.",
    780,
    &["Foot Spa", "Foot Scrub", "Foot Massage"],
  )
  .await?;
  seed_package(
    &user,
    "Hair Spa & Blowout",
    "A tier 1 hair color, hair wash and blow-dry, and restorative hair spa.",
    1050,
    &[
      "Hairwash & Blow-Dry - Tier 1",
      "Hair Spa - Tier 1",
      "Hair Color - Tier 1",
    ],
  )
  .await?;
  seed_package(
    &user,
    "Soft Glam Refresh",
    "Classic manicure, a tier 1 blowout, and eyebrow waxing.",
    550,
    &[
      "Classic Mani/Pedi - Manicure",
      "Hairwash & Blow-Dry - Tier 1",
      "Eyebrow",
    ],
  )
  .await?;

  Ok(())
}

async fn seed_package(
  user: &User,
  name: &str,
  description: &str,
  price: i32,
  service_names: &[&str],
) -> laravel::Result<()> {
  let mut service_ids = Vec::with_capacity(service_names.len());

  for service_name in service_names {
    let service = Service::query()
      .filter(Service::name.eq(*service_name) & Service::is_current.eq(true) & Service::deleted_at.is_null())
      .first_or_fail()
      .await?;
    service_ids.push(service.id);
  }

  let package = ServicePackage::first_or_create(
    ServicePackage::name.eq(name) & ServicePackage::is_current.eq(true) & ServicePackage::deleted_at.is_null(),
    create!(ServicePackage {
      name,
      description,
      price: Decimal::from(price),
      previous_id: None,
      is_current: true,
      deleted_by: None::<i64>,
      deleted_at: None,
      creator: user,
      updater: user,
    }),
  )
  .await?;

  package.services().sync(service_ids).await?;

  Ok(())
}
