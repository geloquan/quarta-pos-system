use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .create("users", |table| {
      table.id();
      table.string("name");
      table.string("employee_id").unique();
      table.string("password");
      
      table.big_integer("created_by").nullable();
      table.big_integer("updated_by").nullable();
      table.big_integer("deleted_by").nullable();
      table.foreign("created_by").references("users", "id");
      table.foreign("updated_by").references("users", "id");
      table.foreign("deleted_by").references("users", "id");

      table.remember_token();
      table.soft_deletes();
      table.timestamps();
    })
    .await?;

  tx.schema()
    .create("sessions", |table| {
      table.string("id").primary();
      table.big_integer("user_id").nullable().index();
      table.string("ip_address").length(45).nullable();
      table.text("user_agent").nullable();
      table.long_text("payload");
      table.timestamp("last_activity").index();
    })
    .await
}
