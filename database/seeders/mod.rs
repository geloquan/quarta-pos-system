mod salon_services;
mod staffs;

pub use salon_services::salon_services;
pub use staffs::staffs;

use laravel::db::seeder;

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
  salon_services().await?;
  staffs().await?;

  Ok(())
}
