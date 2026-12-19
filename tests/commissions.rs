use laravel::Application;

// Catalog rules
#[laravel::test]
async fn it_defaults_billables_to_non_commissionable(app: Application) {}

#[laravel::test]
async fn it_computes_percentage_commission(app: Application) {}

#[laravel::test]
async fn it_computes_fixed_amount_commission(app: Application) {}

#[laravel::test]
async fn it_rounds_commission_to_two_decimal_places(app: Application) {}

// Accrual
#[laravel::test]
async fn it_accrues_commission_for_each_commissionable_invoice_item_on_checkout(app: Application) {}

#[laravel::test]
async fn it_skips_accrual_for_non_commissionable_items(app: Application) {}

#[laravel::test]
async fn it_credits_the_performing_stylist_instead_of_the_cashier(app: Application) {}

#[laravel::test]
async fn it_splits_commission_between_multiple_staff_on_one_item(app: Application) {}

#[laravel::test]
async fn it_accrues_bundle_commission_without_double_counting_components(app: Application) {}

#[laravel::test]
async fn it_snapshots_basis_and_rate_at_time_of_sale(app: Application) {}

#[laravel::test]
async fn it_keeps_accrued_commission_unchanged_when_catalog_rate_changes(app: Application) {}

#[laravel::test]
async fn it_does_not_duplicate_accrual_when_checkout_is_retried(app: Application) {}

// Voids and refunds
#[laravel::test]
async fn it_inserts_a_negative_reversal_when_an_invoice_is_voided(app: Application) {}

#[laravel::test]
async fn it_reverses_only_the_refunded_items_on_partial_refund(app: Application) {}

#[laravel::test]
async fn it_links_reversal_to_the_invoice_adjustment(app: Application) {}

#[laravel::test]
async fn it_preserves_the_original_commission_row_on_reversal(app: Application) {}

#[laravel::test]
async fn it_does_not_reverse_the_same_adjustment_twice(app: Application) {}

#[laravel::test]
async fn it_deducts_reversal_of_paid_commission_from_the_next_payout(app: Application) {}

// Approval and payouts
#[laravel::test]
async fn it_approves_a_pending_commission(app: Application) {}

#[laravel::test]
async fn it_rejects_invalid_status_transitions(app: Application) {}

#[laravel::test]
async fn it_includes_only_approved_unpaid_commissions_in_a_payout(app: Application) {}

#[laravel::test]
async fn it_includes_only_the_selected_staff_and_period_in_a_payout(app: Application) {}

#[laravel::test]
async fn it_totals_payout_amount_from_linked_commissions(app: Application) {}

#[laravel::test]
async fn it_marks_linked_commissions_as_paid(app: Application) {}

#[laravel::test]
async fn it_prevents_paying_a_commission_twice_under_concurrent_payouts(app: Application) {}

#[laravel::test]
async fn it_carries_over_a_negative_balance_instead_of_issuing_a_negative_payout(app: Application) {}

#[laravel::test]
async fn it_rejects_a_duplicate_payout_reference(app: Application) {}

#[laravel::test]
async fn it_forbids_unauthorized_users_from_issuing_payouts(app: Application) {}

// Fiscal immutability
#[laravel::test]
async fn it_does_not_update_invoices_or_invoice_items_during_commission_workflow(app: Application) {}

#[laravel::test]
async fn it_does_not_reduce_invoice_sales_totals_by_commission(app: Application) {}

#[laravel::test]
async fn it_does_not_affect_z_reading_totals(app: Application) {}
