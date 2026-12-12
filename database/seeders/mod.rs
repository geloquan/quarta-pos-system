mod commissions;
mod products;
mod salon_services;
mod service_packages;
mod staffs;

pub use commissions::commissions;
pub use products::products;
pub use salon_services::salon_services;
pub use service_packages::service_packages;
pub use staffs::staffs;

use laravel::db::seeder;

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
  staffs().await?;
  salon_services().await?;
  products().await?;
  service_packages().await?;
  commissions().await?;

  Ok(())
}
