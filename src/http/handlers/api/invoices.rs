use laravel::auth::Auth;
use laravel::db::transaction;
use laravel::hash::Password;
use laravel::http::Created;
use laravel::model::{create, update as model_update};
use laravel::numeric::Decimal;
use laravel::pagination::Paginator;
use laravel::prelude::*;
use serde::Serialize;

use crate::models::{
  BillableCommissionRule, CommissionType, Customer, CustomerOrder, CustomerOrderItem, CustomerOrderPayment, Invoice,
  InvoiceAdjustment, InvoiceAdjustmentType, InvoiceItem, InvoiceSerialCounter, InvoiceStatus, Product, Role, Service,
  ServicePackage, StaffCommission, User,
};

#[laravel::query]
pub struct InvoiceFilters {
  #[default = 1]
  #[validate(min_value(1))]
  pub page: u32,
  #[default = 100]
  #[validate(min_value(1), max_value(100))]
  pub per_page: u32,
}

pub async fn index(
  Authenticated(user): Authenticated<User>,
  Query(filters): Query<InvoiceFilters>,
) -> laravel::Result<Json<Paginator<Invoice>>> {
  let invoices = Invoice::query()
    .filter((user.role == Role::Staff).then(|| Invoice::cashier_user_id.eq(user.id)))
    .order_by(Invoice::created_at.desc())
    .order_by(Invoice::id.desc())
    .paginate(u64::from(filters.per_page))
    .page(Some(u64::from(filters.page)))
    .await?
    .with_query_string();

  Ok(Json(invoices))
}

#[derive(Serialize)]
pub struct ReprintReceipt {
  pub invoice: Invoice,
  pub order_items: Vec<CustomerOrderItem>,
  pub invoice_items: Vec<InvoiceItem>,
  pub customer_name: Option<String>,
  pub payment_method: Option<String>,
  pub payment_amount: Option<i64>,
}

pub async fn reprint(
  Authenticated(user): Authenticated<User>,
  Params(id): Params<i64>,
) -> laravel::Result<Json<ReprintReceipt>> {
  let invoice = Invoice::query()
    .filter(Invoice::id.eq(id))
    .filter((user.role == Role::Staff).then(|| Invoice::cashier_user_id.eq(user.id)))
    .first_or_fail()
    .await?;

  if !invoice.created_at.is_today() && !invoice.created_at.is_yesterday() {
    laravel::abort!(403);
  }

  let Some(order_id) = invoice.customer_order_id else {
    laravel::abort!(409);
  };

  let order = CustomerOrder::query()
    .filter(CustomerOrder::id.eq(order_id) & CustomerOrder::cashier_user_id.eq(Some(invoice.cashier_user_id)))
    .first_or_fail()
    .await?;
  let order_items = CustomerOrderItem::query()
    .filter(CustomerOrderItem::customer_order_id.eq(order.id))
    .order_by(CustomerOrderItem::id.asc())
    .get()
    .await?;
  let customer_name = match order.customer_id {
    Some(customer_id) => Customer::query()
      .filter(Customer::id.eq(customer_id))
      .first()
      .await?
      .map(|customer| customer.nickname),
    None => None,
  };
  let payment = CustomerOrderPayment::query()
    .filter(CustomerOrderPayment::customer_order_id.eq(order.id))
    .order_by(CustomerOrderPayment::created_at.desc())
    .first()
    .await?;
  let items = InvoiceItem::query()
    .filter(InvoiceItem::invoice_id.eq(invoice.id))
    .order_by(InvoiceItem::id.asc())
    .get()
    .await?;

  Ok(Json(ReprintReceipt {
    invoice,
    order_items,
    invoice_items: items,
    customer_name,
    payment_method: payment.as_ref().map(|value| value.method.clone()),
    payment_amount: payment.map(|value| value.amount),
  }))
}

