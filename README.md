# Fair & Lovely Product Landing Page

This app shows a product landing page with an order form. When a customer submits the form, the backend saves the order and sends:

- a confirmation email to the customer
- a full order details email to `thesaralapandey@gmail.com`

Customer email is taken from the order form, and the owner email defaults to `thesaralapandey@gmail.com`.

## Run

```powershell
npm install
copy .env.example .env
npm start
```

Open `http://localhost:3000`.

## Enable Gmail Sending

Edit `.env` and add your Brevo API key.

Brevo has a free email API tier, and it works without Gmail app passwords. After creating the account:

1. Generate a Brevo API key.
2. Verify `BREVO_SENDER_EMAIL`.
3. Keep `SHOP_OWNER_EMAIL` set to `thesaralapandey@gmail.com`.

If the API key is missing, the order still saves locally, but email sending stays off.
