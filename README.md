<div align="center">

# Quarta POS

**A viable 0.1 point of sale system for the Philippines, built to explore Laravel for Rust.**

![Rust](https://img.shields.io/badge/Rust-000000?style=flat&logo=rust&logoColor=white)
![Laravel](https://img.shields.io/badge/Laravel-FF2D20?style=flat&logo=laravel&logoColor=white)
![Inertia.js](https://img.shields.io/badge/Inertia.js-9553E9?style=flat&logo=inertia&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL%2017-4169E1?style=flat&logo=postgresql&logoColor=white)
![Region](https://img.shields.io/badge/region-Philippines%20only-blue)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)
![Status](https://img.shields.io/badge/status-viable%200.1-blue)
![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)

</div>

---

> **Note:** Quarta POS 0.1 is a viable current build and a concluded project milestone, but it is still a learning project with unfinished areas. It is **not BIR-accredited** and should not be used to run a real business without further validation and development.

## About

Quarta POS is a side project for exploring [Laravel for Rust](https://laravel.com/rust/docs). It was scaffolded with the Laravel installer using the Rust option, with React and Inertia.js on the frontend. The current build focuses mainly on an inspired business domain with dynamic, commission-based rules.

The project is built for **Philippine businesses only**. Currency, tax handling, and discount rules follow Philippine conventions and are not configurable for other countries.

## Philippine Scope

| Area | Behavior |
|------|----------|
| Currency | Philippine peso (₱, `PHP`), two decimal places |
| Time zone | `Asia/Manila` (UTC+8) |
| Sales tax | 12% VAT, with VATable, VAT-exempt, and zero-rated sales |
| Discounts | Senior Citizen and PWD discounts |
| Sales document | Sales invoice (the invoice is the primary sales document under the EOPT Act) |
| Data privacy | Designed with the Data Privacy Act of 2012 (RA 10173) in mind |

## Current Scope

The current build includes:

- **POS:** point-of-sale workflows for recording sales
- **Back office:** administrative workflows for managing the business
- **Dynamic commissions:** business rules that calculate commissions dynamically
- **Receipt printing:** configurable receipt output with business information
- **Accessibility:** keyboard-friendly workflows and keymap support
- **Philippine sales rules:** VAT, mandated discounts, and sales invoices

## Goals

- Learn Rust by building a real, multi-feature application
- Explore how Laravel's conventions work in Rust
- Practice working with PostgreSQL from a Rust backend
- Model real Philippine retail rules (VAT, mandated discounts, invoicing) in code

## Recommendations

The following areas are intentionally excluded from the current 0.1 build and are recommended for future modifications:

- **Loyalty cards:** configurable cards, earning rules, scopes, and rewards
- **Reports:** sales and inventory reporting, including end-of-day summaries
- **Inventory:** stock tracking and product management

The current milestone is viable as a focused commission-based POS and back-office foundation, while acknowledging that these areas and other production hardening still need to be finished.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Language | Rust 1.100.1 |
| Framework | Laravel (Rust) 0.1 |
| Frontend | React with Inertia.js (`inertia-laravel-rust` 0.1.1) |
| Database | PostgreSQL 17 |

## Getting Started

### Prerequisites

- [Laravel installer](https://laravel.com/rust/docs) with Rust support
- Rust toolchain (`rustup`)
- Node.js and npm
- PostgreSQL 17

### Installation

```bash
git clone https://github.com/geloquan/quarta-pos-system.git
cd quarta-pos-system

# Install frontend (Inertia) dependencies
npm install

# Configure your PostgreSQL connection in .env
cp .env.example .env

# Run database migrations
laravel migrate

# Start the development server
laravel dev
```

## Deployment after Forking

After forking the repository, configure and build the application on the deployment machine:

```bash
git clone https://github.com/<your-account>/quarta-pos-system.git
cd quarta-pos-system

npm install
cp .env.example .env
# Edit .env with the deployment database, APP_KEY, APP_URL, and other secrets.
laravel migrate
npm run build
cargo build --release
```

The release binary needs the runtime assets beside it. Copy the `resources` and `public` directories into the same target directory where the release binary is deployed:

```bash
mkdir -p target/release
cp -R resources target/release/
cp -R public target/release/
```

Keep `.env` outside version control and provide it on the deployment host; do not request or commit anyone else's `.env` file. At minimum, set the database connection, `APP_KEY`, `APP_ENV`, `APP_URL`, and production logging settings. Configure receipt output with `PRINTER_WIDTH`, `BUSINESS_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_PHONE`, and `BUSINESS_TIN`. Supplier footer information can be set with `POS_SUPPLIER_NAME`, `POS_SUPPLIER_EMAIL`, `POS_SUPPLIER_ADDRESS`, `POS_SUPPLIER_PHONE`, and `POS_LICENSE_NUMBER`.

### Rust or PHP for Future API Work

If a team wants Rust's performance for API work while keeping PHP for developer comfort and familiarity, consider [oxidize-for-laravel](https://github.com/jakub-lipinski/oxidize-for-laravel). Agents are part of the developer experience, and the language choice should aid developers who skim and maintain the code. Whether Rust or PHP is chosen, teams will not go wrong when they have sufficient general programming experience.

## Contributing

This is a learning project, but suggestions, feedback, and contributions are welcome. To contribute:

1. **Fork** the repository.
2. **Create a branch** for your feature or bug fix.
3. **Commit** your changes with a descriptive message.
4. **Push** to your fork.
5. **Open a pull request** against the main repository.

Please keep code consistent with the existing style and include tests where appropriate.

## Disclaimer

> **Hobby project:** Quarta POS is experimental software made for learning purposes. It is provided "as is," without warranties or guarantees of any kind. The developers and contributors are not responsible for any damages, losses, or issues arising from its use.
>
> **Not BIR-accredited:** Quarta POS has no BIR accreditation, Machine Identification Number (MIN), Permit to Use, or Permit to Issue Electronic Invoice, and it does not meet BIR e-invoicing or electronic sales reporting requirements. Invoices it produces are not valid for tax purposes. Businesses that need a compliant POS should use an accredited system.
>
> It has not been audited for security, reliability, or compliance (including payment handling, tax, and data privacy requirements). Do not use it to process real transactions or store real customer data.

## License

This project is licensed under the [MIT License](LICENSE).