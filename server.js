const fs = require("fs");
const path = require("path");
const express = require("express");
require("dotenv").config();

const app = express();
const port = Number(process.env.PORT || 3000);
const ownerEmail = process.env.SHOP_OWNER_EMAIL || "thesaralapandey@gmail.com";
const brevoApiKey = process.env.BREVO_API_KEY || "";
const brevoSenderEmail = process.env.BREVO_SENDER_EMAIL || ownerEmail;
const brevoSenderName = process.env.BREVO_SENDER_NAME || "Fair & Lovely Orders";
const ordersDir = path.join(__dirname, "orders");
const ordersFile = path.join(ordersDir, "orders.jsonl");

app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "public")));

function clean(value) {
  return String(value || "").trim();
}

function escapeHtml(value) {
  return clean(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(value));
}

function buildOrder(body) {
  return {
    id: `FL-${Date.now().toString(36).toUpperCase()}`,
    createdAt: new Date().toISOString(),
    product: "Fair & Lovely Glow Cream",
    customerName: clean(body.customerName),
    email: clean(body.email).toLowerCase(),
    phone: clean(body.phone),
    quantity: Math.max(1, Math.min(Number(body.quantity || 1), 20)),
    address: clean(body.address),
    city: clean(body.city),
    note: clean(body.note),
    paymentMethod: clean(body.paymentMethod || "Cash on Delivery")
  };
}

function validateOrder(order) {
  const errors = [];

  if (order.customerName.length < 2) errors.push("Name is required.");
  if (!isEmail(order.email)) errors.push("Valid email is required.");
  if (order.phone.length < 7) errors.push("Phone number is required.");
  if (order.address.length < 5) errors.push("Delivery address is required.");
  if (order.city.length < 2) errors.push("City is required.");

  return errors;
}

function isConfiguredForEmail() {
  return Boolean(brevoApiKey && brevoSenderEmail);
}

async function sendBrevoEmail({ to, subject, htmlContent, textContent, replyTo }) {
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": brevoApiKey,
      Accept: "application/json"
    },
    body: JSON.stringify({
      sender: {
        email: brevoSenderEmail,
        name: brevoSenderName
      },
      to: [{ email: to }],
      subject,
      htmlContent,
      textContent,
      replyTo: replyTo ? { email: replyTo } : undefined
    })
  });

  const raw = await response.text();
  let payload = null;

  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch (error) {
    payload = { raw };
  }

  if (!response.ok) {
    const message = payload && payload.message ? payload.message : raw || "Brevo email request failed.";
    throw new Error(message);
  }

  return payload;
}

function orderDetailsHtml(order) {
  return `
    <h2>New Fair & Lovely order</h2>
    <p><strong>Order ID:</strong> ${escapeHtml(order.id)}</p>
    <p><strong>Product:</strong> ${escapeHtml(order.product)}</p>
    <p><strong>Quantity:</strong> ${escapeHtml(order.quantity)}</p>
    <p><strong>Payment:</strong> ${escapeHtml(order.paymentMethod)}</p>
    <hr>
    <p><strong>Name:</strong> ${escapeHtml(order.customerName)}</p>
    <p><strong>Email:</strong> ${escapeHtml(order.email)}</p>
    <p><strong>Phone:</strong> ${escapeHtml(order.phone)}</p>
    <p><strong>Address:</strong> ${escapeHtml(order.address)}, ${escapeHtml(order.city)}</p>
    <p><strong>Note:</strong> ${escapeHtml(order.note || "No note")}</p>
  `;
}

function customerHtml(order) {
  return `
    <h2>Your order has been received</h2>
    <p>Dear ${escapeHtml(order.customerName)},</p>
    <p>Thank you for ordering ${escapeHtml(order.product)}. Your order ID is <strong>${escapeHtml(order.id)}</strong>.</p>
    <p>We will contact you soon on ${escapeHtml(order.phone)} to confirm delivery.</p>
    <p><strong>Delivery address:</strong> ${escapeHtml(order.address)}, ${escapeHtml(order.city)}</p>
  `;
}

async function sendOrderEmails(order) {
  if (!isConfiguredForEmail()) {
    return { configured: false };
  }

  await sendBrevoEmail({
    to: ownerEmail,
    subject: `New order ${order.id} - ${order.customerName}`,
    htmlContent: orderDetailsHtml(order),
    textContent: [
      `New order: ${order.id}`,
      `Product: ${order.product}`,
      `Quantity: ${order.quantity}`,
      `Name: ${order.customerName}`,
      `Email: ${order.email}`,
      `Phone: ${order.phone}`,
      `Address: ${order.address}, ${order.city}`,
      `Note: ${order.note || "No note"}`
    ].join("\n"),
    replyTo: order.email
  });

  await sendBrevoEmail({
    to: order.email,
    subject: `Order received - ${order.id}`,
    htmlContent: customerHtml(order),
    textContent: [
      `Dear ${order.customerName},`,
      `Your order has been received.`,
      `Order ID: ${order.id}`,
      `Product: ${order.product}`,
      `Quantity: ${order.quantity}`,
      `We will contact you soon on ${order.phone} to confirm delivery.`
    ].join("\n")
  });

  return { configured: true };
}

app.post("/api/order", async (req, res) => {
  const order = buildOrder(req.body);
  const errors = validateOrder(order);

  if (errors.length) {
    return res.status(400).json({ ok: false, errors });
  }

  fs.mkdirSync(ordersDir, { recursive: true });
  fs.appendFileSync(ordersFile, `${JSON.stringify(order)}\n`);

  try {
    const emailResult = await sendOrderEmails(order);
    return res.json({
      ok: true,
      orderId: order.id,
      emailConfigured: emailResult.configured,
      ownerEmail,
      emailProvider: emailResult.configured ? "brevo" : "none"
    });
  } catch (error) {
    console.error(error);
    return res.status(502).json({
      ok: false,
      orderId: order.id,
      errors: ["Order saved, but email could not be sent. Please check Brevo API settings."]
    });
  }
});

app.listen(port, () => {
  console.log(`Fair & Lovely landing page running at http://localhost:${port}`);
});
