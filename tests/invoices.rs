use app::models::{
  CustomerOrder, CustomerOrderItem, CustomerOrderPayment, Invoice, InvoiceAdjustment, InvoiceItem, Product, Role, User,
};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn cannot_force_delete_invoice_regardless_of_user_role(app: Application) -> laravel::Result<()> {
  let super_admin = create!(User::factory() { role: Role::SuperAdmin }).await?;
  let (cashier, order, _) = sale_fixture().await?;
  let invoice = create_invoice(&app, &cashier, &order).await?;

  app
    .delete(format!("/api/invoices/{}?force=true", invoice.id))
    .acting_as(&super_admin)
    .json(json!({"force_delete": true}))
    .await
    .assert_not_found();

  assert!(Invoice::find(invoice.id).await?.is_some());

  Ok(())
}

#[laravel::test]
async fn voiding_invoice_records_adjustment_without_deleting_invoice(app: Application) -> laravel::Result<()> {
  let (cashier, order, _) = sale_fixture().await?;
  let invoice = create_invoice(&app, &cashier, &order).await?;
  let manager = create!(User::factory() {
    employee_id: "VOID-MANAGER",
    role: Role::Manager,
  })
  .await?;

  app
    .post(format!("/api/invoices/{}/void", invoice.id))
    .acting_as(&cashier)
    .json(json!({
      "manager_employee_id": manager.employee_id,
      "manager_pin": "password",
      "reason": "Checkout correction",
    }))
    .await
    .assert_created();

  assert!(Invoice::find(invoice.id).await?.is_some());
  assert_eq!(
    Invoice::find_or_fail(invoice.id).await?.status,
    app::models::InvoiceStatus::Voided
  );
  assert_eq!(
    InvoiceAdjustment::query()
      .filter(InvoiceAdjustment::original_invoice_id.eq(invoice.serial_number.clone()))
      .count()
      .await?,
    1
  );
  assert_eq!(
    InvoiceAdjustment::query()
      .filter(InvoiceAdjustment::original_invoice_id.eq(invoice.serial_number))
      .first_or_fail()
      .await?
      .adjustment_serial_number,
    "000002"
  );

  Ok(())
}

#[laravel::test]
async fn final_checkout_does_not_take_billable_items(app: Application) -> laravel::Result<()> {
  let (cashier, order, product) = sale_fixture().await?;
  let _item = create!(CustomerOrderItem::factory() {
    customer_order: &order,
    payable_type: "product",
    payable_id: product.id,
    quantity: 2_i64,
  })
  .await?;

  app
    .post("/api/invoices")
    .acting_as(&cashier)
    .json(json!({
      "customer_order_id": order.id,
      "items": [{
        "billable_type": "product",
        "billable_id": 999999,
        "unit_price": 0.01,
      }],
    }))
    .await
    .assert_created()
    .assert_json_path("customer_order_id", order.id)
    .assert_json_path("serial_number", "000001");

  let invoice = Invoice::query()
    .filter(Invoice::customer_order_id.eq(Some(order.id)))
    .first_or_fail()
    .await?;
  let item = InvoiceItem::query()
    .filter(InvoiceItem::invoice_id.eq(invoice.id))
    .first_or_fail()
    .await?;
  assert_eq!(item.billable_id, product.id);
  assert_eq!(item.unit_price, product.price);

  let next_order = create!(CustomerOrder::factory() { cashier: &cashier }).await?;
  let _next_item = create!(CustomerOrderItem::factory() {
    customer_order: &next_order,
    payable_type: "product",
    payable_id: product.id,
    quantity: 1_i64,
  })
  .await?;
  app
    .post("/api/invoices")
    .acting_as(&cashier)
    .json(json!({"customer_order_id": next_order.id}))
    .await
    .assert_created()
    .assert_json_path("serial_number", "000002");

  Ok(())
}