#[laravel::input]
#[validate(authenticated)]
pub struct Checkout {
  #[validate(required, exists(CustomerOrder::id))]
  pub customer_order_id: i64,
  #[validate(max_length(20))]
  pub payment_method: Option<String>,
  pub cash_received: Option<Decimal>,
  pub discount_amount: Option<Decimal>,
  #[validate(max_length(255))]
  pub discount_reason: Option<String>,
}

pub async fn store(
  Authenticated(user): Authenticated<User>,
  Valid(input): Valid<Checkout>,
) -> laravel::Result<Created<Invoice>> {
  let invoice = transaction(async move |_| {
    let order = CustomerOrder::query()
      .filter(CustomerOrder::id.eq(input.customer_order_id) & CustomerOrder::cashier_user_id.eq(Some(user.id)))
      .lock_for_update()
      .first()
      .await?
      .ok_or_else(|| laravel::Error::msg("Customer order not found"))?;

    if order.is_held {
      laravel::abort!(409);
    }

    if Invoice::query()
      .filter(Invoice::customer_order_id.eq(Some(order.id)))
      .first()
      .await?
      .is_some()
    {
      laravel::abort!(409);
    }

    let order_items = CustomerOrderItem::query()
      .filter(CustomerOrderItem::customer_order_id.eq(order.id))
      .order_by(CustomerOrderItem::id.asc())
      .get()
      .await?;
    if order_items.is_empty() {
      laravel::abort!(422);
    }

    let discount_amount = input
      .discount_amount
      .clone()
      .unwrap_or_else(|| Decimal::from(0))
      .round(2);
    if discount_amount < Decimal::from(0)
      || (discount_amount > Decimal::from(0)
        && input
          .discount_reason
          .as_ref()
          .is_none_or(|reason| reason.trim().is_empty()))
    {
      laravel::abort!(422);
    }

    let serial_number = next_invoice_serial().await?;
    let zero = Decimal::from(0);
    let mut gross_amount = zero.clone();
    let mut vatable_sales = zero.clone();
    let mut vat_amount = zero.clone();
    let mut vat_exempt_sales = zero.clone();
    let mut zero_rated_sales = zero.clone();

    let mut item_snapshots = Vec::with_capacity(order_items.len());
    for order_item in order_items {
      let (unit_price, vat_type) = current_billable_price(&order_item).await?;
      let quantity = Decimal::from(order_item.quantity);
      let line_total = (&unit_price * &quantity).round(2);
      let (vatable_amount, item_vat, exempt_amount, zero_rated_amount) = amounts_for_line(&line_total, &vat_type)?;

      gross_amount = &gross_amount + &line_total;
      vatable_sales = &vatable_sales + &vatable_amount;
      vat_amount = &vat_amount + &item_vat;
      vat_exempt_sales = &vat_exempt_sales + &exempt_amount;
      zero_rated_sales = &zero_rated_sales + &zero_rated_amount;

      item_snapshots.push((
        order_item.payable_type,
        order_item.payable_id,
        unit_price,
        vatable_amount,
        item_vat,
        exempt_amount,
        zero_rated_amount,
        line_total,
        order_item.service_provider,
      ));
    }

    if discount_amount > gross_amount {
      laravel::abort!(422);
    }
    let net_amount_payable = (&gross_amount - &discount_amount).round(2);
    let customer_discount_metadata = (discount_amount > Decimal::from(0)).then(|| {
      serde_json::json!({
        "amount": discount_amount.to_string(),
        "reason": input.discount_reason.as_deref().unwrap_or_default().trim(),
      })
    });

    let invoice = create!(Invoice {
      serial_number,
      z_reading_id: None::<i64>,
      customer_order_id: Some(order.id),
      cashier_user_id: user.id,
      status: InvoiceStatus::Completed,
      gross_amount: gross_amount.clone(),
      vatable_sales: vatable_sales.clone(),
      vat_amount: vat_amount.clone(),
      vat_exempt_sales: vat_exempt_sales.clone(),
      zero_rated_sales: zero_rated_sales.clone(),
      total_discount_amount: discount_amount,
      net_amount_payable,
      customer_discount_metadata,
    })
    .await?;

    // (staff_id, commission type, value, first invoice_item_id, basis, amount)
    let mut commissions: Vec<(
      i64,
      std::mem::Discriminant<CommissionType>,
      Decimal,
      i64,
      Decimal,
      Decimal,
    )> = Vec::new();

    for (
      billable_type,
      billable_id,
      unit_price,
      vatable_amount,
      item_vat,
      exempt_amount,
      zero_rated_amount,
      line_total,
      service_provider,
    ) in item_snapshots
    {
      let invoice_item = create!(InvoiceItem {
        invoice_id: invoice.id,
        billable_type: billable_type.clone(),
        billable_id,
        unit_price,
        discount_amount: zero.clone(),
        vatable_amount,
        vat_amount: item_vat,
        vat_exempt_amount: exempt_amount,
        zero_rated_amount,
        line_total,
      })
      .await?;

      let Some(staff_id) = service_provider else {
        continue;
      };
      let Some(rule) = current_commission_rule(&billable_type, billable_id, staff_id).await? else {
        continue;
      };
      let commission_value = rule.commission_value.clone();
      let commission_type = std::mem::discriminant(&rule.commission_type);
      let commission_amount = match rule.commission_type {
        CommissionType::Percentage => (&invoice_item.line_total * &commission_value / &Decimal::from(100)).round(2),
        CommissionType::Fixed => commission_value.clone().round(2),
      };

      match commissions
        .iter_mut()
        .find(|c| c.0 == staff_id && c.1 == commission_type && c.2 == commission_value)
      {
        Some(existing) => {
          existing.4 = &existing.4 + &invoice_item.line_total;
          existing.5 = &existing.5 + &commission_amount;
        }
        None => commissions.push((
          staff_id,
          commission_type,
          commission_value,
          invoice_item.id,
          invoice_item.line_total.clone(),
          commission_amount,
        )),
      }
    }

    for (staff_id, _, rate, invoice_item_id, basis, amount) in commissions {
      create!(StaffCommission {
        invoice_item_id: Some(invoice_item_id),
        staff_id: Some(staff_id),
        commission_basis_amount: Some(basis),
        commission_rate_snapshot: Some(rate),
        commission_amount: Some(amount),
        invoice_adjustment_id: None::<i64>,
        payout_id: None::<i64>,
      })
      .await?;
    }

    if let Some(method) = input.payment_method {
      if !matches!(method.as_str(), "cash" | "card" | "e_wallet") {
        laravel::abort!(422);
      }
      if method == "cash"
        && input
          .cash_received
          .as_ref()
          .is_none_or(|received| received < &invoice.net_amount_payable)
      {
        laravel::abort!(422);
      }

      let amount = amount_in_minor_units(&invoice.net_amount_payable)?;
      create!(CustomerOrderPayment {
        customer_order_id: order.id,
        method,
        amount,
        reference: None::<String>,
        paid_at: laravel::now(),
        created_by: user.id,
        updated_by: user.id,
      })
      .await?;
    }

    model_update!(CustomerOrder::query().filter(CustomerOrder::id.eq(order.id)) {
      completed_at: Some(laravel::now()),
    })
    .await?;

    Ok(invoice)
  })
  .await?;

  Ok(Created(invoice))
}

