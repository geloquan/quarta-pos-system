use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .alter("customer_orders", |table| {
      table.big_integer("cashier_user_id").nullable();
      table.foreign("cashier_user_id").references("users", "id");
      table.index("cashier_user_id");
      table.boolean("is_held").default(false);
    })
    .await?;

  tx.schema()
    .alter("invoices", |table| {
      table.big_integer("customer_order_id").nullable();
      table.foreign("customer_order_id").references("customer_orders", "id");
      table.unique("customer_order_id");
    })
    .await
}
