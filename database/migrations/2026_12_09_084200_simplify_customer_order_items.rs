use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .alter("customer_order_items", |table| {
      table.drop_foreign("customer_order_items_discount_beneficiary_id_foreign");
      table.drop_foreign("customer_order_items_service_provider_foreign");
      table.drop_foreign("customer_order_items_created_by_foreign");
      table.drop_foreign("customer_order_items_updated_by_foreign");
      table.drop_column([
        "unit_price",
        "vat_type",
        "discount_beneficiary_id",
        "service_provider",
        "created_by",
        "updated_by",
      ]);
    })
    .await
}
