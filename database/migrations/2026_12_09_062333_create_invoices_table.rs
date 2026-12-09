use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .create("z_readings", |table| {
      table.id();
      table.string("serial_number").unique();

      table.decimal("daily_gross_sales", 14, 2);
      table.decimal("daily_net_sales", 14, 2);
      table.decimal("daily_vat_amount", 14, 2);
      table.decimal("daily_vat_exempt_sales", 14, 2);
      table.decimal("daily_discount_amount", 14, 2);
      table.decimal("daily_void_sales", 14, 2);

      table.decimal("previous_accumulated_grand_total", 14, 2);

      table.big_integer("closed_by");
      table.foreign("closed_by").references("users", "id");

      table.timestamp("closed_at");

      table.timestamps();
    })
    .await?;
  tx.schema()
    .create("invoices", |table| {
      table.id();
      table.string("serial_number").unique();
      table.big_integer("z_reading_id").nullable();
      table.foreign("z_reading_id").references("z_readings", "id");

      table.big_integer("cashier_user_id");
      table.foreign("cashier_user_id").references("users", "id");

      table.enumeration("status", ["completed", "voided", "returned"]);

      table.decimal("gross_amount", 14, 2);
      table.decimal("vatable_sales", 14, 2);
      table.decimal("vat_amount", 14, 2);
      table.decimal("vat_exempt_sales", 14, 2);
      table.decimal("zero_rated_sales", 14, 2);
      table.decimal("total_discount_amount", 14, 2);
      table.decimal("net_amount_payable", 14, 2);

      table.json("customer_discount_metadata").nullable();

      table.timestamps();
    })
    .await?;
  tx.schema()
    .alter("z_readings", |table| {
      table.string("beg_invoice_sn");
      table.string("end_invoice_sn");
      table.foreign("beg_invoice_sn").references("invoices", "serial_number");
      table.foreign("end_invoice_sn").references("invoices", "serial_number");
      table.string("beg_void_sn");
      table.string("end_void_sn");
      table.foreign("beg_void_sn").references("invoices", "serial_number");
      table.foreign("end_void_sn").references("invoices", "serial_number");
    })
    .await?;
  tx.schema()
    .create("invoice_items", |table| {
      table.id();
      table.big_integer("invoice_id");
      table.foreign("invoice_id").references("invoices", "id");

      table.morphs("billable");

      table.decimal("unit_price", 14, 2);
      table.decimal("discount_amount", 14, 2);
      table.decimal("vatable_amount", 14, 2);
      table.decimal("vat_amount", 14, 2);
      table.decimal("vat_exempt_amount", 14, 2);
      table.decimal("zero_rated_amount", 14, 2);
      table.decimal("line_total", 14, 2);

      table.timestamps();
    })
    .await?;
  tx.schema()
    .create("invoice_adjustments", |table| {
      table.id();
      table.string("adjustment_serial_number");
      table.foreign("adjustment_serial_number").references("invoices", "serial_number");

      table.string("original_invoice_id");
      table.foreign("original_invoice_id").references("invoices", "serial_number");

      table.enumeration("adjustment_type", ["void", "return", "refund"]);
      table.text("reason").nullable();

      table.big_integer("approved_by_user_id");
      table.foreign("approved_by_user_id").references("users", "id");

      table.decimal("voided_vatable_sales", 14, 2);
      table.decimal("voided_vat_amount", 14, 2);
      table.decimal("voided_vat_exempt_sales", 14, 2);
      table.decimal("voided_total", 14, 2);

      table.timestamps();
    })
    .await?;
  Ok(())
}
