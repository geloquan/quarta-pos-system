use laravel::db::seeder;
use laravel::model::create;
use laravel::numeric::Decimal;

use crate::models::{Role, Service, User};

#[seeder(without_events)]
pub async fn salon_services() -> laravel::Result<()> {
  let user = User::first_or_create(
    User::employee_id.eq("TEST-001"),
    create!(User::factory() {
      name: "Test User",
      employee_id: "TEST-001",
      password: "password",
      role: Role::SuperAdmin
    }),
  )
  .await?;

  let services = [
    ("Nails", "Cleaning Mani/Pedi - Manicure", 120, None),
    ("Nails", "Cleaning Mani/Pedi - Pedicure", 150, None),
    ("Nails", "Classic Mani/Pedi - Manicure", 150, None),
    ("Nails", "Classic Mani/Pedi - Pedicure", 200, None),
    ("Nails", "Gel Mani/Pedi - Manicure", 350, None),
    ("Nails", "Gel Mani/Pedi - Pedicure", 400, None),
    ("Nails", "Extensions - Option 1", 800, None),
    ("Nails", "Extensions - Option 2", 1000, None),
    ("Nails", "Extensions - Option 3", 1200, None),
    ("Nails", "Overlay with Gel Mani/Pedi - Option 1", 800, None),
    ("Nails", "Overlay with Gel Mani/Pedi - Option 2", 1000, None),
    ("Nails", "Gel Removal (Our Work)", 100, None),
    ("Nails", "Extension Removal (Our Work)", 200, None),
    ("Nails", "Gel Removal (Other's Work)", 200, None),
    ("Nails", "Extension Removal (Other's Work)", 250, None),
    ("Waxing", "Eyebrow", 150, None),
    ("Waxing", "Upper Lip", 150, None),
    ("Waxing", "Underarm", 250, None),
    ("Waxing", "Underarm with Whitening", 400, None),
    ("Waxing", "Half Arm", 300, None),
    ("Waxing", "Full Arm", 500, None),
    ("Waxing", "Brazilian", 1000, None),
    ("Waxing", "Half Leg", 500, None),
    ("Waxing", "Full Leg", 800, None),
    ("Foot-care Services", "Foot Scrub", 320, None),
    ("Foot-care Services", "Foot Spa", 350, None),
    ("Foot-care Services", "Deluxe Foot Spa", 400, None),
    ("Massage", "Foot Massage", 200, None),
    ("Massage", "Back Massage", 250, None),
    ("Massage", "Whole Body Massage", 500, None),
    (
      "Hair Straightening and Hair Services",
      "Hair Iron-Flat - Tier 1",
      300,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Hair Iron-Flat - Tier 2",
      350,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Hair Iron-Flat - Tier 3",
      600,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Hair Iron-Flat - Tier 4",
      900,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Hairwash & Blow-Dry - Tier 1",
      300,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Hairwash & Blow-Dry - Tier 2",
      350,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Hairwash & Blow-Dry - Tier 3",
      550,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Hairwash & Blow-Dry - Tier 4",
      950,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Milk Rebonding - Tier 1",
      750,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Milk Rebonding - Tier 2",
      1200,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Milk Rebonding - Tier 3",
      1700,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Milk Rebonding - Tier 4",
      2100,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Kera-Bond with Botox - Tier 1",
      1200,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Kera-Bond with Botox - Tier 2",
      1700,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Kera-Bond with Botox - Tier 3",
      2000,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Kera-Bond with Botox - Tier 4",
      2400,
      None,
    ),
    ("Hair Straightening and Hair Services", "Hair Spa - Tier 1", 380, None),
    ("Hair Straightening and Hair Services", "Hair Spa - Tier 2", 550, None),
    ("Hair Straightening and Hair Services", "Hair Spa - Tier 3", 900, None),
    ("Hair Straightening and Hair Services", "Hair Spa - Tier 4", 1200, None),
    (
      "Hair Straightening and Hair Services",
      "Balayage - Tier 1",
      200,
      Some("foil"),
    ),
    (
      "Hair Straightening and Hair Services",
      "Balayage - Tier 2",
      300,
      Some("foil"),
    ),
    (
      "Hair Straightening and Hair Services",
      "Balayage - Tier 3",
      400,
      Some("foil"),
    ),
    (
      "Hair Straightening and Hair Services",
      "Balayage - Tier 4",
      500,
      Some("foil"),
    ),
    (
      "Hair Straightening and Hair Services",
      "Highlights - Tier 1",
      200,
      Some("foil"),
    ),
    (
      "Hair Straightening and Hair Services",
      "Highlights - Tier 2",
      300,
      Some("foil"),
    ),
    (
      "Hair Straightening and Hair Services",
      "Highlights - Tier 3",
      400,
      Some("foil"),
    ),
    (
      "Hair Straightening and Hair Services",
      "Highlights - Tier 4",
      500,
      Some("foil"),
    ),
    ("Hair Straightening and Hair Services", "Hair Color - Tier 1", 500, None),
    ("Hair Straightening and Hair Services", "Hair Color - Tier 2", 700, None),
    (
      "Hair Straightening and Hair Services",
      "Hair Color - Tier 3",
      1000,
      None,
    ),
    (
      "Hair Straightening and Hair Services",
      "Hair Color - Tier 4",
      1500,
      None,
    ),
  ];

  for (category, name, price, unit) in services {
    let description = match unit {
      Some(unit) => format!("{category} - Per {unit}"),
      None => category.to_owned(),
    };

    Service::first_or_create(
      Service::name.eq(name) & Service::is_current.eq(true),
      create!(Service {
        name,
        description,
        price: Decimal::from(price),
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