#[laravel::input]
#[validate(authenticated)]
pub struct VoidInvoice {
  #[validate(required)]
  pub manager_employee_id: String,
  #[validate(required, max_length(255))]
  pub manager_pin: Password,
  #[validate(required, max_length(2000))]
  pub reason: String,
}

pub async fn void(
  Authenticated(cashier): Authenticated<User>,
  auth: Auth<User>,
  Params(id): Params<i64>,
  Valid(input): Valid<VoidInvoice>,
) -> laravel::Result<Created<InvoiceAdjustment>> {
  let Some(manager) = auth.validate(&input.manager_employee_id, &input.manager_pin).await? else {
    laravel::abort!(403);
  };
  if manager.role != Role::Manager {
    laravel::abort!(403);
  }

  let adjustment = transaction(async move |_| {
    let original = Invoice::query()
      .filter(Invoice::id.eq(id))
      .lock_for_update()
      .first()
      .await?
      .ok_or_else(|| laravel::Error::msg("Invoice not found"))?;
    if original.status != InvoiceStatus::Completed || original.z_reading_id.is_some() {
      laravel::abort!(409);
    }
    if !original.created_at.is_today() {
      laravel::abort!(409);
    }

    let adjustment_serial_number = next_invoice_serial().await?;
    let zero = Decimal::from(0);
    let adjustment_invoice = create!(Invoice {
      serial_number: adjustment_serial_number.clone(),
      z_reading_id: None::<i64>,
      customer_order_id: None::<i64>,
      cashier_user_id: cashier.id,
      status: InvoiceStatus::Voided,
      gross_amount: zero.clone(),
      vatable_sales: zero.clone(),
      vat_amount: zero.clone(),
      vat_exempt_sales: zero.clone(),
      zero_rated_sales: zero.clone(),
      total_discount_amount: zero.clone(),
      net_amount_payable: zero,
      customer_discount_metadata: None::<serde_json::Value>,
    })
    .await?;

    model_update!(Invoice::query().filter(Invoice::id.eq(original.id)) {
      status: InvoiceStatus::Voided,
    })
    .await?;

    let adjustment = create!(InvoiceAdjustment {
      adjustment_serial_number: adjustment_invoice.serial_number,
      original_invoice_id: original.serial_number,
      adjustment_type: InvoiceAdjustmentType::Void,
      reason: Some(input.reason),
      approved_by_user_id: manager.id,
      voided_vatable_sales: original.vatable_sales,
      voided_vat_amount: original.vat_amount,
      voided_vat_exempt_sales: original.vat_exempt_sales,
      voided_total: original.net_amount_payable,
    })
    .await?;

    reverse_invoice_commissions(original.id, adjustment.id).await?;

    Ok(adjustment)
  })
  .await?;

  Ok(Created(adjustment))
}

