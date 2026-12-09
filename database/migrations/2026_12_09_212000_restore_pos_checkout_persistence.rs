use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .alter("customer_orders", |table| {
      table.timestamp("completed_at").nullable();
    })
    .await?;

  tx.schema()
    .alter("customer_order_items", |table| {
      table.big_integer("service_provider").nullable();
    })
    .await?;

  tx.schema()
    .create("customer_order_payments", |table| {
      table.id();
      table.big_integer("customer_order_id");
      table.foreign("customer_order_id").references("customer_orders", "id");
      table.string("method");
      table.big_integer("amount");
      table.string("reference").nullable();
      table.timestamp("paid_at");
      table.big_integer("created_by");
      table.big_integer("updated_by");
      table.foreign("created_by").references("users", "id");
      table.foreign("updated_by").references("users", "id");
      table.timestamps();
    })
    .await
}
