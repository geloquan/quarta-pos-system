use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .create("services", |table| {
      table.id();
      table.big_integer("previous_id").nullable();
      table.boolean("is_current").default(true);
      table.string("name");
      table.string("description");
      table.decimal("price", 10, 2);
      table.big_integer("created_by");
      table.big_integer("updated_by");
      table.foreign("previous_id").references("services", "id");
      table.foreign("created_by").references("users", "id");
      table.foreign("updated_by").references("users", "id");
      table.timestamps();
    })
    .await?;
  tx.schema()
    .create("service_packages", |table| {
      table.id();
      table.string("name");
      table.string("description");
      table.decimal("price", 10, 2);
      table.big_integer("created_by");
      table.big_integer("updated_by");
      table.foreign("created_by").references("users", "id");
      table.foreign("updated_by").references("users", "id");
    })
    .await?;

  tx.schema()
    .create("service_package_items", |table| {
      table.big_integer("service_id").nullable();
      table.big_integer("service_package_id").nullable();

      table.foreign("service_id").references("services", "id");
      table.foreign("service_package_id").references("service_packages", "id");
      table.primary(["service_id", "service_package_id"]);
    })
    .await?;

  Ok(())
}
