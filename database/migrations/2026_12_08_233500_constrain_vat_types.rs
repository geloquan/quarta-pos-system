use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .alter("products", |table| {
      table
        .enumeration("vat_type", ["vatable", "exempt", "zero_rated"])
        .change();
    })
    .await?;

  tx.schema()
    .alter("customer_order_items", |table| {
      table
        .enumeration("vat_type", ["vatable", "exempt", "zero_rated"])
        .change();
    })
    .await
}
