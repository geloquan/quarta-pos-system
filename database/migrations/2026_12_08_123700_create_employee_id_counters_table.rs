use laravel::db::{self, AnyTransaction};

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .create("employee_id_counters", |table| {
      table.big_integer("id").primary();
      table.big_integer("next_value");
    })
    .await?;

  let next_value = db::query!(tx, "SELECT employee_id FROM users")
    .select_as::<String>()
    .await?
    .iter()
    .filter_map(|employee_id| employee_id.parse::<i64>().ok())
    .max()
    .unwrap_or(-1);

  db::query!(
    tx,
    "INSERT INTO employee_id_counters (id, next_value) VALUES (1, {next_value})"
  )
  .insert()
  .await?;

  Ok(())
}
