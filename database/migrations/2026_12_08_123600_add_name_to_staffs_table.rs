use laravel::db::{self, AnyTransaction};

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  if !tx.schema().has_column("staffs", "name").await? {
    tx.schema()
      .alter("staffs", |table| {
        table.string("name").nullable();
      })
      .await?;

    db::query!(
      tx,
      "UPDATE staffs SET name = (SELECT name FROM users WHERE users.id = staffs.user_id)"
    )
    .update()
    .await?;

    tx.schema()
      .alter("staffs", |table| {
        table.string("name").change();
      })
      .await?;
  }

  tx.schema()
    .alter("staffs", |table| {
      table.big_integer("user_id").nullable().change();
    })
    .await
}
