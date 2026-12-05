use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .create("products", |table| {
      table.id();
      table.string("name");
      table.decimal("price", 10, 2);
      table.text("description").nullable();
      table.foreign("created_by").references("users", "id");
      table.foreign("updated_by").references("users", "id");
      table.timestamps();
    })
    .await?;
  tx.schema()
    .create("product_categories", |table| {
      table.id();
      table.string("name");
      table.text("description").nullable();
      table.foreign("created_by").references("users", "id");
      table.foreign("updated_by").references("users", "id");
      table.timestamps();
    })
    .await?;
  tx.schema()
    .create("product_category_products", |table| {
      table.foreign("product_id").references("products", "id");
      table
        .foreign("product_category_id")
        .references("product_categories", "id");
      table.primary(["product_id", "product_category_id"]);
    })
    .await
}
