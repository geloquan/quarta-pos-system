use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .alter("staffs", |table| {
      table.big_integer("deleted_by").nullable();
      table.foreign("deleted_by").references("users", "id");
      table.soft_deletes();
    })
    .await
}
