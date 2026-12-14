const DEADLINE_MS = Date.parse("2027-01-02T23:59:59+05:30");

const cors = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "POST, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type",
};

function json(data, status = 200, extra = {}) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json", ...cors, ...extra },
	});
}

const esc = (s) => String(s).replace(/</g, "&lt;");

function calculateFee(body) {
	const donation = Math.max(0, Math.floor(Number(body.donation) || 0));
	if (body.registrationType === "staff") {
		if (donation > 0) {
			return { total: donation, donation, label: `₹${donation} (Staff: Free + Donation ₹${donation})` };
		}
		return { total: 0, donation: 0, label: "Not required (staff)" };
	}
	const isRecentBatch =
		body.batch === "2025-2026" ||
		body.batch === "2024-2025" ||
		body.batch === "2023-2024" ||
		body.batch === "2024" ||
		body.batch === "2025";
	const base = isRecentBatch ? 400 : 700;
	const extraCount = Math.max(0, (Number(body.guests) || 1) - 1);
	const total = base + extraCount * 500 + donation;
	const parts = [`₹${base}`];
	if (extraCount > 0) parts.push(`${extraCount} extra × ₹500`);
	if (donation > 0) parts.push(`Donation ₹${donation}`);
	const detail = parts.length > 1 ? ` (${parts.join(" + ")})` : "";
	return { total, donation, label: `₹${total}${detail} — pay via QR on registration page` };
}

function fieldRows(body) {
	const fee = calculateFee(body);
	return [
		["Registration type", body.registrationType === "staff" ? "Staff" : "Student / Alumni"],
		["Name", body.name],
		["Gender", body.gender || "—"],
		...(body.registrationType === "staff"
			? [
					["Period of work", body.workPeriod || "—"],
					["Section of work", body.workSection || "—"],
					["Subject", body.subject || "—"],
				]
			: [
					["Batch (year)", body.batch || "—"],
					["Friends' names", body.friends || "—"],
					["Current status", body.currentStatus || "—"],
					["College / Company & location", body.statusDetails || "—"],
					["Marital status", body.maritalStatus || "—"],
				]),
		["Phone", body.phone],
		["Email", body.email],
		["People attending", body.guests],
		["Extra people details", body.extraPeopleDetails || "—"],
		["T-shirt size", body.tshirtSize],
		["Food preference", body.food === "nonveg" ? "Non-vegetarian" : "Vegetarian"],
		["Accommodation required", body.accommodation === "yes" ? "Yes" : "No"],
		["Donation", fee.donation > 0 ? `₹${fee.donation}` : "—"],
		["Payment", fee.label],
		["Transaction ID", body.transactionId || "—"],
		["Testimonial", body.testimonial || "—"],
	];
}

function fieldLines(body) {
	return fieldRows(body).map(([k, v]) => `${k}: ${v}`).join("\n");
}

function detailsTableHtml(body, heading) {
	const rows = fieldRows(body)
		.map(
			([k, v]) => `<tr>
  <td style="padding:10px 12px;border:1px solid #dde3ea;background:#f1f4f8;font-weight:600;width:40%;vertical-align:top">${esc(k)}</td>
  <td style="padding:10px 12px;border:1px solid #dde3ea;vertical-align:top">${esc(v)}</td>
</tr>`,
		)
		.join("");

	return `
<div style="font-family:system-ui,-apple-system,sans-serif;color:#1e1e1e">
  ${heading ? `<h2 style="color:#00374e;margin:0 0 12px;font-size:18px">${esc(heading)}</h2>` : ""}
  <table role="presentation" style="border-collapse:collapse;width:100%;max-width:640px;font-size:14px;line-height:1.45">
    ${rows}
  </table>
</div>`;
}

function confirmationText(body) {
	const paymentLine =
		body.registrationType === "staff"
			? "No registration fee for staff."
			: "If you have not paid yet, use the QR code on https://zems.online/register.html";

	return `Dear ${body.name},

Thank you for registering for the ZEMS Alumni Meet.

Event: 16 January 2027
Venue: ZEMS School Campus

Your details:
${fieldLines(body)}

${paymentLine}

We look forward to seeing you.

Zion English Medium School (ZEMS)`;
}

