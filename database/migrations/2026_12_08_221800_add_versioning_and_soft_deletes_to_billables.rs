use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .alter("services", |table| {
      table.big_integer("deleted_by").nullable();
      table.foreign("deleted_by").references("users", "id");
      table.soft_deletes();
    })
    .await?;

  tx.schema()
    .alter("service_packages", |table| {
      table.big_integer("previous_id").nullable();
      table.boolean("is_current").default(true);
      table.big_integer("deleted_by").nullable();
      table.foreign("previous_id").references("service_packages", "id");
      table.foreign("deleted_by").references("users", "id");
      table.soft_deletes();
      table.timestamps();
    })
    .await?;

  tx.schema()
    .alter("products", |table| {
      table.big_integer("previous_id").nullable();
      table.boolean("is_current").default(true);
      table.big_integer("deleted_by").nullable();
      table.foreign("previous_id").references("products", "id");
      table.foreign("deleted_by").references("users", "id");
      table.soft_deletes();
    })
    .await
}
