use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .create("billable_commission_rules", |table| {
      table.id();

      table.morphs("billable");

      table.big_integer("staff_id").nullable();
      table.foreign("staff_id").references("staffs", "id");

      table.big_integer("previous_id").nullable();
      table.foreign("previous_id").references("billable_commission_rules", "id");
      table.big_integer("version").default(1);
      table.boolean("is_current").default(true);

      table.enumeration("commission_type", ["percentage", "fixed"]);
      table.decimal("commission_value", 10, 2);
      table.boolean("is_active").default(true);

      table.timestamps();

      table.index(["billable_type", "billable_id", "staff_id", "is_current"]);
    })
    .await
}
