import express from "express";
import nodemailer from "nodemailer";

const escapeHtml = (value = "") =>
    String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

export default function createContactSubmissionRouter({
    ContactModel,
    contactLimiter
}) {
    const router = express.Router();

    router.post('/api/contact', contactLimiter, async (req, res) => {
        try {
            const { name, email, subject, message } = req.body || {};

            if (
                typeof name !== "string" ||
                typeof email !== "string" ||
                typeof subject !== "string" ||
                typeof message !== "string"
            ) {
                return res.status(400).json({
                    message: "All fields are required"
                });
            }

            const cleanName = name.trim();
            const cleanEmail = email.trim().toLowerCase();
            const cleanSubject = subject.trim();
            const cleanMessage = message.trim();

            if (!cleanName || !cleanEmail || !cleanSubject || !cleanMessage) {
                return res.status(400).json({
                    message: "All fields are required"
                });
            }

            if (
                cleanName.length > 80 ||
                cleanEmail.length > 254 ||
                cleanSubject.length > 120 ||
                cleanMessage.length > 3000
            ) {
                return res.status(400).json({
                    message: "One or more fields exceed the allowed length"
                });
            }

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

            if (!emailRegex.test(cleanEmail)) {
                return res.status(400).json({
                    message: "Please enter a valid email address"
                });
            }

            const safeName = escapeHtml(cleanName);
            const safeEmail = escapeHtml(cleanEmail);
            const safeSubject = escapeHtml(cleanSubject);
            const safeMessage = escapeHtml(cleanMessage).replace(/\r?\n/g, "<br>");

            const newContact = new ContactModel({
                name: cleanName,
                email: cleanEmail,
                subject: cleanSubject,
                message: cleanMessage
            });

            await newContact.save();

            if (
                process.env.EMAIL_USER &&
                process.env.EMAIL_PASS &&
                process.env.EMAIL_PASS !== 'your_gmail_app_password_here'
            ) {
                try {
                    const transporter = nodemailer.createTransport({
                        service: 'gmail',
                        auth: {
                            user: process.env.EMAIL_USER,
                            pass: process.env.EMAIL_PASS
                        }
                    });

                    const safeMailSubject = cleanSubject.replace(/[\r\n]/g, " ");

                    const adminMailOptions = {
                        from: process.env.EMAIL_USER,
                        to: 'ananthananth1808@gmail.com',
                        replyTo: cleanEmail,
                        subject: `Stream Sphere Contact: ${safeMailSubject}`,
                        html: `
                            <h2>New Contact Form Submission</h2>
                            <p><strong>Name:</strong> ${safeName}</p>
                            <p><strong>Email:</strong> ${safeEmail}</p>
                            <p><strong>Subject:</strong> ${safeSubject}</p>
                            <p><strong>Message:</strong></p>
                            <p>${safeMessage}</p>
                        `
                    };
                    const userMailOptions = {
                        from: process.env.EMAIL_USER,
                        to: cleanEmail,
                        subject: 'Thank you for contacting Stream Sphere',
                        html: `
                            <h2>Thank you for reaching out!</h2>
                            <p>Dear ${safeName},</p>
                            <p>We have received your message and will get back to you soon.</p>
                            <p><strong>Your message:</strong></p>
                            <p>${safeMessage}</p>
                            <br>
                            <p>Best regards,<br>Stream Sphere Team</p>
                        `
                    };

                    await transporter.sendMail(adminMailOptions);

                    return res.status(200).json({
                        message: "Message sent successfully! We'll get back to you soon."
                    });
                } catch (emailError) {
                    console.error("Email sending failed:", emailError);

                    return res.status(200).json({
                        message: "Message received! We'll get back to you soon."
                    });
                }
            }

            return res.status(200).json({
                message: "Message received! We'll get back to you soon."
            });
        } catch (error) {
            console.error("Contact form error:", error);

            return res.status(500).json({
                message: "Failed to send message. Please try again later."
            });
        }
    });

    return router;
}
