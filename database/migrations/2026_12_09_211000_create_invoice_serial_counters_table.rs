use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .create("invoice_serial_counters", |table| {
      table.id();
      table.big_integer("last_number");
      table.timestamps();
    })
    .await?;

  tx
    .query("INSERT INTO invoice_serial_counters (id, last_number, created_at, updated_at) SELECT 1, COALESCE(MAX(CAST(serial_number AS BIGINT)), 0), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM invoices")
    .statement()
    .await?;

  Ok(())
}
