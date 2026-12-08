use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .create("customers", |table| {
      table.id();
      table.string("nickname");
      table.big_integer("created_by");
      table.big_integer("updated_by");
      table.foreign("created_by").references("users", "id");
      table.foreign("updated_by").references("users", "id");
      table.timestamps();
    })
    .await?;

  tx.schema()
    .create("customer_orders", |table| {
      table.id();

      table.big_integer("customer_id").nullable();
      table.foreign("customer_id").references("customers", "id");

      table.big_integer("created_by");
      table.big_integer("updated_by");
      table.foreign("created_by").references("users", "id");
      table.foreign("updated_by").references("users", "id");

      table.timestamp("completed_at").nullable();
      table.timestamp("voided_at").nullable();
      table.timestamp("cancelled_at").nullable();

      table.text("remarks").nullable();

      table.timestamps();
    })
    .await?;

  // NEW: must come after customer_orders, before items and adjustments
  tx.schema()
    .create("customer_order_discount_beneficiaries", |table| {
      table.id();

      table.big_integer("customer_order_id");
      table.foreign("customer_order_id").references("customer_orders", "id");

      table.string("type"); // senior_citizen, pwd
      table.string("full_name");
      table.string("id_number"); // OSCA / PWD ID
      table.string("tin").nullable();

      table.big_integer("created_by");
      table.big_integer("updated_by");
      table.foreign("created_by").references("users", "id");
      table.foreign("updated_by").references("users", "id");
      table.timestamps();
    })
    .await?;

  tx.schema()
    .create("staffs", |table| {
      table.id();
      table.string("name");
      table.big_integer("user_id").nullable();
      table.foreign("user_id").references("users", "id");
      table.big_integer("created_by");
      table.big_integer("updated_by");
      table.foreign("created_by").references("users", "id");
      table.foreign("updated_by").references("users", "id");
      table.timestamps();
    })
    .await?;

  tx.schema()
    .create("customer_order_items", |table| {
      table.id();

      table.big_integer("customer_order_id");
      table.foreign("customer_order_id").references("customer_orders", "id");

      // product or service or service_package_item
      table.morphs("payable");

      // NEW: snapshots taken at sale time
      table.big_integer("quantity");
      table.big_integer("unit_price"); // centavos
      table.string("vat_type"); // vatable, exempt, zero_rated

      // NEW: who this item is for (senior/PWD privilege), if any
      table.big_integer("discount_beneficiary_id").nullable();
      table
        .foreign("discount_beneficiary_id")
        .references("customer_order_discount_beneficiaries", "id");

      // service only, so nullable
      table.big_integer("service_provider").nullable();
      table.foreign("service_provider").references("staffs", "id");

      table.big_integer("created_by");
      table.big_integer("updated_by");
      table.foreign("created_by").references("users", "id");
      table.foreign("updated_by").references("users", "id");

      table.timestamps();
    })
    .await?;

  tx.schema()
    .create("customer_order_adjustments", |table| {
      table.id();

      table.big_integer("customer_order_id");
      table.foreign("customer_order_id").references("customer_orders", "id");

      table.big_integer("customer_order_item_id").nullable();
      table
        .foreign("customer_order_item_id")
        .references("customer_order_items", "id");

      // enum: senior_citizen, pwd, discount, waiver, surcharge, etc.
      table.string("type");
      table.big_integer("amount");
      table.text("reason").nullable();

      // NEW
      table.big_integer("discount_beneficiary_id").nullable();
      table
        .foreign("discount_beneficiary_id")
        .references("customer_order_discount_beneficiaries", "id");
      table.big_integer("vat_exempted").nullable();

      table.big_integer("approved_by");
      table.foreign("approved_by").references("users", "id");

      table.big_integer("created_by");
      table.big_integer("updated_by");
      table.foreign("created_by").references("users", "id");
      table.foreign("updated_by").references("users", "id");

      table.timestamps();
    })
    .await?;

  tx.schema()
    .create("customer_order_payments", |table| {
      table.id();

      table.big_integer("customer_order_id");
      table.foreign("customer_order_id").references("customer_orders", "id");

      table.string("method");
      table.big_integer("amount");
      table.string("reference").nullable();
      table.timestamp("paid_at");

      table.big_integer("created_by");
      table.big_integer("updated_by");
      table.foreign("created_by").references("users", "id");
      table.foreign("updated_by").references("users", "id");

      table.timestamps();
    })
    .await?;

  Ok(())
}
