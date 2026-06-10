const form = document.querySelector("#orderForm");
const message = document.querySelector("#formMessage");
const submitButton = form.querySelector("button[type='submit']");
const formQuantity = form.querySelector("input[name='quantity']");
const showcaseQuantity = document.querySelector("#showcaseQuantity");

function setMessage(text, type = "") {
  message.textContent = text;
  message.className = `form-message ${type}`.trim();
}

function syncQuantity(value) {
  const normalized = String(Math.max(1, Math.min(Number(value) || 1, 20)));
  formQuantity.value = normalized;
  showcaseQuantity.value = String(Math.min(Number(normalized), 10));
}

showcaseQuantity.addEventListener("change", () => {
  syncQuantity(showcaseQuantity.value);
});

formQuantity.addEventListener("input", () => {
  syncQuantity(formQuantity.value);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage("");

  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());

  submitButton.disabled = true;
  submitButton.querySelector("span").textContent = "Sending...";

  try {
    const response = await fetch("/api/order", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (!response.ok || !result.ok) {
      const error = result.errors ? result.errors.join(" ") : "Order submit garna milena.";
      throw new Error(error);
    }

    form.reset();
    syncQuantity("1");

    if (result.emailConfigured) {
      setMessage(`Order confirmed. Order ID: ${result.orderId}. Confirmation email sent.`, "success");
    } else {
      setMessage(
        `Order saved. Order ID: ${result.orderId}. Add Brevo API key to send emails automatically.`,
        "success"
      );
    }
  } catch (error) {
    setMessage(error.message, "error");
  } finally {
    submitButton.disabled = false;
    submitButton.querySelector("span").textContent = "Order Now";
  }
});
