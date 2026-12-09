use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .alter("customer_orders", |table| {
      table.drop_foreign("customer_orders_created_by_foreign");
      table.drop_foreign("customer_orders_updated_by_foreign");
      table.drop_column(["created_by", "updated_by", "completed_at", "voided_at", "cancelled_at"]);
    })
    .await
}