async fn next_invoice_serial() -> laravel::Result<String> {
  let counter = InvoiceSerialCounter::query()
    .filter(InvoiceSerialCounter::id.eq(1))
    .lock_for_update()
    .first_or_fail()
    .await?;
  let next = counter.last_number + 1;
  model_update!(InvoiceSerialCounter::query().filter(InvoiceSerialCounter::id.eq(counter.id)) {
    last_number: next,
  })
  .await?;

  Ok(format!("{next:06}"))
}

async fn current_billable_price(item: &CustomerOrderItem) -> laravel::Result<(Decimal, String)> {
  match item.payable_type.as_str() {
    "product" => {
      let product = Product::query()
        .filter(Product::id.eq(item.payable_id) & Product::is_current.eq(true) & Product::deleted_at.is_null())
        .first()
        .await?
        .ok_or_else(|| laravel::Error::msg("Product is no longer available"))?;
      Ok((product.price, product.vat_type))
    }

    "service" => {
      let service = Service::query()
        .filter(Service::id.eq(item.payable_id) & Service::is_current.eq(true))
        .first()
        .await?
        .ok_or_else(|| laravel::Error::msg("Service is no longer available"))?;
      Ok((service.price, "vatable".to_owned()))
    }
    "service_package" | "service_package_item" => {
      let package = ServicePackage::query()
        .filter(ServicePackage::id.eq(item.payable_id) & ServicePackage::is_current.eq(true))
        .first()
        .await?
        .ok_or_else(|| laravel::Error::msg("Service package is no longer available"))?;
      Ok((package.price, "vatable".to_owned()))
    }
    _ => Err(laravel::Error::msg("Unsupported billable type")),
  }
}

