use laravel::testing::prelude::*;

#[laravel::test]
async fn keyboard_users_can_reach_interactive_elements_with_tab(_app: Application) {}

#[laravel::test]
async fn keyboard_users_can_move_focus_backwards_with_shift_tab(_app: Application) {}

#[laravel::test]
async fn keyboard_users_can_activate_links_with_enter(_app: Application) {}

#[laravel::test]
async fn keyboard_users_can_activate_buttons_with_space(_app: Application) {}

#[laravel::test]
async fn keyboard_focus_is_visible_while_navigating(_app: Application) {}

#[laravel::test]
async fn keyboard_navigation_does_not_trap_focus(_app: Application) {}
