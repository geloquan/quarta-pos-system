use app::models::{Product, Role, User};
use laravel::model::{create, update as model_update};
use laravel::testing::prelude::*;

#[laravel::test]
async fn creates_another_product_record_when_updating_price(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "PRODUCT-ADMIN-001",
    role: Role::Admin,
  })
  .await?;

  app
    .post("/api/billables")
    .acting_as(&admin)
    .json(json!({
      "type": "product",
      "name": "Shampoo",
      "price": 12.50,
      "description": "Daily shampoo",
      "vat_type": "vatable",
      "sc_pwd_eligible": true,
    }))
    .await
    .assert_created();

  let original = Product::query()
    .filter(Product::name.eq("Shampoo"))
    .first_or_fail()
    .await?;

  app
    .patch(format!("/api/billables/{}", original.id))
    .acting_as(&admin)
    .json(json!({
      "type": "product",
      "name": "Shampoo",
      "price": 15.00,
      "description": "Daily shampoo",
      "vat_type": "vatable",
      "sc_pwd_eligible": true,
    }))
    .await
    .assert_created()
    .assert_json_path("previous_id", original.id);

  let original = Product::find_or_fail(original.id).await?;
  let current = Product::query()
    .filter(Product::is_current.eq(true))
    .first_or_fail()
    .await?;
  assert!(!original.is_current);
  assert_eq!(current.previous_id, Some(original.id));
  assert_eq!(current.price.to_string(), "15.00");

  Ok(())
}

#[laravel::test]
async fn crud_product_operation(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "PRODUCT-ADMIN-002",
    role: Role::Admin,
  })
  .await?;

  app
    .post("/api/billables")
    .acting_as(&admin)
    .json(json!({
      "type": "product",
      "name": "Conditioner",
      "price": 18.00,
      "description": null,
      "vat_type": "vatable",
      "sc_pwd_eligible": false,
    }))
    .await
    .assert_created();

  let product = Product::query()
    .filter(Product::name.eq("Conditioner"))
    .first_or_fail()
    .await?;
  assert_eq!(product.description, None);

  app
    .delete(format!("/api/billables/{}", product.id))
    .acting_as(&admin)
    .json(json!({"type": "product"}))
    .await
    .assert_ok();
  assert!(Product::find_or_fail(product.id).await?.deleted_at.is_some());

  Ok(())
}

#[laravel::test]
async fn product_vat_type_must_be_a_supported_enum_value(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "PRODUCT-ADMIN-003",
    role: Role::Admin,
  })
  .await?;

  app
    .post("/api/billables")
    .acting_as(&admin)
    .json(json!({
      "type": "product",
      "name": "Invalid VAT product",
      "price": 12.50,
      "description": "Invalid VAT type",
      "vat_type": "not-a-vat-type",
      "sc_pwd_eligible": false,
    }))
    .await
    .assert_unprocessable();

  assert_eq!(Product::query().count().await?, 0);

  let product = create!(Product::factory() {}).await?;
  let invalid_update = model_update!(Product::query().filter(Product::id.eq(product.id)) {
    vat_type: "not-a-vat-type",
  })
  .await;
  assert!(invalid_update.is_err());

  Ok(())
}
