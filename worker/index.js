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

function fieldLines(body) {
	return [
		["Registration type", body.registrationType],
		["Name", body.name],
		["Batch (year)", body.batch || "—"],
		["Phone", body.phone],
		["Email", body.email],
		["People attending", body.guests],
		["T-shirt size", body.tshirtSize],
		["Food preference", body.food],
		["Accommodation required", body.accommodation],
		["Payment", body.registrationType === "staff" ? "Not required (staff)" : "Student — see QR on form"],
		["Testimonial", body.testimonial || "—"],
	].map(([k, v]) => `${k}: ${v}`).join("\n");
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
	const batch = String(body.batch || "").trim();
	const phone = String(body.phone || "").trim();
	const email = String(body.email || "").trim();
	const guests = Number(body.guests);
	const tshirtSize = String(body.tshirtSize || "").trim();
	const food = body.food === "nonveg" ? "nonveg" : "veg";
	const accommodation = body.accommodation === "yes" ? "yes" : "no";
	const testimonial = String(body.testimonial || "").trim().slice(0, 2000);

	if (!name || !phone || !email || !tshirtSize) {
		return json({ ok: false, error: "Please fill in all required fields." }, 400);
	}
	if (!Number.isFinite(guests) || guests < 1 || guests > 20) {
		return json({ ok: false, error: "Please enter a valid number of attendees." }, 400);
	}
	if (registrationType === "student" && !batch) {
		return json({ ok: false, error: "Batch year is required for student registration." }, 400);
	}

	body = {
		registrationType,
		name,
		batch,
		phone,
		email,
		guests,
		tshirtSize,
		food,
		accommodation,
		testimonial,
	};

	const to = env.REGISTRATION_TO || "yoursureshnaik@gmail.com";
	const fromEmail = env.REGISTRATION_FROM || "registrations@zems.online";
	const subject = `ZEMS Alumni Meet — ${registrationType === "staff" ? "Staff" : "Student"}: ${name}`;

	if (!env.SEND_EMAIL) {
		return json({
			ok: false,
			error: "Email is not configured on the server. Contact the organisers.",
		}, 503);
	}

	try {
		await env.SEND_EMAIL.send({
			from: { email: fromEmail, name: "ZEMS Alumni Meet" },
			to: [{ email: to }],
			replyTo: { email, name },
			subject,
			text: fieldLines(body),
			html: `<pre style="font-family:sans-serif;font-size:14px;line-height:1.5">${fieldLines(body).replace(/</g, "&lt;")}</pre>`,
		});
	} catch (err) {
		console.error("Send email failed:", err);
		return json({
			ok: false,
			error: "Could not send registration email. Please try again or contact the organisers.",
		}, 502);
	}

	return json({ ok: true, message: "Thank you! Your registration has been received." });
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