#[laravel::test]
async fn invoice_items_are_fetched_in_the_backend_and_not_from_the_post_request(
  app: Application,
) -> laravel::Result<()> {
  let (cashier, order, product) = sale_fixture().await?;
  let _item = create!(CustomerOrderItem::factory() {
    customer_order: &order,
    payable_type: "product",
    payable_id: product.id,
    quantity: 3_i64,
  })
  .await?;

  app
    .post("/api/invoices")
    .acting_as(&cashier)
    .json(json!({
      "customer_order_id": order.id,
      "billable_items": [{
        "billable_type": "product",
        "billable_id": 888888,
        "quantity": 100,
        "unit_price": 0.01,
      }],
    }))
    .await
    .assert_created();

  let invoice = Invoice::query()
    .filter(Invoice::customer_order_id.eq(Some(order.id)))
    .first_or_fail()
    .await?;
  let items = InvoiceItem::query()
    .filter(InvoiceItem::invoice_id.eq(invoice.id))
    .get()
    .await?;
  assert_eq!(items.len(), 1);
  assert_eq!(items[0].billable_id, product.id);
  assert_eq!(items[0].unit_price, product.price);

  Ok(())
}

#[laravel::test]
async fn final_checkout_request_contains_customer_order_id(app: Application) -> laravel::Result<()> {
  let (cashier, order, product) = sale_fixture().await?;
  let _item = create!(CustomerOrderItem::factory() {
    customer_order: &order,
    payable_type: "product",
    payable_id: product.id,
    quantity: 1_i64,
  })
  .await?;

  app
    .post("/api/invoices")
    .acting_as(&cashier)
    .json(json!({}))
    .await
    .assert_unprocessable();

  assert_eq!(Invoice::query().count().await?, 0);

  Ok(())
}

#[laravel::test]
async fn checkout_records_payment_using_server_calculated_invoice_amount(app: Application) -> laravel::Result<()> {
  let (cashier, order, product) = sale_fixture().await?;
  let _item = create!(CustomerOrderItem::factory() {
    customer_order: &order,
    payable_type: "product",
    payable_id: product.id,
    quantity: 1_i64,
  })
  .await?;

  app
    .post("/api/invoices")
    .acting_as(&cashier)
    .json(json!({
      "customer_order_id": order.id,
      "payment_method": "cash",
      "cash_received": product.price.to_string(),
    }))
    .await
    .assert_created();

  let payment = CustomerOrderPayment::query()
    .filter(CustomerOrderPayment::customer_order_id.eq(order.id))
    .first_or_fail()
    .await?;
  assert_eq!(payment.method, "cash");
  assert_eq!(
    payment.amount,
    (product.price.clone() * laravel::numeric::Decimal::from(100))
      .round(0)
      .to_string()
      .parse::<i64>()
      .unwrap()
  );
  assert!(CustomerOrder::find_or_fail(order.id).await?.completed_at.is_some());

  Ok(())
}

#[laravel::test]
async fn staff_invoice_history_is_limited_to_their_own_sales(app: Application) -> laravel::Result<()> {
  let (cashier, own_order, _) = sale_fixture().await?;
  let (other_cashier, other_order, _) = sale_fixture().await?;
  let own_invoice = create_invoice(&app, &cashier, &own_order).await?;
  let other_invoice = create_invoice(&app, &other_cashier, &other_order).await?;

  app
    .get("/api/invoices")
    .acting_as(&cashier)
    .await
    .assert_ok()
    .assert_json_path("total", 1)
    .assert_json_path("data.0.id", own_invoice.id);

  assert_ne!(own_invoice.id, other_invoice.id);
  Ok(())
}

async fn sale_fixture() -> laravel::Result<(User, CustomerOrder, Product)> {
  let cashier = create!(User::factory() { role: Role::Staff }).await?;
  let order = create!(CustomerOrder::factory() { cashier: &cashier }).await?;
  let product = create!(Product::factory() {}).await?;

  Ok((cashier, order, product))
}

async fn create_invoice(app: &Application, cashier: &User, order: &CustomerOrder) -> laravel::Result<Invoice> {
  let product = create!(Product::factory() {}).await?;
  let _item = create!(CustomerOrderItem::factory() {
    customer_order: order,
    payable_type: "product",
    payable_id: product.id,
    quantity: 1_i64,
  })
  .await?;

  app
    .post("/api/invoices")
    .acting_as(cashier)
    .json(json!({"customer_order_id": order.id}))
    .await
    .assert_created();

  Invoice::query()
    .filter(Invoice::customer_order_id.eq(Some(order.id)))
    .first_or_fail()
    .await
}
