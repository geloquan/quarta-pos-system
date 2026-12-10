use app::models::{Customer, CustomerOrder, CustomerOrderItem, Product, Role, User};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn staff_can_manage_its_only_own_customer_orders(app: Application) -> laravel::Result<()> {
  let staff = create!(User::factory() { role: Role::Staff }).await?;
  let other_staff = create!(User::factory() { role: Role::Staff }).await?;
  let order = create!(CustomerOrder::factory() { cashier: &staff }).await?;
  let other_order = create!(CustomerOrder::factory() { cashier: &other_staff }).await?;

  app
    .get("/api/orders")
    .acting_as(&staff)
    .await
    .assert_ok()
    .assert_json_path("total", 1)
    .assert_json_path("data.0.id", order.id);

  app
    .get(format!("/api/orders/{}", other_order.id))
    .acting_as(&staff)
    .await
    .assert_not_found();

  Ok(())
}

#[laravel::test]
async fn staff_can_hold_and_unhold_orders(app: Application) -> laravel::Result<()> {
  let staff = create!(User::factory() { role: Role::Staff }).await?;
  let order = create!(CustomerOrder::factory() { cashier: &staff }).await?;

  app
    .post(format!("/api/orders/{}/hold", order.id))
    .acting_as(&staff)
    .json(json!({}))
    .await
    .assert_ok()
    .assert_json_path("is_held", true);
  assert!(CustomerOrder::find_or_fail(order.id).await?.is_held);

  app
    .post(format!("/api/orders/{}/unhold", order.id))
    .acting_as(&staff)
    .json(json!({}))
    .await
    .assert_ok()
    .assert_json_path("is_held", false);
  assert!(!CustomerOrder::find_or_fail(order.id).await?.is_held);

  Ok(())
}

#[laravel::test]
async fn staff_can_clear_order_items(app: Application) -> laravel::Result<()> {
  let staff = create!(User::factory() { role: Role::Staff }).await?;
  let order = create!(CustomerOrder::factory() { cashier: &staff }).await?;
  let _first_item = create!(CustomerOrderItem::factory() {
    customer_order: &order,
    payable_id: 1_i64,
  })
  .await?;
  let _second_item = create!(CustomerOrderItem::factory() {
    customer_order: &order,
    payable_id: 2_i64,
  })
  .await?;

  app
    .delete(format!("/api/orders/{}/items", order.id))
    .acting_as(&staff)
    .json(json!({}))
    .await
    .assert_ok()
    .assert_json_path("cleared", true);

  assert_eq!(
    CustomerOrderItem::query()
      .filter(CustomerOrderItem::customer_order_id.eq(order.id))
      .count()
      .await?,
    0
  );

  Ok(())
}

#[laravel::test]
async fn staff_can_store_and_remove_items_on_their_server_order(app: Application) -> laravel::Result<()> {
  let staff = create!(User::factory() { role: Role::Staff }).await?;
  let order = create!(CustomerOrder::factory() { cashier: &staff }).await?;
  let product = create!(Product::factory() {}).await?;

  app
    .post(format!("/api/orders/{}/items", order.id))
    .acting_as(&staff)
    .json(json!({
      "payable_type": "product",
      "payable_id": product.id,
      "quantity": 2,
    }))
    .await
    .assert_created()
    .assert_json_path("payable_id", product.id);
  let item_id = CustomerOrderItem::query()
    .filter(CustomerOrderItem::customer_order_id.eq(order.id))
    .first_or_fail()
    .await?
    .id;

  app
    .get(format!("/api/orders/{}", order.id))
    .acting_as(&staff)
    .await
    .assert_ok()
    .assert_json_path("items.0.id", item_id)
    .assert_json_path("items.0.quantity", 2);

  app
    .delete(format!("/api/orders/{}/items/{}", order.id, item_id))
    .acting_as(&staff)
    .await
    .assert_ok()
    .assert_json_path("removed", true);

  assert_eq!(
    CustomerOrderItem::query()
      .filter(CustomerOrderItem::customer_order_id.eq(order.id))
      .count()
      .await?,
    0
  );
  Ok(())
}

#[laravel::test]
async fn staff_can_create_a_customer_and_attach_it_to_their_order(app: Application) -> laravel::Result<()> {
  let staff = create!(User::factory() { role: Role::Staff }).await?;
  let order = create!(CustomerOrder::factory() { cashier: &staff }).await?;

  app
    .post("/api/customers")
    .acting_as(&staff)
    .json(json!({"nickname": "Walk-in Customer"}))
    .await
    .assert_created()
    .assert_json_path("nickname", "Walk-in Customer");
  let customer_id = Customer::query()
    .filter(Customer::nickname.eq("Walk-in Customer"))
    .first_or_fail()
    .await?
    .id;

  app
    .patch(format!("/api/orders/{}", order.id))
    .acting_as(&staff)
    .json(json!({"customer_id": customer_id}))
    .await
    .assert_ok()
    .assert_json_path("customer.id", customer_id);

  assert_eq!(Customer::find_or_fail(customer_id).await?.nickname, "Walk-in Customer");
  assert_eq!(
    CustomerOrder::find_or_fail(order.id).await?.customer_id,
    Some(customer_id)
  );
  Ok(())
}

#[laravel::test]
async fn admins_cannot_create_customers_but_can_rename_existing_ones(app: Application) -> laravel::Result<()> {
  for (role, name) in [
    (Role::Admin, "Renamed by admin"),
    (Role::SuperAdmin, "Renamed by super-admin"),
  ] {
    let user = create!(User::factory() { role }).await?;
    let customer = create!(Customer::factory() {}).await?;

    app
      .post("/api/customers")
      .acting_as(&user)
      .json(json!({"nickname": "Customer created by admin"}))
      .await
      .assert_forbidden();

    app
      .patch(format!("/api/customers/{}", customer.id))
      .acting_as(&user)
      .json(json!({"nickname": name}))
      .await
      .assert_ok()
      .assert_json_path("nickname", name);

    let renamed_customer = Customer::find_or_fail(customer.id).await?;
    assert_eq!(renamed_customer.nickname, name);
    assert_eq!(renamed_customer.updated_by, user.id);
    assert_eq!(
      Customer::query()
        .filter(Customer::nickname.eq("Customer created by admin"))
        .count()
        .await?,
      0
    );
  }

  let staff = create!(User::factory() { role: Role::Staff }).await?;
  let customer = create!(Customer::factory() {}).await?;
  app
    .patch(format!("/api/customers/{}", customer.id))
    .acting_as(&staff)
    .json(json!({"nickname": "Unauthorized rename"}))
    .await
    .assert_forbidden();
  assert_ne!(
    Customer::find_or_fail(customer.id).await?.nickname,
    "Unauthorized rename"
  );

  Ok(())
}
