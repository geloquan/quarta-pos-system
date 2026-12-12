use laravel::db::transaction;
use laravel::http::{Created, Query};
use laravel::model::{create, update as model_update};
use laravel::numeric::Decimal;
use laravel::pagination::Paginator;
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::validation::{Rule, Rules, ValidatesRequest};

use crate::models::{CommissionPayout, CommissionStatus, DisbursementMethod, Role, StaffCommission, User};

#[laravel::query]
pub struct CommissionFilters {
  pub staff_id: Option<i64>,
  pub payout_id: Option<i64>,
  pub status: Option<CommissionStatus>,
  #[default = 1]
  #[validate(min_value(1))]
  pub page: u32,
  #[default = 100]
  #[validate(min_value(1), max_value(100))]
  pub per_page: u32,
}

pub async fn index(
  Authenticated(user): Authenticated<User>,
  Query(filters): Query<CommissionFilters>,
) -> laravel::Result<Json<Paginator<StaffCommission>>> {
  let staff_id = if user.role == Role::Staff {
    user
      .staffs()
      .filter(crate::models::Staff::deleted_at.is_null())
      .first()
      .await?
      .map(|staff| staff.id)
  } else {
    filters.staff_id
  };

  let commissions = StaffCommission::query()
    .filter(filters.status.map(|status| StaffCommission::status.eq(Some(status))))
    .filter(staff_id.map(|id| StaffCommission::staff_id.eq(Some(id))))
    .filter(filters.payout_id.map(|id| StaffCommission::payout_id.eq(Some(id))))
    .order_by(StaffCommission::created_at.desc())
    .order_by(StaffCommission::id.desc())
    .paginate(u64::from(filters.per_page))
    .page(Some(u64::from(filters.page)))
    .await?
    .with_query_string();

  Ok(Json(commissions))
}

pub async fn approve(
  Authenticated(user): Authenticated<User>,
  Params(id): Params<i64>,
) -> laravel::Result<Json<StaffCommission>> {
  authorize_commission_management(&user)?;

  let commission = transaction(async move |_| {
    let commission = StaffCommission::query()
      .filter(StaffCommission::id.eq(id))
      .lock_for_update()
      .first_or_fail()
      .await?;
    if commission.status != Some(CommissionStatus::Pending) {
      laravel::abort!(409);
    }

    model_update!(StaffCommission::query().filter(StaffCommission::id.eq(id)) {
      status: Some(CommissionStatus::Approved),
    })
    .await?;

    StaffCommission::find_or_fail(id).await
  })
  .await?;

  Ok(Json(commission))
}

pub async fn payouts(
  Authenticated(_user): Authenticated<User>,
  Query(filters): Query<CommissionFilters>,
) -> laravel::Result<Json<Paginator<CommissionPayout>>> {
  let payouts = CommissionPayout::query()
    .filter(filters.staff_id.map(|id| CommissionPayout::staff_id.eq(Some(id))))
    .order_by(CommissionPayout::created_at.desc())
    .order_by(CommissionPayout::id.desc())
    .paginate(u64::from(filters.per_page))
    .page(Some(u64::from(filters.page)))
    .await?
    .with_query_string();

  Ok(Json(payouts))
}

#[laravel::input]
pub struct IssuePayout {
  #[validate(required, max_length(255))]
  pub payout_reference: String,
  pub staff_id: Option<i64>,
  pub period_start: Option<Timestamp>,
  pub period_end: Option<Timestamp>,
  #[validate(required)]
  pub disbursement_method: DisbursementMethod,
}

impl ValidatesRequest for IssuePayout {
  async fn authorize(request: &Request) -> laravel::Result<bool> {
    let Some(user) = request.user::<User>().await? else {
      return Ok(false);
    };

    Ok(matches!(user.role, Role::Admin | Role::SuperAdmin))
  }

  async fn rules(&self, _request: &Request, rules: Rules) -> laravel::Result<Rules> {
    Ok(
      rules
        .field("period_end", [Rule::required_if("period_start", "*")])
        .field("period_start", [Rule::required_if("period_end", "*")]),
    )
  }
}

pub async fn store_payout(
  Authenticated(user): Authenticated<User>,
  Valid(input): Valid<IssuePayout>,
) -> laravel::Result<Created<CommissionPayout>> {
  authorize_commission_management(&user)?;

  let payout = transaction(async move |_| {
    if CommissionPayout::query()
      .filter(CommissionPayout::payout_reference.eq(Some(input.payout_reference.clone())))
      .first()
      .await?
      .is_some()
    {
      laravel::abort!(422);
    }

    let mut commission_query = StaffCommission::query()
      .filter(StaffCommission::status.eq(Some(CommissionStatus::Approved)) & StaffCommission::payout_id.is_null());
    if let Some(staff_id) = input.staff_id {
      commission_query = commission_query.filter(StaffCommission::staff_id.eq(Some(staff_id)));
    }
    if let Some(period_start) = input.period_start.as_ref() {
      commission_query = commission_query.filter(StaffCommission::created_at.ge(period_start.clone()));
    }
    if let Some(period_end) = input.period_end.as_ref() {
      commission_query = commission_query.filter(StaffCommission::created_at.le(period_end.clone()));
    }
    let commissions = commission_query.lock_for_update().get().await?;

    if commissions.is_empty() {
      laravel::abort!(422);
    }

    let total = commissions.iter().fold(Decimal::from(0), |total, commission| {
      total + commission.commission_amount.clone().unwrap_or_else(|| Decimal::from(0))
    });
    if total <= Decimal::from(0) {
      laravel::abort!(422);
    }

    let payout = create!(CommissionPayout {
      payout_reference: Some(input.payout_reference),
      staff_id: input.staff_id,
      period_start: input.period_start,
      period_end: input.period_end,
      total_commission_amount: Some(total),
      disbursement_method: Some(input.disbursement_method),
      issued_by_user_id: Some(user.id),
      issued_at: Some(laravel::now()),
    })
    .await?;

    for commission in commissions {
      model_update!(StaffCommission::query().filter(StaffCommission::id.eq(commission.id)) {
        payout_id: Some(payout.id),
        status: Some(CommissionStatus::Paid),
      })
      .await?;
    }

    Ok(payout)
  })
  .await?;

  Ok(Created(payout))
}

fn authorize_commission_management(user: &User) -> laravel::Result<()> {
  if !matches!(user.role, Role::Admin | Role::SuperAdmin) {
    laravel::abort!(403);
  }

  Ok(())
}
