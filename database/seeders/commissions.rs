use laravel::db::seeder;
use laravel::model::create;
use laravel::numeric::Decimal;

use crate::models::{BillableCommissionRule, CommissionType, Service, Staff};

#[seeder(without_events)]
pub async fn commissions() -> laravel::Result<()> {
  let services = Service::query()
    .filter(Service::is_current.eq(true) & Service::deleted_at.is_null())
    .get()
    .await?;
  let staff = Staff::query().filter(Staff::deleted_at.is_null()).get().await?;

  for service in services {
    seed_rule(service.id, None).await?;

    for member in &staff {
      seed_rule(service.id, Some(member.id)).await?;
    }
  }

  Ok(())
}

async fn seed_rule(service_id: i64, staff_id: Option<i64>) -> laravel::Result<()> {
  BillableCommissionRule::first_or_create(
    BillableCommissionRule::billable_type.eq("service")
      & BillableCommissionRule::billable_id.eq(service_id)
      & BillableCommissionRule::staff_id.eq(staff_id)
      & BillableCommissionRule::is_current.eq(true),
    create!(BillableCommissionRule {
      billable_type: "service",
      billable_id: service_id,
      staff_id,
      previous_id: None,
      version: 1,
      is_current: true,
      commission_type: CommissionType::Percentage,
      commission_value: Decimal::from(0),
      is_active: true,
    }),
  )
  .await?;

  Ok(())
}