function confirmationHtml(body) {
	const qrSection =
		body.registrationType === "staff"
			? "<p style=\"margin-top:16px\">No registration fee for staff.</p>"
			: `<p style="margin-top:16px">If you have not paid yet, scan the QR code below (also attached as <strong>ZEMS-Payment-QR.png</strong>) or visit <a href="https://zems.online/register.html">the registration page</a>.</p>
  <p><img src="https://zems.online/QR-code.png" alt="ZEMS Payment QR Code" style="max-width:220px;border-radius:8px;border:1px solid #dde3ea"></p>`;

	return `
<div style="font-family:system-ui,-apple-system,sans-serif;max-width:640px;line-height:1.5;color:#1e1e1e">
  <h1 style="color:#00374e;font-size:22px;margin:0 0 8px">Registration confirmed</h1>
  <p>Dear ${esc(body.name)},</p>
  <p>Thank you for registering for the <strong>ZEMS Bidecennial Celebrations</strong>.</p>
  <p><strong>When:</strong> 16 January 2027 &middot; 3:00 PM<br><strong>Where:</strong> ZEMS School Campus</p>
  ${detailsTableHtml(body, "Your registration details")}
  ${qrSection}
  <p>We look forward to seeing you.<br><strong>Zion English Medium School (ZEMS)</strong></p>
</div>`;
}

function organiserHtml(body) {
	return `
<div style="font-family:system-ui,-apple-system,sans-serif;max-width:640px;line-height:1.5;color:#1e1e1e">
  <p style="margin:0 0 12px">New registration received for the alumni meet.</p>
  ${detailsTableHtml(body, `${body.name} — ${body.registrationType === "staff" ? "Staff" : "Student"}`)}
</div>`;
}

function fromAddress(env) {
	const addr = env.REGISTRATION_FROM || "noreply@zems.online";
	return `ZEMS Alumni Meet <${addr}>`;
}

