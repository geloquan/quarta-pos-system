use app::models::{Role, Service, ServicePackage, Staff, User};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn creates_another_service_record_when_updating_price(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "BILLABLE-ADMIN-001",
    role: Role::Admin,
  })
  .await?;

  app
    .post("/api/billables")
    .acting_as(&admin)
    .json(json!({
      "type": "service",
      "name": "Haircut",
      "description": "Standard haircut",
      "price": 25.00,
    }))
    .await
    .assert_created();

  let original = Service::query()
    .filter(Service::name.eq("Haircut"))
    .first_or_fail()
    .await?;

  app
    .patch(format!("/api/billables/{}", original.id))
    .acting_as(&admin)
    .json(json!({
      "type": "service",
      "name": "Haircut",
      "description": "Standard haircut",
      "price": 30.00,
    }))
    .await
    .assert_created()
    .assert_json_path("previous_id", original.id);

  let original = Service::find_or_fail(original.id).await?;
  let current = Service::query()
    .filter(Service::is_current.eq(true))
    .first_or_fail()
    .await?;
  assert!(!original.is_current);
  assert_eq!(current.previous_id, Some(original.id));
  assert_eq!(current.price.to_string(), "30.00");

  Ok(())
}

#[laravel::test]
async fn crud_service_operation(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "BILLABLE-ADMIN-002",
    role: Role::Admin,
  })
  .await?;

  app
    .post("/api/billables")
    .acting_as(&admin)
    .json(json!({
      "type": "service",
      "name": "Consultation",
      "description": "Initial consultation",
      "price": 40.00,
    }))
    .await
    .assert_created();

  let service = Service::query()
    .filter(Service::name.eq("Consultation"))
    .first_or_fail()
    .await?;

  app
    .get("/api/billables?type=service")
    .acting_as(&admin)
    .await
    .assert_ok()
    .assert_json_path("total", 1);

  app
    .delete(format!("/api/billables/{}", service.id))
    .acting_as(&admin)
    .json(json!({"type": "service"}))
    .await
    .assert_ok();

  assert!(Service::find_or_fail(service.id).await?.deleted_at.is_some());
  app
    .get("/api/billables?type=service")
    .acting_as(&admin)
    .await
    .assert_json_path("total", 0);

  Ok(())
}

#[laravel::test]
async fn soft_deletes_service_record_when_deleting(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "BILLABLE-ADMIN-003",
    role: Role::Admin,
  })
  .await?;
  let service = create!(Service::factory() {}).await?;

  app
    .delete(format!("/api/billables/{}", service.id))
    .acting_as(&admin)
    .json(json!({"type": "service"}))
    .await
    .assert_ok();

  let deleted = Service::find_or_fail(service.id).await?;
  assert!(deleted.deleted_at.is_some());
  assert!(!deleted.is_current);
  assert_eq!(deleted.deleted_by, Some(admin.id));

  Ok(())
}

#[laravel::test]
async fn soft_deletes_staff_record_when_deleting(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "BILLABLE-ADMIN-004",
    role: Role::Admin,
  })
  .await?;
  let staff = Staff::factory().create().await?;

  app
    .delete(format!("/api/staffs/{}", staff.id))
    .acting_as(&admin)
    .json(json!({}))
    .await
    .assert_ok();

  assert!(Staff::find_or_fail(staff.id).await?.deleted_at.is_some());

  Ok(())
}

#[laravel::test]
async fn role_based_access_control_for_service_management(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "BILLABLE-ADMIN-005",
    role: Role::Admin,
  })
  .await?;
  let manager = create!(User::factory() {
    employee_id: "BILLABLE-MANAGER-001",
    role: Role::Manager,
  })
  .await?;
  let super_admin = create!(User::factory() {
    employee_id: "BILLABLE-SUPERADMIN-001",
    role: Role::SuperAdmin,
  })
  .await?;
  let service = create!(Service::factory() {}).await?;

  app
    .post("/api/billables")
    .acting_as(&manager)
    .json(json!({
      "type": "service",
      "name": "Unauthorized",
      "description": "Should not be created",
      "price": 10.00,
    }))
    .await
    .assert_forbidden();
  app
    .patch(format!("/api/billables/{}", service.id))
    .acting_as(&manager)
    .json(json!({
      "type": "service",
      "name": "Unauthorized",
      "description": "Should not be updated",
      "price": 10.00,
    }))
    .await
    .assert_forbidden();
  app
    .delete(format!("/api/billables/{}", service.id))
    .acting_as(&manager)
    .json(json!({"type": "service"}))
    .await
    .assert_forbidden();

  app
    .delete(format!("/api/billables/{}", service.id))
    .acting_as(&admin)
    .json(json!({"type": "service", "force_delete": true}))
    .await
    .assert_forbidden();
  app
    .delete(format!("/api/billables/{}", service.id))
    .acting_as(&super_admin)
    .json(json!({"type": "service", "force_delete": true}))
    .await
    .assert_ok();

  assert!(Service::find(service.id).await?.is_none());
  Ok(())
}

#[laravel::test]
async fn service_packages_follow_billable_version_and_soft_delete_rules(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "BILLABLE-ADMIN-006",
    role: Role::Admin,
  })
  .await?;
  let services = Service::factory().count(3).create().await?;
  let service_ids = services.iter().map(|service| service.id).collect::<Vec<_>>();

  app
    .post("/api/billables")
    .acting_as(&admin)
    .json(json!({
      "type": "service_package",
      "name": "Spa Bundle",
      "description": "Massage and facial",
      "price": 100.00,
      "service_ids": service_ids,
    }))
    .await
    .assert_created();

  let original = ServicePackage::query()
    .filter(ServicePackage::name.eq("Spa Bundle"))
    .first_or_fail()
    .await?;
  app
    .patch(format!("/api/billables/{}", original.id))
    .acting_as(&admin)
    .json(json!({
      "type": "service_package",
      "name": "Spa Bundle",
      "description": "Massage and facial",
      "price": 120.00,
      "service_ids": service_ids,
    }))
    .await
    .assert_created()
    .assert_json_path("previous_id", original.id);

  let current = ServicePackage::query()
    .filter(ServicePackage::is_current.eq(true))
    .first_or_fail()
    .await?;
  assert_eq!(current.previous_id, Some(original.id));
  assert!(!ServicePackage::find_or_fail(original.id).await?.is_current);
  assert_eq!(current.services().get().await?.len(), 3);
  app
    .get("/api/billables?type=service_package")
    .acting_as(&admin)
    .await
    .assert_ok()
    .assert_json_count_at("data.0.services", 3);

  app
    .delete(format!("/api/billables/{}", current.id))
    .acting_as(&admin)
    .json(json!({"type": "service_package"}))
    .await
    .assert_ok();

  let deleted = ServicePackage::find_or_fail(current.id).await?;
  assert!(deleted.deleted_at.is_some());
  assert!(!deleted.is_current);

  Ok(())
}

#[laravel::test]
async fn service_packages_require_at_least_three_services(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "BILLABLE-ADMIN-007",
    role: Role::Admin,
  })
  .await?;
  let services = Service::factory().count(2).create().await?;
  let service_ids = services.iter().map(|service| service.id).collect::<Vec<_>>();

  app
    .post("/api/billables")
    .acting_as(&admin)
    .json(json!({
      "type": "service_package",
      "name": "Too Small Bundle",
      "description": "Only two services",
      "price": 100.00,
      "service_ids": service_ids,
    }))
    .await
    .assert_unprocessable();

  assert_eq!(ServicePackage::query().count().await?, 0);

  Ok(())
}
