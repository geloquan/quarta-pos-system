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

#[laravel::input]
#[validate(authenticated)]
pub struct ApproveCommissions {
  #[validate(required, max_items(100), distinct, each(min_value(1)))]
  pub commission_ids: Vec<i64>,
}

pub async fn approve(
  Authenticated(user): Authenticated<User>,
  Valid(input): Valid<ApproveCommissions>,
) -> laravel::Result<Json<Vec<StaffCommission>>> {
  authorize_commission_management(&user)?;

  let commission_ids = input.commission_ids;
  let commission = transaction(async move |_| {
    let commissions = StaffCommission::query()
      .filter(StaffCommission::id.is_in(&commission_ids))
      .lock_for_update()
      .get()
      .await?;

    if commissions.len() != commission_ids.len()
      || commissions
        .iter()
        .any(|commission| commission.status != Some(CommissionStatus::Pending))
    {
      laravel::abort!(409);
    }

    model_update!(StaffCommission::query().filter(StaffCommission::id.is_in(&commission_ids)) {
      status: Some(CommissionStatus::Approved),
    })
    .await?;

    StaffCommission::query()
      .filter(StaffCommission::id.is_in(&commission_ids))
      .order_by(StaffCommission::id.asc())
      .get()
      .await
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
  #[validate(max_length(255))]
  pub payout_reference: Option<String>,
  #[validate(max_items(1000), distinct, each(min_value(1)))]
  pub commission_ids: Option<Vec<i64>>,
  #[validate(required, min_value(1))]
  pub staff_id: i64,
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
    if let Some(payout_reference) = input.payout_reference.as_ref() {
      if CommissionPayout::query()
        .filter(CommissionPayout::payout_reference.eq(Some(payout_reference.clone())))
        .first()
        .await?
        .is_some()
      {
        laravel::abort!(422);
      }
    }

    let mut commission_query = StaffCommission::query().filter(
      (StaffCommission::status.eq(Some(CommissionStatus::Approved))
        | StaffCommission::status.eq(Some(CommissionStatus::Reversed)))
        & StaffCommission::payout_id.is_null()
        & StaffCommission::staff_id.eq(Some(input.staff_id)),
    );

    if let Some(commission_ids) = input.commission_ids.as_ref() {
      if commission_ids.is_empty() {
        laravel::abort!(422);
      }
      // Reversal rows are carried forward automatically so a voided paid
      // commission is deducted from the next positive payout.
      commission_query = commission_query.filter(
        StaffCommission::id.is_in(commission_ids) | StaffCommission::status.eq(Some(CommissionStatus::Reversed)),
      );
    } else {
      if let Some(period_start) = input.period_start.as_ref() {
        commission_query = commission_query.filter(StaffCommission::created_at.ge(period_start.clone()));
      }
      if let Some(period_end) = input.period_end.as_ref() {
        commission_query = commission_query.filter(StaffCommission::created_at.le(period_end.clone()));
      }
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
      payout_reference: input.payout_reference,
      staff_id: Some(input.staff_id),
      period_start: input.period_start,
      period_end: input.period_end,
      total_commission_amount: Some(total),
      disbursement_method: Some(input.disbursement_method),
      issued_by_user_id: Some(user.id),
      issued_at: Some(laravel::now()),
    })
    .await?;

    for commission in commissions {
      if commission.status == Some(CommissionStatus::Approved) {
        model_update!(StaffCommission::query().filter(StaffCommission::id.eq(commission.id)) {
          payout_id: Some(payout.id),
          status: Some(CommissionStatus::Paid),
        })
        .await?;
      } else {
        model_update!(StaffCommission::query().filter(StaffCommission::id.eq(commission.id)) {
          payout_id: Some(payout.id),
        })
        .await?;
      }
    }

    let payout_reference = payout
      .payout_reference
      .unwrap_or_else(|| format!("COM-{:06}", payout.id));
    model_update!(CommissionPayout::query().filter(CommissionPayout::id.eq(payout.id)) {
      payout_reference: Some(payout_reference),
    })
    .await?;

    CommissionPayout::find_or_fail(payout.id).await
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