async function sendViaResend(env, { to, subject, text, html, replyTo, attachments }) {
	const res = await fetch("https://api.resend.com/emails", {
		method: "POST",
		headers: {
			Authorization: `Bearer ${env.RESEND_API_KEY}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			from: fromAddress(env),
			to: [to],
			subject,
			text,
			html,
			...(replyTo ? { reply_to: replyTo } : {}),
			...(attachments && attachments.length ? { attachments } : {}),
		}),
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) {
		console.error("Resend error:", res.status, data);
		const msg = data.message || "Resend could not send the email.";
		const err = new Error(msg);
		err.provider = "resend";
		throw err;
	}
	return data;
}

async function sendViaCloudflare(env, { to, toName, subject, text, html, replyTo }) {
	const fromEmail = env.REGISTRATION_FROM || "noreply@zems.online";
	const msg = {
		from: { email: fromEmail, name: "ZEMS Alumni Meet" },
		to: { email: to, name: toName },
		subject,
		text,
		html,
	};
	if (replyTo) msg.replyTo = replyTo;
	await env.SEND_EMAIL.send(msg);
}

async function deliverEmail(env, { to, toName, subject, text, html, replyTo, attachments }) {
	const reply = typeof replyTo === "string" ? replyTo : replyTo?.email;

	if (env.RESEND_API_KEY) {
		return sendViaResend(env, { to, subject, text, html, replyTo: reply, attachments });
	}
	if (env.SEND_EMAIL) {
		return sendViaCloudflare(env, {
			to,
			toName,
			subject,
			text,
			html,
			replyTo: replyTo && typeof replyTo === "object" ? replyTo : undefined,
		});
	}
	const err = new Error("NO_MAIL_PROVIDER");
	err.code = "NO_MAIL_PROVIDER";
	throw err;
}

/** Optional: append row to Google Sheet via Apps Script web app URL */
async function appendToGoogleSheet(env, body) {
	const url = env.GOOGLE_SHEET_WEBHOOK_URL;
	if (!url) return;

	const fee = calculateFee(body);
	const payload = {
		secret: env.GOOGLE_SHEET_WEBHOOK_SECRET || "",
		submittedAt: new Date().toISOString(),
		...body,
		donation: fee.donation,
		amountPaid: fee.total,
		food: body.food === "nonveg" ? "Non-vegetarian" : "Vegetarian",
		accommodation: body.accommodation === "yes" ? "Yes" : "No",
		registrationType: body.registrationType === "staff" ? "Staff" : "Student / Alumni",
	};

	try {
		const res = await fetch(url, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(payload),
		});
		if (!res.ok) console.error("Google Sheet webhook failed:", res.status, await res.text());
	} catch (err) {
		console.error("Google Sheet webhook error:", err);
	}
}

function emailErrorMessage(err) {
	const code = err && typeof err === "object" && "code" in err ? err.code : "";
	if (code === "NO_MAIL_PROVIDER") {
		return "Email is not configured yet. The organiser needs to add a Resend API key.";
	}
	if (err?.provider === "resend" || (err instanceof Error && !code)) {
		const m = err.message || "";
		if (/domain.*not verified|verify your domain/i.test(m)) {
			return "Email domain is not verified in Resend yet. Complete domain setup in the Resend dashboard.";
		}
		return m || "Could not send email. Please try again or contact the organisers.";
	}
	if (code === "E_RECIPIENT_PLAN_RESTRICTED" || code === "E_RECIPIENT_NOT_ALLOWED") {
		return "We could not send to that email on the Cloudflare free plan. Add a Resend API key on the server.";
	}
	return "Could not send email. Please try again or contact the organisers.";
}

async function loadQrAttachment(env) {
	try {
		const res = await env.ASSETS.fetch(new Request("https://assets.local/QR-code.png"));
		if (!res.ok) return null;
		const bytes = new Uint8Array(await res.arrayBuffer());
		let binary = "";
		for (let i = 0; i < bytes.length; i += 0x8000) {
			binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
		}
		return { filename: "ZEMS-Payment-QR.png", content: btoa(binary) };
	} catch (err) {
		console.error("Failed to load QR-code.png:", err);
		return null;
	}
}

async function handleRegister(request, env) {
	if (Date.now() > DEADLINE_MS) {
		return json({ ok: false, error: "Registration closed on 2 January 2027." }, 403);
	}

	let body;
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: "Invalid request." }, 400);
	}

	const registrationType = body.registrationType === "staff" ? "staff" : "student";
	const name = String(body.name || "").trim();
	const gender = String(body.gender || "").trim().slice(0, 20);
	const workPeriod = String(body.workPeriod || "").trim().slice(0, 60);
	const workSection = String(body.workSection || "").trim().slice(0, 120);
	const subject = String(body.subject || "").trim().slice(0, 150);
	const batch = String(body.batch || "").trim();
	const friends = String(body.friends || "").trim().slice(0, 300);
	const currentStatus = String(body.currentStatus || "").trim().slice(0, 100);
	const statusDetails = String(body.statusDetails || "").trim().slice(0, 300);
	const maritalStatus = String(body.maritalStatus || "").trim().slice(0, 60);
	const transactionId = String(body.transactionId || "").trim().slice(0, 100);
	const phone = String(body.phone || "").trim();
	const email = String(body.email || "").trim().toLowerCase();
	const guests = Number(body.guests);
	const extraList = Array.isArray(body.extraPeopleList) ? body.extraPeopleList.slice(0, 3) : [];
	const extraPeopleDetails = extraList
		.map((p) => {
			const n = String(p?.name || "").trim();
			const a = String(p?.age || "").trim();
			return n ? `${n} (${a || "?"})` : "";
		})
		.filter(Boolean)
		.join(", ");
	const tshirtSize = String(body.tshirtSize || "").trim();
	const food = body.food === "nonveg" ? "nonveg" : "veg";
	const accommodation = body.accommodation === "yes" ? "yes" : "no";
	const testimonial = String(body.testimonial || "").trim().slice(0, 5000);
	const testimonialWords = testimonial ? testimonial.split(/\s+/).length : 0;

	const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
	if (!name || !gender || !phone || !emailOk || !tshirtSize || !testimonial) {
		return json({ ok: false, error: "Please fill in all required fields." }, 400);
	}
	if (testimonialWords > 300) {
		return json({ ok: false, error: "Testimonial must be 300 words or fewer." }, 400);
	}
	if (!Number.isFinite(guests) || guests < 1 || guests > 4) {
		return json({ ok: false, error: "Maximum 3 extra people allowed (4 total)." }, 400);
	}
	if (guests > 1 && extraList.length < guests - 1) {
		return json({ ok: false, error: "Please enter name and age for each extra person." }, 400);
	}
	if (registrationType === "student" && (!batch || !friends || !currentStatus || !statusDetails || !maritalStatus)) {
		return json({ ok: false, error: "Please fill in batch, friends' names, current status, and marital status." }, 400);
	}
	if (registrationType === "staff" && (!workPeriod || !workSection || !subject)) {
		return json({ ok: false, error: "Please fill in period of work, section of work, and subject." }, 400);
	}

	const donation = Math.max(0, Math.floor(Number(body.donation) || 0));
	const screenshot = body.paymentScreenshot;
	const attachments = [];
	const needsPayment = registrationType === "student" || donation > 0;
	if (needsPayment) {
		if (!transactionId) {
			return json({ ok: false, error: "Please enter your Transaction ID / UPI reference number." }, 400);
		}
		if (!screenshot || !screenshot.content || !screenshot.filename) {
			return json({ ok: false, error: "Please upload your payment screenshot." }, 400);
		}
		if (String(screenshot.content).length > 7 * 1024 * 1024) {
			return json({ ok: false, error: "Payment screenshot is too large (max 5 MB)." }, 400);
		}
		attachments.push({
			filename: String(screenshot.filename).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100),
			content: String(screenshot.content),
		});
	}

	body = {
		registrationType,
		name,
		gender,
		workPeriod,
		workSection,
		subject,
		batch,
		friends,
		currentStatus,
		statusDetails,
		maritalStatus,
		phone,
		email,
		guests,
		extraPeopleDetails,
		tshirtSize,
		food,
		accommodation,
		donation,
		transactionId,
		testimonial,
	};

	const organiser = env.REGISTRATION_TO || "zemsbidecinnial2027@gmail.com";
	const organiserSubject = `ZEMS Alumni Meet — ${registrationType === "staff" ? "Staff" : "Student"}: ${name}`;
	const confirmSubject = "Your ZEMS Alumni Meet registration (16 Jan 2027)";

	const confirmAttachments = [];
	if (registrationType === "student") {
		const qrAttachment = await loadQrAttachment(env);
		if (qrAttachment) confirmAttachments.push(qrAttachment);
	}

	try {
		await deliverEmail(env, {
			to: email,
			toName: name,
			subject: confirmSubject,
			text: confirmationText(body),
			html: confirmationHtml(body),
			replyTo: organiser,
			attachments: confirmAttachments,
		});
	} catch (err) {
		console.error("Confirmation email failed:", err);
		return json({ ok: false, error: emailErrorMessage(err) }, 502);
	}

	try {
		await deliverEmail(env, {
			to: organiser,
			toName: "ZEMS Organiser",
			subject: organiserSubject,
			text: fieldLines(body),
			html: organiserHtml(body),
			replyTo: email,
			attachments,
		});
	} catch (err) {
		console.error("Organiser copy failed:", err);
	}

	// Does not block registration if the sheet fails
	await appendToGoogleSheet(env, body);

	return json({
		ok: true,
		message: `Thank you, ${name}! A confirmation email has been sent to ${email}.`,
	});
}

export default {
	async fetch(request, env) {
		const url = new URL(request.url);

		if (url.pathname === "/api/register") {
			if (request.method === "OPTIONS") {
				return new Response(null, { status: 204, headers: cors });
			}
			if (request.method === "POST") {
				return handleRegister(request, env);
			}
			return json({ error: "Method not allowed" }, 405);
		}

		return env.ASSETS.fetch(request);
	},
};