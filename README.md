<div align="center">

# Quarta POS

**A hobby point of sale system for the Philippines, built to explore Laravel for Rust.**

![Rust](https://img.shields.io/badge/Rust-000000?style=flat&logo=rust&logoColor=white)
![Laravel](https://img.shields.io/badge/Laravel-FF2D20?style=flat&logo=laravel&logoColor=white)
![Inertia.js](https://img.shields.io/badge/Inertia.js-9553E9?style=flat&logo=inertia&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL%2017-4169E1?style=flat&logo=postgresql&logoColor=white)
![Region](https://img.shields.io/badge/region-Philippines%20only-blue)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)
![Status](https://img.shields.io/badge/status-hobby%20project-lightgrey)
![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)

</div>

---

> **Note:** Quarta POS is a personal hobby project built for learning and experimentation. It is not production-ready, is **not BIR-accredited**, and is not intended to run a real business.

## About

Quarta POS is a side project for exploring [Laravel for Rust](https://laravel.com/rust/docs). It was scaffolded with the Laravel installer using the Rust option, with Inertia.js on the frontend. A point of sale system is a good test case because it touches many common application concerns: sales transactions, inventory, and customer data.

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

## Goals

- Learn Rust by building a real, multi-feature application
- Explore how Laravel's conventions work in Rust
- Practice working with PostgreSQL from a Rust backend
- Model real Philippine retail rules (VAT, mandated discounts, invoicing) in code

## Planned Features

- **Sales:** checkout and transaction management
- **Inventory:** stock tracking and product management
- **Customers:** customer records and purchase history
- **Reports:** sales and inventory reporting, including end-of-day (Z-reading style) summaries
- **Authentication:** user login and role-based access control
- **Tax Handling:** 12% VAT calculation with VATable, VAT-exempt, and zero-rated items
- **Discounts:** Senior Citizen and PWD discounts with ID capture
- **Sales Invoices:** generate and print invoices for completed transactions
- **Loyalty Cards:** managers can create and configure loyalty cards for customers

## Loyalty Cards

Managers can create loyalty cards and configure how each one works. When creating a card, the manager decides:

- **Duration:** how many days the card runs
- **Earning method:** 1 point per day, or points per item purchased
- **Scope:** applies to all items, or only to selected categories
- **Reward:** what the customer gets when the card is completed, such as a discount
- **Other options:** any additional rules the business wants for a particular card

## Tech Stack

| Layer | Technology |
|-------|------------|
| Language | Rust 1.100.1 |
| Framework | Laravel (Rust) 0.1 |
| Frontend | Inertia.js (`inertia-laravel-rust` 0.1.1) |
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