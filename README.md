# Personal Expense Tracker

A comprehensive web-based financial management application to track daily expenses, income, and investments to monitor your net worth and financial goals.    


## Starting Notes
- Check the help section for usage and examples for all features
- It is a good tool for even atomic tasks:
    - it is a much better expense logger than many others
    - tracking all investments at one place makes it so easy
    - future prediction section can help in setting a rough financial goal
- Important note: it does not automatically read from bank statements or SIP added here dont actually show up in your broker account. This is just a logging app, so you must manually come here to log expenses and investments.


## Features

### 📊 Dashboard & Analytics
- **Daily Money Dashboard** - Real-time overview of your financial status
- **Key Metrics Display**
  - Total Money (Bank + Investments)
  - Bank Balance
  - Invested Amount
  - Investment Returns
  - Total Spend
- **Interactive Charts & Graphs** - Visualize spending patterns, income trends, and investment performance
- **Data Masking** - Toggle to mask sensitive numbers for privacy

![Dashboard](images/dashboard.png)

![Dashboard Graph](images/dashboard_graph.png)

### 💰 Expense Tracking
- **Transaction Management** - Log income and expenses with categories
- **Expense Categories**: Rent, Travel, Food, Grocery, Shopping, Utilities, Medical, Family, Other
- **Income Categories**: Salary, Family, Gift, Investment return, Dividend, Refund, Other
- **Smart Expense Lookup** - Search and filter transactions

![Expenses](images/expenses.png)
![Expense Lookup](images/expense_lookup.png)

### 🏦 Bank Account Management
- **Multiple Bank Accounts** - Track balances across different bank accounts
- **Account Customization** - Add and manage bank account details
- **Default Account** - Set default account for quick transactions

![Bank Accounts Manager](images/bank_accounts_manager.png)

### 📈 Investment Portfolio
- **Multiple Investment Types**
  - Ultra Short Fund
  - Bank Fund (FD/Sweep)
  - Mutual Funds
  - Stocks / Index
  - US Stocks
- **Investment Tracking** - Monitor principal and returns separately
- **Profit & Loss Tracking** - Visualize investment performance

![Investment Profit](images/investment_profit.png)


### 🤖 SIP Management
- **Systematic Investment Plan (SIP)** - Set up recurring investment plans
- **SIP Tracking** - Monitor installments and contributions
- **Investment Categories** - Organize SIPs by investment type

![SIP Manager](images/sip_manager.png)

### 📊 Portfolio Logs
- **Portfolio History** - Track changes to your investment portfolio
- **Detailed Logs** - View historical snapshots of your investments
- **Performance Analysis** - Monitor growth over time

![Log Stocks](images/log_stocks.png)

### 👤 User Management
- **User Accounts** - Secure registration and login
- **Profile Setup**
  - Current Balance
  - Monthly Salary
  - Birthday
- **Password Protected** - Secure authentication for personal data

## Technology Stack

- **Backend**: Python Flask
- **Frontend**: HTML5, CSS3, JavaScript (Vanilla)
- **Data Storage**: JSON-based file storage
- **Architecture**: Client-server with RESTful API

## Project Structure

```
personal-expense-tracker/
├── flask_app.py              # Main Flask application
├── static/
│   ├── app.js               # Frontend logic and UI interactions
│   └── styles.css           # Application styling
├── templates/
│   ├── index.html           # Main dashboard template
│   └── login.html           # Login/Registration template
├── data/
│   ├── users.json           # User credentials and info
│   └── user_data/           # Individual user data files
├── images/                  # Screenshots and visual assets
└── README.md               # This file
```

## Getting Started

### Prerequisites
- Python 3.8+
- Flask
- Basic web browser

### Installation

1. Clone the repository
```bash
git clone https://github.com/Ophidiomaniac/personal-expense-tracker.git
cd personal-expense-tracker
```

2. Install dependencies
```bash
pip install flask
```

3. Run the application
```bash
python flask_app.py
```

4. Open your browser and navigate to `http://localhost:5051`

### Default Login Credentials
The application comes with demo accounts. Check `data/users.json` for available test accounts or create a new account through the registration page.

## API Endpoints

- `GET /` - Main dashboard (requires login)
- `GET /login` - Login page
- `POST /login` - Submit login credentials
- `GET /register` - Registration page
- `POST /register` - Create new account
- `POST /logout` - Logout (clears session)
- `GET /api/state` - Get user's financial state
- `PUT /api/state` - Update user's financial state
- `POST /api/reset` - Reset to default state
- `GET /health` - Health check endpoint

## Usage Guide

### Adding Transactions
1. Select transaction type (Income/Expense/Investment)
2. Enter amount and category
3. Save transaction

### Managing Investments
1. Add investment accounts through the setup panel
2. Log investment transactions with principal and returns
3. Track portfolio growth through the dashboard charts

### Setting Up SIPs
1. Go to SIP Manager
2. Create a new SIP with frequency and amount
3. System will track installments automatically

### Monitoring Net Worth
The dashboard automatically calculates:
- Total assets = Bank balance + Investment balance
- Returns = Sum of all investment returns
- Net spending = Total expenses - Total income

## Security Features

- Password-protected user accounts
- Session-based authentication
- Data stored per user with safe filename sanitization
- Atomic file writes to prevent data corruption
- Automatic backup of corrupted data files

## Environment Variables

- `TRACKER_SECRET_KEY` - Flask session secret key (defaults to built-in key if not set)

## Data Persistence

- User data is stored in JSON format in the `data/` directory
- Each user has their own data file: `data/user_data/{username}.json`
- User credentials stored in: `data/users.json`

## Notes
- Data is stored locally as JSON files (not a production database) since i am hosting on free service which doesnt support database in free plan.
- Ideal for personal financial tracking and analysis
