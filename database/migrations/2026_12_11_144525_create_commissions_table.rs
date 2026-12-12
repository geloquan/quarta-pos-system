use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .create("commission_payouts", |table| {
      table.id();

      table.string("payout_reference").nullable().unique();

      table.big_integer("staff_id").nullable();
      table.foreign("staff_id").references("staffs", "id");

      table.timestamp("period_start").nullable();
      table.timestamp("period_end").nullable();

      table.decimal("total_commission_amount", 10, 2).nullable();
      table.enumeration("disbursement_method", ["cash", "gcash", "bank_transfer"]).nullable();

      table.big_integer("issued_by_user_id").nullable();
      table.foreign("issued_by_user_id").references("users", "id");

      table.timestamp("issued_at").nullable();

      table.timestamps();
    })
    .await?;
  tx.schema()
    .create("staff_commissions", |table| {
      table.id();

      table.big_integer("invoice_item_id").nullable();
      table.foreign("invoice_item_id").references("invoice_items", "id");

      table.big_integer("staff_id").nullable();
      table.foreign("staff_id").references("staffs", "id");

      table.decimal("commission_basis_amount", 10, 2).nullable();
      table.decimal("commission_rate_snapshot", 10, 2).nullable();
      table.decimal("commission_amount", 10, 2).nullable();

      table.big_integer("invoice_adjustment_id").nullable();
      table
        .foreign("invoice_adjustment_id")
        .references("invoice_adjustments", "id");

      table.big_integer("payout_id").nullable();
      table.foreign("payout_id").references("commission_payouts", "id");

      table
        .enumeration("status", ["pending", "approved", "paid", "reversed"])
        .nullable()
        .default("pending");

      table.timestamps();
    })
    .await?;
  Ok(())
}