async fn current_commission_rule(
  billable_type: &str,
  billable_id: i64,
  staff_id: i64,
) -> laravel::Result<Option<BillableCommissionRule>> {
  let specific = BillableCommissionRule::query()
    .filter(
      BillableCommissionRule::billable_type.eq(billable_type)
        & BillableCommissionRule::billable_id.eq(billable_id)
        & BillableCommissionRule::staff_id.eq(Some(staff_id))
        & BillableCommissionRule::is_active.eq(true),
    )
    .order_by(BillableCommissionRule::version.desc())
    .order_by(BillableCommissionRule::id.desc())
    .first()
    .await?;
  if specific.is_some() {
    return Ok(specific);
  }

  BillableCommissionRule::query()
    .filter(
      BillableCommissionRule::billable_type.eq(billable_type)
        & BillableCommissionRule::billable_id.eq(billable_id)
        & BillableCommissionRule::staff_id.is_null()
        & BillableCommissionRule::is_active.eq(true),
    )
    .order_by(BillableCommissionRule::version.desc())
    .order_by(BillableCommissionRule::id.desc())
    .first()
    .await
}

async fn reverse_invoice_commissions(invoice_id: i64, adjustment_id: i64) -> laravel::Result<()> {
  let invoice_items = InvoiceItem::query()
    .filter(InvoiceItem::invoice_id.eq(invoice_id))
    .get()
    .await?;

  for invoice_item in invoice_items {
    let commissions = StaffCommission::query()
      .filter(
        StaffCommission::invoice_item_id.eq(Some(invoice_item.id)) & StaffCommission::invoice_adjustment_id.is_null(),
      )
      .lock_for_update()
      .get()
      .await?;

    for commission in commissions {
      let Some(ref amount) = commission.commission_amount else {
        commission.delete().await?;
        continue;
      };
      let was_paid = commission.status == Some(crate::models::CommissionStatus::Paid) || commission.payout_id.is_some();
      if !was_paid {
        commission.delete().await?;
        continue;
      }
      if amount <= &Decimal::from(0) {
        continue;
      }

      create!(StaffCommission {
        invoice_item_id: commission.invoice_item_id,
        staff_id: commission.staff_id,
        commission_basis_amount: commission.commission_basis_amount.map(|basis| Decimal::from(0) - basis),
        commission_rate_snapshot: commission.commission_rate_snapshot,
        commission_amount: Some(Decimal::from(0) - amount),
        invoice_adjustment_id: Some(adjustment_id),
        payout_id: None::<i64>,
        status: Some(crate::models::CommissionStatus::Reversed),
      })
      .await?;
    }
  }

  Ok(())
}

fn amounts_for_line(line_total: &Decimal, vat_type: &str) -> laravel::Result<(Decimal, Decimal, Decimal, Decimal)> {
  let zero = Decimal::from(0);
  match vat_type {
    "vatable" => {
      let vat = (line_total * &Decimal::from(12) / &Decimal::from(112)).round(2);
      let sales = (line_total - &vat).round(2);
      Ok((sales, vat, zero.clone(), zero))
    }

    "exempt" => Ok((zero.clone(), zero.clone(), line_total.clone(), zero)),
    "zero_rated" => Ok((zero.clone(), zero.clone(), zero, line_total.clone())),
    _ => Err(laravel::Error::msg("Unsupported VAT type")),
  }
}

fn amount_in_minor_units(amount: &Decimal) -> laravel::Result<i64> {
  (amount * &Decimal::from(100))
    .round(0)
    .to_string()
    .parse::<i64>()
    .map_err(|_| laravel::Error::msg("Invoice amount is outside the supported payment range"))
}
